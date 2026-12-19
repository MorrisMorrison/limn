// Renders every example to examples/<name>.svg, for the README.

import { readFileSync, writeFileSync } from 'node:fs';
import { examples } from '../examples/index.js';
import { render } from '../src/index.js';

for (const { name, detail, still } of examples) {
  const source = readFileSync(new URL(`../examples/${name}.limn`, import.meta.url), 'utf8');
  const { svg, shapes } = render(source, { width: 600, height: 600, margin: 20, detail: detail ?? 2, time: still ?? 0, background: '#fbfaf7' });
  writeFileSync(new URL(`../examples/${name}.svg`, import.meta.url), svg);
  console.log(`${name}: ${shapes} shapes, ${Math.round(svg.length / 1024)} KB`);
}
