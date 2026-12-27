// On foot in the passages between rooms: nobody gets out but through a door, you can turn back anywhere, and each kind is what it says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FLOORS, PASSAGES } from '../core/floors.js';
import { extAngle } from '../core/geometry.js';
import { buildDungeon, createLayers } from '../core/layers.js';
import { createLife } from '../core/life.js';
import { METRICS } from '../core/metrics.js';
import { corridorOf, keepPassage, nearest, onMapOf, passageOf, seatOf, spotAt, thoseIn, wallsOfPassage } from '../core/passages.js';
import { mkRng } from '../core/rng.js';
import { doorAt, doorTo, placeDoors, wallsOf, wayBetween } from '../core/room.js';
import { createWalk } from '../core/walk.js';

const { kinds } = METRICS.passages, DT = 1 / 20, near = (a, b, e = 1e-6) => Math.abs(a - b) < e, clip = v => Math.max(-1, Math.min(1, v));
/** Somebody pushes this way and that, and is always between the walls. */
function shove(p, rng, steps) {
  const W = wallsOfPassage(p), half = p.wide / 2; let s = rng() * p.long, { x, z } = spotAt(p, s), a = rng() * 6.3;
  for (let i = 0; i < steps; i++) { if (rng() < 0.2) a = rng() * 6.3; const was = { x, z }; ({ x, z } = keepPassage(p, x + Math.cos(a) * 0.087, z + Math.sin(a) * 0.087)); const q = nearest(p, x, z); if (q.far > half - 0.19) assert.fail(`${p.kind}: ${q.far} m off the line`); for (const w of W) { const on = (x - w.a.x) * w.ex + (z - w.a.z) * w.ez, o = (was.x - w.a.x) * w.nx + (was.z - w.a.z) * w.nz, n = (x - w.a.x) * w.nx + (z - w.a.z) * w.nz; if (on > 0 && on < w.L && o > 0 && n < 0.19 && n > -0.3) assert.fail(`${p.kind}: through a wall, ${n}`); } }
}
test('50 seeds: nobody can leave a passage sideways, and what has fallen leaves room to pass', () => {
  for (let seed = 1; seed <= 50; seed++) { const d = buildDungeon(seed, FLOORS), rng = mkRng(seed); for (const c of d.corridors) { const p = passageOf(d, c); if (!p) continue; shove(p, rng, 60); for (const f of p.falls) { const free = p.wide / 2 - f.out + p.wide / 2; assert.ok(free > 1, `${free} m free`); const q = spotAt(p, f.at, f.side * p.wide / 2), k = keepPassage(p, q.x, q.z); assert.ok(k.at.off * f.side < p.wide / 2 - f.out, 'held off the stones'); } } }
});

function toward(you, x, z) { const want = Math.atan2(-(x - you.x), -(z - you.z)), off = Math.atan2(Math.sin(want - you.look), Math.cos(want - you.look)); return { turn:clip(off * 8), ahead:Math.abs(off) < 0.3 ? 1 : 0 }; }
/** On foot along a passage to one of its rooms, until ok says so. */
function along(you, p, to, ok, tick = () => {}) {
  for (let t = 0; t < 60; t += DT) {
    if (ok()) return; let aim; if (you.passage) { const s = you.s + (to === p.b ? 0.7 : -0.7), way = nearest(p, you.x, you.z).way; if (s >= 0 && s <= p.long) aim = spotAt(p, s, 0, way); else { const e = spotAt(p, s < 0 ? 0 : p.long), k = s < 0 ? -1.5 : 1.5; aim = { x:e.x + e.ux * k, z:e.z + e.uz * k }; } } else { const r = you.room, o = p.a === r ? p.b : p.a, d = you.doorAt(r, o); aim = d; }
    you.step(DT, toward(you, aim.x, aim.z)); tick(DT); assert.equal(you.dark, 0, 'no moment of dark');
  }
  assert.fail(`${p.kind} from ${p.a} to ${p.b}: stuck at ${you.s?.toFixed(2)} of ${p.long.toFixed(2)} on the way to ${to}`);
}
const enter = (d, you, id, to) => { const r = d.rooms[id], w = wallsOf(r)[doorTo(r, to).wall], o = doorAt(r, doorTo(r, to)); you.enter(id); Object.assign(you, { x:o.x + w.nx * 0.9, z:o.z + w.nz * 0.9, look:Math.atan2(w.nx, w.nz) }); you.doorAt = (r, to) => { const room = d.rooms[r], door = doorTo(room, to), q = doorAt(room, door), v = wallsOf(room)[door.wall]; return { x:q.x - v.nx, z:q.z - v.nz }; }; you.events.length = 0; };

test('50 seeds: you can turn back at every metre, and you come out of the door that leads back', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const d = buildDungeon(seed, FLOORS), done = new Set(), you = createWalk(d, 0); for (const c of d.corridors) {
      const p = passageOf(d, c); if (!p || done.has(p.kind)) continue; done.add(p.kind); const [a, b] = seed % 2 ? [p.a, p.b] : [p.b, p.a];
      for (let m = 0; m < p.long; m += seed % 5 ? 2.5 : 1) { enter(d, you, a, b); along(you, p, b, () => you.passage && (a === p.a ? you.s : p.long - you.s) >= m); assert.equal(you.room, a, 'the last room'); assert.ok(you.near.length === 1 && you.near[0] === you.passage); along(you, p, a, () => !you.passage); assert.equal(you.room, a); assert.deepEqual(you.events.map(e => e.type), ['passage', 'back']); }
      enter(d, you, a, b); along(you, p, b, () => you.room === b); assert.ok(!you.passage && you.y === 0); assert.deepEqual(you.events.splice(0), [{ type:'passage', to:b }, { type:'enter', room:b, from:a }]);
      const o = doorAt(d.rooms[b], doorTo(d.rooms[b], a)); assert.ok(Math.hypot(o.x - you.x, o.z - you.z) < 1.2, 'out of the other door');
    }
    assert.equal(done.size, PASSAGES.length);
  }
});
test('doors are hung afresh behind you and before you: you still come out of them, at the same spot of the way', () => {
  const d = buildDungeon(43, FLOORS), you = createWalk(d, 0), turnDoors = id => { const r = d.rooms[id]; r.doors = placeDoors(r, r.doors.map(o => { const q = doorAt(r, o); return { to:o.to, dx:-q.x, dz:-q.z, soft:o.soft }; })); };
  for (const c of d.corridors.filter(c => !c.through).filter((_, i) => i % 9 === 0)) for (const back of [false, true]) {
    const p = passageOf(d, c), to = back ? p.a : p.b; enter(d, you, p.a, p.b); along(you, p, p.b, () => you.passage && you.s > p.long / 2); turnDoors(p.a); turnDoors(p.b); assert.ok(seatOf(d.rooms, you.passage, p.a).turn !== 0); const q = you.passage;
    along(you, q, to, () => !you.passage); assert.equal(you.room, to); const r = d.rooms[to], door = doorTo(r, back ? p.b : p.a), o = doorAt(r, door), w = wallsOf(r)[door.wall]; assert.ok(Math.hypot(o.x - you.x, o.z - you.z) < 1.2); assert.ok(-Math.sin(you.look) * w.nx - Math.cos(you.look) * w.nz > 0.7, 'and face into the room');
  }
});
test('walk from floor 1 to floor 3 while everything moves: dark only on stairs, and never more than two passages at once', () => {
  const d = buildDungeon(43, FLOORS), l = createLayers(d), you = createWalk(d, 0), ways = i => [...d.rooms[i].doors.map(o => o.to), ...(d.rooms[i].stair ? [d.rooms[i].stair.to] : [])], kindsSeen = new Set(); let dark = 0, most = 0;
  const route = goal => { const back = new Map([[you.room, null]]), q = [you.room]; for (const i of q) { if (goal(d.rooms[i])) { const out = []; for (let k = i; k !== you.room; k = back.get(k)) out.unshift(k); return out; } for (const n of ways(i)) if (!back.has(n) && d.rooms[n].floor >= d.rooms[i].floor) { back.set(n, i); q.push(n); } } };
  for (let t = 0; t < 900 && d.rooms[you.room].floor < 2; t += DT) {
    let aim = null; const r = d.rooms[you.room], next = route(o => o.floor === 2)[0]; if (you.passage) { const p = you.passage, to = p.a === next || p.b === next ? next : you.toward, way = nearest(p, you.x, you.z).way, s = you.s + (to === p.b ? 0.7 : -0.7), e = spotAt(p, s, 0, way), over = s < 0 ? s - 1 : s > p.long ? s - p.long + 1 : 0; aim = { x:e.x + e.ux * over, z:e.z + e.uz * over }; kindsSeen.add(p.kind); }
    else if (r.stair?.to === next) aim = r.stair; else { const door = doorTo(r, next), o = doorAt(r, door), w = wallsOf(r)[door.wall], off = (you.x - o.x) * w.ex + (you.z - o.z) * w.ez; aim = Math.abs(off) < 0.8 ? { x:o.x - w.nx, z:o.z - w.nz } : { x:o.x + w.nx * 1.5, z:o.z + w.nz * 1.5 }; if (r.stair && Math.hypot(r.stair.x - you.x, r.stair.z - you.z) < 2 && !you.going) aim = { x:you.x + (you.z - r.stair.z) + (you.x - r.stair.x), z:you.z - (you.x - r.stair.x) + (you.z - r.stair.z) }; }
    you.step(DT, toward(you, aim.x, aim.z)); l.step(DT); most = Math.max(most, you.near.length); if (you.dark) { assert.ok(d.rooms[you.room].stair && you.passage === null, 'dark only on a stair'); dark++; }
  }
  assert.equal(d.rooms[you.room].floor, 2); assert.ok(dark > 0); assert.ok(most === 2 && kindsSeen.size >= 1);
});

test('the room that shows is the one a door beside you leads to, and only one shows at a time', () => {
  const d = buildDungeon(43, FLOORS), you = createWalk(d, 0), p = passageOf(d, corridorOf(d, 0, d.rooms[0].doors[0].to)), [a, b] = [p.a, p.b]; enter(d, you, a, b); assert.equal(you.seen, a); along(you, p, b, () => you.passage); assert.ok(you.s < 0); assert.equal(you.seen, a, 'still on the threshold');
  along(you, p, b, () => you.s > 0.4); assert.equal(you.seen, b, 'straight on, with the door behind you'); you.look += 1.2; you.step(DT, {}); assert.equal(you.seen, a, 'a look to the side shows the door you came from'); you.look -= 1.2;
  along(you, p, b, () => you.s > p.long / 2); assert.equal(you.seen, b); you.look += Math.PI; you.step(DT, {}); assert.equal(you.seen, a, 'turned round'); you.look += Math.PI; along(you, p, b, () => !you.passage); assert.ok(you.seen === b && you.room === b);
});

test('who is on the way can be seen in the passage, where the map has them', () => {
  const d = buildDungeon(43, FLOORS), life = createLife(d, { metrics:METRICS }); let met = 0; for (let t = 0; t < 90; t++) {
    life.step(1); for (const a of life.up) { if (a.room !== null || a.stairs || a.fellAt !== null) continue; const p = passageOf(d, corridorOf(d, a.from, a.to)), me = thoseIn(life, p).find(o => o.actor === a), M = onMapOf(d.rooms, p), [x, y] = M.place(me.s, 0, me.way); met++;
      assert.ok(Math.hypot(x - a.x, y - a.y) < 13.1, 'near the spot on the curve'); assert.ok(nearest(p, me.x, me.z).far < 1e-6 && me.y <= 0); const way = wayBetween(d.rooms[p.a], d.rooms[p.b]), ends = [M.place(0), M.place(p.long)]; assert.ok(Math.hypot(ends[0][0] - way[0][0], ends[0][1] - way[0][1]) < 1e-6 && Math.hypot(ends[1][0] - way[3][0], ends[1][1] - way[3][1]) < 1e-6, 'its ends are on the doors'); }
  }
  assert.ok(met > 50, `${met} met`);
});
test('each kind is what it says, from the angles of its rooms', () => {
  for (let seed = 1; seed <= 12; seed++) { const d = buildDungeon(seed, FLOORS); for (const c of d.corridors) {
    const p = passageOf(d, c); if (!p) continue; const A = d.rooms[p.a], e = extAngle(A.sides), turns = p.line.slice(1, -1).map((v, i) => { const o = p.line[i], n = p.line[i + 2], a = Math.atan2(n.z - v.z, n.x - v.x) - Math.atan2(v.z - o.z, v.x - o.x); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI; });
    assert.deepEqual(p.peak, [e / 4, extAngle(d.rooms[p.b].sides) / 4]); assert.equal(p.kind === 'ring', !!p.twin); assert.equal(p.kind === 'sloping', p.drop > 0); assert.equal(p.kind === 'gallery', p.ribs.length > 0); assert.equal(p.kind === 'broken', p.falls.length === 1);
    if (p.kind === 'bent') { assert.ok(turns.some(t => near(t, e, 0.01)), `a corner of ${e}, not ${turns}`); assert.ok(turns.filter(t => t > 12).length <= 2, 'one or two corners'); } else if (p.kind !== 'ring') assert.ok(Math.max(0, ...turns) <= 25.1, 'no sharp corner');
    if (p.kind === 'narrow') assert.ok(p.wide <= 1.4 && p.high < kinds.straight.high); if (p.kind === 'sloping') assert.ok(near(Math.min(...p.line.map(v => v.y)), -p.drop)); if (p.kind === 'gallery') { const step = p.ribs[1] - p.ribs[0]; assert.ok(p.ribs.every((s, i) => near(s, p.ribs[0] + i * step))); assert.ok(p.windows.length); }
    if (p.twin) assert.ok(p.line[0].x === p.twin[0].x && p.line.at(-1).x === p.twin.at(-1).x, 'two ways to the same door');
  } }
});
test('no passages in a dungeon without a plan, nor for those who asked for the moment of dark', () => {
  const plain = buildDungeon(43); assert.ok(plain.corridors.every(c => passageOf(plain, c) === null)); assert.equal(createWalk(plain, 0).near.length, 0);
  const d = buildDungeon(43, FLOORS), was = JSON.stringify(d.rooms), you = createWalk(d, 0, { dark:true }), to = d.rooms[0].doors[0].to; enter(d, you, 0, to); let dark = 0; for (let i = 0; i < 60 && you.room === 0; i++) { you.step(DT, { ahead:1 }); dark = Math.max(dark, you.dark); assert.equal(you.passage, null); } assert.equal(you.room, to); assert.ok(dark > 0.9); assert.equal(JSON.stringify(d.rooms), was, 'and nothing has changed');
});
