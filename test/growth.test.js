// A dungeon without end: it grows where explorers reach the edge, far pages sleep, and an hour of it costs no more at the end than at the start.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RIM, reachable } from '../core/dungeon.js';
import { SIDES, grow, pageAt, reachPage, whereIs } from '../core/growth.js';
import { buildDungeon, createLayers, discOf, seenFrom } from '../core/layers.js';
import { createLife } from '../core/life.js';
import { doorTo } from '../core/room.js';
import { createWalk } from '../core/walk.js';

/** The two rules, for the whole of it: every room is on its own tile and inside the disc, and every room can be reached. */
function sound(d, when) {
  const R = discOf(d), fine = (ok, what) => { if (!ok) assert.fail(`dungeon ${d.seed}, ${when}: ${what()}`); };
  for (const p of d.pages) for (const r of p.rooms) {
    fine(r.x - r.outer >= p.ox - RIM - 1e-6 && r.x + r.outer <= p.ox + p.W + RIM + 1e-6 && r.y - r.outer >= p.oy - RIM - 1e-6 && r.y + r.outer <= p.oy + p.H + RIM + 1e-6, () => r.name + ' left its page');
    const q = seenFrom(d, 0, r); fine(Math.hypot(q.x - d.W / 2, q.y - d.H / 2) + r.outer <= R + 1e-6, () => r.name + ' left the dungeon');
    for (const o of r.doors) fine(d.rooms[o.to].floor === r.floor && doorTo(d.rooms[o.to], r.id), () => r.name + ' has a door that does not lead back');
  }
  const links = [...d.rooms.flatMap(r => r.doors.map(o => ({ from:r.id, to:o.to }))), ...d.stairs.map(s => ({ from:s.a, to:s.b }))]; fine(reachable(d.rooms.length, links).size === d.rooms.length, () => 'a room is cut off');
  d.rooms.forEach((r, i) => fine(r.id === i && d.pages[r.page].rooms.includes(r), () => 'ids are places in rooms'));
}

for (const [seed, chaos] of [[43, 0], [3, 1]]) test(`an hour in dungeon ${seed}, dial at ${chaos}: it grows and does not slow down`, () => {
  const d = buildDungeon(seed), life = createLife(d), work = [], cpu = [], pages = [], still = new Map(), floors = new Set(); d.chaos = chaos;
  for (let m = 1; m <= 60; m++) {
    const t0 = process.cpuUsage().user; let n = 0;
    for (let t = 0; t < 120; t++) { life.step(0.5); life.events.length = 0; for (const p of life.awake) for (const r of p.rooms) { n++; life.scenes[r.id].events.length = 0; } n += life.up.length; }
    cpu.push(process.cpuUsage().user - t0); work.push(n / 120); pages.push(d.pages.length); sound(d, `minute ${m}`);
    for (const a of life.actors) if (a.side === 'knights' && a.room !== null) floors.add(a.floor) && assert.ok(!d.pages[d.rooms[a.room].page].asleep, 'nobody explores a sleeping page');
    for (const p of d.pages) { const now = p.asleep && JSON.stringify(p.rooms.map(r => [r.x, r.y, life.scenes[r.id].time])), had = still.get(p.index); if (now && had?.m === m - 1) p.same = (p.same || 0) + (had.now === now); still.set(p.index, { m, now }); }
  }
  const sum = (L, a, b) => L.slice(a, b).reduce((p, q) => p + q, 0) / (b - a);
  assert.ok(pages[59] >= 20 && pages[59] > pages[39] && pages[39] > pages[19], `it went on growing: ${pages.filter((_, i) => i % 10 === 9)}`); assert.ok(d.pages.some(p => p.same > 5), 'far pages stood still for minutes');
  assert.ok(Math.max(...work.slice(50)) < 450, `rooms and people to move in the last ten minutes: ${Math.round(Math.max(...work.slice(50)))}`);
  assert.ok(sum(cpu, 50, 60) < sum(cpu, 5, 15) * 2.5, `ms a minute: ${Math.round(sum(cpu, 5, 15) / 1000)} at first, ${Math.round(sum(cpu, 50, 60) / 1000)} at last`);
  assert.equal(floors.size, 3, 'knights have been on every floor'); assert.ok(life.up.length < life.actors.length, 'and most of those who live there sleep');
});

test('a page is the same whoever finds it, and joined to every page beside it', () => {
  const a = buildDungeon(9), b = buildDungeon(9), p = reachPage(a, 1, 2, -1); let q = b.floors[1]; for (const side of [0, 1, 1]) q = grow(b, q, side).page;
  const shape = x => x.rooms.map(r => [r.name, r.sides, r.x, r.y, r.seed]); assert.deepEqual(shape(p), shape(q)); assert.equal(whereIs(p), 'N1 E2'); assert.equal(grow(a, a.floors[1], 1).page, pageAt(a, 1, 1, 0)); sound(a, 'one way'); sound(b, 'the other way');
  const ring = buildDungeon(9), mid = reachPage(ring, 0, 1, 0); for (const [x, y] of [[0, 1], [2, 1], [1, 2]]) reachPage(ring, 0, x, y); const last = grow(ring, mid, 2).page; assert.equal(SIDES.filter((_, s) => last.next[s] && last.rooms.some(r => r.doors.some(o => ring.rooms[o.to].page === last.next[s].index))).length, 4);
});
test('without explorers nothing grows, and home is as it was', () => {
  const d = buildDungeon(43), l = createLayers(d); l.step(300); assert.equal(d.pages.length, 3); sound(d, 'alone');
});
test('300 new pages in 30 dungeons keep both rules, also when they move', () => {
  for (let seed = 1; seed <= 30; seed++) { const d = buildDungeon(seed), l = createLayers(d); d.chaos = 1; for (let i = 0; i < 10; i++) { const p = d.pages[(seed * 7 + i * 5) % d.pages.length]; grow(d, p, (seed + i) % 4); } sound(d, 'new'); l.step(20); sound(d, 'moved'); for (const p of d.pages) assert.ok(p.rooms.length >= 7); }
});
test('you are an explorer too: walk to the edge and the next page is there', () => {
  const d = buildDungeon(43), life = createLife(d), you = createWalk(d, 0), home = d.floors[0], gate = home.gates[1]; life.visit(0); const before = d.pages.length; you.enter(gate); life.visit(gate);
  assert.equal(d.pages.length, before + home.gates.filter(g => g === gate).length); const next = home.next[1], door = d.rooms[gate].doors.find(o => d.rooms[o.to].page === next.index); assert.ok(door); assert.equal(next.asleep, false, 'and awake before you go in');
  assert.ok(life.actors.some(a => a.page === next.index && a.side === 'monsters')); assert.equal(life.scenes.length, d.rooms.length); you.enter(door.to, gate); life.visit(door.to); life.step(5); sound(d, 'after a walk'); life.visit(null); life.step(1); if (!life.actors.some(a => a.side === 'knights' && a.page === next.index)) assert.equal(next.asleep, true, 'and asleep once you have gone');
});
test('the same seed and time give the same grown dungeon, however the time is cut up', () => {
  const run = n => { const life = createLife(buildDungeon(3)); for (let i = 0; i < 240 * n; i++) life.step(1 / n); return JSON.stringify([life.field.pages.map(p => [p.floor, p.px, p.py, p.asleep]), life.actors.map(a => [a.def.id, a.room, a.x.toFixed(6), a.y.toFixed(6)])]); }; assert.equal(run(1), run(20));
});
