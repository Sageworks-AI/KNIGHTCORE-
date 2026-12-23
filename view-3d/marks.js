/* What fights leave on the room: one picture for each kind of mark, laid on the floor or hung on the wall.
 *   const marks = createMarks({ scene, walls, inside, bit });  marks.draw(fight, dt);
 * walls() gives the walls standing now, in the order of the room's own, inside() the planes that marks stop at, bit() throws one spark.
 * With metrics a mark has wear, the force that has landed on that spot. At the stages in METRICS.wear the same picture is chipped, cracked, then broken: the damage is painted into
 * the texture, so it costs nothing to draw, and loose stones lie on the worst of them, all in one mesh.
 */
import * as THREE from 'three';
import { mkRng } from '../core/rng.js';
import { makeTexture } from './blocks.js';

export function createMarks({ scene, walls, inside, bit }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, WARM = new THREE.Color(2.1, 1.05, 0.6), markFx = new Map(), markTex = {}, markGeo = new THREE.PlaneGeometry(1, 1);
  const r = mkRng(41), blot = (g, s, n, rad, col, wob = 0.3) => { for (let k = 0; k < n; k++) { g.fillStyle = col(k / n); g.beginPath(); for (let i = 0; i <= 26; i++) { const a = i / 26 * 6.283, q = rad * s * (1 - k / n * 0.75) * (1 - wob / 2 + r() * wob); g.lineTo(s / 2 + Math.cos(a) * q, s / 2 + Math.sin(a) * q); } g.fill(); } };
  const crawl = (g, s, n, col, w, len, bend) => { g.lineCap = 'round'; for (let i = 0; i < n; i++) { let a = i / n * 6.283 + r() * 0.5, x = s / 2, y = s / 2, q = w; g.strokeStyle = col; for (let k = 0; k < len; k++) { g.lineWidth = Math.max(0.6, q); g.beginPath(); g.moveTo(x, y); a += (r() - 0.5) * bend; x += Math.cos(a) * s / len * 0.46; y += Math.sin(a) * s / len * 0.46; g.lineTo(x, y); g.stroke(); q *= 0.82; if (r() < 0.35) { g.lineWidth = q * 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a + 0.9) * s * 0.07, y + Math.sin(a + 0.9) * s * 0.07); g.stroke(); } } } };
  const make = (k, f) => { markTex[k] = [makeTexture((g, s) => { g.clearRect(0, 0, s, s); f(g, s); }, 256)]; };
  make('fire', (g, s) => { blot(g, s, 9, 0.48, k => `rgba(${20 - k * 12},${12 - k * 8},${9 - k * 7},${0.2 + k * 0.24})`, 0.42); for (let i = 0; i < 60; i++) { const a = r() * 6.283, q = s * (0.2 + r() * 0.27); g.fillStyle = `rgba(${200 + r() * 55},${70 + r() * 60},20,${0.3 + r() * 0.5})`; g.fillRect(s / 2 + Math.cos(a) * q, s / 2 + Math.sin(a) * q, 1.5 + r() * 3, 1.5 + r() * 2); } crawl(g, s, 7, 'rgba(255,120,30,.35)', 2, 7, 1.2); });
  make('ice', (g, s) => { blot(g, s, 5, 0.46, k => `rgba(214,230,255,${0.13 + k * 0.1})`, 0.35); crawl(g, s, 11, 'rgba(240,248,255,.85)', 3, 6, 0.35); });
  make('earth', (g, s) => { blot(g, s, 3, 0.24, k => `rgba(30,22,14,${0.2 + k * 0.2})`, 0.6); crawl(g, s, 9, 'rgba(18,12,8,.95)', 7, 8, 0.9); });
  make('lightning', (g, s) => { crawl(g, s, 10, 'rgba(12,14,26,.85)', 5, 9, 1.5); crawl(g, s, 7, 'rgba(150,215,255,.6)', 1.6, 9, 1.5); });
  make('wind', (g, s) => { for (let i = 0; i < 26; i++) { const y = s * (0.18 + r() * 0.64), x = s * r() * 0.4, w = s * (0.25 + r() * 0.45); g.strokeStyle = `rgba(226,240,234,${0.2 + r() * 0.5})`; g.lineWidth = 0.8 + r() * 2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 6, x + w, y + 3); g.stroke(); } });
  make('void', (g, s) => { blot(g, s, 8, 0.47, k => `rgba(${36 - k * 30},${10 - k * 8},${58 - k * 44},${0.14 + k * 0.16})`, 0.18); crawl(g, s, 6, 'rgba(180,90,255,.45)', 2, 8, 0.7); });
  make('water', (g, s) => { blot(g, s, 5, 0.48, k => `rgba(60,110,150,${0.13 + k * 0.05})`, 0.25); for (let i = 0; i < 9; i++) { g.strokeStyle = 'rgba(210,235,255,.35)'; g.lineWidth = 1.5; g.beginPath(); g.arc(s * (0.3 + r() * 0.4), s * (0.3 + r() * 0.4), 6 + r() * 26, r() * 6, r() * 6 + 1.6); g.stroke(); } });
  make('nature', (g, s) => { crawl(g, s, 9, 'rgba(52,70,30,.95)', 8, 9, 1.1); crawl(g, s, 7, 'rgba(110,160,60,.8)', 3, 9, 1.3); });
  make('slash', (g, s) => { for (const [h, c] of [[9, 'rgba(20,12,8,.85)'], [3, 'rgba(255,236,214,.7)']]) { g.fillStyle = c; g.beginPath(); g.moveTo(4, s / 2); g.quadraticCurveTo(s / 2, s / 2 - h * 1.6, s - 4, s / 2); g.quadraticCurveTo(s / 2, s / 2 + h * 0.4, 4, s / 2); g.fill(); } });

  // what limbs leave, along +x, the way the blow went
  const rip = (g, s, y, w, x0, x1, bow = 0) => { for (const [k, c] of [[1.7, 'rgba(226,214,196,.35)'], [1, 'rgba(14,9,8,.92)'], [0.35, 'rgba(0,0,0,.9)']]) { g.fillStyle = c; g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo((x0 + x1) / 2, y - w * k + bow, x1, y + bow * 0.4); g.quadraticCurveTo((x0 + x1) / 2, y + w * k + bow, x0, y); g.fill(); } };
  make('claw', (g, s) => { for (let i = 0; i < 4; i++) rip(g, s, s * (0.29 + i * 0.14), s * (0.024 + r() * 0.012), s * (0.08 + r() * 0.12), s * (0.8 + r() * 0.15), s * (i - 1.5) * 0.03); });
  make('gouge', (g, s) => { rip(g, s, s * 0.5, s * 0.1, s * 0.03, s * 0.97, s * 0.03); for (let i = 0; i < 26; i++) { const x = s * (0.1 + r() * 0.8), side = r() < 0.5 ? -1 : 1; g.fillStyle = `rgba(${170 + r() * 50},${160 + r() * 40},${145 + r() * 30},.6)`; g.fillRect(x, s * (0.5 + side * (0.09 + r() * 0.08)), 2 + r() * 7, 2 + r() * 5); } });
  make('dent', (g, s) => { blot(g, s, 6, 0.34, k => `rgba(12,9,8,${0.16 + k * 0.16})`, 0.22); g.strokeStyle = 'rgba(232,220,200,.45)'; g.lineWidth = 4; g.beginPath(); g.arc(s / 2, s / 2, s * 0.33, 0.5, 3.2); g.stroke(); crawl(g, s, 7, 'rgba(12,8,7,.9)', 5, 7, 0.7); });
  // what two marks become
  make('steam', (g, s) => { for (let i = 0; i < 22; i++) { const x = s * (0.2 + r() * 0.6), y = s * (0.2 + r() * 0.6), q = s * (0.08 + r() * 0.12), G = g.createRadialGradient(x, y, 0, x, y, q); G.addColorStop(0, 'rgba(238,244,250,.4)'); G.addColorStop(1, 'rgba(238,244,250,0)'); g.fillStyle = G; g.fillRect(x - q, y - q, q * 2, q * 2); } });
  make('live', (g, s) => { blot(g, s, 5, 0.48, k => `rgba(40,96,150,${0.16 + k * 0.06})`, 0.25); crawl(g, s, 9, 'rgba(90,190,255,.9)', 4, 10, 2); crawl(g, s, 7, 'rgba(240,252,255,1)', 2, 10, 2.2); });
  make('blaze', (g, s) => { blot(g, s, 9, 0.48, k => `rgba(${40 + k * 215},${14 + k * 130},${6 + k * 20},${0.2 + k * 0.3})`, 0.5); crawl(g, s, 10, 'rgba(255,214,90,.8)', 4, 6, 1.1); });
  make('sheet', (g, s) => { blot(g, s, 5, 0.48, k => `rgba(${14 + k * 6},${26 + k * 10},${46 + k * 18},${0.34 + k * 0.12})`, 0.3); for (let i = 0; i < 11; i++) { const x = s * (0.2 + r() * 0.5), y = s * (0.2 + r() * 0.6), l = s * (0.08 + r() * 0.2); g.strokeStyle = `rgba(196,226,255,${0.25 + r() * 0.5})`; g.lineWidth = 1 + r() * 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - l * 0.35); g.stroke(); } });
  make('mud', (g, s) => { blot(g, s, 7, 0.48, k => `rgba(${74 - k * 30},${52 - k * 22},${30 - k * 14},${0.3 + k * 0.2})`, 0.4); for (let i = 0; i < 12; i++) { g.strokeStyle = 'rgba(150,120,84,.5)'; g.lineWidth = 2; g.beginPath(); g.arc(s * (0.25 + r() * 0.5), s * (0.25 + r() * 0.5), 4 + r() * 14, r() * 6, r() * 6 + 2.4); g.stroke(); } });

  /** The same picture after more blows. Painted when it is first needed, once for each kind and stage. */
  const worn = (kind, n) => { const L = markTex[kind] || markTex.earth; return L[n] ||= makeTexture((g, s) => { g.clearRect(0, 0, s, s); const chip = (x, y, q) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + r() * 0.5, d = q * (0.6 + r() * 0.6); g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); g.fillStyle = 'rgba(10,7,7,.8)'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = 'rgba(226,214,196,.5)'; g.stroke(); };
    if (n > 1) crawl(g, s, 5 + n * 2, 'rgba(8,5,5,.95)', 3 + n * 1.6, 8, 1); g.drawImage(L[0].image, 0, 0); if (n > 2) { blot(g, s, 5, 0.27, k => `rgba(6,4,4,${0.25 + k * 0.2})`, 0.7); crawl(g, s, 11, 'rgba(0,0,0,.95)', 9, 7, 0.8); }
    for (let i = 0; i < n * 5; i++) { const a = r() * 6.283, d = s * (0.12 + r() * 0.3); chip(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, s * (0.012 + n * 0.008) * (0.7 + r())); } }, 256); };
  const stageOf = (fight, m) => fight.M && m.wear ? fight.M.wear.stages.filter(q => m.wear >= q).length : 0;
  const loose = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color:0x6d655e, roughness:1, flatShading:true }), 360), stone = new THREE.Object3D(); loose.count = 0; loose.frustumCulled = false; loose.castShadow = false; scene.add(loose); let heap = '';
  /** Loose stones under whatever is cracked or broken. Laid again only when that changes. */
  function rubble(fight) {
    const L = fight.M ? fight.marks.filter(m => stageOf(fight, m) > 1).slice(-60) : [], now = L.map(m => m.id * 4 + stageOf(fight, m)).join(); if (now === heap) return; heap = now; let n = 0; const planes = inside();
    for (const m of L) { const q = mkRng(m.id * 31 + 7), st = stageOf(fight, m); for (let i = 0; i < (st > 2 ? 6 : 3) && n < 360; i++) { const a = q() * 6.283, d = m.size * (0.25 + q() * 0.7), w = m.wall, x = w ? m.x + w.ex * (q() - 0.5) * m.size * 1.4 + w.nx * (0.25 + q() * 0.4) : m.x + Math.cos(a) * d, z = w ? m.z + w.ez * (q() - 0.5) * m.size * 1.4 + w.nz * (0.25 + q() * 0.4) : m.z + Math.sin(a) * d, k = 0.03 + q() * 0.045 * (st > 2 ? 1.5 : 1); if (planes.some(p => p.normal.x * x + p.normal.z * z + p.constant < 0.15)) continue; stone.position.set(x, 0.07 + k * 0.4, z); stone.rotation.set(q() * 6, q() * 6, 0); stone.scale.set(k, k * 0.7, k * 0.9); stone.updateMatrix(); loose.setMatrixAt(n++, stone.matrix); } }
    loose.count = n; loose.instanceMatrix.needsUpdate = true;
  }
  let planes = null, planesOf = null;                                        // one set for every mark, not one each
  const edges = () => { const now = inside(); if (planesOf !== now) { planesOf = now; planes = now.map(q => { const c = q.clone(); c.constant += 0.4; return c; }); } return planes; };

  function draw(fight, dt) {
    const now = new Set(fight.marks.map(m => m.id)); for (const [id, m] of markFx) if (!now.has(id)) { m.end(); markFx.delete(id); } rubble(fight);
    for (const m of fight.marks) {
      let f = markFx.get(m.id); const size = m.size * (m.kind === 'slash' ? 1.5 : 2.3), stage = stageOf(fight, m);
      if (!f) { const mat = new THREE.MeshStandardMaterial({ map:worn(m.kind, stage), transparent:true, depthWrite:false, roughness:1, polygonOffset:true, polygonOffsetFactor:-2, clippingPlanes:edges(), side:THREE.DoubleSide }), o = new THREE.Mesh(markGeo, mat); o.receiveShadow = true; o.renderOrder = 0;
        if (m.wall) { const w = walls()[fight.walls.indexOf(m.wall)]; if (!w) { mat.dispose(); continue; } o.position.set((m.x - w.s.a.x) * w.s.ex + (m.z - w.s.a.z) * w.s.ez, m.y, 0.1 + (m.id % 9) * 0.002); o.rotation.z = m.turn; w.g.add(o); f = { o, mat, end() { w.g.remove(o); mat.dispose(); } }; }
        else { o.rotation.set(-Math.PI / 2, 0, -m.turn); o.position.set(m.x, 0.07 + (m.id % 9) * 0.0012, m.z); scene.add(o); f = { o, mat, end() { scene.remove(o); mat.dispose(); } }; } f.kind = m.kind; f.stage = stage; f.since = 0; markFx.set(m.id, f); }
      if (f.kind !== m.kind || f.stage !== stage) { if (f.kind !== m.kind) f.since = 0; f.kind = m.kind; f.stage = stage; f.mat.map = worn(m.kind, stage); }      // two marks have met, or the same spot was struck again
      f.since += dt; f.o.scale.setScalar(size * Math.min(1, 0.55 + f.since * 4)); f.mat.opacity = Math.min(1, (m.life - m.t) / (m.life * 0.35)) * 0.95; f.mat.roughness = m.kind === 'sheet' ? 0.12 : m.kind === 'live' || m.kind === 'mud' ? 0.4 : 1;
      const heat = m.kind === 'fire' ? Math.max(0, 1 - m.t / 1.6) : m.kind === 'blaze' && m.hot > 0 ? 0.8 + (still ? 0 : Math.sin(m.t * 9 + m.id) * 0.2) : 0; if (heat || f.warm) f.mat.color.setScalar(1).lerp(WARM, heat); f.warm = heat > 0;
      if (m.kind === 'live') f.mat.color.setScalar(m.hot > 0 ? still ? 1.5 : 1.1 + (Math.sin(m.t * 31 + m.id) > 0.4 ? 1.3 : 0) : 0.9);
      if (!dt) continue; const some = n => Math.random() < dt * n, on = () => { const a = Math.random() * 6.283, q = Math.random() * m.size * 0.7; return m.wall ? [m.x + m.wall.ex * Math.cos(a) * q + m.wall.nx * 0.15, m.y + Math.sin(a) * q, m.z + m.wall.ez * Math.cos(a) * q + m.wall.nz * 0.15] : [m.x + Math.cos(a) * q, 0.12, m.z + Math.sin(a) * q]; };
      if (m.hot > 0 && m.kind === 'fire' && some(5)) bit(...on(), 0, 1.2 + Math.random(), 0, 0.06, 0.55, Math.random() < 0.5 ? '#ffb347' : '#ff5a1a', 0);
      if (m.hot > 0 && m.kind === 'blaze' && some(16)) bit(...on(), 0, 2 + Math.random() * 1.6, 0, 0.09, 0.6, ['#fff0a8', '#ffb347', '#ff5a1a'][Math.random() * 3 | 0], -1);
      if (m.kind === 'steam' && some(9)) bit(...on(), (Math.random() - 0.5) * 0.3, 0.8 + Math.random() * 0.5, (Math.random() - 0.5) * 0.3, 0.13, 1.1, '#dfe7ee', -0.4);
      if (m.hot > 0 && m.kind === 'live' && some(7)) bit(...on(), (Math.random() - 0.5) * 2, 1.8, (Math.random() - 0.5) * 2, 0.035, 0.22, '#bfe9ff', 0);
      if (m.wall && m.kind === 'fire' && m.t < 2.5 && some(5)) bit(...on(), m.wall.nx * 0.3, 1.3, m.wall.nz * 0.3, 0.05, 0.6, '#ff8a2a', 0);
    }
  }

  return { draw, clear() { for (const m of markFx.values()) m.end(); markFx.clear(); loose.count = 0; heap = ''; } };
}
