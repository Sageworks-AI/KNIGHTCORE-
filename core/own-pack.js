/* Our own fighters and floors, written down as a pack like anybody else's: each entry with everything about one thing in one object. packs.js defines it, and every fight and dungeon finds them there.
 * The numbers stay where they were, in the tables of roster.js, metrics.js, aura.js, codex.js, knight-bodies.js, movement.js and groups.js. This file only puts together what belongs to one fighter.
 * Its names are the only ones without the id of a pack in front.
 */
import { CARRIERS } from './aura.js';
import { BEASTS } from './codex.js';
import { FLOORS } from './floors.js';
import { GROUPS } from './groups.js';
import { WEIGHTS } from './knight-bodies.js';
import { METRICS } from './metrics.js';
import { MOVEMENT } from './movement.js';
import { CHAINS, FEEL, KNIGHTS, MONSTERS, STYLE } from './roster.js';

const M = METRICS;
export const OWN = {
  id:'core', name:'Night Core', version:'0.0.0',
  knights:KNIGHTS.map(d => ({ ...d, chain:CHAINS[d.id], style:STYLE[d.id], feel:FEEL[d.id], aura:CARRIERS[d.id], far:MOVEMENT.far[d.id], body:{ ...M.bodies[d.id], ...WEIGHTS[d.id] } })),
  monsters:MONSTERS.map(d => ({ ...d, body:M.bodies[d.id], beast:M.beasts[d.id], aura:M.auras[d.id], clash:BEASTS[d.id], trio:GROUPS.chains[d.id], ills:GROUPS.ills.own[d.id], weaves:d.id === 'loom', latches:d.id === 'leech' })),
  floors:FLOORS
};
