// The same seeds must always give the same fights and the same maps. Never regenerate data/golden.json to make this pass.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { goldenFight, goldenMap } from '../tools/golden.js';

const golden = JSON.parse(readFileSync(new URL('../data/golden.json', import.meta.url)));
const plain = o => JSON.parse(JSON.stringify(o));

test('the record holds eight fights and three maps', () => { assert.equal(golden.fights.length, 8); assert.equal(golden.maps.length, 3); });
for (const f of golden.fights) test(`fight: ${f.knights} v ${f.monsters}, seed ${f.seed}`, () => assert.deepEqual(plain(goldenFight(f.knights, f.monsters, f.seed)), f));
for (const m of golden.maps) test(`map: seed ${m.seed}`, () => assert.deepEqual(plain(goldenMap(m.seed)), m));
