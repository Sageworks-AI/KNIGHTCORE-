// Cleared rooms: which ones count, going back to them, saving them, and that keeping the list changes nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FLOORS } from '../core/floors.js';
import { buildDungeon } from '../core/layers.js';
import { createLife } from '../core/life.js';
import { doorAt, innerRadius, makeRoom, wallsOf } from '../core/room.js';
import { createWalk } from '../core/walk.js';
import { createWaypoints, markOf } from '../core/waypoints.js';

const state = life => JSON.stringify([life.time, life.field.pages.map(p => [p.floor, p.px, p.py, p.asleep]), life.field.rooms.map(r => [r.x, r.y, r.doors, r.stair?.open, r.traps]), life.actors.map(a => [a.def.id, a.room, a.from, a.to, a.t, a.x, a.y, a.unit.life]), life.scenes.map(s => [s.time, s.hot, s.marks.length])]);
/** Everybody gone, and then one knight against one monster in this room, of whom only one side can stand. */
function fight(life, id, side) {
  for (const a of life.actors) if (a.room !== null) { life.scenes[a.room].depart(a.unit); a.room = null; a.fellAt = life.time; a.backAt = 1e9; }
  for (const s of ['knights', 'monsters']) { const a = life.actors.find(a => a.side === s && !a.def.boss), u = a.unit; Object.assign(u, { alive:true, life:s === side ? u.max : 1 }); a.fellAt = null; a.room = id; life.scenes[id].enter(u, s === 'knights' ? -1 : 1, 0); }
  life.scenes[id].hot = true; for (let i = 0; i < 600 && life.fighting(id); i++) { life.step(0.1); const loser = life.scenes[id].units.find(u => u.side !== side); if (loser?.alive) loser.life = Math.min(loser.life, 1); const other = life.scenes[id].units.find(u => u.side === side); if (other) other.life = other.max; }
  assert.ok(!life.fighting(id), 'the fight has ended');
}
// one life for most of the checks: six minutes of the plain dungeon 43, and then a fight on each of two far pages
const dungeon = buildDungeon(43), life = createLife(dungeon), ways = createWaypoints(life), wins = [];
for (let t = 0; t < 720; t++) { life.step(0.5); wins.push(...life.events.splice(0).filter(e => e.type === 'won')); for (const p of life.awake) for (const r of p.rooms) life.scenes[r.id].events.length = 0; }
for (const [floor, x, y] of [[1, 0, -2], [2, 2, 1]]) { const { id } = life.reveal(floor, x, y).rooms[4]; life.visit(id); fight(life, id, 'knights'); wins.push(...life.events.splice(0).filter(e => e.type === 'won')); } life.visit(null);

test('a room is cleared when the knights stand at the end, once, in the order they were won', () => {
  const first = []; for (const e of wins) if (e.side === 'knights' && !first.some(c => c.id === e.room)) first.push({ id:e.room, floor:dungeon.rooms[e.room].floor, at:e.at }); assert.ok(first.length > 3); assert.deepEqual(ways.cleared, first);
});
test('a room won by monsters is not cleared, and a cleared one stays so', () => {
  const life = createLife(buildDungeon(7)), ways = createWaypoints(life), id = 12; fight(life, id, 'monsters'); assert.ok(!ways.has(id)); assert.equal(ways.cleared.length, 0);
  fight(life, id, 'knights'); assert.ok(ways.has(id)); const { at } = ways.cleared[0]; fight(life, id, 'monsters'); fight(life, id, 'knights'); assert.deepEqual(ways.cleared, [{ id, floor:life.field.rooms[id].floor, at }]);
});
test('it hears of a fight that no longer fitted into the list of events', () => {
  const life = createLife(buildDungeon(7)), ways = createWaypoints(life); while (life.events.length < 200) life.events.push({}); fight(life, 12, 'knights'); assert.equal(life.events.length, 200); assert.ok(ways.has(12));
});
test('an uncleared room is refused, with a reason, and nobody moves', () => {
  const id = dungeon.rooms.find(r => !ways.has(r.id)).id, you = createWalk(dungeon, 0), was = JSON.stringify(you), may = ways.travel(you, id); assert.equal(may.yes, false); assert.ok(may.why.includes(dungeon.rooms[id].name)); assert.equal(JSON.stringify(you), was);
  for (const none of [-1, 1e6, null, undefined, 'x']) assert.match(ways.can(none).why, /no such room/);
});
test('it goes across floors, with every stair shut, and onto a page that sleeps', () => {
  const you = createWalk(dungeon, 0), other = ways.cleared.find(c => c.floor > 0), pageOf = id => dungeon.pages[dungeon.rooms[id].page], asleep = ways.cleared.find(c => pageOf(c.id).asleep); assert.ok(other && asleep, 'there are such rooms');
  const open = dungeon.stairs.map(s => s.open); for (const s of dungeon.stairs) s.open = false; for (const r of dungeon.rooms) if (r.stair) r.stair.open = false;
  assert.deepEqual(ways.travel(you, other.id), { yes:true }); assert.equal(you.room, other.id); assert.deepEqual(you.events.splice(0), [{ type:'enter', room:other.id, from:null }]); dungeon.stairs.forEach((s, i) => { s.open = open[i]; });
  ways.travel(you, asleep.id); assert.ok(!pageOf(asleep.id).asleep, 'it woke'); assert.equal(you.room, asleep.id); ways.travel(you, ways.cleared.find(c => pageOf(c.id).index < 3).id); assert.ok(pageOf(asleep.id).asleep, 'and sleeps again when you have gone'); life.visit(null);
});
test('it goes out of a passage and breaks off a way through a stair', () => {
  const d = buildDungeon(43, FLOORS), life = createLife(d), ways = createWaypoints(life), you = createWalk(d, 0), r = d.rooms[0], o = doorAt(r, r.doors[0]), w = wallsOf(r)[r.doors[0].wall]; assert.equal(ways.load({ seed:43, floors:10, plan:FLOORS.map(F => F.id), cleared:[{ floor:9, tile:[0, 0], room:3, at:0 }] }), 1); const { id } = ways.cleared[0];
  Object.assign(you, { x:o.x + w.nx * 0.9, z:o.z + w.nz * 0.9, look:Math.atan2(w.nx, w.nz) }); for (let i = 0; i < 40 && !you.passage; i++) you.step(0.05, { ahead:1 });
  assert.ok(you.passage, 'you are in a passage'); you.step(0.3, { ahead:1 }); ways.travel(you, id); assert.equal(you.passage, null); assert.equal(you.y, 0); assert.equal(you.room, id); assert.equal(you.toward, id);
  you.enter(0); you.going = { to:5, t:0.3 }; you.dark = 0.9; ways.travel(you, id); for (let i = 0; i < 30; i++) you.step(0.1); assert.equal(you.room, id); assert.equal(you.dark, 0);
});
test('a saved list opens the same rooms where the pages were found in another order', () => {
  const saved = JSON.parse(JSON.stringify(ways.save())), other = buildDungeon(43), l2 = createLife(other); assert.ok(!/"id"/.test(JSON.stringify(saved))); for (const p of [...dungeon.pages].reverse()) if (p.px || p.py) l2.reveal(p.floor, p.px, p.py);
  const w2 = createWaypoints(l2); assert.equal(w2.load(saved), ways.cleared.length); assert.equal(w2.load(saved), 0, 'twice is once'); let moved = 0;
  ways.cleared.forEach((c, i) => { const a = dungeon.rooms[c.id], b = other.rooms[w2.cleared[i].id]; moved += a.id !== b.id; assert.deepEqual([b.name.replace(/ \d+$/, ''), b.floor, b.sides, b.seed, w2.cleared[i].at], [a.name.replace(/ \d+$/, ''), a.floor, a.sides, a.seed, c.at]); }); assert.ok(moved, 'some of them have another id here'); assert.deepEqual(w2.save(), saved);
  const bare = createLife(buildDungeon(43)), w3 = createWaypoints(bare); assert.equal(bare.field.pages.length, 3); w3.load(saved); assert.ok(bare.field.pages.length > 3, 'pages that were not there are opened'); assert.deepEqual(w3.save(), saved);
});
test('a list from another dungeon is refused, and places that do not exist are left out', () => {
  const saved = ways.save(), fresh = () => createWaypoints(createLife(buildDungeon(43))); for (const bad of [null, {}, { ...saved, seed:44 }, { ...saved, floors:10 }, { ...saved, plan:['square'] }, { ...saved, cleared:3 }]) assert.throws(() => fresh().load(bad), /another dungeon/);
  assert.equal(fresh().load({ ...saved, cleared:[null, {}, { floor:9, tile:[0, 0], room:0 }, { floor:0, tile:[1e9, 0], room:0 }, { floor:0, tile:[0, 0], room:999 }, { floor:0, tile:[0, 0], room:-1 }, { floor:0, tile:[0, 0], room:'1' }] }), 0);
});
test('until somebody travels, nothing in the dungeon is changed by it', () => {
  const run = on => { const life = createLife(buildDungeon(43)), ways = on && createWaypoints(life); for (let t = 0; t < 100; t++) { life.step(2); life.events.length = 0; if (on) { ways.can(t); ways.save(); } } return { life, ways, now:state(life) }; };
  const a = run(false), b = run(true); assert.ok(b.ways.cleared.length > 1, 'there was something to keep'); assert.equal(a.now, b.now);
});
test('the mark is the polygon of the room, with its outside angle at every corner, and clear of the walls', () => {
  for (let sides = 3; sides <= 8; sides++) { const room = makeRoom({ sides, turn:0.4 }), L = markOf(room), way = ([a, b]) => Math.atan2(b[1] - a[1], b[0] - a[0]); assert.equal(L.length, sides);
    L.forEach((l, i) => { const turn = (way(L[(i + 1) % sides]) - way(l) + Math.PI * 4) % (Math.PI * 2) * 180 / Math.PI; assert.ok(Math.abs(turn - room.exterior) < 1e-6); for (const [x, z] of l) assert.ok(Math.hypot(x, z) < innerRadius(room)); }); }
});
