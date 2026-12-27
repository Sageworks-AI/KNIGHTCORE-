// Version v6: Ashmaw. A few big moves that can be read, each with its opening, and the ways under it and over it. The numbers are in core/ashmaw.js.
import test from 'node:test'; import assert from 'node:assert/strict';
import { ASHMAW as A, coneOf, fits, inFire, isDragon, plateAt, stepsOf, wayOut } from '../core/ashmaw.js'; import { battle } from '../core/battle.js'; import { fromWall, innerRadius, makePassage, makeRoom } from '../core/room.js'; import { KNIGHTS, byId } from '../core/roster.js';

const DT = 1 / 60, SETS = [['thorin', 'sigrid', 'kara'], ['ragnar', 'freya', 'eira']], ALL = SETS.flat(), ROOMS = { passage:makePassage(), triangle:makeRoom({ sides:3 }), square:makeRoom({ sides:4 }), octagon:makeRoom({ sides:8 }) }, RAD = Math.PI / 180;
const start = (knights = SETS[0], o = {}) => { const b = battle({ knights, monsters:['ashmaw'], seed:7, version:'v6', ...o }); return { b, u:b.units.find(isDragon), K:b.units.filter(v => v.def.cls) }; };
const run = (b, sec, each) => { const E = []; for (let t = 0; t < sec; t += DT) { b.step(DT); const e = b.events.splice(0); E.push(...e); if (each?.(e) === true) break; } return E; };
const at = (v, x, z, dir = 0) => Object.assign(v, { x, z, dir, act:null, slide:null, load:null, heed:null, want:null, vx:0, vz:0 }), quiet = b => { b.think = () => {}; b.steer = () => ({ x:0, z:0 }); };
const inRoom = (b, v, more = 0.2) => b.walls.every(w => fromWall(w, v.x, v.z) > more - 1e-6);
const fights = [...Array(10)].map((_, i) => { const { b, u, K } = start(i % 5 === 4 ? ALL : SETS[i % 2], { seed:(i + 1) * 131, room:i % 5 === 3 ? ROOMS.octagon : i % 5 === 2 ? ROOMS.triangle : ROOMS.passage }), log = []; let most = 0, out = 0, slid = 0, still = 0;
  while (!b.over && b.time < 220) { const dir = u.dir, air = u.paws?.some(p => p.up); b.step(DT); for (const e of b.events.splice(0)) log.push({ ...e, plain:e.type === 'cast' && e.u === u && e.sk.move === 'limb' });
    if (u.alive && u.paws) { const a = Math.abs(Math.atan2(Math.sin(u.dir - dir), Math.cos(u.dir - dir))); if (a > 1e-6 && !air && !u.paws.some(p => p.up)) slid++; if (a > A.legs.turn * RAD * DT / A.legs.quick * 1.5) slid++; }
    for (const v of K) { if (v.alive && !inRoom(b, v)) out++; if (v.alive && v.wall && ['beneath', 'over'].includes(v.wall.leg)) { v.there = (v.there || 0) + DT; most = Math.max(most, v.there); } else v.there = 0; } }
  return { b, u, K, log, most, out, slid }; });

test('a fight without a dragon is the fight v5 gives', () => {
  for (const [knights, monsters] of [[SETS[0], ['silt', 'coil', 'watcher']], [SETS[1], ['leech', 'leech', 'leech']]]) { const play = version => { const b = battle({ knights, monsters, seed:77, version }), E = []; for (let i = 0; i < 3000; i++) { b.step(DT); E.push(...b.events.splice(0).map(e => e.type)); } return JSON.stringify([E, b.units.map(u => [u.x, u.z, u.life, u.aura])]); }; assert.equal(play('v6'), play('v5')); }
});

// ── order and openings ──
test('no big move comes twice running, bursts never follow the breath, plain blows lie between, and each has its opening', () => {
  const seen = new Set(); let n = 0;
  for (const { log, u } of fights) { let last = null, plain = 9, open = true; for (const e of log) { if (e.u !== u) continue; if (e.plain) plain++; if (e.type === 'opening') { assert.equal(e.kind, last); assert(e.sec >= 1); open = true; }
    if (e.type === 'big') { assert.notEqual(e.kind, last); assert(!(e.kind === 'bursts' && last === 'breath')); assert(plain >= 1, 'a plain blow before every big move'); assert(open, `${last} had no opening`); last = e.kind; plain = 0; open = false; seen.add(e.kind); n++; } } }
  assert.deepEqual([...seen].sort(), ['breath', 'bursts', 'crown', 'dome']); assert(n > 35, `${n} big moves in ten fights`);
});
test('the crowd decides: in front the breath, all round the crown, hurt fast the dome', () => {
  const first = (spots, pain = 0) => { const { b, u, K } = start(); K.forEach((v, i) => at(v, ...spots[i])); at(u, 0, 0, 0); Object.assign(u, { plains:9, bigAt:0, pain, life:u.max * 0.7, phase:1, rest:0 }); u.endCool = 99; b.rand = () => 0.9; b.think(u); return u.big?.kind; }, front = [[4, 0], [4.2, 1.2], [4.2, -1.2]], round = [[4, 0], [-3.2, 1], [0, -3]];
  assert.equal(first(front), 'breath'); assert.equal(first(round), 'crown'); assert.equal(first(front, 0.2), 'dome');
});
test('nothing cuts an opening short, not even the roar', () => {
  const { b, u, K } = start(); quiet(b); at(u, 0, 0); at(K[0], 3.2, 0); b.step(DT); b.starts(u, 'crown'); run(b, A.crown.look + A.crown.gap + 0.1); assert(u.vent && u.opened > 1.5); b.wound(K[0], u, u.max * 0.4, null); assert.equal(u.phase, 0, 'it waits'); run(b, A.crown.open); b.wound(K[0], u, 1, null); assert.equal(u.phase, 1, 'and comes with the next wound');
});

// ── the crown ──
test('every wave of rings can be escaped by every build from every place, in every room', () => {
  let n = 0, far = 0; for (const [name, room] of Object.entries(ROOMS)) for (const id of ALL) { const { b, u, K:[v] } = start([id], { room }), rnd = b.rand.bind(b); let i = 0; at(u, 0, 0); const mid = { x:u.x, z:u.z };
    for (let r = u.r + 0.5; r < 7; r += 0.6) for (let a = (r * 7) % 0.5; a < 6.28; a += 0.52) { const x = mid.x + Math.cos(a) * r, z = mid.z + Math.sin(a) * r, k = b.keep(x, z, 0.3, v.r); if (Math.hypot(k.x - x, k.z - z) > 0.01) continue;
      b.forget(u); b.forget(v); b.rings = []; b.marks = []; at(u, mid.x, mid.z); at(v, x, z, a + Math.PI); Object.assign(v, { life:v.max, rest:0.5, aura:20, burn:0, y:0, hop:null, wall:null, planted:0, guard:0 }); Object.assign(u, { life:u.max, phase:0, act:null, rest:0, endCool:99 }); b.rand = () => 0; b.starts(u, 'crown'); const E = run(b, A.crown.look + A.crown.gap + 0.05); b.rand = rnd; n++;
      assert(!E.some(e => e.type === 'scorched'), `${id} in the ${name} at ${r.toFixed(1)} m, ${(a / RAD).toFixed(0)}°`); assert.equal(E.filter(e => e.type === 'ringfall').length, 2); } }
  assert(n > 1200, `${n} places`);
});
test('the second wave falls where the first was safe', () => {
  const [p, q] = A.crown.rings, half = A.crown.thick / 2, hit = (L, d) => L.some(r => Math.abs(d - r) < half); for (let d = 2.9; d < 5.3; d += 0.01) assert(!(hit(p, d) && hit(q, d)), `${d} m is never burnt twice`); const mid = p.slice(1).map((r, i) => (r + p[i]) / 2); for (const m of mid) assert(hit(q, m), `${m} m is safe at first, and then not`);
});

// ── the breath ──
test('fire never passes a wall, and runs along it', () => {
  for (const room of Object.values(ROOMS)) { const { b, u } = start(SETS[0], { room }); for (let i = 0; i < 60; i++) { const p = b.keep(Math.cos(i) * i / 8, Math.sin(i * 1.7) * i / 8, 0.3, u.r); at(u, p.x, p.z); const C = coneOf(b, u, i * 0.7, A.breath); assert(inRoom(b, C, -0.01)); let spills = 0;
    for (const r of C.rays) for (const w of b.walls) assert(fromWall(w, C.x + Math.cos(r.a) * r.d, C.z + Math.sin(r.a) * r.d) > -1e-6); for (const s of C.spill) { spills++; assert(s.from >= 0 && s.to <= s.wall.L && s.to > s.from); } assert.equal(spills > 0, C.rays.some(r => r.wall)); } }
  const { b, u } = start(); at(u, 0, 0, 1.2); quiet(b); b.step(DT); b.starts(u, 'breath'); run(b, 3.4, () => { for (const m of b.marks) if (m.kind === 'fire') assert(b.walls.every(w => fromWall(w, m.x, m.z) > -0.01)); }); assert(b.marks.some(m => m.wall && m.kind === 'fire'), 'the wall burns'); assert(b.marks.some(m => m.wall && m.y > 6), 'up to the roof, which is low');
});
test('down, aim, still, fire, open: and while it is still nothing moves', () => {
  const { b, u, K } = start(); quiet(b); at(u, 0, 0); at(K[0], 5, 1.5, Math.PI); at(K[1], 9, 3); at(K[2], -9, -3); b.step(DT); b.starts(u, 'breath'); u.big.on = K[0]; const S = [], T = []; run(b, 3.6, E => { for (const e of E) if (e.type === 'stage') { S.push(e.stage); T.push(b.time); } if (u.big?.stage === 'still') { u.t0 ??= u.turn; assert.equal(u.turn, u.t0); assert.equal(u.low, 1); } });
  assert.deepEqual(S, ['down', 'aim', 'still', 'fire']); [A.breath.down, A.breath.aim, A.breath.still].forEach((s, i) => { if (i) assert(Math.abs(T[i + 1] - T[i] - s) < 0.05); }); assert(u.throat > 2 && u.vent.kind === 'breath' && u.low === 1, 'the throat lies open, down where it can be reached');
});
test('behind a raised shield it is safe, and the shield holds', () => {
  const { b, u, K:[heavy, shield, light] } = start(), spent = v => v.max - v.life; quiet(b); at(u, 0, 0); b.step(DT); b.starts(u, 'breath'); u.big.on = shield; run(b, A.breath.down + A.breath.aim * 0.5, () => { at(shield, 4.2, 0, Math.PI); at(heavy, 9, -3); at(light, -9, 3); }); assert(shield.wards); at(light, 5.4, 0, Math.PI); at(heavy, 4.6, 1.9, Math.PI); b.rand = () => 0.99; const E = run(b, 2.4);
  assert(E.some(e => e.type === 'shelter' && e.u === light)); assert.equal(spent(light), 0); assert(spent(shield) > 0 && spent(shield) < 40, `the shield took ${spent(shield).toFixed(0)}`); assert(shield.x > 4.3, 'and slid back'); assert(!shield.wards, 'and comes down again');
  const c = start(); quiet(c.b); at(c.u, 0, 0); c.b.step(DT); c.b.rand = () => 0.99; c.b.starts(c.u, 'breath'); c.u.big.on = c.K[2]; at(c.K[0], -9, 3); at(c.K[1], -9, -3); run(c.b, 2.5, () => { if (!c.u.breath) at(c.K[2], 5.4, 0, Math.PI); }); assert(spent(c.K[2]) > 10, 'without one it burns');
});

// ── the dome ──
test('the dome fits its room, leaves floor to fight on, and always falls', () => {
  for (const [name, room] of Object.entries(ROOMS)) { const { b, u } = start(SETS[0], { room }); quiet(b); at(u, 0, 0); b.step(DT); b.starts(u, 'dome'); const R = u.dome.R; assert(R >= u.r + 1.1 && R <= A.dome.reach, name); assert(R < innerRadius(room) + 0.1, `${name}: ${R.toFixed(2)} m`); const E = run(b, A.dome.close + A.dome.lasts + 0.2); assert(E.some(e => e.type === 'domefall') && E.some(e => e.type === 'opening' && e.kind === 'dome')); assert.equal(u.dome, null); }
  for (const { log, b } of fights) assert(Math.abs(log.filter(e => e.type === 'dome').length - log.filter(e => e.type === 'domefall').length) <= (b.over ? 1 : 0));
});
test('a blow lights one plate and breaks only that one, and three gone bring it down', () => {
  const { b, u, K:[v] } = start(); quiet(b); at(u, 0, 0); b.step(DT); b.starts(u, 'dome'); at(v, 7, 0, Math.PI); run(b, A.dome.close + 0.1); const life = u.life, sk = { id:'t', shape:'arc', range:[0, 4], power:1, cuts:[] }; at(v, u.dome.R + 0.6, 0.3, Math.PI);
  b.blow(v, u, 5, ['fire'], sk); const lit = u.dome.plates.filter(p => p.life < p.full); assert.equal(lit.length, 1); assert.equal(lit[0], plateAt(u.dome, Math.atan2(0.3, 1), 0)); assert.equal(u.life, life, 'and nothing gets through');
  const E = []; for (const a of [0.1, 1, 2]) { at(v, u.x + Math.cos(a) * 4.4, u.z + Math.sin(a) * 4.4, a); for (let i = 0; i < 20 && u.dome && plateAt(u.dome, a, 0).life > 0; i++) b.blow(v, u, 5, ['fire'], sk); } E.push(...b.events.splice(0)); assert.equal(E.filter(e => e.type === 'plate' && e.broken).length, 3); assert.equal(u.dome, null); assert(u.opened >= A.dome.open);
});
test('nobody walks through the dome but by a hole, and who stood firm stays inside', () => {
  const { b, u, K } = start(), [h, m, l] = K; at(u, 0, 0); at(h, 3.1, 0, Math.PI); at(m, -5.5, 0); at(l, 5.5, 1); h.planted = 3; b.step(DT); b.starts(u, 'dome'); const kept = b.think; b.think = v => { if (v !== u) kept(v); }; run(b, A.dome.close + 0.1); const D = u.dome; assert(D.in.has(h) && !D.in.has(m)); const inside = K.filter(v => D.in.has(v)); for (const p of D.plates) p.life = 1e6;
  run(b, 6, () => { if (!u.dome) return true; const d = v => Math.hypot(v.x - u.x, v.z - u.z); for (const v of K) if (v.alive && !v.wall) assert(inside.includes(v) ? d(v) < D.R + 0.02 : d(v) > D.R - 0.02, `${v.def.id} at ${d(v)}`); });
});

// ── legs, heat ──
test('it turns only while a foot is in the air, and a foot that lands hurts', () => {
  for (const f of fights) assert.equal(f.slid, 0); assert(fights.every(f => f.log.filter(e => e.type === 'tread').length > 40)); assert(fights.some(f => f.log.some(e => e.type === 'trodden')));
  const { b, u, K } = start(); at(u, 0, 0); at(K[0], -6, 0); K.slice(1).forEach((v, i) => at(v, -8, i)); u.lock = K[0]; const was = b.think; b.think = v => { if (v === u) v.want = K[0]; }; let t = 0; run(b, 5, () => { t += DT; return Math.abs(Math.cos(u.dir) + 1) < 0.05; }); assert(t > 1.5 && t < 4.5, `to turn round takes ${t.toFixed(1)} s`); b.think = was;
});
test('harm to one leg makes it kneel, which lowers its back', () => {
  const { b, u, K:[v] } = start(); quiet(b); at(u, 0, 0); at(v, 2, 2.6, -1.5); b.step(DT); const top = stepsOf(u)[2].y; b.wound(v, u, u.max * A.legs.hurt * 1.05, null, 1, { id:'t' }); b.step(DT); assert.equal(u.kneel?.leg, 0, 'the right fore leg, where the blow came from'); run(b, 0.5); assert(stepsOf(u)[2].y < top - 0.4 && u.opened > 1); run(b, 2); assert.equal(u.kneel, null);
});
test('the furnace burns by distance, and begins with one beat', () => {
  const lost = d => { const { b, u, K:[v] } = start(['ragnar']); quiet(b); at(u, 0, 0); at(v, u.r + v.r + d, 0, Math.PI); b.step(DT); v.planted = 9; u.frenzy = { t:6.5, i:0 }; const E = run(b, 5, () => { at(v, u.r + v.r + d, 0, Math.PI); u.frenzy.t = 5; }); return [v.max - v.life, E.filter(e => e.type === 'beat').length, E.some(e => e.type === 'stunned')]; }, L = [0.5, 1, 2, 3, 4].map(lost);
  L.slice(1).forEach(([n], i) => assert(n < L[i][0] || n === 0, `${L.map(q => q[0].toFixed(0))}`)); assert.equal(L[4][0], 0); assert(L.every(q => q[1] === 1)); assert(L[0][2] && !L[3][2]);
});

// ── under and over ──
test('only knights who fit go under, nobody stays there, and nobody leaves the room', () => {
  const { b, u, K } = start(ALL); assert.deepEqual(K.filter(v => fits(b, u, v)).map(v => v.def.id), ['kara', 'eira']); u.low = 0.5; assert(!K.some(v => fits(b, u, v)), 'and nobody while it is down');
  let under = 0, up = 0; for (const { log, most, out } of fights) { assert.equal(out, 0); assert(most < 3.2, `${most.toFixed(1)} s`); for (const e of log) { if (e.type === 'beneath') { under++; assert(['kara', 'eira'].includes(e.u.def.id)); } if (e.type === 'mount') up++; if (e.type === 'off') assert(e.n <= 3); } } assert(under > 15 && up > 5, `${under} under, ${up} over`);
});
test('when it crouches, whoever is beneath gets out or is crushed', () => {
  const { b, u, K } = start(['kara']), v = K[0]; at(u, 0, 0); at(v, 3, 0, Math.PI); Object.assign(v, { rest:0, pathAt:-99, aura:0 }); v.lock = u; b.step(DT); b.rand = () => 0; at(v, 3, 0, Math.PI); v.rest = 0; b.think(v); assert.equal(v.wall?.leg, 'beneath'); run(b, 0.1); b.starts(u, 'breath'); run(b, 0.9); assert.equal(v.wall, null); assert(Math.hypot(v.x - u.x, v.z - u.z) > u.r); assert(inRoom(b, v));
});

test('what it keeps on a fighter is put down again', () => {
  const { b, u, K } = start(); const own = v => JSON.stringify(Object.fromEntries(['big', 'vent', 'low', 'up', 'turn', 'lastBig', 'plains', 'pain', 'dome', 'paws', 'legs', 'kneel', 'hot', 'wish', 'heed', 'wards', 'trod', 'bigAt', 'domeAt', 'kneelAt', 'pathAt'].map(k => [k, k === 'dome' || k === 'big' || k === 'wish' || k === 'heed' ? !!v[k] : v[k]]))), clean = [u, ...K].map(own); run(b, 45); assert.notEqual(own(u), clean[0]); [u, ...K].forEach((v, i) => assert.equal(own(b.forget(v)), clean[i]));
  b.starts(u, 'crown'); b.depart(u); assert.equal(b.rings.length, 0); run(b, 1);
});
