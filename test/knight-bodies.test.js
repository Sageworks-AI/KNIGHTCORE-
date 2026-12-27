// Heavy knights are slow because of what they weigh, and the bodies on the screen stand, bend and step as one.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { battle } from '../core/battle.js'; import { centre, hull, margin } from '../core/body.js'; import { BODIES, bonesOf, clocksOf, cutClock, leapOf } from '../core/knight-bodies.js'; import { METRICS } from '../core/metrics.js';
import { BASICS, CHAINS, GUARDS, KNIGHTS, STYLE, activesOf, basicOf, byId, strikeOf } from '../core/roster.js'; import { cutsOfAll, tables } from '../tools/compare-clocks.js'; import { Vector3, bodies } from '../tools/small-three.js';

const { make } = await bodies(); let seed = 7; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;      // figures start their walk anywhere, and here always in the same places
const DT = 1 / 60, ids = cls => KNIGHTS.filter(k => k.cls === cls).map(k => k.id), body = id => make(byId[id], { tall:METRICS.bodies[id].tall }), spot = (o, x = 0, y = 0, z = 0) => { o.updateWorldMatrix(); return new Vector3(x, y, z).applyMatrix4(o.matrixWorld); };
const wide = id => ({ heavy:1.28, middle:1, light:0.84 })[byId[id].cls], ball = (f, id, i) => spot(f.rig.legs[i].f, 0.085 * wide(id), -0.05).toArray();
/** One knight and a post, moved by the rules, with the body that is drawn for it. */
function alone(id) {
  const fight = battle({ demo:true, seed:5, version:'v3' }), u = fight.add(byId[id], 'knights', 0, 0), f = body(id); fight.add({ id:'post', life:1e6, armour:0, dodge:0, r:0.3 }, 'monsters', 2, 0); u.dir = 0; u.aura = 100;
  const step = (o = {}) => { u.rest = 99; fight.step(DT); const S = u.slide, sk = u.act?.sk; f.root.position.set(u.x, u.y, u.z); f.root.rotation.y = -u.dir; if (u.stop > 0) return;
    f.pose({ joined:true, guard:u.guardAt, feet:u.feet, time:fight.time, v:S ? Math.min(6, 2 * S.t / S.over * Math.hypot(S.x, S.z)) : 0, fwd:S ? Math.cos(S.a - u.dir) : 0, lat:S ? Math.sin(S.a - u.dir) : 0, y:u.y, slide:S ? { left:S.t, far:Math.hypot(S.x, S.z) * S.over, fast:!!S.fast } : null, flight:sk?.leap ? sk.leap.to - sk.leap.from : 0,
      act:u.act ? { id:sk.id, low:sk.low, move:sk.move, p:Math.min(1, u.act.t / sk.time), wind:sk.wind / sk.time, cuts:u.act.cuts, t:u.act.t, windT:sk.wind, time:sk.time } : null, ...o }, DT); };
  return { fight, u, f, step };
}

test('the bones are those that are drawn', () => { for (const { id } of KNIGHTS) { const { rig:R, k } = body(id), B = bonesOf(id), near = (a, b, what) => assert(Math.abs(a - b) < 1e-9, `${id}: ${what} is drawn ${a} and written ${b}`), y = o => -o.position.y * k;
  near(y(R.legs[0].k), B.thigh, 'thigh'); near(y(R.legs[0].f), B.shank, 'shank'); near(y(R.arms[0].e), B.upper, 'upper arm'); near(-(R.arms[0].h.position.y + 0.03) * k, B.fore, 'forearm'); near((R.arms[0].a.position.y + R.torso.position.y + 0.04) * k, B.trunk, 'trunk'); } });
test('heavy knights have slower arms and lower jumps, and only weight says so', () => {
  const quarter = Math.PI / 2; for (const h of ids('heavy')) for (const l of ids('light')) { assert(clocksOf(h).arm(0, quarter, 'in') > clocksOf(l).arm(0, quarter, 'in') * 1.2); assert(clocksOf(h).foot(0.6) > clocksOf(l).foot(0.6)); assert(leapOf(h).high < leapOf(l).high * 0.7); assert(leapOf(h).fold < leapOf(l).fold); }
  assert.equal(new Set(KNIGHTS.map(k => BODIES[k.id].vigour)).size, 1, 'everybody is as strong for their size');
});
test('the clocks of a cut run from the hips to the blade', () => { const all = cutsOfAll(); assert.equal(all.length, KNIGHTS.reduce((n, d) => n + STYLE[d.id].basics.length + CHAINS[d.id].beats.length, 0)); for (const { body:B } of all) { B.links.forEach((l, i) => { assert(l[2] > l[1]); if (i) assert(l[1] >= B.links[i - 1][1] - 1e-9 && l[2] >= B.links[i - 1][2] - 1e-9); }); assert(B.lands > B.ready && B.whole > B.lands); } assert.equal(cutClock('sigrid', BASICS.thrust.cut).links.length, 3); });
test('the tables in the document are those of the tool', () => { const doc = readFileSync(new URL('../docs/10-connected-body.md', import.meta.url), 'utf8'), t = tables(); assert(doc.includes(t.cuts) && doc.includes(t.leaps), 'run node tools/compare-clocks.js and put its tables in the document'); });

// ── what is drawn ──
/** The centre of gravity, worked out again from the joints as they are drawn. */
function gravity(f, id) {
  const P = BODIES[id], S = P.share, { torso, head, arms, legs } = f.rig, on = (a, b, s) => { const p = spot(a), q = spot(b); return [p.x + (q.x - p.x) * s, p.y + (q.y - p.y) * s, p.z + (q.z - p.z) * s]; }, k = f.k, trunk = P.bones.trunk;
  return centre([{ m:P.m.head, p:spot(head, 0, 0.14).toArray() }, { m:P.m.trunk, p:spot(torso, 0, (trunk * (1 - S.trunk[1])) / k - 0.18).toArray() }, ...arms.flatMap((A, i) => [{ m:P.m.upper, p:on(A.a, A.e, S.upper[1]) }, { m:P.m.fore, p:on(A.e, A.h, S.fore[1]) }, { m:P.m.hand, p:spot(A.h).toArray() }, ...(P.held[i] ? [{ m:P.held[i].mass, p:i && byId[id].shield ? spot(A.e, 0, -0.16, -0.1).toArray() : spot(A.h, P.held[i].at / k).toArray() }] : [])]),
    ...legs.flatMap(L => [{ m:P.m.thigh, p:on(L.a, L.k, S.thigh[1]) }, { m:P.m.shank, p:on(L.k, L.f, S.shank[1]) }, { m:P.m.foot, p:spot(L.f).toArray() }])]).p;
}
const soles = (f, id) => hull(f.rig.legs.flatMap(L => [[-0.085, -1], [0.17, -1], [0.17, 1], [-0.085, 1]].map(([x, z]) => { const p = spot(L.f, x * wide(id), -0.05, z * 0.0675 * wide(id)); return [p.x, p.z]; })));
test('whoever stands still has their weight over their feet, in every guard and with either foot in front', () => {
  for (const { id } of KNIGHTS) for (const guard of Object.keys(GUARDS)) for (const feet of [null, { lead:'right', deg:35 }, { lead:'left', deg:80 }]) { const f = body(id); f.root.position.set(3, 0, -2); f.root.rotation.y = 0.8; for (let i = 0; i < 100; i++) f.pose({ joined:true, guard, feet, time:i * DT }, DT); const c = gravity(f, id), m = margin(soles(f, id), [c[0], c[2]]); assert(m > 0.02, `${id} in ${guard}, ${feet?.lead}: ${m.toFixed(3)} m`); }
});
test('the codex still says which foot is in front', () => { for (const { id } of KNIGHTS) { const f = body(id), ahead = () => ball(f, id, 0)[0] - ball(f, id, 1)[0]; for (const [lead, way] of [['right', 1], ['left', -1], ['right', 1]]) { for (let i = 0; i < 60; i++) f.pose({ joined:true, guard:'middle', feet:{ lead, deg:35 }, time:i * DT }, DT); assert(ahead() * way > 0.2, `${id}, ${lead}`); } } });

const cutsOf = d => [...STYLE[d.id].basics.map(b => basicOf(d, b)), ...CHAINS[d.id].beats.map((b, i) => strikeOf(d, i)), ...activesOf(d).filter(s => s.shape !== 'self' && s.shape !== 'ally')];
for (const d of KNIGHTS) test(`${d.name}: in no cut does a foot slide, or a knee bend the wrong way`, () => {
  for (const sk of cutsOf(d)) {
    const { fight, u, f, step } = alone(d.id), plain = body(d.id); for (let i = 0; i < 30; i++) step(); fight.use(u, sk); let was = [null, null], stood = 0;
    for (let i = 0; i < (sk.time + 0.5) * 60; i++) {
      step(); if (u.stop > 0) continue; const now = f.link.now, held = f.link.now.on === 1; f.rig.legs.forEach((L, k) => { const bend = -L.k.rotation.z * 180 / Math.PI; assert(bend > -0.01 && bend < 142.01 || !held, `${sk.name}: knee at ${bend}`); });
      now.feet?.forEach((q, k) => { const p = ball(f, d.id, k), on = held && !q.step && !now.whole; if (on) { stood++; assert(Math.abs(p[1]) < 0.012, `${sk.name}: a foot that stands is ${p[1].toFixed(3)} m up`); if (was[k]) assert(Math.hypot(p[0] - was[k][0], p[2] - was[k][2]) < 0.004, `${sk.name}: a foot slid ${Math.hypot(p[0] - was[k][0], p[2] - was[k][2])} m`); } was[k] = on ? p : null; });
    }
    assert(stood > 20, sk.name);
  }
});
test('the arms point where the cut says, whatever the trunk does', () => { for (const d of KNIGHTS) { const a = body(d.id), b = body(d.id), c = d.id === 'freya' ? 1 : 0, cut = BASICS.level.cut, act = t => ({ cuts:[{ ...cut, hand:c ? 'both' : 'R' }], t, windT:0.3, time:0.8, p:t / 0.8, wind:0.375 }), way = f => { const p = spot(f.rig.arms[0].h), q = spot(f.rig.arms[0].h, 1); return q.sub(p).normalize(); }; let most = 0;
  for (let i = 0; i < 48; i++) { for (const [f, joined] of [[a, true], [b, false]]) f.pose({ joined, guard:'side', time:0, act:act(i * DT) }, DT); most = Math.max(most, Math.abs(a.rig.torso.rotation.y - b.rig.torso.rotation.y)); assert(way(a).dot(way(b)) > 1 - 1e-9, d.id); } assert(most > (c ? 0.005 : 0.02) && most < 0.32, `${d.id}: the trunk answers with ${most}`); assert.equal(b.link, undefined); } });
