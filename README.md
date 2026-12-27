# KNIGHTCORE-
Knight Basic Training Grimoire

## Night Core engine

A free core engine for a living dungeon: rooms made from angles, elements that each act by their own code, and knights and monsters that fight by readable sword rules. Plain JavaScript modules, no build step.

### See it

Serve this folder with any static server, then open `/demos/`:

```bash
python3 -m http.server 8000
```

- **Elements**: eight elements roaming a field, each with its own code effect and its own way of growing.
- **Dungeon**: ten floors made from crossing angles, each with its own shapes, looks, roofs and monsters, and every room from inside. On foot, **T** opens the rooms that have been cleared, to travel back to. A switch goes back to three plain floors.
- **Passage**: six knights against seven monsters and a dragon, with a sheet for every character. Monsters come in sizes, strike with their own limbs, go into a frenzy, hunt the weakest and can end a life. One switch picks the version of the rules, and a copied link plays the same fight again.
- **Codex**: the rules for one blow meeting one knight. Feet, speed, angles and aura decide between a block, a parry, a dodge and a clash, and the page shows the sum.

The demos load three.js r128 and two fonts from the internet.

### Use it

```js
import { play } from './core/play.js';

const run = play({ knights:['thorin', 'sigrid', 'kara'], monsters:['ashmaw'], seed:7, version:'v2' }), { fight } = run;
// version v1 is the plain rules: one size, no limbs, no frenzy. v3 adds the codex, v4 places, charges and walls, v5 debuffs by distance, webs and groups, v6 a new Ashmaw. core/versions.js lists them all
// add room:buildField(43).rooms[5] to fight in a room of a dungeon, in place of the passage
run.advance(1 / 60);         // the time since the last frame. Any frame rate gives the same fight
fight.units; fight.marks;    // state to draw
fight.events.splice(0);      // what happened since last time
run.record();                // plain JSON. replay(record), from the same file, plays it again
```

A dungeon, with everybody who lives in it:

```js
import { FLOORS } from './core/floors.js';
import { buildDungeon } from './core/layers.js';
import { createLife } from './core/life.js';

const dungeon = buildDungeon(43, FLOORS), life = createLife(dungeon);
// FLOORS is a list of ten entries. Write your own, of 1 to 20. Without it there are three plain floors
life.step(1 / 60);
life.actors; dungeon.rooms;  // state to draw
```

Walk through it, and travel back to rooms that the knights have cleared:

```js
import { createWalk } from './core/walk.js';
import { createWaypoints } from './core/waypoints.js';

const you = createWalk(dungeon), ways = createWaypoints(life);      // before life moves on
you.step(1 / 60, { ahead:1 });
ways.cleared;                // [{ id, floor, at }], in the order they were won
ways.travel(you, 5);         // { yes:true }, or { yes:false, why }
ways.save();                 // plain JSON. ways.load(saved) takes it back in a fresh dungeon of the same seed
```

### Add your own

Knights, monsters, looks and floors of your own go into a pack, which is handed in. Nothing in `core` has to change:

```js
import { definePack } from './core/packs.js';

const mine = definePack({ id:'mine', name:'Mine', version:'1.0.0',
  knights:[{ id:'rowan', name:'Rowan', el:'nature', weapon:'Greatsword' }],
  monsters:[{ id:'bell', name:'The Bell', like:'cairn' }] });
play({ packs:[mine], knights:['mine:rowan'], monsters:['mine:bell'], seed:7, version:'v6' });
```

What is left out gets a sensible value, and a mistake is told in plain words. `examples/first-pack` is a whole one, with a page (`/examples/first-pack/`). `docs/14-packs.md` lists every word.

![A knight and a monster from the example pack](docs/pictures/first-pack.jpg)

### What is where

| Folder | What it holds |
|---|---|
| `core` | Everything that decides. No page, no three.js, no clock. A seed goes in, state and events come out. |
| `view-svg` | The dungeon and the elements, drawn from outside. |
| `view-3d` | A window into one room, and the fighters, in three.js. |
| `data` | The content as JSON, and the golden files, the records that seeded fights, maps and floors are checked against. |
| `demos` | One page for each part. |
| `examples` | A pack to copy: a knight, a monster and two floors, made without touching the engine. |
| `docs` | What was decided, how the rules work, and the phases ahead. |
| `tools` | Export the data, count who wins over many fights, and set the times of the rules beside those of a body. |

### Check it

With Node 22 or later, and nothing to install:

```bash
node --test
```
