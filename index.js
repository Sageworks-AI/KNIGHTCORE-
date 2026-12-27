/* The way into Night Core. What is exported here, in view-3d/index.js and in view-svg/index.js is for everybody, and stays (docs/stable.md). Every other file is internal and may change.
 *
 *   import { play } from './index.js';
 *   const run = play({ knights:['thorin', 'sigrid'], monsters:['loom', 'coil'], seed:7, version:'v6' });
 *   run.advance(1 / 60);  run.fight.units;  run.fight.events.splice(0);
 *
 * Nothing here needs a page: it runs in a browser and in Node. docs/guide.md has a sample for each of these, and test/guide.test.js runs them.
 */
// fights
export { play, replay } from './core/play.js';
export { battle, sectorOf } from './core/battle.js';
export { ENGINE, VERSIONS } from './core/versions.js';
// dungeons
export { FLOORS } from './core/floors.js';
export { buildDungeon } from './core/layers.js';
export { furnish } from './core/objects.js';
export { createLife } from './core/life.js';
export { createWalk } from './core/walk.js';
export { createWaypoints } from './core/waypoints.js';
// who and what there is, to read and never to write
export { KNIGHTS, MONSTERS } from './core/roster.js';
export { ELEMENTS } from './core/elements.js';
// your own content, and the elements by themselves
export { definePack } from './core/packs.js';
export { createWorld } from './core/world.js';
