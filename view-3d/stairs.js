/* The stair in a room that has one: a ring of stone with steps going down into it, or steps winding up out of it.
 *   const well = stairwell(room);  parent.add(well.root);  well.draw();      // draw() reads room.stair.open
 * Shut, a way down is under a lid. Open, light stands in it.
 */
import * as THREE from 'three';

export function stairwell(room) {
  const { x, z, down } = room.stair, root = new THREE.Group(), R = 1.05, stone = c => new THREE.MeshStandardMaterial({ color:c, roughness:0.9 }); root.position.set(x, 0, z);
  const put = (geo, mat, px = 0, py = 0, pz = 0, turn = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.rotation.y = turn; m.castShadow = m.receiveShadow = true; root.add(m); return m; };
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; put(new THREE.BoxGeometry(0.24, 0.2 + i % 3 * 0.02, 0.46), stone(0x8a8296), Math.cos(a) * (R + 0.12), 0.12, Math.sin(a) * (R + 0.12), -a); }
  const disc = (r, c, y) => put(new THREE.CylinderGeometry(r, r, 0.02, 24), new THREE.MeshBasicMaterial({ color:c }), 0, y);
  if (down) [[R, 0x4a4256, 0.1], [R * 0.8, 0x2c2636, 0.112], [R * 0.6, 0x17131f, 0.124], [R * 0.4, 0x040308, 0.136]].forEach(([r, c, y]) => disc(r, c, y));    // each step darker than the last
  else { disc(R, 0x2c2636, 0.1); put(new THREE.CylinderGeometry(0.1, 0.12, room.height, 8), stone(0x6a6278), 0, room.height / 2); const n = Math.ceil(room.height / 0.26); for (let i = 0; i < n; i++) { const a = i * 0.5; put(new THREE.BoxGeometry(0.85, 0.1, 0.34), stone(0x8a8296), Math.cos(a) * 0.5, 0.2 + i * 0.26, Math.sin(a) * 0.5, -a); } }
  const lid = new THREE.Group(); root.add(lid); if (down) { const m = put(new THREE.CylinderGeometry(R, R, 0.1, 24), stone(0x4c3a28), 0, 0.2), bar = [-0.5, 0, 0.5].map(q => put(new THREE.BoxGeometry(Math.sqrt(R * R - q * q) * 2, 0.05, 0.12), stone(0x2a2430), 0, 0.27, q)); lid.add(m, ...bar); }
  const H = room.height * 0.95, light = put(new THREE.CylinderGeometry(R * 0.92, R * 0.92, H, 24, 1, true), new THREE.MeshBasicMaterial({ color:0xffdf9a, transparent:true, opacity:0.2, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide }), 0, H / 2); light.castShadow = light.receiveShadow = false;
  let was = null; const draw = () => { if (was === room.stair.open) return false; was = room.stair.open; light.visible = was; lid.visible = !was; return true; };
  draw(); return { root, draw };
}
