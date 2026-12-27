/* Where fighters stand, when they commit, and what walls do. A layer over a fight with the codex, and version v4 (versions.js).
 *
 *   moving(fight)                 the fight, now by these rules. How an exchange ends is still the codex's to say (codex.js)
 *   timed(id, sk)                 the same attack in the time this body needs for it (knight-bodies.js)
 *   placeOf(fight, u, foe)        { deg, from, to, side, spot }: where this fighter belongs round a shared foe, or null when it has the foe to itself
 *   stoneAt(fight, u, cut)        { deg, x, z, wall, early } where steel meets a wall in this cut, or null. early: before it has come to the foe
 *
 * PLACES   counted in degrees from where the foe faces. The heavy one stands in front and goes first. Middle and swift wait until the foe has begun its answer to it, and take it from the side and
 *          from behind. When the heavy guard is folded, a middle knight takes the front. A pack stands round a knight in the same way.
 * TAUNT    heavy knights only: every monster near turns to them, and a hunt is over. They stand planted for as long as it lasts and cannot step out of anything. It does not stop a killing blow. It only
 *          decides whom that is meant for.
 * CHARGE   any fighter may hold a blow at the end of its draw. u.charge = { deg, stage }: gather, climb, closed, out. The higher it rises, the harder it lands and the harder its field pushes
 *          others out. Enough harm breaks it. This is the only way to hold a blow, for knights and for monsters, near and far.
 * WALLS    a body pushed into a wall is hurt for the way it had left, by whatever pushed it. Swift ones who run into a wall leave it mirrored. Nobody steps back through one, only along it.
 *          Steel that meets stone stops there. What flies stops there too, and spreads along it.
 * FAR      four knights have a blow that travels, each in its own way. fight.flights are those on their way, for the views to draw.
 * BODY     a cut, a turn, a step and a jump take as long as this knight's joints need. Nothing says that a heavy weapon is slow.
 *
 * All of its numbers are in MOVEMENT. What it keeps on a fighter is put down by fight.forget(u), as with the codex.
 * New events: place, taunt, turned, charge, letgo, chargebroken, slam, kick, pinned, stone, far, slab, bounce, cross, spread.
 */
import { carrierOf, fighter, forceOf } from './aura.js';
import { isBeast, strikePace } from './beasts.js';
import { bodyFor, clocksOf, cutClock, leapOf } from './knight-bodies.js';
import { fromWall } from './room.js';
import { BASICS, FEEL, basicOf, cutsOf, feelOf, styleOf } from './roster.js';

const RAD = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Metres, seconds and degrees. Every one of these is a guess, but for those the bodies work out.
export const MOVEMENT = {
  /** Degrees from where the foe faces, for weight 3, 2 and 1. behind: metres further out than its own middle distance. patience: the longest a knight waits for the foe to begin. window: how long after that the way is open.
   *  walk: the longest it goes round before it strikes from where it is. fold: when the heavy guard is folded this far, a middle one takes the front. slack: degrees out of place that nobody minds. */
  places:{ 3:[0, 25], 2:[40, 80], 1:[110, 180], behind:[0, 0, 0.6, 0], patience:2.2, window:1.1, walk:1.5, fold:60, slack:12 },
  /** far: metres. boss: how long it holds a boss. again: before the next. soon: a second one on the same monster within so many seconds lasts half as long. weak: a friend with less life than this is worth it. firm: what is left of a blow on the guard of one who stands planted. slow: seconds Ragnar's shaking floor slows those near. */
  taunt:{ far:8, lasts:5, boss:3.5, again:14, soon:20, half:0.5, wind:0.45, time:0.8, weak:0.6, firm:0.6, slow:2.5, cut:{ roll:88, from:125, to:-52, hand:'R' } },
  /** climb: seconds from the start to 90 degrees. gather: degrees before it is really a charge, and a hit of strong (share of life) ends it there. closed: seconds it stands still with its aim fixed. breaks, breaksBoss: share of life that breaks it.
   *  more: what a full one adds. let: seconds before the blow lands at which it is held. empty: open for so long after it, by whether it is a boss. again: before the next. creep: metres a second. price: aura lost with a broken one.
   *  field: metres, by the weight of who holds it. push: metres a second next to the skin, by the weight of who is pushed, fading to nothing at the edge. often: how often a monster holds an element attack, and a knight a cut when it may. */
  charge:{ climb:1.6, gather:30, closed:0.25, strong:0.045, breaks:0.08, breaksBoss:0.035, more:0.8, let:0.34, letFar:0.12, draw:0.5, empty:1, emptyBoss:2, again:5, creep:0.5, price:18,
    field:{ 3:4.4, 2:3, 1:1.7, boss:6.5 }, push:{ 3:0.8, 2:2.8, 1:4 }, often:{ beast:0.4, knight:0.3 }, wait:7 },
  /** touch: metres from the stone at which a body has met it. metre: share of a life lost for each metre it had left. least: metres below which nothing happens. most: share of a life at the very most. stagger, late: seconds. dent: metres of the mark. sees: how often a knight notices that a cut has no room, and takes another.
   *  behind: degrees: a blade drawn back further than this slides along the stone, and one that is not clear of it by then never gets going. kick: metres it must have left to leave a wall again. */
  walls:{ touch:0.04, metre:0.02, least:0.15, most:0.12, stagger:0.3, late:0.4, dent:0.7, sees:0.7, behind:70, kick:0.4 },
  /** The blows that travel. range: from where to where they are worth it. wide, r: metres. again, cost: seconds and aura. Everything else belongs to its own way of travelling. */
  far:{ again:16, chance:0.55, aura:6,
    thorin:{ id:'furnace', name:'Rolling furnace', says:'A low wave of fire that keeps rolling, and leaves the floor burning.', el:'fire', range:[2.6, 9], cost:26, power:20, speed:5, reach:10, wide:[1.4, 3], cut:{ roll:8, from:118, to:-112, hand:'R' } },
    ragnar:{ id:'stones',  name:'Marching stones', says:'Slabs rise one after another. The last is the largest.', el:'earth', range:[2.6, 8.5], cost:26, power:20, slabs:5, first:1.8, gap:1.5, every:0.17, r:0.8, last:1.9, lies:1.1, cut:{ roll:88, from:140, to:-46, hand:'R' } },
    sigrid:{ id:'disc',    name:'Frost disc',      says:'Flat, spinning, at the height of the waist. It comes off one wall.', el:'ice', range:[2.8, 9], cost:24, power:22, speed:9, reach:15, r:0.55, cut:{ roll:6, from:-108, to:100, hand:'R' } },
    freya:{  id:'bolts',   name:'Crossed bolts',   says:'Two from two sides. Where they cross, they strike.', el:'lightning', range:[2.6, 9], cost:24, power:30, speed:13, bow:0.34, r:0.35, alone:0.4, cross:1.2, at:1.25, cut:{ roll:16, from:112, to:-100, hand:'both' } } },
  /** stride: the longest single step, in metres. A run of more than one goes twice as fast, because the legs take turns. agree: where the rules are this near to the body, they are kept. */
  body:{ stride:1.2, agree:0.1 },
  /** How hard the monsters hit in this version, by set, as in metrics.js. The last dial to turn. */
  balance:{ shallow:1.4, deep:1.24, grave:1.58, boss:1.4 }
};
const M = MOVEMENT, guardOf = id => BASICS[id].from;
/** The blow of a knight that travels, if it has one. */
export const farOf = d => d.kit ? d.kit.far : M.far[d.id];

// ── what the joints allow ──
const known = new WeakMap(), bodyOf = who => { const P = bodyFor(who); if (!known.has(P)) { const C = clocksOf(who); known.set(P, { C, leap:leapOf(who), steel:P.bones.upper + P.bones.fore + P.held[0].length, turn:a => C.hips(Math.abs(a)), rate:Math.PI / 2 / C.hips(Math.PI / 2) }); } return known.get(P); };
/** Seconds these legs need for a step or a run of so many metres. */
export const stepTime = (who, far) => { const S = M.body.stride, one = bodyOf(who).C.foot(Math.min(far, S)); return one * (1 + Math.max(0, far - S) / S / 2); };
/** An attack in the time the body needs. A cut takes just that. What it does each second stays what it was: a cut that takes longer lands harder, and one that is over sooner is followed by a pause (settle).
 *  A blow with more to it than a cut is only made slower, never faster. An answer starts with the blade already back. */
export function timed(who, sk) {
  const cuts = sk.cuts || []; if (!cuts.length || sk.shape === 'far') return sk; const T = cutClock(who, cuts[0]), ready = sk.riposte ? T.ready : 0, lands = T.lands - ready, whole = T.whole - ready;
  if (sk.move !== 'strike') return sk.wind >= lands && sk.time >= whole ? sk : { ...sk, wind:Math.max(sk.wind, lands), time:Math.max(sk.time, Math.max(sk.wind, lands) + whole - lands) };
  if (!sk.leap && Math.abs(whole / sk.time - 1) <= M.body.agree) return sk;
  let wind = lands, time = whole, leap = sk.leap;
  if (leap) { const J = bodyOf(who).leap, h = Math.min(leap.h, J.high), air = J.air * Math.sqrt(h / J.high), at = (sk.wind - leap.from) / (leap.to - leap.from); wind = Math.max(lands, leap.from + at * air); leap = { ...leap, h, from:wind - at * air, to:wind - at * air + air }; time = Math.max(wind + whole - lands, leap.to + 0.1); }
  const { gap } = typeof who === 'string' ? FEEL[who] : feelOf(who), was = sk.time + gap, now = time + gap; return { ...sk, wind, time, leap, power:sk.power * Math.max(1, now / was), settle:Math.max(0, was - now) };
}

// ── places ──
const heft = u => u.stats.weight || 2, off = (u, foe) => wrap(Math.atan2(u.z - foe.z, u.x - foe.x) - foe.dir) / RAD;
export function placeOf(b, u, foe) {
  if (!foe || !foe.alive || b.high(foe) || b.high(u) || u.wall) return null; const with_ = b.units.filter(v => v.alive && v.side === u.side && !b.high(v) && v.lock === foe); if (with_.length < 2 || !with_.includes(u)) return null;
  const most = Math.max(...with_.map(heft)), lead = with_.filter(v => heft(v) === most); let w = heft(u); const folded = most === 3 && w === 2 && lead.every(v => (v.fold || 0) > M.places.fold);
  if (w === most) w = 3; if (folded) w = 3; const [from, to] = M.places[w], same = with_.filter(v => heft(v) === heft(u)), i = same.indexOf(u), now = off(u, foe); if (same.length === 1 && w === 3) return { w, from, to, deg:0, side:1, spot:spotAt(b, u, foe, 0), folded };
  let side = !u.place || u.place.on !== foe ? (Math.sign(now) || u.side2) : u.place.side; if (i > 0) side = -(same[0].place?.on === foe ? same[0].place.side : Math.sign(off(same[0], foe)) || 1) * (i % 2 ? 1 : -1);
  const at = (from + to) / 2; let spot = spotAt(b, u, foe, at * side); if (spot.lost > 0.6 && same.length < 2) { const other = spotAt(b, u, foe, -at * side); if (other.lost < spot.lost - 0.3) { side = -side; spot = other; } }
  u.place = { on:foe, side }; return { w, from, to, deg:at * side, side, spot, folded };
}
function spotAt(b, u, foe, deg) { const R = foe.r + (u.hold[0] + u.hold[1]) / 2 + (M.places.behind[heft(u)] || 0), a = foe.dir + deg * RAD, x = foe.x + Math.cos(a) * R, z = foe.z + Math.sin(a) * R, p = b.keep(x, z, 0.3, u.r); return { x:p.x, z:p.z, R, lost:Math.hypot(p.x - x, p.z - z) }; }

// ── steel and stone ──
/** A cut goes from one angle to another. This walks along it with the length of the arm and the weapon, and finds the wall it meets. The point of a thrust is let off, and so is a blade that is still behind the body. */
export function stoneAt(b, u, cut) {
  if (cut.thrust || !u.def.cls) return null; const L = bodyOf(u.def).steel, roll = Math.cos(cut.roll * RAD), n = Math.ceil(Math.abs(cut.to - cut.from) / 5), foe = b.foe(u), to = foe ? wrap(Math.atan2(foe.z - u.z, foe.x - u.x) - u.dir) : 0, wide = foe ? Math.asin(clamp(foe.r / Math.max(foe.r, Math.hypot(foe.x - u.x, foe.z - u.z)))) : 0;
  let free = false, met = false;
  for (let i = 0; i <= n; i++) {
    const deg = cut.from + (cut.to - cut.from) * i / n, x = Math.cos(deg * RAD) * L, z = Math.sin(deg * RAD) * roll * L, px = u.x + x * Math.cos(u.dir) - z * Math.sin(u.dir), pz = u.z + x * Math.sin(u.dir) + z * Math.cos(u.dir), wall = b.walls.find(w => fromWall(w, px, pz) < 0);
    if (x > 0 && Math.abs(Math.atan2(z, x) - to) < wide + 0.06) met = true; if (!wall) { free = true; continue; } if (!free && Math.abs(deg) > M.walls.behind) continue;
    const in_ = -fromWall(wall, px, pz); return { deg, x:px + wall.nx * in_, z:pz + wall.nz * in_, wall, early:!met };
  }
  return null;
}

/** From now on this fight goes by the rules above. b: a fight with the codex. */
export function moving(b) {
  if (b.moves) return b; b.moves = true; b.flights = [];
  const was = {}; for (const k of ['use', 'think', 'land', 'blow', 'wound', 'roar', 'step', 'forget', 'pair', 'swing']) was[k] = b[k].bind(b);
  let hit = null;                                                      // whose blow is landing, and on whom
  const fresh = u => Object.assign(u, { charge:null, chargeCool:0, planted:0, taunted:null, tauntCool:0, farCool:2, place:null, waits:0, walks:0, thrown:null, face:null, settling:null, answered:0, toldWall:0, calledAt:undefined, front:false });
  const add = b.add.bind(b); b.add = (...o) => fresh(add(...o)); b.units.forEach(fresh); b.forget = u => fresh(was.forget(u));
  const boss = u => !!u.def.boss, soft = u => u.frozen > 0 || u.stagger > 0 || u.root > 0, dirTo = (u, v) => Math.atan2(v.z - u.z, v.x - u.x), aimed = (m, u) => m.act && !m.act.done && m.lock === u;
  const wallNear = (u, a, far) => { let best = null; for (const w of b.walls) { const f = -(w.nx * Math.cos(a) + w.nz * Math.sin(a)); if (f < 0.05) continue; const d = Math.max(0, fromWall(w, u.x, u.z) - 0.3 - u.r) / f; if (d < far && (!best || d < best.d)) best = { wall:w, d, f }; } return best; };

  // ── the joints ──
  b.use = (u, sk, still) => {
    if (b.demo) return was.use(u, sk, still); const before = u.dir;
    if (u.def.cls) sk = timed(u.def, sk.cuts ? sk : { ...sk, cuts:cutsOf(u.def, sk) });
    const C = M.charge, holds = isBeast(b, u) && !sk.plain && !sk.execute && ['arc', 'line', 'ring'].includes(sk.shape) && !u.frenzy && u.chargeCool <= 0 && b.rand() < C.often.beast;
    if (holds || sk.held) sk = { ...sk, wind:Math.max(sk.wind, C.draw + C.let) , time:Math.max(sk.time, sk.time - sk.wind + C.draw + C.let) };
    was.use(u, sk, still);
    if (u.def.cls && sk.shape !== 'self') { const a = wrap(u.dir - before), T = bodyOf(u.def).turn(a); if (Math.abs(a) > 0.15) { const slow = Math.max(0, T - sk.wind * 0.5); u.face = { act:u.act, to:u.dir, v:Math.abs(a) / T }; u.dir = before; if (slow > 0) u.act.sk = { ...sk, wind:sk.wind + slow, time:sk.time + slow }; } }
    if (holds || sk.held) { const s = u.act.sk; u.charge = { act:u.act, deg:0, t:0, still:0, lost:0, stage:'gather', at:s.wind - (s.shape === 'far' ? C.letFar : C.let), foe:b.foe(u) }; u.chargeCool = C.again; u.waits = 0; b.say('charge', u, { sk:s }); }
  };
  b.slid = u => {
    const S = u.slide; if (b.demo || !S) return; let far = Math.hypot(S.x, S.z) * S.over; const own = S.fast || !hit;
    if (own && u.planted > 0 && S.fast) { u.slide = null; return; }
    if (!own) { u.thrown = { slide:S, by:u === hit.v ? hit.u : hit.v }; return; }
    if (!u.def.cls || !S.fast) return; const back = b.foe(u) && Math.cos(S.a - dirTo(u, b.foe(u))) < -0.5, w = back && wallNear(u, S.a, 0.5);
    if (w) {                                                            // the stone is at their back: along it, not through it
      const s = Math.sign(Math.cos(S.a) * w.wall.ex + Math.sin(S.a) * w.wall.ez) || u.side2 || 1, side = [s, -s].map(k => Math.atan2(w.wall.ez * k, w.wall.ex * k)).find(a => !wallNear(u, a, 0.6)); if (!(u.toldWall > b.time)) { u.toldWall = b.time + 1.5; b.say('pinned', u, { x:u.x, z:u.z }); }
      if (side === undefined) { u.slide = null; return; } S.a = side; far = Math.min(far, 1.4);
    }
    const over = Math.max(S.over, stepTime(u.def, far)); Object.assign(S, { x:Math.cos(S.a) * far / over, z:Math.sin(S.a) * far / over, t:over, over });
  };

  // ── where to stand ──
  b.steer = (u, foe, d, a, sp) => {
    if (u.planted > 0) return { x:0, z:0 }; if (u.load || u.slide || u.y > 0.1 || u.hunt && !u.hunt.go) return null;
    const p = placeOf(b, u, foe); if (!p) return null; const now = off(u, foe), at = Math.abs(now), slack = M.places.slack; if (p.folded && !u.front) { u.front = true; b.say('place', u, { on:foe }); } else if (!p.folded) u.front = false;
    const right = Math.sign(now) === p.side || at < 8 || at > 172; if (at >= p.from - slack && at <= p.to + slack && right && d < u.hold[1] + 0.6) return null;
    const want = p.w === 3 ? 0 : p.deg, turn = wrap((want - now) * RAD), step = clamp(turn, -0.7, 0.7), way = foe.dir + now * RAD + step, tx = foe.x + Math.cos(way) * p.spot.R, tz = foe.z + Math.sin(way) * p.spot.R, k = b.keep(tx, tz, 0.3, u.r), go = Math.abs(turn) < 0.7 ? p.spot : k, dx = go.x - u.x, dz = go.z - u.z, far = Math.hypot(dx, dz); if (far < 0.25) return null;
    if (far > 1.5 && u.rush <= 0 && u.root <= 0) { const [most, over, wait] = u.stats.burst; u.rush = wait; b.push(u, Math.atan2(dz, dx), Math.min(most, far), over, true); }
    return { x:dx / far * sp * Math.min(1, far * 2), z:dz / far * sp * Math.min(1, far * 2) };
  };
  /** Whether this knight still has to let the heavy one go first. */
  const holdOff = (u, foe) => { if (heft(u) === 3 || foe.opened > 0 || foe.spent > 0 || soft(foe) || foe.taunted) return false; const front = b.units.find(v => v.alive && v.side === u.side && heft(v) === 3 && v.lock === foe && b.gap(v, foe) < v.hold[1] + 1.5); return !!front && foe.lock !== u && b.time - foe.answered > M.places.window; };

  // ── what next ──
  const held = sk => ({ ...sk, held:true });
  b.think = u => {
    if (b.demo || !u.def.cls || u.riposte) return was.think(u); const t = b.foe(u); if (!t) return; const d = b.gap(u, t), up = b.high(t);
    if (u.planted <= 0 && heft(u) === 3 && u.tauntCool <= 0 && callsFor(u)) return b.use(u, { id:'taunt', name:'Taunt', shape:'self', move:'taunt', range:u.strike.range, wind:M.taunt.wind, time:M.taunt.time, power:0, cost:0, cuts:[M.taunt.cut] });
    const F = farOf(u.def), eye = t.lock && t.lock !== u && t.lock.alive, calm = !b.foes(u).some(v => aimed(v, u) || v.lock === u && b.gap(v, u) < v.hold[1] + 0.8);
    if (F && u.farCool <= 0 && u.stain <= 0 && u.aura >= F.cost + M.far.aura && d >= F.range[0] && d < F.range[1] && (!up || F.id === 'bolts') && calm && u.planted <= 0) { u.farCool = M.far.again; if (b.rand() < M.far.chance) return b.use(u, held({ id:F.id, name:F.name, says:F.says, shape:'far', move:'far', range:u.strike.range, el:0, wind:M.charge.draw + M.charge.letFar, time:M.charge.draw + M.charge.letFar + 0.55, power:F.power, cost:F.cost, cool:0, cuts:[F.cut] })); u.farCool = 2; }
    if (!up && d < u.strike.range[1] * 0.85 && u.chargeCool <= 0 && !u.combo && (eye && calm || t.spent > M.charge.climb)) { u.chargeCool = M.charge.wait * (0.7 + b.rand() * 0.6); if (b.rand() < M.charge.often.knight) { const L = styleOf(u.def).basics.map(id => basicOf(u.def, id)).filter(sk => !sk.cuts[0].thrust && !stoneAt(b, u, sk.cuts[0])).sort((p, q) => q.power - p.power); if (L.length) { u.guardAt = guardOf(L[0].basic); return b.use(u, held(L[0])); } } }
    if (!up && u.combo <= 0) {
      if (holdOff(u, t) && u.waits < M.places.patience) { u.want = t; return; }
      const p = u.walks < M.places.walk && !(t.opened > 0) && placeOf(b, u, t); if (p) { const at = Math.abs(off(u, t)); if (at < p.from - 25 || at > p.to + 25) { u.want = t; return; } }
    }
    was.think(u); if (u.act) u.waits = u.walks = 0;
  };
  /** Whether a heavy knight has a reason to call: somebody is hunted, or somebody weak is being looked at. */
  const callsFor = u => { const near = b.foes(u).filter(v => b.gap(u, v) < M.taunt.far && !b.high(v)); if (near.some(v => v.act && v.act.sk.execute && !v.act.done)) return false; return near.some(v => v.lock && v.lock !== u && (v.hunt && v.hunt.on !== u || v.lock.alive && v.lock.def.cls && heft(v.lock) < 3 && v.lock.life < v.lock.max * M.taunt.weak)); };
  /** Everybody near turns to this knight. */
  const call = u => {
    const T = M.taunt; u.tauntCool = T.again; let long = 0; const L = b.foes(u).filter(v => b.gap(u, v) < T.far);
    for (const v of L) { const again = v.calledAt !== undefined && b.time - v.calledAt < T.soon && v.calledAt <= b.time, t = (boss(v) ? T.boss : T.lasts) * (again ? T.half : 1); v.calledAt = b.time; v.taunted = { on:u, t }; v.hunt = null; if (v.lock !== u) { v.lock = u; v.lockAt = b.time; } long = Math.max(long, t); b.say('turned', v, { on:u, sec:t }); if (u.def.el === 'earth') v.slow = Math.max(v.slow, T.slow); }
    u.planted = long; u.fold = 0; u.slide = null; b.mark(u.def.el, u.x, u.z, 1.3, { by:u }); b.say('taunt', u, { n:L.length, sec:long, far:T.far, el:u.def.el });
  };
  b.pair = () => { was.pair(); for (const m of b.units) if (m.taunted && m.alive && m.taunted.on.alive && m.lock !== m.taunted.on) m.lock = m.taunted.on; };
  // a knight who sees that a cut has no room takes another one
  b.swing = (u, up) => {
    if (b.demo || up || u.combo > 0 || b.rand() > M.walls.sees) return was.swing(u, up); const S = styleOf(u.def), can = S.basics.map(id => basicOf(u.def, id)), stuck = can.filter(sk => guardOf(sk.basic) === u.guardAt && stoneAt(b, u, sk.cuts[0])?.early); if (!stuck.length) return was.swing(u, up);
    const d = b.gap(u, b.foe(u)), free = can.filter(sk => d < sk.range[1] && !stoneAt(b, u, sk.cuts[0])?.early); if (!free.length) return was.swing(u, up); const sk = free[Math.floor(b.rand() * free.length)]; u.guardAt = guardOf(sk.basic); u.lastCut = sk.basic; u.count++; b.use(u, sk);
  };

  // ── blows ──
  b.blow = (u, v, x, els, sk, stray) => { const h = hit, D = v.stats.dodge, open = v.planted > 0 || v.charge; hit = { u, v }; if (open) v.stats.dodge = 0; if (v.planted > 0 && v.def.cls) x *= M.taunt.firm; try { return was.blow(u, v, x, els, sk, stray); } finally { hit = h; if (open) v.stats.dodge = D; } };
  b.roar = u => { const h = hit; hit = { u, v:null }; was.roar(u); for (const v of b.foes(u)) if (v.slide && !v.slide.fast) v.thrown = { slide:v.slide, by:u }; hit = h; };
  b.wound = (u, v, n, el, f, sk) => {
    was.wound(u, v, n, el, f, sk); const C = v.charge; if (!C || !v.alive || C.stage === 'out') return; C.lost += n;
    if (C.lost > v.max * (boss(v) ? M.charge.breaksBoss : M.charge.breaks) || C.stage === 'gather' && n > v.max * M.charge.strong) unmake(v, u);
  };
  const unmake = (u, by) => { const C = u.charge; if (u.act === C.act) u.act = null; u.charge = u.face = null; u.chargeCool = M.charge.again; if (u.def.cls) u.aura = Math.max(0, u.aura - M.charge.price); u.opened = Math.max(u.opened, 0.8); u.rest = Math.max(u.rest, 0.8); b.say('chargebroken', u, { by, deg:C.deg }); };
  b.land = (u, sk) => {
    if (sk.id === 'taunt') { call(u); return true; } if (sk.shape === 'far') { launch(u, sk); return true; } const a = u.act, c = a && a.cuts[0];
    const S = !b.demo && u.def.cls && sk.shape === 'arc' && !(u.y > 0.3) && c && a.cuts.length === 1 ? stoneAt(b, u, c) : null; if (!S) return was.land(u, sk);
    a.cuts = [{ ...c, to:S.deg }]; const late = S.early ? M.walls.late : M.walls.late / 2; a.sk = { ...sk, time:sk.time + late };                                // the arc, the body and the hit all end where the stone is
    b.say('stone', u, { x:S.x, z:S.z, wall:S.wall, early:S.early, y:clamp(1.15 + Math.sin(S.deg * RAD) * Math.sin(c.roll * RAD) * 1.2, 0.2, 2.6) }); if (b.faces.includes(S.wall)) b.mark('slash', S.x + S.wall.nx * 0.12, S.z + S.wall.nz * 0.12, 0.8, { wall:S.wall, y:1.2, turn:c.roll * RAD, force:heft(u) });
    if (S.early) { u.stop = Math.max(u.stop, 0.05 * heft(u)); return false; } return was.land(u, a.sk);
  };

  // ── blows that travel ──
  function launch(u, sk) {
    const F = farOf(u.def), t = b.foe(u), x = sk.power * 0.33 * u.stats.power * (u.surge > 0 ? u.surgeX : 1), f = { id:++b.look, kind:F.id, by:u, F, sk, el:F.el, x:u.x, z:u.z, from:[u.x, u.z], dir:u.dir, t:0, gone:0, power:x, hurt:new Set(), left:0, over:false };
    if (F.id === 'stones') f.slabs = Array.from({ length:F.slabs }, (_, i) => { const last = i === F.slabs - 1, d = F.first + i * F.gap; return { x:u.x + Math.cos(u.dir) * d, z:u.z + Math.sin(u.dir) * d, r:F.r * (last ? 1.5 : 0.8 + i * 0.08), at:i * F.every, last, up:false }; });
    if (F.id === 'bolts') { const p = t ? ahead(u, t, 0.5) : { x:u.x + Math.cos(u.dir) * 6, z:u.z + Math.sin(u.dir) * 6 }, D = Math.max(1.5, Math.hypot(p.x - u.x, p.z - u.z)), a = u.dir, to = { x:u.x + Math.cos(a) * D, z:u.z + Math.sin(a) * D }; f.to = to; f.over_ = Math.max(0.3, D * 1.15 / F.speed);
      f.bolts = [1, -1].map(s => { const nx = -Math.sin(a) * s, nz = Math.cos(a) * s; return { a:[u.x + nx * 0.6, u.z + nz * 0.6], c:[(u.x + to.x) / 2 + nx * D * F.bow * 1.6, (u.z + to.z) / 2 + nz * D * F.bow * 1.6], x:u.x, z:u.z, out:false }; }); f.high = t && b.high(t); }
    b.flights.push(f); b.say('far', u, { f, sk });
  }
  /** Where the foe will be in so many seconds. */
  const ahead = (u, t, sec) => { const p = b.keep(t.x + (t.vx || 0) * sec, t.z + (t.vz || 0) * sec, 0.3, t.r); return { x:p.x, z:p.z }; };
  const strike = (f, v, x) => { f.hurt.add(v); if (v.alive) b.blow(f.by, v, x, [f.el], f.sk, 'far'); };
  /** What flies stops at the wall and spreads along it. */
  const spread = (f, wall, x, z) => { for (const k of [-1.1, 0, 1.1]) b.mark(f.el, x + wall.ex * k, z + wall.ez * k, 0.9, { by:f.by, ...(b.faces.includes(wall) ? { wall, y:0.8 + (k ? 0 : 0.5) } : {}) }); b.say('spread', f.by, { x, z, wall, el:f.el }); };
  const beyond = (x, z, r = 0) => b.walls.find(w => fromWall(w, x, z) < r);
  function fly(f, dt) {
    const F = f.F, foes = b.foes(f.by); f.t += dt;
    if (f.kind === 'stones') { for (const s of f.slabs) if (!s.up && f.t >= s.at) { const w = beyond(s.x, s.z, 0.2); if (w) { for (const q of f.slabs) if (!q.up) q.up = q.lost = true; spread(f, w, s.x, s.z); break; } s.up = true; b.mark('earth', s.x, s.z, s.r, { by:f.by }); b.say('slab', f.by, { x:s.x, z:s.z, r:s.r, last:s.last }); for (const v of foes) if (!b.high(v) && v.y < 0.6 && Math.hypot(v.x - s.x, v.z - s.z) < s.r + v.r) strike(f, v, f.power * (s.last ? F.last : 1)); } f.over = f.t > f.slabs[f.slabs.length - 1].at + F.lies; return; }
    if (f.kind === 'bolts') { const p = Math.min(1, f.t / f.over_), q = 1 - p; for (const B of f.bolts) if (!B.out) { B.x = q * q * B.a[0] + 2 * q * p * B.c[0] + p * p * f.to.x; B.z = q * q * B.a[1] + 2 * q * p * B.c[1] + p * p * f.to.z; const w = beyond(B.x, B.z); if (w) { B.out = true; spread(f, w, B.x, B.z); continue; } if (p < 0.85) for (const v of foes) if (!f.hurt.has(v) && b.high(v) === !!f.high && Math.hypot(v.x - B.x, v.z - B.z) < F.r + v.r) strike(f, v, f.power * F.alone); }
      if (p >= 1) { f.over = true; const n = f.bolts.filter(B => !B.out).length; if (n) { b.say('cross', f.by, { x:f.to.x, z:f.to.z, n, high:!!f.high }); b.mark('lightning', f.to.x, f.to.z, 0.9, { by:f.by }); for (const v of foes) if (b.high(v) === !!f.high && Math.hypot(v.x - f.to.x, v.z - f.to.z) < F.cross + v.r) strike(f, v, f.power * (n > 1 ? F.at : F.alone)); } } return; }
    const d = F.speed * dt; f.x += Math.cos(f.dir) * d; f.z += Math.sin(f.dir) * d; f.gone += d; const w = beyond(f.x, f.z);
    if (f.kind === 'furnace') { f.wide = F.wide[0] + (F.wide[1] - F.wide[0]) * Math.min(1, f.gone / F.reach); if (w) { f.over = true; spread(f, w, f.x, f.z); return; } if ((f.left -= d) <= 0) { f.left = 1; b.mark('fire', f.x, f.z, f.wide * 0.4, { by:f.by }); }
      for (const v of foes) { const x = v.x - f.x, z = v.z - f.z, on = x * Math.cos(f.dir) + z * Math.sin(f.dir), by = Math.abs(z * Math.cos(f.dir) - x * Math.sin(f.dir)); if (!f.hurt.has(v) && !b.high(v) && v.y < 0.5 && Math.abs(on) < 0.4 + v.r && by < f.wide / 2 + v.r * 0.7) strike(f, v, f.power); } }
    else { if (w) { if (f.bounced) { f.over = true; spread(f, w, f.x, f.z); return; } f.bounced = true; f.hurt.clear(); const k = Math.cos(f.dir) * w.nx + Math.sin(f.dir) * w.nz; f.dir = Math.atan2(Math.sin(f.dir) - 2 * k * w.nz, Math.cos(f.dir) - 2 * k * w.nx); const out = -fromWall(w, f.x, f.z) + 0.02; f.x += w.nx * out; f.z += w.nz * out; b.mark('ice', f.x, f.z, 0.8, { by:f.by, ...(b.faces.includes(w) ? { wall:w, y:1 } : {}) }); b.say('bounce', f.by, { x:f.x, z:f.z, wall:w }); }
      for (const v of foes) if (!f.hurt.has(v) && !b.high(v) && v.y < 1.1 && Math.hypot(v.x - f.x, v.z - f.z) < F.r + v.r) strike(f, v, f.power); }
    if (f.gone >= F.reach) f.over = true;
  }

  // ── holding a blow ──
  function hold(u, dt) {
    const C = u.charge, K = M.charge, a = C.act; if (u.act !== a) { if (C.stage === 'out') u.charge = null; else if (u.alive) unmake(u, null); else u.charge = null; return; }
    if (C.stage === 'out') { if (a.done) { u.charge = null; u.opened = Math.max(u.opened, a.sk.time - a.t + (boss(u) ? K.emptyBoss : K.empty)); u.settling = { act:a, sec:boss(u) ? K.emptyBoss : K.empty }; } return; }
    if (u.frozen > 0 || u.stagger > 0 || u.stop > 0) return; const t = C.foe && C.foe.alive ? C.foe : b.foe(u), d = t ? b.gap(u, t) : 99;
    C.t += dt; C.deg = Math.min(90, C.t / K.climb * 90); C.stage = C.deg < K.gather ? 'gather' : C.deg < 90 ? 'climb' : 'closed'; if (C.stage === 'closed') C.still += dt;
    const far = a.sk.shape === 'far', late = C.deg >= K.gather && (!t || (u.def.cls ? (far ? d < u.hold[0] : d > a.sk.range[1]) || b.foes(u).some(v => aimed(v, u) && (v.act.sk.wind - v.act.t) / (isBeast(b, v) ? strikePace(v) : 1) < 0.4) : d > a.sk.range[1] && !a.sk.dash));
    if (C.stage !== 'closed' && t) { const p = far ? ahead(u, t, Math.min(1, d / 9)) : t, e = wrap(dirTo(u, p) - u.dir), most = (u.def.cls ? bodyOf(u.def).rate : 2.2) * dt; u.dir += clamp(e, -most, most); const c = far ? 0 : d > u.hold[0] ? K.creep * dt : 0; u.x += Math.cos(u.dir) * c; u.z += Math.sin(u.dir) * c; }
    if (C.still >= K.closed || late) { C.stage = 'out'; const k = C.deg / 90, force = u.def.cls ? forceOf(C.deg, fighter(carrierOf(u.def), { aura:u.aura }).waste) : 1 + K.more * k; a.sk = { ...a.sk, power:a.sk.power * force }; b.say('letgo', u, { deg:C.deg, force, sk:a.sk }); return; }
    a.t = Math.min(a.t, C.at - dt * 3);                                // the blade stays where the draw ended
    if (C.stage === 'gather') return; const R = boss(u) ? K.field.boss : K.field[heft(u)];                                                    // what pushes others out grows with the angle
    for (const v of b.foes(u)) { if (boss(v) || b.high(v) || v.wall || v.planted > 0) continue; const g = b.gap(u, v) - u.r; if (g > R) continue; const s = K.push[heft(v)] * (C.deg / 90) * (1 - Math.max(0, g) / R) * dt, q = dirTo(u, v); v.x += Math.cos(q) * s; v.z += Math.sin(q) * s; }
  }

  // ── bodies and walls ──
  function meets(u) {
    const S = u.slide; if (!S) { u.thrown = null; return; } const v = Math.hypot(S.x, S.z); if (v < 0.01 || u.wall) return; const cx = S.x / v, cz = S.z / v; let on = null;
    for (const w of b.walls) if (-(w.nx * cx + w.nz * cz) > 0.25 && fromWall(w, u.x, u.z) < 0.3 + u.r + M.walls.touch) { on = w; break; } if (!on) return;
    const into = -(on.nx * cx + on.nz * cz), left = v * S.over * (Math.max(0, S.t) / S.over) ** 2 * into, T = u.thrown, W = M.walls;
    if (T && T.slide === S) {                                          // somebody else's push
      u.slide = u.thrown = null; if (left < W.least || boss(u)) return; const n = u.max * Math.min(W.most, W.metre * left); b.say('slam', u, { by:T.by, left, n, wall:on, x:u.x - on.nx * (0.3 + u.r), z:u.z - on.nz * (0.3 + u.r) });
      if (b.faces.includes(on)) b.mark('earth', u.x - on.nx * (0.3 + u.r), u.z - on.nz * (0.3 + u.r), W.dent * (0.7 + 0.3 * (u.size || 1)), { wall:on, y:Math.min(1.6, (u.top || 1.8) * 0.55), by:T.by, force:2 }); if (!u.tech) { u.stagger = Math.max(u.stagger, W.stagger); if (!(u.act && u.act.sk.execute)) u.act = null; } u.combo = 0; if (T.by && T.by !== u && T.by.side !== u.side) b.wound(T.by, u, n, null); return;
    }
    if (S.fast && left > W.kick && !u.act && (u.def.cls === 'light' || u.tempo && u.def.set !== 'boss' && heft(u) < 3 && u.beast.tempo === 'swarm')) { const k = -into, nx = cx - 2 * k * on.nx, nz = cz - 2 * k * on.nz; S.x = nx * v; S.z = nz * v; S.a = Math.atan2(nz, nx); b.say('kick', u, { x:u.x, z:u.z, wall:on, a:S.a }); return; }
    if (into > 0.6) u.slide = null;
  }

  b.step = dt => {
    dt = Math.min(dt, 0.05); if (b.demo) return was.step(dt); const waves = b.waves.slice(), acts = b.units.map(u => u.act), dirs = b.units.map(u => u.dir), before = b.units.slice();
    for (const u of before) {
      if (!u.alive) { u.charge = u.taunted = null; u.planted = 0; continue; }
      for (const k of ['chargeCool', 'planted', 'tauntCool', 'farCool']) u[k] = Math.max(0, u[k] - dt);
      if (u.taunted && ((u.taunted.t -= dt) <= 0 || !u.taunted.on.alive)) u.taunted = null; if (u.planted > 0) u.fold = 0;
      if (u.charge) hold(u, dt); if (u.act && !u.act.done && u.lock) { u.answered = b.time; if (heft(u.lock) !== 3 && u.lock.def.cls) u.answered = -9; }
      if (u.def.cls && u.want && !u.act && u.lock) { if (holdOff(u, u.lock)) u.waits += dt; else u.walks += dt; }
      const F = u.face; if (F) { if (F.act !== u.act || F.act.done || u.charge) u.face = null; else { const e = wrap(F.to - u.dir), most = F.v * dt; u.dir += clamp(e, -most, most); if (Math.abs(e) <= most) u.face = null; } }
      if (u.def.cls === 'light' && u.hopCool <= 0 && !u.hop && !u.act && !u.tech && !u.wall && !soft(u) && u.planted <= 0) for (const v of b.foes(u)) { const a = v.act, J = bodyOf(u.def).leap; if (a && !a.done && a.sk.shape === 'ring' && !(v.charge && v.charge.stage !== 'out') && (a.sk.wind - a.t) / (isBeast(b, v) ? strikePace(v) : 1) < J.air / 2 + 0.1 && b.inside(v, a.sk, u)) { u.hop = { t:0, air:J.air, high:J.high }; u.hopCool = 3; b.say('jump', u, { h:J.high, over:v }); break; } }
    }
    for (const f of b.flights) fly(f, dt); b.flights = b.flights.filter(f => !f.over);
    was.step(dt);
    before.forEach((u, i) => {
      if (!u.alive) return; const a = acts[i]; if (a && u.act !== a && a.t >= a.sk.time && u.def.cls && a.sk.settle) u.rest += a.sk.settle; if (u.settling && u.act !== u.settling.act) { u.rest = Math.max(u.rest, u.settling.sec); u.settling = null; }
      if (u.def.cls && !u.act && !u.wall && !u.tech) { const most = bodyOf(u.def).rate * dt, e = wrap(u.dir - dirs[i]); if (Math.abs(e) > most) u.dir = dirs[i] + Math.sign(e) * most; }
      meets(u);
    });
    for (const w of waves) if (w.gone < w.reach && !b.waves.includes(w)) { const q = beyond(w.x, w.z, 0.01); if (q) spread({ by:w.by, el:w.els[0] }, q, w.x, w.z); }
  };
  // a hop is as high and as long as these legs make it
  const lift = b.lift.bind(b); b.lift = (u, dt) => { const H = u.hop; if (!H || !H.air || u.act && u.act.sk.leap) return lift(u, dt); H.t += dt; const p = (H.t - 0.1) / H.air; u.y = p > 0 && p < 1 ? 4 * H.high * p * (1 - p) : 0; if (p >= 1) u.hop = null; };
  return b;
}
