/* The auras of monsters: eight ways of moving, one for each kind, from METRICS.auras. Told apart by movement alone, with the body hidden.
 *   const a = beastAura(u, M);  scene.add(a.mesh);  a.draw({ u, y, clock, dt, camera, calm });  a.end();
 * stateOf(u, M) says how strong it is now, from METRICS.auraStates: calm, winding up, filling, in frenzy, ending a life or spent.
 * A new form is a new entry in FORMS: where wisp w is at k, 0 at its root and 1 at its end. It returns x, y, z from the middle of the feet, how wide, and how solid.
 */
import * as THREE from 'three';
import { GLOW } from './figures.js';

const TAU = Math.PI * 2, STEPS = 7, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = v => (v % 1 + 1) % 1, hash = n => wrap(Math.sin(n * 91.7 + 3.1) * 47453.5);

/** What state its aura shows, how strong, and how many beats a second. */
export function stateOf(u, M) {
  const S = M.auraStates, a = u.act, on = n => ({ name:n, ...S[n] });
  if (!u.alive || u.off > 0) return { name:'out', level:0, pulse:0 };
  if (a && !a.done && a.sk.execute) return on('end'); if (u.frenzy) return on('frenzy'); if (u.spent > 0) return on('spent');
  const up = a && !a.done ? S.calm.level + (S.wind.level - S.calm.level) * Math.min(1, a.t / a.sk.wind) : 0, full = S.calm.level + (S.load.level - S.calm.level) * Math.min(1, u.heat);
  if (u.heat > 0.35 && full >= up) return { ...on('load'), level:full }; return up > full ? { ...on('wind'), level:up } : { ...on('calm'), level:full };
}

// q: { A the entry, n, t seconds, L strength, r body radius, k size, y height of its middle, tall, s a number of its own from 0 to 1, spin, look }
const FORMS = {
  // lines hanging from above, with a bead climbing each of them
  threads(w, k, q) { const a = w / q.n * TAU + q.s, d = q.r * (0.9 + q.s * 0.8), y = q.y * 0.35 + (q.tall * 0.5 + q.high) * k, bead = Math.exp(-(((k - wrap(q.t * q.A.speed * 0.6 + q.s * 3)) * 9) ** 2)); return [Math.cos(a) * d + Math.sin(q.t * 0.7 + w) * q.A.sway * k, y, Math.sin(a) * d, q.wide * (0.8 + bead * 4.5), 0.35 + bead * 0.65]; },
  // broad and low: sheets of hot air that shake as they lift off its back
  heat(w, k, q) { const life = wrap(q.t * q.A.speed + q.s), a = w / q.n * TAU, d = q.r * 0.75 * Math.sqrt(q.s), shake = Math.sin(q.t * 11 + k * 9 + w * 2) * 0.07 * q.k; return [Math.cos(a) * d + shake, q.tall * 0.72 + (life * 0.75 + k * 0.45) * q.high, Math.sin(a) * d + shake, q.wide * (1.5 - k * 0.5), 0.5 * Math.sin(Math.PI * life) * Math.sin(Math.PI * (0.08 + k * 0.9))]; },
  // sparks from shard to shard: a new pair of points each time, and most of the time nothing at all
  arcs(w, k, q) { const beat = Math.floor(q.t * q.A.speed * 1.6 + q.s * 5), live = hash(beat * 7 + w) < 0.3 + q.L * 0.3 ? 1 : 0, p = (m, o) => { const a = hash(beat * 3 + w * 5 + m) * TAU, e = (hash(beat + w * 9 + m) - 0.5) * 2, d = q.r * 1.7; return [Math.cos(a) * d, e * q.high, Math.sin(a) * d][o]; }, z = k > 0 && k < 1 ? q.A.jagged * 0.3 * q.k : 0; return [0, 1, 2].map(o => p(1, o) + (p(2, o) - p(1, o)) * k + (hash(beat * 13 + w * 3 + k * 50 + o) - 0.5) * z + (o === 1 ? q.y : 0)).concat(q.wide, live); },
  // flat on the floor, running in under it
  undertow(w, k, q) { const life = wrap(q.t * q.A.speed * 0.6 + q.s), a = w / q.n * TAU + q.s * 0.4 + k * 0.5, d = q.r * (0.7 + (1 - life) * 2.3 + k * 0.7); return [Math.cos(a) * d, 0.07 + k * 0.02, Math.sin(a) * d, q.wide * (1 - k * 0.8), Math.sin(Math.PI * life) * (1 - k), 1]; },
  // one column, twisting up
  chimney(w, k, q) { const life = wrap(q.t * q.A.speed * 0.22 + w / q.n), a = w / q.n * TAU + q.t * 1.8 + (life + k * 0.3) * 4, h = life + k * 0.3, d = (0.2 + h * q.A.sway) * q.k; return [Math.cos(a) * d, q.y * 0.3 + h * (q.high + q.tall * 0.4), Math.sin(a) * d, q.wide * (0.5 + h * 0.6), Math.sin(Math.PI * clamp(h / 1.3, 0, 1)) * Math.sin(Math.PI * (0.05 + k * 0.9))]; },
  // a level ring that turns, and stands still while it looks
  halo(w, k, q) { const a = (w + k * 0.72) / q.n * TAU + q.spin, d = q.r * 1.75, tilt = 0.24; return [Math.cos(a) * d, q.y + Math.sin(a) * d * tilt + (w % 3 ? 0 : q.high * 0.3), Math.sin(a) * d, q.wide * (w % 3 ? 1.1 : 2.2), 0.95]; },
  // flakes that fall off its back, lie for a moment, and are breathed in again
  dust(w, k, q) { const life = wrap(q.t * Math.abs(q.A.speed) * 0.55 + q.s + k * 0.035), a = w / q.n * TAU + q.s * 2, out = q.r * (0.5 + 1.7 * Math.sin(Math.PI * Math.min(1, life * 1.15))), y = life < 0.55 ? q.tall * 0.85 * (1 - (life / 0.55) ** 1.7) + 0.08 : 0.08 + ((life - 0.55) / 0.45) ** 2 * q.tall * 0.6; return [Math.cos(a + life) * out, y, Math.sin(a + life) * out, q.wide * 1.35 * Math.sin(Math.PI * (0.1 + k * 0.8)), 0.95 * Math.sin(Math.PI * clamp(life, 0.03, 0.97))]; },
  // a wall of flame off the whole length of its back
  furnace(w, k, q) { const life = wrap(q.t * q.A.speed * (0.45 + q.s * 0.4) + q.s * 7), along = (w / (q.n - 1) - 0.45) * q.r * 3.1, side = (q.s - 0.5) * q.r * 0.9, lick = (Math.sin(q.t * 5 + w * 2 - k * 4) * q.A.sway + (hash(Math.floor(q.t * 12) + w * 7 + Math.round(k * STEPS)) - 0.5) * q.A.jagged) * k * q.k * 0.55; return [along * q.c - (side + lick) * q.d, q.tall * 0.42 + life * 0.5 * q.k + k * q.high * (0.35 + q.s * 0.6) * Math.sin(Math.PI * (0.15 + life * 0.8)), along * q.d + (side + lick) * q.c, q.wide * (1 - k) ** 0.7 * Math.min(1, 0.25 + k * 3), Math.sin(Math.PI * life) * (1 - k * 0.7) * Math.min(1, k * 4.5)]; }
};

export function beastAura(u, M) {
  const A = M.auras[u.def.id], n = A.wisps, form = FORMS[A.form], N = n * STEPS * 6, geo = new THREE.BufferGeometry(), P = new Float32Array(N * 3), C = new Float32Array(N * 4), dyn = (a, k) => new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', dyn(P, 3)); geo.setAttribute('color', dyn(C, 4));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors:true, transparent:true, depthWrite:false, side:THREE.DoubleSide, toneMapped:false, blending:['dust', 'heat', 'undertow'].includes(A.form) ? THREE.NormalBlending : THREE.AdditiveBlending })); mesh.frustumCulled = false; mesh.renderOrder = 2;
  const own = Array.from({ length:n }, (_, w) => hash(w * 3 + 1)), tone = u.def.els.map(e => [new THREE.Color(GLOW[e]).lerp(new THREE.Color('#fff'), ['arcs', 'undertow'].includes(A.form) ? 0.18 : 0.4), new THREE.Color(GLOW[e])]); let level = 0, spin = 0, beat = 0;
  return { mesh, get level() { return level; },
    draw({ u, y, clock, dt, camera, calm }) {
      const S = stateOf(u, M), looks = u.act && !u.act.done; level += (S.level - level) * Math.min(1, dt * (S.name === 'frenzy' ? 14 : 6)); beat += dt * S.pulse; const L = level * (S.pulse && !calm ? 1 + 0.28 * Math.sin(beat * TAU) : 1);
      spin += looks ? 0 : dt * A.speed * (1 + level * 2.2); mesh.visible = L > 0.07; if (!mesh.visible) return;
      const k = u.size ** M.growth.aura, q = { A, n, t:clock, L, r:u.r, k, y, tall:u.top - (u.def.fly || 0), high:A.height * k * (0.55 + L * 0.65), wide:A.width * Math.sqrt(k) * (0.75 + L * 0.35), spin, c:Math.cos(u.dir), d:Math.sin(u.dir) };
      mesh.position.set(u.x, 0, u.z); const show = Math.min(1, 0.12 + L * 0.72), cx = camera.position.x - u.x, cz = camera.position.z - u.z, l = Math.hypot(cx, cz) || 1, ax = -cz / l, az = cx / l; let i = 0, j = 0;
      for (let w = 0; w < n; w++) { q.s = own[w]; const [pale, deep] = tone[w % 2], pts = Array.from({ length:STEPS + 1 }, (_, s) => form(w, s / STEPS, q));
        const off = pts.map((p, s) => { const a = pts[Math.max(0, s - 1)], b = pts[Math.min(STEPS, s + 1)], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; if (p[5]) { const m = Math.hypot(dx, dz) || 1; return [-dz / m, 0, dx / m]; } const side = dx * ax + dz * az, m = Math.hypot(side, dy) || 1; return [ax * dy / m, -side / m, az * dy / m]; });    // across the wisp, as the eye sees it, or across the floor
        for (let s = 0; s < STEPS; s++) for (const [e, up] of [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 0], [0.5, 1], [-0.5, 1]]) { const p = pts[s + up], o = off[s + up], g = (s + up) / STEPS; P[i++] = p[0] + o[0] * e * p[3]; P[i++] = p[1] + o[1] * e * p[3]; P[i++] = p[2] + o[2] * e * p[3]; C[j++] = pale.r + (deep.r - pale.r) * g; C[j++] = pale.g + (deep.g - pale.g) * g; C[j++] = pale.b + (deep.b - pale.b) * g; C[j++] = clamp(p[4], 0, 1) * show; } }
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    },
    end() { mesh.parent?.remove(mesh); geo.dispose(); mesh.material.dispose(); } };
}
