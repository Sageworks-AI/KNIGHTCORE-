// Sizes, limbs, frenzy, the hunt for the weakest, killing blows, marks that meet, and rooms that grow.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { battle } from '../core/battle.js';
import { decide, weakness } from '../core/beasts.js';
import { buildDungeon } from '../core/layers.js';
import { createLife } from '../core/life.js';
import { areaOfSlice, bandsOf, ceilingAt, headOf, inSlice, moveFor, ownSlice, sizeFor, sliceAt } from '../core/measure.js';
import { METRICS as M } from '../core/metrics.js';
import { makePassage, makeRoom } from '../core/room.js';
import { CORES, KNIGHTS, MONSTERS, byId } from '../core/roster.js';
import { goldenBeast } from '../tools/golden.js';

const near = (a, b, e = 1e-6) => assert(Math.abs(a - b) < e, `${a} is not ${b}`), SIDES = [3, 4, 5, 6, 7, 8];
const duel = (id, knight = 'thorin', o = {}) => { const b = battle({ seed:3, metrics:M, ...o }), m = b.add(byId[id], 'monsters', 0, 0, o.size), k = b.add(byId[knight], 'knights', m.r + 1.5, 0); b.pairAt = 1e9; m.lock = k; k.lock = m; m.dir = 0; return { b, m, k }; };

const golden = JSON.parse(readFileSync(new URL('../data/golden-metrics.json', import.meta.url)));
for (const f of golden.fights) test(`the same seed gives the same fight, with metrics: ${f.knights} v ${f.monsters}, seed ${f.seed}`, () => assert.deepEqual(JSON.parse(JSON.stringify(goldenBeast(f.knights, f.monsters, f.seed))), f));

test('everybody has a body, and every monster its moves, skills, sequence and aura', () => {
  for (const d of [...KNIGHTS, ...MONSTERS]) assert(M.bodies[d.id].tall > 0, d.id);
  for (const d of MONSTERS) { const B = M.beasts[d.id], ids = [...d.attacks, ...B.skills].map(a => a.id); assert(M.tempos[B.tempo] && CORES[d.core] && M.balance[d.set]); assert(B.basics.length >= 3 && B.skills.length >= 2, d.id);
    for (const n of B.basics) assert(moveFor(M, d.id, n, 0), `${d.id} has a limb for ${n}`); for (const n of B.frenzy) assert(M.moves[n] || ids.includes(n), `${d.id} ${n}`); assert.equal(new Set(ids).size, ids.length, d.id); }
  assert.equal(new Set(MONSTERS.map(d => M.auras[d.id].form)).size, MONSTERS.length, 'no two auras move alike');
});
test('limbs on the floor share all of it: no gap, no overlap', () => {
  for (const d of MONSTERS) for (const air of [false, true]) { const B = M.bodies[d.id], L = B.limbs.filter(l => (l.kind === 'jaw' || l.kind === 'wing') === air); if (air || L.length < 4) continue;
    near(L.reduce((n, l) => { const [a, b] = ownSlice(B, l); return n + b - a; }, 0), 360); }
});
test('a limb that reaches further covers the same floor with a smaller angle', () => {
  for (const d of MONSTERS) for (const k of [0.7, 1, 1.6]) { const B = M.bodies[d.id], q = bandsOf(M, d.id, k); assert(q.stand < q.close && q.close < q.mid && (!q.far || q.far >= q.mid), d.id);
    for (const l of B.limbs) { const own = sliceAt(M, d.id, l, q.close, k), mid = sliceAt(M, d.id, l, q.mid, k); assert(mid[1] - mid[0] < own[1] - own[0]); if (mid[1] - mid[0] > 14.01) near(areaOfSlice(own, q.close), areaOfSlice(mid, q.mid), 1e-6); } }
});
test('a spider strikes what is behind it without turning, and only there', () => {
  const { b, m, k } = duel('loom', 'thorin', { size:1.2 }); k.x = -(m.r + 1); k.z = -0.9; m.rest = 0; m.plain = 0; b.rand = () => 0.4; m.endCool = 99; assert(decide(b, m, k, b.gap(m, k)));
  assert(m.act.sk.plain && Math.abs(m.dir) < 1e-9); const at = Math.atan2(k.z, k.x) * 180 / Math.PI; assert(inSlice(m.act.sk.slice, at, 25)); assert(!inSlice(m.act.sk.slice, 0)); assert(b.inside(m, m.act.sk, k)); k.x *= -1; assert(!b.inside(m, m.act.sk, k));
});
test('size: spiders from a cat to a carriage, bigger ones slower, longer and harder to kill, and Ashmaw towers', () => {
  const lo = sizeFor(M.bodies.loom, 0), hi = sizeFor(M.bodies.loom, 0.9999), a = duel('loom', 'kara', { size:lo }).m, c = duel('loom', 'kara', { size:hi }).m; assert(hi / lo > 3);
  assert(c.top > 4 && a.top < 1.3); assert(c.max > a.max && c.stats.speed < a.stats.speed && c.bands.close > a.bands.close && c.r > a.r); assert(duel('ashmaw').m.top > 5.8); assert(c.end && !a.end, 'only a great spider can end a life');
});
test('overload: a boss hurt too fast goes into a frenzy, works through its sequence, and is spent', () => {
  const { b, m, k } = duel('ashmaw'); k.life = k.max = 1e6; b.wound(k, m, m.max * 0.14, null); assert(m.frenzy && b.events.some(e => e.type === 'frenzy')); let hits = 0, spent = 0;
  for (let t = 0; t < 14 && !spent; t += 1 / 60) { b.step(1 / 60); for (const e of b.events.splice(0)) { if (e.type === 'cast' && e.u === m) hits++; if (e.type === 'spent') spent++; } } assert(hits >= 4, `${hits} attacks`); assert(spent && m.opened > 0);
  const q = duel('ashmaw'); for (let i = 0; i < 40; i++) { q.b.wound(q.k, q.m, q.m.max * 0.005, null); for (let j = 0; j < 60; j++) q.m.heat *= 1 - 0.09 / 60; } assert(!q.m.frenzy || q.m.phase, 'slow damage leaks away');
});
test('the pack marks the weakest knight and comes together', () => {
  const b = battle({ knights:['ragnar', 'freya', 'eira'], monsters:['leech', 'leech', 'leech'], seed:5, metrics:M }); b.time = 5; for (const u of b.units) if (u.side === 'knights') u.life = u.max; const v = b.units[1]; v.life = v.max * 0.2; assert.equal(b.units.slice(0, 3).sort((p, q) => weakness(b, q) - weakness(b, p))[0], v);
  b.step(1 / 60); const e = b.events.find(e => e.type === 'mark'), pack = b.units.filter(u => u.hunt); assert.equal(e?.on, v); assert(pack.length >= 1 && pack.length <= M.cull.hunters); for (const m of pack) assert.equal(m.lock, v); if (pack.length === 2) assert.notEqual(pack[0].hunt.side, pack[1].hunt.side);
});
test('a killing blow kills, can be stepped out of, can be broken, and takes long to come back', () => {
  for (const clear of [false, true]) { const { b, m, k } = duel('watcher', 'thorin'); k.x = 3; k.rest = 99; m.r = 0.5; b.rand = () => clear ? 0 : 0.999; m.endCool = 0; b.use(m, m.end); m.endCool = m.end.cool; k.life = k.max; k.stats = { ...k.stats, dodge:0 };
    const ev = []; for (let t = 0; t < 4 && k.alive; t += 1 / 60) { k.want = null; k.rest = 99; b.step(1 / 60); ev.push(...b.events.splice(0)); } assert.equal(k.alive, clear, clear ? 'got clear' : 'did not'); assert.equal(ev.some(e => e.type === 'ended'), !clear); assert(m.endCool > 40); }
  const { b, m, k } = duel('watcher'); b.use(m, m.end); b.wound(k, m, m.max * 0.12, null); assert(!m.act && m.spent > 2 && b.events.some(e => e.type === 'endbroken'));
});
test('the weak ones are quick and hit lightly, the hunters are quick and hit hard, the titan is slow', () => {
  const v = id => { const m = duel(id, 'thorin', { size:1 }).m; return { walk:m.stats.speed / byId[id].speed, force:m.tempo.power, strike:m.tempo.strike }; }, sw = v('squall'), hu = v('silt'), ti = v('cairn'); assert(sw.walk > 1.2 && hu.walk > 1.2 && ti.walk < 1.1); assert(hu.force > sw.force * 1.3 && ti.force > hu.force); assert(ti.strike < hu.strike);
});
test('marks that meet become something else, and struck again they get worse', () => {
  const b = battle({ seed:1, metrics:M }); b.mark('fire', 0, 0, 1); assert.equal(b.mark('ice', 0.3, 0, 1).kind, 'steam'); assert.equal(b.marks.length, 1); b.mark('lightning', 5, 0, 1); assert.equal(b.mark('water', 5, 0, 1).kind, 'live');
  const d = b.mark('dent', -5, 0, 1, { force:2 }); b.mark('dent', -5, 0, 1, { force:2 }); assert.equal(d.wear, 4); for (const k of Object.values(M.reactions)) assert(M.marks[k], k);
});
test('rooms: the narrower the corner the taller, people are small in all of them, and a big monster lifts the ceiling', () => {
  const H = SIDES.map(sides => headOf(M, makeRoom({ sides }))); H.forEach((h, i) => { if (i) assert(h.rest < H[i - 1].rest); assert(h.people < 0.31, SIDES[i] + ' sides'); near(h.lift, h.own, 1e-6); });
  for (const sides of SIDES) { const room = makeRoom({ sides }), h = headOf(M, room, 5.92); assert(h.height >= 5.92 * 1.5 && h.height <= M.rooms.most); assert(h.lift >= h.own - 1e-9); for (let a = 0; a < 6.3; a += 0.3) for (const r of [0, 2, 4]) { const y = ceilingAt(M, room, h.height, Math.cos(a) * r, Math.sin(a) * r); assert(y > 2 && y <= h.height + 1e-9); } }
  const b = battle({ knights:['thorin'], seed:1, metrics:M, room:makePassage() }), low = b.height; b.add(byId.ashmaw, 'monsters', 3, 0); for (let i = 0; i < 180; i++) b.settle(1 / 60); assert(b.height > low + 1.5); b.units.pop(); b.settle(1); assert(b.height > low, 'and settles slowly');
});
test('without metrics nothing new happens', () => {
  const b = battle({ knights:['thorin', 'freya'], monsters:['ashmaw'], seed:4 }); for (let i = 0; i < 1200; i++) b.step(1 / 60); assert(!b.events.some(e => ['impact', 'frenzy', 'mark', 'end', 'spent', 'react'].includes(e.type))); assert.equal(b.height, b.room.height); assert(b.marks.every(m => m.wear === undefined));
});
test('a living dungeon with metrics: three minutes, sizes differ, the lair is the tallest, everybody stays on the numbers', () => {
  const life = createLife(buildDungeon(43), { metrics:M }), kinds = {}; for (let t = 0; t < 180; t += 0.5) { life.step(0.5); for (const s of life.scenes) for (const e of s.events.splice(0)) kinds[e.type] = (kinds[e.type] || 0) + 1; }
  for (const a of life.actors) assert(isFinite(a.x + a.y + a.unit.life), a.def.id); const looms = life.actors.filter(a => a.side === 'monsters').map(a => a.unit.size); assert(new Set(looms).size > 5); if (life.lair >= 0 && life.actors.some(a => a.def.boss && a.fellAt === null)) assert(life.scenes[life.lair].height > 8.9); assert(kinds.impact > 0, JSON.stringify(kinds));
});

test('a limb never hurts anybody outside its slice or past its reach', () => {
  let hits = 0;
  for (const monsters of [['loom', 'cairn', 'squall'], ['silt', 'coil', 'watcher'], ['leech', 'leech', 'leech'], ['ashmaw']]) for (const seed of [31, 62, 93]) {
    const b = battle({ knights:['thorin', 'sigrid', 'kara'], monsters, seed, metrics:M }), blow = b.blow.bind(b);
    b.blow = (u, v, x, els, sk) => {
      if (sk && sk.slice) {
        const d = Math.hypot(v.x - u.x, v.z - u.z), at = (Math.atan2(v.z - u.z, v.x - u.x) - u.dir) * 180 / Math.PI, half = Math.asin(Math.min(1, v.r / d)) * 180 / Math.PI; hits++;
        assert(d - v.r <= sk.range[1] + 1e-6, `${u.def.id} ${sk.id} reaches ${d - v.r}`); assert(d < v.r + 0.1 || inSlice(sk.slice, at, half + 1e-6), `${u.def.id} ${sk.id} hits at ${at}`);
      }
      return blow(u, v, x, els, sk);
    };
    while (!b.over && b.time < 40) { b.step(1 / 30); b.events.length = 0; }
  }
  assert(hits > 100, `${hits} blows with a limb were looked at`);
});

test('steep cuts always fall, and stay in front of the limb', () => {
  for (const d of MONSTERS) for (const name of M.beasts[d.id].basics) for (const way of [1, -1]) {
    const m = moveFor(M, d.id, name, 0, 1, way), c = m.cuts && m.cuts[0]; if (!c) continue;
    if (Math.abs(c.roll) > 60) assert(c.from > 0 && c.to < 0 && c.from <= 80, `${d.id} ${name}: ${c.from} to ${c.to}`); else assert.equal(Math.sign(c.from), way, `${d.id} ${name} goes either way`);
  }
});

test('a limb lands where its slice is, also behind the body', () => {
  const { b, m, k } = duel('ashmaw'); b.events.length = 0; const sk = moveFor(M, 'ashmaw', 'lash', 180, m.size); k.x = m.x - m.r - 2;
  b.use(m, sk, true); for (let i = 0; i < 90; i++) b.step(1 / 30);
  const e = b.events.find(q => q.type === 'impact' && q.sk.id === 'lash'); assert(e, 'it lands'); assert(e.x < m.x - 1, `behind it, not at ${e.x}`);
});
