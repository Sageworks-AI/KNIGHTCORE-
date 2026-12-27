/* Plays many seeded fights and counts who wins. Run it after changing any combat number.
 *   node tools/simulate.js          every match-up, 100 fights each
 *   node tools/simulate.js 8 300    match-up 8 alone, 300 fights. 0 to 9 are sets, 10 to 21 the groups
 *   add --version v2 to either for fights by that version of the rules (core/versions.js). --metrics is another name for v2. Without it: v1
 *   add --packs first-pack          with the packs of examples/first-pack (several with a comma), only their match-ups: its knights, filled up to three with ours, against ours, and ours against its monsters
 *   add --knights first-pack:wenna,sigrid --monsters watcher    for one match-up of your own, by id, set or group, with or without packs. A number then says how many fights
 * Fights run on the same step as everywhere else, 1/60 of a second (core/play.js).
 */
import { battle } from '../core/battle.js';
import { GROUPS } from '../core/groups.js';
import { castOf } from '../core/packs.js';
import { STEP } from '../core/play.js';
import { SETS } from '../core/roster.js';
import { versionOf } from '../core/versions.js';
import { idsOf, sizesOf } from './golden.js';

const MATCHES = [[['ember'], ['shallow']], [['ember'], ['deep']], [['night'], ['shallow']], [['night'], ['deep']], [['ember', 'night'], ['shallow', 'deep']],
  [['ember'], ['grave']], [['night'], ['grave']], [['ember'], ['boss']], [['night'], ['boss']], [['ember', 'night'], ['boss']],
  ...GROUPS.list.flatMap(g => [[['ember'], [g.id]], [['night'], [g.id]]])];          // 10 to 21: the groups of monsters (core/groups.js)

const args = process.argv.slice(2), at = args.indexOf('--version'), version = versionOf(at >= 0 ? args.splice(at, 2)[1] : args.includes('--metrics') ? 'v2' : 'v1').id;
/** The word after an option, taken out of the list. */
function take(name) { const i = args.indexOf(name); if (i < 0) return null; const [, v] = args.splice(i, 2); if (!v || v.startsWith('--')) { console.error(`${name} needs a word after it.`); process.exit(1); } return v.split(','); }
const packs = [], own = { knights:take('--knights'), monsters:take('--monsters') }; for (const n of take('--packs') || []) { try { packs.push((await import(new URL(`../examples/${n}/pack.js`, import.meta.url))).default); } catch (e) { console.error(e.code === 'ERR_MODULE_NOT_FOUND' ? `There is no examples/${n}/pack.js, or it imports a file that is not there.` : e.message); process.exit(1); } }
const cast = castOf(packs), GUESTS = packs.flatMap(p => { const L = p.knights.map(d => d.id), mine = [...L, ...['sigrid', 'kara', 'thorin'].slice(0, Math.max(0, 3 - L.length))]; return [...(L.length ? ['shallow', 'deep', 'grave', 'boss'].map(m => [mine, [m]]) : []), ...p.monsters.map(d => [['ember'], [d.id]]), ...(L.length ? p.monsters.map(d => [mine, [d.id]]) : [])]; });
const isSet = n => Object.hasOwn(SETS, n) || GROUPS.list.some(g => g.id === n), who = n => { if (isSet(n)) return idsOf(n); if (Object.hasOwn(cast.ids, n)) return [n]; console.error(`Nobody and no set is called "${n}". Choose from ${[...Object.keys(SETS), ...GROUPS.list.map(g => g.id), ...Object.keys(cast.ids)].join(', ')}.`); process.exit(1); };

function play([knights, monsters], fights) {
  let wins = 0, time = 0; const events = {}, sizes = {}, people = {};
  for (let s = 1; s <= fights; s++) {
    const b = battle({ knights:knights.flatMap(who), monsters:monsters.flatMap(who), sizes:sizesOf(monsters[0]), seed:s * 77, version, ...(packs.length ? { packs } : {}) });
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

const nums = args.filter(a => a !== '--metrics').map(Number);
if (own.knights || own.monsters) play([own.knights || ['ember'], own.monsters || ['shallow']], nums[0] || 100);
else if (packs.length) for (const m of GUESTS) play(m, nums[0] || 100);
else { const [which, fights] = nums; for (const m of which >= 0 ? [MATCHES[which]] : MATCHES) play(m, fights || 100); }
