import test from 'node:test';
import assert from 'node:assert/strict';
import { battle } from '../core/battle.js';
import { buildField, reachable } from '../core/dungeon.js';
import { KNIGHTS, MONSTERS } from '../core/roster.js';
import { cornersOf, doorTo, fromWall, innerRadius, keepIn, makePassage, makeRoom, stretches, wallsOf } from '../core/room.js';

test('1,000 dungeons: every room can be reached through its doors, and every door leads back', () => {
  let joined = 0;
  for (let seed = 1; seed <= 1000; seed++) {
    const { rooms, corridors } = buildField(seed); if (corridors.some(c => c.joined)) joined++;
    const links = rooms.flatMap(r => r.doors.map(d => ({ from:r.id, to:d.to })));
    assert.equal(reachable(rooms.length, corridors).size, rooms.length, `seed ${seed}: corridors`);
    assert.equal(reachable(rooms.length, links).size, rooms.length, `seed ${seed}: doors`);
    for (const r of rooms) for (const d of r.doors) assert(doorTo(rooms[d.to], r.id), `seed ${seed}: ${r.name} to ${rooms[d.to].name}`);
  }
  assert.equal(joined, 12, 'the seeds that used to have a room nobody could reach');
});
test('doors are on their walls, one to each neighbour, and none overlap', () => {
  for (let seed = 1; seed <= 1000; seed++) for (const r of buildField(seed).rooms) {
    const W = wallsOf(r), name = `seed ${seed} ${r.name}`; assert.equal(new Set(r.doors.map(d => d.to)).size, r.doors.length, name);
    W.forEach((w, i) => { const on = r.doors.filter(d => d.wall === i).sort((a, b) => a.at - b.at);
      on.forEach((d, k) => { assert(d.at - d.width / 2 >= 0 && d.at + d.width / 2 <= w.L && d.height < r.height, name); if (k) assert(d.at - on[k - 1].at > d.width, name + ' overlap'); });
      assert(Math.abs(stretches(r, w, i).reduce((n, [a, b]) => n + b - a, 0) + on.reduce((n, d) => n + d.width, 0) - w.L) < 1e-6, name); });
  }
});
test('walls face in, and keepIn keeps a body clear of every one of them', () => {
  for (const room of [makePassage(), ...[3, 4, 5, 6, 7, 8].map(sides => makeRoom({ sides }))]) {
    const W = wallsOf(room); for (const w of W) assert(fromWall(w, 0, 0) > 0);
    for (const v of cornersOf(room)) assert(W.every(w => fromWall(w, v.x, v.z) > -1e-9));
    for (let a = 0; a < 6.3; a += 0.1) { const p = keepIn(room, W, Math.cos(a) * 40, Math.sin(a) * 40, 0.3, 0.4); for (const w of W) assert(fromWall(w, p.x, p.z) > Math.min(0.7, innerRadius(room) * 0.95) - 0.03, room.sides + ' sides'); }
  }
});
const pick = ids => ids.map(d => d.id);
for (const sides of [3, 4, 5, 6, 7, 8]) test(`a fight runs to its end in a room with ${sides} sides, and nobody leaves it`, () => {
  const kn = pick(KNIGHTS).slice(0, 3), mo = pick(MONSTERS).slice(0, 3); let marks = 0, ended = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const room = makeRoom({ sides }), b = battle({ knights:kn, monsters:mo, seed, room });
    for (let t = 0; t < 180 && !b.over; t += 1 / 30) {
      b.step(1 / 30); marks += b.marks.filter(m => m.wall).length;
      for (const u of b.units) if (u.alive) assert(isFinite(u.x + u.z) && b.walls.every(w => fromWall(w, u.x, u.z) > 0.1), `seed ${seed} ${u.def.name} at ${b.time.toFixed(2)}`);
    }
    if (b.over) ended++;
  }
  assert.equal(ended, 4); assert(marks > 0, 'fights mark these walls too');
});
test('the same fight in the same room goes the same way', () => {
  const go = () => { const b = battle({ knights:pick(KNIGHTS).slice(0, 2), monsters:pick(MONSTERS).slice(0, 2), seed:9, room:buildField(43).rooms[2] }); for (let i = 0; i < 600; i++) b.step(1 / 30); return b.units.map(u => [u.x, u.z, u.life]); };
  assert.deepEqual(go(), go());
});
