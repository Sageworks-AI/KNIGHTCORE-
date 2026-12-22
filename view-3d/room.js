/* A window into one room of the dungeon, or over all of it at once.
 *
 *   const room = createRoomView({ stage, canvas, model, onPick });
 *   if (room.start()) room.build();
 *
 * model is the page's own, and is only read here: { field, active, chaos }, where active is the id of a room and chaos runs from 0 to 1. Shape, doors and look all come from the room record. After changing it, call build(). When only the rooms have drifted, move() is enough.
 * Views: 'all' the whole dungeon, 'orbit' one room, 'top' from above, 'fp' first person with walking.
 * onPick(id) runs when a room is tapped in the whole-dungeon view.
 */
import * as THREE from 'three';
import { MAP_K } from '../core/dungeon.js';
import { D2R, TAU, isAcute, isObtuse } from '../core/geometry.js';
import { GROUNDS, MIX, WALLS, lightHex } from '../core/looks.js';
import { mkRng } from '../core/rng.js';
import { clearSpot, cornersOf, keepIn, onWay, openFor, wallsOf, wayBetween } from '../core/room.js';
import { blocks, doorway, glowTex, makeTextures, matter } from './blocks.js';
import { stairwell } from './stairs.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createRoomView({ stage, canvas, model, onPick = () => {} }) {
  let thumbQueue = [];           // small pictures waiting to be drawn, one per frame
  let threeRenderer, threeScene, threeCamera, ambient;
  let roomRoot = null;          // everything belonging to the current room
  let wallParts = [];           // { objs, nx, nz, c } so walls facing the camera can hide
  let lidParts  = [];           // ceiling and fold, hidden unless you are inside
  let torches   = [];
  let roomSize  = { R:4, H:3, planes:[], room:null };

  // ── The camera ──
  let view = 'orbit';
  const cam = { yaw:0.6, pitch:0.32, zoom:1, spin:!calm, topYaw:0, x:0, z:0, look:0, tilt:0, blend:1, from:null };
  const keys = new Set();
  let asleep = false, well = null;      // the stair of the room on show
  function setView(v) {
    if (threeCamera) cam.from = { p:threeCamera.position.clone(), q:threeCamera.quaternion.clone(), f:threeCamera.fov };
    const swap = (v==='all') !== (view==='all');
    view = v; cam.blend = calm || swap ? 1 : 0; keys.clear(); cam.zoom = 1;
    if (swap && model.field) build();
    if (v==='fp') enterRoom();
  }
  function enterRoom() {           // stand near one wall, facing across the room
    cam.x = 0; cam.z = roomSize.R*0.75; cam.look = 0; cam.tilt = 0.04; clampWalk();
  }
  function clampWalk() {           // keep the walker half a metre off every wall
    const p = keepIn(roomSize.room, roomSize.planes, cam.x, cam.z, 0.6); cam.x = p.x; cam.z = p.z;
  }

  function initThree() {
    threeRenderer = new THREE.WebGLRenderer({ canvas, antialias:true });
    threeRenderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
    threeRenderer.shadowMap.enabled = true;
    threeRenderer.shadowMap.autoUpdate = false;   // nothing in the room moves yet: draw shadows once per build
    threeRenderer.setClearColor(0x050408, 1);
    threeRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    threeRenderer.toneMappingExposure = 1.15;

    threeScene = new THREE.Scene();
    threeScene.fog = new THREE.FogExp2(0x08060f, 0.02);
    threeCamera = new THREE.PerspectiveCamera(55, 1, 0.05, 200);
    ambient = new THREE.HemisphereLight(0xffffff, 0x222222, 0.4);
    threeScene.add(ambient);

    makeTextures();
    fitStage();
    let last = performance.now();
    (function loop(now) {
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0,((now||last)-last)/1000)); last = now||last;
      if (thumbQueue.length) drawThumb(thumbQueue.shift());
      if (well?.draw()) threeRenderer.shadowMap.needsUpdate = true;
      if (!asleep) drawFrame(dt);
    })();
  }

  function fitStage() {
    const W = stage.clientWidth, H = stage.clientHeight;
    if (!threeRenderer || !W || !H) return;
    threeRenderer.setSize(W, H, false);
    threeCamera.aspect = W/H; threeCamera.updateProjectionMatrix();
  }

  let clock = 0;
  const aim = new THREE.Object3D();
  function drawFrame(dt) {
    clock += dt;
    const { R, H } = roomSize, aspect = threeCamera.aspect;
    let fov = 55;
    aim.up.set(0,1,0);
    threeScene.fog.density = view==='all' ? 0.0012 : 0.02;
    if (view==='orbit') {
      if (cam.spin) cam.yaw += dt*0.18;
      const d = (R*2.0+1.2)*cam.zoom*Math.max(1,1.1/aspect);
      aim.position.set(Math.sin(cam.yaw)*Math.cos(cam.pitch)*d, H*0.35+Math.sin(cam.pitch)*d, Math.cos(cam.yaw)*Math.cos(cam.pitch)*d);
      lookFrom(aim, 0, H*0.35, 0);
    } else if (view==='all') {
      fov = 40;
      if (cam.spin) cam.yaw += dt*0.05;
      const d = 118*cam.zoom*Math.max(1,1.35/aspect), tilt = Math.max(0.35,cam.pitch+0.55);
      aim.position.set(Math.sin(cam.yaw)*Math.cos(tilt)*d, Math.sin(tilt)*d, Math.cos(cam.yaw)*Math.cos(tilt)*d);
      lookFrom(aim,0,0,0);
    } else if (view==='top') {
      fov = 45;
      const d = (R*1.12/Math.tan(fov*D2R/2)/Math.min(1,aspect) + H*0.9)*cam.zoom;
      aim.position.set(0,d,0);
      aim.up.set(Math.sin(cam.topYaw),0,-Math.cos(cam.topYaw));
      lookFrom(aim,0,0,0);
    } else {
      fov = 72;
      const turn = (keys.has('q')||keys.has('arrowleft')?1:0) - (keys.has('e')||keys.has('arrowright')?1:0);
      const f = (keys.has('w')||keys.has('arrowup')?1:0) - (keys.has('s')||keys.has('arrowdown')?1:0);
      const s = (keys.has('d')?1:0) - (keys.has('a')?1:0);
      cam.look += turn*dt*1.9;
      const v = dt*2.6/Math.max(1,Math.hypot(f,s));
      cam.x += (-Math.sin(cam.look)*f + Math.cos(cam.look)*s)*v;
      cam.z += (-Math.cos(cam.look)*f - Math.sin(cam.look)*s)*v;
      clampWalk();
      const bob = (f||s) && !calm ? Math.sin(clock*9)*0.03 : 0;
      aim.position.set(cam.x, Math.min(1.6,H*0.55)+bob, cam.z);
      aim.quaternion.setFromEuler(new THREE.Euler(cam.tilt, cam.look, 0, 'YXZ'));
    }
    // glide between views
    if (cam.blend < 1 && cam.from) {
      cam.blend = Math.min(1, cam.blend + dt/0.8);
      const u = cam.blend*cam.blend*(3-2*cam.blend);
      threeCamera.position.lerpVectors(cam.from.p, aim.position, u);
      threeCamera.quaternion.slerpQuaternions(cam.from.q, aim.quaternion, u);
      fov = cam.from.f + (fov-cam.from.f)*u;
    } else { threeCamera.position.copy(aim.position); threeCamera.quaternion.copy(aim.quaternion); }
    if (Math.abs(threeCamera.fov-fov)>0.01) { threeCamera.fov = fov; threeCamera.updateProjectionMatrix(); }

    for (const t of torches) {
      const k = calm ? 1 : 1 + Math.sin(clock*7+t.phase)*0.12 + Math.sin(clock*13+t.phase*2)*0.07;
      t.light.intensity = t.base*k;
      t.glow.scale.setScalar(0.95*k); t.flame.scale.set(1, 0.85+k*0.25, 1);
    }

    if (threeRenderer.shadowMap.needsUpdate) {    // shadows need every wall present
      for (const w of wallParts) for (const o of w.objs) o.visible = true;
      threeRenderer.render(threeScene, threeCamera);
    }
    const p = threeCamera.position, inside = view==='fp' && cam.blend>0.7;
    for (const l of lidParts) l.visible = inside;
    for (const w of wallParts) {
      const shown = inside || w.sides.every(s => s.nx*p.x + s.nz*p.z + s.c > 0);
      for (const o of w.objs) o.visible = shown;
    }
    threeRenderer.render(threeScene, threeCamera);
  }
  const eyeM = new THREE.Matrix4(), eyeT = new THREE.Vector3();
  function lookFrom(o,x,y,z) { eyeM.lookAt(o.position, eyeT.set(x,y,z), o.up); o.quaternion.setFromRotationMatrix(eyeM); }

  // ── Whole dungeon: every room at its map position, joined by corridors ──
  const SLAB = 0.5, middles = new WeakMap();
  let far = null;                     // what moves in this view: { halls, places }
  const mapPos = nd => {              // centred on where the rooms began, not on the page, and it stays there while they drift
    const f = model.field; let m = middles.get(f);
    if (!m) { const mid = k => { const v = f.rooms.map(n=>n[k]); return (Math.min(...v)+Math.max(...v))/2; }; middles.set(f, m = { x:mid('x'), y:mid('y') }); }
    return { x:(nd.x-m.x)*MAP_K, z:(nd.y-m.y)*MAP_K };
  };
  function buildDungeonScene() {
    if (!threeRenderer) return;
    clearRoom();
    roomRoot = new THREE.Group(); threeScene.add(roomRoot);
    wallParts = []; lidParts = []; torches = []; well = null;
    const { rooms, corridors, seed, all = rooms } = model.field, rng = mkRng(seed*13+5);
    const sun = new THREE.DirectionalLight(0xffffff,0.75); sun.position.set(30,60,20); roomRoot.add(sun);
    ambient.color.set('#ffffff'); ambient.groundColor.set('#555566'); ambient.intensity = 0.55;

    // Corridors, from door to door. Each has slabs to spare, for when it stretches
    const grow = nd => nd.outer*MAP_K/nd.radius; far = { halls:[], places:[] };
    for (const c of corridors) {
      if (c.through) continue;
      const a = all[c.from], b = all[c.to], most = Math.ceil((Math.hypot(b.x-a.x,b.y-a.y)*1.3+130)*MAP_K/SLAB), w = c.soft ? 0.5 : 0.9;
      const parts = Array.from({length:most}, () => ({ x:0, y:-0.12-rng()*0.05, z:0, w:SLAB*0.9, h:0.12, d:w, tint:0.25 }));
      const hall = blocks(parts, { color:c.soft?0x2c2838:0x5a5468 }, new THREE.MeshStandardMaterial({color:0xffffff,roughness:1}), rng);
      roomRoot.add(hall); far.halls.push({ hall, parts, a, b });
    }

    rooms.forEach((nd,i) => {
      const look = nd.look, wall = WALLS[look.walls], ground = GROUNDS[look.ground], k = grow(nd), R = nd.radius*k;
      const lampHex = lightHex(look.light), g = new THREE.Group(); roomRoot.add(g); const place = { nd, g, clip:[], sides:wallsOf(nd,k) }; far.places.push(place);
      const lampAt = k => new THREE.Color(lampHex || MIX[k%4]);
      const lit = (hex,k) => new THREE.Color(hex).lerp(new THREE.Color('#ffffff'),0.3).multiply(lampAt(k)).multiplyScalar(0.3+look.bright*0.65);
      const vs = cornersOf(nd,k), sides = wallsOf(nd,k);
      const base = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(vs.map(v=>new THREE.Vector2(v.x,v.z))),{depth:0.3,bevelEnabled:false}),
        ground.molten ? new THREE.MeshBasicMaterial({color:ground.back}) : new THREE.MeshStandardMaterial({color:lit(ground.flat||ground.bumpy?ground.color:ground.back,0),roughness:1}));
      base.rotation.x = Math.PI/2; g.add(base);
      if (!ground.flat) {
        const clip = place.clip = sides.map(s => new THREE.Plane(new THREE.Vector3(s.nx,0,s.nz), 0));
        const parts = ground.build(rng,R*2+0.3).map(p => ({ ...p, y:p.y+0.09, color:lit(p.color||ground.color,0) }));
        g.add(blocks(parts, ground, new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,clippingPlanes:clip}), rng));
      }
      const H = 1.5*nd.scale*Math.min(1,R/3);
      sides.forEach((s,q) => {
        const raw = wall.flat ? Array.from({length:Math.ceil(s.L/0.3)},(_,m)=>({x:m*0.3+0.15,y:H/2,z:0.06,w:0.3,h:H,d:0.12,tint:0.03})) : wall.build(rng,s.L,H);
        const gaps = nd.doors.filter(d => d.wall===q).map(d => [d.at*k, Math.max(d.soft?0.3:0.5, d.width*k/2)]);     // a doorway is never too small to see from here
        const parts = raw.filter(p => !gaps.some(([at,half]) => Math.abs(p.x-at) < half)).map(p => ({ ...p, h:Math.min(p.h,H*1.1), color:lit(wall.color,q) }));
        if (!parts.length) return;
        const m = blocks(parts, wall, new THREE.MeshStandardMaterial({color:0xffffff,roughness:wall.rough||0.9,flatShading:!!wall.shape}), rng);
        m.matrixAutoUpdate = false;
        m.matrix.makeBasis(new THREE.Vector3(s.ex,0,s.ez),new THREE.Vector3(0,1,0),new THREE.Vector3(s.nx,0,s.nz)).setPosition(s.a.x,0,s.a.z);
        g.add(m);
      });
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:lampAt(2),transparent:true,opacity:0.4*look.bright,blending:THREE.AdditiveBlending,depthWrite:false}));
      halo.position.y = 1; halo.scale.setScalar(R*3.4); g.add(halo);
      if (nd.id===model.active) {
        const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(vs.map(v=>new THREE.Vector3(v.x*1.15,0.05,v.z*1.15))), new THREE.LineBasicMaterial({color:0xf0c840}));
        g.add(ring);
      }
    });
    moveDungeon();
  }
  /** Put the rooms of the whole-dungeon view where they are now, and lay the corridors between them. */
  const slab = new THREE.Object3D();
  function moveDungeon() {
    if (view!=='all' || !far) return;
    for (const { nd, g, clip, sides } of far.places) { const P = mapPos(nd); g.position.set(P.x,0,P.z); clip.forEach((q,i) => { q.constant = sides[i].c - sides[i].nx*P.x - sides[i].nz*P.z; }); }
    for (const { hall, parts, a, b } of far.halls) {
      const way = wayBetween(a,b), steps = 24, pts = Array.from({length:steps+1}, (_,i) => { const [x,y] = onWay(way,i/steps); return mapPos({x,y}); });
      let n = 0, owed = SLAB/2;                       // walk the curve and put down a slab at every step
      for (let i=0; i<steps; i++) {
        const p = pts[i], q = pts[i+1], D = Math.hypot(q.x-p.x,q.z-p.z), turn = Math.atan2(p.z-q.z,q.x-p.x);
        for (; owed<D && n<parts.length; owed+=SLAB, n++) { const s = parts[n]; slab.position.set(p.x+(q.x-p.x)*owed/D, s.y, p.z+(q.z-p.z)*owed/D); slab.rotation.set(0,turn,0); slab.scale.set(s.w,s.h,s.d); slab.updateMatrix(); hall.setMatrixAt(n,slab.matrix); }
        owed -= D;
      }
      hall.count = n; hall.instanceMatrix.needsUpdate = true;
    }
  }
  function roomUnder(px,py) {        // which room was tapped in the whole-dungeon view
    const v = new THREE.Vector3(); let best=-1, bd=34;
    model.field.rooms.forEach(nd => { const p = mapPos(nd); v.set(p.x,0.5,p.z).project(threeCamera);
      const d = Math.hypot((v.x+1)/2*stage.clientWidth-px,(1-v.y)/2*stage.clientHeight-py); if (d<bd) { bd=d; best=nd.id; } });
    return best;
  }


  // ── Small pictures of a look ──
  function drawThumb({ p, nd, canvas }) {    // borrow the renderer for one small picture, then put everything back
    const keep = { roomRoot, well, wallParts, lidParts, torches, roomSize, view, cam:{...cam}, a:threeCamera.aspect, f:threeCamera.fov, r:threeRenderer.getPixelRatio(),
      pos:threeCamera.position.clone(), q:threeCamera.quaternion.clone(), ac:ambient.color.clone(), ag:ambient.groundColor.clone(), ai:ambient.intensity };
    if (roomRoot) threeScene.remove(roomRoot);
    roomRoot = null; view = 'orbit'; Object.assign(cam,{ yaw:0.55, pitch:0.42, zoom:0.82, spin:false, blend:1 });
    buildRoomScene(nd, p.look);
    threeRenderer.setPixelRatio(1); threeRenderer.setSize(320,220,false);
    threeCamera.aspect = 320/220; threeCamera.updateProjectionMatrix();
    drawFrame(0);
    canvas.getContext('2d').drawImage(threeRenderer.domElement,0,0,320,220);
    clearRoom();
    ({ roomRoot, well, wallParts, lidParts, torches, roomSize, view } = keep); Object.assign(cam,keep.cam);
    if (roomRoot) threeScene.add(roomRoot);
    ambient.color.copy(keep.ac); ambient.groundColor.copy(keep.ag); ambient.intensity = keep.ai;
    threeCamera.position.copy(keep.pos); threeCamera.quaternion.copy(keep.q); threeCamera.fov = keep.f;
    threeRenderer.setPixelRatio(keep.r); threeRenderer.shadowMap.needsUpdate = true; fitStage();
  }
  function clearRoom() {
    if (!roomRoot) return;
    threeScene.remove(roomRoot);
    roomRoot.traverse(o => {
      if (o.isLight) o.shadow?.map?.dispose();
      if (o.isInstancedMesh) o.dispose();
      if (!o.isSprite) o.geometry?.dispose();
      o.material?.dispose();
    });
  }


  /** Build what the current view shows: one room, or the whole dungeon. */
  function build() { if (view==='all') buildDungeonScene(); else buildRoomScene((model.field.all || model.field.rooms)[model.active]); }

  function buildRoomScene(roomData, look = roomData.look) {
    if (!threeRenderer) return;
    clearRoom();
    roomRoot = new THREE.Group(); threeScene.add(roomRoot);
    wallParts = []; lidParts = []; torches = [];
    const add = (o, parent=roomRoot) => { parent.add(o); return o; };

    const n = roomData.sides, scale = roomData.scale, floorR = roomData.radius, wallH = roomData.height, verts = cornersOf(roomData), sides = wallsOf(roomData);
    const col = new THREE.Color(roomData.tint);
    const rng = mkRng(roomData.seed);
    const wallSpec = WALLS[look.walls], groundSpec = GROUNDS[look.ground];
    const lamp = new THREE.Color(lightHex(look.light) || '#ffffff');

    roomSize = { R:floorR, H:wallH, planes:sides, room:roomData };

    const shape = new THREE.Shape(verts.map(v => new THREE.Vector2(v.x,v.z)));
    // shape y becomes world z, so the floor lines up with the walls for odd-sided rooms too
    const slab = (depth,y,mat) => { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false}),mat);
      m.rotation.x = Math.PI/2; m.position.y = y; m.receiveShadow = true; return add(m); };

    // ── Ground
    const clip = sides.map(s => new THREE.Plane(new THREE.Vector3(s.nx,0,s.nz), s.c+0.02));
    threeRenderer.localClippingEnabled = true;
    if (groundSpec.flat) slab(0.15, 0, new THREE.MeshStandardMaterial({color:groundSpec.color,roughness:0.95,metalness:0.05}));
    else {
      slab(0.12, groundSpec.molten?-0.03:-0.05, groundSpec.molten ? new THREE.MeshBasicMaterial({color:groundSpec.back})
        : new THREE.MeshStandardMaterial({color:groundSpec.back,roughness:1}));
      const S = floorR*2+0.4;
      if (groundSpec.bumpy) {
        const g = new THREE.PlaneGeometry(S,S,56,56); g.rotateX(-Math.PI/2);
        const p = g.attributes.position;
        for (let i=0;i<p.count;i++) { const x=p.getX(i), z=p.getZ(i);
          p.setY(i, Math.sin(x*1.7+z)*0.035+Math.cos(z*2.3-x*0.8)*0.03+(rng()-0.5)*0.05); }
        g.computeVertexNormals();
        add(new THREE.Mesh(g, matter(groundSpec,{color:groundSpec.color,flatShading:true,clippingPlanes:clip}))).receiveShadow = true;
      }
      add(blocks(groundSpec.build(rng,S), groundSpec, matter(groundSpec,{clippingPlanes:clip}), rng));
    }

    well = roomData.stair ? stairwell(roomData) : null; if (well) add(well.root);

    // ── Walls and corner posts
    const glow = wallSpec.glow ? { emissive:lamp.clone(), emissiveIntensity:wallSpec.glow } : {};
    sides.forEach((s,i) => {
      const doors = roomData.doors.filter(d => d.wall===i);
      const g = add(new THREE.Group());
      g.matrixAutoUpdate = false;
      g.matrix.makeBasis(new THREE.Vector3(s.ex,0,s.ez), new THREE.Vector3(0,1,0), new THREE.Vector3(s.nx,0,s.nz)).setPosition(s.a.x,0,s.a.z);
      const back = new THREE.Mesh(new THREE.BoxGeometry(s.L,wallH,0.2), new THREE.MeshStandardMaterial({ color:wallSpec.back||wallSpec.color, roughness:0.95 }));
      back.position.set(s.L/2,wallH/2,-0.1); back.castShadow = back.receiveShadow = true; g.add(back);
      if (!wallSpec.flat) g.add(blocks(openFor(doors, wallSpec.build(rng,s.L,wallH)), wallSpec, matter(wallSpec,{...glow,clippingPlanes:clip}), rng));
      for (const d of doors) g.add(...doorway(d, wallSpec));
      wallParts.push({ objs:g.children.slice(), sides:[s] });
    });
    if (!wallSpec.flat) verts.forEach((v,i) => {
      const post = add(new THREE.Mesh(new THREE.CylinderGeometry(0.24,0.28,wallH*1.03,8), matter({rough:wallSpec.rough,shape:1},{color:new THREE.Color(wallSpec.color).multiplyScalar(0.7)})));
      post.position.set(v.x,wallH*0.515,v.z); post.castShadow = post.receiveShadow = true;
      wallParts.push({ objs:[post], sides:[sides[i],sides[(i+n-1)%n]] });
    });

    // ── Ceiling
    const lid = slab(0.1, wallH+0.1, new THREE.MeshStandardMaterial({color:wallSpec.back||0x0a0810,roughness:1}));
    if (model.chaos) lid.position.y *= (1+(scale-1)*0.5*model.chaos);
    lidParts.push(lid);

    // ── Floor rune, coloured by angle type
    const ring = (k,rad,opacity) => {
      const pts = Array.from({length:k},(_,i)=>{ const a=(TAU/k)*i-Math.PI/2; return new THREE.Vector3(rad*Math.cos(a),0.09,rad*Math.sin(a)); });
      add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({color:col,opacity,transparent:true})));
    };
    ring(n,floorR*0.65*Math.cos(Math.PI/n),0.7); ring(64,floorR*0.26*Math.cos(Math.PI/n),0.4);

    // ── Torches at the middle of the walls, at most four
    const count = Math.min(n,4), mix = look.light==='mixed';
    for (let i=0;i<count;i++) {
      const q = Math.floor(i*n/count), s = sides[q], at = clearSpot(roomData,s,q), c = new THREE.Color(mix ? MIX[i] : lamp);
      const x = s.a.x+s.ex*at, z = s.a.z+s.ez*at, y = Math.min(wallH*0.6,2.6);
      const light = add(new THREE.PointLight(c, 1, floorR*(mix?1.5:3.4), 1.4));
      light.position.set(x+s.nx*0.62, y+0.12, z+s.nz*0.62);
      light.castShadow = true; light.shadow.mapSize.set(512,512); light.shadow.bias = -0.004; light.shadow.camera.near = 0.1;
      const cup = add(new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.04,0.34,8), new THREE.MeshStandardMaterial({color:0x2a2018,roughness:0.6,metalness:0.5})));
      cup.position.set(x+s.nx*0.42, y-0.2, z+s.nz*0.42);
      const flame = add(new THREE.Mesh(new THREE.ConeGeometry(0.075,0.26,8), new THREE.MeshBasicMaterial({color:c.clone().lerp(new THREE.Color('#fff'),0.45),toneMapped:false})));
      flame.position.set(cup.position.x, y+0.08, cup.position.z);
      const halo = add(new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:c,transparent:true,opacity:0.75,blending:THREE.AdditiveBlending,depthWrite:false})));
      halo.position.copy(flame.position);
      torches.push({ light, flame, glow:halo, phase:i*1.3, base:(mix?1.9:0.95)*look.bright*(3/count)*Math.min(1.25,Math.max(0.6,floorR/3.6)) });
      wallParts.push({ objs:[cup,flame,halo], sides:[s] });
    }

    const centre = add(new THREE.PointLight(groundSpec.molten?0xff5a10:col, groundSpec.molten?0.9:0.35, floorR*2.4));
    centre.position.set(0,0.6,0);
    ambient.color.copy(lamp).lerp(new THREE.Color('#ffffff'),0.35);
    ambient.groundColor.copy(lamp).multiplyScalar(0.25);
    ambient.intensity = (mix?0.2:0.34)*look.bright;

    // ── Chaos: an impossible inner volume larger than the room (acute rooms)
    if (isAcute(n) && model.chaos) {
      const g = new THREE.CylinderGeometry(floorR*1.4,floorR*1.4,0.05,n);
      const m = add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({color:col,wireframe:true,transparent:true,opacity:0.35*model.chaos})));
      m.rotation.y = Math.PI/n; m.position.y = wallH*0.5;
    }
    // ── Obtuse rooms: the folded ceiling, only seen from inside
    if (isObtuse(n)) {
      const g = new THREE.PlaneGeometry(floorR*1.2,floorR*1.2,8,8), p = g.attributes.position;
      for (let i=0;i<p.count;i++) p.setZ(i,-Math.max(0,(1-Math.hypot(p.getX(i),p.getY(i))/(floorR*0.6))*wallH*0.3*(scale-1)));
      g.computeVertexNormals();
      const fold = add(new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0x180e2a,roughness:1,side:THREE.DoubleSide,transparent:true,opacity:0.6})));
      fold.rotation.x = -Math.PI/2; fold.position.y = wallH*0.92; lidParts.push(fold);
    }
    threeRenderer.shadowMap.needsUpdate = true;
  }

  // ── Mouse, touch and keys ──
  const pts = new Map();
  let pinch = 0, moved = 0;
  const zoom = f => { cam.zoom = Math.min(1.8, Math.max(0.3, cam.zoom*f)); };
  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('#pad')) return;
    pts.set(e.pointerId,{x:e.clientX,y:e.clientY}); stage.setPointerCapture(e.pointerId); cam.spin = false; pinch = 0; moved = 0;
  });
  stage.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return;
    const dx = e.clientX-p.x, dy = e.clientY-p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx)+Math.abs(dy);
    if (pts.size===2) {
      const [a,b] = [...pts.values()], d = Math.hypot(a.x-b.x,a.y-b.y);
      if (pinch) zoom(pinch/d); pinch = d; return;
    }
    if (view==='orbit'||view==='all') { cam.yaw -= dx*0.008; cam.pitch = Math.min(1.35,Math.max(0.03,cam.pitch+dy*0.006)); }
    else if (view==='top') cam.topYaw += dx*0.008;
    else { cam.look += dx*0.005; cam.tilt = Math.min(1.2,Math.max(-1.2,cam.tilt+dy*0.005)); }
  });
  stage.addEventListener('pointerup', e => {
    if (view!=='all' || moved>8 || !pts.has(e.pointerId)) return;
    const b = stage.getBoundingClientRect(), i = roomUnder(e.clientX-b.left, e.clientY-b.top);
    if (i>=0) onPick(i);
  });
  for (const t of ['pointerup','pointercancel']) stage.addEventListener(t, e => { pts.delete(e.pointerId); pinch = 0; });
  stage.addEventListener('wheel', e => { e.preventDefault(); if (view!=='fp') zoom(Math.exp(e.deltaY*0.001)); }, { passive:false });

  const walk = ['w','a','s','d','q','e','arrowup','arrowdown','arrowleft','arrowright'];
  addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (view!=='fp' || !walk.includes(k) || e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input')) return;
    e.preventDefault(); keys.add(k);
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  new ResizeObserver(fitStage).observe(stage);

  return {
    /** Stop drawing while something else is on stage. */
    sleep(on) { asleep = on; },
    build, setView, move:moveDungeon, enterRoom, keys,
    /** Start three.js and the frame loop. False if this browser has no WebGL. */
    start() { try { initThree(); return true; } catch (err) { threeRenderer = null; console.error(err); return false; } },
    get view() { return view; },
    /** Stop gliding and stand where the view belongs. */
    settle() { cam.blend = 1; },
    /** Pictures to draw: [{ p, nd, canvas }], a preset, the room to show it in, and where it goes. */
    pictures(list) { thumbQueue = threeRenderer ? list : []; }
  };
}
