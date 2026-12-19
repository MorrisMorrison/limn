// Limn: source text in, SVG out.

import { LimnError } from './lex.js';
import { run } from './eval.js';
import { Canvas, DEFAULT_STYLE } from './pic.js';

export { LimnError } from './lex.js';
export { parse } from './parse.js';
export { run } from './eval.js';

const safeColour = (c) => c.replace(/[^#A-Za-z0-9(),.% -]/g, '');

/**
 * Run a Limn program and collect what it draws, without choosing an output format.
 *
 * @param {string} source
 * @param {object} [options]
 * @param {number} [options.width=800]   output width in pixels
 * @param {number} [options.height=800]  output height in pixels
 * @param {number} [options.margin=24]   empty border around the picture, in pixels
 * @param {string} [options.background]  page colour; omit for a transparent page
 * @param {number} [options.seed=1]      seed for rand()
 * @param {number} [options.time=0]      the value of `time`, in seconds
 * @param {number} [options.detail=1.5]  a self-referring picture stops once it is smaller than this many pixels
 * @returns {{ groups: {stroke: string, fill: string, width: string, d: string[]}[], shapes: number,
 *             animated: boolean, width: number, height: number, background?: string }}
 *   `groups` are runs of shapes sharing a style, in paint order; each `d` entry is SVG path data.
 *   `animated` says whether the program read `time`.
 */
export function draw(source, options = {}) {
  const { width = 800, height = 800, margin = 24, background, seed = 1, time = 0, detail = 1.5, maxShapes } = options;
  const info = { animated: false };
  const picture = run(source, { seed, time, info });
  const canvas = new Canvas({ detail: Math.max(0.25, detail), ...(maxShapes ? { maxShapes } : {}) });

  // The unit square, y pointing up, fitted inside the margins.
  const frame = [width - 2 * margin, 0, 0, -(height - 2 * margin), margin, height - margin];
  try {
    picture.draw(canvas, frame, DEFAULT_STYLE);
  } catch (e) {
    if (e instanceof RangeError) throw new LimnError('This picture nests too deeply to draw');
    throw e;
  }
  return { groups: canvas.groups, shapes: canvas.shapes, animated: info.animated, width, height, background };
}

/** Turn the result of draw() into an SVG document. */
export function toSvg({ groups, width, height, background }) {
  const paths = groups.map((g) => {
    const ink = g.stroke === 'none' ? '' : ` stroke="${g.stroke}" stroke-width="${g.width}"`;
    return `<path fill="${g.fill}"${ink} d="${g.d.join('')}"/>`;
  });
  const page = background ? `<rect width="${width}" height="${height}" fill="${safeColour(background)}"/>\n` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" stroke-linecap="round" stroke-linejoin="round">\n${page}${paths.join('\n')}\n</svg>\n`;
}

/**
 * Render a Limn program to an SVG string. Takes the same options as draw().
 *
 * @returns {{ svg: string, shapes: number, animated: boolean }}
 */
export function render(source, options = {}) {
  const drawing = draw(source, options);
  return { svg: toSvg(drawing), shapes: drawing.shapes, animated: drawing.animated };
}
