/* A fight seen from inside its room, the passage unless the battle says otherwise: the hall, the cameras, the bodies and every effect. It draws a battle and never decides one.
 *
 *   const passage = createPassage({ stage, canvas, lines, tags, caption, log, state, onStep, onTechnique, onEvent });
 *   if (passage.start()) passage.show(run);          // a fight from core/play.js, or any battle
 *   passage.follow(scene);      // or look in on a room of a living dungeon (core/life.js): somebody else moves it on, and people come and go
 *
 * state is the page's own: { mode:'duel'|'solo', who, look, view, speed, paused, open, circles }. It is read here on every frame.
 * With view 'walk' you stand in the room: state.walker is one of core/walk.js, state.sign(id) says what is written over the way to a room,
 * and state.chaos how far the ceiling is bent. Dragging turns the walker's head.
 * Where the dungeon has passages (core/passages.js) their first metres are drawn behind a door before you reach it, and in one you see the room at the end you face: state.sceneOf(id) gives its battle,
 * and state.roadIn(passage) those who are on the way in it. way.js draws the passage. No more than one passage or room is built in one frame.
 * state.cleared(id) says whether a room has the mark of a cleared one on its floor (waymark.js). Without it no room has.
 * state.joined says whether somebody alone is drawn as one connected body (joined.js). In a fight its version says so: from v3 on.
 * look names one of PASSAGE_LOOKS, or 'own' for the look the room itself has.
 * A fight moves in steps of 1/60 whatever the screen does, and bodies are drawn between their last two places, so seen(u) is a unit where it is drawn.
 * onStep(dt) runs after each step of the battle, so the page can start another. onTechnique(u) runs when one opens, and onEvent(e) for each event once it is drawn.
 */
import * as THREE from 'three';
import { sectorOf } from '../core/battle.js';
import { ceilingAt, headOf, riseTo } from '../core/measure.js';
import { METRICS } from '../core/metrics.js';
import { isAcute, isObtuse } from '../core/geometry.js';
import { MIX, PASSAGE_LOOKS, groundIn, lightHex, wallsIn } from '../core/looks.js';
import { STEP, fixed } from '../core/play.js';
import { spotAt } from '../core/passages.js';
import { mkRng } from '../core/rng.js';
import { clearSpot, cornersOf, doorAt, fromWall, inDoor, keepIn, makePassage, openFor, sizeOf, stretches, wallsOf } from '../core/room.js';
import { feelOf, statsOf } from '../core/roster.js';
import { trapsOn } from '../core/traps.js';
import { carrierOf } from '../core/aura.js';
import { bodyFor } from '../core/knight-bodies.js';
import { beastAura } from './aura.js';
import { blocks, doorway, glowTex, makeTexture, makeTextures, matter } from './blocks.js';
import { bodyView } from './body-view.js';
import { ETHER, GLOW, make, strikeAt } from './figures.js';
import { bandOf, raise } from './hall.js';
import { cutMark, knightAura } from './knight-aura.js';
import { stand } from './objects.js';
import { lay } from './traps.js';
import { createMarks } from './marks.js';
import { createFurnace, poseOf } from './ashmaw.js';
import { createSigns } from './groups.js';
import { createMoves } from './moves.js';
import { stairwell } from './stairs.js';
import { inlay } from './waymark.js';
import { buildWay } from './way.js';

const ANGLES = new URLSearchParams(location.search).has('angles'), BODY = new URLSearchParams(location.search).has('body');            // for building: the hidden angles of the auras, and the joints, weight and clocks of the bodies
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ── arcs of light and flat shapes ──
/** The light a cut leaves behind, built from its own angle: roll, where it starts, where it stops.
 *  A ribbon between two radii. in/out are how solid each edge is; the tail always thins to nothing. */
const SEG = 46;
export const PALE = {}; for (const e in GLOW) PALE[e] = '#' + new THREE.Color(GLOW[e]).lerp(new THREE.Color('#ffffff'), 0.62).getHexString();
function ribbon(c, r0, r1, inner, outer, tone0, tone1, s0 = 0, s1 = 1, floor = c.floor ?? -1.06) {
  const P = [], C = [], f = c.roll * Math.PI / 180, a0 = c.from * Math.PI / 180, a1 = c.to * Math.PI / 180, A = new THREE.Color(tone0), B = new THREE.Color(tone1);
  const at = (s, r) => { const a = a0 + (a1 - a0) * s; return [Math.cos(a) * r, Math.max(floor, Math.sin(a) * Math.sin(f) * r), Math.sin(a) * Math.cos(f) * r]; };
  const fade = s => s < s0 || s > s1 ? 0 : Math.min(1, (s - s0) / (s1 - s0) * 1.5) * Math.min(1, (s1 - s) / (s1 - s0) * 9 + 0.12);
  const vert = (s, o) => { const col = o ? B : A; P.push(...at(s, o ? r1(s) : r0(s))); C.push(col.r, col.g, col.b, (o ? outer : inner) * fade(s)); };
  for (let i = 0; i < SEG; i++) { const s = i / SEG, q = (i + 1) / SEG; vert(s, 1); vert(q, 1); vert(s, 0); vert(q, 1); vert(q, 0); vert(s, 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); return g;
}
function thrustGeo(R, w, tone) {
  const P = [], C = [], k = new THREE.Color(tone), v = (x, y, z, a) => { P.push(x, y, z); C.push(k.r, k.g, k.b, a); };
  for (const [Y, Z] of [[0, 1], [1, 0], [0.7, 0.7], [-0.7, 0.7]]) for (const s of [1, -1]) { const h = w * 0.3 * s; v(0.4, 0, 0, 0); v(R * 0.66, h * Y, h * Z, 0.1); v(R * 0.7, 0, 0, 0.9); v(R * 0.66, h * Y, h * Z, 0.1); v(R, 0, 0, 1); v(R * 0.7, 0, 0, 0.9); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); return g;
}
function arcMesh(c, R, w, el, hit, detail = 1) {
  const g = new THREE.Group(), tone = PALE[el] || '#dfe6ff', soft = '#' + new THREE.Color(GLOW[el] || '#9ab').lerp(new THREE.Color('#ffffff'), 0.34).getHexString(), k = hit ? 1 : 0.5;
  const add = (geo, op, glow) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors:true, transparent:true, opacity:op, side:THREE.DoubleSide, depthWrite:false, toneMapped:false, blending:glow ? THREE.AdditiveBlending : THREE.NormalBlending })); m.userData.op = op; m.renderOrder = 3 + g.children.length; m.frustumCulled = false; g.add(m); };
  if (c.thrust) { add(thrustGeo(R, w * 1.5, tone), 0.6 * k); add(thrustGeo(R, w * 0.5, '#ffffff'), 0.9 * k); return g; }
  const wide = s => Math.pow(Math.sin(Math.PI * Math.min(1, 0.04 + s * 0.93)), 0.8) * (0.35 + 0.65 * s) * w, out = () => R;
  add(ribbon(c, s => R - wide(s) * 1.5, out, 0, 0.78, soft, tone), k);                                        // the pale body, clear on the inside
  add(ribbon(c, out, s => R + 0.03 + wide(s) * 0.3, 0.5, 0, tone, soft), k * 0.7, true);                      // a breath of light outside the edge
  add(ribbon(c, s => R - 0.012 - wide(s) * 0.1, out, 0.75, 1, '#ffffff', '#ffffff'), k);                      // the edge itself
  for (let i = 0; i < (hit ? 7 : 3) * detail; i++) {                                                         // hairlines: the grain of the swing, each with its own start and end
    const q = 0.12 + (i + Math.random() * 0.7) / 7 * 1.25, s0 = Math.random() * 0.4, s1 = 0.68 + Math.random() * 0.32, h = 0.006 + Math.random() * 0.012, at = s => R - wide(s) * q; add(ribbon(c, s => at(s) - h, s => at(s) + h, 0.8, 0.8, '#ffffff', i % 2 ? tone : '#ffffff', s0, s1), k * (0.9 - q * 0.4)); }
  return g;
}
const flatRing = (a, b, from = 0, arc = Math.PI * 2) => new THREE.RingGeometry(a, b, 40, 1, from, arc).rotateX(-Math.PI / 2);
const strip = (len, w) => new THREE.PlaneGeometry(len, w).rotateX(-Math.PI / 2).translate(len / 2, 0, 0);

export function createPassage({ stage, canvas, lines, tags, caption, log, state, onStep = () => {}, onTechnique = () => {}, onEvent = () => {} }) {
  let clock2 = 0, shake = 0, ghostly = 0, waves = new Map(), focus = null, focusTill = 0, starTex, streakTex, signTex, duelText = '';
  let bones = null, marks, moves, omens, blaze, fireLight, gl, scene, cam3, sun, ambient, hall, walls = [], flames = [], lamps = [], upper = null, things = null, snares = null, tall = 0, metric = null, bits, bitList = [], fx = [], run = null, late = 0, fight, figs = new Map(), live = true, follows = false, hung = null, well = null, veils = [], lit = null, dealt = new WeakMap(), lids = [], signs = [], clock = 0, room = makePassage(), INSIDE = [];   // INSIDE: marks and circles stop at the walls
  const look = { yaw:0.12, pitch:0.24, zoom:1, x:0, d:14, turn:0 };

  // ── the passage ──
  const drop3d = g => { scene.remove(g); g.traverse(o => { if (o.geometry && !o.isSprite) o.geometry.dispose(); if (o.material) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); }); };
  function buildHall() { if (hall) drop3d(hall); makeHall(); lit(); }
  /** The hall of the room, dark. lit() gives it the lamps, which there is one set of. */
  function makeHall() {
    hall = new THREE.Group(); scene.add(hall); walls = []; flames = []; lids = []; veils = [];
    const L = state.look === 'own' ? room.look : PASSAGE_LOOKS[state.look].look, W = wallsIn(L), F = groundIn(L), rng = mkRng(room.seed), M = fight && fight.M, H = M ? bandOf(M, room).band : room.height, ways = M ? room.doors.map(d => ({ ...d, height:M.rooms.door })) : room.doors; upper = null;   // with metrics this is only the lowest band of the wall, and hall.js has the rest
    const mixed = !lightHex(L.light), lamp = new THREE.Color(lightHex(L.light) || '#ffffff'), sides = wallsOf(room);
    INSIDE = sides.map(s => new THREE.Plane(new THREE.Vector3(s.nx, 0, s.nz), s.c));
    const floorMat = F.molten ? new THREE.MeshBasicMaterial({ color:F.back }) : new THREE.MeshStandardMaterial({ color:F.bumpy || F.flat ? F.color : F.back, roughness:1 }), y = F.molten ? -0.02 : F.bumpy || F.flat ? 0 : -0.05;
    const base = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(cornersOf(room).map(v => new THREE.Vector2(v.x, v.z))), { depth:0.3, bevelEnabled:false }).rotateX(Math.PI / 2), floorMat); base.position.y = y; base.receiveShadow = true; hall.add(base);
    if (!F.flat) { const floor = blocks(F.build(rng, room.long || room.radius * 2 + 0.4).filter(p => sides.every(s => fromWall(s, p.x, p.z) > (room.long ? 0.05 : -0.4))), F, matter(F, room.long ? {} : { clippingPlanes:INSIDE }), rng); floor.castShadow = false; hall.add(floor); }
    well = room.stair ? stairwell(M ? { ...room, height:headOf(M, room).rest } : room) : null; if (well) hall.add(well.root);
    const glow = W.glow ? { emissive:lamp.clone(), emissiveIntensity:W.glow } : {};
    sides.forEach((s, i) => {
      const doors = ways.filter(d => d.wall === i), g = new THREE.Group(); g.matrixAutoUpdate = false; hall.add(g);
      g.matrix.makeBasis(new THREE.Vector3(s.ex,0,s.ez), new THREE.Vector3(0,1,0), new THREE.Vector3(s.nx,0,s.nz)).setPosition(s.a.x,0,s.a.z);
      const back = new THREE.MeshStandardMaterial({ color:s.end ? 0x030205 : W.back || W.color, roughness:1 }), slab = (a, b, y0, y1) => { if (b - a < 1e-3 || y1 - y0 < 1e-3) return; const m = new THREE.Mesh(new THREE.BoxGeometry(b - a, y1 - y0, 0.2), back); m.position.set((a + b) / 2, (y0 + y1) / 2, -0.1); m.receiveShadow = true; g.add(m); };
      for (const [a, b] of stretches({ doors }, s, i)) slab(a, b, 0, H); for (const d of doors) slab(d.at - d.width / 2, d.at + d.width / 2, d.height, H);      // open where a door is, behind its dark
      if (!W.flat) { const m = blocks(room.long ? W.build(rng, s.L, H).filter(p => !inDoor({ doors:ways }, i, p.x, p.y)) : openFor(doors, W.build(rng, s.L, H)), W, matter(W, glow), rng); m.castShadow = false; g.add(m); }
      for (const d of doors) { const D = doorway(d, W); g.add(...D); veils.push({ to:d.to, m:D[0] }); }
      if (!s.end) {
        const bays = room.long ? Math.max(1, Math.round(s.L / 6.5)) : 0, posts = bays ? Array.from({ length:bays + 1 }, (_, k) => clamp(k * s.L / bays, 0.3, s.L - 0.3)) : W.flat ? [] : [0];
        const spots = bays ? posts.slice(1).map((x, k) => (x + posts[k]) / 2) : [clearSpot(room, s, i)], up = M ? M.rooms.torch : Math.min(2.35, H * 0.6);
        for (const x of posts) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, H, 8), matter({ rough:W.rough, shape:1 }, { color:new THREE.Color(W.color).multiplyScalar(0.62) })); p.position.set(x, H/2, bays ? 0.16 : 0); g.add(p); }
        for (const x of spots) {
          const c = mixed ? new THREE.Color(MIX[i % MIX.length]) : lamp, cup = new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.04,0.36,8), new THREE.MeshStandardMaterial({ color:0x2a2018, metalness:0.5, roughness:0.6 })); cup.position.set(x, up, 0.42);
          const f = new THREE.Mesh(new THREE.ConeGeometry(0.085,0.3,8), new THREE.MeshBasicMaterial({ color:c.clone().lerp(new THREE.Color('#fff'),0.4), toneMapped:false })); f.position.set(x, up + 0.31, 0.42);
          const h = new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex, color:c, transparent:true, opacity:0.7, blending:THREE.AdditiveBlending, depthWrite:false })); h.position.copy(f.position); g.add(cup, f, h); flames.push({ f, h, x, p:x * 3 + s.nz });
        }
      }
      walls.push({ g, s });
    });
    if (M) { upper = raise({ room, M, spec:W, sides, walls, doors:ways, rng, glow }); lids = [upper.vault, ...(room.long || room.roof && isObtuse(room.sides) ? [] : ceiling(W, H).slice(1))]; rise(0); } else if (!room.long) lids = ceiling(W); for (const l of lids) hall.add(l);
    things = room.objects ? stand({ room, M, look:L, lamp:mixed ? new THREE.Color(MIX[0]) : lamp, glow }) : null; if (things) { hall.add(things.root); flames.push(...things.flames); walls.push(...things.onWalls); lids.push(...things.hung); rise(0); }
    snares = room.traps?.length ? lay({ traps:room.traps, top:topOf(room, M) }) : null; if (snares) hall.add(snares.root); markCleared();
    const at = room; lit = () => { const room = at;
    const far = room.radius + 2; Object.assign(sun.shadow.camera, room.long ? { left:-15, right:15, top:8, bottom:-6, far:30 } : { left:-far, right:far, top:far, bottom:-far, far:40 }); sun.shadow.camera.updateProjectionMatrix();
    const { long, wide } = sizeOf(room), kx = long / 26, kz = wide / 7.4; lamps.forEach((l, i) => { l.position.set(l.home.x * kx, Math.min(2.7, H * 0.8), l.home.z * kz); l.distance = 12 * Math.max(1, kz); l.intensity = L.bright * (room.long ? 1 : 0.75); if (mixed) l.tone = MIX[i]; else l.tone = null; l.base = l.intensity; l.at = l.position.x; });
    lamps.forEach(l => (l.tone ? l.color.set(l.tone) : l.color.copy(lamp)).lerp(new THREE.Color('#fff'), 0.25)); ambient.color.copy(lamp).lerp(new THREE.Color('#fff'), 0.55); ambient.groundColor.copy(lamp).multiplyScalar(0.3); sun.color.copy(lamp).lerp(new THREE.Color('#fff'), 0.6);
    if (F.molten) ambient.groundColor.set('#a03a10');
    };
  }

  /** The mark of a cleared room, once it is one. */
  function markCleared() { if (!hall.userData.cleared && state.cleared?.(room.id)) { hall.userData.cleared = true; hall.add(inlay(room)); } }
  /** Whether bodies are drawn as one connected body (joined.js): in fights from v3 on, and for somebody alone if the page says so. */
  const linked = () => !!(fight.codex || state.mode === 'solo' && state.joined);
  const topOf = (room, M) => (x, z, H) => M ? ceilingAt(M, room, H, x, z) : H;
  /** The room as tall as the fight says it is now. When another fight starts here the walls travel there from where they stand, at the speed of the room. */
  function rise(sec = 99) { const M = fight && fight.M; tall = !M ? room.height : calm || !tall ? fight.height : riseTo(M, tall, fight.height, sec); const bent = (room.scale - 1) * 0.5 * (state.chaos || 0); if (upper) upper.set(tall, bent); if (things) things.set(tall * (1 + bent)); }

  /** Seen on foot only. The narrower the angles of a room, the more the dial lifts its ceiling, and wide rooms have a fold in it. */
  function ceiling(W, H = room.height) {
    const { radius:R, scale, sides:n, tint } = room, bent = state.chaos || 0, out = [];
    const lid = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(cornersOf(room).map(v => new THREE.Vector2(v.x, v.z))), { depth:0.1, bevelEnabled:false }).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color:W.back || 0x0a0810, roughness:1 })); lid.position.y = (H + 0.1) * (1 + (scale - 1) * 0.5 * bent); out.push(lid);
    if (isAcute(n) && bent) { const m = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.4, R * 1.4, 0.05, n), new THREE.MeshBasicMaterial({ color:tint, wireframe:true, transparent:true, opacity:0.35 * bent })); m.rotation.y = Math.PI / n; m.position.y = H * 0.5; out.push(m); }
    if (isObtuse(n)) {
      const g = new THREE.PlaneGeometry(R * 1.2, R * 1.2, 8, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -Math.max(0, (1 - Math.hypot(p.getX(i), p.getY(i)) / (R * 0.6)) * H * 0.3 * (scale - 1))); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color:0x180e2a, roughness:1, side:THREE.DoubleSide, transparent:true, opacity:0.6 })); m.rotation.x = -Math.PI / 2; m.position.y = H * 0.92; out.push(m);
    }
    return out;
  }
  /** What is written over every door and stair, for whoever walks. */
  function drawSigns(on) {
    const y = on && state.walker, p = y && y.passage, e = p && spotAt(p, y.toward === p.a ? 0 : p.long), q = p && seat.in(e.x, e.z);
    const ways = p ? [{ to:y.toward, x:q.x, y:Math.min(p.high - 0.3, 2.5), z:q.z }] : on ? [...room.doors.map(d => { const p = doorAt(room, d); return { to:d.to, x:p.x, y:(fight.M ? fight.M.rooms.door : d.height) + 0.55, z:p.z }; }), ...(room.stair ? [{ to:room.stair.to, x:room.stair.x, y:1.9, z:room.stair.z }] : [])] : [];
    while (signs.length < ways.length) { const e = document.createElement('div'); e.className = 'sign'; signs.push(e); } signs.forEach((e, i) => { if (i >= ways.length) e.remove(); });
    ways.forEach((w, i) => { const e = signs[i], t = state.sign(w.to); if (!e.isConnected) tags.append(e); if (e.textContent !== t) e.textContent = t; place(e, w.x, w.y, w.z, true); });
  }

  function init() {
    gl = new THREE.WebGLRenderer({ canvas:canvas, antialias:true, alpha:true }); gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.setClearColor(0x050408, 1);
    gl.localClippingEnabled = true; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.2;
    scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0x07050d, 0.017); cam3 = new THREE.PerspectiveCamera(40, 1, 0.1, 120);
    ambient = new THREE.HemisphereLight(0xffffff, 0x222222, 0.55); scene.add(ambient);
    signTex = makeTexture((g,s) => { for (const [w,c] of [[0.1,'#0a0206'],[0.035,'#fff']]) { g.lineWidth = s*w; g.strokeStyle = c; g.beginPath(); g.moveTo(s*0.27,s*0.56); g.lineTo(s*0.5,s*0.9); g.lineTo(s*0.73,s*0.56); g.stroke(); g.beginPath(); g.ellipse(s*0.5,s*0.36,s*0.3,s*0.15,0,0,7); g.stroke(); } g.fillStyle = '#fff'; g.beginPath(); g.ellipse(s*0.5,s*0.36,s*0.04,s*0.12,0,0,7); g.fill(); }, 128);
    sun = new THREE.DirectionalLight(0xffffff, 0.75); sun.castShadow = true; sun.shadow.mapSize.set(2048, 1024); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left:-15, right:15, top:8, bottom:-6, near:1, far:30 }); sun.position.set(3, 12, 7); scene.add(sun, sun.target);
    for (const x of [-9.6, -3.2, 3.2, 9.6]) { const l = new THREE.PointLight(0xffffff, 1.0, 12, 1.5); l.position.set(x, 2.7, x % 2 > 0 || x === -3.2 ? -2.7 : 2.7); l.home = l.position.clone(); scene.add(l); lamps.push(l); }
    makeTextures();
    starTex = makeTexture((g,s) => { g.translate(s/2,s/2); const spikes = (k,c) => { g.fillStyle = c; g.beginPath(); for (let i=0;i<28;i++) { const a = i/28*6.283, q = (i%2 ? 0.17 : 0.3 + ((i*37)%11)/11*0.18)*s*k; g.lineTo(Math.cos(a)*q, Math.sin(a)*q); } g.closePath(); g.fill(); }; spikes(1.04,'#08040c'); spikes(0.84,'#ffffff'); }, 256);
    streakTex = makeTexture((g,s) => { const d = (h,c) => { g.fillStyle = c; g.beginPath(); g.moveTo(0,s/2); g.lineTo(s*0.6,s/2-h); g.lineTo(s,s/2); g.lineTo(s*0.6,s/2+h); g.fill(); }; d(s*0.07,'#08040c'); d(s*0.04,'#ffffff'); }, 256);
    fireLight = new THREE.PointLight(0xff7a2a, 0, 14, 1.6); scene.add(fireLight); marks = createMarks({ scene, walls:() => walls, inside:() => INSIDE, bit }); blaze = createFurnace({ scene, inside:() => INSIDE, flash, flatRing, burst, bit, note, shout, tell, kick:k => { if (!calm) shake = Math.max(shake, k); } }); omens = createSigns({ scene, inside:() => INSIDE, flash, flatRing, burst, bit, note, shout, tell }); moves = createMoves({ scene, inside:() => INSIDE, flash, flatRing, burst, bit, sprite, note, shout, tell, star:starTex, streak:streakTex, kick:k => { if (!calm) shake = Math.max(shake, k); } });
    bits = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color:0xffffff }), 420); bits.frustumCulled = false; bits.setColorAt(0, new THREE.Color('#fff')); bits.count = 0; scene.add(bits);
    buildHall();
  }

  // ── who is on stage ──
  /** A knight as tall as the metrics make it, a monster as large as it was born. */
  const sized = u => u.def.cls ? { tall:fight.M?.bodies[u.def.id]?.tall } : { size:u.size };
  function drop(u) { const f = figs.get(u); scene.remove(f.root); if (f.zone) dropGroup(f.zone.g); if (f.aura) { scene.remove(f.aura.m); f.aura.m.geometry.dispose(); f.aura.m.material.dispose(); } f.beast?.end(); f.shells?.end(); f.kill?.end(); f.root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); f.tag?.remove(); figs.delete(u); }
  function clearFigures() { for (const u of [...figs.keys()]) drop(u); { const old = fx; fx = []; old.forEach(e => e.end()); fx = []; } for (const m of waves.values()) m.end(); waves.clear(); for (const s of prey.values()) s.end(); prey.clear(); for (const m of rainFx.values()) m.end(); rainFx.clear(); marks?.clear(); moves?.clear(); omens?.clear(); blaze?.clear(); if (fireLight) fireLight.intensity = 0; focus = null; duelText = ''; bitList = []; tags.innerHTML = ''; }
  function bring(u) {
    const D = u.def, f = gl ? make(D, sized(u)) : { root:null, pose() {}, height:2, k:1 }; if (u.top) f.height = u.top; if (gl) scene.add(f.root);
    if (state.mode === 'duel') { const t = document.createElement('div'); t.className = 'tag'; t.textContent = D.name;
      t.insertAdjacentHTML('beforeend', `<u><i style="background:${D.cls ? 'var(--life)' : '#d8573c'}"></i></u>` + (D.cls ? `<u><i style="background:var(--aura)"></i>${D.tech.holds.map(h => `<s style="left:${h}%"></s>`).join('')}</u>` : '')); tags.append(t); f.tag = t; f.bars = t.querySelectorAll('i'); }
    f.seen = Object.create(u); f.from = placeOf(u); f.to = placeOf(u); figs.set(u, f); between(u, f, 1);
  }
  // ── where bodies are drawn: between their last two places, as the screen may be faster than the fight ──
  const placeOf = u => road.get(u) || ({ x:u.x, y:u.y || 0, z:u.z, dir:u.dir, act:u.act, t:u.act ? u.act.t : 0 }), seen = u => figs.get(u)?.seen || u;
  /** f.seen reads as the unit itself, but for its place, the way it faces and how far its attack is. The unit is never written to. */
  function between(u, f, k) {
    const s = f.seen, a = f.from, b = f.to, mid = (p, q) => p + (q - p) * k; tread(u, f); if (follows) Object.assign(b, placeOf(u));                // in a dungeon somebody else keeps time
    s.x = mid(a.x, b.x); s.y = mid(a.y, b.y); s.z = mid(a.z, b.z); s.dir = b.dir - Math.atan2(Math.sin(b.dir - a.dir), Math.cos(b.dir - a.dir)) * (1 - k);
    if (!u.act) { s.act = null; f.actOf = null; return; } if (f.actOf !== u.act) { f.actOf = u.act; s.act = Object.create(u.act); } s.act.t = b.act !== u.act ? u.act.t : mid(a.act === b.act ? a.t : 0, b.t);
  }
  // ── the passages behind the doors, for whoever walks ──
  const ways = new Map(), spare = new Map(); let seat = null, road = new Map();      // ways: what is drawn of each passage. spare: the hall at the other end of the one you are in. road: where somebody on the way is drawn
  const pack = () => ({ hall, walls, flames, lids, veils, upper, things, snares, well, lit, INSIDE, tall, room, metric, doors:room.doors, look:room.look }), unpack = h => { ({ hall, walls, flames, lids, veils, upper, things, snares, well, lit, INSIDE, tall, room, metric } = h); };
  const fresh = (h, next) => h && h.room === next.room && h.doors === next.room.doors && h.look === next.room.look && h.metric === next.M;
  function forget(id) { const h = spare.get(id); if (h) { drop3d(h.hall); spare.delete(id); } }
  function letGo() { for (const id of [...spare.keys()]) forget(id); for (const w of ways.values()) w.end(); ways.clear(); road.clear(); }
  /** Build a room that is not on show yet. */
  function prepare(next) { const had = pack(), was = fight; fight = next; room = next.room; metric = next.M; tall = 0; makeHall(); hall.visible = false; spare.set(room.id, pack()); fight = was; unpack(had); }
  /** Before every frame on foot. At most one thing is built, and what is no longer needed goes. */
  function afoot(real) {
    const y = state.walker, near = state.sceneOf && follows ? y.near : [], p = y.passage; for (const [q, w] of ways) if (!near.includes(q)) { w.end(); ways.delete(q); }
    const down = !p && y.going && y.going.t < 0.5 && follows && state.sceneOf ? y.going.to : undefined, ends = p ? [p.a, p.b] : [room.id, down];      // down: where a stair leads, built while it gets dark
    for (const id of [...spare.keys()]) if (!ends.includes(id) || id === room.id) forget(id);
    if (p && y.seen !== room.id && ends.includes(y.seen)) { const next = state.sceneOf(y.seen); if (fresh(spare.get(y.seen), next)) turnTo(next); }
    let built = false; const other = p ? ends.find(id => id !== room.id) : down, order = p ? [p] : near; for (const q of order) if (!built && !ways.has(q)) { const w = buildWay({ rooms:y.rooms, p:q, M:metric }); w.shown = 0; scene.add(w.root); ways.set(q, w); built = true; }
    if (!built && other !== undefined && other !== room.id && !fresh(spare.get(other), state.sceneOf(other))) { forget(other); prepare(state.sceneOf(other)); }
    for (const [q, w] of ways) { const s = y.seat(q, room.id); if (q === p) seat = s; w.root.position.set(s.x, 0, s.z); w.root.rotation.y = -s.turn; for (const id of [q.a, q.b]) { const v = w.veil(id), open = id === room.id; v.visible = !open || (v.material.opacity = open ? Math.max(0, v.material.opacity - real * 4) : 1) > 0.01; if (!open) v.material.opacity = 1; } }
    for (const v of veils) { const open = near.some(q => ways.has(q) && (q.a === v.to || q.b === v.to)); shade(v.m, open ? (v.m.userData.dark ?? 1) - real * 4 : (v.m.userData.dark ?? 1) + real * 4); }
    road.clear(); if (state.roadIn) for (const [q, w] of ways) { const s = q === p ? seat : y.seat(q, room.id); for (const o of state.roadIn(q)) { const at = s.in(o.x, o.z), e = Math.min(o.s, q.long - o.s), u = o.unit, fit = Math.min(1, (w.lift(o.s) - 0.12) / (u.top || 2), q.wide * 0.46 / (u.r || 0.4)); road.set(u, { x:at.x, y:o.y, z:at.z, dir:o.dir + s.turn, act:null, t:0, fit:fit + (1 - fit) * clamp(1 - e / 1.2, 0, 1), far:Math.hypot(o.x - (p === q ? y.x : 99), o.z - (p === q ? y.z : 99)) }); } }
  }
  const shade = (m, k) => { k = clamp(k, 0, 1); m.userData.dark = k; m.visible = k > 0.01; m.material.transparent = k < 1; m.material.opacity = k; };
  /** The room at the other end comes on, and the one behind you waits. */
  function turnTo(next) { const id = next.room.id, h = spare.get(id); clearFigures(); hall.visible = false; spare.delete(id); spare.set(room.id, pack()); fight = next; fight.events.length = 0; unpack(h); hall.visible = true; lit(); hung = { time:fight.time, doors:room.doors, look:room.look }; for (const w of ways.values()) w.veil(id) && (w.veil(id).material.opacity = 1); log.innerHTML = caption.innerHTML = ''; fight.units.forEach(bring); }
  /** Whoever is on the way walks, is no larger than the passage, and fades when you walk through each other. */
  function tread(u, f) {
    const o = road.get(u), s = f.seen; if (!o) { if (f.onRoad) { f.onRoad = false; if (f.beast) f.beast.mesh.visible = true; for (const k of ['moving', 'fwd', 'lat', 'vx', 'vz']) delete s[k]; f.root.scale.setScalar(f.base); ghost(f, 1); } return; }
    if (!f.onRoad) { f.onRoad = true; f.base = f.root.scale.x; Object.assign(f.from, o); Object.assign(s, { moving:0.8, fwd:1, lat:0, vx:2, vz:0 }); } f.root.scale.setScalar(f.base * o.fit); ghost(f, clamp((o.far - 0.55) / 0.8, 0, 1));
  }
  function ghost(f, k) { if ((f.solid ?? 1) === k) return; f.solid = k; f.root.traverse(o => { if (!o.material || Array.isArray(o.material)) return; const m = o.material; m.userData.was ??= [m.transparent, m.opacity]; m.transparent = k < 1 || m.userData.was[0]; m.opacity = m.userData.was[1] * k; }); }
  // ── effects ──
  function bit(x, y, z, vx, vy, vz, size, life, color, fall = 6) { if (bitList.length < 420) bitList.push({ x, y, z, vx, vy, vz, size, life, full:life, c:new THREE.Color(color), fall }); }
  function burst(x, y, z, color, n, v, size = 0.06, fall = 6) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, e = Math.random() * 1.6 - 0.3, s = v * (0.4 + Math.random() * 0.8); bit(x, y, z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + 0.8, Math.sin(a) * Math.cos(e) * s, size * (0.6 + Math.random()), 0.35 + Math.random() * 0.4, color, fall); } }
  function flash(geo, color, life, opacity, fn, place) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent:true, opacity, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide })); place(m); scene.add(m);
    fx.push({ t:0, life, step(k) { m.material.opacity = opacity * (1 - k); fn && fn(m, k); }, end() { scene.remove(m); geo.dispose(); m.material.dispose(); } });
  }
  // ── manga effects: arcs left by the blade, impact stars, speed lines, afterimages ──
  const dropGroup = g => { scene.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); };
  /** Who makes an attack: one limb, or every limb of that side, in order round the body. */
  function limbsOf(u, sk) {
    const M = fight.M, m = M && sk.limb && M.moves[sk.id], all = m && M.bodies[u.def.id].limbs, one = m && all.find(l => l.id === sk.limb); if (!one) return null; if (!m.side) return [sk.limb];
    const s = Math.sign(one.at) || 1, way = Math.sign(sk.cuts[0].to - sk.cuts[0].from); return all.filter(l => m.with.includes(l.kind) && (Math.sign(l.at) || s) === s).sort((p, q) => (p.at - q.at) * way).map(l => l.id);
  }
  /** The arc of a limb: the same light as a sword's, thin, turned to the side of the body it is on, and as far out as the attack reaches. */
  function limbPath(u, c, sk, hit) {
    const y = strikeAt(u.top - (u.def.fly || 0), u.def.fly || 0, sk.low), R = sk.range[1], el = u.def.els[0], g = arcMesh({ ...c, floor:0.06 - y, thrust:sk.band === 'far' }, R, sk.band === 'far' ? 0.3 : Math.min(0.55, R * 0.11), el, hit, 0.7); g.position.set(u.x, y, u.z); g.rotation.y = -(u.dir + c.at * Math.PI / 180); scene.add(g); fadePath(g, 0.34 * Math.max(1, u.size ** 0.3), sk.band === 'far');
    if (sk.band === 'far') { const a = u.dir + c.at * Math.PI / 180; for (let i = 0; i < 9; i++) { const d = R * (0.2 + i / 11); bit(u.x + Math.cos(a) * d, y, u.z + Math.sin(a) * d, Math.cos(a) * 3, 0.6, Math.sin(a) * 3, 0.05, 0.35, i % 2 ? PALE[el] : GLOW[el]); } }
  }
  /** An arc runs along its cut, thins from the tail, and is gone. */
  function fadePath(g, life, thrust) {
    fx.push({ t:0, life, step(k) { const all = SEG, head = Math.min(1, 0.45 + k * 3.5), tail = Math.max(0, (k - 0.4) / 0.6); for (const m of g.children) { if (!thrust) { const a = Math.floor(tail * all); m.geometry.setDrawRange(a * 6, Math.max(0, Math.ceil(head * all) - a) * 6); } m.material.opacity = m.userData.op * (k > 0.6 ? (1 - k) / 0.4 : 1); } }, end() { dropGroup(g); } });
  }
  function swordPath(u, c, sk, hit) {
    if (u.def.els) return limbPath(u, c, sk, hit);
    const W = statsOf(u.def).weight, R = Math.max(1.5, sk.shape === 'line' && !c.thrust ? 2.6 : sk.range[1] + 0.2), life = 0.24 + W * 0.08 + (sk.last ? 0.1 : 0);
    if (sk.thrown) throwEdge(u, c, hit);
    const y = (sk.low ? 0.55 : 1.12) * figs.get(u).k + (u.y || 0);
    for (const roll of c.hand === 'both' && !c.thrust ? [c.roll, 180 - c.roll] : [c.roll]) {
      if (carrierOf(u.def)) { markPath(u, { ...c, roll }, R, y, life, hit, W); continue; }
      const g = arcMesh({ ...c, roll }, R, R * (0.13 + W * 0.075) * (sk.last ? 1.25 : 1), u.def.el, hit); g.position.set(u.x, y, u.z); g.rotation.y = -u.dir; scene.add(g);
      fadePath(g, life, c.thrust);
    }
  }
  /** The mark of a knight's cut: it follows the rest of the swing, then fades. */
  function markPath(u, c, R, y, life, hit, W) {
    const m = cutMark(u, c, R, { hold:life, floor:0.06 - y, light:hit ? 1 : 0.55, wide:0.9 + W * 0.25 }), over = feelOf(u.def).snap, at = clock; m.mesh.position.set(u.x, y, u.z); m.mesh.rotation.y = -u.dir; scene.add(m.mesh);
    fx.push({ t:0, life:over * 0.5 + life, step(k) { const t = k * (over * 0.5 + life); m.draw(Math.min(1, 0.6 + t / over * 0.8), Math.max(0, t - over * 0.5), calm ? at : clock); }, end() { m.end(); } });
  }
  /** A cut let go from the ground at something out of reach. */
  function throwEdge(u, c, hit) {
    const t = fight.foe(u); if (!t) return; const f = figs.get(t), g = arcMesh({ roll:c.thrust ? 80 : c.roll, from:70, to:-70 }, 1, 0.45, u.def.el, true, 0.6), a = new THREE.Vector3(u.x, 1.2, u.z), b = new THREE.Vector3(t.x, t.def.fly || 1, t.z); g.position.copy(a); g.rotation.order = 'YXZ'; g.rotation.y = -u.dir; g.rotation.z = Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)); scene.add(g);
    fx.push({ t:0, life:0.2, step(k) { g.position.lerpVectors(a, b, k * (hit ? 0.9 : 1.6)); for (const m of g.children) m.material.opacity = m.userData.op * (k > 0.8 ? (1 - k) * 5 : 1); }, end() { dropGroup(g); } });
  }
  function sprite(map, x, y, z, size, life, rot, color = '#ffffff', wide = 1) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent:true, depthTest:false, depthWrite:false, rotation:rot, toneMapped:false })); s.position.set(x, y, z); s.renderOrder = 9; scene.add(s);
    fx.push({ t:0, life, step(k) { const g = size * (k < 0.3 ? 0.7 + k : 1); s.scale.set(g * wide, g, 1); s.material.opacity = k > 0.6 ? (1 - k) / 0.4 : 1; }, end() { scene.remove(s); s.material.dispose(); } });
  }
  const struck = v => v.size ? clamp(v.top * 0.42, 0.5, 1.9) : 1.15;             // where a blade meets a body: knights reach no higher than their arms
  function impact(e) {
    const v = e.u, b = e.by, a = Math.atan2(b.z - v.z, b.x - v.x), f = figs.get(v), x = v.x + Math.cos(a) * v.r * 0.8, z = v.z + Math.sin(a) * v.r * 0.8, y = v.def.fly ? (f.body ? f.body.position.y : v.def.fly) * 0.95 : (v.y || 0) + Math.min(struck(v), f.height * 0.55), big = (0.55 + e.weight * 0.3) * (e.last ? 1.45 : 1) * (e.blocked ? 0.6 : 1) * (state.mode === 'solo' ? 0.65 : 1), c = e.el ? GLOW[e.el] : ETHER;
    sprite(starTex, x, y, z, big, 0.1 + e.weight * 0.035, Math.random() * 6); sprite(streakTex, x, y, z, big * 1.9, 0.2, (e.roll || 30) * Math.PI / 180, e.blocked ? '#cfe0ff' : '#ffffff');
    for (let i = 0; i < 4 + e.weight * 3; i++) { const q = a + Math.PI + (Math.random() - 0.5) * 1.5, s = 3 + Math.random() * 3 * e.weight; bit(x, y, z, Math.cos(q) * s, 1 + Math.random() * 3, Math.sin(q) * s, 0.04 + e.weight * 0.018, 0.3 + Math.random() * 0.25, i % 3 ? c : '#ffffff'); }
    if (!calm) shake = Math.max(shake, [0, 0.015, 0.045, 0.12][e.weight] * (e.last ? 1.5 : 1)); f.hurt = Math.min(1, 0.4 + e.weight * 0.2);
  }
  function rushFx(u, e) {
    const f = figs.get(u), W = u.stats.weight || 2, cx = Math.cos(e.a), cz = Math.sin(e.a), color = u.def.cls ? GLOW[u.def.el] : u.def.els ? GLOW[u.def.els[0]] : '#ffffff', n = calm || e.d < 0.7 ? 0 : u.def.cls ? [0, 4, 3, 1][W] : 1;
    for (let i = 0; i < n && ghostly < 14; i++) {
      const m = new THREE.MeshBasicMaterial({ color, transparent:true, opacity:0.4, depthWrite:false }), g = f.root.clone(true); g.traverse(o => { if (o.isMesh) { o.material = m; o.castShadow = o.receiveShadow = false; } });
      g.position.set(u.x + cx * e.d * i / n, e.air || 0, u.z + cz * e.d * i / n); scene.add(g); ghostly++; const from = e.over * i / n;
      fx.push({ t:0, life:from + 0.3, step(k) { const t = k * (from + 0.3); g.visible = t >= from; m.opacity = 0.42 * (1 - Math.max(0, t - from) / 0.3); }, end() { scene.remove(g); m.dispose(); ghostly--; } });
    }
    for (let i = 0; i < 4 + e.d * 1.6; i++) { const L = e.d * (0.4 + Math.random() * 0.6), s = (Math.random() - 0.5) * 1.3, y = (e.air || 0) + 0.15 + Math.random() * 1.8, st = Math.random() * (e.d - L); flash(new THREE.BoxGeometry(L, 0.014, 0.014), i % 3 ? '#ffffff' : color, 0.2 + Math.random() * 0.12, 0.75, null, m => { m.position.set(u.x + cx * (st + L / 2) - cz * s, y, u.z + cz * (st + L / 2) + cx * s); m.rotation.y = -e.a; }); }
  }
  /** Blows that missed keep flying until they meet a wall or somebody else. */
  function drawWaves() {
    const now = new Set(fight.waves.map(w => w.id));
    for (const [id, m] of waves) if (!now.has(id)) { m.end(); waves.delete(id); }
    for (const w of fight.waves) { let m = waves.get(w.id); if (!m) { const g = arcMesh({ roll:w.by.def.cls ? w.roll : 0, from:62, to:-62 }, 0.95, 0.42, w.els[0], true, 0.6); g.rotation.y = -w.dir; scene.add(g); m = { g, end() { dropGroup(g); } }; waves.set(w.id, m); }
      const back = 0.6 + w.speed * late; m.g.position.set(w.x - Math.cos(w.dir) * back, 1.1, w.z - Math.sin(w.dir) * back); for (const c of m.g.children) c.material.opacity = c.userData.op * clamp((w.reach - w.gone) / 2, 0.15, 0.85); }
  }
  // ── aura: a knight's comes from knight-aura.js and a monster's from aura.js. Under the plain rules monsters have wisps, taller as they wind up ──
  const WS = 6;
  function auraMesh(u) {
    const [n] = (feelOf(u.def)?.aura || [9]), two = u.def.els, geo = new THREE.BufferGeometry(), N = n * WS * 6; geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const C = new Float32Array(N * 4), at = [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]; let i = 0;
    for (let w = 0; w < n; w++) { const base = GLOW[two ? two[w % 2] : u.def.el], a = new THREE.Color(base).lerp(new THREE.Color('#fff'), 0.45), b = new THREE.Color(base); for (let s = 0; s < WS; s++) for (const [, up] of at) { const k = (s + up) / WS, c = a.clone().lerp(b, k), o = Math.sin(Math.PI * Math.min(1, k * 0.85 + 0.12)) * 0.8 * (1 - k * 0.6); C.set([c.r, c.g, c.b, k >= 1 ? 0 : o], i); i += 4; } }
    geo.setAttribute('color', new THREE.BufferAttribute(C, 4)); const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors:true, transparent:true, opacity:0, depthWrite:false, side:THREE.DoubleSide, toneMapped:false })); m.frustumCulled = false; m.renderOrder = 2; scene.add(m);
    return { m, n, lvl:0, seed:Array.from({ length:n }, () => Math.random()) };
  }
  function drawAura(u, f, dt) {
    if (u.def.id === 'post') return; if (carrierOf(u.def)) { if (!f.shells) { f.shells = knightAura(f); scene.add(f.shells.mesh); } f.shells.draw({ u, clock, dt, camera:cam3, calm, angles:ANGLES }); return; }
    if (u.bands) { if (!f.beast) { f.beast = beastAura(u, fight.M); scene.add(f.beast.mesh); } f.beast.draw({ u, y:u.def.fly ? f.body.position.y : (u.top || 2) * 0.5, clock, dt, camera:cam3, calm }); return; } const A = f.aura || (f.aura = auraMesh(u)), D = u.def, [, H, W, speed, sway, jag] = (feelOf(D) || { aura:[9, 0.9, 0.16, 0.9, 0.12, 0.2] }).aura, wind = u.act && !u.act.done ? u.act.t / u.act.sk.wind : 0;
    const want = !u.alive || u.stain > 0 || u.off > 0 ? 0 : D.cls ? (u.tech ? 1.5 : 0.12 + u.aura / 100 * 0.55 + wind * 0.3) : 0.12 + wind * 0.55 + (fight.open(u) ? 0.35 : 0); A.lvl += (want - A.lvl) * Math.min(1, dt * 7);
    A.m.visible = A.lvl > 0.03; if (!A.m.visible) return; A.m.material.opacity = Math.min(0.9, 0.12 + A.lvl * 0.75); A.m.position.set(u.x, (u.y || 0) + (D.fly ? D.fly - 0.6 : 0), u.z);
    const P = A.m.geometry.attributes.position, B = P.array, r = D.cls ? 0.36 : u.r * 0.8, tall = H * (0.55 + A.lvl * 0.9), cx = cam3.position.x - u.x, cz = cam3.position.z - u.z, l = Math.hypot(cx, cz) || 1, ax = -cz / l, az = cx / l; let i = 0;
    const lagX = -(u.slide ? u.slide.x * 0.05 : (u.vx || 0) * 0.09), lagZ = -(u.slide ? u.slide.z * 0.05 : (u.vz || 0) * 0.09);
    for (let w = 0; w < A.n; w++) { const s0 = A.seed[w], life = (((clock * speed * (0.7 + s0 * 0.6) + s0 * 7) % 1) + 1) % 1, a = w / A.n * 6.283 + s0, bx = Math.cos(a) * r, bz = Math.sin(a) * r, y0 = 0.1 + life * 1.1, h = tall * (0.5 + s0 * 0.7) * Math.sin(Math.PI * (0.12 + life * 0.8)), wd = W * (0.6 + s0 * 0.7) * Math.sin(Math.PI * (0.1 + life * 0.85));
      const pt = k => { const j = jag ? (Math.sin(w * 31 + Math.floor(k * WS + 0.5) * 17 + Math.floor(clock * 14)) * jag * 0.22) : 0, sw = Math.sin(clock * 3 * Math.abs(speed) + w * 2 - k * 3) * sway * k + j; return [bx * (1 - k * 0.45) + ax * sw + lagX * k * k * 6, y0 + k * h, bz * (1 - k * 0.45) + az * sw + lagZ * k * k * 6, wd * Math.pow(1 - k, 0.7) * (k < 0.2 ? 0.5 + k * 2.5 : 1)]; };
      for (let s = 0; s < WS; s++) { const p = pt(s / WS), q = pt((s + 1) / WS); for (const [side, up] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) { const o = up ? q : p, e = (side - 0.5) * o[3]; B[i++] = o[0] + ax * e; B[i++] = o[1]; B[i++] = o[2] + az * e; } } }
    P.needsUpdate = true;
  }
  // ── a killing blow: the only red there is. The floor it will take is shown whole at once, and fills from the body out. When it is full, it lands ──
  function killZone(u, sk) {
    const g = new THREE.Group(), R = sk.range[1], [a, b] = sectorOf(u.def, sk), P = sk.shape === 'line' ? [[0, -0.55], [R, -0.55], [R, 0.55], [0, 0.55]] : [...(b - a > 6 ? [] : [[0, 0]]), ...Array.from({ length:49 }, (_, i) => { const q = a + (b - a) * i / 48; return [Math.cos(q) * R, Math.sin(q) * R]; })];   // a line is as wide as the rules let it be, half a metre and a bit to each side
    const shape = new THREE.Shape(P.map(p => new THREE.Vector2(...p))), mk = (geo, op, color, order) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent:true, opacity:op, depthWrite:false, side:THREE.DoubleSide, toneMapped:false, clippingPlanes:INSIDE })); m.renderOrder = order; g.add(m); return m; }, flat = () => new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
    const base = mk(flat(), 0.2, '#ff1024', 1), fill = mk(flat(), 0.55, '#ff1a2c', 2), V = []; P.forEach((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-6) return; const nx = -(q[1] - p[1]) / l * 0.055, nz = (q[0] - p[0]) / l * 0.055; for (const [o, s] of [[p, 1], [q, 1], [q, -1], [p, 1], [q, -1], [p, -1]]) V.push(o[0] + nx * s, 0, o[1] + nz * s); });
    const line = new THREE.BufferGeometry(); line.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); const rim = mk(line, 1, '#ff5a5e', 7); rim.material.depthTest = false; scene.add(g);           // the outline is seen through a crowd
    return { g, base, fill, rim, act:u.act, end() { dropGroup(g); } };
  }
  function drawKill(u, f) {
    const a = u.act, on = u.alive && a && a.sk.execute && !a.done; if (f.kill && (!on || f.kill.act !== a)) { f.kill.end(); f.kill = null; } if (!on) return;
    const z = f.kill || (f.kill = killZone(u, a.sk)), p = clamp(a.t / a.sk.wind, 0.01, 1), last = clamp((p - 0.8) / 0.2, 0, 1); z.g.position.set(u.x, 0.1, u.z); z.g.rotation.y = -u.dir; z.fill.scale.set(p, 1, a.sk.shape === 'line' ? 1 : p); z.fill.material.opacity = 0.42 + last * 0.38; z.base.material.opacity = 0.14 + p * 0.12; z.rim.material.opacity = 0.7 + (calm ? 0.3 : Math.sin(clock * 6) * 0.15 + 0.15); dark = 1;
  }
  /** The room goes dim while a killing blow is wound up, and light comes back when it is over. */
  let dark = 0, gloom = 0;
  function drawGloom(real) { gloom += ((calm ? 0 : dark) - gloom) * Math.min(1, real * (dark ? 2.2 : 5)); dark = 0; const k = 1 - gloom * 0.68; ambient.intensity = 0.55 * k; sun.intensity = 0.75 * k; for (const l of lamps) l.intensity = l.base * k; }
  // ── the hunt: a thin sign over whoever was chosen, for as long as anybody is after them ──
  const prey = new Map();
  function drawPrey(real) {
    const H = new Map(); for (const u of fight.units) if (u.alive && u.hunt && u.hunt.on.alive) H.set(u.hunt.on, H.get(u.hunt.on) || u.hunt.go); for (const [k, s] of prey) if (!H.has(k)) { s.end(); prey.delete(k); }
    for (const [k, go] of H) { const f = figs.get(k); if (!f) continue; let s = prey.get(k); if (!s) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map:signTex, transparent:true, depthTest:false, depthWrite:false, toneMapped:false })); m.renderOrder = 8; scene.add(m); prey.set(k, s = { m, t:0, shut:0, end() { scene.remove(m); m.material.dispose(); } }); }
      s.t += real; s.shut += ((go ? 1 : 0) - s.shut) * Math.min(1, real * 12); const pop = calm ? 1 : 1 + Math.max(0, 1 - s.t * 4) * 1.4; s.m.scale.setScalar((0.95 - s.shut * 0.4) * pop); s.m.position.set(f.seen.x, f.height + 0.95 + f.seen.y, f.seen.z); s.m.material.color.set(go ? '#ff9c90' : '#ffffff'); s.m.material.opacity = 0.95; }
  }
  /** A look, from a hunter to the one it wants. */
  function gaze(u, v, life, color = '#ffd9c8') { const f = figs.get(u), g = figs.get(v); if (!f || !g) return; const a = new THREE.Vector3(u.x, f.body && u.def.fly ? f.body.position.y : f.height * 0.6, u.z), b = new THREE.Vector3(v.x, g.height * 0.7, v.z), len = a.distanceTo(b); flash(new THREE.BoxGeometry(0.03, 0.03, len), color, life, 0.9, null, m => { m.position.lerpVectors(a, b, 0.5); m.lookAt(b); }); f.look = life + 0.3; }

  // ── the big moment: the world stops, one stark frame, the camera leans in, then it all lets go ──
  let hold = 0, stark = 0, cue = null, lastBig = -9;
  function bigHit(e) {
    if (calm || clock - lastBig < 1.4) return; lastBig = clock; const v = e.u; hold = 0.07 + e.weight * 0.025 + (e.kill ? 0.06 : 0); stark = 0.075; cue = { x:v.x, y:v.def.fly || (v.y || 0) + 1, z:v.z, t:0, life:0.55, zoom:e.kill ? 0.62 : 0.76, tilt:(Math.random() < 0.5 ? -1 : 1) * (e.kill ? 0.09 : 0.05) };
  }
  function moment(real) {
    stark = Math.max(0, stark - real); canvas.style.filter = stark > 0 ? 'grayscale(1) contrast(2.6) brightness(1.25)' : '';
    if (cue) { cue.t += real; if (cue.t > cue.life) cue = null; } const L = lines, k = cue && cue.lines !== 0 ? Math.max(0, 1 - cue.t / 0.32) : 0; L.style.opacity = k * 0.8; if (k) { V.set(cue.x, cue.y, cue.z).project(cam3); L.style.setProperty('--x', (V.x + 1) * 50 + '%'); L.style.setProperty('--y', (1 - V.y) * 50 + '%'); }
  }
  // ── the breath: gouts of fire from the open mouth, bent back where they meet the wall ──
  const mouth = new THREE.Vector3(), FLAME = ['#fff3c4', '#ffd45a', '#ff9a2a', '#ff5a14', '#b3260c'];
  function drawBreath(dt) {
    let lit = 0; for (const u of fight.units) if (u.breath && u.alive && !u.breath.cone) { const f = figs.get(u), b = u.breath, far = b.far || 8; f.root.updateMatrixWorld(true); f.tip.getWorldPosition(mouth); lit = 1; const a = b.a ?? u.dir, c = Math.cos(a), s = Math.sin(a), near = Math.hypot(mouth.x - u.x, mouth.z - u.z); fireLight.position.set(u.x + c * (near + 2.2), 1.6, u.z + s * (near + 2.2));
      for (let i = dt ? 7 : 0; i > 0; i--) { const v = 0.8 + Math.random() * 0.4, end = Math.max(1.5, far - near), life = 0.42 * v, sp = (Math.random() - 0.5) * 0.24, m = new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, toneMapped:false })), x = mouth.x, y = mouth.y, z = mouth.z, cc = Math.cos(a + sp), ss = Math.sin(a + sp), lift = Math.random() * 0.9, col = FLAME.map(q => new THREE.Color(q)); scene.add(m);
        fx.push({ t:0, life, step(k) { const d = end * Math.min(1, k * 1.25), over = Math.max(0, k * 1.25 - 1), q = Math.min(3.99, k * 4); m.position.set(x + cc * d * (1 - over * 0.4), y + (0.35 - y) * Math.min(1, k * 1.5) + lift * k + over * 3, z + ss * d * (1 - over * 0.4)); m.scale.setScalar(0.5 + k * 2.3); m.material.color.copy(col[q | 0]).lerp(col[(q | 0) + 1], q % 1); m.material.opacity = 0.55 * (1 - k * k); }, end() { scene.remove(m); m.material.dispose(); } }); } }
    if (fireLight) fireLight.intensity += ((lit ? 3 + Math.sin(clock * 40) * 0.5 : 0) - fireLight.intensity) * Math.min(1, dt * 14);
  }
  /** Steel on steel: a short cross of light where the blades meet. */
  function clash(u, v, el) { const x = (u.x * 0.62 + v.x * 0.38), z = (u.z * 0.62 + v.z * 0.38), y = 1.25; sprite(streakTex, x, y, z, 1.5, 0.16, 0.8, '#fff'); sprite(streakTex, x, y, z, 1.5, 0.16, -0.8, '#fff'); flash(new THREE.TorusGeometry(0.3, 0.018, 5, 24), '#ffffff', 0.22, 0.9, (m, k) => m.scale.setScalar(0.5 + k * 2.4), m => { m.position.set(x, y, z); m.lookAt(cam3.position); }); for (let i = 0; i < 14; i++) { const a = Math.random() * 6.283; bit(x, y, z, Math.cos(a) * 4, 1 + Math.random() * 3.5, Math.sin(a) * 4, 0.035, 0.35, i % 3 ? '#ffe2a0' : '#ffffff'); } }
  /** Blows falling from above: the floor marks where, the mark closes as it comes. */
  const rainFx = new Map();
  function drawDrops() {
    const now = new Set(fight.drops.map(q => q.id)); for (const [id, m] of rainFx) if (!now.has(id)) { m.end(); rainFx.delete(id); }
    for (const q of fight.drops) {
      let m = rainFx.get(q.id); const c = PALE[q.el];
      if (!m) { const g = new THREE.Group(), mk = (geo, op, col = c) => { const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color:col, transparent:true, opacity:op, depthWrite:false, side:THREE.DoubleSide, toneMapped:false })); g.add(o); return o; };
        const rim = mk(flatRing(q.r - 0.035, q.r), 0.9), close = mk(flatRing(q.r * 0.93, q.r), 0.6, '#ffffff'), fill = mk(flatRing(0, q.r), 0.14, GLOW[q.el]), bolt = mk(new THREE.ConeGeometry(0.1, 1.1, 5).rotateX(Math.PI), 0.95), tail = mk(new THREE.CylinderGeometry(0.015, 0.05, 1.8, 5).translate(0, 1.3, 0), 0.4); g.position.set(q.x, 0.11, q.z); scene.add(g); m = { close, bolt, tail, fill, end() { dropGroup(g); } }; rainFx.set(q.id, m); }
      const t = q.t + late, k = clamp(t / q.full, 0, 1), y = 0.5 + Math.min(1, t / 0.3) * 3; m.close.scale.setScalar(Math.max(0.05, k)); m.fill.material.opacity = 0.1 + (1 - k) * 0.2; m.bolt.position.y = m.tail.position.y = y; m.bolt.visible = m.tail.visible = t < 0.3;
    }
  }
  /** The range circle. While a fighter waits it is whole. A swing closes it down to the slice the blade will pass through,
   *  the slice follows the blade and is gone when the arc is, and the circle opens again when the body is ready. */
  const CN = 56, dashes = r => { const P = [], n = 40; for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = a + 6.283 / n * 0.4, v = (q, d) => P.push(Math.cos(q) * d, 0, Math.sin(q) * d); v(a, r - 0.025); v(a, r); v(b, r); v(a, r - 0.025); v(b, r); v(b, r - 0.025); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return g; };
  function circle(u) {
    const g = new THREE.Group(), col = u.def.cls ? PALE[u.def.el] : '#ff9a86', mk = (n, op) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 18), 3).setUsage(THREE.DynamicDrawUsage)); const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color:col, transparent:true, opacity:op, depthWrite:false, side:THREE.DoubleSide, toneMapped:false, clippingPlanes:INSIDE })); m.frustumCulled = false; m.renderOrder = 1; g.add(m); return m; };
    const fill = mk(CN, 0.05), rim = mk(CN + 2, 0.5), own = new THREE.Mesh(flatRing(u.hold[0] + (u.def.r ? 0 : 0) + 0.3, u.hold[0] + 0.33), new THREE.MeshBasicMaterial({ color:col, transparent:true, opacity:0.25, depthWrite:false, side:THREE.DoubleSide, toneMapped:false })); g.add(own); scene.add(g);
    const zones = u.bands ? [u.bands.close, u.bands.mid, u.bands.far].filter(Boolean).map((r, i) => { const m = new THREE.Mesh(i < 2 ? flatRing(r - 0.02, r) : dashes(r), new THREE.MeshBasicMaterial({ color:col, transparent:true, opacity:0.2 - i * 0.05, depthWrite:false, side:THREE.DoubleSide, toneMapped:false, clippingPlanes:INSIDE })); g.add(m); return m; }) : [];
    return { zones, g, fill, rim, own, open:0, lo:-Math.PI, hi:Math.PI, R:1, tint:new THREE.Color(col) };
  }
  function drawCircle(u, f, dt) {
    if (u.def.id === 'post') return; const z = f.zone || (f.zone = circle(u)), edge = u.bands ? 0 : 0.35, full = u.bands ? u.bands.mid : (u.def.cls ? u.strike.range[1] : u.hold[1]) + 0.35, A = u.act, sk = A && A.sk, aimed = sk && sk.range[1] && sk.shape !== 'ally' && sk.shape !== 'self' && sk.shape !== 'far';
    const B = u.breath; let lo = -Math.PI, hi = Math.PI, R = full, glow = 0, show = u.alive && state.circles && u.frozen <= 0 && !(u.wall && !A) && !(sk && sk.execute && !A.done) && !(u.spent > 0);
    if (aimed) {
      const [a, b] = sectorOf(u.def, sk), n = Math.max(1, A.cuts.length), last = A.cuts[n - 1], swing = 0.13 + (n - 1) * 0.14; z.open = 0;
      if (!A.done) { const p = clamp(A.t / sk.wind, 0, 1), e = p * p * (3 - 2 * p); lo = -Math.PI + (a + Math.PI) * e; hi = Math.PI + (b - Math.PI) * e; R = full + (sk.range[1] + edge - full) * e; glow = p; }
      else if (B) { lo = (B.a ?? u.dir) - u.dir - 0.2; hi = lo + 0.4; R = (B.far || 9) + 0.3; glow = 0.9; }
      else { const q = clamp((A.t - sk.wind) / swing, 0, 1), way = last && !last.thrust && (last.to - last.from) * Math.cos(last.roll * Math.PI / 180) < 0 ? -1 : 1; R = sk.range[1] + edge; glow = 1 - q; if (q >= 1) show = false; if (b - a > 6) { R *= 1 - q; } else if (way > 0) { lo = a + (b - a) * q; hi = b; } else { lo = a; hi = b - (b - a) * q; } }
    } else { z.open = Math.min(1, z.open + dt / 0.35); R = full * (1 - Math.pow(1 - z.open, 3)); }
    z.g.visible = show; if (!show) return; z.g.position.set(u.x, 0.085, u.z); z.g.rotation.y = -u.dir;
    const F = z.fill.geometry.attributes.position, E = z.rim.geometry.attributes.position, whole = hi - lo > 6.2, w = 0.03 + glow * 0.035; let i = 0, j = 0; const tri = (B, n, x1, z1, x2, z2, x3, z3) => { const a = B.array; a[n] = x1; a[n + 1] = 0; a[n + 2] = z1; a[n + 3] = x2; a[n + 4] = 0; a[n + 5] = z2; a[n + 6] = x3; a[n + 7] = 0; a[n + 8] = z3; return n + 9; };
    for (let k = 0; k < CN; k++) { const a = lo + (hi - lo) * k / CN, b = lo + (hi - lo) * (k + 1) / CN, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), r = R - w; i = tri(F, i, 0, 0, ca * r, sa * r, cb * r, sb * r); i = tri(F, i, 0, 0, 0, 0, 0, 0); j = tri(E, j, ca * r, sa * r, ca * R, sa * R, cb * R, sb * R); j = tri(E, j, ca * r, sa * r, cb * R, sb * R, cb * r, sb * r); }
    for (const a of [lo, hi]) { const c = Math.cos(a), s = Math.sin(a), h = whole ? 0 : w / 2; j = tri(E, j, -s * h, c * h, c * R - s * h, s * R + c * h, c * R + s * h, s * R - c * h); j = tri(E, j, -s * h, c * h, c * R + s * h, s * R - c * h, s * h, -c * h); }
    F.needsUpdate = E.needsUpdate = true; const near = !aimed && fight.foes(u).some(v => v.def.id !== 'post' && !fight.high(v) && !fight.high(u) && fight.gap(u, v) < u.hold[0]);
    z.fill.material.opacity = 0.045 + glow * 0.3; z.rim.material.opacity = 0.42 + glow * 0.5; z.own.visible = !aimed && u.hold[0] > 0.9 && !u.def.high; z.own.material.opacity = near ? 0.85 : 0.2; z.own.material.color.set(near ? '#ff5a4a' : z.tint);
  }
  // ── the room answers: as hard as it was struck. Under LIGHT nothing moves, at HEAVY everything does ──
  const LIGHT = 0.9, HEAVY = 3; let sway = 0;
  function thud(u, e) {
    const s = clamp((e.force - LIGHT) / (HEAVY - LIGHT), 0, 1); if (s <= 0) return; const L = state.look === 'own' ? room.look : PASSAGE_LOOKS[state.look].look, dust = '#' + new THREE.Color(groundIn(L).color).lerp(new THREE.Color('#fff'), 0.2).getHexString(), stone = '#' + new THREE.Color(wallsIn(L).color).getHexString(), p = keepIn(room, fight.walls, e.x, e.z, 0.2, 0, 0.2);
    for (let i = 0, n = 4 + s * 22; i < n; i++) { const a = i / n * 6.283 + Math.random() * 0.4, v = 1.2 + s * 3.4 * Math.random(); bit(p.x, 0.12, p.z, Math.cos(a) * v, 0.5 + Math.random() * (0.6 + s * 2), Math.sin(a) * v, 0.05 + s * 0.09 * Math.random(), 0.5 + s * 0.5, dust, 2.4); }
    let w = null, d = 1.6 + s * 4; for (const q of fight.walls) { if (q.end) continue; const k = fromWall(q, p.x, p.z); if (k < d) { d = k; w = q; } }       // the wall that is nearest gives a little
    if (w) for (let i = 0, n = 2 + s * 14; i < n; i++) { const k = (Math.random() - 0.5) * (1.5 + s * 4), y = 0.8 + Math.random() * (1.4 + s * 3); bit(p.x - w.nx * (d - 0.25) + w.ex * k, y, p.z - w.nz * (d - 0.25) + w.ez * k, w.nx * (0.6 + Math.random() * 1.6), Math.random(), w.nz * (0.6 + Math.random() * 1.6), 0.03 + s * 0.05 * Math.random(), 0.9, stone, 8); }
    if (s > 0.2) flash(flatRing(0.85, 1), dust, 0.4 + s * 0.3, 0.3 + s * 0.35, (m, k) => m.scale.setScalar(0.4 + Math.sqrt(k) * (1 + s * 4)), m => m.position.set(p.x, 0.11, p.z));
    if (s > 0.6) for (let i = 0; i < 26 * s; i++) bit(p.x + (Math.random() - 0.5) * 10, Math.min(tall * 0.85, 7), p.z + (Math.random() - 0.5) * 6, 0, 0, 0, 0.03 + Math.random() * 0.06, 1.4, i % 3 ? dust : stone, 7);
    if (!calm) { shake = Math.max(shake, s * 0.24); sway = Math.max(sway, s); }
  }
  /** Two marks have met: a ring of each runs in to where they are, and what they have become comes up out of it. */
  function meet({ m, from, kind }) {
    const at = m.wall ? null : q => q.position.set(m.x, 0.14, m.z), y = m.wall ? m.y : 0.2; if (at) from.forEach((k, i) => flash(flatRing(0.88, 1), GLOW[k] || '#ffffff', 0.38 + i * 0.1, 0.9, (q, k2) => q.scale.setScalar(m.size * (2.1 - k2 * 1.5)), at));
    const [color, n, v, fall, size] = { steam:['#e6eef4', 16, 1.5, -1.6, 0.17], live:['#bfe9ff', 16, 4.5, 3, 0.05], blaze:['#ffb347', 20, 3, -1.5, 0.12], sheet:['#a9cfff', 14, 2, 5, 0.07], mud:['#6b4a2c', 14, 2.6, 9, 0.09] }[kind] || ['#ffffff', 8, 2, 4, 0.06]; burst(m.x, y, m.z, color, n, v, size, fall);
    if (kind === 'live') for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283; bolt(new THREE.Vector3(m.x, y, m.z), new THREE.Vector3(m.x + Math.cos(a) * m.size, y, m.z + Math.sin(a) * m.size), '#9adfff'); }
    if (kind === 'blaze' || kind === 'steam') flash(new THREE.CylinderGeometry(m.size * 0.5, m.size * 0.8, 2, 14, 1, true), color, 0.5, 0.35, (q, k) => q.scale.set(1 + k * 0.4, 1 + k * 0.6, 1 + k * 0.4), q => q.position.set(m.x, y + 0.9, m.z)); if (kind === 'sheet' && at) flash(flatRing(0, 1), '#d5e9ff', 0.4, 0.6, (q, k) => q.scale.setScalar(m.size * Math.sqrt(k)), at);
  }
  function skillFx(u, sk) {
    const D = u.def, els = D.els ? (sk.el === 2 ? D.els : [D.els[sk.el]]) : [D.el], c = els.map(e => GLOW[e]), at = (m, y) => { m.position.set(u.x, y, u.z); m.rotation.y = -u.dir; };
    const R = sk.range[1], cx = Math.cos(u.dir), cz = Math.sin(u.dir), strike = sk.move === 'strike', y0 = D.fly ? D.fly * 0.8 : 1.05;
    if (sk.shape === 'rain') { for (let i = 0; i < 20; i++) bit(u.x + (Math.random() - 0.5), y0, u.z + (Math.random() - 0.5), (Math.random() - 0.5) * 2, 3 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.07, 0.5, c[i % c.length]); return; }
    if (sk.shape === 'line' && D.high) { const t = fight.foe(u); if (t) c.forEach(q => bolt(new THREE.Vector3(u.x, D.fly, u.z), new THREE.Vector3(t.x, 1, t.z), q)); return; }
    if (sk.shape === 'arc' && !D.cls) c.forEach((q, i) => flash(flatRing(R * (strike ? 0.7 : 0.55), R * (1 - i * 0.15), -1.15, 2.3), q, strike ? 0.2 : 0.38, strike ? 0.35 : 0.6, (m, k) => { m.rotation.y = -u.dir + (0.5 - k) * 0.7; m.scale.setScalar(0.85 + k * 0.2); }, m => at(m, y0 - i * 0.2)));
    if (sk.shape === 'line') { if (!D.cls || sk.move === 'slam' || sk.id === 'crescent') c.forEach((q, i) => flash(strip(R, 0.5 + i * 0.35), q, 0.5, 0.8, (m, k) => m.scale.set(Math.min(1, 0.3 + k * 4), 1, 1 - k * 0.6), m => at(m, sk.move === 'slam' || D.els ? 0.12 + i * 0.03 : 1.05)));
      for (let i = 1; i < R * 3; i++) { const d = i / 3, q = c[i % c.length]; bit(u.x + cx * d + (Math.random() - 0.5) * 0.5, 0.1, u.z + cz * d + (Math.random() - 0.5) * 0.5, cx, 2 + Math.random() * 2.2, cz, 0.05 + Math.random() * 0.09, 0.4 + d * 0.06, q); } }
    if (sk.shape === 'ring') { c.forEach((q, i) => { flash(flatRing(R * 0.82, R), q, 0.6, 0.9, (m, k) => m.scale.setScalar(0.25 + 0.75 * Math.sqrt(k)), m => at(m, 0.12 + i * 0.1)); flash(flatRing(0.1, R), q, 0.5, 0.28, null, m => at(m, 0.1)); });
      for (let i = 0; i < 44; i++) { const a = Math.random() * 6.283, d = R * (0.3 + Math.random() * 0.7); bit(u.x + Math.cos(a) * d, 0.1, u.z + Math.sin(a) * d, Math.cos(a), 2 + Math.random() * 3, Math.sin(a), 0.05 + Math.random() * 0.1, 0.4 + Math.random() * 0.4, c[i % c.length]); } }
  }
  function bolt(a, b, color) { let p = a; for (let i = 1; i <= 5; i++) { const k = i / 5, q = i === 5 ? b : new THREE.Vector3().lerpVectors(a, b, k).add(new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.5)); const s = p, len = s.distanceTo(q); flash(new THREE.BoxGeometry(0.05, 0.05, len), color, 0.25, 1, null, m => { m.position.lerpVectors(s, q, 0.5); m.lookAt(q); }); p = q; } }
  function note(u, text, color) { const e = document.createElement('div'); e.className = 'shout small'; e.textContent = text; e.style.color = color; tags.append(e); const x = u.x + 0.5, z = u.z, up = 1.5 + 0.28 * fx.filter(q => q.note === u && q.t < 0.45).length; fx.push({ t:0, life:0.75, note:u, step(k) { place(e, x, up + k * 0.6, z, true); e.style.opacity = k > 0.6 ? (1 - k) / 0.4 : 1; }, end() { e.remove(); } }); }
  function shout(u, text, color) { const lane = fx.filter(e => e.shout && e.t < 1.1).length % 3; const e = document.createElement('div'); e.className = 'shout'; e.textContent = text; e.style.marginTop = -lane * 1.25 + 'em'; if (color) e.style.color = color; tags.append(e); fx.push({ t:0, life:1.7, shout:1, step(k) { const f = figs.get(u); if (f) place(e, f.seen.x, Math.max(f.height, 2) + 0.8 + k * 0.25, f.seen.z, true); e.style.opacity = k > 0.7 ? (1 - k) / 0.3 : 1; }, end() { e.remove(); } }); }
  function tell(html) { const s = log; s.insertAdjacentHTML('beforeend', `<div>${html}</div>`); while (s.children.length > 3) s.firstChild.remove(); }

  const WHY = { aura:'the aura ran out', stain:'the element core was stained', miss:'a strict technique ends on a miss', end:'there is something on the floor to get out of', web:'hanging in a web' };
  /** A trap goes off (trap), strikes (sprung), or has somebody in it (caught). */
  function snapped({ type, u, trap }) {
    const says = trap.says ?? METRICS.traps.kinds[trap.kind].says, a = (trap.slice[0] + trap.slice[1]) / 2 * Math.PI / 180, half = trap.slice[1] - trap.slice[0] < 360 ? trap.reach * 0.6 : 0, x = trap.x + Math.cos(a) * half, z = trap.z + Math.sin(a) * half;
    if (type === 'trap') { if (u) tell(`<b>${u.def.name}</b> sets off ${says}.`); return; }
    if (type === 'sprung') { if (trap.kind === 'falling') { burst(x, 0.3, z, '#a89a86', 16, 3.2, 0.08); if (!calm) shake = Math.max(shake, 0.07); } else if (trap.kind === 'spikes') burst(x, 0.2, z, '#d8cdb4', 8, 2, 0.05); return; }
    if (trap.kind !== 'gas') { const f = figs.get(u); if (f) { f.hurt = 1; burst(u.x, f.height * 0.5, u.z, '#ffd9b0', 6, 2.2, 0.05); } }
  }
  function react(e) {
    if (e.type === 'trap' || e.type === 'sprung' || e.type === 'caught') { if (gl) snapped(e); return; } if (!e.u) return;                        // marks can meet where nobody is
    const u = e.u, f = figs.get(u), n = u.def.name, y = f ? f.height * 0.55 : 1; if (!f || !gl && e.type !== 'technique') return;
    if (gl && (moves.react(e, calm) || omens.react(e, calm) || blaze.react(e, calm))) return;
    switch (e.type) {
      case 'contact': { const late = feelOf(e.by.def)?.late || 0; if (late) fx.push({ t:0, life:late, step() {}, end() { if (figs.has(u)) impact(e); } }); else impact(e); if (e.kill || e.last && e.weight > 1) bigHit(e); break; }
      case 'cut': swordPath(u, e.cut, e.sk, e.hit); break;
      case 'rush': rushFx(u, e); break;
      case 'drop': { const q = e.q; flash(flatRing(0.1, q.r), PALE[q.el], 0.28, 0.6, (m, k) => m.scale.setScalar(0.5 + k * 0.7), m => m.position.set(q.x, 0.12, q.z)); burst(q.x, 0.2, q.z, PALE[q.el], 7, 2.6, 0.05); break; }
      case 'parry': clash(u, e.by); note(u, 'Parry', '#ffe9a8'); if (!calm) shake = Math.max(shake, 0.03); break;
      case 'clash': clash(u, e.by); note(u, 'Blades meet', '#ffe9a8'); if (!calm) shake = Math.max(shake, 0.03); break;
      case 'footing': if (e.kind === 'stumble') { note(u, 'Stumbles', '#ffb9a0'); for (let i = 0; i < 6; i++) bit(u.x + (Math.random() - 0.5) * 0.5, 0.08, u.z + (Math.random() - 0.5) * 0.5, -Math.cos(u.dir) * 1.6, 0.7, -Math.sin(u.dir) * 1.6, 0.045, 0.4, '#d8ccb4'); } break;
      case 'bash': note(u, 'Shield bash', '#d5dcff'); if (!calm) shake = Math.max(shake, 0.05); break;
      case 'radiance': if (e.why === 'held') note(u, 'Radiance', PALE[u.def.el]); else { f.shells?.burst(); flash(flatRing(0.72, 0.8), GLOW[u.def.el], 0.28, 0.75, (m, k) => { if (!calm) m.scale.setScalar(1 + k * 0.9); }, m => m.position.set(u.x, 0.13, u.z)); } break;
      case 'ward': note(u, 'Burned off', '#fff0c0'); break;
      case 'empty': note(u, 'Aura spent', '#c9c2d8'); break;
      case 'answer': if (e.how === 'clear') { note(u, 'Out of it', '#c8fff2'); break; } if (e.sk) note(u, e.how === 'parry' ? 'Counter' : e.how === 'under' ? 'Under, and through' : 'Step back, and in', '#ffe9a8'); break;
      case 'shell': burst(u.x, 1.4, u.z, '#d8cdb4', 7, 1.6, 0.05); break;
      case 'shellbreak': note(u, 'Plate breaks', '#e8dcc0'); burst(u.x, 1.3, u.z, '#d8cdb4', 18, 3.6, 0.085); break;
      case 'breath': shout(u, 'Fire breath', '#ffb35a'); break;
      case 'throat': shout(u, 'Throat open', '#ffd0a0'); if (!u.toldThroat) tell(`${n}'s throat glows, still open. <b>It takes 60% more.</b>`); u.toldThroat = 1; break;
      case 'roar': f.roar = 1.2; shout(u, 'Roar', '#ff9c5a'); if (!calm) { shake = 0.22; cue = { x:u.x, y:2.4, z:u.z, t:0, life:1, zoom:0.72, tilt:0.05 }; } for (let i = 0; i < 3; i++) flash(flatRing(0.8, 1.05), '#ffd9b0', 0.5 + i * 0.16, 0.6, (m, k) => m.scale.setScalar(1 + k * 6), m => m.position.set(u.x, 0.2 + i * 0.35, u.z)); for (let i = 0; i < 26; i++) bit(u.x + (Math.random() - 0.5) * 9, Math.min(tall, 7) * 0.95, (Math.random() - 0.5) * 6.4, 0, -0.5, 0, 0.06 + Math.random() * 0.09, 1.3, '#6b5a4c', 7); tell(`${n} roars${e.phase === 2 ? '. It is nearly finished, and knows it' : ' and throws everyone back'}.`); break;
      case 'jump': flash(flatRing(0.25, 0.7), '#ffffff', 0.3, 0.5, (m, k) => m.scale.setScalar(0.6 + k * 1.4), m => m.position.set(u.x, 0.12, u.z)); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; bit(u.x, 0.1, u.z, Math.cos(a) * 2.2, 0.7, Math.sin(a) * 2.2, 0.045, 0.35, '#d8ccb4'); } if (e.over) note(u, 'Over it', '#c8fff2'); break;
      case 'climb': for (let i = 0; i < 10; i++) bit(u.x + (Math.random() - 0.5) * 0.4, 0.3 + i * 0.25, u.z, (Math.random() - 0.5) * 1.5 + e.on.nx * 1.6, 0.6, e.on.nz * 1.6, 0.05, 0.5, '#d8ccb4'); break;
      case 'impact': thud(u, e); break;
      case 'react': meet(e); break;
      case 'miss': note(e.at || u, 'Miss', '#c9c2d8'); break;
      case 'stray': note(u, 'Stray blow', '#ffb27a'); tell(`${e.meant ? e.meant.def.name + ' gets clear, and ' : ''}${e.by.def.name}'s blow carries on into <b>${n}</b>.`); break;
      case 'aggro': shout(u, 'Turns', '#ff9c8a'); tell(`${n} turns on <b>${e.on.def.name}</b> for nearly killing ${e.kin.def.name}.`); break;
      case 'hit': if (e.n > 0.5 && !e.el) burst(u.x, y, u.z, ETHER, 8, 2.6); break;
      case 'frenzy': { const c = u.def.els.map(q => GLOW[q]), k = u.size; shout(u, 'Frenzy', PALE[u.def.els[0]]); c.forEach((q, i) => flash(flatRing(0.8, 1.02), q, 0.55 + i * 0.15, 0.95, (m, p) => m.scale.setScalar(k * (0.8 + Math.sqrt(p) * 3.4)), m => m.position.set(u.x, 0.13 + i * 0.12, u.z))); flash(new THREE.CylinderGeometry(u.r * 1.1, u.r * 1.5, u.top * 1.7, 18, 1, true), c[0], 0.45, 0.5, (m, p) => m.scale.set(1 + p * 0.6, 1, 1 + p * 0.6), m => m.position.set(u.x, u.top * 0.85, u.z)); burst(u.x, u.top * 0.5, u.z, c[0], 16, 3.5 + k, 0.06 + k * 0.03); if (!calm) { shake = Math.max(shake, 0.05 * k); cue = { x:u.x, y:u.top * 0.5, z:u.z, t:0, life:0.7, zoom:0.8, tilt:0.03, lines:0 }; } f.roar = 0.5; tell(`${n} has been hurt too fast. <b>Frenzy.</b>`); break; }
      case 'spent': shout(u, 'Spent', '#d9ffe0'); f.spentFull = e.sec; for (let i = 0; i < 10; i++) bit(u.x + (Math.random() - 0.5) * u.r * 2, u.top * 0.7, u.z + (Math.random() - 0.5) * u.r * 2, 0, 0.5, 0, 0.07 * u.size, 0.9, '#b9b4c4', -0.6); tell(`${n} is spent, and stands open. <b>Now.</b>`); break;
      case 'mark': { const H = fight.units.filter(q => q.alive && q.hunt && q.hunt.on === e.on); for (const q of H) gaze(q, e.on, 0.55); note(e.on, 'Marked', '#ffcbb8'); tell(`${H.map(q => q.def.name).join(' and ')} ${H.length > 1 ? 'pick' : 'picks'} out <b>${e.on.def.name}</b>.`); break; }
      case 'strike': { for (const q of fight.units) if (q.alive && q.hunt && q.hunt.on === e.on) { gaze(q, e.on, 0.35, '#ffffff'); flash(flatRing(0.7, 0.8), '#ff8a72', 0.35, 0.8, (m, p) => m.scale.setScalar(q.r * (2.4 - p * 1.4)), m => m.position.set(q.x, 0.12, q.z)); } flash(flatRing(0.9, 1), '#ff8a72', 0.4, 0.9, (m, p) => m.scale.setScalar(1.9 - p * 1.3), m => m.position.set(e.on.x, 0.13, e.on.z)); break; }
      case 'end': shout(u, e.sk.name, '#ff4a50'); tell(`${n} winds up <b style="color:#ff6a6a">${e.sk.name}</b>. Whoever stands in the red when it fills, dies.`); break;
      case 'endbroken': shout(u, 'Broken off', '#d9ffe0'); burst(u.x, y, u.z, '#ff4a50', 26, 5, 0.09); burst(u.x, y, u.z, '#ffffff', 14, 3.5, 0.06); flash(flatRing(0.9, 1.05), '#ffffff', 0.5, 0.9, (m, p) => m.scale.setScalar(u.size * (3.4 - p * 2.4)), m => m.position.set(u.x, 0.14, u.z)); if (!calm) { shake = Math.max(shake, 0.09); hold = Math.max(hold, 0.09); cue = { x:u.x, y, z:u.z, t:0, life:0.7, zoom:0.72, tilt:0.05 }; } tell(`They hurt ${n} enough to stop it. <b>The blow breaks off.</b>`); break;
      case 'ended': sprite(starTex, u.x, 1, u.z, 2.6, 0.26, 0.4, '#ff2a38'); sprite(streakTex, u.x, 1.1, u.z, 6, 0.32, 1.5, '#ff4a50'); flash(new THREE.CylinderGeometry(0.5, 0.7, 6, 16, 1, true), '#ff1a2c', 0.7, 0.6, (m, p) => m.scale.set(1 - p * 0.8, 1, 1 - p * 0.8), m => m.position.set(u.x, 3, u.z)); burst(u.x, 1, u.z, '#ff2a38', 24, 4.5, 0.08); lastBig = -9; bigHit({ u, weight:3, kill:1 }); shout(u, 'Ended', '#ff4a50'); tell(`<b>${e.sk.name}</b> ends ${n}.`); break;
      case 'dodge': if (e.how === 'clear') { shout(u, 'Clear of it', '#c8fff2'); flash(flatRing(0.6, 0.7), '#c8fff2', 0.6, 0.9, (m, p) => m.scale.setScalar(1 + p * 1.8), m => m.position.set(u.x, 0.13, u.z)); for (let i = 0; i < 12; i++) { const q = i / 12 * 6.283; bit(u.x + Math.cos(q) * 0.5, 0.2, u.z + Math.sin(q) * 0.5, Math.cos(q), 2.2, Math.sin(q), 0.05, 0.7, '#d9fff5', 2); } if (!calm) cue = { x:u.x, y:1.1, z:u.z, t:0, life:0.8, zoom:0.7, tilt:0.04, lines:0 }; tell(`${n} is out of it in time, and ${e.by.def.name} has nothing left to guard with.`); break; } note(u, e.how === 'under' ? 'Under it' : e.how === 'over' ? 'Over it' : 'Dodge', '#c8fff2'); for (let i = 0; i < 7; i++) bit(u.x, 0.2 + i * 0.22, u.z, -Math.cos(u.dir), 0.2, -Math.sin(u.dir), 0.045, 0.45, '#d9f5ef', 0); break;
      case 'block': note(u, 'Block', '#d5dcff'); break;
      case 'leap': bolt(new THREE.Vector3(e.from.x, 1.1, e.from.z), new THREE.Vector3(u.x, y, u.z), GLOW.lightning); break;
      case 'burnlife': f.ether = 1; flash(flatRing(0.3, 1.1), ETHER, 0.7, 0.45, (m, k) => m.scale.setScalar(1.4 - k), m => m.position.set(u.x, 0.15, u.z)); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; bit(u.x + Math.cos(a) * 0.5, 0.2, u.z + Math.sin(a) * 0.5, 0, 1.6 + Math.random() * 1.6, 0, 0.05, 0.8, ETHER, 0); }
        tell(`${n} burns ${Math.round(e.n)} life: <b>${e.sk.name}</b>`); break;
      case 'heal': for (let i = 0; i < 9; i++) bit(u.x + (Math.random() - 0.5) * 0.8, 0.3 + Math.random(), u.z + (Math.random() - 0.5) * 0.8, 0, 1.1, 0, 0.045, 1, e.why === 'hunger' ? '#ff5470' : '#7dffa0', 0); if (e.why === 'hunger') tell(`${n} eats the burnt life and heals.`); break;
      case 'technique': if (!calm) cue = { x:u.x, y:1.2, z:u.z, t:0, life:0.9, zoom:0.66, tilt:0.04, lines:0 }; focus = u; focusTill = clock + 6; state.open[u.def.id] = 1; shout(u, e.T.name); flash(new THREE.CylinderGeometry(0.75, 0.9, 5, 20, 1, true), GLOW[u.def.el], 0.8, 0.2, (m, k) => m.scale.set(1 - k * 0.7, 1, 1 - k * 0.7), m => m.position.set(u.x, 2.5, u.z)); tell(`${n} opens a technique: <b>${e.T.name}</b>`); onTechnique(u); break;
      case 'techdone': tell(`<b>${e.T.name}</b> runs to its end.`); break;
      case 'techstop': tell(`<b>${e.T.name}</b> stops: ${WHY[e.why]}.`); shout(u, 'Broken', '#ff8a78'); break;
      case 'stain': shout(u, 'Core stained', '#d08bff'); if (!e.u.tech) tell(`${e.by.def.name} stains ${n}'s element core.`); break;
      case 'freeze': burst(u.x, 1, u.z, GLOW.ice, 18, 3, 0.09); break;
      case 'crack': shout(u, 'Core open', '#ffd0a0'); burst(u.x, y, u.z, '#ffffff', 22, 4, 0.08); tell(`${n}'s shell cracks and its core shows.`); break;
      case 'deathless': shout(u, 'Old bones'); tell(`${n} should have fallen, and did not.`); break;
      case 'fall': burst(u.x, y, u.z, u.def.cls ? ETHER : GLOW[u.def.els[1]], 26, 3.4, 0.09); tell(`${n} falls to ${e.by.def.name}.`); break;
      case 'over': { const here = room.long ? 'passage' : 'room'; tell(e.won === 'knights' ? `<b>The knights hold the ${here}.</b>` : `<b>The monsters keep the ${here}.</b>`); }; break;
    }
  }

  // ── one frame ──
  const V = new THREE.Vector3(), aim = new THREE.Vector3(), ROWS = 96;
  function place(el, x, y, z, centre) { const s = stage; V.set(x, y, z).project(cam3); if (V.z > 1) { el.style.display = 'none'; return; } el.style.display = ''; el.style.transform = `translate(${((V.x + 1) / 2 * s.clientWidth).toFixed(1)}px,${((1 - V.y) / 2 * s.clientHeight).toFixed(1)}px) translate(${centre ? '-50%' : '0'},-100%)`; }
  /** Names that would lie over each other stand in a pile: the lowest on the screen stays where it is, and the others go up, three rows at most. None hangs over the side. */
  function spread(shown, real) {
    for (const s of shown) if (!s.f.wide?.[2]) { const e = s.f.tag; s.f.wide = [e.offsetWidth / 2, Math.max(e.offsetWidth, e.scrollWidth) - e.offsetWidth / 2, e.offsetHeight]; }      // measured once
    shown.sort((a, b) => b.y - a.y).forEach((s, i) => {
      const [left, right, high] = s.f.wide; s.x = clamp(s.x, left, Math.max(left, stage.clientWidth - right)); let up = 0;
      for (let k = 0; k < i; k++) { const o = shown[k], foot = o.y - o.up - o.f.wide[2]; if (s.x - left < o.x + o.f.wide[1] && s.x + right > o.x - o.f.wide[0] && s.y - up > foot + 0.5 && s.y - up - high < o.y - o.up) { up = s.y - foot; k = -1; } }      // and look again from the first
      s.up = Math.min(up, ROWS); s.f.up = (s.f.up ?? s.up) + (s.up - (s.f.up ?? s.up)) * (real > 1 ? 1 : Math.min(1, real * 9)); s.f.tag.style.transform = `translate(${s.x.toFixed(1)}px,${(s.y - s.f.up).toFixed(1)}px) translate(0,-100%)`;
    });
  }
  function advance(dt) {
    if (hold > 0) { hold -= dt; return; }                                // the held frame
    clock += dt; const mine = run;
    run.advance(dt, () => {
      for (const u of fight.units) landing(u);
      for (const e of fight.events.splice(0)) { react(e); onEvent(e); }
      onStep(STEP); if (run !== mine) return false;                       // the page has put another fight on
      for (const [u, f] of figs) { [f.from, f.to] = [f.to, f.from]; Object.assign(f.to, placeOf(u)); }
      return hold <= 0;
    });
  }
  const mouthOf = (u, v) => { const f = figs.get(u); return f ? f.tip.getWorldPosition(v) : v.set(u.x, 2, u.z); };
  /** The effect of an attack, once, when it lands. */
  function landing(u) { const act = u.act; if (gl && act && act.done && dealt.get(u) !== act && !act.sk.limb && act.sk.shape !== 'self' && act.sk.shape !== 'ally' && act.sk.shape !== 'far') skillFx(u, act.sk); dealt.set(u, act && act.done ? act : null); }
  /** What has happened in the room since the last look, when the battle is moved on by somebody else. Returns the seconds that passed. */
  function catchUp(real) {
    const dt = clamp(fight.time - hung.time, 0, 0.1); hung.time = fight.time; clock += dt;
    if (hung.doors !== room.doors || hung.look !== room.look) rebuild();
    well?.draw(); markCleared();
    if (state.view === 'walk') afoot(real); else if (ways.size || spare.size) { letGo(); for (const v of veils) shade(v.m, 1); }
    for (const u of [...figs.keys()]) if (!fight.units.includes(u) && !road.has(u)) drop(u);
    for (const u of fight.units) { if (!figs.has(u)) bring(u); landing(u); } for (const u of road.keys()) if (!figs.has(u)) bring(u);
    for (const e of fight.events.splice(0)) { react(e); onEvent(e); }
    return dt;
  }
  function rebuild() { clearFigures(); buildHall(); hung.doors = room.doors; hung.look = room.look; fight.units.forEach(bring); }
  /** Bodies move on every frame and are held still only on the frame of contact. */
  function draw(dt, real) {
    clock2 += real; shake *= Math.exp(-real * 14); const part = follows ? 1 : run.between; late = (1 - part) * STEP; for (const [u, f] of figs) between(u, f, part);
    for (const f of figs.values()) { const u = f.seen;
      f.hurt = Math.max(0, (f.hurt || 0) - dt * 4); f.ether = Math.max(0, (f.ether || 0) - dt);
      const jolt = u.stop > 0 && !calm ? Math.sin(clock * 90) * 0.045 : 0; f.root.position.set(u.x + jolt, u.y || 0, u.z); f.root.rotation.y = -u.dir;
      const held = u.stop > 0, S = u.slide, sv = S ? 2 * S.t / S.over * Math.hypot(S.x, S.z) : 0, fast = S && S.fast ? clamp(S.t / S.over * 1.4, 0, 1) : 0, sa = S ? S.a - u.dir : 0, sk = u.act && u.act.sk, winds = sk && !u.act.done && (sk.leap ? u.act.t < sk.leap.from + 0.02 : sk.dash || sk.step < 0);
      const W = u.wall, onWall = W && W.leg === 'climb'; f.root.rotation.z = 0; if (onWall) { f.root.rotation.order = 'YXZ'; f.root.rotation.y = Math.atan2(W.on.nz, -W.on.nx); f.root.rotation.z = 1.2; }
      f.roar = Math.max(0, (f.roar || 0) - dt); f.look = Math.max(0, (f.look || 0) - dt);
      if (!held) f.pose({ ...(u.paws !== undefined ? { drake:poseOf(u, u, calm) } : null), guard:u.guardAt, feet:u.feet, shell:u.shell, throat:u.throat > 0, breath:!!u.breath, turn:u.paws !== undefined ? 0 : u.turn, roar:f.roar > 0 ? 1 : 0, rage:u.phase, time:clock + (u.def.name || '').length, moving:u.moving, v:W && (W.leg === 'run' || W.leg === 'beneath' || onWall) ? 7 : W ? 0 : S ? Math.min(sv, 6) : Math.hypot(u.vx || 0, u.vz || 0), fwd:W ? 1 : S ? Math.cos(sa) : u.fwd, lat:W ? 0 : S ? Math.sin(sa) : u.lat, y:onWall ? 0 : u.y, brace:u.brace > 0 || !!u.wards, dash:Math.cos(sa) > 0 ? fast : 0, crouch:W && W.leg === 'beneath' || u.load || u.duck > 0 || winds || u.hop && u.hop.t < 0.1 ? 1 : 0, ...(linked() && u.def.cls ? { joined:true, slide:S ? { left:S.t, far:Math.hypot(S.x, S.z) * S.over, fast:!!S.fast } : null, flight:u.hop ? u.hop.air || 0.5 : sk && sk.leap ? sk.leap.to - sk.leap.from : 0 } : null), hurt:f.hurt, fallen:u.alive ? 0 : Math.max(0, fight.time - late - u.fell) * 1.7, open:fight.open(u) || u.spent > 0, frenzy:!!u.frenzy, spent:u.spent > 0, look:f.look > 0, calm, ends:!!(sk && sk.execute && !u.act.done), coreOff:u.off > 0, tech:!!u.tech, stain:u.stain > 0, burnlife:f.ether > 0,
        act:u.act && u.alive && u.frozen <= 0 ? { id:u.act.sk.id, low:u.act.sk.low, move:u.act.sk.move, p:clamp(u.act.t / u.act.sk.time, 0, 1), wind:u.act.sk.wind / u.act.sk.time, cuts:u.act.cuts, limbs:u.act.sk.limb && u.bands ? limbsOf(u, u.act.sk) : null, R:u.bands ? Math.min(u.act.sk.range[1], u.bands.mid) : 0, t:u.act.t, windT:u.act.sk.wind, time:u.act.sk.time } : null }, u.frozen > 0 ? 0 : Math.min(dt, 0.1));
      if (dt && u.alive && u.burn > 0 && Math.random() < dt * 22) bit(u.x + (Math.random() - 0.5) * 0.6, 0.4 + Math.random() * 1.1, u.z + (Math.random() - 0.5) * 0.6, 0, 1.5, 0, 0.06, 0.5, GLOW.fire, 0);
      if (dt && u.alive && u.frozen > 0 && Math.random() < dt * 20) bit(u.x + (Math.random() - 0.5), Math.random() * 1.8, u.z + (Math.random() - 0.5), 0, 0.1, 0, 0.09, 0.5, '#dfe6ff', 0);
      if (dt && u.alive && u.tech && Math.random() < dt * 40) bit(u.x + (Math.random() - 0.5) * 0.9, 0.1, u.z + (Math.random() - 0.5) * 0.9, 0, 3, 0, 0.05, 0.6, GLOW[u.def.el], 0);
    }
    for (const f of figs.values()) { const u = f.seen; f.root.visible = true; if (f.onRoad) { if (f.aura) f.aura.m.visible = false; if (f.beast) f.beast.mesh.visible = false; if (f.shells) f.shells.mesh.visible = false; if (f.zone) f.zone.g.visible = false; continue; } if (f.zone) f.zone.g.visible = true; drawCircle(u, f, dt); drawAura(u, f, dt); if (u.bands) drawKill(u, f); f.root.visible = !state.bare || !!u.def.cls; } drawPrey(real); drawGloom(real);
    if (BODY) { if (!bones) scene.add((bones = bodyView(stage)).mesh); bones.draw([...figs].filter(([u, f]) => bodyFor(u.def) && u.alive && !f.onRoad).map(([u, f]) => ({ name:u.def.name, id:u.def, f, act:f.seen.act }))); }
    for (const e of fx) { e.t += dt; e.step(Math.min(1, e.t / e.life)); } { const done = fx.filter(e => e.t >= e.life); fx = fx.filter(e => e.t < e.life); done.forEach(e => e.end()); }
    drawWaves(); moves.draw(fight, { dt, clock, late, calm, seen }); omens.draw(fight, { clock, late, calm, seen, eye:cam3 }); blaze.draw(fight, { dt, clock, calm, seen, mouthOf }); drawDrops(); marks.draw(fight, dt); if (snares && snares.traps === room.traps) snares.draw(trapsOn(fight), tall); for (const [q, w] of ways) w.snares?.draw(state.walker.trapsOf(q)); drawBreath(dt);
    const o = draw.o || (draw.o = new THREE.Object3D()); bitList = bitList.filter(b => (b.life -= dt) > 0);
    bitList.forEach((b, i) => { b.vy -= b.fall * dt; b.x += b.vx * dt; b.y = Math.max(0.03, b.y + b.vy * dt); b.z += b.vz * dt; o.position.set(b.x, b.y, b.z); o.rotation.set(b.life * 5, b.life * 7, 0); o.scale.setScalar(b.size * Math.min(1, b.life / b.full * 1.6)); o.updateMatrix(); bits.setMatrixAt(i, o.matrix); bits.setColorAt(i, b.c); });
    bits.count = bitList.length; bits.instanceMatrix.needsUpdate = bits.instanceColor.needsUpdate = true;
    sway *= Math.exp(-dt * 1.5); for (const q of ways.size ? [...flames, ...[...ways.values()].flatMap(w => w.flames)] : flames) { const k = calm ? 1 : 1 + Math.sin(clock * 7 + q.p) * 0.13 + Math.sin(clock * 13 + q.p * 2) * 0.07, w = Math.sin(clock * 6.5 + q.p) * sway; q.f.scale.y = k * (1 - Math.abs(w) * 0.35); q.f.rotation.z = -w * 0.7; q.h.scale.setScalar(1.15 * k * (1 - Math.abs(w) * 0.3)); q.h.position.x = q.x + w * 0.16; }
    if (upper) lamps.forEach((l, i) => l.position.x = l.at + Math.sin(clock * 6.5 + i * 1.7) * sway * 0.8);               // the light swings with the flames
    // camera
    const asp = cam3.aspect, ease = real > 1 ? 1 : Math.min(1, real * 3); let fov = 40;
    if (state.mode === 'solo') {
      const u = seen(fight.units[0]), h = figs.get(fight.units[0]).height, big = u.def.cls ? 1 : Math.max(0.7, (u.size || 1) ** 0.9) * (u.def.boss ? 2.35 : (u.def.kit?.figure.like ?? u.def.id) === 'squall' ? 1.45 : 1.3), d = (state.view === 'top' ? 8.5 : 5.6) * big * look.zoom * Math.max(1, 1.15 / asp), a = look.yaw + 0.72, p = state.view === 'top' ? 1.2 : state.view === 'back' ? 0.28 : look.pitch * 0.55;
      const wideOf = u.def.cls ? Math.max(1, u.strike.range[1] / 3.1) : 1, cx = u.def.cls ? 0.5 + clamp(u.x - 0.9, 0, 4) * 0.55 : 0.5, wide = d * wideOf + (cx - 0.5) * 0.9 + (u.y || 0) * 0.8; look.sx = (look.sx ?? 0.5) + (cx - (look.sx ?? 0.5)) * Math.min(1, ease * 2.5); look.sd = (look.sd ?? d) + (wide - (look.sd ?? d)) * Math.min(1, ease * 2.5);
      const yaw = state.view === 'back' ? a - 2.4 : a; cam3.position.set(look.sx + Math.sin(yaw) * Math.cos(p) * look.sd, h * 0.45 + Math.sin(p) * look.sd, Math.cos(yaw) * Math.cos(p) * look.sd); aim.set(look.sx, h * 0.47 + (u.y || 0) * 0.45, 0); cam3.lookAt(aim);
    } else if (state.view === 'walk') {
      const y = state.walker, at = y.passage && seat ? { ...seat.in(y.x, y.z, y.look), y:y.y } : y; fov = 72; cam3.position.set(at.x, at.y + (fight.M ? fight.M.rooms.eye : Math.min(1.6, room.height * 0.55)) + (y.moving && !calm ? Math.sin(clock2 * 9) * 0.03 : 0), at.z); cam3.rotation.set(y.tilt, at.look, 0, 'YXZ');
    } else {
      let L = fight.units.filter(u => u.alive); const talk = fight.duels.map(d => { const s = k => d.units.filter(u => u.alive && u.side === k).map(u => u.def.name).join(' and '); return s('knights') && s('monsters') ? `<div>${s('knights')} <i>against</i> ${s('monsters')}</div>` : ''; }).join(''); if (talk !== duelText && !fight.over) caption.innerHTML = duelText = talk;
      if (state.view === 'duel') { if (!focus || !focus.alive || clock > focusTill) { const D = fight.duels.filter(d => d.units.some(u => u.alive && u.side === 'knights') && d.units.some(u => u.alive && u.side === 'monsters')), i = D.findIndex(d => focus && d.units.includes(focus)); focus = D.length ? D[(i + 1) % D.length].units.find(u => u.alive) : null; focusTill = clock + 7; } const d = focus && fight.duels.find(d => d.units.includes(focus)); if (d) L = d.units.filter(u => u.alive); }
      const xs = L.map(u => u.x), a = Math.min(...xs), b = Math.max(...xs), mid = L.length ? (a + b) / 2 : 0, want = state.view === 'duel' ? clamp((b - a) * 0.9 + (L.some(u => u.def.boss) ? 8.2 : 4.8), 5.8, 15) : clamp((b - a) * 0.92 + 5.6, 8, 22), top = Math.max(0, ...L.map(u => u.top || 0)), far = Math.max(0, top - 2.6);
      const midZ = state.view === 'duel' && L.length ? L.reduce((n, u) => n + u.z, 0) / L.length : 0; look.z = (look.z || 0) + (midZ - (look.z || 0)) * ease;
      look.x += (clamp(mid, -7, 7) - look.x) * ease; look.d += (want + far * 2.6 - look.d) * ease;
      look.up = (look.up || 0) + ((top ? Math.max(0, top - 2.2) * 0.42 : L.some(u => u.def.boss) ? 0.75 : L.some(u => u.def.high) ? 0.55 : 0) - (look.up || 0)) * ease;
      if (state.view === 'back' && fight.units.length) {
        const u = seen(L.find(q => q.def.id === state.who && q.def.cls) || L.find(q => q.def.cls) || fight.units[0]); look.turn += Math.atan2(Math.sin(u.dir - look.turn), Math.cos(u.dir - look.turn)) * Math.min(1, real * 2.2); fov = 58;
        const t = look.turn - look.yaw + 0.12, d = 3.6 * look.zoom; const p = keepIn(room, fight.walls, u.x - Math.cos(t) * d, u.z - Math.sin(t) * d + Math.cos(t) * 0.7, 0.6, 0, 0.6); V.set(p.x, Math.min(2.5, tall * 0.8), p.z); cam3.position.lerp(V, Math.min(1, real * 5)); aim.set(u.x + Math.cos(t) * 3, 1.05, u.z + Math.sin(t) * 3); cam3.lookAt(aim);
      } else { const p = state.view === 'top' ? 1.42 : look.pitch, d = look.d * look.zoom * Math.max(0.8, 1.45 / asp) * (state.view === 'top' ? 1.05 : 1); cam3.position.set(look.x + Math.sin(look.yaw) * Math.cos(p) * d, 1.3 + (look.up || 0) + Math.sin(p) * d, look.z + Math.cos(look.yaw) * Math.cos(p) * d); aim.set(look.x, 1.3 + (look.up || 0), look.z); cam3.lookAt(aim); }
    }
    const walks = state.view === 'walk'; rise(real); for (const l of lids) l.visible = walks || (l === upper?.vault || things?.hung.includes(l)) && state.view === 'back' && state.mode !== 'solo';
    for (const w of walls) w.g.visible = walks || fromWall(w.s, cam3.position.x, cam3.position.z) > 0;
    if (cue && !walks && state.view !== 'top') {                                     // lean in, tilt, let go
      const k = cue.t / cue.life, e = k < 0.12 ? k / 0.12 : Math.pow(1 - (k - 0.12) / 0.88, 2), tx = cue.x, ty = cue.y, tz = cue.z, pull = (1 - cue.zoom) * e; cam3.position.x += (tx - cam3.position.x) * pull; cam3.position.y += (ty + 0.4 - cam3.position.y) * pull; cam3.position.z += (tz - cam3.position.z) * pull; aim.x += (tx - aim.x) * e * 0.75; aim.y += (ty - aim.y) * e * 0.75; aim.z += (tz - aim.z) * e * 0.75; cam3.lookAt(aim); cam3.rotateZ(cue.tilt * e); }
    if (shake > 0.002 && !(walks && calm)) { cam3.position.x += Math.sin(clock * 71) * shake; cam3.position.y += Math.sin(clock * 97) * shake; }
    if (cam3.fov !== fov) { cam3.fov = fov; cam3.updateProjectionMatrix(); } cam3.updateMatrixWorld(); drawSigns(walks);
    const shown = []; for (const [u, f] of figs) if (f.tag) { if (!u.alive || walks && state.walker.passage && !f.onRoad || f.onRoad && (!(walks && state.walker.passage) || (f.solid ?? 1) < 1)) { f.tag.style.display = 'none'; continue; } place(f.tag, f.seen.x, f.height + 0.28 + f.seen.y, f.seen.z); if (V.z <= 1) shown.push({ f, x:(V.x + 1) / 2 * stage.clientWidth, y:(1 - V.y) / 2 * stage.clientHeight }); f.bars[0].style.width = u.life / u.max * 100 + '%'; if (f.bars[1]) f.bars[1].style.width = u.aura + '%'; f.tag.style.zIndex = Math.round((1 - V.z) * 1e5); } spread(shown, real);
    moment(real > 1 ? 0 : real); gl.render(scene, cam3);
  }
  function fit() { const s = stage, w = s.clientWidth, h = s.clientHeight; if (!gl || !w || !h) return; gl.setSize(w, h, false); cam3.aspect = w / h; cam3.updateProjectionMatrix(); if (fight && figs.size) draw(0, 5); }
  let last = 0, thumbs = [];
  function loop(t) { requestAnimationFrame(loop); if (!live) { last = t; return; } const real = Math.min(0.05, (t - last) / 1000 || 0); last = t; if (thumbs.length) thumb(thumbs.shift()); if (follows) { draw(catchUp(real), real); return; } const dt = state.mode === 'duel' ? (state.paused ? 0 : real * state.speed) : real; if (dt) advance(dt); draw(dt, real); }

  // ── small portraits for the list ──
  function thumb({ d, canvas }) {
    const S = thumb.s || (thumb.s = (() => { const s = new THREE.Scene(), k = new THREE.DirectionalLight(0xffe2c4, 1.25), b = new THREE.DirectionalLight(0x8f7cff, 0.7); k.position.set(4, 6, 5); b.position.set(-4, 3, -5); s.add(new THREE.HemisphereLight(0xfff0e0, 0x4a3a66, 0.6), k, b); return s; })());
    const f = make(d); S.add(f.root); for (let i = 0; i < 30; i++) f.pose({ time:1 + i * 0.03, moving:0, hurt:0, fallen:0, fly:d.high ? 1.4 : undefined }, 0.03);
    const who = d.kit ? d.kit.figure.make ? null : d.kit.figure.like : d.id, box = who ? null : new THREE.Box3().setFromObject(f.root), whole = box ? Math.max(1.6, ...box.getSize(new THREE.Vector3()).toArray()) : 2;      // a borrowed body is shown as its own is, and one of their own by the room it takes
    const c = new THREE.PerspectiveCamera(30, 1, 0.1, 40), far = d.cls ? (d.cls === 'heavy' ? 1.2 : 1) : { cairn:1.18, squall:1.4, coil:1.12, loom:1.2, watcher:1.12, leech:1.15, ashmaw:2.5 }[who] || whole / 1.9, y = d.cls === 'heavy' ? 1.2 : d.cls ? 1.02 : { loom:0.95, cairn:0.95, squall:1.45, silt:0.6, coil:1.45, watcher:1.35, leech:0.95, ashmaw:1.75 }[who] ?? box.getCenter(new THREE.Vector3()).y;
    c.position.set(3.5 * far, y + 0.9 * far, 2.9 * far); c.lookAt(d.cls ? 0.05 : 0, y, 0);
    const n = canvas.width; gl.setPixelRatio(1); gl.setSize(n, n, false); gl.setClearColor(0, 0); gl.render(S, c); const g = canvas.getContext('2d'); g.clearRect(0, 0, n, n); g.drawImage(gl.domElement, 0, 0);
    S.remove(f.root); f.root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); gl.setClearColor(0x050408, 1); gl.setPixelRatio(Math.min(devicePixelRatio, 2)); fit();
  }

  // ── turning and zooming ──
  { const s = stage, pts = new Map(); let pinch = 0; const zoom = f => { look.zoom = clamp(look.zoom * f, 0.45, 1.7); };
    s.addEventListener('pointerdown', e => { pts.set(e.pointerId, { x:e.clientX, y:e.clientY }); s.setPointerCapture(e.pointerId); pinch = 0; });
    s.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom(pinch / d); pinch = d; return; } if (state.view === 'walk') { state.walker.turn(dx * 0.005, dy * 0.005); return; } look.yaw -= dx * 0.007; look.pitch = clamp(look.pitch + dy * 0.005, 0.05, 1.35); });
    for (const t of ['pointerup', 'pointercancel']) s.addEventListener(t, e => { pts.delete(e.pointerId); pinch = 0; });
    s.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); }, { passive:false }); }

  return {
    state, look, advance, draw, buildHall, fit,
    /** Start three.js and the frame loop. False if this browser has no WebGL. */
    start() {
      try { init(); } catch (err) { gl = null; console.error(err); return false; }
      new ResizeObserver(fit).observe(stage); requestAnimationFrame(loop); return true;
    },
    get ready() { return !!gl; },
    get fight() { return fight; },
    /** The fight on its fixed step (core/play.js): playing.record() if it can be recorded. */
    get playing() { return run; },
    /** Put another battle on stage, in the room it is fought in. */
    show(next) { follows = false; letGo(); clearFigures(); log.innerHTML = ''; run = next.advance ? next : fixed(next); fight = run.fight; const other = room !== fight.room && (room.id !== fight.room.id || room.seed !== fight.room.seed); if (other) room = fight.room; if (other || metric !== fight.M || !tall) { metric = fight.M; tall = metric ? headOf(metric, room).height : 0; buildHall(); } fight.units.forEach(bring); },
    /** Look in on a battle that is moved on elsewhere. Null stops looking, and costs nothing until the next. */
    follow(next) { live = !!next; if (!next) { letGo(); return; } const on = follows && fight === next; follows = true; if (on) return; if (fresh(spare.get(next.room.id), next)) { turnTo(next); return; } clearFigures(); log.innerHTML = caption.innerHTML = ''; fight = next; fight.events.length = 0; room = fight.room; metric = fight.M; tall = 0; hung = { time:fight.time }; rebuild(); fit(); },
    /** Portraits to draw, one per frame: [{ d, canvas }]. */
    portraits(list) { thumbs = list; },
    thumbsNow() { while (thumbs.length) thumb(thumbs.shift()); },
    /** Stop the clock and play this many seconds at once. For checks and pictures. */
    run(sec) { live = false; for (let t = 0; t < sec; t += 1 / 30) { advance(1 / 30); if (sec - t < 1.2) draw(1 / 30, 1 / 30); } draw(0, 5); }
  };
}
