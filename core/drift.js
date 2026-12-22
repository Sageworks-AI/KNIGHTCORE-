/* Movement. Every room drifts by a rule of its own, and corridors stretch to follow.
 *   const drift = createDrift(field);  drift.step(dt);  drift.events.splice(0);
 * It moves the room records themselves, so whatever draws them sees them move. The same seed and time give the same dungeon,
 * however the time is cut up. Two rules always hold: nothing leaves the dungeon, and every room can still be reached.
 * field.chaos, the dial of layers.js, makes rooms faster and lets them stray further, but for those with a stair. The two rules hold all the same.
 * A page that sleeps (page.asleep, see growth.js) stands still.
 * events: { type:'doors', room }: the way out had swung round too far, so this room's doors were hung afresh.
 */
import { RIM } from './dungeon.js';
import { between, mkRng } from './rng.js';
import { placeDoors, wallsOf } from './room.js';

export const TICK = 1 / 30;
const GAP = 7,            // map units kept clear between two rooms
  STRETCH = 45,           // how much longer than at the start a corridor gets before it pulls
  TURNED = -0.35,         // a door facing this far away from where it leads is hung afresh
  HOME = 0.02;           // how firmly a room is drawn back to where it began

const far = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
/** What moves together: one field, or one page of an unlimited dungeon (growth.js). Pages lie clear of each other, so none has to know of another. */
function group(field, chaosOf, all, tell) {
  const { rooms, W, H, ox = 0, oy = 0 } = field, base = rooms[0]?.id ?? 0;
  const own = rooms.map(r => { const rng = mkRng(r.seed + 99); return { rng, x:r.x, y:r.y, vx:0, vy:0, a:rng() * 6.283, bend:0, turnAt:0, hungAt:-9, speed:between(rng, 3, 6) * Math.min(1.3, 24 / r.outer) }; });   // small rooms are quicker
  // from and to, not a and b as in pairs: two kinds of value under one name make the loops below far slower
  const ties = field.corridors.filter(c => !c.through && !c.out).map(c => ({ from:c.from - base, to:c.to - base, most:far(rooms[c.from - base], rooms[c.to - base]) + STRETCH }));
  const pairs = []; rooms.forEach((a, i) => rooms.slice(i + 1).forEach((b, j) => pairs.push({ a, b, i, j:i + 1 + j, least:Math.min(a.outer + b.outer + GAP, far(a, b)) })));
  const inside = r => { r.x = Math.max(ox + r.outer - RIM, Math.min(ox + W + RIM - r.outer, r.x)); r.y = Math.max(oy + r.outer - RIM, Math.min(oy + H + RIM - r.outer, r.y)); };

  function tick(time) {
    const wild = chaosOf(), quick = 1 + wild * 1.6, slack = wild * STRETCH;
    rooms.forEach((r, i) => {                                           // its own wish: wander, and not too far from home
      const o = own[i]; if (time > o.turnAt) { o.turnAt = time + between(o.rng, 3, 9); o.bend = between(o.rng, -0.5, 0.5); }
      o.a += o.bend * quick * TICK;
      const fast = r.stair ? 1 : quick, home = r.stair ? HOME * 8 : HOME * (1 - wild * 0.5), wx = Math.cos(o.a) * o.speed * fast + (o.x - r.x) * home, wy = Math.sin(o.a) * o.speed * fast + (o.y - r.y) * home, k = TICK * 0.8;
      o.vx += (wx - o.vx) * k; o.vy += (wy - o.vy) * k;
    });
    for (const { from:a, to:b, most } of ties) {                                // a corridor at its full stretch pulls both ends in
      const p = rooms[a], q = rooms[b], d = far(p, q), over = d - most - slack; if (over <= 0) continue;
      const k = Math.min(over, 40) * TICK * 0.5 / d, x = (q.x - p.x) * k, y = (q.y - p.y) * k; own[a].vx += x; own[a].vy += y; own[b].vx -= x; own[b].vy -= y;
    }
    for (const { a, b, i, j, least } of pairs) {                        // rooms shy away from each other before they touch
      const x = b.x - a.x, y = b.y - a.y, room = least + 14; if (Math.abs(x) > room || Math.abs(y) > room) continue;
      const d = Math.hypot(x, y) || 1, near = room - d; if (near <= 0) continue; const k = near * TICK * 0.9 / d; own[i].vx -= x * k; own[i].vy -= y * k; own[j].vx += x * k; own[j].vy += y * k;
    }
    for (const { from:a, to:b } of ties) {                                      // near neighbours sway together, so they do not circle each other
      const d = far(rooms[a], rooms[b]), k = Math.max(0, 1 - d / 130) * TICK * 2.5, p = own[a], q = own[b], x = (q.vx - p.vx) * k, y = (q.vy - p.vy) * k; p.vx += x; p.vy += y; q.vx -= x; q.vy -= y;
    }
    rooms.forEach((r, i) => { r.x += own[i].vx * TICK; r.y += own[i].vy * TICK; });
    for (let n = 0; n < 3; n++) {                                       // and these are never broken
      for (const { a, b, least } of pairs) { const x = b.x - a.x, y = b.y - a.y; if (Math.abs(x) >= least || Math.abs(y) >= least) continue; const d = Math.hypot(x, y) || 1, k = (least - d) / d / 2; if (k > 0) { a.x -= x * k; a.y -= y * k; b.x += x * k; b.y += y * k; } }
      rooms.forEach(inside);
    }
    if (Math.round(time / TICK) % 15 === 0) rooms.forEach((r, i) => rehang(r, i, time));
  }

  /** The worst any door faces the room it leads to: 1 is straight at it, below 0 is away from it. */
  const facing = (r, list) => { const W = wallsOf(r); return Math.min(1, ...list.map(d => { const o = all[d.to], w = W[d.wall]; return -(w.nx * (o.x - r.x) + w.nz * (o.y - r.y)) / (far(r, o) || 1); })); };
  function rehang(r, i, time) {
    if (time - own[i].hungAt < 5) return; const now = facing(r, r.doors); if (now > TURNED) return;
    const next = placeDoors(r, r.doors.map(d => ({ to:d.to, dx:all[d.to].x - r.x, dz:all[d.to].y - r.y, soft:d.soft }))); own[i].hungAt = time;
    if (facing(r, next) > now + 0.3) { r.doors = next; tell({ type:'doors', room:r.id }); }
  }
  return tick;
}

export function createDrift(field) {
  const events = [], pages = field.pages || [field], moves = []; let time = 0, owed = 0;
  function tick() {
    time += TICK; while (moves.length < pages.length) moves.push(group(pages[moves.length], () => field.chaos || 0, field.rooms, e => events.push(e)));      // the dungeon may have grown
    for (let i = 0; i < pages.length; i++) if (!pages[i].asleep) moves[i](time);
  }
  return {
    events, get time() { return time; },
    /** Move on by dt seconds. */
    step(dt) { for (owed += dt; owed >= TICK - 1e-9; owed -= TICK) tick(); }
  };
}
