# Metrics

`core/metrics.js` holds every number that says how big, how fast, how far and how fierce. `core/measure.js` does the sums. `core/beasts.js` lets monsters act on them. A fight uses them only when it is given them:

```js
battle({ knights, monsters, seed, metrics:METRICS });
createLife(dungeon, { metrics:METRICS });
```

Without `metrics` the engine plays exactly as before, and `data/golden.json` proves it. With them, `data/golden-metrics.json` is the record.

## What the rules now give you to draw
| On a monster | What it is |
|---|---|
| `u.size`, `u.sizeName`, `u.top` | Size as a multiple, its name, and the top of its head in metres |
| `u.bands` | `{ stand, close, mid, far }` in metres from its middle. `far` is 0 if it cannot throw |
| `u.act.sk.slice` | The slice of a limb's attack, `[from, to]` in degrees round the body. `sectorOf` returns it too |
| `u.act.sk.limb`, `u.act.cuts` | The limb that strikes, and its arc: `{ limb, at, roll, from, to }`. `from` and `to` are counted from `at` |
| `u.heat`, `u.frenzy`, `u.spent` | The overload meter 0 to 1, the frenzy while it lasts, seconds of standing open after it |
| `u.hunt` | `{ on, side, go }` while it hunts the weakest knight |
| `u.act.sk.execute` | It is winding up a killing blow |

On the fight: `fight.height` is the height of the room now, in metres. Marks have `wear`, the force that has landed on that spot.

| Event | When |
|---|---|
| `impact` | An attack of a monster lands on the room: `x, z, force, sk` |
| `frenzy`, `spent` | A monster is overloaded, and is worn out after it |
| `mark`, `strike` | The pack has chosen `on`, and goes in together |
| `end`, `endbroken`, `ended` | A killing blow begins, is broken, or has killed `u` |
| `react` | Two marks met: `m`, `from`, `kind` |

## How the numbers work
- **The floor a limb owns.** It runs from halfway to the limb on its left to halfway to the limb on its right. That angle and the limb's reach make an area. Reaching further keeps the area, so the angle closes: `angle = own angle x (own reach / reach)²`. Close is a wide arc, mid a narrow one, far a line. The arc of light, the circle on the floor and who is hit are all this one slice.
- **Size.** Each monster is born between the two numbers in `vary`. `growth` says what size does to reach, life, force, speed and the tempo of its attacks. A boss keeps its own life.
- **Tempo.** Swarm: fast and weak. Hunter: fast and strong. Lurker: creeps, then rushes. Titan: slow and heavy. Reaper: patient, with a killing blow. Rank adds speed.
- **Frenzy.** Life lost fills a meter that leaks, so only quick damage or a crowd sets it off. Then it works through its sequence, and stands open after it.
- **The weakest.** Wounds count most, then being caught, a small body, and being alone. At most two hunt one knight.
- **Killing blows.** Nothing blocks or parries them. A knight can get clear, or the others can hurt the monster enough to break it. They come back after 55 to 70 seconds.
- **Room height.** Half the outside angle of the room is the angle at which somebody inside looks up at the top of the wall. A triangle gives 60°, an octagon 22.5°. If anybody in the room needs more headroom than that, the room rises, and settles slowly once they have gone.
- **Roofs.** `structures` has one ceiling for each number of sides. A furnished room has its own (`room.roof`, see [03-dungeon.md](03-dungeon.md)), and `ceilingAt` reads that instead. Such a roof leaves the wall at its pitch and is level at the top, so it climbs half as far as that angle would: `inner radius x tan(pitch) / 2`. It never begins below 65% of the height, and nobody's head is above 1 / `headroom`, which is 64.5%. It rises with the room, and the dial stretches it. `roofs` holds its numbers.
- **Objects.** `objects` says how many, how large, and where each kind may be. `body` and `air` are the narrowest body and the distance it keeps from a wall. They decide what fits in a corner.

## Balance
How often the knights win is in [04-characters-and-combat.md](04-characters-and-combat.md#balance). Run `node tools/simulate.js --version v2` after changing a number, and turn `balance` in `metrics.js` last.
