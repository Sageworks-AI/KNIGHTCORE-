/* What version v6 of the fight looks like (core/ashmaw.js): fire that stands and runs along walls, rings from above, the dome, heat, and feet that land.
 *   const F = createFurnace({ scene, inside, flash, flatRing, burst, bit, note, shout, tell, kick });      // the tools of passage.js
 *   F.draw(fight, { dt, clock, calm, seen, mouthOf });      once a frame. seen(u): where this fighter is drawn. mouthOf(u, v): puts its mouth in v
 *   F.react(e, calm)                                        true when the event was one of these
 *   F.clear()
 *   poseOf(u, s, calm)                                      what the body of a dragon needs to stand like this (figures.js), or null under older rules. s: where it is drawn
 * AIM      a wedge on the floor, with arrows running out of it, as wide as the fire will be. It fills until the fire comes, and its edges close when the aim no longer moves.
 * FIRE     five tongues from the mouth, each as long as its way to the wall. What is left runs along the stone in both directions, up it, and over the edge of a low roof.
 * LEE      behind a raised shield a pale lane is safe from the great breath.
 * RINGS    each ring is two lines on the floor. The band between them fills from its middle as the embers come down on it. Those of the second wave are dashed until the first has fallen.
 * DOME     its plates rise row by row from the floor. A struck one lights up and cracks, a broken one is a hole.
 * HEAT     rings round the skin in a frenzy, closer together where it burns more. The beat at its start is one wide band.
 * It only draws, from the state and the events of the fight. With reduced motion nothing runs, flickers or shakes.
 */
import * as THREE from 'three';
import { ASHMAW, coneOf, isDragon } from '../core/ashmaw.js';

const RAD = Math.PI / 180, TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), HOT = ['#fff0b8', '#ffb13a', '#ff6a1e', '#d8351a'], HIGH = 6.6;

export function poseOf(u, s, calm) {
  if (u.low === undefined || !u.legs) return null; const q = u.big, c = Math.cos(s.dir), e = Math.sin(s.dir), L = ASHMAW.legs, B = u.breath;
  const paws = (u.paws || L.paws.map(([f, r]) => ({ x:s.x + c * f - e * r, z:s.z + e * f + c * r }))).map(p => { const x = p.x - s.x, z = p.z - s.z; return [x * c + z * e, p.up ? Math.sin(clamp(p.t / p.over) * Math.PI) * 0.36 : 0, z * c - x * e]; });
  const cock = q && q.kind === 'bursts' && q.stage === 'sign' ? clamp(q.t / ASHMAW.bursts.sign) : 0;
  return { low:u.low, up:u.up, coil:!!u.dome, aim:u.turn || 0, paws, open:!!u.vent, still:!!q && q.stage === 'still', fire:!!B, cock, brace:q && q.kind === 'dome' ? 1 : u.dome ? 0.45 : u.frenzy ? 0.3 : 0, knee:[0, 1, 2, 3].map(i => u.kneel && u.kneel.leg === i ? clamp(u.kneel.t * 4) : 0), calm };
}

export function createFurnace({ scene, inside = () => [], flash, flatRing, burst, bit, note, shout, tell, kick }) {
  const wedges = new Map(), lees = new Map(), fires = new Map(), rings = new Map(), domes = new Map(), heats = new Map(), O = new THREE.Object3D(), P = new THREE.Vector3(), Q = new THREE.Vector3(), W = new THREE.Vector3();
  const glow = (color, opacity = 0.9, o = {}) => new THREE.MeshBasicMaterial({ color, transparent:true, opacity, depthWrite:false, side:THREE.DoubleSide, toneMapped:false, ...o }), group = () => { const g = new THREE.Group(); scene.add(g); return g; };
  const mesh = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; }, end = g => { scene.remove(g); g.traverse(o => { if (o.isMesh || o.isLineSegments) { o.geometry.dispose(); o.material.dispose(); } }); };
  const keep = (map, list, make, step) => { for (const [k, v] of map) if (!list.has(k)) { end(v.g); map.delete(k); } for (const [k, what] of list) { let v = map.get(k); if (!v) map.set(k, v = make(what)); step(v, what); } };
  const shapes = (g, geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; g.add(m); return m; }, put = (m, i, x, y, z, sx, sy = sx, sz = sx, ry = 0, rx = 0, rz = 0) => { O.position.set(x, y, z); O.rotation.set(rx, ry, rz); O.scale.set(sx, sy, sz); O.updateMatrix(); m.setMatrixAt(i, O.matrix); };
  const some = (dt, n) => Math.random() < dt * n;

  // ── where the fire will come ──
  const wedge = () => { const g = group(), geo = () => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18 * 5), 3)); return q; }, mk = (c, o) => { const m = mesh(g, geo(), glow(c, o, { clippingPlanes:inside() })); m.frustumCulled = false; return m; }; return { g, fill:mk('#ff7a2a', 0.22), full:mk('#ffb13a', 0.32), edge:[0, 1].map(() => mesh(g, new THREE.BoxGeometry(1, 0.03, 0.09), glow('#ffe2a0', 0.95))), arrows:shapes(g, new THREE.ConeGeometry(0.2, 0.5, 3).rotateZ(-Math.PI / 2).scale(1, 0.08, 1), glow('#fff0c8', 0.9), 6) }; };
  function fan(m, C, y, far) { const a = m.geometry.attributes.position, A = a.array; let i = 0; const s = Math.sin(C.a), c = Math.cos(C.a), pt = (r, end) => { const off = Math.tan(r.a - C.a) * r.d * Math.cos(r.a - C.a), side = end ? 0 : C.mouth * Math.sign(r.a - C.a || 0) * Math.abs(r.a - C.a) / C.half; const d = end ? r.d * far : 0; return [C.x - s * side + Math.cos(r.a) * d + (end ? -s * C.mouth * (r.a - C.a) / C.half : 0), y, C.z + c * side + Math.sin(r.a) * d + (end ? c * C.mouth * (r.a - C.a) / C.half : 0)]; };
    for (let k = 0; k < 4; k++) { const p = C.rays[k], q = C.rays[k + 1]; for (const v of [pt(p), pt(p, 1), pt(q, 1), pt(p), pt(q, 1), pt(q)]) { A[i++] = v[0]; A[i++] = v[1]; A[i++] = v[2]; } } while (i < A.length) A[i++] = 0; a.needsUpdate = true; return [0, 4].map(k => [pt(C.rays[k]), pt(C.rays[k], 1)]); }
  function drawAim(fight, { clock, calm }) {
    const L = new Map(); for (const u of fight.units) if (u.alive && isDragon(u) && u.big && (u.big.kind === 'breath' && (u.big.stage === 'aim' || u.big.stage === 'still') || u.big.kind === 'bursts' && u.big.stage === 'sign')) L.set(u, u);
    keep(wedges, L, wedge, (v, u) => { const B = ASHMAW.breath, S = ASHMAW.bursts, great = u.big.kind === 'breath', still = u.big.stage === 'still', C = coneOf(fight, u, u.dir + u.turn, great ? B : S), k = great ? still ? 1 : clamp(u.big.t / B.aim) * 0.8 : clamp(u.big.t / S.sign); const e = fan(v.fill, C, 0.1, 1); fan(v.full, C, 0.11, k);
      v.edge.forEach((m, i) => { P.set(...e[i][0]); Q.set(...e[i][1]); m.position.lerpVectors(P, Q, 0.5); m.position.y = 0.12; m.rotation.y = -Math.atan2(Q.z - P.z, Q.x - P.x); m.scale.set(P.distanceTo(Q), 1, still ? 2 : 1); m.material.opacity = still ? 1 : 0.6; });
      for (let i = 0; i < 6; i++) { const q = calm ? (i + 0.5) / 6 : (clock * 0.7 + i / 6) % 1, d = q * C.rays[2].d, n = 1 - Math.abs(q - 0.5) * 1.4; put(v.arrows, i, C.x + Math.cos(C.a) * d, 0.14, C.z + Math.sin(C.a) * d, n * (0.7 + q), 1, n * (0.7 + q), -C.a); } v.arrows.instanceMatrix.needsUpdate = true; });
  }

  /** Behind a raised shield it is safe: a pale lane on the floor, as wide as the shelter, edged. */
  function drawLees(fight) {
    const L = new Map(); for (const u of fight.units) if (u.alive && isDragon(u) && u.big && u.big.kind === 'breath' && u.big.stage !== 'down') { const C = u.breath?.cone || coneOf(fight, u, u.dir + u.turn, ASHMAW.breath); for (const v of fight.units) if (v.alive && v.wards && v.side !== u.side) L.set(v, { v, C }); }
    keep(lees, L, () => { const g = group(), clip = { clippingPlanes:inside() }; return { g, floor:mesh(g, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0), glow('#dff0ff', 0.4, clip), 0, 0.13), rim:[-1, 1].map(s => mesh(g, new THREE.BoxGeometry(1, 0.03, 0.07).translate(0.5, 0, 0), glow('#ffffff', 0.9, clip), 0, 0.14)) }; }, (q, { v, C }) => { q.g.position.set(v.x, 0, v.z); q.g.rotation.y = -Math.atan2(v.z - C.z, v.x - C.x); const w = v.r + 0.45; q.floor.scale.set(3.2, 1, w * 2); q.rim.forEach((m, i) => { m.scale.x = 3.2; m.position.z = (i ? 1 : -1) * w; }); });
  }

  // ── fire ──
  const tongue = (w, h) => new THREE.LatheGeometry([[0, 0], [w * 0.8, h * 0.12], [w, h * 0.3], [w * 0.55, h * 0.62], [0, h]].map(q => new THREE.Vector2(...q)), 6);
  const flame = () => { const g = group(), hot = new THREE.PointLight(0xff8a30, 0, 16, 1.5); g.add(hot); return { g, hot, sheets:[['#d8351a', 0.42, 1.25], ['#ff7a22', 0.55, 0.9], ['#ffd35a', 0.75, 0.5], ['#fff6d2', 0.9, 0.2]].map(([c, o, w]) => ({ w, L:Array.from({ length:5 }, () => mesh(g, new THREE.CylinderGeometry(1, 0.22, 1, 9, 1, true).rotateZ(-Math.PI / 2).translate(0.5, 0, 0), glow(c, o * 0.62, { clippingPlanes:inside(), blending:w < 0.6 ? THREE.AdditiveBlending : THREE.NormalBlending }))) })), licks:shapes(g, tongue(0.4, 1), glow('#ff5a18', 0.6, { clippingPlanes:inside() }), 130), cores:shapes(g, tongue(0.22, 0.7), glow('#ffb84a', 0.75, { clippingPlanes:inside(), blending:THREE.AdditiveBlending }), 130) }; };
  function drawFire(fight, { dt, clock, calm, mouthOf }) {
    const L = new Map(); for (const u of fight.units) if (u.alive && u.breath && u.breath.cone) L.set(u, u);
    keep(fires, L, flame, (v, u) => {
      const f = u.breath, C = f.cone, on = Math.min(1, f.t / 0.14) * Math.min(1, (f.dur - f.t) / 0.12 + 0.15), low = f.great; mouthOf(u, P); const y1 = low ? 0.75 : 0.9; v.hot.position.set(C.x + Math.cos(C.a) * 2, 1.6, C.z + Math.sin(C.a) * 2); v.hot.intensity = on * 2.6;
      v.sheets.forEach(({ w, L:M }, j) => M.forEach((m, i) => { const r = C.rays[i], side = C.mouth * (r.a - C.a) / C.half, x = C.x + Math.cos(r.a) * r.d - Math.sin(C.a) * side, z = C.z + Math.sin(r.a) * r.d + Math.cos(C.a) * side; Q.set(x, y1, z); const d = P.distanceTo(Q) * on, wide = (0.35 + Math.tan(C.half) * d * 0.62) * w * (calm ? 1 : 0.92 + 0.12 * Math.sin(clock * 31 + i * 2 + j * 4)); m.position.copy(P); W.subVectors(Q, P).normalize(); m.quaternion.setFromUnitVectors(X, W); m.scale.set(Math.max(0.01, d), wide * 0.95, wide); }));
      let n = 0; const grow = clamp(f.t / (f.great ? 0.8 : 0.4)), one = (w, at, out, y, wide, tall, down) => { const x = w.a.x + w.ex * at + w.nx * out, z = w.a.z + w.ez * at + w.nz * out, lean = calm ? 0 : Math.sin(clock * 9 + n * 2.1) * 0.16; put(v.licks, n, x, y, z, wide, tall, wide, 0, (down ? Math.PI : 0) + lean, lean); put(v.cores, n, x + w.nx * 0.12, y, z + w.nz * 0.12, wide, tall, wide, 0, (down ? Math.PI : 0) + lean, lean); n++; };
      for (const s of C.spill) { const w = s.wall, half = (s.to - s.from) / 2 * grow, mid = (s.from + s.to) / 2, rows = Math.ceil(s.high / 1.5), across = Math.max(5, Math.min(13, Math.round(half * 4))); for (let row = 0; row < rows; row++) for (let k = 0; k < across && n < 110; k++) { const q = (k + (row % 2) * 0.5) / (across - 1) * 2 - 1, y = row * 1.35 * grow, room = 1 - Math.abs(q) * 0.9, rise = (y + 0.4) / (s.high * room + 0.01); if (row && rise > 1 || Math.abs(q) > 1.05) continue; const big = (0.75 + room * 0.6) * (row ? 1 - rise * 0.45 : 1) * (calm ? 1 : 0.85 + 0.3 * Math.sin(clock * 13 + k * 2.3 + row)); one(w, mid + q * half, 0.2 + 0.12 * (k % 3), y, big, big * 1.9); }
        if (s.roof && grow > 0.7) for (let k = 0; k < 14 && n < 130; k++) { const big = 0.8 + (k % 3) * 0.2; one(w, mid + (k / 13 * 2 - 1) * half * 0.8, 0.5 + (k % 4) * 0.55 * grow, s.high - 0.05, big, big * 1.1, true); } }
      v.licks.count = v.cores.count = n; v.licks.instanceMatrix.needsUpdate = v.cores.instanceMatrix.needsUpdate = true;
      if (dt && !calm) for (let i = 0; i < 3; i++) if (some(dt, 40)) { const r = C.rays[Math.floor(Math.random() * 5)], d = Math.random() * r.d; bit(C.x + Math.cos(r.a) * d, 0.3 + Math.random(), C.z + Math.sin(r.a) * d, Math.cos(r.a) * 5, 1.5 + Math.random() * 2, Math.sin(r.a) * 5, 0.05 + Math.random() * 0.08, 0.5, HOT[1 + i], -1); } });
  }
  const X = new THREE.Vector3(1, 0, 0);

  // ── rings ──
  const TH = 0.07, hoop = R => { const g = group(), clip = { clippingPlanes:inside() }, dashed = (r, n) => { const V = [], v = (a, d) => V.push(Math.cos(a) * d, 0, Math.sin(a) * d); for (let i = 0; i < n; i++) { const a = i / n * TAU, b = a + TAU / n * 0.5; v(a, r); v(a, r + TH); v(b, r + TH); v(a, r); v(b, r + TH); v(b, r); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); return q; };
    const L = R.rings.map(r => { const a = r - R.thick / 2, b = r + R.thick / 2, n = Math.round(r * 9); return { r, lines:[a, b - TH].map(q => mesh(g, flatRing(q, q + TH), glow('#fff0c8', 0.95, clip), 0, 0.12)), dash:[a, b - TH].map(q => mesh(g, dashed(q, n), glow('#ffcf8a', 0.7, clip), 0, 0.115)), band:mesh(g, flatRing(0.999, 1), glow('#ff6a1e', 0.55, clip), 0, 0.105), back:mesh(g, flatRing(a, b), glow('#7a1a08', 0.4, clip), 0, 0.1), was:-1 }; });
    const n = R.rings.reduce((k, r) => k + Math.round(r * 5), 0), embers = shapes(g, new THREE.OctahedronGeometry(0.13).scale(0.8, 2, 0.8), glow('#ffcf6a', 0.95), n), tails = shapes(g, new THREE.ConeGeometry(0.1, 1.3, 4).translate(0, 0.65, 0), glow('#ff6a1e', 0.6), n); g.position.set(R.x, 0, R.z); return { g, L, embers, tails, band:R.thick }; };
  function drawRings(fight, { clock, calm }) {
    const L = new Map(); for (const R of fight.rings || []) L.set(R.id, R); keep(rings, L, hoop, (v, R) => {
      const next = !fight.rings.some(o => o.by === R.by && o.wave < R.wave), span = R.wave ? ASHMAW.crown.gap : ASHMAW.crown.look, k = next ? clamp(1 - R.t / span) : 0, top = Math.min(HIGH, (fight.height || 7) * 0.72); let i = 0;
      for (const q of v.L) { for (const m of q.lines) m.visible = next; for (const m of q.dash) m.visible = !next; q.back.visible = next; q.band.visible = k > 0.02; if (k > 0.02) { const step = Math.round(k * 24); if (q.was !== step) { q.was = step; q.band.geometry.dispose(); q.band.geometry = flatRing(q.r - R.thick / 2 * step / 24, q.r + R.thick / 2 * step / 24); } q.band.material.opacity = 0.35 + 0.45 * k; }
        const n = Math.round(q.r * 5); for (let j = 0; j < n; j++, i++) { const a = j / n * TAU + (calm ? 0 : clock * 0.12), x = Math.cos(a) * q.r, z = Math.sin(a) * q.r, fall = next ? Math.pow(k, 5) : 0, y = 0.2 + top * (1 - fall) + (calm ? 0 : Math.sin(clock * 3 + j * 1.9) * 0.1), here = fight.walls.every(w => w.nx * (x + R.x) + w.nz * (z + R.z) + w.c > 0.1) ? next ? 0.5 + k * 0.7 : 0.4 : 0.0001; put(v.embers, i, x, y, z, here); put(v.tails, i, x, y, z, here * (0.4 + fall), here * (0.3 + fall * 2), here * (0.4 + fall)); } }
      v.embers.instanceMatrix.needsUpdate = v.tails.instanceMatrix.needsUpdate = true; });
  }

  // ── the dome ──
  const EL = [0, 0.52, 1.02, 1.5];
  function shell(D) {
    const g = group(), H = Math.min(HIGH, Math.max(D.R * 1.25, 6.3)), at = (a, e, k = 1) => [Math.cos(a) * Math.cos(e) * D.R * k, Math.sin(e) * H * k, Math.sin(a) * Math.cos(e) * D.R * k], L = D.plates.map(p => {
      const a0 = -Math.PI + p.i / D.ways * TAU + 0.03, a1 = -Math.PI + (p.i + 1) / D.ways * TAU - 0.03, e0 = EL[p.row] + (p.row ? 0.02 : 0), e1 = EL[p.row + 1] - 0.02, V = [], E = [], n = 5, m = 3; const v = (i, j) => at(a0 + (a1 - a0) * i / n, e0 + (e1 - e0) * j / m);
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) V.push(...v(i, j), ...v(i + 1, j), ...v(i + 1, j + 1), ...v(i, j), ...v(i + 1, j + 1), ...v(i, j + 1)); const T1 = 0.075, i1 = T1 / ((a1 - a0) * D.R) * n * (p.row > 1 ? 2.4 : 1), j1 = T1 / ((e1 - e0) * D.R) * m, quad = (a, b, c, d) => E.push(...v(...a), ...v(...b), ...v(...c), ...v(...a), ...v(...c), ...v(...d)); for (let i = 0; i < n; i++) for (const [q, w] of [[0, j1], [m - j1, m]]) quad([i, q], [i + 1, q], [i + 1, w], [i, w]); for (let j = 0; j < m; j++) for (const [q, w] of [[0, i1], [n - i1, n]]) quad([q, j], [w, j], [w, j + 1], [q, j + 1]);
      const cracks = [], rnd = q => { const s = Math.sin((p.i * 7 + p.row * 31 + q) * 12.9898) * 43758.5453; return s - Math.floor(s); }; for (let c = 0; c < 7; c++) { let i = n / 2, j = m / 2; const w = c / 7 * TAU; for (let s = 1; s <= 3; s++) { const i1 = clamp(n / 2 + Math.cos(w + (rnd(c * 5 + s) - 0.5) * 0.7) * s / 3 * n / 2, 0, n), j1 = clamp(m / 2 + Math.sin(w + (rnd(c * 9 + s) - 0.5) * 0.7) * s / 3 * m / 2, 0, m); cracks.push(...v(i, j), ...v(i1, j1)); i = i1; j = j1; } }
      const geo = (A, N) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); return q; }, line = (A, c, o) => { const q = new THREE.LineSegments(geo(A), new THREE.LineBasicMaterial({ color:c, transparent:true, opacity:o, toneMapped:false, depthWrite:false, clippingPlanes:inside() })); b.add(q); return q; }, b = new THREE.Group(); g.add(b); const face = mesh(b, geo(V), glow((p.i + p.row) % 2 ? '#ff9a4a' : '#e0561e', 0.2, { clippingPlanes:inside() })); return { b, p, face, edge:mesh(b, geo(E), glow('#ffd9a0', 0.8, { clippingPlanes:inside() })), cracks:line(cracks, '#fff0c8', 0) }; }); return { g, L, D };
  }
  function drawDomes(fight, { seen, calm, clock }) {
    const L = new Map(); for (const u of fight.units) if (isDragon(u)) { if (u.dome) L.set(u.dome, { u, D:u.dome }); else if (u.fallen && fight.time - u.fallen.at < 0.9 && fight.time >= u.fallen.at) L.set(u.fallen, { u, D:u.fallen, gone:(fight.time - u.fallen.at) / 0.9 }); }
    for (const [k, v] of L) if (v.gone !== undefined && !domes.has(k)) { const old = [...domes].find(([q]) => q.plates === k.plates); if (old) { domes.delete(old[0]); domes.set(k, old[1]); } }
    keep(domes, L, ({ D }) => shell({ ...D, ways:D.ways || ASHMAW.dome.ways }), (v, { u, D, gone }) => { const s = seen(u) || u; if (gone === undefined) v.g.position.set(s.x, 0.05, s.z); const close = ASHMAW.dome.close;
      for (const { b, p, face, edge, cracks } of v.L) { const k = gone === undefined ? clamp((D.t / close - p.row * 0.3) / 0.4) : 1, left = p.life / p.full; b.visible = p.life > 0 && k > 0.01; if (!b.visible) continue; const e = k * k * (3 - 2 * k); b.scale.set(1.18 - 0.18 * e, e, 1.18 - 0.18 * e); b.position.y = gone ? -gone * gone * (2 + p.row * 1.6) : 0; if (gone) { b.scale.setScalar(1 + gone * 0.12); b.rotation.y = calm ? 0 : (p.i % 2 ? 1 : -1) * gone * 0.12; }
        const fade = gone ? 1 - gone : 1, low = p.row === 0 ? 0.6 : 0.85; face.material.opacity = (0.34 + (p.lit || 0) * 0.5) * fade * low; edge.material.opacity = (0.55 + (p.lit || 0) * 0.45) * fade; cracks.material.opacity = left < 0.999 ? (0.35 + (1 - left) * 0.65) * fade : 0; } });
  }

  // ── heat ──
  function drawHeat(fight, { seen, calm, clock }) {
    const L = new Map(); for (const u of fight.units) if (u.alive && isDragon(u) && u.hot) L.set(u, u);
    keep(heats, L, u => { const g = group(); return { g, L:[0.25, 0.7, 1.2, 1.9, 2.8].map((d, i) => mesh(g, flatRing(u.r + d, u.r + d + 0.13 - i * 0.02), glow(['#ffe08a', '#ffb13a', '#ff8a2a', '#ff6a1e', '#d8451a'][i], 0.8 - i * 0.12, { clippingPlanes:inside() }), 0, 0.1)), waves:shapes(g, new THREE.ConeGeometry(0.12, 0.6, 4).translate(0, 0.3, 0), glow('#ff8a2a', 0.75, { clippingPlanes:inside() }), 28) }; }, (v, u) => { const s = seen(u) || u; v.g.position.set(s.x, 0, s.z); v.L.forEach((m, i) => { const k = calm ? 1 : 1 + 0.02 * Math.sin(clock * 6 - i * 1.3); m.scale.set(k, 1, k); }); for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, d = u.r + 0.3 + (i % 3) * 0.55, k = (1.2 - (i % 3) * 0.3) * (calm ? 1 : 0.8 + 0.3 * Math.sin(clock * 9 + i * 1.7)); put(v.waves, i, Math.cos(a) * d, 0.05, Math.sin(a) * d, k); } v.waves.instanceMatrix.needsUpdate = true; });
  }

  // ── what has just happened ──
  const wallFlash = (x, z, r, y, color, life, op, grow = 0) => flash(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true), color, life, op, (m, k) => m.scale.set(r * (1 + grow * k), y * (1 - k * 0.5), r * (1 + grow * k)), m => m.position.set(x, y * 0.4, z));
  const NAMES = { breath:'Furnace breath', bursts:'Three short breaths', crown:'Crown of fire', dome:'Dome' }, ON = {
    big(e, u) { shout(u, NAMES[e.kind], '#ffd0a0'); tell({ breath:'Ashmaw goes down on its knees and <b>aims</b>.', bursts:'Ashmaw draws a <b>short breath</b>.', crown:'Ashmaw <b>looks up</b>, and the ceiling answers.', dome:'Plates close round Ashmaw: a <b>dome</b>.' }[e.kind]); },
    stage() {}, burst() {}, spill() {}, crown() {}, dome() {}, scorched(e, u) { note(u, 'Burnt', '#ffb08a'); }, trodden(e, u) { note(u, 'Under a foot', '#e8c8a0'); }, through() {},
    fire(e, u, calm) { if (!calm) kick(0.12); }, shelter(e, u) { note(u, 'Behind the shield', '#dff0ff'); },
    ringfall(e, u, calm) { const R = e.ring; if (!calm) kick(0.16); for (const q of R.rings) { flash(flatRing(q - R.thick / 2, q + R.thick / 2), '#ffd37a', 0.55, 0.9, null, m => m.position.set(R.x, 0.13, R.z)); for (const [r, c, h] of [[q - 0.3, '#ff7a22', 2.4], [q + 0.3, '#ff7a22', 2.2], [q, '#ffe08a', 3.2]]) wallFlash(R.x, R.z, r, h, c, 0.5, 0.4); } },
    plate(e, u) { const v = e.by, a = Math.atan2(v.z - u.z, v.x - u.x), R = u.dome ? u.dome.R : u.fallen?.R || 4, y = [0.9, 3.6, 5.4][e.row] , k = [1, 0.75, 0.4][e.row]; note(v, e.broken ? 'Plate broken' : 'Block', e.broken ? '#fff0a8' : '#ffc27a'); burst(u.x + Math.cos(a) * R * k, y, u.z + Math.sin(a) * R * k, e.broken ? '#ffe08a' : '#ff9a4a', e.broken ? 26 : 8, e.broken ? 4 : 2.2, e.broken ? 0.13 : 0.06, 6); },
    domefall(e, u, calm) { shout(u, e.by ? 'The dome breaks' : 'The dome falls', '#fff0c8'); if (!calm && e.by) kick(0.2); },
    opening(e, u) { shout(u, 'Open', '#c8ffd8'); if (e.kind === 'breath') tell('Its <b>throat</b> lies open, low enough to reach.'); }, kneel(e, u) { shout(u, 'It kneels', '#c8ffd8'); flash(flatRing(0.7, 0.95), '#e8d0b0', 0.5, 0.8, (m, k) => m.scale.setScalar(1 + k * 1.4), m => m.position.set(u.paws?.[e.leg].x ?? u.x, 0.12, u.paws?.[e.leg].z ?? u.z)); },
    tread(e, u, calm) { flash(flatRing(0.8, 1), '#d8b890', 0.3, 0.45, (m, k) => m.scale.setScalar(0.45 + 0.4 * k), m => m.position.set(e.x, 0.11, e.z)); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + e.leg; bit(e.x + Math.cos(a) * 0.4, 0.08, e.z + Math.sin(a) * 0.4, Math.cos(a) * 1.3, 0.7, Math.sin(a) * 1.3, 0.06, 0.45, '#b09a80', 2.4); } },
    beat(e, u, calm) { wallFlash(u.x, u.z, u.r + e.far, 1.1, '#ffd37a', 0.5, 0.75); flash(flatRing(u.r, u.r + e.far), '#ffb13a', 0.45, 0.6, null, m => m.position.set(u.x, 0.12, u.z)); if (!calm) kick(0.22); },
    beneath(e, u) { note(u, 'Under', '#c8fff2'); }, crushed(e, u) { note(u, 'Crushed', '#ff9a86'); }, mount(e, u) { note(u, 'Up the tail', '#c8fff2'); }, off(e, u) { if (e.n > 1) note(u, `${e.n} cuts`, '#c8fff2'); }
  };
  return {
    draw(fight, o) { drawAim(fight, o); drawLees(fight); drawFire(fight, o); drawRings(fight, o); drawDomes(fight, o); drawHeat(fight, o); },
    react(e, calm) { if (!ON[e.type]) return false; ON[e.type](e, e.u, calm); return true; },
    clear() { for (const M of [wedges, lees, fires, rings, domes, heats]) { for (const v of M.values()) end(v.g); M.clear(); } }
  };
}
