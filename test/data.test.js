import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tables } from '../tools/export-data.js';

for (const [name, table] of Object.entries(tables)) test(`data/${name} matches core (if not: node tools/export-data.js)`, () =>
  assert.deepEqual(JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url))), JSON.parse(JSON.stringify(table))));
