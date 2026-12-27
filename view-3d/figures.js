/* Figures: the bodies of the knights and monsters, built from simple shapes (three.js r128).
 *   const f = make(def, { tall, size });  scene.add(f.root);  f.pose(state, dt);      // tall: a knight's height in metres, size: a monster's, as a multiple
 * A def out of a pack (packs.js) may borrow one of these bodies in its own size and colours, or bring a function that makes one. docs/14-packs.md writes down what that must give back: it is what make gives back here.
 * f.k is how much larger than drawn it stands. The height a monster floats at is never scaled.
 * Every figure faces +x. state: { time, moving, v (m/s), fwd, lat (-1 to 1), y, crouch, dash, brace, act:{move,p,wind}, hurt, fallen, open, coreOff, tech, guard }
 * act.cuts are the swing angles from roster.js; the sword arm is aimed along them, so blade and arc agree.
 * A monster's plain attack has act.limbs, the limbs that make it, and act.R, how far they reach. pointOf below says where a cut is at every angle, and both the tip of the limb and the arc of light are put there.
 * A knight's feet, if state has them: { lead:'left'|'right', deg }, the foot in front and the line from the back foot to it, 0 straight at the foe, 90 square to it. Without them the left foot leads.
 * With joined:true the pose is corrected as one connected body (joined.js), and without it not at all. It then reads slide:{ left, far, fast }, the push that runs: seconds left, metres, and whether it is a rush, and flight, the seconds a jump lasts.
 * Knights also have blades, [{ g, from, reach, half, bend }], along +x of g, and limbs, [[from, to, r0, r1]], places on the body with its thickness there, for auras to lie on.
 * act.p runs 0 to 1 over the skill; act.wind is the moment the blow lands.
 * Two cores show on every knight: the element core in the chest, the ether core at the belt.
 */
import * as T from 'three';
import { byId, feelOf } from '../core/roster.js';
import { joined } from './joined.js';

export const ETHER = '#4db8ff';
// deeper versions of the element colours: under torchlight the pale ones all turn white
export const GLOW = { lightning:'#3aa8ff', fire:'#ff5210', wind:'#18cdb4', earth:'#e89a10', water:'#1f7dff', ice:'#8d9dff', nature:'#3fbf4a', void:'#a136ff' };
const EL = Object.fromEntries(Object.entries(GLOW).map(([k, color]) => [k, { color }]));
const mix = (a, b, k) => new T.Color(a).lerp(new T.Color(b), k);
const mat = (c, o) => new T.MeshStandardMaterial({ color:c, roughness:0.55, metalness:0.25, flatShading:true, ...o });
const lit = (c, k = 1.1) => new T.MeshStandardMaterial({ color:mix(c, '#000', 0.55), emissive:new T.Color(c), emissiveIntensity:k, roughness:0.35, flatShading:true });
const G = (parent, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; };
function put(parent, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
}
// a box with cut corners, so edges catch the torchlight
function bev(w, h, d, b = 0.03) {
  const s = new T.Shape(), x = w / 2 - b, y = h / 2 - b;
  s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y);
  const g = new T.ExtrudeGeometry(s, { depth:Math.max(0.005, d - 2 * b), bevelEnabled:true, bevelSize:b, bevelThickness:b, bevelSegments:1 });
  g.translate(0, 0, -(d - 2 * b) / 2); return g;
}
const cyl = (a, b, h, n = 8) => new T.CylinderGeometry(a, b, h, n);
const cone = (r, h, n = 6) => new T.ConeGeometry(r, h, n);
const ico = (r, k = 0) => new T.IcosahedronGeometry(r, k);
const oct = r => new T.OctahedronGeometry(r, 0);
function flat(points, depth) {                     // a flat plate cut to an outline, for blades and wings
  const s = new T.Shape(points.map(p => new T.Vector2(p[0], p[1])));
  const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled:true, bevelSize:0.012, bevelThickness:0.012, bevelSegments:1 }); g.translate(0, 0, -depth / 2); return g;
}
/** A hammered plate: eight-sided rings stacked bottom to top, each [y, front, back, half-width]. The front has a ridge, so blows and light slide off it. */
const RING = [[1,0],[0.66,0.62],[0.06,1],[-0.68,0.72],[-1,0],[-0.68,-0.72],[0.06,-1],[0.66,-0.62]];
function plate(rows, from = 0, to = 8) {
  const P = [], at = (r, i) => { const [x, z] = RING[(i + 8) % 8]; return [x * (x > 0 ? r[1] : r[2]), r[0], z * r[3]]; }, quad = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let k = 0; k < rows.length - 1; k++) for (let i = from; i < to; i++) quad(at(rows[k], i + 1), at(rows[k], i), at(rows[k + 1], i), at(rows[k + 1], i + 1));
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}
const ease = t => t * t * (3 - 2 * t), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;

/** Where a cut passes at angle a (degrees), r metres out: x ahead of the body, z to its right, y above the middle of the arc. at turns it round the body. */
export function pointOf(c, a, r, out = new T.Vector3()) {
  const q = a * Math.PI / 180, f = c.roll * Math.PI / 180, t = (c.at || 0) * Math.PI / 180, x = Math.cos(q) * r, z = Math.sin(q) * Math.cos(f) * r;
  return out.set(x * Math.cos(t) - z * Math.sin(t), Math.sin(q) * Math.sin(f) * r, x * Math.sin(t) + z * Math.cos(t));
}
/** How high the middle of a monster's arc is: half of it, but never above what a knight's body can meet. Those who float come down to strike. */
export const strikeAt = (tall, fly, low) => fly > 1 ? fly * 0.5 : Math.min(1.5, tall * 0.5 + fly) * (low ? 0.45 : 1);

// ── weapons. The grip is at 0,0 and the blade runs along +x ──
const WEAPONS = {
  Greatsword(g, m) {
    put(g, cyl(0.03, 0.03, 0.42), m.leather, -0.08, 0, 0, 0, 0, Math.PI / 2); put(g, oct(0.065), m.trim, -0.32, 0, 0);
    put(g, bev(0.09, 0.52, 0.1, 0.025), m.trim, 0.16);
    put(g, flat([[0.18,-0.13],[1.35,-0.11],[1.72,0],[1.35,0.11],[0.18,0.13]], 0.035), m.steel);
    put(g, flat([[0.24,-0.028],[1.3,-0.022],[1.45,0],[1.3,0.022],[0.24,0.028]], 0.062), m.glow);
    return 1.7; },
  'Slab blade'(g, m) {
    put(g, cyl(0.035, 0.035, 0.44), m.leather, -0.08, 0, 0, 0, 0, Math.PI / 2); put(g, bev(0.12, 0.12, 0.12), m.trim, -0.32);
    put(g, flat([[0.16,-0.1],[0.3,-0.2],[1.5,-0.2],[1.5,0.2],[1.28,0.24],[0.3,0.2],[0.16,0.1]], 0.09), m.steel);
    for (const x of [0.5, 0.85, 1.2]) put(g, bev(0.12, 0.16, 0.15, 0.02), m.glow, x);
    return 1.5; },
  'Sword and shield'(g, m) { sword(g, m, 1.08, 0.055); return 1.08; },
  'Dual blades'(g, m) { sword(g, m, 0.98, 0.045); return 0.98; },
  'Long thin blade'(g, m) {
    put(g, cyl(0.02, 0.02, 0.3), m.leather, -0.06, 0, 0, 0, 0, Math.PI / 2); put(g, cyl(0.07, 0.07, 0.02), m.trim, 0.1, 0, 0, 0, 0, Math.PI / 2);
    put(g, flat([[0.1,-0.022],[0.8,0.005],[1.35,0.1],[0.8,0.05],[0.1,0.022]], 0.012), m.steel);
    put(g, flat([[0.12,-0.032],[0.8,-0.006],[1.3,0.085],[0.8,0.01],[0.12,-0.018]], 0.018), m.glow);
    return 1.35; },
  'Short curved blade'(g, m) {
    put(g, cyl(0.022, 0.022, 0.2), m.leather, -0.03, 0, 0, 0, 0, Math.PI / 2);
    put(g, flat([[0.08,-0.03],[0.3,-0.07],[0.55,-0.04],[0.78,0.12],[0.5,0.07],[0.3,0.04],[0.08,0.04]], 0.018), m.steel);
    put(g, flat([[0.1,-0.045],[0.3,-0.088],[0.56,-0.055],[0.8,0.125],[0.54,-0.02],[0.3,-0.05]], 0.026), m.glow);
    return 0.8; }
};
function sword(g, m, L, w) {
  put(g, cyl(0.024, 0.024, 0.2), m.leather, -0.02, 0, 0, 0, 0, Math.PI / 2); put(g, oct(0.045), m.trim, -0.15); put(g, bev(0.05, 0.28, 0.06, 0.015), m.trim, 0.1);
  put(g, flat([[0.12,-w],[L - 0.16,-w * 0.8],[L,0],[L - 0.16,w * 0.8],[0.12,w]], 0.02), m.steel);
  put(g, flat([[0.14,-0.014],[L - 0.2,-0.012],[L - 0.1,0],[L - 0.2,0.012],[0.14,0.014]], 0.036), m.glow);
}

// ── poses: torso yaw/lean, right arm (shoulder, out, elbow, wrist), left arm, crouch, whole-body spin ──
// blade angle = shoulder + elbow + wrist, measured up from straight ahead
const REST = {
  heavy:  { yaw:-0.25, lean:0.06, rs:0.95, ra:0.25, re:0.9, rw:0.75, ls:0.35, la:0.3, le:0.55, low:0.1 },
  shield: { yaw:0.3, lean:0.1, rs:0.35, ra:0.3, re:0.85, rw:-0.35, ls:0.75, la:0.1, le:0.85, low:0.18 },
  dual:   { yaw:0, lean:0.14, rs:0.35, ra:0.4, re:0.7, rw:-0.75, ls:0.35, la:0.4, le:0.7, lw:-0.45, low:0.2 },
  light:  { yaw:-0.5, lean:0.34, rs:-0.45, ra:0.35, re:0.25, rw:-0.1, ls:0.7, la:0.25, le:0.9, low:0.36 }
};
// the guards of the sword (GUARDS in roster.js), as arms and weight. Blade angle is shoulder + elbow + wrist, up from straight ahead
const STANCE = {
  high:    { yaw:-0.15, lean:-0.08, rs:2.35, ra:-0.1, re:0.75, rw:-1.1, ls:2.25, la:-0.15, le:0.8, low:0.22 },
  side:    { yaw:-0.6, lean:0.02, rs:1.0, ra:0.55, re:1.35, rw:-0.5, ls:1.15, la:-0.5, le:0.95, low:0.24 },
  middle:  { yaw:-0.25, lean:0.1, rs:0.75, ra:-0.12, re:0.65, rw:-0.8, ls:0.85, la:-0.25, le:0.7, low:0.26 },
  low:     { yaw:-0.2, lean:0.16, rs:0.55, ra:-0.05, re:0.25, rw:-1.35, ls:0.65, la:-0.2, le:0.35, low:0.34 },
  tail:    { yaw:-0.95, lean:0.12, rs:-0.35, ra:0.3, re:0.15, rw:-2.5, ls:0.55, la:-0.55, le:0.4, low:0.42 },
  hanging: { yaw:-0.3, lean:0.06, rs:2.05, ra:0.1, re:0.65, rw:-3.15, ls:1.9, la:-0.3, le:0.8, low:0.3 },
  close:   { yaw:-0.75, lean:0.2, rs:-0.15, ra:0.1, re:1.5, rw:-1.45, ls:0.45, la:-0.35, le:1.2, low:0.4 },
  press:   { yaw:0.35, lean:0.5, rs:0.95, ra:-0.55, re:0.35, rw:-1.7, ls:-0.7, la:0.75, le:0.3, low:0.98 }
};
const MOVES = {   // [at the top of the wind-up, as the blow lands]
  strike: [{ yaw:-0.9, lean:-0.05, rs:1.5, ra:0.9, re:0.8, rw:0.2, low:0.15 }, { yaw:0.7, lean:0.25, rs:1.2, ra:-0.1, re:0.1, rw:-1.5, low:0.3 }],
  cleave: [{ yaw:-1.35, lean:0, rs:1.4, ra:0.5, re:0.2, rw:-1.4, ls:1.2, la:-0.4, le:0.4, low:0.25 }, { yaw:1.25, lean:0.2, rs:1.45, ra:0.1, re:0.05, rw:-1.5, ls:1.2, la:-0.4, le:0.4, low:0.4 }],
  slam:   [{ yaw:-0.1, lean:-0.25, rs:2.7, ra:-0.05, re:0.3, rw:-0.5, ls:2.6, la:-0.15, le:0.3, low:0 }, { yaw:0.1, lean:0.75, rs:1.15, ra:-0.05, re:0.05, rw:-1.6, ls:1.15, la:-0.2, le:0.1, low:0.6 }],
  thrust: [{ yaw:-0.8, lean:0.1, rs:-0.3, ra:0.3, re:1.7, rw:-1.4, ls:0.9, la:0, le:0.4, low:0.4 }, { yaw:0.5, lean:0.45, rs:1.5, ra:0, re:0.05, rw:-1.55, ls:-0.5, la:0.5, le:0.4, low:0.55 }],
  cross:  [{ yaw:0.9, lean:0.05, rs:1.3, ra:-0.6, re:0.9, rw:-0.4, ls:1.4, la:0.8, le:0.5, lw:0.2, low:0.2 }, { yaw:-0.9, lean:0.3, rs:1.3, ra:0.8, re:0, rw:-1.4, ls:1.4, la:-0.1, le:0.1, lw:-1.5, low:0.35 }],
  spin:   [{ yaw:-0.7, lean:0.2, rs:1.3, ra:0.9, re:0.2, rw:-1.4, ls:1.2, la:0.9, le:0.2, low:0.5, spin:0 }, { yaw:0.3, lean:0.2, rs:1.4, ra:1.2, re:0, rw:-1.4, ls:1.2, la:1.2, le:0.1, low:0.45, spin:1 }],
  draw:   [{ yaw:0, lean:-0.05, rs:0.7, ra:-0.2, re:1.7, rw:-0.8, ls:0.7, la:-0.2, le:1.9, low:0.1 }, { yaw:0, lean:-0.2, rs:0.9, ra:1, re:0.4, rw:0.2, ls:0.9, la:1, le:0.4, low:0.05 }]
};
const KEYS = ['yaw','lean','rs','ra','re','rw','ls','la','le','lw','low','spin'];

function knight(def, tall) {
  const own = def.kit?.figure, look = own?.like ? byId[own.like] : def, [tone, steel, rim] = own?.colours || [];       // out of a pack (packs.js): in whose armour, and in which colours
  const heavy = def.cls === 'heavy', light = def.cls === 'light', el = tone || EL[def.el].color, root = new T.Group();
  const night = look.set === 'night';
  const m = {
    plate: mat(mix(steel || (night ? '#474d5e' : '#7d828e'), el, light ? 0.18 : 0.1), { metalness:0.42, roughness:0.42, side:T.DoubleSide }), edge: mat(rim || (night ? '#9aa1b4' : '#b9a878'), { metalness:0.5, roughness:0.35, side:T.DoubleSide }), mail: mat(night ? '#1f222c' : '#33343c', { roughness:0.85, metalness:0.35 }), dark: mat(night ? '#2b2e3a' : '#41434d'), trim: mat(rim || (night ? '#c3c7d2' : '#d0a040'), { metalness:0.45, roughness:0.4 }),
    cloth: mat(mix(el, night ? '#0a0812' : '#1c0c10', night ? 0.6 : 0.52), { roughness:0.95, metalness:0, side:T.DoubleSide }), leather: mat('#4d3526', { roughness:0.9, metalness:0 }),
    skin: mat('#b07a58', { roughness:0.8, metalness:0 }), steel: mat('#d5dae2', { metalness:0.5, roughness:0.28 }), glow: lit(el, 1.25), ether: lit(ETHER, 1.4), shade: mat('#0b0910', { roughness:1 })
  };
  if (look.el === 'earth') m.steel = mat('#8f8577', { roughness:0.9 });
  const W = heavy ? 1.28 : light ? 0.84 : 1, H = heavy ? 1.1 : light ? 0.98 : 1.02, th = 0.44 * H, sh = 0.42 * H;
  const body = G(root), hips = G(body, 0, th + sh + 0.08, 0);
  put(hips, bev(0.26 * W, 0.2, 0.36 * W, 0.04), m.dark, 0, 0.02);
  const belt = put(hips, cyl(0.17 * W, 0.18 * W, 0.08, 10), m.leather, 0, 0.11); belt.scale.set(1, 1, 1.25);
  const ether = put(hips, oct(0.06), m.ether, 0.2 * W, 0.11);           // the ether core, low in the body
  // full plate. K is its weight: thick and layered on the heavy, fitted on the middle, thin and cut away on the light
  const K = heavy ? 1.2 : light ? 0.84 : 1, lames = heavy ? 4 : light ? 2 : 3;
  for (let i = 0; i < lames; i++) { const y = 0.05 - i * 0.062, o = i * 0.016 * K; put(hips, plate([[y - 0.075, 0.2 * W + o, 0.19 * W + o, 0.245 * W + o], [y, 0.185 * W + o, 0.175 * W + o, 0.225 * W + o]]), i % 2 ? m.edge : m.plate); }
  if (!heavy) put(hips, bev(0.03, 0.42, 0.17, 0.01), m.cloth, 0.2 * W + 0.03, -0.24, 0, 0, 0, 0.1), put(hips, bev(0.03, 0.44, 0.24, 0.01), m.cloth, -0.2 * W - 0.03, -0.25, 0, 0, 0, -0.12);
  const torso = G(hips, 0, 0.14, 0); put(torso, cyl(0.2 * W, 0.16 * W, 0.4 * H, 8), m.mail, 0, 0.22 * H).scale.z = 1.2;
  const F = heavy ? 0.33 : light ? 0.215 : 0.265;                      // how far the breastplate stands out
  put(torso, plate([[0.02, 0.17 * W, 0.17 * W, 0.215 * W], [0.13 * H, F * 0.86, 0.2 * W, 0.25 * W], [0.27 * H, F, 0.235 * W, 0.31 * W], [0.4 * H, F * 0.82, 0.23 * W, 0.315 * W], [0.47 * H, 0.13 * W, 0.14 * W, 0.17 * W]]), m.plate);
  put(torso, plate([[0.0, 0.185 * W, 0.18 * W, 0.225 * W], [0.05, 0.19 * W + 0.01, 0.185 * W, 0.235 * W]]), m.edge);
  if (!light) for (const s of [-1, 1]) put(torso, bev(0.028, 0.3 * H, 0.035, 0.008), m.edge, F * 0.8, 0.26 * H, s * 0.13 * W, s * 0.3, 0, -0.05);
  else for (const s of [-1, 1]) put(torso, bev(0.02, 0.4, 0.028, 0.006), m.edge, F * 0.86, 0.25, s * 0.075, s * 0.5, 0, -0.08);
  put(torso, plate([[0.44 * H, 0.17 * W, 0.17 * W, 0.2 * W], [0.5 * H, 0.12 * W, 0.13 * W, 0.13 * W], [0.56 * H, 0.14 * K, 0.14 * K, 0.14 * K]]), m.edge);
  const core = put(torso, oct(heavy ? 0.1 : 0.08), m.glow, F + 0.015, 0.3 * H); core.userData.solo = ether.userData.solo = true;   // the element core
  const halo = new T.Mesh(new T.TorusGeometry(heavy ? 0.14 : 0.115, 0.012, 4, 20), m.trim); halo.position.copy(core.position); halo.rotation.y = Math.PI / 2; torso.add(halo);

  // head
  const head = G(torso, 0.02, 0.58 * H, 0);
  if (heavy) {
    put(head, cyl(0.15, 0.17, 0.3, 8), m.plate, 0, 0.12); put(head, cone(0.15, 0.12, 8), m.plate, 0, 0.33);
    put(head, bev(0.06, 0.05, 0.25, 0.015), m.shade, 0.135, 0.14); for (const z of [-0.06, 0.06]) put(head, bev(0.03, 0.025, 0.055, 0.006), m.glow, 0.165, 0.14, z);
    put(head, bev(0.05, 0.2, 0.04, 0.012), m.trim, 0.16, 0.07);
    if (look.el === 'fire') for (const s of [-1, 1]) { put(head, cone(0.055, 0.3, 6), m.trim, -0.02, 0.33, s * 0.2, s * 0.75); put(head, cone(0.032, 0.2, 6), m.trim, 0.03, 0.51, s * 0.27, s * 0.1); }
    else for (const [x, h] of [[0.1,0.16],[0,0.26],[-0.1,0.2]]) put(head, bev(0.09, h, 0.09, 0.02), m.steel, x, 0.34 + h / 3, 0, 0, 0, x * 2);
  } else if (light) {
    put(head, plate([[-0.02, 0.1, 0.1, 0.085], [0.05, 0.19, 0.13, 0.125], [0.14, 0.2, 0.15, 0.145], [0.25, 0.12, 0.14, 0.11], [0.31, 0.01, 0.03, 0.01]]), m.plate); put(head, bev(0.02, 0.03, 0.2, 0.006), m.shade, 0.15, 0.155);   // a beaked visor under the hood
    put(head, plate([[0.17, 0.2, 0.05, 0.15], [0.19, 0.205, 0.05, 0.155]], -2, 2), m.edge);
    for (const z of [-0.055, 0.055]) put(head, bev(0.02, 0.02, 0.05, 0.005), m.glow, 0.165, 0.155, z);
    put(head, cone(0.2, 0.46, 8), m.cloth, -0.13, 0.25, 0, 0, 0, 0.85); const hood = put(head, ico(0.2, 1), m.cloth, -0.055, 0.14); hood.scale.set(0.9, 1.05, 1.05);
  } else {
    put(head, plate([[-0.03, 0.12, 0.12, 0.1], [0.05, 0.185, 0.15, 0.145], [0.16, 0.19, 0.17, 0.165]]), m.plate); put(head, bev(0.03, 0.045, 0.24, 0.01), m.shade, 0.15, 0.14);
    const helm = put(head, new T.SphereGeometry(0.185, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), m.plate, 0, 0.15); helm.scale.y = 1.1;
    put(head, bev(0.05, 0.19, 0.035, 0.01), m.trim, 0.175, 0.13); for (const s of [-1, 1]) put(head, bev(0.17, 0.2, 0.035, 0.012), m.plate, 0, 0.06, s * 0.165);
    for (const z of [-0.06, 0.06]) put(head, bev(0.02, 0.025, 0.04, 0.005), m.glow, 0.165, 0.14, z);
    if (def.shield) for (let i = 0; i < 6; i++) put(head, bev(0.1, 0.19 - i * 0.012, 0.05, 0.02), m.cloth, 0.12 - i * 0.075, 0.39 - i * i * 0.012, 0, 0, 0, i * 0.24 - 0.2);
    else for (const s of [-1, 1]) for (const [k, l] of [[0, 0.3],[1, 0.2]]) put(head, flat([[0, -0.04],[-l, 0.12],[0, 0.05]], 0.015), m.trim, -0.02, 0.17 + k * 0.08, s * 0.19, 0, s * 0.35);
  }
  // cape, scarf or tails: hinged strips that trail behind
  const tails = [];
  const strip = (x, y, z, n, w, l, taper) => { let g = G(torso, x, y, z); const base = g; for (let i = 0; i < n; i++) { const k = w * (1 - taper * i / n); put(g, bev(0.02, l + 0.02, k, 0.008), m.cloth, 0, -l / 2); tails.push({ g, i, z }); if (i < n - 1) g = G(g, 0, -l, 0); } return base; };
  if (heavy) strip(-0.24, 0.47 * H, 0, 5, 0.62, 0.23, -0.35); else if (light) { strip(-0.17, 0.5, -0.07, 5, 0.11, 0.17, 0.4); strip(-0.17, 0.5, 0.07, 4, 0.1, 0.17, 0.4); } else strip(-0.22, 0.47, def.shield ? -0.08 : 0, 4, def.shield ? 0.34 : 0.42, 0.2, -0.15);

  // arms
  const arms = [1, -1].map(s => {
    const a = G(torso, 0, 0.42 * H, s * 0.31 * W), ua = 0.27 * H, fa = 0.25 * H;
    put(a, cyl(0.055 * W, 0.05 * W, ua, 7), m.mail, 0, -ua / 2); put(a, plate([[-ua * 0.95, 0.064 * W, 0.06 * W, 0.064 * W], [-ua * 0.45, 0.078 * W, 0.07 * W, 0.076 * W]]), m.plate);
    // shoulder: overlapping lames under a cap
    const big = heavy ? 1.5 : light ? (s > 0 ? 0.92 : 0.72) : 1.08, sh0 = G(a, 0, 0.02, s * 0.03 * K); sh0.rotation.x = -s * 0.28;
    put(sh0, plate([[-0.02, 0.125 * big, 0.125 * big, 0.12 * big], [0.05 * big, 0.115 * big, 0.115 * big, 0.105 * big], [0.105 * big, 0.05 * big, 0.05 * big, 0.045 * big], [0.115 * big, 0.002, 0.002, 0.002]]), m.plate);
    for (let i = 0; i < (heavy ? 3 : light ? 1 : 2); i++) put(sh0, plate([[-0.075 - i * 0.055, 0.122 * big - i * 0.012, 0.12 * big - i * 0.012, 0.122 * big - i * 0.012], [-0.012 - i * 0.055, 0.112 * big - i * 0.012, 0.112 * big - i * 0.012, 0.112 * big - i * 0.012]]), i % 2 ? m.plate : m.edge);
    if (heavy) { put(sh0, flat([[-0.15,0],[0.15,0],[0.12,0.17],[-0.12,0.2]], 0.02), m.plate, 0, 0.1, -s * 0.1, s * 0.15);              // the raised neck guard
      if (night) put(sh0, cone(0.07, 0.22, 5), m.steel, 0, 0.2, s * 0.06, s * 0.4); else put(sh0, cone(0.05, 0.19, 5), m.trim, 0, 0.19, s * 0.07, s * 0.5); }
    const e = G(a, 0, -ua, 0); put(e, cyl(0.045 * W, 0.05 * W, fa, 7), m.mail, 0, -fa / 2);
    put(e, plate([[-fa * 0.98, 0.062 * W, 0.058 * W, 0.062 * W], [-fa * 0.35, 0.082 * W, 0.074 * W, 0.082 * W], [-fa * 0.2, 0.07 * W, 0.07 * W, 0.07 * W]]), m.plate); put(e, plate([[-fa * 0.98, 0.062 * W, 0.06 * W, 0.062 * W], [-fa * 0.72, 0.095 * K, 0.09 * K, 0.095 * K]]), m.edge);
    put(e, oct(0.072 * K), m.edge); put(e, flat([[-0.07,-0.05],[0.02,-0.08],[0.09,0],[0.02,0.08],[-0.07,0.05]], 0.015), m.plate, -0.01, 0, s * 0.075 * K).scale.setScalar(K);
    const h = G(e, 0, -fa - 0.03, 0); put(h, bev(0.1 * K, 0.11 * K, 0.1 * K, 0.025), m.plate); return { a, e, h };
  });
  const tip = new T.Object3D(); const reach = WEAPONS[def.weapon](arms[0].h, m); tip.position.x = reach; arms[0].h.add(tip);
  if (def.weapon === 'Dual blades') WEAPONS[def.weapon](arms[1].h, m);
  if (def.shield) { const s = G(arms[1].e, 0.02, -0.16, -0.1); s.rotation.set(0, 0, -1.55); // the shield faces out along the forearm
    const face = G(s); face.rotation.y = 0; const out = [[-0.27,0.32],[0.27,0.32],[0.27,-0.05],[0,-0.46],[-0.27,-0.05]];
    const p = put(face, flat(out, 0.05), m.plate), q = put(face, flat(out.map(([x, y]) => [x * 0.78, y * 0.78]), 0.075), m.cloth); p.rotation.x = q.rotation.x = 0;
    put(face, oct(0.09), m.glow, 0, 0, -0.05); face.rotation.z = -Math.PI / 2; }

  // legs
  const legs = [1, -1].map(s => {
    const a = G(hips, 0, -0.04, s * 0.115 * W), k = G(a, 0, -th, 0);
    put(a, cyl(0.075 * W, 0.06 * W, th, 7), m.mail, 0, -th / 2); put(a, plate([[-th * 0.94, 0.085 * W, 0.075 * W, 0.08 * W], [-th * 0.5, 0.112 * W, 0.09 * W, 0.1 * W], [-th * 0.12, 0.115 * W, 0.095 * W, 0.105 * W]]), m.plate);
    const ts = G(a, 0.02, 0, s * 0.03); for (let i = 0; i < (heavy ? 3 : light ? 1 : 2); i++) put(ts, plate([[-0.13 - i * 0.085, 0.142 * W, 0.03, 0.12 * W], [-0.02 - i * 0.085, 0.132 * W, 0.03, 0.11 * W]], s > 0 ? -1 : -3, s > 0 ? 3 : 1), i % 2 ? m.edge : m.plate);   // tassets, hung so they ride on the thigh
    put(k, cyl(0.055 * W, 0.045 * W, sh, 7), m.mail, 0, -sh / 2); put(k, plate([[-sh * 0.96, 0.07 * W, 0.06 * W, 0.066 * W], [-sh * 0.4, 0.098 * W, 0.1 * W, 0.088 * W], [-sh * 0.1, 0.085 * W, 0.07 * W, 0.078 * W]]), m.plate); put(k, bev(0.02, sh * 0.6, 0.022, 0.006), m.edge, 0.092 * W, -sh * 0.45, 0, 0, 0, 0.06);
    const kn = put(k, oct(0.095 * K), m.edge, 0.045, 0); kn.scale.set(1, 1.15, 0.9); put(k, flat([[-0.07,-0.05],[0.04,-0.08],[0.08,0],[0.04,0.08],[-0.07,0.05]], 0.014), m.plate, 0, 0, s * 0.08 * W).scale.setScalar(K);
    const f = G(k, 0, -sh, 0); for (let i = 0; i < 3; i++) put(f, bev(0.13 * W, 0.1 - i * 0.02, (0.135 - i * 0.022) * W, 0.022), i === 1 ? m.edge : m.plate, -0.02 + i * 0.085 * W, 0.005 - i * 0.008); if (!light) put(f, cone(0.045 * W, 0.12, 4), m.plate, 0.235 * W, -0.01, 0, 0, 0, -Math.PI / 2);
 return { a, k, f };
  });

  // where steel and skin are, for auras: half is half the width of the steel, bend how much it curves
  const node = (g, x, y, z = 0) => { const o = new T.Object3D(); o.position.set(x, y, z); g.add(o); return o; }, [from, half, curve] = { Greatsword:[0.2, 0.12, 0], 'Slab blade':[0.2, 0.2, 0], 'Sword and shield':[0.13, 0.05, 0], 'Dual blades':[0.13, 0.042, 0], 'Long thin blade':[0.12, 0.03, 0.064], 'Short curved blade':[0.09, 0.05, 0.22] }[def.weapon];
  const blades = arms.slice(0, def.weapon === 'Dual blades' ? 2 : 1).map(A => ({ g:A.h, from, reach, half, bend:curve })), limbs = [[torso, head, 0.24 * W, 0.24 * W], [head, node(head, 0, heavy ? 0.34 : 0.26), 0.19, 0.15], [hips, torso, 0.27 * W, 0.24 * W],
    ...arms.flatMap(A => [[A.a, A.e, 0.16 * K, 0.1 * W], [A.e, A.h, 0.1 * W, 0.08]]), ...legs.flatMap(L => [[L.a, L.k, 0.16 * W, 0.11 * W], [L.k, L.f, 0.11 * W, 0.08], [L.f, node(L.f, 0.16 * W, -0.02), 0.08, 0.06]])];
  if (def.shield) limbs.push([node(arms[1].e.children.find(o => o.isGroup && o !== arms[1].h).children[0], 0, 0.2), node(arms[1].e.children.find(o => o.isGroup && o !== arms[1].h).children[0], 0, -0.36), 0.24, 0.12]);

  // the arm and blade as one straight line, pointing where the cut says: 0 degrees ahead, plus to the right, minus to the left
  const D = Math.PI / 180, dir = new T.Vector3(), tan = new T.Vector3(), nor = new T.Vector3(), M = new T.Matrix4(), q0 = new T.Quaternion(), inv = new T.Quaternion(), grip = new T.Vector3();
  function aimArm(i, roll, th, sign, w, withBody) {
    const f = roll * D, a = th * D, A = arms[i];
    dir.set(Math.cos(a), Math.sin(a) * Math.sin(f), Math.sin(a) * Math.cos(f)); tan.set(-Math.sin(a), Math.cos(a) * Math.sin(f), Math.cos(a) * Math.cos(f)).multiplyScalar(sign);
    nor.crossVectors(tan, grip.copy(dir).negate()); M.makeBasis(tan, grip, nor); inv.copy(hips.quaternion).multiply(torso.quaternion); if (withBody) inv.premultiply(body.quaternion); inv.invert();
    A.a.quaternion.slerp(q0.setFromRotationMatrix(M).premultiply(inv), w); A.e.rotation.z *= 1 - w; A.h.rotation.z = lerp(A.h.rotation.z, -Math.PI / 2, w);
    if (heavy && !i) { grip.copy(dir).applyQuaternion(inv).multiplyScalar(0.5 * H); grip.z += 0.62 * W; grip.normalize(); arms[1].a.quaternion.slerp(q0.setFromUnitVectors(nor.set(0, -1, 0), grip), w); arms[1].e.rotation.z *= 1 - w; }
  }
  // how each build carries itself on the run, on guard and caught inside its own circle
  const kind = heavy ? 'heavy' : light ? 'light' : def.shield ? 'shield' : 'dual', guard = REST[kind], cur = {}; for (const k of KEYS) cur[k] = guard[k] || 0;
  const RUN = {
    heavy:  { yaw:-0.45, lean:0.3, rs:-0.55, ra:0.35, re:0.15, rw:-2.35, ls:0.5, la:0.35, le:0.9, low:0.2 },          // drags the blade behind and stamps
    shield: { yaw:0.45, lean:0.16, rs:0.1, ra:0.35, re:1.1, rw:-0.9, ls:1.05, la:0, le:0.7, low:0.3 },                 // walks in behind the shield
    dual:   { yaw:0, lean:0.42, rs:-0.6, ra:0.55, re:0.35, rw:-2.2, ls:-0.6, la:0.55, le:0.35, lw:-2.2, low:0.25 },    // both blades swept back
    light:  { yaw:-0.15, lean:0.78, rs:-0.95, ra:0.3, re:0.15, rw:-2.25, ls:-0.95, la:0.35, le:0.2, low:0.42 }         // almost flat to the floor
  }[kind], BRACE = { yaw:-0.15, lean:-0.12, rs:1.25, ra:-0.35, re:0.75, rw:-0.55, ls:1.35, la:-0.15, le:0.75, low:0.4 };
  // [how quickly the body follows the blade, how much it overshoots (low = more), turn, bend, sideways bend, lunge]
  const [FOL, DAMP, TURN, BEND, SIDE, LUNGE, STRIDE] = { heavy:[13, 0.5, 1.15, 1, 0.42, 0.34, 0.5], shield:[20, 0.8, 0.75, 0.5, 0.18, 0.2, 0.5], dual:[25, 0.62, 1.05, 0.6, 0.3, 0.22, 0.68], light:[36, 0.72, 1.1, 0.75, 0.36, 0.3, 0.92] }[kind];
  const spring = { yaw:[0, 0], lean:[0, 0], side:[0, 0], hip:[0, 0], lunge:[0, 0] };
  const pull = (n, to, rate, dt) => { const s = spring[n]; for (let left = dt; left > 0; left -= 0.012) { const h = Math.min(left, 0.012); s[1] += ((to - s[0]) * rate * rate - 2 * DAMP * rate * s[1]) * h; s[0] += s[1] * h; } return s[0]; };
  let front = -1, across = 0, walk = Math.random() * 6, air = 0, run = 0, crouch = 0, dash = 0;
  const feel = feelOf(def) || { snap:0.1, cock:0.55 }; let link;
  function pose(st, dt) {
    const S0 = STANCE[st.guard], hold = !S0 ? guard : def.shield ? { ...S0, ls:guard.ls, la:guard.la, le:guard.le, yaw:S0.yaw * 0.4 + 0.2 } : def.weapon === 'Dual blades' ? { ...S0, ls:S0.rs * 0.8 - 0.1, la:0.35, le:S0.re * 0.9, lw:S0.rw * 0.85, yaw:S0.yaw * 0.5 } : light && st.guard !== 'press' ? { ...S0, ls:0.35, la:0.55, le:1.1, low:S0.low + 0.14, lean:S0.lean + 0.14 } : S0;
    let want = hold, k = Math.min(1, dt * (heavy ? 9 : light ? 17 : 12)), hit = 0, bend = 0, side = 0, turn = 0, lunge = 0;
    const cuts = st.act && st.act.cuts && st.act.cuts.length && !st.act.cuts[0].thrust ? st.act.cuts : null; let C = null, u = 0, w = 1, ang = 0, whirl = 0;
    const fwd = st.fwd || 0, lat = st.lat || 0, near = (v, to, r) => v + (to - v) * Math.min(1, dt * r);
    run = near(run, st.act ? 0 : clamp(Math.max(0, fwd) * 1.4, 0, 1), light ? 14 : heavy ? 5 : 9); air = near(air, (st.y || 0) > 0.08 ? 1 : 0, 22); crouch = near(crouch, st.crouch || 0, heavy ? 12 : 26); dash = near(dash, st.dash || 0, 24);
    if (cuts) {
      const t = st.act.t, W0 = st.act.windT, end = st.act.time, over = feel.snap, lead = over * 0.5; let i = 0; while (i < cuts.length - 1 && t >= W0 + (i + 1) * 0.14 - lead) i++;
      C = cuts[i]; u = clamp((t - W0 - i * 0.14 + lead) / over, 0, 1); u = 1 - (1 - u) * (1 - u); const sign = Math.sign(C.to - C.from) || 1;
      ang = u > 0 ? lerp(C.from, C.to, u) : C.from - sign * 14; w = t < W0 ? ease(clamp(t / (W0 * feel.cock), 0, 1)) : 1 - ease(clamp((t - W0 - (cuts.length - 1) * 0.14 - over - 0.1) / Math.max(0.08, end - W0 - 0.2), 0, 1)); hit = u > 0 && w > 0.6 ? 1 : 0;
      if (Math.abs(C.to - C.from) > 300) { whirl = u; ang = 70; }
      // the blade is the point and the body goes after it: where the edge is decides how the trunk turns, folds and tips
      const a = clamp(ang, -150, 150) * D, f = C.roll * D, by = Math.sin(a) * Math.sin(f), bz = Math.sin(a) * Math.cos(f), pair = C.hand === 'both' ? 0.2 : 1;
      turn = -bz * TURN * pair * w; bend = (by > 0 ? -by * 0.45 : -by * 0.95) * BEND * w + (u > 0 ? 0.16 : 0) * w; side = bz * SIDE * (u > 0 ? 1 : 0.6) * pair * w; lunge = (u > 0 ? 1 : -0.45) * LUNGE * w;
      want = { ...hold, yaw:(hold.yaw || 0) * (1 - w), lean:(hold.lean || 0) * (1 - w * 0.6), low:lerp(hold.low, (u > 0 ? (heavy ? 0.62 : 0.5) : 0.28) + (st.act.low ? 0.42 : 0), w) }; k = Math.min(1, dt * (hit ? 40 : 18));
    } else if (st.act) {
      const [a, b] = MOVES[st.act.move] || MOVES.strike, p = st.act.p, w = st.act.wind;
      if (p < w) { want = { ...hold, ...a }; k = Math.min(1, dt * 14); lunge = -0.4 * LUNGE; }
      else if (p < w + (1 - w) * 0.6) { want = { ...hold, ...b }; k = Math.min(1, dt * 30); hit = 1; lunge = LUNGE; }
    } else if (st.brace) { want = { ...hold, ...(def.shield ? { yaw:0.7, lean:0.22, ls:1.45, la:-0.1, le:0.35, low:0.5 } : BRACE) }; k = Math.min(1, dt * 30); }
    else if (run > 0.02) { const g = {}; for (const q of KEYS) g[q] = lerp(hold[q] || 0, RUN[q] || 0, run); want = g; }
    for (const q of KEYS) if (q !== 'spin') cur[q] += ((want[q] || 0) - cur[q]) * k;
    const yaw = cur.yaw + pull('yaw', turn, FOL, dt), hip = pull('hip', turn * 0.5, FOL * 0.62, dt), lean = cur.lean + pull('lean', bend, FOL, dt) + crouch * 0.42 + dash * (light ? 0.35 : 0.2) - Math.max(0, -fwd) * 0.16, tip2 = pull('side', side + (st.act ? 0 : -lat * 0.12), FOL, dt), fore = pull('lunge', lunge, FOL * 0.9, dt);
    body.rotation.y = whirl * Math.PI * 2;
    // legs: the stride is as long as the build allows, and turns over exactly as fast as the ground goes by
    const v = (st.v || 0) / root.scale.x, go = clamp(v / (heavy ? 0.7 : 1.1), 0, 1) * (1 - air), reachL = STRIDE * (0.35 + 0.65 * clamp(v / (light ? 4 : 2), 0, 1)); walk += dt * v * Math.PI / (2 * (th + sh) * Math.sin(reachL * 0.9) + 0.05) * (fwd < -0.1 ? -1 : 1);
    const s = Math.sin(walk), c = Math.cos(walk), low = clamp(cur.low + crouch * (light ? 0.75 : 0.35), 0, 1.25), split = (1 - go) * (0.16 + low * 0.5) + dash * 0.45, ahead = Math.abs(fwd) >= Math.abs(lat) ? 1 : 0.25; let stand = 0;
    // the feet of the codex: front goes from -1, the left foot, to 1, the right, and the foot that comes forward is lifted on the way. across is how far they stand apart sideways
    const F = st.feet, step = near(front, F && F.lead === 'right' ? 1 : -1, 13); front = F || step > -0.999 ? step : -1; across = near(across, F ? Math.sin(F.deg * D) : 0, 9); const far = F ? 0.7 + 0.5 * Math.cos(F.deg * D) : 1, pass = 1 - Math.abs(front), to = F && F.lead === 'right' ? 1 : -1;
    legs.forEach((L, i) => { const q = i ? -1 : 1, f = q * s * reachL * go * ahead + front * q * split * far * 0.8 + front * fore * q * 0.9, lift = Math.max(0, q * c * (fwd < -0.1 ? -1 : 1)) * go * (heavy ? 0.85 : light ? 1.35 : 0.95) + (q === to ? pass * 0.45 * (1 - air) : 0);
      L.a.rotation.z = lerp(low * 0.85 + f + lift * 0.4, i ? 1.45 : 0.35, air); L.a.rotation.x = lat * s * q * 0.42 * go - q * across * split * 0.6; L.k.rotation.z = lerp(-low * 1.7 - lift - (f < 0 ? 0.12 : 0), i ? -1.9 : -1.25, air); L.f.rotation.z = lerp(-(L.a.rotation.z + L.k.rotation.z) * 0.9 - lift * 0.3, -0.35, air);
      stand = Math.max(stand, th * Math.cos(L.a.rotation.z) + sh * Math.cos(L.a.rotation.z + L.k.rotation.z)); });
    const stamp = heavy ? Math.pow(Math.abs(c), 3) * 0.05 * go : light ? 0 : Math.abs(c) * (def.shield ? 0.012 : 0.05) * go, br = Math.sin(st.time * 2 + reach * 5) * 0.012, flinch = Math.max(0, st.hurt || 0);
    hips.position.y = lerp(stand, (th + sh) * 0.96, air) + 0.09 + stamp; hips.position.x = fore * 0.55 - flinch * 0.06;
    // weight: the heavy one rolls from foot to foot, the others keep level
    const sway = s * go * (heavy ? 0.13 : def.shield ? 0.03 : 0.05), sw = s * go * (heavy ? 0.12 : light ? 0.1 : 0.22);
    hips.rotation.set(sway, hip + s * go * 0.12, 0); torso.rotation.set(tip2 - sway * 1.3, yaw - hip * 0.6 - s * go * 0.16, -lean + br + flinch * 0.35); head.rotation.set(-tip2 * 0.6, -yaw * 0.8 - hip * 0.3, lean * 0.75);
    arms[0].a.rotation.set(-cur.ra, 0, cur.rs + br - (st.act ? 0 : sw * 0.4)); arms[0].e.rotation.z = cur.re; arms[0].h.rotation.z = cur.rw;
    arms[1].a.rotation.set(cur.la, 0, cur.ls + br + (st.act ? 0 : sw)); arms[1].e.rotation.z = cur.le; arms[1].h.rotation.z = cur.lw;
    if (C && w > 0) { const sign = Math.sign(C.to - C.from) || 1; if (C.hand !== 'L') aimArm(0, C.roll, ang, sign, w, !whirl); if (C.hand !== 'R') aimArm(1, C.hand === 'both' ? 180 - C.roll : C.roll, ang, sign, w, !whirl); }
    if (st.act && st.act.cuts && st.act.cuts[0] && st.act.cuts[0].thrust && st.act.cuts[0].hand === 'both') { arms[1].a.rotation.set(cur.ra, 0, cur.rs); arms[1].e.rotation.z = cur.re; arms[1].h.rotation.z = cur.rw; }
    // smear: the blade widens while it is moving too fast to see, and a dashing body stretches along its path
    const smear = C && u > 0.02 && u < 0.97 && w > 0.5 ? 1 : 0; arms.forEach((A, i) => A.h.scale.set(1 + smear * 0.12, (C && (C.hand === 'both' || (C.hand === 'L') === !!i)) ? 1 + smear * (heavy ? 0.9 : 1.8) : 1, 1)); body.scale.set(1 + dash * (light ? 0.38 : 0.16), 1 - dash * 0.07, 1);
    st = { ...st, moving:Math.max(go, dash) };
    for (const q of tails) q.g.rotation.z = q.i === 0 ? -0.12 - 0.5 * st.moving - lean * 0.6 - hit * 0.3 - air * 0.5 : Math.sin(st.time * 2.4 - q.i * 0.9 + q.z * 9) * 0.07 - 0.1 * st.moving;
    const pulse = 1 + Math.sin(st.time * (st.tech ? 14 : 2.6)) * (st.tech ? 0.25 : 0.08); core.scale.setScalar(pulse * (st.tech ? 1.4 : 1)); core.rotation.y += dt * 1.5; ether.scale.setScalar(1 + Math.sin(st.time * 1.9) * 0.1);
    m.glow.emissiveIntensity = st.stain ? 0.05 : st.tech ? 2 : hit ? 1.6 : 0.95; m.ether.emissiveIntensity = st.burnlife ? 3 : 1.4;
    if (st.joined) { link ??= joined({ root, body, hips, torso, head, arms, legs, th, sh, W, H, shield:def.shield }, def); link?.(st, dt, { go, air, low, whirl, front:fore / LUNGE, fore }); }
    fall(root, body, st, 0.16);
  }
  const k = tall ? tall / (1.95 * H) : 1; root.scale.setScalar(k);
  return { root, pose, tip, k, height: 1.95 * H * k, tint: el, id:def.id, blades, limbs, get link() { return link; }, rig:{ hips, torso, head, arms, legs } };
}
function fall(root, body, st, lift) { const f = ease(clamp(st.fallen || 0, 0, 1)); body.rotation.z = f * 1.5; body.position.y = f * lift; }

// ── monster cores ──
/** els: the colours of its two elements. */
function coreMesh(kind, els, r) {
  const g = new T.Group(), a = lit(els[0], 1.5), b = lit(els[1], 1.5);
  if (kind === 'energy') { put(g, oct(r), a); const o = put(g, new T.TorusGeometry(r * 1.45, r * 0.12, 4, 4), b); g.userData.ring = o; }
  if (kind === 'corruption') { put(g, ico(r * 0.7), a); for (let i = 0; i < 12; i++) { const v = new T.Vector3().fromBufferAttribute(ico(1).attributes.position, i * 5).normalize(), s = put(g, cone(r * 0.2, r * 0.9, 4), i % 2 ? a : b); s.position.copy(v).multiplyScalar(r * 0.95); s.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v); } }
  if (kind === 'hunger') { put(g, new T.TorusGeometry(r * 0.85, r * 0.3, 5, 10), a, 0, 0, 0, 0, Math.PI / 2); for (let i = 0; i < 7; i++) { const t = i / 7 * 6.283; put(g, cone(r * 0.14, r * 0.45, 4), b, 0, Math.sin(t) * r * 0.45, Math.cos(t) * r * 0.45, -t - Math.PI / 2 + Math.PI); } }
  if (kind === 'pressure') { put(g, new T.DodecahedronGeometry(r * 0.72), a); for (const s of [-1, 1]) for (const q of [-1, 1]) { put(g, bev(r * 0.18, r * 1.9, r * 0.18, r * 0.04), b, s * r * 0.85, 0, q * r * 0.85); } }
  if (kind === 'husk') { put(g, ico(r * 0.62, 1), a); for (let i = 0; i < 3; i++) { const t = i / 3 * 6.283, q = put(g, flat([[-r * 0.5, -r * 0.7], [r * 0.5, -r * 0.7], [r * 0.65, r * 0.3], [0, r], [-r * 0.65, r * 0.3]], 0.03), b); q.position.set(Math.cos(t) * r * 0.85, 0, Math.sin(t) * r * 0.85); q.rotation.y = Math.PI / 2 - t; } }
  if (kind === 'furnace') { put(g, ico(r * 0.85, 1), a); put(g, new T.TorusGeometry(r * 1.05, r * 0.16, 5, 10), b, 0, 0, 0, 0, Math.PI / 2); }
  g.userData.mats = [a, b]; return g;
}

function monster(def, times = 1) {
  const own = def.kit?.figure, who = own ? own.like : def.id, size = times * (own?.scale || 1), dye = own?.colours || [];      // out of a pack (packs.js): whose body, how much larger, and its colours: two lights and the hide
  const [A, B] = def.els.map((e, i) => dye[i] || EL[e].color), root = new T.Group(), body = G(root), a = lit(A, 0.95), b = lit(B, 0.95), anim = [], limbs = {};
  const tipOf = (g, x, y = 0, z = 0) => { const o = new T.Object3D(); o.position.set(x, y, z); g.add(o); return o; }, limb = (id, g, tip, open) => { limbs[id] = { g, tip, open, rest:g.rotation.clone() }; };   // open(w): straighten the joints on the way out
  const hide = (c, o) => mat(dye[2] ? mix(c, dye[2], 0.6) : c, { roughness:0.8, metalness:0.1, ...o });
  const core = coreMesh(def.core, [A, B], { loom:0.24, cairn:0.27, squall:0.2, silt:0.24, coil:0.22, watcher:0.24, leech:0.2, ashmaw:0.36 }[who]);
  let height = 2, tip = new T.Object3D(), fly = def.fly || 0, plant = null;

  if (who === 'loom') {                        // eight jointed legs around a hanging cage of plates, the core inside it
    height = 2.15; const shell = hide('#3a3048'), pale = hide('#8a7fa0'), b0 = G(body, 0, 1.15, 0);
    put(b0, ico(0.34, 1), shell, 0.32, 0.05).scale.set(1.15, 0.8, 1);
    for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6 * 6.283, p = put(b0, flat([[-0.08,0.36],[0.08,0.36],[0.05,-0.2],[0,-0.46],[-0.05,-0.2]], 0.05), shell); p.position.set(-0.42 + Math.cos(t) * 0.36, 0.12, Math.sin(t) * 0.36); p.rotation.set(0, Math.PI / 2 - t, 0); }
    put(b0, cone(0.42, 0.3, 6), shell, -0.42, 0.58); core.position.set(-0.42, 0.05, 0); b0.add(core);
    for (const [y, z, r] of [[0.12,-0.14,0.06],[0.12,0.14,0.06],[0.2,-0.05,0.045],[0.2,0.05,0.045],[0.02,-0.2,0.035],[0.02,0.2,0.035]]) put(b0, ico(r, 1), a, 0.63, y, z);
    for (const s of [-1, 1]) put(b0, cone(0.05, 0.3, 5), pale, 0.66, -0.2, s * 0.1, 0, 0, -2.7);
    const legs = [];
    for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, k = i >> 1, ang = (0.55 + k * 0.62) * s, g = G(b0, 0.2 - k * 0.16, 0.02, s * 0.2); g.rotation.y = -ang;
      const up = G(g); up.rotation.z = 0.95; put(up, cyl(0.035, 0.06, 0.95, 5), shell, 0.47, 0, 0, 0, 0, -Math.PI / 2);
      const lo = G(up, 0.95, 0, 0); lo.rotation.z = -2.35; put(lo, cyl(0.012, 0.045, 1.9, 5), pale, 0.93, 0, 0, 0, 0, -Math.PI / 2); put(lo, ico(0.075), b, 0, 0, 0); put(lo, cyl(0.02, 0.024, 0.16, 5), b, 1.0, 0, 0, 0, 0, -Math.PI / 2);
      legs.push({ g, up, lo, ang, i }); limb(`leg${k + 1}${s > 0 ? 'R' : 'L'}`, g, tipOf(lo, 1.08), w => { up.rotation.z = lerp(up.rotation.z, 0.5, w); lo.rotation.z = lerp(lo.rotation.z, -0.95, w); }); }
    for (let i = 0; i < 5; i++) put(b0, cyl(0.006, 0.006, 0.9, 3), b, -0.62 + i * 0.1, -0.35, Math.sin(i * 2) * 0.18);
    tip.position.set(0.7, 0, 0); b0.add(tip);
    anim.push((st, w, h) => { b0.position.y = 1.15 + Math.sin(st.time * 1.7) * 0.05 + w * 0.3 - h * 0.35; b0.rotation.z = w * 0.3 - h * 0.35;
      for (const L of legs) { const q = Math.sin(st.gait * 9 + L.i * 2.2) * st.moving; L.g.rotation.y = -L.ang + q * 0.22; L.up.rotation.z = 0.95 + Math.max(0, q) * 0.3 + (L.i < 4 ? w * 0.6 - h * 0.7 : 0) - (b0.position.y - 1.15) * 0.5; L.lo.rotation.z = -2.35 - (b0.position.y - 1.15) * 0.25; } });
  }

  if (who === 'cairn') {                       // stacked slabs on four stumps, fire in the joints
    height = 2.25; const rock = hide('#6f6252'), dark = hide('#463e37'), bone = hide('#d9cba8', { roughness:0.5 }), b0 = G(body, 0, 0.95, 0);
    put(b0, bev(1.1, 0.7, 0.86, 0.1), a, -0.02, 0.02).scale.set(0.9, 0.9, 0.9); a.emissiveIntensity = 0.1; put(b0, ico(0.5, 1), b, 0, 0.05).scale.set(1.25, 0.85, 0.85);
    for (const [x, y, z, w, h, d, r] of [[0.35,0.24,0.24,0.62,0.44,0.44,0.1],[0.35,0.24,-0.24,0.62,0.44,0.44,-0.06],[-0.32,0.2,0.24,0.6,0.42,0.44,-0.1],[-0.32,0.2,-0.24,0.6,0.42,0.44,0.08],[0.02,0.52,0.02,0.72,0.3,0.6,0.03],[0.3,-0.17,0.22,0.6,0.34,0.4,0],[0.3,-0.17,-0.22,0.6,0.34,0.4,0],[-0.34,-0.17,0.22,0.56,0.34,0.4,0],[-0.34,-0.17,-0.22,0.56,0.34,0.4,0]]) put(b0, bev(w, h, d, 0.06), rock, x, y, z, r, r * 0.8, r);
    for (let i = 0; i < 7; i++) put(b0, flat([[-0.12,0],[0.12,0],[0.05,0.44 - Math.abs(i - 2) * 0.05],[-0.07,0.36]], 0.09), i % 2 ? rock : dark, 0.42 - i * 0.17, 0.52 - i * 0.03, Math.sin(i * 2.4) * 0.12, Math.sin(i * 3) * 0.2, 0.2, 0.35);
    const hd = G(b0, 0.72, 0.05, 0); put(hd, bev(0.6, 0.46, 0.5, 0.09), rock, 0.12, 0); put(hd, bev(0.34, 0.26, 0.34, 0.05), dark, 0.48, -0.1); put(hd, bev(0.5, 0.14, 0.44, 0.04), dark, 0.16, 0.26, 0, 0, 0, -0.25);
    for (const s of [-1, 1]) { put(hd, bev(0.1, 0.07, 0.05, 0.015), b, 0.36, 0.1, s * 0.235); let t = G(hd, 0.42, -0.2, s * 0.22); t.rotation.set(s * 0.35, 0, 0.35);
      for (let i = 0; i < 4; i++) { put(t, cyl(0.055 - i * 0.013, 0.07 - i * 0.013, 0.2, 6), bone, 0.08, 0, 0, 0, 0, -Math.PI / 2); t = G(t, 0.17, 0, 0); t.rotation.z = 0.42; } }
    core.position.set(-0.05, 0.82, 0); b0.add(core); for (const s of [-1, 1]) { put(b0, flat([[-0.13,-0.13],[0.13,-0.13],[0.13,0.13],[-0.13,0.13]], 0.02), b, -0.34, 0.22, s * 0.475, 0, 0, 0.785); put(b0, bev(0.03, 0.26, 0.03, 0.008), b, 0.3, 0.24, s * 0.475); put(b0, bev(0.18, 0.03, 0.03, 0.008), b, 0.36, 0.3, s * 0.475, 0, 0, 0.6); }
    const legs = []; for (const x of [0.42, -0.42]) for (const s of [-1, 1]) { const g = G(b0, x, -0.22, s * 0.3); put(g, bev(0.3, 0.5, 0.28, 0.06), rock, 0, -0.18); put(g, bev(0.34, 0.24, 0.32, 0.06), dark, 0.03, -0.6); legs.push({ g, p:(x > 0 ? 0 : 1.57) + (s > 0 ? Math.PI : 0) }); limb((x > 0 ? 'fore' : 'hind') + (s > 0 ? 'R' : 'L'), g, tipOf(g, 0.03, -0.7)); } limb('head', hd, tipOf(hd, 0.66, -0.1));
    tip.position.set(0.7, -0.2, 0); hd.add(tip);
    anim.push((st, w, h) => { const rear = st.act && st.act.move !== 'strike' ? w : w * 0.5; b0.rotation.z = rear * 0.42 - h * 0.18; b0.position.y = 0.95 + rear * 0.2 + Math.abs(Math.sin(st.gait * 6)) * 0.05 * st.moving; hd.rotation.z = -0.1 - w * 0.4 + h * 0.4 + Math.sin(st.time * 1.4) * 0.04; for (const L of legs) L.g.rotation.z = Math.sin(st.gait * 6 + L.p) * 0.5 * st.moving; });
  }

  if (who === 'squall') {                      // a bird only by arrangement: loose splinters around an open core
    height = 1.3; const glass = hide('#a9c6cf', { roughness:0.15, metalness:0.35 }), b0 = G(body);
    core.position.set(0, 0, 0); b0.add(core); put(b0, flat([[-0.5,0],[0,-0.17],[0.4,-0.04],[0.05,0.02]], 0.12), glass, 0, -0.22); put(b0, flat([[-0.45,0.02],[0.05,-0.02],[0.34,0.06],[0,0.2]], 0.1), glass, 0, 0.22);
    const hd = G(b0, 0.52, 0.16, 0); put(hd, flat([[-0.16,-0.08],[0.12,-0.07],[0.44,-0.1],[0.14,0.09],[-0.12,0.13]], 0.11), glass); put(hd, flat([[-0.1,0.12],[-0.5,0.32],[-0.05,0.2]], 0.03), a); for (const s of [-1, 1]) put(hd, oct(0.045), b, 0.06, 0.02, s * 0.085);
    const wings = []; for (const s of [-1, 1]) { const arm = G(b0, 0.1, 0.08, s * 0.2); for (let i = 0; i < 6; i++) { const L = 0.62 + i * 0.16 - (i > 4 ? 0.25 : 0), g = G(arm, 0.06 - i * 0.07, 0, s * (0.06 + i * 0.17)); const p = put(g, flat([[-0.08,0],[0.09,0],[0.04,L * 0.6],[-0.12,L]], 0.02), i % 3 === 1 ? a : glass); p.rotation.set(s * 1.25, 0, 0); p.position.z = s * 0.05; if (i % 2) put(g, flat([[-0.02,0.1],[0.02,0.1],[-0.06,L * 0.9]], 0.035), b).rotation.set(s * 1.25, 0, 0); wings.push({ g, s, i }); if (i === 4) limb(s > 0 ? 'wingR' : 'wingL', arm, tipOf(g, -0.12, L * 0.31, s * L * 0.95)); } }
    const tl = G(b0, -0.42, 0, 0); limb('tail', tl, tipOf(tl, -0.7, -0.12)); limb('beak', hd, tipOf(hd, 0.44, -0.1));
    for (let i = -1; i < 2; i++) put(tl, flat([[-0.05,0],[0.05,0],[0.02,0.6],[-0.03,0.72]], 0.02), i ? glass : a, 0, 0, i * 0.1, i * 0.3, 0, 1.75);
    const dust = []; for (let i = 0; i < 7; i++) dust.push(put(b0, oct(0.045 + (i % 3) * 0.02), i % 2 ? b : glass)); dust.forEach(d => d.userData.solo = true);
    tip.position.set(0.5, 0, 0); hd.add(tip);
    anim.push((st, w, h) => { const f = Math.sin(st.time * 5.5) * 0.4 + w * 0.7 - h * 0.9; for (const W of wings) { W.g.rotation.x = -W.s * f * (0.35 + W.i * 0.13); W.g.position.y = f * W.i * W.i * 0.028; W.g.rotation.y = W.s * (h * 0.5 - w * 0.2); } dust.forEach((d, i) => { const t = st.time * (0.8 + i * 0.13) + i; d.position.set(Math.cos(t) * 0.55 - 0.1, Math.sin(t * 1.3) * 0.4, Math.sin(t) * 0.5); d.rotation.y = t * 2; }); b0.rotation.z = -0.1 * st.moving + w * 0.4 - h * 0.3; });
  }

  if (who === 'silt') {                        // low, long, plated; the core sits in the throat
    height = 1.3; const hideM = hide('#33505e'), pale = hide('#8fa9ae'), ice = new T.MeshStandardMaterial({ color:'#cfe4f2', emissive:new T.Color(B), emissiveIntensity:0.25, roughness:0.15, flatShading:true }), b0 = G(body, 0, 0.5, 0), segs = [];
    put(b0, bev(0.75, 0.5, 0.8, 0.13), hideM, 0.05, 0); put(b0, bev(0.7, 0.2, 0.66, 0.06), pale, 0.05, -0.22);
    let p = G(b0, -0.28, 0, 0); for (let i = 0; i < 6; i++) { const k = 1 - i * 0.14; put(p, bev(0.42, 0.44 * k, 0.74 * k, 0.08 * k), hideM, -0.17, 0); put(p, cone(0.12 * k + 0.02, 0.42 * k + 0.05, 4), ice, -0.17, 0.3 * k, 0, 0, 0.785, 0.3); segs.push({ p, i }); p = G(p, -0.33, -0.02, 0); }
    for (const [x, z, h] of [[0.25,0,0.5],[0.02,0.16,0.34],[0.02,-0.16,0.34],[-0.14,0,0.46]]) put(b0, cone(0.12, h, 4), ice, x, 0.22 + h / 3, z, z, 0.785, 0.3);
    const hd = G(b0, 0.42, 0.08, 0), up = G(hd, 0, 0.06, 0), lo = G(hd, 0, -0.1, 0);
    put(up, flat([[0,-0.34],[0.5,-0.24],[1.0,-0.19],[1.06,0],[1.0,0.19],[0.5,0.24],[0,0.34]], 0.15), hideM, 0, 0.07, 0, Math.PI / 2); put(up, bev(0.26, 0.17, 0.5, 0.05), hideM, 0.18, 0.2); for (const s of [-1, 1]) { put(up, ico(0.065, 1), a, 0.27, 0.22, s * 0.24); put(up, cone(0.05, 0.13, 5), pale, 0.98, 0.18, s * 0.1); }
    put(lo, flat([[0,-0.3],[0.95,-0.15],[1.0,0],[0.95,0.15],[0,0.3]], 0.1), pale, 0, -0.03, 0, Math.PI / 2);
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const z = s * (0.265 - i * 0.017); put(up, cone(0.032, 0.14, 4), ice, 0.36 + i * 0.1, -0.06, z, Math.PI); put(lo, cone(0.028, 0.12, 4), ice, 0.4 + i * 0.09, 0.07, z * 0.8); }
    core.position.set(0.2, -0.02, 0); hd.add(core); const legs = []; for (const x of [0.25, -0.5]) for (const s of [-1, 1]) { const g = G(b0, x, -0.08, s * 0.42); put(g, bev(0.2, 0.18, 0.34, 0.05), hideM, 0, -0.04, s * 0.08, s * 0.4); put(g, bev(0.15, 0.32, 0.15, 0.04), hideM, 0, -0.24, s * 0.2); put(g, bev(0.3, 0.08, 0.24, 0.03), pale, 0.07, -0.38, s * 0.22); legs.push({ g, q:(x > 0 ? 0 : Math.PI) + (s > 0 ? Math.PI : 0) }); limb((x > 0 ? 'fore' : 'hind') + (s > 0 ? 'R' : 'L'), g, tipOf(g, 0.2, -0.4, s * 0.24)); }
    limb('jaw', hd, tipOf(hd, 1.0)); limb('tail', segs[0].p, tipOf(segs[5].p, -0.36), w => { for (const s of segs) s.p.rotation.y *= 1 - w; });
    tip.position.set(0.95, 0, 0); hd.add(tip);
    anim.push((st, w, h) => { const gape = 0.16 + Math.sin(st.time * 1.3) * 0.05 + w * 0.75 - h * 0.2; up.rotation.z = Math.max(0.02, gape * 0.75); lo.rotation.z = -Math.max(0.02, gape * 0.4); hd.rotation.y = Math.sin(st.time * 0.9) * 0.1; for (const s of segs) s.p.rotation.y = Math.sin(st.time * (2 + st.moving * 4) - s.i * 0.7) * (0.1 + 0.08 * st.moving) + w * 0.12; for (const L of legs) L.g.rotation.y = Math.sin(st.gait * 7 + L.q) * 0.5 * st.moving; b0.rotation.z = w * 0.18 - h * 0.08; });
  }

  if (who === 'coil') {                        // a floating chain of vertebrae with flame between them
    height = 2.3; const scale = hide('#5b2b22'), char = hide('#2a1c1c'), horn = hide('#d8b98a', { roughness:0.5 }), N = 15, segs = [];
    for (let i = 0; i < N; i++) { const k = i < 3 ? 0.8 + i * 0.1 : 1 - (i - 3) / N * 0.95, g = G(body); put(g, cyl(0.2 * k, 0.24 * k, 0.2, 7), i % 2 ? char : scale, 0, 0, 0, 0, 0, Math.PI / 2); put(g, cyl(0.12 * k, 0.12 * k, 0.32, 6), i % 3 ? a : b, 0, 0, 0, 0, 0, Math.PI / 2); put(g, cone(0.07 * k, 0.3 * k, 4), horn, -0.03, 0.27 * k, 0, 0, 0, 0.5); if (i % 3 === 1 && i < 12) for (const s of [-1, 1]) put(g, flat([[-0.05,0],[0.08,0],[-0.24 * k,0.5 * k]], 0.012), b, 0, 0.05, s * 0.18, s * 1.1); segs.push(g); }
    const hd = G(body); put(hd, bev(0.36, 0.28, 0.36, 0.07), scale, 0.02, 0.02); const up = G(hd, 0.12, 0, 0), lo = G(hd, 0.1, -0.08, 0); put(up, flat([[0,-0.05],[0.44,-0.03],[0.4,0.08],[0,0.16]], 0.2), scale); put(lo, flat([[0,-0.07],[0.36,-0.02],[0.36,0.03],[0,0.03]], 0.16), char);
    for (const s of [-1, 1]) { put(hd, bev(0.08, 0.05, 0.03, 0.01), b, 0.16, 0.1, s * 0.18); put(up, cone(0.02, 0.1, 4), horn, 0.37, -0.07, s * 0.09, Math.PI); let t = G(hd, -0.1, 0.14, s * 0.12); t.rotation.set(s * 0.45, 0, 0); for (let i = 0; i < 4; i++) { put(t, cyl(0.05 - i * 0.011, 0.062 - i * 0.011, 0.2, 5), horn, -0.09, 0, 0, 0, 0, Math.PI / 2); t = G(t, -0.18, 0, 0); t.rotation.z = -0.38; } for (let i = 0; i < 3; i++) put(hd, flat([[0,-0.03],[-0.34 - i * 0.05,0.03],[0,0.05]], 0.012), i % 2 ? b : a, -0.12, -0.1 + i * 0.09, s * 0.17, 0, s * 0.4); }
    segs[4].add(core); core.position.set(0, -0.34, 0); tip.position.set(0.45, 0, 0); hd.add(tip);
    const P = new T.Vector3(), Q = new T.Vector3(), at = (i, st, w, h, o) => { const u = i / N; return o.set(0.62 - u * 2.5 + (i < 4 ? w * -0.25 + h * 0.4 : 0) * (1 - i / 4), 0.95 + Math.cos(u * 6.6) * 0.62 * (1 - u * 0.45) + Math.sin(st.time * 2 - i * 0.55) * 0.07, Math.sin(u * 8.5 - st.time * 1.6) * 0.42 * (0.25 + u)); };
    anim.push((st, w, h) => { for (let i = 0; i < N; i++) { at(i, st, w, h, P); at(i - 0.6, st, w, h, Q); segs[i].position.copy(P); segs[i].rotation.set(0, Math.atan2(-(Q.z - P.z), Q.x - P.x), Math.atan2(Q.y - P.y, Math.hypot(Q.x - P.x, Q.z - P.z)), 'YXZ'); } at(-1.3, st, w, h, P); hd.position.set(P.x + 0.06, P.y - 0.02, P.z); hd.rotation.set(0, 0, -0.12 + w * 0.4 - h * 0.3); up.rotation.z = 0.12 + w * 0.5; lo.rotation.z = -0.12 - w * 0.4; });
    // it has no legs to stand on: whatever strikes, the rest of the chain goes after it
    const whole = (from, to, headFirst) => ({ chain(X, w) { const root0 = Q.copy(segs[from].position).clone(), end = headFirst ? X.clone().addScaledVector(X.clone().sub(root0).normalize(), -0.45) : X; const n = Math.abs(to - from); for (let i = 1; i <= n; i++) { const k = i / n, g = segs[from + Math.sign(to - from) * i]; P.lerpVectors(root0, end, k); P.y += Math.sin(k * Math.PI) * 0.22; g.position.lerp(P, w); } if (headFirst) hd.position.lerp(end, w);
      for (let i = Math.min(from, to); i <= Math.max(from, to); i++) { const p = segs[Math.max(0, i - 1)].position, q = segs[Math.min(N - 1, i + 1)].position; Q.subVectors(p, q); segs[i].rotation.set(0, Math.atan2(-Q.z, Q.x), Math.atan2(Q.y, Math.hypot(Q.x, Q.z)), 'YXZ'); }
      if (headFirst) { Q.subVectors(X, root0); hd.rotation.set(0, lerp(0, Math.atan2(-Q.z, Q.x), w), lerp(hd.rotation.z, Math.atan2(Q.y, Math.hypot(Q.x, Q.z)), w), 'YXZ'); } }, tip:headFirst ? tipOf(hd, 0.45) : tipOf(segs[N - 1], -0.1) });
    limbs.jaw = whole(6, 0, true); limbs.tail = limbs.flankR = limbs.flankL = whole(4, N - 1, false);
  }

  if (who === 'watcher') {                     // an eye behind stone lids, trailing roots of light
    height = 1.5; const shell = hide('#3b3550'), rim = hide('#8d86a8', { metalness:0.4 }), white = hide('#d9d4e6', { roughness:0.3 }), b0 = G(body);
    put(b0, new T.SphereGeometry(0.5, 16, 12), white).material.flatShading = false; const eye = G(b0); put(eye, cyl(0.27, 0.3, 0.05, 20), b, 0.46, 0, 0, 0, 0, -Math.PI / 2); put(eye, cyl(0.2, 0.2, 0.06, 20), a, 0.475, 0, 0, 0, 0, -Math.PI / 2); put(eye, bev(0.03, 0.3, 0.07, 0.01), mat('#050308'), 0.515);
    const lids = [1, -1].map(s => { const g = G(b0); for (let i = 0; i < 3; i++) { const p = put(g, new T.SphereGeometry(0.58 + i * 0.035, 9, 4, Math.PI * 0.5, Math.PI, 0.3 + i * 0.32, 0.38), shell); p.rotation.set(s > 0 ? 0 : Math.PI, 0, 0); p.scale.x = -1; p.material.side = T.DoubleSide; } const back = put(g, new T.SphereGeometry(0.6, 9, 5, 0, Math.PI * 2, 0, 1.2), shell); back.rotation.z = s > 0 ? 0.75 : Math.PI - 0.75; return g; });
    core.position.set(-0.62, 0.0, 0); b0.add(core); const rings = [0, 1].map(i => { const g = G(b0); for (let k = 0; k < 9; k++) { const t = k / 9 * 6.283, q = put(g, bev(0.2, 0.07, 0.05, 0.015), k % 3 ? rim : (i ? b : a)); q.position.set(Math.cos(t) * (0.88 + i * 0.2), Math.sin(t) * (0.88 + i * 0.2), 0); q.rotation.z = t + Math.PI / 2; } return g; });
    const roots = []; for (let i = 0; i < 7; i++) { const t = i / 7 * 6.283; let g = G(b0, Math.cos(t) * 0.26 - 0.08, -0.46, Math.sin(t) * 0.26); for (let k = 0; k < 5; k++) { put(g, cyl(0.05 - k * 0.009, 0.042 - k * 0.009, 0.24, 5), k === 4 ? b : shell, 0, -0.11); roots.push({ g, i, k }); g = G(g, 0, -0.21, 0); } const own = roots.slice(-5); limb('root' + (i + 1), own[0].g, tipOf(own[4].g, 0, -0.23), w => { for (const r of own) { r.g.rotation.x *= 1 - w; r.g.rotation.z *= 1 - w; } }); }
    tip.position.set(0.55, 0, 0); b0.add(tip);
    anim.push((st, w, h) => { const open = 0.35 + Math.max(0, Math.sin(st.time * 0.7)) * 0.05 - w * 0.55 + h * 0.4; lids[0].rotation.z = open; lids[1].rotation.z = -open; eye.rotation.set(0, Math.sin(st.time * 0.8) * 0.25 * (1 - h), Math.sin(st.time * 1.1) * 0.12); rings[0].rotation.set(st.time * 0.5, 0.9 + w * 2, st.time * 0.6); rings[1].rotation.set(1.2 - st.time * 0.35, 0.4, -st.time * 0.45 - w * 2); for (const r of roots) { r.g.rotation.z = Math.sin(st.time * 1.8 - r.k * 0.7 + r.i) * 0.16 - st.moving * 0.12; r.g.rotation.x = Math.cos(st.time * 1.5 - r.k * 0.6 + r.i * 2) * 0.13; } });
  }

  // tubes run along x: [x, below, above, half-width]
  const tube = rows => plate(rows).rotateZ(-Math.PI / 2);

  if (who === 'leech') {                       // a knuckle-walker with no eyes: a ring of teeth, a cage of ribs, and what it has dug up worn as plates
    height = 1.9; const skin = hide('#8d8a86', { side:T.DoubleSide }), dark = hide('#3b3437', { side:T.DoubleSide }), bone = hide('#d8cdb4', { roughness:0.5 }), b0 = G(body, 0, 1.15, 0);
    put(b0, tube([[-0.62, 0.12, 0.14, 0.13], [-0.3, 0.2, 0.24, 0.2], [0.1, 0.3, 0.36, 0.34], [0.38, 0.24, 0.3, 0.32], [0.5, 0.1, 0.14, 0.14]]), dark); b0.rotation.z = 0.35;
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const q = put(b0, new T.TorusGeometry(0.33 - Math.abs(i - 2.6) * 0.035, 0.026, 4, 7, 2.3), bone, -0.32 + i * 0.17, 0.02, 0, 0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0); q.rotation.z = -0.4; }
    for (let i = 0; i < 7; i++) put(b0, cone(0.045, 0.34 - Math.abs(i - 3) * 0.045, 4), bone, -0.52 + i * 0.16, 0.36 - Math.abs(i - 3.4) * 0.035, 0, 0, 0, 0.55);
    core.position.set(0.05, 0, 0); b0.add(core);
    const nk = G(b0, 0.45, 0.05, 0), hd = G(nk, 0.28, 0.04, 0); put(nk, tube([[-0.05, 0.13, 0.15, 0.14], [0.32, 0.12, 0.14, 0.13]]), skin); nk.rotation.z = -0.35; put(hd, tube([[-0.02, 0.13, 0.17, 0.15], [0.16, 0.2, 0.22, 0.2], [0.3, 0.16, 0.18, 0.17]]), skin); put(hd, cyl(0.13, 0.05, 0.18, 9), mat('#1a0b10', { side:T.DoubleSide }), 0.24, 0, 0, 0, 0, -Math.PI / 2);
    for (let i = 0; i < 9; i++) { const t = i / 9 * 6.283, q = put(hd, cone(0.024, 0.15, 4), bone, 0.31, Math.sin(t) * 0.12, Math.cos(t) * 0.12); q.rotation.set(0, 0, -Math.PI / 2 + Math.sin(t) * 0.5); }
    const petals = [0, 1, 2, 3].map(i => { const g = G(hd, 0.26, 0, 0); g.rotation.x = i * Math.PI / 2 + Math.PI / 4; const p = G(g, 0, 0.15, 0); put(p, flat([[0, -0.07], [0.26, -0.035], [0.32, 0], [0.26, 0.035], [0, 0.07]], 0.03), skin, 0, 0, 0, Math.PI / 2); for (const x of [0.12, 0.22]) put(p, cone(0.016, 0.09, 4), bone, x, -0.05, 0, Math.PI); return p; });
    put(hd, ico(0.05), b, 0.27);
    const armsL = [1, -1].map(s => { const u1 = G(b0, 0.3, 0.1, s * 0.34), l1 = G(u1, 0, -0.62, 0); put(u1, cyl(0.075, 0.05, 0.62, 6), skin, 0, -0.31); put(u1, ico(0.13, 0), bone, 0, 0.02, s * 0.03); put(l1, cyl(0.045, 0.065, 0.7, 6), dark, 0, -0.35); put(l1, cone(0.05, 0.3, 4), bone, -0.05, 0.03, 0, 0, 0, 0.8); for (const z of [-0.07, 0, 0.07]) { const c = put(l1, cone(0.026, 0.34, 4), bone, 0.09, -0.8, z); c.rotation.z = Math.PI + 0.45; } limb(s > 0 ? 'armR' : 'armL', u1, tipOf(l1, 0.16, -0.95), w => { l1.rotation.z = lerp(l1.rotation.z, 0.2, w); }); return { u1, l1, s }; });
    const hind = [1, -1].map(s => { const u1 = G(b0, -0.42, -0.02, s * 0.18), l1 = G(u1, 0.05, -0.42, 0); put(u1, cyl(0.085, 0.055, 0.46, 6), dark, 0.02, -0.21, 0, 0, 0, 0.1); put(l1, cyl(0.05, 0.035, 0.46, 6), skin, -0.04, -0.22, 0, 0, 0, -0.15); put(l1, bev(0.24, 0.06, 0.12, 0.02), bone, 0.02, -0.45); limb(s > 0 ? 'hindR' : 'hindL', u1, tipOf(l1, 0.1, -0.46), w => { l1.rotation.z = lerp(l1.rotation.z, -0.1, w); }); return { u1, l1, s }; });
    const shells = [0, 1, 2].map(i => { const g = G(b0, [0.18, -0.12, -0.38][i], 0.38, 0); put(g, plate([[-0.04, 0.3, 0.26, 0.42], [0.08, 0.24, 0.22, 0.34], [0.17, 0.08, 0.08, 0.12]]), bone).userData.solo = true; put(g, oct(0.06), a, 0, 0.17).userData.solo = true; g.scale.setScalar(0.001); return { g, k:0 }; });
    tip.position.set(0.4, 0, 0); hd.add(tip);
    anim.push((st, w, h, dt) => { const id = st.act && st.act.id, q = st.gait * 9 + st.time * 0.6, leap = id === 'latch' ? 1 : 0, dig = id === 'exhume' ? 1 : 0; b0.position.y = 1.12 - w * 0.2 * (1 + leap) + h * 0.12 + Math.abs(Math.sin(q)) * 0.05 * st.moving; b0.rotation.z = 0.35 + w * (dig ? 0.75 : 0.2) - h * (0.3 + leap * 0.35); nk.rotation.z = -0.35 - w * 0.2 + h * 0.3 + Math.sin(st.time * 2.1) * 0.06; hd.rotation.y = Math.sin(st.time * 1.3) * 0.25 * (1 - w);
      petals.forEach((p, i) => p.rotation.z = 0.25 + w * 0.75 - h * 0.2 + Math.sin(st.time * 5 + i) * 0.05); armsL.forEach((A, i) => { const strike = id === 'rake' || dig || leap ? 1 : 0.4, sw = Math.sin(q * 0.5 + i * Math.PI) * 0.55 * st.moving; A.u1.rotation.z = 0.1 + sw + w * 1.5 * strike * (dig ? 1.5 : 1) + h * (0.9 - i * 0.3) * strike; A.u1.rotation.x = A.s * (-0.25 - w * 0.35 + h * 0.25); A.l1.rotation.z = -0.35 + w * 0.5 + h * 0.3 - Math.max(0, -sw) * 0.8; });
      hind.forEach((L, i) => { const sw = Math.sin(q * 0.5 + i * Math.PI + 1.6) * 0.5 * st.moving; L.u1.rotation.z = 0.35 + sw - w * 0.2; L.l1.rotation.z = -1.0 - sw * 0.6; }); shells.forEach((s, i) => { s.k += ((st.shell > i ? 1 : 0) - s.k) * Math.min(1, dt * 14); s.g.scale.setScalar(Math.max(0.001, s.k)); s.g.position.y = 0.36 + (1 - s.k) * 0.4; }); });
  }

  if (who === 'ashmaw') {                      // the boss: a furnace on four legs. Plates of cooled slag, fire in the seams, ragged wings it no longer flies with
    height = 3.7; const hideR = hide('#7a2318', { side:T.DoubleSide, roughness:0.65 }), slag = hide('#2b1d1c', { side:T.DoubleSide }), belly = hide('#b98a5e', { side:T.DoubleSide }), horn = hide('#cdbb95', { roughness:0.45 }), web = hide('#4a1712', { side:T.DoubleSide, roughness:0.95 }), b0 = G(body, 0, 1.75, 0);
    put(b0, tube([[-1.75, 0.3, 0.34, 0.3], [-1.2, 0.58, 0.56, 0.58], [-0.3, 0.74, 0.66, 0.74], [0.6, 0.86, 0.78, 0.84], [1.15, 0.62, 0.66, 0.62], [1.4, 0.34, 0.42, 0.36]]), hideR);
    for (let i = 0; i < 6; i++) put(b0, tube([[-1.25 + i * 0.42, 0.66 + Math.sin(i * 0.6) * 0.18, 0.02, 0.46], [-0.92 + i * 0.42, 0.7 + Math.sin(i * 0.6) * 0.18, 0.02, 0.5]]), belly);
    for (let i = 0; i < 9; i++) { const k = 1 - Math.abs(i - 5) * 0.1; put(b0, flat([[-0.2 * k, 0], [0.2 * k, 0], [-0.06, 0.52 * k]], 0.07), slag, -1.5 + i * 0.35, 0.42 + k * 0.28, 0); put(b0, bev(0.05, 0.05, 0.5 * k, 0.015), a, -1.33 + i * 0.35, 0.44 + k * 0.24, 0); }
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { put(b0, flat([[-0.2, -0.16], [0.17, -0.13], [0.22, 0.12], [-0.1, 0.2]], 0.04), slag, -1.05 + i * 0.33, 0.12 + (i % 2) * 0.24, s * (0.66 + Math.sin(i * 0.55) * 0.13), s * -0.25, 0, i * 0.7); if (i % 2) put(b0, bev(0.24, 0.025, 0.03, 0.008), a, -0.98 + i * 0.33, -0.12, s * (0.7 + Math.sin(i * 0.55) * 0.12), 0, 0, 0.5 - i * 0.2); }
    // neck and head
    const neck = []; let p = G(b0, 1.22, 0.22, 0); for (let i = 0; i < 6; i++) { const k = 1 - i * 0.09; put(p, tube([[-0.08, 0.36 * k, 0.38 * k, 0.34 * k], [0.5, 0.31 * k, 0.33 * k, 0.3 * k]]), i % 2 ? hideR : slag); put(p, tube([[0, 0.4 * k, 0.02, 0.22 * k], [0.4, 0.36 * k, 0.02, 0.2 * k]]), belly); put(p, flat([[-0.12, 0], [0.12, 0], [-0.1, 0.34 * k]], 0.05), slag, 0.2, 0.32 * k); neck.push(p); p = G(p, 0.42, 0, 0); }
    const hd = G(p, 0.02, 0, 0), up = G(hd, 0.1, 0.02, 0), lo = G(hd, 0.12, -0.12, 0);
    put(hd, tube([[-0.22, 0.24, 0.26, 0.26], [0.12, 0.26, 0.32, 0.34], [0.36, 0.12, 0.27, 0.27]]), hideR); put(up, tube([[0.1, 0.06, 0.24, 0.25], [0.5, 0.05, 0.17, 0.18], [0.82, 0.05, 0.15, 0.15], [0.94, 0.01, 0.04, 0.06]]), hideR); put(lo, tube([[0, 0.12, 0.02, 0.2], [0.5, 0.09, 0.02, 0.14], [0.8, 0.05, 0.02, 0.09]]), slag);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { put(up, cone(0.026, 0.16, 4), horn, 0.34 + i * 0.1, -0.1, s * (0.19 - i * 0.014), Math.PI); if (i < 5) put(lo, cone(0.022, 0.13, 4), horn, 0.28 + i * 0.1, 0.06, s * (0.15 - i * 0.014)); }
    for (const s of [-1, 1]) { put(up, ico(0.055, 1), b, 0.24, 0.17, s * 0.215); put(up, bev(0.3, 0.07, 0.09, 0.02), slag, 0.24, 0.25, s * 0.2, 0, 0, -0.25); put(up, cone(0.05, 0.16, 4), slag, 0.8, 0.17, s * 0.08, 0, 0, 0.5); let t = G(hd, -0.02, 0.26, s * 0.2); t.rotation.set(s * 0.45, 0, 0.35); for (let i = 0; i < 5; i++) { put(t, cyl(0.075 - i * 0.014, 0.09 - i * 0.014, 0.28, 6), horn, -0.13, 0, 0, 0, 0, Math.PI / 2); t = G(t, -0.25, 0, 0); t.rotation.z = -0.2; } for (let i = 0; i < 3; i++) put(hd, flat([[0, -0.05], [-0.42 + i * 0.08, 0.03], [0, 0.07]], 0.02), slag, -0.04, -0.16 + i * 0.13, s * 0.3, 0, s * 0.5); }
    core.position.set(0.18, -0.2, 0); neck[1].add(core); const maw = put(hd, ico(0.13, 1), a, 0.3, -0.05); maw.userData.solo = true; tip.position.set(1.0, 0, 0); hd.add(tip);
    // tail
    const tail = []; p = G(b0, -1.62, 0.04, 0); for (let i = 0; i < 9; i++) { const k = 1 - i * 0.095; put(p, tube([[-0.46, 0.27 * k * 0.9, 0.3 * k * 0.9, 0.27 * k * 0.9], [0.04, 0.3 * k, 0.34 * k, 0.3 * k]]), i % 2 ? slag : hideR); put(p, flat([[-0.12, 0], [0.1, 0], [-0.16, 0.36 * k]], 0.05), slag, -0.2, 0.28 * k); tail.push({ g:p, i }); p = G(p, -0.42, 0, 0); } for (const s of [-1, 0, 1]) put(p, cone(0.06, 0.5, 4), horn, -0.12, 0, s * 0.08, 0, s * 0.5, Math.PI / 2);
    // legs
    const legs = []; for (const x of [0.85, -1.05]) for (const s of [1, -1]) { const F = x > 0, u1 = G(b0, x, -0.1, s * 0.66), l1 = G(u1, F ? -0.08 : -0.18, -0.8, s * 0.06), ft = G(l1, F ? 0.05 : 0.12, -0.76, 0); put(u1, ico(F ? 0.36 : 0.42, 1), hideR, 0, -0.12, 0).scale.set(1, 1.25, 0.7); put(u1, cyl(0.27, 0.17, 0.74, 7), hideR, F ? -0.04 : -0.09, -0.46, s * 0.03, 0, 0, F ? -0.1 : -0.22); put(l1, cyl(0.17, 0.12, 0.78, 7), slag, F ? 0.02 : 0.06, -0.38, 0, 0, 0, F ? 0.07 : 0.16); put(l1, cone(0.1, 0.34, 4), slag, -0.14, 0.02, 0, 0, 0, 1); put(ft, bev(0.42, 0.16, 0.36, 0.05), slag, 0.1, -0.03); for (const z of [-0.12, 0, 0.12]) put(ft, cone(0.045, 0.26, 4), horn, 0.38, -0.05, z, 0, 0, -Math.PI / 2 - 0.25); legs.push({ u1, l1, ft, F, s, q:(F ? 0 : Math.PI) + (s > 0 ? 0 : Math.PI), id:(F ? 'fore' : 'hind') + (s > 0 ? 'R' : 'L') }); limb((F ? 'fore' : 'hind') + (s > 0 ? 'R' : 'L'), u1, tipOf(ft, 0.48, -0.06), w => { l1.rotation.z *= 1 - w * 0.8; ft.rotation.z = lerp(ft.rotation.z, -0.9, w); }); }
    // wings, torn, half folded
    const wings = [1, -1].map(s => { const g = G(b0, 0.35, 0.62, s * 0.42), g2 = G(g, -0.35, 1.15, 0); put(g, cyl(0.06, 0.1, 1.2, 6), slag, -0.17, 0.57, 0, 0, 0, 0.3); const fingers = [0.5, 1.05, 1.6].map((r0, i) => { const f0 = G(g2); f0.rotation.z = r0; put(f0, cyl(0.02, 0.05, 1.5 - i * 0.15, 5), slag, 0, 0.72); return f0; }); const skinW = [[[0, 0], [-0.72, 1.31], [-0.55, 0.66], [-1.17, 0.67], [-0.72, 0.2], [-1.2, -0.04], [-0.55, -0.4], [0.3, -1.05]]]; put(g2, flat(skinW[0], 0.012), web); put(g2, cone(0.05, 0.26, 4), horn, 0.04, 0.12); limb(s > 0 ? 'wingR' : 'wingL', g, tipOf(g2, -0.72, 1.3), w => { g2.rotation.z = lerp(g2.rotation.z, 0.3, w); }); return { g, g2, s }; });
    limb('jaw', neck[0], tipOf(hd, 1.0), w => { neck.forEach((n, i) => { if (i) n.rotation.z *= 1 - w * 0.85; n.rotation.y *= 1 - w; }); hd.rotation.z *= 1 - w * 0.6; }); limb('tail', tail[0].g, tipOf(tail[8].g, -0.55), w => { tail.forEach(q => { q.g.rotation.y *= 1 - w; q.g.rotation.z *= 1 - w; }); });
    let spread = 0, snap = 0;
    anim.push((st, w, h, dt) => { const id = st.act && st.act.id, t = st.time, br = st.breath ? 1 : 0, roar = st.roar || 0; snap += ((id === 'breath' ? (br ? 1 : w * 0.35) : id === 'embers' ? w * 0.5 + h : roar) - snap) * Math.min(1, dt * 9); spread += ((roar ? 1 : id === 'breath' || id === 'embers' ? 0.55 : id === 'tail' ? 0.4 : 0.12) - spread) * Math.min(1, dt * 5);
      const rear = id === 'breath' ? w * (1 - br) : id === 'embers' ? w * 0.9 : roar * 0.6, claw = id === 'claw' ? 1 : 0, spin = id === 'tail' ? 1 : 0; b0.position.y = 1.72 + Math.sin(t * 1.4) * 0.03 + rear * 0.1 - w * claw * 0.05; b0.rotation.set(0, spin * (w * 0.35 - h * 0.5), rear * 0.14 + claw * (w * 0.12 - h * 0.1) + Math.sin(t * 1.4) * 0.008);
      const turn = st.turn || 0; neck.forEach((n, i) => { const curve = [0.62, 0.34, 0.12, -0.12, -0.36, -0.42][i]; n.rotation.set(0, -turn / 6 - Math.sin(t * 0.8 - i * 0.4) * 0.03 * (1 - br), curve + rear * (i < 3 ? 0.16 : -0.05) - br * (i < 3 ? 0.17 : 0.02) + (id === 'embers' ? (w + h) * 0.13 : 0) - claw * h * 0.06 + Math.sin(t * 1.4 - i * 0.5) * 0.015); }); hd.rotation.z = -0.25 - br * 0.12 + (id === 'embers' ? h * 0.4 : 0) + roar * 0.35; up.rotation.z = 0.05 + snap * 0.38; lo.rotation.z = -0.08 - snap * 0.5; maw.scale.setScalar(0.4 + snap * 1.2 + (st.throat ? 0.5 : 0));
      tail.forEach(T0 => { T0.g.rotation.set(0, Math.sin(t * 1.1 - T0.i * 0.5) * 0.09 + spin * (w * 0.2 - h * 0.42), T0.i < 3 ? 0.13 : T0.i < 6 ? -0.03 : -0.13); });
      legs.forEach(L => { const q = Math.sin(st.gait * 4.2 + L.q) * st.moving, lift = Math.max(0, Math.cos(st.gait * 4.2 + L.q)) * st.moving, hit = claw && L.F && L.s > 0 ? 1 : 0; L.u1.rotation.z = (L.F ? 0.08 : 0.16) + q * 0.32 + hit * (w * 1.35 + h * 0.75); L.l1.rotation.z = (L.F ? -0.12 : -0.24) - lift * 0.5 + hit * (-w * 0.9 + h * 0.2); L.ft.rotation.z = -(L.u1.rotation.z + L.l1.rotation.z) * 0.9; });
      wings.forEach(W1 => { W1.g.rotation.set(W1.s * (0.42 + spread * 0.55 + Math.sin(t * 1.6) * 0.03), W1.s * -0.35 * spread, 0.55 - spread * 0.5); W1.g2.rotation.set(W1.s * spread * 0.2, 0, 0.75 - spread * 0.95); }); if (st.drake) drake(st, w, h, dt); });
    // with the rules of core/ashmaw.js it stands on the four paws the fight gives it. The body goes down, up and to one knee, and the legs fold to whatever is left between hip and paw
    const D = { low:0, up:0, slack:0, cock:0, gape:0, brace:0, knee:[0, 0, 0, 0], coil:0, bite:0, rear:0, paws:null }, DOWN = [0.62, 0.3, -0.12, -0.42, -0.48, -0.22], LIFT = [0.6, 0.02, -0.12, -0.04, 0.16, 0.26], COIL = [[0.75, 0.35, -0.1, -0.4, -0.45, -0.2], [0.3, 0.4, 0.42, 0.38, 0.3, 0.2]], BITE = [0.7, 0.5, -0.3, -1, -0.9, -0.3], M0 = new T.Matrix4(), T0 = new T.Vector3();
    const near = (k, to, rate, dt) => { D[k] += (to - D[k]) * (1 - Math.exp(-rate * dt)); return D[k]; };
    function drake(st, w, h, dt) {
      const d = st.drake, t = st.time, free = st.calm ? 0 : 1; D.low = d.low; D.up = d.up; const slack = near('slack', d.open ? 1 : 0, 5, dt), cock = near('cock', d.cock, d.fire ? 22 : 9, dt), gape = near('gape', d.fire ? 1 : d.still ? 0.15 : d.open ? 0.5 : d.up * 0.8 + d.cock * 0.35 + (st.act && st.act.limbs && st.act.limbs.includes('jaw') && st.act.p < st.act.wind * 1.15 ? 0.8 : 0), 14, dt), brace = near('brace', d.brace, 6, dt), coil = near('coil', d.coil && !(w + h > 0.01) ? 1 : 0, 3.5, dt), low = D.low, up = D.up; d.knee.forEach((k, i) => { D.knee[i] += (k - D.knee[i]) * (1 - Math.exp(-7 * dt)); });
      // a foot stays where it stands. When the body is thrown forward faster than feet can go, they come after it
      const go = Math.max(0.02, dt) * 8; D.paws ??= d.paws.map(p => [...p]); D.paws.forEach((q, i) => { const p = d.paws[i], x = p[0] - q[0], z = p[2] - q[2], far = Math.hypot(x, z), k = far > go ? go / far : 1; q[0] += x * k; q[2] += z * k; q[1] += (p[1] - q[1]) * Math.min(1, dt * 40); });
      // a bite: the neck draws back, comes down on the blow, and the head is among them
      const bites = st.act && st.act.limbs && st.act.limbs.includes('jaw') ? st.act : null, wp = bites ? bites.p * bites.time - bites.windT : 0, bite = near('bite', bites && wp > -0.06 && bites.p < 0.8 ? 1 : 0, wp > -0.06 && bites ? 26 : 7, dt), rear = near('rear', bites && wp <= -0.06 ? 1 : 0, bites && wp > -0.06 ? 26 : 9, dt); limbs.jaw.open = null; limbs.jaw.chain = () => {};
      const K = D.knee, fore = K[0] + K[1], hind = K[2] + K[3], side = K[0] + K[2] - K[1] - K[3], quiver = d.still && free ? Math.sin(t * 60) * 0.004 : 0, bob = D.paws.reduce((n, p) => n + p[1], 0) * 0.05;
      b0.position.y -= 0.06 + low * 0.42 + (fore + hind) * 0.3 - bob - up * 0.04 + brace * 0.1; b0.position.x = -low * 0.12 + cock * -0.1 + (d.fire ? -0.06 : 0); b0.rotation.z += -low * 0.32 + up * 0.13 - fore * 0.2 + hind * 0.16 + brace * 0.07 + quiver; b0.rotation.x += side * 0.17;
      const pitch = b0.rotation.z; neck.forEach((n, i) => { const rest = n.rotation.z, down = DOWN[i] + (i === 0 ? -pitch * 0.4 : 0) + cock * [0.34, 0.2, -0.05, -0.22, -0.2, 0][i] - slack * [0.34, 0.2, 0.02, -0.1, -0.14, -0.1][i], lift = LIFT[i], a = Math.max(low, slack * 0.85); let z = rest + cock * (1 - low) * [0.16, 0.12, 0, -0.1, -0.14, -0.04][i]; z += (down - z) * a; z += (lift - z) * up; z += (COIL[0][i] - z) * coil * 0.8 * (1 - bite); z += rear * [0.3, 0.24, 0, -0.2, -0.22, -0.06][i]; z += (BITE[i] - z) * bite; n.rotation.z = z + quiver * 2; });
      // the head is level with where it breathes, looks up with the neck, and hangs when it is spent
      let sum = pitch; for (const n of neck) sum += n.rotation.z; const level = -sum - 0.04; hd.rotation.z += (level - hd.rotation.z) * Math.max(low, cock * 0.7) * (1 - slack); hd.rotation.z += (level * 0.75 - 0.12 - hd.rotation.z) * slack; hd.rotation.z += (0.38 - hd.rotation.z) * up; hd.rotation.z += (-0.1 - hd.rotation.z) * bite; up_(gape);
      if (Math.abs(d.aim) > 1e-4) { let yaw = -d.aim; for (let n = 0; n < 3; n++) { neck.forEach((q, i) => { q.rotation.y = yaw * [0.3, 0.24, 0.16, 0.12, 0.1, 0.08][i]; }); b0.updateMatrix(); body.updateMatrixWorld(true); hd.getWorldPosition(T0); const from = T0.clone(); tip.getWorldPosition(T0); T0.sub(from).applyQuaternion(root.quaternion.clone().invert()); const is = Math.atan2(T0.z, T0.x); yaw -= Math.atan2(Math.sin(d.aim - is), Math.cos(d.aim - is)); } }
      if (coil > 0.001) neck.forEach((q, i) => { q.rotation.y += COIL[1][i] * coil; }); tail.forEach(q => { q.g.rotation.y += 0.52 * coil; if (q.i) q.g.rotation.z -= q.g.rotation.z * 0.8 * coil; q.g.rotation.z += low * (q.i < 3 ? 0.13 : -0.05) + hind * 0.05; }); if (brace > 0.01 || up > 0.01 || low > 0.01) wings.forEach(W1 => { const o = Math.max(brace, up * 0.45, low * 0.3); W1.g.rotation.set(W1.s * (0.42 + o * 0.62), W1.s * -0.35 * o, 0.55 - o * 0.55); W1.g2.rotation.set(W1.s * o * 0.2, 0, 0.75 - o); }); plant(st);
    }
    const held = [], off = [0, 0, 0, 0], glide = (i, to, by) => off[i] += clamp(to - off[i], -by, by);
    const up_ = g => { up.rotation.z = 0.05 + g * 0.42; lo.rotation.z = -0.08 - g * 0.55; maw.scale.setScalar(0.4 + g * 1.3); };
    /** Every leg folds until its paw is where the fight says. skip: the limb that strikes goes its own way. */
    plant = (st, skip = [], dt = 0) => {
      if (dt) { const p = body.position, r = body.rotation; p.x = glide(0, p.x, dt * 9); p.z = glide(1, p.z, dt * 9); r.x = glide(2, r.x, dt * 3); r.z = glide(3, r.z, dt * 3); }      // a blow broken off is let go of, not dropped
      b0.updateMatrix(); body.updateMatrix(); M0.multiplyMatrices(body.matrix, b0.matrix).invert(); const P = D.paws, tilt = b0.rotation.z + body.rotation.z;
      legs.forEach((L, i) => {
        if (skip.includes(L.id)) return; const a = L.F ? [-0.08, 0.8] : [-0.18, 0.8], b = L.F ? [0.05, 0.76] : [0.12, 0.76], A1 = Math.hypot(...a), B1 = Math.hypot(...b), k = D.knee[i], p = P[i];
        T0.set(p[0] - k * 0.75, 0.17 + p[1] + k * 0.02, p[2]).applyMatrix4(M0).sub(L.u1.position); T0.z -= L.s * 0.06; const rx = Math.atan2(-T0.z, -T0.y), deep = Math.hypot(T0.y, T0.z), full = (A1 + B1) * 0.97, long = Math.hypot(T0.x, deep), far = Math.max(0.35, long < full ? long : full + (A1 + B1) * 0.028 * (1 - Math.exp((full - long) / (A1 + B1) / 0.028))), to = Math.atan2(T0.x, deep), hip = Math.acos(Math.max(-1, Math.min(1, (A1 * A1 + far * far - B1 * B1) / (2 * A1 * far)))), one = to + hip, x = Math.sin(to) * far - Math.sin(one) * A1, y = -Math.cos(to) * far + Math.cos(one) * A1, two = Math.atan2(x, -y);
        const r1 = one - Math.atan2(...a), r2 = two - Math.atan2(...b) - r1; L.u1.rotation.set(rx, 0, r1); L.l1.rotation.z = r2; L.ft.rotation.set(-rx * 0.8, 0, -(r1 + r2) - tilt - (p[1] > 0.02 ? Math.min(0.5, p[1] * 1.3) : 0) - k * 0.9);
      });
      const ease1 = (o, n, most) => { const was = held[n], q = o.quaternion, a = was ? was.angleTo(q) : 0; if (a > most) q.copy(was.slerp(q, most / a)); held[n] = q.clone(); };
      if (dt) { legs.forEach((L, i) => [L.u1, L.l1, L.ft].forEach((o, j) => ease1(o, i * 3 + j, dt * (skip.includes(L.id) ? 40 : 14)))); [tail[0].g, limbs.wingR.g, limbs.wingL.g].forEach((o, i) => ease1(o, 12 + i, dt * 24)); }
    };
  }

  const mats = core.userData.mats;
  // big bodies breathe and step slower, and their steps are as long as they are large, so feet stay with the floor
  const slow = size ** -0.35, PACE = { ashmaw:1.9, coil:2, squall:2.4, watcher:2 }[who] || 1.5; let W = 0, S = 0, gait = Math.random() * 6; body.scale.setScalar(size);
  // the limb that strikes: its tip is put on the cut, wherever the cut is now. The body leans after it and the others carry the weight
  const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), q1 = new T.Quaternion(), away = []; let lean = 0, sag = 0, mad = 0;
  function reach(L, w) {                                                    // X is where the tip should be, in the body's own space
    L.open?.(w); if (L.chain) { L.chain(X.clone(), w); return 0; } away.push(L);
    body.updateMatrixWorld(true); Y.copy(X).applyMatrix4(body.matrixWorld); L.g.parent.worldToLocal(Y).sub(L.g.position); L.tip.getWorldPosition(Z); L.g.worldToLocal(Z); const own = Z.length(), far = Y.length(); Z.applyQuaternion(L.g.quaternion).normalize();
    q1.setFromUnitVectors(Z, Y.normalize()).multiply(L.g.quaternion); L.g.quaternion.slerp(q1, w); L.g.scale.setScalar(lerp(1, clamp(far / own, 0.6, 3), w)); return Math.max(0, far - own * 1.5) * size * w;
  }
  function strike(act, dt) {
    const c = act.cuts[0], t = act.t, W0 = act.windT, over = 0.15, lead = over / 2, way = Math.sign(c.to - c.from) || 1, u0 = clamp((t - W0 + lead) / over, 0, 1), u = 1 - (1 - u0) * (1 - u0), n = act.limbs.length, narrow = Math.abs(c.to - c.from) < 40, tall0 = height * size;
    const w = t < W0 ? ease(clamp(t / (W0 * 0.6), 0, 1)) : 1 - ease(clamp((t - W0 - over - 0.12) / Math.max(0.1, act.time - W0 - over - 0.2), 0, 1)), ext = u > 0 ? lerp(0.62, 1, Math.min(1, u * 2.2)) : lerp(0.62, narrow ? 0.34 : 0.62, w), y0 = strikeAt(tall0, fly, act.low), share = (c.to - c.from) / n;
    const mid = (c.at || 0) * Math.PI / 180, gone = act.planted ? ease(clamp((t - W0 + lead) / 0.16, 0, 1)) : u > 0 ? 1 : 0, push = w * lerp(-0.35, 1, gone) * act.R * 0.13, tilt = w * lerp(-0.07, 0.1, gone);
    body.position.x += Math.cos(mid) * push; body.position.z += Math.sin(mid) * push; body.rotation.z -= Math.cos(mid) * tilt; body.rotation.x += Math.sin(mid) * tilt; if (fly > 1) body.position.y += (strikeAt(tall0, fly) - fly) * w;
    act.limbs.forEach((id, i) => { const L = limbs[id]; if (!L) return; const from = n > 1 ? c.from + share * i : c.from, to = n > 1 ? from + share : c.to, a = u > 0 ? lerp(from, to, u) : from - way * (narrow ? 0 : 14) * w;
      const aim = () => { pointOf(c, clamp(a, -95, 95), act.R * ext, X); X.y = Math.max(0.05, X.y + y0); body.updateMatrix(); X.applyMatrix4(Z0.copy(body.matrix).invert()); return reach(L, w); }, short = aim();
      if (n === 1 && (short > 0.02 || act.planted)) { const all = short > 0.02 ? Math.min(short, act.R * 0.42) : 0, go = act.planted ? lean += clamp(all - lean, -dt * 7, dt * 7) : all; body.position.x += Math.cos(mid) * go; body.position.z += Math.sin(mid) * go; aim(); } });               // a short limb brings the body along
  }
  const Z0 = new T.Matrix4();
  function pose(st, dt) {
    for (const L of away.splice(0)) { L.g.rotation.copy(L.rest); L.g.scale.setScalar(1); } body.position.z = 0; body.rotation.z = 0; const limbed = st.act && st.act.limbs && st.act.cuts.length ? st.act : null; if (limbed) st = { ...st, act:{ ...limbed, id:'limb', move:'strike' } };
    if (st.moving > 0.01) gait += dt * clamp((st.v ?? PACE) / (PACE * size), 0.25, 2.6); st = { ...st, gait, time:st.time * slow };
    const act = st.act; let w = 0, h = 0; if (act) { if (act.p < act.wind) w = ease(act.p / act.wind); else h = Math.max(0, 1 - (act.p - act.wind) / (1 - act.wind) * 1.6); }
    if (limbed) { w *= 0.35; h *= 0.35; }                                  // the rest of the body only goes along with it
    if (st.ends) w *= 1.25; sag += ((st.spent ? 1 : 0) - sag) * Math.min(1, dt * 4); mad += ((st.frenzy ? 1 : 0) - mad) * Math.min(1, dt * 9); if (sag > 0.01) { W *= 1 - 0.3 * sag; S *= 1 - 0.3 * sag; }
    W += (w - W) * Math.min(1, dt * 16); S += (h - S) * Math.min(1, dt * 28);
    for (const f of anim) f(st, W, S, dt);
    core.rotation.y += dt * (st.open ? 5 : 1.2); if (def.core === 'hunger') core.rotation.y = 0;
    core.scale.setScalar((st.throat ? (def.boss ? 1.25 : 1.6) : st.open ? 1.45 : 1) * (1 + Math.sin(st.time * (st.open ? 11 : 3)) * 0.08));
    for (const q of mats) q.emissiveIntensity = st.coreOff ? 0.04 : st.open ? 2 : 1.1; if (who !== 'cairn') a.emissiveIntensity = 0.7 + W * 0.9 + (st.breath ? 1.2 : 0) + (st.throat ? 0.9 : 0) + (st.rage || 0) * 0.35; b.emissiveIntensity = 0.65 + W;
    const f = ease(clamp(st.fallen || 0, 0, 1)), hv = (st.fly ?? fly) * (1 - f); root.children[0].position.y = hv + (fly ? Math.sin(st.time * 1.6) * 0.07 * (1 - f) : 0) + (who === 'coil' ? 0 : 0) + (fly > 1 ? f * 0.45 * size : 0);
    body.rotation.x = f * (who === 'watcher' ? 0.5 : def.boss ? 0.3 : 1.25); body.position.x = -(st.hurt || 0) * 0.12; body.scale.set(size, size * (1 - f * (def.boss ? 0.55 : 0.45)), size);
    // spent: everything hangs, and it pants. In frenzy it leans in and cannot keep still. Before a killing blow it draws itself up
    if (!f && (sag > 0.01 || mad > 0.01 || st.ends || st.look)) { const pant = Math.sin(st.time * 6) * 0.018 * sag; body.scale.y *= 1 - 0.2 * sag + pant + (st.ends ? 0.12 * clamp(act.p / act.wind, 0, 1) : 0); body.scale.x *= 1 + 0.05 * sag; body.scale.z *= 1 + 0.07 * sag; if (fly > 1) body.position.y -= fly * 0.3 * sag; body.rotation.z += -0.13 * sag * (def.boss ? 0.4 : 1) - 0.07 * mad * (def.boss ? 0.4 : 1) + (st.look ? 0.09 : 0);
      if (!st.calm && (mad > 0.05 || st.ends)) { const j = 0.018 * size * Math.max(mad, st.ends ? 0.7 : 0), t = st.time * 70; body.position.x += Math.sin(t) * j; body.position.z += Math.sin(t * 1.31) * j; } }
    if (sag > 0.01) { a.emissiveIntensity *= 1 - 0.75 * sag; b.emissiveIntensity *= 1 - 0.75 * sag; } if (mad > 0.01) { a.emissiveIntensity += mad * 0.9; b.emissiveIntensity += mad * 0.9; }
    if (!limbed) lean = 0; if (limbed && !f) strike(plant && st.drake ? { ...limbed, planted:true } : limbed, dt); if (plant && st.drake && !f) plant(st, limbed ? limbed.limbs : [], dt);
  }
  return { root, body, limbs, pose, tip, k:size, height: height * size + fly * (who === 'coil' ? 0.6 : 1), tint: A, tint2: B };
}

// join the still pieces of each limb that share a material, so a whole fight stays light to draw
function join(root) {
  const groups = []; root.traverse(o => { if (o.isGroup) groups.push(o); });
  for (const g of groups) {
    const by = new Map(); for (const m of g.children) if (m.isMesh && !m.userData.solo && !m.children.length) by.set(m.material, [...(by.get(m.material) || []), m]);
    for (const [material, list] of by) {
      if (list.length < 2) continue; const P = [], N = [];
      for (const m of list) { m.updateMatrix(); const q = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix); P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); m.geometry.dispose(); g.remove(m); }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); put(g, geo, material);
    }
  }
}

function post() {                                  // the practice post for trying skills
  const root = new T.Group(), b = G(root), w = mat('#6b4a2c', { roughness:1, metalness:0 }), s = mat('#b59a5c', { roughness:1, metalness:0 }), r = mat('#7a2a20', { roughness:1 });
  put(b, cyl(0.09, 0.11, 1.5, 7), w, 0, 0.75); put(b, cyl(0.24, 0.2, 0.62, 9), s, 0, 1.12); put(b, cyl(0.07, 0.07, 0.95, 6), w, 0, 1.22, 0, Math.PI / 2); put(b, ico(0.17, 1), s, 0, 1.6); for (const y of [0.92, 1.3]) put(b, cyl(0.245, 0.24, 0.05, 9), r, 0, y); put(b, bev(0.6, 0.1, 0.6, 0.03), w, 0, 0.05);
  return { root, tip:b, k:1, height:1.8, tint:'#b59a5c', pose(st) { b.rotation.z = -(st.hurt || 0) * 0.35 * Math.cos(st.time * 24); } };
}

/** A body out of a pack that brings its own function (docs/14-packs.md): it is given what it needs to draw, and must give back what the views read. */
function theirs(d, tall, size) {
  const f = d.kit.figure.make(d, { tall, size:size ?? 1, three:T, pointOf, colours:d.kit.figure.colours || [], glow:GLOW }), gone = [['root', !!f?.root?.traverse], ['pose', typeof f?.pose === 'function'], ...(d.cls ? [['blades', f?.blades?.length], ['limbs', f?.limbs?.length]] : [])].filter(([, ok]) => !ok).map(([k]) => k);
  if (gone.length) throw new Error(`The body of ${d.id} is not whole. Its function gave back no ${gone.join(', no ')}. docs/14-packs.md says what a body is.`);
  const own = f.pose; return Object.assign(f, { tip:f.tip || f.root, body:f.body || f.root, k:f.k ?? size ?? 1, height:f.height ?? tall ?? 2, tint:f.tint || GLOW[d.el || d.els[0]], tint2:f.tint2 || GLOW[d.el || d.els[1]], pose(st, dt) { own.call(f, st, dt); } });
}
export function make(d, { tall, size } = {}) { const f = d.id === 'post' ? post() : d.kit?.figure.make ? theirs(d, tall, size) : d.cls ? knight(d, tall) : monster(d, size); join(f.root); f.def = d; return f; }
