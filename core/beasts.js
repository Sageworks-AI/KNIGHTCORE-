/* What monsters do with the metrics. battle.js calls these, and only when a fight is given metrics.
 *
 * LIMBS    plain attacks are made with whichever limb points at the foe, so a spider strikes behind itself without turning. measure.js gives the slice.
 * RHYTHM   plain attacks are most of it, and an element attack comes after every few.
 * FRENZY   life taken quickly, or a crowd, fills a meter that leaks. Full, the monster works through its sequence without rest, and is spent after it.
 * CULL     the pack picks the weakest knight. One marks it, they come from two sides, wait for each other, and strike together.
 * END      a blow that kills. It takes seconds to wind up, and a long time to come back. Step out of it, or hurt the monster enough to break it.
 */
import { bandsOf, grown, moveFor, sizeFor, sizeName, topOf } from './measure.js';

const D = 180 / Math.PI, turnTo = (u, v) => { const a = Math.atan2(v.z - u.z, v.x - u.x) - u.dir; return Math.atan2(Math.sin(a), Math.cos(a)) * D; };
export const isBeast = (b, u) => !!(b.M && b.M.beasts[u.def.id]);

/** A monster is born: its size, and what that does to the rest of it. size: to choose it, instead of leaving it to the seed. */
export function born(b, u, size) {
  const M = b.M, id = u.def.id, B = M.beasts[id], T = M.tempos[B.tempo], k = size || sizeFor(M.bodies[id], b.rand()), g = w => grown(M, k, w), s = u.stats;
  Object.assign(u, { size:k, sizeName:sizeName(M, k), top:topOf(M, u.def, k), beast:B, tempo:T, force:T.power * g('power') * M.balance[u.def.set], load:null, heat:0, frenzy:null, frenzyCool:0, spent:0, hunt:null, plain:0, endCool:B.end ? B.end.first : 1e9, broke:0, way:1 });
  u.r *= g('round'); if (!u.def.boss) u.life = u.max = Math.round(u.life * g('life'));
  u.stats = { ...s, speed:s.speed * T.walk * (M.ranks[u.def.rank] || 1) * g('speed'), dodge:Math.min(0.4, s.dodge * g('dodge')), burst:[s.burst[0] * T.rush, s.burst[1], s.burst[2] / T.rush], weight:u.def.boss || k > 1.45 ? 3 : s.weight };
  const reach = r => [r[0], r[1] * (r[1] < 5 ? g('reach') : 1)], fit = a => ({ ...a, range:reach(a.range), power:a.power * u.force });
  u.bands = bandsOf(M, id, k); u.hold = [u.hold[0] * g('reach'), u.hold[1] * g('reach')];
  u.attacks = u.def.attacks.map(fit); u.skills = B.skills.map(fit); u.end = B.end && k >= (B.end.from || 0) ? fit(B.end) : null;
}
/** How fast its attacks play, and its feet. */
export const strikePace = u => u.tempo.strike * grown(u.M, u.size, 'strike') * (u.frenzy ? u.M.frenzy.strike : 1);
export function walkPace(b, u, d) {
  if (u.def.cls) { const S = b.M.strides[u.def.cls]; return (d > 6 ? S.sprint : d < u.hold[1] ? S.circle : 1) * (u.life < u.max / 4 ? S.falter : 1); }
  const [circle, close, spent] = u.tempo.gears; return (u.spent > 0 ? spent : d > u.hold[1] + 1.5 ? close : circle) * (u.frenzy ? b.M.frenzy.walk : 1);
}
export const restAfter = (b, u, rest) => u.spent > 0 ? Math.max(rest, u.spent) : u.frenzy ? b.M.frenzy.rest : rest * u.tempo.rest;

/** A plain attack at this foe, by name, or null if none of its limbs can. */
function plain(b, u, name, t) { const sk = moveFor(b.M, u.def.id, name, turnTo(u, t), u.size, u.way *= -1); return sk && { ...sk, power:sk.power * u.force * (u.frenzy ? b.M.frenzy.power : 1) }; }
const named = (b, u, name, t) => b.M.moves[name] ? plain(b, u, name, t) : [...u.attacks, ...u.skills].find(a => a.id === name);
const can = (u, sk, d) => sk && !(u.cool[sk.id] > 0) && d >= sk.range[0] && d < sk.range[1] * (sk.dash ? 1.1 : 0.92);
const go = (b, u, sk) => { b.use(u, sk, true); return true; };

/** What next. Returns false when there is nothing to do but walk. */
export function decide(b, u, t, d) {
  if (u.spent > 0) return false; const M = b.M, high = b.high(u), H = u.hunt;
  if (u.frenzy) { const L = u.beast.frenzy; for (let n = 0; n < L.length; n++) { const sk = named(b, u, L[(u.frenzy.i + n) % L.length], t); if (can(u, sk, d)) { u.frenzy.i += n + 1; return go(b, u, sk); } } return false; }
  if (H && H.on === t && !H.go && b.time < H.by) return false;             // waiting for the others to be in place
  if (u.end && u.endCool <= 0 && d < u.end.range[1] * 0.8 && !(t.root > 0 || t.frozen > 0 || t.stagger > 0)) { u.endCool = u.end.cool; u.broke = 0; b.say('end', u, { on:t, sk:u.end }); return go(b, u, u.end); }
  if (!high && d > u.hold[1] + 0.3 && b.rand() > 0.03) return false;
  if (u.plain >= M.rhythm.basics) {
    const fuse = u.def.core === 'energy' && b.coreOn(u) ? 2 : 4, all = [...u.attacks.filter((a, i) => u.def.boss || i !== 2), ...u.skills], big = u.attacks[2];
    let list = all; if (u.def.boss) { const crowd = b.foes(u).filter(v => b.gap(u, v) < 2.6 && Math.abs(turnTo(u, v)) > 66).length; list = crowd ? [u.attacks[2], u.skills[1]] : [u.attacks[1], u.attacks[0], ...u.skills, u.attacks[1], u.attacks[3]]; }
    else if ((u.count + 1) % fuse === 0 && can(u, big, d)) list = [big];
    list = list.filter(a => can(u, a, d)); if (list.length) { u.plain = b.rand() < M.rhythm.again ? 1 : 0; u.count++; return go(b, u, list[Math.floor(b.rand() * list.length)]); }
  }
  const at = u.beast.basics.map(n => plain(b, u, n, t)).filter(sk => can(u, sk, d) && b.inside(u, sk, t));
  const near = at.filter(sk => sk.band === (d < u.bands.close ? 'close' : d < u.bands.mid ? 'mid' : 'far')), list = near.length ? near : at;
  if (!list.length) return false; u.plain++; return go(b, u, list[Math.floor(b.rand() * list.length)]);
}

/** Life was taken: the meter fills, and a killing blow that is being wound up may break. */
export function hurt(b, v, n) {
  const F = b.M.frenzy, E = b.M.ends; if (!v.alive || v.life <= 0) return;
  if (v.act && v.act.sk.execute && !v.act.done && (v.broke += n) > v.max * (v.def.boss ? E.breakBoss : E.break)) { b.say('endbroken', v); v.act = null; spend(b, v, E.spent); return; }
  if (v.frenzy || v.frenzyCool > 0 || v.spent > 0) return; v.heat += n / v.max / (v.def.boss ? F.atBoss : F.at);
  if (v.heat >= 1 && !(v.act && v.act.sk.execute) && !v.breath) { v.heat = 0; v.frenzy = { t:v.def.boss ? F.lastsBoss : F.lasts, i:0 }; v.rest = 0.35; v.load = null; if (v.act && !v.act.done) v.act = null; b.say('frenzy', v); }
}
export function spend(b, u, sec) { u.spent = sec; u.opened = Math.max(u.opened, sec); u.rest = Math.max(u.rest, sec); b.say('spent', u, { sec }); }

/** Every step, for every monster that is up. */
export function tend(b, u, dt) {
  const F = b.M.frenzy; u.endCool -= dt; u.spent = Math.max(0, u.spent - dt); u.frenzyCool = Math.max(0, u.frenzyCool - dt);
  const crowd = b.units.filter(v => v.alive && v.side !== u.side && v.lock === u).length - 2; u.heat = Math.max(0, u.heat * (1 - F.leak * dt) + Math.max(0, crowd) * F.crowd * dt * (u.heat > 0 ? 1 : 0));
  const a = u.act, t = u.lock; if (a && a.sk.execute && !a.done && t && t.alive && (a.sk.wind - a.t) / strikePace(u) > b.M.ends.fix) u.dir += Math.max(-2.2 * dt, Math.min(2.2 * dt, turnTo(u, t) / D));
  if (u.frenzy && (u.frenzy.t -= dt) <= 0 && !u.act && !u.breath) { u.frenzy = null; u.frenzyCool = F.cool; spend(b, u, F.spent); }
  if (u.hunt && (!u.hunt.on.alive || b.time > u.hunt.until)) u.hunt = null;
}

/** How weak a knight is, 0 to 1. */
export function weakness(b, k) {
  const W = b.M.cull.weigh, most = Math.max(...b.units.filter(u => u.side === k.side).map(u => u.max)), alone = !b.units.some(v => v !== k && v.alive && v.side === k.side && Math.hypot(v.x - k.x, v.z - k.z) < b.M.cull.near);
  return W.wounds * (1 - k.life / k.max) + W.frail * (1 - k.max / most) + (k.frozen > 0 || k.root > 0 || k.stagger > 0 || k.stain > 0 ? W.caught : 0) + (alone ? W.alone : 0);
}
/** The pack looks for its prey. Called whenever locks are looked at again. */
export function cull(b, K, M) {
  const C = b.M.cull, hunters = M.filter(m => m.hunt); 
  for (const H of new Set(hunters.map(m => m.hunt.pack))) if (!H.go) { const L = hunters.filter(m => m.hunt.pack === H); if (b.time > H.from && L.every(m => b.gap(m, H.on) < m.hold[1] + 0.8) || b.time > H.by) { H.go = true; for (const m of L) m.hunt.go = true; b.say('strike', L[0], { on:H.on, n:L.length }); } }
  if (hunters.length || b.time < (b.cullAt || 4) || K.length < 2) return;
  const prey = K.map(k => ({ k, w:weakness(b, k) })).sort((p, q) => q.w - p.w)[0], most = Math.min(C.hunters, Math.max(1, M.length - 1));
  const keen = M.filter(m => m.beast && m.beast.cull > 0 && !m.frenzy && !m.spent && !m.taunted && m.lock && prey.w - (m.lock === prey.k ? 0 : weakness(b, m.lock)) > (m.lock === prey.k ? 0 : C.margin / m.beast.cull)).sort((p, q) => q.beast.cull - p.beast.cull || b.gap(p, prey.k) - b.gap(q, prey.k)).slice(0, most);
  if (prey.w < C.margin || !keen.some(m => m.lock !== prey.k)) return;
  const pack = { on:prey.k, from:b.time + C.tell, by:b.time + C.tell + C.gather, go:keen.length < 2 }; b.cullAt = b.time + C.holds + C.wait;
  keen.forEach((m, i) => { m.lock = prey.k; m.lockAt = b.time; m.hunt = { on:prey.k, pack, until:b.time + C.holds, by:pack.by, go:pack.go, side:i % 2 ? 1 : -1 }; }); b.say('mark', keen[0], { on:prey.k, n:keen.length });
}

/** A knight sees a killing blow come: out of it, or not. */
export function flee(b, u) {
  const E = b.M.ends; for (const v of b.foes(u)) { const a = v.act; if (!a || !a.sk.execute || a.done || u.seen === a || (a.sk.wind - a.t) / strikePace(v) > E.see || !b.inside(v, a.sk, u)) continue;
    if (u.frozen > 0 || u.root > 0 || u.stagger > 0 || u.wall || u.planted) continue; u.seen = a; if (b.rand() > E.dodge[u.def.cls] * (u.tech ? E.busy : 1)) continue;
    u.clear = a; if (u.tech) b.stopTechnique(u, 'end'); u.act = null; u.combo = 0; const ring = a.sk.shape === 'ring', out = ring ? Math.min(4, Math.max(1, a.sk.range[1] - b.gap(v, u) + 0.8)) : 2.4;
    b.push(u, Math.atan2(u.z - v.z, u.x - v.x) + (ring ? 0 : u.side2 * 1.35), out, 0.32, true); b.say('answer', u, { how:'clear' }); return; }
}
