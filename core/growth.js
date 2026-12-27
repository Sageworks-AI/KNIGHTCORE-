/* An unlimited dungeon. Every floor is made of pages, each a map of dungeon.js, side by side like tiles.
 *   dungeon.pages       every page there is. The first ones are the floors of layers.js, and dungeon.floors[k] is the home page of floor k
 *   page                a field of dungeon.js with { index, floor, px, py, ox, oy, gates, next, asleep, all }. px, py: which tile, ox, oy: its corner on the map.
 *                       gates: for each of SIDES the id of the room nearest to it. next: the page on that side, or null while there is none
 *   room.page           the index of the page a room is on
 *   grow(dungeon, page, side)   makes the page on that side, if there is none, and returns { page, hung }: hung are the rooms that got a new door
 *
 * A page is always the same for one seed and tile, whoever finds it and when. Only the ids of its rooms follow the order of discovery.
 * It is joined, gate to gate, to every page beside it that exists already. So the two rules hold: pages lie clear of each other and rooms
 * stay on theirs (drift.js), and every new room can be reached.
 */
import { RIM, buildField } from './dungeon.js';
import { dress } from './floors.js';
import { furnish } from './objects.js';
import { areaOf, placeDoors } from './room.js';
import { layTraps } from './traps.js';

export const SIDES = [{ name:'N', dx:0, dy:-1 }, { name:'E', dx:1, dy:0 }, { name:'S', dx:0, dy:1 }, { name:'W', dx:-1, dy:0 }];
const LEAST = 8, MOST = 40;       // rooms on a new page
const key = (floor, px, py) => `${floor}.${px}.${py}`;
export const FAR = 40;             // as many tiles from home a link or a saved place may lead, as every page on the way is made
export const pageAt = (dungeon, floor, px, py) => dungeon.places.get(key(floor, px, py)) || null;
/** Where a tile is: 'N2 E1', or nothing at home. */
export const whereIs = ({ px, py }) => [py && (py < 0 ? 'N' : 'S') + Math.abs(py), px && (px < 0 ? 'W' : 'E') + Math.abs(px)].filter(Boolean).join(' ');

/** Make a freshly built field a page of the dungeon. Its rooms get the next free ids. */
export function addPage(dungeon, field, floor, px = 0, py = 0) {
  const n = dungeon.rooms.length, ox = px * (field.W + RIM * 2), oy = py * (field.H + RIM * 2), index = dungeon.pages.length, tag = whereIs({ px, py });
  field.rooms.forEach((r, i) => { r.id += n; r.floor = floor; r.page = index; r.x += ox; r.y += oy; r.name = r.name.replace(/\d+$/, tag ? `${i + 1} ${tag}` : r.id + 1); for (const d of r.doors) d.to += n; });
  for (const c of field.corridors) { c.from += n; c.to += n; } for (const a of field.anchors) { a.cx += ox; a.cy += oy; }
  dungeon.rooms.push(...field.rooms); dungeon.corridors.push(...field.corridors); Object.assign(field, { floor, index, px, py, ox, oy, asleep:false, all:dungeon.rooms, gates:null, next:[null, null, null, null] });
  dungeon.pages.push(field); dungeon.places.set(key(floor, px, py), field); return field;
}
/** The room of a page to go through to each side: near it, with a wall to spare, and neither a stair nor the largest room. */
export function gatesOf(page) {
  const big = page.rooms.filter(r => !r.stair).sort((a, b) => areaOf(b) - areaOf(a))[0];
  return SIDES.map(({ dx, dy }) => page.rooms.map(r => ({ r, off:-(r.x * dx + r.y * dy) + (r.stair ? 200 : 0) + (r === big ? 200 : 0) + Math.max(0, r.doors.length + 2 - r.sides) * 60 })).sort((p, q) => p.off - q.off || p.r.id - q.r.id)[0].r.id);
}

/** The map of one page, made again with the next seed until it has as many rooms as it should. With a plan (floors.js) it has the angles and the looks of its floor. */
export function fieldFor(dungeon, floor, seed, least = LEAST, most = MOST) {
  const F = dungeon.plan?.[floor]; let field; do field = buildField(seed, F?.sides); while ((field.rooms.length < least || field.rooms.length > most) && (seed = seed + 15485863 >>> 0, true)); return F ? dress(field, F) : field;
}
export function grow(dungeon, page, side) {
  if (page.next[side]) return { page:page.next[side], hung:[] };
  const { floor } = page, px = page.px + SIDES[side].dx, py = page.py + SIDES[side].dy; const seed = (dungeon.seed + floor * 7919 + Math.imul(px, 104729) + Math.imul(py, 1299709)) >>> 0;
  const made = addPage(dungeon, fieldFor(dungeon, floor, seed), floor, px, py), hung = new Set(); made.gates = gatesOf(made);
  SIDES.forEach(({ dx, dy }, s) => {
    const o = pageAt(dungeon, floor, px + dx, py + dy), back = (s + 2) % 4; if (!o) return; made.next[s] = o; o.next[back] = made;
    const c = { from:o.gates[back], to:made.gates[s], out:true }; dungeon.corridors.push(c); made.corridors.push(c); o.corridors.push(c);       // out: it leads off the page
    for (const [a, b] of [[c.from, c.to], [c.to, c.from]]) { const r = dungeon.rooms[a], way = (to, soft) => ({ to, dx:dungeon.rooms[to].x - r.x, dz:dungeon.rooms[to].y - r.y, soft }); r.doors = placeDoors(r, [...r.doors.map(d => way(d.to, d.soft)), way(b, false)]); hung.add(a); }
  });
  if (dungeon.plan) for (const r of new Set([...made.rooms, ...[...hung].map(i => dungeon.rooms[i])])) furnish(r); layTraps(made, dungeon.plan?.[floor]); return { page:made, hung:[...hung] };
}
/** The page of a tile, with the pages on the way to it from home. open(page, side) makes one. */
export function reachPage(dungeon, floor, px, py, open = (p, side) => grow(dungeon, p, side).page) {
  let p = dungeon.floors[floor]; while (p.px !== px) p = open(p, p.px < px ? 1 : 3); while (p.py !== py) p = open(p, p.py < py ? 2 : 0); return p;
}
