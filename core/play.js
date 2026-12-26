/* A fight on a fixed step, so that the same setup gives the same fight at any frame rate, and can be saved and played again.
 *
 *   const run = play({ knights:['thorin'], monsters:['loom'], seed:7, version:'v2' });      // sizes and room as in battle()
 *   run.advance(seconds, after);      // as many whole steps as fit. The time left over waits for the next call
 *   run.fight; run.steps;             // the battle to draw, and how many steps it has taken
 *   run.between;                      // how far the time left over is into the next step, 0 to 1: draw bodies that far between their last two places
 *   const saved = JSON.stringify(run.record());
 *   replay(JSON.parse(saved)).fight;  // the same fight, at the same moment
 *
 * after() runs after every step, to react to events or to start another fight. When it returns false no more steps are taken in this call.
 * A record holds the setup and the number of steps, never the fighters. It is exact as long as only these steps touch the fight.
 * A room is recorded whole. A seed and a time bring a room of a dungeon back only if nobody moved the dial or opened new pages on the way.
 */
import { battle } from './battle.js';
import { ENGINE } from './versions.js';

export const STEP = 1 / 60;
const SETUP = { knights:[], monsters:[], seed:1, version:'v1', sizes:[], room:null };   // what a fight is made from, and what it is when left out

/** Any battle on a fixed step. Use this for one that was put together by hand, and play for one that can be recorded. */
export function fixed(fight) {
  let steps = 0, owed = 0;
  const step = () => { fight.step(STEP); steps++; };
  return {
    fight, step, get steps() { return steps; }, get between() { return Math.max(0, Math.min(1, owed / STEP)); },
    advance(seconds, after) { if (seconds > 0) owed += seconds; while (owed >= STEP - 1e-9) { owed -= STEP; step(); if (after && after() === false) return; } }
  };
}

export function play(setup = {}) {
  const odd = Object.keys(setup).find(k => !Object.hasOwn(SETUP, k)); if (odd) throw new Error(`A recorded fight cannot be made with "${odd}". It takes ${Object.keys(SETUP).join(', ')}.`);
  const kept = JSON.parse(JSON.stringify({ ...SETUP, ...setup })), { room, ...rest } = kept;                         // a copy: the room in the dungeon drifts on
  const run = fixed(battle(room ? { ...rest, room:JSON.parse(JSON.stringify(room)) } : rest));
  /** Everything needed to play this fight again, up to now. */
  run.record = () => ({ engine:ENGINE, setup:JSON.parse(JSON.stringify(kept)), steps:run.steps });
  return run;
}

/** The fight of a record, at the moment it was recorded, ready to go on. What happened before that is not told again. */
export function replay(record) {
  if (!record || typeof record.setup !== 'object' || !record.setup || !Number.isInteger(record.steps) || record.steps < 0) throw new Error('This is not a recorded fight. A record holds a setup and a whole number of steps.');
  const run = play(record.setup); for (let i = 0; i < record.steps; i++) { run.step(); run.fight.events.length = 0; } return run;
}
