/* What fights leave on the room: one picture for each element, laid on the floor or hung on the wall.
 *   const marks = createMarks({ scene, walls, inside, bit });  marks.draw(fight, dt);
 * walls() gives the walls standing now, in the order of the room's own, inside() the planes that marks stop at, bit() throws one spark.
 */
import * as THREE from 'three';
import { mkRng } from '../core/rng.js';
import { makeTexture } from './blocks.js';

export function createMarks({ scene, walls, inside, bit }) {
  const markFx = new Map(), markTex = {}, markGeo = new THREE.PlaneGeometry(1, 1);
  const r = mkRng(41), blot = (g, s, n, rad, col, wob = 0.3) => { for (let k = 0; k < n; k++) { g.fillStyle = col(k / n); g.beginPath(); for (let i = 0; i <= 26; i++) { const a = i / 26 * 6.283, q = rad * s * (1 - k / n * 0.75) * (1 - wob / 2 + r() * wob); g.lineTo(s / 2 + Math.cos(a) * q, s / 2 + Math.sin(a) * q); } g.fill(); } };
  const crawl = (g, s, n, col, w, len, bend) => { g.lineCap = 'round'; for (let i = 0; i < n; i++) { let a = i / n * 6.283 + r() * 0.5, x = s / 2, y = s / 2, q = w; g.strokeStyle = col; for (let k = 0; k < len; k++) { g.lineWidth = Math.max(0.6, q); g.beginPath(); g.moveTo(x, y); a += (r() - 0.5) * bend; x += Math.cos(a) * s / len * 0.46; y += Math.sin(a) * s / len * 0.46; g.lineTo(x, y); g.stroke(); q *= 0.82; if (r() < 0.35) { g.lineWidth = q * 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a + 0.9) * s * 0.07, y + Math.sin(a + 0.9) * s * 0.07); g.stroke(); } } } };
  const make = (k, f) => { markTex[k] = makeTexture((g, s) => { g.clearRect(0, 0, s, s); f(g, s); }, 256); };
  make('fire', (g, s) => { blot(g, s, 9, 0.48, k => `rgba(${20 - k * 12},${12 - k * 8},${9 - k * 7},${0.2 + k * 0.24})`, 0.42); for (let i = 0; i < 60; i++) { const a = r() * 6.283, q = s * (0.2 + r() * 0.27); g.fillStyle = `rgba(${200 + r() * 55},${70 + r() * 60},20,${0.3 + r() * 0.5})`; g.fillRect(s / 2 + Math.cos(a) * q, s / 2 + Math.sin(a) * q, 1.5 + r() * 3, 1.5 + r() * 2); } crawl(g, s, 7, 'rgba(255,120,30,.35)', 2, 7, 1.2); });
  make('ice', (g, s) => { blot(g, s, 5, 0.46, k => `rgba(214,230,255,${0.13 + k * 0.1})`, 0.35); crawl(g, s, 11, 'rgba(240,248,255,.85)', 3, 6, 0.35); });
  make('earth', (g, s) => { blot(g, s, 3, 0.24, k => `rgba(30,22,14,${0.2 + k * 0.2})`, 0.6); crawl(g, s, 9, 'rgba(18,12,8,.95)', 7, 8, 0.9); });
  make('lightning', (g, s) => { crawl(g, s, 10, 'rgba(12,14,26,.85)', 5, 9, 1.5); crawl(g, s, 7, 'rgba(150,215,255,.6)', 1.6, 9, 1.5); });
  make('wind', (g, s) => { for (let i = 0; i < 26; i++) { const y = s * (0.18 + r() * 0.64), x = s * r() * 0.4, w = s * (0.25 + r() * 0.45); g.strokeStyle = `rgba(226,240,234,${0.2 + r() * 0.5})`; g.lineWidth = 0.8 + r() * 2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 6, x + w, y + 3); g.stroke(); } });
  make('void', (g, s) => { blot(g, s, 8, 0.47, k => `rgba(${36 - k * 30},${10 - k * 8},${58 - k * 44},${0.14 + k * 0.16})`, 0.18); crawl(g, s, 6, 'rgba(180,90,255,.45)', 2, 8, 0.7); });
  make('water', (g, s) => { blot(g, s, 5, 0.48, k => `rgba(60,110,150,${0.13 + k * 0.05})`, 0.25); for (let i = 0; i < 9; i++) { g.strokeStyle = 'rgba(210,235,255,.35)'; g.lineWidth = 1.5; g.beginPath(); g.arc(s * (0.3 + r() * 0.4), s * (0.3 + r() * 0.4), 6 + r() * 26, r() * 6, r() * 6 + 1.6); g.stroke(); } });
  make('nature', (g, s) => { crawl(g, s, 9, 'rgba(52,70,30,.95)', 8, 9, 1.1); crawl(g, s, 7, 'rgba(110,160,60,.8)', 3, 9, 1.3); });
  make('slash', (g, s) => { for (const [h, c] of [[9, 'rgba(20,12,8,.85)'], [3, 'rgba(255,236,214,.7)']]) { g.fillStyle = c; g.beginPath(); g.moveTo(4, s / 2); g.quadraticCurveTo(s / 2, s / 2 - h * 1.6, s - 4, s / 2); g.quadraticCurveTo(s / 2, s / 2 + h * 0.4, 4, s / 2); g.fill(); } });

  function draw(fight, dt) {
    const now = new Set(fight.marks.map(m => m.id)); for (const [id, m] of markFx) if (!now.has(id)) { m.end(); markFx.delete(id); }
    for (const m of fight.marks) {
      let f = markFx.get(m.id); const size = m.size * (m.kind === 'slash' ? 1.5 : 2.3);
      if (!f) { const mat = new THREE.MeshStandardMaterial({ map:markTex[m.kind], transparent:true, depthWrite:false, roughness:1, polygonOffset:true, polygonOffsetFactor:-2, clippingPlanes:inside().map(q => q.clone()).map(q => { q.constant += 0.4; return q; }), side:THREE.DoubleSide }), o = new THREE.Mesh(markGeo, mat); o.receiveShadow = true; o.renderOrder = 0;
        if (m.wall) { const w = walls()[fight.walls.indexOf(m.wall)]; if (!w) continue; o.position.set((m.x - w.s.a.x) * w.s.ex + (m.z - w.s.a.z) * w.s.ez, m.y, 0.1 + (m.id % 9) * 0.002); o.rotation.z = m.turn; w.g.add(o); f = { o, mat, end() { w.g.remove(o); mat.dispose(); } }; }
        else { o.rotation.set(-Math.PI / 2, 0, -m.turn); o.position.set(m.x, 0.07 + (m.id % 9) * 0.0012, m.z); scene.add(o); f = { o, mat, end() { scene.remove(o); mat.dispose(); } }; } markFx.set(m.id, f); }
      f.o.scale.setScalar(size * Math.min(1, 0.55 + m.t * 4)); f.mat.opacity = Math.min(1, (m.life - m.t) / (m.life * 0.35)) * 0.95; if (m.kind === 'fire') f.mat.color.setScalar(1).lerp(new THREE.Color(2.1, 1.05, 0.6), Math.max(0, 1 - m.t / 1.6));
      if (dt && m.hot > 0 && m.kind === 'fire' && Math.random() < dt * 5) { const a = Math.random() * 6.283, q = Math.random() * m.size * 0.7; bit(m.x + Math.cos(a) * q, 0.12, m.z + Math.sin(a) * q, 0, 1.2 + Math.random(), 0, 0.06, 0.55, Math.random() < 0.5 ? '#ffb347' : '#ff5a1a', 0); }
      if (dt && m.wall && m.kind === 'fire' && m.t < 2.5 && Math.random() < dt * 5) { const w = m.wall, k = (Math.random() - 0.5) * m.size; bit(m.x + w.ex * k + w.nx * 0.15, m.y + (Math.random() - 0.5) * m.size, m.z + w.ez * k + w.nz * 0.15, w.nx * 0.3, 1.3, w.nz * 0.3, 0.05, 0.6, '#ff8a2a', 0); }
    }
  }

  return { draw, clear() { for (const m of markFx.values()) m.end(); markFx.clear(); } };
}
