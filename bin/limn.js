#!/usr/bin/env node
// limn <file.limn> [-o out.svg] [--size 800] [--seed 1] [--time 0] [--detail 1.5] [--background "#fff"]

import { readFileSync, writeFileSync } from 'node:fs';
import { LimnError, render } from '../src/index.js';

const USAGE = `Usage: limn <file.limn> [options]

  -o, --out <file>        write the SVG here (default: print it)
      --size <px>         width and height of the page (default 800)
      --seed <n>          seed for rand() (default 1)
      --time <s>          value of "time", for a still of a moving picture (default 0)
      --detail <px>       stop self-referring pictures below this size (default 1.5)
      --background <css>  page colour (default: transparent)
`;

const args = process.argv.slice(2);
const options = {};
let input;
let output;

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  const value = () => {
    if (i + 1 >= args.length) fail(`${arg} needs a value`);
    return args[++i];
  };
  const number = () => {
    const n = Number(value());
    if (!Number.isFinite(n)) fail(`${arg} needs a number`);
    return n;
  };
  if (arg === '-h' || arg === '--help') { process.stdout.write(USAGE); process.exit(0); }
  else if (arg === '-o' || arg === '--out') output = value();
  else if (arg === '--size') options.width = options.height = number();
  else if (arg === '--seed') options.seed = number();
  else if (arg === '--time') options.time = number();
  else if (arg === '--detail') options.detail = number();
  else if (arg === '--background') options.background = value();
  else if (arg.startsWith('-')) fail(`Unknown option ${arg}`);
  else if (input) fail('Give one file at a time');
  else input = arg;
}

function fail(message) {
  process.stderr.write(`limn: ${message}\n`);
  process.exit(1);
}

if (!input) { process.stderr.write(USAGE); process.exit(1); }

let source;
try {
  source = readFileSync(input, 'utf8');
} catch {
  fail(`Cannot read ${input}`);
}

try {
  const { svg, shapes } = render(source, options);
  if (output) {
    writeFileSync(output, svg);
    process.stderr.write(`${output}: ${shapes} shapes\n`);
  } else {
    process.stdout.write(svg);
  }
} catch (e) {
  if (e instanceof LimnError) fail(`${input}: ${e.message}`);
  throw e;
}
