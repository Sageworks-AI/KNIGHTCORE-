/* What movement looks like (core/movement.js): a blow that is held, a taunt, a body or a blade against a wall, and the four blows that travel.
 *   const M = createMoves({ scene, inside, flash, flatRing, burst, bit, sprite, note, shout, tell, star, streak, kick });      // the tools of passage.js
 *   M.draw(fight, { dt, clock, late, calm, seen });   once a frame. late: seconds the picture is behind the fight. seen(u): where this fighter is drawn
 *   M.react(e, calm)                                  true when the event was one of these
 *   M.clear()
 * HELD     a circle at the feet fills with the angle: full is ninety degrees. Three rings climb the body with it, and thin ticks run out as far as its field pushes. It says so in shape, not only in colour.
 * PLANTED  four corners on the floor round a knight who called, and a thread from everybody who has turned to them.
 * FLIGHTS  one look each: a rolling wave, slabs that come up, a spinning disc, two forks that meet. They are read from fight.flights and never moved here.
 * It only draws. With reduced motion nothing flickers, spins or shakes.
 */
import * as THREE from 'three';
import { MOVEMENT } from '../core/movement.js';
import { GLOW } from './figures.js';

const RAD = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), WHITE = new THREE.Color('#ffffff'), pale = (el, k = 0.6) => '#' + new THREE.Color(GLOW[el] || '#ffc9b0').lerp(WHITE, k).getHexString();
const PIECES = 48, TICKS = 20;

export function createMoves({ scene, inside = () => [], flash, flatRing, burst, bit, sprite, note, shout, tell, star, streak, kick }) {
  const holds = new Map(), plants = new Map(), air = new Map(), O = new THREE.Object3D();
  const glow = (color, opacity, o = {}) => new THREE.MeshBasicMaterial({ color, transparent:true, opacity, depthWrite:false, side:THREE.DoubleSide, toneMapped:false, blending:THREE.AdditiveBlending, ...o });
  const end = g => { scene.remove(g); g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); };
  const add = g => { scene.add(g); return g; }, mesh = (g, geo, mat, at) => { const m = new THREE.Mesh(geo, mat); if (at) m.position.set(...at); g.add(m); return m; };
  const tone = u => u.def.cls ? pale(u.def.el, 0.45) : pale(u.def.els[0], 0.45);

  // ── a blow that is held ──
  function holder(u) {
    const g = add(new THREE.Group()), c = tone(u), r = u.r + 0.32, top = u.top || 1.9, field = u.def.boss ? MOVEMENT.charge.field.boss : MOVEMENT.charge.field[u.stats.weight || 2];
    const track = mesh(g, new THREE.RingGeometry(r, r + 0.03, PIECES).rotateX(-Math.PI / 2), glow('#ffffff', 0.35), [0, 0.1, 0]), fill = mesh(g, new THREE.RingGeometry(r - 0.02, r + 0.15, PIECES, 1).rotateX(-Math.PI / 2), glow(c, 0.95, { blending:THREE.NormalBlending }), [0, 0.105, 0]);
    const rings = [0.16, 0.5, 0.86].map(h => mesh(g, new THREE.TorusGeometry(u.r + 0.2, 0.018 + 0.008 * (u.size || 1), 4, 40).rotateX(Math.PI / 2), glow(c, 0), [0, top * h, 0]));
    const ticks = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.035).rotateX(-Math.PI / 2), glow(c, 0.5, { clippingPlanes:inside() }), TICKS); ticks.frustumCulled = false; ticks.position.y = 0.09; g.add(ticks); return { g, track, fill, rings, ticks, field:field + u.r, r };
  }
  function drawHolds(fight, { clock, calm, seen }) {
    for (const [u, h] of holds) if (!u.charge || !u.alive || !fight.units.includes(u)) { end(h.g); holds.delete(u); }
    for (const u of fight.units) { const C = u.charge; if (!C || !u.alive) continue; let h = holds.get(u); if (!h) holds.set(u, h = holder(u)); const s = seen(u) || u, k = C.deg / 90, shut = C.stage === 'closed' || C.stage === 'out';
      h.g.position.set(s.x, s.y || 0, s.z); h.g.rotation.y = -u.dir; h.fill.geometry.setDrawRange(0, Math.round(k * PIECES) * 6); h.fill.material.opacity = shut ? 1 : 0.8;
      h.rings.forEach((m, i) => { const lit = clamp((C.deg - i * 30) / 30); m.material.opacity = lit * (shut ? 1 : 0.7); m.scale.setScalar(shut ? 0.94 : 1.12 - 0.12 * lit); });
      const out = C.deg >= MOVEMENT.charge.gather ? k : 0; h.ticks.visible = out > 0; if (out) { h.ticks.material.opacity = 0.2 + 0.5 * k; for (let i = 0; i < TICKS; i++) { const a = i / TICKS * Math.PI * 2, run = calm ? 0.6 : (clock * 0.9 + (i % 3) / 3) % 1, d = h.r + 0.25 + run * (h.field - h.r - 0.4); O.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); O.rotation.set(0, -a, 0); O.scale.set((1 - run * 0.7) * (0.6 + k), 1, 1); O.updateMatrix(); h.ticks.setMatrixAt(i, O.matrix); } h.ticks.instanceMatrix.needsUpdate = true; } }
  }

  // ── somebody has called ──
  function drawPlants(fight, { seen }) {
    for (const [u, p] of plants) if (!(u.planted > 0) || !u.alive || !fight.units.includes(u)) { end(p.g); plants.delete(u); }
    for (const u of fight.units) { if (!u.def.cls || !(u.planted > 0) || !u.alive) continue; let p = plants.get(u);
      if (!p) { const g = add(new THREE.Group()), c = tone(u), base = new THREE.Group(); g.add(base); for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 2; for (const s of [0, 1]) { const m = mesh(base, new THREE.PlaneGeometry(0.42, 0.07).rotateX(-Math.PI / 2).translate(-0.2, 0, 0), glow(c, 0.9, { blending:THREE.NormalBlending }), [Math.cos(a) * 1.05, 0.1, Math.sin(a) * 1.05]); m.rotation.y = -(Math.round(a / (Math.PI / 2) - 0.5) + s) * Math.PI / 2; } }
        plants.set(u, p = { g, base, c, lines:Array.from({ length:6 }, () => { const m = mesh(g, new THREE.BoxGeometry(1, 0.012, 0.03), glow(c, 0.5)); m.visible = false; return m; }) }); }
      const s = seen(u) || u; p.base.position.set(s.x, 0, s.z); p.base.rotation.y = -u.dir; const L = fight.units.filter(v => v.alive && v.taunted && v.taunted.on === u);
      p.lines.forEach((m, i) => { const v = L[i]; m.visible = !!v; if (!v) return; const q = seen(v) || v, dx = q.x - s.x, dz = q.z - s.z, d = Math.hypot(dx, dz); m.position.set(s.x + dx / 2, 0.12, s.z + dz / 2); m.rotation.y = -Math.atan2(dz, dx); m.scale.x = Math.max(0.1, d - v.r - 0.5); m.material.opacity = 0.2 + 0.4 * clamp(v.taunted.t / 2); }); }
  }

  // ── what is on its way ──
  const MAKE = {
    furnace(f) {
      const g = new THREE.Group(), n = 11, roll = mesh(g, new THREE.CylinderGeometry(0.42, 0.42, 1, 12, 1, true, 0, Math.PI).rotateX(Math.PI / 2), glow(pale('fire', 0.15), 0.4)), crest = mesh(g, new THREE.CylinderGeometry(0.2, 0.2, 1, 8, 1, true).rotateX(Math.PI / 2), glow(pale('fire', 0.6), 0.6), [0.1, 0.32, 0]), tongues = new THREE.InstancedMesh(new THREE.ConeGeometry(0.17, 0.62, 5).translate(0, 0.31, 0), glow(GLOW.fire, 0.75, { blending:THREE.NormalBlending }), n); tongues.frustumCulled = false; g.add(tongues);
      return { g, step({ clock, calm, back, dt }) { g.position.set(f.x - Math.cos(f.dir) * back, 0.05, f.z - Math.sin(f.dir) * back); g.rotation.y = -f.dir; roll.rotation.z = -Math.PI / 2; roll.scale.z = crest.scale.z = f.wide || 1.4; for (let i = 0; i < n; i++) { const k = i / (n - 1) - 0.5, w = calm ? 0.8 : 0.65 + 0.5 * Math.abs(Math.sin(clock * 9 + i * 2.1)); O.position.set(-0.12 - (i % 2) * 0.16, 0.12, k * (f.wide || 1.4)); O.rotation.set(0, 0, 0.45); O.scale.set(1, w * (1.15 - Math.abs(k)), 1); O.updateMatrix(); tongues.setMatrixAt(i, O.matrix); } tongues.instanceMatrix.needsUpdate = true; if (dt && !calm && Math.random() < dt * 30) bit(f.x, 0.3, f.z + (Math.random() - 0.5) * f.wide, 0, 2, 0, 0.06, 0.6, GLOW.fire, -0.5); } };
    },
    stones(f) {
      const g = new THREE.Group(), L = f.slabs.map(s => { const k = s.r * (s.last ? 1.15 : 1), h = 0.95 * k + (s.last ? 0.5 : 0), m = mesh(g, new THREE.BoxGeometry(0.34 * k + 0.12, h, k * 1.25), new THREE.MeshStandardMaterial({ color:'#8d7852', roughness:0.95, emissive:'#4a3510', emissiveIntensity:0.35 })); const edge = mesh(m, new THREE.BoxGeometry(0.36 * k + 0.13, 0.035, k * 1.27), new THREE.MeshBasicMaterial({ color:pale('earth', 0.25), toneMapped:false })); edge.position.y = h / 2; m.visible = false; return { m, h, s }; });
      return { g, step({ late }) { for (const { m, h, s } of L) { m.visible = s.up && !s.lost; if (!m.visible) continue; const t = f.t - late - s.at, up = clamp(t / 0.12), down = clamp((t - 0.75) / 0.5); m.position.set(s.x, (h / 2 - 0.05) - h * (1 - up) - h * down, s.z); m.rotation.set(0, -f.dir, -0.3); m.rotation.order = 'YXZ'; } } };
    },
    disc(f) {
      const g = new THREE.Group(), spin = new THREE.Group(), c = pale('ice', 0.55), P = []; g.add(spin); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = i % 2 ? 0.36 : 0.62; P.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)); }
      mesh(spin, new THREE.ExtrudeGeometry(new THREE.Shape(P), { depth:0.05, bevelEnabled:false }).rotateX(Math.PI / 2), glow(c, 0.85, { blending:THREE.NormalBlending })); mesh(spin, new THREE.TorusGeometry(0.42, 0.03, 4, 24).rotateX(Math.PI / 2), glow('#ffffff', 0.9)); const trail = mesh(g, new THREE.PlaneGeometry(1.6, 0.5).rotateX(-Math.PI / 2).translate(-1, 0, 0), glow(pale('ice', 0.2), 0.22));
      return { g, step({ clock, calm, back }) { g.position.set(f.x - Math.cos(f.dir) * back, 1.02, f.z - Math.sin(f.dir) * back); g.rotation.y = -f.dir; spin.rotation.y = calm ? 0 : -clock * 16; trail.visible = f.gone > 1.6; } };
    },
    bolts(f) {
      const g = new THREE.Group(), c = pale('lightning', 0.6), N = 7, L = f.bolts.map(B => ({ B, was:[], head:mesh(g, new THREE.OctahedronGeometry(0.13, 0), glow('#ffffff', 0.95)), bars:Array.from({ length:N }, () => mesh(g, new THREE.BoxGeometry(0.035, 0.035, 1), glow(c, 0.9))) })), to = new THREE.Vector3(), from = new THREE.Vector3(), p = f.high ? 2.6 : 1.1;
      return { g, step({ dt }) { const k = clamp(f.t / f.over_), y = f.high ? 1.1 + (p - 1.1) * k : 1.1; for (const { B, was, head, bars } of L) { head.visible = !B.out; head.position.set(B.x, y, B.z); if (dt || !was.length) { was.unshift([B.x, y, B.z]); was.length = Math.min(was.length, N * 2 + 1); } bars.forEach((m, i) => { const a = was[i * 2], b = was[i * 2 + 2]; m.visible = !B.out && !!b; if (!b) return; const j = i % 2 ? 0.16 : -0.16; from.set(a[0], a[1] + (i ? j : 0), a[2]); to.set(b[0], b[1] - j, b[2]); m.position.lerpVectors(from, to, 0.5); m.lookAt(to); m.scale.z = Math.max(0.05, from.distanceTo(to)); m.material.opacity = 0.9 * (1 - i / N); }); } } };
    }
  };
  function drawFlights(fight, o) {
    const L = fight.flights || []; for (const [id, m] of air) if (!L.some(f => f.id === id)) { end(m.g); air.delete(id); }
    for (const f of L) { let m = air.get(f.id); if (!m) { m = MAKE[f.kind](f); add(m.g); air.set(f.id, m); } m.step({ ...o, back:(f.F.speed || 0) * o.late }); }
  }

  /** A ring that lies on a wall. */
  const onWall = (w, x, y, z, color, size, life = 0.5) => flash(new THREE.RingGeometry(0.72, 0.9, 28), color, life, 0.8, (m, k) => m.scale.setScalar(size * (0.3 + Math.sqrt(k))), m => { m.position.set(x + w.nx * 0.08, y, z + w.nz * 0.08); m.rotation.y = Math.atan2(w.nx, w.nz); });
  const chips = (w, x, y, z, color, n, v) => { for (let i = 0; i < n; i++) { const s = (Math.random() - 0.5) * v; bit(x + w.nx * 0.1, y, z + w.nz * 0.1, w.nx * v * (0.3 + Math.random()) + w.ex * s, 0.6 + Math.random() * 1.8, w.nz * v * (0.3 + Math.random()) + w.ez * s, 0.03 + Math.random() * 0.05, 0.5 + Math.random() * 0.3, color); } };
  const DO = {
    charge(e, u) { if (e.sk.shape === 'far') shout(u, e.sk.name, pale(u.def.el)); else note(u, 'Holds the blow', tone(u)); },
    letgo(e, u, calm) { if (e.deg > 40) note(u, `${Math.round(e.deg)}°, × ${e.force.toFixed(1)}`, '#ffffff'); flash(flatRing(0.86, 1), tone(u), 0.3, 0.85, (m, k) => m.scale.setScalar((u.r + 0.4) * (calm ? 1.3 : 1 + k * 1.6)), m => m.position.set(u.x, 0.13, u.z)); },
    chargebroken(e, u) { note(u, e.by ? 'Broken' : 'Loses it', '#ffb9a0'); burst(u.x, (u.top || 1.9) * 0.5, u.z, tone(u), 14, 3.4, 0.055); },
    taunt(e, u, calm) {
      shout(u, e.el === 'earth' ? 'The floor shakes' : 'Look here', pale(e.el)); tell(`<b>${u.def.name}</b> calls, and ${e.n === 1 ? 'one turns' : e.n + ' turn'} round. ${u.def.name} stands planted until it wears off.`);
      for (let i = 0; i < 3; i++) flash(flatRing(0.94, 1), pale(e.el, 0.3 + i * 0.2), 0.55 + i * 0.18, 0.8, (m, k) => m.scale.setScalar(calm ? e.far * (0.5 + i * 0.25) : 0.6 + e.far * k), m => m.position.set(u.x, 0.12 + i * 0.02, u.z));
      const n = e.el === 'earth' ? 16 : 30; for (let i = 0; i < n; i++) { const a = i / n * 6.283, d = 0.7 + Math.random() * 0.6, c = Math.cos(a), s = Math.sin(a); if (e.el === 'earth') bit(u.x + c * d, 0.1, u.z + s * d, c * 2.6, 2 + Math.random() * 1.6, s * 2.6, 0.1 + Math.random() * 0.06, 0.8, i % 2 ? '#a58d62' : '#d9c089', 9); else bit(u.x + c * d, 0.15, u.z + s * d, c * 1.4, 3 + Math.random() * 2.4, s * 1.4, 0.09, 0.8, i % 3 ? GLOW.fire : '#ffe0b0', 1.5); }
      if (e.el !== 'earth') flash(new THREE.CylinderGeometry(0.95, 0.7, 3.2, 14, 1, true), pale('fire', 0.2), 0.55, 0.5, (m, k) => m.scale.set(1 + k * 0.3, 1 - k * 0.5, 1 + k * 0.3), m => m.position.set(u.x, 1.5, u.z)); if (e.el === 'earth') kick(0.1);
    },
    turned(e, u) { note(u, 'Turned', '#ffe3c2'); },
    slam(e, u) { const w = e.wall, y = Math.min(1.5, (u.top || 1.8) * 0.5); note(u, 'Into the wall', '#ffd9b0'); sprite(star, e.x, y, e.z, 1 + Math.min(1, e.left) * 0.8, 0.16, 0.5); onWall(w, e.x, y, e.z, '#ffe9cf', 0.8 + e.left * 0.35); onWall(w, e.x, y, e.z, '#d8ccb4', 0.5 + e.left * 0.2, 0.35); chips(w, e.x, y, e.z, '#d8ccb4', 12 + Math.round(e.left * 6), 3); kick(0.05 + 0.04 * Math.min(2, e.left)); },
    kick(e, u) { note(u, 'Off the wall', '#c8fff2'); onWall(e.wall, e.x - e.wall.nx * (0.3 + u.r), 0.9, e.z - e.wall.nz * (0.3 + u.r), '#d9fff5', 0.5, 0.3); chips(e.wall, e.x - e.wall.nx * (0.3 + u.r), 0.9, e.z - e.wall.nz * (0.3 + u.r), '#d8ccb4', 6, 2); },
    pinned(e, u) { note(u, 'No way back', '#e6dcc8'); },
    stone(e, u) { if (e.early) note(u, 'Stone', '#ffe9a8'); sprite(streak, e.x, e.y, e.z, e.early ? 1.7 : 0.9, 0.18, 0.8, '#ffe9a8'); chips(e.wall, e.x, e.y, e.z, '#ffd88a', e.early ? 14 : 6, e.early ? 4.2 : 2.6); if (e.early) kick(0.035); },
    place(e, u) { note(u, 'Takes the front', '#d5dcff'); },
    far(e, u) { const c = pale(u.def.el, 0.3); tell(`${u.def.name}: <b>${e.sk.name}</b>. ${e.sk.says}`); flash(flatRing(0.8, 1), c, 0.35, 0.8, (m, k) => m.scale.setScalar(0.6 + k * 1.2), m => m.position.set(u.x, 0.13, u.z)); },
    slab(e, u, calm) { for (let i = 0; i < (e.last ? 18 : 8); i++) { const a = i * 2.4; bit(e.x, 0.15, e.z, Math.cos(a) * (e.last ? 3 : 1.8), 1.5 + Math.random() * 2, Math.sin(a) * (e.last ? 3 : 1.8), 0.05 + Math.random() * 0.07, 0.6, i % 2 ? '#a58d62' : '#d9c089', 9); } if (e.last) { flash(flatRing(0.88, 1), pale('earth'), 0.4, 0.8, (m, k) => m.scale.setScalar(e.r * (0.6 + k)), m => m.position.set(e.x, 0.12, e.z)); kick(0.08); } },
    bounce(e) { onWall(e.wall, e.x, 1.02, e.z, pale('ice'), 0.7); chips(e.wall, e.x, 1.02, e.z, '#e6f3ff', 10, 3); },
    cross(e, u, calm) { const y = e.high ? 2.6 : 1.1; sprite(star, e.x, y, e.z, e.n > 1 ? 2.2 : 1.1, 0.2, 0.4, '#eaf4ff'); for (const r of [0.8, -0.8]) sprite(streak, e.x, y, e.z, e.n > 1 ? 3.4 : 1.6, 0.26, r, pale('lightning')); flash(flatRing(0.9, 1), pale('lightning'), 0.35, 0.9, (m, k) => m.scale.setScalar(1.2 * (0.5 + k * 0.7)), m => m.position.set(e.x, 0.13, e.z)); burst(e.x, y, e.z, GLOW.lightning, 14, 4, 0.05); if (e.n > 1) kick(0.05); },
    spread(e) { for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const v = s * (1.5 + Math.random() * 3); bit(e.x + e.wall.nx * 0.12, 0.4 + Math.random() * 1.3, e.z + e.wall.nz * 0.12, e.wall.ex * v, Math.random(), e.wall.ez * v, 0.05, 0.45, i % 2 ? GLOW[e.el] || '#ffffff' : pale(e.el), 1); } onWall(e.wall, e.x, 1.1, e.z, pale(e.el), 0.9, 0.35); }
  };
  return {
    draw(fight, o) { drawHolds(fight, o); drawPlants(fight, o); drawFlights(fight, o); },
    react(e, calm) { const f = Object.hasOwn(DO, e.type) && DO[e.type]; if (!f) return false; f(e, e.u, calm); return true; },
    clear() { for (const L of [holds, plants, air]) { for (const m of L.values()) end(m.g); L.clear(); } }
  };
}
