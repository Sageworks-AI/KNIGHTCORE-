/* One room of the map, seen from straight above. It is built from the same blocks as the 3D room, so every look works in both.
 *   roomSvg(room)    // SVG text around (0, 0), room.outer map units from the middle to the corners
 * A furnished room shows its objects, its traps with a sign for each kind, and light on the floor where its roof is open. The roof itself is not drawn, as it would hide the room.
 * Looking down into a room its walls lean outward, so each one shows its inner face as a band around the floor.
 */
import { GROUNDS, MIX, WALLS, lightHex } from '../core/looks.js';
import { TAU } from '../core/geometry.js';
import { blocksOf, paintOf } from '../core/objects.js';
import { mkRng } from '../core/rng.js';
import { openingOf } from '../core/roofs.js';
import { FLOOR, clearSpot, cornersOf, openFor, wallsOf } from '../core/room.js';

const METRE = 6.5;                 // map units to a metre of stone, the same in every room, so big rooms have more stones and not bigger ones
const TONES = 5;

const rgb = c => typeof c === 'number' ? [c >> 16, c >> 8 & 255, c & 255] : [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const blend = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
/** A material's colour under a lamp, k times as bright. */
const lit = (color, lamp, k) => hex(blend(rgb(color), [255, 255, 255], 0.22).map((v, i) => v * blend(lamp, [255, 255, 255], 0.12)[i] / 255 * k));

const n = v => +v.toFixed(2) || 0, d = pts => 'M' + pts.map(([x, y]) => n(x) + ' ' + n(y)).join('L') + 'Z';
/** The part of a convex shape on the inner side of every wall. */
function cut(pts, walls) {
  for (const w of walls) {
    const far = p => w.nx * p[0] + w.nz * p[1] + w.c, out = [];
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], a = far(p), b = far(q); if (a >= 0) out.push(p); if (a * b < 0) out.push([p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)]); });
    pts = out; if (pts.length < 3) return [];
  }
  return pts;
}
// The face of a block, across x and up y, by the shape it has in 3D
const FACES = {
  box:    p => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * p.w / 2, y * p.h / 2]),
  column: p => [[-1, -1], [1, -1], [1, 0.8], [0.5, 1], [-0.5, 1], [-1, 0.8]].map(([x, y]) => [x * p.w / 2, y * p.h / 2]),
  shard:  p => [[-1, -1], [1, -1], [0.12, 1], [-0.12, 1]].map(([x, y]) => [x * p.w / 2, y * p.h / 2]),
  pebble: p => Array.from({ length:6 }, (_, i) => [Math.cos(i / 6 * TAU) * p.w / 2, Math.sin(i / 6 * TAU) * p.h / 2]),
};
const face = (p, shape = 'box', turn = 0) => { const c = Math.cos(turn), s = Math.sin(turn); return FACES[shape](p).map(([x, y]) => [p.x + x * c - y * s, p.y + x * s + y * c]); };

/** Blocks gathered by tone, one path for each, however many there are. */
function pile(lamp, bright, rng) {
  const by = new Map();
  return {
    add(pts, color, tint) { if (pts.length < 3) return; const t = Math.floor(rng() * TONES), key = lit(color, lamp, bright * (1 + (t / (TONES - 1) - 0.5) * 2.2 * tint)); by.set(key, (by.get(key) || '') + d(pts)); },
    svg:() => [...by].map(([fill, path]) => `<path fill="${fill}" d="${path}"/>`).join('')
  };
}

/** An object from straight above, by its own blocks and as large as stones are drawn here, so that a small one can be seen. One in a corner stands further in for it. */
function thing(room, look, o, heap, k, walls) {
  const c = Math.cos(o.turn), s = Math.sin(o.turn), big = o.on === 'floor' ? Math.max(k, METRE * 0.7) : METRE, out = Math.hypot(o.x, o.z) || 1, X = o.x * k, Z = o.z * k;
  const near = o.on === 'corner' ? Math.max(0, o.size * 0.5 * (big - k) / Math.sin(room.interior * Math.PI / 360)) : 0, x = X - o.x / out * near, z = Z - o.z / out * near;
  for (const b of blocksOf(room, o).sort((p, q) => p.y - q.y)) { const bx = x + (b.x * c + b.z * s) * big, bz = z + (b.z * c - b.x * s) * big; heap.add(cut(face({ x:bx, y:bz, w:b.w * big, h:b.d * big }, b.shape === 'column' ? 'pebble' : 'box', -(o.turn + (b.ry || 0))), walls), paintOf(room, look, b.paint), b.tint + 0.1); }
  return `<g class="object" data-kind="${o.kind}" stroke="#050408" stroke-opacity=".55" stroke-width=".35">${heap.svg()}${o.kind === 'bowl' ? pool(x, z, 7, '#ffb060', 0.8) : ''}</g>`;
}

/** The slice of a trap on the drawing, k units to a metre. part: another part of it than the whole. */
export function sliceOf(trap, k, { slice:[a, b], reach } = trap) {
  const x = trap.x * k, y = trap.z * k, r = reach * k, at = q => `${n(x + Math.cos(q * Math.PI / 180) * r)} ${n(y + Math.sin(q * Math.PI / 180) * r)}`; if (b - a >= 360) return `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 1 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 1 ${n(-r * 2)} 0Z`; return `M${n(x)} ${n(y)}L${at(a)}A${n(r)} ${n(r)} 0 ${+(b - a > 180)} 1 ${at(b)}Z`;
}
// a sign for each kind, one unit wide, drawn in its slice
const SIGNS = { spikes:'M-.5 .35L-.33 -.4L-.16 .35L0 -.4L.16 .35L.33 -.4L.5 .35', blade:'M-.45 .4Q-.3 -.4 .5 -.35Q0 -.1 -.45 .4Z', falling:'M-.35 .4L.35 .4M-.3 -.1L-.1 -.45L.25 -.4L.35 -.05L0 .15Z', fire:'M0 -.5Q.45 0 .25 .35Q0 .55 -.25 .35Q-.4 .05 -.12 -.1Q0 -.2 0 -.5Z', frost:'M0 -.5V.5M-.43 -.25L.43 .25M-.43 .25L.43 -.25', gas:'M-.5 .2Q-.25 -.05 0 .2T.5 .2M-.5 -.2Q-.25 -.45 0 -.2T.5 -.2' };
/** A trap at rest: its slice, dotted, and its sign. */
function snare(t, k) {
  const a = (t.slice[0] + t.slice[1]) / 2 * Math.PI / 180, far = t.slice[1] - t.slice[0] >= 360 ? 0 : t.reach * 0.6, s = Math.max(3.4, Math.min(6, t.reach * k * 0.9)), path = sliceOf(t, k), sign = `transform="translate(${n((t.x + Math.cos(a) * far) * k)} ${n((t.z + Math.sin(a) * far) * k)}) scale(${n(s)})" d="${SIGNS[t.kind]}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  return `<g class="trap" data-kind="${t.kind}"><path d="${path}" fill="#050408" fill-opacity=".3" stroke="#050408" stroke-width=".9"/><path d="${path}" fill="none" stroke="#fff3d6" stroke-width=".4" stroke-dasharray="1 1.2"/><path ${sign} stroke="#050408" stroke-width=".42"/><path ${sign} stroke="#fff3d6" stroke-width=".17"/></g>`;
}

let ids = 0;
/** A soft pool of light. */
const pool = (x, y, r, color, k) => { const id = 'pool' + ++ids; return `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${n(k)}"/><stop offset=".35" stop-color="${color}" stop-opacity="${n(k * 0.45)}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient><circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="url(#${id})"/>`; };

export function roomSvg(room, look = room.look) {
  const wall = WALLS[look.walls], ground = GROUNDS[look.ground], rng = mkRng(room.seed), size = room.outer, floor = size * FLOOR, k = floor / room.radius, bright = 0.42 + look.bright * 0.62;
  const lampHex = lightHex(look.light), lamps = lampHex ? [lampHex] : MIX, lampOf = i => rgb(lamps[i % lamps.length]), white = [235, 228, 240], under = lampHex ? rgb(lampHex) : white;
  const walls = wallsOf(room, k), out = [pool(0, 0, size * 1.9, lampHex || '#b9a8d8', 0.34 * Math.min(1.4, look.bright))];
  const ring = r => cornersOf(room, r / room.radius).map(v => [v.x, v.z]);

  // the dark under everything, a little larger than the walls
  out.push(`<path fill="#050408" stroke="#050408" stroke-width="2.4" stroke-linejoin="round" d="${d(ring(size))}"/>`);

  // ── ground
  const base = ground.molten ? hex(rgb(ground.back)) : lit(ground.flat || ground.bumpy ? ground.color : ground.back, under, bright * 0.9);
  out.push(`<path class="ground" fill="${base}" d="${d(ring(floor))}"/>`);
  if (!ground.flat) {
    const heap = pile(under, bright, rng);
    for (const p of ground.build(rng, floor * 2 / METRE + 0.4)) heap.add(cut(face({ x:p.x * METRE, y:p.z * METRE, w:p.w * METRE, h:p.d * METRE }, ground.shape, p.ry), walls), p.color ?? ground.color, p.tint);
    out.push(heap.svg());
  }

  // ── what lies on the floor, and the light through a hole in the roof
  const things = (room.objects || []).map(o => ({ o, heap:pile(under, bright, rng) })), draw = on => { for (const { o, heap } of things) if (on.includes(o.on)) out.push(thing(room, look, o, heap, k, walls)); }; draw(['floor']); for (const t of room.traps || []) out.push(snare(t, k));
  const hole = openingOf(room); if (hole.length) { const m = hole.reduce((n, p) => [n[0] + p.x * k / hole.length, n[1] + p.z * k / hole.length], [0, 0]); out.push(`<path class="opening" fill="#c9d9f6" fill-opacity=".3" d="${d(hole.map(p => [p.x * k, p.z * k]))}"/>`, pool(m[0], m[1], floor * 0.5, '#c9d9f6', 0.55)); }

  // ── walls: along the wall, then up it, which from above is outward
  const lean = (w, x, y) => { const s = 1 + y * (1 / FLOOR - 1); return [(w.a.x + w.ex * x) * s, (w.a.z + w.ez * x) * s]; }, tall = (size - floor) / METRE;
  walls.forEach((w, i) => {
    const L = w.L / METRE, turned = lampOf(i), side = bright * (0.8 + 0.16 * w.nz), quad = (a, b, y0 = 0, y1 = 1) => [lean(w, a, y0), lean(w, b, y0), lean(w, b, y1), lean(w, a, y1)];
    const doors = room.doors.filter(q => q.wall === i).map(q => ({ at:q.at * k, half:Math.max(1.5, q.width * k / 2) }));
    out.push(`<path fill="${lit(wall.back || wall.color, turned, side * (wall.flat ? 1 : 0.8))}" d="${d(quad(0, w.L))}"/>`);
    if (!wall.flat) {
      const heap = pile(turned, side, rng), parts = wall.build(rng, L, tall).map(p => { const h = Math.min(p.h, tall * 1.1); return { ...p, h, y:Math.min(p.y, tall * 1.1 - h / 2) }; });
      for (const p of openFor(doors.map(q => ({ at:q.at / METRE, width:q.half * 2 / METRE, height:Infinity })), parts)) heap.add(face(p, wall.shape, p.rz).map(([x, y]) => lean(w, x * METRE, Math.max(0, y / tall))), p.color ?? wall.color, p.tint);
      out.push(heap.svg());
    }
    // doorways: a dark way through, between two posts
    for (const { at, half } of doors) {
      out.push(`<path class="door" fill="#0d0a12" d="${d(quad(at - half, at + half, -0.02, 1.06))}"/>`);
      for (const s of [-1, 1]) { const a = at + s * (half + 0.45); out.push(`<path fill="${lit(wall.color, turned, side * 0.62)}" d="${d(quad(a - 0.55, a + 0.55, -0.06, 1.04))}"/>`); }
    }
  });

  // ── where wall meets floor, the corner posts, and the rim
  out.push(`<path fill="none" stroke="#000" stroke-opacity=".45" stroke-width="1.1" d="${d(ring(floor))}"/>`);
  if (!wall.flat) ring(floor).forEach(([x, y], i) => { const s = 1 / FLOOR; out.push(`<path stroke="${lit(wall.color, lampOf(i), bright * 0.55)}" stroke-width="1.7" stroke-linecap="round" d="M${n(x)} ${n(y)}L${n(x * s)} ${n(y * s)}"/>`); });

  draw(['corner', 'wall', 'roof']);

  // ── torches, where the 3D room has them
  const count = Math.min(room.sides, 4), flames = [];
  for (let i = 0; i < count; i++) {
    const q = Math.floor(i * room.sides / count), w = walls[q], at = clearSpot(room, wallsOf(room)[q], q) * k, [x, y] = lean(w, at, 0.25), c = lamps[i % lamps.length];
    out.push(pool(x + w.nx * floor * 0.12, y + w.nz * floor * 0.12, floor * (lampHex ? 0.95 : 0.8), c, (lampHex ? 0.42 : 0.6) * Math.min(1.5, look.bright)));
    flames.push(`<circle cx="${n(x)}" cy="${n(y)}" r="1.15" fill="${hex(blend(rgb(c), [255, 255, 255], 0.65))}"/>`);
  }
  return out.join('') + flames.join('');
}
