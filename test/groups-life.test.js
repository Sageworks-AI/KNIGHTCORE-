// The rules of groups in a dungeon: nothing of one fight comes along to the next, those of one kind look for each other, and the work stays small.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLife } from '../core/life.js';
import { FLOORS } from '../core/floors.js';
import { kin } from '../core/groups.js';
import { buildDungeon } from '../core/layers.js';

const left = u => !!(u.ills.length || u.web || u.chain || u.latch || u.band || u.gaze || u.scatter || u.stun || u.stunCool || u.hung || u.saves || u.single || u.share < 1);       // anything these rules keep on a fighter

test('five minutes with v5: everybody starts each fight fresh, and everything stays a number', () => {
  const life = createLife(buildDungeon(1), { version:'v5' }), n = { starts:0, kept:0 }, seen = {};
  const fresh = (id, L) => { for (const u of L) if (u.alive) { n.starts++; assert(!left(u), `${u.def.id} brought something into room ${id}`); } };
  life.listen(e => { if (e.type === 'meet') fresh(e.room, life.scenes[e.room].units); if (e.type === 'join') fresh(e.room, [e.actor.unit]); if (e.type === 'won') fresh(e.room, life.scenes[e.room].units); });
  for (let t = 0; t < 600; t++) {
    life.step(0.5); life.events.length = 0;
    for (const p of life.awake) for (const { id } of p.rooms) { const s = life.scenes[id]; for (const e of s.events.splice(0)) seen[e.type] = (seen[e.type] || 0) + 1; if (s.hot) for (const u of s.units) if (left(u)) n.kept++; }
    for (const a of life.up) { const u = a.unit; assert([u.x, u.z, u.life, u.aura, u.dir].every(Number.isFinite), a.def.id); if (a.fellAt === null && (a.room === null || !life.fighting(a.room))) assert(!left(u), `${a.def.id} walks about with something of the last fight`); }
  }
  assert(n.starts > 10 && n.kept > 50 && seen.chain > 5 && seen.ill > 5, JSON.stringify({ ...n, ...seen }));
});
test('monsters of one group find each other on a floor, more than they did before', () => {
  const together = version => { let met = 0, all = 0; for (const seed of [1, 2]) { const life = createLife(buildDungeon(seed, FLOORS), { version });
    for (let t = 0; t < 180; t++) { life.step(0.5); life.events.length = 0; for (const p of life.awake) for (const { id } of p.rooms) life.scenes[id].events.length = 0; if (t < 80) continue;
      for (const a of life.up) if (a.side === 'monsters' && a.def.roam !== 'keep' && a.room !== null && a.unit.alive) { all++; met += life.up.some(o => o !== a && o.side === 'monsters' && o.room === a.room && o.unit.alive && kin(o.def.id, a.def.id) > 0); } } } return met / all; };
  const before = together('v4'), now = together('v5'); assert.ok(now > before * 1.3, `in company ${(before * 100).toFixed(0)}% before, ${(now * 100).toFixed(0)}% now`);
});
