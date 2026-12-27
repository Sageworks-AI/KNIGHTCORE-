// The codex in a dungeon: knights walk from fight to fight and use it in each, and nothing of one fight comes along to the next.
import test from 'node:test';
import assert from 'node:assert/strict';
import { battle } from '../core/battle.js';
import { buildDungeon } from '../core/layers.js';
import { createLife } from '../core/life.js';
import { METRICS } from '../core/metrics.js';

const left = u => !!(u.feet || u.feetAt || u.fold || u.lately?.length || u.radiating || u.radCool);       // anything the codex keeps on a knight

test('five minutes with v3: knights from other rooms fight by the codex, and start each fight fresh', () => {
  const life = createLife(buildDungeon(1), { version:'v3' }), n = { codex:0, came:0, starts:0, kept:0 }, who = new Set(), rooms = new Set();
  const fresh = (id, L) => { for (const u of L) if (u.alive && u.def.cls) { n.starts++; assert(!left(u), `${u.def.id} brought something into room ${id}`); } };
  life.listen(e => { if (e.type === 'meet') fresh(e.room, life.scenes[e.room].units); if (e.type === 'join') fresh(e.room, [e.actor.unit]); if (e.type === 'won') fresh(e.room, life.scenes[e.room].units); });
  for (let t = 0; t < 300 * 5; t++) {
    life.step(0.2);
    for (const { id } of life.field.rooms) for (const e of life.scenes[id].events.splice(0)) if (e.type === 'codex') { n.codex++; rooms.add(id); if (id !== e.u.actor.home) { n.came++; who.add(e.u.def.id); } }
    for (const a of life.actors) if (a.side === 'knights') { const u = a.unit; assert([u.x, u.z, u.life, u.aura].every(Number.isFinite), a.def.id); assert(u.aura >= 0 && u.aura <= 100); if (left(u)) n.kept++; if (a.fellAt === null && (a.room === null || !life.fighting(a.room))) assert(!left(u), `${a.def.id} walks about with something of the last fight`); }
  }
  assert(n.came >= 10 && n.starts > 10 && n.kept > 50 && who.size >= 2 && rooms.size >= 2, JSON.stringify({ ...n, who:[...who], rooms:[...rooms] }));
});
test('walking in puts down what was kept, whatever the clock of the other room said', () => {
  const a = battle({ knights:['kara'], seed:1, version:'v3' }), b = battle({ monsters:['leech'], seed:2, version:'v3' }), u = a.units[0]; Object.assign(u, { feet:{ lead:'right', deg:80 }, feetAt:900, fold:80, lately:['dodge', 'dodge'], radiating:true, radCool:920 });
  a.depart(u); b.enter(u, 2, 0); assert(!left(u)); assert.equal(u.life, u.max); for (let i = 0; i < 1200 && !b.over; i++) b.step(1 / 60); assert(u.feetAt <= b.time && u.feetAt > 0 && u.feet.deg >= 0 && u.feet.deg <= 90);
});
test('a dungeon with a version has its metrics, and one without has neither', () => {
  const run = o => { const life = createLife(buildDungeon(3), o); for (let i = 0; i < 90; i++) life.step(1); return JSON.stringify(life.actors.map(a => [a.x, a.y, a.unit.life, a.unit.aura])); };
  assert.equal(run({ version:'v2' }), run({ metrics:METRICS })); assert.equal(run({ version:'v1' }), run()); assert.throws(() => createLife(buildDungeon(3), { version:'v3', metrics:METRICS }), /not both/);
});
