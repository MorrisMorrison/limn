// Pictures.
//
// A picture is a function waiting for a frame. Hand it a frame (an affine map
// from the unit square to somewhere on the page) and it draws itself there.
// Every combinator below just hands its children different frames.
//
// A frame is [a, b, c, d, e, f]:  x' = a*x + c*y + e,  y' = b*x + d*y + f.

import { LimnError } from './lex.js';

export class Pic {
  constructor(draw) {
    this.draw = draw; // (canvas, frame, style) => void
  }
}

export const DEFAULT_STYLE = { stroke: '#1b1b1f', fill: 'none', width: 0.004 };

// The frame you get by applying `inner` first, then `outer`.
export function compose(outer, inner) {
  const [a, b, c, d, e, f] = outer;
  const [p, q, r, s, t, u] = inner;
  return [
    a * p + c * q, b * p + d * q,
    a * r + c * s, b * r + d * s,
    a * t + c * u + e, b * t + d * u + f,
  ];
}

// How long the frame's longest side is, in output pixels.
export function reach(frame) {
  const [a, b, c, d] = frame;
  return Math.sqrt(Math.max(a * a + b * b, c * c + d * d));
}

// Roughly how much the frame scales lengths (used for line widths).
function thickness(frame) {
  const [a, b, c, d] = frame;
  return Math.sqrt(Math.abs(a * d - b * c));
}

export const blank = new Pic(() => {});

export function within(pic, inner) {
  return new Pic((canvas, frame, style) => pic.draw(canvas, compose(frame, inner), style));
}

export function over(pics) {
  if (pics.length === 0) return blank;
  if (pics.length === 1) return pics[0];
  return new Pic((canvas, frame, style) => {
    for (const p of pics) p.draw(canvas, frame, style);
  });
}

export function styled(pic, changes) {
  return new Pic((canvas, frame, style) => pic.draw(canvas, frame, { ...style, ...changes }));
}

// segments: ['M', x, y] | ['L', x, y] | ['C', x1, y1, x2, y2, x, y] | ['Z']
// Everything is a path of lines and cubic curves because those survive any
// affine map unchanged: transform the points and you have transformed the shape.
export function path(segments) {
  return new Pic((canvas, frame, style) => canvas.path(segments, frame, style));
}

// A picture that refers to a definition still being worked out, which is how
// `let p = square + scale(p, 0.9)` can mention itself. It looks the definition
// up when drawn, and gives up once its frame is too small to see.
export function deferred(resolve) {
  return new Pic((canvas, frame, style) => {
    if (reach(frame) < canvas.detail) {
      canvas.speck(frame, style);
      return;
    }
    canvas.descend(() => resolve().draw(canvas, frame, style));
  });
}

// Tenths of a pixel are plenty for positions and keep the files small.
const round = (n, places = 1) => String(+n.toFixed(places));

// Collects drawn shapes as SVG path data, merging neighbours that share a style.
export class Canvas {
  constructor({ detail = 1.5, maxShapes = 300000, maxDepth = 400 } = {}) {
    this.detail = detail;
    this.maxShapes = maxShapes;
    this.maxDepth = maxDepth;
    this.groups = [];
    this.run = new Map(); // groups a new shape may still join, by style
    this.runInk = null;   // the one colour every shape in the current run uses
    this.shapes = 0;
    this.visits = 0;
    this.depth = 0;
  }

  count() {
    if (++this.shapes > this.maxShapes) {
      throw new LimnError(`This picture has more than ${this.maxShapes} shapes. Make it simpler, or raise "detail" so recursion stops sooner`);
    }
  }

  descend(draw) {
    // A self-reference that never shrinks (let p = turn(p, 10)) would recurse
    // forever, so stop quietly at a fixed depth and loudly at a fixed effort.
    if (this.depth >= this.maxDepth) return;
    if (++this.visits > this.maxShapes * 4) {
      throw new LimnError('This picture refers to itself too many times without getting smaller');
    }
    this.depth++;
    try {
      draw();
    } finally {
      this.depth--;
    }
  }

  // Shapes with the same style share one <path>. Paint order only matters
  // between different colours, so while every shape uses the same single
  // colour, a shape may join any group in the run, not just the latest.
  add(style, width, d) {
    const key = `${style.stroke}|${style.fill}|${width}`;
    const inks = [style.stroke, style.fill].filter((c) => c !== 'none');
    const ink = inks.length === 1 ? inks[0] : null;
    if (ink === null || ink !== this.runInk) {
      this.run.clear();
      this.runInk = ink;
    }
    let group = this.run.get(key);
    if (!group) {
      group = { stroke: style.stroke, fill: style.fill, width, d: [] };
      this.groups.push(group);
      this.run.set(key, group);
    }
    group.d.push(d);
  }

  path(segments, frame, style) {
    this.count();
    const [a, b, c, d, e, f] = frame;
    const pt = (x, y) => `${round(a * x + c * y + e)} ${round(b * x + d * y + f)}`;
    let out = '';
    for (const s of segments) {
      if (s[0] === 'Z') out += 'Z';
      else if (s[0] === 'C') out += `C${pt(s[1], s[2])} ${pt(s[3], s[4])} ${pt(s[5], s[6])}`;
      else out += `${s[0]}${pt(s[1], s[2])}`;
    }
    const width = style.stroke === 'none' ? '0' : round(Math.max(0.2, style.width * thickness(frame)), 2);
    this.add(style, width, out);
  }

  // What a picture becomes when it is too small to see: a single dot.
  speck(frame, style) {
    this.count();
    const ink = style.stroke !== 'none' ? style.stroke : style.fill;
    if (ink === 'none') return;
    const size = Math.max(reach(frame), 0.6);
    const x = frame[0] * 0.5 + frame[2] * 0.5 + frame[4] - size / 2;
    const y = frame[1] * 0.5 + frame[3] * 0.5 + frame[5] - size / 2;
    this.add({ stroke: 'none', fill: ink }, '0', `M${round(x)} ${round(y)}h${round(size)}v${round(size)}h-${round(size)}Z`);
  }
}
