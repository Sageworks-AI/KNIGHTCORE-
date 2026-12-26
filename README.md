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
- **Dungeon**: a map made from crossing angles, and every room from inside, in twelve looks and four views.
- **Passage**: six knights against seven monsters and a dragon, with a sheet for every character. Monsters come in sizes, strike with their own limbs, go into a frenzy, hunt the weakest and can end a life. One switch picks the version of the rules, and a copied link plays the same fight again.

The demos load three.js r128 and two fonts from the internet.

### Use it

```js
import { play } from './core/play.js';

const run = play({ knights:['thorin', 'sigrid', 'kara'], monsters:['ashmaw'], seed:7, version:'v2' }), { fight } = run;
// version v1 is the plain rules: one size, no limbs, no frenzy. core/versions.js lists them all
// add room:buildField(43).rooms[5] to fight in a room of a dungeon, in place of the passage
run.advance(1 / 60);         // the time since the last frame. Any frame rate gives the same fight
fight.units; fight.marks;    // state to draw
fight.events.splice(0);      // what happened since last time
run.record();                // plain JSON. replay(record), from the same file, plays it again
```

### What is where

| Folder | What it holds |
|---|---|
| `core` | Everything that decides. No page, no three.js, no clock. A seed goes in, state and events come out. |
| `view-svg` | The dungeon and the elements, drawn from outside. |
| `view-3d` | A window into one room, and the fighters, in three.js. |
| `data` | The content as JSON, and `golden.json` and `golden-metrics.json`, the records that seeded fights and maps are checked against. |
| `demos` | One page for each part. |
| `docs` | What was decided, how the rules work, and the phases ahead. |
| `tools` | Export the data, and count who wins over many fights. |

### Check it

With Node 22 or later, and nothing to install:

```bash
node --test
```
