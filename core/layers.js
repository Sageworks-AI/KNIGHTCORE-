/* Several floors, one over the other. Each is a map of dungeon.js that turns about the middle at its own speed, its own way round.
 *   const dungeon = buildDungeon(43);  const layers = createLayers(dungeon);  layers.step(dt);
 *   dungeon.rooms, .corridors   of every floor together. A room's id is its place in rooms, and room.floor says which floor it is on
 *   buildDungeon(43, 5)           five floors instead of three, all alike
 *   buildDungeon(43, FLOORS)      floors after a plan (floors.js), each with its own angles, looks, roofs, objects, traps and beasts. It is kept as dungeon.plan
 *   dungeon.floors              the home page of each floor, the top one first. It is a field, and floors grow by more pages beside it (growth.js)
 *   dungeon.turns               how far each floor has turned, in radians
 *   dungeon.stairs              [{ a, b, open, soon, shut }]. a is the room above, b the one below. soon: about how many seconds until they stand over
 *                               each other, at a steady pace. shut: seconds since it was open
 *   dungeon.chaos               the dial, 0 to 1. Set it at any time
 *   room.stair                  { to, x, z, down, link, open } in a room that has one: where it leads, where it is on the floor, and its entry in stairs
 *   layers.events.splice(0)     doors, as in drift.js, and stairs: { type, link, open }
 *
 * STAIRS  are open only while the room above stands over the room below.
 * DIAL    lets floors change pace and even turn back for a while, rooms wander faster and further, and those who live there ignore their own rules.
 * NEVER   whatever the dial says: nothing leaves the dungeon, which is the disc that a turning floor needs, and every room can still be reached.
 *         A floor is never cut in two (drift.js), and two floors that have had no open stair for too long turn steadily until they have.
 * A plain field from buildField works as well. It has one floor that never turns.
 */
import { createDrift, TICK } from './drift.js';
import { RIM } from './dungeon.js';
import { packsOf } from './floors.js';
import { addPage, fieldFor, gatesOf } from './growth.js';
import { furnish } from './objects.js';
import { castOf, packsIn, planWith } from './packs.js';
import { between, mkRng } from './rng.js';
import { areaOf, innerRadius, lairOf } from './room.js';
import { layTraps } from './traps.js';

const LINKS = 4, ENOUGH = 3, // stairs between two floors, where there are rooms for them, and the least there should be with a plan
  HOME = [14, 34],          // rooms on the first page of a floor with a plan
  REACH = 0.85,             // a stair is open while its rooms are closer than this much of their two sizes, so while they overlap
  PATIENCE = 60;            // seconds two floors may be without an open stair before they stop straying
/** How far from the middle anything can be. It grows with the dungeon. */
export const discOf = ({ W, H, pages = [{ px:0, py:0 }] }) => Math.max(...pages.map(p => Math.hypot((Math.abs(p.px) + 0.5) * (W + RIM * 2), (Math.abs(p.py) + 0.5) * (H + RIM * 2))));

/** Where a room of any floor is, on the map of this one. */
export function seenFrom(dungeon, floor, room) {
  const q = dungeon.turns[room.floor] - dungeon.turns[floor], x = room.x - dungeon.W / 2, y = room.y - dungeon.H / 2, c = Math.cos(q), s = Math.sin(q);
  return { x:dungeon.W / 2 + x * c - y * s, y:dungeon.H / 2 + x * s + y * c };
}
const reachOf = (a, b) => (a.outer + b.outer) * REACH;
const apart = (dungeon, a, b) => { const p = seenFrom(dungeon, b.floor, a); return Math.hypot(p.x - b.x, p.y - b.y); };

/** floors: how many, or a plan. packs: those whose monsters, looks, roofs, objects and traps the plan names (packs.js). The floors of a pack itself bring their own. */
export function buildDungeon(seed, floorsOr = 3, { packs = [] } = {}) {
  const plan = typeof floorsOr === 'number' ? null : planWith(floorsOr, packs), count = plan ? plan.length : floorsOr, dungeon = { seed, floors:[], pages:[], places:new Map(), rooms:[], corridors:[], stairs:[], chaos:0 }, { floors } = dungeon; if (plan) dungeon.plan = plan; const from = plan ? packsIn(plan, packs) : packs, { ids } = castOf(from); if (from.length) dungeon.packs = from;
  for (let k = 0; k < count; k++) floors.push(addPage(dungeon, fieldFor(dungeon, k, seed + k * 7919, ...(plan ? HOME : [0, Infinity])), k));
  const { W, H } = floors[0], rng = mkRng(seed * 29 + 11), turns = floors.map(() => rng() * 6.283), first = rng() < 0.5 ? 1 : -1, spins = floors.map((f, k) => first * (k % 2 ? -1 : 1) * between(rng, 0.55, 0.95) * Math.PI / 180);
  Object.assign(dungeon, { W, H, turns, spins });

  // stairs join rooms that pass over each other: as far from the middle as each other, and far enough out to pass
  const out = r => Math.hypot(r.x - W / 2, r.y - H / 2), free = r => !r.stair && r.id !== 0 && r !== quiet[r.floor], quiet = floors.map(f => f.rooms.slice().sort((a, b) => areaOf(b) - areaOf(a))[0]);   // the largest room of a floor is left in peace
  const waysDown = k => floors[k].rooms.flatMap(a => floors[k + 1].rooms.map(b => ({ a, b, miss:Math.abs(out(a) - out(b)) / (reachOf(a, b)) + (Math.min(out(a), out(b)) < 70 ? 1 : 0) }))).sort((p, q) => p.miss - q.miss);
  const join = hit => {
    const link = dungeon.stairs.length; dungeon.stairs.push({ a:hit.a.id, b:hit.b.id, open:false, soon:0, shut:0 });
    for (const [r, o] of [[hit.a, hit.b], [hit.b, hit.a]]) { const q = rng() * 6.283, d = innerRadius(r) * 0.52; r.stair = { to:o.id, x:Math.cos(q) * d, z:Math.sin(q) * d, down:o.floor > r.floor, link }; }
  };
  const nearest = (all, most) => all.find(p => free(p.a) && free(p.b) && p.miss < most), any = all => all.find(p => free(p.a) && free(p.b)) || all.find(p => !p.a.stair && !p.b.stair);
  if (!plan) for (let k = 0; k + 1 < count; k++) { const all = waysDown(k); for (let n = 0; n < LINKS; n++) { const hit = nearest(all, 0.3) || !n && any(all); if (!hit) break; join(hit); } }
  else {                                                                  // one for each two floors in turn, so that no floor uses up the rooms of the next
    const ways = floors.slice(1).map((_, k) => ({ all:waysDown(k), n:0 }));
    for (const [most, upTo] of [[0.3, LINKS], [0.5, ENOUGH], [0.7, ENOUGH], [Infinity, 1]]) for (let n = 0; n < upTo; n++) for (const w of ways) { const hit = w.n < upTo && (most < 1 ? nearest(w.all, most) : any(w.all)); if (hit) { join(hit); w.n++; } }
    for (const r of dungeon.rooms) furnish(r); floors.forEach((f, k) => layTraps(f, plan[k], packsOf(plan[k]).flat().some(id => ids[id].roam === 'keep') ? lairOf(f.rooms)?.id : -1));
  }
  for (const f of floors) f.gates = gatesOf(f); look(dungeon); return dungeon;
}

/** Which stairs are open now. Tells about each that changed. */
function look(dungeon, dt = 0, tell = () => {}) {
  dungeon.stairs.forEach((s, link) => {
    const a = dungeon.rooms[s.a], b = dungeon.rooms[s.b], d = apart(dungeon, a, b), r = reachOf(a, b), open = d < r;
    const way = dungeon.spins[a.floor] - dungeon.spins[b.floor], left = (Math.atan2(b.y - dungeon.H / 2, b.x - dungeon.W / 2) + dungeon.turns[b.floor] - Math.atan2(a.y - dungeon.H / 2, a.x - dungeon.W / 2) - dungeon.turns[a.floor]) * Math.sign(way);
    s.soon = open ? 0 : (left % 6.2832 + 6.2832) % 6.2832 / Math.abs(way); s.shut = open ? 0 : s.shut + dt; a.stair.open = b.stair.open = open; if (open !== s.open) { s.open = open; tell(link, open); }
  });
}

export function createLayers(dungeon) {
  const drift = createDrift(dungeon), { stairs = [], turns, spins } = dungeon, events = drift.events, rng = mkRng(dungeon.seed * 53 + 3), moods = (turns || []).map(() => ({ is:0, to:0, at:0 }));
  let time = 0, owed = 0;
  function tick() {
    time += TICK; drift.step(TICK); if (!stairs.length) return;
    const pairs = dungeon.floors.slice(1).map((_, k) => Math.min(...stairs.filter(s => dungeon.rooms[s.a].floor === k).map(s => s.shut)) > PATIENCE);   // floors k and k + 1 have waited too long
    turns.forEach((_, k) => {
      const m = moods[k]; if (time > m.at) { m.at = time + between(rng, 5, 14); m.to = between(rng, -1, 1); } m.is += ((pairs[k] || pairs[k - 1] ? 0 : m.to) - m.is) * TICK * 0.7;
      turns[k] += spins[k] * (1 + dungeon.chaos * 3 * m.is) * TICK;
    });
    look(dungeon, TICK, (link, open) => events.push({ type:'stairs', link, open }));
  }
  return {
    events, get time() { return time; },
    /** Move on by dt seconds. */
    step(dt) { for (owed += dt; owed >= TICK - 1e-9; owed -= TICK) tick(); }
  };
}
