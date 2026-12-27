# Movement

Version `v4` of the fight: where fighters stand, when they commit, and what walls do. [The codex](08-codex.md) still decides how each exchange ends. The rules and all of their numbers are in `core/movement.js`, at the top, under `MOVEMENT`.

![What is new: a charge, a taunt, four blows that travel, a body and a wall](pictures/movement.jpg)

## Places

Counted in degrees from where the foe faces, on either side.

| Who | Where | What they do there |
| --- | --- | --- |
| Heavy | 0 to 25° | Goes first and holds its eye |
| Middle | 40 to 80°, a step behind | Strikes once the foe has begun its answer. Takes the front when the heavy guard is folded past 60° |
| Swift | 110 to 180° | The same, from the back |

- Nobody waits longer than 2.2 seconds, and nobody waits when the foe is open.
- Two of one kind take two sides. Where a wall is in the way, the other side is used.
- A pack stands round a knight in the same way, and still hunts as before.
- Against Ashmaw each knight is in its place about nine tenths of the time, swift ones eight. With one foe each, places do not matter and are not used.

## The taunt

Heavy knights only. They call when a friend is hunted or badly hurt. Every monster within 8 m turns to them for 5 seconds, a boss for 3.5, and a hunt is over. A second call on the same monster within 20 seconds lasts half as long, and the next one can come after 14.

**The price:** they stand planted for as long as it lasts. They cannot step, dodge or get out of a killing blow, and only their guard helps them. A taunt stops neither a frenzy nor a killing blow. It only decides whom they are meant for. Ragnar's also slows whatever is near.

## Holding a blow

Knights and monsters do it in the same way.

| Stage | Angle | What happens |
| --- | --- | --- |
| Gather | 0 to 30° | One strong hit ends it |
| Climb | 30 to 90° | The force grows, and a field pushes others out, the light ones most |
| Closed | 90° | A quarter of a second, perfectly still. The aim is fixed |
| Let go | | Up to 1.8 times as hard. Aura that spills makes it less |
| Empty | | Open for 1 second, a boss for 2 |

Whoever holds a blow can creep, but not dodge or block. Losing 8% of a life breaks it, for a boss 3.5%. It is let go early when the prey steps out of reach, with the force of the angle it had. Not every blow is held: a knight does it while a friend has the monster's eye, a monster with two in five of its element attacks. Killing blows, breath and rain are never held.

## Walls

| | |
| --- | --- |
| No way back | With stone behind, a step back becomes a step along the wall |
| Into the wall | A body that was pushed stops, staggers, and loses 2% of its life for each metre it had left. The wall keeps the dent |
| Off the wall | A swift knight or monster who runs into a wall leaves it mirrored, like light |
| Blade on stone | The length of arm and weapon is followed along the cut. Where it meets a wall the cut ends, the wall is scratched, and the swing recovers late. If that is before the foe, it hits nobody |
| Shelter | What flies stops at the wall and spreads along it |

Knights notice seven times in ten that a cut has no room, and take another. Limbs of monsters are not stopped by stone.

## Blows that travel

Held first, then let go. They cost 24 to 26 aura and come back after 16 seconds. The swift have none.

| Knight | Blow | How it travels |
| --- | --- | --- |
| Thorin | Rolling furnace | A low wave that widens as it rolls and leaves the floor burning |
| Ragnar | Marching stones | Five slabs, one after another. Each is a blow, the last nearly twice as hard |
| Sigrid | Frost disc | Flat and spinning at the waist. It comes off one wall and may hit again |
| Freya | Crossed bolts | Two from two sides. They strike hardest where they meet, and reach those who float |

## The body sets the pace

Cuts, turns, steps and jumps take the time that [the connected body](10-connected-body.md) needs. No number says that a heavy weapon is slow. Give Kára a greatsword and she is.

- Where the rules were within a tenth of the body, they are kept: Sigrid's shoulder cut, her crossing cut, and the second beat of her chain.
- **Swift cuts take about twice as long as before.** Kára's draw cut goes from 0.31 to 0.81 seconds. So that this costs them nothing, a cut that takes longer lands harder by as much.
- **Heavy cuts take less.** Thorin's falling cut goes from 1.84 to 1.15 seconds. The time won is a pause after it, with the blade down, in which he can answer.
- An answer starts with the blade already drawn back, so it leaves that part out.
- A jump is as high as the legs make it: Kára 0.72 m in 0.77 seconds, where the rules had 2.30 m in 0.36.
- **Not taken from the body:** a rush. Counting each step in full would make 5 m take about 1.1 seconds, which is a walk. The legs take turns, so every step after the first counts half: 0.67 seconds. The runs up a wall keep their old times too.

## Who wins

`node tools/simulate.js --version v4`, 100 fights each, the same seeds:

| | Shallow Brood | Deep Brood | Grave Pack | Ashmaw |
| --- | --- | --- | --- | --- |
| Ember Watch | 85% | 66% | 88% | 81% |
| Night Oath | 77% | 45% | 35% | 58% |

Six knights beat both broods together 70% of the time, and Ashmaw 65%.

Only numbers of `v4` were changed to get there. The monsters of the Grave Pack hit 23% harder than in `v3`, the Shallow Brood 4% harder, the Deep Brood about as hard, and Ashmaw 16% softer, because he now has to deal with knights who hold blows behind him and a wall he pushes them into.

## Use it

```js
const fight = battle({ knights:['thorin', 'sigrid', 'kara'], monsters:['ashmaw'], seed:7, version:'v4' });
fight.flights;                         // the blows on their way, to draw
fight.units[0].charge;                 // { deg, stage } while a blow is held, or null
placeOf(fight, fight.units[2], ashmaw);  // where this knight belongs
```

New events: `place`, `taunt`, `turned`, `charge`, `letgo`, `chargebroken`, `slam`, `kick`, `pinned`, `stone`, `far`, `slab`, `bounce`, `cross`, `spread`. `view-3d/moves.js` draws them. What a fight keeps on a fighter is put down by `fight.forget(u)`.

## Still open

- Nobody goes under the belly of a tall monster or over its back. In `v6` swift knights do, with [Ashmaw](13-ashmaw.md#under-it-and-over-it) only.
- A character shown alone cuts in the time of its body, but its page has no button for the taunt or the blow that travels.
- The map does not draw the blows that travel.
