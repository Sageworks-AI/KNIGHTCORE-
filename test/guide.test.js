// Every code sample in the README and the guide runs. The pages among them run in a page that is only made of words: no picture, but every import, name and field is real. There is no WebGL here, so a 3D fight is set up and played, and not drawn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { KNIGHTS, MONSTERS } from '../index.js';

const HOME = new URL('../', import.meta.url), read = f => readFileSync(new URL(f, HOME), 'utf8');
register('data:text/javascript,' + encodeURIComponent(`export const resolve = (name, at, next) => name === 'three' ? { url:${JSON.stringify(new URL('vendor/three/three.module.js', HOME).href)}, shortCircuit:true } : next(name, at);`));

// ── a page made of words ──
const page = { frames:[], drawn:[], found:new Map() };
function thing() {
  const kids = new Map(), at = new Map(), g = new Proxy({}, { get:(o, k) => k in o ? o[k] : (...a) => { if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) throw new Error(`${k} was given ${a}`); page.drawn.push(k); }, set:(o, k, v) => { o[k] = v; return true; } });
  return { style:{}, dataset:{}, children:[], classList:{ add() {}, toggle() {}, remove() {} }, clientWidth:800, clientHeight:400, append() {}, appendChild(e) { this.children.push(e); return e; }, remove() {}, insertAdjacentHTML() {}, addEventListener() {}, setAttribute(k, v) { at.set(k, v); if (/NaN|undefined/.test(v)) throw new Error(`${k}="${v}"`); page.drawn.push(k); }, getAttribute:k => at.get(k) ?? null, removeAttribute() {},
    querySelector(q) { if (!kids.has(q)) kids.set(q, thing()); return kids.get(q); }, querySelectorAll:() => [], getContext:kind => kind === '2d' ? g : null, getBoundingClientRect:() => ({ left:0, top:0, width:800, height:400 }) };
}
Object.assign(globalThis, { location:{ search:'', href:'http://localhost/' }, matchMedia:() => ({ matches:false, addEventListener() {} }), devicePixelRatio:1, innerWidth:800, innerHeight:400, addEventListener() {}, requestAnimationFrame:f => page.frames.push(f), ResizeObserver:class { observe() {} } });
globalThis.document = { styleSheets:[], head:thing(), body:thing(), createElement:thing, createElementNS:thing, addEventListener() {}, querySelectorAll:() => [], querySelector:q => /^link/.test(q) ? null : page.found.get(q) || page.found.set(q, thing()).get(q) };

// ── the samples ──
const samples = f => [...read(f).matchAll(/^```(js|html)\n([\s\S]*?)^```$/gm)].map(([, kind, text], i) => ({ name:`${f}, sample ${i + 1}: ${text.trim().split('\n').find(l => /title|import/.test(l))?.trim().slice(0, 70)}`, kind, text }));
let runs = 0;
async function run(code) {
  for (const [, from] of code.matchAll(/from '([^']+)'/g)) assert(['./index.js', './view-3d/index.js', './view-svg/index.js'].includes(from), `${from} is not a way in`);
  const said = [], log = console.log, error = console.error; console.log = (...a) => said.push(a.join(' ')); console.error = () => {};               // three.js says that there is no WebGL
  try { await import('data:text/javascript,' + encodeURIComponent(code.replace(/from '\.\//g, `from '${HOME.href}`) + `\n// ${runs++}`)); } finally { console.log = log; console.error = error; } return said;
}
for (const f of ['README.md', 'docs/guide.md']) for (const s of samples(f)) test(s.name, async () => {
  page.frames = []; page.drawn = []; page.found.clear();
  if (s.kind === 'js') { const said = await run(s.text); if (!s.text.startsWith('// page')) assert(said.length, 'it says something'); for (const l of said) assert(!/undefined|NaN|null|\[object/.test(l), l); return; }
  const map = s.text.match(/<script type="importmap">(.*?)<\/script>/)?.[1]; if (map) for (const u of Object.values(JSON.parse(map).imports)) assert(existsSync(new URL(u, HOME)), u);
  await run(s.text.match(/<script type="module">([\s\S]*?)<\/script>/)[1]); if (/view-3d/.test(s.text)) { assert(map, 'it says where three.js is'); return; }
  for (let i = 1, t = performance.now(); i <= 90; i++) for (const go of page.frames.splice(0)) go(t + i * 50); assert(page.drawn.length > 500, `${page.drawn.length} things drawn`); assert(page.frames.length, 'and it goes on');
});

test('the guide names everybody who can fight, and what they are', () => {
  const rows = read('docs/guide.md').split('\n').filter(l => /^\|( \| \|)? `/.test(l)).join('\n');
  for (const d of KNIGHTS) assert.match(rows, new RegExp(`\`${d.id}\` \\| ${{ light:'swift' }[d.cls] || d.cls}, ${d.el}`)); for (const d of MONSTERS) assert.match(rows, new RegExp(`\`${d.id}\` \\| ${d.els[0]} and ${d.els[1]}`));
});
test('every link between the files leads somewhere', () => {
  const mds = ['README.md', 'vendor/README.md', 'examples/first-pack/README.md', ...readdirSync(new URL('docs/', HOME)).filter(f => f.endsWith('.md')).map(f => `docs/${f}`)], slug = t => t.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');
  for (const f of mds) for (const [, to] of read(f).replace(/^```[\s\S]*?^```$/gm, '').matchAll(/\]\(([^)\s]+)\)/g)) { if (/^https?:/.test(to)) continue; const [path, part] = to.split('#'), at = new URL(path || f.split('/').pop(), new URL(f, HOME)); assert(existsSync(at), `${f}: ${to}`); if (part) assert(readFileSync(at, 'utf8').split('\n').some(l => /^#+ /.test(l) && slug(l.replace(/^#+ /, '')) === part), `${f}: ${to}`); }
});
test('the pages take nothing from another host, and all they name is here', () => {
  const pages = ['index.html', ...['demos', 'examples/first-pack'].flatMap(d => readdirSync(new URL(d + '/', HOME)).filter(f => f.endsWith('.html')).map(f => `${d}/${f}`))]; assert(pages.length > 6);
  for (const f of pages) {
    const t = read(f).replace(/<a [^>]*>/g, ''), at = new URL(f, HOME); for (const [u] of t.matchAll(/https?:\/\/[^\s"'`)]+/g)) assert.equal(u, 'http://www.w3.org/2000/svg', f);
    for (const [, u] of read(f).matchAll(/(?:href|src)="([^"#$?{]+)["?]/g)) if (!/^(https?|data):/.test(u)) { assert(!u.startsWith('/'), `${f}: ${u} is not relative`); assert(existsSync(new URL(u, at)), `${f}: ${u}`); }
  }
  for (const [, u] of read('vendor/fonts/fonts.css').matchAll(/url\(([^)]+)\)/g)) assert(existsSync(new URL('vendor/fonts/' + u, HOME)) && existsSync(new URL('vendor/fonts/' + u.split('/')[0] + '/OFL.txt', HOME)), u); assert(existsSync(new URL('vendor/three/LICENSE', HOME)));
});
