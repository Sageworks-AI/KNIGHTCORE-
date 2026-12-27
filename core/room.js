/* One room, one description. The map, the 3D room and the battle all read this record and nothing else.
 *
 *   { id, name, sides, x, y, radius, height, turn, floor, look, doors, seed, ... }
 *
 * x, y     where it is on the map          radius, height   its size inside, in metres
 * turn     radians, where its first corner points          floor   which floor of the dungeon it is on
 * outer    its size on the map, in map units. Angles make the inside and the outside differ, so both are kept
 * look     { light, bright, walls, ground }, see looks.js   seed    what its blocks are laid from
 * doors    [{ to, wall, at, width, height, soft }]: to is the id of the room it leads to, or null for nowhere yet,
 *          wall an index into wallsOf(room), at the metres along that wall to the middle of the opening
 * long, wide   only on a long room, such as the passage: a rectangle in place of the regular polygon
 *
 * Inside a room x and z run across the floor from its middle. x is the map's x, and z is the map's y.
 */
import { TAU, distortionColor, distortionLabel, distortionScale, extAngle, intAngle, isAcute } from './geometry.js';

/** How many times as wide as the prototype's: room enough for three against three. Heights are the prototype's. */
const ROOMY = sides => sides === 3 ? 2 : 3;

/** A room with this many sides. The inside angle decides how big and tall it is, unless a size is given. */
export function makeRoom({ sides, ...o }) {
  const scale = distortionScale(sides);
  return { id:0, name:'Room', sides, x:0, y:0, turn:-Math.PI / 2, floor:0, seed:1, doors:[], look:{ light:'torch', bright:1, walls:'brick', ground:'flag' },
    radius:3.5 * (isAcute(sides) ? scale * 0.7 : 1 / scale * 1.1) * ROOMY(sides), height:2.5 * scale, outer:20,
    interior:intAngle(sides), exterior:extAngle(sides), scale, tint:distortionColor(sides), feels:distortionLabel(sides), ...o };
}

/** The passage: a long room with a doorway at each end. */
export const makePassage = o => makeRoom({ id:'passage', name:'The passage', sides:4, long:26, wide:7.4, radius:13, height:4.3, seed:77,
  doors:[{ to:null, wall:2, at:3.7, width:3, height:3.1 }, { to:null, wall:3, at:3.7, width:3, height:3.1 }], ...o });

/** The corners of the floor. grow: draw it this many times as large. */
export function cornersOf(room, grow = 1) {
  if (room.long) { const x = room.long / 2 * grow, z = room.wide / 2 * grow; return [{ x:-x, z:-z }, { x, z:-z }, { x, z }, { x:-x, z }]; }
  return Array.from({ length:room.sides }, (_, i) => { const a = (TAU / room.sides) * i + room.turn; return { x:room.radius * grow * Math.cos(a), z:room.radius * grow * Math.sin(a) }; });
}

/** Every wall: from a to b, L metres long, running along (ex, ez), facing in along (nx, nz). nx*x + nz*z + c is how far a point is from it.
 *  A long room lists its two sides first, then its two ends. Ends take no marks and nobody climbs them. */
export function wallsOf(room, grow = 1) {
  const v = cornersOf(room, grow), wall = (a, b, end) => {
    const L = Math.hypot(b.x - a.x, b.z - a.z), ex = (b.x - a.x) / L, ez = (b.z - a.z) / L, nx = -ez, nz = ex;
    return { a, b, L, ex, ez, nx, nz, c:-(nx * a.x + nz * a.z), end };
  };
  if (room.long) return [wall(v[0], v[1], false), wall(v[2], v[3], false), wall(v[3], v[0], true), wall(v[1], v[2], true)];
  return v.map((a, i) => wall(a, v[(i + 1) % v.length], false));
}
export const fromWall = (w, x, z) => w.nx * x + w.nz * z + w.c;

/** How far the nearest wall is from the middle. */
export const innerRadius = room => room.long ? room.wide / 2 : room.radius * Math.cos(Math.PI / room.sides);
/** How much floor there is, in square metres. */
export const areaOf = room => room.long ? room.long * room.wide : innerRadius(room) ** 2 * room.sides * Math.tan(Math.PI / room.sides);
/** The room of one who keeps a room: the largest of these without a stair. Never the first of the dungeon. */
export const lairOf = rooms => rooms.filter(r => r.id !== 0 && !r.stair).sort((a, b) => areaOf(b) - areaOf(a) || b.outer - a.outer)[0];
/** The floor as a rectangle that fits: metres along x and along z. */
export const sizeOf = room => room.long ? { long:room.long, wide:room.wide } : { long:innerRadius(room) * 2, wide:innerRadius(room) * 2 };

/** The nearest point that is clear of the walls: air metres for a body r metres round. end: more air at the ends of a long room. */
export function keepIn(room, walls, x, z, air, r = 0, end) {
  if (room.long) {
    const mx = end === undefined ? room.long / 2 - air - r : room.long / 2 - end, mz = room.wide / 2 - air - r;
    return { x:Math.max(-mx, Math.min(mx, x)), z:Math.max(-mz, Math.min(mz, z)) };
  }
  const pad = Math.min(air + r, innerRadius(room) * 0.95);
  for (let k = 0; k < 8; k++) for (const w of walls) { const d = fromWall(w, x, z) - pad; if (d < 0) { x -= w.nx * d; z -= w.nz * d; } }
  return { x, z };
}

/** The middle of a door, on the floor line of its wall. grow: in a room drawn this many times as large. */
export function doorAt(room, door, grow = 1) {
  const w = wallsOf(room, grow)[door.wall], at = door.at * grow; return { x:w.a.x + w.ex * at, z:w.a.z + w.ez * at };
}

// ── doors ──
const WIDTH = 1.8, APART = 2.3, CORNER = 1.3;                         // metres: a door, from one to the next, from a corner to the first
/** Give a room a door toward each of these: [{ to, dx, dz, soft }]. Each takes the wall it faces, or the next one round if that is full,
 *  and doors on one wall make room for each other. Nearest first. */
export function placeDoors(room, ways) {
  const walls = wallsOf(room), on = walls.map(() => []), fits = w => Math.max(0, Math.floor((w.L - CORNER * 2) / APART + 1e-9) + 1);
  for (const { to, dx, dz, soft } of ways.slice().sort((p, q) => Math.hypot(p.dx, p.dz) - Math.hypot(q.dx, q.dz))) {
    const d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    const facing = walls.map((w, i) => ({ w, i, f:-(w.nx * ux + w.nz * uz) })).sort((p, q) => q.f - p.f), { w, i } = facing.find(q => on[q.i].length < fits(q.w)) || facing[0];
    const f = Math.max(0.2, -(w.nx * ux + w.nz * uz)), reach = w.c / f;     // where the way out crosses this wall
    on[i].push({ to, wall:i, at:(ux * reach - w.a.x) * w.ex + (uz * reach - w.a.z) * w.ez, width:WIDTH, height:Math.min(2.7, room.height * 0.8), soft:!!soft });
  }
  on.forEach((list, i) => {
    list.sort((p, q) => p.at - q.at); let from = CORNER, to = walls[i].L - CORNER;
    for (const d of list) { d.at = Math.max(from, d.at); from = d.at + APART; }
    for (const d of list.slice().reverse()) { d.at = Math.min(to, d.at); to = d.at - APART; }
  });
  return on.flat();
}

export const doorTo = (room, id) => room.doors.find(d => d.to === id);

/** How much of a room's size on the map is floor. The rest is wall, seen from above. */
export const FLOOR = 0.76;
/** Where a point inside a room is on the map. */
export const onMap = (room, x, z) => { const k = room.outer * FLOOR / room.radius; return { x:room.x + x * k, y:room.y + z * k }; };

/** The way from one room's door to another's, on the map: the four points of a curve that leaves both doors straight. */
export function wayBetween(a, b) {
  const end = (r, to) => { const d = doorTo(r, to), k = r.outer / r.radius, p = doorAt(r, d, k), w = wallsOf(r)[d.wall]; return { x:r.x + p.x, y:r.y + p.z, nx:-w.nx, ny:-w.nz }; };
  const p = end(a, b.id), q = end(b, a.id), pull = Math.min(26, Math.hypot(q.x - p.x, q.y - p.y) * 0.36);
  return [[p.x, p.y], [p.x + p.nx * pull, p.y + p.ny * pull], [q.x + q.nx * pull, q.y + q.ny * pull], [q.x, q.y]];
}
/** Where a curve is at t, from 0 to 1. */
export const onWay = (c, t) => { const u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [0, 1].map(i => c.reduce((n, p, j) => n + p[i] * k[j], 0)); };

/** The parts of a wall that no door takes: [[from, to]] in metres along it. */
export function stretches(room, wall, index) {
  const out = []; let from = 0;
  for (const d of room.doors.filter(d => d.wall === index).sort((p, q) => p.at - q.at)) { if (d.at - d.width / 2 > from) out.push([from, d.at - d.width / 2]); from = d.at + d.width / 2; }
  if (wall.L > from) out.push([from, wall.L]); return out;
}
/** The middle of the longest of them, where a torch can hang. */
export function clearSpot(room, wall, index) {
  const [a, b] = stretches(room, wall, index).reduce((p, q) => q[1] - q[0] > p[1] - p[0] + 1e-6 ? q : p, [0, 0]); return (a + b) / 2;
}
/** Whether a point on a wall, at metres along it and y metres up, is in a doorway. */
export const inDoor = (room, index, at, y = 0) => room.doors.some(d => d.wall === index && Math.abs(at - d.at) < d.width / 2 && y < d.height);

/** Wall blocks cut back to the sides of these doors, so that nothing pokes into an opening. */
export function openFor(doors, parts) {
  for (const { at, width, height } of doors) parts = parts.flatMap(p => {
    const a = p.x - p.w / 2, b = p.x + p.w / 2, l = at - width / 2, r = at + width / 2;
    if (b <= l || a >= r || p.y - p.h / 2 >= height) return [p];
    return [[a, l], [r, b]].filter(([from, to]) => to - from > 0.03).map(([from, to]) => ({ ...p, x:(from + to) / 2, w:to - from }));
  });
  return parts;
}
