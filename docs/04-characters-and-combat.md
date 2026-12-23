# Characters and combat

- `core/roster.js`: who everyone is. `core/battle.js`: every rule. No drawing, both run in Node.
- `core/metrics.js`: sizes, limbs, tempo, frenzy and the rest, for a battle given `metrics:METRICS`. The rules are in `core/measure.js` and `core/beasts.js`, and [07-metrics.md](07-metrics.md) explains them. The dungeon and the passage use them.
- `view-3d/figures.js`: the bodies, built from simple shapes, and how they pose. A limb is put on the same point of the cut as the arc (`pointOf`).
- `view-3d/aura.js`: the auras of monsters, one way of moving for each.
- `view-3d/blocks.js`: turns lists of blocks into walls and floors.
- `view-3d/hall.js`: the upper walls, the vault, and how they rise.
- `view-3d/passage.js`: the room a fight is in, camera and effects. `view-3d/marks.js`: what fights leave on the room.
- `demos/passage.html`: the page, with its controls and character sheets.
- `test/battle.test.js` checks the rules. `tools/simulate.js` plays many fights and counts who wins: `node tools/simulate.js`.

```js
const fight = battle({ knights:['thorin','sigrid','kara'], monsters:['ashmaw'], seed:7 });
fight.step(1 / 60);          // advance
fight.units; fight.marks;    // state to draw
fight.events.splice(0);      // what happened, for effects and sound
```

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
| Ashmaw | fire and earth | **Furnace core.** After it breathes fire its throat stays open for three seconds and takes 60% more. At two thirds and one third of its life it roars, and everyone is thrown back. | Claw, Fire breath, Tail sweep, Falling embers |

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
A cut is `{ roll, from, to }` in degrees. Roll 0 is level and 90 is upright. The arm, the body and the arc of light are all drawn from it, so they always agree. The same numbers give the slice of the range circle that can be hit (`sectorOf`). Outside that slice nothing lands.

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

## Duels, dodges and range
Everyone locks onto one foe, and the heavy knight takes the biggest. Nearly killing a monster brings its kin. A dodged blow carries on and can hurt someone else. Each fighter stands between two circles: it walks in until the foe is inside the outer one, and gives ground or blocks when somebody enters the inner one.

## Marks on the room
Skills leave a patch for their element on the floor, and on the wall when they reach it: scorch, frost, cracks, burn lines, scour, stain, wet, roots. Plain cuts close to a wall leave a slash. At most 70 at once, or 110 with metrics, fading with time. With metrics limbs leave claw marks, dents and gouges, two marks that meet become a third (steam, live water, blaze, black ice, mud), and a spot that is struck again looks chipped, cracked, then broken. The boss's breath sweeps from wall to wall and scorches both.

## Balance
With metrics, 100 seeded fights each (`node tools/simulate.js --metrics`), how often the knights win:

| | Shallow Brood | Deep Brood | Grave Pack | Ashmaw |
|---|---|---|---|---|
| Ember Watch | 69% | 60% | 98% | 93% |
| Night Oath | 73% | 54% | 38% | 32% |

Six knights beat Ashmaw 88% of the time.

With the plain rules, when the engine began:

| | Shallow Brood | Deep Brood | Grave Pack | Ashmaw |
|---|---|---|---|---|
| Ember Watch | 79% | 28% | 100% | 88% |
| Night Oath | 91% | 66% | 59% | 34% |

Six knights beat Ashmaw 55% of the time. Two results stand out: Ember Watch never loses to the Grave Pack, and struggles with the Deep Brood.
