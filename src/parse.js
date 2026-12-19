// Recursive-descent parser: tokens in, syntax tree out.
//
//   program := statement*
//   statement := 'let' name ['(' params ')'] '=' expr
//              | 'draw' expr

import { LimnError, lex } from './lex.js';

// Binary operators, loosest first. All are left-associative.
const LEVELS = [
  ['or'],
  ['and'],
  ['==', '!=', '<', '<=', '>', '>='],
  ['|'],
  ['+', '-'],
  ['*', '/', '%'],
];

export function parse(source) {
  const tokens = lex(source);
  let pos = 0;

  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const is = (value, type) => {
    const t = peek();
    return t.value === value && t.type === (type ?? t.type) && t.type !== 'str';
  };
  const describe = (t) => (t.type === 'eof' ? 'the end of the program' : `"${t.value}"`);
  const fail = (message, t = peek()) => { throw new LimnError(message, t.line, t.col); };
  const expect = (value) => {
    if (!is(value)) fail(`Expected "${value}" but found ${describe(peek())}`);
    return next();
  };
  const name = (what) => {
    const t = peek();
    if (t.type !== 'id') fail(`Expected ${what} but found ${describe(t)}`);
    return next().value;
  };

  function params() {
    const list = [];
    expect('(');
    while (!is(')')) {
      list.push(name('a parameter name'));
      if (!is(')')) expect(',');
    }
    expect(')');
    return list;
  }

  // `let name = value` or `let name(params) = body`, without what follows.
  function binding() {
    const at = expect('let');
    const id = name('a name after "let"');
    const ps = is('(') ? params() : null;
    expect('=');
    const value = expr();
    return { name: id, value: ps ? { t: 'fn', params: ps, body: value, name: id } : value, line: at.line, col: at.col };
  }

  function expr() {
    if (is('if', 'kw')) {
      next();
      const cond = expr();
      expect('then');
      const yes = expr();
      expect('else');
      return { t: 'if', cond, yes, no: expr() };
    }
    if (is('fn', 'kw')) {
      next();
      const ps = params();
      expect('=>');
      return { t: 'fn', params: ps, body: expr(), name: null };
    }
    if (is('let', 'kw')) {
      const b = binding();
      expect('in');
      return { t: 'let', name: b.name, value: b.value, body: expr() };
    }
    return binary(0);
  }

  function binary(level) {
    if (level === LEVELS.length) return unary();
    let left = binary(level + 1);
    while (peek().type !== 'str' && LEVELS[level].includes(peek().value)) {
      const op = next();
      left = { t: 'bin', op: op.value, left, right: binary(level + 1), line: op.line, col: op.col };
    }
    return left;
  }

  function unary() {
    if (is('-', 'op') || is('not', 'kw')) {
      const op = next();
      return { t: 'un', op: op.value, arg: unary(), line: op.line, col: op.col };
    }
    return postfix();
  }

  function postfix() {
    let node = primary();
    for (;;) {
      if (is('(', 'op')) {
        const at = next();
        const args = [];
        while (!is(')')) {
          args.push(expr());
          if (!is(')')) expect(',');
        }
        expect(')');
        node = { t: 'call', fn: node, args, line: at.line, col: at.col };
      } else if (is('[', 'op')) {
        const at = next();
        const index = expr();
        expect(']');
        node = { t: 'index', list: node, index, line: at.line, col: at.col };
      } else {
        return node;
      }
    }
  }

  function primary() {
    const t = next();
    if (t.type === 'num') return { t: 'num', value: t.value };
    if (t.type === 'str') return { t: 'str', value: t.value };
    if (t.type === 'id') return { t: 'id', name: t.value, line: t.line, col: t.col };
    if (t.type === 'kw' && (t.value === 'true' || t.value === 'false')) {
      return { t: 'bool', value: t.value === 'true' };
    }
    if (t.type === 'op' && t.value === '(') {
      const inner = expr();
      expect(')');
      return inner;
    }
    if (t.type === 'op' && t.value === '[') {
      const items = [];
      while (!is(']')) {
        items.push(expr());
        if (!is(']')) expect(',');
      }
      expect(']');
      return { t: 'list', items };
    }
    return fail(`Expected a value but found ${describe(t)}`, t);
  }

  const program = [];
  while (peek().type !== 'eof') {
    if (is('let', 'kw')) {
      const b = binding();
      if (is('in', 'kw')) fail('"let ... in" belongs inside an expression. At the top level, write "let name = value" on its own');
      program.push({ t: 'def', ...b });
    } else if (is('draw', 'kw')) {
      const at = next();
      program.push({ t: 'draw', value: expr(), line: at.line, col: at.col });
    } else {
      fail(`Expected "let" or "draw" but found ${describe(peek())}`);
    }
  }
  return program;
}
