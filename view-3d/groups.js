/* What version v5 of the fight looks like (core/groups.js): debuffs, chains of three, webs, and groups.
 *   const S = createSigns({ scene, inside, flash, flatRing, burst, bit, note, shout, tell });      // the tools of passage.js
 *   S.draw(fight, { clock, calm, seen });      once a frame. seen(u): where this fighter is drawn
 *   S.react(e, calm)                           true when the event was one of these
 *   S.clear()
 * DEBUFFS  one shape each, so that none needs a colour or a word to be known: tongues on the shoulders (burn), spikes round the legs (chill), a ring that fills and a fork in it (static), blocks at the ankles (weight),
 *          drops and a pool (drench), beads that run off to whoever takes them (drain), a cross struck through (rot). They are as large as the debuff is strong.
 * CHAIN    a field on the floor, closer lines nearer the skin, and three marks over the head. A mark is full once its blow has begun.
 * WEBS     a peg on the floor for every string this knight can bear, and a string to it for each one that holds. When all hold, two rings close round the body. The bar above is the life of the web.
 * GROUPS   threads of aura from friend to friend where they share it, thin and broken where they are too far apart. The leader wears three points. In a round a hoop stands under whoever is next.
 * It only draws, from the state and the events of the fight. With reduced motion nothing runs, sways or flickers.
 */
import * as THREE from 'three';
import { GROUPS } from '../core/groups.js';
import { GLOW } from './figures.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), WHITE = new THREE.Color('#ffffff'), pale = (el, k = 0.5) => '#' + new THREE.Color(GLOW[el] || '#ffffff').lerp(WHITE, k).getHexString(), TAU = Math.PI * 2;
const SILK = '#efe9ff', SEGMENTS = 10;

export function createSigns({ scene, inside = () => [], flash, flatRing, burst, bit, note, shout, tell }) {
  const signs = new Map(), webs = new Map(), fields = new Map(), flying = new Map(), ties = new Map(), crowns = new Map(), beams = new Map(), hoops = new Map(), A = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Vector3();
  const glow = (color, opacity = 0.9, o = {}) => new THREE.MeshBasicMaterial({ color, transparent:true, opacity, depthWrite:false, side:THREE.DoubleSide, toneMapped:false, ...o }), solid = color => new THREE.MeshStandardMaterial({ color, roughness:0.8, flatShading:true, emissive:color, emissiveIntensity:0.35 });
  const mesh = (g, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; }, group = () => { const g = new THREE.Group(); scene.add(g); return g; };
  const end = g => { scene.remove(g); g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); };
  /** Lay a bar from a to b. */
  const lay = (m, a, b, w) => { const d = a.distanceTo(b); m.visible = d > 0.01; if (!m.visible) return; m.position.lerpVectors(a, b, 0.5); m.lookAt(b); m.scale.set(w, w, d); };
  const bar = (g, color, opacity) => mesh(g, new THREE.BoxGeometry(1, 1, 1), glow(color, opacity));
  /** Everything one map holds is drawn for a list, made when it is new and dropped when it has gone. */
  const keep = (map, list, make, step) => { for (const [k, v] of map) if (!list.has(k)) { end(v.g); map.delete(k); } for (const [k, what] of list) { let v = map.get(k); if (!v) map.set(k, v = make(k, what)); step(v, k, what); } };
  const middle = u => u.def.cls ? 1.1 : (u.def.fly || 0) + ((u.top || 2) - (u.def.fly || 0)) * 0.5, at = (u, seen, out, y = middle(u)) => { const s = seen(u) || u; return out.set(s.x, (s.y || 0) + y, s.z); };

  // ── one sign for each debuff ──
  const SIGN = {
    burn() { const g = new THREE.Group(), L = [0, 1, 2, 3, 4].map(i => { const a = i / 5 * TAU; return [mesh(g, new THREE.ConeGeometry(0.13, 0.62, 5).translate(0, 0.31, 0), glow(i % 2 ? '#ffb13a' : GLOW.fire, 0.95), Math.cos(a) * 0.34, 1.35, Math.sin(a) * 0.34), i]; }); return { g, step(k, t, calm) { for (const [m, i] of L) m.scale.set(0.7 + k * 0.6, (0.6 + k) * (calm ? 1 : 0.8 + 0.3 * Math.sin(t * 11 + i * 2)), 0.7 + k * 0.6); } }; },
    chill() { const g = new THREE.Group(); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, h = 0.5 + (i % 3) * 0.2, m = mesh(g, new THREE.ConeGeometry(0.085, h, 4).translate(0, h / 2, 0), solid('#cfe6ff'), Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42); m.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); } return { g, step(k) { g.scale.set(1, 0.5 + k * 1.1, 1); } }; },
    static() { const g = new THREE.Group(), n = 40, track = mesh(g, new THREE.TorusGeometry(0.62, 0.012, 4, n).rotateX(Math.PI / 2), glow('#ffffff', 0.45), 0, 1.15), full = mesh(g, new THREE.TorusGeometry(0.62, 0.05, 4, n).rotateX(Math.PI / 2), glow(pale('lightning', 0.3), 1), 0, 1.15), whole = full.geometry.index.count, forks = [0, 1, 2].map(i => { const f = new THREE.Group(); g.add(f); f.rotation.y = i / 3 * TAU; [[0.62, 1.55, 0.5, 1.33], [0.5, 1.33, 0.68, 1.27], [0.68, 1.27, 0.56, 1.02]].forEach(([x, y, X, Y]) => lay(bar(f, '#ffffff', 1), P.set(x, y, 0), Q.set(X, Y, 0), 0.035)); return f; });
      return { g, step(k, t, calm) { full.geometry.setDrawRange(0, Math.floor(whole * k / 6) * 6); forks.forEach((f, i) => f.visible = calm ? k > (i + 1) / 4 : k > i / 4 && Math.sin(t * 17 + i * 2.4) > -0.3); track.visible = true; } }; },
    weight() { const g = new THREE.Group(), L = [0, 1, 2, 3].map(i => { const a = (i + 0.5) / 4 * TAU, m = mesh(g, new THREE.BoxGeometry(0.3, 0.26, 0.3), solid('#94805c'), Math.cos(a) * 0.52, 0.13, Math.sin(a) * 0.52); m.rotation.y = -a; const c = bar(g, '#d9c79a', 0.95); lay(c, P.set(Math.cos(a) * 0.45, 0.2, Math.sin(a) * 0.45), Q.set(Math.cos(a) * 0.12, 0.72, Math.sin(a) * 0.12), 0.04); return m; }); return { g, step(k) { for (const m of L) m.scale.setScalar(0.65 + k * 0.75); } }; },
    drench() { const g = new THREE.Group(), pool = mesh(g, new THREE.RingGeometry(0.42, 0.72, 28).rotateX(-Math.PI / 2), glow(pale('water', 0.25), 0.75), 0, 0.09), L = Array.from({ length:10 }, (_, i) => mesh(g, new THREE.OctahedronGeometry(0.06).scale(1, 1.9, 1), glow(pale('water', 0.4), 0.95), Math.cos(i * 2.4) * (0.3 + (i % 3) * 0.08), 0, Math.sin(i * 2.4) * (0.3 + (i % 3) * 0.08))); return { g, step(k, t, calm) { pool.scale.setScalar(0.7 + k * 0.6); L.forEach((m, i) => { const q = calm ? (i * 0.37) % 1 : (t * 0.9 + i * 0.37) % 1; m.position.y = 1.75 * (1 - q * q) + 0.1; m.visible = i < 4 + k * 7; }); } }; },
    drain() { const g = new THREE.Group(), L = Array.from({ length:9 }, () => mesh(g, new THREE.OctahedronGeometry(0.075), glow(pale('void', 0.35), 0.95))), line = bar(g, GLOW.void, 0.55); return { g, loose:true, step(k, t, calm, u, q, seen) { at(u, seen, A, 1.25); at(q.by, seen, B); lay(line, A, B, 0.02 + 0.03 * k); L.forEach((m, i) => { const p = calm ? i / L.length : (t * 0.8 + i / L.length) % 1; m.position.lerpVectors(A, B, p); m.position.y += Math.sin(p * Math.PI) * 0.12; m.scale.setScalar((0.6 + k) * (1 - p * 0.4)); }); } }; },
    rot() { const g = new THREE.Group(), face = new THREE.Group(), c = '#9fd86a'; g.add(face); mesh(face, new THREE.BoxGeometry(0.12, 0.42, 0.05), glow(c, 0.95)); mesh(face, new THREE.BoxGeometry(0.42, 0.12, 0.05), glow(c, 0.95)); const cut = mesh(face, new THREE.BoxGeometry(0.72, 0.075, 0.07), glow('#2a0d18', 1), 0, 0, 0.03), rim = mesh(face, new THREE.BoxGeometry(0.76, 0.03, 0.08), glow('#ff7a8c', 1), 0, 0, 0.04); cut.rotation.z = rim.rotation.z = 0.78; return { g, step(k, t, calm, u, q, seen, eye) { face.position.y = 2.72; if (eye) face.quaternion.copy(eye.quaternion); face.scale.setScalar(0.8 + k * 0.5); } }; }
  };
  function drawIlls(fight, { clock, calm, seen, eye }) {
    const list = new Map(); for (const u of fight.units) if (u.alive && u.ills) for (const q of u.ills) list.set(key(u, q.kind), { u, q });
    keep(signs, list, (k, { q }) => { const s = SIGN[q.kind](); scene.add(s.g); return s; }, (s, k, { u, q }) => { if (!s.loose) { const p = seen(u) || u; s.g.position.set(p.x, p.y || 0, p.z); } s.step(q.k, clock, calm, u, q, seen, eye); });
  }
  const names = new WeakMap(); let next = 0; const key = (u, k) => { let n = names.get(u); if (n === undefined) names.set(u, n = ++next); return n + k; };

  // ── webs, and strings on their way ──
  function drawWebs(fight, { clock, calm, seen, eye }) {
    const list = new Map(); for (const u of fight.units) if (u.alive && u.web) list.set(u, u.web);
    keep(webs, list, (u, w) => { const g = group(), slots = Array.from({ length:w.most }, () => ({ peg:mesh(g, new THREE.TorusGeometry(0.085, 0.022, 4, 10).rotateX(Math.PI / 2), glow(SILK, 0.85)), full:mesh(g, new THREE.CylinderGeometry(0.1, 0.13, 0.09, 7), glow('#ffffff', 1)), line:bar(g, SILK, 0.95) })), rings = [0.62, 1.25].map(h => mesh(g, new THREE.TorusGeometry(0.5, 0.028, 4, 8).rotateX(Math.PI / 2), glow(SILK, 0.95), 0, h)), life = new THREE.Group(); g.add(life); mesh(life, new THREE.PlaneGeometry(1.16, 0.2), glow('#0d0a14', 0.85)); const left = mesh(life, new THREE.PlaneGeometry(1.08, 0.12).translate(0.54, 0, 0), glow(SILK, 1), -0.54, 0, 0.01); const cuts = Array.from({ length:w.most - 1 }, (_, i) => mesh(life, new THREE.PlaneGeometry(0.02, 0.2), glow('#0d0a14', 1), -0.54 + 1.08 * (i + 1) / w.most, 0, 0.02)); return { g, slots, rings, life, left, cuts }; },
      (v, u, w) => { const s = seen(u) || u, turn = w.most === 4 ? Math.PI / 4 : 0; v.slots.forEach((q, i) => { const a = turn + i / w.most * TAU, r = w.most > 6 ? 1.25 : 1.4, on = i < w.n; P.set(s.x + Math.cos(a) * r, 0.1, s.z + Math.sin(a) * r); q.peg.position.copy(P); q.peg.visible = !on; q.full.position.copy(P); q.full.visible = on; if (on) lay(q.line, P, Q.set(s.x + Math.cos(a) * 0.22, 0.75 + (i % 3) * 0.35, s.z + Math.sin(a) * 0.22), 0.04); else q.line.visible = false; });
        v.rings.forEach((m, i) => { m.visible = w.held; m.position.set(s.x, [0.62, 1.25][i], s.z); m.rotation.y = i * 0.4; }); v.life.position.set(s.x, 2.9, s.z); if (eye) v.life.quaternion.copy(eye.quaternion); v.left.scale.x = Math.max(0.001, clamp(w.life / Math.max(1, w.held ? w.full : w.full / w.n * w.most))); });
  }
  function drawStrings(fight, { late = 0 }) {
    const list = new Map(); for (const s of fight.strings || []) if (s.t >= 0) list.set(s.id, s);
    keep(flying, list, () => { const g = group(); return { g, line:bar(g, SILK, 0.9), head:mesh(g, new THREE.OctahedronGeometry(0.13), glow('#ffffff', 1)) }; }, (v, id, s) => { const back = Math.min(s.gone, late * GROUPS.webs.volley.speed), x = s.x - Math.cos(s.dir) * back, z = s.z - Math.sin(s.dir) * back; v.head.position.set(x, s.y, z); lay(v.line, P.set(s.from[0], s.y + 0.2, s.from[1]), Q.set(x, s.y, z), 0.03); });
  }

  // ── a chain of three ──
  function drawChains(fight, { clock, calm, seen, eye }) {
    const list = new Map(); for (const u of fight.units) if (u.alive && u.chain) list.set(u, u.chain);
    keep(fields, list, u => { const el = GROUPS.ills[GROUPS.chains[u.def.id].ill].el, c = pale(el, 0.3), g = group(), floor = new THREE.Group(), R = u.bands.close, lines = [0, 0.18, 0.4, 0.7, 1].map((k, i) => mesh(floor, new THREE.RingGeometry(u.r + (R - u.r) * k, u.r + (R - u.r) * k + (i === 4 ? 0.07 : 0.045), 48).rotateX(-Math.PI / 2), glow(c, [1, 0.85, 0.6, 0.4, 0.8][i], { clippingPlanes:inside() }))); g.add(floor); const wash = mesh(floor, new THREE.RingGeometry(u.r, u.r + (R - u.r) * 0.5, 40).rotateX(-Math.PI / 2), glow(c, 0.22, { clippingPlanes:inside() })); const row = new THREE.Group(); g.add(row); const pips = [0, 1, 2].map(i => ({ rim:mesh(row, new THREE.RingGeometry(0.105, 0.15, 4), glow('#ffffff', 1), (i - 1) * 0.42), core:mesh(row, new THREE.CircleGeometry(0.115, 4), glow(c, 1), (i - 1) * 0.42) })); return { g, floor, lines, wash, row, pips }; },
      (v, u, q) => { const s = seen(u) || u; v.floor.position.set(s.x, 0.075, s.z); v.floor.scale.setScalar(Math.max(0.05, 0.35 + 0.65 * q.open)); at(u, seen, v.row.position, (u.top || 2) + (u.band && u.band.lead === u ? 1.5 : 0.95)); if (eye) v.row.quaternion.copy(eye.quaternion); v.pips.forEach((p, i) => { p.core.visible = q.i >= i; p.rim.scale.setScalar(q.i === i && !calm ? 1.25 + 0.2 * Math.sin(clock * 12) : 1); }); });
  }

  // ── a group ──
  /** A hanging thread of so many bars from A to B. */
  const thread = (g, color, n = SEGMENTS) => Array.from({ length:n }, () => bar(g, color, 0.85)), hang = (L, sag, w, opacity, gap, t = 0) => { for (let i = 0; i < L.length; i++) { const put = (k, out) => { out.lerpVectors(A, B, k); out.y += -Math.sin(k * Math.PI) * sag + (t ? Math.sin(k * 9 - t) * 0.05 : 0); }; if (gap && i % 2) { L[i].visible = false; continue; } put(i / L.length, P); put((i + 1) / L.length, Q); lay(L[i], P, Q, w); L[i].material.opacity = opacity; } };
  function drawBands(fight, { clock, calm, seen, eye }) {
    const pairs = new Map(), heads = new Map(), turns = new Map(), looks = new Map();
    for (const G of fight.bands || []) { const L = G.units.filter(u => u.alive); if (L.length < 2 || !G.lead.alive) continue; heads.set(G.lead, G); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (i === 0 || j === i + 1) pairs.set(key(L[i], '-') + key(L[j], ''), { a:L[i], b:L[j] }); const R = G.round, u = R && R.order[R.i]; if (u && u.alive) turns.set(u, R); }
    for (const u of fight.units) if (u.alive) { if (u.latch) looks.set(key(u, 'latch'), { u, v:u.latch.on, latch:true }); if (u.gaze) looks.set(key(u, 'gaze'), { u, v:u.gaze }); }
    keep(ties, pairs, (k, { a, b }) => { const g = group(), one = pale(a.def.els[0], 0.35), two = pale(b.def.els[1], 0.35); return { g, L:[thread(g, one), thread(g, two)] }; }, (v, k, { a, b }) => { at(a, seen, A); at(b, seen, B); const d = Math.hypot(a.x - b.x, a.z - b.z), near = d < GROUPS.bands.near, t = calm ? 0 : clock * 5; hang(v.L[0], 0.25, near ? 0.065 : 0.022, near ? 0.95 : 0.6, !near, near ? t : 0); A.y += 0.22; B.y += 0.12; hang(v.L[1], -0.2, near ? 0.05 : 0.018, near ? 0.9 : 0.5, !near, near ? -t : 0); });
    keep(crowns, heads, u => { const g = group(), c = pale(u.def.els[1], 0.4); mesh(g, new THREE.BoxGeometry(0.62, 0.07, 0.05), glow(c, 1)); for (const i of [-1, 0, 1]) mesh(g, new THREE.ConeGeometry(0.1, i ? 0.24 : 0.36, 4).translate(0, i ? 0.14 : 0.2, 0), glow(c, 1), i * 0.23); return { g }; }, (v, u) => { at(u, seen, v.g.position, (u.top || 2) + 0.75); if (eye) v.g.quaternion.copy(eye.quaternion); });
    keep(hoops, turns, u => { const g = group(); mesh(g, new THREE.RingGeometry(u.r + 0.35, u.r + 0.5, 6).rotateX(-Math.PI / 2), glow('#ffffff', 0.95, { clippingPlanes:inside() })); return { g }; }, (v, u) => { at(u, seen, v.g.position, 0); v.g.position.y = 0.12; });
    keep(beams, looks, (k, { latch }) => { const g = group(); return { g, L:thread(g, latch ? '#b7e07a' : pale('void', 0.45), 8) }; }, (v, k, { u, v:w, latch }) => { at(u, seen, A); at(w, seen, B, 1.2); hang(v.L, latch ? 0 : 0, latch ? 0.12 : 0.05, 0.95, false, calm ? 0 : -clock * 7); });
  }

  const ills = GROUPS.ills, told = new Set(), DO = {
    ill() {}, cured() {},                                               // the sign on the body says it
    stunned(e, u) { note(u, 'Stunned', '#fff3b0'); burst(u.x, 1.9, u.z, '#fff3b0', 10, 2.4, 0.05); },
    chain(e, u, calm) { note(u, e.name, pale(ills[e.ill].el, 0.4)); if (!told.has(u.def.id)) { told.add(u.def.id); tell(`${u.def.name} lets its aura rise. <b>Three blows come, with three limbs.</b> Then it stands open.`); } flash(flatRing(0.88, 1), pale(ills[e.ill].el, 0.3), 0.6, 0.8, (m, k) => m.scale.setScalar(calm ? u.bands.close : u.r + (u.bands.close - u.r) * k), m => m.position.set(u.x, 0.12, u.z)); },
    link() {}, chainend(e, u) { note(u, 'Open', '#d9ffe0'); }, chainbroken(e, u) { note(u, 'Chain broken', '#d9ffe0'); burst(u.x, middle(u), u.z, '#ffffff', 14, 3.4, 0.06); },
    volley() {}, string() {},
    webbed(e, u) { shout(u, 'Hangs in the web', SILK); tell(`<b>${u.def.name}</b> hangs in ${e.most} strings. Friends can cut the web, and it dries by itself.`); burst(u.x, 1.1, u.z, SILK, 16, 2.4, 0.05); },
    cutweb(e, u) { note(u, 'Cut', '#ffffff'); burst(u.x, 1.1, u.z, SILK, 14, 3, 0.05); },
    freed(e, u) { if (e.held) { note(u, 'Free', '#c8fff2'); burst(u.x, 1.1, u.z, SILK, 24, 3.6, 0.06); if (e.by) tell(`<b>${e.by.def.name}</b> cuts ${u.def.name} free.`); } },
    latch(e, u) { shout(u, 'Latched', '#b7e07a'); tell(`${e.by.def.name} holds <b>${u.def.name}</b>. Fire on it, or a hard blow, and it lets go.`); }, unlatched(e, u) { note(u, 'Lets go', '#d9ffe0'); },
    band(e, u) { shout(u, e.band.g.name, pale(u.def.els[0], 0.5)); tell(`<b>${e.band.g.name}.</b> ${e.band.g.says}`); },
    round() {}, roundbroken(e, u) { note(u, 'Out of rhythm', '#d9ffe0'); }, meet(e, u) { note(u, 'Jaws meet', '#d9ffe0'); burst((u.x + e.with.x) / 2, 0.8, (u.z + e.with.z) / 2, '#ffffff', 14, 3, 0.06); },
    scatter(e, u) { shout(u, 'They scatter', '#d9ffe0'); tell(`${u.def.name} led them. <b>Without it they fall apart.</b>`); for (const v of e.band.units) if (v.alive) burst(v.x, middle(v), v.z, pale(v.def.els[0], 0.4), 12, 3, 0.05); }
  };
  return {
    draw(fight, o) { drawIlls(fight, o); drawWebs(fight, o); drawStrings(fight, o); drawChains(fight, o); drawBands(fight, o); },
    react(e, calm) { const f = Object.hasOwn(DO, e.type) && DO[e.type]; if (!f) return false; f(e, e.u, calm); return true; },
    clear() { for (const L of [signs, webs, fields, flying, ties, crowns, beams, hoops]) { for (const v of L.values()) end(v.g); L.clear(); } told.clear(); }
  };
}
