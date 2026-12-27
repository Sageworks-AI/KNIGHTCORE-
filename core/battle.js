/* The rules knights and monsters fight by. No drawing, no clock: it takes a seed and time steps.
 *
 *   const fight = battle({ knights:['thorin','sigrid','kara'], monsters:['ashmaw'], seed:7 });
 *   fight.step(1 / 60);          // advance
 *   fight.units; fight.marks;    // state to draw
 *   fight.events.splice(0);      // what happened since you last emptied it
 *
 * DUELS    everyone locks onto one foe. A blow is meant for that foe alone, but if it is dodged or misses
 *          it carries on, and can hurt someone in a different duel.
 * ZONES    every fighter stands in the middle of two circles. The outer one is as far as its blows are worth throwing,
 *          the inner one is its own space. It walks in until the foe is between the two, and gives ground or
 *          blocks when somebody gets inside the inner one. Swift knights live close, middle ones at sub-mid, heavy ones at mid.
 * SECTOR   an attack closes the whole outer circle down to the slice its cut passes through (sectorOf). Only that
 *          slice can be hit, it is gone when the arc is, and the circle opens again when the body has recovered.
 * HIGH     some monsters float out of reach and rain blows on the floor. Swift knights run up the walls to them.
 *          The others throw their cut from the ground.
 * BASICS   the sword itself. Eight guards, and cuts that leave one guard and arrive in another, so a fight reads as a
 *          sentence of guards. Basics are most of what a knight does. Skills wait for an opening, techniques for a full aura.
 * ANSWERS  a knight who sees a blow coming may parry it, step back out of it, or go under it, and strikes back at once.
 * MARKS    skills change the room: scorch, frost, cracks, roots. Some patches still hurt or slow whoever stands on them.
 * CUTS     every swing is an angle: roll (0 level, 90 upright), and where the blade starts and stops, in degrees,
 *          0 being straight ahead. The body and the arc of light are both drawn from those three numbers.
 * METRICS  battle({ ..., metrics:METRICS }) gives monsters sizes, limbs, frenzy and a hunt for the weakest (metrics.js, beasts.js), and the room its height.
 *          Without metrics nothing here changes, down to the last number.
 * VERSION  battle({ ..., version:'v2' }) names the rules to fight by (versions.js). Without one they are the plain rules, or metrics if those are given.
 *          To play at any frame rate, or to save a fight, use play.js.
 * ROOM     a fight happens in any room of room.js: battle({ ..., room }). Without one it is the passage.
 * TRAPS    a room may have traps (traps.js). They hurt whoever is in them, on either side. A room without any gives the fight it always gave.
 * PACKS    battle({ ..., packs:[mine], knights:['mine:rowan'] }) lets others fight as well (packs.js). fight.cast is everyone this fight knows, and each def has all of its own data with it. A plain name is one of ours.
 * HOOKS    slid (somebody has been set sliding) and steer (where somebody walks) are empty here. A later version of the rules fills them in (movement.js).
 *          The same goes for planted, taunted and charge on a fighter: only later versions set them.
 * Distances are metres, times are seconds, aura runs 0 to 100.
 */
import { born, cull, decide, flee, hurt, isBeast, restAfter, spend, strikePace, tend, walkPace } from './beasts.js';
import { affinity } from './elements.js';
import { headOf, inSlice, riseTo } from './measure.js';
import { mix, STEP } from './rng.js';
import { fromWall, innerRadius, keepIn, makePassage, sizeOf, wallsOf } from './room.js';
import { castOf } from './packs.js';
import { BASICS, MARKS, activesOf, basicOf, beatsOf, cutsOf, feelOf, statsOf, strikeOf, styleOf } from './roster.js';
import { stock } from './shelf.js';
import { smoulder, springs } from './traps.js';
import { versionOf } from './versions.js';

// ── the fight ──
const clamp = (v, m) => Math.max(-m, Math.min(m, v));
const PACE = 0.33, BITE = 4;          // how hard every blow lands, and how much harder monsters bite
/** The slice of the circle an attack can touch, [from, to] in radians, 0 straight ahead, plus to the right. */
export function sectorOf(d, sk) {
  if (sk.slice) return sk.slice.map(a => a * Math.PI / 180);
  if (sk.shape === 'ring' || sk.shape === 'rain') return [-Math.PI, Math.PI];
  if (sk.shape === 'line') return [-0.14, 0.14];
  if (sk.shape === 'breath') return [-0.75, 0.75];
  const cuts = d.cls ? cutsOf(d, sk).filter(c => !c.thrust) : []; if (!cuts.length) return d.cls ? [-0.24, 0.24] : [-1.2, 1.2];
  let lo = 0, hi = 0; for (const c of cuts) for (const roll of c.hand === 'both' ? [c.roll, 180 - c.roll] : [c.roll]) for (const q of [c.from, c.to]) { const a = clamp(q * Math.cos(roll * Math.PI / 180), 130) * Math.PI / 180; lo = Math.min(lo, a); hi = Math.max(hi, a); }
  return [lo - 0.24, hi + 0.24];
}
const HIGH = 1.7, UP = 3.4;                                              // how high a wall run strikes from, and the top of the wall
/** Whoever has this id. Either kind may stand on either side, so that knights can spar. */
function known(cast, id, kind) {
  if (Object.hasOwn(cast.ids, id)) return cast.ids[id]; const from = String(id).split(':'), gone = from.length > 1 && !cast.packs.some(p => p.id === from[0]), near = cast.packs.map(p => `${p.id}:${id}`).filter(k => Object.hasOwn(cast.ids, k));
  throw new Error(`There is no ${kind} called "${id}". ${gone ? `The pack "${from[0]}" was not handed in: give it as packs:[...]. ` : ''}${near.length ? `Do you mean ${near.join(' or ')}? ` : ''}Choose from ${Object.values(cast.ids).filter(d => !!d.cls === (kind === 'knight')).map(d => d.id).join(', ')}.`);
}
export class Battle {
  constructor({ knights = [], monsters = [], seed = 1, demo = false, room = makePassage(), metrics = null, sizes = [], packs = [] } = {}) {
    const cast = this.cast = castOf(packs); if (packs.length) { metrics = cast.measure(metrics); stock(room, cast.shelf); }
    Object.assign(this, { M:metrics, s: seed >>> 0 || 1, time:0, units:[], events:[], over:null, demo, waves:[], drops:[], marks:[], duels:[], look:0, room, walls:wallsOf(room), size:sizeOf(room) });
    this.faces = this.walls.filter(w => !w.end);                        // walls that can be marked and climbed
    knights.forEach((id, i) => this.add(known(cast, id, 'knight'), 'knights', -7 - (i % 3 === 0 ? 0 : 1.6) - Math.floor(i / 3) * 3, ((i % 3) - 1) * 2.1));
    monsters.forEach((id, i) => this.add(known(cast, id, 'monster'), 'monsters', 5.5 + (i % 3 === 1 ? 0 : 1.6) + Math.floor(i / 3) * 3, ((i % 3) - 1) * 2.2, sizes[i]));
    this.measureBoss(); if (monsters.length === 1) this.units[this.units.length - 1].z = 0;
    if (!room.long) { const near = innerRadius(room), kx = Math.min(1, near / 10), kz = Math.min(1, near / 3.2); for (const u of this.units) Object.assign(u, this.keep(u.x * kx, u.z * kz, 0.3, u.r)); }   // the same line-up, drawn in to fit
    this.height = metrics ? headOf(metrics, room, this.tallest()).height : room.height;
  }
  /** The top of the tallest body here. */
  tallest() { return Math.max(0, ...this.units.map(u => u.alive ? u.top || 0 : 0)); }
  /** The room grows for whoever is tall, and comes down again when they have gone. */
  settle(dt) { if (this.M) this.height = riseTo(this.M, this.height, headOf(this.M, this.room, this.tallest()).height, dt); }
  keep(x, z, air, r, end) { return keepIn(this.room, this.walls, x, z, air, r, end); }
  /** A boss is as hard as the party it meets. */
  measureBoss() { const n = this.units.filter(u => u.side === 'knights').length; for (const u of this.units) if (u.def.boss) u.life = u.max = Math.round(u.def.life * Math.max(0.4, n * 0.73 - 1.39)); }
  rand() { return mix(this.s += STEP); }
  add(def, side, x, z, size) {
    const c = def.id === 'post' ? def : statsOf(def);
    const u = { def, side, x, z, dir: side === 'knights' ? 0 : Math.PI, r: def.cls ? 0.45 : def.r || 0.5, life:c.life, max:c.life, aura: 25, alive:true, moving:0,
      act:null, tech:null, techCool:18, rest:0.4 + this.rand(), cool:{}, count:0, slide:null, lastHurt:-9, techs:0,
      burn:0, cold:0, frozen:0, stagger:0, root:0, stain:0, off:0, haste:0, hasteX:1, guard:0, guardX:1, surge:0, surgeX:1, boost:0, boostX:1, saved:false,
      y:0, hop:null, load:null, wall:null, wallCool:1, guardAt:styleOf(def)?.home ?? null, shift:0, shiftAt:0, opened:0, riposte:null, parry:0, judged:null, combo:0, since:0, skillWait:2 + this.rand() * 3, shell:0, throat:0, phase:0, breath:null, turn:0, slow:0, hopCool:0, duck:0, brace:0, back:1, vx:0, vz:0, side2:this.rand() < 0.5 ? 1 : -1, turnAt:0, lock:null, lockAt:-9, threat:new Map(), stop:0, beat:0, beatAt:-9, rush:1 + this.rand(), queue:[], took:0, blows:0, dealt:0 };
    u.hold = c.hold || [0, 2]; u.strike = def.cls ? strikeOf(def) : null; u.stats = c; u.passive = def.cls ? Object.assign({}, def.ether[0], def.element[0]) : {};
    if (this.M) { u.M = this.M; if (this.M.beasts[def.id]) born(this, u, size); }
    this.units.push(u); return u;
  }
  /** Somebody walks in, from another room. Whoever they were busy with is forgotten. Life, aura and wounds come along. */
  enter(u, x, z) { Battle.calm(u); Object.assign(u, this.keep(x, z, 0.3, u.r)); this.units.push(u); return u; }
  depart(u) { this.units = this.units.filter(v => v !== u); for (const v of this.units) { if (v.lock === u) v.lock = null; v.threat.delete(u); } }
  /** Out of the fight: nothing begun, nothing burning, both feet on the floor. */
  static calm(u) {
    Object.assign(u, { act:null, tech:null, lock:null, duel:null, slide:null, hop:null, load:null, wall:null, breath:null, riposte:null, judged:null, under:null, want:null, y:0, turn:0, burn:0, cold:0, frozen:0, stagger:0, root:0, slow:0, stain:0, off:0, haste:0, guard:0, surge:0, duck:0, parry:0, brace:0, stop:0, combo:0, moving:0, vx:0, vz:0, wx:0, wz:0, fwd:0, lat:0, queue:[] });
    if (u.beast) Object.assign(u, { heat:0, frenzy:null, spent:0, hunt:null, broke:0 }); u.threat.clear(); return u;
  }
  say(type, u, o = {}) { if (this.events.length < 400) this.events.push({ type, u, at:this.time, ...o }); }
  foes(u) { return this.units.filter(v => v.alive && v.side !== u.side); }
  gap(u, v) { return Math.hypot(v.x - u.x, v.z - u.z) - v.r; }
  nearest(u) {
    let best = null, bd = 1e9;
    for (const v of this.foes(u)) { let d = this.gap(u, v); if (u.def.core === 'corruption' && v.tech) d -= 4; if (d < bd) { bd = d; best = v; } }
    return best;
  }
  foe(u) { return u.lock && u.lock.alive ? u.lock : this.nearest(u); }

  // ── who fights whom ──
  /** Heavy knights take the biggest monster. The others single out one that nobody has yet. Monsters follow aggro. */
  pair() {
    const K = this.units.filter(u => u.alive && u.side === 'knights'), M = this.units.filter(u => u.alive && u.side === 'monsters');
    if (!K.length || !M.length) return;
    const on = v => [...K, ...M].filter(u => u.lock === v && u.alive).length, set = (u, v) => { if (u.lock === v) return; u.lock = v; u.lockAt = this.time; this.say('lock', u, { on:v }); };
    const free = K.filter(u => !u.lock || !u.lock.alive || this.time - u.lockAt > 5 && on(u.lock) > 1 && u.def.cls !== 'heavy' && M.some(m => !on(m)));
    for (const u of free.sort((a, b) => (b.def.cls === 'heavy') - (a.def.cls === 'heavy'))) {
      u.lock = null;
      const score = m => u.def.cls === 'heavy' ? -m.max + on(m) * 200 : on(m) * 12 + this.gap(u, m) + m.life / m.max - (u.def.cls === 'light' && m.def.high ? 6 : 0);
      set(u, M.slice().sort((a, b) => score(a) - score(b))[0]);
    }
    for (const m of M) {
      const heat = k => (m.threat.get(k) || 0) + (k.lock === m ? 8 : 0) + (m.def.core === 'corruption' && k.tech ? 12 : 0);
      if (!m.lock || !m.lock.alive) set(m, K.slice().sort((a, b) => heat(b) - heat(a) || on(a) - on(b) || this.gap(m, a) - this.gap(m, b))[0]);
      else if (this.time - m.lockAt > 3.5 && !m.hunt) { const top = K.slice().sort((a, b) => heat(b) - heat(a))[0]; if (top !== m.lock && heat(top) > heat(m.lock) * 1.5 + 6) set(m, top); }
    }
    if (this.M) cull(this, K, M);
    // everyone tied together by a lock is one duel, and every duel gets its own stretch of the passage
    const all = [...K, ...M], seen = new Set(), duels = [];
    for (const u of all) if (!seen.has(u)) { const g = [], q = [u]; seen.add(u); while (q.length) { const a = q.pop(); g.push(a); for (const b of all) if (!seen.has(b) && (a.lock === b || b.lock === a)) { seen.add(b); q.push(b); } } duels.push({ units:g }); }
    const mid = (g, k) => g.reduce((n, u) => n + u[k], 0) / g.length, n = duels.length, gap = Math.min(7.2, this.size.long * 20 / 26 / Math.max(1, n - 1)), kz = Math.min(1, this.size.wide / 7.4);
    duels.forEach(d => { d.x = mid(d.units, 'x'); d.z = mid(d.units, 'z'); }); duels.sort((a, b) => a.x - b.x);
    duels.forEach((d, i) => { d.ax = (i - (n - 1) / 2) * gap; d.az = (n > 3 ? (i % 2 ? 1.7 : -1.7) : n > 1 ? (i % 2 ? 0.7 : -0.7) : 0) * kz; for (const u of d.units) u.duel = d; });
    this.duels = duels;
  }
  inside(u, sk, v) {
    const d = this.gap(u, v); if (d > sk.range[1] || d + 2 * v.r < sk.range[0]) return false;
    if (this.high(v) && !(sk.shape === 'line' || u.y > 1 || u.tech)) return false;
    if (sk.shape === 'ring') return true;
    if (sk.slice) { const a = Math.atan2(v.z - u.z, v.x - u.x) - u.dir; return d < 0.1 || inSlice(sk.slice, a * 180 / Math.PI, Math.asin(Math.min(1, v.r / Math.max(v.r, d + v.r))) * 180 / Math.PI); }
    const dx = v.x - u.x, dz = v.z - u.z, f = dx * Math.cos(u.dir) + dz * Math.sin(u.dir), s = Math.abs(-dx * Math.sin(u.dir) + dz * Math.cos(u.dir));
    if (sk.shape === 'line') return f > 0 && s < 0.55 + v.r;
    const az = Math.atan2(-dx * Math.sin(u.dir) + dz * Math.cos(u.dir), f), [lo, hi] = sectorOf(u.def, sk), pad = Math.asin(Math.min(1, v.r / Math.max(v.r, d + v.r)));
    return az > lo - pad && az < hi + pad || d < 0.1;
  }
  /** Somebody stands inside this fighter's own circle. */
  crowded(u, v = this.foe(u)) { return !!v && !this.high(v) && !this.high(u) && this.gap(u, v) < u.hold[0]; }
  high(u) { return !!u.def.high && u.alive; }
  coreOn(u) { return u.def.core && u.off <= 0; }
  open(u) { return !!u.def.core && u.life < u.max * 0.4; }           // the shell has cracked: the core shows

  // ── starting things ──
  /** still: strike without turning, with the limb that is on that side. */
  use(u, sk, still) {
    u.load = null; if (sk.cost && !this.demo) u.aura -= sk.cost;
    if (sk.cool) u.cool[sk.id] = sk.cool;
    const t = this.foe(u); if (t && !(still && sk.slice) && sk.shape !== 'self' && sk.shape !== 'ally') u.dir = Math.atan2(t.z - u.z, t.x - u.x);
    u.act = { sk, t:0, done:false, last: !!u.tech && u.tech.i === 2, cuts:u.def.cls ? cutsOf(u.def, sk) : sk.cuts || [], n:0 };
    if (u.def.cls) { if (sk.to) u.guardAt = sk.to; else if (!sk.beats && sk.move !== 'strike') u.guardAt = styleOf(u.def).home; }
    if (u.def.core === 'husk' && this.coreOn(u) && u.shell < 3) { u.shell++; this.say('shell', u, { n:u.shell }); }
    this.say('cast', u, { sk });
  }
  startTechnique(u) {
    const T = u.def.tech; u.tech = { T, i:-1, rest:0 }; u.act = null; u.techCool = 45; u.skillWait = 5; u.techs++;
    u.frozen = u.stagger = u.root = 0;
    this.say('technique', u, { T }); this.nextStep(u);
  }
  /** The aura line is read again before every step. Missing does not matter, unless the technique is a strict one. */
  nextStep(u) {
    const q = u.tech; q.i++;
    if (q.i > 2) { this.say('techdone', u, { T:q.T }); u.tech = null; u.rest = 0.4; return; }
    if (!this.demo && u.aura < q.T.holds[q.i]) return this.stopTechnique(u, 'aura');
    const sk = activesOf(u.def).find(s => s.id === q.T.pattern[q.i]), t = this.foe(u);
    if (t && sk.range[1]) { const over = this.gap(u, t) - sk.range[1] * 0.85, a = Math.atan2(t.z - u.z, t.x - u.x); if (over > 0) this.push(u, a, Math.min(over, 3)); }
    this.use(u, { ...sk, cost: sk.cost * 0.7 + 6, wind: sk.wind * 0.8, time: sk.time * 0.8, power: sk.power * 1.3 });
    this.say('step', u, { i:q.i, T:q.T });
  }
  stopTechnique(u, why) { this.say('techstop', u, { T:u.tech.T, why }); u.tech = null; u.act = null; u.rest = 0.6; }
  push(u, a, d, over = 0.18, fast) { u.slide = { x:Math.cos(a) * d / over, z:Math.sin(a) * d / over, t:over, over, a, fast }; if (fast) this.say('rush', u, { a, d, over }); this.slid(u); }
  /** A body has just been set sliding, by itself (fast) or by somebody else. */
  slid() {}
  /** Where a fighter that wants something walks, as { x, z } in metres a second, or null to walk by the rules below. */
  steer() { return null; }

  // ── landing ──
  land(u, sk) {
    const D = u.def; let landed = false;
    if (sk.burn) {
      const n = Math.min(u.life - 1, u.max * sk.burn); u.life -= n; this.say('burnlife', u, { n, sk });
      for (const m of this.units) if (m.alive && m.side !== u.side && m.def.core === 'hunger' && this.coreOn(m) && this.gap(u, m) < 9) this.heal(m, n * 2 * (this.open(m) ? 1.5 : 1), 'hunger');
      if (sk.aura) u.aura = Math.min(100, u.aura + sk.aura);
      if (sk.boost) [u.boost, u.boostX] = [sk.boost[0], sk.boost[1]];
      if (sk.haste) [u.haste, u.hasteX] = sk.haste;
      if (sk.guard) [u.guard, u.guardX] = sk.guard;
      if (sk.surge) [u.surge, u.surgeX] = sk.surge;
      if (sk.share) { const t = this.neediest(u, sk.range[1]) || u; this.heal(t, t.max * sk.share, 'share', u); }
      if (!sk.lifeBlow) return true;
      for (const v of this.foes(u)) if (this.inside(u, sk, v)) { this.wound(u, v, n * sk.lifeBlow * 0.8, null); landed = true; break; }
      if (!landed) this.say('miss', u, { sk });
      return landed;
    }
    const els = D.els ? (sk.el === 2 ? D.els : [D.els[sk.el]]) : [D.el];
    // only a blow that goes all around touches more than the foe it was meant for
    const aim = this.foe(u), hit = sk.shape === 'ring' ? this.foes(u).filter(v => this.inside(u, sk, v)) : aim && this.inside(u, sk, aim) ? [aim] : [];
    let x = sk.power * PACE * (D.core ? BITE : u.stats.power) * (u.surge > 0 ? u.surgeX : 1);
    if (u.boost > 0 && sk.move !== 'strike') { x *= u.boostX; u.boost--; }
    if (u.passive.low && u.life < u.max / 2) x *= u.passive.low;
    if (D.core === 'pressure' && this.coreOn(u)) x *= 1 + 0.7 * (1 - u.life / u.max);
    if (aim && u.hold[0] > 1 && sk.shape === 'arc' && this.gap(u, aim) < u.hold[0] * 0.5) x *= 0.75;   // too close for the weapon to do its work
    if (sk.execute) return this.finish(u, sk, els);
    if (sk.shape === 'rain') { this.rain(u, aim, sk, x, els); return true; }
    if (sk.shape === 'breath') { const s = u.side2 *= -1, w = 0.62 + u.phase * 0.08; u.breath = { t:0, dur:sk.dur, from:-w * s, to:w * s, next:0, x, sk, hurt:new Map() }; this.say('breath', u, { sk }); return true; }
    if (sk.plain) this.impress(u, sk); else this.leave(u, sk, els);
    if (this.M && D.core) { const at = u.dir + (sk.slice ? (sk.slice[0] + sk.slice[1]) / 2 * Math.PI / 180 : 0); this.say('impact', u, { sk, force:(sk.force ?? 2) * (u.size || 1), x:u.x + Math.cos(at) * sk.range[1] * 0.6, z:u.z + Math.sin(at) * sk.range[1] * 0.6 }); }   // a tail lands behind
    for (const v of hit) if (this.blow(u, v, x, els, sk)) landed = true;
    if (!hit.length) this.say('miss', u, { sk, at:aim });
    if (!landed && sk.shape !== 'ring' && !(sk.plain && sk.band !== 'far') && !this.demo) this.waves.push({ by:u, x:u.x, z:u.z, dir:u.dir, gone:0, reach:sk.range[1] + (sk.shape === 'line' ? 3 : 2.8), speed:17, power:x * 0.65, els, sk, skip:hit[0] || aim, roll:(cutsOf(D, sk)[0] || {}).roll || 0, id:++this.look });
    if (sk.step && aim) { const through = this.gap(u, aim) + aim.r * 2 + u.r + 0.5; this.push(u, u.dir, sk.step < 0 ? through : Math.min(sk.step, Math.max(0, this.gap(u, aim) - u.r)), 0.12, sk.step < 0); }
    if (sk.dash && !D.cls) this.push(u, u.dir, Math.min(sk.dash, aim ? Math.max(0, this.gap(u, aim) - 1.1) : sk.dash), 0.15, true);   // a charge stops at the foe, it does not end on top of it
    else if (sk.dash) this.push(u, u.dir, Math.min(sk.dash, hit[0] ? this.gap(u, hit[0]) + hit[0].r * 2 + 0.7 : sk.dash), 0.15, true);
    if (landed && D.cls) u.aura = Math.min(100, u.aura + (sk.move === 'strike' ? 5.5 + (u.stats.swing || 1) * 2.6 : 2));
    return landed;
  }
  /** A blow that kills whoever is still in it. Nothing parries or blocks it. */
  finish(u, sk, els) {
    const a = u.act; let took = false; this.leave(u, sk, els); this.say('impact', u, { sk, force:3 * (u.size || 1), x:u.x, z:u.z });
    for (const v of this.foes(u)) if (this.inside(u, sk, v)) { if (v.clear === a) { this.say('dodge', v, { by:u, how:'clear' }); continue; } this.say('ended', v, { by:u, sk }); this.wound(u, v, v.max * 2, els[0]); took = true; }
    if (!took) { this.say('miss', u, { sk, at:this.foe(u) }); spend(this, u, this.M.ends.miss); } return took;
  }
  /** What a limb leaves where it lands, and on a wall it reaches. */
  impress(u, sk) {
    if (!sk.mark) return; const at = u.dir + (sk.slice[0] + sk.slice[1]) / 2 * Math.PI / 180, R = sk.range[1] * 0.75, k = u.size || 1;
    this.mark(sk.mark, u.x + Math.cos(at) * R, u.z + Math.sin(at) * R, 0.5 * k + 0.2, { by:u, turn:at, force:sk.force * k });
    const w = this.wallHit(u.x, u.z, at, sk.range[1]); if (w && !sk.low) this.mark('claw', w.x, w.z, 0.7 * k, { wall:w.wall, y:Math.max(0.5, (u.top || 2) * 0.55), turn:sk.cuts[0].roll * Math.PI / 180, force:sk.force * k });
  }
  /** Two marks that touch become something else. Returns the mark that is there now. */
  react(m) {
    const T = this.M.reactions, o = this.marks.find(q => q !== m && q.wall === m.wall && q.kind !== m.kind && T[[q.kind, m.kind].sort().join('+')] && Math.hypot(q.x - m.x, q.z - m.z, (q.y || 0) - (m.y || 0)) < (q.size + m.size) * 0.6); if (!o) return m;
    const from = [o.kind, m.kind], kind = T[from.slice().sort().join('+')], K = this.M.marks[kind]; this.marks = this.marks.filter(q => q !== o);
    Object.assign(m, { kind, t:0, life:K.life, hot:m.wall ? 0 : K.hot || 0, size:Math.max(o.size, m.size) }); this.say('react', m.by || this.units[0], { m, from, kind }); return m;
  }
  // ── what skills do to the room ──
  mark(kind, x, z, size, o = {}) {
    const K = MARKS[kind] || this.M && this.M.marks[kind], cap = this.M ? this.M.wear.cap : 70; if (!K) return; if (!o.wall && this.walls.some(w => fromWall(w, x, z) < 0.1)) return;
    const near = this.marks.find(m => m.kind === kind && m.wall === o.wall && Math.hypot(m.x - x, m.z - z, (m.y || 0) - (o.y || 0)) < size * 0.45); if (near) { near.t = 0; near.hot = K.hot || 0; if (this.M) near.wear = (near.wear || 0) + (o.force || 1); return near; }
    const m = { id:++this.look, kind, x, z, size, t:0, life:K.life, hot:o.wall ? 0 : K.hot || 0, turn:this.rand() * 6.283, ...o }; if (this.M) m.wear = o.force || 1; this.marks.push(m); if (this.marks.length > cap) this.marks.shift(); return this.M ? this.react(m) : m;
  }
  /** Every element skill leaves its element behind, on the floor and on any wall it reaches. */
  leave(u, sk, els) {
    if (sk.move === 'strike' || sk.shape === 'self' || sk.shape === 'ally') { if (sk.move === 'strike' && !sk.cuts[0].thrust) this.scar(u, sk); return; }
    const c = Math.cos(u.dir), s = Math.sin(u.dir), R = sk.range[1];
    els.forEach((el, i) => {
      if (sk.shape === 'ring') this.mark(el, u.x, u.z, R * 0.85, { by:u });
      if (sk.shape === 'arc') this.mark(el, u.x + c * R * 0.6, u.z + s * R * 0.6, R * 0.45, { by:u });
      if (sk.shape === 'line' && !u.def.high) for (let d = 1.2; d < R; d += 1.15) this.mark(el, u.x + c * d, u.z + s * d, 0.75, { by:u, turn:u.dir });
      const w = this.wallHit(u.x, u.z, u.dir, R + (sk.shape === 'ring' ? 0 : 0.6)); if (w) this.mark(el, w.x, w.z, 1.1, { wall:w.wall, y:1.1 + i * 0.5 });
    });
  }
  /** Where a line from here meets a side wall, if it does within reach. */
  wallHit(x, z, a, reach) {
    const c = Math.cos(a), s = Math.sin(a); let best = null;
    for (const wall of this.faces) { const f = -(wall.nx * c + wall.nz * s); if (f < 0.05) continue; const d = fromWall(wall, x, z) / f; if (d < reach && (!best || d < best.d)) best = { x:x + c * d, z:z + s * d, wall, d }; }
    return best;
  }
  /** A plain cut long enough to touch a wall scratches it at the angle of the swing. */
  scar(u, sk) { for (const wall of this.faces) { const d = fromWall(wall, u.x, u.z), a = Math.asin(Math.min(1, d / (sk.range[1] + 0.3))); if (d < sk.range[1] * 0.8 && d < 3) { const f = Math.cos(u.dir) * wall.ex + Math.sin(u.dir) * wall.ez, on = f * Math.cos(a) * 0.8, C = sk.cuts[0]; this.mark('slash', u.x - wall.nx * d + wall.ex * on, u.z - wall.nz * d + wall.ez * on, 0.9 + sk.power * 0.02, { wall, y:1.2 + (this.rand() - 0.5) * 0.7, turn:C.roll * Math.PI / 180 * (f < 0 ? -1 : 1) }); } } }
  /** Fire dragged across the passage. It burns whoever it passes over, the floor under it, and the wall behind them. */
  breathe(u, dt) {
    const b = u.breath; b.t += dt; const p = Math.min(1, b.t / b.dur), a = u.dir + b.from + (b.to - b.from) * p; u.turn = a - u.dir; b.a = a; b.next -= dt;
    if (b.next <= 0) { b.next = 0.13; const w = this.wallHit(u.x, u.z, a, 11), far = Math.min(9.5, w ? w.d : 9.5); b.far = far;
      for (let d = 2.8 + this.rand() * 0.8; d < far; d += 1.7) this.mark('fire', u.x + Math.cos(a) * d, u.z + Math.sin(a) * d, 0.8 + d * 0.06, { by:u });
      if (w) this.mark('fire', w.x, w.z, 1.35, { wall:w.wall, y:0.9 + this.rand() * 1.4 });
      for (const v of this.foes(u)) { const d = Math.hypot(v.x - u.x, v.z - u.z), q = Math.atan2(v.z - u.z, v.x - u.x) - a, off = Math.abs(Math.atan2(Math.sin(q), Math.cos(q)));
        if (d < far + 0.6 && v.y < 1.1 && off < 0.17 + Math.asin(Math.min(1, v.r / Math.max(v.r, d))) && !(b.hurt.get(v) > this.time)) { b.hurt.set(v, this.time + 0.2); this.blow(u, v, b.x, ['fire'], b.sk, 'breath'); } } }
    if (p >= 1) { u.breath = null; u.turn = 0; u.throat = 3; this.say('throat', u); }
  }
  roar(u) {
    u.phase++; u.act = null; u.breath = null; u.turn = 0; u.rest = 1.1; u.throat = 0; this.say('roar', u, { phase:u.phase });
    for (const v of this.foes(u)) { if (v.wall) v.wall = null; v.act = v.tech ? v.act : null; const d = Math.hypot(v.x - u.x, v.z - u.z); this.push(v, Math.atan2(v.z - u.z, v.x - u.x), Math.max(0.6, 4.5 - d * 0.4), 0.42); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; this.mark('earth', u.x + Math.cos(a) * 2.4, u.z + Math.sin(a) * 2.4, 1); }
  }
  /** Blows that fall: the first where the foe stands, the rest around it. The floor shows each one before it lands. */
  rain(u, aim, sk, x, els) {
    const cx = aim ? aim.x : u.x + 3, cz = aim ? aim.z : 0;
    for (let i = 0; i < sk.drops; i++) { const a = this.rand() * 6.283, d = i ? 0.8 + this.rand() * (1 + sk.drops * 0.28) : 0; this.drops.push({ id:++this.look, by:u, ...this.keep(cx + Math.cos(a) * d, cz + Math.sin(a) * d, 0.6), r:0.95, t:0.42 + i * 0.09, full:0.42 + i * 0.09, power:x, el:els[i % els.length], sk }); }
  }
  blow(u, v, x, els, sk, stray) {
    if (stray === 'breath') { const held = v.def.cls && !v.act && !v.tech && this.rand() < (v.def.shield ? 0.85 : v.def.cls === 'heavy' ? 0.45 : 0.2); if (held) { x *= 0.35; v.brace = 0.4; if (!(v.told > this.time)) { v.told = this.time + 1.5; this.say('block', v, { by:u }); } } this.wound(u, v, x * (1 - (v.stats.armour || 0)) * (1 - (v.stats.glance || 0)), 'fire'); if (v.burn <= 0) this.say('ignite', v); v.burn = 2; v.burnBy = u; return true; }
    // seen in time: the blade meets it, the foe is left open, and the answer is already moving
    if (v.parry > 0 && !v.act && stray !== true && sk.shape !== 'ring' && sk.shape !== 'rain') { v.parry = 0; v.brace = 0.25; v.aura = Math.min(100, v.aura + 9); v.riposte = 'parry'; v.rest = 0; v.shift = 0; v.stop = u.stop = 0.07; u.opened = 1.1; u.rest = Math.max(u.rest, 0.35); this.say('parry', v, { by:u, el:els[0] }); this.wound(u, v, x * 0.12, null); if (!this.high(u) && !u.def.boss) this.push(u, v.dir, 0.5, 0.15); return true; }
    const stuck = v.frozen > 0 || v.root > 0 || v.stagger > 0, miss = stuck || v.act ? 0.5 : 1;
    if (v.y > 0.6 && sk.shape === 'ring') { this.say('dodge', v, { by:u, how:'over' }); return false; }   // it passes under the jump
    const ducked = v.duck > 0 && v.under && v.under === u.act; if (ducked) v.under = null;
    if (ducked || stray !== true && this.rand() < v.stats.dodge * (v.def.cls ? 0.7 : 1) * miss * (sk.shape === 'rain' ? 0.6 : 1) + (v.haste > 0 && !stuck ? 0.2 : 0)) {
      const low = ducked || v.def.cls === 'light' && sk.shape === 'arc' && v.y < 0.1 && this.rand() < 0.55; if (low) v.duck = 0.4; this.say('dodge', v, { by:u, how:low ? 'under' : 'aside' }); if (!low) this.push(v, u.dir + (this.rand() < 0.5 ? 1.57 : -1.57), v.def.cls === 'light' ? 1.7 : 1, 0.12, true);
      if (v.passive.dodgeAura) v.aura = Math.min(100, v.aura + v.passive.dodgeAura);
      return false;
    }
    if (v.shell > 0 && u.def.cls) { v.shell--; x *= 0.45; this.say('shellbreak', v, { by:u, n:v.shell }); }
    const mine = v.def.els || [v.def.el];
    let f = 0; for (const a of els) for (const b of mine) f += affinity(a, b || a); f /= els.length * mine.length; if (sk.plain) f = 1;
    let armour = (v.stats.armour || 0) + (stuck ? 0 : v.stats.glance || 0); if (u.passive.pierce) armour *= 1 - u.passive.pierce;
    let blocked = false, n = x * f * (1 - armour) * (0.88 + this.rand() * 0.24);
    if (v.guard > 0) n *= v.guardX;
    if (v.def.shield && !v.charge && !els.includes('water') && !u.passive.stagger && this.rand() < v.def.shield) { n *= 0.45; blocked = true; this.say('block', v, { by:u }); }
    // a free knight who sees it coming catches it on the weapon, and the two are knocked apart
    if (!blocked && v.def.cls && !v.def.shield && stray !== true && !stuck && !v.act && v.y < 0.1 && Math.cos(Math.atan2(u.z - v.z, u.x - v.x) - v.dir) > 0.2 && this.rand() < v.stats.block * 0.6) { n *= 0.45; blocked = true; this.say('block', v, { by:u }); }
    if (blocked) { v.brace = 0.45; if (sk.shape !== 'ring' && !this.high(u) && this.gap(v, u) < v.hold[0] + 0.6) { this.push(u, v.dir, u.stats.weight > 2 ? 0.7 : 1.2, 0.2); this.push(v, v.dir + Math.PI, 0.4, 0.2); } }
    // contact: both bodies stop for a moment, longer the heavier the blow
    const stop = 0.035 * (u.stats.weight || 2) * (feelOf(u.def)?.stop || 1) * (sk.last || u.tech ? 1.6 : 1); v.stop = Math.max(v.stop, stop); if (!stray) u.stop = Math.max(u.stop, stop);
    this.say('contact', v, { by:u, n, el:els[0], blocked, stray:stray === true, weight:u.stats.weight || 2, last:!!sk.last, kill:!!(u.act && u.act.last), roll:(cutsOf(u.def, sk)[0] || {}).roll || 0 });
    if (v.def.core && u.def.cls && u.def.cls !== 'light' && !this.high(v) && !blocked && this.gap(u, v) < u.hold[0]) this.push(v, Math.atan2(v.z - u.z, v.x - u.x), (u.def.cls === 'heavy' ? 1.7 : 0.9) * (v.def.boss ? 0.3 : 1), 0.22);   // a blow from a crowded knight makes room
    v.blows++; this.wound(u, v, n, els[0], f, sk);
    if (!v.alive) return true;
    if (!sk.plain) for (const e of els) this.element(u, v, e, n, sk, x);
    if (!sk.plain && u.def.core === 'corruption' && this.coreOn(u) && v.def.cls && v.stain <= 0 && this.rand() < (this.open(u) ? 0.45 : 0.22)) {
      v.stain = 3.5; this.say('stain', v, { by:u }); if (v.tech) this.stopTechnique(v, 'stain');
    }
    if (v.def.cls) v.aura = Math.max(0, v.aura - 3);
    return true;
  }
  element(u, v, e, n, sk, x) {
    const firm = !!v.tech;                                             // a body inside a technique is not moved
    if (e === 'fire') { if (v.burn <= 0) this.say('ignite', v); v.burn = 3; v.burnBy = u; }
    if (v.def.boss && e !== 'fire' && e !== 'void' && e !== 'lightning') { if (e === 'nature') this.heal(u, n * 0.2); return; }   // too heavy to push, root or freeze
    if (e === 'ice') { v.cold += 1 + (sk.coldPlus || 0); if (v.cold >= 5) { v.cold = 0; if (!firm) { v.frozen = 1.5; v.act = null; this.say('freeze', v); } } }
    if (e === 'wind' && !firm) this.push(v, u.dir, 1.2 * (v.def.cls === 'heavy' || v.def.armour > 0.25 ? 0.5 : 1));
    if (e === 'water') { v.burn = 0; if (!firm) this.push(v, u.dir, 0.9); }
    if (e === 'earth' && !firm && this.rand() < 0.45) { v.stagger = u.passive.stagger || 0.6; v.act = null; this.say('stagger', v); }
    if (e === 'nature') { if (!firm) v.root = 1; this.heal(u, n * 0.2); }
    if (e === 'void') { if (v.def.core) { if (v.off <= 0) this.say('coreoff', v); v.off = 2.5; } else v.haste = v.surge = v.guard = v.boost = 0; }
    if (e === 'lightning') { const w = this.units.find(o => o !== v && o.alive && o.side === v.side && Math.hypot(o.x - v.x, o.z - v.z) < 4);
      if (w) { this.say('leap', w, { from:v }); this.wound(u, w, x * 0.5 * (1 - (w.stats.armour || 0)), e); } }
  }
  wound(u, v, n, el, f = 1) {
    if (this.open(v) && !v.def.boss) n *= 1.35; if (v.throat > 0) n *= 1.6;
    const near = v.life > v.max * 0.3; v.life -= n; v.took += n; u.dealt += n; v.lastHurt = this.time;
    if (v.def.core && u.def.cls) { v.threat.set(u, (v.threat.get(u) || 0) + n * (u.def.cls === 'heavy' ? 1.5 : 1)); if (near && v.life < v.max * 0.3 && v.life > 0) this.avenge(v, u); } this.say('hit', v, { by:u, n, el, f });
    if (isBeast(this, v)) hurt(this, v, n);
    if (u.passive.leech) this.heal(u, n * u.passive.leech);
    if (v.def.boss && v.life > 0 && v.phase < 2 && v.life < v.max * (v.phase ? 1 / 3 : 2 / 3)) this.roar(v);
    if (v.def.core && this.open(v) && !v.cracked) { v.cracked = true; this.say('crack', v); }
    if (v.life <= 0) {
      if (this.demo) { v.life = v.max; v.cracked = false; return; }
      if (v.passive.deathless && !v.saved) { v.saved = true; v.life = v.max * 0.08; this.say('deathless', v); return; }
      v.life = 0; v.alive = false; v.act = v.tech = null; v.fell = this.time; this.say('fall', v, { by:u });
      if (u.passive.killLife) this.heal(u, u.max * u.passive.killLife, 'kill');
    }
  }
  /** A knight has nearly killed a monster: the closest of its kin leaves its own duel and comes for that knight. */
  avenge(v, u) {
    const w = this.units.filter(m => m.alive && m !== v && m.side === v.side && m.lock !== u && !m.taunted).sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))[0]; if (!w) return;
    w.threat.set(u, Math.max(...w.threat.values(), 0) * 1.6 + 25); w.lock = u; w.lockAt = this.time; this.say('aggro', w, { on:u, kin:v });
  }
  heal(u, n, why, by) { if (!u.alive) return; u.life = Math.min(u.max, u.life + n); if (why) this.say('heal', u, { n, why, by }); }
  neediest(u, r) { return this.units.filter(v => v.alive && v.side === u.side && Math.hypot(v.x - u.x, v.z - u.z) < r).sort((a, b) => a.life / a.max - b.life / b.max)[0]; }

  // ── deciding ──
  think(u) {
    const t = this.foe(u); if (!t) return;
    const d = this.gap(u, t), D = u.def, up = this.high(t);
    if (up && D.cls === 'light' && u.wallCool <= 0 && d < 7 && u.root <= 0) return this.climb(u);
    if (D.cls) {
      const T = D.tech, line = T.holds[0], ready = t.opened > 0 || t.throat > 0 || t.stagger > 0 || t.frozen > 0 || this.open(t);
      if (u.riposte) return this.answer(u, t, up);
      if (u.techCool <= 0 && u.stain <= 0 && u.aura >= line + 12 && d < u.hold[1] + 1 && (ready || u.aura > 95)) return this.startTechnique(u);
      // a skill needs a reason: an opening, a crowd, or a foe the sword alone cannot reach. Otherwise it is steel
      const near = this.foes(u).filter(v => this.gap(u, v) < 3.4).length, reason = ready || near > 1 || up || u.since > 7, fit = s => !(u.cool[s.id] > 0) && u.aura >= (s.cost || 0) + 6;
      if (u.skillWait <= 0 && reason) {
        const E = D.ether[1], n = this.neediest(u, 8), want = fit(E) && u.life > u.max * 0.4 && d < 5 && (E.share ? n && n.life < n.max * 0.5 : E.guard ? u.life < u.max * 0.65 : E.lifeBlow ? d < 1.8 && !up && ready : this.rand() < 0.3);
        const can = u.stain > 0 ? [] : D.element.filter(s => s.kind === 'active' && fit(s) && (!up || s.shape === 'line' && D.cls !== 'light') && d >= s.range[0] && d < s.range[1] * 0.92 && (s.shape !== 'ring' || near > 1 || this.rand() < 0.25)), sk = want ? E : can[Math.floor(this.rand() * can.length)];
        if (sk) { u.skillWait = 6.5 + this.rand() * 4; u.since = 0; return this.use(u, sk); }
      }
      if (up ? D.cls !== 'light' && d < 4.6 : d < u.strike.range[1] * 0.92) return this.swing(u, up && t);
    } else if (isBeast(this, u)) { if (decide(this, u, t, d)) return; } else {
      const fuse = D.core === 'energy' && this.coreOn(u) ? 2 : 4;
      const [a, b, c] = D.attacks, next = (u.count + 1) % fuse === 0 && d < c.range[1] * 0.8 ? c : u.count % 2 ? b : a;
      if (D.boss) { const [claw, breath, tail, embers] = D.attacks, crowd = this.foes(u).filter(v => this.gap(u, v) < 2.6 && Math.cos(Math.atan2(v.z - u.z, v.x - u.x) - u.dir) < 0.4).length;
        const sk = crowd ? tail : u.count % 4 === 1 ? breath : u.count % 4 === 3 ? embers : d < claw.range[1] ? claw : u.count % 2 ? embers : breath; if (sk === claw || sk === tail || d < 8) { u.count++; return this.use(u, sk); } u.want = t; return; }
      const pick = [next, a, b].find(s => d < s.range[1] * 0.9 && d >= s.range[0]);
      if (pick && (d < u.hold[1] + 0.3 || this.rand() < 0.02)) { u.count++; return this.use(u, pick); }
    }
    u.want = t;
  }
  /** Plain sword work. The cut has to start from the guard the last one ended in, and if none does the knight changes guard.
   *  Now and then, or when the foe is open, it becomes the knight's own chain. */
  swing(u, up) {
    const S = styleOf(u.def), B = beatsOf(u.def).beats, t = this.foe(u), loft = sk => up ? { ...sk, shape:'line', range:[0, 5.5], power:sk.power * 0.85, step:undefined, thrown:true } : sk;
    if (u.combo <= 0 && !up && u.count >= 4 && (t.opened > 0 || this.rand() < 0.16)) { u.combo = B.length; u.count = 0; }
    if (u.combo > 0) { const i = B.length - u.combo--; u.beatAt = this.time; return this.use(u, loft(strikeOf(u.def, i))); }
    const d = this.gap(u, t), can = S.basics.filter(id => BASICS[id].from === u.guardAt && id !== u.lastCut && d < basicOf(u.def, id).range[1]); if (!can.length) return this.changeGuard(u, true);
    const id = can[Math.floor(this.rand() * can.length)]; u.lastCut = id; u.count++; this.use(u, loft(basicOf(u.def, id)));
  }
  /** Move to another guard. toCut: only to one that something can start from. */
  changeGuard(u, toCut) { const S = styleOf(u.def), L = [...new Set(S.basics.map(b => BASICS[b].from))].filter(g => g !== u.guardAt), g = L[Math.floor(this.rand() * L.length)] || S.home; u.guardAt = g; u.shift = [0, 0.1, 0.16, 0.24][u.stats.weight]; u.rest = Math.max(u.rest, toCut ? u.shift : 0); this.say('guard', u, { g }); }
  /** Straight after a parry, a step back or a duck: one fast cut into the opening. */
  answer(u, t, up) {
    const how = u.riposte, id = how === 'under' ? 'legs' : how === 'back' ? (u.def.cls === 'heavy' ? 'fall' : 'lunge') : u.def.cls === 'light' ? 'draw' : 'hang', sk = basicOf(u.def, id), d = this.gap(u, t); u.riposte = null; if (d > sk.range[1] + 1.4) return this.swing(u, up);
    if (d > sk.range[1] * 0.85) this.push(u, u.dir, d - sk.range[1] * 0.7, 0.12, true);
    this.say('answer', u, { how, sk }); this.use(u, { ...sk, ...(up ? { shape:'line', range:[0, 5.5], thrown:true } : {}), power:sk.power * 1.45, wind:sk.wind * 0.55, time:sk.time * 0.75, riposte:how });
  }
  /** Read the blow that is coming, once, just before it lands. */
  watch(u) {
    const A0 = u.act, early = A0 && A0.sk.move === 'strike' && (!A0.done ? A0.t < A0.sk.wind * 0.55 : A0.t > A0.sk.wind + (A0.sk.time - A0.sk.wind) * 0.55);   // a cut can still be turned into an answer at its start or its end
    if (A0 && !early || u.tech || u.wall || u.y > 0.1 || u.hop || u.stagger > 0 || u.frozen > 0 || u.root > 0) return;
    for (const v of this.foes(u)) { const a = v.act; if (!a || a.done || u.judged === a || a.sk.wind - a.t > 0.26 || v.lock !== u && a.sk.shape !== 'ring') continue; if (!this.inside(v, { ...a.sk, range:[0, a.sk.range[1] + 0.3] }, u)) continue;
      u.judged = a; const drop = () => { u.act = null; u.combo = 0; u.rest = Math.max(u.rest, 0.36); }; const [parry, back, under] = styleOf(u.def).answers, r = this.rand(), flat = a.sk.shape === 'arc' || a.sk.shape === 'line'; u.dir = Math.atan2(v.z - u.z, v.x - u.x);
      if (a.sk.shape === 'breath') { if (u.def.cls === 'light' && u.wallCool <= 0) { drop(); this.climb(u, 2); } else if (!u.def.shield) this.push(u, v.dir + u.side2 * 1.57, 1.8, 0.3, true); }
      else if (a.sk.shape === 'ring') { const out = a.sk.range[1] - this.gap(v, u) + 0.9; if (r < 0.45 && out < 2.4) { drop(); this.push(u, u.dir + Math.PI, out, 0.24, true); u.riposte = 'back'; this.say('answer', u, { how:'away' }); } }
      else if (flat && r < parry) { drop(); u.parry = 0.45; u.guardAt = a.sk.shape === 'arc' ? 'hanging' : 'middle'; u.shift = 0.1; }
      else if (flat && r < parry + back) { const out = a.sk.shape === 'arc' ? a.sk.range[1] - this.gap(v, u) + 0.75 : 1.3; if (out < 2.6) { drop(); this.push(u, u.dir + (a.sk.shape === 'arc' ? Math.PI : u.side2 * 1.57), out, 0.2, true); u.riposte = 'back'; } }
      else if (a.sk.shape === 'arc' && r < parry + back + under) { drop(); u.duck = 0.45; u.under = a; u.riposte = 'under'; }
      return; }
  }

  /** Speed is gained and lost over a moment, sooner for the light ones. */
  drift(u, dt) {
    const k = Math.min(1, dt * [0, 14, 10, 6][u.stats.weight || 2]); u.vx += ((u.wx || 0) - u.vx) * k; u.vz += ((u.wz || 0) - u.vz) * k; u.wx = u.wz = 0;
    if (this.demo) return; u.x += u.vx * dt; u.z += u.vz * dt;
    const c = Math.cos(u.dir), s = Math.sin(u.dir); u.fwd = (u.vx * c + u.vz * s) / (u.stats.speed || 2); u.lat = (u.vz * c - u.vx * s) / (u.stats.speed || 2); u.moving = Math.min(1, Math.hypot(u.fwd, u.lat) * 1.3);
  }
  /** Height above the floor: a leap inside a cut, or a hop over a blow that runs along the ground. */
  lift(u, dt) {
    const L = u.act && u.act.sk.leap, up = (p, h) => p > 0 && p < 1 ? 4 * h * p * (1 - p) : 0;
    if (L) { const p = (u.act.t - L.from) / (L.to - L.from); if (p > 0 && !u.act.up) { u.act.up = true; const t = this.foe(u); this.say('jump', u, { h:L.h }); if (t && !u.act.sk.step) this.push(u, u.dir, Math.max(0, Math.min(3, this.gap(u, t) - 0.7)), L.to - L.from); } u.y = up(p, L.h); return; }
    if (u.tech && u.def.cls === 'light' && this.high(this.foe(u) || u)) { u.y += (HIGH - u.y) * Math.min(1, dt * 12); return; }     // a technique carries them up
    if (u.hop) { u.hop.t += dt; u.y = up((u.hop.t - 0.1) / 0.5, 1.7); if (u.hop.t > 0.6) u.hop = null; return; }
    u.y = Math.max(0, u.y - dt * 9);
    if (u.def.cls === 'light' && u.hopCool <= 0 && !u.act && !u.tech && u.root <= 0 && u.frozen <= 0 && u.stagger <= 0)
      for (const v of this.foes(u)) if (v.act && !v.act.done && v.act.sk.shape === 'ring' && v.act.sk.wind - v.act.t < 0.32 && this.inside(v, v.act.sk, u)) { u.hop = { t:0 }; u.hopCool = 3; this.say('jump', u, { h:1.7, over:v }); break; }
  }

  // ── the walls, for swift knights only ──
  /** Up the nearest wall, off it into the foe, through to the other wall, and again. One cut each time. */
  climb(u, passes = 3) {
    const F = this.faces, on = this.room.long ? F[u.z > 0 || (Math.abs(u.z) < 0.1 && this.rand() < 0.5) ? 1 : 0] : F.slice().sort((a, b) => fromWall(a, u.x, u.z) - fromWall(b, u.x, u.z))[0];
    u.wall = { on, n:passes, leg:'run', t:0, over:0.24, from:[u.x, 0, u.z] }; this.wallTo(u, 'run'); u.wallCool = 3.2; u.load = null; u.slide = null;
  }
  /** The wall across the room from this one. */
  across(w) { return this.faces.slice().sort((a, b) => a.nx * w.nx + a.nz * w.nz - (b.nx * w.nx + b.nz * w.nz))[0]; }
  /** Where a body stands against a wall, level with a point. */
  against(w, x, z, r) {
    if (this.room.long) return [x, (this.room.wide / 2 - 0.3 - r) * -w.nz];
    const d = fromWall(w, x, z) - 0.3 - r, p = this.keep(x - w.nx * d, z - w.nz * d, 0.3, r); return [p.x, p.z];
  }
  wallTo(u, leg) {
    const w = u.wall, t = this.foe(u), on = w.on, tx = t ? t.x : u.x + 1.5, tz = t ? t.z : 0, top = t && this.high(t) ? HIGH + 0.5 : 1.5, b = Math.sign((u.x - tx) * on.ex + (u.z - tz) * on.ez) || -Math.sign(on.ex || 1), bx = b * on.ex, bz = b * on.ez;   // b: back the way it came
    Object.assign(w, { leg, t:0, from:[u.x, u.y, u.z] });
    const put = (wall, k, y) => { const [x, z] = this.against(wall, tx + bx * k, tz + bz * k, u.r); w.to = [x, y, z]; };
    if (leg === 'run') { put(on, 1.5, 0); w.over = Math.max(0.16, Math.min(0.5, Math.hypot(w.to[0] - u.x, w.to[2] - u.z) / 11)); }
    if (leg === 'climb') { put(on, 0.5, top); w.over = 0.26; }
    if (leg === 'cut') { const sk = strikeOf(u.def, w.n === 1 ? -1 + beatsOf(u.def).beats.length : w.n % 2); w.to = t ? [tx + bx * 0.35 - on.nx * 0.35, top - 0.35, tz + bz * 0.35 - on.nz * 0.35] : [tx + bx * 0.35, top - 0.35, 0]; w.over = 0.17; u.act = { sk:{ ...sk, wind:0.14, time:0.3, step:undefined, leap:undefined, power:sk.power * 1.25 }, t:0, done:false, last:false, cuts:cutsOf(u.def, sk), n:0 }; }
    if (leg === 'through') { w.on = this.across(on); put(w.on, -0.6, top); w.over = 0.2; }
    if (leg === 'fall') { w.to = [(this.room.long ? u.x : u.x * 0.6) + bx * 0.6, 0, u.z * 0.6 + bz * 0.6]; w.over = 0.34; }
    const d = Math.hypot(w.to[0] - u.x, w.to[2] - u.z); if (leg !== 'fall' && leg !== 'climb' && d > 0.5) this.say('rush', u, { a:Math.atan2(w.to[2] - u.z, w.to[0] - u.x), d, over:w.over, air:u.y }); if (leg === 'climb') this.say('climb', u, { on:w.on });
  }
  scale(u, dt) {
    const w = u.wall, t = this.foe(u); w.t += dt; const p = Math.min(1, w.t / w.over), q = w.leg === 'fall' ? p * p : p, at = i => w.from[i] + (w.to[i] - w.from[i]) * (i === 1 ? q : p);
    u.x = at(0); u.y = at(1) + (w.leg === 'through' || w.leg === 'cut' ? Math.sin(p * Math.PI) * 0.25 : 0); u.z = at(2); u.vx = u.vz = 0; u.moving = 1;
    if (w.leg === 'run' || w.leg === 'through') u.dir = Math.atan2(w.to[2] - w.from[2], w.to[0] - w.from[0]); else if (t && w.leg !== 'fall' && Math.hypot(t.x - u.x, t.z - u.z) > 0.2) u.dir = Math.atan2(t.z - u.z, t.x - u.x);
    if (p < 1) return;
    if (w.leg === 'run') this.wallTo(u, 'climb'); else if (w.leg === 'climb') this.wallTo(u, 'cut');
    else if (w.leg === 'cut') { if (u.act && !u.act.done) return; w.n--; this.wallTo(u, w.n > 0 && t ? 'through' : 'fall'); }
    else if (w.leg === 'through') this.wallTo(u, 'cut'); else { u.wall = null; u.y = 0; u.rest = 0.25; }
  }

  step(dt) {
    dt = Math.min(dt, 0.05); this.time += dt;
    if (!this.demo && !this.over && this.time > (this.pairAt || 0)) { this.pairAt = this.time + 0.25; this.pair(); }
    this.settle(dt); if (this.M) { for (const u of this.units) if (u.alive && isBeast(this, u)) tend(this, u, dt); else if (u.alive && u.def.cls && !this.demo) flee(this, u); }
    for (const w of this.waves) {                                        // blows that found nobody, still travelling
      const d = w.speed * dt; w.x += Math.cos(w.dir) * d; w.z += Math.sin(w.dir) * d; w.gone += d;
      const v = this.units.find(o => o.alive && o.side !== w.by.side && o !== w.skip && Math.hypot(o.x - w.x, o.z - w.z) < o.r + 0.6);
      if (v) { this.say('stray', v, { by:w.by, meant:w.skip }); this.blow(w.by, v, w.power, w.els, w.sk, true); w.gone = 99; }
    }
    for (const q of this.drops) if ((q.t -= dt) <= 0) { this.say('drop', q.by, { q }); this.mark(q.el, q.x, q.z, q.r * 0.9, { by:q.by }); for (const v of this.foes(q.by)) if (v.y < 1 && Math.hypot(v.x - q.x, v.z - q.z) < q.r + v.r * 0.6) this.blow(q.by, v, q.power, [q.el], q.sk, 'rain'); }
    this.drops = this.drops.filter(q => q.t > 0);
    for (const m of this.marks) { m.t += dt; if (m.hot > 0) { m.hot -= dt; const K = MARKS[m.kind] || this.M.marks[m.kind]; if (m.by && !this.demo) for (const v of this.foes(m.by)) if (v.y < 0.4 && !v.def.high && Math.hypot(v.x - m.x, v.z - m.z) < m.size * 0.8) { if (K.slow) v.slow = Math.max(v.slow, 0.15); if (K.dps && !(v.scald > this.time)) { v.scald = this.time + 0.5; this.wound(m.by, v, K.dps * 0.5 * (1 - (v.stats.armour || 0)), m.kind); } } } }
    this.marks = this.marks.filter(m => m.t < m.life);
    this.waves = this.waves.filter(w => w.gone < w.reach && this.walls.every(q => fromWall(q, w.x, w.z) > 0));
    for (const u of this.units) {
      if (u.stop > 0) { u.stop -= dt; continue; }                        // held on the frame of contact
      if (u.slide) { const k = 2 * Math.max(0, u.slide.t - dt / 2) / u.slide.over; u.x += u.slide.x * k * dt; u.z += u.slide.z * k * dt; u.slide.t -= dt; if (u.slide.t <= 0) u.slide = null; }
      if (!u.alive) { u.y = Math.max(0, u.y - dt * 6); u.moving = 0; continue; }
      if (u.wall) { if (u.frozen > 0 || u.root > 0 && u.wall.leg === 'run') u.wall = null; else this.scale(u, dt); } else { this.lift(u, dt); this.drift(u, dt); }
      for (const k of ['wallCool','hopCool','duck','brace','back','shift','opened','parry','skillWait','throat','slow','frozen','stagger','root','stain','off','haste','guard','surge','techCool','rest','rush']) u[k] = Math.max(0, u[k] - dt);
      for (const k in u.cool) u.cool[k] -= dt * (this.demo ? 9 : 1);
      if (u.burn > 0) { u.burn -= dt; if (!this.demo) { if (!u.burnBy) smoulder(u, dt); else u.life -= 4 * dt; if (u.life <= 0) this.wound(u.burnBy, u, 0.01, 'fire'); } if (!u.alive) continue; }
      u.cold = Math.max(0, u.cold - dt * 0.25);
      if (u.def.cls) {
        u.aura = Math.min(100, u.aura + dt * (this.demo ? 40 : 1.9));
        if (this.demo) u.life = Math.min(u.max, u.life + u.max * 0.05 * dt);
        if (u.passive.aura4) for (const v of this.units) if (v.alive && v.side === u.side && Math.hypot(v.x - u.x, v.z - u.z) < 4) v.life = Math.min(v.max, v.life + v.max * u.passive.aura4 * dt);
      }
      if (u.frozen > 0 || u.stagger > 0) { u.load = null; continue; }
      const pace = (u.haste > 0 ? u.hasteX : 1) * (u.slow > 0 ? 0.72 : 1) * (u.phase ? 1 + u.phase * 0.12 : 1) * (1 - Math.min(0.5, u.cold * 0.1));
      if (u.breath) this.breathe(u, dt);
      if (u.act) {
        const a = u.act; a.t += dt * pace * (isBeast(this, u) ? strikePace(u) : 1);
        if (!a.done && a.t >= a.sk.wind) { a.done = true; const ok = this.land(u, a.sk); a.hit = ok; if (!u.act) continue; if (u.tech && u.tech.T.strict && !ok) { this.stopTechnique(u, 'miss'); continue; } }
        while (u.act === a && a.done && a.n < a.cuts.length && a.t >= a.sk.wind + a.n * 0.14) this.say('cut', u, { cut:a.cuts[a.n++], sk:a.sk, hit:a.hit });
        if (u.act === a && a.t >= a.sk.time) { u.act = null; if (u.tech) u.tech.rest = u.tech.T.rests[u.tech.i] || 0; else u.rest = u.def.cls ? (a.sk.last ? u.stats.swing * 0.5 : feelOf(u.def).gap) : 0.55 + this.rand() * 0.5; if (isBeast(this, u)) u.rest = restAfter(this, u, u.rest); }
        continue;
      }
      if (u.wall) continue;
      if (u.def.cls && !this.demo) { u.since += dt; this.watch(u); }
      if (u.tech) { u.tech.rest -= dt; if (u.tech.rest <= 0) this.nextStep(u); continue; }
      if (this.demo) { if (u.queue.length && u.rest <= 0) this.use(u, u.queue.shift()); continue; }
      u.want = null;
      if (u.rest <= 0) this.think(u); else u.want = this.foe(u);
      if (u.want && !u.act && u.root <= 0) {
        const t = u.want, [inner, outer] = u.hold, d = this.gap(u, t), a = Math.atan2(t.z - u.z, t.x - u.x), sp = (u.stats.speed || 2) * pace * (this.M ? walkPace(this, u, d) : 1), [far, over, wait] = u.stats.burst;
        u.dir += Math.atan2(Math.sin(a - u.dir), Math.cos(a - u.dir)) * Math.min(1, dt * 9);
        const go = this.steer(u, t, d, a, sp); if (go) { u.wx = go.x; u.wz = go.z; continue; }
        let f = 0, s = 0;                                                // forward and sideways, seen from the fighter
        if (u.load) { u.load.t -= dt; if (u.load.t <= 0) { u.load = null; if (d > outer) this.push(u, a, Math.min(far, d - (inner + outer) / 2), over, true); } }
        else if (u.slide || u.y > 0.1) ;
        else if (d > outer + 0.9 && u.rush <= 0 && Math.cos(a - u.dir) > 0.8) { u.rush = wait * (0.8 + this.rand() * 0.4); u.load = { t:[0, 0.13, 0.1, 0.26][u.stats.weight || 2] }; }
        else if (d < inner && !this.high(t) && !this.high(u) && u.back <= 0) { u.back = u.def.cls ? wait * 0.8 : wait * 1.3; this.push(u, a + Math.PI + u.side2 * 0.45, Math.min(far, (inner + outer) / 2 - d), over * 1.2, true); }
        else if (d > outer) f = 1;
        else if (d < inner && !this.high(t)) f = this.high(u) ? -0.3 : -0.55;
        else {                                                         // in range and waiting: never still. Small steps in, out and round, and the guard changes
          if (this.time > u.turnAt) { const w = u.stats.weight || 2; u.turnAt = this.time + [0, 0.3, 0.45, 0.62][w] * (0.8 + this.rand() * 0.7); if (Math.abs(u.z) > 1.8) u.side2 = Math.sign(u.z * Math.cos(a)) * -1 || 1; else if (this.rand() < 0.4) u.side2 *= -1; const q = this.rand(); u.pace2 = q < 0.3 ? [0.75, 0.25] : q < 0.55 ? [-0.6, 0.3] : [0.05, 0.75]; if (u.def.cls && u.shift <= 0 && this.rand() < 0.5) this.changeGuard(u); }
          const q = u.pace2 || [0, 0.6]; f = q[0] * (d < inner + 0.3 && q[0] > 0 ? 0 : 1); s = q[1] * u.side2; }
        if (u.hunt && !u.hunt.go && d > inner) s += u.hunt.side * Math.sin(this.M.cull.flank * Math.PI / 180);     // the pack comes from two sides
        let wx = (Math.cos(a) * f - Math.sin(a) * s) * sp, wz = (Math.sin(a) * f + Math.cos(a) * s) * sp;
        const g = u.duel; if (g && !u.slide) { const k = Math.min(1, u.stats.speed / 2); wx += clamp((g.ax - g.x) * 0.7, 1.5) * k; wz += clamp((g.az - g.z) * 0.7, 1) * k; }
        u.wx = wx; u.wz = wz;
      }
    }
    const L = this.units.filter(u => u.alive);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, over = this.high(a) !== this.high(b) || a.wall || b.wall ? 0 : a.r + b.r + (a.slide || b.slide || a.y > 0.3 || b.y > 0.3 ? 0.1 : 0.45) - d;
      if (over > 0 && !this.demo) { const k = Math.min(over, dt * 4) / d / 2; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
    }
    for (const u of L) Object.assign(u, this.keep(u.x, u.z, 0.3, u.r, 1));
    if (this.room.traps && !this.demo) springs(this, dt);
    if (!this.over && !this.demo) for (const side of ['knights', 'monsters']) if (!L.some(u => u.side === side)) {
      this.over = side === 'knights' ? 'monsters' : 'knights'; this.overAt = this.time; this.say('over', L[0] || this.units[0], { won:this.over }); }
  }
}

export function battle({ version, ...o } = {}) {
  if (version === undefined) return new Battle(o);
  if (o.metrics) throw new Error('Give a fight a version or metrics, not both: the version decides which rules it has.');
  return versionOf(version).start(o, setup => new Battle(setup));
}
