/* Rooms that have been cleared, and going back to them at once. No drawing.
 *
 *   const ways = createWaypoints(life);      // before life is moved on: it hears of every fight from then on (life.listen)
 *   ways.cleared        [{ id, floor, at }] in the order they were won: the room, its floor, and the second it was won first
 *   ways.has(id)        whether a room is cleared
 *   ways.can(id)        { yes:true }, or { yes:false, why } with the reason in words
 *   ways.travel(you, id)   puts the visitor (walk.js) in that room and wakes the place, if it can. Answers as can does
 *   ways.save()         plain JSON. ways.load(saved) takes it back and returns how many rooms were new. It throws if they belong to another dungeon
 *   markOf(room)        the mark on the floor of a cleared room, for the views: lines from [x, z] to [x, z], in metres
 *
 * CLEARED   A fight in the room has ended and the knights stood. It stays so, whoever comes in later.
 * TRAVEL    From anywhere: a room, a passage, a stair, on any floor, whether stairs are open or not. A passage is left at once, and a way through a stair is broken off.
 *           It takes only to rooms that are cleared, so somebody has to have got there first. Stairs, doors and passages stay as they are.
 * SAVED     A room is its floor, its tile and its place on that page, never its id: on pages that were found later, ids follow the order of discovery (growth.js).
 *           load opens the pages it needs, so that part of it does change the dungeon, as finding them would.
 * Keeping the list, asking and saving change nothing in the dungeon.
 */
import { FAR } from './growth.js';
import { cornersOf, innerRadius } from './room.js';

const WIDE = 0.5, ON = 0.6;      // how far out the corners of the mark are, of the way to the nearest wall, and how much of its length a side runs on past its corner

/** The polygon of the room, walked side by side with a turn of its outside angle at every corner. Each side runs on past its corner, so that the angle shows between it and the next.
 *  The corners alone would be no mark: a regular polygon turned by its outside angle covers itself. */
export function markOf(room) {
  const [a, b] = cornersOf(room, innerRadius(room) * WIDE / room.radius), L = Math.hypot(b.x - a.x, b.z - a.z), out = []; let { x, z } = a, q = Math.atan2(b.z - a.z, b.x - a.x);
  for (let i = 0; i < room.sides; i++) { const c = Math.cos(q) * L, s = Math.sin(q) * L; out.push([[x, z], [x + c * (1 + ON), z + s * (1 + ON)]]); x += c; z += s; q += room.exterior * Math.PI / 180; }
  return out;
}

export function createWaypoints(life) {
  const { field } = life, { rooms } = field, cleared = [], had = new Set(), plan = field.plan ? field.plan.map(F => F.id) : null, floors = field.floors ? field.floors.length : 1;
  const add = (id, at) => { if (had.has(id)) return false; had.add(id); cleared.push({ id, floor:rooms[id].floor, at }); return true; }, pageOf = id => field.pages ? field.pages[rooms[id].page] : field;
  life.listen(e => { if (e.type === 'won' && e.side === 'knights') add(e.room, e.at); });

  const can = id => !rooms[id] ? { yes:false, why:'There is no such room.' } : had.has(id) ? { yes:true } : { yes:false, why:`${rooms[id].name} has not been cleared yet. A fight in it has to end with the knights standing.` };
  return {
    cleared, can, has:id => had.has(id),
    travel(you, id) { const may = can(id); if (may.yes) { you.going = null; you.dark = 0; you.enter(id); life.visit(id); } return may; },
    save:() => ({ seed:field.seed, floors, plan, cleared:cleared.map(({ id, floor, at }) => { const p = pageOf(id); return { floor, tile:[p.px || 0, p.py || 0], room:id - p.rooms[0].id, at }; }) }),
    load(saved) {
      if (saved?.seed !== field.seed || saved.floors !== floors || JSON.stringify(saved.plan) !== JSON.stringify(plan) || !Array.isArray(saved.cleared)) throw new Error('These cleared rooms belong to another dungeon.'); let n = 0;
      for (const c of saved.cleared) {
        const { floor, tile, room, at } = c || {}, [px, py] = Array.isArray(tile) ? tile : []; if (![floor, px, py, room].every(Number.isInteger) || floor < 0 || floor >= floors || Math.abs(px) + Math.abs(py) > (field.pages ? FAR : 0)) continue;      // no such place
        const r = (field.pages ? life.reveal(floor, px, py) : field).rooms[room]; if (r && add(r.id, Number.isFinite(at) ? at : 0)) n++;
      }
      return n;
    }
  };
}
