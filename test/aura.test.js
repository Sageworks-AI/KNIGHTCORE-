// The knights' aura: its shells, waste, edge and hidden angles. Watching a fight never changes it.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../core/aura.js';
import { battle } from '../core/battle.js';
import * as R from '../core/roster.js';

const seeded = s => () => (s = Math.imul(s ^ s >>> 15, 0x2C1B3C6D) + 0x6D2B79F5 | 0, ((s ^ s >>> 12) >>> 0) / 4294967296);
const all = f => { for (const nature in A.NATURES) for (const essence in A.ESSENCES) f(nature, essence); };

test('stages open one shell at a time, from the skin outwards', () => {
  assert.deepEqual([0, 24, 25, 50, 75, 99, 100].map(A.stageOf), [0, 0, 1, 2, 3, 3, 4]);
  all((nature, essence) => { const L = A.layers(A.fighter({ nature, essence }, { aura:100 })); assert.equal(L.length, 4);
    for (let i = 1; i < 4; i++) assert(L[i].blade > L[i - 1].blade && L[i].body > L[i - 1].body && L[i].round > L[i - 1].round); });
});
test('waste falls with mastery, rises with aura, and is nothing at absolute mastery', () => {
  for (let m = 0; m < 1; m += 0.1) { assert(A.wasteOf(80, m) > A.wasteOf(80, m + 0.1)); assert(A.wasteOf(90, m) > A.wasteOf(40, m)); }
  assert.equal(A.wasteOf(100, 1), 0); assert.equal(A.forceOf(90, 0), 1.8); assert.equal(A.forceOf(90, 1), 1);
});
test('at absolute mastery every aura has exactly the shape of the sword', () => {
  const plain = JSON.stringify(A.bladeShell(A.fighter({ nature:'life', essence:'water', mastery:1 }, { aura:100 }), A.layers(A.fighter({ nature:'life', essence:'water' }, { aura:100 }))[2], 1.2, 0.05, 3));
  for (const nature of ['life', 'divine']) for (const essence in A.ESSENCES) { const a = A.fighter({ nature, essence, mastery:1 }, { aura:100 });      // the two natures with hug 1
    assert.equal(JSON.stringify(A.bladeShell(a, A.layers(a)[2], 1.2, 0.05, 9)), plain); }
  all((nature, essence) => { const a = A.fighter({ nature, essence, mastery:1 }, { aura:100 }), r = seeded(4); for (let i = 0; i < 300; i++) assert.equal(A.spill(a, 1.5, 1 / 60, r).length, 0); });
});
test('low mastery tears the edge and spills, for every aura', () => all((nature, essence) => {
  const a = A.fighter({ nature, essence, mastery:0.1 }, { aura:80 }), L = A.layers(a)[1], on = A.bladeShell(a, L, 1.2, 0.05, 1.3), off = A.bladeShell({ ...a, waste:0 }, L, 1.2, 0.05, 1.3);
  assert(Math.max(...on.map((p, i) => Math.abs(p[1] - off[i][1]))) > 0.01, nature + ' ' + essence);
  let n = 0; const r = seeded(9); for (let i = 0; i < 60; i++) n += A.spill(a, 1.5, 1 / 60, r).length; assert(n > 8, 'spills');
}));
test('each essence keeps its meaning', () => {
  const E = A.ESSENCES, xs = [...Array(400)].map((_, i) => i * 0.017), sum = (f) => xs.reduce((n, x) => n + f(x), 0);
  assert(xs.every(x => E.void.edge(x, 1) < 0), 'void only takes'); assert(E.fire.up > 0.5 && E.fire.spill.vy > 1, 'fire climbs'); assert(E.water.spill.g > 0, 'water falls');
  const change = (id, dt) => sum(x => Math.abs(E[id].edge(x, 1.02 + dt) - E[id].edge(x, 1.02)));
  assert(change('ice', 0.2) < change('water', 0.2) / 5, 'ice stays'); assert.equal(change('lightning', 0.05), 0, 'lightning waits'); assert(change('lightning', 0.2) > 20, 'and leaps');
  const d = A.fighter({ nature:'divine', essence:'fire', mastery:0 }, { aura:60 }), S = A.bladeShell(d, A.layers(d)[1], 1.2, 0.05, 2); for (let i = 0; i < S.length / 2; i++) assert(Math.abs(S[i][1] + S[S.length - 1 - i][1]) < 1e-9, 'divine is alike on both sides');
});
test('no edge is ever wild or broken', () => all((nature, essence) => { const a = A.fighter({ nature, essence }); for (let i = 0; i < 1500; i++) { const e = A.edge(a, i * 0.013, i * 0.031); assert(Number.isFinite(e) && Math.abs(e) < 3, `${nature} ${essence} ${e}`); } }));
test('hidden angles ride on the engine\'s own cuts', () => {
  const cuts = [...Object.values(R.BASICS).map(b => b.cut), ...R.KNIGHTS.flatMap(k => R.activesOf(k).flatMap(s => R.cutsOf(k, s)))]; assert(cuts.length > 25);
  for (const c of cuts) { assert(A.PATTERNS[A.patternOf(c)]);
    const master = A.fighter('kara', { mastery:1, aura:100 }), novice = A.fighter('kara', { mastery:0.1, aura:100 });
    for (let i = 0; i <= A.STEPS; i++) { const f = A.follow(master, c, i / A.STEPS), g = A.follow(novice, c, i / A.STEPS); assert.equal(f.step, i); assert.equal(f.behind, 0);
      const lo = Math.min(c.from, c.to), hi = Math.max(c.from, c.to); assert(c.thrust || g.aura >= lo - 1e-9 && g.aura <= hi + 1e-9, 'aura never leaves the path'); }
    if (!c.thrust) assert(A.follow(novice, c, 0.5).behind > 10, 'a novice\'s aura is late');
    assert.equal(A.follow(novice, c, 0).behind, 0); }
  assert.equal(A.follow(A.fighter('kara'), cuts[0], 0.5).force, 1);
});
test('the body has fifty angles that lean to the blade', () => {
  const a = A.fighter('thorin', { aura:100, mastery:1 }), L = A.layers(a)[3], still = A.bodyAngles(a, L, () => 0.4, 1, 2), cut = A.bodyAngles(a, L, () => 0.4, 1, 2, { toward:0, force:1 });
  assert.equal(still.length, 50); assert(cut[0].r > still[0].r + 0.3); assert.equal(cut[25].r, still[25].r);
  const half = A.bodyAngles(a, L, () => 0.4, 1, 2, { rise:45 }); assert(half.some(x => x.lit) && half.some(x => !x.lit)); assert(still.every(x => x.lit));
});
test('reading a fight never changes it', () => {
  const ids = s => R.KNIGHTS.filter(k => k.set === s).map(k => k.id), mons = R.MONSTERS.filter(m => m.set === 'shallow').map(m => m.id);
  const fight = (seed, watch) => { const b = battle({ knights:ids(seed % 2 ? 'ember' : 'night'), monsters:mons, seed }); let reads = 0, paths = 0;
    for (let i = 0; i < 2400; i++) { b.step(1 / 60); if (watch) for (const u of b.units) { const a = A.read(u, { snap:u.def.cls ? R.FEEL[u.def.id].snap : 0.1 }); if (!a) { assert(!u.def.cls); continue; } reads++; if (a.path) { paths++; assert(Number.isFinite(a.path.blade + a.path.aura)); } } }
    return { end:JSON.stringify(b.units.map(u => [u.def.id, u.x, u.z, u.life, u.aura])), reads, paths }; };
  let reads = 0, paths = 0; for (let s = 1; s <= 12; s++) { const w = fight(s, true); assert.equal(w.end, fight(s, false).end); reads += w.reads; paths += w.paths; }
  assert(reads > 10000 && paths > 1000, reads + ' ' + paths); console.log(`12 fights, ${reads} readings, ${paths} of them inside a blow`);
});
