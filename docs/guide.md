# Guide

Night Core works out fights and dungeons. You give it a setup and a seed, and step it forward. It tells you where everybody is and what has just happened. How that looks is up to you, or you take the views that come with it.

Everything here is imported from three files:

| File | What it has | Needs |
|---|---|---|
| `index.js` | The rules: fights, dungeons, packs | Nothing. Runs in a browser and in Node |
| `view-3d/index.js` | A fight drawn in 3D | A page, and three.js, which is in `vendor/` |
| `view-svg/index.js` | Maps and rooms drawn from above | A page |

What is in these three [stays as it is](stable.md). All other files may change.

- [A fight on a page](#a-fight-on-a-page)
- [A first fight, without a page](#a-first-fight-without-a-page)
- [Draw it yourself](#draw-it-yourself)
- [A dungeon of ten floors](#a-dungeon-of-ten-floors)
- [A plan of your own](#a-plan-of-your-own)
- [Walk, and travel back](#walk-and-travel-back)
- [Save a fight](#save-a-fight)
- [Add a fighter](#add-a-fighter)
- [Which version](#which-version)

## A fight on a page

Get the code, or [download it as a ZIP](https://github.com/Sageworks-AI/KNIGHTCORE-/archive/refs/heads/main.zip):

```bash
git clone https://github.com/Sageworks-AI/KNIGHTCORE-.git
cd KNIGHTCORE-
```

Save this as `my-fight.html` in that folder, next to `index.js`:

```html
<!DOCTYPE html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>My fight</title>
<style> body { margin:0; background:#06050a; } #box { height:100vh; } </style>
<div id="box"></div>
<script type="importmap">{ "imports": { "three": "./vendor/three/three.module.js" } }</script>
<script type="module">
  import { showFight } from './view-3d/index.js';

  showFight(document.querySelector('#box'), {
    knights: ['thorin', 'sigrid', 'kara'],
    monsters: ['ashmaw'],
    seed: 7,
    version: 'v6'
  });
</script>
</html>
```

A browser does not load modules from a file that was opened by a double click, so serve the folder. Any static server will do:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/my-fight.html`. If your system asks for less motion, the fight stands still until your page calls `play()` on what `showFight` gives back.

- Drag to turn, scroll or pinch to zoom.
- The box needs a height. The fight fills it.
- The picture writes on itself: who fights whom at the top, what happens at the bottom, and a name with a bar for life over everybody. A knight has a second bar for aura.
- On a slow machine the fight is the same, but runs in slow motion.
- For the fonts of our own pages, add `<link rel="stylesheet" href="./vendor/fonts/fonts.css">`. They are called `Cinzel` and `Alegreya`.
- The import map tells the browser where to find three.js. It must come before the first module script. If your page is in another folder, change both paths: `../vendor/…` and `../view-3d/…`.
- In a project of your own, copy `core`, `view-3d`, `view-svg`, `vendor`, `index.js`, `LICENSE` and `NOTICE`, and keep them beside each other.

**Who can fight.** A knight has one element and one weapon. Heavy knights are slow and hit hardest, swift ones the other way round. A monster has two elements and never defends itself.

| Knights | | Monsters | |
|---|---|---|---|
| `thorin` | heavy, fire | `loom` | void and nature. Hollow Loom, throws webs |
| `sigrid` | middle, ice, with a shield | `cairn` | earth and fire. Cairnback, a walking mound of stone |
| `kara` | swift, wind | `squall` | wind and lightning. Squall Splinter, floats |
| `ragnar` | heavy, earth | `silt` | water and ice. Siltjaw, bites |
| `freya` | middle, lightning, two swords | `coil` | fire and wind. Cinder Coil |
| `eira` | swift, void | `watcher` | void and lightning. The Unblinking, floats |
| | | `leech` | void and nature. Grave Leech, small, in packs |
| | | `ashmaw` | fire and earth. Ashmaw, the dragon |

Take as many as you like of each, and the same one more than once. There has to be somebody on both sides, or the fight is over at once.

**More of it.** The third argument is about the picture, and what comes back lets you steer it:

```js
// page
import { showFight } from './view-3d/index.js';

const show = showFight(document.querySelector('#box'), { knights:['ragnar'], monsters:['cairn'], seed:3, version:'v6' }, { view:'duel', look:'vault', paused:true, onEvent:e => { if (e.type === 'fall') console.log(`${e.u.def.name} falls`); } });
show.play();
show.pause();
show.next();                    // another one, with the next seed. By itself it comes six seconds after a fight is over
console.log(show.fight.time);
```

`view` is `side`, the whole passage, `duel`, one pair close up, `top`, from above, or `back`, from behind a knight. Without it you get `side`. `look` is what the room is built of: `keep`, `vault`, `geode`, `forge`, `crypt` or `mine`. Without it you get `crypt`. `from:9` starts nine seconds in, and `onEvent` is not told what happened before that. With `again:false` no new fight follows. The picture still goes on, so `show.paused` stays `false` after the end, until you call `pause()`. `turn:false` lets a page scroll on over the picture.

`onEvent` is given each thing that happens, such as a fall. [Draw it yourself](#draw-it-yourself) has a list. Listen here and not in `show.fight.events`, which the picture empties. `show.paused` says whether it stands still. A button for that asks it first, `show.paused ? show.play() : show.pause()`, and takes its label from it from the start, since for some readers the fight begins at rest.

## A first fight, without a page

Save this as `first.mjs` next to `index.js`, and run `node first.mjs`:

```js
import { play } from './index.js';

const run = play({ knights:['thorin', 'sigrid', 'kara'], monsters:['loom', 'coil'], seed:7, version:'v6' });
while (!run.fight.over && run.fight.time < 300) {
  run.advance(1 / 60);
  for (const e of run.fight.events.splice(0))
    if (e.type === 'fall') console.log(`${e.at.toFixed(1)} s: ${e.u.def.name} falls`);
}
console.log(`The ${run.fight.over} win.`);
```

- **Seed.** Every chance in a fight comes from this number. The same setup and the same seed give the same fight.
- `run.advance(seconds)` takes the time since your last frame. Inside, a fight moves in steps of 1/60 of a second, so a slow screen shows the same fight as a fast one.
- `run.fight.events` is a list that you empty. `splice(0)` does that and hands you what was in it. If nobody empties it, it stops growing at 400.
- `run.fight.time` is how many seconds the fight has lasted. Most are over within two minutes. The limit of 300 in the loop is only there so that it surely ends.
- `run.fight.over` is `null`, then `'knights'` or `'monsters'`: the side that still stands.

## Draw it yourself

Two things tell you all there is to draw. **State** is how things stand now: `fight.units`, everybody in the fight. **Events** are what just happened. Read both, and never write to them.

This page draws a fight from above, in circles:

```html
<!DOCTYPE html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Circles</title>
<style> body { margin:0; background:#111; color:#ddd; font:16px sans-serif; } canvas { width:100%; display:block; } </style>
<canvas width="1040" height="296"></canvas>
<p id="said"></p>
<script type="module">
  import { ELEMENTS, play, sectorOf } from './index.js';

  const run = play({ knights:['thorin', 'sigrid', 'kara'], monsters:['loom', 'coil'], seed:7, version:'v6' }), { fight } = run;
  const g = document.querySelector('canvas').getContext('2d'), said = document.querySelector('#said'), M = 40;   // M: dots to a metre

  function draw() {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 1040, 296);
    g.setTransform(M, 0, 0, M, 520, 148);                                        // metres, from the middle of the passage
    for (const u of fight.units) {
      const colour = ELEMENTS[u.def.el || u.def.els[0]].color;
      g.globalAlpha = u.alive ? 1 : 0.25; g.fillStyle = g.strokeStyle = colour; g.lineWidth = 0.05;
      g.beginPath(); g.arc(u.x, u.z, u.r, 0, 7); u.def.cls ? g.fill() : g.stroke();        // a knight is full, a monster a ring
      g.fillRect(u.x - 0.6, u.z - u.r - 0.3, 1.2 * u.life / u.max, 0.12);                  // life
      if (u.act && !u.act.done) {                                                          // the slice that is about to be hit
        const [from, to] = sectorOf(u.def, u.act.sk); g.globalAlpha = 0.25;
        g.beginPath(); g.moveTo(u.x, u.z); g.arc(u.x, u.z, u.act.sk.range[1], u.dir + from, u.dir + to); g.fill();
      }
    }
  }
  let last = performance.now();
  requestAnimationFrame(function frame(now) {
    run.advance(Math.min(0.1, (now - last) / 1000)); last = now;
    for (const e of fight.events.splice(0)) {
      if (e.type === 'technique') said.textContent = `${e.u.def.name} begins a technique.`;
      if (e.type === 'over') said.textContent = `The ${e.won} win.`;
    }
    draw(); requestAnimationFrame(frame);
  });
</script>
</html>
```

**Of everybody in `fight.units`:**

| Field | What it says |
|---|---|
| `def` | Who it is: `id`, `name`, and `el` for a knight or `els`, two of them, for a monster. Only a knight has `cls`: `heavy`, `middle` or `light`, which is swift |
| `side` | `'knights'` or `'monsters'` |
| `x`, `z`, `y` | Where it stands, in metres from the middle of the room. `y` is up |
| `dir` | Which way it faces, in radians. 0 is towards `+x`, a quarter turn is `+z` |
| `r` | How wide its body is, from the middle |
| `life`, `max` | How much life it has, and had at the start |
| `aura` | 0 to 100. A **skill** is an attack or another move with a name, and **aura** is the force a knight gathers in a fight to pay for skills. A full one opens a technique, three skills in a row |
| `alive` | Whether it stands |
| `act` | What it is doing, or `null`. `act.sk` is the blow, with `name`, `range` in metres, `wind`, the seconds until it lands, and `time`, the seconds in all. `act.t` is how far it has got, and `act.done` whether it has landed |
| `guardAt` | A knight's **guard**: how the sword is held between two blows, such as `high`, `side` or `low`. Every cut leaves one guard and ends in another |

**A slice** is the part of the circle round a fighter that one blow can hit. `sectorOf(def, blow)` gives it as two angles from straight ahead. Whoever is outside is safe.

**Events you will want first.** Each has `type`, `at`, the second it happened, and `u`, whom it is about. The full list of what is promised is in [stable.md](stable.md#events-of-a-fight).

| `type` | Happens when | Has as well |
|---|---|---|
| `cast` | `u` begins a skill | `sk` |
| `hit` | `u` is hurt | `by`, who did it, `n`, how much, and `el`, the element |
| `block` | `u` takes a blow on sword or shield, and about half of its harm is gone | `by` |
| `parry` | `u` turns a blow aside, and may strike back | `by` |
| `dodge` | `u` steps out of the way | `by` |
| `technique` | `u` opens a technique | `T`, the technique, with its `name` |
| `fall` | `u` is beaten | `by` |
| `over` | One side is gone | `won` |

There are many more. Leave alone what you do not know.

A fight takes place in a passage, 26 metres by 7.4. To have it in a room of a dungeon, give `play` a `room`, as the next part shows. `fight.room` is where it is.

## A dungeon of ten floors

```js
import { FLOORS, buildDungeon, createLife, furnish, play } from './index.js';

const dungeon = buildDungeon(43, FLOORS);               // 43 is the seed
for (const room of dungeon.rooms) furnish(room);        // gives rooms a roof and a few objects, which only matter if you draw them
const life = createLife(dungeon, { version:'v6' });     // everybody who lives there

for (let i = 0; i < 60 * 120; i++) life.step(1 / 60);   // two minutes

for (const a of life.actors) if (a.room !== null) console.log(`${a.def.name} is in ${dungeon.rooms[a.room].name}`);
for (const e of life.events.splice(0)) if (e.type === 'won') console.log(`The ${e.side} won in ${dungeon.rooms[e.room].name}`);

const room = dungeon.rooms[5];
play({ knights:['kara'], monsters:['loom'], seed:1, version:'v6', room });      // a fight of your own in one of the rooms
```

- `dungeon.rooms` has all rooms of all floors. A room's `id` is its place in that list. `sides` is how many walls it has, `x` and `y` where it is on the map, `floor` which floor it is on, counted from 0, and `doors` where it leads.
- `life` moves everybody: knights explore, monsters roam, and where both are in one room they fight. `life.scenes[id]` is the fight that waits in a room, with `units` and `events` like any other.
- The dungeon grows. When a knight comes to the edge of a floor there is a new **page** of rooms behind it. `dungeon.floors[k]` is the first page of floor `k`.
- `buildDungeon(43)`, without a plan, gives a plain dungeon of three floors.

Drawn on a page, from above:

```html
<!DOCTYPE html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>My dungeon</title>
<style> body { margin:0; background:#06050a; } svg { width:100%; height:100vh; display:block; } </style>
<svg role="img" aria-label="Map of the first floor"></svg>
<script type="module">
  import { FLOORS, buildDungeon, createLife, furnish } from './index.js';
  import { drawMap, lifeView, moveMap } from './view-svg/index.js';

  const dungeon = buildDungeon(43, FLOORS); dungeon.rooms.forEach(room => furnish(room));
  const life = createLife(dungeon, { version:'v6' }), svg = document.querySelector('svg'), page = dungeon.floors[0];

  drawMap(svg, page, { plan:dungeon.plan, onPick:id => console.log(dungeon.rooms[id].name) });
  const people = lifeView(svg, life, page);
  let last = performance.now();
  requestAnimationFrame(function frame(now) {
    life.step(Math.min(0.1, (now - last) / 1000)); last = now;
    moveMap(svg); people.draw(); requestAnimationFrame(frame);
  });
</script>
</html>
```

A knight is a round token and a monster a square one. A red ring is a fight. To look into a room in 3D, give `showFight(...).follow(life.scenes[id])` that room, and go on calling `life.step` yourself.

## A plan of your own

A plan is a list of 1 to 20 floors. What a floor leaves out is chosen for it.

```js
import { buildDungeon, createLife } from './index.js';

const plan = [
  { id:'yard', name:'The Yard', sides:[4], looks:{ walls:'brick', ground:'flag', light:'torch' }, lives:['loom'] },
  { id:'cells', name:'The Cells', sides:[3, 5], looks:{ walls:'stone', ground:'earth', light:'moon' }, passages:['narrow'], traps:['spikes'], lives:['cairn', ['leech', 'leech']] },
  { id:'forge', name:'The Forge', sides:[6, 8], looks:{ walls:'basalt', ground:'lava', light:'blood' }, traps:['fire'], lives:['ashmaw'] }
];
const dungeon = buildDungeon(7, plan), life = createLife(dungeon, { version:'v6' });
life.step(1);
console.log(dungeon.floors.map(f => `${plan[f.floor].name}: ${f.rooms.length} rooms`).join(', '));
```

- `sides` says how many walls the rooms may have, 3 to 8. The angles of a room follow from that, and they decide a lot: how wide it feels, how high it is and what shape its roof can have.
- `lives` names the monsters. Names in a list of their own stay together.
- **Walls** `brick`, `stone`, `crystal`, `basalt`, `wood`, `plain`. **Ground** `flag`, `tile`, `earth`, `lava`, `paver`, `plank`, `plain`. **Light** `torch`, `ice`, `arcane`, `poison`, `blood`, `gold`, `moon`, `mixed`.
- **Passages** `straight`, `bent`, `narrow`, `sloping`, `gallery`, `broken`, `ring`. **Traps** `blade`, `falling`, `spikes`, `fire`, `frost`, `gas`.

A name that does not exist is told to you, with those that do. Every word a floor may have is in [packs](14-packs.md#a-floor).

## Walk, and travel back

You can be in the dungeon too, on foot. Nobody sees you and nothing hurts you. A room is **cleared** when a fight in it ends and the knights still stand, and you can travel back to a cleared room from anywhere.

```js
import { FLOORS, buildDungeon, createLife, createWalk, createWaypoints } from './index.js';

const dungeon = buildDungeon(43, FLOORS), life = createLife(dungeon, { version:'v6' });
const ways = createWaypoints(life);                     // before life moves on, so that it hears of every fight
const you = createWalk(dungeon);                        // you stand in room 0

for (let i = 0; i < 60 * 300 && !ways.cleared.length; i++) {
  life.step(1 / 60);
  you.step(1 / 60, { ahead:1, side:0, turn:0 });        // each from -1 to 1, from your keys
}
if (ways.cleared.length) {
  const { id } = ways.cleared[0];
  console.log(ways.travel(you, id).yes, you.room === id);   // true true
}
const kept = JSON.stringify(ways.save());               // to keep for the next visit

const again = createLife(buildDungeon(43, FLOORS), { version:'v6' });
console.log(createWaypoints(again).load(JSON.parse(kept)), 'rooms are back');
```

`travel` answers `{ yes:false, why }` for a room that is not cleared. Saved rooms only fit a dungeon of the same seed and plan.

## Save a fight

```js
import { play, replay } from './index.js';

const run = play({ knights:['thorin', 'sigrid'], monsters:['cairn'], seed:12, version:'v6' });
run.advance(20);
const saved = JSON.stringify(run.record());

const same = replay(JSON.parse(saved));                 // the same fight, 20 seconds in, ready to go on
console.log(same.fight.units[0].life === run.fight.units[0].life);
```

A record is small: the setup, and how many steps were taken. It holds as long as you only move a fight on with `advance` or `step`.

## Add a fighter

Your own knights and monsters go into a **pack**: one object, which you hand in. No file of the engine changes.

```js
import { definePack, play } from './index.js';

const mine = definePack({ id:'mine', name:'My pack', version:'1.0.0',
  knights:[{ id:'rowan', name:'Rowan', el:'nature', weapon:'Greatsword' }],
  monsters:[{ id:'bell', name:'The Bell', like:'cairn', life:260 }] });

const run = play({ packs:[mine], knights:['mine:rowan', 'sigrid'], monsters:['mine:bell'], seed:7, version:'v6' });
run.advance(30);
console.log(run.fight.units.map(u => `${u.def.name}: ${Math.round(u.life)}`).join(', '));
```

A knight needs an element and a weapon. The weapon decides the class, which is how heavy a knight is: `Greatsword` and `Slab blade` are heavy, `Sword and shield` and `Dual blades` middle, `Long thin blade` and `Short curved blade` swift. A monster can begin as somebody else, with `like`. The elements are `lightning`, `fire`, `wind`, `earth`, `water`, `ice`, `nature` and `void`.

Outside its pack, a fighter is called by the id of the pack and its own, `mine:rowan`. If something is wrong, `definePack` tells you all of it at once, in words. `showFight` takes `packs` as well.

Skills, bodies, looks, objects, traps and floors are entries too: [packs](14-packs.md) has every word. [`examples/first-pack`](../examples/first-pack/README.md) is a whole one to copy.

## Which version

A **version** is one set of fight rules. Each one adds to the one before it. A version that has been released never changes its fights, so whatever you build on one stays as it is.

| Version | Adds | Take it when |
|---|---|---|
| `v1` | Guards, cuts, blocks and dodges, and techniques | You want the plainest rules, with every monster in one size |
| `v2` | Monsters of any size who strike with their own limbs, go wild when they are hurt too fast, and have one great blow that ends a life | |
| `v3` | How a knight answers a blow, by feet, speed, angle and aura | |
| `v4` | Places round a foe, blows that are held back and grow, walls that stop a sword | |
| `v5` | Webs, burning by distance, monsters in groups | |
| `v6` | A dragon with big moves you can read | **You start something new** |

Always name one. Without a name you get `v1`, and that will stay so. `VERSIONS` in `index.js` is this list, with a sentence for each.

[What was decided, and why](01-decisions.md) · [The fighters and the rules](04-characters-and-combat.md) · [The dungeon](03-dungeon.md) · [What stays as it is](stable.md)
