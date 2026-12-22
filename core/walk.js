/* You, walking through the dungeon. No drawing.
 *
 *   const you = createWalk(dungeon, id);
 *   you.step(dt, { ahead:1, side:0, turn:0 }, scenes[you.room].units);    // each from -1 to 1; the bodies in the room are walked around
 *   you.turn(dx, dy);  you.enter(id);                                       // look around; stand in another room at once
 *   you.x, z, look, tilt    where you stand in the room and which way you face: ahead is (-sin look, -cos look)
 *   you.dark                0 to 1, how dark it is while you go through a door
 *   you.been                the rooms you have been in
 *   you.events.splice(0)    { type:'enter', room, from }
 *
 * Nobody sees you, and walking itself changes nothing. A dungeon that grows is told where you are by life.visit (life.js). A door leads to the room its record says, a stair only while it is open.
 */
import { doorAt, doorTo, fromWall, keepIn, wallsOf } from './room.js';

export const PACE = 2.6;                                  // metres a second
const TURN = 1.9, AIR = 0.6, WELL = 1.6, PASS = 0.7,      // radians a second, metres kept from a wall and from the middle of a stair, seconds through a door
  STEP = 1 / 30, ARMS = 0.8;                              // the longest step at once, metres kept from a body

export function createWalk(dungeon, id = 0) {
  const { rooms } = dungeon;
  const you = { room:id, x:0, z:0, look:0, tilt:0.04, dark:0, going:null, moving:false, been:new Set(), events:[], enter, turn, step };
  const here = () => rooms[you.room], face = (x, z) => { you.look = Math.atan2(-x, -z); you.tilt = 0.04; };
  const away = (x, z, d) => { const dx = you.x - x, dz = you.z - z, far = Math.hypot(dx, dz); if (far < d) { you.x = x + (far ? dx / far : 0) * d; you.z = z + (far ? dz / far : 1) * d; } };
  const inside = () => Object.assign(you, keepIn(here(), wallsOf(here()), you.x, you.z, AIR));

  /** Stand in a room: by the door or stair that leads back to from, or near one wall facing across. */
  function enter(to, from = null) {
    you.room = to; you.been.add(to); you.events.push({ type:'enter', room:to, from }); const r = here(), s = r.stair, door = doorTo(r, from);
    if (from !== null && s?.to === from) { const d = Math.hypot(s.x, s.z), nx = d > 0.1 ? -s.x / d : 0, nz = d > 0.1 ? -s.z / d : 1; you.x = s.x + nx * (WELL + 0.1); you.z = s.z + nz * (WELL + 0.1); face(nx, nz); }
    else if (door) { const w = wallsOf(r)[door.wall], p = doorAt(r, door); you.x = p.x + w.nx; you.z = p.z + w.nz; face(w.nx, w.nz); }
    else { you.x = 0; you.z = r.radius * 0.75; face(0, -1); }
    if (s) away(s.x, s.z, WELL); inside();
  }
  function turn(dx, dy) { you.look += dx; you.tilt = Math.max(-1.2, Math.min(1.2, you.tilt + dy)); }

  /** Where a step to (x, z) in the direction (ux, uz) leads out of the room, or null. */
  function wayOut(x, z, ux, uz) {
    const r = here(), walls = wallsOf(r), s = r.stair;
    const far = s ? Math.hypot(s.x - x, s.z - z) : 0; if (s?.open && far < WELL && ux * (s.x - x) + uz * (s.z - z) > far * 0.8) return s.to;   // walking at it, not past it
    const d = r.doors.find(d => { const w = walls[d.wall]; return fromWall(w, x, z) <= AIR + 0.02 && Math.abs((x - w.a.x) * w.ex + (z - w.a.z) * w.ez - d.at) < d.width / 2 && -(ux * w.nx + uz * w.nz) > 0.5; });
    return d ? d.to : null;
  }
  function one(dt, { ahead = 0, side = 0, turn:round = 0 }, bodies) {
    if (you.going) {
      const g = you.going, before = g.t; g.t += dt / PASS; if (before < 0.5 && g.t >= 0.5) enter(g.to, you.room);
      if (g.t >= 1) you.going = null; you.dark = you.going ? Math.min(1, 2.4 * (1 - Math.abs(2 * g.t - 1))) : 0; if (g.t < 0.5) return;
    }
    you.look += round * TURN * dt; const n = Math.hypot(ahead, side); you.moving = n > 0;
    if (n) {
      const v = PACE * dt / Math.max(1, n), sin = Math.sin(you.look), cos = Math.cos(you.look), dx = (-sin * ahead + cos * side) * v, dz = (-cos * ahead - sin * side) * v, L = Math.hypot(dx, dz);
      you.x += dx; you.z += dz; const to = you.going ? null : wayOut(you.x, you.z, dx / L, dz / L); if (to !== null) you.going = { to, t:0 };
    }
    for (const u of bodies) if (u.alive) away(u.x, u.z, u.r + ARMS);
    if (here().stair) away(here().stair.x, here().stair.z, WELL); inside();
  }
  function step(dt, input = {}, bodies = []) { const n = Math.max(1, Math.ceil(dt / STEP - 1e-9)), was = you.room; for (let i = 0; i < n; i++) one(dt / n, input, you.room === was ? bodies : []); }

  enter(id); you.events.length = 0; return you;
}
