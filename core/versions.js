/* The versions of the fight, oldest first. A version that has been released never changes its fights: new rules are a new entry here.
 *
 *   battle({ knights, monsters, seed, version:'v2' })     a fight by the rules of that version
 *   { id, name, says, start(setup, make) }                make(setup) is a fight by the plain rules, with whatever battle() takes
 *
 * Each version is a layer over the one before it, so v3 starts v2 and adds to what comes back.
 * battle.js reads this file. Nothing here, and no layer named here, may import battle.js: that is why start is handed make.
 * Every version has a record of seeded fights in data/, and test/versions.test.js fails for one that has none.
 */
import { ASHMAW, burning } from './ashmaw.js';
import { attach } from './codex.js';
import { GROUPS, ailing, grouping } from './groups.js';
import { METRICS } from './metrics.js';
import { MOVEMENT, moving } from './movement.js';

/** The version of the engine, as in package.json. A recorded fight names it. */
export const ENGINE = '1.0.0';

export const VERSIONS = [
  { id:'v1', name:'Plain rules', says:'Guards, cuts, answers, auras and techniques, with every monster in one size.', start:(setup, make) => make(setup) },
  { id:'v2', name:'With metrics', says:'Adds sizes, limbs that strike, frenzy, the hunt for the weakest, killing blows and rooms that rise.', start:(setup, make) => make({ ...setup, metrics:METRICS }) },
  { id:'v3', name:'The codex', says:'Adds how a knight answers a blow, worked out from footwork, speed, angles and aura: block, parry, dodge or strike back, and where the feet land.', start:(setup, make) => attach(versionOf('v2').start(setup, make)) },
  { id:'v4', name:'Movement', says:'Adds where fighters stand and when they commit: places round a foe, a taunt, blows that are held and grow, walls that stop swings and bodies, blows that travel, and the time each body really needs.',
    start:(setup, make) => moving(versionOf('v3').start(setup, s => make({ ...s, metrics:{ ...s.metrics, balance:MOVEMENT.balance } }))) },
  { id:'v5', name:'Groups', says:'Adds monsters that fight as monsters: debuffs by distance, three blows in a row with three limbs, webs that friends cut open, and groups that take turns and fall apart when their leader falls.',
    start:(setup, make) => grouping(versionOf('v4').start(setup, s => ailing(make({ ...s, metrics:{ ...s.metrics, balance:GROUPS.balance } })))) },
  { id:'v6', name:'Ashmaw', says:'Adds a dragon with a few big moves that can be read, each with its opening: a crouching breath, short bursts, two waves of falling rings and a dome of plates. It walks on feet that hurt, kneels, and burns by distance in a frenzy. Swift knights go under it and over it.',
    start:(setup, make) => burning(versionOf('v5').start(setup, s => make({ ...s, metrics:{ ...s.metrics, balance:ASHMAW.balance } }))) }
];

export function versionOf(id) {
  const v = VERSIONS.find(v => v.id === id); if (!v) throw new Error(`There is no version "${id}" of the fight. Choose from ${VERSIONS.map(v => v.id).join(', ')}.`); return v;
}
