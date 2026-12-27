/* The sums behind the metrics. Pure: numbers in, numbers out.
 *
 * SLICES   every limb owns the floor between it and its neighbours: from halfway to the one on its left, to halfway to the one on its right.
 *          That slice, as far as the limb strikes, is an area. Reach further with the same limb and the area stays the same, so the angle closes:
 *              angle at r = own angle * (own reach / r)^2
 *          What stands on the floor shares the floor. Jaws and wings share the air above it, so a head never takes room from a foreleg.
 *          Close is a wide arc, mid a narrow one, far a line. The arc of light, the circle on the floor and who is hit all read that one slice.
 * HEIGHT   a wall is as tall as an angle says: half the outside angle of the room, looking up from inside it.
 */
import { extAngle } from './geometry.js';
import { innerRadius } from './room.js';
import { riseAt } from './roofs.js';

const RAD = Math.PI / 180, wrap = d => ((d + 180) % 360 + 360) % 360 - 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LEAST = 7, WIDEST = 150;                                           // degrees: no slice is narrower, or wider
const STEEP = 60, SWING = 130, DROP = 80;                                // a cut steeper than this always falls, and swings less far to either side, or it would pass under and behind the body

/** The size a body is born with: small ones as often as large ones. q is a number from 0 to 1. */
export const sizeFor = (body, q) => body.vary ? body.vary[0] * (body.vary[1] / body.vary[0]) ** q : 1;
export const sizeName = (M, k) => M.sizes.find(s => k < s[1])[0];
/** What a size does to a number, by the name of its power in growth. */
export const grown = (M, k, what) => k ** M.growth[what];
/** From the floor to the top of its head, in the air or not. */
export const topOf = (M, def, k = 1) => (M.bodies[def.id]?.tall ?? 2) * k + (def.fly || 0);

/** How far each band goes, from the middle of the body. far is 0 for those who cannot throw. */
export function bandsOf(M, id, k = 1) {
  const b = M.bodies[id], g = grown(M, k, 'reach'), close = (b.foot + b.arm) * g, mid = close + Math.max(1.3, b.arm / 2) * g;
  return { stand:b.foot * g, close, mid, far:b.far ? Math.max(b.far, mid) : 0 };
}
/** The floor a limb owns, in degrees round the body: [from, to]. from can be below -180 for a limb behind. */
export function ownSlice(body, limb) {
  const air = l => l.kind === 'jaw' || l.kind === 'wing', L = body.limbs.filter(l => air(l) === air(limb)), gap = way => Math.min(...L.filter(o => o !== limb).map(o => { const d = wrap(o.at - limb.at) * way; return d > 0 ? d : d + 360; }), WIDEST);
  return [limb.at - gap(-1) / 2, limb.at + gap(1) / 2];
}
/** The slice of a limb that reaches r: the same area, so a smaller angle the further it goes. at: where it aims. It can only aim inside the floor it owns. */
export function sliceAt(M, id, limb, r, k = 1, at = limb.at) {
  const [a, b] = ownSlice(M.bodies[id], limb), near = bandsOf(M, id, k).close, f = Math.min(1, (near / Math.max(near, r)) ** 2), half = clamp((b - a) / 2 * f, LEAST, WIDEST / 2), own = (a + b) / 2, mid = f < 1 ? own + clamp(wrap(at - own), (a - b) / 2, (b - a) / 2) : own;
  return [mid - half, mid + half];
}
/** Whether an angle round the body, in degrees, is in a slice. pad: how wide the foe itself is, seen from there. */
export const inSlice = ([a, b], at, pad = 0) => Math.abs(wrap(at - (a + b) / 2)) <= (b - a) / 2 + pad;
/** The swing that fills a slice: roll, from and to, as knights have them, with at for the side of the body it is on. */
export function cutFor(limb, [a, b], roll, way = 1) {
  const at = (a + b) / 2, flat = Math.max(0.12, Math.cos(roll * RAD)), steep = Math.abs(roll) > STEEP, half = Math.min(steep ? DROP : SWING, (b - a) / 2 / flat) * (steep ? 1 : way);
  return { limb:limb.id, at, roll, from:half, to:-half };
}
/** The limb to use on a foe at this angle: the one whose slice at that distance points at it best. */
export function limbFor(M, id, kinds, at, r, k = 1) {
  return M.bodies[id].limbs.filter(l => kinds.includes(l.kind)).map(l => ({ l, off:Math.abs(wrap(at - l.at)) })).sort((p, q) => p.off - q.off).map(p => p.l)[0];
}
/** A plain attack, ready to use: its reach, its slice and its arc all from the limb. */
export function moveFor(M, id, name, at, k = 1, way = 1) {
  const m = M.moves[name], bands = bandsOf(M, id, k), reach = bands[m.band]; if (!reach) return null;
  const base = { id:name, name:m.name, kind:'active', plain:true, move:'limb', cost:0, cool:0, el:0, range:[0, reach], power:m.power, wind:m.wind, time:m.time, force:m.force, mark:m.mark, low:m.low, dash:m.dash, band:m.band };
  if (m.shape === 'rain') return { ...base, shape:'rain', drops:m.drops };
  const limb = limbFor(M, id, m.with, at, reach, k); if (!limb) return null;
  let slice = sliceAt(M, id, limb, reach, k, at);
  if (m.side) { const s = Math.sign(limb.at) || 1, own = M.bodies[id].limbs.filter(l => m.with.includes(l.kind) && (Math.sign(l.at) || s) === s).map(l => ownSlice(M.bodies[id], l)); slice = [Math.min(...own.map(o => o[0])), Math.max(...own.map(o => o[1]))]; if (slice[1] - slice[0] > WIDEST) { const c = clamp(at, slice[0] + WIDEST / 2, slice[1] - WIDEST / 2); slice = [c - WIDEST / 2, c + WIDEST / 2]; } }
  return { ...base, shape:m.band === 'far' ? 'line' : 'arc', limb:limb.id, slice, cuts:[cutFor(limb, slice, m.roll, way)] };
}
/** The floor a slice covers, in square metres. */
export const areaOfSlice = ([a, b], r) => (b - a) * RAD / 2 * r * r;

/** How a room looks up. top: the tallest body in it, in metres. rest is its height when nobody is taller than its angles, height what it is now, lift the angle that gives. */
export function headOf(M, room, top = 0) {
  const R = M.rooms, away = innerRadius(room) * R.back, own = room.long ? 45 : extAngle(room.sides) / 2, rest = R.eye + away * Math.tan(own * RAD) * (room.roof?.tall ?? 1);
  const height = Math.min(R.most, Math.max(rest, top * R.headroom));
  return { rest, height, own, lift:Math.atan((height - R.eye) / away) / RAD, people:1.9 / height };
}
/** How tall the room should be for whoever is standing in it, and one step of the way there. It rises quickly and settles slowly. */
export const riseTo = (M, now, want, dt) => want > now ? Math.min(want, now + M.rooms.rise * dt) : Math.max(want, now - M.rooms.settle * dt);
/** How much of the height the roof takes. A roof of its own (roofs.js) leaves the walls at its pitch and is level at the top, so it climbs half as far as that angle would. It never begins lower than a head can be. */
export const crownOf = (M, room) => !room.roof ? M.structures[room.long ? 4 : room.sides].crown : Math.min(1 - M.roofs.clear, innerRadius(room) * Math.tan(room.roof.pitch * RAD) / 2 / headOf(M, room).rest);
/** The ceiling over a point of the floor. It starts at the top of the walls, less the crown, and closes towards the middle as its vault does. */
export function ceilingAt(M, room, height, x, z) {
  if (room.roof) return height * (1 - crownOf(M, room) * (1 - riseAt(room, x, z)));
  const S = M.structures[room.long ? 4 : room.sides], q = clamp(1 - Math.hypot(x, z) / innerRadius(room), 0, 1), wall = height * (1 - S.crown), c = height - wall;
  const up = { spire:q ** 1.6, beams:1, tent:q, ribs:Math.sqrt(q), broken:x > 0 ? Math.sqrt(q) : q * 0.6, dome:Math.sqrt(1 - (1 - q) ** 2) }[S.vault];
  return wall + c * up;
}
