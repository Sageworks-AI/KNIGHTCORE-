// core is pure, and three.js stays inside view-3d.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const files = dir => readdirSync(new URL(`../${dir}/`, import.meta.url)).map(f => [`${dir}/${f}`, readFileSync(new URL(`../${dir}/${f}`, import.meta.url), 'utf8')]);
const bare = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const imports = s => [...bare(s).matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)].map(m => m[1]);

for (const [name, src] of files('core')) test(`${name} touches no page, no clock, no chance of its own`, () => {
  const found = bare(src).match(/\b(document|window|globalThis|navigator|performance|Date|setTimeout|setInterval|requestAnimationFrame)\b\s*[.(]|Math\.random/);
  assert.equal(found && found[0], null);
  for (const i of imports(src)) assert.match(i, /^\.\/[a-z-]+\.js$/, 'core imports only core');
});
for (const [name, src] of files('view-svg')) test(`${name} does without three.js`, () => { for (const i of imports(src)) assert.match(i, /^(\.\/|\.\.\/core\/)/); });
for (const [name, src] of files('view-3d')) test(`${name} imports only three.js, core and its own folder`, () => { for (const i of imports(src)) assert.match(i, /^(three$|\.\/|\.\.\/core\/)/); });
