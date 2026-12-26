// A roof and a few objects for each room that asks for them, and nothing for a room that does not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { battle } from '../core/battle.js';
import { buildDungeon } from '../core/layers.js';
import { ceilingAt, crownOf, headOf } from '../core/measure.js';
import { METRICS as M } from '../core/metrics.js';
import { blocksOf, furnish, nookOf, objectsOf, reachOf, tellObjects } from '../core/objects.js';
import { mkRng } from '../core/rng.js';
import { areaOf, clearSpot, cornersOf, fromWall, innerRadius, keepIn, makeRoom, wallsOf } from '../core/room.js';
import { openAt, openingOf, placeUnder, pointUnder, ribsOf, beamsOf, riseAt, roofOf, stonesOf, tellRoof } from '../core/roofs.js';
import { MONSTERS } from '../core/roster.js';
import { roomSvg } from '../view-svg/room.js';

const SIDES = [3, 4, 5, 6, 7, 8], VAULTS = Object.keys(M.roofs.vaults), copy = o => JSON.parse(JSON.stringify(o)), rooms = [], T = o => JSON.stringify(o, (k, v) => typeof v === 'number' ? Math.round(v * 10) / 10 : v);
for (let seed = 1; seed <= 200; seed++) rooms.push(buildDungeon(seed).rooms.map(r => furnish(r)));
/** One room for each shape and number of sides, whole, open at the top and with a fallen side. */
const samples = SIDES.flatMap(sides => VAULTS.filter(v => M.roofs.vaults[v].fits.includes(sides)).flatMap(vault => [0, -1, 1].map((hole, k) => { const r = makeRoom({ sides, seed:sides * 100 + k * 7 + vault.length, turn:sides + k }); r.roof = roofOf(r, { vault:[vault], tiers:[k + 1, k + 1], open:0 }); if (hole) r.roof.open = { side:hole < 0 ? -1 : r.roof.toward, wide:hole < 0 ? 0.25 : 0.6 }; return r; })));
const floorPoints = (room, n, seed = 1) => { const rng = mkRng(seed), W = wallsOf(room); return Array.from({ length:n }, () => { const a = rng() * 6.283, q = Math.sqrt(rng()) * room.radius; return keepIn(room, W, Math.cos(a) * q, Math.sin(a) * q, 0.02, 0); }); };
/** Everybody there is, at the smallest and the largest it is born: half its width and the top of its head. */
const bodies = [{ r:0.45, top:2.2 }, ...MONSTERS.flatMap(d => M.bodies[d.id].vary.map(k => ({ r:d.r * k ** M.growth.round, top:M.bodies[d.id].tall * k + (d.fly || 0) })))];

test('a room has a roof and objects only when somebody asks, and then always the same', () => {
  const r = makeRoom({ sides:5 }); assert(!('roof' in r) && !('objects' in r)); assert(buildDungeon(43).rooms.every(q => !q.roof && !q.objects));
  buildDungeon(43).rooms.forEach((q, i) => { furnish(q); assert.deepEqual(copy([q.roof, q.objects]), copy([rooms[42][i].roof, rooms[42][i].objects])); const had = copy(q.objects); furnish(q); assert.deepEqual(copy(q.objects), had); });
});
test('200 dungeons: at least nine rooms out of ten have a roof no other room there has', () => {
  let worst = 1; rooms.forEach((R, i) => { const n = new Map(); for (const r of R) { const k = T(r.roof); n.set(k, (n.get(k) || 0) + 1); } const own = R.filter(r => n.get(T(r.roof)) === 1).length / R.length; worst = Math.min(worst, own); assert(own >= 0.9, `seed ${i + 1}: ${own}`); });
  assert(worst > 0.9); const all = rooms.flat(), open = all.filter(r => r.roof.open).length / all.length; assert(open > 0.14 && open < 0.19, `${open} are open`); assert.equal(new Set(all.map(r => r.roof.vault)).size, VAULTS.length);
});
test('every part comes from the angles, the seed and the size', () => {
  for (const r of rooms.slice(0, 40).flat()) { const { vault, pitch, lean, toward, twist, tiers } = r.roof, half = 180 / r.sides; assert(M.roofs.vaults[vault].fits.includes(r.sides)); assert.equal(pitch, half); assert(Math.abs(twist) <= half + 0.05); assert(tiers >= 1 && tiers <= 3 && toward >= 0 && toward < r.sides); assert(lean < innerRadius(r) * M.roofs.lean * (180 - r.interior) / 120 + 0.01); }
  const most = SIDES.map(n => innerRadius(makeRoom({ sides:n })) && (180 - (n - 2) * 180 / n)); most.forEach((v, i) => i && assert(v < most[i - 1], 'less for wide angles'));
});
test('a wish narrows each part', () => {
  let open = 0; for (let seed = 1; seed <= 200; seed++) { const r = makeRoom({ sides:3 + seed % 6, seed }), q = roofOf(r, { vault:['beams', 'steps'], lean:[0.2, 0.4], twist:[3, 5], tiers:[2, 2], pitch:[20, 30], open:0.5 }); assert(['beams', 'steps'].includes(q.vault) && q.lean >= 0.2 && q.lean <= 0.4 && Math.abs(q.twist) >= 3 && Math.abs(q.twist) <= 5 && q.tiers === 2 && q.pitch >= 20 && q.pitch <= 30); if (q.open) open++; }
  assert(open > 75 && open < 125, `${open} of 200`); assert.notEqual(roofOf(makeRoom({ sides:3 }), { vault:['ribs'] }).vault, 'ribs', 'a pair that is left out stays out');
});
test('the ceiling has no jump anywhere, and starts under the top of the walls', () => {
  for (const r of samples) { const rng = mkRng(9), H = headOf(M, r).rest, name = `${r.roof.vault} ${r.sides}`; for (const p of floorPoints(r, 150, r.seed)) { const a = rng() * 6.283, y = ceilingAt(M, r, H, p.x, p.z); assert(y > 0 && y <= H + 1e-9, name); assert(Math.abs(ceilingAt(M, r, H, p.x + Math.cos(a) * 1e-7, p.z + Math.sin(a) * 1e-7) - y) < 0.01, `${name} jumps`); const q = placeUnder(r, p.x, p.z), o = pointUnder(r, q.v, q.s); assert(Math.hypot(o.x - p.x, o.z - p.z) < 1e-6, name); } }
});
test('its stones cover the whole floor but the hole, once', () => {
  const area = P => Math.abs(P.reduce((n, p, i) => { const q = P[(i + 1) % P.length]; return n + p.x * q.z - q.x * p.z; }, 0)) / 2;
  for (const r of samples) { const stones = stonesOf(r), hole = openingOf(r), name = `${r.roof.vault} ${r.sides}`; assert.equal(hole.length > 0, !!r.roof.open); assert(Math.abs((stones.reduce((n, s) => n + area(s.at), 0) + (hole.length ? area(hole) : 0)) / areaOf(r) - 1) < 0.02, name); assert(stones.length < 2600, `${name}: ${stones.length}`);
    for (const line of ribsOf(r)) for (const p of line) assert(!openAt(r, p.x, p.z)); if (r.roof.vault === 'beams') assert(beamsOf(r).length > 3); if (hole.length) { const m = hole.reduce((n, p) => ({ x:n.x + p.x / hole.length, z:n.z + p.z / hole.length }), { x:0, z:0 }); assert(openAt(r, m.x, m.z), name); } }
});
test('each ring is steeper than the last', () => {
  for (const r of samples.filter(r => r.roof.tiers > 1 && r.roof.vault === 'tent')) { const at = Array.from({ length:r.roof.tiers + 1 }, (_, i) => { const p = pointUnder(r, 0.3, 1 - i / r.roof.tiers); return riseAt(r, p.x, p.z); }); for (let i = 2; i < at.length; i++) assert(at[i] - at[i - 1] > at[i - 1] - at[i - 2] + 0.05); assert(Math.abs(at[at.length - 1] - 1) < 1e-9); }
});
test('nobody has a head through the roof who had not before, and the roof rises with the largest', () => {
  for (const r of samples) { const plain = { ...r, roof:undefined }; assert(1 - crownOf(M, r) >= 1 / M.rooms.headroom); for (const { r:wide, top } of bodies) { const h = headOf(M, r, top).height; for (const p of floorPoints(r, 25, 3)) { const q = keepIn(r, wallsOf(r), p.x, p.z, 0.3, wide); assert(ceilingAt(M, r, h, q.x, q.z) >= top || ceilingAt(M, plain, h, q.x, q.z) < top, `${r.roof.vault} ${r.sides}: ${top}`); } } }
  const r = samples[0]; assert(ceilingAt(M, r, 12, 0, 0) > ceilingAt(M, r, 10, 0, 0) * 1.19);
});
test('one to four objects, most often two, of every kind', () => {
  const all = rooms.flat(), n = [0, 0, 0, 0, 0], kinds = new Set(); for (const r of all) { n[r.objects.length]++; for (const o of r.objects) { kinds.add(o.kind); assert(M.objects.kinds[o.kind].on.includes(o.on)); for (const k of ['x', 'y', 'z', 'turn', 'size']) assert(isFinite(o[k])); } }
  assert.equal(n[0], 0); assert(n[2] > n[1] && n[2] > n[3] && n[3] > n[4] && n[4] > 0, n.join()); assert.equal(kinds.size, 8);
});
test('no object is where a body can be', () => {
  const segment = (a, b, p) => { const x = b.x - a.x, z = b.z - a.z, k = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z))); return Math.hypot(a.x + x * k - p.x, a.z + z * k - p.z); }; let standing = 0, hung = 0, walls = 0;
  for (const r of rooms.slice(0, 80).flat()) for (const o of r.objects) {
    const { r:half, low } = reachOf(r, o), name = `${r.name}, ${r.sides} sides: ${o.kind} ${o.on}`, B = blocksOf(r, o); assert(B.length && B.every(b => ['x', 'y', 'z', 'w', 'h', 'd'].every(k => isFinite(b[k])) && b.w > 0 && b.h > 0 && b.d > 0), name);
    if (o.on === 'corner') { standing++; for (const b of bodies) { const C = cornersOf(r, (innerRadius(r) - 0.3 - b.r) / innerRadius(r)); assert(Math.min(...C.map((c, i) => segment(c, C[(i + 1) % C.length], o))) >= b.r + half - 1e-3, `${name} in the way of a body ${b.r} m round`); } for (const b of B) assert(Math.hypot(b.x, b.z) + Math.min(b.w, b.d) / 2 < half * 1.12, name); }
    if (o.on === 'roof') { hung++; for (const b of bodies) assert(reachOf(r, o, headOf(M, r, b.top).height).low > b.top, `${name} in the face of one ${b.top} m tall`); assert(!openAt(r, o.x, o.z)); assert(B.every(b => b.y + b.h / 2 > -o.size - 0.02), name); }
    if (o.on === 'wall') { walls++; assert(low > M.rooms.door + 0.5 && low > M.rooms.torch + 0.8, name); assert(B.every(b => b.z + b.d / 2 <= 0.3 + 1e-9), name + ' stands out too far'); }
    if (o.on === 'floor') assert(B.every(b => b.y + b.h / 2 <= M.objects.flat + 1e-9), name + ' is not flat');
  }
  assert(standing > 100 && hung > 100 && walls > 100); for (const n of [5, 6, 7, 8]) assert(nookOf(makeRoom({ sides:n })).r * 2 < M.objects.kinds.urn.wide[0], 'wide corners have no room');
});
test('no object is before a door, on a stair or over a torch', () => {
  for (const r of rooms.flat()) { const W = wallsOf(r), along = (w, o) => (o.x - w.a.x) * w.ex + (o.z - w.a.z) * w.ez;
    for (const o of r.objects) { const half = reachOf(r, o).r, name = `${r.name}: ${o.kind} ${o.on}`; if (r.stair && o.on !== 'wall') assert(Math.hypot(o.x - r.stair.x, o.z - r.stair.z) > 1.4 + half, name);
      if (o.on !== 'roof') for (const d of r.doors) { const w = W[d.wall]; assert(fromWall(w, o.x, o.z) - half > (o.on === 'wall' ? 0 : 1.2) || Math.abs(along(w, o) - d.at) > d.width / 2 + half - 1e-3, name); }
      if (o.on === 'wall') { const i = W.findIndex(w => Math.abs(fromWall(w, o.x, o.z)) < 0.01); assert(i >= 0 && Math.abs(along(W[i], o) - clearSpot(r, W[i], i)) > 0.5 + o.size / 2, name); } } }
});
test('a fight is the same with a roof and objects as without', () => {
  for (const sides of [3, 6]) { const go = dress => { const room = makeRoom({ sides, seed:5 }); if (dress) furnish(room); const b = battle({ knights:['thorin', 'kara'], monsters:['loom', 'cairn'], seed:7, room, metrics:M }); for (let i = 0; i < 900; i++) b.step(1 / 60); return [b.height, b.units.map(u => [u.x, u.z, u.life])]; }; assert.deepEqual(go(true), go(false)); }
});
test('from above: a shape for every object, light where the roof is open, and the rest told in words', () => {
  for (const r of rooms[42]) { const svg = roomSvg(r); assert(!/NaN|undefined|Infinity/.test(svg)); assert.equal(svg.split('class="object"').length - 1, r.objects.length); assert.equal(svg.includes('class="opening"'), !!r.roof.open); assert(tellRoof(r).length > 40 && !/undefined|NaN/.test(tellRoof(r) + tellObjects(r))); }
  assert.deepEqual(objectsOf(rooms[42][3]), rooms[42][3].objects);
});
