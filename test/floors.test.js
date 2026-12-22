// Floors that turn, stairs that open when they line up, and the dial. At full it still breaks neither rule of phase 3.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrift } from '../core/drift.js';
import { buildField, reachable } from '../core/dungeon.js';
import { buildDungeon, createLayers, discOf, seenFrom } from '../core/layers.js';
import { doorTo } from '../core/room.js';

const gap = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
/** Ten minutes with the dial at full. */
function wild(seed) {
  const d = buildDungeon(seed), { rooms, stairs } = d, layers = createLayers(d), used = new Set(), wait = [0, 0], R = discOf(d); d.chaos = 1; let back = false;
  for (let t = 1; t <= 600; t++) {
    const was = [...d.turns]; layers.step(1); d.turns.forEach((q, k) => { if ((q - was[k]) * d.spins[k] < 0) back = true; });
    const fine = (ok, what) => { if (!ok) assert.fail(`seed ${seed} at ${t} s: ${what()}`); };
    for (const r of rooms) {
      const p = seenFrom(d, 0, r); fine(Math.hypot(p.x - d.W / 2, p.y - d.H / 2) + r.outer <= R + 1e-6, () => r.name + ' left the dungeon');
      for (const door of r.doors) fine(rooms[door.to].floor === r.floor && doorTo(rooms[door.to], r.id), () => r.name + ' has a door that does not lead back');
      if (t % 5 === 0) for (const o of rooms) if (o.id > r.id && o.floor === r.floor) fine(gap(r, o) > r.outer + o.outer, () => `${r.name} runs into ${o.name}`);
    }
    stairs.forEach((s, i) => { const a = seenFrom(d, 1, rooms[s.a]), b = seenFrom(d, 1, rooms[s.b]); if (s.open) used.add(i); fine(s.open === gap(a, b) < (rooms[s.a].outer + rooms[s.b].outer) * 0.85, () => 'a stair is open just while its rooms line up'); });
    for (const k of [0, 1]) wait[k] = Math.max(wait[k], Math.min(...stairs.filter(s => rooms[s.a].floor === k).map(s => s.shut)));
    if (t % 20 === 0) for (const f of d.floors) assert.equal(reachable(f.rooms.length, f.rooms.flatMap(r => r.doors.map(x => ({ from:r.id - f.rooms[0].id, to:x.to - f.rooms[0].id })))).size, f.rooms.length, `seed ${seed} at ${t} s: a room is cut off from its floor`);
  }
  const links = [...rooms.flatMap(r => r.doors.map(x => ({ from:r.id, to:x.to }))), ...[...used].map(i => ({ from:stairs[i].a, to:stairs[i].b }))];
  assert.equal(reachable(rooms.length, links).size, rooms.length, `seed ${seed}: every room of every floor can be reached`); assert.ok(Math.max(...wait) < 300, `seed ${seed}: two floors had no open stair for ${Math.round(Math.max(...wait))} s`);
  return back;
}
for (const from of [1, 6, 11, 16]) test(`ten minutes with the dial at full, seeds ${from} to ${from + 4}`, () => { let back = 0; for (let s = from; s < from + 5; s++) back += wild(s); assert.ok(back, 'and it is wild: some floor turned back for a while'); });

test('every dungeon has a stair between each two floors, and a room has at most one', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const d = buildDungeon(seed); for (const k of [0, 1]) assert.ok(d.stairs.some(s => d.rooms[s.a].floor === k && d.rooms[s.b].floor === k + 1), `seed ${seed}, floor ${k + 1}`);
    const ends = d.stairs.flatMap(s => [s.a, s.b]); assert.equal(new Set(ends).size, ends.length); d.rooms.forEach((r, i) => assert.equal(r.id, i)); assert.equal(new Set(d.rooms.map(r => r.name)).size, d.rooms.length);
    d.stairs.forEach((s, i) => { const a = d.rooms[s.a].stair, b = d.rooms[s.b].stair; assert.deepEqual([a.to, a.down, a.link, b.to, b.down, b.link], [s.b, true, i, s.a, false, i]); });
  }
});
test('every floor has its own speed, and neighbours turn against each other', () => { for (let s = 1; s <= 20; s++) { const { spins } = buildDungeon(s); assert.equal(new Set(spins).size, 3); assert.ok(spins[0] * spins[1] < 0 && spins[1] * spins[2] < 0); } });
test('the first floor is the map that seed always gave, and moves as it did but for rooms with a stair', () => {
  const plain = buildField(43), one = buildDungeon(43, 1), a = createDrift(plain), b = createLayers(one); assert.deepEqual(buildDungeon(43).floors[0].rooms.map(r => [r.name, r.sides, r.x, r.y]), plain.rooms.map(r => [r.name, r.sides, r.x, r.y])); a.step(60); b.step(60); assert.deepEqual(one.rooms.map(r => [r.x, r.y]), plain.rooms.map(r => [r.x, r.y]));
});
test('the same seed, time and dial give the same dungeon, however the time is cut up', () => {
  const at = n => { const d = buildDungeon(6), l = createLayers(d); for (const c of [0, 0.6, 1]) { d.chaos = c; for (let i = 0; i < n * 20; i++) l.step(1 / n); } return JSON.stringify([d.turns, d.rooms.map(r => [r.x, r.y]), d.stairs.map(s => s.open)]); }; assert.equal(at(1), at(60));
});
test('soon is a fair guess', () => {
  const d = buildDungeon(43), l = createLayers(d), s = d.stairs.slice().sort((a, b) => a.soon - b.soon).find(s => !s.open && s.soon > 20), said = s.soon; let t = 0; for (; !s.open && t < 400; t++) l.step(1); assert.ok(s.open && t < said + 5 && t > said - 40, `said ${said}, took ${t}`);
});
