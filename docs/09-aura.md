# The aura codex

The codex in `docs/08-codex.md` says how hard aura strikes. This page says **what it looks like, where it goes, and how well it is held**. The rules are built in `core/aura.js`, and `demos/codex.html` shows them moving.

## The eight laws

1. **All of it is aura.** A fire knight does not throw fire. Their aura burns, in the shape of their sword.
2. **Meaning first.** Each element is drawn from what it means. An effect that does not show the meaning is not drawn.
3. **Waste is lack of mastery.** Aura that leaves the shape is lost and does no work.
4. **Absolute mastery is quiet.** Thin, sharp, still, with nothing in the air around it.
5. **Skin first, then the circle.** Aura opens one shell at a time, from the body outwards.
6. **The sword holds, the body may burn.** Standing aura can move like flames. A master’s cut stays a cut.
7. **Aura has its own angles.** Fifty round the body and fifty along each cut. They move with the blade, and players never see them.
8. **Late aura is weak aura.** A master’s aura sits on the blade. An untrained one trails behind it.

## Water and ground

Aura is the water, the sword is the ground. Ground that takes the water loses none. Ground that cannot sheds it everywhere.

```latex
\text{waste} = (1 - \text{mastery})^{1.2} \times \left(0.35 + 0.65\,\frac{\text{aura}}{100}\right) \qquad \text{full rise} = 1 + 0.8\,(1 - \text{waste})
```

| Mastery | From | What people see |
| --- | --- | --- |
| Spilling | 0% | Most of it runs off. The sword is hard to find inside it |
| Leaking | 30% | The shape is there, torn along every edge |
| Holding | 60% | A whole edge, a few loose threads |
| Shaped | 85% | The sword, only larger |
| Absolute | 100% | Nothing spills |

More aura is harder to hold, so a weak fighter looks tidy until they reach for too much.

## One sequence for sword and body

Aura has five stages, by how full it is. The sword and the body now open together.

| Stage | Aura | Layers on the blade | Round the body |
| --- | --- | --- | --- |
| Bare | 0 to 24 | 0 | Nothing |
| Skin | 25 to 49 | 1 | On the skin, in the body’s own shape |
| Wrap | 50 to 74 | 2 | Off the skin, standing around the body |
| Field | 75 to 99 | 3 | Opening towards a circle, and pushing |
| Crown | 100 | 4 | A full circle, closed overhead |

During a charge the shells light up from the floor to overhead, following the rise angle.

## What each element means

| Element | Meaning | How its aura moves | How its waste leaves |
| --- | --- | --- | --- |
| Fire burns | It consumes and climbs | Tongues rise and narrow to a point | Licks upward and goes out |
| Water flows | It takes the shape of what holds it | Long waves that close behind themselves | Drops, falling |
| Wind blows | It is only there while it passes | Thin streaks, all leaning one way | Slides off the end |
| Earth bears | It carries weight and does not give way | Flat plates that settle with a jolt | Crumbs |
| Lightning leaps | It crosses the gap all at once | Still, then a new jagged line | Forks |
| Ice sets | It stops things where they are | Straight facets that stay | Splinters |
| Nature grows | It spreads by feeding on where it is | Shoots that reach and are taken back | Leaves |
| Void takes away | It is where something is missing | The edge is eaten inwards | Holes, drawn in |

At absolute mastery all eight have the same outline: the sword’s. Only the movement inside, the colour and the body’s aura tell them apart.

## Whose aura it is

| Kind | Meaning | What it does to the element |
| --- | --- | --- |
| Ki grips | The body’s own force, kept close | Shells sit 20% closer, with a small quick edge |
| Ether drifts | Force that leaves easily | Shells stand 25% wider and move slowly |
| Divine orders | Everything in its place | Even rows, the same on both sides of the blade |
| Chaos defies order | Whatever the rule is, it breaks next | Each stretch borrows another element and drops it on no fixed beat |
| Life breathes | It gives itself away and comes back | The shells swell and sink together |

## The hidden angles

- **Along a cut:** the blade is at one of fifty steps and so is its aura. The gap between them is the waste. At absolute mastery there is none.
- **Round the body:** fifty angles, each with a distance from the skin. The ones that face the blade reach towards it, by the force of the cut at that step.
- **Never shown in play.** `demos/codex.html` has a switch for them, for building.

## The path gives the attack its shape

| Pattern | When |
| --- | --- |
| Crescent | Slanted and level cuts |
| Pillar | Cuts within about 30° of upright |
| Spear | Thrusts |
| Wheel | Turns of 300° or more |

Low mastery breaks the mark into pieces. Absolute mastery leaves one thin line.

## The six knights

| Knight | Aura | Mastery (a guess) |
| --- | --- | --- |
| Thorin | Ki, fire | 62% |
| Ragnar | Ki, earth | 45% |
| Sigrid | Life, ice | 86% |
| Freya | Divine, lightning | 72% |
| Kára | Ki, wind | 95% |
| Eira | Ether, void | 88% |

## What this changes from the first aura

- **Skin** was a thin line on the blade only. It now also lies on the body.
- **Layers** on the blade show the stage. The two winding strands stay, thin and faint.
- **Fire, ice and the rest on a knight’s attack** are now aura that behaves that way. Burning, freezing and the marks on the floor still work as before.

## The owner's, and guessed

**The owner's:** waste as lack of mastery, and mastery as aura that keeps its shape. Water and soil. Effects drawn from meaning. Skin first, then a wider circle as the fighter rises, sword and body in one sequence. Hidden angles for aura that move with the attack angles. Everything is aura, whatever the element.

**Guessed:** the numbers, the five names for mastery, one blade layer for each stage, what earth, lightning, ice, nature, void and the five kinds mean, the four patterns, aura that trails behind, and each knight’s mastery.

## To settle

- [ ] Should waste cost strength in a fight? The codex uses it: risen aura and radiance lose what is wasted. Fights without the codex do not.
- [ ] Does mastery come from the seven gates? `masteryAt(level)` is ready: level 1 is all spill, level 84 is absolute.
- [ ] Do monsters follow this too? For now only knights do, and the dragon breathes real fire.
- [ ] “Chaos and defying order” was read as Chaos breaking order and Divine keeping it. Right?
