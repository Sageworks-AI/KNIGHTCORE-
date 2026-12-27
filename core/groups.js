/* Monsters that fight as monsters: what their aura does to a body, three blows in a row, webs, and groups. A layer over a fight with movement, and version v5 (versions.js).
 *
 *   ailing(fight)                 what an element of a monster does to a knight, now by distance. Set before the codex, so that the codex still decides who wards it off
 *   grouping(fight)               the fight, now by all of these rules. fight must have been through ailing, the codex and movement
 *   nearness(fight, u, v, R)      how strong the field of u is on the skin of v: 1 against the skin of u, 0 at its edge, R metres from the middle of u
 *   chainOf(fight, u)             the three blows of this monster, or null
 *   kin(id, id)                   how many of these two kinds make a group, or 0 if they never do
 *   groupOf(ids)                  the group these monsters make, or null
 *
 * DEBUFFS  a field is as wide as the monster's close reach. In it, burn, chill, static, weight, drench, drain or rot is strongest against the skin and nothing at the edge: (1 - d / R) squared.
 *          The same one starts again and never adds up. A body carries two at most. After one stun there is no second for a while, whatever would have caused it.
 * CHAINS   a monster lets its aura rise, which opens its field, and then strikes three times, each time with another limb. The body turns so that this limb faces the foe. After it the monster is open.
 *          Harm enough while it rises, or anything that stops a blow, breaks the chain.
 * WEBS     the Hollow Loom throws strings, three at a time. Each one slows. Enough of them, by build, and the knight hangs: no step and no swing. The web has a life of its own. It dries and falls off by itself,
 *          and friends cut it. Nobody aims a killing blow at a knight in a web, one spider holds one knight, and whoever is free again cannot be caught at once.
 * GROUPS   monsters that belong together find each other. They take turns, and now and then make a round: one after the other, each starting when the one before is halfway. Close together they share aura, and push harder.
 *          Each hits for less. The largest leads. When it falls the others scatter, and fight on as single monsters. The first blow of a round stopped is the round stopped.
 *
 * All numbers are in GROUPS. What it keeps on a fighter is put down by fight.forget(u). fight.strings are strings in the air, fight.bands the groups, for the views to draw.
 * On a fighter: ills [{ kind, k, left, by }], hung (seconds until it can be caught again), web { n, most, life, full, held, by }, chain { i, t, open, act }, latch { on, left }, scatter, gaze (whom an eye drains), band.
 * New events: ill, cured, stunned, chain, link, chainbroken, chainend, volley, string, webbed, cutweb, freed, latch, unlatched, band, round, roundbroken, scatter, meet.
 */
import { isBeast, strikePace } from './beasts.js';
import { grown, moveFor } from './measure.js';

const RAD = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), dirTo = (u, v) => Math.atan2(v.z - u.z, v.x - u.x), apart = (u, v) => Math.hypot(v.x - u.x, v.z - u.z);

// Metres, seconds and degrees. Every one of these is a guess.
export const GROUPS = {
  /** What a debuff does at full strength, against the skin. lasts: seconds after the last touch of the field. of: which one an element is, and own: where a monster has another. least: weaker than this is nothing.
   *  burn: life a second. chill: how much slower. static: how fast the meter fills, what a blow adds, how fast it empties, and the stun when it is full. weight: how much lower a jump and how much shorter a dodge. drench: how much further every push. drain: aura a second. rot: how much of any healing is lost. */
  ills:{ most:2, least:0.04, again:6, every:0.2, of:{ fire:'burn', ice:'chill', lightning:'static', earth:'weight', water:'drench', void:'drain' }, own:{ leech:{ void:'rot' } },
    burn:{ name:'Burn', el:'fire', lasts:3, harm:5, says:'Harm every second. Water puts it out.' }, chill:{ name:'Chill', el:'ice', lasts:4, slow:0.4, says:'Steps and swings are slower.' },
    static:{ name:'Static', el:'lightning', lasts:0.4, fills:0.7, blow:0.45, empties:0.5, stun:0.8, says:'It fills up while you stay. Full, it stuns.' }, weight:{ name:'Weight', el:'earth', lasts:0.5, jump:0.5, dodge:1 / 3, says:'Lower jumps and shorter dodges.' },
    drench:{ name:'Drench', el:'water', lasts:4, push:1 / 3, says:'Every push carries further.' }, drain:{ name:'Drain', el:'void', lasts:0.5, aura:6, says:'Aura runs out.' }, rot:{ name:'Rot', el:'nature', lasts:4, heal:1, says:'Healing does nothing. Life from a friend ends it.' } },
  /** rise: seconds. breaks: share of life that breaks it while it rises. again: before the next, from and to. first: the earliest in a fight. power: of each blow. gap: seconds from a blow to the next limb. empty: how long it is open after it. near: starts when the foe is within this many times the close reach.
   *  turn: degrees a second. step: how far it may slide in before a blow. aim: a limb at the front aims this share of its own angle to its side. blows: [move, degrees round the body, debuff of its own]. The move is one of metrics.js, and the angle picks the limb. */
  chains:{ rise:0.6, breaks:0.05, again:[8, 12], first:3, power:0.85, gap:0.26, empty:1.3, near:1.15, turn:420, step:1.1,
    loom:{ name:'Three threads', ill:'drain', blows:[['rake', -20], ['rake', 20], ['strings', -67]] },
    cairn:{ name:'Rockfall', ill:'weight', blows:[['stomp', -22], ['stomp', 22], ['bite', 0]] },
    squall:{ name:'Wing, wing, dive', ill:'static', blows:[['buffet', -37], ['buffet', 37], ['dart', 0]] },
    silt:{ name:'Undertow', ill:'drench', blows:[['rake', -35], ['rake', 35], ['bite', 0, 'chill']] },
    coil:{ name:'Whip and fang', ill:'burn', blows:[['lash', -45], ['hook', 45], ['bite', 0]] },
    watcher:{ name:'Three looks', ill:'drain', blows:[['lash', -31], ['lash', 31], ['spear', 0, 'static']] },
    leech:{ name:'Claw, claw, latch', ill:'rot', blows:[['rake', -25], ['rake', 25], ['hook', 140]] } },
  /** strings: how many hold a knight, by weight 3, 2 and 1. life: of the web for each string, for a loom of ordinary size and above. dries: seconds until a whole web has fallen off by itself, by weight. slack: strings of a web that is not whole let go after so long. slow: at one string short of whole.
   *  hung: seconds before the same knight can be caught again. cut: harm to the web for each point of a friend's cut. fire: times that for fire. far: how far a friend comes from. guard: what is left of a blow on a heavy or middle knight in a web, who can still raise the weapon. */
  webs:{ strings:{ 3:3, 2:4, 1:9 }, life:10, dries:{ 3:1.6, 2:4.5, 1:8 }, slack:5, slow:0.4, hung:4, cut:1.1, fire:2, far:9, guard:0.65,
    volley:{ n:3, every:0.12, speed:9.5, r:0.42, reach:9, again:1.5, chance:0.35, cool:7, wind:0.5, time:0.95 } },
  latch:{ holds:1.5, drinks:0.6, lets:0.05 },
  /** near: metres between friends who share aura. push: how much harder each such friend makes a push, and most of all together. share: what is left of each blow, by how many they are. scatter: seconds. together: at most so many blows of one group land within window seconds. patience: how long one waits for its turn.
   *  every: seconds between rounds, first: before the first. call: the longest they hold back until all are ready. tell: seconds from the start to the first blow. come: how long the round waits for each to be in reach. half: the next one starts when the one before is this far through its draw. lost: seconds everybody hesitates when a round is stopped. */
  bands:{ near:4, push:0.1, most:0.3, share:{ 1:1, 2:0.85, 3:0.7, 4:0.6 }, scatter:2, together:2, window:0.5, patience:0.9, every:[7, 10], first:4, call:0.8, tell:0.45, come:1.4, half:0.5, lost:1, meet:0.9, circle:0.5, gaze:0.5 },
  /** lead, rest: who. least: how many it takes to be a group. pick, sizes: the group as it stands on the fighters' page. places: degrees from where the foe faces, the leader first. every: seconds between its rounds, if not those above. round: what the leader does in a round, and what the others do, moves of metrics.js, with what it does besides. ready: how much harder a blow of a round lands on a knight whom the group has made ready for it, who is drenched, held or hanging. meet: a bite that misses meets the leader's jaws. */
  list:[
    { id:'watched', name:'The watched',     lead:'watcher', rest:'leech',  least:3, pick:['watcher', 'leech', 'leech'], sizes:[1.4, 1.2, 1.2], says:'The eye drains the weakest from afar, and the leeches come to collect. Stand between them and its look.', gaze:true, round:{ lead:['spear', 0], rest:['pounce', 25] } },
    { id:'storm',   name:'Stone and storm', lead:'cairn',   rest:'squall', least:3, pick:['cairn', 'squall', 'squall'], sizes:[1.5, 1.3, 1.3], says:'The stone holds the front, and the storm goes over it. Taunt the stone and the round is off.', round:{ lead:['stomp', 22], rest:['dart', 0] } },
    { id:'brood',   name:'The brood',       lead:'loom',    rest:'loom',   least:2, pick:['loom', 'loom', 'loom'],      sizes:[1.9, 1.1, 1.1], says:'The small ones tie, and the great one comes for whoever hangs. Cut the strings, or the small ones first.', round:{ lead:['rake', 20], rest:['strings', 0], last:true, ready:1.5 } },
    { id:'shoal',   name:'The shoal',       lead:'squall',  rest:'squall', least:2, pick:['squall', 'squall', 'squall', 'squall'], sizes:[1.4, 1.2, 1.2, 1.2], says:'They circle, and dive one after the other. Stop the first and the rest lose the beat.', circle:true, round:{ lead:['dart', 0], rest:['dart', 0] } },
    { id:'river',   name:'The river pair',  lead:'silt',    rest:'silt',   least:2, pick:['silt', 'silt'],              sizes:[1.9, 1.7],     says:'One in front drenches, one behind bites. Step out, and their jaws meet.', places:[0, 170], every:[3.5, 5], round:{ lead:['rake', 35, 'drench'], rest:['bite', 0], meet:true, ready:2.8 } },
    { id:'pack',    name:'The grave pack',  lead:'leech',   rest:'leech',  least:2, pick:['leech', 'leech', 'leech'],   sizes:[1.5, 0.85, 0.85], says:'One latches on, two drink. Fire on the one that holds lets go.', round:{ lead:['hook', 25, 'latch'], rest:['rake', 25, 'drink'], ready:1.8 } }
  ],
  /** How hard the monsters hit in this version, by set, as in metrics.js, and by group on top of that. The last dials to turn. */
  balance:{ shallow:1.55, deep:1.34, grave:1.97, boss:1.4 },
  power:{ watched:1.2, storm:1.3, brood:1.4, shoal:1.25, river:1.17, pack:1.35 }
};
const { ills:I, chains:C, webs:W, bands:B, latch:H } = GROUPS;
/** The three blows of a monster, and what else is its own. Out of a pack (packs.js) it brings them along. weaves: throws strings and hangs whoever is caught. latches: the third blow holds on. */
export const trioOf = d => d.kit ? d.kit.trio : C[d.id], weaves = d => d.kit ? !!d.kit.weaves : d.id === 'loom', latches = d => d.kit ? !!d.kit.latches : d.id === 'leech';
const illsOf = d => d.kit ? d.kit.ills : I.own[d.id], heft = u => u.stats.weight || 2;

/** The group these monsters make, by their ids, or null. The first in the list that fits. */
export const groupOf = ids => GROUPS.list.find(g => ids.includes(g.lead) && ids.every(i => i === g.lead || i === g.rest) && ids.length >= g.least && (g.lead === g.rest || ids.filter(i => i === g.lead).length === 1)) || null;
/** Whether these two may be in one group, and how many that group is at most. 0 for strangers. */
export const kin = (p, q) => Math.max(0, ...GROUPS.list.filter(g => p === q ? g.lead === p && g.rest === p : [g.lead, g.rest].includes(p) && [g.lead, g.rest].includes(q)).map(g => g.pick.length));
/** From skin to skin, over the width of the field. */
export function nearness(b, u, v, R) { const d = Math.max(0, apart(u, v) - u.r - v.r), far = R - u.r; return far <= 0 || d >= far ? 0 : (1 - d / far) ** 2; }
/** The field of a monster ends where its close reach does. */
const fieldOf = u => u.bands ? u.bands.close : 2.4;
export const chainOf = (b, u) => isBeast(b, u) && !u.def.boss && trioOf(u.def) || null;

// ── what an aura does to a body ──
/** From now on the elements of the monsters are debuffs, by distance. It stands under the codex, so whatever the codex wards off never comes here. */
export function ailing(b) {
  if (b.ails) return b; b.ails = true; const was = b.element.bind(b);
  b.element = (u, v, e, n, sk, x) => {
    if (!v.def.cls || !isBeast(b, u) || u.def.boss || b.demo) return was(u, v, e, n, sk, x);
    if (sk.string) return sk.string(); const kind = sk.ill || illsOf(u.def)?.[e] || I.of[e], aura = sk.field || sk.touch; if (!aura && (e === 'wind' || e === 'water' || e === 'void' || e === 'lightning')) was(u, v, e, n, sk, x);      // the push, the leap and what the void clears stay
    if (e === 'nature' && !aura) { b.heal(u, n * 0.2); if (!weaves(u.def) && !v.tech && !(v.hung > 0)) { v.root = 1; v.hung = 1 + W.hung; } }                              // a spider has its strings for that
    if (kind) ail(b, u, v, kind, sk.k ?? nearness(b, u, v, fieldOf(u) * (sk.open ?? 1)), !!sk.field);
  };
  return b;
}
/** Give somebody a debuff of strength k. The same one starts again, at the strength it has now. */
function ail(b, u, v, kind, k, field) {
  v.felt = b.time; if (k < I.least || !v.alive) return null; const K = I[kind]; v.ills ||= [];
  if (kind === 'drench') cure(b, v, 'burn'); if (kind === 'burn' && v.ills.some(q => q.kind === 'drench')) return null;
  if (kind === 'rot' && lifeNear(b, v)) return null;
  let q = v.ills.find(q => q.kind === kind); if (!q) { if (v.ills.length >= I.most) return null; q = { kind, k:0, left:0, by:u }; v.ills.push(q); b.say('ill', v, { kind, by:u, k }); }
  q.by = u; q.left = K.lasts; if (kind === 'static') q.k = Math.min(1, q.k + k * (field ? K.fills * I.every : K.blow)); else q.k = k; return q;
}
/** The life field of a friend, Sigrid's, keeps rot away. */
const lifeNear = (b, u) => b.units.some(v => v.alive && v.side === u.side && v.passive.aura4 && apart(u, v) < 4);
function cure(b, v, kind) { const n = (v.ills || []).length; if (!n) return; v.ills = v.ills.filter(q => q.kind !== kind); if (v.ills.length < n) b.say('cured', v, { kind }); }
const illOf = (v, kind) => { const q = v.ills && v.ills.find(q => q.kind === kind); return q ? q.k : 0; };

/** From now on this fight goes by the rules above. */
export function grouping(b) {
  if (b.groups) return b; b.groups = true; b.strings = []; b.bands = [];
  const was = {}; for (const k of ['use', 'think', 'land', 'blow', 'wound', 'heal', 'push', 'steer', 'pair', 'step', 'lift', 'inside', 'forget', 'depart']) was[k] = b[k].bind(b);
  const fresh = u => { leave(u); return Object.assign(u, { ills:[], stun:null, stunCool:0, hung:0, web:null, chain:null, chainCool:C.first + (u.def.core ? b.rand() * 3 : 0), latch:null, scatter:0, gaze:null, band:null, single:false, share:1, might:1, wait:0, last:-9, saves:null, weaveCool:0, warded:0, tick:0, slowed:false, awry:0 }); };
  const leave = u => { const G = u.band; if (G) G.units = G.units.filter(v => v !== u); for (const v of b.units) { if (v.saves === u) v.saves = null; if (v.latch && v.latch.on === u) v.latch = null; } };
  const add = b.add.bind(b); b.add = (...o) => fresh(add(...o)); b.units.forEach(fresh); b.forget = u => fresh(was.forget(u));
  b.depart = u => { leave(u); u.band = null; for (const v of b.units) { if (v.web && v.web.by === u) free(v, null); if (v.ills) for (const q of v.ills) if (q.by === u) q.left = Math.min(q.left, 0.3); } was.depart(u); };
  const soft = u => u.frozen > 0 || u.stagger > 0, beast = u => isBeast(b, u) && !u.def.boss, held = v => !!(v.web && v.web.held), field = u => fieldOf(u), pace = u => isBeast(b, u) ? strikePace(u) : 1;
  let by = null;                                                      // whose blow is landing

  // ── the body, and what weighs on it ──
  /** One stun, then none for a while. Whatever caused it: a full meter, a blow, a wall or a trap. */
  const fair = (u, dt) => {
    if (u.stunCool > 0) u.stunCool -= dt; if (!soft(u)) { u.stun = null; return; }
    if (!u.stun) { if (u.stunCool > 0) { u.frozen = u.stagger = 0; return; } u.stun = { left:Math.max(u.frozen, u.stagger) }; u.stunCool = u.stun.left + I.again; b.say('stunned', u, { sec:u.stun.left }); return; }
    u.stun.left = Math.max(0, u.stun.left - dt); u.frozen = Math.min(u.frozen, u.stun.left); u.stagger = Math.min(u.stagger, u.stun.left);
  };
  const suffer = (u, dt) => {
    let slow = 0; if (u.ills.length) {
      for (const q of u.ills) { const K = I[q.kind]; q.left -= dt;
        if (q.kind === 'burn') { u.life -= K.harm * q.k * dt; u.took += K.harm * q.k * dt; q.by.dealt += K.harm * q.k * dt; if (u.life <= 0) { b.wound(q.by, u, 0.01, 'fire'); if (!u.alive) return; } }
        if (q.kind === 'chill') slow = K.slow * q.k * Math.min(1, q.left / 2); if (q.kind === 'drain') u.aura = Math.max(0, u.aura - K.aura * q.k * dt);
        if (q.kind === 'static') { if (q.left <= 0) { q.k -= K.empties * dt; q.left = 0; } if (q.k >= 1 && u.stunCool <= 0 && !u.tech) { q.k = 0; u.stagger = K.stun; u.act = null; } if (q.k > 0) q.left = Math.max(q.left, 0.001); } }
      if (illOf(u, 'rot') && lifeNear(b, u)) cure(b, u, 'rot');
      for (const q of u.ills) if (q.left <= 0 || q.kind === 'static' && q.k <= 0) { b.say('cured', u, { kind:q.kind }); q.gone = true; } if (u.ills.some(q => q.gone)) u.ills = u.ills.filter(q => !q.gone);
    }
    if (u.web && !u.web.held) slow = Math.max(slow, W.slow * u.web.n / (u.web.most - 1)); if (slow > 0 || u.slowed) u.cold = slow * 10; u.slowed = slow > 0;
  };
  b.heal = (u, n, why, from) => was.heal(u, n * (u.def.cls ? 1 - illOf(u, 'rot') : 1), why, from);
  b.push = (u, a, d, over, fast) => {
    if (u.def.cls && !b.demo) { if (held(u)) return; if (fast) d *= 1 - I.weight.dodge * illOf(u, 'weight'); else d *= 1 + I.drench.push * illOf(u, 'drench'); }
    if (!fast && by && by !== u && by.band) d *= 1 + Math.min(B.most, B.push * sharing(by)); return was.push(u, a, d, over, fast);
  };
  b.lift = (u, dt) => { was.lift(u, dt); const k = u.def.cls ? illOf(u, 'weight') : 0; if (k && u.y > 0 && (u.hop || u.act && u.act.sk.leap)) u.y *= 1 - I.weight.jump * k; };
  b.inside = (u, sk, v) => !(sk.execute && v.web) && was.inside(u, sk, v);                     // nobody ends a knight who hangs

  // ── strings and webs ──
  const strings = u => { const a = u.act, m = { id:'strings', name:'Three strings', says:'Three strings, one after the other.', kind:'active', plain:true, volley:true, shape:'line', move:'limb', band:'far', cost:0, cool:0, el:1, range:[0, Math.max(5, u.bands.far)], power:0, force:0, wind:W.volley.wind, time:W.volley.time }; return m; };
  const threads = u => { const L = moveFor(b.M, u.def.id, 'spit', u.way * -67, u.size, u.way *= -1); return { ...strings(u), limb:L.limb, slice:[-20, 20], cuts:L.cuts }; };
  const catchable = (u, v) => v && v.alive && v.def.cls && !(v.hung > 0) && !held(v) && !(v.web && v.web.by !== u) && !b.units.some(o => o !== v && o.web && o.web.by === u);
  const hook = (s, v) => {
    s.over = true; const u = s.by; if (!catchable(u, v)) return; let ok = false; b.element(u, v, 'nature', 0, { string:() => { ok = true; } }, 0);     // the same door as every debuff: an open aura burns the string
    if (!ok) return; const most = W.strings[heft(v)] || 4, w = v.web ||= { n:0, most, life:0, full:0, held:false, by:u, t:0 }, k = W.life * Math.min(1, u.size || 1);
    w.n = Math.min(most, w.n + 1); w.t = 0; w.life += k; w.full += k; b.say('string', v, { by:u, n:w.n, most });
    if (w.n < most) return; w.held = true; w.rate = w.full / (W.dries[heft(v)] || 4.5); if (v.tech) b.stopTechnique(v, 'web'); Object.assign(v, { act:null, combo:0, riposte:null, wall:null, hop:null, load:null, slide:null, charge:null, face:null, saves:null });
    for (const m of b.foes(v)) if (m.act && m.act.sk.execute && !m.act.done && m.lock === v) m.act = null; b.say('webbed', v, { by:u, most });
  };
  const free = (v, who) => { const w = v.web; if (!w) return; v.web = null; v.hung = W.hung; v.root = 0; b.say('freed', v, { by:who, held:w.held }); };
  const hang = (v, dt) => {
    const w = v.web; w.t += dt; if (!w.by.alive) return free(v, null); if (!w.held) { if (w.t > W.slack) free(v, null); return; }
    v.root = Math.max(v.root, 0.12); v.vx = v.vz = 0; w.life -= w.rate * dt; if (w.life <= 0) free(v, w.last || null);
  };
  const flies = (s, dt) => { s.t += dt; if (s.t < 0) return; const d = W.volley.speed * dt; s.x += Math.cos(s.dir) * d; s.z += Math.sin(s.dir) * d; s.gone += d; s.y = Math.max(1, s.y - dt * 3);
    const v = b.foes(s.by).find(v => v.def.cls && v.y < 1.3 && Math.hypot(v.x - s.x, v.z - s.z) < W.volley.r + v.r); if (v) return hook(s, v); if (s.gone > W.volley.reach || b.keep(s.x, s.z, 0, 0).x !== s.x) s.over = true; };
  /** Friends come and cut. One at a time for each knight who hangs, the nearest who is free to. */
  const rescue = () => {
    for (const u of b.units) if (u.saves && (!u.alive || !held(u.saves) || held(u) || soft(u))) u.saves = null;
    for (const v of b.units) if (v.alive && held(v) && !b.units.some(u => u.saves === v)) { const L = b.units.filter(u => u !== v && u.alive && u.side === v.side && u.def.cls && !held(u) && !soft(u) && !u.wall && !u.tech && !(u.planted > 0) && !u.charge && !(u.root > 0) && apart(u, v) < W.far).sort((p, q) => apart(p, v) - apart(q, v)); if (L[0]) L[0].saves = v; }
  };

  // ── three in a row ──
  /** One blow of the chain: the limb that is on that side of the body, and the debuff it brings. */
  const link = (u, [name, at, ill], extra = {}) => {
    if (name === 'strings') return { ...threads(u), ...extra }; const m = moveFor(b.M, u.def.id, name, at, u.size, u.way *= -1), wind = m.wind; return { ...m, at, ill, power:m.power * u.force * C.power, ...extra, dash:undefined, wind, time:extra.quick ? wind + C.gap : m.time };
  };
  /** The body turns until the limb that strikes points at the foe. */
  const face = (u, foe, at, dt) => { const e = wrap(dirTo(u, foe) - at * RAD - u.dir), most = C.turn * RAD * dt; u.dir += clamp(e, -most, most); };
  const begin = (u, foe) => { u.chain = { i:-1, t:0, open:0, lost:0, foe, act:null }; u.chainCool = C.again[0] + b.rand() * (C.again[1] - C.again[0]); b.use(u, { id:'rise', name:trioOf(u.def).name, kind:'active', plain:true, shape:'self', move:'rise', cost:0, cool:0, el:0, range:[0, field(u)], power:0, force:0, wind:C.rise, time:C.rise }, true); u.chain.act = u.act; b.say('chain', u, { name:trioOf(u.def).name, ill:trioOf(u.def).ill }); };
  const end = (u, why) => { const q = u.chain; u.chain = null; if (why) { u.opened = Math.max(u.opened, 0.9); u.rest = Math.max(u.rest, 0.9); if (u.act === q.act) u.act = null; b.say('chainbroken', u, { i:q.i }); } else { u.opened = Math.max(u.opened, C.empty); u.rest = Math.max(u.rest, C.empty); b.say('chainend', u, {}); } };
  const chained = (u, dt) => {
    const q = u.chain, S = trioOf(u.def); q.t += dt; q.open = Math.min(1, q.t / C.rise); if (!q.foe.alive || soft(u) || u.spent > 0 || u.frenzy && q.i < 0) return end(u, true);
    if (u.act === q.act) { if (q.i >= 0 && !u.act.done) { if (u.act.t < u.act.sk.wind * 0.8) face(u, q.foe, S.blows[q.i][0] === 'strings' ? 0 : S.blows[q.i][1], dt); } return; }
    if (!q.act.done) return end(u, true); if (++q.i > 2) return end(u, false); u.rest = 0;
    const blow = S.blows[q.i], sk = link(u, blow, { quick:q.i < 2, chain:q.i, does:latches(u.def) && q.i === 2 ? 'latch' : undefined, ill:blow[2] || S.ill }), over = b.gap(u, q.foe) - sk.range[1] * 0.8; if (over > 0 && !sk.volley && !b.high(q.foe)) was.push(u, dirTo(u, q.foe), Math.min(C.step, over), 0.22, true);
    b.use(u, sk, true); q.act = u.act; b.say('link', u, { i:q.i, sk });
  };
  /** Whoever stands in an open field feels it, a few times a second. */
  const radiate = (u, dt) => {
    if ((u.tick -= dt) > 0) return; u.tick = I.every; const q = u.chain, S = trioOf(u.def), sk = { field:true, open:q.open, ill:q.i === 2 && S.blows[2][2] || S.ill };
    for (const v of b.foes(u)) if (v.def.cls && !(v.warded > b.time)) { v.felt = -1; b.element(u, v, I[sk.ill].el, 0, sk, 0); if (v.felt < 0) v.warded = b.time + 1; }
  };
  const latched = (u, dt) => { const L = u.latch, v = L.on; L.left -= dt; if (L.left <= 0 || !v.alive || soft(u) || apart(u, v) > field(u) + v.r + 1) { u.latch = null; b.say('unlatched', v, { by:u }); return; } v.root = Math.max(v.root, 0.12); };

  // ── groups ──
  /** How many friends are near enough to share aura with. */
  const sharing = u => u.band && !u.band.broken ? u.band.units.filter(v => v !== u && v.alive && apart(u, v) < B.near).length : 0;
  const whole = G => !G.broken && G.lead.alive && G.units.filter(v => v.alive).length > 1;
  /** Monsters that belong together find each other. */
  const gather = side => {
    const L = b.units.filter(u => u.alive && u.side === side && beast(u) && !u.band && !u.single); if (!L.length) return;
    for (const g of GROUPS.list) {
      const old = b.bands.find(G => G.g === g && !G.broken && G.side === side), can = L.filter(u => !u.band && (u.def.id === g.rest || u.def.id === g.lead && !old)); if (old) { for (const u of can) if (g.lead === g.rest || u.def.id === g.rest) join(old, u); continue; }
      const leads = can.filter(u => u.def.id === g.lead).sort((p, q) => q.size - p.size), rest = can.filter(u => u !== leads[0] && u.def.id === g.rest); if (!leads.length || rest.length + 1 < g.least) continue;
      const G = { id:++b.look, g, side, lead:leads[0], units:[], lands:[], next:b.time + B.first, round:null, call:0, broken:false }; b.bands.push(G); for (const u of [leads[0], ...rest.sort((p, q) => q.size - p.size)]) join(G, u); b.say('band', G.lead, { band:G, n:G.units.length });
    }
  };
  const join = (G, u) => { u.band = G; G.units.push(u); const n = Math.min(4, G.units.length); u.might = GROUPS.power[G.g.id]; for (const v of G.units) v.share = Math.min(v.share, B.share[n]); };
  const fallApart = G => { G.broken = true; G.round = null; b.bands = b.bands.filter(q => q !== G); for (const u of G.units) if (u.alive) { u.band = null; u.single = true; u.scatter = B.scatter; u.gaze = null; if (u.act && !u.act.done) u.act = null; if (u.chain) end(u, true); } b.say('scatter', G.lead, { n:G.units.filter(u => u.alive).length, band:G }); };
  /** Not two at the same moment: whoever struck longest ago goes first, and nobody starts while another is in the first half of its draw. */
  const turnOf = u => { const G = u.band; if (!G || !whole(G) || u.wait > B.patience) return true; for (const v of G.units) if (v !== u && v.alive) { const a = v.act; if (a && !a.done && a.t < a.sk.wind * B.half) return false; if (!a && v.rest <= 0 && v.last < u.last && v.lock && b.gap(v, v.lock) < v.hold[1]) return false; } return true; };
  /** The first blow of a round has done its work on this knight. */
  const prepared = (G, v) => G.g.id === 'river' ? illOf(v, 'drench') > 0 : held(v) || !!(G.lead.latch && G.lead.latch.on === v);
  const ready = u => u.alive && !u.act && !u.chain && !soft(u) && !(u.root > 0) && !(u.spent > 0) && !u.breath && !u.frenzy;
  const rounds = (G, dt) => {
    if (!whole(G)) { if (!G.units.includes(G.lead)) { for (const u of G.units) u.band = null; b.bands = b.bands.filter(q => q !== G); } else if (!G.lead.alive) fallApart(G); return; }
    const g = G.g, lead = G.lead; let R = G.round;
    if (!R) { const foe = lead.lock; if (b.time < G.next || !foe || !foe.alive || lead.taunted && g.id === 'storm') { G.call = 0; return; } G.call ||= b.time; const all = G.units.filter(u => u.alive).every(ready); if (!ready(lead) || !all && b.time - G.call < B.call) return; G.call = 0;
      const rest = G.units.filter(u => u !== lead && ready(u)); if (!rest.length || b.gap(lead, foe) > 7) return; G.round = { on:foe, order:g.round.last ? [...rest, lead] : [lead, ...rest], i:0, t:-B.tell, act:null }; b.say('round', lead, { band:G, on:foe, n:rest.length + 1 }); return; }
    R.t += dt; if (R.t < 0) return; const stop = why => { const [from, to] = g.every || B.every; G.round = null; G.next = b.time + from + b.rand() * (to - from); if (why) { for (const u of G.units) if (u.alive && !(u.act && u.act.done)) { u.rest = Math.max(u.rest, B.lost); u.awry = B.lost; } b.say('roundbroken', lead, { band:G, by:why }); } };
    if (!R.on.alive) return stop(); if (g.id === 'storm' && lead.taunted) return stop(lead.taunted.on); const u = R.order[R.i]; if (!u) return stop();
    if (R.act) { if (!u.alive || u.act !== R.act && !R.act.done) return stop(R.on); if (R.act.done || R.act.t >= R.act.sk.wind * B.half) { R.act = null; R.i++; R.t = 0; } return; }
    if (!u.alive || !G.units.includes(u)) { R.i++; R.t = 0; return; }
    const M = u === lead ? g.round.lead : g.round.rest, sk = link(u, M, { does:M[2], ill:M[2] === 'drench' ? 'drench' : undefined, round:G }), d = b.gap(u, R.on); if (M[0] === 'strings' && !catchable(u, R.on)) { R.i++; R.t = 0; return; }
    if (!ready(u) || d > sk.range[1] + (sk.volley ? 0 : C.step + 0.6)) { u.want = R.on; if (R.t > B.come) { R.i++; R.t = 0; } return; }
    u.lock = R.on; u.lockAt = b.time; u.dir = dirTo(u, R.on) - (sk.volley ? 0 : sk.at * RAD); if (!sk.volley && d > sk.range[1] * 0.8) was.push(u, dirTo(u, R.on), Math.min(C.step + 0.6, d - sk.range[1] * 0.7), 0.24, true); u.rest = 0; b.use(u, sk, true); R.act = u.act;
  };
  const lands = u => { const G = u.band; if (!G || G.broken) return true; G.lands = G.lands.filter(s => b.time - s.t < B.window || !s.done && s.u.act && s.u.act.slot === s); return G.lands.length < B.together; };
  /** The eye drains the weakest from afar, for as long as it can see it. Anybody who steps between them breaks the look. */
  const gazes = (u, dt) => {
    const see = v => { const D = apart(u, v), a = dirTo(u, v); if (D > u.bands.far) return false; return !b.units.some(o => o !== v && o.alive && o.side === v.side && (() => { const x = o.x - u.x, z = o.z - u.z, on = x * Math.cos(a) + z * Math.sin(a), off = Math.abs(z * Math.cos(a) - x * Math.sin(a)); return on > 0.8 && on < D - 0.5 && off < o.r; })()); };
    const v = b.foes(u).filter(v => v.def.cls).sort((p, q) => p.life / p.max - q.life / q.max)[0]; u.gaze = v && !soft(u) && see(v) ? v : null; if (!u.gaze || v.warded > b.time) return; if ((u.eye = (u.eye || 0) - dt) > 0) return; u.eye = I.every;
    v.felt = -1; const near = nearness(b, u, v, u.bands.far); b.element(u, v, 'void', 0, { field:true, ill:'drain', k:near * B.gaze }, 0); if (v.felt < 0) v.warded = b.time + 1;
  };

  // ── the layer itself ──
  b.pair = () => {
    was.pair(); for (const s of ['knights', 'monsters']) gather(s); rescue();
    for (const G of b.bands) if (whole(G) && !G.lead.taunted) { if (G.g.id === 'brood') { const v = b.units.find(v => v.alive && held(v) && v.side !== G.side); if (v && G.lead.lock !== v) { G.lead.lock = v; G.lead.lockAt = b.time; } } if (G.g.gaze && G.lead.gaze) for (const u of G.units) if (u !== G.lead && !u.taunted && u.lock !== G.lead.gaze) { u.lock = G.lead.gaze; u.lockAt = b.time; } }
  };
  b.steer = (u, foe, d, a, sp) => {
    if (u.scatter > 0) return { x:-Math.cos(a) * sp, z:-Math.sin(a) * sp }; if (u.saves && foe === u.saves) { const far = apart(u, foe); return far < 1.1 ? { x:0, z:0 } : { x:Math.cos(a) * sp, z:Math.sin(a) * sp }; }
    const G = u.band; if (G && whole(G) && !u.load && !u.slide && !(u.hunt && !u.hunt.go) && u.lock === foe) { const L = G.units.filter(v => v.alive), i = L.indexOf(u);
      if (G.g.circle) { const now = Math.atan2(u.z - foe.z, u.x - foe.x), want = b.time * B.circle + i / L.length * Math.PI * 2, step = clamp(wrap(want - now), -0.6, 0.6), R = foe.r + (u.hold[0] + u.hold[1]) / 2; return go(u, foe, now + step, R, sp); }
      if (G.g.places && i < G.g.places.length && L.every(v => v.lock === foe)) { const now = wrap(Math.atan2(u.z - foe.z, u.x - foe.x) - foe.dir), want = G.g.places[i] * RAD * (now < 0 ? -1 : 1), e = wrap(want - now); if (Math.abs(e) > 0.35) return go(u, foe, foe.dir + now + clamp(e, -0.7, 0.7), foe.r + (u.hold[0] + u.hold[1]) / 2, sp); } }
    return was.steer(u, foe, d, a, sp);
  };
  const go = (u, foe, way, R, sp) => { const p = b.keep(foe.x + Math.cos(way) * R, foe.z + Math.sin(way) * R, 0.3, u.r), x = p.x - u.x, z = p.z - u.z, far = Math.hypot(x, z) || 1; return { x:x / far * sp * Math.min(1, far * 2), z:z / far * sp * Math.min(1, far * 2) }; };
  b.think = u => {
    if (b.demo) return was.think(u); const t = b.foe(u); if (!t) return;
    if (u.def.cls) {
      if (held(u)) return; const v = u.saves; if (!v || u.riposte) return was.think(u); if (apart(u, v) - v.r > u.strike.range[1] * 0.85) { u.want = v; return; }
      const { step, leap, ...sk } = u.strike; b.use(u, { ...sk, web:v }); if (u.act) { if (u.face) u.face.to = dirTo(u, v); else u.dir = dirTo(u, v); } return;
    }
    if (!beast(u)) return was.think(u); if (u.scatter > 0) { u.want = t; return; } const d = b.gap(u, t), G = u.band, R = G && G.round;
    if (R ? R.order.indexOf(u) >= R.i : G && G.call) { u.want = R ? R.on : t; return; } if (t.web) u.endCool = Math.max(u.endCool, 0.4);
    const calm = !u.frenzy && !(u.spent > 0) && !(u.hunt && !u.hunt.go), mine = turnOf(u); if (!mine) { u.want = t; return; } u.wait = 0;
    if (calm && weaves(u.def) && u.weaveCool <= 0 && d > 0.6 && d < 6 && catchable(u, t)) { const more = !!t.web; u.weaveCool = more ? W.volley.again : W.volley.cool; if (more || b.rand() < W.volley.chance) { if (!more) u.weaveCool = W.volley.again; u.dir = dirTo(u, t); return b.use(u, threads(u), true); } }
    if (calm && trioOf(u.def) && u.chainCool <= 0 && d < u.bands.close * C.near && !(t.web && t.web.held && weaves(u.def)) && !b.high(t)) return begin(u, t);
    was.think(u);
  };
  b.use = (u, sk, still) => { was.use(u, sk, still); if (!u.def.cls) { u.last = b.time; } };
  b.land = (u, sk) => {
    if (sk.id === 'rise') return true;
    if (sk.volley) { const t = b.foe(u), a = t ? dirTo(u, t) : u.dir; u.dir = a; for (let i = 0; i < W.volley.n; i++) b.strings.push({ id:++b.look, by:u, x:u.x + Math.cos(a) * u.r, z:u.z + Math.sin(a) * u.r, from:[u.x, u.z], y:(u.top || 2) * 0.6, dir:a + (i - (W.volley.n - 1) / 2) * 0.05, t:-i * W.volley.every, gone:0, over:false }); b.say('volley', u, { n:W.volley.n }); return true; }
    if (sk.web) { const v = sk.web, w = v.web; if (!w || apart(u, v) - v.r > u.strike.range[1] + 0.4) { b.say('miss', u, { sk }); return false; } const n = sk.power * u.stats.power * W.cut * (u.def.el === 'fire' ? W.fire : 1); w.life -= n; w.last = u; b.say('cutweb', v, { by:u, n, left:Math.max(0, w.life) }); if (w.life <= 0) free(v, u); return true; }
    if (u.band && !u.band.broken) { const s = u.act && u.act.slot; if (s) Object.assign(s, { t:b.time, done:true }); else u.band.lands.push({ u, t:b.time, done:true }); } const ok = was.land(u, sk);
    if (sk.round && sk.round.g.round.meet && u !== sk.round.lead && !ok && sk.round.lead.alive) { for (const v of [u, sk.round.lead]) v.opened = Math.max(v.opened, B.meet); b.say('meet', u, { with:sk.round.lead }); } return ok;
  };
  b.blow = (u, v, x, els, sk, stray) => {
    const h = by; by = u; if (u.band || u.share < 1) x *= u.share * u.might; if (sk.round && prepared(sk.round, v)) x *= sk.round.g.round.ready || 1; if (held(v) && heft(v) > 1) x *= W.guard; const took = v.took;
    try { const ok = was.blow(u, v, x, els, sk, stray);
      if (ok && v.alive && v.def.cls && !v.def.core && v.took - took > x * 0.25 && !stray) { if (sk.ill && sk.plain) b.element(u, v, I[sk.ill].el, 0, { ill:sk.ill, touch:true }, 0);
        if (sk.does === 'latch' && !(v.hung > 0) && !v.web && !v.tech) { u.latch = { on:v, left:H.holds, lost:0 }; v.hung = H.holds + W.hung; b.say('latch', v, { by:u }); } if (sk.does === 'drink' && u.band && u.band.lead.latch && u.band.lead.latch.on === v) b.heal(u, (v.took - took) * H.drinks, 'drink'); }
      return ok; } finally { by = h; }
  };
  b.wound = (u, v, n, el, f, sk) => {
    was.wound(u, v, n, el, f, sk); if (!v.alive) { if (v.web) v.web = null; v.ills = []; v.latch = v.gaze = null; return; }
    if (v.latch && u.def.cls && (el === 'fire' || (v.latch.lost += n) > v.max * H.lets)) { b.say('unlatched', v.latch.on, { by:v }); v.latch.on.root = 0; v.latch = null; }
    const q = v.chain; if (q && q.i < 0 && (q.lost += n) > v.max * C.breaks) end(v, true);
  };
  b.step = dt => {
    dt = Math.min(dt, 0.05); if (b.demo) return was.step(dt);
    for (const u of b.units) { if (!u.alive) { u.web = u.latch = u.chain = u.gaze = u.saves = null; if (u.ills.length) u.ills = []; continue; }
      if (u.def.cls) { if (u.hung > 0) u.hung = Math.max(0, u.hung - dt); if (u.web) hang(u, dt); suffer(u, dt); continue; }
      if (!beast(u)) continue; for (const k of ['chainCool', 'scatter', 'weaveCool', 'awry']) if (u[k] > 0) u[k] = Math.max(0, u[k] - dt); if (u.chain) radiate(u, dt); if (u.latch) latched(u, dt); if (!u.act && u.rest <= 0) u.wait += dt;
      const a = u.act; if (a && !a.done && !a.slot && u.band && a.sk.id !== 'rise' && a.t + dt * 2 * pace(u) >= a.sk.wind) { if (lands(u)) u.band.lands.push(a.slot = { u, t:b.time, done:false }); else a.t = Math.min(a.t, a.sk.wind - dt * 2 * pace(u)); } }
    for (const s of b.strings) flies(s, dt); if (b.strings.length) b.strings = b.strings.filter(s => !s.over);
    was.step(dt);
    for (const u of b.units) if (u.alive) { if (u.def.cls) { fair(u, dt); if (held(u)) u.act = null; } else if (u.chain) chained(u, dt); }
    for (const G of b.bands.slice()) { rounds(G, dt); if (G.g.gaze && whole(G)) gazes(G.lead, dt); }
  };
  return b;
}
