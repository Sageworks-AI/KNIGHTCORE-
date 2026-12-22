/* Turns the block lists of core/looks.js into three.js meshes, and paints the two textures everything shares. */
import * as THREE from 'three';
import { mkRng } from '../core/rng.js';

export let grainTex, glowTex;

// One draw call per wall or floor, however many blocks it has
const SHAPES = {
  box:    () => new THREE.BoxGeometry(1,1,1),
  column: () => new THREE.CylinderGeometry(0.5,0.5,1,6),
  shard:  () => new THREE.CylinderGeometry(0.06,0.5,1,5),
  pebble: () => new THREE.IcosahedronGeometry(0.5,0),
};
export function blocks(parts, spec, mat, rng) {
  const mesh = new THREE.InstancedMesh(SHAPES[spec.shape||'box'](), mat, parts.length);
  const o = new THREE.Object3D(), c = new THREE.Color();
  parts.forEach((p,i) => {
    o.position.set(p.x,p.y,p.z); o.scale.set(p.w,p.h,p.d);
    o.rotation.set(p.rx||0,p.ry||0,p.rz||0); o.updateMatrix(); mesh.setMatrixAt(i,o.matrix);
    c.set(p.color??spec.color).multiplyScalar(1 + (rng()-0.5)*2*p.tint);
    c.offsetHSL((rng()-0.5)*0.02,0,0); mesh.setColorAt(i,c);
  });
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  return mesh;
}
export const matter = (spec, extra) => new THREE.MeshStandardMaterial({ color:0xffffff, roughness:spec.rough, metalness:0.03,
  map:grainTex, bumpMap:grainTex, bumpScale:0.012, flatShading:!!spec.shape, ...extra });

export function makeTexture(draw, size=128) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}


/** Paint the grain of stone and the glow of a flame. Call once, before anything is built. */
export function makeTextures() {
  const r = mkRng(7);
  grainTex = makeTexture((g,s) => {
    g.fillStyle = '#ddd'; g.fillRect(0,0,s,s);
    for (let i=0;i<2600;i++) { const v = 150+r()*105|0; g.fillStyle = `rgba(${v},${v},${v},.5)`;
      g.fillRect(r()*s, r()*s, 1+r()*9, 1+r()*2); }
  });
  glowTex = makeTexture((g,s) => {
    const q = g.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);
    q.addColorStop(0,'rgba(255,255,255,1)'); q.addColorStop(.18,'rgba(255,255,255,.55)'); q.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle = q; g.fillRect(0,0,s,s);
  });
}

/** Wall blocks cut back to the sides of these doors, so that nothing pokes into an opening. */
export function openFor(doors, parts) {
  for (const { at, width, height } of doors) parts = parts.flatMap(p => {
    const a = p.x - p.w / 2, b = p.x + p.w / 2, l = at - width / 2, r = at + width / 2;
    if (b <= l || a >= r || p.y - p.h / 2 >= height) return [p];
    return [[a, l], [r, b]].filter(([from, to]) => to - from > 0.03).map(([from, to]) => ({ ...p, x:(from + to) / 2, w:to - from }));
  });
  return parts;
}
/** A doorway in a wall: the dark beyond, two posts and a lintel, placed along the wall the way blocks are. */
export function doorway(door, wall) {
  const { at, width, height } = door, k = Math.min(1, width / 3 + 0.25), stone = shape => matter({ rough:wall.rough, shape }, { color:new THREE.Color(wall.color).multiplyScalar(0.62) });
  const put = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
  return [put(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ color:0x030205 }), at, height / 2, 0.012),
    ...[-1, 1].map(s => put(new THREE.CylinderGeometry(0.26 * k, 0.34 * k, height + 0.1, 8), stone(1), at + s * (width / 2 + 0.1 * k), height / 2 + 0.05, 0.16 * k)),
    put(new THREE.BoxGeometry(width + 0.9 * k, 0.42 * k, 0.5 * k), stone(), at, height + 0.25 * k, 0.16 * k)];
}
