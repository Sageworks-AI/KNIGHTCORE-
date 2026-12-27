# Ashmaw

Version `v6` of the fight: the dragon with a few big moves. Each starts with a posture you can read, and leaves an opening. The rules and all of their numbers are in `core/ashmaw.js`, at the top, under `ASHMAW`. `data/ashmaw.json` is a copy. A fight without Ashmaw is the same as in `v5`, to the last digit.

![Every posture, one by one](pictures/ashmaw.jpg)

## Its big moves

| Move | What draws it | How you see it | Way out | Open after |
| --- | --- | --- | --- | --- |
| Furnace breath | A crowd in front | It goes down on its front knees and aims for 0.7 seconds, then does not move for 0.25 | Out of the wedge, or behind a raised shield | 3 s, with its throat within reach |
| Three short breaths | The same, two times in five | The neck draws back for 0.45 seconds | A step to the side, three times | 1 s |
| Crown of fire | A crowd all round | It looks up, and rings show on the floor | Between the rings. Then back to where the first ones fell | 2 s |
| Dome | Being hit hard and fast | Plates close round it, from the floor up | Break three plates, or wait 8 seconds | 2 s, or 1.2 when it falls by itself |

- Never the same big move twice in a row. One or two plain blows come between them. The short breaths never follow the great one.
- **Fire stops at walls.** What it had left runs along the stone to both sides and up, and under a low roof it comes back over your head.
- **The second wave of the crown falls where it was safe the first time.** A test puts all six knights on a grid of places in rooms of several shapes, and everybody gets out of both waves.
- **The dome is as large as the room allows.** 6.5 metres is what it was meant to have, and it has them where the room is wide enough. The passage is 7.4 metres wide, so there it is 3.8 to each side: it ends at both walls and can only be reached from the front and the back. Whoever is inside when it closes fights on inside. The lowest plates break under heavy knights, the middle ones under the others, the highest under swift knights and out of a jump. A hole lets blows through both ways.

## Its legs

It walks and turns on two pairs of legs, and it can only turn while a pair is in the air. A foot that lands hurts whoever is under it. Every blow counts for the nearest leg. One leg hurt badly makes it kneel on that side for 2 seconds.

## Under it and over it

- **Under.** Swift knights fit under its belly: 1.21 metres, and they can go down to 0.6 of their height. They run through between the legs, cut on the way, and know where they come out before they go in. When it crouches the space closes. Who is under it then runs faster, and is hurt and pushed out if that is not enough. Nobody is left there, and nobody leaves the room.
- **Over.** While it kneels or lies open they climb it: tail, back, shoulder, a cut on each. They jump off as soon as something under them moves.

## Its frenzy

It begins with one beat that stuns whoever stands within 2.5 metres of its skin. A raised shield holds it. As long as it lasts, the skin burns: 12 life a second against it, 3.4 at two metres, nothing at four.

## Who wins

100 seeded fights each. Ashmaw alone: 400 fights for three knights.

| Against Ashmaw | Wins | Median | Shortest | Longest | Between 45 and 120 s |
| --- | --- | --- | --- | --- | --- |
| Ember Watch | 67% | 76 s | 42 s | 157 s | 97% |
| Night Oath | 38% | 81 s | 43 s | 114 s | 100% |
| All six | 83% | 98 s | 82 s | 145 s | 95% |

All other pairings are those of `v5` ([groups](12-groups.md#who-wins)). A fight has five or six big moves. The dome falls by time four times out of five.

## What is drawn

`view-3d/ashmaw.js` draws the wedge, the fire, the rings, the plates and the heat, and `view-3d/figures.js` the body. The feet stand where the rules say, and the legs fold to whatever is left between hip and paw. Signs differ in shape as well as in colour: the wedge has arrows, the second wave is dashed until the first has fallen, struck plates crack, the lane behind a shield has an edge. On the map a dome is a circle and rings are dashed.

`fight.starts(u, 'breath')` makes it begin a big move, for pages and tests. The others are `bursts`, `crown` and `dome`.

## Still open

- It does not walk while the dome stands. It turns.
- The second wave stays round Ashmaw. It does not look for another knight.
- A heavy blow does not break off the short breaths.
- Its head and tail stick out of the dome in the passage, though it draws both in.
