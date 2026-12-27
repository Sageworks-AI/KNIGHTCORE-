import test from 'node:test';
import assert from 'node:assert/strict';
import { battle } from '../core/battle.js';
import { GROUPS, chainOf, groupOf, kin, nearness } from '../core/groups.js';
import { METRICS } from '../core/metrics.js';
import { limbFor, moveFor } from '../core/measure.js';
import { STEP } from '../core/play.js';
import { MONSTERS } from '../core/roster.js';
import { goldenFight, idsOf } from '../tools/golden.js';

const { ills:I, webs:W, bands:B, chains:C } = GROUPS;
const start = (knights, monsters, o = {}) => battle({ knights, monsters, seed:7, version:'v5', ...o }), run = (f, sec, each) => { const E = []; for (let i = 0, n = Math.round(sec / STEP); i < n && !f.over; i++) { f.step(STEP); each?.(f); E.push(...f.events.splice(0)); } return E; };
const who = (f, id, n = 0) => f.units.filter(u => u.def.id === id)[n], types = E => E.map(e => e.type);
/** Somebody who only stands there: no attacks, no steps, and life enough. */
const quiet = (f, ...L) => { for (const u of L) { u.life = u.max = 1e5; u.rest = 1e6; u.stats = { ...u.stats, speed:1e-6, burst:[0, 0.2, 1e6], dodge:0 }; Object.assign(u, { chainCool:1e6, weaveCool:1e6 }); } };
const touch = (f, m, v, el, sk = {}) => f.element(m, v, el, 0, { field:true, ...sk }, 0), at = (u, x, z = 0) => Object.assign(u, { x, z, slide:null });
/** A string that has just met somebody. */
const throwAt = (f, m, v, n) => { for (let i = 0; i < n; i++) f.strings.push({ id:1e6 + i, by:m, x:v.x, z:v.z, from:[m.x, m.z], y:1, dir:0, t:0, gone:0, over:false }); f.step(STEP); };

test('a debuff is strongest against the skin, fades with distance, and is nothing at the edge of the field', () => {
  const f = start(['freya'], ['loom'], { sizes:[1] }), m = who(f, 'loom'), k = who(f, 'freya'), R = m.bands.close, seen = []; at(m, 0);
  for (let i = 0; i <= 10; i++) { at(k, m.r + k.r + (R - m.r) * i / 10); k.ills = []; touch(f, m, k, 'void'); const q = k.ills[0]; seen.push(q ? q.k : 0); assert.ok(Math.abs((q ? q.k : 0) - (i > 8 ? 0 : (1 - i / 10) ** 2)) < 1e-9 || i === 8); }
  assert.equal(seen[0], 1); assert.equal(seen[10], 0); assert.ok(seen.every((k, i) => !i || k <= seen[i - 1])); assert.equal(nearness(f, m, at(k, 50), R), 0);
  // the harm follows: who stands closer to a burning body loses more
  const lost = d => { const f = start(['freya'], ['coil'], { sizes:[1] }), m = who(f, 'coil'), k = who(f, 'freya'); quiet(f, m, k); at(m, 0); at(k, d); const was = k.life; touch(f, m, k, 'fire'); f.time = 1; run(f, 2, () => at(k, d)); return was - k.life; };
  const [near, mid, far] = [1.4, 2, 3.6].map(lost); assert.ok(near > mid * 1.5 && mid > 0.5 && far === 0, `${near}, ${mid}, ${far}`);
});
test('each of the seven does its own thing', () => {
  const one = (id, kind, k = 1) => { const f = start(['kara'], [id]), m = who(f, id), v = who(f, 'kara'); quiet(f, m, v); at(m, 3); at(v, -3); v.dir = 0; v.ills = kind ? [{ kind, k, left:9, by:m }] : []; return { f, m, v }; };
  const pushed = (kind, fast) => { const { f, v } = one('silt', kind); f.push(v, 0, 1, 0.2, fast); return Math.hypot(v.slide.x, v.slide.z) * v.slide.over; };
  assert.ok(Math.abs(pushed('drench') / pushed(null) - 1 - I.drench.push) < 1e-6); assert.ok(Math.abs(pushed('weight', true) / pushed(null, true) - 1 + I.weight.dodge) < 1e-6);
  { const { f, v } = one('silt', 'chill'); f.step(STEP); assert.ok(Math.abs(v.cold * 0.1 - I.chill.slow) < 0.02, 'forty in a hundred slower'); v.ills = []; f.step(STEP); assert.ok(v.cold < 0.01); }
  { const { f, v } = one('leech', 'rot'); v.life = 100; f.heal(v, 50); assert.equal(v.life, 100); v.ills = []; f.heal(v, 50); assert.equal(v.life, 150); }
  { const { f, v } = one('watcher', 'drain'); v.aura = 60; f.step(STEP); assert.ok(v.aura < 60); }
  { const { f, m, v } = one('squall', null); at(m, 0); at(v, m.r + v.r); let n = 0; while (!(v.stagger > 0) && n++ < 40) { touch(f, m, v, 'lightning'); f.step(STEP); } assert.ok(n > 3 && n < 30, `a meter that fills: ${n}`); assert.ok(types(f.events).includes('stunned')); }
  { const f = start(['sigrid', 'freya'], ['leech']), m = who(f, 'leech'), v = who(f, 'freya'), s = who(f, 'sigrid'); quiet(f, m, v, s); at(m, 0); at(v, 1.3); at(s, 9, 1); touch(f, m, v, 'void'); assert.equal(v.ills[0].kind, 'rot'); at(s, 3, 1); f.step(STEP); assert.equal(v.ills.length, 0, 'the life field of a friend ends it'); }
  { const f = start(['freya'], ['coil', 'silt']), v = who(f, 'freya'), c = who(f, 'coil'), s = who(f, 'silt'); quiet(f, v, c, s); at(v, 0); at(c, 1.4); at(s, -1.5); touch(f, c, v, 'fire'); touch(f, s, v, 'water'); assert.deepEqual(v.ills.map(q => q.kind), ['drench'], 'water puts fire out'); }
});
test('an open aura wards off debuffs and strings, and nothing else does', () => {
  const f = start(['kara'], ['loom'], { sizes:[1] }), m = who(f, 'loom'), k = who(f, 'kara'); quiet(f, m, k); at(m, 0); at(k, 1.4); Object.assign(k, { radiating:true, aura:95 });
  touch(f, m, k, 'void'); assert.equal(k.ills.length, 0); assert.ok(types(f.events).includes('ward')); throwAt(f, m, k, 3); assert.equal(k.web, null, 'burned off');
  k.radiating = false; touch(f, m, k, 'void'); assert.equal(k.ills.length, 1); assert.equal(k.ills[0].kind, 'drain'); throwAt(f, m, k, 1); assert.equal(k.web.n, 1);
});

/** Everything that has to stay fair, watched for the length of a fight. */
function watched(f, sec) {
  const last = new Map(), bad = [], held = new Map(), free = new Map(); let ills = 0, stuns = 0, hangs = 0, was = 0;
  const see = f => { for (const u of f.units) if (u.def.cls && u.alive) {
    ills += u.ills.length; if (u.ills.length > I.most) bad.push('three at once'); if (new Set(u.ills.map(q => q.kind)).size < u.ills.length) bad.push('the same one twice'); if (u.ills.some(q => q.k > 1 + 1e-9)) bad.push('more than full');
    const soft = u.stagger > 0 || u.frozen > 0; if (soft && !last.get(u)?.on) { stuns++; const L = last.get(u); if (L && f.time - L.end < I.again - 0.05) bad.push(`a second stun after ${(f.time - L.end).toFixed(2)} s`); last.set(u, { on:true, end:f.time }); } else if (soft) last.get(u).end = f.time; else if (last.get(u)) last.get(u).on = false;
    const hang = !!(u.web && u.web.held); if (hang) { if (!held.has(u)) { held.set(u, f.time); hangs++; if (free.has(u) && f.time - free.get(u) < W.hung - 0.05) bad.push('caught again at once'); } if (f.time - held.get(u) > W.dries[u.stats.weight] + 0.1) bad.push('held too long'); } else if (held.has(u)) { held.delete(u); free.set(u, f.time); } }
    const by = f.units.filter(u => u.web).map(u => u.web.by); if (new Set(by).size < by.length) bad.push('one spider, two knights'); };
  for (const e of run(f, sec, see)) if (e.type === 'ended' && e.u.web) bad.push('ended in a web'); was += ills; return { bad, ills:was, stuns, hangs };
}
test('200 fights stay fair: two debuffs at most, none twice, six seconds between stuns, nobody held for ever or ended in a web', () => {
  const M = [['loom', 'loom'], ['squall', 'squall'], ['silt', 'coil'], ['watcher', 'leech'], ['cairn', 'squall'], ['leech', 'leech'], ['loom', 'watcher']], K = [['kara'], ['freya'], ['eira'], ['sigrid']], sum = { ills:0, stuns:0, hangs:0 };
  for (let s = 1; s <= 200; s++) { const got = watched(start(K[s % 4], M[s % 7], { seed:s * 131 }), 14); assert.deepEqual(got.bad.slice(0, 3), [], `seed ${s * 131}`); for (const k in sum) sum[k] += got[k]; }
  assert.ok(sum.ills > 5000 && sum.stuns > 10 && sum.hangs > 5, JSON.stringify(sum));
});

test('strings hold by build: three, four or nine, and the web dries by itself', () => {
  for (const [id, n] of [['thorin', 3], ['sigrid', 4], ['kara', 9]]) {
    const f = start([id], ['loom'], { sizes:[1] }), m = who(f, 'loom'), k = who(f, id); quiet(f, m, k); at(m, 6); at(k, 0); throwAt(f, m, k, n - 1); assert.equal(k.web.n, n - 1); assert.equal(k.web.held, false); f.step(STEP); assert.ok(Math.abs(k.cold * 0.1 - W.slow) < 0.02, 'one short of whole');
    throwAt(f, m, k, 1); assert.ok(k.web.held); assert.equal(k.web.full, n * W.life); const x = k.x; k.rest = 0; k.stats = { ...k.stats, speed:4 }; let acts = 0, sec = 0; while (k.web && sec < 20) { f.step(STEP); sec += STEP; if (k.web && k.act) acts++; }
    assert.ok(Math.abs(sec - W.dries[k.stats.weight]) < 0.1, `${id} hangs for ${sec}`); assert.equal(acts, 0, 'no swing'); assert.ok(Math.abs(k.x - x) < 0.3, 'no step'); throwAt(f, m, k, 5); assert.equal(k.web, null, 'not again at once');
  }
  const f = start(['sigrid'], ['loom'], { sizes:[1] }), m = who(f, 'loom'), k = who(f, 'sigrid'); quiet(f, m, k); at(m, 6); at(k, 0); throwAt(f, m, k, 2); run(f, W.slack + 0.2); assert.equal(k.web, null, 'strings that wait too long let go');
});
test('a friend comes, cuts, and the knight is free sooner', () => {
  const f = start(['kara', 'sigrid'], ['loom'], { sizes:[1] }), m = who(f, 'loom'), k = who(f, 'kara'), s = who(f, 'sigrid'); quiet(f, m, k); at(m, 8, 2); at(k, 0); at(s, -4, 1); s.dir = 0; throwAt(f, m, k, 9); assert.ok(k.web.held);
  const t = f.time, E = run(f, 6, f => { k.life = k.max; }); const free = E.find(e => e.type === 'freed'); assert.ok(E.some(e => e.type === 'cutweb' && e.by === s)); assert.equal(free.by, s); assert.ok(free.at - t < W.dries[1] * 0.6, `after ${free.at - t}`);
});
test('no killing blow is aimed at a knight in a web', () => {
  const f = start(['kara'], ['loom'], { sizes:[1.6] }), m = who(f, 'loom'), k = who(f, 'kara'); quiet(f, k); at(m, 0); at(k, 1.6); assert.ok(m.end); k.web = { n:9, most:9, life:90, full:90, held:true, by:m, t:0, rate:0.1 }; m.endCool = 0; m.chainCool = m.weaveCool = 1e6; f.time = 20; m.lock = k; const E = run(f, 5); assert.ok(!types(E).includes('end')); assert.equal(f.inside(m, m.end, k), false); k.web = null; m.dir = Math.atan2(k.z - m.z, k.x - m.x); assert.equal(f.inside(m, m.end, k), true, 'and would reach one who is free');
});

test('every monster but Ashmaw has three blows with three limbs of its own', () => {
  for (const d of MONSTERS) {
    const f = start(['thorin'], [d.id], { sizes:[1] }), m = who(f, d.id), S = chainOf(f, m); if (d.boss) { assert.equal(S, null); continue; } assert.equal(S.blows.length, 3); assert.ok(I[S.ill]);
    const limbs = S.blows.map(([name, a]) => name === 'strings' ? limbFor(METRICS, d.id, METRICS.moves.spit.with, a, 5).id : moveFor(METRICS, d.id, name, a).limb); assert.equal(new Set(limbs).size, 3, `${d.id}: ${limbs}`); for (const l of limbs) assert.ok(METRICS.bodies[d.id].limbs.some(q => q.id === l));
    const k = who(f, 'thorin'); quiet(f, k); at(m, 0); at(k, m.bands.close * 0.8); m.dir = 0; m.rest = 0; m.lock = k; m.chainCool = 0; k.life = k.max = 1e6; const E = run(f, 9, () => { k.life = k.max; k.stunCool = 0; }), i = E.findIndex(e => e.type === 'chain'); assert.ok(i >= 0, d.id + ' begins'); const L = E.slice(i).filter(e => e.type === 'link').slice(0, 3);
    assert.deepEqual(L.map(e => e.i), [0, 1, 2], d.id); assert.equal(new Set(L.map(e => e.sk.limb)).size, 3); assert.ok(types(E).includes('chainend')); assert.ok(m.opened >= 0);
  }
});
test('enough harm while it rises breaks a chain', () => {
  const f = start(['thorin'], ['cairn'], { sizes:[1] }), m = who(f, 'cairn'), k = who(f, 'thorin'); quiet(f, k); at(m, 0); at(k, 2); m.rest = 0; m.lock = k; m.chainCool = 0; f.step(STEP); assert.ok(m.chain); f.wound(k, m, m.max * C.breaks * 1.1, null); assert.equal(m.chain, null); assert.ok(types(f.events).includes('chainbroken')); assert.ok(m.opened > 0.5);
});

test('the six groups are found, and strangers make none', () => {
  assert.equal(GROUPS.list.length, 6); for (const g of GROUPS.list) { assert.equal(groupOf(g.pick), g, g.id); assert.equal(g.pick.length, g.sizes.length); const f = start(['thorin'], g.pick, { sizes:g.sizes }); f.step(STEP); assert.equal(f.bands.length, 1); assert.equal(f.bands[0].g, g); assert.equal(f.bands[0].units.length, g.pick.length); assert.equal(f.bands[0].lead.def.id, g.lead); for (const u of f.bands[0].units) { assert.ok(u.size <= f.bands[0].lead.size || g.lead !== g.rest); assert.equal(u.share, B.share[g.pick.length]); assert.ok(u.share * u.might < 1, `${g.id} hits for less each`); } }
  assert.equal(groupOf(['silt', 'coil']), null); assert.equal(kin('silt', 'coil'), 0); assert.equal(kin('leech', 'leech'), 3); const f = start(['thorin'], ['silt', 'coil', 'watcher']); f.step(STEP); assert.equal(f.bands.length, 0);
});
test('a group keeps its rhythm: rounds one after the other, and at most two blows in half a second', () => {
  for (const g of GROUPS.list) { let rounds = 0, two = 0; for (const seed of [77, 154, 231]) { const f = start(idsOf('ember'), g.pick, { sizes:g.sizes, seed }), L = [], land = f.land; f.land = (u, sk) => { if (u.band && !u.band.broken && sk.id !== 'rise' && !sk.volley) L.push(f.time); return land(u, sk); }; for (const e of run(f, 30)) rounds += e.type === 'round'; L.forEach((t, i) => { if (L[i + 2] !== undefined && L[i + 2] - t < B.window - 0.02) two++; }); } assert.ok(rounds >= 4, `${g.id}: ${rounds}`); assert.equal(two, 0, g.id); }
});
test('when the leader falls the others scatter, share nothing and make no more rounds', () => {
  for (const g of GROUPS.list) {
    const f = start(['thorin', 'freya'], g.pick, { sizes:g.sizes }), lead = () => f.bands[0].lead; for (const u of f.units) if (u.def.cls) u.life = u.max = 1e6; f.step(STEP); const L = lead(), rest = f.units.filter(u => u.side === 'monsters' && u !== L); for (const u of rest) u.life = u.max = 1e6; run(f, 3);
    const d = u => Math.min(...f.units.filter(k => k.def.cls).map(k => Math.hypot(k.x - u.x, k.z - u.z))); f.wound(f.units[0], L, 1e7, null); assert.equal(L.alive, false); const E = run(f, 0.2); assert.ok(types(E).includes('scatter'), g.id); assert.equal(f.bands.length, 0); for (const u of rest) { assert.equal(u.band, null); assert.ok(u.scatter > 1.5); }
    const after = run(f, 1.5); assert.ok(!after.some(e => e.type === 'cast' && rest.includes(e.u)), 'nobody strikes while they scatter'); assert.ok(rest.some(u => d(u) > 2)); const later = run(f, 15); assert.ok(!types(later).includes('round') && !types(later).includes('band'), g.id); assert.ok(later.some(e => e.type === 'cast' && rest.includes(e.u)), 'and then they fight on');
  }
});
test('the first blow of a round stopped is the round stopped', () => {
  const g = GROUPS.list.find(g => g.id === 'shoal'), f = start(['thorin', 'sigrid'], g.pick, { sizes:g.sizes, seed:5 }); for (const u of f.units) u.life = u.max = 1e6; let G; for (let i = 0; i < 60 * 40 && !(G?.round?.act); i++) { f.step(STEP); G = f.bands[0]; } assert.ok(G.round.act); f.events.length = 0; G.round.order[G.round.i].act = null; f.step(STEP); assert.equal(G.round, null); assert.ok(types(f.events).includes('roundbroken'));
});
test('somebody between the eye and the weakest breaks its look', () => {
  const g = GROUPS.list.find(g => g.id === 'watched'), f = start(['eira', 'thorin'], g.pick, { sizes:g.sizes }); quiet(f, ...f.units); const e = who(f, 'watcher'), v = who(f, 'eira'), t = who(f, 'thorin'); v.life = v.max / 2; at(e, 0); at(v, 5); at(t, 0, 3); f.units.filter(u => u.def.id === 'leech').forEach((u, i) => at(u, -4, i * 2)); f.step(STEP); f.step(STEP); assert.equal(e.gaze, v); assert.ok(v.ills.some(q => q.kind === 'drain')); at(t, 2.5); f.step(STEP); assert.equal(e.gaze, null);
});
test('a latched knight is let go by fire, by a hard blow, and by time', () => {
  const make = () => { const f = start(['kara', 'thorin'], ['leech'], { sizes:[1] }), m = who(f, 'leech'), k = who(f, 'kara'), t = who(f, 'thorin'); quiet(f, m, k, t); at(m, 0); at(k, 1.3); at(t, 8); m.latch = { on:k, left:1.5, lost:0 }; f.step(STEP); assert.ok(k.root > 0); return { f, m, k, t }; };
  { const { f, m, k, t } = make(); f.wound(t, m, 1, 'fire'); assert.equal(m.latch, null); assert.equal(k.root, 0); } { const { f, m, t } = make(); f.wound(t, m, m.max * GROUPS.latch.lets * 1.1, null); assert.equal(m.latch, null); } { const { f, m, k } = make(); run(f, 1.8); assert.equal(m.latch, null); assert.equal(k.root, 0); }
});
test('fight.forget puts down everything these rules keep', () => {
  const f = start(['kara'], ['loom', 'loom']), k = who(f, 'kara'), m = who(f, 'loom'); quiet(f, k, m); f.step(STEP); throwAt(f, m, k, 2); k.ills = [{ kind:'chill', k:1, left:3, by:m }]; m.chain = { i:0 }; m.scatter = 1; m.latch = { on:k }; for (const u of [k, m]) { f.forget(u); assert.deepEqual([u.ills.length, u.web, u.chain, u.latch, u.gaze, u.band, u.saves, u.stun, u.scatter, u.hung, u.stunCool, u.share, u.single], [0, null, null, null, null, null, null, null, 0, 0, 0, 1, false]); }
});
test('older versions know nothing of this, and a group can be named in a recorded fight', () => {
  const f = battle({ knights:['thorin'], monsters:['leech', 'leech'], seed:3, version:'v4' }); assert.equal(f.groups, undefined); assert.equal(f.units[0].ills, undefined); const g = goldenFight('ember', 'river', 77, { version:'v5' }); assert.equal(g.life.length, 5); assert.ok(g.events.band);
});
