// Packs (core/packs.js): content from outside comes in the same way as ours, wrong entries are told in plain words, and nothing leaks from one pack to another.
import test from 'node:test';
import assert from 'node:assert/strict';
import { battle } from '../core/battle.js';
import { FLOORS } from '../core/floors.js';
import { buildDungeon } from '../core/layers.js';
import { createLife } from '../core/life.js';
import { groundIn, wallsIn } from '../core/looks.js';
import { blocksOf, furnish } from '../core/objects.js';
import { CORE, castOf, definePack } from '../core/packs.js';
import { play, replay } from '../core/play.js';
import { KNIGHTS, MONSTERS } from '../core/roster.js';
import { VERSIONS } from '../core/versions.js';
import mill from '../examples/first-pack/pack.js';
import { bodies } from '../tools/small-three.js';

const rowan = { id:'rowan', name:'Rowan', el:'nature', weapon:'Greatsword' }, bell = { id:'bell', name:'Bell', like:'cairn' };
const pack = o => definePack({ id:'mine', name:'Mine', version:'1.0.0', ...o });
const state = f => JSON.stringify([f.time, f.units.map(u => [u.def.id, u.x, u.z, u.life, u.aura])]);
const until = (f, sec = 200) => { while (!f.over && f.time < sec) f.step(1 / 60); return f; };

test('the example pack fights to an end in every version of the rules', () => {
  for (const { id:version } of VERSIONS) { const f = until(battle({ packs:[mill], knights:['first-pack:wenna', 'sigrid'], monsters:['first-pack:quern'], seed:3, version })); assert.ok(f.over, version); assert.ok(f.units.every(u => Number.isFinite(u.x + u.z + u.life)), version); }
});
test('a knight of four words and a monster of three fight in every version', () => {
  const p = pack({ knights:[rowan], monsters:[bell] }); for (const { id:version } of VERSIONS) assert.ok(until(battle({ packs:[p], knights:['mine:rowan'], monsters:['mine:bell'], seed:5, version })).over, version);
});

test('ours are a pack as well, and a pack handed in changes no fight that does not name it', () => {
  assert.deepEqual(Object.keys(CORE.ids), [...KNIGHTS, ...MONSTERS].map(d => d.id)); assert.equal(CORE.floors, FLOORS);
  for (const { id:version } of VERSIONS) { const o = { knights:['thorin', 'kara'], monsters:['loom', 'coil'], seed:9, version }, a = battle(o), b = battle({ ...o, packs:[mill] }); for (let i = 0; i < 900; i++) { a.step(1 / 60); b.step(1 / 60); } assert.equal(state(a), state(b), version); }
});
test('two packs with the same names fight side by side', () => {
  const other = definePack({ id:'other', name:'Other', version:'2.0.0', knights:[{ ...rowan, el:'ice', weapon:'Dual blades', body:{ tall:1.6 } }] }), p = pack({ knights:[rowan] });
  const f = battle({ packs:[p, other], knights:['mine:rowan', 'other:rowan'], monsters:['cairn'], seed:2, version:'v6' }), [a, b] = f.units; assert.equal(a.def.cls, 'heavy'); assert.equal(b.def.cls, 'middle'); assert.equal(f.M.bodies['other:rowan'].tall, 1.6); assert.ok(until(f).over);
  assert.throws(() => battle({ packs:[p, pack({ name:'Again' })], knights:[], monsters:[] }), /Two packs are called "mine" \(Mine 1\.0\.0 and Again 1\.0\.0\)/);
});
test('nothing is kept between fights', () => { battle({ packs:[pack({ knights:[rowan] })], knights:['mine:rowan'], monsters:['loom'] }); assert.throws(() => battle({ knights:['mine:rowan'], monsters:['loom'] }), /mine:rowan/); });

test('a record names its packs, and a replay without them says which', () => {
  const run = play({ packs:[mill], knights:['first-pack:wenna'], monsters:['first-pack:quern'], seed:4, version:'v6' }); run.advance(8); const saved = JSON.parse(JSON.stringify(run.record())); assert.deepEqual(saved.packs, [{ id:'first-pack', version:mill.version }]);
  assert.equal(state(replay(saved, { packs:[mill] }).fight), state(run.fight)); assert.throws(() => replay(saved), /the pack "first-pack" 1\.0\.0, which was not handed in/);
  const newer = definePack({ id:'first-pack', name:'Newer', version:'2.0.0', knights:[{ ...rowan, id:'wenna' }] }); assert.throws(() => replay(saved, { packs:[newer] }), /"first-pack" 1\.0\.0, but the one handed in is 2\.0\.0/);
  assert.equal(play({ knights:['thorin'], monsters:['loom'] }).record().packs, undefined);
});
test('a fight in a room of a pack is recorded with the room, and played again there', () => {
  const D = buildDungeon(43, mill.floors), room = D.floors[1].rooms[2], run = play({ packs:[mill], knights:['first-pack:wenna'], monsters:['coil'], seed:6, room, version:'v6' }); run.advance(5);
  const again = replay(JSON.parse(JSON.stringify(run.record())), { packs:[mill] }).fight; assert.equal(state(again), state(run.fight)); assert.equal(wallsIn(again.room.look).label, 'Wet boards'); assert.equal(groundIn(again.room.look).label, 'Green brick');
});

test('a dungeon of its floors has its looks, roofs, objects, traps and monsters, on new pages too', () => {
  const D = buildDungeon(42, mill.floors); D.rooms.forEach(r => furnish(r)); const [loft, race] = D.floors, all = k => D.rooms.flatMap(r => (r[k] || []).map(o => o.of).filter(Boolean));
  assert.ok(loft.rooms.every(r => r.roof.of === 'first-pack:millcap')); assert.ok(race.rooms.every(r => wallsIn(r.look).label === 'Wet boards')); assert.ok(all('objects').includes('first-pack:sacks')); assert.ok(all('traps').includes('first-pack:paddle'));
  const sacks = D.rooms.flatMap(r => (r.objects || []).filter(o => o.of).map(o => blocksOf(r, o)))[0]; assert.equal(sacks.length, 3);
  const life = createLife(D, { knights:['first-pack:wenna', 'sigrid', 'kara'], version:'v6' }), was = D.rooms.length; let fell = 0; for (let i = 0; i < 60 * 200; i++) { life.step(1 / 60); for (const e of life.events.splice(0)) if (e.type === 'fell') fell++; }
  assert.ok(life.actors.some(a => a.def.id === 'first-pack:quern')); assert.ok(fell > 0); assert.ok(D.rooms.length > was, 'pages grew'); assert.ok(D.rooms.at(-1).look.walls);
  assert.throws(() => createLife(buildDungeon(43), { monsters:['first-pack:quern'] }), /Hand in the pack it is from/);
});
test('a plan written by hand may name the content of packs that are handed in with it', () => {
  const plan = [{ ...FLOORS[0], lives:['first-pack:quern'], objects:['first-pack:sacks'] }], D = buildDungeon(7, plan, { packs:[mill] }); assert.ok(createLife(D).actors.some(a => a.def.id === 'first-pack:quern')); assert.throws(() => buildDungeon(7, plan), /Floor 1, The Square/);
});

/** Every kind of mistake: the entry, and what is said about it. */
const K = o => ({ knights:[{ ...rowan, ...o }] }), M = o => ({ monsters:[{ ...bell, ...o }] }), skill = o => ({ id:'own', name:'Own', shape:'arc', range:[0, 3], power:20, ...o }), three = s => ({ element:[{ id:'p', name:'P' }, s, skill({ id:'b' }), skill({ id:'c' })] }), hit = (id, o) => ({ id, name:id, shape:'arc', range:[0, 3], el:0, wind:0.5, time:1.2, power:20, ...o });
const MISTAKES = {
  'no version':[{ version:undefined }, /The pack: it needs a version/], 'a bad id':[{ id:'core' }, /not "core", which is ours/], 'an unknown word':[K({ colour:'red' }), /Knight "rowan": "colour" is not a word it knows\. It may have .*weapon/], 'no name':[K({ name:undefined }), /Knight "rowan": it needs a name/],
  'the same id twice':[{ knights:[rowan, rowan] }, /this id is there twice/], 'a weapon':[K({ weapon:'Spoon' }), /weapon is "Spoon"\. Choose from Greatsword/], 'an element':[K({ el:'steam' }), /el is "steam"\. Choose from .*fire/], 'like nobody':[K({ like:'nobody' }), /like is "nobody"\. Choose from .*thorin/], 'like in a circle':[{ knights:[{ id:'a', name:'A', like:'b' }, { id:'b', name:'B', like:'a' }] }, /not in a circle/],
  'a class that is not its weapon’s':[K({ cls:'light' }), /a Greatsword is heavy\. Leave cls out/], 'a guard nothing leads to':[K({ style:{ home:'side', basics:['shoulder', 'back', 'rise'] } }), /the basic "rise" starts in the guard "tail", and nothing this knight does leads there/], 'an unknown basic':[K({ style:{ basics:['jab'] } }), /a basic is "jab"\. Choose from fall/],
  'a technique with a skill it lacks':[K({ tech:{ name:'T', says:'t', pattern:['sweep', 'nothing', 'split'] } }), /technique: it names the skill "nothing", which this knight does not have\. It has gather, sweep, split, around/], 'reach over the class':[K(three(skill({ range:[0, 7] }))), /skill "own": it reaches 7 m\. Heavy knights reach 5\.5 m at most/],
  'a swift knight without a dash':[K({ weapon:'Long thin blade', ...three(skill({ range:[0, 4] })) }), /reaches 4 m\. Light knights reach 2 m at most, or 5\.5 m if the skill has a dash/], 'a blow that lands after its end':[K(three(skill({ wind:2, time:1 }))), /wind, the seconds before it lands, is 2\. It is more than 0 and less than time, which is 1/], 'a shape':[K(three(skill({ shape:'star' }))), /shape is "star"\. Choose from arc, line, ring/],
  'too few skills':[K({ element:[skill()] }), /element is a list of four/], 'a chain':[K({ chain:{ name:'C', beats:[{ cut:{ roll:0 } }, { cut:{ roll:0, from:90, to:-90 } }] } }), /chain, beat 1: the cut needs from, in degrees/], 'a height':[K({ body:{ tall:4 } }), /body: tall is 4\. It is a number from 1\.2 to 2\.6/], 'a colour':[K({ body:{ colours:['red'] } }), /body\.colours is a list of up to three colours like "#7ab8a0"/],
  'a monster that says too little':[{ monsters:[{ id:'bell', name:'Bell' }] }, /Monster "bell": it says nothing about .*els, core.*say like:"loom"/], 'too few attacks':[M({ attacks:[hit('a')] }), /attacks is a list of three/], 'a limb it does not have':[M({ beast:{ basics:['sting'] } }), /the basic "sting" (needs a|is)|a basic is "sting"/], 'attacks with the same id':[M({ attacks:[hit('a'), hit('a'), hit('c', { el:2 })] }), /a is there twice/],
  'walls':[{ looks:[{ id:'l', walls:'jelly' }] }, /Look "l", walls: it is "jelly"\. Choose from brick/], 'a wall that does not build':[{ looks:[{ id:'l', walls:{ color:1, build:() => { throw new Error('oh'); } } }] }, /build does not work: oh/], 'a roof':[{ roofs:[{ id:'r', like:'sky' }] }, /Roof "r": like is "sky"\. Choose from spire/], 'a roof that comes down again':[{ roofs:[{ id:'r', like:'tent', climb:q => Math.sin(q * 3) }] }, /climb goes from 0 to 1 and never down/],
  'an object where it cannot be':[{ objects:[{ id:'o', like:'urn', on:['roof'] }] }, /on is "roof"\. A urn may be on corner, wall/], 'a trap without a warning':[{ traps:[{ id:'t', like:'blade', warn:0 }] }, /Trap "t": warn is 0\. It is a number from 0\.6 to 5/], 'a floor nobody lives on':[{ floors:[{ id:'f', name:'F', lives:['ghost'] }] }, /Floor 1, F: .*lives/]
};
for (const [name, [entry, says]] of Object.entries(MISTAKES)) test(`a mistake is told in words: ${name}`, () => assert.throws(() => pack(entry), says));
test('all mistakes of a pack are told at once, a line for each', () => assert.throws(() => pack({ knights:[{ ...rowan, weapon:'Spoon' }], monsters:[{ id:'bell', name:'Bell' }], looks:[{ id:'l', walls:'jelly' }] }), e => { const L = e.message.split('\n'); assert.equal(L[0], 'The pack "mine" has 3 mistakes.'); assert.equal(L.length, 4); return true; }));
test('one wrong thing in an entry does not hide the others', () => {
  const lines = o => { try { pack(o); } catch (e) { return e.message.split('\n').slice(1); } return []; }, has = (L, ...R) => { assert.equal(L.length, R.length, L.join('\n')); for (const r of R) assert.ok(L.some(l => r.test(l)), String(r)); };
  has(lines({ knights:[{ ...rowan, weapon:'Spoon', el:'steam', body:{ tall:5 } }] }), /weapon is "Spoon"/, /el is "steam"/, /tall is 5/);
  has(lines({ monsters:[{ id:'b', name:'B', els:['fire', 'mud'], life:-1 }] }), /it says nothing about/, /one of els is "mud"/, /life is -1/);
  has(lines({ objects:[{ id:'o', like:'urn', build:() => [{ x:0, y:0, z:0, w:1, h:1, d:1, tint:0.1, shape:'ball', paint:'gold' }] }] }), /has the shape "ball"\. Choose from box, column/, /has the paint "gold"\. Choose from pale/);
  has(lines({ objects:[{ id:'o', like:'urn', build:() => [{ x:0 }] }] }), /Some have no y, z, w, h, d, tint/, /shape undefined|has the shape/);
  has(lines({ floors:[{ id:'f', name:'F', lives:['loom', 'ghost'], roof:'dome2', looks:'fog', objects:['sofa'] }] }), /"ghost" is not/, /roof is "dome2".*a wish: \{ vault/, /looks is "fog"\. It is \{ walls, ground, light \}/, /"sofa" is not/);
  has(lines({ looks:[{ id:'l' }], floors:[{ id:'f', name:'F', lives:['loom'], looks:'fog' }, { id:'g', name:'G', lives:['loom'], looks:{ walls:'jam', ground:'flag', light:'torch' } }] }), /or one by name: mine:l/, /looks\.walls is "jam"\. Choose from brick/);
});
test('a rail may run along a whole wall, and a passive may have two rules', () => pack({ looks:[{ id:'l', walls:{ color:1, build:(rng, long) => [{ x:long / 2, y:1, z:0.1, w:long, h:0.2, d:0.1, tint:0 }] } }], ...K({ ether:[{ id:'p', name:'P', low:1.2, leech:0.1 }, skill()] }) }));
test('whoever is asked for without the name of its pack is found in the message', () => { const p = pack({ knights:[rowan] }); assert.throws(() => battle({ packs:[p], knights:['rowan'], monsters:['loom'] }), /Do you mean mine:rowan\?/); assert.throws(() => createLife(buildDungeon(7), { packs:[p], knights:['rowan'] }), /Do you mean mine:rowan\?/); });
test('a basic that starts where no basic ends is still used', () => {
  const p = pack(K({ style:{ home:'high', basics:['fall', 'back', 'level', 'rise', 'legs'] } })); let n = 0;
  for (let seed = 1; seed < 7; seed++) { const b = battle({ packs:[p], knights:['mine:rowan'], monsters:['cairn'], seed }), use = b.use.bind(b); b.use = (u, sk) => { if (sk.basic === 'legs' && !sk.riposte) n++; return use(u, sk); }; for (let i = 0; i < 3600 && !b.over; i++) b.step(1 / 60); }
  assert.ok(n > 0);
});
test('packs is a list of what definePack gave back', () => { assert.throws(() => castOf([{ id:'raw' }]), /what definePack gave back/); assert.throws(() => battle({ packs:mill, knights:[], monsters:[] }), /packs is a list/); });

test('a body is borrowed in its own size and colours, or made by a function that keeps to the contract', async () => {
  const { make } = await bodies(), st = { time:0, moving:1, v:2, fwd:1, lat:0, hurt:0, fallen:0 }, [w, q] = [mill.knights[0], mill.monsters[0]];
  const f = make(w, { tall:w.kit.tall }); f.pose(st, 1 / 60); assert.equal(f.tint, '#1f9fd0'); assert.ok(f.blades.length && f.limbs.length);
  const g = make(q, { size:1.5 }); for (let i = 0; i < 30; i++) g.pose({ ...st, time:i / 30, act:{ p:i / 30, wind:0.5, move:'cleave', limbs:['foreR'], cuts:[] } }, 1 / 30); assert.equal(g.k, 1.5); assert.ok(g.tip && g.body && g.height > 2);
  const broken = pack({ monsters:[{ ...bell, body:{ make:() => ({ pose() {} }) } }] }).monsters[0]; assert.throws(() => make(broken, {}), /The body of mine:bell is not whole\. Its function gave back no root/);
});
