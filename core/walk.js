/* You, walking through the dungeon. No drawing.
 *
 *   const you = createWalk(dungeon, id);                                    // createWalk(dungeon, id, { dark:true }): no passages, but a moment of dark at every door
 *   you.step(dt, { ahead:1, side:0, turn:0 }, scenes[you.room].units);    // each from -1 to 1; the bodies in the room are walked around
 *   you.turn(dx, dy);  you.enter(id);                                       // look around; stand in another room at once. waypoints.js does that for rooms that are cleared
 *   you.room                the room you are in, or the last one while you are in a passage
 *   you.passage             the passage you are in (passages.js), or null. you.s, off, side: how many metres along it and across, and which way round a ring, as in spotAt
 *   you.x, y, z, look, tilt    where you stand and which way you face: ahead is (-sin look, -cos look). In a passage it is in the measure of the passage
 *   you.seat(passage, id)   how a room at either end of it stands to a passage: seatOf in passages.js
 *   you.toward              the room you are in, or the one at the end of the passage that you face
 *   you.seen                the room that shows from where you stand. In a passage that is the one you face, but near a door the room behind it, until that door is out of sight
 *   you.near                the passages that exist now, two at most: the one you are in, or those behind the doors that are nearest and before you
 *   you.dark                0 to 1, how dark it is while you go through a stair, or through a door that has no passage
 *   you.been                the rooms you have been in
 *   you.events.splice(0)    { type:'enter', room, from }, { type:'passage', to } on the way out of a room, and { type:'back', room } if you turned round and are in it again.
 *                           { type:'trap', room, kind, n } when you step into trap n of a room (traps.js), which life.trip(room, n) then sets off, and { type:'trap', room:null, to, kind, n } for one in a passage. That goes off by itself, also when you only brush past it
 *   you.trapsOf(passage)    how the traps of a passage stand, as trapsOn does for a room
 *
 * Nobody sees you, no trap hurts you, and walking itself changes nothing. A dungeon that grows is told where you are by life.visit (life.js). A door leads to the room its record says, a stair only while it is open.
 * In a dungeon after a plan you walk the passage behind a door, and may turn round in it. In any other a door leads straight to the next room.
 */
import { DOOR, corridorOf, keepPassage, passageOf, seatOf } from './passages.js';
import { doorAt, doorTo, fromWall, keepIn, wallsOf } from './room.js';
import { inTrap, pass, setOff, trapStates } from './traps.js';

export const PACE = 2.6;                                  // metres a second
const TURN = 1.9, AIR = 0.6, BRUSH = 0.35, WELL = 1.6, PASS = 0.7,      // radians a second, metres kept from a wall, from which a trap in a passage goes off, and kept from the middle of a stair, seconds through a door
  STEP = 1 / 30, ARMS = 0.8,                              // the longest step at once, metres kept from a body
  SILL = 0.02, SLIDE = 2, EXIST = 2,                      // how much nearer than AIR a door takes you, metres a second towards its middle, passages at once
  CLOSE = 1.5, CLEAR = [0.72, 0.84];                      // metres within which a door may be seen beside you, and how straight away from it you look when it is not: for it to come back, and for it to go

export function createWalk(dungeon, id = 0, { dark = false } = {}) {
  const { rooms } = dungeon, onFoot = !!dungeon.plan && !dark, made = new Map(), snares = new WeakMap(); let trod = [];      // made: the doors that a passage was made for. trod: the traps you stand in
  const you = { room:id, passage:null, s:0, off:0, side:0, toward:id, seen:id, near:[], rooms, seat:(p, id) => seatOf(rooms, p, id), x:0, y:0, z:0, look:0, tilt:0.04, dark:0, going:null, moving:false, been:new Set(), events:[], enter, turn, step, trapsOf:p => { if (!snares.has(p)) snares.set(p, trapStates(p.traps)); return snares.get(p); } };
  const here = () => rooms[you.room], face = (x, z) => { you.look = Math.atan2(-x, -z); you.tilt = 0.04; };
  const away = (x, z, d) => { const dx = you.x - x, dz = you.z - z, far = Math.hypot(dx, dz); if (far < d) { you.x = x + (far ? dx / far : 0) * d; you.z = z + (far ? dz / far : 1) * d; } };
  const inside = () => Object.assign(you, keepIn(here(), wallsOf(here()), you.x, you.z, AIR));

  /** Stand in a room: by the door or stair that leads back to from, or near one wall facing across. */
  function enter(to, from = null) {
    you.passage = null; you.y = 0; you.toward = you.seen = you.room = to; you.been.add(to); you.events.push({ type:'enter', room:to, from }); const r = here(), s = r.stair, door = doorTo(r, from);
    if (from !== null && s?.to === from) { const d = Math.hypot(s.x, s.z), nx = d > 0.1 ? -s.x / d : 0, nz = d > 0.1 ? -s.z / d : 1; you.x = s.x + nx * (WELL + 0.1); you.z = s.z + nz * (WELL + 0.1); face(nx, nz); }
    else if (door) { const w = wallsOf(r)[door.wall], p = doorAt(r, door); you.x = p.x + w.nx; you.z = p.z + w.nz; face(w.nx, w.nz); }
    else { you.x = 0; you.z = r.radius * 0.75; face(0, -1); }
    if (s) away(s.x, s.z, WELL); inside(); look();
  }
  function turn(dx, dy) { you.look += dx; you.tilt = Math.max(-1.2, Math.min(1.2, you.tilt + dy)); }

  // ── passages ──
  /** Which passages exist: two doors of this room at most, the nearest, and rather one before you than one behind. One that is there stays until another is clearly nearer. */
  function look() {
    if (!onFoot) return; const p = you.passage; if (p) { if (you.near.length !== 1 || you.near[0] !== p) you.near = [p]; return; }
    const r = here(), old = q => { const m = made.get(q); return (q.a === r.id || q.b === r.id) && m && m[0] === rooms[q.a].doors && m[1] === rooms[q.b].doors; }, had = to => you.near.find(q => (q.a === to || q.b === to) && old(q));
    const rank = r.doors.map(d => { const o = doorAt(r, d), dx = o.x - you.x, dz = o.z - you.z, far = Math.hypot(dx, dz); return { to:d.to, had:had(d.to), n:far - 3 * (-Math.sin(you.look) * dx - Math.cos(you.look) * dz) / (far || 1) - (had(d.to) ? 1.5 : 0) }; }).sort((a, b) => a.n - b.n).slice(0, EXIST);
    if (rank.length === you.near.length && rank.every(q => q.had)) return;
    you.near = rank.map(q => { if (q.had) return q.had; const c = corridorOf(dungeon, r.id, q.to), n = c && passageOf(dungeon, c); if (n) made.set(n, [rooms[n.a].doors, rooms[n.b].doors]); return n; }).filter(Boolean); for (const q of made.keys()) if (!you.near.includes(q)) made.delete(q);
  }
  /** Out of the room and into the passage behind a door. Nothing jumps: the same spot, in another measure. */
  function goOut(to) {
    look(); let p = you.near.find(q => q.a === to || q.b === to); if (!p) { const c = corridorOf(dungeon, you.room, to); p = c && passageOf(dungeon, c); if (!p) return false; made.set(p, [rooms[p.a].doors, rooms[p.b].doors]); }
    Object.assign(you, seatOf(rooms, p, you.room).out(you.x, you.z, you.look)); you.passage = p; you.toward = to; keepOn(); look(); you.events.push({ type:'passage', to }); return true;
  }
  function comeIn(id) {
    const from = you.room; Object.assign(you, seatOf(rooms, you.passage, id).in(you.x, you.z, you.look)); you.passage = null; you.y = 0; you.toward = you.seen = you.room = id;
    if (id === from) you.events.push({ type:'back', room:id }); else { you.been.add(id); you.events.push({ type:'enter', room:id, from }); }
  }
  /** Between the walls of the passage, or out at an end of it. */
  function keepOn() {
    const p = you.passage, { x, z, at } = keepPassage(p, you.x, you.z, AIR + 0.1); you.x = x; you.z = z; you.s = at.s; you.off = at.off; you.side = at.way; you.y = at.y;
    const way = (-Math.sin(you.look) * at.ux - Math.cos(you.look) * at.uz); if (Math.abs(way) > 0.2) you.toward = way > 0 ? p.b : p.a;
    const a = at.s < CLOSE, b = p.long - at.s < CLOSE; you.seen = a && (at.s < 0 || way < CLEAR[+(you.seen === p.a)]) ? p.a : b && (at.s > p.long || way > -CLEAR[+(you.seen === p.b)]) ? p.b : you.toward;
    if (at.s < -AIR - SILL) comeIn(p.a); else if (at.s > p.long + AIR + SILL) comeIn(p.b);
  }

  /** Where a step to (x, z) in the direction (ux, uz) leads out of the room, or null. */
  function wayOut(x, z, ux, uz) {
    const r = here(), walls = wallsOf(r), s = r.stair;
    const far = s ? Math.hypot(s.x - x, s.z - z) : 0; if (s?.open && far < WELL && ux * (s.x - x) + uz * (s.z - z) > far * 0.8) return s.to;   // walking at it, not past it
    const d = r.doors.find(d => { const w = walls[d.wall]; return fromWall(w, x, z) <= AIR + SILL && Math.abs((x - w.a.x) * w.ex + (z - w.a.z) * w.ez - d.at) < d.width / 2 && -(ux * w.nx + uz * w.nz) > 0.5; });
    return d ? d.to : null;
  }
  /** Through a door on foot: first to where one fits through it. */
  function through(to, dt) {
    const r = here(), d = doorTo(r, to), w = d && wallsOf(r)[d.wall]; if (!onFoot || !w || r.stair?.to === to) return false;
    const off = (you.x - w.a.x) * w.ex + (you.z - w.a.z) * w.ez - d.at, over = Math.abs(off) - DOOR; if (over > 0) { const k = Math.min(over + 1e-3, SLIDE * dt) * -Math.sign(off); you.x += w.ex * k; you.z += w.ez * k; return true; } return goOut(to);
  }
  function one(dt, { ahead = 0, side = 0, turn:round = 0 }, bodies) {
    if (you.going) {
      const g = you.going, before = g.t; g.t += dt / PASS; if (before < 0.5 && g.t >= 0.5) enter(g.to, you.room);
      if (g.t >= 1) you.going = null; you.dark = you.going ? Math.min(1, 2.4 * (1 - Math.abs(2 * g.t - 1))) : 0; if (g.t < 0.5) return;
    }
    you.look += round * TURN * dt; const n = Math.hypot(ahead, side); you.moving = n > 0;
    if (n) {
      const v = PACE * dt / Math.max(1, n), sin = Math.sin(you.look), cos = Math.cos(you.look), dx = (-sin * ahead + cos * side) * v, dz = (-cos * ahead - sin * side) * v, L = Math.hypot(dx, dz);
      you.x += dx; you.z += dz; if (you.passage) return keepOn(); const to = you.going ? null : wayOut(you.x, you.z, dx / L, dz / L); if (to !== null && !through(to, dt)) you.going = { to, t:0 };
    }
    if (you.passage) return keepOn();
    for (const u of bodies) if (u.alive) away(u.x, u.z, u.r + ARMS);
    if (here().stair) away(here().stair.x, here().stair.z, WELL); inside();
  }
  /** Traps you have stepped into, and those in passages, which nobody else moves on. */
  function tread(dt) {
    for (const q of you.near) if (q.traps.length) for (const s of you.trapsOf(q)) pass(s, dt);
    const p = you.passage, L = (p ? p.traps : here().traps) || [], now = L.filter(t => inTrap(t, you.x, you.z)); if (p) L.forEach((t, n) => { if (inTrap(t, you.x, you.z, BRUSH)) setOff(you.trapsOf(p)[n]); });      // in a passage it goes off when you brush past
    for (const t of now) if (!trod.includes(t)) you.events.push({ type:'trap', room:p ? null : you.room, ...(p ? { to:you.toward } : {}), kind:t.kind, ...(t.says ? { says:t.says } : {}), n:L.indexOf(t) }); trod = now;
  }
  function step(dt, input = {}, bodies = []) { const n = Math.max(1, Math.ceil(dt / STEP - 1e-9)), was = you.room; for (let i = 0; i < n; i++) one(dt / n, input, you.room === was ? bodies : []); look(); tread(dt); }

  enter(id); you.events.length = 0; return you;
}
