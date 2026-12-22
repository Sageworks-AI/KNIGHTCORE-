/* What makes a room tall: the upper walls, the course lines, the ribs and the vault. Only for fights that have metrics.
 *   const up = raise({ room, M, spec, look, sides, walls, doors, rng, glow });  hall.add(up.vault);  up.set(fight.height, 0);
 * The lowest band of the wall stands still, with its doors. The rest is built once, to the tallest this room can ever need, and set() slides it up out of the band.
 * Everything is measured from core/metrics.js: a course line every METRICS.rooms.course metres, and the vault from ceilingAt. Nothing stands on the floor.
 */
import * as THREE from 'three';
import { ceilingAt, headOf } from '../core/measure.js';
import { cornersOf, openFor, sizeOf } from '../core/room.js';
import { blocks, matter } from './blocks.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** The tallest this room can need, for the largest body there is, and how much of its wall never moves. */
export function bandOf(M, room) {
  const { rest } = headOf(M, room), most = Math.max(...Object.keys(M.bodies).map(id => { const b = M.bodies[id]; return b.tall * (b.vary ? b.vary[1] : 1); })) + 0.01;
  return { band:Math.min(rest, 2 * M.rooms.course), tallest:headOf(M, room, most).height };
}
/** Light does not reach far up: a material that is lost in the dark towards the top of the room. top is shared, and moves with the height. */
export function dim(mat, top) {
  mat.onBeforeCompile = s => { s.uniforms.uTop = top; s.vertexShader = 'varying float vUp;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvec4 upW = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nupW = instanceMatrix * upW;\n#endif\nvUp = (modelMatrix * upW).y;');
    s.fragmentShader = 'varying float vUp;\nuniform float uTop;\n' + s.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb *= mix(1.0, 0.18, smoothstep(2.8, max(uTop, 5.0), vUp));\n#include <tonemapping_fragment>'); };
  return mat;
}
/** A rib under the vault: points along it, square across. */
function ribGeo(P, wide, drop) {
  const V = [], quad = (a, b, c, d) => V.push(...a, ...b, ...c, ...a, ...c, ...d), dx = P[P.length - 1][0] - P[0][0], dz = P[P.length - 1][2] - P[0][2], l = Math.hypot(dx, dz) || 1, sx = -dz / l * wide / 2, sz = dx / l * wide / 2;
  const at = (p, s, d) => [p[0] + sx * s, p[1] - d, p[2] + sz * s];
  for (let i = 0; i < P.length - 1; i++) { const p = P[i], q = P[i + 1]; quad(at(p, -1, drop), at(q, -1, drop), at(q, 1, drop), at(p, 1, drop)); for (const s of [-1, 1]) quad(at(p, s, 0), at(q, s, 0), at(q, s, drop), at(p, s, drop)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.computeVertexNormals(); return g;
}

export function raise({ room, M, spec, sides, walls, doors, rng, glow }) {
  const { band, tallest } = bandOf(M, room), S = M.structures[room.long ? 4 : room.sides], top = { value:tallest }, more = tallest - band, course = M.rooms.course;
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

  // overhead: ceilingAt is a share of the height at every point, so it is built one metre tall and stretched
  const vault = new THREE.Group(), shell = new THREE.Group(), cross = new THREE.Group(), C = cornersOf(room), at = (x, z) => ceilingAt(M, room, 1, x, z), wood = stone({}), lid = stone({ color:new THREE.Color(spec.back || 0x0a0810).multiplyScalar(0.8) }); vault.add(shell, cross);
  if (S.vault === 'beams') {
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

  return { vault, band, tallest,
    /** Put everything where a room this tall has it. bent: how much further the dial lifts the vault. */
    set(h, bent = 0) {
      top.value = h; for (const g of rises) { g.position.y = h - more; g.visible = h > band + 0.01; }
      for (const { m, y } of lines) { const k = clamp((h - y) / 0.35, 0, 1); m.visible = k > 0; m.scale.z = 0.3 + k * 0.7; }
      const H = h * (1 + bent); shell.scale.y = H; cross.position.y = H * (1 - S.crown);
    } };
}
