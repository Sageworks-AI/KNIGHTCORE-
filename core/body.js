/* One connected body. Every number a move needs is worked out from what the body weighs and how it is joined, so when one part moves the rest must answer.
 * No drawing here and no clock of the computer's: the same input gives the same output. Metres, kilograms, seconds, radians, newton metres.
 *
 * Taken from measurements. docs/sources.md says how far each could be checked:
 *   SHARE   de Leva 1996, table 4: mass, centre of mass and turning radius of each part, women and men.
 *   RANGE   CDC joint range study, ages 20 to 44 (hip, knee, ankle, shoulder and elbow forwards): the average for women, used for everybody. How far the waist and the wrist turn, and the shoulder back, is a guess.
 *   TORQUE  peak torque of adults, women and men. The study is Harbo, Brincks and Andersen 2012, and these numbers have not been compared with its tables. Waist was not measured there: it is a guess.
 *   Balance Hof 2005: the weight, carried on by its own speed, must stay over the feet. */
export const G = 9.81;
/** share of body mass, centre of mass from the upper end, turning radius (both as a share of the part's length) */
export const SHARE = {
  f:{ head:[0.0668,0.5,0.33], trunk:[0.4257,0.4151,0.357], upper:[0.0255,0.5754,0.278], fore:[0.0138,0.4559,0.261], hand:[0.0056,0.7474,0.531], thigh:[0.1478,0.3612,0.369], shank:[0.0481,0.4416,0.271], foot:[0.0129,0.4014,0.299] },
  m:{ head:[0.0694,0.5,0.362], trunk:[0.4346,0.4486,0.372], upper:[0.0271,0.5772,0.285], fore:[0.0162,0.4574,0.276], hand:[0.0061,0.79,0.628], thigh:[0.1416,0.4095,0.329], shank:[0.0433,0.4459,0.255], foot:[0.0137,0.4415,0.257] }
};
export const RANGE = { hip:[-18,134], knee:[0,142], ankle:[-62,14], waist:[-65,65], shoulder:[-60,172], elbow:[0,150], wrist:[-80,80] };
export const TORQUE = { f:{ hip:151, knee:138, ankle:89, waist:110, shoulder:46, elbow:30, wrist:13 }, m:{ hip:197, knee:215, ankle:128, waist:150, shoulder:77, elbow:52, wrist:21 } };
/** where the armour sits (a guess): shares of its weight */
export const ARMOUR = { head:0.12, trunk:0.44, upper:0.05, fore:0.035, hand:0.015, thigh:0.06, shank:0.045, foot:0.015 };
const PAIRS = ['upper','fore','hand','thigh','shank','foot'];
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** A body: { sex, mass, armour, vigour, bones:{ trunk, upper, fore, thigh, shank, foot }, held:[right, left] }, held: { mass, length, at } with `at` = its balance point from the grip.
 *  vigour: how much stronger than an ordinary adult. It multiplies every torque. */
export function person({ sex = 'f', mass, armour = 0, vigour = 1, bones, held = [] }) {
  const m = {}, r = {}, S = SHARE[sex], b = { hand:0.18, head:0.24, foot:0.25, ...bones };
  for (const n in S) { m[n] = S[n][0] * mass + ARMOUR[n] * armour; r[n] = S[n][2] * b[n]; }
  const total = PAIRS.reduce((s, n) => s + 2 * m[n], m.head + m.trunk) + held.reduce((s, h) => s + (h ? h.mass : 0), 0);
  const torque = Object.fromEntries(Object.entries(TORQUE[sex]).map(([k, v]) => [k, v * vigour]));
  const at = (n, base) => m[n] * ((base + S[n][1] * b[n]) ** 2 + r[n] ** 2);   // a part turning about a joint `base` metres above it
  const grip = h => h ? h.mass * (h.at ** 2 + (0.29 * h.length) ** 2) : 0;       // a weapon turning in the hand
  const P = { sex, mass, armour, vigour, bones:b, held, m, total, torque, share:S };
  P.leg = at('thigh', 0) + at('shank', b.thigh) + at('foot', b.thigh + b.shank);
  P.legFolded = at('thigh', 0) + (m.shank + m.foot) * (b.thigh * 0.75) ** 2;
  P.arm = i => at('upper', 0) + at('fore', b.upper) + at('hand', b.upper + b.fore) + (held[i] ? held[i].mass * (b.upper + b.fore) ** 2 : 0);
  P.grip = i => grip(held[i]);
  P.lean = m.trunk * ((1 - S.trunk[1]) * b.trunk) ** 2 + m.trunk * r.trunk ** 2 + (m.head + 2 * (m.upper + m.fore + m.hand)) * b.trunk ** 2;      // trunk, head and arms about the hips
  P.spin = m.trunk * (0.171 * b.trunk * 1.9) ** 2 + 2 * (m.upper + m.fore + m.hand) * 0.32 ** 2 + held.reduce((s, h) => s + (h ? h.mass * 0.5 ** 2 : 0), 0);  // the same, about the spine
  return P;
}

/* ── clocks ── A part of inertia I, turned by a torque tau through an angle a. All push: T = sqrt(2 I a / tau). Push, then brake: T = 2 sqrt(I a / tau).
 * effort is the share of its strength a part uses. */
export const clock = (I, angle, torque, how = 'both', effort = 1) => { const k = Math.sqrt(I * Math.abs(angle) / (torque * effort)); return how === 'both' ? 2 * k : Math.SQRT2 * k; };
/** Where the part is, 0 to 1, after a share q of its time. It is the same torque, worked out twice. in: push only. out: brake only. */
export const along = (how, q) => how === 'in' ? q * q : how === 'out' ? 1 - (1 - q) ** 2 : how === 'even' ? q : q < 0.5 ? 2 * q * q : 1 - 2 * (1 - q) ** 2;
/** What each part's clock is, for this body */
export const clocks = P => ({
  hips:(a, how, e) => clock(P.spin * 1.25, a, P.torque.waist, how, e), trunk:(a, how, e) => clock(P.lean, a, 2 * P.torque.hip, how, e),
  arm:(i, a, how, e) => clock(P.arm(i), a, P.torque.shoulder + P.torque.elbow, how, e), blade:(i, a, how, e) => clock(P.grip(i), a, P.torque.wrist, how, e),
  foot:(d, how, e) => clock(P.leg, d / (P.bones.thigh + P.bones.shank), P.torque.hip, how, e), sink:(d, how, e) => clock(P.total, d, P.total * G * 0.4, how, e)
});
/** A chain: every link starts when the one before it is half way, which is when that one is fastest. last ends at `end`. Gives [start, end] of each, first link first. */
export function chain(end, Ts) { const out = []; let stop = end; for (let i = Ts.length - 1; i >= 0; i--) { const start = stop - Ts[i]; out.unshift([start, stop]); if (i) stop = Math.min(stop, start + Ts[i - 1] / 2); } return out; }

/* ── leaving the ground ── */
/** How high the weight can be thrown: what both legs do on the way up, less what it costs to stand, over the whole weight. */
export function jumpHeight(P, dip = 0.3) { const bend = 2 * Math.acos(clamp(1 - dip / (P.bones.thigh + P.bones.shank), -1, 1)), work = 2 * (P.torque.knee * bend + P.torque.hip * bend / 2 + P.torque.ankle * 0.6) * 0.62; return Math.max(0, work / (P.total * G) - dip); }
export const airTime = h => 2 * Math.sqrt(2 * h / G);
/** How far the legs fold in the air: as far as the hips can turn them, there and back, before the floor comes. */
export const fold = (P, T, limit = 1.7) => Math.min(limit, P.torque.hip * T * T / (16 * P.leg));

/* ── the weight ── The feet push at one point p. The weight c is thrown away from it: c'' = w^2 (c - p), w = sqrt(g / l).
 * Worked backwards from where the feet will be, there is one path for the weight that never falls. So the steps decide how the hips move. */
export const sway = P => Math.sqrt(G / (1.2 * (P.bones.thigh + P.bones.shank)));   // 1.2 legs: Hof's length for forwards and back
/** foot(i): the push point at step i, [x, z], or null when no foot is down. kicks: [{ i, v:[x, z] }] a blow that changes the speed. Returns the weight, its speed, and the point it is heading to. */
export function carry({ n, dt, w, foot, start, kicks = [], rounds = 14 }) {
  const c = Array.from({ length:n }, () => [...start]), v = c.map(() => [0, 0]), x = c.map(() => [0, 0]), p = Array.from({ length:n }, (_, i) => foot(i)), kick = new Map(kicks.map(k => [k.i, k.v])), air = [];
  for (let i = 0; i < n; i++) if (!p[i]) { let j = i; while (j < n && !p[j]) j++; air.push([i, j]); i = j; }
  const e = Math.exp(-w * dt);
  for (let r = 0; r < (air.length ? rounds : 1); r++) {
    x[n - 1] = [...(p[n - 1] || start)];
    for (let i = n - 2; i >= 0; i--) {
      const f = air.find(([a, b]) => i >= a && i < b), k = kick.get(i + 1) || [0, 0];
      for (const d of [0, 1]) { const ahead = x[i + 1][d] - k[d] / w; x[i][d] = f ? (() => { const T = (f[1] - f[0]) * dt, a = c[f[0]][d], land = x[f[1]] ? x[f[1]][d] : ahead, s = (land - a) / (T + 1 / w); return a + s * ((i - f[0]) * dt + 1 / w); })() : p[i][d] + (ahead - p[i][d]) * e; }
    }
    c[0] = [...start];
    for (let i = 0; i < n - 1; i++) { const f = air.find(([a, b]) => i >= a && i < b); for (const d of [0, 1]) { if (f) { if (i === f[0]) v[i][d] = w * (x[i][d] - c[i][d]); else v[i][d] = v[i - 1][d]; c[i + 1][d] = c[i][d] + v[i][d] * dt; } else { v[i][d] = w * (x[i][d] - c[i][d]); c[i + 1][d] = x[i][d] + (c[i][d] - x[i][d]) * e; } } }
    v[n - 1] = [...v[n - 2]];
  }
  return { c, v, x, p };
}
/** The centre of gravity of parts [{ m, p:[x, y, z] }] */
export function centre(parts) { let M = 0, x = 0, y = 0, z = 0; for (const { m, p } of parts) { M += m; x += m * p[0]; y += m * p[1]; z += m * p[2]; } return { m:M, p:[x / M, y / M, z / M] }; }
/** The shape the standing feet make on the floor, from points [x, z] */
export function hull(pts) { const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = L => { const h = []; for (const q of L) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; }; return s.length < 3 ? s : [...half(s), ...half(s.reverse())]; }
/** Metres from a point to the edge of that shape: more than 0 inside, less than 0 outside */
export function margin(shape, [x, z]) { if (shape.length < 3) return -Infinity; let best = Infinity, inside = true; shape.forEach((a, i) => { const b = shape[(i + 1) % shape.length], ex = b[0] - a[0], ez = b[1] - a[1], t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)), d = Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t); best = Math.min(best, d); if (ex * (z - a[1]) - ez * (x - a[0]) < 0) inside = false; }); return inside ? best : -best; }

/* ── one part pulls the next ── */
/** Arms and swords that spin one way turn the trunk the other way. Two feet on the floor hold most of it back, one foot some, and in the air nothing does. */
export const HOLD = [0, 0.55, 0.88];
export const answer = (P, spinOfArms, feet) => -(1 - HOLD[feet]) * spinOfArms / P.spin;
/** A part that is knocked, and pulled back by what it is joined to. s: { x, v }. w: how stiff, z: how damped */
export function spring(s, dt, w, z = 0.5, push = 0) { s.v += (push - w * w * s.x - 2 * z * w * s.v) * dt; s.x += s.v * dt; return s; }
/** What a blow carries: the arm and blade at the speed of the tip, and a share of the body behind it */
export const BEHIND = 0.25;
export const blow = (P, i, tipSpeed, bodySpeed) => { const reach = P.bones.upper + P.bones.fore + P.held[i].length * 0.8; return (P.arm(i) + P.grip(i)) / reach ** 2 * tipSpeed + BEHIND * P.total * Math.max(0, bodySpeed); };
/** The turning force at a joint from everything beyond it: parts [{ m, p, a }] with their places and accelerations. Ground: { p, f } if that limb stands. */
export function load(joint, parts, ground) { const t = [0, 0, 0], add = (p, f) => { const r = [p[0] - joint[0], p[1] - joint[1], p[2] - joint[2]]; t[0] += r[1] * f[2] - r[2] * f[1]; t[1] += r[2] * f[0] - r[0] * f[2]; t[2] += r[0] * f[1] - r[1] * f[0]; }; for (const { m, p, a } of parts) add(p, [m * a[0], m * (a[1] + G), m * a[2]]); if (ground) add(ground.p, ground.f.map(v => -v)); return Math.hypot(...t); }
/** The bend at a hinge, in degrees, from the three points of the limb. 0 is straight. */
export const bend = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]]; return Math.acos(clamp((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v)), -1, 1)) * 180 / Math.PI; };
