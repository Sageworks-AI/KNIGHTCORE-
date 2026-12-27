/* The Nightcore codex: pages that take the numbers of a blow and work out what happens.
 *
 *   const r = resolve(attacker, defender, { gap: 1.8 });   // r.outcome, r.harm, r.push, and r.lines: every page that spoke
 *   const c = choose(attacker, defender, { gap: 1.8 });    // the best answer the defender's body and aura allow
 *   const b = bout(a, b, { seed: 1, blows: 6 });           // two knights trade blows, and each result sets the feet for the next
 *   attach(battle);                                        // knights in this fight answer by the codex. Without it nothing changes. Version v3 (versions.js) does this
 *
 * A fighter: knight('sigrid', { aura, mastery, radiance:'none'|'burst'|'held', cut, level, answer, guard })
 *        or: monster('ashmaw'). Metres, seconds, degrees, aura 0 to 100.
 * A battle with the codex keeps these on a knight: feet, feetAt, fold, lately, radiating and radCool. fight.forget(u) puts them all down, and so does walking in from another room.
 * Numbers come from roster.js. The ones made up here are in TUNE, so they can be changed in one place.
 */
import * as A from './aura.js';
import { isBeast, strikePace } from './beasts.js';
import { affinity as elementAffinity } from './elements.js';
import * as R from './roster.js';

const PACE = 0.33;                                       // how hard every blow lands, as in roster.js
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), rad = d => d * Math.PI / 180, r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;

const TUNE = {
  speedFromAura:0.25, speedFromRadiance:0.2,              // how much of its speed a blade can owe to aura
  forceFromRadiance:0.35, guardFromRadiance:0.5, throughFromRadiance:0.4, parryFromRadiance:0.5, moveFromRadiance:0.3,
  burst:25, burstNeeds:50,                                // one burst spends one shell
  heldNeeds:75, heldMastery:0.85, heldDrain:12, heldShare:0.7, heldEmpty:1,
  parryNeeds:0.16, parryHeavy:0.12, misread:0.35, again:2.5, tired:0.25, foldFull:140, wardOff:0.6,
  carry:0.06, hold:0.5, longBack:1.1, halfStep:0.35, bash:0.5, bashReturn:0.25
};
/** The six laws. Each hands its result to the next, and the last foot to land begins the first law again. */
const LAWS = [
  { id:'stance',  name:'Law of Stance',  on:'The feet',        gives:'How strong the sword is from here',      to:['blade', 'motion', 'recoil'] },
  { id:'motion',  name:'Law of Motion',  on:'The body moving', gives:'Speed carried into a blow, or out of one', to:['blade', 'meeting'] },
  { id:'blade',   name:'Law of the Blade', on:'The sword moving', gives:'Path, speed and steel force',          to:['aura'] },
  { id:'aura',    name:'Law of Aura',    on:'What is added last', gives:'Every number above, multiplied',      to:['meeting', 'recoil'] },
  { id:'meeting', name:'Law of Meeting', on:'Two bodies at one point', gives:'What stops, and what goes on',    to:['recoil'] },
  { id:'recoil',  name:'Law of Recoil',  on:'What the blow gives back', gives:'Where the feet land',            to:['stance'] }
];
/** Levels of attack. x: force. arc: share of the cut's own angle. rise: how high the aura has climbed, in degrees. */
const LEVELS = [
  { id:'plain', name:'Plain cut',    x:1,   arc:1,    rise:0,  burst:false, says:'Steel, with aura lying on it.' },
  { id:'heavy', name:'Heavy blow',   x:1.6, arc:1.1,  rise:30, burst:true,  says:'The last blow of a chain.' },
  { id:'skill', name:'Skill',        x:2,   arc:1.15, rise:45, burst:true,  says:'One of the knight’s own skills.' },
  { id:'final', name:'Final attack', x:3,   arc:1.25, rise:90, burst:true,  says:'The third strike of a technique.' },
  { id:'kill',  name:'Killing blow', x:4,   arc:1.25, rise:90, burst:true,  says:'Cannot be blocked or parried.' }
];
const levelOf = id => LEVELS.find(l => l.id === id);
// by build: heavy, middle, light. joint, turn: degrees a second. notice, window, dodge times in seconds. dodge distance in metres.
// wide: metres between the feet. settle: degrees a second that the feet can be brought round. lunge: the longest step forward
const BUILD = {
  heavy: { joint:120, notice:0.30, window:0.10, far:1.4, quick:0.34, wide:0.85, settle:150, lunge:0.9 }, middle: { joint:300, notice:0.22, window:0.13, far:2.3, quick:0.20, wide:0.7, settle:260, lunge:1.1 }, light: { joint:420, notice:0.15, window:0.12, far:3.4, quick:0.13, wide:0.55, settle:420, lunge:1.4 }
};
const GUARD = { shield:{ slice:120, through:0.25, fold:25 }, great:{ slice:70, through:0.4, fold:40 }, twin:{ slice:50, through:0.55, fold:60 }, swift:null };
/** Where each guard faces on the clock in front of the body: 90 is straight above, 0 is the sword side, -90 the floor. */
const FACES = { high:90, side:45, middle:20, low:-50, tail:-30, hanging:70, close:-10, press:-60 };
const QUICK = { lightning:1.3, wind:1.25, fire:1.1, water:1.05, void:1, nature:0.95, ice:0.9, earth:0.75 };
const DEBUFF = { fire:['Burn', 3], ice:['Chill', 3], lightning:['Static', 2], earth:['Weight', 2], water:['Drench', 4], void:['Drain', 2.5], nature:['Root', 1], wind:['Knocked aside', 0.3] };
// monsters, who can meet whom: force, beat, and the weight they are pushed by
/** Somebody by name or by entry. An entry out of a pack (packs.js) has its data with it. */
const whoIs = who => typeof who === 'string' ? R.byId[who] : who, clashOf = d => d.kit ? d.kit.clash : BEASTS[d.id];
const BEASTS = { ashmaw:[128, 0.61, 6, 'arc'], cairn:[58, 0.78, 3, 'arc'], silt:[41, 0.56, 3, 'arc'], coil:[27, 0.55, 2, 'arc'], loom:[24, 0.58, 2, 'arc'], watcher:[23, 0.67, 2, 'line'], leech:[18, 0.47, 2, 'arc'], squall:[8.5, 0.43, 1, 'line'] };

/** who: an id of the roster, or an entry of the roster or a pack. */
function knight(who, o = {}) {
  const d = whoIs(who), { id } = d, style = R.styleOf(d), s = R.statsOf(d), a = A.fighter(d.kit ? d.kit.aura : id, { aura:o.aura ?? 60, ...(o.mastery === undefined ? {} : { mastery:o.mastery }) });
  const f = { id, def:d, name:d.name, cls:d.cls, stats:s, a, radiance:'none', cut:style.basics[0], level:'plain', answer:'block', guard:style.home, fold:0, life:s.life, turned:0, still:true, ...o };
  f.aura = a.aura; f.mastery = a.mastery; f.feet = o.feet || idealFeet(cutOf(f)); f.run = o.run || 0; return f;
}
function monster(who, o = {}) {
  const d = whoIs(who), { id } = d, [force, beat, weight, shape] = clashOf(d), arc = d.attacks.find(k => k.shape === 'arc') || d.attacks[0];
  return { id, name:d.name, beast:true, stats:{ ...d, weight }, force, beat, reach:arc.range[1], power:arc.power * PACE, essence:d.els[0], level:'plain', radiance:'none', roll:d.boss ? 60 : 24, line:shape === 'line', life:d.life, turned:0, ...o };
}

// ── the feet ──
// feet: { lead:'left'|'right', deg }. deg is the line from the back foot to the front one: 0 points at the foe, 90 is square to them.
/** Which side a cut starts from: 1 the right, -1 the left, 0 straight down or straight in. */
const startOf = c => { const x = c.thrust ? 0 : Math.sign(c.from) * Math.cos(rad(c.roll)); return Math.abs(x) < 0.2 ? 0 : Math.sign(x); };
/** The stance a cut is strongest from: the back foot on the side it starts, turned more the flatter the cut is. */
function idealFeet(c) { return { lead:startOf(c) < 0 ? 'right' : 'left', deg:c.thrust ? 10 : Math.round(10 + 45 * Math.abs(Math.cos(rad(c.roll)))) }; }
/** Strength of the sword from these feet: 1.1 at best, 0.65 at worst. */
function strengthOf(feet, c) { const want = idealFeet(c), right = startOf(c) === 0 || feet.lead === want.lead, off = Math.abs(feet.deg - want.deg); return { x:0.6 + 0.5 * Math.cos(rad(off)) * (right ? 1 : 0.6), right, off, want }; }
/** Bring the feet round for the next cut, as far as the time allows. Changing the front foot takes as long as a quarter turn. */
function settle(f, c, time) { const want = idealFeet(c); let can = (BUILD[f.cls] || BUILD.middle).settle * time, { lead, deg } = f.feet; if (lead !== want.lead && startOf(c) !== 0) { if (can < 90) return { lead, deg }; can -= 90; lead = want.lead; } return { lead, deg:deg + clamp(want.deg - deg, -can, can) }; }
/** What the feet do when a push of so many metres comes in. from: 0 straight on, 90 from the side. thrown: degrees the sword is thrown back. side: where to. */
function recoil(f, push, { from = 0, thrown = 0, side = 0 } = {}) {
  if (f.beast) return { kind:push > 1.1 ? 'stumble' : push > 0.35 ? 'long' : push > 0.05 ? 'half' : 'rooted', moved:push, open:push > 1.1 ? 0.5 : 0, thrown, feet:null, hold:0 };
  const B = BUILD[f.cls], hold = TUNE.hold * (0.25 + B.wide * Math.abs(Math.cos(rad(f.feet.deg - from)))), moved = Math.max(0, push - hold), rear = f.feet.lead === 'left' ? 1 : -1, crossed = side !== 0 && side !== rear;
  let { lead, deg } = f.feet; const turn = thrown * 0.5 * (side === 0 ? 0.3 : 1) * (crossed ? 1 : -0.3); deg += turn; if (deg > 90) { deg = 180 - deg; lead = lead === 'left' ? 'right' : 'left'; } deg = clamp(deg, 0, 90);
  const kind = moved <= 0 ? 'rooted' : moved <= TUNE.halfStep ? 'half' : moved <= TUNE.longBack && !crossed ? 'long' : 'stumble';
  return { kind, moved, hold, crossed, thrown, open:kind === 'stumble' ? clamp(0.35 + 0.3 * moved, 0, 0.9) : 0, feet:kind === 'rooted' ? f.feet : { lead, deg } };
}
const STEPS = {
  rooted:{ name:'Rooted', says:'The feet hold and nothing moves.' }, half:{ name:'Half step', says:'One foot gives, and the stance survives.' },
  long:{ name:'Long back', says:'The back foot goes under the sword, and the knight is in stance again as it lands.' },
  stumble:{ name:'Stumble', says:'The feet cross or run out of floor, and the body is open until they catch up.' },
  lock:{ name:'Lock forward', says:'The front foot follows the sword in, and the other is held where they stand.' }
};
/** The shield goes where the blow came from. gave: force the shield has just caught, part of which goes back out. */
function bash(f, foe, gave = 0) { const a = radianceOf(f), st = strengthOf(f.feet, { thrust:true, from:0, roll:0 }), force = (TUNE.bash * 16 * f.stats.power * f.stats.weight * st.x * (1 + TUNE.carry * f.run) + TUNE.bashReturn * gave) * (1 + TUNE.forceFromRadiance * a.k), push = 1.2 * force / (24 * foe.stats.weight); return { force, push, step:recoil(foe, push), harm:force / f.stats.weight * PACE * 0.4 }; }

// ── radiance: the aura round the body, let out on purpose ──
/** How strongly this fighter's radiance works right now, 0 to 1, and what it costs. Waste is taken off, and it costs more too. */
function radianceOf(f, wanted = f.radiance) {
  if (f.beast || !wanted || wanted === 'none') return { mode:'none', k:0, cost:0 };
  if (wanted === 'held') return f.mastery >= TUNE.heldMastery && (f.radiating || f.aura >= TUNE.heldNeeds) && f.aura > 0 ? { mode:'held', k:TUNE.heldShare * (1 - f.a.waste), cost:0, drain:TUNE.heldDrain * (1 + f.a.waste) } : { mode:'none', k:0, cost:0, why:f.mastery < TUNE.heldMastery ? 'mastery' : 'aura' };
  return f.aura >= TUNE.burstNeeds ? { mode:'burst', k:1 - f.a.waste, cost:TUNE.burst * (1 + f.a.waste) } : { mode:'none', k:0, cost:0, why:'aura' };
}
/** A rush with radiance behind it. */
function motion(f, far = f.stats.burst[0], over = f.stats.burst[1], mode) { const r = radianceOf(f, mode), g = 1 + TUNE.moveFromRadiance * r.k; return { far:far * g, over:over / (1 + TUNE.speedFromRadiance * r.k), speed:far * g / (over / (1 + TUNE.speedFromRadiance * r.k)), cost:r.cost, gain:g }; }
/** Seconds of held radiance left in this aura. */
const heldFor = f => { const r = radianceOf(f, 'held'); return r.mode === 'held' ? f.aura / r.drain : 0; };

// ── one blow in numbers ──
function cutOf(f) { return f.cutData || (R.BASICS[f.cut] || {}).cut || { roll:24, from:95, to:-95 }; }
function blowOf(f, { step = 0.5, chance = 0.5, burstAlways = false } = {}) {
  const L = levelOf(f.level), rad_ = L.burst || burstAlways || f.radiance === 'held' ? radianceOf(f) : radianceOf(f, 'none');
  if (f.beast) { const x = L.x * (1 + 0.8 * L.rise / 90), curve = step < 0.5 ? 0.6 + 0.8 * step : 1.4 - 0.8 * step, chaos = f.chaos ? 0.8 + 0.5 * chance : 1, deg = f.line ? 0 : 200, tip = f.line ? f.reach / f.beat : rad(deg) * f.reach / f.beat;
    return { L, rad:rad_, gain:1, deg, beat:f.beat, gear:f.gear ?? 0.5, omega:deg / f.beat, tip, reach:f.reach, rise:L.rise, force:f.force * x * curve * chaos, unit:f.power * x * curve * chaos, curve, chaos, edge:1, held:0 }; }
  const s = f.stats, c = cutOf(f), B = R.BASICS[f.cut] || {}, held = f.aura / 100 * (1 - f.a.waste), quick = QUICK[f.a.essence];
  const gain = 1 + TUNE.speedFromAura * held * quick + TUNE.speedFromRadiance * rad_.k, whole = (f.time || s.swing * (B.t || 1)) / gain, gear = f.gear !== undefined ? f.gear / gain : whole * 0.42, beat = whole * 0.58;
  const deg = c.thrust ? 0 : Math.min(420, Math.abs(c.to - c.from) * L.arc), reach = (f.reach || s.reach) + (B.far || 0), tip = c.thrust ? reach / beat : rad(deg) * reach / beat, rise = f.rise ?? L.rise;
  const curve = A.follow(f.a, c, step).force, chaos = f.a.nature === 'chaos' ? 0.8 + 0.5 * chance : 1, edge = f.turned <= 10 ? 1 : clamp(1 - (f.turned - 10) / 70, 0.05, 1);
  const st = strengthOf(f.feet, c), carry = 1 + TUNE.carry * clamp(f.run, -5, 6), power = 16 * s.power;
  const steel = (f.x || L.x * (B.x || 1)) * st.x * carry * curve * edge, aura = A.forceOf(rise, f.a.waste) * gain * (1 + TUNE.forceFromRadiance * rad_.k) * chaos, x = steel * aura;
  return { L, rad:rad_, gain, held, deg, beat, gear, omega:deg / beat, tip, reach, rise, thrust:!!c.thrust, curve, chaos, edge, st, carry, steel:power * s.weight * steel, aura, force:power * s.weight * x, unit:power * PACE * x };
}
/** From which side a blow comes, on the defender's clock. Null for a thrust: it comes straight in. */
function sideOf(f) { if (f.beast) return f.line ? null : 180 - f.roll; const c = cutOf(f); if (c.thrust) return null; const s = Math.sign(c.from), a = Math.atan2(Math.sin(rad(c.roll)) * s, -Math.cos(rad(c.roll)) * s) * 180 / Math.PI; return a; }
const between = (a, b) => Math.abs(((a - b) % 360 + 540) % 360 - 180);
const essenceOf = f => f.beast ? f.essence : f.a.essence, natureOf = f => f.beast ? null : f.a.nature;
function affinity(a, d) { let x = elementAffinity(essenceOf(a), essenceOf(d)); const n = natureOf(a); if (n === 'divine' && (essenceOf(d) === 'void' || natureOf(d) === 'chaos')) x *= 1.2; return x; }
const kindOfGuard = f => f.stats.shield || f.def.shield ? 'shield' : f.cls === 'heavy' ? 'great' : f.cls === 'middle' ? 'twin' : 'swift';

// ── what can come of it ──
const OUTCOMES = {
  short:   { name:'Out of reach', says:'The arc ends before the body.' },
  away:    { name:'Dodged',       says:'The body has left the slice before the edge arrives.' },
  caught:  { name:'Blocked',      says:'The guard is in the way, and only part comes through.' },
  folded:  { name:'Guard broken', says:'The elbows pass 90° and the guard opens.' },
  parried: { name:'Parried',      says:'The blade meets the blow in time and turns it.' },
  cancel:  { name:'Cancelled',    says:'Two equal blows end each other.' },
  glance:  { name:'Glanced',      says:'Both blows go on at half strength.' },
  broke:   { name:'Broken',       says:'The stronger blow ends the weaker one and goes on with what is left.' },
  overrun: { name:'Overrun',      says:'The weaker blow ends and its owner staggers.' },
  clean:   { name:'Clean hit',    says:'Nothing stood in the way.' }
};

/** Work a blow through the pages, in order. s: { gap: metres between skins, seen: seconds the blow could be seen, step, chance } */
function resolve(att, def, s = {}) {
  const gap = s.gap ?? 1.5, lines = [], say = (page, text, value) => lines.push({ page, text, value }), b = blowOf(att, s), Bd = BUILD[def.cls] || BUILD.middle, dr = radianceOf(def), usesRad = def.answer !== 'take' || s.ward;
  const out = { harm:0, back:0, push:0, pushAttacker:0, open:0, openAttacker:0, fold:def.fold || 0, costA:b.rad.cost, costD:0, debuff:null, lines, blow:b, answer:def.answer };
  if (!att.beast) { say('feet', `${att.feet.lead} foot leads, ${Math.round(att.feet.deg)}°. This cut wants ${b.st.right ? '' : `the ${b.st.want.lead} foot and `}${b.st.want.deg}°`, `× ${r2(b.st.x)} strength`); if (att.run) say('run', `${r1(att.run)} m a second ${att.run > 0 ? 'into' : 'out of'} the blow`, `× ${r2(b.carry)}`);
    say('speed', `1 + ${TUNE.speedFromAura} × ${r2(b.held)} held aura × ${QUICK[att.a.essence]} for ${A.ESSENCES[att.a.essence].name.toLowerCase()}${b.rad.k ? ` + ${TUNE.speedFromRadiance} × ${r2(b.rad.k)} radiance` : ''}`, `${r2(b.gain)} times as fast`);
    say('path', b.thrust ? `${r1(b.reach)} m in ${r2(b.beat)} s, straight` : `${Math.round(b.deg)}° in ${r2(b.beat)} s, at ${r1(b.reach)} m`, `tip at ${r1(b.tip)} m a second`); }
  else say('path', `${r1(b.reach)} m reach, ${r2(b.beat)} s`, `edge at ${r1(b.tip)} m a second`);
  if (b.rad.mode !== 'none') say(b.rad.mode === 'held' ? 'held' : 'burst', b.rad.mode === 'held' ? `drains ${r1(b.rad.drain)} aura a second` : `spends ${Math.round(b.rad.cost)} aura, one shell`, `works at ${Math.round(b.rad.k * 100)}%`);
  if (att.beast) say('steel', `${r1(att.force)} × ${r2(b.force / att.force)} for this level and moment`, `${Math.round(b.force)} force`);
  else { say('steel', `${r1(16 * att.stats.power)} power × ${att.stats.weight} weight × ${r2(b.steel / (16 * att.stats.power * att.stats.weight))} for level, stance, run and edge`, `${Math.round(b.steel)} force`); say('rise', `${Math.round(b.rise)}° risen, ${Math.round(att.a.waste * 100)}% wasted, with speed and radiance`, `× ${r2(b.aura)}, so ${Math.round(b.force)} force`); }
  const el = affinity(att, def); if (el !== 1) say('element', `${A.ESSENCES[essenceOf(att)].name} into ${A.ESSENCES[essenceOf(def)].name.toLowerCase()}`, `× ${r2(el)}`);
  const force = b.force * el, armour = clamp((def.stats.armour || 0) + (def.stats.glance || 0) * (def.answer === 'take' ? 0 : 1)), full = b.unit * el * (1 - armour);
  const end = (id, through) => { out.outcome = id; out.harm = full * through; out.name = OUTCOMES[id].name; };
  if (gap > b.reach) { say('reach', `${r1(gap)} m away, ${r1(b.reach)} m of reach`, 'falls short'); end('short', 0); return finish(); }
  say('reach', `${r1(gap)} m away, ${r1(b.reach)} m of reach`, 'in reach');
  const seen = s.seen ?? b.gear + b.beat / 2, time = seen - Bd.notice, killing = att.level === 'kill', from = sideOf(att), off = from === null ? 25 : between(from, FACES[def.guard] ?? 45), turn = Bd.joint * Math.max(0, time) * (1 + TUNE.speedFromRadiance * dr.k), left = Math.max(0, off - turn);
  let how = def.answer; if (def.beast && how !== 'meet') how = 'take';
  if (how !== 'take') say('notice', `${r2(seen)} s to see it, less ${r2(Bd.notice)} s to notice`, time > 0 ? `${r2(time)} s to act` : how === 'block' ? 'only a guard already there will do' : 'too late');
  const spend = () => { if (dr.mode === 'none') return; out.costD = dr.cost; say(dr.mode === 'held' ? 'held' : 'burst', dr.mode === 'held' ? `drains ${r1(dr.drain)} aura a second` : `spends ${Math.round(dr.cost)} aura, one shell`, `works at ${Math.round(dr.k * 100)}%`); };
  if (how === 'take' || time <= 0 && how !== 'block' || killing && (how === 'block' || how === 'parry')) { if (killing && how !== 'take') say('kill', 'a killing blow', 'no guard holds it'); end('clean', 1); if (s.ward) spend(); }
  else if (how === 'dodge') { spend(); const straight = from === null, need = straight ? 1.3 : b.reach - gap + 0.4, worn = (s.lately || []).filter(x => x === 'dodge').length, far = Bd.far * (1 - TUNE.tired * worn) * (1 + TUNE.moveFromRadiance * dr.k), fit = def.beast ? 1 : 1.12 - 0.24 * Math.abs(Math.cos(rad(def.feet.deg - (straight ? 90 : 0)))), t = fit * Bd.quick * need / (Bd.far * 0.55) / (1 + TUNE.speedFromRadiance * dr.k), ok = need <= far && t <= time;
    say('dodge', `${r1(need)} m to go, ${r1(far)} m possible${worn ? ` after ${worn} already` : ''}, ${r2(t)} s needed`, ok ? 'clear' : 'caught inside'); end(ok ? 'away' : 'clean', ok ? 0 : 1); }
  else if (how === 'block') { spend(); const K = GUARD[kindOfGuard(def)];
    if (!K) { say('guard', 'a swift blade', 'cannot hold a block'); end('clean', 1); }
    else { say('guard', `blow from ${Math.round(off)}° off the guard, arms turn ${Math.round(turn)}° in time`, left <= K.slice / 2 ? `inside the ${K.slice}° slice` : `${Math.round(left)}° off, outside the slice`);
      if (left > K.slice / 2) end('clean', 1);
      else { const fold = K.fold * clamp(force / TUNE.foldFull, 0.15, 1.6) * (essenceOf(att) === 'earth' ? 1.2 : 1) * (1 - TUNE.guardFromRadiance * dr.k); out.fold += fold; let thr = K.through * (1 - TUNE.throughFromRadiance * dr.k); if (essenceOf(att) === 'water') thr += (1 - thr) * 0.3;
        say('fold', `${Math.round(def.fold || 0)}° + ${Math.round(fold)}° of fold`, out.fold >= 90 ? 'past 90°, it breaks' : `${Math.round(out.fold)}° of 90°`); if (out.fold >= 90) { end('folded', 0.7); out.open = 0.8; out.fold = 0; } else { end('caught', thr); out.openAttacker = 0.25; } } } }
  else if (how === 'parry') { spend(); const pass = b.omega ? 30 / b.omega : 0.3 / b.tip, win = Bd.window * (1 + TUNE.parryFromRadiance * dr.k) + pass, ready = left <= 15, mineF = 16 * (def.stats.power || 1) * (def.stats.weight || 1), needs = TUNE.parryNeeds * (1 + TUNE.parryHeavy * clamp(force / mineF - 1.5, 0, 12)), ok = ready && win >= needs;
    say('parry', `${r2(win)} s of meeting, ${r2(needs)} s needed${ready ? '' : `, blade ${Math.round(left)}° away`}`, ok ? 'met' : ready ? 'too quick to meet' : 'too late'); end(ok ? 'parried' : 'clean', ok ? 0.12 : 1); if (ok) { out.openAttacker = 1.1; out.gainD = 9; } }
  else if (how === 'meet') {
    const m = blowOf(def, { ...s, burstAlways:true }), mf = m.force * affinity(def, att); out.costD = m.rad.cost; if (m.rad.mode !== 'none') say(m.rad.mode, m.rad.mode === 'held' ? `drains ${r1(m.rad.drain)} aura a second` : `spends ${Math.round(m.rad.cost)} aura, one shell`, `works at ${Math.round(m.rad.k * 100)}%`);
    const need = def.beast ? 0 : m.gear * 0.55 + m.beat * 0.5; if (need > time) { say('clash', `${r2(need)} s to answer, ${r2(time)} s to act`, 'too slow to meet it'); end('clean', 1); }
    else { const ratio = Math.max(force, mf) / Math.min(force, mf), mine = mf > force, match = Math.min(b.beat, m.beat) / Math.max(b.beat, m.beat) >= 0.6, can = def.beast || def.aura >= 50, back = m.unit * affinity(def, att) * (1 - (att.stats.armour || 0));
      say('clash', `${Math.round(force)} against ${Math.round(mf)}, beats ${r2(b.beat)} s and ${r2(m.beat)} s`, `${r2(ratio)} to 1${match ? ', same beat' : ', different beat'}`);
      if (ratio <= 1.25) { if (match && can) { end('cancel', 0); } else { end('glance', 0.5); out.back = back * 0.5; } }
      else { const over = ratio > 2, keep = over ? 0.75 : 1 - 1 / ratio; end(over ? 'overrun' : 'broke', mine ? 0 : keep); if (mine) { out.back = back * keep; out.won = 'defender'; if (over) out.openAttacker = 0.8; } else { out.won = 'attacker'; if (over) out.open = 0.8; }
        const push = Math.min(4.5, 1.5 * (ratio - 1) / (mine ? att : def).stats.weight * (natureOf(mine ? def : att) === 'ki' ? 1.25 : 1)); if (mine) out.pushAttacker = push; else out.push = push; }
      if (out.outcome === 'cancel') out.push = out.pushAttacker = 0.5; } }
  return finish();
  function finish() {
    const landed = out.harm > 0 && !['parried', 'cancel'].includes(out.outcome);
    const cut = att.beast ? null : cutOf(att), side = cut ? startOf(cut) : 0, soft = natureOf(att) === 'ki' ? 1.25 : natureOf(att) === 'ether' ? 0.75 : 1;
    if (landed && !out.push && out.won !== 'defender') { let p = 0.4 * force / (40 * def.stats.weight) * (out.outcome === 'caught' || out.outcome === 'folded' ? 1.4 : out.harm / (full || 1)) * soft; if (essenceOf(def) === 'wind') p *= 0.5; if (essenceOf(def) === 'earth' && def.still) p = 0; out.push = Math.min(4.5, p); }
    if (out.outcome === 'caught' || out.outcome === 'parried') out.pushAttacker = Math.min(3, 1.1 * force / (45 * att.stats.weight) * Math.sqrt((def.stats.weight || 2) / att.stats.weight) * (out.outcome === 'parried' ? 0.8 : 1 - out.harm / (full || 1)) * (1 + 0.5 * dr.k));
    // the feet land where the sword's angle takes them
    const throwBack = p => 75 * p / (p + 1), sideways = c => c ? 40 * Math.abs(Math.cos(rad(c.roll))) * (c.thrust ? 0 : 1) : 0;
    if (out.pushAttacker) out.stepA = recoil(att, out.pushAttacker, { from:sideways(cut), thrown:throwBack(out.pushAttacker), side });
    if (out.push) out.stepD = recoil(def, out.push, { from:sideways(cut), thrown:throwBack(out.push), side:out.outcome === 'clean' || out.outcome === 'caught' ? 0 : -side });
    const wins = !att.beast && ['caught', 'folded', 'broke', 'overrun'].includes(out.outcome) && out.won !== 'defender' && out.stepD && out.stepD.moved > 0.05 && (!out.stepA || out.stepA.moved < out.stepD.moved);
    if (wins) { const step = Math.min(BUILD[att.cls].lunge, out.stepD.moved + 0.2); out.stepA = { kind:'lock', moved:-step, open:0, thrown:0, feet:{ lead:att.feet.lead, deg:15 } }; }
    if (out.stepA) { out.openAttacker = Math.max(out.openAttacker, out.stepA.open); } if (out.stepD) out.open = Math.max(out.open, out.stepD.open);
    if (out.outcome === 'caught' && !def.beast && kindOfGuard(def) === 'shield' && gap < 1.9 && !(out.stepD && out.stepD.kind === 'stumble')) out.bash = bash({ ...def, feet:(out.stepD && out.stepD.feet) || def.feet }, att, force * (1 - out.harm / (full || 1)));
    if (landed) { const [name, sec] = DEBUFF[essenceOf(att)]; let t = sec * clamp(out.harm / (full || 1) * 1.2); if (dr.mode !== 'none' && (usesRad)) { t = dr.k >= TUNE.wardOff ? 0 : t * (1 - dr.k); say('ward', `${name}, against radiance at ${Math.round(dr.k * 100)}%`, t ? `${r1(t)} s of it left` : 'burned off'); } if (t >= 0.1) out.debuff = { name, sec:t }; }
    if (out.harm || out.outcome !== 'short') say('harm', `${r1(full)} after armour × ${r2(full ? out.harm / full : 0)}`, `${r1(out.harm)} life`);
    const tell = (who, st, p) => { if (!st) return; const n = STEPS[st.kind].name; say(st.kind === 'lock' ? 'lock' : st.kind === 'long' ? 'long' : st.kind === 'stumble' ? 'stumble' : 'footing', st.kind === 'lock' ? `${who} steps ${r1(-st.moved)} m in after the sword` : `${who}: ${r1(p)} m of push${st.feet ? `, feet hold ${r1(st.hold)}` : ''}${st.crossed && st.moved > 0 ? ', thrown across the front foot' : ''}`, st.kind === 'lock' ? n : st.kind === 'rooted' ? 'rooted' : `${n.toLowerCase()}, ${r1(st.moved)} m`); };
    tell(att.name, out.stepA, out.pushAttacker); tell(def.name, out.stepD, out.push);
    if (out.bash) say('bash', `half of a plain blow, plus a quarter of what the shield caught`, `${Math.round(out.bash.force)} force, ${r1(out.bash.push)} m`);
    return out;
  }
}

/** Two knights trade blows. Every result sets the feet, the distance, the aura and the turn of the next one. The same seed gives the same bout. */
function bout(x, y, { seed = 1, blows = 6, gap = 1.6 } = {}) {
  let q = seed * 7919 + 17; const rand = () => (q = q * 16807 % 2147483647) / 2147483647, S = [x, y].map(f => ({ ...f, feet:{ ...f.feet } })), out = []; let i = rand() < 0.5 ? 0 : 1, run = 0; for (let n = 0; n < 9; n++) rand();
  for (let n = 0; n < blows && S[0].life > 0 && S[1].life > 0; n++) {
    const a = S[i], d = S[1 - i], can = R.styleOf(a.def).basics.filter(c => R.BASICS[c].from === a.guard), all = can.length ? can : R.styleOf(a.def).basics, cut = all[Math.floor(rand() * all.length)]; run = run + 1;
    const level = run >= 3 ? 'heavy' : 'plain', c = R.BASICS[cut].cut, calm = n && out[n - 1].next === i ? 0.18 : 0.6;
    const A1 = { ...a, cut, level, feet:settle(a, c, calm), run:gap > a.stats.reach ? Math.min(4, a.stats.speed) : 0, radiance:level === 'heavy' && a.aura >= TUNE.heldNeeds ? 'burst' : 'none' }; if (gap > A1.stats.reach * 0.85) gap = A1.stats.reach * 0.7;
    const D1 = { ...d, feet:settle(d, c, 0.3) }, seen = blowOf(A1).gear + blowOf(A1).beat / 2, pick = choose(A1, D1, { gap, seen, lately:d.lately }, rand), r = settleOn(A1, D1, pick, { gap, seen:seen * misread(rand), chance:rand() }); d.lately = [...(d.lately || []), pick.answer].slice(-3);
    a.aura = clamp(a.aura - r.costA + (r.harm > 0 ? 7 : 2), 0, 100); d.aura = clamp(d.aura - r.costD + (r.gainD || 2), 0, 100); d.life = Math.max(0, d.life - r.harm); a.life = Math.max(0, a.life - r.back); d.fold = Math.max(0, r.fold - 12); a.fold = Math.max(0, a.fold - 12);
    for (const f of [a, d]) f.a = A.fighter(f.def.kit ? f.def.kit.aura : f.id, { aura:f.aura, mastery:f.mastery });
    a.feet = (r.stepA && r.stepA.feet) || (r.outcome === 'away' || r.outcome === 'clean' ? { lead:A1.feet.lead === 'left' && startOf(c) > 0 ? 'right' : startOf(c) < 0 ? 'left' : A1.feet.lead, deg:35 } : A1.feet); d.feet = (r.stepD && r.stepD.feet) || D1.feet;
    a.guard = R.BASICS[cut].to; if (pick.answer === 'meet') d.guard = R.BASICS[pick.cut].to;
    gap = clamp(gap + (r.stepA ? r.stepA.moved : 0) + (r.stepD ? r.stepD.moved : 0) + (r.outcome === 'away' ? 0.8 : 0), 0.6, 5);
    const turn = r.openAttacker > r.open + 0.2 || r.open < 0.3 && run >= 3 || r.outcome === 'away' || r.outcome === 'parried' || r.won === 'defender', next = turn ? 1 - i : i; out.push({ n, by:i, cut, level, attacker:A1, defender:{ ...D1, answer:pick.answer, radiance:pick.radiance, cut:pick.cut }, r, gap, life:[S[0].life, S[1].life], aura:[S[0].aura, S[1].aura], next }); if (next !== i) run = 0; i = next;
  }
  return out;
}

// ── choosing: the same pages, read forwards ──
/** Every answer this body has, worked out and ranked. A smaller score is better: harm against the life left, aura spent, openings given and taken. */
function options(att, def, s = {}) {
  const list = [], modes = def.radiating ? ['held'] : ['none', ...(def.aura >= TUNE.burstNeeds && !s.noBurst ? ['burst'] : [])];
  for (const answer of ['block', 'parry', 'dodge', 'meet']) for (const radiance of modes) {
    if (answer === 'block' && kindOfGuard(def) === 'swift' || answer === 'dodge' && def.planted) continue;
    const cuts = answer === 'meet' ? (s.cuts || R.styleOf(def.def).basics.filter(c => R.BASICS[c].from === def.guard)) : [def.cut];
    for (const cut of cuts) { const r = resolve(att, { ...def, answer, radiance, cut }, s), hurt = r.harm / Math.max(1, def.life) * 100 * (1 + (def.life < def.stats.life * 0.35 ? 0.6 : 0));
      list.push({ answer, radiance, cut, r, score:hurt * 3 + r.costD * 0.16 - r.openAttacker * 5 + r.open * 9 - r.back / Math.max(1, att.life) * 60 + (r.debuff ? r.debuff.sec * 1.2 : 0) + r.push * 0.8 + (answer === 'dodge' ? 2.5 : 0) + TUNE.again * (s.lately || []).filter(x => x === answer).length }); }
  }
  return list.sort((a, b) => a.score - b.score);
}
/** One answer. Those within reach of the best share the choice, so knights do not become machines. rand returns 0..1.
 *  A knight picks by how long they believe they have. s.lately lists their last answers: what is repeated gets read, so it scores worse. */
function choose(att, def, s = {}, rand = () => 0) { const o = options(att, def, s), near = o.filter(x => x.score <= o[0].score + 3.5); return near[Math.min(near.length - 1, Math.floor(rand() * near.length))]; }

/** The time a blow can really be seen for: now and then it is hidden well, or shown too soon. */
const misread = rand => 1 + TUNE.misread * (rand() + rand() - 1);
/** Work out an answer already chosen, against what really happens. */
const settleOn = (att, def, pick, s) => resolve(att, { ...def, answer:pick.answer, radiance:pick.radiance, cut:pick.cut }, s);

// ── in the engine ──
/** From now on the knights of this battle read the codex: when a blow comes at them, and when they land a heavy one of their own.
 *  Works by wrapping the battle's own watch, blow, element, push, step and enter, so roster.js stays as it is. */
function attach(b, { log } = {}) {
  if (b.codex) return b; b.codex = true;
  const paceOf = v => b.M && isBeast(b, v) ? strikePace(v) : 1;
  const was = {}; for (const k of ['watch', 'blow', 'element', 'push', 'step', 'enter']) was[k] = b[k].bind(b);
  const plan = new WeakMap(), knightOf = (u, o = {}) => knight(u.def, { aura:u.aura, life:u.life, guard:u.guardAt, fold:u.fold || 0, radiating:!!u.radiating, still:u.moving < 0.1, planted:!!u.planted, ...(u.mastery === undefined ? {} : { mastery:u.mastery }), ...o });
  const levelFor = (u, sk) => u.act && u.act.last ? 'final' : sk.last ? 'heavy' : sk.cost ? 'skill' : 'plain';
  const attackOf = (v, sk) => v.def.cls ? knightOf(v, { level:levelFor(v, sk), cutData:v.act && v.act.cuts[0], x:sk.power / 16, rise:0, gear:sk.wind, time:sk.time, reach:sk.range[1], radiance:v.radiating ? 'held' : 'none' })
    : monster(v.def, { force:clashOf(v.def)[0] * sk.power / (v.def.attacks.find(k => k.shape === 'arc') || v.def.attacks[0]).power, power:sk.power * PACE, reach:sk.range[1], line:sk.shape === 'line', essence:(sk.el === 2 ? v.def.els[0] : v.def.els[sk.el]), life:v.life });
  const pay = (u, n, why) => { u.aura = Math.max(0, u.aura - n); b.say('radiance', u, { why, cost:n }); };
  const footwork = (u, sk) => { if (!u.def.cls || !u.act || !u.act.cuts[0]) return 1; const c = u.act.cuts[0], me = knightOf(u, { feet:u.feet || idealFeet(c) }); u.feet = settle(me, c, sk.wind + Math.min(0.5, b.time - (u.feetAt || 0))); u.feetAt = b.time; const x = strengthOf(u.feet, c).x / 1.05; if (startOf(c)) u.feet = { lead:startOf(c) > 0 ? 'right' : 'left', deg:35 }; return x; };
  b.forget = u => Object.assign(u, { feet:null, feetAt:0, fold:0, lately:[], radiating:false, radCool:0 });      // feetAt and radCool are times on the clock of one room, and mean nothing in the next
  b.enter = (u, x, z) => was.enter(b.forget(u), x, z);
  b.watch = u => {
    const A0 = u.act, early = A0 && A0.sk.move === 'strike' && (!A0.done ? A0.t < A0.sk.wind * 0.55 : A0.t > A0.sk.wind + (A0.sk.time - A0.sk.wind) * 0.55); if (A0 && !early || u.tech || u.wall || u.y > 0.1 || u.hop || u.stagger > 0 || u.frozen > 0 || u.root > 0) return;
    for (const v of b.foes(u)) { const a = v.act; if (!a || a.done || u.judged === a || a.sk.wind - a.t > 0.26 || v.lock !== u || a.sk.execute) continue; if (a.sk.shape !== 'arc' && a.sk.shape !== 'line') continue; if (!b.inside(v, { ...a.sk, range:[0, a.sk.range[1] + 0.3] }, u)) continue;
      u.judged = a; const me = knightOf(u), foe = attackOf(v, a.sk), S = { gap:b.gap(v, u), seen:a.sk.wind / paceOf(v) + 0.15, lately:u.lately }, c = choose(foe, me, S, () => b.rand()); if (!c) return; c.r = settleOn(foe, me, c, { ...S, seen:S.seen * misread(() => b.rand()), chance:b.rand() }); u.lately = [...(u.lately || []), c.answer].slice(-3); u.dir = Math.atan2(v.z - u.z, v.x - u.x); u.act = null; u.combo = 0; u.rest = Math.max(u.rest, 0.36); plan.set(u, { by:v, act:a, c, until:b.time + 0.6 }); if (log) log(u, v, c);
      if (c.answer === 'dodge' && c.r.outcome === 'away') { const straight = a.sk.shape === 'line'; if (c.r.costD) pay(u, c.r.costD, 'motion'); was.push(u, u.dir + (straight ? u.side2 * 1.57 : Math.PI), straight ? 1.3 : Math.max(0.6, a.sk.range[1] - b.gap(v, u) + 0.75), 0.2, true); u.riposte = 'back'; }
      return; }
    was.watch(u);                                                        // rings, rain and breath keep the engine's own answers
  };
  b.blow = (u, v, x, els, sk, stray) => {
    if (u.def.cls && !stray && sk.shape !== 'ring') x *= footwork(u, sk);
    if (u.def.cls && !stray && levelOf(levelFor(u, sk)).burst) { const me = knightOf(u, { radiance:u.radiating ? 'held' : 'burst' }), last = u.act && u.act.last || sk.last, r = last || u.radiating ? radianceOf(me) : { k:0, cost:0, mode:'none' }; if (r.k && (r.mode === 'held' || u.aura >= TUNE.heldNeeds)) { x *= 1 + TUNE.forceFromRadiance * r.k; if (r.cost) pay(u, r.cost, 'attack'); } }
    const p = plan.get(v); if (!p || p.by !== u || p.act !== u.act || stray || b.time > p.until) return was.blow(u, v, x, els, sk, stray); plan.delete(v);
    const c = p.c, r = c.r, full = r.harm && r.outcome === 'clean'; if (r.costD && c.answer !== 'dodge') pay(v, Math.min(v.aura, r.costD), c.answer); v.fold = r.fold; b.say('codex', v, { by:u, answer:c.answer, radiance:c.radiance, outcome:r.outcome });
    if (full) return was.blow(u, v, x, els, sk, stray);
    if (r.outcome === 'away') { b.say('dodge', v, { by:u, how:'aside' }); return false; }
    if (r.outcome === 'parried') { v.parry = 0.1; v.act = null; return was.blow(u, v, x, els, sk); }
    const el = x * (r.harm / Math.max(0.001, r.blow.unit * affinity(attackOf(u, sk), knightOf(v)) * (1 - clamp((v.stats.armour || 0) + (v.stats.glance || 0)))));
    if (r.back) b.wound(v, u, r.back, v.def.el); const back = r.stepA && r.stepA.moved > 0 ? r.stepA.moved : 0; if (back && !u.def.boss) was.push(u, v.dir, Math.min(2.5, back), 0.2); if (r.stepD && r.stepD.moved > 0.05 && r.outcome !== 'clean') was.push(v, Math.atan2(v.z - u.z, v.x - u.x), Math.min(2.5, r.stepD.moved), 0.2); if (r.stepD && r.stepD.feet) { v.feet = r.stepD.feet; v.feetAt = b.time; } if (r.stepA) b.say('footing', u, { kind:r.stepA.kind }); if (r.stepD) b.say('footing', v, { kind:r.stepD.kind }); if (r.bash && !u.def.boss && b.rand() < 0.5) { was.push(u, v.dir, Math.min(2, r.bash.push), 0.2); u.opened = 0.8; b.wound(v, u, r.bash.harm, null); b.say('bash', v, { on:u }); } if (r.openAttacker >= 0.8) { u.opened = 1.1; if (!u.def.boss) u.rest = Math.max(u.rest, 0.5); } v.brace = 0.4; if (r.outcome === 'folded') v.stagger = 0.8;
    b.say(r.outcome === 'caught' || r.outcome === 'folded' ? 'block' : 'clash', v, { by:u, outcome:r.outcome }); if (r.harm > 0.01) { const mine = v.def.els || [v.def.el], f = sk.plain ? 1 : els.reduce((n, e) => n + mine.reduce((m, o) => m + elementAffinity(e, o || e), 0), 0) / els.length / mine.length, w = el * f * (1 - (v.stats.armour || 0)); b.wound(u, v, w, els[0], f); if (v.alive && r.debuff && !sk.plain) for (const e of els) was.element(u, v, e, w, sk, el); }
    return r.harm > 0.01;
  };
  b.element = (u, v, e, n, sk, x) => { if (v.def.cls && v.radiating && radianceOf(knightOf(v), 'held').k >= TUNE.wardOff) { b.say('ward', v, { by:u, el:e }); return; } return was.element(u, v, e, n, sk, x); };
  b.push = (u, a, d, over = 0.18, fast) => { if (u.def.cls && fast && u.radiating) { const m = motion(knightOf(u, { radiance:'held' }), d, over); d = m.far; over = m.over; } return was.push(u, a, d, over, fast); };
  b.step = dt => {
    for (const u of b.units) if (u.def.cls && u.alive) { u.fold = Math.max(0, (u.fold || 0) - 25 * dt);
      if (u.radiating) { u.aura -= (radianceOf(knightOf(u), 'held').drain || TUNE.heldDrain) * dt; if (u.aura <= 0) { u.aura = 0; u.radiating = false; u.rest = Math.max(u.rest, TUNE.heldEmpty); u.radCool = b.time + 20; b.say('empty', u); } }
      else if (!u.tech && u.aura >= 90 && !(u.radCool > b.time) && (u.life < u.max * 0.6 || b.foes(u).filter(v => v.lock === u).length > 1 || (b.foe(u) || {}).def?.boss) && radianceOf(knightOf(u), 'held').mode === 'held') { u.radiating = true; b.say('radiance', u, { why:'held', cost:0 }); } }
    was.step(dt);
  };
  return b;
}

export { TUNE, LAWS, STEPS, idealFeet, strengthOf, settle, recoil, bash, bout, startOf, LEVELS, BUILD, GUARD, FACES, QUICK, DEBUFF, BEASTS, OUTCOMES, knight, monster, radianceOf, motion, heldFor, blowOf, sideOf, resolve, options, choose, attach, kindOfGuard };
