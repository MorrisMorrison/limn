// Runs a parsed program and returns the picture it draws.

import { LimnError } from './lex.js';
import { parse } from './parse.js';
import { Pic, deferred, over } from './pic.js';
import { above, beside, builtins, typeName } from './builtins.js';

const MAX_CALLS = 2_000_000;
const MAX_CALL_DEPTH = 500;

const TODO = 0;
const BUSY = 1;
const DONE = 2;

// Small, fast, seedable random numbers (mulberry32), so a seed always gives the same picture.
function randomFrom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function run(source, { seed = 1 } = {}) {
  const program = parse(source);
  const globals = new Map();
  let calls = 0;
  let depth = 0;

  const runtime = { call, random: randomFrom(seed) };

  for (const stmt of program) {
    if (stmt.t !== 'def') continue;
    if (globals.has(stmt.name)) throw new LimnError(`"${stmt.name}" is defined twice`, stmt.line, stmt.col);
    globals.set(stmt.name, { state: TODO, node: stmt.value, value: undefined, name: stmt.name });
  }

  // Top-level definitions are worked out the first time they are needed, so
  // they can appear in any order. One that is needed while it is still being
  // worked out is referring to itself: it gets a picture that waits.
  function global(binding) {
    if (binding.state === DONE) return binding.value;
    if (binding.state === BUSY) {
      return deferred(() => {
        if (!(binding.value instanceof Pic)) {
          throw new LimnError(`"${binding.name}" refers to itself, which only works for pictures`);
        }
        return binding.value;
      });
    }
    binding.state = BUSY;
    try {
      binding.value = evaluate(binding.node, null);
    } catch (e) {
      binding.state = TODO;
      throw e;
    }
    binding.state = DONE;
    return binding.value;
  }

  function lookup(node, env) {
    for (let e = env; e; e = e.parent) if (e.name === node.name) return e.value;
    if (globals.has(node.name)) return global(globals.get(node.name));
    if (Object.hasOwn(builtins, node.name)) return builtins[node.name];
    throw new LimnError(`I don't know what "${node.name}" is`, node.line, node.col);
  }

  function call(f, args, name = 'this function') {
    if (++calls > MAX_CALLS) throw new LimnError('This program is taking too long. Is a recursive function missing its stopping case?');
    if (typeof f === 'function') return f(args, name, runtime);
    if (!f || f.t !== 'closure') throw new LimnError(`${name} is ${typeName(f)}, not a function, so it cannot be called`);
    if (args.length !== f.params.length) {
      const label = f.name ?? name;
      throw new LimnError(`${label} takes ${f.params.length} argument${f.params.length === 1 ? '' : 's'}, but got ${args.length}`);
    }
    if (depth >= MAX_CALL_DEPTH) throw new LimnError(`${f.name ?? name} calls itself too deeply. Is it missing its stopping case?`);
    let env = f.env;
    f.params.forEach((p, i) => { env = { name: p, value: args[i], parent: env }; });
    depth++;
    try {
      return evaluate(f.body, env);
    } finally {
      depth--;
    }
  }

  function binary(op, l, r) {
    const nums = typeof l === 'number' && typeof r === 'number';
    const pics = l instanceof Pic && r instanceof Pic;
    const mismatch = (does) => new LimnError(`"${op}" ${does}, but got ${typeName(l)} and ${typeName(r)}`);

    switch (op) {
      case '+':
        if (nums) return l + r;
        if (pics) return over([l, r]);
        if (typeof l === 'string' && typeof r === 'string') return l + r;
        throw mismatch('adds two numbers or lays one picture over another');
      case '/':
        if (nums) {
          if (r === 0) throw new LimnError('Division by zero');
          return l / r;
        }
        if (pics) return above(l, r);
        throw mismatch('divides two numbers or puts one picture above another');
      case '|':
        if (pics) return beside(l, r);
        throw mismatch('puts two pictures side by side');
      case '==': return l === r;
      case '!=': return l !== r;
    }
    if (!nums) throw mismatch('works on two numbers');
    switch (op) {
      case '-': return l - r;
      case '*': return l * r;
      case '%':
        if (r === 0) throw new LimnError('Division by zero');
        return ((l % r) + r) % r;
      case '<': return l < r;
      case '<=': return l <= r;
      case '>': return l > r;
      default: return l >= r;
    }
  }

  const truth = (v, what) => {
    if (typeof v !== 'boolean') throw new LimnError(`${what} needs true or false, but got ${typeName(v)}`);
    return v;
  };

  function evaluate(node, env) {
    try {
      return step(node, env);
    } catch (e) {
      if (e instanceof RangeError) throw new LimnError('This program nests too deeply. Is a recursive function missing its stopping case?', node.line, node.col);
      // Errors raised without a position get the nearest one on the way out.
      if (e instanceof LimnError && !e.line && node.line) throw new LimnError(e.reason, node.line, node.col);
      throw e;
    }
  }

  function step(node, env) {
    switch (node.t) {
      case 'num':
      case 'str':
      case 'bool':
        return node.value;
      case 'id':
        return lookup(node, env);
      case 'list':
        return node.items.map((item) => evaluate(item, env));
      case 'fn':
        return { t: 'closure', params: node.params, body: node.body, env, name: node.name };
      case 'if':
        return truth(evaluate(node.cond, env), '"if"') ? evaluate(node.yes, env) : evaluate(node.no, env);
      case 'let': {
        // The scope exists before the value does, so a local function can call itself.
        const scope = { name: node.name, value: undefined, parent: env };
        if (node.value.t === 'fn') scope.value = evaluate(node.value, scope);
        else scope.value = evaluate(node.value, env);
        return evaluate(node.body, scope);
      }
      case 'un': {
        const v = evaluate(node.arg, env);
        if (node.op === 'not') return !truth(v, '"not"');
        if (typeof v !== 'number') throw new LimnError(`"-" needs a number, but got ${typeName(v)}`);
        return -v;
      }
      case 'bin': {
        if (node.op === 'and') return truth(evaluate(node.left, env), '"and"') && truth(evaluate(node.right, env), '"and"');
        if (node.op === 'or') return truth(evaluate(node.left, env), '"or"') || truth(evaluate(node.right, env), '"or"');
        return binary(node.op, evaluate(node.left, env), evaluate(node.right, env));
      }
      case 'index': {
        const xs = evaluate(node.list, env);
        const i = evaluate(node.index, env);
        if (!Array.isArray(xs)) throw new LimnError(`Only lists can be indexed, but this is ${typeName(xs)}`);
        if (!Number.isInteger(i) || i < 0 || i >= xs.length) throw new LimnError(`There is no item ${i} in a list of ${xs.length}`);
        return xs[i];
      }
      case 'call': {
        const f = evaluate(node.fn, env);
        const args = node.args.map((a) => evaluate(a, env));
        return call(f, args, node.fn.t === 'id' ? node.fn.name : 'this function');
      }
      default:
        throw new Error(`Unknown syntax node "${node.t}"`);
    }
  }

  const drawn = [];
  for (const stmt of program) {
    if (stmt.t !== 'draw') continue;
    const value = evaluate(stmt.value, null);
    if (!(value instanceof Pic)) throw new LimnError(`"draw" needs a picture, but got ${typeName(value)}`, stmt.line, stmt.col);
    drawn.push(value);
  }
  if (drawn.length === 0) throw new LimnError('Nothing to draw yet. Add a line like: draw square');
  return over(drawn);
}
