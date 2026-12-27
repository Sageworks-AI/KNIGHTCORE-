// Ten floors after a plan: each has only its own angles, looks, roofs and beasts, on new pages too, and the two rules hold.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildField, reachable } from '../core/dungeon.js';
import { FLOORS, checkPlan, packsOf } from '../core/floors.js';
import { grow } from '../core/growth.js';
import { buildDungeon } from '../core/layers.js';
import { createLife } from '../core/life.js';
import { ceilingAt, headOf } from '../core/measure.js';
import { METRICS } from '../core/metrics.js';
import { areaOf, doorTo } from '../core/room.js';
import { MONSTERS } from '../core/roster.js';
import { goldenFloors } from '../tools/golden.js';

const plain = o => JSON.parse(JSON.stringify(o)), PARTS = ['walls', 'ground', 'light'], inside = (v, [a, b]) => v >= a - 1e-9 && v <= b + 1e-9;

/** Everything a room has comes from the entry of its floor. */
function belongs(r, F, name) {
  const fine = (ok, what) => { if (!ok) assert.fail(`${name}, ${r.name}: ${what}`); }, off = PARTS.filter(p => r.look[p] !== F.looks[p]), { roof } = r, w = F.roof;
  fine(F.sides.includes(r.sides), `${r.sides} sides`); fine(off.length === 0 || off.length === 1 && F.looks.or.some(o => o[off[0]] === r.look[off[0]]), 'its look');
  fine(w.vault.includes(roof.vault), roof.vault); for (const k of ['pitch', 'lean', 'tiers']) if (w[k]) fine(inside(roof[k], w[k]), `${k} ${roof[k]}`); if (w.twist) fine(inside(Math.abs(roof.twist), w.twist), 'twist');
  fine(roof.tall === w.tall, 'tall'); if (roof.open && w.hole) fine(w.hole === 'top' === roof.open.side < 0, 'where it is open'); if (w.open === 1) fine(roof.open, 'it is open');
  fine(r.objects.length && r.objects.every(o => F.objects.includes(o.kind)), `objects: ${r.objects.map(o => o.kind)}`); return off.length === 0;
}
for (let from = 1; from <= 100; from += 25) test(`ten floors, seeds ${from} to ${from + 24}`, () => {
  let own = 0, all = 0; for (let seed = from; seed < from + 25; seed++) {
    const d = buildDungeon(seed, FLOORS), { rooms, stairs, floors } = d, name = `seed ${seed}`, life = createLife(d, { metrics:METRICS });
    // who lives there, before anybody has moved
    const beasts = life.actors.filter(a => a.side === 'monsters'), last = floors[9].rooms; assert.equal(beasts.filter(a => a.def.boss).length, 1); assert.equal(rooms[life.lair].floor, 9);
    assert.ok(last.every(r => areaOf(r) <= areaOf(rooms[life.lair]) + 1e-6), `${name}: Ashmaw has the largest room`); assert.deepEqual(beasts.filter(a => a.home === life.lair).map(a => a.def.id), ['ashmaw'], 'alone');
    floors.forEach((f, k) => { const L = beasts.filter(a => a.floor === k), F = FLOORS[k], kinds = F.lives.flat(); assert.ok(L.length && L.every(a => kinds.includes(a.def.id)), `${name}, floor ${k + 1}`); assert.ok(kinds.every(id => L.some(a => a.def.id === id)), 'and all of them'); assert.ok(L.length <= Math.max(F.crowd, kinds.length), `${L.length} on floor ${k + 1}`);
      for (const p of packsOf(F)) if (p.length > 1) for (const a of L.filter(a => a.lead)) assert.equal(a.home, a.lead.home, 'a pack has one home');
      const n = stairs.filter(s => rooms[s.a].floor === k && rooms[s.b].floor === k + 1).length; if (k < 9) assert.ok(n >= 3, `${name}: ${n} stairs under floor ${k + 1}`); });
    const ends = stairs.flatMap(s => [s.a, s.b]); assert.equal(new Set(ends).size, ends.length, 'a room has one stair at most');
    // a new page beside each floor
    floors.forEach((f, k) => grow(d, f, (seed + k) % 4)); for (const p of d.pages) for (const r of p.rooms) { all++; own += belongs(r, FLOORS[p.floor], name); for (const o of r.doors) assert.ok(rooms[o.to].floor === r.floor && doorTo(rooms[o.to], r.id)); }
    for (let k = 0; k < 10; k++) { const R = rooms.filter(r => r.floor === k), at = new Map(R.map((r, i) => [r.id, i])); assert.equal(reachable(R.length, R.flatMap(r => r.doors.map(o => ({ from:at.get(r.id), to:at.get(o.to) })))).size, R.length, `${name}: a room of floor ${k + 1} is cut off`); }
    assert.equal(reachable(rooms.length, [...rooms.flatMap(r => r.doors.map(o => ({ from:r.id, to:o.to }))), ...stairs.map(s => ({ from:s.a, to:s.b }))]).size, rooms.length);
  }
  assert.ok(Math.abs(own / all - 0.75) < 0.02, `${own} of ${all} rooms wear the look of their floor`);
});

test('a list of sides changes the angles of a map and nothing else', () => {
  for (let seed = 1; seed <= 50; seed++) { const a = buildField(seed), b = buildField(seed, [3, 4, 5, 6, 7, 8]), c = buildField(seed, [5]); assert.deepEqual(a, b); assert.deepEqual(c.anchors.map(q => [q.cx, q.cy, q.startDeg, q.radius]), a.anchors.map(q => [q.cx, q.cy, q.startDeg, q.radius]), 'the same draws'); assert.ok(c.anchors.every(q => q.n === 5 && q.rays.length === 5) && c.rooms.every(r => r.sides === 5)); }
});
test('without a plan a dungeon is what it was: no plan, no roofs, no wishes, and as many floors as asked for', () => {
  const d = buildDungeon(43); assert.deepEqual(d, buildDungeon(43, 3)); assert.ok(!('plan' in d) && d.rooms.every(r => !('wish' in r) && !('roof' in r))); assert.equal(buildDungeon(43, 10).floors.length, 10);
});
test('anybody may write a plan, of 1 to 20 floors, and hears what is wrong with it', () => {
  const small = { id:'a', name:'A', sides:[5], looks:{ walls:'wood', ground:'earth', light:'#88ccff' }, lives:['leech'] };
  for (const n of [1, 4, 20]) { const d = buildDungeon(7, Array.from({ length:n }, (_, i) => ({ ...small, id:'f' + i }))), life = createLife(d); assert.equal(d.floors.length, n); assert.equal(life.lair, -1); life.step(20); assert.ok(d.rooms.every(r => r.sides === 5 && r.roof && r.look.light === '#88ccff')); assert.equal(new Set(life.actors.filter(a => a.side === 'monsters').map(a => a.floor)).size, n); }
  const bad = (change, says) => assert.throws(() => buildDungeon(1, [{ ...small, ...change }, { ...small, id:'b' }]), says); assert.equal(checkPlan(FLOORS), FLOORS);
  assert.throws(() => buildDungeon(1, []), /1 to 20/); assert.throws(() => buildDungeon(1, Array(21).fill(small)), /1 to 20/); assert.throws(() => buildDungeon(1, [null]), /not an entry/); bad({ id:'b' }, /id of its own/); bad({ sides:[2] }, /3 to 8/); bad({ sides:undefined }, /3 to 8/); bad({ looks:{ walls:'gold' } }, /looks/); bad({ looks:{ ...small.looks, or:[{ walls:'wood', light:'ice' }] } }, /one of/);
  bad({ sides:[3], roof:{ vault:['ribs'] } }, /3 sides/); bad({ roof:{ vault:['hat'] } }, /out of/); bad({ objects:['chair'] }, /objects/); bad({ passages:['wet'] }, /passages/); bad({ traps:['pit'] }, /traps/); bad({ lives:['cow'] }, /monsters/); bad({ lives:[] }, /monsters/); bad({ lives:['ashmaw'] }, /last floor/); bad({ stay:0 }, /stay/); bad({ crowd:1.5 }, /crowd/);
});
test('the ten say all that later steps read, and no two are alike', () => {
  for (const k of ['id', 'name', 'colour']) assert.equal(new Set(FLOORS.map(F => F[k])).size, 10, k); assert.equal(new Set(FLOORS.map(F => PARTS.map(p => F.looks[p]).join())).size, 10); assert.equal(new Set(FLOORS.map(F => JSON.stringify(F.roof))).size, 10);
  for (const F of FLOORS) assert.ok(F.says && F.passages.length && Array.isArray(F.traps) && F.lives.length && F.stay && F.crowd); assert.deepEqual(new Set(FLOORS.flatMap(F => F.lives.flat())), new Set(MONSTERS.map(d => d.id)), 'every monster has a floor');
});
test('no roof of the ten is in anybody\'s face, and the last floor is the highest', () => {
  const { rooms } = buildDungeon(43, FLOORS), rest = r => headOf(METRICS, r).rest; for (const r of rooms) { const H = rest(r); for (let q = 0; q < 6.28; q += 0.3) for (const s of [0, 0.4, 0.7]) assert.ok(ceilingAt(METRICS, r, H, Math.cos(q) * r.radius * s, Math.sin(q) * r.radius * s) > 2.4, r.name); }
  const high = k => Math.max(...rooms.filter(r => r.floor === k).map(rest)); for (let k = 0; k < 9; k++) assert.ok(Math.min(...rooms.filter(r => r.floor === 9).map(rest)) > high(k), `floor ${k + 1}`);
});

const golden = JSON.parse(readFileSync(new URL('../data/golden-floors.json', import.meta.url)));
test('the record holds four seeds', () => assert.deepEqual(golden.map(g => g.seed), [3, 5, 43, 101]));
for (const g of golden) test(`the ten floors of seed ${g.seed} are as recorded`, () => assert.deepEqual(plain(goldenFloors(g.seed)), g));
