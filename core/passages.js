/* The passages between two rooms, for whoever goes on foot. Only a dungeon after a plan (floors.js) has them.
 *   const p = passageOf(dungeon, corridor);      // null for a corridor without doors, and in a dungeon without a plan
 *
 *   { kind, a, b, line, wide, high, drop, seed, long, soft, peak, twin, ribs, windows, falls, traps }
 *
 * a, b      the ids of the rooms it joins                   kind   one of PASSAGES, out of the entry of its floor
 * line      a few straight pieces, [{ x, y, z }] in metres, in the measure of room a: it starts in the middle of a's door and leaves it straight, and comes straight into b's door.
 *           It follows the corridor on the map, but is 5 to 18 m long whatever the map says. y is how far down the floor is, 0 at both doors
 * twin      the other way round, only in a ring             wide, high   metres from wall to wall, and to the top of the walls. soft: a side way, which is narrower
 * peak      how steeply its roof climbs from the walls to the middle, in degrees at a and at b
 * drop      how deep it goes, in metres                     long   metres along line
 * ribs, windows, falls   what stands at which metre: [at], [{ at, side, wide, low, high }], [{ at, half, side, out, of }]. side is 1 or -1, as in spotAt
 * traps     none, or one as in a room (traps.js), with { at, side } as well. It ends short of the middle, so there is always a way past it
 *
 * ANGLES  a bent one turns by the outside angle of room a. The slope of a sloping one, and the pitch of every roof, is a quarter of it. The bays of a gallery are as long as its half makes them.
 *         A ring has a corner at every outside angle.
 * PLACE   a spot is a metre s along line and a metre across it, so anything new has a place: { at, side } and spotAt. No room knows of a passage, and none has an id among rooms.
 * SEATS   while rooms drift the record stays true: only its doors count, and seatOf says how a room stands to it now, even with its doors hung afresh.
 * No drawing here, and no chance but for the seed. The numbers are in METRICS.passages.
 */
import { extAngle } from './geometry.js';
import { METRICS } from './metrics.js';
import { mkRng } from './rng.js';
import { doorAt, doorTo, fromWall, onWay, wallsOf, wayBetween } from './room.js';
import { trapOnWay } from './traps.js';

const RAD = Math.PI / 180, TAU = Math.PI * 2, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), gap = (p, q) => Math.hypot(q.x - p.x, q.z - p.z);
const UNIT = 0.16,           // metres to a unit of the map
  START = 0.9,               // metres it goes straight before the first corner, and after the last
  ARC = 25 * RAD;            // where a passage follows a curve, no corner is sharper than this
export const DOOR = 0.5;     // metres to either side of the middle where somebody fits through a door
const NONE = [];

/** The door of a room to another, in the room: its middle, and the way into the room. */
function mouth(room, to) { const d = doorTo(room, to), w = d && wallsOf(room)[d.wall]; return d ? { ...doorAt(room, d), nx:w.nx, nz:w.nz } : null; }
/** Which kind a corridor is, and how many times as wide. A side way takes the narrowest its floor has. */
function kindOf(plan, floor, soft, rng) {
  const L = (plan[floor]?.passages || []).map(p => typeof p === 'string' ? { kind:p } : p), K = METRICS.passages.kinds; if (!L.length) return { kind:'straight', wide:1 };
  const pick = L[Math.floor(rng() * L.length)], w = p => K[p.kind].wide * (p.wide || 1); return { wide:1, ...(soft ? L.reduce((p, q) => w(q) < w(p) ? q : p) : pick) };
}

export function passageOf({ plan, rooms }, corridor) {
  if (!plan || corridor.through) return null; const M = METRICS.passages, [a, b] = rooms[corridor.from].seed <= rooms[corridor.to].seed ? [corridor.from, corridor.to] : [corridor.to, corridor.from], A = rooms[a], B = rooms[b];
  const p = mouth(A, b), q = mouth(B, a); if (!p || !q) return null;
  const seed = (Math.imul(A.seed, 31) + B.seed) >>> 0, rng = mkRng(seed), soft = !!corridor.soft, { kind, wide:times } = kindOf(plan, A.floor, soft, rng), K = M.kinds[kind], wide = Math.round(K.wide * times * (soft ? M.soft : 1) * 100) / 100, half = wide / 2, turn = extAngle(A.sides);
  const P = { kind, a, b, line:null, wide, high:K.high, drop:0, seed, long:0, soft, peak:[turn / 4, extAngle(B.sides) / 4], twin:null, ribs:NONE, windows:NONE, falls:NONE, traps:NONE };

  // the way on the map, made as long as is pleasant on foot. All of it as seen from door a: x ahead, y to the side
  const way = wayBetween(A, B), dir = Math.atan2(-p.nz, -p.nx), T = wrap(Math.atan2(q.nz, q.nx) - dir), hand = rng() < 0.5 ? 1 : -1, share = rng();
  const dx = way[3][0] - way[0][0], dy = way[3][1] - way[0][1], far = Math.hypot(dx, dy) || 1, least = Math.max(M.long[0], K.least), k = clamp(far * UNIT, least, M.long[1] - 1) / far, c = Math.cos(dir), s = Math.sin(dir), D = { x:(dx * c + dy * s) * k, y:(dy * c - dx * s) * k };
  const pull = Math.min(26, far * 0.36) * k * 0.5, first = turn * RAD * (Math.abs(T) > 0.5 ? Math.sign(T) : hand), legs = (mid, sharp, to = D) => () => legShape(to, T, half, mid, sharp, pull, least);
  const shapes = kind === 'ring' ? [() => ringShape(D, T, half, K, A.sides)] : kind === 'bent' ? [legs(first, true), legs(-first, true), legs(first, true, null), legs(-first, true, null)] : []; shapes.push(legs(null), legs(T / 2), ...[T / 2, hand * 1.6, -hand * 1.6].map(mid => legs(mid, false, null)));      // the last ones only where rooms leave no other way
  // no part of it may run into the rooms it joins: then the first piece is longer, or the last, or it goes another way
  const put = L => L.map(v => ({ x:p.x + v.x * c - v.y * s, y:0, z:p.z + v.x * s + v.y * c })), WA = wallsOf(A), WB = wallsOf(B), held = (W, x, z, by) => W.every(w => fromWall(w, x, z) > by);
  let least1 = Infinity; for (const make of shapes) {
    const shape = make(); let L, bad = 0; for (let n = 0; n < 24; n++) {
      L = shape.draw(); L = { line:put(L.line), twin:L.twin && put(L.twin) }; const end = L.line[L.line.length - 1], ox = end.x - q.x, oz = end.z - q.z; let inA = 0, inB = 0;
      for (const W of rims(L, half + M.clear)) for (let i = 0; i < W.length; i++) { const o = W[Math.max(0, i - 1)], m = clamp(Math.ceil(gap(o, W[i]) / 0.6), 1, 32); for (let j = 0; j < m; j++) { const t = j / m, x = W[i].x + (o.x - W[i].x) * t, z = W[i].z + (o.z - W[i].z) * t; if (held(WA, x, z, gap({ x, z }, p) > half + 0.6 ? -0.1 : 0.01)) inA++; if (held(WB, x - ox, z - oz, Math.hypot(x - end.x, z - end.z) > half + 0.6 ? -0.1 : 0.01)) inB++; } }
      bad = inA + inB; if (!bad || !shape.more(inA, inB)) break;
    }
    for (const W of rims(L, half)) for (let i = 0; i < W.length; i++) for (const t of i ? [0, 0.5] : [0]) { const o = W[i - 1] || W[i]; const { far } = nearest(L, W[i].x + (o.x - W[i].x) * t, W[i].z + (o.z - W[i].z) * t); if (!(far > half - 0.025 && far < half * 5)) bad++; }        // nor across itself
    if (lengthOf(L.line) > M.long[1]) bad += 99;                                                            // nor longer than is pleasant
    if (bad < least1) { least1 = bad; Object.assign(P, L); } if (!bad) break;
  }
  finish(P, K, turn, rng, share); if (corridor.trap) P.traps = trapOnWay(P, corridor.trap, spotAt, A.sides, plan[A.floor]); return P;
}

// ── the way it runs ──
const need = (half, turn) => (half + METRICS.passages.turn) * Math.tan(Math.min(2.2, Math.abs(turn)) / 2);     // what the inside of a corner takes of a piece
/** Lengths for pieces that go these ways, so that they end as near to D as they can. Each has a least, and a fixed one stays. */
function lay(legs, D) {
  if (!D) { for (const l of legs) l.n = Math.max(l.n, l.least); return; }
  for (let n = 0; n < 30; n++) for (const l of legs) { if (l.fixed) continue; let x = D.x, y = D.y; for (const o of legs) if (o !== l) { x -= o.n * o.ux; y -= o.n * o.uy; } l.n = Math.max(l.least, x * l.ux + y * l.uy); }
}
const leg = (way, n, least, fixed) => ({ way, ux:Math.cos(way), uy:Math.sin(way), n:Math.max(n, least), least, fixed }), sum = L => L.reduce((n, l) => n + l.n, 0);
/** Longer or shorter, if it is not as long as it should be. */
function fitLong(legs, least, most, other = 0) {
  const all = sum(legs) + other, free = legs.filter(l => !l.fixed); if (all < least) for (const l of free) l.n += (least - all) / free.length;
  if (all > most) { const over = free.reduce((n, l) => n + l.n - l.least, 0), f = over ? Math.max(0, 1 - (all - most) / over) : 1; for (const l of free) l.n = l.least + (l.n - l.least) * f; }
}
const track = legs => { const P = [{ x:0, y:0 }]; for (const l of legs) { const o = P[P.length - 1]; P.push({ x:o.x + l.ux * l.n, y:o.y + l.uy * l.n }); } return P; };
function apart(a, b, c, d) {                                              // how near two straight pieces come to each other
  const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return 0;
  const to = (r, p, q) => { const x = q.x - p.x, y = q.y - p.y, t = clamp(((r.x - p.x) * x + (r.y - p.y) * y) / (x * x + y * y || 1), 0, 1); return Math.hypot(p.x + x * t - r.x, p.y + y * t - r.y); }; return Math.min(to(a, c, d), to(b, c, d), to(c, a, b), to(d, a, b));
}
/** Out of the door, across, and straight into the other. mid: which way it goes across, or null to follow the curve. sharp: with corners, which are cut otherwise. */
function legShape(D, T, half, mid, sharp, pull, least) {
  if (mid === null) { const x = D.x - pull * (1 + Math.cos(T)), y = D.y - pull * Math.sin(T); mid = Math.atan2(y, x); if (Math.hypot(x, y) < 0.2 || Math.abs(mid) > 1.75 || Math.abs(wrap(T - mid)) > 1.75) mid = T / 2; }
  const last = wrap(T - mid), n1 = need(half, mid), n2 = need(half, last), legs = [leg(0, pull, START + n1), leg(mid, D ? D.x : 0, n1 + n2 + 0.2), leg(T, pull, START + n2)], most = METRICS.passages.long[1]; let extra = 0;
  const settle = () => {
    lay(legs, D); if (Math.max(Math.abs(mid), Math.abs(last)) > 1) for (let i = 0; i < 12; i++) { const P = track(legs); if (apart(P[0], P[1], P[2], P[3]) >= half * 2 + METRICS.passages.clear) break; legs[1].least = legs[1].n + 0.35; lay(legs, D); }
    fitLong(legs, least + extra, most);
  }; settle();
  const draw = () => {
    const P = track(legs), out = [P[0]], cut = (at, i, turn, room) => {
      const p = legs[i], q = legs[i + 1]; if (Math.abs(turn) < 1e-6) return; if (sharp && Math.abs(turn) > 0.2 || Math.abs(turn) < 0.12) { out.push(at); return; }
      const m = Math.max(1, Math.ceil(Math.abs(turn) / ARC)), r = room / Math.tan(Math.abs(turn) / 2), sgn = Math.sign(turn), from = { x:at.x - p.ux * room, y:at.y - p.uy * room }, mx = from.x - p.uy * r * sgn, my = from.y + p.ux * r * sgn;
      for (let j = 0; j <= m; j++) { const g = p.way - sgn * Math.PI / 2 + turn * j / m; out.push({ x:mx + Math.cos(g) * r, y:my + Math.sin(g) * r }); }
    }, whole = n1 + n2 || 1;
    cut(P[1], 0, mid, Math.min(legs[0].n - START, (legs[1].n - 0.1) * n1 / whole)); cut(P[2], 1, last, Math.min(legs[2].n - START, (legs[1].n - 0.1) * n2 / whole)); out.push(P[3]); return out;
  }, whole = () => { let L = draw(); for (let i = 0; i < 3; i++) { const less = least - lengthOf(L.map(v => ({ x:v.x, z:v.y }))); if (less < 1e-6) break; for (const l of legs) l.n += less / 3 + 0.01; L = draw(); } return { line:L, twin:null }; };
  return { draw:whole, more(a, b) { if (sum(legs) > most - 0.5) return false; if (a) legs[0].least = legs[0].n + 0.4; if (b) legs[2].least = legs[2].n + 0.4; settle(); return true; } };
}
/** Straight to a ring, round it on either side, and on from where the other door asks for it. */
function ringShape(D, T, half, K, sides) {
  const R = half + K.core + 0.25, out = clamp(T, -Math.PI / 2, Math.PI / 2), rest = wrap(T - out), step = TAU / sides, n = need(half, 1.3), most = METRICS.passages.long[1];
  const legs = [leg(0, 1, START + n), leg(0, R, R, true), leg(out, R, R, true), leg(out, 1, Math.max(0.3 + n + need(half, rest), Math.abs(rest) > 0.5 ? half * 2 + METRICS.passages.clear * 2 : 0)), leg(T, 1, START + need(half, rest))]; if (Math.abs(rest) < 1e-9) { legs[3].least += START - 0.3; legs.pop(); }
  const round = Math.PI * R * (1 + Math.abs(out) / Math.PI) - R * 2, settle = () => { lay(legs, D); fitLong(legs, 0, most, round); }; settle();
  const draw = () => {
    const P = track(legs), c = P[2], arc = way => { const whole = Math.PI + way * out, m = Math.max(2, Math.round(whole / step)); return Array.from({ length:m - 1 }, (_, i) => { const g = Math.PI - way * whole * (i + 1) / m; return { x:c.x + Math.cos(g) * R, y:c.y + Math.sin(g) * R }; }); };
    const from = [P[0], P[1]], to = P.slice(3); return { line:[...from, ...arc(1), ...to], twin:[...from, ...arc(-1), ...to] };
  };
  return { draw, more(a, b) { if (sum(legs) + round > most - 0.5) return false; if (a) legs[0].least = legs[0].n + 0.4; if (b) { const l = legs[legs.length - 1]; l.least = l.n + 0.4; } settle(); return true; } };
}

/** How much of a piece the corner at point i takes, on the inside. */
const taken = (line, i, half) => { const o = line[i - 1], v = line[i], e = line[i + 1]; return o && e ? half * Math.tan(Math.abs(wrap(Math.atan2(e.z - v.z, e.x - v.x) - Math.atan2(v.z - o.z, v.x - o.x))) / 2) + 0.05 : 0.05; };
/** Put a point into a line at metre s, unless there is a corner so near that it will do. */
function knot(line, s, half) { let from = 0; for (let i = 1; i < line.length; i++) { const p = line[i - 1], q = line[i], L = gap(p, q); if (s < from + L) { if (s > from + taken(line, i - 1, half) && s < from + L - taken(line, i, half)) { const t = (s - from) / L; line.splice(i, 0, { x:p.x + (q.x - p.x) * t, y:0, z:p.z + (q.z - p.z) * t }); } return; } from += L; } }
/** What a kind has beyond its way. */
function finish(P, K, turn, rng, share) {
  P.long = lengthOf(P.line); const { line } = P, half = P.wide / 2;
  if (P.kind === 'sloping') {                                             // down at a quarter of the outside angle, level in the middle, and up again
    const flat = clamp(P.long * 0.16, 1, 2.4), run = (P.long - START * 2 - flat) / 2, at = [START, START + run, START + run + flat, P.long - START]; P.drop = Math.min(K.drop, run * Math.tan(turn / 4 * RAD)); for (const s of at) knot(line, s, half);
    let s = 0; line.forEach((v, i) => { if (i) s += gap(line[i - 1], v); v.y = -P.drop * clamp(Math.min(s - at[0], at[3] - s) / run, 0, 1); });
  }
  if (P.kind === 'gallery') {
    const bay = clamp(P.wide * Math.tan(turn / 2 * RAD), 1.3, 2.6), room = P.long - START, n = Math.max(2, Math.round(room / bay)), each = room / n; P.ribs = Array.from({ length:n + 1 }, (_, i) => START / 2 + i * each);
    const both = share < 0.6, one = rng() < 0.5 ? 1 : -1, W = wallsOfPassage(P); P.windows = [];
    for (let i = 0; i < n; i++) for (const side of both ? [1, -1] : [one]) { const at = START / 2 + (i + 0.5) * each, wide = each * 0.58, q = spotAt(P, at, half * side), w = W.find(w => w.side === side && at >= w.from && at <= w.to); if (!w) continue; const x = (q.x - w.a.x) * w.ex + (q.z - w.a.z) * w.ez; if (x - wide / 2 > 0.12 && x + wide / 2 < w.L - 0.12) P.windows.push({ at, side, wide, low:K.sill[0], high:K.sill[1] }); }
  }
  if (P.kind === 'broken') {                                              // in its longest piece, and always with room to pass
    let s = 0, best = [0, 0]; line.forEach((v, i) => { if (!i) return; const L = gap(line[i - 1], v), a = Math.max(taken(line, i - 1, half), i > 1 ? 0 : 0.5), b = Math.max(taken(line, i, half), i < line.length - 1 ? 0 : 0.5); if (L - a - b > best[1] + 0.01) best = [s + a, L - a - b]; s += L; });
    const reach = Math.min(1.3, best[1] / 2 - 0.1), at = best[0] + reach + 0.1 + share * Math.max(0, best[1] - reach * 2 - 0.2); P.falls = [{ at, half:reach, side:rng() < 0.5 ? 1 : -1, out:P.wide - K.pass, of:rng() < 0.5 ? 'wall' : 'roof' }]; knot(line, at - reach, half); knot(line, at + reach, half);
  }
}

// ── reading it ──
export const lengthOf = line => line.reduce((n, v, i) => i ? n + gap(line[i - 1], v) : 0, 0);
const linesOf = p => p.twin ? [p.line, p.twin] : [p.line];
/** The spot at metre s of the line and so many metres across it: { x, y, z, ux, uz }. u is the way on, and across counts along (-uz, ux). way 1 is the other side of a ring, where s runs from 0 to long as well. */
export function spotAt(p, s, across = 0, way = 0) {
  const line = way && p.twin || p.line, all = way && p.twin ? lengthOf(line) : p.long; let left = clamp(s, 0, p.long) * all / p.long;
  for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], L = gap(a, b); if (left <= L || i === line.length - 1) { const t = Math.min(1, left / L), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L; return { x:a.x + (b.x - a.x) * t - uz * across, y:a.y + (b.y - a.y) * t, z:a.z + (b.z - a.z) * t + ux * across, ux, uz }; } left -= L; }
}
/** The nearest spot on the line to a point: { s, way, x, y, z, ux, uz, off, far, slope }. far: how far it is, off: how far across, slope: how the floor falls there. past: the line goes on so many metres into the rooms, and there s is below 0 or above long. */
export function nearest(p, x, z, past = 0) {
  let best = null; const all = linesOf(p), long = p.long || lengthOf(p.line); for (let way = 0; way < all.length; way++) {
    const line = all[way], end = line.length - 1, k = way ? long / lengthOf(line) : 1; let s = 0;
    for (let i = 1; i <= end; i++) {
      const a = line[i - 1], b = line[i], L = gap(a, b), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, on = clamp((x - a.x) * ux + (z - a.z) * uz, i === 1 ? -past : 0, i === end ? L + past : L), qx = a.x + ux * on, qz = a.z + uz * on, far = Math.hypot(x - qx, z - qz);
      if (!best || far < best.far - 1e-9) best = { s:(s + on) * k, way, x:qx, y:a.y + (b.y - a.y) * clamp(on / L, 0, 1), z:qz, ux, uz, off:(z - qz) * ux - (x - qx) * uz, far, slope:(b.y - a.y) / L }; s += L;
    }
  }
  return best;
}
/** The point nearest to this one where somebody can stand, with nearest() of it as at. */
export function keepPassage(p, x, z, past = 0) {
  const { air } = METRICS.passages, half = p.wide / 2, lim = half - Math.min(air, half * 0.65); let q = nearest(p, x, z, past); const in1 = Math.min(q.s, p.long - q.s), most = lim < DOOR ? lim + (DOOR - lim) * clamp(-in1 / 0.6, 0, 1) : DOOR + (lim - DOOR) * clamp(in1 / 0.4, 0, 1);      // no wider than the door where the door is
  if (q.far > most) { x = q.x + (x - q.x) / q.far * most; z = q.z + (z - q.z) / q.far * most; }
  for (const f of p.falls) { const u = (q.s - f.at) / f.half; if (Math.abs(u) >= 1) continue; const edge = half - f.out * Math.sqrt(1 - u * u) - 0.25, off = (z - q.z) * q.ux - (x - q.x) * q.uz; if (off * f.side > edge) { const to = Math.max(-lim, edge) * f.side; x = q.x - q.uz * to; z = q.z + q.ux * to; } }
  q = nearest(p, x, z, past); return { x, z, at:q };
}

/** The two edges of a line, this far to either side of it, and in a ring the edge of what stands in the middle. Corners are where the edges meet. */
export function edge(line, across) {
  return line.map((v, i) => { const a = line[i - 1] || v, b = line[i + 1] || v, L0 = gap(a, v) || 1, L1 = gap(v, b) || 1, x0 = (v.x - a.x) / L0, z0 = (v.z - a.z) / L0, x1 = (b.x - v.x) / L1, z1 = (b.z - v.z) / L1, nx = a === v ? -z1 : b === v ? -z0 : -(z0 + z1), nz = a === v ? x1 : b === v ? x0 : x0 + x1, l = Math.hypot(nx, nz) || 1, cos = a === v || b === v ? 1 : (nx * -z0 + nz * x0) / l; return { x:v.x + nx / l * across / cos, z:v.z + nz / l * across / cos }; });
}
const rims = (p, half) => p.twin ? [edge(p.line, half), edge(p.twin, -half)] : [edge(p.line, half), edge(p.line, -half)];
/** Every wall, like those of a room: from a to b, L long, along (ex, ez), facing in along (nx, nz). side as in spotAt, from and to in metres of the line, ya and yb how deep the floor is at a and b, back: a is at to, not at from. windows and falls: those it has, with x the metre along the wall. */
export function wallsOfPassage(p) {
  const half = p.wide / 2, out = [], add = (E, line, side, k, inner) => { let s = 0; for (let i = 1; i < E.length; i++) {
    const from = s; s += gap(line[i - 1], line[i]) * k; let a = E[i - 1], b = E[i], ya = line[i - 1].y, yb = line[i].y; if (side * (inner ? -1 : 1) > 0) [a, b, ya, yb] = [b, a, yb, ya];
    const L = gap(a, b); if (L < 0.02) continue; const ex = (b.x - a.x) / L, ez = (b.z - a.z) / L, back = side * (inner ? -1 : 1) > 0, w = { a, b, L, ex, ez, nx:-ez, nz:ex, side, from, to:s, ya, yb, back, inner:!!inner }, on = o => { const q = spotAt(p, o.at, half * o.side); return { ...o, x:(q.x - a.x) * ex + (q.z - a.z) * ez }; };
    w.windows = inner ? NONE : p.windows.filter(o => o.side === side && o.at > from && o.at < s).map(on); w.falls = inner ? NONE : p.falls.filter(o => o.side === side && o.at > from && o.at < s).map(on); out.push(w);
  } };
  if (!p.twin) { add(edge(p.line, half), p.line, 1, 1); add(edge(p.line, -half), p.line, -1, 1); return out; }
  const k = p.long / lengthOf(p.twin), R = roundOf(p), loop = [...R.line, ...R.twin.slice(1, -1).reverse()], hole = edge([loop[loop.length - 1], ...loop, loop[0]], R.turn * half).slice(1, -1);
  add(edge(p.line, half * R.turn * -1), p.line, -R.turn, 1); add(edge(p.twin, half * R.turn), p.twin, R.turn, k); hole.forEach((v, i) => add([v, hole[(i + 1) % hole.length]], [loop[i], loop[(i + 1) % loop.length]], R.turn, 1, true)); return out;
}
/** The part of a ring that goes round, both ways, and which side of line its middle is on. */
export function roundOf(p) {
  let n = 0; while (gap(p.line[n + 1], p.twin[n + 1]) < 0.01) n++; let m = 0; while (gap(p.line[p.line.length - 2 - m], p.twin[p.twin.length - 2 - m]) < 0.01) m++;
  const line = p.line.slice(n, p.line.length - m), twin = p.twin.slice(n, p.twin.length - m), a = line[0], b = line[1], c = twin[1]; return { line, twin, turn:Math.sign((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) };
}

// ── its rooms ──
/** How a room stands to a passage: seat.in(x, z, look) is a place of the passage in the measure of the room, seat.out the other way round. turn is 0 unless the doors of the room have been hung afresh since. */
export function seatOf(rooms, p, id) {
  const at = mouth(rooms[id], id === p.a ? p.b : p.a), first = id === p.a, L = p.line, e = first ? L[0] : L[L.length - 1], o = first ? L[1] : L[L.length - 2], l = gap(e, o), turn = wrap(Math.atan2(at.nz, at.nx) - Math.atan2((e.z - o.z) / l, (e.x - o.x) / l)), t = Math.abs(turn) < 1e-9 ? 0 : turn, c = Math.cos(t), s = Math.sin(t);
  return { turn:t, x:at.x - e.x * c + e.z * s, z:at.z - e.x * s - e.z * c,
    in(x, z, look = 0) { x -= e.x; z -= e.z; return { x:at.x + x * c - z * s, z:at.z + x * s + z * c, look:look - t }; }, out(x, z, look = 0) { x -= at.x; z -= at.z; return { x:e.x + x * c + z * s, z:e.z - x * s + z * c, look:look + t }; } };
}
/** The corridor between two rooms that has doors. */
export const corridorOf = ({ corridors }, a, b) => corridors.find(c => !c.through && (c.from === a && c.to === b || c.from === b && c.to === a));

// ── on the map ──
const STEPS = 16, OFF = 13;  // pieces a curve is measured in, and map units a passage may stand off it: no more, or it would cross other rooms
/** A curve of the map, measured: at(share) is where a share of its length is, share(t) the share at t. */
function measured(way) {
  const P = [way[0]], L = [0]; for (let i = 1; i <= STEPS; i++) { const p = onWay(way, i / STEPS), o = P[i - 1]; P.push(p); L.push(L[i - 1] + Math.hypot(p[0] - o[0], p[1] - o[1])); } const all = L[STEPS] || 1, mid = (a, b, k) => a + (b - a) * k;
  return { share(t) { const n = clamp(t, 0, 1) * STEPS, i = Math.min(STEPS - 1, Math.floor(n)); return mid(L[i], L[i + 1], n - i) / all; }, at(f) { let i = 0; while (i < STEPS - 1 && L[i + 1] < f * all) i++; const k = clamp((f * all - L[i]) / (L[i + 1] - L[i] || 1), 0, 1); return [mid(P[i][0], P[i + 1][0], k), mid(P[i][1], P[i + 1][1], k)]; } };
}
/** Where the passage is on the map now: place(s, across, way) gives [x, y]. Its ends are on the doors, wherever the rooms have gone, and way(0) and way(1) are its lines. It has the shape it has on foot, held near the curve. */
export function onMapOf(rooms, p) {
  const way = wayBetween(rooms[p.a], rooms[p.b]), curve = measured(way), o = p.line[0], e = p.line[p.line.length - 1], X = e.x - o.x, Z = e.z - o.z, dx = way[3][0] - way[0][0], dy = way[3][1] - way[0][1], far = Math.hypot(dx, dy), k = clamp((dx * X + dy * Z) / (X * X + Z * Z || 1), far / p.long * 0.6, far / p.long * 2), rx = dx - X * k, ry = dy - Z * k;
  const own = (v, f) => { const [x, y] = curve.at(f); return [x, y, way[0][0] + (v.x - o.x) * k + rx * f - x, way[0][1] + (v.z - o.z) * k + ry * f - y]; };
  const lines = linesOf(p).map(line => { const all = lengthOf(line); let s = 0; return line.map((v, i) => { if (i) s += gap(line[i - 1], v); return own(v, s / all); }); }), held = Math.min(1, OFF / Math.max(...lines.flat().map(q => Math.hypot(q[2], q[3])), 1e-9)), put = q => [q[0] + q[2] * held, q[1] + q[3] * held];
  return { place:(s, across = 0, n = 0) => put(own(spotAt(p, s, across, n), clamp(s / p.long, 0, 1))), way:n => (lines[n] || lines[0]).map(put) };
}
/** Everybody of a living dungeon (life.js) who is in this passage, at the spot where the map has them: [{ actor, unit, s, way, x, y, z, dir }]. In a ring some go one way round and some the other. */
export function thoseIn(life, p) {
  const out = []; for (const a of life.up) {
    const on = a.from === p.a && a.to === p.b; if (a.room !== null || a.stairs || a.fellAt !== null || !on && !(a.from === p.b && a.to === p.a)) continue;
    const s = roadOf(life.field.rooms, p, a), way = p.twin ? a.id % 2 : 0, q = spotAt(p, s, 0, way), on1 = on ? 1 : -1; out.push({ actor:a, unit:a.unit, s, way, x:q.x, y:q.y, z:q.z, dir:Math.atan2(q.uz * on1, q.ux * on1) });
  }
  return out;
}
/** The metre of the line at which somebody on the road is. */
export function roadOf(rooms, p, { from, to, t }) { const f = measured(wayBetween(rooms[from], rooms[to])).share(t); return p.long * (from === p.a ? f : 1 - f); }
