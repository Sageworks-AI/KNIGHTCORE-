// Ashmaw in a dungeon: its fight is over when it is over, and nothing of it walks about afterwards.
import test from 'node:test'; import assert from 'node:assert/strict';
import { FLOORS } from '../core/floors.js'; import { buildDungeon } from '../core/layers.js'; import { createLife } from '../core/life.js';

const held = u => ['big', 'vent', 'dome', 'kneel', 'hot', 'breath', 'wards', 'heed'].filter(k => u[k]).concat(u.low > 0 || u.up > 0 ? 'posture' : [], ['beneath', 'over'].includes(u.wall?.leg) ? 'wall' : [], u.legs?.some(h => h > 0) ? 'legs' : []);
test('on a floor of its own Ashmaw does its big moves, and everybody puts them down after the fight', () => {
  const life = createLife(buildDungeon(4, [FLOORS[9]]), { version:'v6' }), seen = {}; let checks = 0;
  life.listen(e => { if (e.type === 'meet') for (const u of life.scenes[e.room].units) if (u.alive) { checks++; assert.deepEqual(held(u), [], `${u.def.id} brought something into room ${e.room}`); } });
  for (let t = 0; t < 420 * 4; t++) {
    life.step(0.25); life.events.length = 0;
    for (const p of life.awake) for (const { id } of p.rooms) for (const e of life.scenes[id].events.splice(0)) seen[e.type] = (seen[e.type] || 0) + 1;
    for (const a of life.up) { const u = a.unit; assert([u.x, u.z, u.life, u.dir].every(Number.isFinite), a.def.id); if (a.fellAt === null && (a.room === null || !life.fighting(a.room))) assert.deepEqual(held(u), [], `${a.def.id} walks about with something of the last fight`); }
  }
  assert(checks > 10 && seen.big > 3 && seen.opening > 2 && seen.kneel > 0, JSON.stringify(seen));
});
