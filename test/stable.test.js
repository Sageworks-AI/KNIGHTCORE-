// What docs/stable.md promises is what the code has: the exports, the fields of events, the shape of what is saved, and the released versions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FLOORS, VERSIONS, buildDungeon, createLife, createWaypoints, play } from 'night-core-engine';

const text = readFileSync(new URL('../docs/stable.md', import.meta.url), 'utf8'), part = head => { const i = text.indexOf(head); assert(i >= 0, head); return text.slice(i + head.length).split(/\n## |\nFrom `/)[0]; };
const rows = s => s.split('\n').filter(l => /^\| `/.test(l)).map(l => l.split('|').slice(1, -1).map(c => [...c.matchAll(/`([^`]+)`/g)].map(m => m[1])));
const exported = f => [...readFileSync(new URL('../' + f, import.meta.url), 'utf8').matchAll(/^export (?:\{([^}]+)\}|(?:async )?(?:function|const|class) (\w+))/gm)].flatMap(m => m[1] ? m[1].split(',').map(s => s.trim().split(' as ').pop()) : m[2]);

for (const f of ['index.js', 'view-3d/index.js', 'view-svg/index.js']) test(`${f} exports what is promised, and nothing else`, () => assert.deepEqual(exported(f).sort(), rows(part(`From \`${f}\`:`)).map(r => r[0][0]).sort()));
test('package.json leads to the same three files', async () => {
  const { exports:E, private:P } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url))); assert.equal(P, true); assert.deepEqual(E, { '.':'./index.js', './view-3d':'./view-3d/index.js', './view-svg':'./view-svg/index.js', './package.json':'./package.json' });
  assert.deepEqual(Object.keys(await import('night-core-engine')).sort(), exported('index.js').sort()); assert.deepEqual(Object.keys(await import('night-core-engine/view-svg')).sort(), exported('view-svg/index.js').sort());
});
test('the released versions are those listed', () => assert.deepEqual(VERSIONS.map(v => v.id), [...part('## Released versions of the fight').split('\n').find(l => l.startsWith('`v')).matchAll(/`(v\d+)`/g)].map(m => m[1])));

test('what a fight says and shows has the promised fields', () => {
  const want = new Map(rows(part('## Events of a fight')).map(([[n], f]) => [n, f])), seen = new Set(), fields = [...part('## A fight, to read').matchAll(/`([^`]+)`/g)].map(m => m[1]); assert(want.size > 10);
  for (const [knights, monsters] of [[['thorin', 'sigrid', 'kara'], ['ashmaw']], [['sigrid', 'freya', 'eira'], ['loom', 'silt', 'squall']]]) for (const version of ['v1', 'v6']) {
    const { fight, step } = play({ knights, monsters, seed:3, version }); let blows = 0; for (const k of ['units', 'events', 'time', 'over', 'room', 'height']) { assert(k in fight, k); assert(fields.includes(k) || fields.includes(`fight.${k}`), k); }
    for (let i = 0; i < 9000 && !fight.over; i++) {
      step(); for (const e of fight.events.splice(0)) { for (const k of ['type', 'at', 'u']) assert(e[k] !== undefined, `${e.type}: ${k}`); if (want.has(e.type)) { seen.add(e.type); for (const k of want.get(e.type)) assert(k in e, `${e.type}: ${k}`); } }
      if (i % 60) continue; for (const u of fight.units) { for (const k of ['def', 'side', 'x', 'y', 'z', 'dir', 'r', 'life', 'max', 'aura', 'alive', 'act', 'guardAt']) assert(k in u && fields.includes(k), k); for (const k of ['id', 'name', ...(u.def.cls ? ['cls', 'el', 'weapon'] : ['els'])]) assert(k in u.def && fields.includes(k), k); if (u.act) { blows++; assert(u.act.t >= 0); for (const k of ['range', 'wind', 'time', 'shape', 'id']) assert(k in u.act.sk && fields.includes(k), `${u.def.id} ${u.act.sk.id}: ${k}`); } }
    } assert(blows);
  }
  assert.deepEqual([...want.keys()].filter(k => !seen.has(k)), [], 'every promised event was heard');
});
test('what a dungeon says and saves has the promised fields', () => {
  const want = new Map(rows(part('## Events of a dungeon')).map(([[n], f]) => [n, f])), life = createLife(buildDungeon(43, FLOORS), { version:'v1' }), ways = createWaypoints(life), seen = new Set(); let odd = null;
  life.listen(e => { if (!want.has(e.type)) odd = e.type; seen.add(e.type); for (const k of ['at', ...want.get(e.type) || []]) if (!(k in e)) odd = `${e.type}: ${k}`; }); for (let i = 0; i < 700 && seen.size < want.size; i++) life.step(0.5);
  assert.equal(odd, null); assert(seen.size > 6, [...seen].join()); const keys = s => part('## Data you may keep').split('\n').find(l => l.includes(s)).match(/`\{ ([^}]+) \}`/)[1].split(', ');
  assert.deepEqual(Object.keys(ways.save()), keys('ways.save()')); assert.deepEqual(Object.keys(play({ knights:['kara'], monsters:['loom'] }).record()), keys('run.record()').filter(k => k !== 'packs'));
});
