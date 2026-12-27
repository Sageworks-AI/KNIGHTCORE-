# Groups

Version `v5` of the fight: monsters that fight as monsters. What their aura does to a body, three blows in a row, webs, and monsters that belong together. The rules and all of their numbers are in `core/groups.js`, at the top, under `GROUPS`. `data/groups.json` is a copy.

![What is new: the six groups, a web being cut, and the signs](pictures/groups.jpg)

## What an aura does, by distance

The field of a monster is as wide as its close reach. Against its skin a debuff has full strength, at the edge of the field none, and halfway a quarter: `(1 - d / R)` squared.

| Debuff | From | At full strength | What helps |
| --- | --- | --- | --- |
| Burn | Cinder Coil | 5 life a second, for 3 seconds after the last touch | Water puts it out |
| Chill | Siltjaw, its bite | Steps and swings 40% slower | Distance |
| Static | Squall Splinter, the third look of the Unblinking | A meter that fills while you stay. Full, it stuns for 0.8 seconds | Stepping out before it is full |
| Weight | Cairnback | Jumps half as high, dodges a third shorter | Distance |
| Drench | Siltjaw | Every push carries a third further. Puts out burn | Distance |
| Drain | Hollow Loom, the Unblinking | 6 aura a second | Breaking its look |
| Rot | Grave Leech | Healing does nothing | Sigrid's life field |

- A knight has two at most. The same one starts again and never adds up.
- After a stun there is no other for 6 seconds, whatever would have caused it: a meter, a blow, a wall or a trap.
- A knight whose aura is open wide enough burns all of them off. That is decided by [the codex](08-codex.md), as before.
- Each has a shape of its own over the knight's head, so nobody has to know the colours.

## Three blows in a row

Every 8 to 12 seconds a monster lets its aura rise for 0.6 seconds, and its field is open while the three blows last. Each blow uses another limb. After the third it is open for 1.3 seconds. Harm of 5% of its life while the aura rises breaks it, and so does anything that stops a blow.

| Monster | First | Second | Third |
| --- | --- | --- | --- |
| Hollow Loom | Front leg, left | Front leg, right | Strings from a back leg |
| Cairnback | Foot, left | Foot, right | Head |
| Squall Splinter | Wing, left | Wing, right | Dive with the beak |
| Siltjaw | Claw, left | Claw, right | Bite, chills |
| Cinder Coil | Tail, from the left | Tail, from the right | Bite |
| The Unblinking | Root, left | Root, right | Look, static |
| Grave Leech | Claw, left | Claw, right | Hind leg, holds on for 1.5 seconds |

A chain only uses limbs that the monster has in `core/metrics.js`. Three of them are therefore not what was first asked for: the Cairnback ends with its head, because it has no two fore stumps to bring down together, the first two looks of the Unblinking are roots, and the Leech has no jaw to latch on with. Both blows of the Coil are the same tail, on two sides.

## Webs

The Hollow Loom throws three strings, one after the other. Each one that hits slows. Enough of them, and the knight hangs: no step, no swing.

| Build | Strings | Dries in |
| --- | --- | --- |
| Heavy | 3 | 1.6 s |
| Middle | 4 | 4.5 s |
| Swift | 9 | 8 s |

- A web has 10 life for each string, and a bar that shows it. It dries by itself, so nobody is held for ever.
- The nearest friend who is free comes and cuts. Fire counts twice.
- It falls when its spider falls. One spider holds one knight.
- Nobody aims a killing blow at a knight in a web, and whoever is free again cannot be caught for 4 seconds.
- Strings that do not make a whole web let go after 5 seconds.

## The six groups

| Group | Who | A round | How to break it |
| --- | --- | --- | --- |
| The brood | Looms, one of them large | The small ones tie, the great one comes for whoever hangs | Cut the strings, or the small ones first |
| The shoal | Squalls | They circle and dive one after the other | Stop the first, and the others lose the beat |
| The river pair | Two Siltjaws | One in front drenches, one behind bites a drenched knight nearly three times as hard | Step out, and their jaws meet |
| The grave pack | Leeches | One latches on, the others drink | Fire on the one that holds |
| Stone and storm | A Cairnback and Squalls | The stone holds the front, the storm goes over it | Taunt the stone |
| The watched | An Unblinking and Leeches | The eye drains the weakest from afar, the leeches collect | Stand between them |

For all of them:

- The largest leads, and has a crown of light. Threads join those who are near each other.
- They take turns. Nobody starts while a friend is in the first half of its draw, and at most two of their blows land within half a second.
- Within 4 m they share aura and push harder, 10% for each friend.
- Each hits for less: 85% as two, 70% as three, 60% as four. `GROUPS.power` gives some of that back, never all of it.
- When the leader falls the others scatter for 2 seconds and then fight on as single monsters.

On a floor of a dungeon after a plan, monsters of one group look for each other, and stay together once they have met. They still never leave their floor. In the first minutes about one in six of them is in company, where it was one in fourteen.

## Who wins

`node tools/simulate.js --version v5`, 100 fights each, the same seeds:

| | Shallow Brood | Deep Brood | Grave Pack | Ashmaw |
| --- | --- | --- | --- | --- |
| Ember Watch | 79% | 83% | 89% | 81% |
| Night Oath | 77% | 69% | 56% | 56% |

| | The watched | Stone and storm | The brood | The shoal | The river pair | The grave pack |
| --- | --- | --- | --- | --- | --- | --- |
| Ember Watch | 79% | 85% | 88% | 68% | 88% | 81% |
| Night Oath | 57% | 78% | 62% | 66% | 49% | 54% |

Six knights beat both broods together 88% of the time, and Ashmaw 64%. Only numbers of `v5` were changed to get there.

## Use it

```js
const g = GROUPS.list.find(g => g.id === 'brood');
const fight = battle({ knights:['thorin', 'sigrid', 'kara'], monsters:g.pick, sizes:g.sizes, seed:7, version:'v5' });
fight.units[2].ills;                   // [{ kind, k, left, by }], k from 0 to 1
fight.units[2].web;                    // { n, most, life, full, held, by }, or null
fight.strings; fight.bands;            // strings in the air, and the groups with their leaders
```

New events: `ill`, `cured`, `stunned`, `chain`, `link`, `chainbroken`, `chainend`, `volley`, `string`, `webbed`, `cutweb`, `freed`, `latch`, `unlatched`, `band`, `round`, `roundbroken`, `scatter`, `meet`. `view-3d/groups.js` draws them. What a fight keeps on a fighter is put down by `fight.forget(u)`.

## Still open

- Ashmaw has none of this. In `v6` it has [big moves of its own](13-ashmaw.md).
- A monster shown alone on its page lists its three blows, but does not play them there.
- The map does not show which monsters are a group.
