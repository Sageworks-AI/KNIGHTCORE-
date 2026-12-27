# What stays as it is

What is on this page does not change without a new major version, the first number in `package.json`. New things may be added at any time. The version is still `0.0.0`: the promise begins with `1.0.0`. Until then this page says what is meant to stay, and a change to it is told in the pull request that makes it.

`test/stable.test.js` compares these lists with the code.

## What can be imported

From `index.js`:

| Name | What it is |
|---|---|
| `play` | `play({ knights, monsters, seed, version, room, sizes, packs })`, a fight on a fixed step. It gives back `fight`, `advance(seconds)`, `step()`, `steps`, `between` and `record()` |
| `replay` | `replay(record, { packs })`, a saved fight, ready to go on |
| `battle` | `battle({ knights, monsters, seed, version, room, sizes, packs })`, the fight by itself. You call `step(1 / 60)` |
| `sectorOf` | `sectorOf(def, blow)`, the slice a blow can hit: two angles in radians from straight ahead |
| `VERSIONS` | The versions of the rules, oldest first: `{ id, name, says }` |
| `ENGINE` | The version of the engine, as a text |
| `buildDungeon` | `buildDungeon(seed, plan)`, or `buildDungeon(seed)` for three plain floors |
| `FLOORS` | The plan of the ten floors |
| `furnish` | `furnish(room)` gives a room its roof and objects |
| `createLife` | `createLife(dungeon, { version, knights, monsters, packs })`. It has `step(dt)`, `actors`, `scenes`, `events`, `fighting(id)`, `listen(fn)` and `visit(id)` |
| `createWalk` | `createWalk(dungeon, id)`, a visitor on foot: `step(dt, { ahead, side, turn }, bodies)`, `turn(dx, dy)`, `enter(id)`, `room`, `x`, `y`, `z`, `look`, `tilt`, `events` |
| `createWaypoints` | `createWaypoints(life)`: `cleared`, `has(id)`, `can(id)`, `travel(you, id)`, `save()`, `load(saved)` |
| `KNIGHTS` | Our knights |
| `MONSTERS` | Our monsters |
| `ELEMENTS` | The eight elements, each with `name`, `color` and `glyph`, an SVG path |
| `definePack` | `definePack(pack)` checks a pack and makes it ready to hand in |
| `createWorld` | `createWorld({ w, h, chaos, seed })`, the elements by themselves in a field: `add(element, { x, y, level })`, `step(dt)`, `bodies` |

From `view-3d/index.js`:

| Name | What it is |
|---|---|
| `showFight` | `showFight(box, setup, { view, look, from, paused, again, turn, onEvent })`. It gives back `ready`, `paused`, `fight`, `run`, `play()`, `pause()`, `next()`, `show(run)` and `follow(scene)` |

From `view-svg/index.js`:

| Name | What it is |
|---|---|
| `drawMap` | `drawMap(svg, page, { plan, active, cleared, onPick })` |
| `moveMap` | `moveMap(svg)`, on every frame |
| `lifeView` | `lifeView(svg, life, page)`, which gives back `draw()` |
| `roomSvg` | `roomSvg(room)`, a room from above, as text |
| `elementsView` | `elementsView(world, svg)`, which gives back `draw()` |

The look of what the views draw may change at any time.

## A fight, to read

`fight.units`, `fight.events`, `fight.time`, `fight.over`, `fight.room` and `fight.height`. Of everybody in `units`: `def`, `side`, `x`, `y`, `z`, `dir`, `r`, `life`, `max`, `aura`, `alive`, `act` and `guardAt`. Of a blow, `act.sk`: `id`, `range`, `wind`, `time` and `shape`. Of `def`: `id`, `name`, and `cls`, `el` and `weapon` for a knight or `els` for a monster. The [guide](guide.md#draw-it-yourself) says what they mean. A unit has more fields than these. They are internal.

## Events of a fight

Every event has `type`, `at` and `u`. These keep their name, their meaning and these fields:

| Event | Fields |
|---|---|
| `lock` | `on` |
| `cast` | `sk` |
| `cut` | `cut`, `sk`, `hit` |
| `hit` | `by`, `n`, `el` |
| `block` | `by` |
| `parry` | `by` |
| `dodge` | `by`, `how` |
| `miss` | `sk` |
| `heal` | `n` |
| `freeze` | |
| `stagger` | |
| `technique` | `T` |
| `techdone` | `T` |
| `fall` | `by` |
| `over` | `won` |

A fight says many other things, and later versions say more. They help the views and may change, so pass over any `type` you do not know.

## Events of a dungeon

Every event of `life` has `type` and `at`:

| Event | Fields |
|---|---|
| `meet` | `room` |
| `join` | `actor`, `room` |
| `won` | `room`, `side` |
| `fell` | `actor`, `room` |
| `back` | `actor`, `room` |
| `cast` | `actor`, `el` |
| `grew` | `page` |
| `doors` | `room` |
| `stairs` | `link`, `open` |

`actor` is a place in `life.actors`, and `room` one in `dungeon.rooms`.

## Data you may keep

- **A pack.** Every word in [packs](14-packs.md), what it means, and what is taken when it is left out. A pack that passes today passes later.
- **A plan of floors.** Every word of [a floor](14-packs.md#a-floor).
- **A recorded fight**, what `run.record()` gives: `{ engine, setup, steps, packs }`.
- **Saved waypoints**, what `ways.save()` gives: `{ seed, floors, plan, cleared }`.

## Released versions of the fight

`v1`, `v2`, `v3`, `v4`, `v5`, `v6`

A released version keeps its fights to the last digit. New rules are a new version. `data/golden*.json` holds seeded fights of each, and the tests play them again. Without a version, a fight goes by `v1`.

## What is not promised

- **Everything else.** Whatever is not named here is internal, also when it can be imported by its path.
- **The same dungeon from the same seed** in another major version. In this one, a dungeon with a plan may still change when a mistake in it is put right. A recorded fight in a room of a dungeon has the room in it, so it does not mind.
- **The same fight in every browser.** The rules use `Math.sin` and its kin, whose last digit a browser may choose for itself. Whether that ever turns a fight has not been compared between browsers. The tests play them in Node 22.
- **Speed.** Frame rates are not part of the promise.
- **Links to the demos.** The addresses of the pages in `demos/`, with what stands behind the `?`, are for those pages.
- **An npm package.** There is none. `package.json` says `private`, and `exports` in it is for whoever takes the folder into a project.
- **three.js.** The views are made for r128, the copy in `vendor/`. They have not been tried with a later one.
