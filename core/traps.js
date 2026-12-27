/* A few traps in a dungeon after a plan (floors.js): one or two in a few of its rooms, and in fewer passages. The numbers are in METRICS.traps.
 *   layTraps(page, floor, lair)     chooses the rooms and the corridors of a new page that have one. floor is its entry in the plan, lair the id of a room to leave alone
 *   trapsOf(room, floor)            [{ kind, x, z, slice, reach, every, warn, lasts, force }], the same every time for the same room. furnish (objects.js) keeps them as room.traps
 *   springs(fight, dt)              one step of the traps in the room of a battle. Battle.step does this itself, and life.js where nobody fights
 *   trapsOn(fight)                  how they stand: [{ trap, is, t, by }]. is: set, warn, on or rest, and t the seconds since. by: who set it off, or null for a visitor
 *   setOff(state, by), pass(state, dt)     the same by hand, for traps without a battle, as in a passage (walk.js)
 *
 * slice    what it hits, as with every blow (measure.js), but in degrees of the room itself: 0 along x, 90 along z. It is drawn, set off and felt in that slice, up to reach metres from (x, z)
 * warn     seconds from the step that sets it off until it strikes. lasts: how long it then goes on. every: how long it rests before it can be set off again
 * force    how much of a whole life it takes, in hundredths. In gas at every half second
 *
 * ANGLES   a blade swings through the outside angle of its room, gas fills the inside angle of a corner. Spikes and frost lie on the line from a corner to the middle, a stone comes down
 *          where ribs run or meet, and fire goes from a wall to the middle.
 * FAIR     there is a way round from every door to every other (wayRound), nobody steps out of a door into one, and it leaves everybody a tenth of their life (leave). What burns from it stops there too.
 * WHO      any body on the floor sets it off and is hurt, whoever or whatever moved it there: only where bodies are is asked. Those in the air are out of it, but for stones and gas.
 *          Who knows of a trap walks round it by pastTraps. Nobody does in a fight.
 * A room without traps never comes here, so its fights are what they were. No draws are taken from the fight until a trap goes off.
 */
import { extAngle, intAngle } from './geometry.js';
import { inSlice } from './measure.js';
import { METRICS } from './metrics.js';
import { between, mkRng } from './rng.js';
import { clearSpot, cornersOf, doorAt, fromWall, innerRadius, wallsOf } from './room.js';
import { openAt, ribAt, topOfRoof } from './roofs.js';
import { shelfOf } from './shelf.js';

const RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), at2 = v => Math.round(v * 100) / 100;
export const TRAPS = Object.keys(METRICS.traps.kinds), ON_THE_WAY = TRAPS.filter(k => METRICS.traps.kinds[k].passage);

/** Whether a point is in a slice of a trap. r: how wide a body is. slice and reach: another part of it than the whole. */
export function inTrap(trap, x, z, r = 0, { slice, reach } = trap) {
  const dx = x - trap.x, dz = z - trap.z, d = Math.hypot(dx, dz); if (d - r > reach) return false;
  return slice[1] - slice[0] >= 360 || d <= r || inSlice(slice, Math.atan2(dz, dx) / RAD, Math.asin(Math.min(1, r / d)) / RAD);
}

// ── where they are ──
const CELL = 0.5, BODY = 0.75, SILLS = [0.9, 1.9];       // metres: between two points of the floor that are tried, a body and its air off a wall, and where people stand when they come through a door
/** The floor as points where somebody can stand clear of these traps. */
function floorOf(room, traps) {
  const W = wallsOf(room), n = Math.ceil(room.radius / CELL), side = n * 2 + 1, { pass } = METRICS.traps, spot = i => ({ x:(i % side - n) * CELL, z:(Math.floor(i / side) - n) * CELL }), clear = (x, z) => W.every(w => fromWall(w, x, z) >= BODY) && !traps.some(t => inTrap(t, x, z, pass));
  const known = new Int8Array(side * side), free = i => (known[i] ||= clear(spot(i).x, spot(i).z) ? 1 : -1) > 0;
  /** The free point nearest to this one, or -1. */
  const near = (x, z, most = Infinity) => { let best = -1, bd = most; const a = Math.round(x / CELL) + n, b = Math.round(z / CELL) + n, look = Math.min(side, Math.ceil(most / CELL) + 1); for (let q = 0; q <= look && (q - 1) * CELL < bd; q++) for (let j = b - q; j <= b + q; j++) for (let i = a - q; i <= a + q; i += j === b - q || j === b + q ? 1 : q * 2 || 1) { if (i < 0 || j < 0 || i >= side || j >= side || !free(j * side + i)) continue; const p = spot(j * side + i), d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = j * side + i; } } return best; };
  /** From one point on, the nearest first: for each point reached, the one before it. Stops at end. */
  const flood = (from, end = -1) => { const back = new Int32Array(side * side).fill(-1), L = [from]; back[from] = from; for (let k = 0; k < L.length && !(back[end] >= 0); k++) { const i = L[k], x = i % side, z = Math.floor(i / side); for (const [dx, dz] of STEPS) { const a = x + dx, b = z + dz, j = b * side + a; if (a < 0 || b < 0 || a >= side || b >= side || back[j] >= 0 || !free(j) || dx && dz && !(free(b * side + x) && free(z * side + a))) continue; back[j] = i; L.push(j); } } return back; };
  /** How much of the free floor was reached. */
  const share = back => { let n = 0, got = 0; for (let i = 0; i < known.length; i++) if (free(i)) { n++; got += back[i] >= 0; } return n ? got / n : 0; };
  return { spot, near, flood, share };
}
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** Whether one can walk from every door of the room to every other without stepping into these traps, and through each door without standing in one. They cut off no part of the floor either. */
export function wayRound(room, traps) {
  const W = wallsOf(room), sill = (d, far) => { const w = W[d.wall], p = doorAt(room, d); return { x:p.x + w.nx * far, z:p.z + w.nz * far }; }, { pass } = METRICS.traps;
  if (room.doors.some(d => SILLS.some(far => { const p = sill(d, far); return traps.some(t => inTrap(t, p.x, p.z, pass)); }))) return false;
  const F = floorOf(room, traps), ends = room.doors.map(d => { const p = sill(d, SILLS[0]); return F.near(p.x, p.z, 1); }); if (ends.includes(-1)) return false; if (!ends.length) return true; const back = F.flood(ends[0]); return ends.every(e => back[e] >= 0) && F.share(back) > 0.97;
}
/** Whether somebody who knows of the traps of a room would not stand here. */
export const badSpot = (room, x, z) => !!room.traps?.some(t => inTrap(t, x, z, METRICS.traps.pass));
/** The way for somebody who knows of the traps of a room: the points to go by before going straight to the last. to: the point itself, or the nearest that is clear of them. */
export function pastTraps(room, from, to) {
  const F = floorOf(room, room.traps), open = (a, b) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25); for (let i = 1; i < n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n; if (room.traps.some(t => inTrap(t, x, z, METRICS.traps.pass * 0.9))) return false; } return true; };
  const hit = p => badSpot(room, p.x, p.z), end = hit(to) ? (i => i < 0 ? to : F.spot(i))(F.near(to.x, to.z)) : { x:to.x, z:to.z }; if (!hit(from) && open(from, end)) return { way:[], to:end };
  const a = F.near(from.x, from.z), b = F.near(end.x, end.z); if (a < 0 || b < 0) return { way:[], to:end }; const back = F.flood(a, b); if (back[b] < 0) return { way:[], to:end };
  const all = []; for (let i = b; ; i = back[i]) { all.unshift(F.spot(i)); if (i === a) break; } const way = []; let p = from; if (hit(from)) { p = all[0]; way.push(p); }
  for (let i = 0; !open(p, end) && i < all.length;) { let j = all.length - 1; while (j > i && !open(p, all[j])) j--; p = all[j]; way.push(p); i = j + 1; } return { way, to:end };
}

const whole = [-180, 180], round = (kind, x, z, reach, slice = whole) => { const { warn, lasts, every, force } = METRICS.traps.kinds[kind]; return { kind, x:at2(x), z:at2(z), slice:slice.map(at2), reach:at2(reach), every, warn, lasts, force }; };
const bearing = (x, z) => Math.atan2(z, x) / RAD;
/** One for each kind: at corner or wall i. a: a number from 0 to 1 that is its own, k: 1, or less when it did not fit. Null where there is no place for it. */
const PUT = {
  spikes:(room, C, W, i, a, k) => round('spikes', C[i].x * 0.45, C[i].z * 0.45, clamp(innerRadius(room) * 0.24, 1, 1.6) * k),
  frost:(room, C, W, i, a, k) => round('frost', C[i].x * 0.42, C[i].z * 0.42, clamp(innerRadius(room) * 0.34, 1.4, 2.5) * k),
  falling(room, C, W, i, a, k) { const p = !room.roof ? { x:C[i].x * 0.4, z:C[i].z * 0.4 } : a < 0.4 ? topOfRoof(room) : ribAt(room, i, 0.5); return room.roof && openAt(room, p.x, p.z) ? null : round('falling', p.x, p.z, clamp(innerRadius(room) * 0.2, 1, 1.4) * k); },
  blade(room, C, W, i, a, k) { const to = bearing(C[i].x, C[i].z), half = extAngle(room.sides) / 2; return round('blade', 0, 0, clamp(innerRadius(room) - 1.3, 2, 4.2) * k, [to - half, to + half]); },
  fire(room, C, W, i, a, k) { const w = W[i], at = clearSpot(room, w, i), x = w.a.x + w.ex * at, z = w.a.z + w.ez * at, to = bearing(-x, -z); return at < 0.6 || at > w.L - 0.6 || room.doors.some(d => d.wall === i && Math.abs(d.at - at) < d.width / 2 + 0.3) ? null : round('fire', x, z, Math.hypot(x, z) * (k - 0.14), [to - 7, to + 7]); },
  gas(room, C, W, i, a, k) { const to = bearing(-C[i].x, -C[i].z), half = intAngle(room.sides) / 2; return round('gas', C[i].x, C[i].z, clamp(innerRadius(room) * 0.7, 2.6, 5.5) * k, [to - half, to + half]); }
};
/** A trap out of a pack (packs.js) goes off as one of ours does, with a name, words and numbers of its own. by: the room, or the floor of the plan. */
const baseOf = (by, name) => shelfOf(by).traps[name]?.like || name, own = (by, t, name) => { const T = t && shelfOf(by).traps[name]; if (T) { const { warn, lasts, every, force, says } = T; Object.assign(t, { of:name, warn, lasts, every, force, says }); } };
/** floor: { traps, trapsInRoom }, out of the entry in the plan. A room that was chosen keeps it as its wish. */
export function trapsOf(room, floor = room.wish || {}) {
  const { traps:kinds = [], trapsInRoom:most = 1 } = floor, out = []; if (!kinds.length || room.long || room.stair) return out; const rng = mkRng(Math.imul(room.seed, 48271) + 5501), many = most > 1 && rng() < 0.5 ? most : 1, C = cornersOf(room), W = wallsOf(room), n = C.length, lies = (room.objects || []).filter(o => o.on === 'floor');
  for (let m = 0; m < many; m++) {
    const kind = kinds[Math.floor(rng() * kinds.length)], first = Math.floor(rng() * n), a = rng(); let got = null;
    for (const [k, over] of [[1, false], [0.8, false], [0.65, false], [1, true], [0.65, true]]) for (let i = 0; i < n && !got; i++) { const t = PUT[baseOf(room, kind)](room, C, W, (first + i) % n, a, k); own(room, t, kind); if (t && !(!over && lies.some(o => inTrap(t, o.x, o.z, o.size / 2))) && !out.some(o => o.x === t.x && o.z === t.z && o.kind !== 'blade') && !out.some(o => meets(o, t)) && wayRound(room, [...out, t])) got = t; }      // not on a slab or a ring if it can be helped
    if (got) out.push(got);
  }
  return out;
}
/** Whether two traps touch. */
function meets(a, b) { for (const [p, q] of [[a, b], [b, a]]) for (let r = 0.3; r <= p.reach; r += 0.4) for (let d = p.slice[0]; d <= p.slice[1]; d += Math.max(3, 20 / r)) if (inTrap(q, p.x + Math.cos(d * RAD) * r, p.z + Math.sin(d * RAD) * r, 0.3)) return true; return false; }

/** Look again, after doors have been hung afresh. What is still right stays the same list. */
export function refit(room) { if (!room.wish?.traps) return; const now = trapsOf(room); if (JSON.stringify(now) !== JSON.stringify(room.traps)) room.traps = now; }

export function layTraps(page, floor, lair = -1) {
  const kinds = floor?.traps || []; if (!kinds.length) return; const T = METRICS.traps, rng = mkRng(Math.imul(page.seed, 7717) + 62), mixed = L => L.map(v => ({ v, q:rng() })).sort((a, b) => a.q - b.q).map(p => p.v), some = (n, share) => Math.floor(n * share * between(rng, 0.6, 1.0001));
  let left = some(page.rooms.length, T.rooms); for (const r of mixed(page.rooms)) { if (left < 1) break; if (r.id === 0 || r.id === lair || r.stair) continue; const traps = trapsOf(r, floor); if (!traps.length) continue; r.wish = { ...r.wish, traps:kinds, trapsInRoom:floor.trapsInRoom || 1 }; r.traps = traps; left--; }
  const ways = page.corridors.filter(c => !c.through && !c.out), fit = kinds.filter(k => ON_THE_WAY.includes(baseOf(floor, k))); if (!fit.length) return; for (const c of mixed(ways).slice(0, some(ways.length, T.ways))) c.trap = fit[Math.floor(rng() * fit.length)];
}
/** The trap of a passage (passages.js), at one wall and short of the middle, where one can walk past it at the other wall. None if there is no such place. spot: spotAt of that passage. floor: its entry in the plan.
 *  It is in the measure of the passage, with y, how deep the floor is there. */
export function trapOnWay(p, name, spot, sides, floor) {
  const kind = baseOf(floor, name), rng = mkRng(p.seed + 4441), first = rng() < 0.5 ? 1 : -1, half = p.wide / 2, reach = half - 0.25, open = kind === 'blade' ? extAngle(sides) / 2 : 90;
  for (const f of [0.5, 0.38, 0.62, 0.28, 0.72, 0.2, 0.8]) for (const side of [first, -first]) {
    const at = p.long * f, q = spot(p, at, side * half), to = bearing(q.uz * side, -q.ux * side), t = { ...round(kind, q.x, q.z, reach, [to - open, to + open]), at:at2(at), side, y:q.y }; if (p.falls.some(o => Math.abs(o.at - at) < o.half + reach + 0.3)) continue;
    let past = true; for (let s = -2.5; s <= 2.5 && past; s += 0.1) past = [half - 0.35, (half - 0.35) / 2, 0].every(off => { const v = spot(p, at + s, -side * off); return !inTrap(t, v.x, v.z, 0.12); }); if (past) { own(floor, t, name); return [t]; }
  }
  return [];
}

// ── how they go ──
export const trapStates = traps => traps.map(trap => ({ trap, is:'set', t:0, by:null, hit:new Map() }));
export function trapsOn(fight) { const { traps } = fight.room; if (!traps?.length) return []; if (fight.traps?.of !== traps) fight.traps = { of:traps, list:trapStates(traps) }; return fight.traps.list; }
export function setOff(s, by = null) { if (s.is !== 'set') return false; Object.assign(s, { is:'warn', t:0, by }); s.hit.clear(); return true; }
const NEXT = { warn:['on', 'warn'], on:['rest', 'lasts'], rest:['set', 'every'] };
/** Move one on. Returns what it has become, if that is something new. */
export function pass(s, dt) { if (s.is === 'set') return null; s.t += dt; const [next, long] = NEXT[s.is]; if (s.t < s.trap[long]) return null; s.t -= s.trap[long]; s.is = next; if (next === 'set') { s.t = 0; s.by = null; } return next; }
/** How far it is, 0 to 1: in its warning, or while it strikes. */
export const along = s => s.is === 'warn' ? s.t / s.trap.warn : s.is === 'on' ? s.t / s.trap.lasts : 0;
/** What it hits at this moment: a blade all it has swung through, gas as far as it has come. */
export function partOf(s) {
  const { trap } = s, { slice, reach } = trap, p = along(s); if (trap.kind === 'blade') return { slice:[slice[0], slice[0] + (slice[1] - slice[0]) * Math.min(1, p * 1.25)], reach }; return trap.kind === 'gas' ? { slice, reach:reach * Math.min(1, 0.4 + p * 2.4) } : { slice, reach };
}
/** What gas has left of its strength: it thins out. */
export const thick = s => s.is === 'on' ? Math.min(1, (1 - along(s)) * 2) : 0;

/** It takes this much of a whole life, and never the last tenth. */
function harm(f, v, share, trap) { const n = Math.max(0, Math.min(v.max * share / 100, v.life - v.max * METRICS.traps.leave)); v.life -= n; v.took += n; v.lastHurt = f.time; f.say('caught', v, { trap, n }); }
/** Knocked out of whatever it was doing. As with earth, nobody inside a technique is, and no boss. */
const jolt = (v, sec) => { if (v.tech || v.def.boss) return; v.stagger = Math.max(v.stagger, sec); v.act = null; };
const FEEL = {
  spikes(f, v, trap) { harm(f, v, trap.force, trap); jolt(v, 0.4); },
  falling(f, v, trap) { harm(f, v, trap.force, trap); jolt(v, 0.7); },
  blade(f, v, trap) { harm(f, v, trap.force, trap); if (!v.tech && !v.def.boss) f.push(v, Math.atan2(v.z - trap.z, v.x - trap.x) + Math.PI / 2, 1.3, 0.2); },      // the way it swings
  fire(f, v, trap) { harm(f, v, trap.force, trap); if (v.burn <= 0) { v.burn = 2.5; v.burnBy = null; f.say('ignite', v); } },                                // nobody's fire: Battle.step lets it take no life
  frost(f, v) { v.slow = Math.max(v.slow, 0.6); if (v.cold < 3) v.cold = Math.min(3, v.cold + 0.6); const fast = Math.hypot(v.vx, v.vz); if (fast > 0.8 && !v.slide && !v.act && !v.tech) f.push(v, Math.atan2(v.vz, v.vx), 0.8, 0.4); },   // feet go on where they were going
  gas(f, v, trap, s) { if (thick(s) < 0.4) return; harm(f, v, trap.force, trap); v.slow = Math.max(v.slow, 0.6); if (v.def.cls && !v.tech) v.stain = Math.max(v.stain, 1); }
};
const LEAVES = { fire:'fire', falling:'earth', frost:'ice', gas:'void' }, AGAIN = { frost:0.5, gas:0.5 }, HIGHER = { falling:1, gas:1 };

export function springs(f, dt) {
  for (const s of trapsOn(f)) {
    const { trap } = s, { kind } = trap;
    if (s.is === 'set') { const u = f.units.find(u => u.alive && u.y < 0.6 && !u.def.high && inTrap(trap, u.x, u.z)); if (u && setOff(s, u)) f.say('trap', u, { trap }); continue; }
    const now = pass(s, dt); if (now === 'on') { f.say('sprung', s.by, { trap }); if (LEAVES[kind]) leaveMark(f, trap, LEAVES[kind]); } if (s.is !== 'on') continue;
    const part = partOf(s); for (const v of f.units) if (v.alive && (HIGHER[kind] || v.y < 0.6 && !v.def.high) && !(s.hit.get(v) > s.t) && inTrap(trap, v.x, v.z, v.r * 0.6, part)) { s.hit.set(v, AGAIN[kind] ? s.t + AGAIN[kind] : Infinity); FEEL[kind](f, v, trap, s); }
  }
}
function leaveMark(f, trap, el) {
  if (trap.kind !== 'fire') { const to = (trap.slice[0] + trap.slice[1]) / 2 * RAD, d = trap.kind === 'gas' ? trap.reach * 0.45 : 0; f.mark(el, trap.x + Math.cos(to) * d, trap.z + Math.sin(to) * d, trap.reach * (trap.kind === 'gas' ? 0.4 : 0.75)); return; }
  const to = (trap.slice[0] + trap.slice[1]) / 2 * RAD; for (let d = 1; d < trap.reach; d += 1.3) f.mark(el, trap.x + Math.cos(to) * d, trap.z + Math.sin(to) * d, 0.4 + d * 0.06, { turn:to });
}
/** What is on somebody from a trap where nobody fights. Returns how freely they can walk, 0 to 1. */
export function bear(u, dt) {
  u.slide = null; if (u.burn > 0) { u.burn = Math.max(0, u.burn - dt); smoulder(u, dt); } const go = u.stagger > 0 ? 0 : (u.slow > 0 ? 0.72 : 1) * (1 - Math.min(0.5, u.cold * 0.1)); for (const k of ['slow', 'stagger', 'stain']) u[k] = Math.max(0, u[k] - dt); u.cold = Math.max(0, u.cold - dt * 0.25); return go;
}
/** The burning of a trap, which stops short of the last tenth. */
export function smoulder(u, dt) { u.life = Math.max(Math.min(u.life, u.max * METRICS.traps.leave), u.life - 4 * dt); }

/** What traps a room has, in words. */
export const tellTraps = room => (room.traps || []).map(t => t.says ?? METRICS.traps.kinds[t.kind].says).join(' and ');
