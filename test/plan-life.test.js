// Life on ten floors: every monster keeps to its own, packs and sets keep together, and knights find the way down.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FLOORS } from '../core/floors.js';
import { buildDungeon } from '../core/layers.js';
import { createLife } from '../core/life.js';

for (const [seed, chaos, mins] of [[43, 0, 8], [5, 0, 8], [3, 1, 6]]) test(`${mins} minutes on ten floors, seed ${seed}, dial at ${chaos}`, () => {
  const d = buildDungeon(seed, FLOORS), life = createLife(d), seen = new Set(), beasts = new Set(); let near = 0, all = 0, won = 0; d.chaos = chaos;
  for (let t = 0; t < mins * 120; t++) {
    const open = d.stairs.map(s => s.open), was = life.actors.map(a => a.stairs); life.step(0.5); won += life.events.splice(0).filter(e => e.type === 'won').length; for (const p of life.awake) for (const r of p.rooms) life.scenes[r.id].events.length = 0;
    life.actors.forEach((a, i) => {
      assert.ok(Number.isFinite(a.x + a.y + a.unit.life), a.def.id); if (a.side === 'knights') { seen.add(a.floor); if (a.stairs && !was[i]) assert.ok(open[d.rooms[a.from].stair.link] || d.stairs[d.rooms[a.from].stair.link].open, 'the stair was open'); return; }
      beasts.add(a.floor); if (a.room !== null) { assert.equal(d.rooms[a.room].floor, d.rooms[a.home].floor, `${a.def.id} is on its own floor`); assert.equal(a.room === life.lair, a.def.roam === 'keep', 'the lair is Ashmaw\'s alone'); } assert.ok(!a.stairs && FLOORS[a.floor].lives.flat().includes(a.def.id));
      if (a.lead && a.fellAt === null && a.lead.fellAt === null) { all++; near += Math.hypot(a.x - a.lead.x, a.y - a.lead.y) < 160; }
    });
  }
  assert.equal(beasts.size, 10, 'somebody lives on every floor'); assert.ok(won >= 2, `${won} fights`); assert.ok(near / all > 0.8, `a pack is together ${Math.round(near / all * 100)}% of the time`);
  assert.ok(seen.size >= (chaos ? 2 : 4), `knights have been on ${seen.size} floors`);
});
test('the first knight of each set leads the others, and without a plan nobody leads', () => {
  const lead = plan => createLife(buildDungeon(43, plan)).actors.filter(a => a.side === 'knights').map(a => a.lead?.def.id || null); assert.deepEqual(lead(FLOORS), [null, 'thorin', 'thorin', null, 'ragnar', 'ragnar']); assert.ok(lead(3).every(a => a === null));
});
test('the same seed and time give the same ten floors, however the time is cut up', () => {
  const run = n => { const life = createLife(buildDungeon(5, FLOORS)); for (let i = 0; i < 100 * n; i++) life.step(1 / n); return JSON.stringify([life.field.pages.length, life.actors.map(a => [a.def.id, a.room, a.x.toFixed(6), a.y.toFixed(6)])]); }; assert.equal(run(1), run(20));
});
