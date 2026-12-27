/* A few objects in a room: one to four, most often two. A room has them only when somebody asks.
 *
 *   furnish(room, wish)     gives a room its roof (roofs.js, and what a wish is) and its objects, and returns it. After its doors have been hung afresh, call it again, and its traps are looked at again too (traps.js). Without a wish it takes room.wish, which a room has from the plan of its floor (floors.js)
 *   objectsOf(room)         [{ kind, x, y, z, turn, size, on }], the same every time for the same room
 *
 * on      corner, wall, roof or floor          x, z    metres from the middle of the room
 * y       where it is fixed: 0 on the floor, its foot on a wall, and under a roof the ceiling there while nobody tall is in the room. It goes up with the ceiling
 * turn    radians. It faces along (sin turn, cos turn)      size    metres: how wide it is, or how long if it hangs
 *
 * PLACES  come from the angles: a corner, a point on the line from a corner to the middle, a quarter of a wall, or where ribs run and meet.
 * FIGHTS  never touch them. A corner has room for what no body can reach there: the narrower the angle, the more. So urns, pillars and bowls stand in triangles and squares,
 *         and in wider corners hang above every head or are on a wall over the torches. What lies on the open floor is flat.
 * LOOK    blocksOf(room, object) gives blocks as walls have them, in the room's own material. Both views draw those.
 */
import { extAngle, intAngle } from './geometry.js';
import { groundIn, wallsIn } from './looks.js';
import { ceilingAt, headOf } from './measure.js';
import { METRICS } from './metrics.js';
import { between, mkRng } from './rng.js';
import { clearSpot, cornersOf, fromWall, innerRadius, wallsOf } from './room.js';
import { openAt, openingOf, ribAt, roofOf, topOfRoof } from './roofs.js';
import { shelfOf } from './shelf.js';
import { refit } from './traps.js';

const HALF = Math.PI / 180 / 2, WELL = 1.5, DEEP = 1.3, POST = 0.28;       // metres kept from the middle of a stair, kept free before a door, half a corner post
const wallAt = (w, x, z) => (x - w.a.x) * w.ex + (z - w.a.z) * w.ez;

export function furnish(room, wish = room.wish || {}, M = METRICS) { room.roof = roofOf(room, wish, M.roofs); room.objects = objectsOf(room, M, wish.objects); refit(room); return room; }

/** What is left of a corner by a body that keeps its air: the widest round thing that stands there, and how far from the corner its middle is. */
export function nookOf(room, M = METRICS) {
  const { body, air } = M.objects, s = Math.sin((room.long ? 90 : intAngle(room.sides)) * HALF), free = (body + air) / s - body, bricks = 0.1, r = Math.min((free * s - bricks) / (1 + s), (free - POST) / 2); return { r, away:free - r, free };
}
/** How much room an object takes: half its width round (x, z), and from where to where it goes up when the room is this tall. */
export function reachOf(room, o, height = 0, M = METRICS) {
  if (o.on === 'roof') { const top = ceilingAt(M, room, height || headOf(M, room).rest, o.x, o.z); return { r:o.kind === 'chain' ? 0.15 : 0.3, low:top - o.size, high:top }; }
  const r = o.size / 2; return o.on === 'floor' ? { r, low:0, high:M.objects.flat } : o.on === 'wall' ? { r, low:o.y, high:o.y + (o.kind === 'banner' ? 1.25 : 0.75) } : { r, low:0, high:o.size * 2.4 };
}

/** some: the kinds it may have, or all. */
export function objectsOf(room, M = METRICS, some = room.wish?.objects) {
  const O = M.objects, rng = mkRng(Math.imul(room.seed, 69621) + 3301), C = cornersOf(room), W = wallsOf(room), n = C.length, kinds = some || Object.keys(O.kinds), own = shelfOf(room).objects, rest = headOf(M, room).rest, nook = nookOf(room, M), s = room.stair, out = [];
  let q = rng(), many = 1; while (many < 4 && (q -= O.many[many - 1]) >= 0) many++;
  const clear = (x, z, r) => !s || Math.hypot(x - s.x, z - s.z) > WELL + r, apart = (o, r) => out.every(p => Math.hypot(p.x - o.x, p.z - o.z) > reachOf(room, p, 0, M).r + r + 0.25);
  const byDoor = (x, z, r) => room.doors.some(d => { const w = W[d.wall]; return fromWall(w, x, z) - r < DEEP && Math.abs(wallAt(w, x, z) - d.at) < d.width / 2 + r; });
  const size = (range, k) => Math.floor(between(() => k, ...range) * 100) / 100;
  const roof = room.roof ? topOfRoof(room) : { x:0, z:0 }, line = (i, t) => room.roof ? ribAt(room, i, t) : { x:C[i % n].x * t, z:C[i % n].z * t };
  const put = {
    corner(kind, K, i, a, b) { const most = Math.min(K.wide[1], nook.r * 2); if (most < K.wide[0]) return null; const c = C[i], l = Math.hypot(c.x, c.z), wide = size([K.wide[0], most], 0.6 + a * 0.4), k = 1 - nook.away / l; return { kind, x:c.x * k, y:0, z:c.z * k, turn:Math.atan2(-c.x, -c.z), size:wide, on:'corner' }; },
    /** A quarter of the wall from one of its ends, or three. */
    wall(kind, K, i, a, b) { const w = W[i], wide = size(K.wide, a), at = w.L * (b < 0.5 ? 0.25 : 0.75), y = O.over + (kind === 'banner' ? 0 : 0.15); if (ceilingAt(M, room, rest, w.a.x + w.ex * at + w.nx * 0.2, w.a.z + w.ez * at + w.nz * 0.2) < y + 1.3) return null;
      if (Math.abs(clearSpot(room, w, i) - at) < wide / 2 + 0.6 || room.doors.some(d => d.wall === i && Math.abs(d.at - at) < d.width / 2 + wide / 2 + 0.35)) return null; return { kind, x:w.a.x + w.ex * at, y, z:w.a.z + w.ez * at, turn:Math.atan2(w.nx, w.nz), size:wide, on:'wall' }; },
    /** Where ribs meet, or half or two thirds of the way down one. */
    roof(kind, K, i, a, b) { const p = b < 0.4 ? roof : line(i, b < 0.7 ? 0.5 : 0.66), up = ceilingAt(M, room, rest, p.x, p.z), most = Math.min(K.long[1], up - rest / M.rooms.headroom - 0.1); if (most < K.long[0] || room.roof && openAt(room, p.x, p.z)) return null;
      const edge = room.roof ? openingOf(room) : []; if (edge.some(e => Math.hypot(e.x - p.x, e.z - p.z) < 0.4)) return null; return { kind, x:p.x, y:Math.round(up * 100) / 100, z:p.z, turn:Math.atan2(-C[i].x, -C[i].z), size:size([K.long[0], most], a), on:'roof' }; },
    floor(kind, K, i, a, b) { const c = C[i], t = kind === 'ring' && b < 0.4 ? 0 : kind === 'rubble' ? 0.6 : 0.45, wide = Math.min(size(K.lies, a), innerRadius(room) * 0.5); return { kind, x:c.x * t, y:0, z:c.z * t, turn:Math.atan2(-c.x, -c.z), size:wide, on:'floor' }; }
  };
  const fits = o => { const { r } = reachOf(room, o, 0, M); if (!apart(o, r)) return false; return o.on === 'wall' || clear(o.x, o.z, r) && (o.on === 'roof' || !byDoor(o.x, o.z, r)); };
  const place = (name, i, a, b) => { const mine = own[name], kind = mine ? mine.like : name, K = mine || O.kinds[kind]; for (const on of K.on) { const o = put[on](kind, K, i, a, b); if (o && fits(o)) { if (mine) Object.assign(o, { of:name, says:mine.says }); o.x = Math.round(o.x * 1000) / 1000; o.z = Math.round(o.z * 1000) / 1000; out.push(o); return true; } } return false; };
  for (let k = 0; k < 24 && out.length < many; k++) { const [f, c, a, b] = [rng(), rng(), rng(), rng()], kind = kinds[Math.floor(f * kinds.length)]; if (out.some(o => (o.of ?? o.kind) === kind) && (own[kind]?.like ?? kind) !== 'banner') continue; place(kind, Math.floor(c * n), a, b); }
  for (let i = 0; !out.length && i < n; i++) (some || ['slab', 'chain']).some(kind => place(kind, i, 0, 0.6));
  return out;
}

// ── what they are made of ──
/** Blocks are { x, y, z, w, h, d, rx, ry, rz, tint, shape, paint } in the object's own space: y up from its foot, or down from the ceiling, and z the way it faces. shape: box or column. */
const drum = (y, w, h, o) => ({ x:0, y:y + h / 2, z:0, w, h, d:w, tint:0.12, shape:'column', ...o });
const links = (rng, from, to) => Array.from({ length:Math.max(1, Math.round((from - to) / 0.17)) }, (_, i, L = Math.round((from - to) / 0.17)) => ({ x:0, y:from - (i + 0.5) * (from - to) / L, z:0, w:0.1, h:(from - to) / L * 1.15, d:0.035, ry:i % 2 ? Math.PI / 2 : 0, tint:0.15, shape:'box', paint:'metal' }));
const dish = (y, w) => [drum(y, w * 0.45, 0.05, { paint:'metal' }), drum(y + 0.05, w * 0.75, 0.07, { paint:'metal' }), drum(y + 0.12, w, 0.06, { paint:'metal' }), drum(y + 0.165, w * 0.8, 0.03, { paint:'ember', tint:0.3 })];
const BUILD = {
  urn(rng, o) { const w = o.size, foot = o.on === 'wall' ? [{ x:0, y:-0.05, z:0.15, w:w * 1.3, h:0.1, d:0.3, tint:0.05, shape:'box', paint:'dark' }] : [], z = o.on === 'wall' ? 0.15 : 0, k = o.on === 'wall' ? 0.26 / w : 1, u = w * k;
    return [...foot, ...[[0.55, 0.08], [0.8, 0.3], [1, 0.42], [0.86, 0.26], [0.5, 0.16], [0.42, 0.14], [0.62, 0.08]].reduce((L, [a, h]) => { const y = L.length ? L[L.length - 1].y + L[L.length - 1].h / 2 : 0; L.push(drum(y, u * a, u * h * 1.25, { z, paint:'pale' })); return L; }, [])]; },
  pillar(rng, o) { if (o.on === 'roof') { const w = 0.52, L = []; let y = 0; L.push({ x:0, y:-0.09, z:0, w:w * 1.35, h:0.24, d:w * 1.35, tint:0.08, shape:'box', paint:'dark' }); y = -0.2; while (y > -o.size + 0.4) { const h = Math.min(0.55, y + o.size - 0.3); L.push(drum(y - h, w * between(rng, 0.93, 1), h * 0.97)); y -= h; }
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + rng(), h = between(rng, 0.1, Math.min(0.32, y + o.size)); L.push({ x:Math.cos(a) * w * 0.2, y:y - h / 2, z:Math.sin(a) * w * 0.2, w:w * 0.36, h, d:w * 0.36, ry:a, tint:0.2, shape:'box' }); } return L; }
    const w = o.size, L = [{ x:0, y:0.05, z:0, w:w * 0.7, h:0.1, d:w * 0.7, ry:Math.PI / 4, tint:0.08, shape:'box', paint:'dark' }]; let y = 0.1; for (let i = 0; i < 2 + Math.floor(rng() * 2); i++) { const h = w * between(rng, 0.45, 0.62); L.push(drum(y, w * 0.86, h * 0.96)); y += h; }
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + rng(), h = w * between(rng, 0.12, 0.45); L.push({ x:Math.cos(a) * w * 0.2, y:y + h / 2, z:Math.sin(a) * w * 0.2, w:w * 0.34, h, d:w * 0.34, ry:a, tint:0.2, shape:'box' }); } return L; },
  rubble(rng, o) { const flat = o.on === 'floor', n = flat ? 16 : 9; return Array.from({ length:n }, (_, i) => { const a = rng() * 6.283, w = o.size * (flat ? between(rng, 0.07, 0.17) : between(rng, 0.24, 0.42)), d = Math.sqrt(rng()) * (o.size / 2 - w * 0.72), h = flat ? between(rng, 0.03, 0.055) : w * between(rng, 0.5, 0.9), y = flat ? h / 2 : h / 2 + o.size * 0.8 * (1 - d / (o.size / 2)) * (i / n); return { x:Math.cos(a) * d, y, z:Math.sin(a) * d, w, h, d:w * between(rng, 0.7, 1), ry:rng() * 3, rx:flat ? 0 : between(rng, -0.3, 0.3), rz:flat ? 0 : between(rng, -0.3, 0.3), tint:0.3, shape:'box' }; }); },
  chain(rng, o) { return [drum(-0.08, 0.24, 0.08, { paint:'dark' }), ...links(rng, -0.08, 0.22 - o.size), { x:0, y:0.13 - o.size, z:0, w:0.26, h:0.05, d:0.06, tint:0.1, shape:'box', paint:'metal' }, { x:-0.1, y:0.17 - o.size + 0.02, z:0, w:0.05, h:0.13, d:0.06, tint:0.1, shape:'box', paint:'metal' }, { x:0.1, y:0.17 - o.size + 0.02, z:0, w:0.05, h:0.13, d:0.06, tint:0.1, shape:'box', paint:'metal' }]; },
  /** Its end is cut at the angle of the room, and the room's own shape is on it. */
  banner(rng, o, n) { const w = o.size, tall = 1.15, k = 7, slope = Math.tan(extAngle(n) * HALF / 1.4), L = [{ x:0, y:tall, z:0.262, w:w * 1.12, h:0.07, d:0.07, tint:0.1, shape:'box', paint:'dark' }];
    for (let i = 0; i < k; i++) { const x = ((i + 0.5) / k - 0.5) * w, cut = Math.min(tall * 0.45, Math.abs(x) * slope), end = cut + rng() * 0.03; L.push({ x, y:(tall + end) / 2, z:0.27 + (i % 2) * 0.01, w:w / k * 1.02, h:tall - end, d:0.02, tint:0.07, shape:'box', paint:'cloth' }); }
    const r = w * 0.27, side = 2 * r * Math.sin(Math.PI / n); for (let i = 0; i < n; i++) { const a = (i + 0.5) * 2 * Math.PI / n + Math.PI / 2, m = r * Math.cos(Math.PI / n); L.push({ x:Math.cos(a) * m, y:tall * 0.66 + Math.sin(a) * m, z:0.293, w:side * 1.02, h:0.035, d:0.012, rz:a + Math.PI / 2, tint:0.04, shape:'box', paint:'mark' }); } return L; },
  bowl(rng, o) { if (o.on === 'roof') { const y = 0.08 - o.size, L = dish(y, 0.58); for (let i = 0; i < 3; i++) { const a = i * 2.094; L.push({ x:Math.cos(a) * 0.14, y:y + 0.42, z:Math.sin(a) * 0.14, w:0.025, h:0.56, d:0.025, rx:-Math.sin(a) * 0.5, rz:Math.cos(a) * 0.5, tint:0.1, shape:'box', paint:'metal' }); } return [...L, ...links(rng, 0, y + 0.68)]; }
    const w = o.size, h = w * 1.5; return [drum(0, w * 0.7, 0.06, { paint:'dark' }), drum(0.06, w * 0.28, h - 0.06, { paint:'dark' }), ...dish(h, w)]; },
  slab(rng, o) { const w = o.size, d = w * 0.52; return [[-0.25, 0.48], [0.26, 0.46]].flatMap(([x, k]) => [{ x:x * w, y:0.022, z:(rng() - 0.5) * 0.04, w:w * k, h:0.044, d, ry:(rng() - 0.5) * 0.05, tint:0.08, shape:'box' }]).concat([[0, d * 0.32], [0, -d * 0.32]].map(([x, z]) => ({ x, y:0.05, z, w:w * 0.78, h:0.012, d:0.035, tint:0.05, shape:'box', paint:'dark' }))); },
  /** The room's own shape, twice, the inner one turned by half its outside angle, with a short line out at every corner. */
  ring(rng, o, n) { const L = [], poly = (r, off, thick) => { for (let i = 0; i < n; i++) { const a = (i + 0.5) * 2 * Math.PI / n + off, m = r * Math.cos(Math.PI / n); L.push({ x:Math.sin(a) * m, y:0.045, z:Math.cos(a) * m, w:2 * r * Math.sin(Math.PI / n) + thick, h:0.02, d:thick, ry:a, tint:0.05, shape:'box', paint:'mark' }); } };
    const R = o.size / 2; poly(R * 0.86, 0, 0.07); poly(R * 0.86 * Math.cos(Math.PI / n), Math.PI / n, 0.05); for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; L.push({ x:Math.sin(a) * R * 0.93, y:0.045, z:Math.cos(a) * R * 0.93, w:0.06, h:0.02, d:R * 0.12, ry:a, tint:0.05, shape:'box', paint:'mark' }); } return L; }
};
/** An object as blocks. The same every time for the same object. */
export const blocksOf = (room, o) => (shelfOf(room).objects[o.of]?.build || BUILD[o.kind])(mkRng(Math.imul(room.seed, 31) + Math.round(o.x * 100) * 7 + Math.round(o.z * 100)), o, room.sides);
/** Where the fire of a bowl is, up from its foot or down from the ceiling. Null for anything else. */
export const fireOf = o => o.kind !== 'bowl' ? null : o.on === 'roof' ? 0.28 - o.size : o.size * 1.5 + 0.2;

const mixed = (a, b, k) => [16, 8, 0].reduce((n, s) => n | Math.round((a >> s & 255) + ((b >> s & 255) - (a >> s & 255)) * k) << s, 0);
/** The colour of a block of an object: the walls' own stone, or what goes with it. */
export function paintOf(room, look, paint) {
  const wall = wallsIn(look).color, floor = groundIn(look).color, tint = parseInt(room.tint.slice(1), 16);
  return { pale:mixed(wall, 0xffffff, 0.28), dark:mixed(wall, 0x0a0810, 0.45), metal:mixed(wall, 0x2e2a30, 0.8), cloth:mixed(tint, 0x20141c, 0.35), mark:mixed(floor, tint, 0.5), ember:0xff8a3c }[paint] ?? wall;
}
/** What is in a room, in words. */
export function tellObjects(room) { const L = (room.objects || []).map(o => (o.says ?? METRICS.objects.kinds[o.kind].says) + ({ wall:' on a wall', roof:' under the roof', corner:' in a corner' }[o.on] || '')); return L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0] || 'nothing'; }
