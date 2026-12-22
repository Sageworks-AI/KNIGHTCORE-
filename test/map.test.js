import test from 'node:test';
import assert from 'node:assert/strict';
import { buildField } from '../core/dungeon.js';
import { GROUNDS, PRESETS, WALLS } from '../core/looks.js';
import { fromWall, makeRoom, placeDoors, wallsOf } from '../core/room.js';
import { FLOOR, roomSvg } from '../view-svg/room.js';

const plain = svg => svg.replace(/pool\d+/g, 'pool');                    // gradient ids only have to differ on one page
const roomWith = (sides, look, seed = 5) => { const r = makeRoom({ sides, seed, look, outer:30 }); r.doors = placeDoors(r, [{ to:1, dx:5, dz:-3 }, { to:2, dx:-4, dz:4 }]); return r; };
const points = path => [...path.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(m => [+m[1], +m[2]]);

test('every preset draws, in rooms of 3 to 8 sides, and no two look the same', () => {
  for (let sides = 3; sides <= 8; sides++) {
    const all = PRESETS.map(p => plain(roomSvg(roomWith(sides, p.look))));
    for (const [i, s] of all.entries()) { assert(!/NaN|undefined|Infinity/.test(s), PRESETS[i].name); assert.equal(s.split('class="door"').length - 1, 2, `${PRESETS[i].name}: a doorway for each door`); }
    assert.equal(new Set(all).size, PRESETS.length);
  }
});
test('every wall and every ground changes the drawing, the flat ones too', () => {
  const look = { light:'moon', bright:1, walls:'brick', ground:'flag' };
  for (const [part, set] of [['walls', WALLS], ['ground', GROUNDS]]) assert.equal(new Set(Object.keys(set).map(k => plain(roomSvg(roomWith(6, { ...look, [part]:k }))))).size, Object.keys(set).length, part);
});
test('the same room gives the same drawing, and any light colour works', () => {
  const r = buildField(43).rooms[4]; assert.equal(plain(roomSvg(r)), plain(roomSvg(r))); assert(roomSvg(r, { ...r.look, light:'#12ab9f' }).includes('#12ab9f'));
});
test('ground stays inside the floor, and the room inside its place on the map', () => {
  for (const { look, name } of PRESETS) for (const sides of [3, 5, 8]) {
    const r = roomWith(sides, look), svg = roomSvg(r), floor = wallsOf(r, r.outer * FLOOR / r.radius), paths = [...svg.matchAll(/<path fill="#\w+" d="([^"]+)"/g)].map(m => m[1]), start = svg.indexOf('class="ground"'), next = svg.slice(start).match(/<path fill="#\w+" d="([^"]+)"/)[1];
    for (const [x, y] of points(next)) assert(floor.every(w => fromWall(w, x, y) > -0.02), name);
    for (const [x, y] of paths.flatMap(points)) assert(Math.hypot(x, y) < r.outer * 1.2, name);
  }
});
test('200 maps draw every room', () => { for (let seed = 1; seed <= 200; seed++) for (const r of buildField(seed).rooms.slice(0, 6)) assert(!/NaN|undefined/.test(roomSvg(r)), `seed ${seed} ${r.name}`); });
