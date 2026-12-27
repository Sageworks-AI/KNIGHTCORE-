// The rules of movement in a dungeon: nothing of one fight comes along to the next, and whoever is pushed into a trap sets it off.
import test from 'node:test';
import assert from 'node:assert/strict';
import { battle } from '../core/battle.js';
import { buildDungeon } from '../core/layers.js';
import { createLife } from '../core/life.js';
import { STEP } from '../core/play.js';
import { fromWall, makeRoom } from '../core/room.js';
import { basicOf } from '../core/roster.js';

const left = u => !!(u.charge || u.chargeCool || u.planted || u.taunted || u.tauntCool || u.place || u.waits || u.walks || u.thrown || u.face || u.settling || u.answered || u.calledAt || u.front);       // anything these rules keep on a fighter

test('five minutes with v4: everybody starts each fight fresh, stays in the room, and what flew is gone', () => {
  const life = createLife(buildDungeon(1), { version:'v4' }), n = { starts:0, kept:0 }, seen = {};
  const fresh = (id, L) => { for (const u of L) if (u.alive) { n.starts++; assert(!left(u), `${u.def.id} brought something into room ${id}`); } };
  life.listen(e => { if (e.type === 'meet') fresh(e.room, life.scenes[e.room].units); if (e.type === 'join') fresh(e.room, [e.actor.unit]); if (e.type === 'won') { fresh(e.room, life.scenes[e.room].units); assert.equal(life.scenes[e.room].flights.length, 0); } });
  for (let t = 0; t < 300 * 5; t++) {
    life.step(0.2);
    for (const { id } of life.field.rooms) { const s = life.scenes[id]; for (const e of s.events.splice(0)) seen[e.type] = (seen[e.type] || 0) + 1; if (s.hot) for (const u of s.units) { if (left(u)) n.kept++; assert(s.walls.every(w => fromWall(w, u.x, u.z) > 0.2), u.def.id + ' left the room'); } }
    for (const a of life.actors) { const u = a.unit; assert([u.x, u.z, u.life, u.aura, u.dir].every(Number.isFinite), a.def.id); if (a.fellAt === null && (a.room === null || !life.fighting(a.room))) assert(!left(u), `${a.def.id} walks about with something of the last fight`); }
  }
  assert(n.starts > 10 && n.kept > 50 && seen.charge > 3 && seen.slam > 0, JSON.stringify({ ...n, ...seen }));
});
test('who is pushed into a trap sets it off, and is hurt by it', () => {
  const room = makeRoom({ sides:6 }); room.traps = [{ kind:'spikes', x:0, z:0, slice:[0, 360], reach:0.8, every:7, warn:0.2, lasts:0.8, force:12 }];
  const f = battle({ room, knights:['kara'], monsters:['silt'], seed:4, version:'v4' }), k = f.units[0], m = f.units[1]; f.time = 5; for (const u of [k, m]) { u.rest = 1e6; u.stats = { ...u.stats, speed:1e-6, burst:[0, 0.2, 1e6], dodge:0 }; }
  Object.assign(m, { x:-1.2, z:0, slide:null }); Object.assign(k, { x:-3.6, z:0, dir:0 }); for (let i = 0; i < 30; i++) f.step(STEP); assert(!f.events.some(e => e.type === 'trap'), 'nobody has stepped on it');
  f.blow(k, m, 1, ['wind'], { ...basicOf(k.def, 'draw'), plain:false }); assert(m.thrown, 'thrown'); const life = m.life; for (let i = 0; i < 60; i++) f.step(STEP); const E = f.events.map(e => e.type); assert(E.includes('trap') && E.includes('caught'), E.join()); assert(m.life < life);
});
