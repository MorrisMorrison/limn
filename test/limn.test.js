import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LimnError, draw, parse, render, toSvg } from '../src/index.js';
import { examples } from '../examples/index.js';

// A 100x100 page with no margin, so frame coordinates are easy to read:
// (x, y) in the unit square lands on (100x, 100 - 100y).
const svg = (source, options) => render(source, { width: 100, height: 100, margin: 0, ...options }).svg;
const paths = (source, options) => [...svg(source, options).matchAll(/ d="([^"]*)"/g)].map((m) => m[1]);
const fails = (source, pattern) => assert.throws(() => render(source), (e) => e instanceof LimnError && pattern.test(e.message), source);

test('a square fills the frame', () => {
  assert.deepEqual(paths('draw square'), ['M0 100L100 100L100 0L0 0Z']);
});

test('comments and blank lines are ignored', () => {
  assert.deepEqual(paths('# hello\n\ndraw square # trailing\n'), ['M0 100L100 100L100 0L0 0Z']);
});

test('arithmetic follows the usual precedence', () => {
  assert.deepEqual(paths('draw line(0, 0, (1 + 2 * 3 - 1) / 6, -(-1) % 2)'), ['M0 100L100 0']);
});

test('| puts pictures side by side', () => {
  assert.deepEqual(paths('draw square | square'), ['M0 100L50 100L50 0L0 0ZM50 100L100 100L100 0L50 0Z']);
});

test('/ stacks pictures, first on top', () => {
  assert.deepEqual(paths('draw line(0, 0, 1, 0) / blank'), ['M0 50L100 50']);
});

test('/ binds tighter than |', () => {
  assert.deepEqual(paths('draw blank | line(0, 0, 1, 0) / blank'), ['M50 50L100 50']);
});

test('+ lays pictures over each other', () => {
  assert.deepEqual(paths('draw line(0, 0, 1, 0) + line(0, 1, 1, 1)'), ['M0 100L100 100M0 0L100 0']);
});

test('beside and above take an uneven split', () => {
  assert.deepEqual(paths('draw beside(blank, line(0, 0, 1, 0), 0.25)'), ['M25 100L100 100']);
  assert.deepEqual(paths('draw above(line(0, 0, 1, 0), blank, 0.25)'), ['M0 25L100 25']);
});

test('rot turns a quarter turn anticlockwise', () => {
  assert.deepEqual(paths('draw rot(line(0, 0, 1, 0))'), ['M100 100L100 0']);
  assert.deepEqual(paths('draw rot(line(0, 0, 1, 0), 2)'), ['M100 0L0 0']);
  assert.deepEqual(paths('draw rot(line(0, 0, 1, 0), -1)'), ['M0 0L0 100']);
});

test('turn, flip, flop, scale, zoom, move and place', () => {
  assert.deepEqual(paths('draw turn(line(0, 0.5, 1, 0.5), 90)'), ['M50 100L50 0']);
  assert.deepEqual(paths('draw turn(line(0, 0, 1, 0), 90, 0, 0)'), ['M0 100L0 0']);
  assert.deepEqual(paths('draw flip(line(0, 0, 0, 1))'), ['M100 100L100 0']);
  assert.deepEqual(paths('draw flop(line(0, 0, 1, 0))'), ['M0 0L100 0']);
  assert.deepEqual(paths('draw scale(line(0, 0, 1, 1), 0.5)'), ['M25 75L75 25']);
  assert.deepEqual(paths('draw zoom(line(0, 0, 1, 1), 0.5, 0, 0)'), ['M0 100L50 50']);
  assert.deepEqual(paths('draw move(line(0, 0, 0.5, 0), 0.5, 0.5)'), ['M50 50L100 50']);
  assert.deepEqual(paths('draw place(square, 0.5, 0, 0.5, 0.5)'), ['M50 100L100 100L100 50L50 50Z']);
});

test('grid, row and col count from the top left', () => {
  const corner = 'fn(i, j) => if i == 1 and j == 0 then line(0, 0, 1, 0) else blank';
  assert.deepEqual(paths(`draw grid(2, 2, ${corner})`), ['M50 50L100 50']);
  assert.deepEqual(paths('draw row([blank, line(0, 0, 1, 0)])'), ['M50 100L100 100']);
  assert.deepEqual(paths('draw col([line(0, 0, 1, 0), blank])'), ['M0 50L100 50']);
});

test('a circle is four curves', () => {
  const [d] = paths('draw circle()');
  assert.equal(d.match(/C/g).length, 4);
  assert.ok(d.startsWith('M100 50C') && d.endsWith('Z'));
});

test('ink: the innermost setting wins, and line width follows the frame', () => {
  const out = svg('draw stroke(stroke(square, "red") + square, "blue")');
  assert.match(out, /stroke="red"[^>]*>\n<path fill="none" stroke="blue"/);
  assert.match(svg('draw width(square, 0.1)'), /stroke-width="10"/);
  assert.match(svg('draw width(square, 0.1) | blank'), /stroke-width="7.07"/);
  assert.match(svg('draw solid(square, hsl(120, 0.5, 0.5))'), /<path fill="hsl\(120,50%,50%\)" d=/);
});

test('functions, recursion, local definitions and lists', () => {
  const source = `
    let fact(n) = if n <= 1 then 1 else n * fact(n - 1)
    let total = fold(fn(a, b) => a + b, 0, map(fn(x) => x * x, range(1, 4)))
    let twice(f) = fn(x) => f(f(x))
    let y = let half = fn(n) => if n < 1 then n else half(n / 2) in half(6)
    draw line(0, 0, fact(5) / 120, total / 14) + line(0, 0, twice(fn(x) => x / 2)(4), [0, y][1] / 0.75)
  `;
  assert.deepEqual(paths(source), ['M0 100L100 0M0 100L100 0']);
});

test('top-level definitions can come in any order', () => {
  assert.deepEqual(paths('draw p\nlet p = place(square, 0, 0, s, s)\nlet s = 0.5'), ['M0 100L50 100L50 50L0 50Z']);
});

test('a picture can refer to itself, and stops when too small to see', () => {
  const out = render('let p = square + scale(p, 0.5)\ndraw p', { width: 100, height: 100, margin: 0, detail: 10 });
  // 100, 50, 25, 12.5 are drawn; the 6.25 pixel copy becomes a dot.
  assert.equal(out.shapes, 5);
  assert.equal(out.svg.match(/L/g).length, 12);
});

test('pictures can refer to each other', () => {
  const out = render('let a = square + scale(b, 0.5)\nlet b = circle() + scale(a, 0.5)\ndraw a', { detail: 20 });
  assert.ok(out.shapes > 4);
});

test('a self-reference that never shrinks is stopped', () => {
  assert.equal(render('let p = square + turn(p, 10)\ndraw p').shapes, 401);
  fails('let p = p + p\ndraw p', /too many times/);
});

test('a picture-making function can call itself without a stopping case', () => {
  const out = render('let nest(n) = square + scale(nest(n + 1), 0.5)\ndraw nest(0)', { width: 100, height: 100, margin: 0, detail: 10 });
  assert.equal(out.shapes, 5);
  // The argument still counts: each level can look different.
  const widths = svg('let nest(n) = width(square, 0.1 + n / 10) + scale(nest(n + 1), 0.5)\ndraw nest(0)', { detail: 20 });
  assert.match(widths, /stroke-width="10"[^]*stroke-width="7.5"/);
});

test('a function with a stopping case stops there', () => {
  const source = 'let nest(n) = if n == 0 then square else square + scale(nest(n - 1), 0.5)\ndraw nest(2)';
  assert.equal(paths(source).join(''), 'M0 100L100 100L100 0L0 0ZM25 75L75 75L75 25L25 25ZM37.5 62.5L62.5 62.5L62.5 37.5L37.5 37.5Z');
});

test('functions that help each other draw can recurse too', () => {
  const source = 'let shrink(p) = scale(p, 0.5)\nlet a(n) = square + shrink(b(n))\nlet b(n) = circle() + shrink(a(n + 1))\ndraw a(0)';
  assert.ok(render(source, { detail: 20 }).shapes > 4);
});

test('number functions still recurse normally', () => {
  assert.deepEqual(paths('let fib(n) = if n < 2 then n else fib(n - 1) + fib(n - 2)\ndraw line(0, 0, fib(10) / 55, 1)'), ['M0 100L100 0']);
});

test('rand is repeatable for a seed', () => {
  const source = 'draw line(0, 0, rand(), rand(2, 3) - 2)';
  assert.equal(svg(source, { seed: 7 }), svg(source, { seed: 7 }));
  assert.notEqual(svg(source, { seed: 7 }), svg(source, { seed: 8 }));
});

test('errors say what went wrong and where', () => {
  fails('draw sqare', /don't know what "sqare" is \(line 1, column 6\)/);
  fails('draw 1 + square', /"\+" adds two numbers or lays one picture over another, but got a number and a picture \(line 1/);
  fails('draw scale(square)', /scale needs a number as its second argument \(line 1/);
  fails('draw scale(1, 2)', /scale needs a picture as its first argument, but got a number/);
  fails('let f(n) = f(n + 1)\ndraw f(0)', /calls itself too deeply/);
  fails('let f(a) = a\ndraw f(1, 2)', /f takes 1 argument, but got 2/);
  fails('let x = 1', /Nothing to draw/);
  fails('draw 3', /"draw" needs a picture, but got a number/);
  fails('draw stroke(square, "red\\" onload=\\"x")', /Unexpected character|not a colour/);
  fails('draw stroke(square, "<b>")', /not a colour/);
  fails('let x = x + 1\ndraw square + line(0, 0, x, x)', /adds two numbers/);
  fails('let a = 1\nlet a = 2\ndraw square', /"a" is defined twice \(line 2/);
  fails('draw (square', /Expected "\)" but found the end of the program/);
  fails('square', /Expected "let" or "draw" but found "square"/);
  fails('draw "open', /missing its closing quote/);
  fails('draw 1 / 0', /Division by zero/);
  fails('draw if 1 then square else blank', /"if" needs true or false/);
});

test('time is 0 unless given, and reading it marks the picture as animated', () => {
  assert.deepEqual(paths('draw line(0, 0, 1, time)'), ['M0 100L100 100']);
  assert.deepEqual(paths('draw line(0, 0, 1, time / 4)', { time: 2 }), ['M0 100L100 50']);
  assert.equal(render('draw line(0, 0, 1, time)').animated, true);
  assert.equal(render('draw square').animated, false);
  assert.equal(render('let time = 1\ndraw line(0, 0, 1, time)').animated, false);
  // A drawing function reads time only while it is drawn.
  assert.equal(render('let nest(n) = square + scale(turn(nest(n + 1), time), 0.5)\ndraw nest(0)').animated, true);
});

test('draw returns groups of path data that toSvg turns into a document', () => {
  const drawing = draw('draw stroke(square, "red") + solid(square, "blue")', { width: 10, height: 10, margin: 0 });
  assert.deepEqual(drawing.groups.map((g) => [g.stroke, g.fill]), [['red', 'none'], ['none', 'blue']]);
  assert.equal(toSvg(drawing), render('draw stroke(square, "red") + solid(square, "blue")', { width: 10, height: 10, margin: 0 }).svg);
});

test('parse returns a syntax tree', () => {
  const [def, draw] = parse('let f(x) = x\ndraw f(square)');
  assert.equal(def.t, 'def');
  assert.equal(def.value.t, 'fn');
  assert.equal(draw.value.t, 'call');
});

for (const { name, detail, group } of examples) {
  test(`example: ${name}`, () => {
    const source = readFileSync(new URL(`../examples/${name}.limn`, import.meta.url), 'utf8');
    const out = render(source, { width: 300, height: 300, detail });
    assert.ok(out.shapes > 10);
    assert.ok(out.svg.startsWith('<svg '));
    assert.equal(out.animated, group === 'Moving');
  });
}
