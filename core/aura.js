/* Nightcore aura codex: how aura looks, where it goes, and how well it is held.
 *
 *   const a = fighter('sigrid', { aura: 80 });          // or { nature:'ki', essence:'fire', aura:60, mastery:0.4 }
 *   layers(a);                                           // the shells that are open round the sword and round the body
 *   follow(a, cut, p);                                   // p 0..1 along a cut: the blade's angle and the aura's own angle
 *   read(unit);                                          // the same description, taken from a unit in a running fight
 *
 * Rules only: no drawing, no libraries, and nothing here ever changes a fight. Metres, degrees and seconds, aura 0 to 100,
 * as in roster.js. A cut is the engine's own { roll, from, to, thrust }.
 */
import { feelOf } from './roster.js';

const STEPS = 50;                                   // one path, fifty steps. A body has fifty angles too.
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
const fract = x => x - Math.floor(x), TAU = Math.PI * 2;
const hash = (a, b = 0) => { let t = Math.imul(Math.floor(a) ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul(Math.floor(b) + 0x7F4A7C15 | 0, 0xC2B2AE35); t = Math.imul(t ^ t >>> 15, 0x2C1B3C6D); t = Math.imul(t ^ t >>> 12, 0x297A2D39); return ((t ^ t >>> 15) >>> 0) / 4294967296; };
const noise = (x, y = 0) => { const s = v => v * v * (3 - 2 * v), i = Math.floor(x), j = Math.floor(y), u = s(x - i), v = s(y - j); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };

// ── 1. stages: aura opens outward, one shell at a time ──────────────────────────────────────────────
// from: the aura it takes. blade: metres between the steel and this shell. body: metres from the skin.
// round: 0 hugs the body, 1 is a full circle. grow: how far the shell stands above the head, as a share of height.
const STAGES = [
  { id:'bare',  name:'Bare',  from:0,   says:'Steel only.' },
  { id:'skin',  name:'Skin',  from:25,  blade:0.022, body:0.05, round:0,    says:'Aura comes out of the body and lies on the skin.' },
  { id:'wrap',  name:'Wrap',  from:50,  blade:0.048, body:0.17, round:0.3,  says:'It leaves the skin and stands around the body.' },
  { id:'field', name:'Field', from:75,  blade:0.078, body:0.36, round:0.65, says:'The shell opens towards a circle and pushes others out.' },
  { id:'crown', name:'Crown', from:100, blade:0.112, body:0.60, round:1,    says:'The circle closes overhead.' }
];
const stageOf = aura => { let i = 0; while (i < 4 && aura >= STAGES[i + 1].from) i++; return i; };

// ── 2. mastery: how much of the aura keeps its shape ────────────────────────────────────────────────
const MASTERY = [
  { id:'spilling', name:'Spilling', from:0,    says:'Most of it runs off. The sword is hard to find inside it.' },
  { id:'leaking',  name:'Leaking',  from:0.3,  says:'The shape is there, and torn along every edge.' },
  { id:'holding',  name:'Holding',  from:0.6,  says:'A whole edge, with a few loose threads.' },
  { id:'shaped',   name:'Shaped',   from:0.85, says:'The aura is the sword, only larger. Hardly anything leaves it.' },
  { id:'absolute', name:'Absolute', from:1,    says:'Nothing spills. The layer is thin, sharp and still.' }
];
const masteryOf = m => MASTERY.reduce((k, r) => m >= r.from ? r : k);
/** The share of aura that is wasted. More aura is harder to hold, the way ground takes a little water and sheds a flood. */
const wasteOf = (aura, mastery) => aura <= 0 ? 0 : Math.pow(1 - clamp(mastery), 1.2) * (0.35 + 0.65 * clamp(aura / 100));
/** What a rise is worth once the waste is taken off. rise in degrees. Without waste a full rise gives 1.8 times. */
const forceOf = (rise, waste) => 1 + 0.8 * clamp(rise / 90) * (1 - waste);
/** Mastery from the codex's 84 levels (seven gates of twelve), if the gates become the lasting levels. */
const masteryAt = level => clamp((level - 1) / 83);

// ── 3. essences: what each element means, and so how aura moves when it carries it ──────────────────
// edge(s, t): s runs along the outline in metres, t is seconds. Returns how far the edge is pushed out, about 0 to 1. Void is below 0.
// up: how much of that push goes upward rather than outward. run: metres a second that the grain travels along the shape.
// spill: how waste leaves it. shape names the scrap, vx is outward, vy is up (metres a second), g is the pull down, life in seconds.
const peak = x => 1 - Math.abs(2 * fract(x) - 1);
const ESSENCES = {
  fire:      { name:'Fire', verb:'burns', colour:'#ff8a4c', means:'It consumes and climbs.', shows:'Tongues rise along the shape, narrow to a point and go out.',
               edge:(s, t) => Math.pow(peak(s * 2.6 + 0.5 * noise(s * 2, t * 1.5)), 1.7) * (0.25 + 0.95 * noise(Math.floor(s * 2.6) * 7.3, t * 2.6)), up:0.9, run:0.9, spill:{ shape:'tongue', vx:0.25, vy:1.5, g:-0.6, life:0.55 } },
  water:     { name:'Water', verb:'flows', colour:'#4fb0f5', means:'It takes the shape of whatever holds it.', shows:'Long smooth waves run down the shape and close behind themselves.',
               edge:(s, t) => 0.45 + 0.35 * Math.sin(TAU * (s * 0.9 - t * 0.55)) + 0.2 * Math.sin(TAU * (s * 1.7 - t * 0.8) + 1), up:-0.15, run:0.6, spill:{ shape:'drop', vx:0.7, vy:0.5, g:3.6, life:0.7 } },
  wind:      { name:'Wind', verb:'blows', colour:'#7fe0d6', means:'It is only there while it passes.', shows:'Thin streaks all lean one way and slide off the end.',
               edge:(s, t) => Math.pow(fract(s * 0.95 - t * 0.9), 3.2) * (0.5 + 0.6 * hash(Math.floor(s * 0.95 - t * 0.9))), up:0.1, run:2.6, spill:{ shape:'streak', vx:1.9, vy:0.25, g:0, life:0.5 } },
  earth:     { name:'Earth', verb:'bears', colour:'#d9b35c', means:'It carries weight and does not give way.', shows:'Flat plates that sit still, then settle with a jolt.',
               edge:(s, t) => 0.25 + 0.75 * Math.floor(4 * hash(Math.floor(s * 4.2), Math.floor(t * 0.7 + hash(Math.floor(s * 4.2)) ))) / 4, up:0, run:0.05, spill:{ shape:'crumb', vx:0.35, vy:0.3, g:4.5, life:0.6 } },
  lightning: { name:'Lightning', verb:'leaps', colour:'#b9dcff', means:'It crosses the gap by the shortest way, all at once.', shows:'Still, then a new jagged line with nothing in between.',
               edge:(s, t) => { const k = Math.floor(t * 9), x = s * 5.5, i = Math.floor(x), h = j => Math.pow(hash(j, k), 2.6); return mix(h(i), h(i + 1), x - i) * (hash(k, 5) > 0.35 ? 1 : 0.25); }, up:0.05, run:7, spill:{ shape:'fork', vx:1.6, vy:0.1, g:0, life:0.16 } },
  ice:       { name:'Ice', verb:'sets', colour:'#d3e6f7', means:'It stops things where they are.', shows:'Straight facets that grow to a point and stay.',
               edge:(s, t) => Math.pow(peak(s * 2 + 0.3 * hash(Math.floor(s * 2))), 1.15) * (0.3 + 0.7 * hash(Math.floor(s * 2) + 3)) * (0.9 + 0.1 * Math.sin(t * 0.8)), up:0, run:0.12, spill:{ shape:'splinter', vx:0.55, vy:0.1, g:1.6, life:0.8 } },
  nature:    { name:'Nature', verb:'grows', colour:'#8fce86', means:'It spreads by feeding on where it is.', shows:'Shoots curl out of the shape, reach, and are taken back in.',
               edge:(s, t) => { const i = Math.floor(s * 1.6), g = 0.5 - 0.5 * Math.cos(t * 0.9 + 6 * hash(i)); return Math.pow(Math.sin(Math.PI * fract(s * 1.6 + 0.12 * Math.sin(t + i))), 1.6) * (0.15 + 0.85 * g); }, up:0.35, run:0.3, spill:{ shape:'leaf', vx:0.4, vy:0.45, g:0.7, life:1 } },
  void:      { name:'Void', verb:'takes away', colour:'#b27be0', means:'It is the place where something is missing.', shows:'The edge is eaten inwards, and the light runs back to the steel.',
               edge:(s, t) => -0.15 - 0.75 * noise(s * 2.4, t * 0.9), up:0, run:-0.8, spill:{ shape:'hole', vx:-0.7, vy:0, g:0, life:0.6 } }
};

// ── 4. natures: whose aura it is. It changes how the essence is carried, never what the essence is ──
// hug: scales the distance of every shell. out, pace: scale the edge and the clock. steer(edge, s, t) has the last word on the edge.
const NATURES = {
  ki:     { name:'Ki', verb:'grips', colour:'#ffd9a0', means:'The body’s own force, kept close.', shows:'Tight shells, small quick edge.', hug:0.8, out:0.7, pace:1.25, threads:'tight' },
  ether:  { name:'Ether', verb:'drifts', colour:'#cfc4ff', means:'Force that leaves the body easily.', shows:'Wide shells that arrive a little late.', hug:1.25, out:1.1, pace:0.7, threads:'loose' },
  divine: { name:'Divine', verb:'orders', colour:'#fff0a8', means:'Everything in its right place.', shows:'Even spacing, straight rays, both sides alike.', hug:1, out:0.8, pace:0.8, threads:'straight',
            steer:(e, s, t, essence) => { const c = (Math.round(s * 5) + 0.5) / 5, k = 1 - Math.abs(s - Math.round(s * 5) / 5) * 10; return Math.max(0, k) * (0.6 + 0.9 * Math.abs(ESSENCES[essence].edge(Math.abs(c), Math.floor(t * 2) / 2))) * (essence === 'void' ? -1 : 1); } },
  chaos:  { name:'Chaos', verb:'defies order', colour:'#ff7d8b', means:'Whatever the rule is, it is broken next.', shows:'Each stretch of the edge picks an essence of its own and drops it on no fixed beat.', hug:1.05, out:1.35, pace:1.1, threads:'broken',
            steer:(e, s, t) => { const c = Math.floor(s * 2.2), beat = Math.floor(t * (0.7 + 1.9 * hash(c, 9))), ids = Object.keys(ESSENCES); return ESSENCES[ids[Math.floor(hash(c, beat) * ids.length)]].edge(s, t) * (0.6 + hash(beat, c)); } },
  life:   { name:'Life', verb:'breathes', colour:'#a9f0c8', means:'It gives itself away and comes back.', shows:'All shells swell and sink together, slow as breath.', hug:1, out:0.75, pace:0.8, threads:'slow',
            steer:(e, s, t) => e * 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t * 1.9)) * Math.sign(e || 1) }
};
/** The edge of one fighter's aura: the essence, carried the way their nature carries it. */
function edge(a, s, t) {
  const E = ESSENCES[a.essence], N = NATURES[a.nature], k = t * N.pace, e = E.edge(s, k);
  return (N.steer ? N.steer(e, s, k, a.essence) : e) * N.out;
}

// ── 5. who carries what. Mastery is a first guess ───────────────────
const CARRIERS = {
  thorin: { nature:'ki',     essence:'fire',      mastery:0.62 }, ragnar: { nature:'ki',    essence:'earth', mastery:0.45 },
  sigrid: { nature:'life',   essence:'ice',       mastery:0.86 }, freya:  { nature:'divine', essence:'lightning', mastery:0.72 },
  kara:   { nature:'ki',     essence:'wind',      mastery:0.95 }, eira:   { nature:'ether', essence:'void',  mastery:0.88 }
};
/** What somebody carries: its own out of a pack (packs.js), or the table above. Nothing for a monster. */
const carrierOf = d => d.kit ? d.cls && d.kit.aura || null : CARRIERS[d.id];
function fighter(who, o = {}) {
  const c = typeof who === 'string' ? CARRIERS[who] : who; if (!c) throw new Error('No aura is written down for ' + who);
  const a = { nature:'ki', essence:'fire', mastery:0.5, aura:25, ...c, ...o };
  if (!ESSENCES[a.essence] || !NATURES[a.nature]) throw new Error('Unknown aura: ' + a.nature + ' ' + a.essence);
  a.aura = clamp(a.aura, 0, 100); a.mastery = clamp(a.mastery); a.stage = stageOf(a.aura); a.waste = wasteOf(a.aura, a.mastery); return a;
}

// ── 6. shells: one sequence for the sword and the body ──────────────────────────────────────────────
/** Every shell that is open, inside first. The newest one fades in as the aura climbs through its stage. */
function layers(a) {
  const hug = NATURES[a.nature].hug, out = [];
  for (let i = 1; i <= a.stage; i++) {
    const S = STAGES[i], fill = i === 4 ? 1 : clamp((a.aura - S.from) / 8 + 0.35);
    out.push({ id:S.id, i, blade:S.blade * hug, body:S.body * hug, round:S.round, light:fill * (1 - 0.35 * a.waste) });
  }
  return out;
}
/** How far the edge may leave its shape, in metres. The sword answers to mastery alone. Round the body the essence always
 *  shows a little: standing aura may look like flames, while a master's cut stays a cut. */
const looseness = (a, i, where) => where === 'blade' ? a.waste * (0.05 + 0.075 * i) : (0.045 + 0.05 * i) * (0.6 + 1.9 * a.waste);

/** The outline of one shell round a blade, as [along, across] in metres from the guard. Closed at the point. */
function bladeShell(a, layer, L, half, t, n = 46) {
  const loose = looseness(a, layer.i, 'blade'), up = [], down = [], lead = layer.blade * 2.6;
  for (let j = 0; j <= n; j++) {
    const k = j / n, s = k * L, w = half * (k < 0.86 ? 1 : (1 - k) / 0.14) + layer.blade * (k < 0.86 ? 1 : Math.sqrt(Math.max(0, (1 - k) / 0.14)));
    const x = k * (L + lead), grip = clamp(k * 6);                       // the hands hold it: nothing tears loose at the guard
    up.push([x, w + loose * grip * edge(a, s + layer.i * 3.1, t)]); down.push([x, -(w + loose * grip * edge(a, a.nature === 'divine' ? s + layer.i * 3.1 : s + 40 + layer.i * 1.7, t))]);
  }
  return up.concat(down.reverse());
}

// ── 7. the hidden angles ────────────────────────────────────────────────────────────────────────────
/** Where a cut is at p (0..1), and where its aura is. Force follows the swing: 60%, 100% in the middle, 40%.
 *  The aura has its own angle. A master's sits on the blade. Waste makes it trail behind, so the blow arrives before its force. */
function follow(a, cut, p) {
  p = clamp(p); const step = Math.round(p * STEPS), lag = a.waste * 0.3, q = clamp(p - lag * Math.sin(Math.PI * Math.min(1, p * 1.05)));
  const at = k => cut.thrust ? 0 : mix(cut.from, cut.to, k);
  return { step, roll:cut.roll, blade:at(p), aura:at(q), behind:Math.abs(at(p) - at(q)), reach:cut.thrust ? p : 1, auraReach:cut.thrust ? q : 1,
    force:p < 0.5 ? mix(0.6, 1, p * 2) : mix(1, 0.4, p * 2 - 1) };
}
/** The body's fifty angles for one shell. skin(deg) gives the distance from the middle to the skin at that angle, circle is the radius
 *  it opens towards. toward is the blade's angle: the shell leans to it by the force of the cut, so both sets of angles move as one. */
function bodyAngles(a, layer, skin, circle, t, { toward = null, force = 0, rise = 90, steps = STEPS } = {}) {
  const loose = looseness(a, layer.i, 'body'), out = [];
  for (let i = 0; i < steps; i++) {
    const deg = i * 360 / steps, near = skin(deg), base = Math.max(near + layer.body * 0.6, mix(near + layer.body, circle + layer.body, layer.round));
    let lean = 0; if (toward !== null) { const c = Math.cos((deg - toward) * Math.PI / 180); lean = c > 0 ? Math.pow(c, 6) * force * 0.16 * layer.i : 0; }
    const e = edge(a, (deg / 360) * 6.5 + layer.i * 2.3, t), climb = Math.abs(((deg + 90 + 540) % 360) - 180);      // 0 underfoot, 180 overhead
    out.push({ deg, skin:near, r:base + lean + loose * e, up:Math.max(0, e) * loose * ESSENCES[a.essence].up, lit:climb <= rise * 2 });
  }
  return out;
}

// ── 8. attack patterns: the shape aura takes is the shape of the path ───────────────────────────────
const PATTERNS = {
  crescent: { name:'Crescent', says:'A thin moon along a slanted or level cut.' }, pillar: { name:'Pillar', says:'A tall blade that comes straight down, or goes up.' },
  spear:    { name:'Spear',    says:'A long point that leaves ahead of the steel.' }, wheel: { name:'Wheel', says:'Crescents that chase each other all the way round.' }
};
const patternOf = cut => cut.thrust ? 'spear' : Math.abs(cut.to - cut.from) >= 300 ? 'wheel' : Math.abs(Math.sin(cut.roll * Math.PI / 180)) > 0.85 ? 'pillar' : 'crescent';
/** The mark a cut leaves: one entry for each step so far. r0 and r1 are metres from the shoulder. whole: 1 where the mark holds, down to 0 where it
 *  has broken away as waste, and there gone is true.
 *  since: seconds since the cut ended, hold: how long the mark lasts. */
function trail(a, cut, p, L, t, { since = 0, hold = 0.4 } = {}) {
  const out = [], end = follow(a, cut, p), n = Math.max(1, end.step), wide = 0.16 + 0.07 * a.stage, fade = clamp(1 - since / hold);
  for (let i = 0; i <= n; i++) {
    const k = i / STEPS, f = follow(a, cut, k), body = Math.sin(Math.PI * clamp(i / n)), grow = 0.35 + 0.65 * i / n;
    const s = (cut.thrust ? k : Math.abs(cut.to - cut.from) * k * Math.PI / 180) * L, rag = a.waste * 0.55 * edge(a, s * 0.8, t);
    const whole = clamp((noise(s * 1.7, 7) - a.waste * 0.75) * 5 + (a.waste ? 0 : 5));
    out.push({ step:i, roll:cut.roll, deg:f.aura, reach:f.auraReach, r1:L + STAGES[Math.max(1, a.stage)].blade + rag * body, r0:L - wide * body * grow * fade * f.force - Math.abs(rag) * 0.25 * body,
      light:fade * f.force * (0.3 + 0.7 * i / n), whole, gone:whole <= 0 });
  }
  return out;
}
/** Scraps thrown off in dt seconds, for a length of edge in metres. rand returns 0..1. Nothing is ever thrown at absolute mastery. */
function spill(a, length, dt, rand) {
  if (!a.stage || a.waste < 0.004) return [];
  const want = a.waste * length * 26 * a.stage * 0.5 * dt, n = Math.floor(want) + (rand() < want % 1 ? 1 : 0), S = ESSENCES[a.essence].spill, out = [];
  for (let i = 0; i < n; i++) out.push({ shape:S.shape, at:rand(), side:rand() < 0.5 ? -1 : 1, vx:S.vx * (0.5 + rand()), vy:S.vy * (0.5 + rand()), g:S.g, life:S.life * (0.6 + 0.8 * rand()), size:(0.03 + 0.09 * rand()) * (0.6 + a.waste) });
  return out;
}

const APART = 0.14;                                 // seconds from one cut of an attack to the next, as in battle.js
// ── 9. reading a running fight ──────────────────────────────────────────────────────────────────────
/** Describe a unit's aura at this moment. It looks and never touches. snap: seconds the blade takes (FEEL in roster.js). */
function read(u, { snap } = {}) {
  const own = carrierOf(u.def); if (!own) return null;
  const a = fighter(own, { aura:u.aura, ...(u.mastery === undefined ? {} : { mastery:u.mastery }) }), act = u.act;
  a.phase = 'rest'; a.cut = null; a.path = null; a.rise = 0; const C = u.charge;           // a blow that is held back (movement.js) lights the shells by its own angle
  if (act && act.cuts && act.cuts.length) {
    const w = act.sk.wind, over = snap || (feelOf(u.def)?.snap ?? 0.1), at = act.t - w + over / 2, i = clamp(Math.floor(at / APART), 0, act.cuts.length - 1), cut = act.cuts[i], k = (at - i * APART) / over;   // the blade of figures.js runs on this clock
    a.cut = cut; a.pattern = patternOf(cut);
    if (at < 0) { a.phase = 'gear'; a.climb = clamp(act.t / w); a.rise = C ? C.deg : a.climb * 90 * (a.stage >= 3 ? 1 : 0); }
    else { a.phase = k <= 1 ? 'path' : 'through'; a.path = follow(a, cut, 1 - (1 - clamp(k)) ** 2); a.since = Math.max(0, k - 1) * over; }
  }
  return a;
}

export { STEPS, STAGES, MASTERY, ESSENCES, NATURES, CARRIERS, carrierOf, PATTERNS, stageOf, masteryOf, wasteOf, forceOf, masteryAt, fighter, layers, looseness, edge, bladeShell, follow, bodyAngles, patternOf, trail, spill, read, noise, hash };
