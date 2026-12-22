/* Who lives in the dungeon. Knights explore it, monsters roam it, and where the two meet they fight, with nobody steering.
 *   const life = createLife(buildField(43));  life.step(dt);
 *   life.actors    everyone: { def, side, unit, room, from, to, t, x, y, cast }. x, y are on the map. room is null on the way
 *                  between two rooms, and then from, to and t say where. cast is the element in use, or null.
 *   life.scenes    one for each room, by id: a battle that waits. Its units are whoever is in the room, its marks stay on the floor.
 *   life.fighting(id), life.air (seeds and marks of the elements, on the map), life.events.splice(0)
 * events: doors, meet, join, won, fell, back, cast.
 *
 * MONSTERS  roam by the rule in their own entry: drift wanders, chase goes where a knight is near, orbit circles, keep never leaves.
 * KNIGHTS   seek the door they have not been through for longest, avoid a crowd, rest when hurt, and come when a friend fights next door.
 * ELEMENTS  on the road each may use the code effect of its element (elements.js) on foes near by. It hinders and wounds, and never kills.
 *           In a fight only the fight's own rules count.
 * THE LAIR  whoever has the rule keep gets the largest room, and no other monster goes in.
 * The same seed and time always give the same dungeon.
 */
import { battle, Battle } from './battle.js';
import { TICK, createDrift } from './drift.js';
import { ELEMENTS, affinity } from './elements.js';
import { between, mkRng } from './rng.js';
import { doorAt, doorTo, innerRadius, onMap, onWay, wayBetween } from './room.js';
import { KNIGHTS, MONSTERS } from './roster.js';
import { World } from './world.js';

const FULL = 5,               // this many in a room is a crowd
  REACH = 90,                 // map units at which an element notices a foe
  AFTER = 2.5,                // seconds a won fight goes on ringing
  LIES = 7,                   // how long the fallen lie where they fell
  LINGER = 0.4;               // how fast marks fade once a fight is over
const pace = d => 1 + (d.speed || 2) * 0.45;    // metres a second at a walk

/** The air of the whole map: the elements' own world, where only foes are touched and nobody dies. */
class Air extends World {
  near(a, r) { const c = this.caster || a.by; return this.bodies.filter(b => b !== a && b.on && (b === c ? a.by === c : b.side !== c.side) && Math.hypot(b.x - a.x, b.y - a.y) < r); }
  hurt(from, to, n) { if (from.side !== to.side) to.hp = Math.max(Math.min(to.hp, 20), to.hp - n * 0.6 * affinity(from.el, to.el)); }
  ignite(from, to) { if (from.side !== to.side) super.ignite(from, to); }
  grow() {} starve() {}
}

export function createLife(field, { knights = KNIGHTS.map(d => d.id), monsters = MONSTERS.map(d => d.id) } = {}) {
  const { rooms } = field, drift = createDrift(field), rng = mkRng(field.seed * 71 + 5), events = [];
  const scenes = rooms.map(room => battle({ room, seed:room.seed })), nursery = battle({ seed:field.seed + 1 }), air = new Air({ w:field.W, h:field.H, chaos:0, seed:field.seed + 2 });
  const defs = Object.fromEntries([...KNIGHTS, ...MONSTERS].map(d => [d.id, d])), pick = a => a[Math.floor(rng() * a.length)];
  const say = (type, o) => { if (events.length < 200) events.push({ type, at:time, ...o }); };
  let time = 0, owed = 0;

  const start = 0, floorOf = r => innerRadius(r) ** 2 * r.sides * Math.tan(Math.PI / r.sides);
  const lair = monsters.some(id => defs[id].roam === 'keep') && rooms.length > 2 ? rooms.slice(1).sort((a, b) => floorOf(b) - floorOf(a) || b.outer - a.outer)[0].id : -1;

  // ── everyone ──
  const actors = [...knights, ...monsters].map((id, i) => {
    const def = defs[id], side = def.cls ? 'knights' : 'monsters';
    const a = { id:i, def, side, unit:null, room:null, from:null, to:null, t:0, x:0, y:0, goal:null, wait:0, seen:new Map(), home:0, turn:0, cast:null, castAt:between(rng, 4, 14), left:0, backAt:0, fellAt:null };
    a.body = { id:i, actor:a, side, on:false, el:def.el || def.els[0], x:0, y:0, vx:0, vy:0, hp:100, max:100, level:1, phase:0, wait:0, held:false, burn:0, burnBy:null, drench:0, cold:0, frozen:0, stagger:0, silence:0, root:0, drag:0, stats:null };
    air.bodies.push(a.body); a.home = def.roam === 'keep' && lair >= 0 ? lair : side === 'knights' ? start : pick(rooms.filter(r => r.id !== start && r.id !== lair).concat(rooms.length < 3 ? rooms : [])).id;
    return a;
  });
  const here = id => scenes[id].units.filter(u => u.alive), of = (id, side) => here(id).filter(u => u.side === side);
  const fighting = id => scenes[id].hot;
  /** On its feet again, whole, somewhere in this room. */
  function wake(a, id) {
    a.unit = nursery.add(a.def, a.side, 0, 0); a.unit.actor = a; nursery.units = []; a.fellAt = null; a.goal = null; a.wait = between(rng, 0.5, 4);
    const r = innerRadius(rooms[id]) * 0.6; a.room = id; a.seen.set(id, time); scenes[id].enter(a.unit, between(rng, -r, r), between(rng, -r, r)); check(id);
  }

  // ── fights ──
  function check(id) {
    const s = scenes[id]; if (!of(id, 'knights').length || !of(id, 'monsters').length) return;
    for (const u of s.units) if (u.def.boss) { const part = u.life / u.max; s.measureBoss(); u.life = u.max * part; }
    s.over = null; s.pairAt = 0; if (s.hot) return;
    s.hot = true; for (const u of s.units) { u.actor.goal = null; end(u.actor); } say('meet', { room:id });
  }
  function fight(id) {
    const s = scenes[id]; s.step(TICK);
    for (const u of s.units) if (!u.alive && u.actor.fellAt === null) { const a = u.actor; a.fellAt = time; a.backAt = time + (a.def.boss ? 90 : between(rng, 22, 40)); say('fell', { actor:a, room:id }); }
    if (!s.over || s.time - s.overAt < AFTER) return;
    s.hot = false; s.over = null; s.waves = []; s.drops = []; s.duels = [];
    for (const u of s.units) if (u.alive) { Battle.calm(u); u.actor.wait = between(rng, 1, 4); } say('won', { room:id, side:of(id, 'knights').length ? 'knights' : 'monsters' });
  }

  // ── elements on the road ──
  const end = a => { a.cast = null; a.body.held = false; a.castAt = time + between(rng, 10, 24); };
  function elements() {
    for (const a of actors) {
      const b = a.body, u = a.unit; b.on = a.fellAt === null && !(a.room !== null && fighting(a.room)); if (!b.on) { Object.assign(b, { burn:0, drench:0, cold:0, frozen:0, stagger:0, silence:0, root:0, drag:0, vx:0, vy:0 }); continue; }
      b.x = b.x0 = a.x; b.y = b.y0 = a.y; b.hp = u.life / u.max * 100; b.stats = ELEMENTS[b.el].scale.at(b.level, b);
      const t = b.frozen > 0 ? 0 : TICK * (1 - b.drag); b.drag = 0; b.frozen = Math.max(0, b.frozen - TICK); b.cold = Math.max(0, b.cold - TICK * 0.3);
      for (const k of ['drench', 'stagger', 'silence', 'root']) b[k] = Math.max(0, b[k] - t);
      if (b.burn > 0) { b.burn = Math.max(0, b.burn - t); air.hurt(b.burnBy, b, 3 * t); }
    }
    for (const a of actors) {
      const b = a.body, code = () => ELEMENTS[b.el].code; if (!b.on) continue;
      if (!a.cast && time > a.castAt) {
        a.castAt = time + 1; if (b.silence > 0 || !air.bodies.some(o => o.on && o.side !== b.side && Math.hypot(o.x - b.x, o.y - b.y) < REACH)) continue;
        b.el = a.def.el || pick(a.def.els); b.stats = ELEMENTS[b.el].scale.at(b.level, b); a.cast = b.el; a.left = 4; b.phase = 2; b.wait = 0; say('cast', { actor:a, el:b.el });
      }
      if (!a.cast) continue; if ((a.left -= TICK) <= 0 || b.silence > 0) { end(a); continue; }
      air.caster = b; if (code().every) { if ((b.wait -= TICK) <= 0) { b.wait = code().every; code().run(b, air, TICK); } } else code().run(b, air, TICK); air.caster = null;
    }
    air.time += TICK; air.tend(TICK);
    for (const a of actors) if (a.body.on) {                             // what it did to them
      const b = a.body, u = a.unit; u.life = Math.min(u.max, b.hp / 100 * u.max); const ease = Math.hypot(b.vx, b.vy) < 0.5 ? 0 : 1 - TICK * 2.5; b.vx *= ease; b.vy *= ease;
      const x = (b.x - b.x0) + b.vx * TICK * 0.3, y = (b.y - b.y0) + b.vy * TICK * 0.3; if (!x && !y || a.room === null && (a.t < 0.03 || a.t > 0.97)) continue;
      if (a.room !== null) { const r = rooms[a.room], k = r.outer * 0.76 / r.radius; Object.assign(u, scenes[a.room].keep(u.x + x / k, u.z + y / k, 0.3, u.r)); }
      else { const way = wayBetween(rooms[a.from], rooms[a.to]), p = onWay(way, Math.max(0, a.t - 0.02)), q = onWay(way, Math.min(1, a.t + 0.02)), L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; a.t = Math.max(0.02, Math.min(0.98, a.t + (x * (q[0] - p[0]) + y * (q[1] - p[1])) / L / (L / 0.04))); }
    }
  }
  /** How freely somebody can move: 1, or less in cold, or not at all. */
  const free = a => { const b = a.body; return b.held || b.frozen > 0 || b.root > 0 || b.stagger > 0 ? 0 : 1 - b.drag; };

  // ── where to next ──
  const waysOut = id => rooms[id].doors.map(d => d.to);
  /** The first door on the shortest way to a room where this is true, at most so many doors away. */
  function toward(id, far, ok, may) {
    const seen = new Set([id]); let edge = waysOut(id).filter(may).map(to => [to, to]);
    for (let n = 0; n < far && edge.length; n++) { const hit = edge.find(([r]) => ok(r)); if (hit) return hit[1]; edge.forEach(([r]) => seen.add(r)); edge = edge.flatMap(([r, first]) => waysOut(r).filter(to => !seen.has(to) && may(to)).map(to => [to, first])); }
    return null;
  }
  const amble = a => { const r = innerRadius(rooms[a.room]) * 0.75, q = rng() * 6.283, d = Math.sqrt(rng()) * r; a.goal = { x:Math.cos(q) * d, z:Math.sin(q) * d }; };
  const sill = (r, to, far) => { const d = doorTo(r, to), p = doorAt(r, d), w = scenes[r.id].walls[d.wall]; return { x:p.x + w.nx * far, z:p.z + w.nz * far }; };   // so many metres straight in from a door
  const leave = (a, to) => { a.goal = { ...sill(rooms[a.room], to, a.unit.r + 0.4), to }; };
  const MINDS = {
    drift(a, out) { if (out.length && rng() < 0.35) leave(a, pick(out)); else amble(a); },
    chase(a, out, may) { const to = toward(a.room, 3, r => of(r, 'knights').length > 0, may); if (to !== null) leave(a, to); else MINDS.drift(a, out); },
    orbit(a, out, may) {                                                 // once round the room, then out to the next neighbour of its home, and back
      if (a.turn++ % 7 < 6) { const r = innerRadius(rooms[a.room]) * 0.6, q = a.turn * 1.05; a.goal = { x:Math.cos(q) * r, z:Math.sin(q) * r }; return; }
      const to = a.room === a.home ? out[Math.floor(a.turn / 7) % (out.length || 1)] : toward(a.room, 9, r => r === a.home, may) ?? pick(out); if (to === undefined) amble(a); else leave(a, to);
    },
    keep(a) { amble(a); },
    seek(a, out) {
      const u = a.unit, friends = of(a.room, 'knights').length; if (u.life < u.max * 0.6) { if (rng() < 0.4) amble(a); return; }
      const help = out.find(r => fighting(r) && of(r, 'knights').length > 0); if (help !== undefined) return leave(a, help);
      const risk = r => of(r, 'monsters').reduce((n, v) => n + (v.def.boss ? 3 : 1), 0), calm = out.filter(r => risk(r) <= friends || rng() < 0.06);
      const to = calm.sort((p, q) => (a.seen.get(p) ?? -1) - (a.seen.get(q) ?? -1) || p - q)[0]; if (to === undefined) amble(a); else leave(a, to);
    }
  };
  function think(a) {
    const may = r => (r !== lair || a.side === 'knights' || a.def.roam === 'keep') && here(r).length < FULL;
    MINDS[a.side === 'knights' ? 'seek' : a.def.roam || 'drift'](a, waysOut(a.room).filter(may), may);
  }

  // ── walking ──
  function inRoom(a) {
    const u = a.unit, go = free(a); u.moving = u.vx = u.vz = u.fwd = u.lat = 0; u.life = Math.min(u.max, u.life + u.max * 0.018 * TICK);
    if (!a.goal) { if ((a.wait -= TICK * go) <= 0) { a.wait = between(rng, 1, 5) * (a.def.roam === 'orbit' ? 0.1 : 1); think(a); } return; }
    if (a.goal.to !== undefined) { const to = a.goal.to; leave(a, to); }  // the door may have moved
    const x = a.goal.x - u.x, z = a.goal.z - u.z, d = Math.hypot(x, z), v = pace(u.stats) * go, q = Math.atan2(z, x);
    if (d < 0.3) { const to = a.goal.to; a.goal = null; if (to !== undefined) { scenes[a.room].depart(u); a.from = a.room; a.to = to; a.t = 0; a.room = null; } return; }
    u.dir += Math.atan2(Math.sin(q - u.dir), Math.cos(q - u.dir)) * Math.min(1, TICK * 7); if (!v) return;
    u.vx = x / d * v; u.vz = z / d * v; u.moving = 0.8; u.fwd = 1; u.x += u.vx * TICK; u.z += u.vz * TICK;
  }
  function onRoad(a) {
    const A = rooms[a.from], B = rooms[a.to], way = wayBetween(A, B), long = Math.hypot(way[3][0] - way[0][0], way[3][1] - way[0][1]) + 6, u = a.unit;
    if (a.side === 'knights' && !a.turned) for (const o of actors) if (o.side === 'monsters' && o.room === null && o.fellAt === null && o.from === a.to && o.to === a.from && a.t + o.t > 0.6 && a.t + o.t < 1) { [a.from, a.to, a.t, a.turned] = [a.to, a.from, 1 - a.t, true]; return; }   // no room to swing here: back to where there is
    a.t += pace(u.stats) * 5 * free(a) * TICK / long; if (a.t < 1) return;
    const p = sill(B, A.id, u.r + 0.4), s = scenes[B.id];
    a.room = B.id; a.turned = false; a.seen.set(B.id, time); a.goal = null; a.wait = between(rng, 0.3, 1.5); s.enter(u, p.x, p.z); u.dir = Math.atan2(-p.z, -p.x);
    if (s.hot) { end(a); say('join', { actor:a, room:B.id }); } check(B.id); if (!s.hot) a.goal = { x:p.x * 0.45, z:p.z * 0.45 };
  }

  function tick() {
    time += TICK; drift.step(TICK); for (const e of drift.events.splice(0)) say('doors', { room:e.room });
    elements();
    scenes.forEach((s, id) => {
      if (s.hot) return fight(id);
      if (!s.units.length && !s.marks.length) return; s.time += TICK; for (const m of s.marks) { m.t += TICK * LINGER; m.hot = 0; } s.marks = s.marks.filter(m => m.t < m.life);
      const L = s.units.filter(u => u.alive); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const p = L[i], q = L[j], x = q.x - p.x, z = q.z - p.z, d = Math.hypot(x, z) || 0.01, k = Math.min(TICK * 2, p.r + q.r + 0.5 - d) / d / 2; if (k > 0) { p.x -= x * k; p.z -= z * k; q.x += x * k; q.z += z * k; } }
      for (const u of L) Object.assign(u, s.keep(u.x, u.z, 0.3, u.r));
    });
    for (const a of actors) {
      if (a.fellAt !== null) {
        if (a.room !== null && time - a.fellAt > LIES) { scenes[a.room].depart(a.unit); a.room = null; }
        if (a.room === null && time > a.backAt) { const foe = a.side === 'knights' ? 'monsters' : 'knights', calm = rooms.filter(r => !of(r.id, foe).length && here(r.id).length < FULL && r.id !== lair), id = a.def.roam === 'keep' ? a.home : a.side === 'knights' ? (calm[0] || rooms[start]).id : (pick(calm) || rooms[a.home]).id; wake(a, id); say('back', { actor:a, room:id }); }
      } else if (a.room === null) onRoad(a); else if (!scenes[a.room].hot) inRoom(a);
      const p = a.room !== null ? onMap(rooms[a.room], a.unit.x, a.unit.z) : a.fellAt === null ? (([x, y]) => ({ x, y }))(onWay(wayBetween(rooms[a.from], rooms[a.to]), a.t)) : a; a.x = p.x; a.y = p.y;
    }
  }

  for (const a of actors) wake(a, a.home);
  for (const a of actors) Object.assign(a, onMap(rooms[a.room], a.unit.x, a.unit.z));
  return {
    field, actors, scenes, air, events, drift, lair, fighting, get time() { return time; },
    /** Move on by dt seconds. */
    step(dt) { for (owed += dt; owed >= TICK - 1e-9; owed -= TICK) tick(); }
  };
}
