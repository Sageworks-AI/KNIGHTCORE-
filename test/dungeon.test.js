import test from 'node:test';
import assert from 'node:assert/strict';
import { buildField } from '../core/dungeon.js';
import { GROUNDS, LIGHTS, PRESETS, WALLS, lookFor } from '../core/looks.js';
import { mkRng } from '../core/rng.js';

test('200 maps: every room is on the page, and every corridor joins two different rooms', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { rooms, corridors, W, H } = buildField(seed); assert(rooms.length > 0, `seed ${seed} has rooms`);
    for (const n of rooms) assert(n.x >= 0 && n.x <= W && n.y >= 0 && n.y <= H && n.sides >= 3 && n.sides <= 8, `seed ${seed} ${n.name}`);
    for (const e of corridors) assert(rooms[e.from] && rooms[e.to] && e.from !== e.to, `seed ${seed}`);
  }
});
test('the same seed gives the same map and the same looks', () => {
  assert.deepEqual(buildField(99), buildField(99)); assert.deepEqual(lookFor(43, 5), lookFor(43, 5));
});
test('every preset names a light, a wall and a ground that exist', () => {
  assert.equal(PRESETS.length, 12); for (const { name, look } of PRESETS) assert(LIGHTS[look.light] && WALLS[look.walls] && GROUNDS[look.ground], name);
});
test('walls and grounds build the same blocks from the same seed', () => {
  for (const [name, m] of [...Object.entries(WALLS), ...Object.entries(GROUNDS)]) if (!m.flat) {
    const a = m.build(mkRng(3), 6, 3); assert(a.length > 0, name); assert.deepEqual(a, m.build(mkRng(3), 6, 3), name);
    for (const p of a) assert(isFinite(p.x + p.y + p.z + p.w + p.h + p.d), name);
  }
});
