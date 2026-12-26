/* The objects of a furnished room (core/objects.js), as blocks in the material of its walls.
 *   const things = stand({ room, M, look, lamp, glow });  hall.add(things.root);  things.set(height);
 * set() takes what hangs under the roof up with the ceiling. things.flames are the fires in bowls, as { f, h, x, p }, to be moved as torches are.
 * What stands or lies is one mesh for each shape of block, however many objects there are. Those on a wall ({ g, s }, with the wall) and those that hang are apart, so that they can go when their wall or the roof goes.
 * No lamp is added. Without metrics (M) a room has no roof to hang from and low walls, so only what stands or lies is there.
 */
import * as THREE from 'three';
import { WALLS } from '../core/looks.js';
import { ceilingAt } from '../core/measure.js';
import { blocksOf, fireOf, paintOf } from '../core/objects.js';
import { mkRng } from '../core/rng.js';
import { fromWall, wallsOf } from '../core/room.js';
import { blocks, glowTex, matter } from './blocks.js';

const own = new THREE.Object3D(), part = new THREE.Object3D(), M4 = new THREE.Matrix4(), E = new THREE.Euler();
/** Blocks of one object, turned and put where it is in the room. up: the height its foot is drawn at. */
function placed(room, o, look, up) {
  own.position.set(o.x, up, o.z); own.rotation.set(0, o.turn, 0); own.updateMatrix();
  return blocksOf(room, o).map(b => { part.position.set(b.x, b.y, b.z); part.rotation.set(b.rx || 0, b.ry || 0, b.rz || 0); part.updateMatrix(); M4.multiplyMatrices(own.matrix, part.matrix); E.setFromRotationMatrix(M4);
    return { x:M4.elements[12], y:M4.elements[13], z:M4.elements[14], w:b.w, h:b.h, d:b.d, rx:E.x, ry:E.y, rz:E.z, tint:b.tint, shape:b.shape, color:paintOf(room, look, b.paint) }; });
}
export function stand({ room, M, look, lamp, glow = {}, shadows = false }) {
  const root = new THREE.Group(), wall = WALLS[look.walls], flames = [], hung = [], rng = mkRng(room.seed + 77);
  const mesh = (parts, into) => { for (const shape of ['box', 'column']) { const some = parts.filter(p => p.shape === shape); if (!some.length) continue; const m = blocks(some, { shape, color:wall.color }, matter({ rough:wall.rough ?? 0.9, shape:shape === 'column' ? shape : '' }, glow), rng); m.castShadow = shadows; into.add(m); } };
  const fire = (o, into, y, x, z) => { const up = fireOf(o); if (up === null) return; const c = lamp.clone(), k = o.on === 'roof' ? 0.58 : o.size;
    const f = new THREE.Mesh(new THREE.ConeGeometry(k * 0.3, k * 0.95, 7), new THREE.MeshBasicMaterial({ color:c.clone().lerp(new THREE.Color('#fff'), 0.4), toneMapped:false })); f.position.set(x, y + up + k * 0.3, z);
    const h = new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex, color:c, transparent:true, opacity:0.7, blending:THREE.AdditiveBlending, depthWrite:false })); h.position.copy(f.position); h.scale.setScalar(1.15); into.add(f, h); flames.push({ f, h, x, p:o.x * 3 + o.z }); };
  const W = wallsOf(room), onWalls = [], low = []; for (const o of room.objects || []) {
    if (o.on === 'roof') { if (!M) continue; const g = new THREE.Group(); g.position.set(o.x, 0, o.z); mesh(placed(room, o, look, 0).map(p => ({ ...p, x:p.x - o.x, z:p.z - o.z })), g); fire(o, g, 0, 0, 0); root.add(g); hung.push({ g, o }); }
    else if (o.on === 'wall') { if (!M) continue; const g = new THREE.Group(); mesh(placed(room, o, look, o.y), g); root.add(g); onWalls.push({ g, s:W.reduce((p, q) => fromWall(q, o.x, o.z) < fromWall(p, o.x, o.z) ? q : p) }); }
    else { low.push(...placed(room, o, look, 0)); fire(o, root, 0, o.x, o.z); }
  }
  mesh(low, root);
  return { root, flames, onWalls, hung:hung.map(q => q.g), set(H) { for (const { g, o } of hung) g.position.y = ceilingAt(M, room, H, o.x, o.z); } };
}
