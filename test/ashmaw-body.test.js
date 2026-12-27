// The body of Ashmaw as it is drawn: feet where the fight puts them, a head within reach when it should be, and nothing that snaps.
import test from 'node:test'; import assert from 'node:assert/strict';
import { ASHMAW } from '../core/ashmaw.js'; import { battle } from '../core/battle.js'; import { byId } from '../core/roster.js'; import { Vector3, bodies } from '../tools/small-three.js';

const { make } = await bodies(), { poseOf } = await import('../view-3d/ashmaw.js'), DT = 1 / 60, at = o => { const v = new Vector3(); o.getWorldPosition(v); return v; };
const body = (rnd = Math.random) => { Math.random = () => 0.37; const f = make(byId.ashmaw, { size:1.6 }); Math.random = rnd; const b0 = f.body.children[0]; return { f, legs:['foreR', 'foreL', 'hindR', 'hindL'].map(id => f.limbs[id].g).map(u1 => { const l1 = u1.children.find(o => o.isGroup), ft = l1.children.find(o => o.isGroup); return [u1, l1, ft]; }), b0 }; };
const REST = { low:0, up:0, aim:0, paws:ASHMAW.legs.paws.map(([x, z]) => [x, 0, z]), open:false, still:false, fire:false, cock:0, brace:0, coil:false, knee:[0, 0, 0, 0], calm:true };
/** The body after two seconds in one posture. */
const hold = o => { const B = body(); for (let i = 0; i < 120; i++) B.f.pose({ drake:{ ...REST, ...o }, time:0, v:0, moving:0, calm:true, act:null }, DT); B.mouth = at(B.f.tip); return B; };

test('the postures can be told apart by where the head is', () => {
  const stand = hold({}), aim = hold({ low:1 }), open = hold({ low:1, open:true }), up = hold({ up:1 }), coil = hold({ coil:true }), kneel = hold({ knee:[1, 0, 0, 0] });
  assert(stand.mouth.y > 4.5); assert(aim.mouth.y < 2.6 && aim.mouth.y > 1.2, `aims from ${aim.mouth.y}`); assert(open.mouth.y < 1, 'a head on the floor'); assert(up.mouth.y > stand.mouth.y + 1.5 && up.mouth.y < 9); assert(Math.abs(coil.mouth.z) > 2 && coil.mouth.x < stand.mouth.x - 2); assert(kneel.mouth.y < stand.mouth.y - 1); assert(at(aim.b0).y < at(stand.b0).y - 0.6, 'the body goes down');
});
test('the neck aims where the fire goes', () => { for (const low of [0, 1]) for (const aim of [-0.7, -0.3, 0.3, 0.7]) { const B = hold({ low, aim }), hd = at(B.f.tip.parent), a = Math.atan2(B.mouth.z - hd.z, B.mouth.x - hd.x); assert(Math.abs(a - aim) < 0.06, `${aim} asked, ${a.toFixed(3)} drawn`); } });
test('feet stand where the fight puts them, in every posture', () => {
  for (const o of [{}, { low:1 }, { up:1 }, { coil:true }]) { const B = hold(o); B.legs.forEach(([, , ft], i) => { const p = at(ft), [x, , z] = REST.paws[i]; assert(Math.hypot(p.x - x, p.z - z) < 0.12 && p.y < 0.35, `${JSON.stringify(o)} leg ${i}: ${Math.hypot(p.x - x, p.z - z).toFixed(2)} m off, ${p.y.toFixed(2)} high`); }); }
  const down = hold({ low:1 }), knee = down.legs[0][1], up = hold({}).legs[0][1]; assert(at(knee).x - at(down.legs[0][0]).x > at(up).x - at(up.parent).x + 0.2 && at(knee).y < at(up).y - 0.2, `the front knees fold forward: ${at(knee).toArray()} ${at(up).toArray()}`);
});
test('nothing snaps through a whole fight', () => {
  const b = battle({ knights:['thorin', 'sigrid', 'kara'], monsters:['ashmaw'], seed:77, version:'v6' }), u = b.units.find(q => q.def.id === 'ashmaw'), { f, legs, b0 } = body(), all = legs.flat(); let was = null, worst = 0, drop = 0, kinds = new Set();
  while (!b.over && b.time < 90 && u.alive) { b.step(DT); for (const e of b.events) if (e.type === 'big') kinds.add(e.kind); b.events.length = 0; if (u.stop > 0) continue; f.root.position.set(u.x, 0, u.z); f.root.rotation.y = -u.dir; const a = u.act, sk = a?.sk;
    f.pose({ drake:poseOf(u, u, true), time:b.time, v:Math.hypot(u.vx, u.vz), moving:u.moving, calm:true, breath:!!u.breath, open:b.open(u), act:a ? { id:sk.id, move:sk.move, p:Math.min(1, a.t / sk.time), wind:sk.wind / sk.time, cuts:a.cuts, limbs:null, R:3, t:a.t, windT:sk.wind, time:sk.time } : null }, DT);
    const now = all.map(o => o.quaternion.clone()), y = b0.position.y; if (was) { now.forEach((q, i) => { worst = Math.max(worst, q.angleTo(was.now[i])); }); drop = Math.max(drop, Math.abs(y - was.y)); } was = { now, y }; }
  assert(kinds.size >= 3, 'a fight with big moves in it'); assert(worst < 15 * Math.PI / 180, `a leg turned ${(worst * 180 / Math.PI).toFixed(1)}° in one frame`); assert(drop < 0.06, `the body moved ${drop.toFixed(3)} in one frame`);
});
