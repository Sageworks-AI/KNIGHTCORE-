/* The mark on the floor of a cleared room (core/waypoints.js), as light laid into a dark line. Its shape is markOf: the sides of the room, each running on past its corner.
 *   parent.add(inlay(room));                  // grow: in a room drawn this many times as large. y: how high up, wide: how wide its lines are, in metres
 *   const marks = waymarks(id => ways.has(id));      marks.watch(room, parent);  marks.draw();      // on every frame: it comes when the room is cleared. marks.clear() forgets them
 * It lies over what a fight leaves on the floor and under the outline of a trap that warns. It lies still and is there or not, so it needs no motion. The dark round it keeps it readable on a bright floor and on lava.
 */
import * as THREE from 'three';
import { innerRadius } from '../core/room.js';
import { markOf } from '../core/waypoints.js';

function strokes(lines, wide, grow) {
  const P = []; for (const [a, b] of lines) {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ex = dx / L * wide / 2, ez = dz / L * wide / 2, at = (p, u, v) => [p[0] * grow + ex * u - ez * v, 0, p[1] * grow + ez * u + ex * v], q = [at(a, -1, 1), at(a, -1, -1), at(b, 1, 1), at(b, 1, -1)];
    for (const i of [0, 2, 1, 1, 2, 3]) P.push(...q[i]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return g;
}
export function inlay(room, { grow = 1, y = 0.084, wide = Math.max(0.12, innerRadius(room) * 0.02) } = {}) {
  const g = new THREE.Group(), L = markOf(room); [[0x07060c, wide * 2.2, 0], [0xc9f2e6, wide, 0.006]].forEach(([color, w, up]) => { const m = new THREE.Mesh(strokes(L, w, grow), new THREE.MeshBasicMaterial({ color, side:THREE.DoubleSide, toneMapped:false, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2 })); m.position.y = up; m.renderOrder = up ? 0.6 : 0.5; g.add(m); }); g.position.y = y; return g;
}
export function waymarks(cleared) {
  let wait = []; return { watch(room, parent, how) { wait.push({ room, parent, how }); }, clear() { wait = []; }, draw() { if (wait.length) wait = wait.filter(w => !(cleared(w.room.id) && w.parent.add(inlay(w.room, w.how)))); } };
}
