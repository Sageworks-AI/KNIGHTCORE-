/* A passage between two rooms, seen by whoever walks in it or looks into it through a door. It draws the record of core/passages.js and decides nothing.
 *   const way = buildWay({ rooms, p, M });  scene.add(way.root);      // in the measure of the passage. The page puts root where a room has it (seatOf)
 *   way.veil(id)     the dark in the doorway at the end where room id is, for as long as nothing behind it is drawn
 *   way.flames       its torches, { f, h, x, p }, to be moved as those of a room are
 *   way.snares       its traps (traps.js), if it has any: way.snares.draw(states)
 *   way.end()        let go of all of it
 *
 * Walls, ground and light run over from the look of one room to the look of the other: more and more blocks are of the other kind.
 * Its light is its own: a few torches, worked out in the material itself. So the lamps of the room next door do not have to move, and a passage costs four draws and a few flames.
 */
import * as THREE from 'three';
import { GROUNDS, MIX, WALLS, lightHex } from '../core/looks.js';
import { edge, nearest, spotAt, wallsOfPassage } from '../core/passages.js';
import { mkRng } from '../core/rng.js';
import { doorTo } from '../core/room.js';
import { glowTex, grainTex } from './blocks.js';
import { lay } from './traps.js';

const LAMPS = 5, EVERY = 4.2, REACH = 7.5, FLAT = 0.55,      // torches at most, metres from one to the next, how far one shines, how far blocks stand out next to those of a room
  DAY = 0xb9cdf2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), soft = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const GEO = {}, geoOf = shape => GEO[shape] ??= { box:() => new THREE.BoxGeometry(1, 1, 1), column:() => new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1), shard:() => new THREE.CylinderGeometry(0.06, 0.5, 1, 5, 1), pebble:() => new THREE.IcosahedronGeometry(0.5, 0) }[shape]();   // shared by all passages

/** tone: the colour of a block or a face, and in w how much it glows by itself. */
const VERTEX = `attribute vec4 tone; varying vec4 vTone; varying vec3 vP; varying vec2 vUv; varying float vFar;
void main() { vTone = tone; vUv = uv; vec4 q = vec4(position, 1.0);
#ifdef USE_INSTANCING
  q = instanceMatrix * q;
#endif
  vP = q.xyz; vec4 mv = modelViewMatrix * q; vFar = -mv.z; gl_Position = projectionMatrix * mv; }`;
const FRAGMENT = `uniform vec3 lampAt[${LAMPS}]; uniform vec3 lampTone[${LAMPS}]; uniform vec3 airA; uniform vec3 airB; uniform vec4 endA; uniform vec4 endB; uniform sampler2D grain; uniform vec3 fogTone; uniform float fogThick; uniform float grained;
varying vec4 vTone; varying vec3 vP; varying vec2 vUv; varying float vFar;
void main() {
  vec2 a = vP.xz - endA.xy, b = vP.xz - endB.xy; if (dot(a, endA.zw) < 0.0 && dot(a, a) < 16.0 || dot(b, endB.zw) < 0.0 && dot(b, b) < 16.0) discard;      // nothing pokes into a room
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); float la = length(a), lb = length(b); vec3 air = mix(airA, airB, la / (la + lb + 0.01)), light = air * (0.34 + 0.16 * n.y);
  for (int i = 0; i < ${LAMPS}; i++) { vec3 to = lampAt[i] - vP; float d = length(to); light += lampTone[i] * (max(dot(n, to / d), 0.0) * 0.9 + 0.1) * pow(clamp(1.0 - d / ${REACH.toFixed(1)}, 0.0, 1.0), 1.4); }
  vec3 c = vTone.rgb * mix(vec3(1.0), texture2D(grain, vUv).rgb, grained) * light + vTone.rgb * vTone.a; float f = 1.0 - exp(-fogThick * fogThick * vFar * vFar); gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogTone, f); }`;

let kept = null;      // the first pair of materials is never let go, so that their program is made once and not again for every passage
export function buildWay({ rooms, p, M }) {
  const A = rooms[p.a], B = rooms[p.b], looks = [A.look, B.look], same = k => looks[0][k] === looks[1][k], rng = mkRng(p.seed + 9), root = new THREE.Group(), flames = [], { line, high, long } = p, half = p.wide / 2, W = wallsOfPassage(p);
  const share = s => soft(0.25, 0.75, s / long), lampOf = (look, i) => new THREE.Color(lightHex(look.light) || MIX[i % MIX.length]), c = new THREE.Color(), c2 = new THREE.Color();
  const parts = { box:[], column:[], shard:[], pebble:[] }, FP = [], FT = [], FU = [];      // blocks by their shape, and the plain faces behind them
  const face = (a, b, q, d, tone, glow = 0) => { for (const v of [a, b, q, a, q, d]) { FP.push(v[0], v[1], v[2]); FT.push(tone.r, tone.g, tone.b, glow); FU.push(0, 0); } };
  const O = new THREE.Object3D(), basis = new THREE.Matrix4(), put = (b, color, tint, glow = 0, shape = 'box') => { O.position.set(b.x, b.y, b.z); O.rotation.set(b.rx || 0, b.ry || 0, b.rz || 0); O.scale.set(b.w, b.h, b.d); O.updateMatrix(); c.set(color).multiplyScalar(1 + (rng() - 0.5) * 2 * tint); parts[shape].push({ m:new THREE.Matrix4().multiplyMatrices(basis, O.matrix), t:[c.r, c.g, c.b, glow] }); };
  const between = (s, a, b, f = 1) => c2.set(a).lerp(c.set(b), share(s)).multiplyScalar(f).clone(), up = y => high + Math.tan((p.peak[0] + (p.peak[1] - p.peak[0]) * y / long) * Math.PI / 180) * half;      // the middle of the roof
  // where two materials meet, a patch is all of one of them: more and more of them of the second
  const tallOnes = looks.some(l => ['wood', 'basalt'].includes(l.walls)), second = (s, i, j, k) => { const h = Math.sin(i * 127.1 + j * 311.7 + k * 74.7 + p.seed % 997) * 43758.5453; return h - Math.floor(h) < share(s); };
  const backs = looks.map(l => WALLS[l.walls].back ?? WALLS[l.walls].color), stones = looks.map(l => WALLS[l.walls].color), nookY = high * 0.34;

  // ── walls ──
  for (const w of W) {
    const slope = (w.yb - w.ya) / w.L, at = x => w.back ? w.to - (w.to - w.from) * x / w.L : w.from + (w.to - w.from) * x / w.L, spot = (x, y, z = 0) => [w.a.x + w.ex * x + w.nx * z, w.ya + slope * x + y, w.a.z + w.ez * x + w.nz * z]; basis.makeBasis(new THREE.Vector3(w.ex, slope, w.ez), new THREE.Vector3(0, 1, 0), new THREE.Vector3(w.nx, 0, w.nz)).setPosition(w.a.x, w.ya, w.a.z);
    const torn = w.falls.filter(f => f.of === 'wall'), top = x => torn.reduce((n, f) => { const u = Math.abs(x - f.x) / f.half; return u < 1 ? Math.min(n, nookY + (high - nookY) * u ** 1.6) : n; }, high);      // how high the wall still stands
    const cuts = [0, w.L, ...w.windows.flatMap(o => [o.x - o.wide / 2, o.x + o.wide / 2]), ...torn.flatMap(f => Array.from({ length:9 }, (_, i) => f.x + f.half * (i / 4 - 1)))].filter(x => x >= 0 && x <= w.L).sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i++) { const a = cuts[i - 1], b = cuts[i]; if (b - a < 1e-4) continue; const mid = (a + b) / 2, tone = between(at(mid), backs[0], backs[1]), o = w.windows.find(o => Math.abs(mid - o.x) < o.wide / 2), panel = (y0, y1a, y1b) => face(spot(a, y0), spot(b, y0), spot(b, y1b), spot(a, y1a), tone); if (o) { panel(-0.1, o.low, o.low); panel(o.high, high + 0.02, high + 0.02); } else panel(-0.1, top(a) + 0.02, top(b) + 0.02); }
    for (const k of same('walls') ? [0] : [0, 1]) {
      const spec = WALLS[looks[k].walls]; if (spec.flat) continue; const shape = spec.shape || 'box', thin = shape === 'shard' ? 0.55 : 1, glow = spec.glow || 0;
      for (const q of spec.build(rng, w.L, high)) {
        if (!same('walls') && second(at(q.x), Math.round(at(q.x) / 0.7), tallOnes ? 0 : Math.round(q.y / 0.6), w.side) !== !!k) continue; if (q.y > top(q.x) || shape === 'shard' && w.windows.some(o => Math.abs(q.x - o.x) < o.wide / 2 + 0.25 && q.y + 0.5 > o.low && q.y - 0.5 < o.high)) continue;
        let L = [{ ...q, w:q.w * thin, h:q.h * thin, d:q.d * (shape === 'box' ? FLAT : thin), z:q.z * FLAT }]; if (torn.length) { const t = top(q.x); L = L.map(b => b.y + b.h / 2 > t + 0.1 && shape !== 'shard' ? { ...b, h:t + 0.1 - b.y + b.h / 2, y:(t + 0.1 + b.y - b.h / 2) / 2 } : b); } for (const o of w.windows) L = L.flatMap(b => around(b, o, shape));
        for (const b of L) put(b, spec.color, q.tint, glow, shape);
      }
    }
    for (const o of w.windows) { const tone = between(o.at, stones[0], stones[1], 0.62); for (const [x, y, ww, h] of [[o.x, o.low - 0.05, o.wide + 0.24, 0.1], [o.x, o.high + 0.06, o.wide + 0.24, 0.14], [o.x - o.wide / 2 - 0.02, (o.low + o.high) / 2, 0.1, o.high - o.low], [o.x + o.wide / 2 + 0.02, (o.low + o.high) / 2, 0.1, o.high - o.low]]) put({ x, y, z:-0.08, w:ww, h, d:0.42 }, tone, 0.08); }
    for (const f of torn) { const N = 6, dark = between(f.at, backs[0], backs[1], 0.7), hold = x => clamp(x, 0.02, w.L - 0.02); for (let i = 0; i < N; i++) { const a = hold(f.x + f.half * (i / N * 2 - 1)), b = hold(f.x + f.half * ((i + 1) / N * 2 - 1)); face(spot(a, nookY * 0.8, -1.1), spot(b, nookY * 0.8, -1.1), spot(b, high + 0.3, -0.7), spot(a, high + 0.3, -0.7), dark, 0.02); face(spot(a, 0.3, 0), spot(b, 0.3, 0), spot(b, nookY * 0.8, -1.1), spot(a, nookY * 0.8, -1.1), dark); face(spot(a, high, 0), spot(b, high, 0), spot(b, high + 0.3, -0.7), spot(a, high + 0.3, -0.7), dark); }      // the hollow behind it
      for (let i = 0; i < 12; i++) { const u = rng() * 2 - 1, r = 0.2 + rng() * 0.45; put({ x:hold(f.x + u * f.half * 0.8), y:nookY * (0.7 + rng() * 0.7), z:-0.25 - rng() * 0.6, w:r * 1.3, h:r, d:r, rx:rng() * 3, ry:rng() * 3, rz:rng() }, between(f.at, stones[0], stones[1]), 0.25); } }
  }

  // ── floor and roof, piece by piece along the line ──
  const lines = p.twin ? [p.line, p.twin] : [p.line], grounds = looks.map(l => GROUNDS[l.ground]), under = grounds.map(F => F.bumpy || F.flat ? F.color : F.back), hollow = p.falls.find(f => f.of === 'roof');
  for (const L of lines) {
    const E = [edge(L, -half - 0.02), L, edge(L, half + 0.02)]; let s = 0; for (let i = 1; i < L.length; i++) {
      const D = Math.hypot(L[i].x - L[i - 1].x, L[i].z - L[i - 1].z), n = Math.max(1, Math.round(D / 0.6)), at = (j, k) => { const a = E[j][i - 1], b = E[j][i], t = k / n; return [a.x + (b.x - a.x) * t, L[i - 1].y + (L[i].y - L[i - 1].y) * t, a.z + (b.z - a.z) * t]; }, lift = (v, y) => [v[0], v[1] + y, v[2]];
      for (let k = 0; k < n; k++) {
        const s0 = s + D * k / n, s1 = s + D * (k + 1) / n, mid = (s0 + s1) / 2, t = share(mid), molten = (grounds[0].molten ? 1 - t : 0) + (grounds[1].molten ? t : 0); face(lift(at(0, k), -0.05), lift(at(2, k), -0.05), lift(at(2, k + 1), -0.05), lift(at(0, k + 1), -0.05), between(mid, under[0], under[1]), molten);
        for (const j of [0, 1]) { if (hollow && Math.abs(mid - hollow.at) < hollow.half * 0.8 && (j ? 1 : -1) === hollow.side) continue; const tone = between(mid, stones[0], stones[1], 0.3 + rng() * 0.16), y = (q, z) => p.twin ? high : q === 1 ? up(z) : high; face(lift(at(j, k), y(j, s0)), lift(at(j + 1, k), y(j + 1, s0)), lift(at(j + 1, k + 1), y(j + 1, s1)), lift(at(j, k + 1), y(j, s1)), tone); }
      } s += D;
    }
  }
  { const X = lines.flat().map(v => v.x), Z = lines.flat().map(v => v.z), snap = v => Math.round(v / 1.4) * 1.4, ox = snap((Math.min(...X) + Math.max(...X)) / 2), oz = snap((Math.min(...Z) + Math.max(...Z)) / 2), S = Math.max(Math.max(...X) - Math.min(...X), Math.max(...Z) - Math.min(...Z)) + p.wide + 1.4;      // the ground is laid as in room a, so that its joints run on
    for (const k of same('ground') ? [0] : [0, 1]) { const F = grounds[k]; if (!F.flat) for (const q of F.build(rng, S)) { const x = q.x + ox, z = q.z + oz, n = nearest(p, x, z, 0.3), e = q.w * 0.4; if (n.far > half + Math.min(0.35, q.w / 2) && (q.w < 1 || nearest(p, x - e, z, 0.3).far > half && nearest(p, x + e, z, 0.3).far > half) || !same('ground') && second(n.s, Math.round(x / 0.8), Math.round(z / 0.8), 9) !== !!k) continue; basis.makeBasis(new THREE.Vector3(1, n.slope * n.ux, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, n.slope * n.uz, 1)).setPosition(x, n.y, z); put({ ...q, x:0, z:0 }, q.color ?? F.color, q.tint, 0, F.shape || 'box'); } } }

  // ── what stands along it ──
  const seat = (s, across = 0, way = 0) => { const q = spotAt(p, s, across, way); basis.makeBasis(new THREE.Vector3(-q.uz, 0, q.ux), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-q.ux, 0, -q.uz)).setPosition(q.x, q.y, q.z); return q; };      // x across, z back along the way
  for (const s of p.ribs) { seat(s); const tone = between(s, stones[0], stones[1], 0.72), rise = up(s) - high, l = Math.hypot(half, rise); for (const k of [-1, 1]) { put({ x:k * (half - 0.09), y:high / 2, z:0, w:0.2, h:high, d:0.26 }, tone, 0.06); put({ x:k * half / 2, y:high + rise / 2 - 0.1, z:0, w:l + 0.1, h:0.2, d:0.26, rz:-k * Math.atan2(rise, half) }, tone, 0.06); } }
  if (p.windows.length) for (const side of new Set(p.windows.map(o => o.side))) {      // outside the openings: a wide dark place, mist far down in it, pillars, and lights far off
    const a = line[0], b = line[line.length - 1], l = Math.hypot(b.x - a.x, b.z - a.z), ex = (b.x - a.x) / l, ez = (b.z - a.z) / l, glow = between(long / 2, lampOf(looks[0], 0), lampOf(looks[1], 1)), at = (t, off, y) => [a.x + ex * l * t - ez * off * side, y, a.z + ez * l * t + ex * off * side], FAR = 9, mist = glow.clone().multiplyScalar(0.34), pale = glow.clone().multiplyScalar(0.12), night = glow.clone().multiplyScalar(0.012), rows = [[-9, mist], [-2.5, mist], [0.4, pale], [3, night], [9, night]];
    const wall = (p0, p1) => { for (let i = 1; i < rows.length; i++) { const [y0, c0] = rows[i - 1], [y1, c1] = rows[i], v = (q, y, c) => { FP.push(q[0], y, q[2]); FT.push(c.r, c.g, c.b, 1); FU.push(0, 0); }; v(p0, y0, c0); v(p1, y0, c0); v(p1, y1, c1); v(p0, y0, c0); v(p1, y1, c1); v(p0, y1, c1); } }; wall(at(0.02, FAR, 0), at(0.98, FAR, 0)); wall(at(0.02, half + 0.6, 0), at(0.02, FAR, 0)); wall(at(0.98, half + 0.6, 0), at(0.98, FAR, 0));
    for (let i = 0, n = Math.max(2, Math.round(l / 2.6)); i < n; i++) { const v = at((i + 0.3 + rng() * 0.4) / n, 5.4 + (i % 2) * 1.6, 0); basis.makeTranslation(v[0], 0, v[2]); put({ x:0, y:0, z:0, w:0.55, h:18, d:0.55, ry:rng() * 3 }, night, 0); }
    for (let i = 0; i < 9; i++) { const v = at(0.06 + rng() * 0.88, FAR - 0.4 - rng() * 1.2, 0); basis.makeTranslation(v[0], 0, v[2]); put({ x:0, y:rng() * 4.2 - 1.2, z:0, w:0.09, h:0.16, d:0.09 }, glow, 0.1, 2.6); }
  }
  for (const f of p.falls) {      // what came down lies along the wall it came from
    const n = 26; for (let i = 0; i < n; i++) { const u = rng() * 2 - 1, reach = f.out * Math.sqrt(1 - u * u), v = rng(), r = (0.14 + rng() * 0.34) * (i < 9 ? 1.25 : 0.8), pile = (1 - v) * (1 - u * u); seat(f.at + u * f.half, f.side * (half - reach * v)); put({ x:0, y:r * 0.35 + rng() * pile * 0.75, z:0, w:r * 1.4, h:r, d:r * 1.1, rx:rng() * 0.9, ry:rng() * 3, rz:rng() * 0.9 }, between(f.at, stones[0], stones[1], 0.95), 0.3); }
    for (let i = 0; i < 6; i++) { const u = (i / 5 * 2 - 1) * 0.8; seat(f.at + u * f.half, f.side * (half - f.out * 0.3 * Math.sqrt(1 - u * u))); put({ x:0, y:0.18, z:0, w:0.75, h:0.5 + rng() * 0.5 * (1 - u * u), d:0.55, ry:rng() * 3, rx:rng() * 0.4, rz:rng() * 0.5 }, between(f.at, stones[0], stones[1], 0.85), 0.2); }
    if (f.of !== 'roof') continue; const g = f.half * 0.8, day = new THREE.Color(DAY).multiplyScalar(1.8), N = 5, P = (s, a, y) => { const q = spotAt(p, s, f.side * a); return [q.x, y, q.z]; }, ends = [f.at - g, f.at + g]; for (let i = 0; i < N; i++) { const a = f.at - g + g * 2 * i / N, b = a + g * 2 / N; face(P(a, 0.05, high + 1.5), P(b, 0.05, high + 1.5), P(b, half, high + 1.5), P(a, half, high + 1.5), day, 1); for (const off of [0, half + 0.02]) face(P(a, off, high - 0.02), P(b, off, high - 0.02), P(b, off, high + 1.6), P(a, off, high + 1.6), between(f.at, backs[0], backs[1], 1.4)); }
    for (const s of ends) face(P(s, 0, high - 0.05), P(s, half, high - 0.05), P(s, half, high + 1.6), P(s, 0, high + 1.6), between(f.at, backs[0], backs[1], 1.4));
    const V = [], T = [], beam = (a, b) => { const lo = v => [v[0], 0.05, v[2]]; for (const [v, k] of [[a, 1], [b, 1], [lo(b), 0], [a, 1], [lo(b), 0], [lo(a), 0]]) { V.push(...v); T.push(1, 1, 1, k * 0.17); } }, C = [P(ends[0], 0.1, high + 1.4), P(ends[1], 0.1, high + 1.4), P(ends[1], half - 0.1, high + 1.4), P(ends[0], half - 0.1, high + 1.4)]; C.forEach((v, i) => beam(v, C[(i + 1) % 4]));
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(T, 4)); const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color:DAY, vertexColors:true, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide })); m.renderOrder = 2; root.add(m);
  }

  // ── torches ──
  const lampAt = [], lampTone = [], many = clamp(Math.round(long / EVERY), 1, p.falls.length ? LAMPS - 1 : LAMPS); for (let i = 0; i < many; i++) {
    let s = (i + 0.5) / many * long; const way = p.twin ? i % 2 : 0, side = p.twin ? 0 : i % 2 ? 1 : -1; for (const o of p.windows) if (o.side === side && Math.abs(o.at - s) < o.wide / 2 + 0.2) s = o.at + (s < o.at ? -1 : 1) * (p.ribs[1] - p.ribs[0]) / 2; for (const f of p.falls) if (f.side === side && Math.abs(f.at - s) < f.half + 0.2) s = clamp(f.at + (s < f.at ? -1 : 1) * (f.half + 0.3), 0.5, long - 0.5);
    let k = side; if (p.twin) { const o = spotAt(p, s, 1, way), n = spotAt(p, s, -1, way), other = v => nearest({ ...p, line:way ? p.line : p.twin, twin:null, long:0 }, v.x, v.z).far; k = other(o) > other(n) ? 1 : -1; }      // in a ring on the outer wall
    const q = seat(s, k * (half - 0.16), way), y = Math.min(M?.rooms.torch ?? 2.3, high - 0.5), tone = lampOf(looks[0], i).lerp(lampOf(looks[1], i), share(s)); put({ x:0, y, z:0, w:0.1, h:0.32, d:0.1 }, 0x2a2018, 0); put({ x:k * 0.08, y:y - 0.1, z:0, w:0.2, h:0.06, d:0.06 }, 0x2a2018, 0);
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.26, 8), new THREE.MeshBasicMaterial({ color:tone.clone().lerp(c.set('#fff'), 0.4), toneMapped:false })); f.position.set(q.x, q.y + y + 0.28, q.z); const h = new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex, color:tone, transparent:true, opacity:0.7, blending:THREE.AdditiveBlending, depthWrite:false })); h.position.copy(f.position); root.add(f, h); flames.push({ f, h, x:q.x, p:s * 3 });
    const l = spotAt(p, s, k * (half - 0.45), way); lampAt.push(new THREE.Vector3(l.x, l.y + y + 0.25, l.z)); lampTone.push(tone.clone().lerp(c.set('#fff'), 0.25).multiplyScalar((looks[0].bright + (looks[1].bright - looks[0].bright) * share(s)) * 1.15));
  }
  for (const f of p.falls) if (f.of === 'roof') { const q = spotAt(p, f.at, f.side * half * 0.5); lampAt.push(new THREE.Vector3(q.x, high + 0.9, q.z)); lampTone.push(new THREE.Color(DAY).multiplyScalar(1.3)); } while (lampAt.length < LAMPS) { lampAt.push(new THREE.Vector3(0, -99, 0)); lampTone.push(new THREE.Color(0)); }

  // ── its two ends: stone round the opening, and the dark while nothing is drawn behind it ──
  const veils = {}, planes = [], shut = []; for (const [id, to, s, k] of [[p.a, p.b, 0, 1], [p.b, p.a, long, 0]]) {
    const door = doorTo(rooms[id], to), wide = Math.min(door?.width ?? 1.8, p.wide), tall = Math.min(M?.rooms.door ?? door?.height ?? 2.7, high), q = seat(s), in1 = k ? -1 : 1, W1 = Math.max(half, 0.95) + 0.25, H1 = Math.max(up(s), 2.8) + 0.3, spec = WALLS[looks[k ? 0 : 1].walls], tone = c2.set(spec.color).multiplyScalar(0.62).getHex(), z = in1 * 0.12;
    for (const d of [-1, 1]) put({ x:d * (wide / 2 + W1) / 2, y:H1 / 2, z, w:W1 - wide / 2, h:H1, d:0.2 }, tone, 0.05); put({ x:0, y:(tall + H1) / 2, z, w:wide + 0.02, h:H1 - tall, d:0.2 }, tone, 0.05);
    const v = new THREE.Mesh(new THREE.PlaneGeometry(wide + 0.1, tall + 0.1), new THREE.MeshBasicMaterial({ color:lampOf(looks[k ? 0 : 1], 0).multiplyScalar(0.05).add(c.set(0x030205)), side:THREE.DoubleSide, transparent:true })); v.position.set(q.x + q.ux * (k ? 0.01 : -0.01), tall / 2, q.z + q.uz * (k ? 0.01 : -0.01)); v.rotation.y = Math.atan2(q.ux, q.uz); v.renderOrder = 1; root.add(v); veils[id] = v; shut.push(v); planes.push(new THREE.Vector4(q.x, q.z, q.ux * (k ? 1 : -1), q.uz * (k ? 1 : -1)));
  }

  const airOf = look => c.set(lightHex(look.light) || '#ffffff').lerp(c2.set('#fff'), 0.5).clone().multiplyScalar(look.bright), uniforms = { lampAt:{ value:lampAt }, lampTone:{ value:lampTone }, airA:{ value:airOf(looks[0]) }, airB:{ value:airOf(looks[1]) }, endA:{ value:planes[0] }, endB:{ value:planes[1] }, grain:{ value:grainTex }, fogTone:{ value:new THREE.Color(0x07050d) }, fogThick:{ value:0.017 }, grained:{ value:1 } };
  const matter = new THREE.ShaderMaterial({ uniforms, vertexShader:VERTEX, fragmentShader:FRAGMENT, side:THREE.DoubleSide, extensions:{ derivatives:true } }), plain = matter.clone(); Object.assign(plain.uniforms, uniforms, { grained:{ value:0 } });
  for (const shape in parts) { const L = parts[shape]; if (!L.length) continue; const src = geoOf(shape), geo = new THREE.InstancedBufferGeometry(); geo.index = src.index; geo.attributes.position = src.attributes.position; geo.attributes.uv = src.attributes.uv; const T = new Float32Array(L.length * 4), m = new THREE.InstancedMesh(geo, matter, L.length); L.forEach((q, i) => { T.set(q.t, i * 4); m.setMatrixAt(i, q.m); }); geo.setAttribute('tone', new THREE.InstancedBufferAttribute(T, 4)); m.frustumCulled = false; root.add(m); }
  { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(FP, 3)); geo.setAttribute('tone', new THREE.Float32BufferAttribute(FT, 4)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(FU, 2)); const m = new THREE.Mesh(geo, plain); m.frustumCulled = false; root.add(m); }
  const snares = p.traps.length ? lay({ traps:p.traps, top:(x, z) => { const q = nearest(p, x, z); return q.y + high; } }) : null; if (snares) root.add(snares.root);
  return { p, root, flames, snares, lift:up, veil:id => veils[id],
    end() { root.parent?.remove(root); root.traverse(o => { if (o.isInstancedMesh && o.material === matter) { o.geometry.index = null; o.geometry.deleteAttribute('position').deleteAttribute('uv'); o.dispose(); } if (o.geometry && !o.isSprite) o.geometry.dispose(); if (o.material && o.material !== matter) o.material.dispose(); }); if (kept) { matter.dispose(); plain.dispose(); } else kept = [matter, plain]; } };
}

/** What is left of a block round an opening: { x, wide, low, high }. Only square ones can be cut from the side. */
function around(b, o, shape) {
  const l = o.x - o.wide / 2, r = o.x + o.wide / 2, x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, y0 = b.y - b.h / 2, y1 = b.y + b.h / 2; if (x1 <= l || x0 >= r || y1 <= o.low || y0 >= o.high) return [b];
  const out = [], add = (a, c, d, e) => { if (c - a > 0.03 && e - d > 0.03) out.push({ ...b, x:(a + c) / 2, w:c - a, y:(d + e) / 2, h:e - d }); }; if (shape !== 'box') { add(x0, x1, y0, o.low); add(x0, x1, o.high, y1); return out; }
  add(x0, Math.min(x1, l), y0, y1); add(Math.max(x0, r), x1, y0, y1); const a = Math.max(x0, l), c = Math.min(x1, r); add(a, c, y0, o.low); add(a, c, o.high, y1); return out;
}
