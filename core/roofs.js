/* A roof for each room. A room has one only when somebody asks: furnish() in objects.js, or room.roof = roofOf(room).
 *
 *   { vault, pitch, lean, toward, twist, tiers, open }
 *
 * vault    the shape, one of METRICS.roofs.vaults          pitch   degrees it climbs at from the top of the walls: half the outside angle
 * lean     metres from the middle of the floor to the point under the top, toward the corner with the number toward
 * twist    degrees the ribs turn on their way up           tiers   rings, each steeper than the last
 * open     null, or a hole with light coming in: { side:-1, wide } round the top, { side, wide } where the roof over that wall has fallen
 *
 * of, says  only for a roof out of a pack (packs.js): its name there, and its words. It may climb by a rule of its own
 *
 *   roofOf(room, { vault:['ribs', 'steps'], open:0.5 })    a wish narrows a part: a list for vault, [least, most] for a number, a chance for open
 *   hole:'top' or 'side' says where it is open, and tall:1.5 makes the room rise half as steeply again as its angles would. tall is in the roof only if it was asked for
 *
 * Every point under a roof has three numbers. side: the wall it belongs to. u: how far along that wall, 0 to 1. s: how far out, 0 under the top and 1 at the wall.
 * riseAt() turns them into a share of the climb, and ceilingAt (measure.js) into metres. Ribs, holes, map and mesh all go through these.
 */
import { METRICS } from './metrics.js';
import { extAngle, intAngle } from './geometry.js';
import { between, mkRng } from './rng.js';
import { areaOf, cornersOf, innerRadius } from './room.js';
import { shelfOf } from './shelf.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mod = (v, n) => (v % n + n) % n, smooth = v => { const k = clamp(v, 0, 1); return k * k * (3 - 2 * k); }, round = (v, k) => Math.round(v * k) / k;
/** The wall over which a broken roof has come down: the one its top leans away from. */
const downAt = ({ toward }, n) => (toward + Math.floor(n / 2)) % n;
const within = (v, range) => range === undefined ? v : Array.isArray(range) ? clamp(v, range[0], range[1]) : range;

export function roofOf(room, wish = {}, R = METRICS.roofs) {
  const rng = mkRng(Math.imul(room.seed, 40503) + 9091), n = room.sides, own = METRICS.structures[n].vault, half = extAngle(n) / 2;
  const [q, far, turn, way, corner, hole, where, wide] = Array.from({ length:8 }, rng), all = Object.keys(R.vaults).filter(k => R.vaults[k].fits.includes(n));
  const some = wish.vault ? all.filter(k => wish.vault.includes(k)) : [own, ...all], list = some.length ? some : all, vault = list[Math.floor(q * list.length)], V = R.vaults[vault];     // the shape its angles always had comes up twice as often
  const most = innerRadius(room) * R.lean * (180 - intAngle(n)) / 120, tiers = 1 + R.tiers.filter(m => areaOf(room) > m).length, toward = Math.floor(corner * n), side = (wish.hole ? wish.hole === 'top' : where >= 0.5) ? -1 : vault === 'broken' ? downAt({ toward }, n) : Math.floor(where * 2 % 1 * n), [a, b] = side < 0 ? R.hole : R.gap;
  return { vault, pitch:within(half, wish.pitch), lean:round(within(most * (0.25 + far * 0.75), wish.lean), 100), toward, twist:round(within(half * (0.2 + turn * 0.8), wish.twist), 10) * (way < 0.5 ? -1 : 1),
    tiers:V.rings ? Math.round(within(tiers, wish.tiers)) : 1, open:hole < (wish.open ?? R.open) ? { side, wide:round(a + wide * (b - a), 100) } : null, ...(wish.tall ? { tall:wish.tall } : {}), ...(wish.of ? { of:wish.of, says:wish.says } : {}) };
}

// ── where a point is under its roof ──
const frames = new WeakMap();
/** The walls in order round the room, the point under the top, and what the shape needs to know of them. Worked out once for each roof. */
function frame(room) {
  const roof = room.roof; let F = frames.get(roof); if (F && F.turn === room.turn && F.radius === room.radius) return F;
  const C = cornersOf(room), n = C.length, c = C[roof.toward % n], l = Math.hypot(c.x, c.z), top = { x:c.x / l * roof.lean, z:c.z / l * roof.lean };
  const W = C.map((a, i) => { const b = C[(i + 1) % n], L = Math.hypot(b.x - a.x, b.z - a.z), ex = (b.x - a.x) / L, ez = (b.z - a.z) / L, w = { a, b, L, ex, ez, nx:-ez, nz:ex }; w.far = w.nx * (top.x - a.x) + w.nz * (top.z - a.z); return w; });
  const axis = W[roof.toward % n], px = axis.ex, pz = axis.ez, reach = way => Math.max(...C.map(v => ((v.x - top.x) * px + (v.z - top.z) * pz) * way));   // a barrel runs in from this wall
  F = { turn:room.turn, radius:room.radius, C, W, n, top, px, pz, dx:-pz, dz:px, left:reach(-1), right:reach(1), k:roof.twist / extAngle(n), climb:shelfOf(room).roofs[roof.of]?.climb || CLIMB[roof.vault] }; frames.set(roof, F); return F;
}
export const topOfRoof = room => frame(room).top;
/** v: the wall and how far along it, in one number that goes round the room. */
export function pointUnder(room, v, s) {
  const { W, n, top } = frame(room), q = mod(v, n), i = Math.min(n - 1, Math.floor(q)), w = W[i], u = q - i; return { x:top.x + (w.a.x + (w.b.x - w.a.x) * u - top.x) * s, z:top.z + (w.a.z + (w.b.z - w.a.z) * u - top.z) * s };
}
/** Where (x, z) is: { v, s }. */
export function placeUnder(room, x, z) {
  const { W, n, top } = frame(room); let s = 0, i = 0; W.forEach((w, j) => { const t = 1 - (w.nx * (x - w.a.x) + w.nz * (z - w.a.z)) / w.far; if (t > s) { s = t; i = j; } });
  if (s < 1e-9) return { v:0, s:0 }; const w = W[i], ex = top.x + (x - top.x) / s - w.a.x, ez = top.z + (z - top.z) / s - w.a.z; return { v:mod(i + clamp((ex * w.ex + ez * w.ez) / w.L, 0, 1), n), s:Math.min(1, s) };
}
/** The way of a rib: from v at the foot of the roof it turns with the twist. s from 1 to 0. */
export const ribAt = (room, v, s) => pointUnder(room, v + frame(room).k * (1 - s), s);

// ── the shapes ──
/** How steeply each direction falls away from the top. 1 is a plain slope to the wall, and less leaves the ceiling high over that stretch of wall. */
const FALL = {
  ribs:(F, i, u) => 0.3 + 0.7 * Math.abs(2 * u - 1), steps:(F, i, u) => 0.84 + 0.16 * Math.abs(2 * u - 1),
  dome(F, i, u) { const w = F.W[i], x = w.a.x + (w.b.x - w.a.x) * u, z = w.a.z + (w.b.z - w.a.z) * u; return F.W.reduce((n, o) => n + Math.max(0, 1 - (o.nx * (x - o.a.x) + o.nz * (z - o.a.z)) / o.far) ** 6, 0) ** (1 / 6); },
  barrel(F, i, u) { const w = F.W[i], d = (w.a.x + (w.b.x - w.a.x) * u - F.top.x) * F.px + (w.a.z + (w.b.z - w.a.z) * u - F.top.z) * F.pz; return d < 0 ? -d / F.left : d / F.right; }
};
const TURNS = { ribs:true, steps:true };                                  // shapes whose hollows turn along with their ribs
const TREAD = 0.74, stepsIn = tiers => tiers === 1 ? 4 : tiers === 2 ? 3 : 2;    // how much of a step is flat, and steps in a ring
/** How one ring climbs, from 0 to 1. */
const CLIMB = {
  spire:q => q ** 1.6, tent:q => q, ribs:Math.sqrt, broken:Math.sqrt, dome:q => Math.sqrt(1 - (1 - q) ** 2), barrel:q => Math.sqrt(1 - (1 - q) ** 2), beams:q => q,
  steps(q, tiers) { const m = stepsIn(tiers), j = Math.min(m - 1, Math.floor(q * m)); return (j + clamp((q * m - j - TREAD) / (1 - TREAD), 0, 1)) / m; }
};
/** Rings, one inside the other. Each climbs once more as much as the first did, in the same width. */
function ringed(q, tiers, climb) { const i = Math.min(tiers - 1, Math.floor(q * tiers)), all = tiers * (tiers + 1) / 2; return (i * (i + 1) / 2 + (i + 1) * climb(clamp(q * tiers - i, 0, 1), tiers)) / all; }

// a cut stone: over each wall one flat facet to a point M, and two more from there to the top
const CUT = 0.55, HIGH = 0.74, cutAt = F => 0.5 + 0.3 * clamp(F.k * 2, -1, 1);
function creaseOf(F, u) { const m = cutAt(F), [a, b] = u > m ? [1 - u, 1 - m] : [u, m]; return b < 1e-6 ? 1 : 1 / (1 - a + a / (CUT * b) - a * (1 - b) / b); }
function facet(F, u, s) { const c = creaseOf(F, u), at = HIGH * (1 - Math.max(s, c)) / (1 - CUT); return s >= c ? at : 1 - s * (1 - at) / c; }

/** Where the hollows and the hole are, for a point: turned back to the foot of the roof. */
const footOf = (F, roof, v, s) => mod(TURNS[roof.vault] ? v - F.k * (1 - s) : v, F.n), split = (F, v) => { const i = Math.min(F.n - 1, Math.floor(v)); return [i, v - i]; };
/** How much of a broken roof has come down at a foot, 0 to 1. */
const fallen = (F, roof, v) => { const d = Math.abs(mod(v - downAt(roof, F.n) - 0.5 + F.n / 2, F.n) - F.n / 2); return smooth(1.35 - d) * (0.86 + 0.14 * Math.abs(mod(v * 4, 2) - 1)); };
function shareAt(F, roof, v, s) {
  const foot = footOf(F, roof, v, s), [i, u] = split(F, foot); if (roof.vault === 'fold') return facet(F, u, s);
  const q = clamp(1 - s * (FALL[roof.vault] ? FALL[roof.vault](F, i, u) : 1), 0, 1), up = ringed(q, roof.tiers, F.climb);
  return roof.vault === 'beams' ? 0.5 + up / 2 : roof.vault === 'broken' ? up * (1 - 0.5 * fallen(F, roof, foot) * smooth(s / 0.4)) : up;
}
/** How far up the climb the roof is over a point of the floor, 0 to 1. Where it is open, this is where the stone would be. */
export function riseAt(room, x, z) { const { v, s } = placeUnder(room, x, z); return shareAt(frame(room), room.roof, v, s); }

// ── the hole ──
const GAP = [0.4, 0.84];                                                  // from where to where a fallen side reaches, at its middle
const teeth = v => 0.035 * Math.sin(v * 41) + 0.03 * Math.sin(v * 97 + 1);
/** From where to where along s there is no stone, at the foot v. Null where the roof is whole. */
function gapAt(F, roof, v) {
  const o = roof.open; if (!o) return null; if (o.side < 0) return [0, o.wide]; const [i, u] = split(F, v), from = (1 - o.wide) / 2;
  if (i !== o.side || u < from || u > 1 - from) return null; const edge = Math.min(1, (0.5 - Math.abs(u - 0.5) - from) / 0.12); return [GAP[0] - teeth(u) + 0.12 * (1 - edge), GAP[1] + teeth(u + 0.125) - 0.12 * (1 - edge)];
}
export function openAt(room, x, z) { if (!room.roof?.open) return false; const F = frame(room), { v, s } = placeUnder(room, x, z), g = gapAt(F, room.roof, footOf(F, room.roof, v, s)); return !!g && s > g[0] - 1e-9 && s < g[1]; }
const outOf = (F, roof, foot, s) => TURNS[roof.vault] ? foot + F.k * (1 - s) : foot;
/** The edge of the hole, as points on the floor under it. Empty if there is none. */
export function openingOf(room) {
  const roof = room.roof; if (!roof?.open) return []; const F = frame(room), { side, wide } = roof.open, at = (v, s) => pointUnder(room, outOf(F, roof, v, s), s);
  if (side < 0) return Array.from({ length:F.n * 4 }, (_, i) => at(i / 4, wide));
  const U = Array.from({ length:17 }, (_, i) => side + 0.5 + wide * (i / 16 - 0.5)).map(v => clamp(v, side + (1 - wide) / 2 + 1e-9, side + (1 + wide) / 2 - 1e-9)); return [...U.map(v => at(v, gapAt(F, roof, v)[1])), ...U.reverse().map(v => at(v, gapAt(F, roof, v)[0]))];
}

// ── what a view builds ──
/** The roof as four-cornered stones: [{ at:[p, p, p, p], row, col }], each p a point { x, z } on the floor under it. Rows run round the room, and the hole is left out. A cut stone has one row and col for each of its facets. */
export function stonesOf(room, across = 8, up = 18) {
  const F = frame(room), roof = room.roof, out = [], fold = roof.vault === 'fold', fall = FALL[roof.vault] || (() => 1), m = stepsIn(roof.tiers) * roof.tiers;
  const levels = roof.vault === 'steps' ? [0, ...Array.from({ length:m }, (_, j) => [(j + TREAD / 2) / m, (j + TREAD) / m, (j + 1) / m]).flat()] : Array.from({ length:up + 1 }, (_, j) => j / up);
  // where row j crosses the line at u: at one height of the climb, or for a cut stone on both sides of its crease
  const cross = (i, u, j) => { if (fold) { const c = creaseOf(F, u), h = up / 2; return j < h ? 1 - (1 - c) * j / h : c * (1 - (j - h) / h); } return j ? Math.min(1, (1 - levels[j]) / Math.max(1e-6, fall(F, i, u))) : 1; };
  const us = Array.from({ length:across + 1 }, (_, k) => k / across), o = roof.open; if (fold) us.push(cutAt(F)); if (o && o.side >= 0) for (let k = 0; k <= 8; k++) us.push((1 - o.wide) / 2 + o.wide * k / 8); us.sort((a, b) => a - b);
  for (let i = 0; i < F.n; i++) for (let k = 0; k + 1 < us.length; k++) {
    const a = us[k], b = us[k + 1]; if (b - a < 1e-6) continue; const ga = gapAt(F, roof, i + a + 1e-7), gb = gapAt(F, roof, i + b - 1e-7), bands = ga && gb ? [[0, 0, ga[0], gb[0]], [ga[1], gb[1], 1, 1]] : [[0, 0, 1, 1]];
    for (const [a0, b0, a1, b1] of bands) for (let j = 0; j + 1 < (fold ? up + 1 : levels.length); j++) {
      const s = [[a, j, a0, a1], [b, j, b0, b1], [b, j + 1, b0, b1], [a, j + 1, a0, a1]].map(([u, q, lo, hi]) => clamp(cross(i, u, q), lo, hi)); if (s[0] - s[3] < 1e-6 && s[1] - s[2] < 1e-6) continue;
      out.push({ at:[a, b, b, a].map((u, q) => pointUnder(room, outOf(F, roof, i + u, s[q]), s[q])), ...(fold ? { row:j < up / 2 ? 0 : 1, col:i * 4 + (a < cutAt(F) - 1e-6 ? 0 : 2) } : { row:j, col:i * across + Math.floor(a * across + 1e-6) }) });
    }
  }
  return out;
}
/** The ribs: each a line of points { x, z } under the stone, broken off where the roof is open. Beams are not among them. */
export function ribsOf(room, steps = 16) {
  const F = frame(room), roof = room.roof, V = METRICS.roofs.vaults[roof.vault], lines = [], { top, W, n } = F;
  if (roof.vault === 'barrel') {                                          // arches from side to side, turned by the twist
    const far = Math.max(...F.C.map(c => (c.x - top.x) * F.dx + (c.z - top.z) * F.dz)), near = Math.min(...F.C.map(c => (c.x - top.x) * F.dx + (c.z - top.z) * F.dz)), t = roof.twist * Math.PI / 360, ux = F.px * Math.cos(t) + F.dx * Math.sin(t), uz = F.pz * Math.cos(t) + F.dz * Math.sin(t), many = 3 + roof.tiers;
    for (let i = 0; i < many; i++) { const q = near + (far - near) * (i + 0.5) / many, line = chordOf(W, top.x + F.dx * q, top.z + F.dz * q, ux, uz); if (line) lines.push(Array.from({ length:steps * 2 + 1 }, (_, k) => ({ x:line[0].x + (line[1].x - line[0].x) * k / steps / 2, z:line[0].z + (line[1].z - line[0].z) * k / steps / 2 }))); }
  } else for (let i = 0; i < n * V.ribs; i++) lines.push(Array.from({ length:steps + 1 }, (_, k) => ribAt(room, i / V.ribs, 1 - k / steps)));
  return lines.flatMap(L => { const out = []; let now = []; for (const p of L) { if (openAt(room, p.x, p.z)) { if (now.length > 1) out.push(now); now = []; } else now.push(p); } if (now.length > 1) out.push(now); return out; });
}
/** The stretch of a line through (x, z) that is inside these walls, or null. */
function chordOf(W, x, z, ux, uz) {
  let a = -1e3, b = 1e3; for (const w of W) { const d = w.nx * (x - w.a.x) + w.nz * (z - w.a.z), v = w.nx * ux + w.nz * uz; if (Math.abs(v) < 1e-9) { if (d < 0) return null; } else if (v > 0) a = Math.max(a, -d / v); else b = Math.min(b, -d / v); }
  return b - a > 0.8 ? [{ x:x + ux * a, z:z + uz * a }, { x:x + ux * b, z:z + uz * b }] : null;
}
/** Beams from wall to wall, for a roof of beams: [{ x, z, turn, long, layer }]. Each layer lies across the last, turned a little further by the twist. */
export function beamsOf(room) {
  const { W, top } = frame(room), roof = room.roof, out = []; if (roof.vault !== 'beams') return out; const base = W[roof.toward % W.length], first = Math.atan2(base.ez, base.ex) + roof.twist * Math.PI / 180, gap = METRICS.roofs.beams;
  for (let layer = 0; layer < Math.max(2, roof.tiers); layer++) { const a = first + layer * (Math.PI / 2 + roof.twist * Math.PI / 360), ux = Math.cos(a), uz = Math.sin(a), many = Math.ceil(room.radius * 2 / gap); for (let i = -many; i <= many; i++) { const q = (i + 0.5) * gap * (1 + layer), line = chordOf(W, top.x - uz * q, top.z + ux * q, ux, uz); if (line) out.push({ x:(line[0].x + line[1].x) / 2, z:(line[0].z + line[1].z) / 2, turn:-a, long:Math.hypot(line[1].x - line[0].x, line[1].z - line[0].z), layer }); } }
  return out;
}

/** What a roof is made of, in words. */
export function tellRoof(room) {
  const { vault, pitch, lean, twist, tiers, open, says } = room.roof, what = { beams:'beams lie', barrel:'arches lie', fold:'facets lean', steps:'rings turn' }[vault] || 'ribs turn';
  return `${says ?? METRICS.roofs.vaults[vault].says} It climbs at ${Math.round(pitch)}°${tiers > 1 ? ` in ${tiers === 2 ? 'two' : 'three'} rings, each steeper than the last` : ''}. Its top leans ${lean.toFixed(1)} m toward a corner, and the ${what} ${Math.round(Math.abs(twist))}° to the ${twist > 0 ? 'right' : 'left'}.`
    + (open ? open.side < 0 ? ' It is open at the top, and light comes in.' : ' One side has fallen, and light comes in.' : '');
}
