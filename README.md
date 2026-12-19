# Limn

A tiny programming language where every value is a picture, and a picture can be made of itself.

```
let spiral = square + zoom(turn(spiral, 7), 0.9)

draw spiral
```

That is a complete program. `spiral` is a square with a smaller, turned copy of `spiral` laid over it. Nothing says when to stop. A picture that mentions itself keeps going until it is too small to see.

| | | | |
|---|---|---|---|
| ![Spiral](examples/spiral.svg) | ![Tree](examples/tree.svg) | ![Fern](examples/fern.svg) | ![Gasket](examples/sierpinski.svg) |
| [spiral.limn](examples/spiral.limn) | [tree.limn](examples/tree.limn) | [fern.limn](examples/fern.limn) | [sierpinski.limn](examples/sierpinski.limn) |
| ![Autumn](examples/autumn.svg) | ![Truchet tiles](examples/truchet.svg) | ![Panes](examples/panes.svg) | ![Rings](examples/rings.svg) |
| [autumn.limn](examples/autumn.limn) | [truchet.limn](examples/truchet.limn) | [panes.limn](examples/panes.limn) | [rings.limn](examples/rings.limn) |

## Showcase

Each of these is a short program, most of them under fifteen lines. Click a name to read it, or open it in the [playground](https://morrismorrison.github.io/limn/).

| | | |
|---|---|---|
| ![Pythagoras tree](examples/pythagoras.svg) | ![Dragon curve](examples/dragon.svg) | ![Limit](examples/limit.svg) |
| **[Pythagoras tree](examples/pythagoras.limn)**: a square carrying two smaller squares, coloured by depth | **[Dragon curve](examples/dragon.limn)**: two turned copies of itself, inked so you can see each half is a whole dragon | **[Limit](examples/limit.limn)**: a quilt whose tiles halve again and again toward the border |
| ![Chair tiling](examples/chair.svg) | ![Snowflake](examples/koch.svg) | ![Hilbert curve](examples/hilbert.svg) |
| **[Chair tiling](examples/chair.limn)**: an L that splits into four L's and never repeats | **[Snowflake](examples/koch.limn)**: the Koch curve, drawn without drawing a single line | **[Hilbert curve](examples/hilbert.limn)**: one line through all 4,096 cells of a grid |

And [Bloom](examples/bloom.limn), seven circles in a circle, all the way down:

<img src="examples/bloom.svg" alt="Bloom" width="420">

Three more move. `time` is the number of seconds since the picture started, and anything can depend on it: [Turning](examples/turning.limn) winds a spiral of squares up and down, [Wind](examples/wind.limn) sends a gust through a tree, and [Unfold](examples/unfold.limn) folds a straight line into the dragon curve and back. Press Play in the playground to watch them.

| | | |
|---|---|---|
| ![Turning](examples/turning.svg) | ![Wind](examples/wind.svg) | ![Unfold](examples/unfold.svg) |

Limn has no dependencies. It needs Node 20 or newer, or any modern browser.

## Try it

```sh
node bin/limn.js examples/tree.limn -o tree.svg
```

| Option | What it does | Default |
|---|---|---|
| `-o`, `--out <file>` | Write the SVG to a file instead of printing it | print |
| `--size <px>` | Width and height of the page | 800 |
| `--seed <n>` | Seed for `rand()`. The same seed always gives the same picture | 1 |
| `--time <s>` | The value of `time`, for a still of a moving picture | 0 |
| `--detail <px>` | A picture that contains itself stops below this size | 1.5 |
| `--background <css>` | Page colour | transparent |

Or use the **[playground](https://morrismorrison.github.io/limn/)**: program on the left, drawing on the right, redrawn as you type. Nothing to install. "Copy link" gives you a link with the whole program in it.

The playground is [index.html](index.html) in this repo. It loads the interpreter as plain ES modules, so to run it locally, open it through any static file server rather than straight from disk.

From JavaScript:

```js
import { render } from './src/index.js';

const { svg, shapes } = render('draw square | circle()', { width: 400, height: 400 });
```

`draw(source, options)` returns the shapes as groups of SVG path data instead, for painting somewhere other than an SVG file. The playground uses it to paint a canvas.

## The idea

A picture is a function that is waiting for a frame. Give it a frame (a rectangle, or any slanted, stretched version of one) and it draws itself to fit. So a picture has no size and no position of its own. `a | b` does not move anything. It hands `a` the left half of its frame and `b` the right half.

Because pictures only ever receive frames, they nest for free, and a picture nested in itself is no different. The one extra rule is the stopping one: when a self-containing picture's frame gets smaller than `detail` pixels, it is drawn as a single dot instead.

That dot is enough to draw things on its own. This program never names a shape:

```
let gasket = place(gasket, 0.25, 0.5, 0.5, 0.5)
           + place(gasket, 0,    0,   0.5, 0.5)
           + place(gasket, 0.5,  0,   0.5, 0.5)

draw gasket
```

Three half-size copies of itself, and nothing else. The dots are the drawing.

Functions that draw get the same deal. A function that returns a picture can call itself with no stopping case, and the argument can change on the way down:

```
let nest(n) = stroke(square + scale(turn(nest(n + 1), 9), 0.85), hsl(n * 12))

draw nest(0)
```

## The language

A program is a list of definitions and at least one `draw`.

```
# A comment runs to the end of the line.

let size = 0.5                       # a value
let twice(p) = p | p                 # a function
let wide = twice(square)

draw wide / scale(circle(), size)    # what ends up on the page
```

Top-level definitions can come in any order. Inside a frame, `(0, 0)` is the bottom left corner and `(1, 1)` the top right. Angles are in degrees, anticlockwise.

**Three operators work on pictures:**

| | | |
|---|---|---|
| `a \| b` | `a` beside `b` | |
| `a / b` | `a` above `b` | binds tighter than `\|`, like division |
| `a + b` | `a` with `b` laid over it | |

**Expressions**

```
if n == 0 then blank else square     # both branches are required
fn(x) => x * 2                       # a function without a name
let half = n / 2 in half * half      # a local definition
[1, 2, 3][0]                         # lists, counted from 0
a and b, a or b, not a
```

A function that works out a number needs a stopping case when it calls itself, as in any language. A function that draws does not.

### Words

**Shapes**

| | |
|---|---|
| `square` | The outline of the frame |
| `blank` | Nothing |
| `line(x, y, x, y, …)` | A line through two or more points |
| `poly(x, y, x, y, …)` | A closed shape through three or more points |
| `circle(cx, cy, r)` | A circle. `circle()` fills the frame |
| `arc(cx, cy, r, from, to)` | Part of a circle, between two angles |
| `curve(x, y, …)` | A start point, then three points for each cubic curve |

**Arranging**

| | |
|---|---|
| `beside(a, b, split)` | Like `a \| b`, with `a` taking `split` of the width |
| `above(a, b, split)` | Like `a / b`, with `a` taking `split` of the height |
| `over(a, b, …)` | Like `a + b` for any number of pictures |
| `row(list)`, `col(list)`, `all(list)` | A list of pictures side by side, stacked, or overlaid |
| `grid(cols, rows, f)` | A grid where cell `(i, j)` is `f(i, j)`, counted from the top left |
| `place(p, x, y, w, h)` | Draw `p` in a rectangle of the frame |

**Changing**

| | |
|---|---|
| `rot(p)`, `rot(p, n)` | Quarter turns anticlockwise. The frame stays a frame |
| `turn(p, degrees)` | Turn about the centre, or about `(px, py)` with two more numbers |
| `flip(p)`, `flop(p)` | Mirror left to right, top to bottom |
| `scale(p, s)`, `scale(p, sx, sy)` | Resize about the centre |
| `zoom(p, s, px, py)` | Resize about a point |
| `move(p, dx, dy)` | Shift |
| `affine(p, a, b, c, d, e, f)` | Any affine map: `x' = ax + cy + e`, `y' = bx + dy + f` |

**Ink**

| | |
|---|---|
| `stroke(p, colour)` | Line colour. `"none"` for no line |
| `fill(p, colour)` | Fill colour |
| `solid(p, colour)` | Fill with no outline |
| `width(p, w)` | Line width, in the frame's own units, so lines thin out as pictures shrink |
| `hsl(hue, saturation, lightness)` | A colour. Hue in degrees, the others from 0 to 1 |

Colours are CSS colours in quotes: `"#24508a"`, `"tomato"`. The innermost setting wins.

**Numbers and lists**

`+ - * / %`, comparisons, `sin cos sqrt abs floor round min max pow`, `pi`, `time`, `rand()`, `rand(lo, hi)`, `range(n)`, `range(from, to)`, `len(xs)`, `map(f, xs)`, `fold(f, start, xs)`, `repeat(n, f, x)`.

## How it works

About 950 lines in [src/](src):

| File | Job |
|---|---|
| [lex.js](src/lex.js) | Text to tokens |
| [parse.js](src/parse.js) | Tokens to a syntax tree |
| [eval.js](src/eval.js) | Runs the tree. Returns one picture |
| [pic.js](src/pic.js) | Pictures, frames, and the canvas that collects SVG paths |
| [builtins.js](src/builtins.js) | The words above |
| [index.js](src/index.js) | `draw` and `render`: source in, shapes or SVG out |

Two decisions keep it small.

**Every shape is a path of straight lines and cubic curves.** Those survive any affine map unchanged: transform the points and you have transformed the shape. A circle is four curves, so a squashed, slanted circle needs no special case.

**Self-reference is resolved late.** Top-level definitions are worked out the first time they are needed. If one is needed while it is still being worked out, it is referring to itself, and gets a placeholder picture that looks the real one up when it is drawn. By then the definition is finished.

Functions work the same way, with one extra step. Before a top-level function calls itself, Limn reads its body to see whether it plainly makes a picture: it ends in `|`, a picture word like `stroke` or `move`, or a `+` or `/` with a picture on one side. If so, the inner call becomes a placeholder too, and only runs if its frame is big enough to see. If Limn cannot tell, the call runs straight away, as it would in any language.

## Limits

- A picture stops at 300,000 shapes, with an error that says so.
- A self-reference that never shrinks, like `let p = square + turn(p, 10)`, stops quietly after 400 levels.
- Only top-level pictures and functions can refer to themselves this way. A function defined with `fn` or a local `let` needs a stopping case.
- A drawing function's inner calls run while the picture is drawn. If they use `rand()`, changing `detail` can change which random numbers they get.
- A moving picture is redrawn from scratch every frame. There is no animated SVG export.
- No text, no gradients, no clipping.

## Development

```sh
npm test            # node --test, no dependencies to install
npm run examples    # re-render examples/*.svg
```

## License

[MIT](LICENSE)
