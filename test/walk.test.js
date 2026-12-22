// Walking through the dungeon: every door and stair can be used on foot, so the whole of it can be crossed without the map.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDungeon, createLayers } from '../core/layers.js';
import { createLife } from '../core/life.js';
import { doorAt, doorTo, fromWall, wallsOf } from '../core/room.js';
import { createWalk } from '../core/walk.js';

const DT = 1 / 20, clip = v => Math.max(-1, Math.min(1, v));
/** Hold the keys as someone would who wants to be at (x, z). */
function toward(you, x, z) { const want = Math.atan2(-(x - you.x), -(z - you.z)), off = Math.atan2(Math.sin(want - you.look), Math.cos(want - you.look)); return { turn:clip(off * 8), ahead:Math.abs(off) < 0.25 ? 1 : 0 }; }
/** How far every spot of a room is from a door, on foot, round the stair. */
const G = 0.15, maps = new WeakMap(), key = (i, j) => i * 1000 + j;
function mapTo(r, door) {
  if (maps.has(door)) return maps.get(door); const walls = wallsOf(r), p = doorAt(r, door), w = walls[door.wall], s = r.stair, free = (i, j) => walls.every(q => fromWall(q, i * G, j * G) > 0.61) && !(s && Math.hypot(s.x - i * G, s.z - j * G) < 1.62);
  const far = new Map(), q = []; for (let i = -75; i <= 75; i++) for (let j = -75; j <= 75; j++) if (free(i, j) && fromWall(w, i * G, j * G) < 0.85 && Math.abs((i * G - p.x) * w.ex + (j * G - p.z) * w.ez) < 0.6) { far.set(key(i, j), 0); q.push([i, j]); }
  for (const [i, j] of q) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!far.has(key(i + a, j + b)) && free(i + a, j + b)) { far.set(key(i + a, j + b), far.get(key(i, j)) + 1); q.push([i + a, j + b]); }
  maps.set(door, far); return far;
}
function next(you, r, door) {
  const p = doorAt(r, door), w = wallsOf(r)[door.wall], far = mapTo(r, door), I = Math.round(you.x / G), J = Math.round(you.z / G); if (Math.abs((you.x - p.x) * w.ex + (you.z - p.z) * w.ez) < 0.6 && fromWall(w, you.x, you.z) < 1.4) return p;
  let best = null, n = Infinity; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const f = far.get(key(I + i, J + j)), c = f === undefined ? Infinity : f + Math.hypot(i, j) * 0.8; if (c < n) { n = c; best = { x:(I + i) * G, z:(J + j) * G }; } } assert.ok(best, `room ${r.id}: no way on foot to a door`); return best;
}
/** Go on foot to the next room. Returns the seconds it took. */
function go(you, d, to, tick, bodies = () => []) {
  for (let t = 0; t < 700; t += DT) {
    if (you.room === to && !you.going) return t;
    const r = d.rooms[you.room], s = r.stair, up = s?.to === to, door = doorTo(r, to), p = up ? s : door && next(you, r, door);
    you.step(DT, you.room === to || !p ? {} : toward(you, p.x, p.z), bodies()); tick(DT);
    for (const w of wallsOf(d.rooms[you.room])) assert.ok(fromWall(w, you.x, you.z) > 0.3, 'never in a wall');
  }
  assert.fail(`seed ${d.seed}: stuck in room ${you.room} at ${you.x.toFixed(1)}, ${you.z.toFixed(1)} on the way to ${to}`);
}
const ways = (d, i) => [...d.rooms[i].doors.map(x => x.to), ...(d.rooms[i].stair ? [d.rooms[i].stair.to] : [])];
/** The rooms on the shortest way to the nearest one that will do. */
function route(d, from, will) { const back = new Map([[from, null]]), q = [from]; for (const i of q) { if (i !== from && will(i)) { const out = []; for (let k = i; k !== from; k = back.get(k)) out.unshift(k); return out; } for (const n of ways(d, i)) if (!back.has(n)) { back.set(n, i); q.push(n); } } return null; }

for (const seed of [43, 5]) test(`dungeon ${seed}: walk into every room of every floor, while it moves`, () => {
  const d = buildDungeon(seed), l = createLayers(d), you = createWalk(d, 0); d.chaos = seed === 5 ? 1 : 0;
  for (let way; (way = route(d, you.room, i => !you.been.has(i)));) go(you, d, way[0], dt => l.step(dt));
  assert.equal(you.been.size, d.rooms.length);
});
test('cross the dungeon from the first room to Ashmaw, among those who live there', () => {
  const d = buildDungeon(43), life = createLife(d), you = createWalk(d, 0); let near = 9;
  while (you.room !== life.lair) go(you, d, route(d, you.room, i => i === life.lair)[0], dt => { life.step(dt); life.events.length = 0; for (const s of life.scenes) s.events.length = 0; }, () => { const u = life.scenes[you.room].units; for (const q of u) if (q.alive) near = Math.min(near, Math.hypot(q.x - you.x, q.z - you.z) - q.r); return u; });
  assert.equal(d.rooms[you.room].floor, 2); assert.ok(near > 0.1, `never inside somebody (${near})`);
});
test('every door of 6 dungeons can be walked through, and you come out of the one that leads back', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const d = buildDungeon(seed);
    for (const r of d.rooms) for (const door of r.doors) {
      const you = createWalk(d, r.id); go(you, d, door.to, () => {}); const back = d.rooms[door.to], q = doorAt(back, doorTo(back, r.id)), w = wallsOf(back)[doorTo(back, r.id).wall];
      assert.ok(Math.hypot(q.x - you.x, q.z - you.z) < 2.2, `seed ${seed}: out of the door from ${r.id} to ${door.to}`); assert.ok(-Math.sin(you.look) * w.nx - Math.cos(you.look) * w.nz > 0.99, 'facing into the room');
    }
  }
});
test('a shut stair holds you back, an open one takes you, and you do not fall straight back', () => {
  const d = buildDungeon(43), s = d.stairs[0], r = d.rooms[s.a], you = createWalk(d, s.a), press = () => you.step(DT, toward(you, r.stair.x, r.stair.z));
  r.stair.open = false; for (let i = 0; i < 200; i++) press(); assert.equal(you.room, s.a); assert.equal(you.going, null);
  r.stair.open = d.rooms[s.b].stair.open = true; for (let i = 0; i < 40 && you.room === s.a; i++) press(); assert.equal(you.room, s.b); you.step(2, {}); assert.equal(you.room, s.b); assert.equal(you.dark, 0); assert.deepEqual(you.events.splice(0), [{ type:'enter', room:s.b, from:s.a }]);
});
test('walking changes nothing in the dungeon, and the same keys lead to the same place', () => {
  const run = () => { const d = buildDungeon(7), was = JSON.stringify(d.rooms), you = createWalk(d, 3); for (let i = 0; i < 900; i++) you.step(DT, { ahead:1, side:i % 50 < 10 ? 1 : 0, turn:Math.sin(i / 30) }); assert.equal(JSON.stringify(d.rooms), was); return JSON.stringify([you.room, you.x, you.z, you.look, [...you.been]]); }; assert.equal(run(), run());
});
