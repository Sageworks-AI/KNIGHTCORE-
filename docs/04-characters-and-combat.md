# Characters and combat

- `core/roster.js`: who everyone is. `core/battle.js`: every rule. No drawing, both run in Node.
- `core/packs.js`: fighters from outside, in a pack. See [14-packs.md](14-packs.md).
- `core/metrics.js`: sizes, limbs, tempo, frenzy and the rest, for a battle given `metrics:METRICS`. The rules are in `core/measure.js` and `core/beasts.js`, and [07-metrics.md](07-metrics.md) explains them. The dungeon and the passage use them.
- `core/movement.js`: places round a foe, the taunt, blows that are held or travel, and walls, for fights of `v4`. `view-3d/moves.js` draws them. See [11-movement.md](11-movement.md).
- `core/groups.js`: debuffs by distance, three blows in a row, webs, and monsters in groups, for fights of `v5`. `view-3d/groups.js` draws them. See [12-groups.md](12-groups.md).
- `core/ashmaw.js`: the big moves of Ashmaw, its legs, and knights under and over it, for fights of `v6`. `view-3d/ashmaw.js` draws them. See [13-ashmaw.md](13-ashmaw.md).
- `core/versions.js`: the versions of the fight. `core/play.js`: a fight on a fixed step, saved and played again. See [Versions and replays](#versions-and-replays).
- `view-3d/figures.js`: the bodies, built from simple shapes, and how they pose. A limb is put on the same point of the cut as the arc (`pointOf`).
- `view-3d/aura.js`: the auras of monsters, one way of moving for each. `view-3d/knight-aura.js`: those of the knights, by the rules in `core/aura.js` ([09-aura.md](09-aura.md)).
- `core/body.js`, `core/knight-bodies.js` and `view-3d/joined.js`: a knight as one connected body. In fights of `v3` and later it corrects the pose, so that the weight stays over the feet, the feet stay where they stand and the trunk answers the swing. From `v4` on fights take their times from it. See [10-connected-body.md](10-connected-body.md), also for the times a body would need for every cut.
- `view-3d/blocks.js`: turns lists of blocks into walls and floors.
- `view-3d/hall.js`: the upper walls, the vault, and how they rise.
- `view-3d/passage.js`: the room a fight is in, camera and effects. `view-3d/marks.js`: what fights leave on the room.
- `demos/passage.html`: the page, with its controls and character sheets.
- For building, `?body` in the address of the page shows the joints, the centre of gravity and each part's clock, and `?angles` the hidden angles of the auras.
- `test/battle.test.js` checks the rules. `tools/simulate.js` plays many fights and counts who wins: `node tools/simulate.js`.

```js
const fight = battle({ knights:['thorin','sigrid','kara'], monsters:['ashmaw'], seed:7 });
fight.step(1 / 60);          // advance
fight.units; fight.marks;    // state to draw
fight.events.splice(0);      // what happened, for effects and sound
```

## Versions and replays
A version is one set of fight rules, listed in `core/versions.js`. `v1` is the plain rules, `v2` adds the metrics, `v3` adds [the codex](08-codex.md), `v4` adds [movement](11-movement.md), `v5` adds [groups](12-groups.md), `v6` adds [Ashmaw](13-ashmaw.md). A later version is a layer over the one before.

- A released version never changes its fights. New rules are a new version.
- Every version has its own record of seeded fights in `data/`, and `test/versions.test.js` plays them again: `golden.json` for `v1`, `golden-metrics.json` for `v2`, `golden-codex.json` for `v3`, `golden-movement.json` for `v4`, `golden-groups.json` for `v5`, `golden-ashmaw.json` for `v6`.

```js
import { play, replay } from './core/play.js';

const run = play({ knights:['thorin','sigrid','kara'], monsters:['ashmaw'], seed:7, version:'v2' });
run.advance(seconds);                          // on every frame, with the time it took
const saved = JSON.stringify(run.record());    // the setup and the number of steps
replay(JSON.parse(saved)).fight;               // the same fight, at the same moment
```

`play` moves a fight in steps of 1/60 of a second and keeps the time left over for the next call, so every frame rate gives the same fight. `run.between` says how far along the next step is, and the passage draws bodies that far between their last two places. `battle({ ..., version:'v2' })` gives the bare battle, to step by hand.

A room of a dungeon is saved whole. Its seed and age bring it back only if nobody moved the dial or opened new pages in the meantime.

**The limit:** a replay is exact within one JavaScript engine. Another browser may differ slightly, because its `Math` functions may round differently.

## Knights
| Name | Class | Element | Weapon | Home guard | Technique |
|---|---|---|---|---|---|
| Thorin | Heavy | Fire | Greatsword | Side guard | Iron Wrath: Furnace cleave, Burn the marrow, Eruption |
| Sigrid | Middle | Ice | Sword and shield | Middle guard | Reversal Codex: Shield rush, Shared breath, Frost ring |
| Kára | Light | Wind | Long thin blade | Close guard | Phantom Cut: Air crescent, Draw cut, Gale step |
| Ragnar | Heavy | Earth | Slab blade | Tail guard | Earthfall Verdict: Fault line, Rampart swing, Quake drop |
| Freya | Middle | Lightning | Dual blades | Low guard | Torrent of Blades: Cathode cut, Anode cut, Closed circuit |
| Eira | Light | Void | Short curved blade | Pressing guard | Aura Severance: Slip through, Cut the thread, Fold (the one a miss does end) |

## Monsters
| Name | Elements | Core | Attacks |
|---|---|---|---|
| Hollow Loom | void and nature | **Corruption core.** Its hits can stain a knight's element core. That is the only thing that stops a technique once its last skill has begun. | Thread tug, Root snare, Unweave |
| Cairnback | earth and fire | **Pressure core.** The more it is hurt, the harder it hits, up to 70% harder. | Slab charge, Kiln breath, Cave-in |
| Squall Splinter | wind and lightning | **Energy core.** Every second attack fuses both elements. Other cores need four. | Splinter rain, Falling spark, Eye of it |
| Siltjaw | water and ice | **Hunger core.** Eats burnt life. Whenever a knight nearby burns ether, it heals by twice as much. | Undertow, Ice snap, Black ice |
| Cinder Coil | fire and wind | **Pressure core.** The more it is hurt, the harder it hits, up to 70% harder. | Fire lance, Tail lash, Firestorm |
| The Unblinking | void and lightning | **Corruption core.** Its hits can stain a knight's element core. That is the only thing that stops a technique once its last skill has begun. | Long gaze, Closing lids, Second sight |
| Grave Leech | void and nature | **Husk core.** Every time it attacks it grows a plate of bone, up to three. Each plate swallows most of one blow, then breaks. | Grave rake, Latch, Exhume |
| Ashmaw | fire and earth | **Furnace core.** After it breathes fire its throat stays open for three seconds and takes 60% more. At two thirds and one third of its life it roars, and everyone is thrown back. | Claw, Fire breath, Tail sweep, Falling embers. In `v6` [its big moves](13-ashmaw.md) take the place of the breath |

With metrics these are only part of it. Two plain blows with a limb come between them, and each monster has more:

| Name | Height | Tempo | With its limbs | Two more skills | Killing blow |
|---|---|---|---|---|---|
| Hollow Loom | 1.2 to 4.1 m | lurker | Rake, Leg sweep, Leg spear, Spit | Trip line, Needle fall | Last knot, from size 1.5 |
| Cairnback | 1.9 to 3.6 m | titan | Stomp, Bite, Pounce | Rolling slab, Slag spit | Burial |
| Squall Splinter | 0.9 to 1.8 m | swarm | Wing cut, Dart, Spit, Shed | Glass dive, Static net | none |
| Siltjaw | 1.0 to 2.0 m | hunter | Bite, Rake, Back lash, Pounce | Riptide, Frost breath | none |
| Cinder Coil | 1.8 to 3.7 m | hunter | Bite, Back lash, Rising hook, Dart, Spit | Ring of cinders, Updraft | none |
| The Unblinking | 1.2 to 2.3 m | reaper | Back lash, Leg spear, Spit, Shed | Cross gaze, Dark bloom | Last look |
| Grave Leech | 1.3 to 2.8 m | swarm | Rake, Rising hook, Pounce, Spit | Bone throw, Hands below | none |
| Ashmaw | 5.9 m | sovereign | Rake, Stomp, Bite, Back lash, Wing cut, Pounce | Wing storm, Magma step | Kingsfall |

**Height** is the range they are born in. `node tools/simulate.js --metrics` plays with whatever the seed gives.

## One cut, three numbers
A cut is `{ roll, from, to }` in degrees. Roll 0 is level and 90 is upright. The arm, the body and the arc of light are all drawn from it, so they always agree. Where the connected body turns the trunk, the arm is turned back by as much. The same numbers give the slice of the range circle that can be hit (`sectorOf`). Outside that slice nothing lands.

## Basics and guards
| Guard | What it is |
|---|---|
| High guard | Blade above the head. The strongest cuts fall from here. |
| Side guard | Blade upright at the shoulder. Diagonals, either way. |
| Middle guard | Point at the throat. The shortest road to a thrust. |
| Low guard | Point at the floor. Looks open, and is not. |
| Tail guard | Blade behind the body, its length hidden. Rising cuts start here. |
| Hanging guard | Hands high, point down. Blows slide off it. |
| Close guard | Hands at the hip. The draw cut lives here. |
| Pressing guard | Almost sitting, blade across. For the legs. |

Every basic leaves one guard and arrives in another, so the next cut starts where the last one ended. That is also what fills the pauses. Each knight has a home guard and its own five or six basics.

| Basic | From | To |
|---|---|---|
| Falling cut | High guard | Low guard |
| Shoulder cut | Side guard | Low guard |
| Rising cut | Tail guard | High guard |
| Returning cut | Low guard | Side guard |
| Level cut | Side guard | Tail guard |
| Crossing cut | Low guard | Middle guard |
| Thrust | Middle guard | Middle guard |
| Draw cut | Close guard | Side guard |
| Hanging cut | Hanging guard | Low guard |
| Leg cut | Pressing guard | Tail guard |
| Long lunge | Close guard | Middle guard |

## How a knight decides
1. A blow is coming and it sees it: parry, step back, or go under, by its own odds, then answer at once. A parry leaves the foe open.
2. The foe is open or staggered: its signature chain, or a technique if the aura is there.
3. A skill, only when its own wait of 6.5 to 10.5 seconds has passed.
4. Otherwise a basic from the guard it is in.

Per fight with the plain rules, all knights together, on average: 39 basics, 11 chain cuts, 8 skills and 9 steps of techniques.

With `v4`, before all of this: a heavy knight may call, a knight with a clear road may send a blow, one whose friend has the monster's eye may hold a cut, and middle and swift ones first go to their place and let the heavy one begin.

With `v5`: the nearest free friend goes to a knight who hangs in a web and cuts it down, before anything else but an answer to a blow.

## How a monster decides
From `v5` on, in this order:
1. Its leader has just fallen: it runs for two seconds.
2. Its group is in a round and its turn has not been: it goes to its place and waits.
3. It is not its turn to strike: a friend is still in the first half of its draw. Nobody waits longer than 0.9 seconds.
4. A Hollow Loom throws strings at whom it can catch.
5. Three blows in a row, every 8 to 12 seconds, with the foe in reach.
6. Otherwise what it did before: its killing blow, its skills and its plain attacks.

## Duels, dodges and range
Everyone locks onto one foe, and the heavy knight takes the biggest. Nearly killing a monster brings its kin. A dodged blow carries on and can hurt someone else. Each fighter stands between two circles: it walks in until the foe is inside the outer one, and gives ground or blocks when somebody enters the inner one.

## Marks on the room
Skills leave a patch for their element on the floor, and on the wall when they reach it: scorch, frost, cracks, burn lines, scour, stain, wet, roots. Plain cuts close to a wall leave a slash. At most 70 at once, or 110 with metrics, fading with time. With metrics limbs leave claw marks, dents and gouges, two marks that meet become a third (steam, live water, blaze, black ice, mud), and a spot that is struck again looks chipped, cracked, then broken. The boss's breath sweeps from wall to wall and scorches both.

## Traps in the room
A battle asks its room for traps (`room.traps`, see [the dungeon](03-dungeon.md)). They hurt both sides, and a knight can push a foe into one. Damage is a share of a whole life: spikes 12%, blade 14%, stone 15%, fire 8% and a short burn, gas 1.5% every half second, frost none. Stone and spikes stagger, but not a boss and not somebody inside a technique. In 200 fights in rooms with a trap, a set of three knights against what lives on that floor, the winning side changed in 5. With evenly matched sets it changed in 51, where another seed alone changes 80. A room without traps gives the same fight as before, so there is no new version of the rules.

## Balance
100 seeded fights each. For `v3` see [the codex](08-codex.md#what-it-does-to-a-fight), and for `v4`, where every pairing is between 30% and 90%, [movement](11-movement.md#who-wins). `v5` keeps every pairing in the same range, the six groups too: [groups](12-groups.md#who-wins). `v6` changes only the fights with Ashmaw: 67%, 38% and 83% ([Ashmaw](13-ashmaw.md#who-wins)). The numbers moved a little when the simulation went from 30 steps a second to the 60 that the game uses. The rules did not change.

With metrics (`node tools/simulate.js --version v2`), how often the knights win:

| | Shallow Brood | Deep Brood | Grave Pack | Ashmaw |
|---|---|---|---|---|
| Ember Watch | 77% | 57% | 97% | 86% |
| Night Oath | 80% | 54% | 49% | 43% |

Six knights beat Ashmaw 78% of the time, and both broods together 80%.

With the plain rules (`node tools/simulate.js --version v1`):

| | Shallow Brood | Deep Brood | Grave Pack | Ashmaw |
|---|---|---|---|---|
| Ember Watch | 81% | 23% | 100% | 95% |
| Night Oath | 92% | 72% | 55% | 32% |

Six knights beat Ashmaw 66% of the time, and both broods together 84%. Two results stand out: Ember Watch never loses to the Grave Pack, and struggles with the Deep Brood.
