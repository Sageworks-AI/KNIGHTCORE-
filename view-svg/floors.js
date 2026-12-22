/* Floors, from outside.
 *   const steps = stairsView(svg, dungeon, page);  steps.draw();     // on a drawn map: where its stairs are, and the rooms of other floors that pass over them
 *   const stack = stackView(svg, life, { active, onPick });  stack.draw();   // every floor at once, one over the other, turning
 * A floor may have many pages (core/growth.js). Those that sleep are drawn dark, in one piece, and stack.stale says that it is time for a new view.
 * Both read core/layers.js and never change it. Call draw() on every frame.
 */
import { cornersOf, onMap, wayBetween } from '../core/room.js';
import { discOf, seenFrom } from '../core/layers.js';
import { ELEMENTS } from '../core/elements.js';

const NS = 'http://www.w3.org/2000/svg', f = v => v.toFixed(2), deg = q => f(q * 180 / Math.PI), GOLD = '#ffd98a';
const make = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
const shape = (r, grow) => cornersOf(r, r.outer / r.radius * grow).map(v => `${f(v.x)},${f(v.z)}`).join(' '), show = (e, on) => e.setAttribute('visibility', on ? 'visible' : 'hidden');

export function stairsView(svg, dungeon, { floor, index }) {
  svg.querySelector('.stairs')?.remove(); const top = make('g', { class:'stairs', 'pointer-events':'none' }, svg);
  const list = (dungeon.stairs || []).filter(s => [s.a, s.b].some(id => dungeon.rooms[id].page === index)).map(s => {
    const [here, there] = [s.a, s.b].map(id => dungeon.rooms[id]).sort((p, q) => (q.floor === floor) - (p.floor === floor)), ghost = make('g', {}, top), g = make('g', {}, top);
    make('polygon', { points:shape(there, 1), fill:there.tint, 'fill-opacity':0.1, stroke:GOLD, 'stroke-opacity':0.75, 'stroke-width':1.3, 'stroke-dasharray':'3 3' }, ghost);
    make('text', { 'text-anchor':'middle', y:3, 'font-size':9, fill:GOLD, stroke:'#07060c', 'stroke-width':2.4, 'paint-order':'stroke', 'font-family':'Share Tech Mono,monospace' }, ghost).textContent = `${here.stair.down ? '▼' : '▲'} floor ${there.floor + 1}`;
    const glow = make('circle', { r:9, fill:GOLD, 'fill-opacity':0.35 }, g); make('circle', { r:5.6, fill:'#0b0812', stroke:'#8a7a5a', 'stroke-width':1.2 }, g); const steps = make('path', { d:here.stair.down ? 'M-3.6 -2.4h2.4v2h2.4v2h2.4v2' : 'M-3.6 2.8h2.4v-2h2.4v-2h2.4v-2', fill:'none', 'stroke-width':1.4 }, g);
    return { s, here, there, ghost, g, glow, steps };
  });
  function draw() {
    for (const { s, here, there, ghost, g, glow, steps } of list) {
      const p = onMap(here, here.stair.x, here.stair.z), q = seenFrom(dungeon, floor, there), far = Math.hypot(q.x - here.x, q.y - here.y);
      g.setAttribute('transform', `translate(${f(p.x)} ${f(p.y)})`); show(glow, s.open); steps.setAttribute('stroke', s.open ? GOLD : '#7a6f8e');
      ghost.setAttribute('transform', `translate(${f(q.x)} ${f(q.y)})`); ghost.setAttribute('opacity', f(s.open ? 1 : Math.max(0, 0.8 - far / 260))); ghost.lastChild.setAttribute('transform', `translate(0 ${f(-there.outer - 5)})`);
      ghost.firstChild.setAttribute('transform', `rotate(${deg(dungeon.turns[there.floor] - dungeon.turns[floor])})`);
    }
  }
  draw(); return { draw };
}

const merged = p => p.rooms.map(r => 'M' + cornersOf(r, r.outer / r.radius).map(v => `${f(r.x + v.x)} ${f(r.y + v.z)}`).join('L') + 'Z').join('');
const stateOf = D => D.pages.map(p => +p.asleep).join('');
export function stackView(svg, life, { active = -1, onPick = () => {} } = {}) {
  const D = life.field, n = D.floors.length, R = discOf(D), W = 568, H = 668, k = W / 2 / R * 0.96, flat = 0.4, half = R * k * flat, gap = n > 1 ? Math.min(half * 1.75, (H - half * 2 - 24) / (n - 1)) : 0, topY = (H - gap * (n - 1)) / 2;
  svg.innerHTML = ''; svg.setAttribute('viewBox', `-44 -44 ${W} ${H}`); make('rect', { x:-900, y:-900, width:2400, height:2400, fill:'#07060c' }, svg);
  const cx = W / 2 - 44, cy = i => topY + gap * i - 44, spot = (i, x, y) => { const q = D.turns[i], X = x - D.W / 2, Y = y - D.H / 2; return { x:cx + (X * Math.cos(q) - Y * Math.sin(q)) * k, y:cy(i) + (X * Math.sin(q) + Y * Math.cos(q)) * k * flat }; };
  const floors = D.floors.map((_, j) => n - 1 - j).map(i => {                       // the lowest first, so that higher ones lie over it
    const g = make('g', { style:'cursor:pointer' }, svg), colour = ['#c8941a', '#8a60e0', '#4a8aae', '#3a9a5a'][i % 4]; g.addEventListener('click', () => onPick(i));
    make('ellipse', { cx, cy:cy(i) + 7, rx:R * k, ry:half, fill:'#040308' }, g); make('ellipse', { cx, cy:cy(i), rx:R * k, ry:half, fill:'#0e0b17', 'fill-opacity':0.9, stroke:colour, 'stroke-width':1.6 }, g);
    const turn = make('g', {}, make('g', { transform:`translate(${f(cx)} ${f(cy(i))}) scale(${f(k)} ${(k * flat).toFixed(3)})` }, g)), page = make('g', { transform:`translate(${-D.W / 2} ${-D.H / 2})` }, turn);
    for (let q = 0; q < 24; q++) make('path', { d:`M${f(Math.cos(q / 3.8197) * R * 0.97)} ${f(Math.sin(q / 3.8197) * R * 0.97)}L${f(Math.cos(q / 3.8197) * R)} ${f(Math.sin(q / 3.8197) * R)}`, stroke:colour, 'stroke-width':q ? 2 : 9 }, turn);   // marks on the rim, so the turning shows
    const mine = D.pages.filter(p => p.floor === i), up = mine.filter(p => !p.asleep), still = mine.filter(p => p.asleep);
    for (const p of still) make('path', { d:merged(p), fill:'#6a5f86', 'fill-opacity':0.4 }, page);
    const ways = up.flatMap(p => p.corridors.filter(c => !c.through && (D.rooms[c.from].page === p.index || D.pages[D.rooms[c.from].page].asleep))).map(c => ({ c, e:make('path', { fill:'none', stroke:'#5d5672', 'stroke-width':c.soft ? 2.4 : 5 }, page) })), rooms = up.flatMap(p => p.rooms).map(r => ({ r, e:make('polygon', { points:shape(r, 1), fill:r.tint, 'fill-opacity':0.45, stroke:r.id === active ? '#f0c840' : r.tint, 'stroke-width':r.id === active ? 7 : 3 }, page) }));
    make('text', { x:-38, y:f(cy(i) - half * 0.72), 'font-size':15, fill:colour, 'font-family':'Cinzel,serif' }, g).textContent = `Floor ${i + 1} ${D.spins[i] > 0 ? '↻' : '↺'}`;
    return { i, turn, ways, rooms, people:make('g', {}, g) };
  });
  const was = stateOf(D), dots = life.actors.filter(a => a.side === 'knights' || !D.pages[a.page].asleep).map(a => ({ a, e:make(a.def.cls ? 'circle' : 'path', a.def.cls ? { r:4 } : { d:a.def.boss ? 'M0 -9L9 0L0 9L-9 0Z' : 'M0 -5L5 0L0 5L-5 0Z' }, floors[0].people), on:-1 }));
  for (const { a, e } of dots) { e.setAttribute('fill', ELEMENTS[a.def.el || a.def.els[0]].color); e.setAttribute('stroke', a.def.cls ? '#ffffff' : '#ff5a4a'); e.setAttribute('stroke-width', 1.4); }
  const over = make('g', { 'pointer-events':'none' }, svg), beams = D.stairs.map(s => ({ s, e:make('path', { stroke:GOLD, 'stroke-width':3.4, 'stroke-opacity':0.85, 'stroke-linecap':'round' }, over) }));
  function draw() {
    for (const { i, turn, ways, rooms } of floors) {
      turn.setAttribute('transform', `rotate(${deg(D.turns[i])})`); for (const { r, e } of rooms) e.setAttribute('transform', `translate(${f(r.x)} ${f(r.y)})`);
      for (const { c, e } of ways) { const [a, b, p, q] = wayBetween(D.rooms[c.from], D.rooms[c.to]).map(v => v.map(f).join(' ')); e.setAttribute('d', `M${a}C${b} ${p} ${q}`); }
    }
    for (const d of dots) {
      const { a, e } = d, gone = a.fellAt !== null; show(e, !gone); if (gone) continue; if (d.on !== a.floor) { floors.find(F => F.i === a.floor).people.appendChild(e); d.on = a.floor; }
      const p = spot(a.floor, a.x, a.y); e.setAttribute('transform', `translate(${f(p.x)} ${f(p.y)})`);
    }
    for (const { s, e } of beams) { const a = D.rooms[s.a], b = D.rooms[s.b], p = spot(a.floor, a.x, a.y), q = spot(b.floor, b.x, b.y); show(e, s.open); if (s.open) e.setAttribute('d', `M${f(p.x)} ${f(p.y)}L${f(q.x)} ${f(q.y)}`); }
  }
  draw(); return { draw, get stale() { return stateOf(D) !== was; } };
}
