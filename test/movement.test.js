import test from 'node:test';
import assert from 'node:assert/strict';
import { battle } from '../core/battle.js';
import { person } from '../core/body.js';
import { BODIES, cutClock } from '../core/knight-bodies.js';
import { MOVEMENT, moving, placeOf, stepTime, stoneAt, timed } from '../core/movement.js';
import { STEP } from '../core/play.js';
import { fromWall, makeRoom } from '../core/room.js';
import { BASICS, basicOf, byId, strikeOf } from '../core/roster.js';
import { idsOf } from '../tools/golden.js';

const start = (o = {}) => battle({ seed:7, version:'v4', ...o }), run = (f, sec, each) => { const E = []; for (let i = 0, n = Math.round(sec / STEP); i < n && !f.over; i++) { f.step(STEP); each?.(f); E.push(...f.events.splice(0)); } return E; };
const who = (f, id) => f.units.find(u => u.def.id === id), degOff = (u, foe) => { const a = Math.atan2(u.z - foe.z, u.x - foe.x) - foe.dir; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI; };
/** Somebody who only stands there: no attacks, no steps, and life enough. */
const quiet = (f, ...L) => { for (const u of L) { u.life = u.max = 1e5; u.rest = 1e6; u.stats = { ...u.stats, speed:1e-6, burst:[0, 0.2, 1e6], dodge:0 }; } };
const lockOn = (u, v) => { u.lock = v; u.lockAt = 1e9; };

test('knights end up in their places against one foe', () => {
  const got = { 3:[], 2:[], 1:[] };
  for (const [k, seed] of [['ember', 3], ['night', 4], ['ember', 5], ['night', 6]]) { const f = start({ knights:idsOf(k), monsters:['ashmaw'], seed }); run(f, 40, f => { const m = who(f, 'ashmaw'); if (f.time < 5 || Math.round(f.time * 60) % 6) return; for (const u of f.units) if (u.alive && u.def.cls && !u.wall && u.lock === m) got[u.stats.weight].push(degOff(u, m)); }); }
  const share = (L, [a, b]) => L.filter(d => d >= a - 12 && d <= b + 12).length / L.length; for (const w of [3, 2, 1]) assert.ok(got[w].length > 500 && share(got[w], MOVEMENT.places[w]) > 0.7, `weight ${w}: ${share(got[w], MOVEMENT.places[w])}`);
});
test('two of one kind take two sides', () => {
  const f = start({ knights:['thorin', 'sigrid', 'freya'], monsters:['ashmaw'] }), m = who(f, 'ashmaw'); quiet(f, m); for (const u of f.units) if (u !== m) lockOn(u, m); f.steer(who(f, 'sigrid'), m, 1, 0, 1);
  const a = placeOf(f, who(f, 'sigrid'), m), b = placeOf(f, who(f, 'freya'), m); assert.equal(a.side, -b.side); assert.equal(Math.abs(a.deg), 60); assert.equal(placeOf(f, who(f, 'thorin'), m).deg, 0);
});
test('the others wait until the foe has begun its answer to the heavy one', () => {
  const f = start({ knights:['thorin', 'kara'], monsters:['ashmaw'], seed:2 }), m = who(f, 'ashmaw'), k = who(f, 'kara'), t = who(f, 'thorin'); quiet(f, m, t); k.skillWait = k.techCool = 99;
  Object.assign(t, { x:0, z:0, dir:0 }); Object.assign(m, { x:m.r + 2.6, z:0, dir:Math.PI }); Object.assign(k, { x:m.x + m.r + 1, z:0.4, dir:Math.PI, rest:0 }); for (const u of [t, k]) lockOn(u, m); lockOn(m, t); f.time = 50;
  let first = null; const E = run(f, 3, f => { if (k.act && first === null) first = f.time; }); assert.ok(first > 50 + MOVEMENT.places.patience * 0.8, `struck at ${first}`);
  const g = start({ knights:['thorin', 'kara'], monsters:['ashmaw'], seed:2 }); const m2 = who(g, 'ashmaw'), k2 = who(g, 'kara'), t2 = who(g, 'thorin'); quiet(g, m2, t2); k2.skillWait = k2.techCool = 99; Object.assign(t2, { x:0, z:0 }); Object.assign(m2, { x:m2.r + 2.6, z:0, dir:Math.PI, answered:50 }); Object.assign(k2, { x:m2.x + m2.r + 1, z:0.4, dir:Math.PI, rest:0 }); for (const u of [t2, k2]) lockOn(u, m2); lockOn(m2, t2); g.time = 50;
  let soon = null; run(g, 1, g => { if (k2.act && soon === null) soon = g.time; }); assert.ok(soon !== null && soon < 50.6); assert.ok(E.length);
});

const hunted = () => { const f = start({ knights:['thorin', 'kara'], monsters:['silt', 'coil'], seed:3 }), t = who(f, 'thorin'), k = who(f, 'kara'), L = [who(f, 'silt'), who(f, 'coil')]; f.time = 30; f.cullAt = 1e9; Object.assign(t, { x:0, z:0, rest:0, techCool:99, skillWait:99, farCool:99, chargeCool:99 }); L.forEach((m, i) => Object.assign(m, { x:3 + i, z:i - 0.5, rest:3 })); Object.assign(k, { x:-6, z:0 });
  const pack = { on:k, from:0, by:40, go:false }; for (const m of L) { m.lock = k; m.lockAt = 30; m.hunt = { on:k, pack, until:36, by:40, go:false, side:1 }; } return { f, t, k, L }; };
test('a taunt breaks a hunt, has a price, and wears off', () => {
  const { f, t, k, L } = hunted(); const E = run(f, 1.6); assert.ok(E.some(e => e.type === 'taunt' && e.u === t)); for (const m of L) { assert.equal(m.lock, t); assert.equal(m.hunt, null); assert.ok(m.taunted.on === t); }
  assert.ok(t.planted > 0); const x = t.x, z = t.z; f.push(t, 0, 2, 0.2, true); assert.equal(t.slide, null, 'a planted knight steps out of nothing'); run(f, 1); assert.ok(Math.hypot(t.x - x, t.z - z) < 1.3);
  run(f, 5, f => { t.life = t.max; }); assert.equal(t.planted, 0); for (const m of L) if (m.alive) assert.equal(m.taunted, null); assert.ok(t.tauntCool > 5); assert.ok(k);
});
test('a second taunt on the same monster lasts half as long, and a boss is held for less', () => {
  const { f, t, L } = hunted(); run(f, 1.6); const [m] = L, one = MOVEMENT.taunt.lasts; f.land(t, { id:'taunt' }); assert.ok(Math.abs(m.taunted.t - one / 2) < 0.01);
  const g = start({ knights:['ragnar'], monsters:['ashmaw'] }), b = who(g, 'ashmaw'), r = who(g, 'ragnar'); Object.assign(r, { x:b.x - 4, z:0 }); g.land(r, { id:'taunt' }); assert.equal(b.taunted.t, MOVEMENT.taunt.boss);
});
test('a taunt does not stop a killing blow, it only decides whom it is meant for', () => {
  const { f, t, k, L } = hunted(), g = start({ knights:['thorin', 'kara'], monsters:['ashmaw'], seed:3 }), m = who(g, 'ashmaw'), a = who(g, 'thorin'), b = who(g, 'kara'); Object.assign(a, { x:0, z:0 }); Object.assign(m, { x:5, z:0 }); lockOn(m, b); g.use(m, m.end, true); const act = m.act; assert.ok(act.sk.execute); g.land(a, { id:'taunt' }); assert.equal(m.act, act); assert.equal(m.lock, a);
  m.frenzy = { t:5, i:0 }; g.land(a, { id:'taunt' }); assert.ok(m.frenzy); assert.ok(f && t && k && L);
});

/** A knight, alone with a foe that does nothing, who has just begun to hold a blow. */
function holding(id = 'thorin', foe = 'cairn', seed = 5) { const f = start({ knights:[id], monsters:[foe], seed }), u = who(f, id), m = who(f, foe); quiet(f, m); Object.assign(u, { x:-1, z:0, dir:0, rest:0, aura:80 }); Object.assign(m, { x:-1 + m.r + u.strike.range[1] * 0.7, z:0, dir:Math.PI }); f.events.length = 0; f.use(u, { ...basicOf(u.def, 'fall'), held:true }); return { f, u, m }; }
test('a blow that is held grows, and is let go when it is full', () => {
  const { f, u } = holding(), plain = timed('thorin', basicOf(byId.thorin, 'fall')).power; let top = 0, still = 0, dir = null, emptied = false; const E = run(f, 4, () => { emptied ||= top === 90 && !u.charge && u.opened > 0.5; if (!u.charge) return; assert.ok(u.charge.deg >= top); top = u.charge.deg; if (u.charge.stage === 'closed') { still += STEP; dir ??= u.dir; assert.equal(u.dir, dir, 'the aim is fixed'); } });
  const go = E.find(e => e.type === 'letgo'), end = E.find(e => e.type === 'contact' && e.by === u); assert.equal(top, 90); assert.ok(still > 0.2); assert.ok(go.force > 1.4 && go.force <= 1.8); assert.ok(Math.abs(go.sk.power / plain - go.force) < 0.01); assert.ok(E.some(e => e.type === 'contact')); assert.ok(end); assert.equal(u.charge, null); assert.ok(emptied, 'and it stands open after it');
});
test('enough harm breaks a charge, a little does not', () => {
  const a = holding(); run(a.f, 1.4); assert.ok(a.u.charge.deg > MOVEMENT.charge.gather); const aura = a.u.aura; a.f.wound(a.m, a.u, a.u.max * 0.05, null); assert.ok(a.u.charge); a.f.wound(a.m, a.u, a.u.max * 0.05, null); assert.equal(a.u.charge, null); assert.equal(a.u.act, null); assert.ok(a.u.aura < aura - 10); assert.ok(run(a.f, 0.05).some(e => e.type === 'chargebroken'));
  const b = holding(); run(b.f, 0.2); b.f.wound(b.m, b.u, b.u.max * 0.05, null); assert.equal(b.u.charge, null, 'one strong hit ends it while it gathers');
});
test('a charge pushes others out, the light ones most, and monsters hold blows as well', () => {
  const moved = id => { const f = start({ knights:[id], monsters:['cairn'], seed:4 }), u = who(f, id), m = who(f, 'cairn'); u.stats = { ...u.stats, speed:1e-6, burst:[0, 0.2, 1e6] }; u.rest = 1e6; f.watch = () => {}; Object.assign(m, { x:0, z:0, dir:Math.PI, rest:0 }); Object.assign(u, { x:-m.r - 1.2, z:0, dir:0 }); m.lock = u; const sk = { ...m.attacks[0], shape:'arc', range:[0, 5], held:true }; f.use(m, sk, true); let far = 0, x = u.x; assert.ok(m.charge); run(f, 1.9, () => { far = Math.max(far, x - u.x); }); return far; };
  const swift = moved('eira'), heavy = moved('thorin'); assert.ok(swift > heavy * 1.5, `${swift} ${heavy}`); assert.ok(heavy > 0.02);
  const f = start({ knights:['eira'], monsters:['cairn'], seed:4 }), u = who(f, 'eira'), m = who(f, 'cairn'); u.rest = 1e6; f.watch = () => {}; Object.assign(m, { x:0, z:0 }); Object.assign(u, { x:-2.5, z:0 }); lockOn(m, u); f.use(m, { ...m.attacks[0], shape:'arc', range:[0, 4], dash:0, held:true }, true); run(f, 1); u.x = -11; const early = run(f, 0.1).find(e => e.type === 'letgo'); assert.ok(early.deg < 90 && early.deg > 30 && early.force < 1.8, 'let go early when the prey is out of reach');
  let n = 0; for (const seed of [1, 2]) n += run(start({ knights:idsOf('ember'), monsters:idsOf('deep'), seed }), 40).filter(e => e.type === 'letgo' && !e.u.def.cls).length; assert.ok(n > 2, `${n} held by monsters`);
});

test('a wall stops a swing', () => {
  const f = start({ knights:['thorin'], monsters:['cairn'] }), u = who(f, 'thorin'), m = who(f, 'cairn'); quiet(f, m); Object.assign(m, { x:2.5, z:3 }); const level = basicOf(u.def, 'level').cuts[0], w = f.walls.find(w => w.nz < -0.5);
  Object.assign(u, { x:0, z:2.9, dir:0 }); m.z = 2.9; const S = stoneAt(f, u, level); assert.ok(S && S.early && S.wall === w && Math.abs(fromWall(w, S.x, S.z)) < 0.3); u.z = 0; m.z = 0; assert.equal(stoneAt(f, u, level), null);
  u.z = m.z = 2.9; assert.equal(stoneAt(f, u, { roll:0, from:0, to:0, thrust:true }), null); f.events.length = 0; f.use(u, basicOf(u.def, 'level')); const time = u.act.sk.time, E = run(f, 1.1), cut = E.find(e => e.type === 'cut' && e.u === u); assert.ok(E.some(e => e.type === 'stone' && e.early)); assert.ok(!E.some(e => e.type === 'contact' && e.by === u)); assert.ok(Math.abs(cut.cut.to - cut.cut.from) < Math.abs(level.to - level.from)); assert.ok(!u.act || u.act.sk.time > time);
});
test('a wall stops a body that was pushed, and hurts it for the way it had left', () => {
  const thrown = far => { const f = start({ knights:['sigrid'], monsters:['silt'], seed:9 }), u = who(f, 'silt'), k = who(f, 'sigrid'); quiet(f, u, k); const room = f.room.wide / 2; Object.assign(u, { x:0, z:room - 0.3 - u.r - 0.3, slide:null }); Object.assign(k, { x:0, z:0, dir:Math.PI / 2 }); const life = u.life; f.events.length = 0;
    const el = f.element; f.element(k, u, 'wind', 1, { cost:1 }, 1); const S = u.slide; Object.assign(S, { x:0, z:far / S.over }); f.blow = () => {}; u.thrown = { slide:S, by:k }; assert.ok(el); const E = run(f, 0.5), hit = E.find(e => e.type === 'slam'); assert.ok(u.z <= room - 0.29 - u.r + 0.02); return { hit, lost:life - u.life, u, f }; };
  const a = thrown(1.2), b = thrown(2.4); assert.ok(a.hit && b.hit); assert.ok(b.lost > a.lost && a.lost > 0); assert.ok(b.f.marks.some(m => m.wall)); assert.ok(b.hit.by.def.id === 'sigrid');
});
test('what the codex or a skill pushes is thrown, and own steps are not', () => {
  const f = start({ knights:['kara'], monsters:['silt'], seed:3 }), k = who(f, 'kara'), m = who(f, 'silt'); m.stats = { ...m.stats, dodge:0 }; f.blow(k, m, 5, ['wind'], { ...basicOf(k.def, 'draw'), plain:false }); assert.ok(m.thrown && m.thrown.by === k); k.thrown = null; f.push(k, 0, 1, 0.1, true); assert.equal(k.thrown, null); assert.ok(k.slide.over >= stepTime('kara', 1) - 1e-9);
});
test('with a wall behind there is no step back, only along it. Swift ones leave a wall as they came', () => {
  const f = start({ knights:['sigrid'], monsters:['silt'], seed:3 }), k = who(f, 'sigrid'), m = who(f, 'silt'), half = f.room.wide / 2; Object.assign(k, { x:0, z:half - 0.3 - k.r, dir:-Math.PI / 2 }); Object.assign(m, { x:0, z:0 }); lockOn(k, m); f.push(k, Math.PI / 2, 1.5, 0.2, true); assert.ok(Math.abs(Math.sin(k.slide.a)) < 0.01); assert.ok(f.events.some(e => e.type === 'pinned'));
  const g = start({ knights:['eira'], monsters:['cairn'], seed:3 }), e = who(g, 'eira'), c = who(g, 'cairn'); quiet(g, c); e.rest = 9; e.lock = c; Object.assign(c, { x:9, z:2 }); Object.assign(e, { x:0, z:half - 1.4 }); g.push(e, Math.PI / 4, 4, 0.2, true); const E = run(g, 0.7), k2 = E.find(x => x.type === 'kick'); assert.ok(k2 && Math.abs(k2.a + Math.PI / 4) < 0.01); assert.ok(e.z < half - 0.9);
});
test('nobody leaves the room, in any shape of it', () => {
  for (const [i, room] of [undefined, makeRoom({ sides:3 }), makeRoom({ sides:5 }), makeRoom({ sides:8 })].entries()) { const f = start({ knights:idsOf(i % 2 ? 'night' : 'ember'), monsters:idsOf(['deep', 'grave', 'shallow', 'boss'][i]), seed:i + 20, ...(room ? { room } : {}) }); run(f, 25, f => { for (const u of f.units) assert.ok(isFinite(u.x + u.z + u.dir + u.life) && f.walls.every(w => fromWall(w, u.x, u.z) > 0.25), `${u.def.id} at ${f.time}`); }); }
});

test('each far blow travels its own way, hurts, and stops at a wall', () => {
  for (const [id, kind] of [['thorin', 'furnace'], ['ragnar', 'stones'], ['sigrid', 'disc'], ['freya', 'bolts']]) {
    const f = start({ knights:[id], monsters:['cairn'], seed:6 }), u = who(f, id), m = who(f, 'cairn'); quiet(f, m, u); Object.assign(u, { x:-4, z:0, dir:0 }); Object.assign(m, { x:1.2, z:0 }); const F = MOVEMENT.far[id]; f.land(u, { id:F.id, shape:'far', power:F.power }); assert.equal(f.flights[0].kind, kind); const E = run(f, 3); assert.ok(E.some(e => e.type === 'contact' && e.u === m), id); assert.equal(f.flights.length, 0);
    const g = start({ knights:[id], monsters:['cairn'], seed:6 }), w = who(g, id), n = who(g, 'cairn'); quiet(g, w, n); Object.assign(w, { x:0, z:0, dir:Math.PI / 2 }); Object.assign(n, { x:0, z:-3 }); if (id === 'freya') Object.assign(n, { x:0, z:0.5 }); g.land(w, { id:F.id, shape:'far', power:F.power }); if (id === 'freya') { g.flights[0].to = { x:0, z:9 }; } const A = run(g, 3); assert.ok(A.some(e => e.type === 'spread'), id + ' at the wall'); if (id === 'sigrid') assert.equal(A.filter(e => e.type === 'bounce').length, 1);
  }
  assert.equal(MOVEMENT.far.kara, undefined); assert.equal(MOVEMENT.far.eira, undefined);
});

test('a heavier weapon is slower, and no number says so', () => {
  const cut = BASICS.level.cut, over = id => timed(id, basicOf(byId[id], 'level')).time; assert.ok(over('ragnar') > over('thorin') && over('thorin') > over('kara') && over('kara') > over('eira'));
  const now = cutClock('kara', cut).whole, was = BODIES.kara; BODIES.kara = { ...person({ sex:'f', mass:61, armour:10, vigour:1.3, bones:was.bones, held:[{ mass:3.4, length:1.7, at:0.3 }, null] }), id:'kara', both:false }; try { assert.ok(timed('kara', basicOf(byId.kara, 'level')).time > now * 1.2, 'the same knight with a greatsword'); } finally { BODIES.kara = was; }
  assert.ok(stepTime('thorin', 1.2) > stepTime('eira', 1.2)); assert.ok(!/slow|wind|time/i.test(Object.keys(MOVEMENT.body).join()));
});
test('a cut keeps what it does each second, whatever time it takes', () => {
  for (const id of ['thorin', 'ragnar', 'freya', 'kara', 'eira']) for (let i = 0; i < 2; i++) { const a = strikeOf(byId[id], i), b = timed(id, a), gap = b.time + b.settle; assert.ok(b.wind < b.time); if (b.settle > 0) assert.equal(b.power, a.power); else assert.ok(Math.abs(b.power / a.power - 1) < 1e-9 || b.power > a.power && gap > a.time); }
});

test('forget puts down all of it, and a demo or a second layer changes nothing', () => {
  const f = start({ knights:['thorin', 'kara'], monsters:['silt'] }), u = who(f, 'thorin'), keys = new Set(Object.keys(u)); run(f, 20); Object.assign(u, { planted:3, tauntCool:4, taunted:{ on:u, t:1 }, thrown:{}, charge:{}, face:{}, place:{ on:u }, answered:9, farCool:7 }); f.forget(u); assert.equal(u.planted + u.tauntCool + u.answered, 0); for (const k of ['charge', 'taunted', 'thrown', 'face', 'place', 'settling']) assert.equal(u[k], null, k);
  assert.ok(keys.has('charge')); assert.equal(moving(f), f);
});
