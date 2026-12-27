// The codex: every page by itself, then in running fights, plain and with metrics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { battle } from '../core/battle.js';
import { PAGES } from '../core/codex-pages.js';
import * as C from '../core/codex.js';
import { METRICS } from '../core/metrics.js';
import * as R from '../core/roster.js';

const K = C.knight, M = C.monster, go = (a, d, s) => C.resolve(a, d, s), seeded = q => () => (q = q * 16807 % 2147483647) / 2147483647;
const says = (r, id) => r.lines.some(l => l.page === id);

test('six laws, all connected, and every page belongs to one', () => {
  const ids = C.LAWS.map(l => l.id); assert.equal(ids.length, 6); for (const l of C.LAWS) for (const t of l.to) assert(ids.includes(t));
  const seen = new Set(['stance']), q = ['stance']; while (q.length) for (const t of C.LAWS[ids.indexOf(q.pop())].to) if (!seen.has(t)) { seen.add(t); q.push(t); } assert.equal(seen.size, 6);
  for (const p of PAGES) { assert(ids.includes(p.law)); assert(p.if && p.sum && p.gives, p.id); }
});
test('stance: right feet are strong, wrong feet are weak', () => {
  for (const id in R.BASICS) { const c = R.BASICS[id].cut, w = C.idealFeet(c), best = C.strengthOf(w, c).x; assert.equal(best, 1.1); assert(C.strengthOf({ ...w, deg:90 }, c).x < best); if (C.startOf(c)) assert(C.strengthOf({ lead:w.lead === 'left' ? 'right' : 'left', deg:w.deg }, c).x < 0.95); }
  assert.equal(C.idealFeet(R.BASICS.shoulder.cut).lead, 'left'); assert.equal(C.idealFeet(R.BASICS.back.cut).lead, 'right');
  const f = K('ragnar', { feet:{ lead:'left', deg:80 } }); assert.deepEqual(C.settle(f, R.BASICS.back.cut, 0.1), f.feet); assert.equal(C.settle(f, R.BASICS.back.cut, 2).lead, 'right');
});
test('steel comes first and aura last', () => {
  for (const k of R.KNIGHTS) { const b0 = C.blowOf(K(k.id, { aura:0 })), b1 = C.blowOf(K(k.id, { aura:100 })); assert.equal(b0.aura, 1); assert.equal(b0.steel, b1.steel); assert(b1.force > b0.force && b1.beat < b0.beat); assert(Math.abs(b1.force - b1.steel * b1.aura) < 1e-9); }
  const f = id => C.blowOf(K(id, { aura:0 })).steel; assert(f('ragnar') > f('sigrid') && f('sigrid') > f('freya') && f('freya') > f('kara'));
  assert(C.blowOf(K('thorin', { run:3 })).force > C.blowOf(K('thorin')).force); assert(C.blowOf(K('thorin', { run:-3 })).force < C.blowOf(K('thorin')).force);
  let last = 0; for (const l of C.LEVELS) { const n = C.blowOf(K('thorin', { level:l.id })).force; assert(n > last); last = n; }
});
test('radiance: bursts cost a shell, holding is for masters and runs out', () => {
  assert.equal(C.radianceOf(K('kara', { aura:49, radiance:'burst' })).mode, 'none'); const m = C.radianceOf(K('kara', { aura:80, mastery:1, radiance:'burst' })); assert.deepEqual([m.k, m.cost], [1, 25]); assert(C.radianceOf(K('kara', { aura:80, mastery:0.2, radiance:'burst' })).cost > 35);
  assert.equal(C.radianceOf(K('ragnar', { aura:100, radiance:'held' })).why, 'mastery'); const t = C.heldFor(K('kara', { aura:100, mastery:1 })); assert(t > 8 && t < 9); assert.equal(C.heldFor(K('ragnar', { aura:100 })), 0);
  const plain = K('sigrid', { aura:90, radiance:'burst' }); assert.equal(C.blowOf(plain).rad.mode, 'none', 'a plain cut spends nothing'); assert(C.motion(K('kara', { aura:90, radiance:'burst' })).far > C.motion(K('kara', { aura:90 })).far);
  const hit = r => go(M('ashmaw'), K('sigrid', { aura:90, answer:'block', radiance:r })); assert(hit('burst').harm < hit('none').harm && hit('burst').fold < hit('none').fold && says(hit('burst'), 'ward') && !hit('burst').debuff && hit('none').debuff);
});
test('meeting: every outcome can happen', () => {
  const seen = new Set(), pages = new Set(), steps = new Set(), r = seeded(5);
  for (let i = 0; i < 60000 && (seen.size < 10 || pages.size < PAGES.length || steps.size < 5); i++) { const p = L => L[Math.floor(r() * L.length)], ids = R.KNIGHTS.map(k => k.id), rd = ['none', 'burst', 'held'], feet = () => ({ lead:p(['left', 'right']), deg:r() * 90 });
    const a = r() < 0.2 ? M(p(Object.keys(C.BEASTS))) : K(p(ids), { aura:r() * 100, mastery:r(), radiance:p(rd), cut:p(Object.keys(R.BASICS)), level:p(C.LEVELS).id, feet:feet(), run:r() * 6 - 2 }), d = K(p(ids), { aura:r() * 100, mastery:r(), radiance:p(rd), cut:p(Object.keys(R.BASICS)), answer:p(['block', 'parry', 'dodge', 'meet', 'take']), guard:p(Object.keys(C.FACES)), fold:r() * 80, feet:feet() });
    const o = go(a, d, { gap:0.5 + r() * 4, step:r(), chance:r() }); seen.add(o.outcome); for (const l of o.lines) pages.add(l.page); for (const s of [o.stepA, o.stepD]) if (s) steps.add(s.kind);
    for (const v of [o.harm, o.back, o.push, o.pushAttacker, o.open, o.costD]) assert(Number.isFinite(v) && v >= 0); }
  assert.deepEqual([...seen].sort(), Object.keys(C.OUTCOMES).sort()); assert.deepEqual([...pages].sort(), PAGES.map(p => p.id).sort()); assert.deepEqual([...steps].sort(), Object.keys(C.STEPS).sort());
});
test('meeting: the rules hold', () => {
  const kill = K('ragnar', { level:'kill' }); for (const answer of ['block', 'parry']) assert.equal(go(kill, K('sigrid', { answer })).outcome, 'clean');
  assert.equal(go(K('kara'), K('ragnar', { answer:'dodge' }), { gap:3 }).outcome, 'short');
  const fast = go(K('kara', { aura:100, cut:'draw' }), K('thorin', { answer:'parry' })); assert.equal(fast.outcome, 'clean', 'too quick for a heavy knight to parry');
  const deg = C.sideOf(K('ragnar', { cut:'fall' })), g = guard => go(K('kara', { cut:'draw' }), K('ragnar', { answer:'block', guard }), { gap:1, seen:0 }).outcome; assert(Math.abs(deg - 90) < 5); assert.notEqual(g('high'), g('close'), 'a guard already in place needs no time');
  assert(go(K('thorin'), K('kara', { answer:'dodge' }), { gap:1, lately:['dodge', 'dodge', 'dodge'] }).outcome === 'clean');
});
test('recoil: feet decide between a long back and a stumble', () => {
  const f = lead => K('ragnar', { feet:{ lead, deg:30 } }), good = C.recoil(f('left'), 1.1, { from:30, thrown:40, side:1 }), bad = C.recoil(f('right'), 1.1, { from:30, thrown:40, side:1 });
  assert.equal(good.kind, 'long'); assert.equal(bad.kind, 'stumble'); assert.equal(good.open, 0); assert(bad.open > 0.3); assert.equal(C.recoil(f('left'), 0.1).kind, 'rooted'); assert.equal(C.recoil(f('left'), 3).kind, 'stumble');
  const S = K('sigrid', { answer:'block', guard:'middle' }), b = go(K('ragnar', { cut:'level' }), S, { gap:1.2 }); assert.equal(b.outcome, 'caught'); assert(b.bash.force > C.bash(S, K('ragnar')).force); 
});
test('choosing: knights answer well, and not always the same way', () => {
  for (const k of R.KNIGHTS) for (const o of R.KNIGHTS) { const L = C.options(K(o.id), K(k.id)); assert(L.length >= 3); assert(L.every((x, i) => !i || x.score >= L[i - 1].score)); assert(L[0].r.harm <= go(K(o.id), K(k.id, { answer:'take' })).harm + 1e-9); }
  const how = new Set(); for (let s = 1; s < 40; s++) for (const e of C.bout(K('sigrid', { aura:80 }), K('freya', { aura:80 }), { seed:s, blows:8 })) how.add(e.defender.answer + e.defender.radiance); assert(how.size >= 6, [...how].join());
  const b = () => JSON.stringify(C.bout(K('ragnar'), K('kara'), { seed:4, blows:12 }).map(e => [e.r.outcome, e.life])); assert.equal(b(), b());
});
test('in the engine: nothing breaks, seeds repeat, and an engine without the codex is untouched', () => {
  const ids = s => R.KNIGHTS.filter(k => k.set === s).map(k => k.id), fight = (seed, on) => { const b = battle({ knights:ids(seed % 2 ? 'ember' : 'night'), monsters:R.SETS[seed % 4 < 2 ? 'grave' : 'boss'].pick, seed }), n = {}; if (on) C.attach(b); for (let i = 0; i < 1800 && !b.over; i++) { b.step(1 / 30); for (const e of b.events.splice(0)) n[e.type] = (n[e.type] || 0) + 1; for (const u of b.units) { assert(Number.isFinite(u.x + u.z + u.life + u.aura)); assert(u.aura >= 0 && u.aura <= 100); } } return { s:JSON.stringify(b.units.map(u => [u.x, u.life, u.aura])), n }; };
  const all = {}, plain = fight(3, false).s; for (let s = 1; s <= 6; s++) { const f = fight(s, true); assert.equal(f.s, fight(s, true).s); for (const k in f.n) all[k] = (all[k] || 0) + f.n[k]; } assert.equal(fight(3, false).s, plain); assert(all.codex > 20 && all.radiance > 5 && all.footing > 10, JSON.stringify(all));
});
test('with metrics: every monster can be fought, and no answer saves a knight from a killing blow', () => {
  let ends = 0, answers = 0;
  for (const m of R.MONSTERS) { const b = C.attach(battle({ knights:['thorin', 'freya', 'kara'], monsters:m.boss ? [m.id] : [m.id, m.id, m.id], seed:5, metrics:METRICS }), { log:(u, v) => { answers++; assert(!v.act.sk.execute, 'nothing blocks a killing blow'); } });
    for (let i = 0; i < 1800 && !b.over; i++) { b.step(1 / 30); for (const e of b.events.splice(0)) ends += e.type === 'end'; for (const u of b.units) assert(Number.isFinite(u.x + u.z + u.life + u.aura), u.def.id); } }
  assert(ends > 0 && answers > 100, `${ends} ${answers}`);
});
test('attaching twice is the same as once', () => { const b = battle({ knights:['kara'], monsters:['leech'], seed:1 }); C.attach(b); const blow = b.blow; assert.equal(C.attach(b), b); assert.equal(b.blow, blow); });
