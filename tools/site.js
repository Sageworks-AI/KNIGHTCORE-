/* Puts together what is shown on the web: the pages, and the parts of the engine they load. Nothing is built, only copied.
 *   node tools/site.js out                                    the folder out, ready for any static server, or to zip for itch.io
 *   node tools/site.js out --url https://name.github.io/repo/  the same, and links to the front page show a picture and a sentence
 * It stops if a page or a module names a file that is not in the folder.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = fileURLToPath(new URL('..', import.meta.url)), PICTURE = 'docs/pictures/front-page.jpg';
export const PARTS = ['index.html', 'index.js', 'core', 'view-3d', 'view-svg', 'demos', 'examples', 'vendor', 'LICENSE', 'NOTICE', PICTURE];

const all = dir => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? all(p) : [p]; });

/** Everything that a page or a module in this folder names and that is not there: [[file, name]]. */
export function missing(out) {
  const gone = [];
  for (const f of all(out)) {
    if (!/\.(html|js|css)$/.test(f) || f.includes(join('vendor', 'three'))) continue;
    const text = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''), names = [];
    if (f.endsWith('.css')) names.push(...[...text.matchAll(/url\(['"]?([^'")]+)/g)].map(m => m[1]));
    else names.push(...[...text.matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)].map(m => m[1]), ...(f.endsWith('.html') ? [...text.matchAll(/(?:href|src)="([^"#?${]+)/g)].map(m => m[1]) : []));
    for (const n of names) if (!/^(https?|data|mailto):/.test(n) && !(existsSync(resolve(dirname(f), n)) && statSync(resolve(dirname(f), n)).isFile())) gone.push([relative(out, f), n]);
  }
  return gone;
}

export function site(out, url) {
  if (existsSync(out) && readdirSync(out).length) throw new Error(`${out} is not empty. Name a new folder.`);
  for (const p of PARTS) { if (!existsSync(join(HOME, p))) throw new Error(`${p} is missing, and the site needs it.`); mkdirSync(dirname(join(out, p)), { recursive:true }); cpSync(join(HOME, p), join(out, p), { recursive:true }); }
  if (url) {
    const page = join(out, 'index.html'), html = readFileSync(page, 'utf8'), base = url.replace(/\/*$/, '/'), of = re => html.match(re)?.[1] || '';
    const tags = { 'og:type':'website', 'og:url':base, 'og:title':of(/<title>([^<]*)/), 'og:description':of(/name="description" content="([^"]*)"/), 'og:image':base + PICTURE };
    writeFileSync(page, html.replace('</head>', Object.entries(tags).map(([k, v]) => `<meta property="${k}" content="${v}">\n`).join('') + '<meta name="twitter:card" content="summary_large_image">\n</head>'));
  }
  const gone = missing(out); if (gone.length) throw new Error('Not in the site:\n' + gone.map(([f, n]) => `  ${f} names ${n}`).join('\n'));
  return all(out).length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [out, flag, url] = process.argv.slice(2);
  if (!out || (flag && (flag !== '--url' || !/^https:\/\//.test(url || '')))) { console.error('node tools/site.js out [--url https://...]'); process.exit(1); }
  try { console.log(`${site(resolve(out), url)} files in ${out}`); } catch (e) { console.error(e.message); process.exit(1); }
}
