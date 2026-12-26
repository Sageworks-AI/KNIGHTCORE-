/* The versions of the fight, oldest first. A version that has been released never changes its fights: new rules are a new entry here.
 *
 *   battle({ knights, monsters, seed, version:'v2' })     a fight by the rules of that version
 *   { id, name, says, start(setup, make) }                make(setup) is a fight by the plain rules, with whatever battle() takes
 *
 * Each version is a layer over the one before it, so v3 will start v2 and add to what comes back.
 * battle.js reads this file. Nothing here, and no layer named here, may import battle.js: that is why start is handed make.
 * Every version has a record of seeded fights in data/, and test/versions.test.js fails for one that has none.
 */
import { METRICS } from './metrics.js';

/** The version of the engine, as in package.json. A recorded fight names it. */
export const ENGINE = '0.0.0';

export const VERSIONS = [
  { id:'v1', name:'Plain rules', says:'Guards, cuts, answers, auras and techniques, with every monster in one size.', start:(setup, make) => make(setup) },
  { id:'v2', name:'With metrics', says:'Adds sizes, limbs that strike, frenzy, the hunt for the weakest, killing blows and rooms that rise.', start:(setup, make) => make({ ...setup, metrics:METRICS }) }
];

export function versionOf(id) {
  const v = VERSIONS.find(v => v.id === id); if (!v) throw new Error(`There is no version "${id}" of the fight. Choose from ${VERSIONS.map(v => v.id).join(', ')}.`); return v;
}
