/* The connected body of a knight, laid over the pose that figures.js has made (three.js). It corrects how a move looks. It never says when a blow lands or where a body stands.
 *   const link = joined({ root, body, hips, torso, head, arms, legs, th, sh, W, H, shield }, def);      // null for somebody without a body in core/knight-bodies.js
 *   link(state, dt, { go, air, low, whirl, front, fore });      // after the pose. link.now is what it worked out, for ?body
 * FEET    each stands on a spot of the floor and stays there until it takes a step, as long as the clock of that leg says. Ball of the foot down, heel up when the leg runs out.
 * WEIGHT  the centre of gravity is thrown away from the point the feet push at: c'' = w^2 (c - p). A live fight does not know what comes, so p is worked out from the move that runs, and stays when none does.
 *         The hips go where that puts them: arms and steel ahead, hips back.
 * KNEES   bend as much as it takes to reach from there down to the feet.
 * TRUNK   answers the spin of the arms, the other way, by as much as the floor does not hold back. The arms still point where the cut says.
 * A walk, a wall and the air keep the pose there was, so everything here fades out for them. In the air the legs fold as far as this body can in that time.
 * Lengths are those of the figure before it is made as tall as its knight, but for the equations of core/body.js, which take metres.
 */
import * as T from 'three';
import { G, RANGE, along, answer, clamp, fold, hull, spring, sway } from '../core/body.js';
import { BONES, HIP, bodyFor, clocksOf, leapOf } from '../core/knight-bodies.js';

const RAD = Math.PI / 180, mix = (a, b, k) => a + (b - a) * k, ANKLE = 0.05, UP = new T.Vector3(0, 1, 0), AXIS = new T.Vector3(0, 0, 1);
// How it moves. Every number here is a guess. Lengths are those of the figure, speeds are such lengths a second, angles are radians.
const FAR = 0.13, FAR_CUT = 0.18, LOST = 0.56;                    // a foot steps when it is this far from where it should stand: idle, in a cut. In the air it never trails further than LOST
const LEAST = 0.12, INTO = 0.95, PIVOT = 0.8, SWIFT = 11;         // seconds the shortest step takes, the share of a lunge the front foot goes into a cut, how far a foot is turned from the hips before it turns on its ball, how fast it goes beside the body
const SHIFT = 0.26, HASTE = 5, DROP = 0.2, SINK = 5, RISE = 2.5;  // how far and how fast the hips go sideways, and how far a long step may pull them down, and how fast down and up
const STEER = 2.5, TWIST = 0.3;                                   // how hard the feet steer the weight, how far the trunk may answer

/** The nearest point of a shape on the floor, or the point itself if it is inside. */
function within(shape, x, z) {
  let best = Infinity, bx = x, bz = z, inside = shape.length > 2;
  shape.forEach((a, i) => { const b = shape[(i + 1) % shape.length], ex = b[0] - a[0], ez = b[1] - a[1], t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)), px = a[0] + ex * t, pz = a[1] + ez * t, d = Math.hypot(x - px, z - pz); if (d < best) { best = d; bx = px; bz = pz; } if (ex * (z - a[1]) - ez * (x - a[0]) < 0) inside = false; });
  return inside ? [x, z] : [bx, bz];
}

export function joined({ root, body, hips, torso, head, arms, legs, th, sh, W, H, shield }, who) {
  const P = bodyFor(who); if (!P) return null; const C = clocksOf(who), w = sway(P), S = P.share, leg = th + sh, ball = 0.085 * W, sole = [-0.085 * W, 0.17 * W, 0.0675 * W];      // sole: heel, toe, half its width
  const M = () => new T.Matrix4(), v = new T.Vector3(), q0 = new T.Quaternion(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), inv = new T.Quaternion(), ua = BONES.upper * H, fa = BONES.fore * H, neck = BONES.trunk * H, trunk = neck + HIP;
  // every part: the joint it hangs from, and where on it its weight is. Those above the hips come first
  const mats = { hips:M(), torso:M(), head:M(), arms:arms.map(() => [M(), M(), M()]), legs:legs.map(() => [M(), M(), M()]) }, parts = [[P.m.trunk, mats.torso, 0, neck - S.trunk[1] * trunk, 0], [P.m.head, mats.head, 0, 0.14, 0]], hand = [];
  mats.arms.forEach(([a, e, h], i) => { const held = P.held[i], own = [[P.m.upper, a, 0, -S.upper[1] * ua, 0], [P.m.fore, e, 0, -S.fore[1] * fa, 0], [P.m.hand, h, 0, 0, 0]]; if (held) own.push(i && shield ? [held.mass, e, 0.02, -0.16, -0.1] : [held.mass, h, held.at / root.scale.x, 0, 0]); hand.push(...own); }); parts.push(...hand);
  const above = parts.length; mats.legs.forEach(([a, k, f]) => parts.push([P.m.thigh, a, 0, -S.thigh[1] * th, 0], [P.m.shank, k, 0, -S.shank[1] * sh, 0], [P.m.foot, f, 0.04 * W, -0.02, 0]));
  const upper = parts.slice(0, above).reduce((s, p) => s + p[0], 0), all = parts.reduce((s, p) => s + p[0], 0);
  const set = (m, up, node) => { node.updateMatrix(); m.multiplyMatrices(up, node.matrix); }, one = M();
  const above3 = () => { set(mats.hips, one, hips); set(mats.torso, mats.hips, torso); set(mats.head, mats.torso, head); arms.forEach((A, i) => { const [a, e, h] = mats.arms[i]; set(a, mats.torso, A.a); set(e, a, A.e); set(h, e, A.h); }); }, below3 = () => legs.forEach((L, i) => { const [a, k, f] = mats.legs[i]; set(a, mats.hips, L.a); set(k, a, L.k); set(f, k, L.f); });
  const weigh = (from, to, out) => { out[0] = out[1] = out[2] = 0; for (let i = from; i < to; i++) { const [m, at, x, y, z] = parts[i]; v.set(x, y, z).applyMatrix4(at); out[0] += m * v.x; out[1] += m * v.y; out[2] += m * v.z; } return out; };

  // what it remembers from one frame to the next
  let on = 0, feet = null, c = [0, 0], x = [0, 0], p = [0, 0], off = [0, 0], turn = { x:0, v:0 }, dip = { x:0, v:0 }, rate = 0, was = null, last = null, falls = 0, high = 0, jump = null, pull = 0, soon = 0; const sumU = [0, 0, 0], sumL = [0, 0, 0], now = {};
  const goal = [0, 1].map(() => ({ x:0, y:0, z:0, yaw:0, pitch:0 }));
  /** From the floor to the body, and back. */
  const local = (wx, wz) => { const a = root.rotation.y, s = root.scale.x, dx = (wx - root.position.x) / s, dz = (wz - root.position.z) / s; return [dx * Math.cos(a) - dz * Math.sin(a), dx * Math.sin(a) + dz * Math.cos(a)]; };
  const floor = (lx, lz) => { const a = root.rotation.y, s = root.scale.x; return [root.position.x + (lx * Math.cos(a) + lz * Math.sin(a)) * s, root.position.z + (lz * Math.cos(a) - lx * Math.sin(a)) * s]; };
  const print = f => { const o = [], a = f.lyaw, [b, t, h] = sole; for (const [i, j] of [[b, -h], [t, -h], [t, h], [b, h]]) o.push([f.lx + i * Math.cos(a) + j * Math.sin(a), f.lz + j * Math.cos(a) - i * Math.sin(a)]); return o; };
  const bent = a => Math.atan2(Math.sin(a), Math.cos(a));

  function link(st, dt, { go, air, low, whirl, front, fore }) {
    const s = root.scale.x, slide = st.slide, walks = !st.act && !slide ? clamp((go - 0.55) / 0.4) : 0, up = (st.y || 0) > 0.08 || st.fallen > 0 || root.rotation.z !== 0, wants = up ? 0 : 1 - walks; on += clamp(wants - on, -dt * (up ? 14 : 7), dt * (soon > 0 ? 14 : 9)); soon = up ? 0.15 : soon - dt; now.on = on;
    if (up) { falls += dt; high = Math.max(high, st.y || 0); }
    // in the air: as far as the legs can fold before the floor comes
    if (air > 0.01 && !st.fallen) { const far = clamp((st.flight ? fold(P, st.flight) : leapOf(who).fold) / 1.45, 0.25, 1); for (const L of legs) for (const J of [L.a, L.k]) J.rotation.z *= mix(1, far, air); }
    for (const L of legs) L.f.rotation.set(0, 0, L.f.rotation.z);
    above3(); below3();
    // ── the trunk answers the arms ──
    const at = []; let spin = 0; for (const [m, on, a, b, d] of hand) { v.set(a, b, d).applyMatrix4(on); at.push([(v.x - hips.position.x) * s, (v.z - hips.position.z) * s, m]); } if (was && dt > 0) at.forEach(([X, Z, m], i) => { spin += m * (Z * (X - was[i][0]) - X * (Z - was[i][1])) / dt; }); was = at;
    const down = feet ? feet.filter(f => !f.step).length : up ? 0 : 2, r = clamp(answer(P, spin, up ? 0 : Math.max(1, down)), -9, 9); if (dt > 0) { turn.v += r - rate; rate = r; for (let left = dt; left > 0; left -= 0.008) spring(turn, Math.min(left, 0.008), 11, 0.75); } turn.x = clamp(turn.x, -1, 1);
    const twist = TWIST * Math.tanh(turn.x / TWIST) * (st.fallen ? 0 : 1); q0.copy(torso.quaternion); torso.rotation.y += twist; head.rotation.y -= twist * 0.8; inv.copy(torso.quaternion).invert().multiply(q0); for (const A of arms) A.a.quaternion.premultiply(inv);
    now.twist = twist; now.spin = spin;
    if (on <= 0) { feet = null; jump = null; off = [0, 0]; pull = 0; return; }

    // ── where the feet are, and where they should be ──
    const lead = st.feet && st.feet.lead === 'right' ? 1 : -1, wide = st.feet ? Math.sin(st.feet.deg * RAD) : 0, len = st.feet ? 0.7 + 0.5 * Math.cos(st.feet.deg * RAD) : 1, split = 0.16 + Math.min(low, 0.9) * 0.5, base = legs.map((L, i) => v.set(ball, -ANKLE, 0).applyMatrix4(mats.legs[i][2]).toArray());
    const stance = legs.map((L, i) => { const q = i ? -1 : 1; return [ball * 0.5 + lead * q * leg * Math.sin(split * len * 0.8) + (lead === q ? Math.max(0, fore) * leg * INTO : 0), q * (0.115 * W + leg * Math.sin(wide * split * 0.6))]; });
    if (last && Math.hypot(root.position.x - last.x, root.position.z - last.z) > 0.9 * s) { if (!slide) feet = null; else if (feet) for (const f of feet.flatMap(f => f.step ? [f, f.step] : [f])) { f.X += root.position.x - last.x; f.Z += root.position.z - last.z; } }      // put somewhere else, or thrown further in one frame than a leg is long: the feet come along
    if (!feet) { const fresh = !last; if (fresh && wants) on = 1; feet = (fresh && wants ? stance.map(([a, b]) => [a, 0, b]) : base).map(([lx, , lz]) => { const [X, Z] = floor(lx, lz); return { X, Z, yaw:root.rotation.y, step:null }; }); weigh(0, parts.length, sumU); c = [sumU[0] / all, sumU[2] / all]; x = [...c]; }
    if (last && Math.abs(bent(root.rotation.y - last.a)) > 0.6) for (const f of feet.flatMap(f => f.step ? [f, f.step] : [f])) { const by = bent(root.rotation.y - last.a), dx = f.X - root.position.x, dz = f.Z - root.position.z; f.X = root.position.x + dx * Math.cos(by) + dz * Math.sin(by); f.Z = root.position.z + dz * Math.cos(by) - dx * Math.sin(by); f.yaw += by; }     // the rules turned the body at once: the feet come with it
    const vx = last && dt > 0 ? (root.position.x - last.x) / dt / s : 0, vz = last && dt > 0 ? (root.position.z - last.z) / dt / s : 0, a0 = root.rotation.y, run = [vx * Math.cos(a0) - vz * Math.sin(a0), vx * Math.sin(a0) + vz * Math.cos(a0)]; last = { x:root.position.x, z:root.position.z, a:a0 };
    if (slide && slide.fast && slide.far > 0.5 && (!jump || slide.left > jump.left + 1e-6)) jump = { over:slide.left, t:0, left:slide.left }; if (jump) { jump.t += dt; jump.left = slide ? slide.left : 0; }                       // a jump back, aside or in: both feet leave the floor
    const leaps = jump && jump.t < jump.over && !up, whole = whirl > 0 && whirl < 1;
    const hipY = Math.max(0.35, hips.position.y + Math.max(0, dip.x) - Math.min(DROP, pull + SINK * dt) - ANKLE - 0.04), span = Math.sqrt(Math.max(0.09, (leg * 0.985) ** 2 - hipY * hipY)), under = i => { v.set(0, -0.04, (i ? -1 : 1) * 0.115 * W).applyQuaternion(hips.quaternion); return [hips.position.x + off[0] + v.x + ball, hips.position.z + off[1] + v.z]; };      // under: below a hip. span: how far from there its foot can be
    for (const f of feet) { f.wx = f.lx; f.wz = f.lz; [f.lx, f.lz] = local(f.X, f.Z); const at = hips.rotation.y, much = bent(f.yaw - a0 - at); f.lyaw = at + clamp(much, -PIVOT, PIVOT); f.yaw = f.lyaw + a0; }
    const order = [0, 1].sort((a, b) => (stance[b][0] - feet[b].lx) - (stance[a][0] - feet[a].lx));                                              // whoever has to go forward goes first
    for (const i of run[0] < -0.3 ? order.reverse() : order) {
      const f = feet[i], o = feet[1 - i], gap = Math.hypot(stance[i][0] - f.lx, stance[i][1] - f.lz), [ux, uz] = under(i), lost = Math.hypot(f.lx - ux, f.lz - uz) > span || f.wx !== undefined && Math.hypot(f.lx - f.wx, f.lz - f.wz) > SWIFT * dt, other = !o.step || o.step.t > o.step.T * 0.85, idle = !st.act && !slide;
      if (!f.step && !whole && (leaps || lost || (gap > (idle ? FAR : FAR_CUT) || Math.abs(f.lyaw) > 0.6) && other)) f.step = { t:0, T:Math.max(LEAST, leaps ? jump.over - jump.t : C.foot(gap * s)), X:f.X, Z:f.Z, yaw:f.yaw, far:gap, leaps, lx:f.wx ?? f.lx, lz:f.wz ?? f.lz };
      if (!f.step) continue; const e = f.step; e.t += dt; if (leaps && !e.leaps) Object.assign(e, { leaps, lx:f.wx ?? f.lx, lz:f.wz ?? f.lz, yaw:f.yaw, t:0, T:Math.max(0.05, jump.over - jump.t) }); const k = clamp(e.t / e.T), g = along('both', k), [ax, az] = e.leaps ? [e.lx, e.lz] : local(e.X, e.Z), ahead = clamp(0.4 * e.T, 0, 0.12), aim = [stance[i][0] + clamp(run[0] * ahead, -0.16, 0.16) - ux, stance[i][1] + clamp(run[1] * ahead, -0.12, 0.12) - uz], fit = Math.min(1, span * 0.9 / Math.hypot(...aim)), tx = ux + aim[0] * fit, tz = uz + aim[1] * fit;
      let dx = mix(ax, tx, g) - stance[i][0], dz = mix(az, tz, g) - stance[i][1]; const d = Math.hypot(dx, dz), most = Math.max(LOST, e.far); if (d > most) { dx *= most / d; dz *= most / d; }
      f.lx = stance[i][0] + dx; f.lz = stance[i][1] + dz; { const long = Math.hypot(f.lx - ux, f.lz - uz); if (long > span) { f.lx = ux + (f.lx - ux) * span / long; f.lz = uz + (f.lz - uz) * span / long; } } { const sx = f.lx - (f.wx ?? f.lx), sz = f.lz - (f.wz ?? f.lz), far = Math.hypot(sx, sz), can = SWIFT * dt; if (far > can) { f.lx = f.wx + sx * can / far; f.lz = f.wz + sz * can / far; } } [f.X, f.Z] = floor(f.lx, f.lz); f.yaw = e.yaw + bent(a0 - e.yaw) * g; f.lyaw = bent(f.yaw - a0); f.up = 4 * k * (1 - k) * (e.leaps ? 0.05 + leg * (1 - Math.cos(fold(P, e.T))) : 0.045 + 0.09 * Math.min(1, e.far)); if (k >= 1) { f.step = null; f.up = 0; }
    }

    // ── the weight ──
    const stand = feet.filter(f => !f.step), shape = stand.length ? hull(stand.flatMap(print)) : null, F = lead > 0 ? 0 : 1, B = 1 - F, spot = i => feet[i].step ? stance[i] : [feet[i].lx, feet[i].lz], a = spot(F), b = spot(B), press = 0.5 + clamp(front, -0.45, 1) * 0.16, to = [mix(b[0], a[0], press), mix(b[1], a[1], press)];
    for (let left = dt; left > 0; left -= 0.01) { const h = Math.min(left, 0.01); if (shape) p = within(shape, x[0] + STEER * (x[0] - to[0]), x[1] + STEER * (x[1] - to[1])); for (const d of [0, 1]) { x[d] = to[d] + clamp(x[d] + (shape ? w * (x[d] - p[d]) * h : 0) - to[d], -0.3, 0.3); c[d] += w * (x[d] - c[d]) * h; } }
    // the fall of a jump, and the knees that catch it
    let rise = 0; if (leaps) { const k = jump.t / jump.over; rise = G * jump.over ** 2 / 2 * k * (1 - k) / s; } else if (jump) { dip.v -= G * jump.over / 2 / s * 0.8; jump = null; } if (!up && falls) { if (falls > 0.15 && high > 0.2) dip.v -= Math.min(2.6, Math.sqrt(2 * G * high) * 0.45) / s; falls = high = 0; } for (let left = dt; left > 0; left -= 0.008) spring(dip, Math.min(left, 0.008), 13, 0.8);

    // ── hips, then knees ──
    const y0 = hips.position.y, hx = hips.position.x, hz = hips.position.z; goal.forEach((g, i) => { const f = feet[i], b = base[i]; g.x = mix(b[0], f.lx / body.scale.x, on); g.z = mix(b[2], f.lz, on); g.y = mix(b[1], whole ? 0.05 * Math.sin(Math.PI * whirl) : f.up || 0, on); g.yaw = whole ? 0 : f.lyaw; });
    q1.copy(hips.quaternion).invert();
    const reach = () => {                                            // as low as both legs need, and no higher than the pose
      hips.position.x = hx + off[0] * on; hips.position.z = hz + off[1] * on; let y = y0 + (rise + dip.x) * on; const free = y, most = leg * 0.985;
      goal.forEach((g, i) => { v.set(0, -0.04, (i ? -1 : 1) * 0.115 * W).applyQuaternion(hips.quaternion); const far = Math.hypot(g.x - ball - hips.position.x - v.x, g.z - hips.position.z - v.z), back = clamp((hips.position.x + v.x - (g.x - ball)) * 1.6 - 0.32); g.pitch = back * back * 0.75 * on; const h = ANKLE * Math.cos(g.pitch) + ball * Math.sin(g.pitch), top = g.y + h - v.y + Math.sqrt(Math.max(0.05, most * most - far * far)); const d = y - top; y -= d > 0.04 ? d : d > -0.04 ? (d + 0.04) ** 2 / 0.16 : 0; });
      hips.position.y = free - clamp(free - y, pull - RISE * dt, pull + SINK * dt);
      goal.forEach((g, i) => {
        const L = legs[i], side = i ? -1 : 1, cp = Math.cos(g.pitch), sp = Math.sin(g.pitch), bx = ANKLE * sp - ball * cp, by = ANKLE * cp + ball * sp;     // from the ball back up to the ankle
        v.set(g.x + bx * Math.cos(g.yaw), g.y + by, g.z - bx * Math.sin(g.yaw)).sub(hips.position).applyQuaternion(q1); v.y += 0.04; v.z -= side * 0.115 * W;
        const D = clamp(v.length(), Math.abs(th - sh) + 0.3, leg * 0.9995), out = Math.hypot(v.y, v.z), bend = Math.PI - Math.acos(clamp((th * th + sh * sh - D * D) / (2 * th * sh), -1, 1)), a = Math.atan2(v.x, out) + Math.acos(clamp((th * th + D * D - sh * sh) / (2 * th * D), -1, 1));
        L.a.rotation.set(Math.atan2(-v.z, Math.max(0.2, -v.y)), 0, clamp(a, RANGE.hip[0] * RAD - 0.5, RANGE.hip[1] * RAD)); L.k.rotation.z = -Math.min(bend, RANGE.knee[1] * RAD);
      });
    };
    const had = [...off]; for (let n = 0; n < 3; n++) { reach(); above3(); below3(); weigh(0, parts.length, sumL); if (n === 2) { pull = Math.max(0, y0 + (rise + dip.x) * on - hips.position.y); break; } const share = upper / all + 0.18; const can = HASTE * dt; for (const d of [0, 1]) off[d] = clamp(clamp(off[d] + (c[d] - sumL[d * 2] / all) / share * (on > 0.5 ? 1 : 0), -SHIFT, SHIFT), had[d] - can, had[d] + can); }
    legs.forEach((L, i) => { const g = goal[i], was = L.f.rotation.z; q0.copy(hips.quaternion).multiply(L.a.quaternion).multiply(L.k.quaternion).invert(); q2.setFromAxisAngle(UP, g.yaw).multiply(q1.setFromAxisAngle(AXIS, -g.pitch)); q0.multiply(q2); L.f.rotation.set(0, 0, was); L.f.quaternion.slerp(q0, on); });
    Object.assign(now, { c:[sumL[0] / all, sumL[1] / all, sumL[2] / all], p:[...p], x:[...x], shape, feet, down:stand.length, leaps:!!leaps, whole });
  }
  link.now = now; link.P = P; return link;
}
