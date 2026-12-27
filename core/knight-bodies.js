/* A body for each knight, for the equations in body.js. Nothing here says that a heavy knight is slow: weight, bones and weapon do.
 *   BODIES.thorin                          // a person of body.js: its weights, joints and strength
 *   cutClock('thorin', basicOf(...))       // seconds this body needs for a cut, and when each part of it starts and stops
 *   leapOf('kara')                         // how high it can jump, how long it is in the air, and how far its legs fold there
 * Bones are those of view-3d/figures.js, as shares of what it draws. Heights come from metrics.js, the class from roster.js.
 * Fights read it from v4 on (movement.js), and take their times from it. The table of tools/compare-clocks.js sets these times beside those of the rules.
 */
import { airTime, chain, clocks, fold, jumpHeight, person } from './body.js';
import { METRICS } from './metrics.js';
import { KNIGHTS } from './roster.js';

/** Bones as figures.js draws them, before a figure is made as tall as its knight: it draws TALL times BUILD of the class. */
export const TALL = 1.95, BUILD = { heavy:1.1, middle:1.02, light:0.98 }, BONES = { thigh:0.44, shank:0.42, upper:0.27, fore:0.25, trunk:0.42 }, HIP = 0.18;      // HIP: from the hip joint up to where the trunk begins to bend, the same for all
/** The same bones in metres. */
export function bonesOf(id) { return bonesFor(KNIGHTS.find(k => k.id === id).cls, METRICS.bodies[id].tall); }
function bonesFor(cls, tall) { const H = BUILD[cls], m = tall / (TALL * H); return { ...Object.fromEntries(Object.entries(BONES).map(([n, v]) => [n, v * H * m])), trunk:(BONES.trunk * H + HIP) * m }; }

// Every weight here is a guess, in kilograms. mass: the body alone. armour: what it wears. held: right hand, then left, with length and at, its balance point from the grip, in metres.
// Everybody has the same vigour, 1.3 times an ordinary adult. That is a guess as well.
const VIGOUR = 1.3; export const WEIGHTS = {
  thorin:{ sex:'m', mass:112, armour:34, both:true, held:[{ mass:3.4, length:1.7, at:0.3 }, null] },                                     // guess: broad for 2.14 m, layered plate, a greatsword in two hands
  ragnar:{ sex:'m', mass:122, armour:37, both:true, held:[{ mass:4.8, length:1.5, at:0.42 }, null] },                                    // guess: the heaviest, and a slab with its weight far out
  sigrid:{ sex:'f', mass:80,  armour:24, held:[{ mass:1.5, length:1.08, at:0.13 }, { mass:3.5, length:0.78, at:0.05 }] },                // guess: a sword of 1.5, a shield of 3.5
  freya: { sex:'f', mass:74,  armour:18, held:[{ mass:1, length:0.98, at:0.1 }, { mass:1, length:0.98, at:0.1 }] },                      // guess: two light swords
  kara:  { sex:'f', mass:61,  armour:10, held:[{ mass:1.1, length:1.35, at:0.16 }, null] },                                              // guess: thin plate, a long thin blade
  eira:  { sex:'f', mass:55,  armour:9,  held:[{ mass:0.8, length:0.8, at:0.1 }, null] }                                                 // guess: the lightest of all
};
/** A person out of its weights (sex, mass, armour, both, held), its class and its height. packs.js makes one for every knight of a pack. */
export const personOf = (id, { both, ...w }, cls, tall) => ({ ...person({ ...w, vigour:VIGOUR, bones:bonesFor(cls, tall) }), id, both:!!both });
export const BODIES = Object.fromEntries(Object.entries(WEIGHTS).map(([id, w]) => [id, personOf(id, w, KNIGHTS.find(k => k.id === id).cls, METRICS.bodies[id].tall)]));
/** The body of an id of the roster, or of an entry, which brings its own when it is out of a pack. Nothing for a monster. */
export const bodyFor = who => typeof who === 'string' ? BODIES[who] : who.kit ? who.kit.person : BODIES[who.id];

const RAD = Math.PI / 180;
/** How a sweep is shared out: a quarter by the hips, nearly half by the arm, the rest by the blade in the hand. The trunk folds more the steeper the cut. A guess, all of it. */
const SHARE = { hips:0.25, arm:0.45, blade:0.3, fold:[0.15, 0.35], thrust:{ hips:30, arm:90 } };
/** Two hands on one hilt: both arms turn, and both pull. */
function turning(P) {
  const C = clocks(P); if (!P.both) return C; const k = Math.sqrt((P.arm(0) + P.arm(1)) / P.arm(0) / 2);
  return { ...C, arm:(i, a, how, e) => C.arm(0, a, how, e) * k, blade:(i, a, how, e) => C.blade(0, a, how, e) / Math.SQRT2 };
}
/** What this body needs for one cut { roll, from, to, hand, thrust }. ready: to bring everything back. links: [part, start, stop], hips first. lands: when the edge is halfway. whole: until the arm is still again. */
export function cutClock(who, cut) {
  const P = bodyFor(who), C = turning(P), i = cut.hand === 'L' ? 1 : 0, S = SHARE, sweep = Math.abs(cut.to - cut.from) * RAD, back = Math.abs(cut.from) * RAD, turn = cut.thrust ? S.thrust : null;
  const ready = turn ? C.arm(i, turn.arm * RAD, 'both') : Math.max(C.hips(S.hips * back, 'both', 0.5), C.arm(i, S.arm * back, 'both'), C.blade(i, S.blade * back, 'both'));
  const hips = C.hips(turn ? turn.hips * RAD : S.hips * sweep, 'in', 0.5), trunk = C.trunk(S.fold[0] + S.fold[1] * Math.abs(Math.sin(cut.roll * RAD)), 'in'), arm = C.arm(i, turn ? turn.arm * RAD : S.arm * sweep, 'in'), T = [hips, trunk, arm, ...(turn ? [] : [C.blade(i, S.blade * sweep, 'in')])];
  const L = chain(0, T), first = Math.min(...L.map(l => l[0])), links = L.map(([a, b], n) => [['hips', 'trunk', 'arm', 'blade'][n], a - first, b - first]), last = links[links.length - 1], strike = last[2];
  return { ready, links, strike, lands:ready + (turn ? strike : (last[1] + last[2]) / 2), whole:ready + strike + arm };
}
export function leapOf(who) { const P = bodyFor(who), high = jumpHeight(P), air = airTime(high); return { high, air, fold:fold(P, air) }; }
export const clocksOf = who => turning(bodyFor(who));
