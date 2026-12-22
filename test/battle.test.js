import test from 'node:test';
import assert from 'node:assert/strict';
import * as roster from '../core/roster.js';
import * as rules from '../core/battle.js';

const R = { ...roster, ...rules };
const setup = (id, far = 1.5) => { const b = R.battle({ demo:true, seed:3 }), u = b.add(R.byId[id], 'knights', 0, 0); b.add({ id:'post', life:1e6, armour:0, dodge:0, r:0.3 }, 'monsters', far, 0); u.aura = 100; return [b, u]; };
const run = (b, sec, each) => { const out = []; for (let t = 0; t < sec; t += 1 / 60) { b.step(1 / 60); out.push(...b.events.splice(0)); each && each(out); } return out; };
const kinds = ev => ev.map(e => e.type);
for (const k of R.KNIGHTS) test(`${k.name}: two cores, and a technique that only its own rule can end`, () => {
  const ids = R.activesOf(k).map(s => s.id); assert.equal(k.tech.pattern.length, 3); for (const p of k.tech.pattern) assert(ids.includes(p), k.id + ' ' + p);
  for (const core of [k.ether, k.element]) { assert(core.some(s => s.kind === 'passive')); assert(core.some(s => s.kind === 'active')); }
  let [b, u] = setup(k.id); b.startTechnique(u); assert(kinds(run(b, 8)).includes('techdone'), k.id + ' finishes');
  [b, u] = setup(k.id, 12.5); b.units[1].x = 12; u.x = -12; b.startTechnique(u); let ev = run(b, 8);        // everything misses
  assert.equal(ev.find(e => e.type === 'techstop')?.why, k.tech.strict ? 'miss' : undefined, k.id + ' on a miss');
  [b, u] = setup(k.id); b.demo = false; b.units[1].frozen = 99; b.units[1].stats = { dodge:0, armour:0 }; b.startTechnique(u); u.aura = 0; ev = run(b, 4); assert.equal(ev.find(e => e.type === 'techstop')?.why, 'aura', k.id + ' without aura');
  [b, u] = setup(k.id); b.startTechnique(u); let done = false;                                                  // a stagger does nothing, a stain does
  ev = run(b, 8, () => { if (!done && u.tech && u.tech.i === 2) { done = true; u.stagger = 0.4; } }); assert(kinds(ev).includes('techdone'), k.id + ' through a stagger');
  [b, u] = setup(k.id); done = false; b.startTechnique(u);
  ev = run(b, 8, () => { if (!done && u.tech && u.tech.i === 2) { done = true; const w = b.add(R.byId.watcher, 'monsters', 1, 1); b.rand = () => 0.2; w.life = 60; u.stats = { ...u.stats, dodge:0 }; b.blow(w, u, 5, ['void'], w.def.attacks[1]); } });
  assert.equal(ev.find(e => e.type === 'techstop')?.why, 'stain', k.id + ' when stained');
});
test('every monster has two elements, a core and its attacks', () => {
  for (const m of R.MONSTERS) { assert.equal(m.els.length, 2); assert(R.CORES[m.core]); assert.equal(m.attacks.length, m.boss ? 4 : 3); }
});

const by = c => R.KNIGHTS.filter(k => k.cls === c), S = k => R.statsOf(k), force = k => S(k).power, sets = k => [...R.KNIGHTS, ...R.MONSTERS].filter(d => d.set === k).map(d => d.id);
test('swift knights are fastest and lightest, heavy ones slowest and hardest', () => {
  for (const l of by('light')) for (const o of R.KNIGHTS) if (o.cls !== 'light') { assert(S(l).speed > S(o).speed && S(l).swing <= S(o).swing, l.id + ' faster than ' + o.id); assert(force(l) < force(o)); }
  for (const h of by('heavy')) for (const o of R.KNIGHTS) if (o.cls !== 'heavy') { assert(S(h).speed < S(o).speed); assert(force(h) > force(o)); }
  const mids = by('middle').map(k => S(k).speed); assert(Math.max(...mids) / Math.min(...mids) > 1.5, 'one slow middle build, one speedy');
  assert.equal(new Set(R.KNIGHTS.map(k => R.CHAINS[k.id].name)).size, 6);
  for (const k of R.KNIGHTS) for (const s of [R.strikeOf(k, 0), ...R.activesOf(k)]) for (const c of R.cutsOf(k, s)) assert(isFinite(c.roll + c.from + c.to) && (c.thrust || c.from !== c.to), k.id + ' ' + s.id);
});
test('fights open as three duels, and the heavy knight takes the biggest', () => {
  for (const [k, m] of [['ember', 'shallow'], ['ember', 'deep'], ['night', 'shallow'], ['night', 'deep']]) for (let seed = 1; seed < 6; seed++) {
    const b = R.battle({ knights:sets(k), monsters:sets(m), seed }); b.step(1 / 60);
    assert.equal(b.duels.length, 3); for (const d of b.duels) assert.equal(d.units.length, 2, 'opens as three 1v1s');
    const heavy = b.units.find(u => u.def.cls === 'heavy'), M = b.units.filter(u => u.side === 'monsters'); assert.equal(heavy.lock.max, Math.max(...M.map(u => u.max)), 'heavy takes the biggest');
  }
});
test('a dodged blow carries on into a knight who is busy elsewhere, and never twice', () => {
  const b = R.battle({ knights:[], monsters:[], seed:2 }); b.pairAt = 1e9;
  const m = b.add(R.byId.cairn, 'monsters', 0, 0), k = b.add(R.byId.freya, 'knights', 1.9, 0), o = b.add(R.byId.thorin, 'knights', 4.4, 0), far = b.add(R.byId.sigrid, 'knights', 4, 3.5);
  for (const u of b.units) { u.stats = { ...u.stats, dodge:u === k ? 1 : 0 }; u.rest = 99; if (u !== m) u.frozen = 99; } k.frozen = 0; k.root = 0; m.lock = k; k.lock = m;
  const w = R.byId.cairn.attacks.find(a => a.shape !== 'ring'); b.rand = () => 0.5; b.watch = () => {}; k.stats.dodge = 1; m.dir = 0; b.use(m, w); const ev = run(b, 2);
  assert(kinds(ev).includes('dodge')); assert.equal(ev.filter(e => e.type === 'stray').length, 1); assert.equal(ev.find(e => e.type === 'stray').u, o); assert(o.life < o.max && k.life === k.max && far.life === far.max);
});
test('nearly killing a monster brings its kin', () => {
  const b = R.battle({ knights:sets('ember'), monsters:sets('shallow'), seed:4 }); b.step(1 / 60); b.events.length = 0;
  const v = b.units.find(u => u.side === 'monsters'), u = b.units.find(q => q.side === 'knights' && q.lock === v); v.life = v.max * 0.31; b.wound(u, v, v.max * 0.05, 'fire');
  const a = b.events.find(e => e.type === 'aggro'); assert(a && a.on === u && a.u !== v && a.u.lock === u); b.pairAt = 0; b.step(1 / 60); assert(u.duel.units.length >= 3);
});
test('zones: swift close, middle sub-mid, heavy mid, and nobody among the knights strikes from further than mid', () => {
  for (const k of R.KNIGHTS) { const z = R.zoneOf(R.strikeOf(k).range[1]); assert.equal(z, { light:'close', middle:'sub-mid', heavy:'mid' }[k.cls]);
    for (const a of R.activesOf(k)) if (a.shape !== 'ally' && !a.dash) assert(a.range[1] <= { light:2, middle:5.5, heavy:5.5 }[k.cls], k.id + ' ' + a.id); }
  // the circle closes to the slice of the cut: an upright cut is a narrow slice, a level one is wide
  const w = (id, i) => { const [a, b] = R.sectorOf(R.byId[id], R.strikeOf(R.byId[id], i)); return b - a; }; assert(w('thorin', 2) < 0.8 && w('thorin', 0) > 3);
});
test('only swift knights leave the ground for a floating monster, and it can be hit by all of them', () => {
  for (const k of R.KNIGHTS) { const b = R.battle({ seed:9 }), u = b.add(k, 'knights', -2, 0), m = b.add(R.byId.squall, 'monsters', 2, 0); m.life = m.max = 1e5; u.life = u.max = 1e5; let top = 0, climbs = 0;
    for (let i = 0; i < 60 * 25; i++) { b.step(1 / 60); assert(isFinite(u.x + u.y + u.z)); if (!u.tech) top = Math.max(top, u.y); climbs += b.events.filter(e => e.type === 'climb').length; b.events.length = 0; }
    assert(m.took > 0, k.id + ' can hurt it'); assert(u.took > 0, 'and it can hurt ' + k.id); assert.equal(climbs > 0, k.cls === 'light', k.id + ' on the wall'); if (k.cls !== 'light') assert(top < 0.1); }
});
test('nobody camps inside a heavy knight\'s own circle', () => {
  let n = 0, near = 0; for (const m of ['cairn', 'silt', 'loom']) for (let seed = 1; seed < 9; seed++) { const b = R.battle({ knights:['thorin'], monsters:[m], seed }); while (!b.over && b.time < 60) { b.step(1 / 60); b.events.length = 0; if (!b.over) { n++; near += b.gap(b.units[0], b.units[1]) < 1.3; } } }
  assert(near / n < 0.2, 'too close ' + (near / n).toFixed(2));
  // a free knight blocks, one in the middle of a swing does not
  const b = R.battle({ seed:3 }), k = b.add(R.byId.ragnar, 'knights', 0, 0), m = b.add(R.byId.cairn, 'monsters', 3, 0), w = m.def.attacks[1]; b.pairAt = 1e9; m.dir = Math.PI; b.rand = () => 0.2; b.blow(m, k, 10, ['earth'], w); assert(b.events.some(e => e.type === 'block'));
  b.events.length = 0; k.stagger = 0; b.use(k, R.strikeOf(k.def)); b.blow(m, k, 10, ['earth'], w); assert(!b.events.some(e => e.type === 'block'));
  assert.equal(new Set(R.KNIGHTS.map(q => R.FEEL[q.id].says)).size, 6);
});
test('the guard graph: every basic joins two known guards, every knight can keep going from any guard it reaches', () => {
  for (const k in R.BASICS) assert(R.GUARDS[R.BASICS[k].from] && R.GUARDS[R.BASICS[k].to], k);
  for (const k of R.KNIGHTS) { const S = R.STYLE[k.id]; assert(R.GUARDS[S.home] && S.basics.length >= 5, k.id); for (const b of S.basics) assert(R.BASICS[b], b); }
  assert.equal(new Set(R.KNIGHTS.map(k => R.STYLE[k.id].basics.join())).size, 6, 'no two knights share a set of basics');
});
test('plain sword work leads: basics outnumber tech skills, every blow taken is answered sometimes, and a parry opens the foe', () => {
  let basic = 0, tech = 0, parry = 0, answer = 0;
  for (const set of ['ember', 'night']) for (let seed = 1; seed < 9; seed++) { const b = R.battle({ knights:sets(set), monsters:sets('shallow'), seed }); while (!b.over && b.time < 90) { b.step(1 / 60); for (const e of b.events.splice(0)) { if (e.type === 'cast' && e.u.side === 'knights') { if (e.sk.basic) basic++; else if (!e.u.tech && (e.sk.cost > 0 || e.sk.burn)) tech++; } if (e.type === 'parry') { parry++; assert(e.by && e.u); } if (e.type === 'answer') answer++; } } }
  assert(basic > tech * 3, `basics ${basic}, tech ${tech}`); assert(parry > 10 && answer > parry / 2, `parries ${parry}, answers ${answer}`);
});
test('the leech grows a plate for each attack, up to three, and a blow breaks one', () => {
  const b = R.battle({ seed:5 }), m = b.add(R.byId.leech, 'monsters', 1.5, 0), k = b.add(R.byId.thorin, 'knights', 0, 0); m.life = m.max = k.life = k.max = 1e5; let top = 0, broke = 0;
  for (let i = 0; i < 60 * 25; i++) { b.step(1 / 60); top = Math.max(top, m.shell); assert(m.shell >= 0 && m.shell <= 3); broke += b.events.splice(0).filter(e => e.type === 'shellbreak').length; } assert(top > 0 && broke > 0, `${top} plates, ${broke} broken`);
});
test('the boss: its fire marks floor and wall, the throat opens after it, it roars at two thirds and one third, and marks stay capped', () => {
  const b = R.battle({ knights:sets('ember'), monsters:['ashmaw'], seed:2 }), m = b.units.find(u => u.def.boss), seen = {}; let most = 0; for (const u of b.units) if (u !== m) u.life = u.max = 1e6;
  for (let i = 0; i < 60 * 120 && !b.over; i++) { b.step(1 / 60); most = Math.max(most, b.marks.length); for (const q of b.marks) if (q.kind === 'fire') seen[q.wall ? 'wall' : 'floor'] = 1; for (const e of b.events.splice(0)) seen[e.type] = (seen[e.type] || 0) + 1; }
  assert(seen.wall && seen.floor && seen.breath && seen.throat, JSON.stringify(seen)); assert.equal(seen.roar, 2); assert(most <= 70, 'marks ' + most);
});
test('every element leaves its own mark', () => {
  for (const el of ['fire', 'ice', 'earth', 'lightning', 'wind', 'void', 'water', 'nature']) assert(R.MARKS[el].life > 0, el);
});
