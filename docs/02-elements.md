# Elements

Source: `core/elements.js` (the elements), `core/world.js` (the world they act in) and `view-svg/elements.js` (the drawing).

Each element is one entry with two halves. `code.run(self, world, dt)` is what it does to the things around it. `scale.at(level, self, world)` returns the numbers that `run` reads, so growth is part of the element and not a shared table. Levels run 1 to 84, in seven gates of twelve.

| Element | Code effect | Scaling effect | Grows by |
|---|---|---|---|
| Lightning | **Recursion.** The strike calls itself. It hits the nearest body, then runs again from there, 15% weaker each time. | **One call deeper.** Each gate adds one more jump. It gains depth much faster than it gains force. | every jump it lands |
| Fire | **Loop.** For everything in reach: set it burning. Whatever burns passes the flame to whatever it touches. | **Compound.** Each level multiplies the last by 1.02, so it starts small and runs away. With nothing to burn it shrinks, but never below its gate. | every second something burns |
| Wind | **Override.** It never strikes first. It rewrites the speed and direction of everything in its field. | **Straight line.** Ground covered becomes field, evenly, level after level. Hold it still and it stops growing. | every metre it travels |
| Earth | **Constant.** It walks, then sets. Once set its position cannot be changed, nothing passes through it, and what runs into it staggers. | **Stair.** Eleven levels of nothing, then a whole step at the gate. What it has gained it never loses, even when it falls. | every second it stands still |
| Water | **Flow.** It runs toward empty space and sends waves that push, drench and put out fire. From the Heart Gate it also evens out health between bodies. | **Pool.** Water adds up. Each other water within 8 metres lends half its level, so two streams make a river. | every body it drenches |
| Ice | **Throttle.** Time runs slower near it. Every timer, step and burn inside its field ticks late, and five layers of cold stop it dead. | **Approach.** It closes in on a full stop and never arrives. Early levels are worth a lot, late ones almost nothing. | every second it steals from others |
| Nature | **Clone.** It copies itself into the ground. Each seedling roots whoever steps on it and heals the one that planted it. | **Branch.** It grows the way plants do, each gate the sum of the two before: 1, 2, 3, 5, 8, 13, 21 seedlings. | every body its seedlings root |
| Void | **Delete.** It removes effects instead of adding one. Flames, frost, water and seedlings in reach are erased, and every code effect there is silenced. | **Inverse.** It grows on what others lose, and it is strongest when nearly gone. Its own life drains 1% a second to pay for it. | every effect it erases, taken from its owner |

Rules worth keeping:
- Growth comes from doing what the element does. A wind that stands still stops growing.
- Fire can shrink, but never below its gate. Earth never loses what it gained.
- Void silences other elements, so every effect must be able to stop halfway.
- `affinity(a, b)` is the only place that says who beats whom: 1.25, 1 or 0.8. Void against anything else is 1.1.

These run in the SVG world. The fighters use `affinity` and the colours, but their skills do not yet call the code effects. Joining them is the first thing under "What may come" in the [roadmap](roadmap.md).
