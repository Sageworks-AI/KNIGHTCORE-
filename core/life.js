/* Who lives in the dungeon. Knights explore it, monsters roam it, and where the two meet they fight, with nobody steering.
 *   const life = createLife(buildDungeon(43));   // or a single floor: buildField(43)
 *   life.step(dt);
 *   life.actors    everyone: { def, side, unit, room, from, to, t, x, y, cast }. x, y are on the map of its floor. room is null on the way
 *                  between two rooms, and then from, to and t say where, and stairs whether the way is a stair. cast is the element in use, or null.
 *   life.scenes    one for each room, by id: a battle that waits. Its units are whoever is in the room, its marks stay on the floor.
 *   life.fighting(id), life.air (seeds and marks of the elements, on the map), life.events.splice(0)
 *   life.listen(fn)   hears every event as it happens, also once events is full or emptied by somebody else. fn must not change the dungeon
 * events: doors, stairs, meet, join, won, fell, back, cast, grew.
 *
 * MONSTERS  roam by the rule in their own entry: drift wanders, chase goes where a knight is near, orbit circles, keep never leaves.
 * KNIGHTS   seek the door they have not been through for longest, avoid a crowd, rest when hurt, and come when a friend fights next door.
 * ELEMENTS  on the road each may use the code effect of its element (elements.js) on foes near by. It hinders and wounds, and never kills.
 *           In a fight only the fight's own rules count.
 * FLOORS    monsters live as deep as their set does (depth in roster.js), knights set out from the top. A stair takes people only while it is open,
 *           but whoever is on it arrives. Knights who have
 *           had enough of a floor go to one and wait. field.chaos, the dial, makes everybody ignore their own rule now and then.
 * THE LAIR  whoever has the rule keep gets the largest room, and no other monster goes in.
 * PLAN      in a dungeon after a plan (floors.js) each floor has the monsters its entry names, and they never leave it, whatever the dial says. Those of a pack go where
 *           its first one goes, and so do the knights of a set. A knight stays as long as the entry says, then goes down if a stair does. It goes back up only to a floor it left
 *           half an hour ago. One who falls comes back on the page where another of its set stands.
 * GROUPS    with a plan, and rules of the fight that have groups (groups.js), monsters of one group on one floor look for each other: the later ones go to the first.
 * TRAPS     (traps.js) go off where nobody fights too, and wound whoever is in them. Monsters know those of their floor and walk round them. A knight does once it has been in the room when one went off, and tells the others there.
 *           In a fight nobody looks out for them.
 * GROWTH    a dungeon of pages (growth.js) has no end. When a knight reaches the room at the side of a page, the next page is there, and life with it.
 *           Knights who know every room next door go to the nearest one that no knight has seen.
 *           The home pages never sleep. Any other page does, unless a knight is on it or could step onto it: its rooms, monsters and marks stand still.
 *           A knight who falls out there comes back on the page where it fell half the time, so not every search starts from home.
 *           life.visit(id) counts you as an explorer in that room, null as gone. life.reveal(floor, px, py) opens a page at once. life.up is everyone who is awake.
 * METRICS   createLife(field, { metrics:METRICS }) gives every monster a size and every room a height: life.scenes[id].height. Without it nothing changes.
 * VERSION   createLife(field, { version:'v3' }) gives every fight the rules of that version (versions.js), with its metrics. What a version keeps on a fighter is for one fight: it is put down when that is over, and on the way into a room.
 * The same seed and time always give the same dungeon, if nobody visits.
 */
import { battle, Battle } from './battle.js';
import { TICK } from './drift.js';
import { ELEMENTS, affinity } from './elements.js';
import { CROWD, STAY as LONG, packsOf } from './floors.js';
import { kin } from './groups.js';
import { grow, reachPage } from './growth.js';
import { createLayers } from './layers.js';
import { furnish } from './objects.js';
import { between, mkRng } from './rng.js';
import { doorAt, doorTo, innerRadius, lairOf, onMap, onWay, wayBetween } from './room.js';
import { castOf } from './packs.js';
import { KNIGHTS, MONSTERS, SETS } from './roster.js';
import { badSpot, bear, pastTraps, setOff, springs, trapsOn } from './traps.js';
import { World } from './world.js';

const FULL = 5,               // this many in a room is a crowd
  RESTLESS = 70,              // after so long on one floor a knight looks for a stair,
  AWAY = 150,                 // to a floor it has not been on for so long,
  AGAIN = 1800,               // with a plan it takes longer until a floor counts as new again, or nobody would get far down,
  RESTED = 0.6,               // the share of its life under which a knight rests. With a plan those of its set rest with it
  STAY = 90,                  // which will open within so long, and waits so long for it
  CLIMB = 3,                  // seconds on a stair
  REACH = 90,                 // map units at which an element notices a foe
  AFTER = 2.5,                // seconds a won fight goes on ringing
  LIES = 7,                   // how long the fallen lie where they fell
  ALONE = 0.35,               // how often a monster goes its own way instead of looking for the others of its group (groups.js)
  LINGER = 0.4,               // how fast marks fade once a fight is over
  SPARSE = 8;                 // rooms to one monster on a new page, and on every floor of a plan. Knights are often alone out there
const pace = d => 1 + (d.speed || 2) * 0.45;    // metres a second at a walk

/** The air of the whole map: the elements' own world, where only foes are touched and nobody dies. */
class Air extends World {
  near(a, r) { const c = this.caster || a.by; return this.bodies.filter(b => b !== a && b.on && b.floor === a.floor && (b === c ? a.by === c : b.side !== c.side) && Math.hypot(b.x - a.x, b.y - a.y) < r); }
  hurt(from, to, n) { if (from.side !== to.side) to.hp = Math.max(Math.min(to.hp, 20), to.hp - n * 0.6 * affinity(from.el, to.el)); }
  ignite(from, to) { if (from.side !== to.side) super.ignite(from, to); }
  grow() {} starve() {}
  keep(p) { const { ox = 0, oy = 0 } = this.pageOf(this.caster), q = super.keep({ x:p.x - ox, y:p.y - oy }); return { x:q.x + ox, y:q.y + oy }; }
}

/** Every monster once, and more of each but the boss where there is more dungeon: about one for every five rooms, up to 24.
 *  With a plan each floor has its own: every pack once, and more where there are rooms for them, one monster for every eight, up to its limit. Then it is a list of { floor, pack }. */
export function crowdFor(field, { ids } = castOf(field.packs)) {
  if (field.plan) return field.plan.flatMap((F, floor) => {
    const own = packsOf(F), out = [...own], more = own.filter(p => !p.some(id => ids[id].roam === 'keep')), most = Math.min(F.crowd ?? CROWD, field.floors[floor].rooms.length / SPARSE); let n = own.flat().length;
    for (let i = 0; more.length; i++) { const p = more[i % more.length]; if (n + p.length / 2 > most) break; out.push(p); n += p.length; } return out.map(pack => ({ floor, pack }));
  });
  const all = MONSTERS.map(d => d.id), more = field.floors ? MONSTERS.filter(d => !d.boss).map(d => d.id) : [];
  for (let i = 0; more.length && all.length < Math.min(24, field.rooms.length / 5); i++) all.push(more[i % more.length]); return all;
}

/** Who may live on a new page of a floor, as packs. */
const newcomers = (field, floor, { ids }) => { if (field.plan) { const own = packsOf(field.plan[floor]); return own.filter(p => p.every(id => ids[id].roam !== 'keep')); } const last = field.floors.length - 1, all = MONSTERS.filter(d => !d.boss), own = all.filter(d => Math.round((SETS[d.set].depth ?? 0) * last) === floor); return (own.length ? own : all).map(d => [d.id]); };

export function createLife(field, { packs = field.packs || [], knights = KNIGHTS.map(d => d.id), monsters = crowdFor(field, castOf(packs)), metrics = null, version } = {}) {
  if (version && metrics) throw new Error('Give a dungeon a version or metrics, not both: the version decides which rules it has.'); const rules = { ...(version ? { version } : { metrics }), packs }, cast = castOf(packs), defs = cast.ids;
  for (const id of [...knights, ...monsters.flatMap(m => m.pack || [m])]) if (!Object.hasOwn(defs, id)) throw new Error(`Nobody called "${id}" can live here. ${String(id).includes(':') ? 'Hand in the pack it is from, as packs:[...]. ' : ''}${packs.some(p => Object.hasOwn(defs, `${p.id}:${id}`)) ? `Do you mean ${packs.map(p => `${p.id}:${id}`).filter(k => Object.hasOwn(defs, k)).join(' or ')}? ` : ''}Known are ${Object.keys(defs).join(', ')}.`);
  const { rooms } = field, layers = createLayers(field), rng = mkRng(field.seed * 71 + 5), events = [], ears = [];
  const scenes = rooms.map(room => battle({ room, seed:room.seed, ...rules })), nursery = battle({ seed:field.seed + 1, ...rules }), air = new Air({ w:field.W, h:field.H, chaos:0, seed:field.seed + 2 });
  const pick = a => a[Math.floor(rng() * a.length)];
  const say = (type, o) => { const e = { type, at:time, ...o }; for (const f of ears) f(e); if (events.length < 200) events.push(e); };
  let time = 0, owed = 0; field.chaos ??= 0;

  const start = 0, last = field.floors ? field.floors.length - 1 : 0, floorOf = def => Math.round((SETS[def.set].depth ?? 0) * last), deepest = lairOf(rooms.filter(r => r.floor === last));
  const plan = field.plan || null, bands = monsters.map(m => m.pack ? m : { pack:[m] }), lair = bands.some(b => b.pack.some(id => defs[id].roam === 'keep')) && rooms.length > 2 && deepest ? deepest.id : -1;

  // ── everyone ──
  const known = new Set();                                               // rooms some knight has been in
  const actors = [], pages = field.pages || null, pageOf = id => pages ? pages[rooms[id].page] : field; let up = [], awake = [], visitor = null;
  air.pageOf = b => b ? pages ? pages[b.actor.page] : field : {};
  function enlist(id, where, lead = null) {
    const i = actors.length, def = defs[id], side = def.cls ? 'knights' : 'monsters';
    const a = { id:i, def, side, unit:null, room:null, from:null, to:null, t:0, stairs:false, floor:0, x:0, y:0, goal:null, wait:0, seen:new Map(), wary:new Set(), round:null, gaveUp:new Map(), floorAt:0, home:0, page:0, on:[], turn:0, cast:null, castAt:between(rng, 4, 14), left:0, backAt:0, fellAt:null, lead, pack:lead ? lead.pack : [] }; a.pack.push(a);
    a.body = { id:i, actor:a, side, on:false, el:def.el || def.els[0], x:0, y:0, vx:0, vy:0, hp:100, max:100, level:1, phase:0, wait:0, held:false, burn:0, burnBy:null, drench:0, cold:0, frozen:0, stagger:0, silence:0, root:0, drag:0, stats:null };
    a.home = lead ? lead.home : where ? pick(where).id : def.roam === 'keep' && lair >= 0 ? lair : side === 'knights' ? start : pick([r => r.floor === floorOf(def) && r.id !== start && r.id !== lair, () => true].map(ok => rooms.filter(ok)).find(L => L.length)).id;
    a.page = rooms[a.home].page ?? 0; actors.push(a); return a;
  }
  const here = id => scenes[id].units.filter(u => u.alive), of = (id, side) => here(id).filter(u => u.side === side);
  const fighting = id => scenes[id].hot;
  const note = (a, id) => { a.seen.set(id, time); a.on[rooms[id].floor] = time; if (a.side === 'knights') { known.add(id); reach(id); } };

  // ── growing, and sleeping ──
  /** An explorer is here. If this is the way out to a side where there is nothing yet, there is something now. */
  function reach(id) {
    if (!pages) return; const p = pageOf(id), sides = p.gates.flatMap((g, side) => g === id && !p.next[side] ? [side] : []); for (const side of sides) open(p, side); if (sides.length) stir();
  }
  /** The page on that side, with somebody in it. */
  function open(p, side) {
    if (p.next[side]) return p.next[side]; const { page, hung } = grow(field, p, side);
    for (const r of page.rooms) scenes.push(battle({ room:r, seed:r.seed, ...rules })); const kinds = newcomers(field, page.floor, cast), quiet = page.rooms.filter(r => !page.gates.includes(r.id));
    for (let n = Math.max(1, Math.round(page.rooms.length / SPARSE)); kinds.length && n > 0;) { let lead = null; for (const id of pick(kinds)) { const a = enlist(id, quiet.length ? quiet : page.rooms, lead); lead ??= a; wake(a, a.home); place(a); n--; } }
    say('grew', { page:page.index }); for (const room of hung) say('doors', { room }); return page;
  }
  /** Who and what is awake: the home pages, and every page an explorer is on or could step onto. */
  function stir() {
    if (pages) {
      const on = new Set(field.floors.map(f => f.index)), add = id => { on.add(rooms[id].page); for (const d of rooms[id].doors) on.add(rooms[d.to].page); };
      for (const a of actors) if (a.side === 'knights') for (const id of a.room !== null ? [a.room] : a.fellAt === null && a.from !== null ? [a.from, a.to] : []) add(id); if (visitor !== null) add(visitor);
      awake = pages.filter(p => !(p.asleep = !on.has(p.index)));
    } else awake = [field];
    up = actors.filter(a => { const yes = !pages || a.side === 'knights' || !pages[a.page].asleep; if (!yes && a.cast) { a.cast = null; a.body.held = false; } return yes; }); air.bodies = up.map(a => a.body);
  }

  /** On its feet again, whole, somewhere in this room. */
  function wake(a, id) {
    a.unit = nursery.add(a.def, a.side, 0, 0); a.unit.actor = a; nursery.units = []; a.fellAt = null; a.goal = null; a.wait = between(rng, 0.5, 4);
    const r = innerRadius(rooms[id]) * 0.6; a.room = id; note(a, id); let p = { x:between(rng, -r, r), z:between(rng, -r, r) }; if (badSpot(rooms[id], p.x, p.z)) p = pastTraps(rooms[id], p, p).to; scenes[id].enter(a.unit, p.x, p.z); check(id);
  }

  // ── fights ──
  function check(id) {
    const s = scenes[id]; if (!of(id, 'knights').length || !of(id, 'monsters').length) return;
    for (const u of s.units) if (u.def.boss) { const part = u.life / u.max; s.measureBoss(); u.life = u.max * part; }
    s.over = null; s.pairAt = 0; if (s.hot) return;
    s.hot = true; for (const u of s.units) { u.actor.goal = null; end(u.actor); } say('meet', { room:id });
  }
  function fight(id) {
    const s = scenes[id]; s.step(TICK);
    for (const u of s.units) if (!u.alive && u.actor.fellAt === null) { const a = u.actor; a.fellAt = time; a.backAt = time + (a.def.boss ? 90 : between(rng, 22, 40)); say('fell', { actor:a, room:id }); }
    if (!s.over || s.time - s.overAt < AFTER) return;
    s.hot = false; s.over = null; s.waves = []; s.drops = []; s.duels = []; if (s.flights) s.flights = [];
    for (const u of s.units) if (u.alive) { Battle.calm(u); s.forget?.(u); u.actor.wait = between(rng, 1, 4); } say('won', { room:id, side:of(id, 'knights').length ? 'knights' : 'monsters' });
  }

  // ── elements on the road ──
  const end = a => { a.cast = null; a.body.held = false; a.castAt = time + between(rng, 10, 24); };
  function elements() {
    for (const a of up) {
      const b = a.body, u = a.unit; b.floor = a.floor; b.on = a.fellAt === null && !a.stairs && !(a.room !== null && fighting(a.room)); if (!b.on) { Object.assign(b, { burn:0, drench:0, cold:0, frozen:0, stagger:0, silence:0, root:0, drag:0, vx:0, vy:0 }); continue; }
      b.x = b.x0 = a.x; b.y = b.y0 = a.y; b.hp = u.life / u.max * 100; b.stats = ELEMENTS[b.el].scale.at(b.level, b);
      const t = b.frozen > 0 ? 0 : TICK * (1 - b.drag); b.drag = 0; b.frozen = Math.max(0, b.frozen - TICK); b.cold = Math.max(0, b.cold - TICK * 0.3);
      for (const k of ['drench', 'stagger', 'silence', 'root']) b[k] = Math.max(0, b[k] - t);
      if (b.burn > 0) { b.burn = Math.max(0, b.burn - t); air.hurt(b.burnBy, b, 3 * t); }
    }
    for (const a of up) {
      const b = a.body, code = () => ELEMENTS[b.el].code; if (!b.on) continue;
      if (!a.cast && time > a.castAt) {
        a.castAt = time + 1; if (b.silence > 0 || !air.bodies.some(o => o.on && o.side !== b.side && o.floor === b.floor && Math.hypot(o.x - b.x, o.y - b.y) < REACH)) continue;
        b.el = a.def.el || pick(a.def.els); b.stats = ELEMENTS[b.el].scale.at(b.level, b); a.cast = b.el; a.left = 4; b.phase = 2; b.wait = 0; say('cast', { actor:a, el:b.el });
      }
      if (!a.cast) continue; if ((a.left -= TICK) <= 0 || b.silence > 0) { end(a); continue; }
      const other = air.seeds.filter(s => s.floor !== b.floor), marks = air.marks.length; if (other.length) air.seeds = air.seeds.filter(s => s.floor === b.floor);
      air.caster = b; if (code().every) { if ((b.wait -= TICK) <= 0) { b.wait = code().every; code().run(b, air, TICK); } } else code().run(b, air, TICK); air.caster = null;
      for (const s of air.seeds) s.floor ??= b.floor; for (const m of air.marks.slice(marks)) m.floor = b.floor; if (other.length) air.seeds.push(...other);
    }
    air.time += TICK; air.tend(TICK);
    for (const a of up) if (a.body.on) {                             // what it did to them
      const b = a.body, u = a.unit; u.life = Math.min(u.max, b.hp / 100 * u.max); const ease = Math.hypot(b.vx, b.vy) < 0.5 ? 0 : 1 - TICK * 2.5; b.vx *= ease; b.vy *= ease;
      const x = (b.x - b.x0) + b.vx * TICK * 0.3, y = (b.y - b.y0) + b.vy * TICK * 0.3; if (!x && !y || a.room === null && (a.t < 0.03 || a.t > 0.97)) continue;
      if (a.room !== null) { const r = rooms[a.room], k = r.outer * 0.76 / r.radius; Object.assign(u, scenes[a.room].keep(u.x + x / k, u.z + y / k, 0.3, u.r)); }
      else { const way = wayBetween(rooms[a.from], rooms[a.to]), p = onWay(way, Math.max(0, a.t - 0.02)), q = onWay(way, Math.min(1, a.t + 0.02)), L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; a.t = Math.max(0.02, Math.min(0.98, a.t + (x * (q[0] - p[0]) + y * (q[1] - p[1])) / L / (L / 0.04))); }
    }
  }
  /** How freely somebody can move: 1, or less in cold, or not at all. */
  const free = a => { const b = a.body; return b.held || b.frozen > 0 || b.root > 0 || b.stagger > 0 ? 0 : 1 - b.drag; };

  // ── where to next ──
  const stairUp = id => { const s = rooms[id].stair; return s && field.stairs[s.link]; }, waysOut = id => rooms[id].doors.map(d => d.to).concat(stairUp(id)?.open ? rooms[id].stair.to : []);
  /** The first door on the shortest way to a room where this is true, at most so many doors away. */
  function toward(id, far, ok, may) {
    const seen = new Set([id]); let edge = waysOut(id).filter(may).map(to => [to, to]);
    for (let n = 0; n < far && edge.length; n++) { const hit = edge.find(([r]) => ok(r)); if (hit) return hit[1]; edge.forEach(([r]) => seen.add(r)); edge = edge.flatMap(([r, first]) => waysOut(r).filter(to => !seen.has(to) && may(to)).map(to => [to, first])); }
    return null;
  }
  const amble = a => { const r = innerRadius(rooms[a.room]) * 0.75, q = rng() * 6.283, d = Math.sqrt(rng()) * r; a.goal = { x:Math.cos(q) * d, z:Math.sin(q) * d }; };
  const sill = (r, to, far) => { const d = doorTo(r, to), p = doorAt(r, d), w = scenes[r.id].walls[d.wall]; return { x:p.x + w.nx * far, z:p.z + w.nz * far }; };   // so many metres straight in from a door
  const leave = (a, to) => { const s = rooms[a.room].stair; a.goal = s?.to === to ? field.stairs[s.link].open ? { x:s.x, z:s.z, to } : null : { ...sill(rooms[a.room], to, a.unit.r + 0.4), to }; };
  const MINDS = {
    drift(a, out) { if (out.length && rng() < 0.35) leave(a, pick(out)); else amble(a); },
    chase(a, out, may) { const to = toward(a.room, 3, r => of(r, 'knights').length > 0, may); if (to !== null) leave(a, to); else MINDS.drift(a, out); },
    orbit(a, out, may) {                                                 // once round the room, then out to the next neighbour of its home, and back
      if (a.turn++ % 7 < 6) { const r = innerRadius(rooms[a.room]) * 0.6, q = a.turn * 1.05; a.goal = { x:Math.cos(q) * r, z:Math.sin(q) * r }; return; }
      const to = a.room === a.home ? out[Math.floor(a.turn / 7) % (out.length || 1)] : toward(a.room, 9, r => r === a.home, may) ?? pick(out); if (to === undefined) amble(a); else leave(a, to);
    },
    keep(a) { amble(a); },
    seek(a, out) {
      const u = a.unit, friends = of(a.room, 'knights').length; if (plan ? a.pack.some(o => o.room === a.room && o.fellAt === null && o.unit.life < o.unit.max * RESTED) : u.life < u.max * 0.6) { if (rng() < 0.4) amble(a); return; }
      const help = out.find(r => fighting(r) && of(r, 'knights').length > 0); if (help !== undefined) return leave(a, help);
      const risk = r => { const L = of(r, 'monsters'), n = L.reduce((n, v) => n + (v.def.boss ? 3 : 1), 0); return plan ? Math.max(n, ...L.map(v => v.actor.pack.filter(o => o.fellAt === null).length)) : n; }, calm = out.filter(r => risk(r) <= friends + field.chaos * 3 || rng() < 0.06);
      const fresh = f => plan && f > a.floor || time - (a.on[f] ?? -1e9) > (plan ? AGAIN : AWAY), tired = field.stairs?.length > 0 && time - a.floorAt > (plan ? plan[a.floor].stay ?? LONG : RESTLESS) && (!plan || [a.floor - 1, a.floor + 1].some(f => plan[f] && fresh(f))), far = pages && a.page >= field.floors.length;
      if (tired && far && plan) { const next = toward(a.room, 40, r => rooms[r].page < field.floors.length, r => calm.includes(r) || !out.includes(r)); if (next !== null) return leave(a, next); }     // back to where the stairs are
      if (tired && !far) {           // enough of this floor, and not far out on it: to a stair, and wait there for it to open
        const leads = r => rooms[r].stair && fresh(rooms[rooms[r].stair.to].floor) && field.stairs[rooms[r].stair.link].soon < STAY && !(time - (a.gaveUp.get(r) ?? -1e9) < AWAY), s = rooms[a.room].stair;
        if (leads(a.room)) {
          if (field.stairs[s.link].open) { if (out.includes(s.to)) return leave(a, s.to); }
          else if (time - a.seen.get(a.room) < STAY) { const q = between(rng, -0.6, 0.6), c = Math.cos(q), n = Math.sin(q); a.goal = { x:(s.x * c - s.z * n) * 0.8, z:(s.x * n + s.z * c) * 0.8 }; return; }
          else a.gaveUp.set(a.room, time);
        }
        const next = toward(a.room, 12, leads, r => calm.includes(r) || !out.includes(r)); if (next !== null) return leave(a, next);
      }
      if (pages && calm.every(r => known.has(r))) { const next = toward(a.room, 12, r => !known.has(r), r => calm.includes(r) || !out.includes(r)); if (next !== null) return leave(a, next); }   // to where nobody has been
      const to = calm.sort((p, q) => (a.seen.get(p) ?? -1) - (a.seen.get(q) ?? -1) || p - q)[0]; if (to === undefined) amble(a); else leave(a, to);
    }
  };
  /** Monsters that could be a group look for each other: to the first of their kind on this floor, until there are as many as the group has. Only where the rules of the fight have groups (groups.js). */
  function toKin(a, may) {
    const L = up.filter(o => o !== a && o.side === 'monsters' && o.fellAt === null && o.room !== null && o.floor === a.floor && o.id < a.id && kin(a.def.id, o.def.id)); if (!L.length || rng() < ALONE) return null;
    const near = o => of(o.room, 'monsters').filter(u => u !== a.unit && kin(a.def.id, u.def.id)).length, o = L.find(o => near(o) < kin(a.def.id, o.def.id)); return o && o.room !== a.room ? toward(a.room, 12, r => r === o.room, may) : null;
  }
  function think(a) {
    const may = r => (r !== lair || a.side === 'knights' || a.def.roam === 'keep') && here(r).length < FULL && (a.side === 'knights' || !pageOf(r).asleep && (!plan || rooms[r].floor === a.floor));
    const out = waysOut(a.room).filter(may); const stair = rooms[a.room].stair;
    if (field.chaos && rng() < field.chaos * 0.3 && a.def.roam !== 'keep') return stair && out.includes(stair.to) ? leave(a, stair.to) : MINDS.drift(a, out);   // the dial: anywhere, and an open stair above all
    if (a.lead && a.lead.fellAt === null && a.lead.floor >= a.floor && (a.side === 'monsters' || a.unit.life > a.unit.max * RESTED)) {   // a pack keeps together, and so do the knights of a set
      const at = a.lead.room ?? a.lead.to; if (at === a.room && a.side === 'knights') return amble(a); const to = at === a.room ? null : toward(a.room, 12, r => r === at, may); if (to !== null) return leave(a, to);
    }
    if (plan && scenes[a.room].groups && a.side === 'monsters' && !a.lead && a.def.roam !== 'keep') { const to = toKin(a, may); if (to !== null) return leave(a, to); }
    MINDS[a.side === 'knights' ? 'seek' : a.def.roam || 'drift'](a, out, may);
  }

  // ── walking ──
  const learn = (a, id) => { if (!a.wary.has(id)) { a.wary.add(id); a.round = null; } };
  const knows = a => !!rooms[a.room].traps?.length && (a.side === 'monsters' || a.wary.has(a.room));
  /** Where to walk next on the way to a goal: straight there, or round the traps somebody knows of. A place in the middle of one is changed for the nearest beside it. */
  function ahead(a) {
    const g = a.goal, room = rooms[a.room], { traps } = room; if (!knows(a)) return g; let r = a.round;
    if (!r || r.traps !== traps || r.room !== a.room || Math.hypot(r.x - g.x, r.z - g.z) > 0.3) { r = a.round = { traps, room:a.room, x:g.x, z:g.z, ...pastTraps(room, a.unit, g) }; if (g.to === undefined) Object.assign(g, r.to, { x:r.x = r.to.x, z:r.z = r.to.z }); }
    while (r.way.length && Math.hypot(r.way[0].x - a.unit.x, r.way[0].z - a.unit.z) < 0.3) r.way.shift(); return r.way[0] || g;
  }
  function inRoom(a) {
    const u = a.unit, go = free(a) * (rooms[a.room].traps ? bear(u, TICK) : 1); u.moving = u.vx = u.vz = u.fwd = u.lat = 0; u.life = Math.min(u.max, u.life + u.max * 0.018 * TICK);
    if (!a.goal && knows(a) && badSpot(rooms[a.room], u.x, u.z)) a.goal = { x:u.x, z:u.z };      // not a place to wait
    if (!a.goal) { if ((a.wait -= TICK * go) <= 0) { a.wait = between(rng, 1, 5) * (a.def.roam === 'orbit' ? 0.1 : 1); think(a); } return; }
    if (a.goal.to !== undefined) { const to = a.goal.to; leave(a, to); if (!a.goal) return; }  // the door may have moved, or the stair shut
    const next = ahead(a), x = next.x - u.x, z = next.z - u.z, d = Math.hypot(x, z), v = pace(u.stats) * go, q = Math.atan2(z, x);
    if (d < 0.3 && next === a.goal) { const to = a.goal.to; a.goal = null; if (to !== undefined) { if (rooms[a.room].traps) Battle.calm(u); scenes[a.room].depart(u); a.from = a.room; a.to = to; a.t = 0; a.stairs = rooms[a.from].stair?.to === to; a.room = null; } return; }
    u.dir += Math.atan2(Math.sin(q - u.dir), Math.cos(q - u.dir)) * Math.min(1, TICK * 7); if (!v) return;
    u.vx = x / d * v; u.vz = z / d * v; u.moving = 0.8; u.fwd = 1; u.x += u.vx * TICK; u.z += u.vz * TICK;
  }
  function onStair(a) {
    a.t += TICK / CLIMB; if (a.t < 1) return; const { x, z } = rooms[a.to].stair; a.stairs = false; arrive(a, x, z, x * 0.5, z * 0.5);
  }
  function arrive(a, x, z, gx, gz) {
    const u = a.unit, id = a.to, s = scenes[id]; a.room = id; a.turned = false; note(a, id); a.goal = null; a.wait = between(rng, 0.3, 1.5); s.enter(u, x, z); u.dir = Math.atan2(-z, -x);
    if (s.hot) { end(a); say('join', { actor:a, room:id }); } check(id); if (!s.hot) a.goal = { x:gx, z:gz };
  }
  function onRoad(a) {
    const A = rooms[a.from], B = rooms[a.to], way = wayBetween(A, B), long = Math.hypot(way[3][0] - way[0][0], way[3][1] - way[0][1]) + 6, u = a.unit;
    if (a.side === 'knights' && !a.turned) for (const o of up) if (o.side === 'monsters' && o.room === null && !o.stairs && o.fellAt === null && o.from === a.to && o.to === a.from && a.t + o.t > 0.6 && a.t + o.t < 1) { [a.from, a.to, a.t, a.turned] = [a.to, a.from, 1 - a.t, true]; return; }   // no room to swing here: back to where there is
    a.t += pace(u.stats) * 5 * free(a) * TICK / long; if (a.t < 1) return;
    const p = sill(B, A.id, u.r + 0.4); arrive(a, p.x, p.z, p.x * 0.45, p.z * 0.45);
  }

  function tick() {
    time += TICK; air.chaos = field.chaos; layers.step(TICK); for (const { type, ...e } of layers.events.splice(0)) { say(type, e); if (type === 'doors' && rooms[e.room].wish?.traps) furnish(rooms[e.room]); }      // a trap keeps out of the way of a door that has moved
    if (pages && Math.round(time / TICK) % 15 === 0) stir(); elements();
    for (const page of awake) for (const { id } of page.rooms) {
      const s = scenes[id]; if (s.hot) { fight(id); continue; }
      s.settle(TICK); if (s.room.traps) springs(s, TICK); if (!s.units.length && !s.marks.length) continue; s.time += TICK; for (const m of s.marks) { m.t += TICK * LINGER; m.hot = 0; } s.marks = s.marks.filter(m => m.t < m.life);
      const L = s.units.filter(u => u.alive); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const p = L[i], q = L[j], x = q.x - p.x, z = q.z - p.z, d = Math.hypot(x, z) || 0.01, k = Math.min(TICK * 2, p.r + q.r + 0.5 - d) / d / 2; if (k > 0) { p.x -= x * k; p.z -= z * k; q.x += x * k; q.z += z * k; } }
      for (const u of L) Object.assign(u, s.keep(u.x, u.z, 0.3, u.r));
    }
    for (const page of awake) for (const { id, traps } of page.rooms) if (traps && trapsOn(scenes[id]).some(q => q.is !== 'set')) for (const u of of(id, 'knights')) learn(u.actor, id);
    for (const a of up) {
      if (a.fellAt !== null) {
        if (a.room !== null && time - a.fellAt > LIES) { scenes[a.room].depart(a.unit); a.room = null; }
        if (a.room === null && time > a.backAt) { const foe = a.side === 'knights' ? 'monsters' : 'knights', friend = plan && a.side === 'knights' && a.pack.find(o => o.fellAt === null), away = friend || pages && a.side === 'knights' && a.page >= field.floors.length && rng() < 0.5, calm = (away ? pages[friend ? friend.page : a.page] : pageOf(a.home)).rooms.filter(r => !of(r.id, foe).length && here(r.id).length < FULL && r.id !== lair), id = a.def.roam === 'keep' ? a.home : a.side === 'knights' ? (away && pick(calm) || calm[0] || rooms[start]).id : (pick(calm) || rooms[a.home]).id; wake(a, id); say('back', { actor:a, room:id }); }
      } else if (a.stairs) onStair(a); else if (a.room === null) onRoad(a); else if (!scenes[a.room].hot) inRoom(a);
      place(a);
    }
  }
  /** Where somebody is on the map, and on which floor and page. */
  function place(a) {
    const p = a.room !== null ? onMap(rooms[a.room], a.unit.x, a.unit.z) : a.stairs ? (r => onMap(r, r.stair.x, r.stair.z))(rooms[a.t < 0.5 ? a.from : a.to]) : a.fellAt === null ? (([x, y]) => ({ x, y }))(onWay(wayBetween(rooms[a.from], rooms[a.to]), a.t)) : a; a.x = p.x; a.y = p.y; const at = rooms[a.room ?? (a.stairs && a.t >= 0.5 ? a.to : a.from)]; if (at) a.page = at.page ?? 0; if (at && a.floor !== at.floor) { a.floor = at.floor; a.floorAt = time; }
  }

  for (const id of knights) enlist(id, null, plan && actors.find(a => a.def.set === defs[id].set && !a.lead) || null); const taken = new Set();
  for (const { pack, floor } of bands) {                                  // with a plan: on their own floor, and no two packs in one room at first
    const own = floor === undefined ? null : field.floors[floor].rooms.filter(r => r.id !== start && r.id !== lair), left = own?.filter(r => !taken.has(r.id)); let lead = null;
    for (const id of pack) { const a = enlist(id, defs[id].roam === 'keep' ? null : left?.length ? left : own, lead); lead ??= a; taken.add(a.home); }
  }
  stir();
  for (const a of [...actors]) wake(a, a.home);
  for (const a of actors) place(a);
  return {
    field, actors, scenes, air, events, lair, fighting, get time() { return time; }, get up() { return up; }, get awake() { return awake; },
    listen(fn) { ears.push(fn); },
    visit(id) { if (id === visitor) return; visitor = id; if (id !== null) reach(id); stir(); },
    /** A visitor has stepped into trap n of a room. Whether it goes off: not while it rests. */
    trip(id, n) { const s = trapsOn(scenes[id])[n]; if (!s || !setOff(s)) return false; scenes[id].say('trap', null, { trap:s.trap }); return true; },
    /** The page of a tile, made now if nobody has been there. */
    reveal(floor, px, py) { const p = reachPage(field, floor, px, py, open); stir(); return p; },
    /** Move on by dt seconds. */
    step(dt) { for (owed += dt; owed >= TICK - 1e-9; owed -= TICK) tick(); }
  };
}
