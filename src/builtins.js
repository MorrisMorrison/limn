// The words Limn starts out knowing.
//
// Coordinates inside a frame run from (0, 0) at the bottom left to (1, 1) at
// the top right. Angles are in degrees, anticlockwise.

import { LimnError } from './lex.js';
import { Pic, blank, over, path, styled, within } from './pic.js';

const RAD = Math.PI / 180;

export function typeName(v) {
  if (v instanceof Pic) return 'a picture';
  if (Array.isArray(v)) return 'a list';
  if (typeof v === 'number') return 'a number';
  if (typeof v === 'string') return 'a string';
  if (typeof v === 'boolean') return 'true/false';
  return 'a function';
}

const ordinal = (i) => ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][i] ?? `${i + 1}th`;

function want(check, what) {
  return (args, i, name, fallback) => {
    if (i >= args.length && fallback !== undefined) return fallback;
    if (i >= args.length) throw new LimnError(`${name} needs ${what} as its ${ordinal(i)} argument`);
    if (!check(args[i])) {
      throw new LimnError(`${name} needs ${what} as its ${ordinal(i)} argument, but got ${typeName(args[i])}`);
    }
    return args[i];
  };
}

const num = want((v) => typeof v === 'number' && Number.isFinite(v), 'a number');
const pic = want((v) => v instanceof Pic, 'a picture');
const list = want(Array.isArray, 'a list');
const func = want((v) => typeof v === 'function' || (v && v.t === 'closure'), 'a function');
const str = want((v) => typeof v === 'string', 'a string');

function colour(args, i, name) {
  const c = str(args, i, name);
  // Colours end up inside SVG attributes, so only let through what a colour can contain.
  if (!/^[#A-Za-z0-9(),.% -]+$/.test(c)) throw new LimnError(`${name} got "${c}", which is not a colour`);
  return c;
}

function numbers(args, name, min, step, what) {
  if (args.length < min || (args.length - min) % step !== 0) {
    throw new LimnError(`${name} needs ${what}`);
  }
  args.forEach((_, i) => num(args, i, name));
  return args;
}

function pictures(items, name) {
  items.forEach((v) => {
    if (!(v instanceof Pic)) throw new LimnError(`${name} needs pictures, but got ${typeName(v)}`);
  });
  return items;
}

// An arc as cubic curves, at most a quarter turn each.
function arcSegments(cx, cy, r, from, to) {
  const pieces = Math.max(1, Math.ceil(Math.abs(to - from) / 90));
  const step = ((to - from) / pieces) * RAD;
  const k = (4 / 3) * Math.tan(step / 4) * r;
  const segs = [];
  let a = from * RAD;
  segs.push(['M', cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  for (let i = 0; i < pieces; i++) {
    const b = a + step;
    segs.push(['C',
      cx + r * Math.cos(a) - k * Math.sin(a), cy + r * Math.sin(a) + k * Math.cos(a),
      cx + r * Math.cos(b) + k * Math.sin(b), cy + r * Math.sin(b) - k * Math.cos(b),
      cx + r * Math.cos(b), cy + r * Math.sin(b)]);
    a = b;
  }
  return segs;
}

function polyline(pts, close) {
  const segs = [];
  for (let i = 0; i < pts.length; i += 2) segs.push([i === 0 ? 'M' : 'L', pts[i], pts[i + 1]]);
  if (close) segs.push(['Z']);
  return path(segs);
}

export const beside = (a, b, r = 0.5) => over([within(a, [r, 0, 0, 1, 0, 0]), within(b, [1 - r, 0, 0, 1, r, 0])]);
export const above = (a, b, r = 0.5) => over([within(a, [1, 0, 0, r, 0, 1 - r]), within(b, [1, 0, 0, 1 - r, 0, 0])]);

function turnFrame(deg, px, py) {
  const c = Math.cos(deg * RAD);
  const s = Math.sin(deg * RAD);
  return [c, s, -s, c, px - (c * px - s * py), py - (s * px + c * py)];
}

const ratio = (args, i, name) => {
  const r = num(args, i, name, 0.5);
  if (r <= 0 || r >= 1) throw new LimnError(`${name} needs a split between 0 and 1, but got ${r}`);
  return r;
};

const count = (args, i, name) => {
  const n = num(args, i, name);
  if (!Number.isInteger(n) || n < 0 || n > 100000) throw new LimnError(`${name} needs a whole number from 0 to 100000, but got ${n}`);
  return n;
};

// Each builtin gets (args, name, runtime). The runtime can call Limn functions
// and hands out random numbers.
export const builtins = {
  // --- shapes ---
  blank,
  square: polyline([0, 0, 1, 0, 1, 1, 0, 1], true),
  pi: Math.PI,

  line: (a, n) => polyline(numbers(a, n, 4, 2, 'x, y pairs for at least two points'), false),
  poly: (a, n) => polyline(numbers(a, n, 6, 2, 'x, y pairs for at least three points'), true),
  curve: (a, n) => {
    numbers(a, n, 8, 6, 'a start point and then three points per curve (8, 14, 20... numbers)');
    const segs = [['M', a[0], a[1]]];
    for (let i = 2; i < a.length; i += 6) segs.push(['C', ...a.slice(i, i + 6)]);
    return path(segs);
  },
  circle: (a, n) => {
    const r = num(a, 2, n, 0.5);
    return path([...arcSegments(num(a, 0, n, 0.5), num(a, 1, n, 0.5), r, 0, 360), ['Z']]);
  },
  arc: (a, n) => path(arcSegments(num(a, 0, n), num(a, 1, n), num(a, 2, n), num(a, 3, n), num(a, 4, n))),

  // --- arranging ---
  beside: (a, n) => beside(pic(a, 0, n), pic(a, 1, n), ratio(a, 2, n)),
  above: (a, n) => above(pic(a, 0, n), pic(a, 1, n), ratio(a, 2, n)),
  over: (a, n) => over(pictures(a, n)),
  all: (a, n) => over(pictures(list(a, 0, n), n)),
  row: (a, n) => {
    const ps = pictures(list(a, 0, n), n);
    return over(ps.map((p, i) => within(p, [1 / ps.length, 0, 0, 1, i / ps.length, 0])));
  },
  col: (a, n) => {
    const ps = pictures(list(a, 0, n), n);
    return over(ps.map((p, i) => within(p, [1, 0, 0, 1 / ps.length, 0, 1 - (i + 1) / ps.length])));
  },
  grid: (a, n, rt) => {
    const cols = count(a, 0, n);
    const rows = count(a, 1, n);
    const f = func(a, 2, n);
    const cells = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const cell = rt.call(f, [i, j]);
        if (!(cell instanceof Pic)) throw new LimnError(`grid needs its function to return a picture, but got ${typeName(cell)}`);
        cells.push(within(cell, [1 / cols, 0, 0, 1 / rows, i / cols, 1 - (j + 1) / rows]));
      }
    }
    return over(cells);
  },
  place: (a, n) => within(pic(a, 0, n), [num(a, 3, n), 0, 0, num(a, 4, n), num(a, 1, n), num(a, 2, n)]),

  // --- transforming ---
  rot: (a, n) => {
    const turns = ((num(a, 1, n, 1) % 4) + 4) % 4;
    const frames = [[1, 0, 0, 1, 0, 0], [0, 1, -1, 0, 1, 0], [-1, 0, 0, -1, 1, 1], [0, -1, 1, 0, 0, 1]];
    if (!Number.isInteger(turns)) throw new LimnError('rot turns by whole quarter turns. Use turn for other angles');
    return within(pic(a, 0, n), frames[turns]);
  },
  turn: (a, n) => within(pic(a, 0, n), turnFrame(num(a, 1, n), num(a, 2, n, 0.5), num(a, 3, n, 0.5))),
  flip: (a, n) => within(pic(a, 0, n), [-1, 0, 0, 1, 1, 0]),
  flop: (a, n) => within(pic(a, 0, n), [1, 0, 0, -1, 0, 1]),
  scale: (a, n) => {
    const sx = num(a, 1, n);
    const sy = num(a, 2, n, sx);
    return within(pic(a, 0, n), [sx, 0, 0, sy, 0.5 - 0.5 * sx, 0.5 - 0.5 * sy]);
  },
  zoom: (a, n) => {
    const s = num(a, 1, n);
    const px = num(a, 2, n, 0.5);
    const py = num(a, 3, n, 0.5);
    return within(pic(a, 0, n), [s, 0, 0, s, px - s * px, py - s * py]);
  },
  move: (a, n) => within(pic(a, 0, n), [1, 0, 0, 1, num(a, 1, n), num(a, 2, n)]),
  affine: (a, n) => within(pic(a, 0, n), [1, 2, 3, 4, 5, 6].map((i) => num(a, i, n))),

  // --- ink ---
  stroke: (a, n) => styled(pic(a, 0, n), { stroke: colour(a, 1, n) }),
  fill: (a, n) => styled(pic(a, 0, n), { fill: colour(a, 1, n) }),
  solid: (a, n) => styled(pic(a, 0, n), { fill: colour(a, 1, n), stroke: 'none' }),
  width: (a, n) => styled(pic(a, 0, n), { width: Math.max(0, num(a, 1, n)) }),
  hsl: (a, n) => `hsl(${+num(a, 0, n).toFixed(1)},${+(num(a, 1, n, 0.6) * 100).toFixed(1)}%,${+(num(a, 2, n, 0.5) * 100).toFixed(1)}%)`,

  // --- numbers ---
  sin: (a, n) => Math.sin(num(a, 0, n) * RAD),
  cos: (a, n) => Math.cos(num(a, 0, n) * RAD),
  sqrt: (a, n) => Math.sqrt(num(a, 0, n)),
  abs: (a, n) => Math.abs(num(a, 0, n)),
  floor: (a, n) => Math.floor(num(a, 0, n)),
  round: (a, n) => Math.round(num(a, 0, n)),
  min: (a, n) => Math.min(...numbers(a, n, 1, 1, 'at least one number')),
  max: (a, n) => Math.max(...numbers(a, n, 1, 1, 'at least one number')),
  pow: (a, n) => num(a, 0, n) ** num(a, 1, n),
  rand: (a, n, rt) => {
    if (a.length === 0) return rt.random();
    const lo = num(a, 0, n);
    return lo + rt.random() * (num(a, 1, n) - lo);
  },

  // --- lists ---
  range: (a, n) => {
    const from = a.length > 1 ? num(a, 0, n) : 0;
    const to = a.length > 1 ? num(a, 1, n) : num(a, 0, n);
    count([Math.max(0, Math.ceil(to - from))], 0, n);
    const out = [];
    for (let i = from; i < to; i++) out.push(i);
    return out;
  },
  len: (a, n) => list(a, 0, n).length,
  map: (a, n, rt) => {
    const f = func(a, 0, n);
    return list(a, 1, n).map((v) => rt.call(f, [v]));
  },
  fold: (a, n, rt) => {
    const f = func(a, 0, n);
    if (a.length < 3) throw new LimnError('fold needs a function, a starting value and a list');
    return list(a, 2, n).reduce((acc, v) => rt.call(f, [acc, v]), a[1]);
  },
  // repeat(n, f, x) applies f to x, n times over.
  repeat: (a, n, rt) => {
    const times = count(a, 0, n);
    const f = func(a, 1, n);
    if (a.length < 3) throw new LimnError('repeat needs a count, a function and a starting value');
    let v = a[2];
    for (let i = 0; i < times; i++) v = rt.call(f, [v]);
    return v;
  },
};
