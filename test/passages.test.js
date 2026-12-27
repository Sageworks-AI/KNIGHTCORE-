// The passages between rooms: every corridor has one, it is on its two doors whatever the dungeon does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FLOORS, PASSAGES } from '../core/floors.js';
import { buildDungeon, createLayers } from '../core/layers.js';
import { METRICS } from '../core/metrics.js';
import { nearest, passageOf, seatOf, wallsOfPassage } from '../core/passages.js';
import { doorAt, doorTo, fromWall, placeDoors, wallsOf } from '../core/room.js';

const { long:[LEAST, MOST], kinds, soft:SOFT } = METRICS.passages, near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const wide = (F, soft) => { const L = F.passages.map(p => p.kind ? kinds[p.kind].wide * (p.wide || 1) : kinds[p].wide); return soft ? Math.min(...L) * SOFT : null; };

/** All that is true of a passage at any moment. */
function sound(d, c, name, walls = true) {
  const p = passageOf(d, c), fine = (ok, what) => { if (!ok) assert.fail(`${name}, ${p?.kind} ${c.from} to ${c.to}: ${what}`); }; if (c.through) { fine(p === null, 'has no doors'); return null; } fine(p, 'has a passage');
  const F = d.plan[d.rooms[p.a].floor], L = p.line, n = L.length; fine(F.passages.some(q => (q.kind || q) === p.kind), 'a kind of its floor'); fine(p.long >= LEAST - 1e-6 && p.long <= MOST + 1e-6, `${p.long} m long`); if (p.soft) fine(near(p.wide, wide(F, true), 0.006), 'the narrower one');
  // on the doors: the first point in the middle of one, the last in the middle of the other, and straight through both
  for (const [id, to, end, on] of [[p.a, p.b, L[0], L[1]], [p.b, p.a, L[n - 1], L[n - 2]]]) {
    const r = d.rooms[id], door = doorTo(r, to), w = wallsOf(r)[door.wall], o = doorAt(r, door), seat = seatOf(d.rooms, p, id), q = seat.in(end.x, end.z), v = seat.in(on.x, on.z), l = Math.hypot(v.x - q.x, v.z - q.z);
    fine(seat.turn === 0 && near(q.x, o.x) && near(q.z, o.z), 'ends at the door'); fine(near((v.x - q.x) / l, -w.nx) && near((v.z - q.z) / l, -w.nz), 'goes straight through it'); fine(end.y === 0 && l > 0.5, 'level at the door');
  }
  // no wall stands in the way, and none in the rooms. Not asked where a test hangs doors that face away from each other, which no dungeon does: there it may cut a corner
  if (walls) { const seats = [p.a, p.b].map(id => [seatOf(d.rooms, p, id), wallsOf(d.rooms[id])]); for (const w of wallsOfPassage(p)) for (const t of [0.01, 0.5, 0.99]) { const x = w.a.x + (w.b.x - w.a.x) * t, z = w.a.z + (w.b.z - w.a.z) * t; fine(nearest(p, x, z).far > p.wide / 2 - 0.03, 'a wall across the way'); for (const [seat, W] of seats) { const q = seat.in(x, z); fine(W.some(v => fromWall(v, q.x, q.z) < 0.02), 'a wall inside a room'); } } }
  return p;
}
for (let from = 1; from <= 50; from += 10) test(`passages of ten floors, seeds ${from} to ${from + 9}: on their doors, while rooms drift and doors are hung afresh`, () => {
  const seen = new Set(); let hung = 0; for (let seed = from; seed < from + 10; seed++) {
    const d = buildDungeon(seed, FLOORS), l = createLayers(d), first = d.corridors.map(c => sound(d, c, `seed ${seed}`)), again = buildDungeon(seed, FLOORS); for (const p of first) if (p) seen.add(p.kind);
    assert.deepEqual(first, again.corridors.map(c => passageOf(again, c)), 'the same seed, the same passages');
    d.chaos = seed % 2; for (let n = 0; n < 2; n++) { l.step(12); l.events.length = 0; d.corridors.forEach((c, i) => { const p = sound(d, c, `seed ${seed} after ${(n + 1) * 12} s`); if (p) assert.deepEqual([p.kind, p.seed, p.wide], [first[i].kind, first[i].seed, first[i].wide], 'what it is does not change'); }); }
    for (const r of d.rooms) if (r.doors.length) { const was = r.doors; r.doors = placeDoors(r, was.map(o => ({ to:o.to, dx:d.rooms[o.to].x - r.x, dz:d.rooms[o.to].y - r.y, soft:o.soft }))); if (r.doors.some((o, i) => o.wall !== was[i].wall)) hung++; }      // as the dungeon does it itself
    d.corridors.forEach(c => sound(d, c, `seed ${seed}, doors hung afresh`));
    for (const r of d.rooms) if (r.doors.length && r.id % 5 === seed % 5) r.doors = placeDoors(r, r.doors.map((o, i) => ({ to:o.to, dx:Math.cos(i * 2 + seed), dz:Math.sin(i * 2 + seed), soft:o.soft }))); d.corridors.forEach(c => sound(d, c, `seed ${seed}, doors anywhere`, false));
  }
  assert.equal(seen.size, PASSAGES.length, 'all seven kinds'); assert.ok(hung > 0, 'doors on other walls');
});
