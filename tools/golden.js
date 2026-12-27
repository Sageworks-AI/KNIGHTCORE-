/* The record of seeded fights and maps, worked out afresh from core. test/golden.test.js compares it with data/golden.json.
 * There is no command here that writes the file, on purpose: a change to it has to be made and explained by hand.
 */
import { battle } from '../core/battle.js';
import { buildField } from '../core/dungeon.js';
import { FLOORS } from '../core/floors.js';
import { GROUPS } from '../core/groups.js';
import { grow } from '../core/growth.js';
import { buildDungeon } from '../core/layers.js';
import { createLife } from '../core/life.js';
import { METRICS } from '../core/metrics.js';
import { KNIGHTS, MONSTERS, SETS } from '../core/roster.js';

const near = x => Math.round(x * 1000) / 1000;
const group = id => GROUPS.list.find(g => g.id === id);
/** Everyone in a set or in a group of monsters (core/groups.js), by id. */
export const idsOf = set => group(set)?.pick || SETS[set].pick || [...KNIGHTS, ...MONSTERS].filter(d => d.set === set).map(d => d.id);

/** The sizes a group stands in, or undefined to leave them to the seed. */
export const sizesOf = set => group(set)?.sizes;

/** rules: what else battle() is given, such as { version:'v2' }. */
export function goldenFight(knights, monsters, seed, rules = {}) {
  const b = battle({ knights:idsOf(knights), monsters:idsOf(monsters), sizes:sizesOf(monsters), seed, ...rules }), events = {};
  while (!b.over && b.time < 150) { b.step(1 / 60); for (const e of b.events.splice(0)) events[e.type] = (events[e.type] || 0) + 1; }
  return { knights, monsters, seed, won:b.over, time:near(b.time), events, life:b.units.map(u => [u.def.id, near(u.life)]) };
}

/** The same record for fights with metrics, kept in data/golden-metrics.json. */
export const goldenBeast = (knights, monsters, seed) => goldenFight(knights, monsters, seed, { metrics:METRICS });

export function goldenMap(seed) {
  const f = buildField(seed);
  return { seed, anchors:f.anchors.map(a => [a.n, near(a.cx), near(a.cy)]), rooms:f.rooms.length, corridors:f.corridors.length, first:f.rooms.slice(0, 3).map(n => [n.name, near(n.x), near(n.y)]) };
}

/** The record of a dungeon after the plan of ten floors, kept in data/golden-floors.json: every floor, one new page of each, and who lives there. */
export function goldenFloors(seed) {
  const d = buildDungeon(seed, FLOORS), room = r => [r.name, r.sides, near(r.x), near(r.y), Object.values(r.look).join(' '), r.roof.vault, near(r.roof.lean), near(r.roof.twist), r.roof.tiers, r.objects.map(o => o.kind).join(' ')];
  const sum = p => near(p.rooms.reduce((n, r) => n + r.x + r.y * 2 + r.outer * 3 + r.roof.lean * 5 + r.roof.twist * 7 + r.objects.length * 11, 0)), page = p => ({ rooms:p.rooms.length, corridors:p.corridors.length, sum:sum(p), first:p.rooms.slice(0, 2).map(room) });
  const stairs = d.stairs.map(s => [s.a, s.b]), floors = d.floors.map(page), lives = createLife(d).actors.filter(a => a.side === 'monsters').map(a => [a.def.id, a.home]);
  return { seed, stairs, floors, lives, pages:d.floors.map(f => page(grow(d, f, seed % 4).page)) };
}
