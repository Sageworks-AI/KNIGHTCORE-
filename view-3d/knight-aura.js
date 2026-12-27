/* The auras of knights, drawn from what core/aura.js says about each: shells round the blade and round the body, what is let out, what is wasted, and the mark of a cut.
 *   const a = knightAura(f);  scene.add(a.mesh);  a.draw({ u, clock, dt, camera, calm, angles });  a.burst();  a.end();      // f: the figure of this knight (figures.js)
 *   const m = cutMark(u, cut, R);  scene.add(m.mesh);  m.draw(p, since, clock);  m.end();                                      // p: how much of the cut is drawn, since: seconds after it
 * BLADE   its shells lie on the real blade (f.blades) and turn to the eye round its length, so they are never seen edge on.
 * BODY    its shells stand in the plane that faces the eye. The skin is measured from the limbs of the figure as they are now (f.limbs).
 * WASTE   edges tear and scraps come off, both by the waste of aura.js. A knight of mastery 1 has neither.
 * angles  draws the hidden angles, for building. Players never see them.
 * With reduced motion the shells keep still, nothing flies off and nothing opens.
 * Everything is one kind of mesh, Grids: a pool of bands of light, written over on every frame and never made again.
 */
import * as THREE from 'three';
import { CARRIERS, ESSENCES, NATURES, STAGES, STEPS, bladeShell, bodyAngles, edge, follow, hash, layers, noise, read, spill, trail } from '../core/aura.js';
import { GLOW, pointOf } from './figures.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const RAYS = 120, ALONG = 40, SCRAPS = 90, CIRCLE = 1.02, OPENS = 0.45;           // how finely a body and a blade are drawn, scraps at most, the circle a shell opens towards, seconds a burst takes
const FLOOR = 0.05;
const WHITE = new THREE.Color('#ffffff'), toneOf = id => { const c = CARRIERS[id]; return new THREE.Color(GLOW[c.essence]).lerp(new THREE.Color(NATURES[c.nature].colour), 0.22); };
// how long and how wide each kind of scrap is, as a share of its size
const SCRAP = { tongue:[1.7, 0.5], drop:[1, 0.42], streak:[3, 0.12], fork:[2.6, 0.16], crumb:[0.6, 0.6], splinter:[1.5, 0.3], leaf:[1, 0.55], hole:[0.8, 0.8] };

/** So many bands of rows by cols points. slot() takes the next one, put() writes a point of it, and only what was taken is drawn. */
class Grids {
  constructor(slots, rows, cols, order = 2) {
    const n = slots * rows * cols, I = [], geo = this.geo = new THREE.BufferGeometry(), dyn = (a, k) => new THREE.BufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage); Object.assign(this, { slots, rows, cols, used:0, each:(rows - 1) * (cols - 1) * 6 });
    for (let s = 0; s < slots; s++) for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) { const a = (s * rows + i) * cols + j, b = a + cols; I.push(a, a + 1, b, a + 1, b + 1, b); }
    geo.setIndex(I); geo.setAttribute('position', this.P = dyn(new Float32Array(n * 3), 3)); geo.setAttribute('color', this.C = dyn(new Float32Array(n * 4), 4));
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors:true, transparent:true, depthWrite:false, side:THREE.DoubleSide, toneMapped:false, blending:THREE.AdditiveBlending })); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  begin() { this.used = 0; }
  slot() { return this.used < this.slots ? this.used++ * this.rows * this.cols : -1; }
  put(i, x, y, z, c, alpha) { const P = this.P.array, C = this.C.array; P[i * 3] = x; P[i * 3 + 1] = Math.max(FLOOR, y); P[i * 3 + 2] = z; C[i * 4] = c.r; C[i * 4 + 1] = c.g; C[i * 4 + 2] = c.b; C[i * 4 + 3] = alpha; }
  done() { this.mesh.visible = this.used > 0; if (!this.used) return; this.geo.setDrawRange(0, this.used * this.each); const n = this.used * this.rows * this.cols; for (const [a, k] of [[this.P, 3], [this.C, 4]]) { a.updateRange.count = n * k; a.needsUpdate = true; } }
  end() { this.geo.dispose(); this.mesh.material.dispose(); }
}

/** How the light runs inside a shell: the grain of the essence, travelling along it. */
const grain = (a, s, t) => 0.62 + 0.76 * noise((s - t * ESSENCES[a.essence].run) * 5.5, a.stage);

export function knightAura(f) {
  const mesh = new THREE.Group(), id = f.id, tone = toneOf(id), pale = tone.clone().lerp(WHITE, 0.45), white = tone.clone().lerp(WHITE, 0.7), k = f.k;
  const body = new Grids(5, RAYS + 1, 5), blade = new Grids(f.blades.length * 4, ALONG + 1, 7, 3), strands = new Grids(f.blades.length * 2, ALONG + 1, 2, 4), waste = new Grids(SCRAPS, 2, 2, 4); mesh.add(body.mesh, blade.mesh, strands.mesh, waste.mesh);
  const right = new THREE.Vector3(), up = new THREE.Vector3(), eye = new THREE.Vector3(), mid = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), v = new THREE.Vector3(), side = new THREE.Vector3(), axis = new THREE.Vector3(), tip = new THREE.Vector3(), root = new THREE.Vector3();
  const raw = new Float32Array(RAYS), skin = new Float32Array(RAYS), scraps = []; let level = 0, wide = 0, out = 9, was = 0, hidden = null;

  /** How far the skin is from the middle, on each ray, as the eye sees the body. */
  function measure() {
    raw.fill(0.1);
    for (const [from, to, r0, r1] of f.limbs) {
      from.getWorldPosition(p).sub(mid); to.getWorldPosition(q).sub(mid); const px = p.dot(right), py = p.dot(up), qx = q.dot(right), qy = q.dot(up), n = Math.max(1, Math.ceil(Math.hypot(qx - px, qy - py) / 0.09));
      for (let j = 0; j <= n; j++) {
        const x = mix(px, qx, j / n), y = mix(py, qy, j / n), r = mix(r0, r1, j / n) * k, d2 = x * x + y * y, d = Math.sqrt(d2), at = Math.atan2(y, x) / TAU * RAYS, half = d <= r ? RAYS / 2 : Math.ceil(Math.asin(r / d) / TAU * RAYS);
        for (let i = Math.ceil(at - half); i <= at + half; i++) { const a = i / RAYS * TAU, c = Math.cos(a) * x + Math.sin(a) * y, h = r * r - d2 + c * c; if (h > 0) { const e = (i % RAYS + RAYS) % RAYS; raw[e] = Math.max(raw[e], c + Math.sqrt(h)); } }
      }
    }
    for (let i = 0; i < RAYS; i++) { let m = 0, w = 0; for (let j = -4; j <= 4; j++) { const g = 5 - Math.abs(j); m += raw[(i + j + RAYS) % RAYS] * g; w += g; } skin[i] = Math.max(m / w, raw[i] * 0.93); }      // a shell bridges the gap between arm and body
  }
  const skinAt = deg => { const x = ((deg % 360 + 360) % 360) / 360 * RAYS, i = Math.floor(x); return mix(skin[i % RAYS], skin[(i + 1) % RAYS], x - i); };
  const inPlane = (r, a, lift, to) => to.copy(mid).addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r + lift);

  /** One shell round the body: clear on the inside, a line for its edge, and a breath of light outside it. */
  function shell(a, l, t, line, light, o = {}, grow = 0) {
    const at = body.slot(); if (at < 0) return; const R = bodyAngles(a, l, skinAt, CIRCLE * k, t, { ...o, steps:RAYS });
    for (let i = 0; i <= RAYS; i++) {
      const e = R[i % RAYS], ang = e.deg * RAD, r = e.r + grow, lit = (e.lit ? 1 : 0.28) * light, torn = a.waste > 0.1 && noise(e.deg / 360 * 24 + l.i * 9, t * 0.8) < a.waste * 0.72 ? 0.12 : 1, g = grain(a, Math.abs(e.deg - 270) / 360 * 6.5 + l.i * 3, t), sheet = (0.2 - 0.03 * l.i) * lit * g;
      const from = Math.min(r - line * 2, grow ? r - 0.16 : e.skin * 0.8);
      [[from, 0, 0], [mix(from, r, 0.72), sheet * 0.55, 0], [r - line, sheet, 0], [r, (0.8 - 0.12 * l.i) * lit * torn, 1], [r + 0.045, 0, 0]].forEach(([d, al, edged], j) => { inPlane(d, ang, e.up * clamp((d - from) / (r - from || 1)), v); body.put(at + i * 5 + j, v.x, v.y, v.z, edged ? pale : tone, al); });
    }
  }
  /** The shells on one blade, and the two strands that wind round it. */
  function onBlade(a, b, open, t, line, light) {
    const L = b.reach - b.from, s = f.root.scale.x, wx = b.g.matrixWorld; axis.set(1, 0, 0).transformDirection(wx); side.crossVectors(axis, v.copy(eye).sub(root.setFromMatrixPosition(wx))).normalize();
    const spine = x => v.set(b.from + x, b.bend * x * x, 0).applyMatrix4(wx);
    for (const l of open) {
      const at = blade.slot(); if (at < 0) break; const S = bladeShell(a, l, L, b.half, t, ALONG), last = S.length - 1;
      for (let j = 0; j <= ALONG; j++) {
        const x = S[j][0], hi = Math.max(0.004, S[j][1]) * s, lo = Math.min(-0.004, S[last - j][1]) * s, g = (0.17 + 0.03 * (4 - l.i)) * l.light * light * grain(a, x + l.i, t), e = 0.8 * l.light * light * (1 - 0.45 * a.waste), w = Math.min(line, hi, -lo); spine(x);
        [[lo - 0.035, 0], [lo, e], [lo + w, g], [0, g * 0.8], [hi - w, g], [hi, e], [hi + 0.035, 0]].forEach(([d, al], n) => blade.put(at + j * 7 + n, v.x + side.x * d, v.y + side.y * d, v.z + side.z * d, al === e ? pale : tone, al));
      }
    }
    const th = NATURES[a.nature].threads, turns = a.aura / 25, far = b.half + STAGES[a.stage].blade * (th === 'loose' ? 1.5 : 0.95) + a.waste * 0.05;       // one turn for every 25 aura
    for (const half of [0, 1]) { const at = strands.slot(); if (at < 0) break;
      for (let j = 0; j <= ALONG; j++) { const m = j / ALONG, ph = m * turns * TAU - t * 2.2 + half * Math.PI, y = (th === 'straight' ? (half ? 1 : -1) * (0.6 + 0.3 * Math.sign(Math.sin(ph))) : Math.sin(ph) * (th === 'slow' ? 0.8 + 0.2 * Math.sin(t * 1.9) : 1) * (m > 0.86 ? (1 - m) / 0.14 : 1)) * far * s, al = Math.cos(ph) < -0.15 || th === 'broken' && hash(Math.floor(m * 14), Math.floor(t * 5)) < 0.35 ? 0 : 0.42 * light; spine(m * L);
        for (const e of [0, 1]) { const d = y + (e - 0.5) * line; strands.put(at + j * 2 + e, v.x + side.x * d, v.y + side.y * d, v.z + side.z * d, white, al); } } }
  }
  // ── what is wasted ──
  const shed = (s, x, y, z, dx, dy, dz) => { if (scraps.length < SCRAPS) scraps.push({ ...s, x, y, z, vx:dx * s.vx + (Math.random() - 0.5) * 0.3, vy:dy * s.vx + s.vy, vz:dz * s.vx + (Math.random() - 0.5) * 0.3, age:0 }); };
  function spilling(a, dt) {
    if (!dt || !a.stage) return;
    for (const b of f.blades) for (const s of spill(a, (b.reach - b.from) * (a.phase === 'path' ? 3 : 1), dt, Math.random)) { v.set(b.from + s.at * (b.reach - b.from), s.side * b.half, 0).applyMatrix4(b.g.matrixWorld); side.set(0, s.side, 0).transformDirection(b.g.matrixWorld); shed(s, v.x, v.y, v.z, side.x, side.y, side.z); }
    for (const s of spill(a, 1.2, dt, Math.random)) { const n = s.at * TAU, r = skinAt(s.at * 360) + STAGES[a.stage].body * 0.8, c = Math.cos(n), e = Math.sin(n); inPlane(r, n, 0, v); shed(s, v.x, v.y, v.z, right.x * c + up.x * e, right.y * c + up.y * e, right.z * c + up.z * e); }
  }
  function drawScraps(dt) {
    waste.begin(); let n = 0;
    for (const s of scraps) {
      s.age += dt; if (s.age >= s.life) continue; scraps[n++] = s; s.vy -= s.g * dt; s.x += s.vx * dt; s.y = Math.max(FLOOR, s.y + s.vy * dt); s.z += s.vz * dt; const at = waste.slot(); if (at < 0) continue;
      const left = 1 - s.age / s.life, z = s.size * (0.4 + 0.55 * left), [long, broad] = SCRAP[s.shape], x = s.vx * right.x + s.vy * right.y + s.vz * right.z, y = s.vx * up.x + s.vy * up.y + s.vz * up.z, m = Math.hypot(x, y) || 1, al = Math.min(1, left * 1.5) * 0.85;
      const point = (i, a, b) => { const r = (x * a - y * b) / m * z, u = (y * a + x * b) / m * z; waste.put(at + i, s.x + right.x * r + up.x * u, s.y + right.y * r + up.y * u, s.z + right.z * r + up.z * u, s.shape === 'hole' ? tone : pale, al); }; point(0, -long, 0); point(1, -long * 0.1, broad); point(2, -long * 0.1, -broad); point(3, long * 0.7, 0);
    }
    scraps.length = n; waste.done();
  }
  /** The fifty angles of the outermost shell, the fifty of the cut, and where on it the blade and its aura are. */
  function drawAngles(a, open, t, o) {
    if (!hidden) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((STEPS * 2 + 3) * 6), 3).setUsage(THREE.DynamicDrawUsage)); hidden = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color:'#ffffff', transparent:true, opacity:0.55, depthTest:false, toneMapped:false })); hidden.frustumCulled = false; hidden.renderOrder = 9; mesh.add(hidden); }
    const P = hidden.geometry.attributes.position; let n = 0; const dot = w => P.setXYZ(n++, w.x, w.y, w.z);
    if (open.length) for (const e of bodyAngles(a, open[open.length - 1], skinAt, CIRCLE * k, t, o)) { dot(inPlane(e.skin, e.deg * RAD, 0, v)); dot(inPlane(e.r, e.deg * RAD, 0, v)); }
    if (a.cut && !a.cut.thrust) { const R = 0.5 + f.blades[0].reach, on = (deg, r) => { pointOf(a.cut, deg, r, v); v.y += 1.12; dot(v.applyMatrix4(f.root.matrixWorld)); }; for (let i = 0; i <= STEPS; i++) { const { blade:d } = follow(a, a.cut, i / STEPS); on(d, R + 0.1); on(d, R + (i % 5 ? 0.16 : 0.24)); } if (a.path) for (const d of [a.path.blade, a.path.aura]) { on(d, 0.2); on(d, R + 0.3); } }
    hidden.geometry.setDrawRange(0, n); P.needsUpdate = true;
  }
  return {
    mesh,
    /** Let out in a burst: the outermost shell opens and goes. */
    burst() { out = 0; },
    draw({ u, clock, dt, camera, calm, angles }) {
      const a = read(u), t = calm ? 2 : clock, gone = !u.alive || u.stain > 0 || u.off > 0; level += ((gone ? 0 : u.tech ? 1.25 : 1) - level) * Math.min(1, dt * 7); wide += ((u.radiating ? 1 : 0) - wide) * (calm ? 1 : Math.min(1, dt * 6)); out += dt;
      mesh.visible = level > 0.03; if (!mesh.visible) { scraps.length = 0; return; }
      eye.copy(camera.position); right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1); f.root.updateMatrixWorld(true); f.limbs[0][0].getWorldPosition(mid); mid.y += 0.16 * k; measure();
      const b0 = f.blades[0], line = Math.max(0.012, eye.distanceTo(mid) * 0.0017), open = layers(a), full = clamp(a.aura / 100), stand = open.map(l => wide > 0.01 ? { ...l, body:l.body * (1 + wide * (0.2 + 0.9 * full)), round:mix(l.round, 1, wide * full) } : l);
      const o = { rise:a.phase === 'gear' && a.stage >= 3 ? a.rise : 90 }; if (a.phase === 'path') { root.setFromMatrixPosition(b0.g.matrixWorld); tip.set(b0.reach, 0, 0).applyMatrix4(b0.g.matrixWorld).sub(root); o.toward = Math.atan2(tip.dot(up), tip.dot(right)) / RAD; o.force = a.path.force; }
      body.begin(); blade.begin(); strands.begin(); for (const l of stand) shell(a, l, t, line, l.light * level * (1 + 0.25 * wide), o);
      if (out < OPENS) { const l = layers({ ...a, stage:Math.max(1, was), aura:100 }).pop(), g = out / OPENS; shell(a, { ...l, round:mix(l.round, 1, g) }, t, line * 1.6, 1.5 * (1 - g), {}, calm ? 0 : Math.sqrt(g) * 0.9); } else was = a.stage;
      if (a.stage) for (const b of f.blades) onBlade(a, b, open, t, line, level);
      if (!calm) spilling(a, dt); body.done(); blade.done(); strands.done(); drawScraps(dt); if (angles) drawAngles(a, open, t, o);
    },
    end() { mesh.parent?.remove(mesh); for (const g of [body, blade, strands, waste]) g.end(); if (hidden) { hidden.geometry.dispose(); hidden.material.dispose(); } }
  };
}

/** The mark a cut leaves, in the pattern of its path: a band that thins from the inside until one line is left. Waste breaks it into pieces. R: as far out as the cut reaches, in metres.
 *  It is in the measure of the body: x ahead, z to its right, 0 at the middle of the swing. floor: how far down that is. */
export function cutMark(u, cut, R, { hold = 0.4, floor = -1.06, light = 1, wide = 1 } = {}) {
  const a = { ...read(u) }; a.stage = Math.max(1, a.stage); const g = new Grids(cut.thrust ? 2 : 1, STEPS + 1, 5, 4), tone = toneOf(u.def.id).lerp(WHITE, 0.5), pale = tone.clone().lerp(WHITE, 0.6), v = new THREE.Vector3(); g.put = (put => (i, x, y, z, c, al) => { put.call(g, i, x, y, z, c, al); g.P.array[i * 3 + 1] = Math.max(floor, y); })(g.put);
  return {
    mesh:g.mesh,
    draw(p, since, t) {
      const T = trail(a, cut, p, R, t, { since, hold }), n = T.length - 1; g.begin();
      if (cut.thrust) { const { light:on } = T[n], to = 0.5 + (R - 0.5) * T[n].reach, w = 0.05 + 0.02 * a.stage; for (const flat of [0, 1]) { const at = g.slot(); for (let i = 0; i <= STEPS; i++) { const m = i / STEPS, x = mix(0.5, to, m), h = w * Math.sin(Math.PI * m ** 0.62), rag = s => Math.max(0.004, h + a.waste * 0.6 * edge(a, x * 1.4 + s, t) * Math.sin(Math.PI * m)); [[-rag(20), 0.75], [-h * 0.5, 0.3], [0, 0.55], [h * 0.5, 0.3], [rag(0), 0.75]].forEach(([d, al], j) => g.put(at + i * 5 + j, x, flat ? 0 : d, flat ? d : 0, j % 2 ? tone : pale, al * on * light * clamp(m * 5))); } } }
      else { const at = g.slot(); for (let i = 0; i <= STEPS; i++) {
        const e = T[Math.min(i, n)], r1 = e.r1, r0 = r1 - (r1 - e.r0) * wide * e.whole, al = i > n ? 0 : e.light * light, holds = e.gone ? 0.12 : 0.3 + 0.7 * e.whole;
        [[r0, 0], [mix(r0, r1, 0.55), 0.2], [mix(r0, r1, 0.88), 0.5], [r1, 0.95], [r1 + 0.03, 0]].forEach(([r, on], j) => { pointOf(cut, e.deg, r, v); g.put(at + i * 5 + j, v.x, v.y, v.z, j === 3 ? pale : tone, on * al * (j === 3 ? holds : e.whole)); });
      } }
      g.done();
    },
    end() { g.mesh.parent?.remove(g.mesh); g.end(); }
  };
}
