import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrift } from '../core/drift.js';
import { RIM, buildField, reachable } from '../core/dungeon.js';
import { doorTo, onWay, wayBetween } from '../core/room.js';

const gap = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
test('ten minutes on 20 seeds: nothing leaves the dungeon, and every room can still be reached', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const field = buildField(seed), { rooms, corridors, W, H } = field, drift = createDrift(field), ways = corridors.filter(c => !c.through), was = rooms.map(r => [r.x, r.y]), long = ways.map(c => gap(rooms[c.from], rooms[c.to]));
    for (let t = 1; t <= 1200; t++) {
      drift.step(0.5);
      for (const r of rooms) {
        const fine = (ok, what) => { if (!ok) assert.fail(`seed ${seed} at ${t / 2} s: ${r.name} ${what}`); }; fine(r.x >= r.outer - RIM - 1e-6 && r.x <= W + RIM - r.outer + 1e-6 && r.y >= r.outer - RIM - 1e-6 && r.y <= H + RIM - r.outer + 1e-6, 'left');
        for (const d of r.doors) fine(doorTo(rooms[d.to], r.id), 'has a door that does not lead back');
        for (const o of rooms) if (o.id > r.id) fine(gap(r, o) > r.outer + o.outer, 'runs into ' + o.name);
      }
      ways.forEach((c, i) => assert(gap(rooms[c.from], rooms[c.to]) < long[i] + 90, `seed ${seed}: a corridor is stretched too far`));
      if (t % 20 === 0) assert.equal(reachable(rooms.length, rooms.flatMap(r => r.doors.map(d => ({ from:r.id, to:d.to })))).size, rooms.length, `seed ${seed} at ${t / 2} s: a room is cut off`);
    }
    assert(Math.abs(drift.time - 600) < 0.1); assert(rooms.some((r, i) => Math.hypot(r.x - was[i][0], r.y - was[i][1]) > 10), `seed ${seed}: rooms really move`);
  }
});
test('the same seed and time give the same dungeon, however the time is cut up', () => {
  const at = steps => { const f = buildField(43), d = createDrift(f); for (const s of steps) d.step(s); return f.rooms.map(r => [r.x, r.y, r.doors]); };
  assert.deepEqual(at([60]), at(Array(3600).fill(1 / 60))); assert.deepEqual(at([60]), at(Array(600).fill(0.1)));
});
test('a corridor starts at one door and ends at the other', () => {
  const f = buildField(7), c = f.corridors.find(c => !c.through), a = f.rooms[c.from], b = f.rooms[c.to], w = wayBetween(a, b); assert.deepEqual(onWay(w, 0), w[0]); assert.deepEqual(onWay(w, 1), w[3]);
  assert(Math.abs(Math.hypot(w[0][0] - a.x, w[0][1] - a.y) - a.outer) < a.outer);
});
