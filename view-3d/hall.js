/* What makes a room tall: the upper walls, the course lines, the ribs and the vault. Only for fights that have metrics.
 *   const up = raise({ room, M, spec, look, sides, walls, doors, rng, glow });  hall.add(up.vault);  up.set(fight.height, 0);
 * The lowest band of the wall stands still, with its doors. The rest is built once, to the tallest this room can ever need, and set() slides it up out of the band.
 * overhead() makes only the roof, for a view that has walls of its own.
 * Everything is measured from core/metrics.js: a course line every METRICS.rooms.course metres, and the vault from ceilingAt. Nothing stands on the floor.
 */
import * as THREE from 'three';
import { ceilingAt, crownOf, headOf } from '../core/measure.js';
import { mkRng } from '../core/rng.js';
import { beamsOf, openingOf, ribsOf, stonesOf } from '../core/roofs.js';
import { cornersOf, openFor, sizeOf } from '../core/room.js';
import { blocks, matter } from './blocks.js';

const DAY = 0xb9cdf2;                                                     // the light from outside, through a hole in a roof
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** The tallest this room can need, for the largest body there is, and how much of its wall never moves. */
export function bandOf(M, room) {
  const { rest } = headOf(M, room), most = Math.max(...Object.keys(M.bodies).map(id => { const b = M.bodies[id]; return b.tall * (b.vary ? b.vary[1] : 1); })) + 0.01;
  return { band:Math.min(rest, 2 * M.rooms.course), tallest:headOf(M, room, most).height };
}
/** Light does not reach far up: a material that is lost in the dark towards the top of the room. top is shared, and moves with the height. least: what is left of the light up there. */
export function dim(mat, top, least = 0.18) {
  mat.onBeforeCompile = s => { s.uniforms.uTop = top; s.vertexShader = 'varying float vUp;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvec4 upW = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nupW = instanceMatrix * upW;\n#endif\nvUp = (modelMatrix * upW).y;');
    s.fragmentShader = 'varying float vUp;\nuniform float uTop;\n' + s.fragmentShader.replace('#include <tonemapping_fragment>', `gl_FragColor.rgb *= mix(1.0, ${least.toFixed(2)}, smoothstep(2.8, max(uTop, 5.0), vUp));\n#include <tonemapping_fragment>`); };
  return mat;
}
/** A rib under the vault: points along it, square across. */
function ribGeo(P, wide, drop) {
  const V = [], quad = (a, b, c, d) => V.push(...a, ...b, ...c, ...a, ...c, ...d), dx = P[P.length - 1][0] - P[0][0], dz = P[P.length - 1][2] - P[0][2], l = Math.hypot(dx, dz) || 1, sx = -dz / l * wide / 2, sz = dx / l * wide / 2;
  const at = (p, s, d) => [p[0] + sx * s, p[1] - d, p[2] + sz * s];
  for (let i = 0; i < P.length - 1; i++) { const p = P[i], q = P[i + 1]; quad(at(p, -1, drop), at(q, -1, drop), at(q, 1, drop), at(p, 1, drop)); for (const s of [-1, 1]) quad(at(p, s, 0), at(q, s, 0), at(q, s, drop), at(p, s, drop)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.computeVertexNormals(); return g;
}

/** What is overhead: the vault and its ribs, or beams. ceilingAt is a share of the height at every point, so it is built one metre tall, and set(H) stretches it. top: as in dim(). outside: it is looked at from above, where no torch shines. */
export function overhead({ room, M, spec, top, outside }) {
  const S = M.structures[room.long ? 4 : room.sides], dark = new THREE.Color(spec.color).multiplyScalar(0.62), stone = o => dim(new THREE.MeshStandardMaterial({ color:dark, roughness:1, flatShading:true, side:THREE.DoubleSide, ...o }), top);
  const vault = new THREE.Group(), shell = new THREE.Group(), cross = new THREE.Group(), C = cornersOf(room), at = (x, z) => ceilingAt(M, room, 1, x, z), wood = stone({}), lid = stone({ color:new THREE.Color(spec.back || 0x0a0810).multiplyScalar(0.8) }); vault.add(shell, cross);
  if (room.roof) ownRoof({ room, at, shell, cross, top, spec, outside, M });
  else if (S.vault === 'beams') {
    const { long, wide } = sizeOf(room), n = Math.max(3, Math.round(long / 2.6)), top = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(C.map(v => new THREE.Vector2(v.x, v.z)))).rotateX(Math.PI / 2), lid); top.position.y = 1; shell.add(top);
    if (room.long) for (let i = 0; i <= n; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, wide), wood); b.position.x = (i / n - 0.5) * (long - 0.6); cross.add(b); }
    else { const a = C[0], b = C[1], c = C[2], l = Math.hypot(b.x - a.x, b.z - a.z); for (let i = 0; i <= n; i++) { const k = 0.03 + i / n * 0.94, x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k, ox = c.x - b.x, oz = c.z - b.z, m = new THREE.Mesh(new THREE.BoxGeometry(l, 0.38, 0.3), wood); m.position.set(x + ox / 2, 0, z + oz / 2); m.rotation.y = Math.atan2(-oz, ox); cross.add(m); } }
  } else {
    const P = [], N = 10, K = 6; C.forEach((a, i) => { const b = C[(i + 1) % C.length], p = (u, t) => { const x = (a.x + (b.x - a.x) * u) * t, z = (a.z + (b.z - a.z) * u) * t; return [x, at(x, z), z]; };
      for (let u = 0; u < K; u++) for (let t = 0; t < N; t++) { const q = [p(u / K, t / N), p((u + 1) / K, t / N), p((u + 1) / K, (t + 1) / N), p(u / K, (t + 1) / N)]; P.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); shell.add(new THREE.Mesh(g, lid));
    const feet = C.flatMap((a, i) => { const b = C[(i + 1) % C.length]; return S.ribs > 1 ? [a, { x:(a.x + b.x) / 2, z:(a.z + b.z) / 2 }] : [a]; });
    for (const f of feet) shell.add(new THREE.Mesh(ribGeo(Array.from({ length:13 }, (_, k) => { const t = 1 - k / 12; return [f.x * t, at(f.x * t, f.z * t), f.z * t]; }), 0.3, 0.035), wood));
  }
  const foot = 1 - crownOf(M, room); return { vault, set(H) { shell.scale.y = H; cross.position.y = H * foot; } };
}

/** A roof of the room's own (core/roofs.js): its stones, each a shade of its own, its ribs or beams, and the light through the hole. */
function ownRoof({ room, at, shell, cross, top, spec, outside, M }) {
  const stone = o => dim(new THREE.MeshStandardMaterial({ color:pale, roughness:1, flatShading:true, side:THREE.DoubleSide, ...o }), top, 0.6), pale = new THREE.Color(spec.color).lerp(new THREE.Color('#fff'), 0.1).multiplyScalar(1.25);
  const P = [], C = [], rng = mkRng(room.seed + 501), tones = new Map(), base = new THREE.Color(spec.back || spec.color).lerp(new THREE.Color(spec.color), 0.6), c = new THREE.Color(), up = p => [p.x, at(p.x, p.z), p.z], tall = headOf(M, room).rest;
  // every facet a little lighter or darker for the way it leans, or a roof lost in the dark would look flat
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), leans = q => { e1.set(q[2][0] - q[0][0], (q[2][1] - q[0][1]) * tall, q[2][2] - q[0][2]); e2.set(q[3][0] - q[1][0], (q[3][1] - q[1][1]) * tall, q[3][2] - q[1][2]); e1.cross(e2).normalize(); const way = Math.sign(e1.y || 1), side = (e1.x * 0.6 + e1.z * 0.8) * way; return outside ? 0.45 + 0.6 * Math.abs(e1.y) + 0.35 * side : 1.35 * (1 - 0.6 * side); };
  const put = (q, tone) => { c.copy(base).multiplyScalar(tone * leans(q)); P.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]); for (let i = 0; i < 6; i++) C.push(c.r, c.g, c.b); };
  for (const s of stonesOf(room)) { const k = s.row * 997 + (s.col + s.row % 2 >> 1); if (!tones.has(k)) tones.set(k, 0.8 + rng() * 0.4); put(s.at.map(up), tones.get(k)); }
  const mesh = (V, mat, colours) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); if (colours) g.setAttribute('color', new THREE.Float32BufferAttribute(colours, colours.length / V.length * 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); shell.add(m); return m; };
  const edge = openingOf(room); if (edge.length) {
    const loop = edge.map((p, i) => [p, edge[(i + 1) % edge.length]]), L = [], A = [], sky = [], over = p => { const q = up(p); q[1] += 0.04; return q; };
    for (const [p, q] of loop) { put([up(p), up(q), over(q), over(p)], 1.2); L.push(...up(p), ...up(q), q.x, 0, q.z, ...up(p), q.x, 0, q.z, p.x, 0, p.z); for (const a of [0.24, 0.24, 0.02, 0.24, 0.02, 0.02]) A.push(1, 1, 1, a); }     // how thick the roof is, and the light that falls
    for (let i = 0; i < edge.length / 2 - 1; i++) { const q = [edge[i], edge[i + 1], edge[edge.length - 2 - i], edge[edge.length - 1 - i]].map(over); sky.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]); } mesh(sky, new THREE.MeshBasicMaterial({ color:DAY, side:THREE.DoubleSide, fog:false, toneMapped:false }));
    const beam = { color:DAY, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide }; const far = loop.reduce((n, [p, q]) => n + p.x * q.z - q.x * p.z, 0) > 0 ? THREE.BackSide : THREE.FrontSide;      // only the far side of the light is drawn: one layer costs half of two
    mesh(L, new THREE.MeshBasicMaterial({ ...beam, side:far, vertexColors:true, opacity:0.7 }), A).renderOrder = 2;
    const pool = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(edge.map(p => new THREE.Vector2(p.x, p.z)))).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ ...beam, opacity:0.2 })); pool.position.y = 0.075; pool.renderOrder = 1; cross.parent.add(pool);
  }
  // when the dial lifts the roof off its walls, this goes up with it, and until then it is hidden in them
  const W = outside ? [] : cornersOf(room, 1.004), out = (a, b, u) => ({ x:a.x + (b.x - a.x) * u, z:a.z + (b.z - a.z) * u }); W.forEach((a, i) => { const b = W[(i + 1) % W.length]; for (let k = 0; k < 8; k++) { const p = up(out(a, b, k / 8)), q = up(out(a, b, (k + 1) / 8)); put([p, q, [q[0], q[1] * 0.6, q[2]], [p[0], p[1] * 0.6, p[2]]], 0.75); } });
  mesh(P, outside ? new THREE.MeshBasicMaterial({ vertexColors:true, side:THREE.DoubleSide }) : stone({ color:0xffffff, vertexColors:true }), C);
  for (const line of ribsOf(room)) shell.add(new THREE.Mesh(ribGeo(line.map(up), 0.3, 0.035), stone({})));
  for (const b of beamsOf(room)) { const m = new THREE.Mesh(new THREE.BoxGeometry(b.long, 0.34, 0.28), stone({})); m.position.set(b.x, 0.17 + b.layer * 0.34, b.z); m.rotation.y = b.turn; cross.add(m); }
}

export function raise({ room, M, spec, sides, walls, doors, rng, glow }) {
  const { band, tallest } = bandOf(M, room), top = { value:tallest }, more = tallest - band, course = M.rooms.course;
  const above = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.02 - band)], dark = new THREE.Color(spec.color).multiplyScalar(0.62), rises = [], lines = [];
  const stone = o => dim(new THREE.MeshStandardMaterial({ color:dark, roughness:1, flatShading:true, side:THREE.DoubleSide, ...o }), top);
  const ledge = stone({ color:new THREE.Color(spec.color).lerp(new THREE.Color('#fff'), 0.12) }), post = stone({ clippingPlanes:above });
  sides.forEach((s, i) => {
    const g = walls[i].g, up = new THREE.Group(); up.userData.up = true; g.add(up); rises.push(up);
    if (more > 0.05) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(s.L, more, 0.2), stone({ color:s.end ? 0x030205 : spec.back || spec.color, flatShading:false, clippingPlanes:above })); slab.position.set(s.L / 2, more / 2, -0.1); up.add(slab);
      if (!spec.flat) { const m = blocks(spec.build(rng, s.L, more), spec, dim(matter(spec, { ...glow, clippingPlanes:above }), top), rng); m.castShadow = false; up.add(m); }
      if (!s.end) for (const x of room.long ? [0.3, s.L - 0.3] : [0]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, more, 8), post); p.position.set(x, more / 2, room.long ? 0.16 : 0); up.add(p); }
    }
    // one line for every course, at its true height. It comes out of the wall once there is wall behind it
    if (!s.end) for (let y = course; y < tallest - 0.1; y += course) for (const p of openFor(doors.filter(d => d.wall === i), [{ x:s.L / 2, y, z:0, w:s.L, h:0.13, d:0.44 }])) { const m = new THREE.Mesh(new THREE.BoxGeometry(p.w, 0.13, 0.44), ledge); m.position.set(p.x, y, 0.02); m.receiveShadow = true; g.add(m); lines.push({ m, y }); }
  });

  const over = overhead({ room, M, spec, top });

  return { vault:over.vault, band, tallest,
    /** Put everything where a room this tall has it. bent: how much further the dial lifts the vault. */
    set(h, bent = 0) {
      top.value = h; for (const g of rises) { g.position.y = h - more; g.visible = h > band + 0.01; }
      for (const { m, y } of lines) { const k = clamp((h - y) / 0.35, 0, 1); m.visible = k > 0; m.scale.z = 0.3 + k * 0.7; }
      over.set(h * (1 + bent));
    } };
}
