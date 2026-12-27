/* Plays many seeded fights and counts who wins. Run it after changing any combat number.
 *   node tools/simulate.js          every match-up, 100 fights each
 *   node tools/simulate.js 8 300    match-up 8 alone, 300 fights. 0 to 9 are sets, 10 to 21 the groups
 *   add --version v2 to either for fights by that version of the rules (core/versions.js). --metrics is another name for v2. Without it: v1
 * Fights run on the same step as everywhere else, 1/60 of a second (core/play.js).
 */
import { battle } from '../core/battle.js';
import { GROUPS } from '../core/groups.js';
import { STEP } from '../core/play.js';
import { versionOf } from '../core/versions.js';
import { idsOf, sizesOf } from './golden.js';

const MATCHES = [[['ember'], ['shallow']], [['ember'], ['deep']], [['night'], ['shallow']], [['night'], ['deep']], [['ember', 'night'], ['shallow', 'deep']],
  [['ember'], ['grave']], [['night'], ['grave']], [['ember'], ['boss']], [['night'], ['boss']], [['ember', 'night'], ['boss']],
  ...GROUPS.list.flatMap(g => [[['ember'], [g.id]], [['night'], [g.id]]])];          // 10 to 21: the groups of monsters (core/groups.js)

const args = process.argv.slice(2), at = args.indexOf('--version'), version = versionOf(at >= 0 ? args.splice(at, 2)[1] : args.includes('--metrics') ? 'v2' : 'v1').id;

function play([knights, monsters], fights) {
  let wins = 0, time = 0; const events = {}, sizes = {}, people = {};
  for (let s = 1; s <= fights; s++) {
    const b = battle({ knights:knights.flatMap(idsOf), monsters:monsters.flatMap(idsOf), sizes:sizesOf(monsters[0]), seed:s * 77, version });
    while (!b.over && b.time < 240) {
      b.step(STEP);
      for (const e of b.events.splice(0)) events[e.type] = (events[e.type] || 0) + 1 / fights;
      for (const d of b.duels) { const n = d.units.filter(u => u.side === 'knights').length, k = n + 'v' + (d.units.length - n); sizes[k] = (sizes[k] || 0) + 1; }
    }
    wins += b.over === 'knights'; time += b.time;
    for (const u of b.units) {
      if (!isFinite(u.x + u.z + u.life)) throw new Error(u.def.id + ' left the numbers');
      const p = people[u.def.id] ||= { took:0, blows:0, dealt:0, alive:0 }; for (const k in p) p[k] += u[k] / fights;
    }
  }
  const all = Object.values(sizes).reduce((a, b) => a + b);
  console.log(`== ${knights} v ${monsters}: knights win ${(wins / fights * 100).toFixed(0)}%, ${(time / fights).toFixed(0)} s a fight`);
  console.log('  ' + Object.entries(events).map(([k, n]) => `${k} ${n.toFixed(1)}`).join(', '));
  console.log('  duels ' + Object.entries(sizes).map(([k, n]) => `${k} ${(n / all * 100).toFixed(0)}%`).join(' '));
  for (const [id, p] of Object.entries(people)) console.log(`  ${id}: took ${p.took.toFixed(0)} (${(p.took / p.blows).toFixed(1)} a blow), dealt ${p.dealt.toFixed(0)}, alive ${p.alive.toFixed(2)}`);
}

const [which, fights] = args.filter(a => a !== '--metrics').map(Number);
for (const m of which >= 0 ? [MATCHES[which]] : MATCHES) play(m, fights || 100);
