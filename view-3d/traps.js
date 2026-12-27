/* The traps of a room or a passage (core/traps.js), as they stand in its floor, its wall and its roof.
 *   const snares = lay({ traps, top });  hall.add(snares.root);  snares.draw(trapsOn(fight), H, bit);      // before every frame. top(x, z, H): how high the roof is there
 * While one gives its warning the outline of what it will hit is drawn on the floor, a pale line on a dark one, and fills from its middle: full is when it strikes. So it can be read in any light, without colour and without sound.
 * Each has a thing of its own that moves as well: a plate that sinks, a blade that rises, a shadow that grows, flames that lengthen, ice that grows, a grate that breathes.
 * Nothing here has a clock: everything is where the state of the trap says. With reduced motion nothing shakes and no sparks fly. No lamp is added.
 */
import * as THREE from 'three';
import { along, partOf, thick } from '../core/traps.js';
import { mkRng } from '../core/rng.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, RAD = Math.PI / 180, clamp = v => Math.max(0, Math.min(1, v)), PALE = 0xfff3d6, DARK = 0x08050a;
const solid = (color, own = 0.3) => new THREE.MeshLambertMaterial({ color, emissive:new THREE.Color(color).multiplyScalar(own), flatShading:true }), sheer = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent:true, opacity, depthWrite:false, side:THREE.DoubleSide, toneMapped:false });
/** A slice of the floor from its point, a to b degrees, 0 along x and 90 along z. */
const wedge = ([a, b], r, from = 0) => new THREE.RingGeometry(from, r, Math.max(6, Math.ceil((b - a) / 9)), 1, a * RAD, (b - a) * RAD).rotateX(Math.PI / 2);
/** Its edge, as a line of some width. */
function rim([a, b], r, w) {
  const P = [], full = b - a >= 360, n = Math.max(6, Math.ceil((b - a) / 6)); if (!full) P.push([0, 0]); for (let i = 0; i <= n; i++) { const q = (a + (b - a) * i / n) * RAD; P.push([Math.cos(q) * r, Math.sin(q) * r]); } if (!full) P.push([0, 0]);
  const V = [], quad = (...L) => { for (const i of [0, 1, 2, 0, 2, 3]) V.push(L[i][0], 0, L[i][1]); }; for (let i = 1; i < P.length; i++) { const [p, q] = [P[i - 1], P[i]], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / l * w / 2, uz = (q[1] - p[1]) / l * w / 2; quad([p[0] - ux - uz, p[1] - uz + ux], [q[0] + ux - uz, q[1] + uz + ux], [q[0] + ux + uz, q[1] + uz - ux], [p[0] - ux + uz, p[1] - uz - ux]); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(V, 3));
}
/** Many of one shape in one draw. at(i, o) puts each where it is now. */
function crowd(geo, mat, n) { const m = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D(); m.frustumCulled = false; m.set = at => { for (let i = 0; i < n; i++) { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); at(i, o); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.instanceMatrix.needsUpdate = true; }; return m; }
const cone = (r, h, n = 5) => new THREE.ConeGeometry(r, h, n).translate(0, h / 2, 0);

/** What each kind is made of. Each gives back draw(is, p, H): p is how far it is, 0 to 1. */
const MAKE = {
  spikes(g, t, spots) {
    const plate = new THREE.Mesh(wedge(t.slice, t.reach * 0.92), solid(0x5c5852, 0.2)); plate.material.side = THREE.DoubleSide; const L = spots(17, 0.8), holes = crowd(new THREE.CircleGeometry(0.1, 7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color:DARK }), L.length), tips = crowd(cone(0.085, 1), solid(0xb9c0ca, 0.25), L.length); g.add(plate, holes, tips);
    return (is, p) => { const down = is === 'set' ? 0 : is === 'warn' ? clamp(p * 4) : is === 'on' ? 1 : 1 - p, up = is === 'warn' ? 0.05 + p * 0.16 : is === 'on' ? Math.min(1, p * 9) * (p > 0.8 ? 1 - (p - 0.8) * 4 : 1) : 0; plate.position.y = 0.1 - down * 0.045; holes.set((i, o) => o.position.set(L[i].x, plate.position.y + 0.006, L[i].z)); tips.visible = up > 0; if (up) tips.set((i, o) => { o.position.set(L[i].x, 0.04, L[i].z); o.scale.set(1, up * (0.85 + (i % 3) * 0.12), 1); }); };
  },
  blade(g, t) {
    const [a, b] = t.slice, slot = new THREE.Mesh(wedge([a, b], t.reach, t.reach - 0.13), new THREE.MeshBasicMaterial({ color:DARK, side:THREE.DoubleSide })), hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.26, 8), solid(0x5b5760)); slot.position.y = 0.075; hub.position.y = 0.13;
    const arm = new THREE.Group(), s = new THREE.Shape(), l = t.reach; s.moveTo(0, -0.07); s.lineTo(l * 0.42, -0.09); s.quadraticCurveTo(l * 0.8, -0.44, l, -0.04); s.quadraticCurveTo(l * 0.75, 0.08, l * 0.42, 0.09); s.lineTo(0, 0.07); const steel = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth:0.05, bevelEnabled:false }), solid(0xaab4c2, 0.28)); arm.add(steel); arm.rotation.order = 'YXZ'; g.add(slot, hub, arm);
    return (is, p) => { const q = is === 'warn' ? clamp(p * 1.6) : is === 'on' ? 1 : is === 'rest' ? 1 - clamp(p * 6) : 0, turn = is === 'on' ? a + (b - a) * Math.min(1, p * 1.25) : is === 'rest' && q ? b : a - (is === 'warn' ? 9 * q : 0); arm.visible = q > 0.02; arm.position.y = -0.12 + q * 0.95; arm.rotation.set(-Math.PI / 2 * (is === 'on' ? 1 : 1 - q * 0.75), -turn * RAD, (1 - q) * -0.2); };
  },
  falling(g, t, spots, top) {
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(t.reach * 0.62, 0), solid(0x857c70, 0.22)), cracks = crowd(new THREE.BoxGeometry(1, 0.02, 0.05), new THREE.MeshBasicMaterial({ color:DARK }), 7), shade = new THREE.Mesh(wedge(t.slice, 1), sheer(0x000000, 0.75)), L = spots(12, 0.95), grit = crowd(new THREE.DodecahedronGeometry(0.075, 0), solid(0x9a9184), L.length); shade.position.y = 0.105;
    const mid = (t.slice[0] + t.slice[1]) / 2 * RAD, off = t.slice[1] - t.slice[0] < 360 ? t.reach * 0.55 : 0, X = Math.cos(mid) * off, Z = Math.sin(mid) * off; cracks.set((i, o) => { const a = off ? mid + (i - 3) * 0.4 : i * 0.9, r = t.reach * (0.3 + (i % 3) * 0.16); o.position.set(Math.cos(a) * r, 0.085, Math.sin(a) * r); o.rotation.y = -a + (i % 2 ? 0.5 : -0.4); o.scale.x = t.reach * 0.45; }); stone.scale.y = 0.8; g.add(stone, cracks, shade, grit);
    return (is, p, H) => { const roof = top(t.x + X, t.z + Z, H) - (t.y || 0) - 0.05, low = t.reach * 0.38; shade.visible = is === 'warn' || is === 'on'; shade.scale.set(t.reach * (is === 'warn' ? 0.25 + p * 0.65 : 0.9), 1, t.reach * (is === 'warn' ? 0.25 + p * 0.65 : 0.9));
      stone.visible = true; stone.position.set(X + (is === 'warn' && !calm ? Math.sin(p * 90) * 0.025 : 0), is === 'warn' ? roof - p * p * roof * 0.32 : is === 'on' ? Math.max(low, roof * 0.68 * (1 - clamp(p * 3) ** 2)) : is === 'rest' && p < 0.8 ? low * (1 - clamp(p / 0.8) * 1.9) : roof, Z); stone.rotation.set(0.4, is === 'rest' ? 1.1 : 0.6, 0.2);
      grit.visible = is === 'warn' || is === 'on'; if (grit.visible) grit.set((i, o) => { const f = is === 'on' ? 1 : (p * 2.2 + i / L.length) % 1; o.position.set(L[i].x, calm || is === 'on' ? 0.12 : 0.12 + (1 - f * f) * roof * 0.75, L[i].z); o.rotation.set(i, i * 2, 0); }); };
  },
  fire(g, t) {
    const a = (t.slice[0] + t.slice[1]) / 2, w = (t.slice[1] - t.slice[0]) / 2 * RAD, spout = new THREE.Group(), jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.5, 8, 1, true), solid(0x4d4650, 0.35)), mouth = new THREE.Mesh(new THREE.CircleGeometry(0.25, 10), new THREE.MeshBasicMaterial({ color:0x1a0500 })); jaw.material.side = THREE.DoubleSide; jaw.rotation.z = -Math.PI / 2; jaw.position.set(0.3, 0.95, 0); mouth.rotation.y = Math.PI / 2; mouth.position.set(0.2, 0.95, 0);
    const soot = new THREE.Mesh(wedge([-5, 5], t.reach * 0.96, 0.5), sheer(0x0c0605, 0.32)); soot.position.y = 0.08; const core = crowd(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color:0xfff0b0, toneMapped:false }), 16), coat = crowd(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color:0xff7a22, transparent:true, opacity:0.62, depthWrite:false, toneMapped:false }), 16); spout.rotation.y = -a * RAD; spout.add(jaw, mouth, soot, core, coat); g.add(spout);
    return (is, p) => { const len = is === 'warn' ? 0.35 + p * 0.75 : is === 'on' ? t.reach * Math.min(1, p * 7) * (p > 0.82 ? 1 - (p - 0.82) * 3 : 1) : 0; core.visible = coat.visible = len > 0; mouth.material.color.setHex(len ? 0xffc060 : 0x1a0500); if (!len) return; for (const [m, k] of [[core, 0.55], [coat, 1]]) m.set((i, o) => { const u = (i + 0.5) / 16, d = u * len, r = is === 'warn' ? 0.2 * (1 - u * 0.8) : 0.12 + d * Math.tan(w) * 0.75; o.position.set(0.45 + d, 0.95 - (is === 'on' ? u * 0.5 : 0) + (calm ? 0 : Math.sin(i * 7 + p * 60) * r * 0.25), calm ? 0 : Math.cos(i * 5 + p * 47) * r * 0.25); o.rotation.set(i, i * 1.7, 0); o.scale.set(r * k * 1.5, r * k, r * k); }); };
  },
  frost(g, t, spots) {
    const base = new THREE.Mesh(wedge(t.slice, t.reach), sheer(0xeaf6ff, 0.14)), arms = crowd(new THREE.BoxGeometry(1, 0.025, 0.07), new THREE.MeshBasicMaterial({ color:0xffffff, toneMapped:false }), 18), L = spots(16, 0.92), ice = crowd(new THREE.ConeGeometry(0.13, 1, 4).translate(0, 0.5, 0), solid(0xdff0ff, 0.45), L.length); base.position.y = 0.075; g.add(base, arms, ice);
    return (is, p) => { const q = is === 'warn' ? 0.25 + p * 0.75 : is === 'on' ? 1 : is === 'rest' ? Math.max(0.25, 1 - p * 4) : 0.25; base.material.opacity = 0.1 + q * 0.42; arms.set((i, o) => { const a = Math.floor(i / 3) * Math.PI / 3 + 0.2, k = i % 3, r = t.reach * q; if (!k) { o.position.set(Math.cos(a) * r / 2, 0.1, Math.sin(a) * r / 2); o.rotation.y = -a; o.scale.x = r; } else { const b = a + (k === 1 ? 0.8 : -0.8), l = r * 0.3; o.position.set(Math.cos(a) * r * 0.6 + Math.cos(b) * l / 2, 0.1, Math.sin(a) * r * 0.6 + Math.sin(b) * l / 2); o.rotation.y = -b; o.scale.x = l; } });
      const up = is === 'warn' ? p : is === 'on' ? 1 : is === 'rest' ? Math.max(0, 1 - p * 4) : 0; ice.visible = up > 0; if (up) ice.set((i, o) => { const far = Math.hypot(L[i].x, L[i].z) / t.reach, k = clamp(up * 1.7 - far * 0.7); o.position.set(L[i].x, 0.06, L[i].z); o.rotation.set(Math.sin(i * 3) * 0.35, i, Math.cos(i * 5) * 0.35); o.scale.set(1, Math.max(0.001, k * (0.28 + (i % 4) * 0.09)), 1); }); };
  },
  gas(g, t) {
    const a = (t.slice[0] + t.slice[1]) / 2 * RAD, w = (t.slice[1] - t.slice[0]) / 2 * RAD, X = Math.cos(a) * 0.95, Z = Math.sin(a) * 0.95, bed = new THREE.Mesh(new THREE.CircleGeometry(0.48, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color:DARK })), bars = crowd(new THREE.BoxGeometry(0.075, 0.07, 1), solid(0x8b8577), 6); bed.position.set(X, 0.08, Z); bars.set((i, o) => { const x = (i - 2.5) * 0.17; o.position.set(X + Math.cos(-a) * x, 0.115, Z - Math.sin(-a) * x); o.rotation.y = -a; o.scale.z = 2 * Math.sqrt(Math.max(0.02, 0.24 - x * x)); });
    const r = mkRng(17), P = Array.from({ length:26 }, () => ({ a:a + (r() * 2 - 1) * w * 0.86, d:Math.sqrt(r()), y:r(), s:0.6 + r() * 0.6 })), puffs = crowd(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color:0xa6b574, emissive:0x444d2c, transparent:true, opacity:0.4, depthWrite:false }), P.length), first = crowd(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color:0xa9b872, emissive:0x3f4a22, transparent:true, opacity:0.75, depthWrite:false }), 7); g.add(bed, bars, puffs, first);
    return (is, p, H, s) => { first.visible = is === 'warn'; if (first.visible) first.set((i, o) => { const u = calm ? (i + 1) / 7 * p : (p * 1.6 + i / 7) % 1 * Math.min(1, 0.35 + p); o.position.set(X + Math.sin(i * 2.4) * 0.22 * (1 + u), 0.15 + u * 1.5, Z + Math.cos(i * 2.4) * 0.22 * (1 + u)); o.scale.setScalar(0.1 + u * 0.24); });
      puffs.visible = is === 'on'; if (is !== 'on') return; const R = partOf(s).reach, k = thick(s); puffs.material.opacity = 0.42 * k; puffs.set((i, o) => { const q = P[i], d = 0.7 + q.d * Math.max(0, R - 1.3); o.position.set(Math.cos(q.a) * d, 0.35 + q.y * 1.1 + p * 0.5, Math.sin(q.a) * d); o.scale.setScalar(q.s * (0.55 + R * 0.09)); }); };
  }
};

export function lay({ traps, top }) {
  const root = new THREE.Group(), all = traps.map((t, n) => {
    const g = new THREE.Group(), rng = mkRng(Math.round(Math.abs(t.x * 97 + t.z * 31)) + n), spots = (many, part) => Array.from({ length:many }, (_, i) => { const a = (t.slice[0] + (t.slice[1] - t.slice[0]) * (((i * 0.618) % 1) * 0.9 + 0.05)) * RAD, r = t.reach * part * Math.sqrt((i + 0.6 + rng() * 0.3) / many); return { x:Math.cos(a) * r, z:Math.sin(a) * r }; }); g.position.set(t.x, t.y || 0, t.z); root.add(g);
    const sign = new THREE.Group(), under = new THREE.Mesh(rim(t.slice, t.reach, 0.2), sheer(DARK, 0.85)), line = new THREE.Mesh(rim(t.slice, t.reach, 0.09), sheer(PALE, 1)), fill = new THREE.Mesh(wedge(t.slice, t.reach), sheer(PALE, 0.26)); under.position.y = 0.112; line.position.y = 0.125; fill.position.y = 0.095; [fill, under, line].forEach((m, i) => { m.renderOrder = 1 + i; }); sign.add(fill, under, line); g.add(sign);
    return { draw:MAKE[t.kind](g, t, spots, top), sign, fill };
  });
  /** How they stand now. Without states they are all set. */
  function draw(states = [], H = 0) { all.forEach((q, i) => { const s = states[i], is = s?.is || 'set', p = is === 'rest' ? clamp(s.t / s.trap.every) : s ? along(s) : 0; q.sign.visible = is === 'warn'; if (is === 'warn') q.fill.scale.set(p, 1, p); q.draw(is, p, H, s); }); }
  draw([], 3); return { root, traps, draw };
}
