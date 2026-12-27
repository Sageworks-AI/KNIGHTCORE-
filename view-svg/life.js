/* Who is where, on a drawn map. A knight is a round token and a monster a square one set on its corner, in the colours of their elements.
 *   const people = lifeView(svg, life, page);  people.draw();      // after drawMap, and again on every frame
 *   token(def)      the same token as text, for a list
 *   youView(svg, dungeon, page).draw(you)      where you are and which way you face, while you walk (core/walk.js). Null hides it
 * It also draws what the elements do on the road, what fights left on the floors, traps that go off (an outline that fills while one gives its warning, and is full when it strikes), and a ring round every room with a fight in it. Rings of fire that are about to fall are dashed circles, and a dome is a whole one, at least as wide as shows round the token.
 * It reads the life of the dungeon (core/life.js) and never changes it.
 */
import { ELEMENTS } from '../core/elements.js';
import { corridorOf, onMapOf, passageOf, roadOf } from '../core/passages.js';
import { FLOOR, cornersOf, onMap } from '../core/room.js';
import { along, partOf, trapsOn } from '../core/traps.js';
import { sliceOf } from './room.js';

const NS = 'http://www.w3.org/2000/svg', R = 6, f = v => v.toFixed(2), tint = el => (ELEMENTS[el] || { color:'#d8cfa8' }).color;
/** How large a token is. With metrics a monster has a size: the area of the token goes with its height, so a small one can still be read. */
export const sizeOf = (def, size = 0) => size ? Math.sqrt(size) * (def.boss ? 1.35 : 1) : def.boss ? 1.7 : 1;
const MADE = { claw:'#1c1412', dent:'#1c1412', gouge:'#1c1412', steam:'#e6eef4', live:'#8fd8ff', blaze:'#ff9a3a', sheet:'#2c4a78', mud:'#6b4a2c' }, THIN = ['slash', 'claw', 'gouge'];   // marks that are not an element
/** One token round (0, 0). Two elements share a monster's. */
export function token(def) {
  const a = tint(def.el || def.els[0]), b = tint(def.el || def.els[1]), glyph = ELEMENTS[def.el || def.els[0]].glyph, q = R * 1.18;
  const body = def.cls ? `<circle r="${R}" fill="#0a0f1c" stroke="#f4ecd2" stroke-width="2.2"/><circle r="${R}" fill="${a}" fill-opacity=".3" stroke="${a}" stroke-width="1.1"/>`
    : `<path d="M0 ${-q}L${q} 0L0 ${q}L${-q} 0Z" fill="#12060a" stroke="#07060c" stroke-width="2.6"/><path d="M0 ${-q}L${-q} 0L0 ${q}" fill="${a}" fill-opacity=".34" stroke="${a}" stroke-width="1.5"/><path d="M0 ${-q}L${q} 0L0 ${q}" fill="${b}" fill-opacity=".34" stroke="${b}" stroke-width="1.5"/>`;
  return `${body}<path d="${glyph}" transform="scale(.36) translate(-12 -12)" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
}

export function lifeView(svg, life, page = life.field) {
  const { rooms, floor = 0, index = 0 } = page, here = a => a.page === index;
  svg.querySelector('.life')?.remove();
  const make = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  const top = make('g', { class:'life', 'pointer-events':'none' }, svg), [ground, air, rings, bodies] = ['ground', 'air', 'rings', 'bodies'].map(() => make('g', {}, top));
  const pool = (box, tag, still = {}) => { const had = []; return n => { while (had.length < n) had.push(make(tag, still, box)); had.forEach((e, i) => e.setAttribute('visibility', i < n ? 'visible' : 'hidden')); return had; }; };
  const spots = pool(ground, 'circle'), fields = pool(air, 'circle'), seeds = pool(air, 'circle', { r:1.6, fill:tint('nature') }), snares = pool(ground, 'path', { 'stroke-linejoin':'round' }), lines = pool(air, 'path', { fill:'none', 'stroke-linecap':'round' }), hoops = pool(ground, 'circle', { fill:'none', 'stroke-width':1.6 });
  const ring = rooms.map(r => { const g = make('g', { visibility:'hidden' }, rings), pts = cornersOf(r, r.outer / r.radius * 1.14).map(v => `${f(v.x)},${f(v.z)}`).join(' ');
    make('polygon', { points:pts, fill:'none', stroke:'#2a0806', 'stroke-width':4.5, 'stroke-linejoin':'round' }, g); make('polygon', { points:pts, fill:'none', stroke:'#ff6a48', 'stroke-width':2, 'stroke-linejoin':'round' }, g);
    make('path', { d:'M-5 -5L5 5M5 -5L-5 5M-5.6 2L-2 5.6M5.6 2L2 5.6', transform:`translate(0 ${f(-r.outer * 1.14 - 6)})`, stroke:'#ffd9b0', 'stroke-width':1.8, 'stroke-linecap':'round' }, g); return g; });
  const tokens = new Map(), tokenOf = a => tokens.get(a) || (a => { const g = make('g', {}, bodies); g.innerHTML = token(a.def); const t = { g, bar:make('circle', { r:R + 2.6, fill:'none', stroke:'#58c46a', 'stroke-width':1.5, pathLength:100, transform:'rotate(-90)' }, g) }; tokens.set(a, t); return t; })(a);

  /** Where somebody is on the drawing. In a dungeon after a plan a corridor has the shape of its passage, and whoever is on the way is on that line. */
  const spot = a => {
    const { rooms:all, plan } = life.field; if (!plan || a.room !== null || a.stairs || a.fellAt !== null || a.from === null) return a; const was = trips.get(a), way = was && was.p && (was.p.a === a.from && was.p.b === a.to || was.p.b === a.from && was.p.a === a.to) && was.doors[0] === all[was.p.a].doors && was.doors[1] === all[was.p.b].doors ? was : null;
    const c = way ? null : corridorOf(life.field, a.from, a.to), p = way ? way.p : c && passageOf(life.field, c); if (!p) return a; if (!way) trips.set(a, { p, doors:[all[p.a].doors, all[p.b].doors] }); const [x, y] = onMapOf(all, p).place(roadOf(all, p, a), 0, p.twin ? a.id % 2 : 0); return { x, y };
  }, trips = new WeakMap();
  /** Tokens in one room step aside for each other, so everybody can be seen. Only the picture moves. */
  function apart(L) {
    const P = L.map(a => ({ ...(({ x, y }) => ({ x, y }))(spot(a)), room:here(a) ? a.room : null, r:R * sizeOf(a.def, a.unit.size) }));
    for (let n = 0; n < 6; n++) P.forEach((p, i) => { if (p.room !== null) for (const q of P.slice(i + 1)) if (q.room === p.room) { const x = q.x - p.x || 0.1, y = q.y - p.y, d = Math.hypot(x, y), k = ((p.r + q.r) * 0.95 - d) / d / 2; if (k > 0) { p.x -= x * k; p.y -= y * k; q.x += x * k; q.y += y * k; } } });
    return P;
  }
  function draw() {
    rooms.forEach((r, i) => { const on = life.fighting(r.id); ring[i].setAttribute('visibility', on ? 'visible' : 'hidden'); if (on) ring[i].setAttribute('transform', `translate(${f(r.x)} ${f(r.y)})`); });
    const M = rooms.map(r => life.scenes[r.id]).flatMap(s => s.marks.filter(m => !m.wall).map(m => ({ m, r:s.room }))), S = spots(M.length);
    M.forEach(({ m, r }, i) => { const p = onMap(r, m.x, m.z), e = S[i]; e.setAttribute('cx', f(p.x)); e.setAttribute('cy', f(p.y)); e.setAttribute('r', f(m.size * r.outer * FLOOR / r.radius * (THIN.includes(m.kind) ? 0.35 : 0.8))); e.setAttribute('fill', MADE[m.kind] || (m.kind === 'slash' ? '#d8cfa8' : tint(m.kind))); e.setAttribute('fill-opacity', f(Math.max(0, 1 - m.t / m.life) * 0.42)); });
    const H = rooms.flatMap(r => { const s = life.scenes[r.id], k = r.outer * FLOOR / r.radius; return [...(s.rings || []).flatMap(q => q.rings.map(d => ({ r, x:q.x, z:q.z, d:d * k }))), ...s.units.filter(u => u.dome).map(u => ({ r, x:u.x, z:u.z, d:Math.max(u.dome.R * k, R * sizeOf(u.def, u.size) * 1.7), whole:1 }))]; }), HO = hoops(H.length);
    H.forEach(({ r, x, z, d, whole }, i) => { const p = onMap(r, x, z); for (const [a, v] of Object.entries({ cx:f(p.x), cy:f(p.y), r:f(d), stroke:whole ? '#ffd9a0' : '#ff8a3a', 'stroke-dasharray':whole ? 'none' : '3 2' })) HO[i].setAttribute(a, v); });
    const T = rooms.flatMap(r => trapsOn(life.scenes[r.id]).filter(s => s.is === 'warn' || s.is === 'on').map(s => ({ s, r }))), N = snares(T.length * 3);
    T.forEach(({ s, r }, i) => { const k = r.outer * FLOOR / r.radius, now = s.is === 'on', whole = sliceOf(s.trap, k), part = now ? partOf(s) : { slice:s.trap.slice, reach:s.trap.reach * along(s) }; [[whole, 'none', '#050408', 2.6], [whole, 'none', '#fff3d6', 1.2], [sliceOf(s.trap, k, part), '#fff3d6', 'none', 0]].forEach(([d, fill, stroke, w], j) => { const e = N[i * 3 + j]; for (const [a, v] of Object.entries({ d, fill, stroke, 'stroke-width':w, 'fill-opacity':now ? 0.8 : 0.45, transform:`translate(${f(r.x)} ${f(r.y)})` })) e.setAttribute(a, v); }); });
    const C = life.actors.filter(a => a.cast && here(a)), F = fields(C.length); C.forEach((a, i) => { const e = F[i], o = spot(a); e.setAttribute('cx', f(o.x)); e.setAttribute('cy', f(o.y)); e.setAttribute('r', f(a.body.stats.reach)); for (const k of ['fill', 'stroke']) e.setAttribute(k, tint(a.cast)); e.setAttribute('fill-opacity', '.13'); e.setAttribute('stroke-opacity', '.6'); });
    const near = life.air.seeds.filter(s => s.floor === floor), D = seeds(near.length); near.forEach((s, i) => { D[i].setAttribute('cx', f(s.x)); D[i].setAttribute('cy', f(s.y)); });
    const drawn = life.air.marks.filter(m => m.floor === floor), P = lines(drawn.length); drawn.forEach((m, i) => { P[i].setAttribute('d', m.d); P[i].setAttribute('stroke', tint(m.el)); P[i].setAttribute('stroke-width', m.width); P[i].setAttribute('opacity', f(Math.max(0, m.life / m.full))); });
    const L = life.actors.filter(a => here(a) && !(a.fellAt !== null && a.room === null)), at = apart(L); for (const { g } of tokens.values()) g.setAttribute('visibility', 'hidden');
    L.forEach((a, i) => {
      const { g, bar } = tokenOf(a), down = a.fellAt !== null; g.setAttribute('visibility', 'visible');
      g.setAttribute('transform', `translate(${f(at[i].x)} ${f(at[i].y)}) scale(${sizeOf(a.def, a.unit.size).toFixed(3)})`); g.setAttribute('opacity', down ? 0.35 : 1);
      const part = Math.max(0, a.unit.life / a.unit.max); bar.setAttribute('stroke-dasharray', `${f(part * 100)} 100`); bar.setAttribute('stroke', part < 0.35 ? '#ff5a4a' : '#58c46a');
    });
  }
  draw(); return { draw };
}

export function youView(svg, dungeon, page) {
  svg.querySelector('.you')?.remove(); const e = document.createElementNS(NS, 'path'); svg.appendChild(e);
  for (const [k, v] of Object.entries({ class:'you', d:'M0 -10L7 7L0 3L-7 7Z', fill:'#fff', stroke:'#07060c', 'stroke-width':2, 'paint-order':'stroke', 'pointer-events':'none', visibility:'hidden' })) e.setAttribute(k, v);
  return { draw(you) { const r = you && dungeon.rooms[you.room], on = r && r.page === page.index; e.setAttribute('visibility', on ? 'visible' : 'hidden'); if (!on) return; const p = you.passage ? (([x, y]) => ({ x, y }))(onMapOf(dungeon.rooms, you.passage).place(you.s, you.off, you.side)) : onMap(r, you.x, you.z); e.setAttribute('transform', `translate(${f(p.x)} ${f(p.y)}) rotate(${f(-you.look * 180 / Math.PI)})`); } };
}
