/* Ashmaw, the dragon: a few big moves that can be read, each with its opening. A layer over a fight with groups, and version v6 (versions.js). A fight without a dragon is the fight that v5 gives, to the last number.
 *
 *   burning(fight)                the fight, now by all of these rules
 *   coneOf(fight, u, a, F)        fire from the mouth at this angle: { x, z, a, half, rays:[{ a, d, wall }], far, spill:[{ wall, x, z, from, to, high, roof }] }. No ray is longer than the way to the wall
 *   inFire(fight, C, v)           whether somebody stands in that fire: 'line', 'spill' or null
 *   wayOut(fight, v, R)           { x, z, far }: the nearest place where this knight is safe from a wave of rings, or null when it stands safe already
 *   fits(fight, u, v)             whether this knight can go under this dragon as it stands now
 *   stepsOf(u)                    where a climber stands on it: tail, back and shoulder as { id, x, y, z }
 *   fight.starts(u, kind)         this dragon begins breath, bursts, crown or dome now, whatever the order says
 *
 * ORDER    two or so plain blows, then a big move, and never the same one twice running. Hurt hard and fast: the dome. A crowd in front: fire. A crowd all round: the crown. Short bursts are the quick alternative to the breath,
 *          and never come straight after it. Every big move ends in an opening, and nothing cuts one short, not even the roar at a third of its life, which waits.
 * BREATH   down, aim, still, fire, open. The front knees fold, the neck follows one knight, and then nothing moves for a moment. The fire stops at walls, runs along them, and climbs to the roof if that is low. Whoever is behind a raised
 *          shield is safe. Afterwards the throat lies open within reach.
 * CROWN    it looks up, and rings show on the floor. They fall in two waves, the second where it was safe the first time. From any place the way out is a step.
 * DOME     24 plates, eight ways round and three high, as wide as the room lets it be. Those who stand firm stay inside with the dragon. A blow lights up one plate and breaks only that one. Three gone, or time, and all of it falls.
 * LEGS     it walks and turns on diagonal pairs of legs, and turns only while a pair is in the air. A foot that lands hurts whoever is under it. Harm goes to the nearest leg, and enough of it makes that leg kneel.
 * FURNACE  a frenzy begins with one beat that stuns whoever stands close, but for a raised shield. While it lasts its skin burns by distance.
 * UNDER    swift knights who fit run between its legs and cut from below. Before they go in they know where they come out. When it crouches the space closes, and whoever is there gets out or is crushed.
 * OVER     while it kneels or lies open they climb it: tail, back, shoulder, a cut on each, until something under them moves.
 *
 * All numbers are in ASHMAW. What it keeps on a fighter is put down by fight.forget(u). fight.rings are rings that are still to fall, for the views to draw. On a dragon:
 *   big { kind, stage, t, aim }, vent { kind, t } (the opening), low (0 to 1, how far it is down), turn (the neck, from where the body faces), up (0 to 1, looking up), dome { t, R, holes, plates, fell }, paws [{ x, z, up, t }], legs [harm], kneel { leg, t }.
 * New events: big, stage, fire, burst, spill, shelter, crown, ringfall, scorched, dome, plate, domefall, opening, tread, trodden, kneel, beat, beneath, through, crushed, mount, off.
 */
import { ceilingAt } from './measure.js';
import { stepTime } from './movement.js';
import { fromWall } from './room.js';
import { cutsOf, strikeOf } from './roster.js';

const RAD = Math.PI / 180, TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), dirTo = (u, v) => Math.atan2(v.z - u.z, v.x - u.x), apart = (u, v) => Math.hypot(v.x - u.x, v.z - u.z), ease = p => p * p * (3 - 2 * p);

// Metres, seconds and degrees. Every one of these is a guess.
export const ASHMAW = {
  /** How hard each set hits, as in metrics.js. Only the boss differs from v5. */
  balance:{ shallow:1.55, deep:1.34, grave:1.97, boss:1.79 },
  /** crowd: how much more life it has for each knight after the third, as a share of its own. */
  crowd:0.38,
  /** between: plain blows before a big move, from and to. wait: seconds from the end of one to the next, first: before the first. near: the crowd is counted this far from its skin. front: degrees to either side that are in front. bursts: how often a breath is short bursts instead. pain: share of life lost lately that draws the dome, forget: how fast that fades, a second. hale: no dome above this share of life. */
  order:{ between:[1, 2], wait:2.5, first:5, near:6, front:38, bursts:0.4, pain:0.09, forget:0.12, hale:0.85 },
  /** down, aim, still, fire, open: seconds of each stage. turn: how fast the neck aims, degrees a second, and most: how far. half: degrees from the middle of the fire to its edge, and mouth: how wide it is where it begins. reach: metres. harm: of each lick, every so many seconds. floor: patches it leaves are this far apart.
   *  spill: how far it runs along a wall for each metre it had left, and at most. climb: how far up it goes for each metre it had left, and roof: the least. A ceiling lower than that is reached. drop: how far the front of the body comes down. guard: what gets through a raised shield, and slide: how fast the fire pushes it back. */
  breath:{ down:0.9, aim:0.7, still:0.25, fire:1.6, open:3, turn:35, most:42, half:7.5, mouth:0.35, reach:12, harm:12, every:0.2, floor:1.7, spill:0.5, spillMost:3, climb:0.8, roof:1.5, drop:1.1, guard:0.12, slide:0.35 },
  /** n bursts, sign: seconds before each, fire: how long, turn: degrees of neck between two, most: how far to a side, reach: metres, harm: of each, open: seconds. */
  bursts:{ n:3, sign:0.45, fire:0.35, turn:16, most:70, half:9, mouth:0.35, reach:5, harm:24, open:1, low:0.28 },
  /** look: seconds of growl before the first wave, gap: from the first to the second. rings: how far each is from the middle of the dragon. thick: metres. harm: share of a knight's life. open: seconds. */
  crown:{ look:1.4, gap:1.2, rings:[[1.5, 3.7, 5.9], [2.6, 4.8]], thick:1, harm:0.27, open:2 },
  /** close: seconds until it stands. lasts: at most. again: before the next. reach: how wide it would like to be, room: how much floor it leaves round the body at the least, air: from the wall. ways, high: plates. plate: share of its life each one holds. holes: gone until it falls. heavy: how much more a heavy knight does to one. shove: how far knights are thrown as it closes, by weight 1, 2 and 3. open: seconds when it is broken, late: when it only ran out. */
  dome:{ close:1.2, lasts:8, again:30, reach:6.5, room:1.35, air:0.12, ways:8, high:3, plate:0.014, holes:3, heavy:1.5, shove:[0, 2.6, 2, 0.4], open:2, late:1.2 },
  /** paws: where each stands from the middle of the body, right fore, left fore, right hind, left hind. pairs that go together. step: seconds, quick: the shortest. turn: degrees at each step. slack: metres a paw may be off before it moves. r: how far round it a landing foot hurts. harm. again: seconds before the same knight is trodden on again.
   *  hurt: share of its life one leg takes, heals: share a second, kneel: seconds, rest: before the next. */
  legs:{ paws:[[1.42, 1.16], [1.42, -1.16], [-1.55, 1.16], [-1.55, -1.16]], pairs:[[0, 3], [1, 2]], step:0.42, quick:0.24, turn:30, slack:0.3, r:0.75, harm:6, again:1, hurt:0.07, heals:0.004, kneel:2, rest:18 },
  /** beat: how far from its skin, stun by weight 1, 2 and 3, and after so many seconds. heat: life a second at 0, 1, 2, 3 and 4 m from its skin. every: seconds. shy: under this share of life a knight keeps out of it, at so many metres. */
  furnace:{ beat:2.5, stun:[0, 1.4, 1, 0.5], after:0.35, heat:[12, 7, 3.4, 1, 0], every:0.5, shy:0.3, away:3.2 },
  /** belly: how high it is, spare: how much lower a knight must be. crouch: how low each weight can get, as a share of its height. speed: metres a second, out: faster when the space closes. shut: how far down the body crushes whoever is left, and harm: share of life. wait: seconds before the same knight goes again. chance: at each look. lane: degrees to either side of a way between two legs. power: of the cut from below. */
  under:{ belly:1.21, spare:0.1, crouch:[0, 0.6, 0.72, 0.8], speed:6.5, out:1.7, shut:0.6, harm:0.12, wait:9, chance:0.35, lane:24, power:1.3 },
  /** Where a climber stands, metres in front of the middle, and how high. fall and hind: how much each step feels of a crouch, and of a hind leg that gives way. hop, cut, off: seconds. n: cuts at most. from: how near it must be. */
  over:{ steps:[{ id:'tail', at:-3.1, y:3, fall:-0.2, hind:1.9 }, { id:'back', at:-0.9, y:3.55, fall:0.35, hind:0.55 }, { id:'shoulder', at:0.9, y:3.8, fall:0.9, hind:0.5 }], side:0.35, hop:0.34, cut:0.36, off:0.42, wait:10, chance:0.6, power:1.15, from:3.4 },
  /** How likely a knight reads each move in time, by weight 1, 2 and 3. busy: times this in the middle of a technique. */
  sees:{ breath:[0, 0.92, 0.88, 0.85], bursts:[0, 0.75, 0.65, 0.55], crown:[0, 0.9, 0.86, 0.84], busy:0.6 }
};
const A = ASHMAW, heft = u => u.stats.weight || 2;
export const isDragon = u => u.def.id === 'ashmaw' && !!u.M;

/** How far from here to the wall along this angle, for any wall of the room. */
function stoneFrom(b, x, z, a) { let d = 1e9, wall = null; const c = Math.cos(a), s = Math.sin(a); for (const w of b.walls) { const f = -(w.nx * c + w.nz * s); if (f < 1e-6) continue; const q = Math.max(0, fromWall(w, x, z)) / f; if (q < d) { d = q; wall = w; } } return { d, wall }; }
export function coneOf(b, u, a, F) {
  const out = Math.min(u.r + 0.4, Math.max(0, stoneFrom(b, u.x, u.z, a).d - 0.05)), x = u.x + Math.cos(a) * out, z = u.z + Math.sin(a) * out, half = F.half * RAD, rays = [], spill = []; let far = 0;
  for (let i = -2; i <= 2; i++) { const q = a + half * i / 2, S = stoneFrom(b, x, z, q), d = Math.min(F.reach, S.d); rays.push({ a:q, d, wall:S.d < F.reach ? S.wall : null }); far = Math.max(far, d); }
  if (F.spill) for (const wall of new Set(rays.map(r => r.wall).filter(Boolean))) {      // what it had left runs along the stone, to both sides
    const L = rays.filter(r => r.wall === wall), on = L.map(r => (x + Math.cos(r.a) * r.d - wall.a.x) * wall.ex + (z + Math.sin(r.a) * r.d - wall.a.z) * wall.ez), rest = F.reach - Math.min(...L.map(r => r.d)), left = Math.min(F.spillMost, rest * F.spill), from = Math.max(0, Math.min(...on) - left), to = Math.min(wall.L, Math.max(...on) + left), m = (Math.min(...on) + Math.max(...on)) / 2, px = wall.a.x + wall.ex * m, pz = wall.a.z + wall.ez * m;
    const top = ceilingAt(b.M, b.room, b.height, px + wall.nx * 0.1, pz + wall.nz * 0.1), high = F.roof + rest * F.climb; spill.push({ wall, x:px, z:pz, from, to, high:Math.min(top, high), roof:top < high }); }
  return { x, z, a, half, mouth:F.mouth, rays, far, spill };
}
export function inFire(b, C, v) {
  const x = v.x - C.x, z = v.z - C.z, on = x * Math.cos(C.a) + z * Math.sin(C.a), off = Math.abs(z * Math.cos(C.a) - x * Math.sin(C.a)); if (on > -0.2 && on < C.far + v.r && off < C.mouth + Math.tan(C.half) * Math.max(0, on) + v.r * 0.6) return 'line';
  for (const s of C.spill) { const k = (v.x - s.wall.a.x) * s.wall.ex + (v.z - s.wall.a.z) * s.wall.ez; if (k > s.from && k < s.to && fromWall(s.wall, v.x, v.z) < 0.35 + v.r + 0.3) return 'spill'; } return null;
}
const burnt = (R, x, z, more = 0) => { const d = Math.hypot(x - R.x, z - R.z); return R.rings.some(q => Math.abs(d - q) < R.thick / 2 + more); };
export function wayOut(b, v, R) {
  if (!burnt(R, v.x, v.z, 0.08)) return null; let best = null;
  for (let far = 0.15; far <= 4 && !best; far += 0.1) for (let i = 0; i < 32; i++) { const a = i / 32 * TAU, x = v.x + Math.cos(a) * far, z = v.z + Math.sin(a) * far; if (burnt(R, x, z, 0.12) || Math.hypot(x - R.x, z - R.z) < R.by.r + v.r + 0.46) continue; const p = b.keep(x, z, 0.42, v.r); if (Math.hypot(p.x - x, p.z - z) > 0.01) continue; const spare = Math.min(...R.rings.map(q => Math.abs(Math.hypot(x - R.x, z - R.z) - q))); if (!best || spare > best.spare) best = { x, z, far, spare }; }
  return best;
}
export function fits(b, u, v) { const U = A.under, tall = b.M?.bodies[v.def.id]?.tall; return !!tall && tall * U.crouch[heft(v)] <= U.belly - (u.low || 0) * A.breath.drop - U.spare; }
export function stepsOf(u) { const c = Math.cos(u.dir), s = Math.sin(u.dir), O = A.over; return O.steps.map(q => ({ id:q.id, x:u.x + c * q.at, z:u.z + s * q.at, y:q.y - A.breath.drop * (q.fall * (u.low || 0) + (u.kneel ? 0.5 * (u.kneel.leg > 1 ? q.hind : q.fall) * ease(clamp(Math.min(u.kneel.t, A.legs.kneel - u.kneel.t) * 4)) : 0)) })); }
/** Which plate is between a dragon and this side of it. row: 0 at the floor, 2 at the top. */
export const plateAt = (M, a, row) => M.plates[Math.floor((wrap(a) + Math.PI) / TAU * M.ways + 1e-9) % M.ways + row * M.ways];

export function burning(b) {
  if (b.dragons) return b; b.dragons = true; b.rings = [];
  const was = {}; for (const k of ['use', 'think', 'blow', 'wound', 'roar', 'step', 'forget', 'depart', 'steer', 'inside', 'gap', 'breathe', 'scale', 'push']) was[k] = b[k].bind(b);
  const fresh = u => isDragon(u) ? Object.assign(u, { big:null, vent:null, low:0, up:0, turn:0, lastBig:null, bigAt:null, plains:0, need:A.order.between[0], pain:0, dome:null, domeAt:-99, paws:null, pair:0, legs:[0, 0, 0, 0], kneel:null, kneelAt:-99, hot:null, wish:null, cool:{ ...u.cool, breath:1e9 } }) : Object.assign(u, { heed:null, wards:false, trod:0, pathAt:-99 });
  const add = b.add.bind(b); b.add = (...o) => fresh(add(...o)); b.units.forEach(fresh); b.forget = u => fresh(was.forget(u));
  b.depart = u => { b.rings = b.rings.filter(R => R.by !== u); for (const v of b.units) if (isDragon(v)) { v.dome?.in.delete(u); if (v.big?.on === u) v.big.on = null; } was.depart(u); };
  const measure = b.measureBoss.bind(b); b.measureBoss = () => { measure(); const n = b.units.filter(u => u.side === 'knights').length; if (n > 3) for (const u of b.units) if (isDragon(u)) u.life = u.max = Math.round(u.def.life * (0.8 + (n - 3) * A.crowd)); }; b.measureBoss();
  const soft = u => u.frozen > 0 || u.stagger > 0, knights = u => b.foes(u).filter(v => v.def.cls), skin = (u, v) => apart(u, v) - u.r - v.r, own = v => v.wall && (v.wall.leg === 'beneath' || v.wall.leg === 'over'), shut = u => !!u.dome && u.dome.t >= A.dome.close;
  const stage = (u, name) => { u.big.stage = name; u.big.t = 0; b.say('stage', u, { kind:u.big.kind, stage:name }); };

  // ── a big move, from its first sign to its opening ──
  const begin = (u, kind) => {
    const q = u.big = { kind, stage:'', t:0, on:u.lock && u.lock.alive ? u.lock : b.nearest(u), n:0, side:u.side2 *= -1, act:null }; Object.assign(u, { load:null, slide:null, wish:null, charge:null, chain:null }); u.act = null;
    was.use(u, { id:kind, name:NAMES[kind], kind:'active', plain:true, big:true, shape:'self', move:kind, cost:0, cool:0, el:0, range:[0, 10], power:0, force:0, wind:99, time:99 }, true); q.act = u.act; u.lastBig = kind; u.pain *= 0.5; b.say('big', u, { kind, on:q.on });
    if (kind === 'breath') stage(u, 'down'); if (kind === 'bursts') stage(u, 'sign');
    if (kind === 'crown') { const C = A.crown, id = ++b.look; C.rings.forEach((rings, wave) => b.rings.push({ id:id + '-' + wave, by:u, wave, x:u.x, z:u.z, rings, thick:C.thick, t:C.look + wave * C.gap, full:C.look + wave * C.gap, told:new Set(), minds:new Set() })); stage(u, 'look'); b.say('crown', u, {}); }
    if (kind === 'dome') raise(u);
  };
  b.starts = (u, kind) => { u.dome = null; begin(u, kind); return u.big; };             // a big move now, for a page or a test that wants to see one
  const over = (u, open, kind = u.big.kind) => { if (u.big && u.act === u.big.act) u.act = null; u.big = null; u.breath = null; u.vent = { kind, t:open }; u.opened = Math.max(u.opened, open); u.rest = Math.max(u.rest, open); u.plains = 0; u.need = A.order.between[0] + Math.floor(b.rand() * (A.order.between[1] - A.order.between[0] + 1)); u.bigAt = b.time + open + A.order.wait; if (kind === 'breath') u.throat = open; b.say('opening', u, { kind, sec:open }); };
  /** What the crowd asks for. Null when there is no reason, or nobody near. */
  const pick = u => {
    const O = A.order, L = knights(u).filter(v => skin(u, v) < O.near), at = v => Math.abs(wrap(dirTo(u, v) - u.dir)) / RAD; if (!L.length) return null; const front = L.filter(v => at(v) < O.front).length, aim = L.some(v => at(v) < A.bursts.most);
    if (u.pain > O.pain && b.time - u.domeAt > A.dome.again && u.life < u.max * O.hale && u.lastBig !== 'dome') return 'dome';
    const short = aim && u.lastBig !== 'breath' && u.lastBig !== 'bursts', want = front && front >= L.length - front ? (short && b.rand() < O.bursts ? 'bursts' : 'breath') : 'crown'; if (want !== u.lastBig) return want;
    return want === 'crown' ? front ? 'breath' : short ? 'bursts' : null : L.some(v => skin(u, v) < 3.5) ? 'crown' : null;
  };
  const NAMES = { breath:'Furnace breath', bursts:'Three short breaths', crown:'Crown of fire', dome:'Dome of plates' };
  /** The neck goes after a knight, no faster and no further than it can. */
  const aimAt = (u, to, rate, most, dt) => { const want = clamp(wrap(to - u.dir), -most * RAD, most * RAD); u.turn += clamp(want - u.turn, -rate * RAD * dt, rate * RAD * dt); };
  const blaze = (u, F, great, a) => { const C = coneOf(b, u, a, F); u.breath = { t:0, dur:F.fire, a, far:C.far + u.r + 0.4, from:0, to:0, great, F, cone:C, licks:0, next:0, hurt:new Map(), told:new Set() }; for (const s of C.spill) b.say('spill', u, { ...s, great }); return C; };
  function drive(u, dt) {
    const q = u.big, B = A.breath, S = A.bursts, C = A.crown; q.t += dt; if (q.on && !q.on.alive) q.on = null; const on = q.on || b.nearest(u);
    if (q.kind === 'breath') {
      if (q.stage === 'down') { u.low = ease(clamp(q.t / B.down)); if (on) aimAt(u, dirTo(u, on), B.turn * 0.5, B.most, dt); if (q.t >= B.down) { stage(u, 'aim'); wards(u); } }
      else if (q.stage === 'aim') { if (on) aimAt(u, dirTo(u, on), B.turn, B.most, dt); if (q.t >= B.aim) { stage(u, 'still'); warn(u, B, 'breath', u.dir + u.turn); } }
      else if (q.stage === 'still') { if (q.t >= B.still) { stage(u, 'fire'); blaze(u, B, true, u.dir + u.turn); b.say('fire', u, { great:true, a:u.breath.a, cone:u.breath.cone }); } }
      else if (!u.breath) { for (const v of b.units) if (v.wards) v.wards = false; over(u, B.open); }
    } else if (q.kind === 'bursts') {
      const to = Math.min(1, dt * 7); u.low += (S.low - u.low) * to;
      if (q.stage === 'sign') { if (on) { if (!q.n) aimAt(u, dirTo(u, on), 150, S.most, dt); else { const go = q.side * S.turn * RAD * dt / S.sign * (q.n % 2 ? 1 : 1); u.turn = clamp(u.turn + go, -S.most * RAD, S.most * RAD); } } if (!q.warned && q.t > S.sign * 0.3) { q.warned = true; if (q.n === 1 && on) q.side = Math.sign(wrap(dirTo(u, on) - u.dir - u.turn)) || q.side; warn(u, S, 'bursts', u.dir + u.turn + (q.n ? q.side * S.turn * RAD * (1 - q.t / S.sign) : 0)); }
        if (q.t >= S.sign) { stage(u, 'burst'); blaze(u, S, false, u.dir + u.turn); b.say('burst', u, { n:q.n, a:u.breath.a, cone:u.breath.cone }); } }
      else if (!u.breath) { q.warned = false; if (++q.n >= S.n) over(u, S.open); else stage(u, 'sign'); }
    } else if (q.kind === 'crown') { u.up += ((q.stage === 'look' ? 1 : 0.55) - u.up) * Math.min(1, dt * 5); u.turn *= 1 - Math.min(1, dt * 5); if (q.stage === 'look' && q.t >= C.look) stage(u, 'fall'); else if (q.stage === 'fall' && q.t >= C.gap) over(u, C.open); }
    else if (q.kind === 'dome') { if (u.dome && u.dome.t >= A.dome.close) { if (u.act === q.act) u.act = null; u.big = null; u.rest = 0.3; } else if (!u.dome) u.big = null; }
  }
  /** Fire that does not sweep: a cone that stands, and what of it runs along the walls. */
  b.breathe = (u, dt) => {
    const f = u.breath; if (!f.cone) return was.breathe(u, dt); const F = f.F, C = f.cone; f.t += dt; f.next -= dt;
    if (f.next <= 0 && f.t < f.dur) { f.next = f.great ? F.every : 9; const p = f.great ? 0.75 : 1.5, L = knights(u), guards = L.filter(v => v.wards && inFire(b, C, v) === 'line');
      if (f.great && f.licks % 2 === 0 || !f.great && u.big?.n === A.bursts.n - 1) { const s = f.great ? F.floor : 1.4; for (let d = 0.8 + b.rand() * 0.8; d < C.far - 0.3; d += s) { const x = C.x + Math.cos(C.a) * d, z = C.z + Math.sin(C.a) * d; if (!guards.some(g => behind(C, g, { x, z }))) b.mark('fire', x, z, 0.6 + d * 0.1, { by:u }); } }
      if (f.great && f.licks < 6) for (const s of C.spill) { const k = f.licks / 5, w = s.wall; for (const g of [-1, 1]) { const at = (s.from + s.to) / 2 + g * (s.to - s.from) / 2 * k * 0.9; b.mark('fire', w.a.x + w.ex * at, w.a.z + w.ez * at, 1.1, { by:u, wall:w, y:0.9 + k * (s.high - 1.6) }); } }
      f.licks++;
      for (const v of L) { const at = inFire(b, C, v); if (!at || v.y > 1.6 || own(v)) continue; const G = guards.find(g => g !== v && behind(C, g, v)); if (G) { if (!f.told.has(v)) { f.told.add(v); b.say('shelter', v, { by:G }); } continue; }
        let n = F.harm * u.force * p * (at === 'spill' ? 0.7 : 1) * (1 - (v.stats.armour || 0)) * (1 - (v.stats.glance || 0)); if (v.guard > 0) n *= v.guardX;
        if (v.wards) { n *= F.guard ?? A.breath.guard; v.brace = 0.4; const e = b.keep(v.x + Math.cos(C.a) * A.breath.slide * F.every, v.z + Math.sin(C.a) * A.breath.slide * F.every, 0.3, v.r); v.x = e.x; v.z = e.z; if (!f.told.has(v)) { f.told.add(v); b.say('block', v, { by:u }); } } else { if (v.burn <= 0) b.say('ignite', v); v.burn = Math.max(v.burn, 1.5); v.burnBy = u; if (!v.heed && !v.slide && !soft(v) && !v.wall) aside(u, v, C); }
        b.wound(u, v, n, 'fire'); } }
    if (f.t >= f.dur) u.breath = null;
  };
  const behind = (C, g, v) => { const G = Math.hypot(g.x - C.x, g.z - C.z), D = Math.hypot(v.x - C.x, v.z - C.z); return D > G && Math.abs(wrap(Math.atan2(v.z - C.z, v.x - C.x) - Math.atan2(g.z - C.z, g.x - C.x))) < Math.atan2(g.r + 0.45, Math.max(0.5, G)); };

  // ── what the knights make of it ──
  const reads = (v, what) => b.rand() < A.sees[what][heft(v)] * (v.tech ? A.sees.busy : 1), free = v => !soft(v) && !(v.root > 0) && !(v.web && v.web.held);
  const go = (v, x, z, till) => { const far = Math.hypot(x - v.x, z - v.z); if (v.tech) b.stopTechnique(v, 'end'); Object.assign(v, { act:null, combo:0, riposte:null, hop:null, y:0, load:null, charge:null, face:null, planted:0, wall:null }); v.heed = { x, z, till }; if (far > 0.05) { const a = Math.atan2(z - v.z, x - v.x), over = Math.max(0.12, stepTime(v.def.id, far)); v.slide = { x:(x - v.x) / over, z:(z - v.z) / over, t:over, over, a, fast:true }; b.say('rush', v, { a, d:far, over }); } if (far > 0.05) b.say('answer', v, { how:'clear' }); };
  /** Out of the fire, or behind a shield if one is nearer. */
  const aside = (u, v, C) => {
    const c = Math.cos(C.a), s = Math.sin(C.a), x = v.x - C.x, z = v.z - C.z, on = Math.max(0, x * c + z * s), off = z * c - x * s, wide = C.mouth + Math.tan(C.half) * (on + 0.3) + v.r + 0.25; let best = null; const T = [1, -1].map(k => ({ x:C.x + c * on - s * wide * k, z:C.z + s * on + c * wide * k, k:Math.abs(off - wide * k) }));
    for (const g of b.units) if (g.wards && g !== v && g.alive) { const a = Math.atan2(g.z - C.z, g.x - C.x), D = Math.hypot(g.x - C.x, g.z - C.z) + 1; T.push({ x:C.x + Math.cos(a) * D, z:C.z + Math.sin(a) * D, k:Math.hypot(C.x + Math.cos(a) * D - v.x, C.z + Math.sin(a) * D - v.z) * 0.6 }); }
    for (const p of T) { const q = b.keep(p.x, p.z, 0.36, v.r); if (Math.hypot(q.x - p.x, q.z - p.z) < 0.35 && Math.hypot(q.x - u.x, q.z - u.z) > u.r + v.r * 0.9 && (!best || p.k < best.k)) best = { ...q, k:p.k }; } if (best && best.k < 4) go(v, best.x, best.z, b.time + 0.5);
  };
  const warn = (u, F, what, a) => { const C = coneOf(b, u, a, F); for (const v of knights(u)) if (!v.wards && free(v) && !v.wall && inFire(b, C, v) && reads(v, what)) aside(u, v, C); };
  /** Who has a shield plants it where the fire will come. */
  const wards = u => { const C = coneOf(b, u, u.dir + u.turn, { ...A.breath, half:A.breath.half + 14 }); for (const v of knights(u)) if (v.def.shield && free(v) && !v.wall && !v.tech && inFire(b, C, v)) { v.wards = true; Object.assign(v, { act:null, combo:0, slide:null, charge:null }); } };
  const fall = (R, dt) => {
    R.t -= dt; if (R.t < 1.2 && (R.wave === 0 || !b.rings.some(o => o.by === R.by && o.wave < R.wave))) for (const v of knights(R.by)) {
      if (!R.told.has(v)) { R.told.add(v); if (reads(v, 'crown')) R.minds.add(v); } if (!R.minds.has(v) || !free(v) || v.wall && !own(v) || v.heed && v.slide || R.t < 0.08) continue; const w = wayOut(b, v, R);
      if (w && R.t < stepTime(v.def.id, w.far) + 0.3) go(v, w.x, w.z, b.time + R.t); else if (!w && !v.heed && R.t < 0.5) go(v, v.x, v.z, b.time + R.t); }          // who stands safe stays there until it has fallen
    if (R.t > 0) return; R.over = true; b.say('ringfall', R.by, { ring:R }); const u = R.by;
    for (const q of R.rings) { const n = Math.max(5, Math.round(q * 2.6)); for (let i = 0; i < n; i++) { const a = i / n * TAU + R.wave, x = R.x + Math.cos(a) * q, z = R.z + Math.sin(a) * q; if (b.walls.every(w => fromWall(w, x, z) > 0.2)) b.mark('fire', x, z, 0.62, { by:u, ...(R.wave ? {} : { hot:0 }) }); } }
    for (const v of knights(u)) if (burnt(R, v.x, v.z) && !own(v)) { b.say('scorched', v, { by:u }); if (v.burn <= 0) b.say('ignite', v); v.burn = 1.5; v.burnBy = u; b.wound(u, v, v.max * A.crown.harm * u.force / 1.64 * (v.guard > 0 ? v.guardX : 1) * (1 - (v.stats.armour || 0) / 2), 'fire'); }
  };

  // ── the dome ──
  const raise = u => {
    const D = A.dome, near = Math.min(...b.walls.map(w => fromWall(w, u.x, u.z))); u.domeAt = b.time; const R = clamp(near - D.air, u.r + D.room, Math.max(u.r + D.room, D.reach));
    u.dome = { t:0, R, ways:D.ways, holes:0, in:new Set(), plates:Array.from({ length:D.ways * D.high }, (_, i) => ({ i:i % D.ways, row:Math.floor(i / D.ways), life:u.max * D.plate, full:u.max * D.plate, lit:0 })) }; stage(u, 'close'); b.say('dome', u, { R });
    for (const v of knights(u)) { const far = Math.min(D.shove[heft(v)], R + v.r + 0.4 - apart(u, v)); if (far > 0 && !v.wall && !(v.planted > 0)) { v.act = v.tech ? v.act : null; was.push(v, dirTo(u, v), far, 0.4); } }
  };
  const hole = (u, v) => plateAt(u.dome, dirTo(u, v), 0).life <= 0, inDome = (u, v) => u.dome.in.has(v);
  /** Nobody walks through it, but through a hole at the floor. */
  const wall = u => { const M = u.dome; for (const v of knights(u)) { if (own(v)) continue; const d = apart(u, v), a = dirTo(u, v); if (hole(u, v)) { if (d < M.R) M.in.add(v); else M.in.delete(v); continue; } const to = M.in.has(v) ? Math.min(d, M.R - v.r) : Math.max(d, M.R + v.r); if (Math.abs(to - d) < 1e-4) continue; let q = { x:u.x + Math.cos(a) * to, z:u.z + Math.sin(a) * to }; if (!M.in.has(v)) for (let i = 0; i < 6; i++) { q = b.keep(q.x, q.z, 0.3, v.r); const e = Math.hypot(q.x - u.x, q.z - u.z); if (e >= to - 0.01) break; const s = Math.sign(q.x - u.x) || 1; if (b.room.long) q.x = u.x + s * Math.sqrt(Math.max(0, to * to - (q.z - u.z) ** 2)); else { q.x = u.x + (q.x - u.x) / e * to; q.z = u.z + (q.z - u.z) / e * to; } }
    v.x = q.x; v.z = q.z; } };
  const drop = (u, by) => { const M = u.dome; if (!M) return; u.dome = null; u.fallen = { R:M.R, plates:M.plates, at:b.time }; b.say('domefall', u, { by, holes:M.holes, R:M.R }); if (u.act && !u.act.sk.execute) u.act = null; u.big = null; over(u, by ? A.dome.open : A.dome.late, 'dome'); };
  const between = (p, q) => { const u = isDragon(p) && p.dome ? p : isDragon(q) && q.dome ? q : null; if (!u || !shut(u)) return null; const v = u === p ? q : p; return inDome(u, v) || own(v) ? null : { u, v }; };
  b.gap = (u, v) => isDragon(v) && shut(v) && u.side !== v.side && !inDome(v, u) && !hole(v, u) ? Math.max(0, apart(u, v) - v.dome.R) : was.gap(u, v);
  b.blow = (u, v, x, els, sk, stray) => {
    const X = between(u, v); if (!X) return was.blow(u, v, x, els, sk, stray); const M = X.u.dome, row = X.v.y > 1 || heft(X.v) === 1 ? 2 : heft(X.v) === 2 ? 1 : 0, p = plateAt(M, dirTo(X.u, X.v), row);
    if (X.u === u) { if (plateAt(M, dirTo(u, v), 0).life <= 0) return was.blow(u, v, x, els, sk, stray); return false; }                          // its own blows stop there too
    if (p.life <= 0) return was.blow(u, v, x, els, sk, stray); const n = x * (heft(u) === 3 ? A.dome.heavy : 1); p.life -= n; p.lit = 1; u.stop = Math.max(u.stop, 0.03 * heft(u)); const broken = p.life <= 0; if (broken) M.holes++; b.say('plate', v, { by:u, i:p.i, row:p.row, n, broken }); if (M.holes >= A.dome.holes) drop(v, u); return true;
  };

  // ── legs ──
  const home = (u, i, x = u.x, z = u.z, dir = u.dir) => { const [f, s] = A.legs.paws[i], c = Math.cos(dir), e = Math.sin(dir); return [x + c * f - e * s, z + e * f + c * s]; };
  const stand = u => { u.paws = A.legs.paws.map((_, i) => { const [x, z] = home(u, i); return { x, z, up:false, t:0, over:1, from:[x, z], to:[x, z] }; }); };
  const lands = (u, i) => { const p = u.paws[i], L = A.legs; b.say('tread', u, { leg:i, x:p.x, z:p.z }); for (const v of knights(u)) if (v.y < 0.5 && !(v.trod > b.time) && Math.hypot(v.x - p.x, v.z - p.z) < L.r + v.r) { v.trod = b.time + L.again; b.say('trodden', v, { by:u }); if (v.dodge !== 0) b.blow(u, v, L.harm * u.force, ['earth'], TREAD, true); } };
  const TREAD = { id:'tread', name:'Tread', plain:true, shape:'ring', move:'limb', range:[0, 1], power:0 };
  /** The body turns only while two feet are in the air, so the turn comes in steps. Returns how far it may turn now. */
  const walk = (u, want, dt) => {
    if (!u.paws) stand(u); const L = A.legs, P = u.paws, v = Math.hypot(u.vx, u.vz), planted = !!u.big || !!u.kneel || !!u.vent || u.act && (u.act.sk.slice || u.act.done) && !u.slide, over = clamp(1.05 / Math.max(0.1, v * 2), L.quick, L.step), need = planted ? 0 : want, most = L.turn * RAD;
    let may = 0; P.forEach((p, i) => { if (!p.up) return; p.t += dt; const k = clamp(p.t / p.over), e = ease(k); p.x = p.from[0] + (p.to[0] - p.from[0]) * e; p.z = p.from[1] + (p.to[1] - p.from[1]) * e; if (k >= 1) { p.up = false; lands(u, i); } });
    const air = P.filter(p => p.up); if (air.length && !planted) may = clamp(need, -most * dt / air[0].over, most * dt / air[0].over);
    if (!air.length) { const off = i => { const [x, z] = home(u, i); return Math.hypot(P[i].x - x, P[i].z - z); }, worst = L.pairs.map(q => Math.max(...q.map(off))), far = Math.max(...worst); if (far > (planted ? 1.1 : L.slack) || Math.abs(need) > 6 * RAD) {
      const j = worst[0] === worst[1] ? 1 - u.pair : worst[1] > worst[0] + 0.15 ? 1 : worst[0] > worst[1] + 0.15 ? 0 : 1 - u.pair, turn = clamp(need, -most, most) * 1.5, T = far > 1.1 ? L.quick * 0.7 : over; u.pair = j; for (const i of L.pairs[j]) { const [x, z] = home(u, i, u.x + u.vx * T * 1.5, u.z + u.vz * T * 1.5, u.dir + turn); Object.assign(P[i], { up:true, t:0, over:T, from:[P[i].x, P[i].z], to:[x, z] }); } } }
    return may;
  };
  const kneel = u => { u.legs.forEach((n, i) => { if (n < 1 || u.kneel || u.big || u.vent || u.dome || b.time - u.kneelAt < A.legs.rest) return; const L = A.legs; u.legs[i] = 0; u.kneelAt = b.time; if (u.act && u.act.sk.execute && !u.act.done) return; u.kneel = { leg:i, t:L.kneel }; u.act = null; u.charge = null; u.opened = Math.max(u.opened, L.kneel); u.rest = Math.max(u.rest, L.kneel); b.say('kneel', u, { leg:i, sec:L.kneel }); }); };

  // ── heat ──
  const heatAt = d => { const H = A.furnace.heat, k = clamp(d, 0, H.length - 1), i = Math.min(H.length - 2, Math.floor(k)); return H[i] + (H[i + 1] - H[i]) * (k - i); };
  const furnace = (u, dt) => {
    if (!u.frenzy) { u.hot = null; return; } const F = A.furnace, H = u.hot ||= { t:0, beat:false, next:F.every }; H.t += dt; H.next -= dt;
    if (!H.beat && H.t >= F.after) { H.beat = true; b.say('beat', u, { far:F.beat }); for (const v of knights(u)) if (skin(u, v) < F.beat && !between(u, v)) { if (v.def.shield && Math.cos(dirTo(v, u) - v.dir) > 0.2 && !v.act) { v.brace = 0.5; b.say('block', v, { by:u }); continue; } if (v.stunCool > 0 || v.tech) continue; if (own(v)) v.wall = null; v.stagger = Math.max(v.stagger, F.stun[heft(v)]); v.act = null; } }
    if (H.next <= 0) { H.next += F.every; for (const v of knights(u)) { if (between(u, v)) continue; const n = heatAt(Math.max(0, skin(u, v))) * F.every * u.force / 1.64; if (n > 0.05) b.wound(u, v, n * (1 - (v.stats.armour || 0)), 'fire'); } }
  };

  // ── under it and over it ──
  const near90 = a => { const k = Math.round(a / (Math.PI / 2)) * Math.PI / 2; return Math.abs(wrap(a - k)) < A.under.lane * RAD ? k : null; };
  /** The way out is chosen first: straight through between the legs, or to a side if there is stone behind it. */
  const under = (u, v) => {
    const a = wrap(dirTo(u, v) - u.dir), way = near90(a); if (way === null || !fits(b, u, v)) return false; const R = u.r + v.r + 0.4, outs = [way + Math.PI, way + Math.PI / 2, way - Math.PI / 2].map(q => ({ x:u.x + Math.cos(u.dir + q) * R, z:u.z + Math.sin(u.dir + q) * R })).filter(p => { const k = b.keep(p.x, p.z, 0.32, v.r); return Math.hypot(k.x - p.x, k.z - p.z) < 0.02; }); if (!outs.length) return false;
    const to = outs[0], far = apart(u, v) + R; Object.assign(v, { slide:null, load:null, hop:null, combo:0, face:null }); v.wall = { leg:'beneath', by:u, t:0, over:far / A.under.speed, from:[v.x, v.z], mid:[u.x, u.z], to:[to.x, to.z], on:b.faces[0] || b.walls[0], n:0 }; v.pathAt = b.time; const o = v.wall.over, sk = strikeOf(v.def, 1);
    v.act = { sk:{ ...sk, shape:'line', wind:o * 0.42, time:o * 0.95, step:undefined, leap:undefined, dash:undefined, power:sk.power * A.under.power, below:true }, t:0, done:false, last:false, cuts:cutsOf(v.def, sk), n:0 }; b.say('beneath', v, { by:u, to:v.wall.to }); return true;
  };
  const climb = (u, v) => { const S = stepsOf(u), side = Math.sign(wrap(dirTo(u, v) - u.dir)) || 1; if (Math.hypot(S[0].x - v.x, S[0].z - v.z) > A.over.from + 1) return false; const p = b.keep(S[0].x, S[0].z, 0.3, v.r); if (Math.hypot(p.x - S[0].x, p.z - S[0].z) > 0.3) return false; Object.assign(v, { slide:null, load:null, hop:null, combo:0, face:null, act:null }); v.pathAt = b.time; v.wall = { leg:'over', by:u, t:0, over:A.over.hop, from:[v.x, 0, v.z], i:0, stage:'hop', side, on:b.faces[0] || b.walls[0], n:0, x:u.x, z:u.z, dir:u.dir }; b.say('mount', v, { by:u }); return true; };
  const jumpOff = (v, w, why) => { const u = w.by, a = u.dir + w.side * Math.PI / 2; Object.assign(w, { stage:'off', t:0, over:A.over.off, from:[v.x, v.y, v.z] }); const p = b.keep(v.x + Math.cos(a) * (u.r + v.r + 0.5), v.z + Math.sin(a) * (u.r + v.r + 0.5), 0.32, v.r); w.to = [p.x, 0, p.z]; if (v.act && !v.act.done) v.act = null; b.say('off', v, { by:u, why, n:w.n }); };
  b.scale = (v, dt) => {
    const w = v.wall; if (!own(v)) return was.scale(v, dt); const u = w.by; v.vx = v.vz = 0; v.moving = 1; if (!u.alive && w.stage !== 'off') { if (w.leg === 'over') jumpOff(v, w, 'fell'); else { v.wall = null; v.y = 0; return; } }
    if (w.leg === 'beneath') {
      const hurry = u.low > 0.03 || u.big; w.t += dt * (hurry ? A.under.out : 1); const p = Math.min(1, w.t / w.over), q = 1 - p, x0 = v.x, z0 = v.z; v.x = q * q * w.from[0] + 2 * q * p * w.mid[0] + p * p * w.to[0]; v.z = q * q * w.from[1] + 2 * q * p * w.mid[1] + p * p * w.to[1]; v.y = 0; if (Math.hypot(v.x - x0, v.z - z0) > 1e-3) v.dir = Math.atan2(v.z - z0, v.x - x0);
      if (u.low > A.under.shut && !w.crushed && apart(u, v) < u.r) { w.crushed = true; b.say('crushed', v, { by:u }); b.wound(u, v, v.max * A.under.harm, 'earth'); if (!v.alive) { v.wall = null; return; } }
      if (p >= 1) { v.wall = null; v.rest = 0.1; v.dir = dirTo(v, u); b.say('through', v, { by:u }); } return;
    }
    w.t += dt; const p = Math.min(1, w.t / w.over), S = stepsOf(u), stirs = Math.hypot(u.x - w.x, u.z - w.z) > 0.35 || Math.abs(wrap(u.dir - w.dir)) > 0.12 || u.big || u.act || u.dome || !(u.kneel || u.vent);
    if (w.stage === 'off') { v.x = w.from[0] + (w.to[0] - w.from[0]) * p; v.z = w.from[2] + (w.to[2] - w.from[2]) * p; v.y = w.from[1] * (1 - p * p); if (p >= 1) { v.wall = null; v.y = 0; v.rest = 0.2; } return; }
    if (stirs) return jumpOff(v, w, 'moves'); const s = S[w.i]; v.dir = w.i === 2 ? u.dir + w.side * 0.5 : u.dir;
    if (w.stage === 'hop') { v.x = w.from[0] + (s.x - w.from[0]) * p; v.z = w.from[2] + (s.z - w.from[2]) * p; v.y = w.from[1] + (s.y - w.from[1]) * p + Math.sin(p * Math.PI) * 0.3; if (p >= 1) { w.stage = 'cut'; w.t = 0; w.over = A.over.cut; const sk = strikeOf(v.def, w.i === 2 ? 2 : w.i); v.act = { sk:{ ...sk, wind:0.16, time:A.over.cut, step:undefined, leap:undefined, dash:undefined, power:sk.power * A.over.power, above:true }, t:0, done:false, last:w.i === 2, cuts:cutsOf(v.def, sk), n:0 }; } return; }
    v.x = s.x; v.z = s.z; v.y = s.y; if (p < 1) return; w.n++; if (++w.i > 2) { w.i = 2; return jumpOff(v, w, 'done'); } Object.assign(w, { stage:'hop', t:0, over:A.over.hop, from:[v.x, v.y, v.z] });
  };
  b.inside = (u, sk, v) => { if (own(v) && isDragon(u) && !sk.execute) return false; if (own(u) && isDragon(v)) return apart(u, v) < v.r + 2.2; return was.inside(u, sk, v); };

  // ── the layer itself ──
  b.use = (u, sk, still) => { if (!isDragon(u) || b.demo) return was.use(u, sk, still); const d = u.dir; was.use(u, sk, still); if (sk.plain && sk.move === 'limb') u.plains++; if (Math.abs(wrap(u.dir - d)) > 1e-6) { u.wish = { act:u.act, to:u.dir }; u.dir = d; } };
  b.think = u => {
    if (b.demo) return was.think(u); if (!isDragon(u)) {
      if (u.heed || u.wards) return; const t = b.foe(u), W = t && isDragon(t) && t.alive && u.def.cls === 'light' && !u.riposte && !u.tech && !(u.root > 0) && !(u.web) && !t.dome ? t : null;
      if (W && (W.kneel?.t > 0.9 || W.vent?.t > 0.9) && b.time - u.pathAt > A.over.wait * 0.5 && !b.units.some(v => v !== u && v.wall?.leg === 'over') && b.rand() < A.over.chance && climb(W, u)) return;
      if (W && !W.big && !W.vent && !W.kneel && !W.frenzy && b.time - u.pathAt > A.under.wait && skin(W, u) < 1.3 && !(W.act && W.act.sk.execute) && b.rand() < A.under.chance && under(W, u)) return;
      return was.think(u); }
    if (u.big) return; u.bigAt ??= b.time + A.order.first;
    if (!u.frenzy && !(u.spent > 0) && !u.dome && !u.kneel && !u.vent && u.plains >= u.need && b.time >= u.bigAt && !(u.end && u.endCool <= 0 && b.gap(u, b.foe(u)) < u.end.range[1] * 0.8)) { const k = pick(u); if (k) return begin(u, k); }
    if (shut(u)) { const t = b.foe(u); if (!t || !inDome(u, t)) { const L = knights(u).filter(v => inDome(u, v)); if (!L.length) { u.want = null; return; } if (!u.taunted) { u.lock = L.sort((p, q) => apart(u, p) - apart(u, q))[0]; u.lockAt = b.time; } else return; } }
    was.think(u);
  };
  b.steer = (u, foe, d, a, sp) => {
    if (u.wards) return { x:0, z:0 }; const H = u.heed; if (H) { const x = H.x - u.x, z = H.z - u.z, far = Math.hypot(x, z); return far < 0.04 ? { x:0, z:0 } : { x:x / far * sp * Math.min(1, far * 4), z:z / far * sp * Math.min(1, far * 4) }; }
    if (isDragon(u)) return u.dome || u.big || u.vent || u.kneel ? { x:0, z:0 } : was.steer(u, foe, d, a, sp); if (!foe || !isDragon(foe)) return was.steer(u, foe, d, a, sp);
    if (u.def.cls !== 'heavy' && !shut(foe) && foe.frenzy && u.life < u.max * A.furnace.shy) { const s = skin(foe, u); if (s < A.furnace.away) return { x:-Math.cos(a) * sp, z:-Math.sin(a) * sp }; if (s < A.furnace.away + 0.6) return { x:0, z:0 }; }
    const v = was.steer(u, foe, d, a, sp), C = foe.breath && foe.breath.cone; if (C && v && !inFire(b, C, u) && inFire(b, C, { x:u.x + v.x * 0.25, z:u.z + v.z * 0.25, r:u.r })) return { x:0, z:0 }; return v;
  };
  b.roar = u => { if (isDragon(u) && (u.big || u.vent || u.dome || u.breath)) return; if (isDragon(u)) { u.kneel = null; u.wish = null; } was.roar(u); };          // it waits until the opening is over: the next wound calls it again
  b.wound = (u, v, n, el, f, sk) => {
    const h = isDragon(v) && u.def.cls && v.alive ? v.took : -1; was.wound(u, v, n, el, f, sk); if (h < 0 || !v.alive) return; const got = (v.took - h) / v.max; v.pain += got;
    if (sk && !(u.y > 1.5) && v.paws) { const i = v.paws.reduce((m, p, k) => Math.hypot(p.x - u.x, p.z - u.z) < Math.hypot(v.paws[m].x - u.x, v.paws[m].z - u.z) ? k : m, 0); v.legs[i] += got / A.legs.hurt; }
  };
  b.step = dt => {
    dt = Math.min(dt, 0.05); const D = b.demo ? [] : b.units.filter(isDragon); if (!D.length) { if (b.rings.length) b.rings = []; return was.step(dt); }
    const dirs = D.map(u => u.dir);
    for (const v of b.units) if (!v.alive && own(v)) v.wall = null; else if (v.heed && (b.time > v.heed.till || !v.alive || soft(v))) v.heed = null;
    for (const u of D) {
      if (!u.alive) { if (u.dome) { u.fallen = { R:u.dome.R, plates:u.dome.plates, at:b.time }; b.say('domefall', u, { by:null, holes:u.dome.holes, R:u.dome.R }); } if (u.big || u.dome || u.vent || u.kneel) for (const v of b.units) if (v.wards) v.wards = false; Object.assign(u, { big:null, vent:null, dome:null, kneel:null, breath:null, hot:null, wish:null }); b.rings = b.rings.filter(R => R.by !== u); continue; }
      if (u.stop > 0) continue; const back = Math.min(1, dt * 3.2);
      if (u.big) { u.frenzyCool = Math.max(u.frenzyCool, 0.1); if (u.act !== u.big.act && u.big.kind !== 'dome') u.act = u.big.act; u.act && (u.act.t = Math.min(u.act.t, 50)); drive(u, dt); }
      if (u.vent && (u.vent.t -= dt) <= 0) u.vent = null;
      if (!u.big) { const lies = u.vent && u.vent.kind === 'breath' && u.vent.t > 0.45; if (!lies) { u.low = Math.max(0, u.low - dt * 1.7); if (!u.breath) u.turn -= u.turn * back; } u.up = Math.max(0, u.up - dt * 1.6); }
      if (u.dome) { u.endCool = Math.max(u.endCool, 0.5); const M = u.dome, before = M.t; M.t += dt; for (const p of M.plates) p.lit = Math.max(0, p.lit - dt * 3); if (before < A.dome.close && M.t >= A.dome.close) for (const v of knights(u)) if (apart(u, v) < M.R) M.in.add(v); if (M.t > A.dome.close + A.dome.lasts) drop(u, null); }
      u.pain = Math.max(0, u.pain * (1 - A.order.forget * dt)); u.legs.forEach((n, i) => { u.legs[i] = Math.max(0, n - A.legs.heals / A.legs.hurt * dt); }); if (u.kneel) { if ((u.kneel.t -= dt) <= 0) u.kneel = null; } else kneel(u); furnace(u, dt);
    }
    for (const R of b.rings) fall(R, dt); b.rings = b.rings.filter(R => !R.over);
    was.step(dt);
    D.forEach((u, i) => {
      if (!u.alive) return; const W = u.wish; if (W && (W.act !== u.act || W.act.done || W.act.t > W.act.sk.wind * 0.8)) u.wish = null; const to = u.wish ? u.wish.to : u.dir; if (u.stop > 0) { u.dir = dirs[i]; return; } const want = wrap(to - dirs[i]); u.dir = dirs[i]; u.dir += walk(u, want, dt); if (shut(u)) wall(u);
    });
    for (const v of b.units) if (v.wards && !D.some(u => u.alive && u.big && u.big.kind === 'breath')) v.wards = false;
  };
  return b;
}
