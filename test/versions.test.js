// A released version never changes its fights, and a fight is the same at every frame rate and when it is played again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { battle } from '../core/battle.js';
import { buildDungeon, createLayers } from '../core/layers.js';
import { createLife } from '../core/life.js';
import { METRICS } from '../core/metrics.js';
import { fixed, play, replay } from '../core/play.js';
import { ENGINE, VERSIONS } from '../core/versions.js';
import { goldenFight } from '../tools/golden.js';

const read = name => JSON.parse(readFileSync(new URL('../' + name, import.meta.url))), copy = o => JSON.parse(JSON.stringify(o));
const RECORDS = { v1:'golden.json', v2:'golden-metrics.json', v3:'golden-codex.json', v4:'golden-movement.json', v5:'golden-groups.json', v6:'golden-ashmaw.json' };          // a new version adds its own file here
const EMBER = { knights:['thorin', 'sigrid', 'kara'], monsters:['silt', 'coil', 'watcher'], seed:77 };
/** Everything about a fight that a number can say, to the last digit. */
const state = b => copy({ time:b.time, s:b.s, over:b.over, overAt:b.overAt, height:b.height, marks:b.marks.map(m => [m.id, m.kind, m.x, m.z, m.t, m.wear]), drops:b.drops.length, waves:b.waves.length,
  units:b.units.map(u => [u.def.id, u.x, u.y, u.z, u.dir, u.vx, u.vz, u.life, u.aura, u.rest, u.size, u.guardAt, u.act && [u.act.sk.id, u.act.t], u.lock && b.units.indexOf(u.lock)]) });
const toEnd = (run, dt) => { while (!run.fight.over && run.steps < 9000) run.advance(dt, () => !run.fight.over); return run; };

for (const { id } of VERSIONS) {
  test(`${id} has a record`, () => { assert(RECORDS[id], `${id} has no record`); assert(read('data/' + RECORDS[id]).fights.length >= 4); });
  for (const f of RECORDS[id] ? read('data/' + RECORDS[id]).fights : []) test(`${id} still fights as recorded: ${f.knights} v ${f.monsters}, seed ${f.seed}`, () => assert.deepEqual(copy(goldenFight(f.knights, f.monsters, f.seed, { version:id })), f));
  test(`${id} can be saved and played again, at the end and halfway`, () => {
    const a = toEnd(play({ ...EMBER, version:id }), 1 / 60); assert(a.fight.over); assert.deepEqual(state(replay(copy(a.record())).fight), state(a.fight));
    const half = play({ ...EMBER, version:id, sizes:[1.4, undefined, 0.7] }); half.advance(15.01); const again = replay(copy(half.record())); assert.equal(again.steps, 900); assert.deepEqual(state(again.fight), state(half.fight));
    toEnd(half, 1 / 60); toEnd(again, 1 / 144); assert.deepEqual(state(again.fight), state(half.fight));     // and goes on in the same way
  });
}
test('30, 60, 75 and 144 frames a second give the same fight, to the last digit', () => {
  const ends = [30, 60, 75, 144].map(fps => state(toEnd(play({ ...EMBER, version:'v2' }), 1 / fps).fight)); for (const e of ends) assert.deepEqual(e, ends[0]);
  assert.equal(ends[0].over, 'knights'); assert.equal(ends[0].time.toFixed(1), '44.9');
  const b = battle({ ...EMBER, metrics:METRICS }); while (!b.over) b.step(1 / 60); assert.deepEqual(ends[0], state(b));      // and the same as a battle moved on by hand
});
test('uneven frames, a pause and a held frame lose no time and add none', () => {
  const a = fixed(battle(EMBER)), b = fixed(battle(EMBER)); let t = 0; for (let i = 0; i < 900; i++) { const dt = i % 7 ? 0.004 + (i % 5) * 0.003 : 0; t += dt; a.advance(dt); assert(a.between >= 0 && a.between <= 1); }
  b.advance(t); assert.equal(a.steps, b.steps); assert.equal(a.steps, Math.floor(t * 60 + 1e-6)); assert.deepEqual(state(a.fight), state(b.fight));
  const c = fixed(battle(EMBER)); c.advance(0.1, () => false); assert.equal(c.steps, 1); c.advance(0); assert.equal(c.steps, 6);     // what was left waits
});
test('a room of a dungeon comes back the same, however it got there', () => {
  const dungeon = buildDungeon(43), life = createLife(dungeon), at = seconds => { for (let i = 0; i < seconds * 30; i++) life.step(1 / 30); };
  at(30); dungeon.chaos = 0.8; at(30); const other = buildDungeon(43); other.chaos = 0.8; createLayers(other).step(60);
  assert.notDeepEqual(copy(dungeon.rooms[5]), copy(other.rooms[5]), 'with the dial moved on the way, a seed and a time do not bring it back');
  const room = dungeon.rooms[5], then = copy(room), run = play({ ...EMBER, version:'v2', room }); at(30); toEnd(run, 1 / 60); assert.notDeepEqual(copy(room), then, 'the dungeon went on');
  const again = replay(copy(run.record())); assert.deepEqual(copy(again.fight.room), then); assert.deepEqual(state(again.fight), state(run.fight));
});
test('the engine has one version number', () => assert.equal(ENGINE, read('package.json').version));
test('what does not exist is named, with what does', () => {
  assert.throws(() => battle({ version:'v99' }), /"v99".*v1, v2/); assert.throws(() => battle({ knights:['bob'] }), /knight called "bob".*thorin/); assert.throws(() => battle({ monsters:['constructor'] }), /monster called "constructor".*ashmaw/);
  assert.throws(() => battle({ version:'v1', metrics:METRICS }), /not both/); assert.throws(() => play({ metrics:METRICS }), /"metrics"/); assert.throws(() => replay({}), /not a recorded fight/);
});
