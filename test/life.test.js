// Who lives in the dungeon: they roam, meet, fight and move on, and nobody steers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { battle } from '../core/battle.js';
import { createDrift } from '../core/drift.js';
import { buildField } from '../core/dungeon.js';
import { createLife } from '../core/life.js';
import { buildDungeon } from '../core/layers.js';
import { innerRadius } from '../core/room.js';
import { MONSTERS } from '../core/roster.js';
import { token } from '../view-svg/life.js';

const picture = l => JSON.stringify(l.actors.map(a => [a.def.id, a.room, a.from, a.to, a.x.toFixed(6), a.y.toFixed(6), a.unit.life.toFixed(6)]));

for (const seed of [2, 6, 43, 101]) test(`ten minutes in dungeon ${seed} without anyone steering`, () => {
  const life = createLife(buildField(seed)), n = { meet:0, won:0, fell:0, back:0, cast:0 }, seen = life.actors.map(() => new Set()); let stayed = 0, after = 0;
  assert.equal(new Set(life.actors.map(a => a.def.id)).size, 14);
  for (let t = 0; t < 1200; t++) {
    life.step(0.5);
    for (const e of life.events.splice(0)) { if (e.type in n) n[e.type]++; if (e.type === 'won') { after++; if (life.scenes[e.room].marks.length) stayed++; } }
    for (const s of life.scenes) s.events.length = 0;
    for (const a of life.actors) {
      assert.ok(Number.isFinite(a.x + a.y + a.unit.life), a.def.id); if (a.room === null) { assert.ok(a.fellAt !== null || a.t >= 0 && a.t <= 1); continue; }
      seen[a.id].add(a.room); assert.ok(life.scenes[a.room].units.includes(a.unit), 'in one room, and that room knows'); assert.equal(life.scenes.filter(s => s.units.includes(a.unit)).length, 1);
      assert.ok(Math.hypot(a.unit.x, a.unit.z) <= life.field.rooms[a.room].radius + 0.01, `${a.def.id} is within the walls`);
      if (a.def.roam === 'keep') assert.equal(a.room, life.lair, 'Ashmaw keeps to its room'); else if (a.side === 'monsters') assert.notEqual(a.room, life.lair, 'and has it to itself');
    }
    life.scenes.forEach((s, i) => { const up = k => s.units.some(u => u.alive && u.side === k); if (up('knights') && up('monsters')) assert.ok(life.fighting(i), 'where both are, they fight'); });
  }
  assert.ok(n.meet >= 8 && n.won >= 8 && n.fell && n.back && n.cast > 20, JSON.stringify(n)); assert.ok(stayed / after > 0.9, 'the floor remembers');
  for (const a of life.actors) if (a.def.roam !== 'keep') assert.ok(seen[a.id].size >= 3, `${a.def.id} saw ${seen[a.id].size} rooms`);
});

test('Ashmaw has the largest room but the first', () => {
  for (let seed = 1; seed <= 20; seed++) { const f = buildField(seed), l = createLife(f), size = r => innerRadius(r) ** 2 * r.sides * Math.tan(Math.PI / r.sides); assert.ok(f.rooms.every(r => r.id === 0 || size(r) <= size(f.rooms[l.lair]) + 1e-6)); }
});
test('the same seed and time give the same life, however the time is cut up', () => {
  const a = createLife(buildField(6)), b = createLife(buildField(6)); for (let i = 0; i < 120; i++) a.step(1); for (let i = 0; i < 7200; i++) b.step(1 / 60); assert.equal(picture(a), picture(b));
});
test('those who live there do not change how the rooms move', () => {
  const f = buildField(6), g = buildField(6), life = createLife(f), drift = createDrift(g); life.step(120); drift.step(120); assert.deepEqual(f.rooms.map(r => [r.x, r.y]), g.rooms.map(r => [r.x, r.y]));
});
test('marks fade once a fight is over, and burn nobody', () => {
  const life = createLife(buildField(43)); let room = null; for (let t = 0; t < 600 && room === null; t++) { life.step(0.5); room = life.events.splice(0).find(e => e.type === 'won' && life.scenes[e.room].marks.length)?.room ?? null; }
  const s = life.scenes[room], had = [...s.marks]; life.step(2); assert.ok(s.marks.length); if (!life.fighting(room)) assert.ok(s.marks.every(m => m.hot === 0)); life.step(200); assert.ok(had.every(m => !s.marks.includes(m)));
});
test('an element on the road hinders and wounds, and kills nobody', () => {
  const life = createLife(buildField(43)); for (let t = 0; t < 3000; t++) { const up = life.actors.filter(a => a.fellAt === null && !(a.room !== null && life.fighting(a.room))); life.step(0.1); for (const a of up) if (a.unit.life <= 0) assert.ok(a.room !== null && life.scenes[a.room].time - a.unit.fell < 0.2, a.def.id); }
});
test('somebody can walk into a fight, and out of it', () => {
  const s = battle({ knights:['thorin'], monsters:['loom'], seed:3 }), late = battle({ knights:['kara'], seed:4 }).units[0]; for (let i = 0; i < 120; i++) s.step(1 / 60); late.life = 50; s.enter(late, 0, 0); assert.equal(late.life, 50);
  for (let i = 0; i < 240; i++) s.step(1 / 60); assert.ok(late.lock, 'and takes a foe'); s.depart(late); assert.ok(s.units.every(u => u.lock !== late && !u.threat.has(late))); for (let i = 0; i < 240; i++) s.step(1 / 60);
});
test('every monster has a way of roaming', () => { for (const d of MONSTERS) assert.match(d.roam, /^(drift|chase|orbit|keep)$/, d.id); });
test('a token shows both elements of a monster', () => { const t = token(MONSTERS.find(d => d.id === 'silt')); assert.match(t, /#3c9ee0/); assert.match(t, /#c0c0d0/); });
for (const [seed, chaos] of [[43, 0], [5, 0], [3, 1]]) test(`three floors, dungeon ${seed}, dial at ${chaos}: they take the stairs, and only open ones`, () => {
  const d = buildDungeon(seed), life = createLife(d); d.chaos = chaos; let climbs = 0, won = 0; const floors = new Set(), was = life.actors.map(a => a.stairs);
  assert.equal(d.rooms[life.lair].floor, 2, 'Ashmaw lives at the bottom'); assert.ok(life.actors.filter(a => a.def.set === 'deep').every(a => a.floor === 2)); assert.ok(life.actors.filter(a => a.side === 'knights').every(a => a.floor === 0));
  for (let t = 0; t < 6000; t++) {
    const open = d.stairs.map(s => s.open); life.step(0.1); won += life.events.splice(0).filter(e => e.type === 'won').length; for (const s of life.scenes) s.events.length = 0;
    life.actors.forEach((a, i) => {
      if (a.stairs && !was[i]) { climbs++; const s = d.rooms[a.from].stair; assert.equal(s.to, a.to); assert.ok(open[s.link] || d.stairs[s.link].open, 'the stair was open'); } was[i] = a.stairs;
      if (a.room !== null) assert.equal(a.floor, d.rooms[a.room].floor); if (a.side === 'knights') floors.add(a.floor); assert.ok(Number.isFinite(a.x + a.y));
      if (a.side === 'monsters' && a.def.roam !== 'keep') assert.notEqual(a.room, life.lair, 'the lair stays Ashmaw\'s, whatever the dial says');
    });
  }
  assert.ok(won >= 5, `${won} fights`); assert.ok(climbs >= 4, `${climbs} climbs`); assert.ok(floors.size >= 2, 'knights change floors. Within an hour they have been on every one: growth.test.js');
});
