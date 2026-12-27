/* Just enough of three.js for the bodies of view-3d/figures.js to stand and move without a browser, so that tests can measure them.
 *   import { bodies } from '../tools/small-three.js';   const { make } = await bodies();      // figures.js, with this file in the place of three
 * The joints are real: groups, turns, matrices, in the order and the signs of three.js r128. Shapes and materials are empty.
 */
import { register } from 'node:module';

export async function bodies() {
  register('data:text/javascript,' + encodeURIComponent(`export const resolve = (name, at, next) => name === 'three' ? { url:${JSON.stringify(import.meta.url)}, shortCircuit:true } : next(name, at);`));
  return import('../view-3d/figures.js');
}

export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(v) { return this.set(v.x, v.y, v.z); } clone() { return new Vector3(this.x, this.y, this.z); } toArray() { return [this.x, this.y, this.z]; }
  add(v) { return this.set(this.x + v.x, this.y + v.y, this.z + v.z); } sub(v) { return this.set(this.x - v.x, this.y - v.y, this.z - v.z); } multiplyScalar(k) { return this.set(this.x * k, this.y * k, this.z * k); } setScalar(k) { return this.set(k, k, k); } negate() { return this.multiplyScalar(-1); }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; } length() { return Math.sqrt(this.dot(this)); } normalize() { return this.multiplyScalar(1 / (this.length() || 1)); } crossVectors(a, b) { return this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
  applyQuaternion({ x:X, y:Y, z:Z, w }) { const { x, y, z } = this, a = w * x + Y * z - Z * y, b = w * y + Z * x - X * z, c = w * z + X * y - Y * x, d = -X * x - Y * y - Z * z; return this.set(a * w - d * X - b * Z + c * Y, b * w - d * Y - c * X + a * Z, c * w - d * Z - a * Y + b * X); }
  applyMatrix4({ elements:e }) { const { x, y, z } = this; return this.set(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); }
  setFromMatrixPosition({ elements:e }) { return this.set(e[12], e[13], e[14]); }
}
export class Vector2 { constructor(x, y) { this.x = x; this.y = y; } }

const turn = (x, y, z, w) => ({ x, y, z, w }), times = (a, b) => turn(a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y, a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z, a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x, a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z), half = { X:a => turn(Math.sin(a / 2), 0, 0, Math.cos(a / 2)), Y:a => turn(0, Math.sin(a / 2), 0, Math.cos(a / 2)), Z:a => turn(0, 0, Math.sin(a / 2), Math.cos(a / 2)) };
export class Quaternion {
  constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
  put(q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; this.changed?.(); return this; } copy(q) { return this.put(q); } clone() { return new Quaternion(this.x, this.y, this.z, this.w); }
  multiply(q) { return this.put(times(this, q)); } premultiply(q) { return this.put(times(q, this)); } invert() { return this.put(turn(-this.x, -this.y, -this.z, this.w)); }
  angleTo(q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); }
  setFromAxisAngle(v, a) { const s = Math.sin(a / 2); return this.put(turn(v.x * s, v.y * s, v.z * s, Math.cos(a / 2))); }
  setFromUnitVectors(a, b) { let r = a.dot(b) + 1, q; if (r < 1e-6) q = Math.abs(a.x) > Math.abs(a.z) ? turn(-a.y, a.x, 0, 0) : turn(0, -a.z, a.y, 0); else q = turn(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x, r); const n = Math.hypot(q.x, q.y, q.z, q.w); return this.put(turn(q.x / n, q.y / n, q.z / n, q.w / n)); }
  setFromRotationMatrix({ elements:e }) {
    const [a, d, g, , b, f, h, , c, i, k] = e, t = a + f + k; let s;                                   // rows: a b c, d f i, g h k
    if (t > 0) { s = 0.5 / Math.sqrt(t + 1); return this.put(turn((h - i) * s, (c - g) * s, (d - b) * s, 0.25 / s)); }
    if (a > f && a > k) { s = 2 * Math.sqrt(1 + a - f - k); return this.put(turn(0.25 * s, (b + d) / s, (c + g) / s, (h - i) / s)); }
    if (f > k) { s = 2 * Math.sqrt(1 + f - a - k); return this.put(turn((b + d) / s, 0.25 * s, (i + h) / s, (c - g) / s)); }
    s = 2 * Math.sqrt(1 + k - a - f); return this.put(turn((c + g) / s, (i + h) / s, 0.25 * s, (d - b) / s));
  }
  slerp(b, k) {
    if (k === 0) return this; if (k === 1) return this.put(b); let c = this.x * b.x + this.y * b.y + this.z * b.z + this.w * b.w, m = 1; if (c < 0) { c = -c; m = -1; } if (c >= 1) return this;
    const s = Math.sqrt(1 - c * c), a = Math.atan2(s, c), p = s < 1e-8 ? 1 - k : Math.sin((1 - k) * a) / s, q = (s < 1e-8 ? k : Math.sin(k * a) / s) * m; return this.put(turn(this.x * p + b.x * q, this.y * p + b.y * q, this.z * p + b.z * q, this.w * p + b.w * q));
  }
}
/** Three angles that a turn is made of. They and the quaternion of the same object always agree. */
class Euler {
  constructor(q) { Object.assign(this, { q, a:0, b:0, c:0, kind:'XYZ' }); q.changed = () => this.read(); }
  get x() { return this.a; } get y() { return this.b; } get z() { return this.c; } get order() { return this.kind; } set x(v) { this.a = v; this.write(); } set y(v) { this.b = v; this.write(); } set z(v) { this.c = v; this.write(); } set order(v) { this.kind = v; this.write(); }
  set(x, y, z) { this.a = x; this.b = y; this.c = z; this.write(); return this; } copy({ x, y, z }) { return this.set(x, y, z); } clone() { return { x:this.a, y:this.b, z:this.c }; }
  write() { const at = { X:this.a, Y:this.b, Z:this.c }, q = [...this.kind].map(n => half[n](at[n])).reduce(times); Object.assign(this.q, q); }
  read() { if (this.kind !== 'XYZ') return; const e = new Matrix4().compose(new Vector3(), this.q, new Vector3(1, 1, 1)).elements, y = Math.asin(Math.max(-1, Math.min(1, e[8]))), flat = Math.abs(e[8]) < 0.9999999; this.b = y; this.a = flat ? Math.atan2(-e[9], e[10]) : Math.atan2(e[6], e[5]); this.c = flat ? Math.atan2(-e[4], e[0]) : 0; }
}
export class Matrix4 {
  constructor() { this.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
  compose(p, { x, y, z, w }, s) { this.elements = [(1 - 2 * (y * y + z * z)) * s.x, 2 * (x * y + w * z) * s.x, 2 * (x * z - w * y) * s.x, 0, 2 * (x * y - w * z) * s.y, (1 - 2 * (x * x + z * z)) * s.y, 2 * (y * z + w * x) * s.y, 0, 2 * (x * z + w * y) * s.z, 2 * (y * z - w * x) * s.z, (1 - 2 * (x * x + y * y)) * s.z, 0, p.x, p.y, p.z, 1]; return this; }
  makeBasis(a, b, c) { this.elements = [a.x, a.y, a.z, 0, b.x, b.y, b.z, 0, c.x, c.y, c.z, 0, 0, 0, 0, 1]; return this; }
  multiplyMatrices({ elements:a }, { elements:b }) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3]; this.elements = o; return this; }
  copy({ elements }) { this.elements = [...elements]; return this; }
  /** Only for what joints make: turns, sizes and places. The last row stays 0 0 0 1. */
  invert() { const [a, b, c, , d, e, f, , g, h, i, , x, y, z] = this.elements, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, k = 1 / (a * A + b * B + c * C), m = [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map(v => v * k); this.elements = [m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, -(m[0] * x + m[3] * y + m[6] * z), -(m[1] * x + m[4] * y + m[7] * z), -(m[2] * x + m[5] * y + m[8] * z), 1]; return this; }
}
export class Object3D {
  constructor() { this.position = new Vector3(); this.quaternion = new Quaternion(); this.rotation = new Euler(this.quaternion); this.scale = new Vector3(1, 1, 1); this.matrix = new Matrix4(); this.matrixWorld = new Matrix4(); this.children = []; this.userData = {}; this.parent = null; }
  add(...all) { for (const o of all) { o.parent?.remove(o); o.parent = this; this.children.push(o); } return this; } remove(...all) { for (const o of all) { this.children = this.children.filter(c => c !== o); o.parent = null; } return this; }
  traverse(f) { f(this); for (const c of this.children) c.traverse(f); } updateMatrix() { this.matrix.compose(this.position, this.quaternion, this.scale); }
  updateMatrixWorld() { this.updateMatrix(); if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); else this.matrixWorld = this.matrix; for (const c of this.children) c.updateMatrixWorld(); }
  worldToLocal(v) { this.updateWorldMatrix(); return v.applyMatrix4(new Matrix4().copy(this.matrixWorld).invert()); }
  getWorldPosition(v) { this.updateWorldMatrix(); return v.setFromMatrixPosition(this.matrixWorld); } updateWorldMatrix() { this.parent?.updateWorldMatrix(); this.updateMatrix(); this.matrixWorld = this.parent ? new Matrix4().multiplyMatrices(this.parent.matrixWorld, this.matrix) : this.matrix; }
}
export class Group extends Object3D { constructor() { super(); this.isGroup = true; } }
export class Mesh extends Object3D { constructor(geometry, material) { super(); Object.assign(this, { geometry, material, isMesh:true }); } }

// shapes and paint, with nothing in them
export class BufferGeometry { constructor() { const none = { array:[], count:0 }; this.attributes = { position:none, normal:none }; } setAttribute() { return this; } translate() { return this; } rotateZ() { return this; } computeVertexNormals() {} clone() { return this; } applyMatrix4() { return this; } dispose() {} }
export { BufferGeometry as BoxGeometry, BufferGeometry as ExtrudeGeometry, BufferGeometry as CylinderGeometry, BufferGeometry as ConeGeometry, BufferGeometry as IcosahedronGeometry, BufferGeometry as OctahedronGeometry, BufferGeometry as DodecahedronGeometry, BufferGeometry as SphereGeometry, BufferGeometry as TorusGeometry };
export class Float32BufferAttribute {}
export class Shape { moveTo() {} lineTo() {} }
export class Color { lerp() { return this; } }
export class MeshStandardMaterial { constructor(o) { Object.assign(this, o); } }
export const DoubleSide = 2;
