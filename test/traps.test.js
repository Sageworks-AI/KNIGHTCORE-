/* Traps (core/traps.js): how many and where, a way round, the warning, that nobody dies of one, and that a room without any is as it was. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { battle } from '../core/battle.js';
import { FLOORS } from '../core/floors.js';
import { buildDungeon } from '../core/layers.js';
import { createLife } from '../core/life.js';
import { METRICS } from '../core/metrics.js';
import { furnish } from '../core/objects.js';
import { passageOf, spotAt } from '../core/passages.js';
import { doorAt, innerRadius, lairOf, wallsOf } from '../core/room.js';
import { TRAPS, badSpot, inTrap, pastTraps, setOff, trapsOf, trapsOn, wayRound } from '../core/traps.js';
import { createWalk } from '../core/walk.js';

const { traps:T } = METRICS, STEP = 1 / 60, all = [], roomsOf = d => d.rooms.filter(r => r.traps?.length); for (let s = 1; s <= 100; s++) all.push(buildDungeon(s, FLOORS));
const withOne = kind => { for (const d of all) for (const r of d.rooms) if (r.id && !r.stair && r.sides > 4) { const traps = trapsOf(r, { traps:[kind] }); if (traps.length) return { ...r, traps }; } };
const middle = t => { const a = (t.slice[0] + t.slice[1]) / 2 * Math.PI / 180, r = t.slice[1] - t.slice[0] >= 360 ? 0 : t.reach * 0.6; return { x:t.x + Math.cos(a) * r, z:t.z + Math.sin(a) * r }; };

test('in 100 dungeons traps are few, and never where they may not be', () => {
  let many = 0; for (const d of all) {
    const lair = lairOf(d.rooms.filter(r => r.floor === FLOORS.length - 1)).id;
    for (const f of d.floors) { const L = f.rooms.filter(r => r.traps?.length), ways = f.corridors.filter(c => !c.through); assert.ok(L.length <= f.rooms.length / 5); assert.ok(ways.filter(c => c.trap).length <= ways.length / 10); if (f.floor === 0) assert.equal(L.length + ways.filter(c => c.trap).length, 0); }
    for (const r of roomsOf(d)) { many++; assert.ok(r.id !== 0 && !r.stair && r.id !== lair); assert.ok(r.traps.length <= (r.floor >= FLOORS.length - 3 ? 2 : 1)); assert.ok(r.traps.every(t => FLOORS[r.floor].traps.includes(t.kind))); }
  }
  assert.ok(many > 100 * 10, `${many} rooms`); assert.ok(buildDungeon(5).rooms.every(r => !r.traps && !r.wish));
});

test('from every door there is a way round to every other, and it is one that can be walked', () => {
  let ways = 0; for (const d of all) for (const r of roomsOf(d)) {
    assert.ok(wayRound(r, r.traps), `${d.seed} ${r.name}`); const W = wallsOf(r), sills = r.doors.map(q => { const w = W[q.wall], p = doorAt(r, q); return { x:p.x + w.nx * 0.95, z:p.z + w.nz * 0.95 }; }); if (d.seed % 5) continue;
    for (const a of sills) for (const b of sills) if (a !== b) { const { way, to } = pastTraps(r, a, b); let p = a; ways++; for (const q of [...way, to]) { const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.1); for (let i = 0; i <= n; i++) assert.ok(!r.traps.some(t => inTrap(t, p.x + (q.x - p.x) * i / n, p.z + (q.z - p.z) * i / n, 0.3)), `${d.seed} ${r.name}`); p = q; } }
  }
  assert.ok(ways > 500, `${ways} ways`);
});

test('a page that grows, and a room whose doors are hung afresh, keep to the same rules', () => {
  const d = buildDungeon(8, FLOORS), life = createLife(d, { metrics:METRICS }); for (const [f, x, y] of [[1, 1, 0], [7, 1, 0], [8, -1, 0]]) life.reveal(f, x, y); assert.ok(d.pages.length > FLOORS.length);
  for (const p of d.pages) { const L = p.rooms.filter(r => r.traps?.length); assert.ok(L.length <= p.rooms.length / 5); for (const r of L) assert.ok(!r.stair && wayRound(r, r.traps)); }
  const r = roomsOf(d)[0], was = r.traps; furnish(r); assert.equal(r.traps, was); for (const w of wallsOf(r).keys()) { r.doors = r.doors.map(q => ({ ...q, wall:(q.wall + 1) % r.sides })); furnish(r); assert.ok(wayRound(r, r.traps), `turned ${w}`); }
});

test('every kind is seen for at least 0.8 seconds, strikes, and rests', () => {
  for (const kind of TRAPS) {
    const room = withOne(kind), t = room.traps[0], f = battle({ knights:['thorin'], monsters:[], seed:3, room, metrics:METRICS }), u = f.units[0], at = middle(t), seen = {}; assert.ok(t.warn >= 0.8 && t.every >= 5); let hurt = null;
    for (let i = 0; i < 60 * (t.warn + t.lasts + t.every + 0.5); i++) { u.x = at.x; u.z = at.z; u.slide = null; f.over = null; const life = u.life; f.step(STEP); const s = trapsOn(f)[0]; seen[s.is] = (seen[s.is] || 0) + STEP; if (hurt === null && (u.life < life || u.slow > 0)) hurt = seen.warn; if (seen.rest && s.is !== 'rest') break; }
    assert.ok(hurt >= 0.8 && hurt >= t.warn - 0.05, `${kind} hurt after ${hurt}`); assert.ok(seen.rest >= t.every - 0.05, kind);
  }
});

test('knights and monsters are both hurt, wherever a push has put them, and nobody dies of it', () => {
    for (const kind of TRAPS) for (const [side, def] of [['knights', 'thorin'], ['monsters', 'cairn']]) for (const life of [1, 0.12, 0.004]) {
    const room = withOne(kind), t = room.traps[0], at = middle(t), f = battle({ knights:side === 'knights' ? [def] : [], monsters:side === 'monsters' ? [def] : [], seed:9, room, metrics:METRICS }), u = f.units[0]; u.life = u.max * life; const from = u.life; let caught = 0, slowed = false;
    for (let i = 0; i < 60 * 40; i++) { u.x = at.x; u.z = at.z; f.over = null; f.step(STEP); caught += f.events.splice(0).filter(e => e.type === 'caught').length; slowed ||= u.slow > 0; assert.ok(u.alive && u.life > 0, `${kind} ${side}`); }
    if (kind === 'frost') assert.ok(slowed); else assert.ok(caught > 0, `${kind} ${side}`); if (life === 1 && kind !== 'frost') assert.ok(u.life < from); assert.ok(u.life >= Math.min(from, u.max * T.leave) - 1e-9);
  }
});

test('the same seed gives the same traps and the same fight, and a room without traps the fight it always gave', () => {
  const pick = d => JSON.stringify([d.rooms.map(r => r.traps), d.pages.flatMap(p => p.corridors.map(c => c.trap))]); assert.equal(pick(buildDungeon(17, FLOORS)), pick(all[16]));
  const play = room => { const f = battle({ knights:['thorin', 'sigrid', 'kara'], monsters:['loom', 'cairn', 'silt'], seed:21, room, version:'v2' }); while (!f.over && f.time < 60) { f.step(STEP); f.events.length = 0; } return JSON.stringify([f.time, f.s, f.units.map(u => [u.x, u.z, u.life])]); };
  const room = roomsOf(all[4])[0], { traps, wish, ...bare } = room; assert.equal(play(room), play(structuredClone(room))); assert.equal(play(bare), play({ ...bare, traps:[] })); assert.notEqual(play(room), play(bare));
});

test('monsters walk round the traps of their floor, and a knight round one it has seen', () => {
  const d = all[4], life = createLife(d, { metrics:METRICS }); let set = 0, went = 0;
  for (let t = 0; t < 240; t += 0.5) { life.step(0.5); for (const p of life.awake) for (const r of p.rooms) { const s = life.scenes[r.id]; for (const e of s.events.splice(0)) if (e.type === 'trap' && !s.hot && e.u.side === 'monsters') set++; if (r.traps?.length && !s.hot) for (const u of s.units) if (u.side === 'monsters' && u.moving) went++; } }
  assert.ok(went > 100 && set <= 2, `${went} steps seen, ${set} set off`);
  const r = roomsOf(d).find(r => r.traps[0].slice[1] - r.traps[0].slice[0] >= 360), t = r.traps[0], l = t.reach + 1, n = Math.hypot(t.x, t.z), ux = -t.z / n, uz = t.x / n, { way, to } = pastTraps(r, { x:t.x + ux * l, z:t.z + uz * l }, { x:t.x - ux * l, z:t.z - uz * l }); assert.ok(way.length > 0 && !badSpot(r, to.x, to.z)); assert.ok(innerRadius(r) > 2);
});

test('a visitor sets a trap off and is told so, in a room and in a passage', () => {
  const d = all[4], r = roomsOf(d)[0], you = createWalk(d, r.id), life = createLife(d, { metrics:METRICS }), t = r.traps[0], at = middle(t); life.visit(r.id); you.events.length = 0; Object.assign(you, at); you.step(STEP); you.step(STEP);
  assert.deepEqual(you.events.splice(0), [{ type:'trap', room:r.id, kind:t.kind, n:0 }]); assert.ok(life.trip(r.id, 0)); assert.ok(!life.trip(r.id, 0)); life.step(t.warn + 0.1); assert.equal(trapsOn(life.scenes[r.id])[0].is, 'on');
  let ways = 0, told = false; for (const d of all.slice(0, 25)) for (const c of d.pages.flatMap(p => p.corridors)) if (c.trap) {
    const p = passageOf(d, c); if (!p?.traps.length) continue; ways++; const [t] = p.traps; assert.ok(['falling', 'blade', 'spikes'].includes(t.kind) && t.warn >= 0.8);
    for (let s = t.at - 3; s < t.at + 3; s += 0.1) { const q = spotAt(p, s, -t.side * (p.wide / 2 - 0.35)); assert.ok(!inTrap(t, q.x, q.z), `${d.seed} ${p.kind}`); }        // there is room past it
    if (told || p.wide < 1.6) continue; told = true; const y = createWalk(d, p.a), q = spotAt(p, t.at, t.side * Math.max(0, p.wide / 2 - 0.75)); y.passage = p; y.x = q.x; y.z = q.z; y.near = [p]; y.step(STEP); const [e] = y.events.splice(0); assert.deepEqual([e.type, e.room, e.kind], ['trap', null, t.kind]); assert.equal(y.trapsOf(p)[0].is, 'warn'); for (let i = 0; i < 60 * t.warn + 2; i++) y.step(STEP); assert.equal(y.trapsOf(p)[0].is, 'on'); assert.ok(!setOff(y.trapsOf(p)[0]));
  }
  assert.ok(told && ways > 30, `${ways} passages`);
});
