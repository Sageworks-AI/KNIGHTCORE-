/* Writes data/*.json from core, so other programs can read the content without running it.
 *   node tools/export-data.js
 * core is the source and the JSON is a copy. test/data.test.js fails when the two differ. The golden files are not written here.
 */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ELEMENTS, GATES, LEVELS, METRE, STATS, affinity } from '../core/elements.js';
import { FLOORS, PASSAGES, TRAPS } from '../core/floors.js';
import { distortionLabel, distortionScale, intAngle } from '../core/geometry.js';
import { ASHMAW } from '../core/ashmaw.js';
import { GROUPS } from '../core/groups.js';
import { GROUNDS, LIGHTS, PRESETS, WALLS } from '../core/looks.js';
import { METRICS } from '../core/metrics.js';
import { MOVEMENT } from '../core/movement.js';
import { makePassage } from '../core/room.js';
import { BASICS, CHAINS, CLASSES, CORES, FEEL, GUARDS, KNIGHTS, MARKS, MONSTERS, SETS, STYLE, ZONES, statsOf } from '../core/roster.js';

const each = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v, k)]));
const plain = o => Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v !== 'function'));

export const tables = {
  'metrics.json': METRICS,
  'movement.json': MOVEMENT,
  'groups.json': GROUPS,
  'ashmaw.json': ASHMAW,
  'floors.json': { passages:PASSAGES, traps:TRAPS, floors:FLOORS },
  'elements.json': { levels:LEVELS, gates:GATES, stats:STATS, metre:METRE,
    elements:each(ELEMENTS, e => ({ name:e.name, color:e.color, glyph:e.glyph, code:{ name:e.code.name, every:e.code.every, says:e.code.says }, scale:plain(e.scale) })),
    affinity:each(ELEMENTS, (_, a) => each(ELEMENTS, (_, b) => affinity(a, b))) },
  'knights.json': KNIGHTS.map(k => ({ ...k, chain:CHAINS[k.id], style:STYLE[k.id], feel:FEEL[k.id], stats:statsOf(k) })),
  'monsters.json': { cores:CORES, monsters:MONSTERS },
  'combat.json': { hall:(({ long, wide }) => ({ long, wide }))(makePassage()), classes:CLASSES, zones:ZONES, sets:SETS, guards:GUARDS, basics:BASICS, marks:MARKS },
  'dungeon-looks.json': { lights:LIGHTS, walls:each(WALLS, plain), grounds:each(GROUNDS, plain), presets:PRESETS,
    sides:[3, 4, 5, 6, 7, 8].map(n => ({ sides:n, insideAngle:intAngle(n), scale:distortionScale(n), feels:distortionLabel(n) })) }
};

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  for (const [name, table] of Object.entries(tables)) writeFileSync(new URL(`../data/${name}`, import.meta.url), JSON.stringify(table, null, 1) + '\n');
  console.log('data written');
}
