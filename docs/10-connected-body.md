# The connected body

A knight is one system of weights and joints. Move one part and the parts it is joined to have to answer. Everything starts from the centre of gravity, because the feet can only push the body through it.

**What it does today:** it corrects how a knight looks in fights of `v3` and later. In fights of `v4` it also says how long a knight needs for a cut, a turn, a step and a jump ([11-movement.md](11-movement.md#the-body-sets-the-pace)). The table below sets the times of a body beside the times of the rules up to `v3`.

- `core/body.js`: the equations.
- `core/knight-bodies.js`: what each knight weighs, and the clocks of a cut.
- `view-3d/joined.js`: the correction of the pose, called at the end of `pose()` in `view-3d/figures.js`.
- `node tools/compare-clocks.js`: the table.
- `demos/passage.html?rules=v3&body`: the joints, the weight and the clocks, over a running fight.

![Thorin after a returning cut, with the joints, the centre of gravity, the shape of the feet and the clocks drawn over the body](pictures/body-joints.jpg)

## How one move travels through the body

This is what a body does. The drawing follows points 1, 2, 5 and 6. The rest is under [what does not work yet](#what-does-not-work-yet).

1. A foot moves. The floor can now push from a different place.
2. The weight is thrown towards the new place, and the hips go where the weight says.
3. The trunk leans into the push.
4. Hips, trunk, arm and blade start one after the other, each when the last is halfway.
5. The arms and swords pull the weight forward, so the hips move back to balance them.
6. The spin of the swords turns the trunk the other way.
7. A blow pushes both knights. It changes the speed of the weight, and the next step starts from there.

Then the next foot moves. Nothing is quite still in between, because the push under the feet always wanders a little.

## What each knight weighs

In kilograms, armour included.

| Part | Thorin | Ragnar | Sigrid | Freya | Kára | Eira |
| --- | --: | --: | --: | --: | --: | --: |
| Head and helmet | 11.9 | 12.9 | 8.2 | 7.1 | 5.3 | 4.8 |
| Trunk | 63.6 | 69.3 | 44.6 | 39.4 | 30.4 | 27.4 |
| Each upper arm | 4.7 | 5.2 | 3.2 | 2.8 | 2.1 | 1.9 |
| Each forearm | 3.0 | 3.3 | 1.9 | 1.7 | 1.2 | 1.1 |
| Each hand | 1.2 | 1.3 | 0.8 | 0.7 | 0.5 | 0.4 |
| Each thigh | 17.9 | 19.5 | 13.3 | 12.0 | 9.6 | 8.7 |
| Each shin | 6.4 | 6.9 | 4.9 | 4.4 | 3.4 | 3.1 |
| Each foot | 2.0 | 2.2 | 1.4 | 1.2 | 0.9 | 0.8 |
| Armour, in the parts above | 34 | 37 | 24 | 18 | 10 | 9 |
| Weapons | 3.4 | 4.8 | 1.5 sword, 3.5 shield | 1.0 each | 1.1 | 0.8 |
| **Whole body** | **149** | **164** | **109** | **94** | **72** | **65** |

The weights are guesses. How a body is shared out over its parts comes from measured adults. The bones are those of `view-3d/figures.js`, as long as the knight is tall.

## The equations

### Centre of gravity

```latex
c = \frac{\sum m_i\, p_i}{\sum m_i}
```

m is the weight of a part and p is where it is. Swords and shield count as parts.

### The feet move the weight

```latex
\ddot{c} = \omega^2\,(c - p) \qquad \omega = \sqrt{g / l} \qquad l = 1.2 \times \text{leg}
```

p is the place on the floor where the feet push. The weight always runs away from p, so a knight who wants to go forward pushes from behind.

### Balance

```latex
x = c + \frac{\dot{c}}{\omega}
```

x is where the weight is heading. While x is inside the shape of the standing feet, the knight can stop. Outside it, they must step or fall.

### Every part has its own clock

```latex
T_{\text{strike}} = \sqrt{\frac{2 I \theta}{\tau}} \qquad T_{\text{move and stop}} = 2\sqrt{\frac{I \theta}{\tau}}
```

I is how hard the part is to turn, from its weight and length. θ is the angle and τ the strength of the joint. A heavier sword makes the arm and the blade slower, and nothing else.

| Move | Thorin | Ragnar | Sigrid | Freya | Kára | Eira |
| --- | --: | --: | --: | --: | --: | --: |
| Blade, 90° strike | 0.26 s | 0.32 s | 0.18 s | 0.13 s | 0.19 s | 0.10 s |
| Sword arm, 90° strike | 0.19 s | 0.21 s | 0.19 s | 0.16 s | 0.14 s | 0.12 s |
| Hips, 90° strike at half strength | 0.47 s | 0.51 s | 0.48 s | 0.40 s | 0.33 s | 0.30 s |
| Step of 0.6 m | 0.25 s | 0.27 s | 0.24 s | 0.22 s | 0.19 s | 0.17 s |

A great blade is held in two hands, so both arms turn and both pull. Nothing in the code says that a heavy knight is slow. Everybody is as strong for their size as everybody else, and weight does the rest.

### The chain

```latex
\text{start}_{\,i+1} = \text{start}_{\,i} + \tfrac{1}{2}\,T_i
```

Halfway is when a part is fastest, so that is when it gives most to the next one.

### Jumping and folding the legs

```latex
h = \frac{W_{\text{legs}}}{M g} - \text{dip} \qquad T = 2\sqrt{\frac{2h}{g}} \qquad \theta_{\text{fold}} = \frac{\tau_{\text{hip}}\,T^2}{16\,I_{\text{leg}}}
```

W is the work both legs do on the way up. Freya rises 0.45 m, is in the air for 0.61 s, and has time to fold her legs 81°. Sigrid would manage 0.34 m, 0.52 s and 49°, and Ragnar 0.29 m, 0.48 s and 28°.

### Swords turn, the trunk answers

```latex
\Delta\omega_{\text{trunk}} = -(1 - k)\,\frac{L_{\text{arms}}}{I_{\text{trunk}}}
```

L is the spin of the arms and swords. k is what the floor holds back: 0.88 on two feet, 0.55 on one, 0 in the air.

### A blow

```latex
J = m_{\text{arm}}\,v_{\text{tip}} + \tfrac{1}{4} M\,v_{\text{body}} \qquad \Delta \dot{c} = \frac{J}{M}
```

A blow of 35 kg·m/s moves Sigrid at 0.32 m/s. The same push goes back into whoever struck.

### The work of a joint

```latex
\tau_j = \Big|\sum_{i \,\text{beyond}\, j} (p_i - p_j) \times m_i\,(a_i + g) \;-\; (p_f - p_j) \times F_f\Big|
```

F is the push of the floor on that foot. Nothing draws or uses this yet.

## What is drawn from it

The pose of `figures.js` comes first, exactly as before. Then `joined.js` corrects it:

- **Feet** stand on a spot of the floor and stay there. When they should be somewhere else they take a step, one after the other, in the time the clock of that leg gives. In a cut the front foot steps into the blow. The codex still says which foot is in front.
- **Hips** go where the centre of gravity says. Arms and steel ahead, hips back.
- **Knees** bend as much as it takes to reach the feet from there. When a leg runs out, the heel comes up.
- **Trunk** turns a little against the swing. The arms are turned back by as much, so the blade still points where the cut says.
- **A jump back, or any rush:** both feet leave the floor, the body rises as far as a fall of that time allows, the legs fold as far as they can in it, and the knees catch the landing.
- **In the air** the legs fold by the time the jump of the rules lasts. Walking, climbing and falling keep the pose there was.
- **A cut that turns the whole body round** lifts both feet a little, and they come down where they were.

On the demo page a character shown alone is drawn like this too, when the chosen rules are `v3` or later. The fighter there is moved by the rules of `v2`, and from `v4` on in the times of its body.

`?body` draws a dot on every joint, a yellow cross at the centre of gravity with a line to the floor, the shape of the standing feet in blue, and a red square where they push. The table gives the seconds each part needs: for a quarter turn, or for the cut that runs. The part that turns now has a mark in front of it.

## The times of the rules, beside the times of a body

Seconds. **Lands** is until the edge is halfway through its path. **Over** is until the knight can move on by the rules, and until the arm is still again by the body.

| Knight and cut | Lands, rules | Lands, body | Over, rules | Over, body | Body to rules |
| --- | --: | --: | --: | --: | --: |
| Thorin, falling cut | 0.77 | 0.87 | 1.84 | 1.15 | 0.63 times |
| Thorin, shoulder cut | 0.73 | 0.86 | 1.75 | 1.15 | 0.66 times |
| Thorin, returning cut | 0.62 | 0.85 | 1.49 | 1.15 | 0.77 times |
| Thorin, level cut | 0.73 | 0.85 | 1.75 | 1.15 | 0.66 times |
| Thorin, rising cut | 0.70 | 0.88 | 1.66 | 1.19 | 0.71 times |
| Thorin, hanging cut | 0.62 | 0.88 | 1.49 | 1.17 | 0.79 times |
| Thorin, chain, 1 | 0.73 | 0.90 | 1.75 | 1.22 | 0.70 times |
| Thorin, chain, 2 | 0.73 | 0.86 | 1.75 | 1.17 | 0.67 times |
| Thorin, chain, 3 | 0.92 | 0.88 | 2.19 | 1.16 | 0.53 times |
| Sigrid, thrust | 0.43 | 0.68 | 1.03 | 0.87 | 0.84 times |
| Sigrid, shoulder cut | 0.48 | 0.83 | 1.15 | 1.09 | 0.95 times |
| Sigrid, crossing cut | 0.43 | 0.82 | 1.03 | 1.09 | 1.05 times |
| Sigrid, hanging cut | 0.41 | 0.85 | 0.98 | 1.11 | 1.14 times |
| Sigrid, long lunge | 0.53 | 0.68 | 1.26 | 0.87 | 0.69 times |
| Sigrid, returning cut | 0.41 | 0.83 | 0.98 | 1.11 | 1.13 times |
| Sigrid, chain, 1 | 0.48 | 0.78 | 1.15 | 1.03 | 0.90 times |
| Sigrid, chain, 2 | 0.48 | 0.78 | 1.15 | 1.04 | 0.90 times |
| Sigrid, chain, 3 | 0.48 | 0.68 | 1.15 | 0.87 | 0.76 times |
| Kára, draw cut | 0.13 | 0.59 | 0.31 | 0.81 | 2.62 times |
| Kára, shoulder cut | 0.18 | 0.60 | 0.44 | 0.82 | 1.86 times |
| Kára, leg cut | 0.17 | 0.62 | 0.40 | 0.85 | 2.14 times |
| Kára, rising cut | 0.18 | 0.62 | 0.42 | 0.85 | 2.03 times |
| Kára, thrust | 0.17 | 0.48 | 0.40 | 0.62 | 1.57 times |
| Kára, crossing cut | 0.17 | 0.59 | 0.40 | 0.81 | 2.05 times |
| Kára, chain, 1 | 0.18 | 0.58 | 0.44 | 0.80 | 1.82 times |
| Kára, chain, 2 | 0.18 | 0.59 | 0.44 | 0.81 | 1.84 times |
| Kára, chain, 3 | 0.18 | 0.59 | 0.44 | 0.81 | 1.84 times |
| Kára, chain, 4 | 0.18 | 0.48 | 0.44 | 0.62 | 1.41 times |
| Kára, chain, 5 | 0.50 | 0.64 | 0.85 | 0.87 | 1.02 times |
| Ragnar, rising cut | 0.70 | 0.97 | 1.66 | 1.33 | 0.80 times |
| Ragnar, falling cut | 0.77 | 0.96 | 1.84 | 1.28 | 0.70 times |
| Ragnar, level cut | 0.73 | 0.94 | 1.75 | 1.29 | 0.74 times |
| Ragnar, returning cut | 0.62 | 0.94 | 1.49 | 1.29 | 0.87 times |
| Ragnar, long lunge | 0.81 | 0.74 | 1.93 | 0.95 | 0.49 times |
| Ragnar, chain, 1 | 0.73 | 0.82 | 1.75 | 1.16 | 0.66 times |
| Ragnar, chain, 2 | 0.96 | 1.00 | 2.27 | 1.34 | 0.59 times |
| Freya, crossing cut | 0.23 | 0.68 | 0.56 | 0.90 | 1.61 times |
| Freya, returning cut | 0.22 | 0.69 | 0.53 | 0.91 | 1.72 times |
| Freya, shoulder cut | 0.26 | 0.69 | 0.62 | 0.91 | 1.46 times |
| Freya, thrust | 0.23 | 0.57 | 0.56 | 0.74 | 1.32 times |
| Freya, level cut | 0.26 | 0.69 | 0.62 | 0.91 | 1.47 times |
| Freya, rising cut | 0.25 | 0.71 | 0.59 | 0.94 | 1.59 times |
| Freya, chain, 1 | 0.26 | 0.66 | 0.62 | 0.87 | 1.40 times |
| Freya, chain, 2 | 0.26 | 0.66 | 0.62 | 0.87 | 1.40 times |
| Freya, chain, 3 | 0.26 | 0.61 | 0.62 | 0.82 | 1.32 times |
| Freya, chain, 4 | 0.26 | 0.67 | 0.62 | 0.88 | 1.42 times |
| Freya, chain, 5 | 0.36 | 0.97 | 0.87 | 1.28 | 1.47 times |
| Eira, leg cut | 0.17 | 0.53 | 0.40 | 0.70 | 1.77 times |
| Eira, rising cut | 0.18 | 0.53 | 0.42 | 0.70 | 1.68 times |
| Eira, hanging cut | 0.16 | 0.53 | 0.37 | 0.69 | 1.85 times |
| Eira, returning cut | 0.16 | 0.52 | 0.37 | 0.68 | 1.82 times |
| Eira, draw cut | 0.13 | 0.51 | 0.31 | 0.67 | 2.17 times |
| Eira, chain, 1 | 0.18 | 0.42 | 0.44 | 0.56 | 1.28 times |
| Eira, chain, 2 | 0.18 | 0.44 | 0.44 | 0.58 | 1.33 times |
| Eira, chain, 3 | 0.18 | 0.49 | 0.44 | 0.63 | 1.44 times |
| Eira, chain, 4 | 0.24 | 0.48 | 0.80 | 0.64 | 0.80 times |

**They differ most in Kára's draw cut:** over in 0.31 s by the rules, and 0.81 s by the body, 2.6 times as long. By the rules both swift knights and Freya are quicker than a body, but for the last cut of Eira's chain, and both heavy ones are slower. Most of Sigrid's nearly agree. By the body a heavy knight needs one and a half times to twice as long as a swift one. By the rules it is four times. Nearly every blow lands sooner by the rules than a body could bring it, those of the heavy knights too: they spend their time afterwards.

| Knight | Jump, rules | Jump, body | Legs fold | Longest rush, rules | The same, body | Step of 0.6 m |
| --- | --: | --: | --: | --: | --: | --: |
| Thorin | none | 0.35 m in 0.53 s | 40° | 1.40 m in 0.34 s | 0.28 s a foot | 0.25 s |
| Sigrid | none | 0.34 m in 0.52 s | 49° | 2.10 m in 0.24 s | 0.31 s a foot | 0.24 s |
| Kára | 2.30 m in 0.36 s | 0.72 m in 0.77 s | 97° | 5.00 m in 0.13 s | 0.38 s a foot | 0.19 s |
| Ragnar | none | 0.29 m in 0.48 s | 28° | 1.40 m in 0.34 s | 0.29 s a foot | 0.27 s |
| Freya | none | 0.45 m in 0.61 s | 81° | 3.60 m in 0.16 s | 0.38 s a foot | 0.22 s |
| Eira | 1.60 m in 0.48 s | 0.86 m in 0.84 s | 97° | 5.00 m in 0.13 s | 0.35 s a foot | 0.17 s |

The swift knights jump two to three times as high as their legs could throw them, and in half the time. Kára's leap of 2.30 m lasts 0.36 s, where a fall from that height alone takes 0.68 s. The longest rushes of the swift knights take a third of the time in which a foot can be brought forward.

How a sweep is shared out between hips, arm and blade is a guess (`SHARE` in `core/knight-bodies.js`), and these times depend on it.

## Where this joins the codex

- **Stance** still decides how strong the sword is. This adds how the knight holds that stance.
- **Motion and Recoil** still decide what a blow does. This gives the speed the body really has, and how the feet get to where they must go.

## What does not work yet

- **In `v3` the rules do not know any of this.** A blow lands when it always did, so a swift knight's arm is drawn faster than that arm could turn. From `v4` on fights take their times from the body.
- **It does not look ahead.** The equations can work the path of the weight out backwards from steps that are known (`carry`). A live fight only knows the move that runs. So the drawing steers the weight towards the feet of that move, and the push point rests between the feet when nothing is planned. A knight does not lean before a step or a blow, as the equations say a body would.
- **Moves of the rules are not pushes.** A rush of 5 m in 0.13 s is more than any leg can give. The weight is worked out beside the body that the rules move, and the hips may go at most 26 cm from where the pose had them, so the push of a rush itself is not felt.
- **The trunk does not lean into the push of the feet.** It leans as the pose says.
- **Hips, trunk, arm and blade do not start one after the other.** They move when the pose says, and the chain is only in the table.
- **Tired joints do not slow a move.** The equation for the work of a joint is there (`load`), but nothing gives way.
- **A blow does not throw the weight.** `blow` gives its push, and the drawing does not use it. The rules move the body, and the feet follow.
- **Walking** faster than a slow step is still the old stride, whose feet can slip a little.
- **Monsters** have no body of this kind.
- A turn that the rules make in one instant still shows as one, and the feet turn with it.

## Measured and guessed

[The sources](sources.md) say what each study is, how far each could be checked, and where our numbers go beyond it.

| Number | From |
| --- | --- |
| Weight, balance point and turning radius of each part | [de Leva, 1996](https://ebm.ufabc.edu.br/wp-content/uploads/2013/12/Leva-1996.pdf) |
| How far hip, knee and ankle bend, and shoulder and elbow forwards. The average for women, used for everybody | [CDC joint study, ages 20 to 44](https://archive.cdc.gov/www_cdc_gov/ncbddd/jointrom/index.html) |
| Strength of hip, knee, ankle, shoulder, elbow and wrist. Not compared with the tables of the study | [Harbo, Brincks and Andersen, 2012](https://scispace.com/pdf/maximal-isokinetic-and-isometric-muscle-strength-of-major-4p5ixgnfk2.pdf) |
| Balance rule, and the 1.2 legs in it | [Hof, Gazendam and Sinke, 2005](https://braceworks.ca/wp-content/uploads/2016/05/hof-condition-for-dynamic-stability.pdf) |
| What real armour weighs, 20 to 25 kg | [The Met](https://www.metmuseum.org/essays/arms-and-armor-common-misconceptions-and-frequently-asked-questions) |
| What real swords weigh, 0.9 to 2 kg | [ARMA](https://thearma.org/essays/weights.htm) |

**Worked out:** everything in the tables above that is in seconds, metres or degrees and does not come from the rules. The equations are ordinary mechanics, but what goes into them is partly guessed, so the results are no measurements of anybody.

**Guessed:** every weight of a knight, its armour and its weapons, where the armour sits, strength 1.3 times an ordinary adult, the strength of the waist, how far waist and wrist turn and the shoulder goes back, how long head, hand and foot are, how much of the strength of the legs goes into a jump, how much the floor holds back a spin, the quarter of the body behind a blow, how a sweep is shared out, and every number at the top of `view-3d/joined.js`. The armour and weapons of the two heavy knights are above what was worn in history.
