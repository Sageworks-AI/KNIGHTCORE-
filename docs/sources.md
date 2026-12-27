# Sources

The published work behind the numbers of [the connected body](10-connected-body.md), and how far we could check that it says what we use it for. Nothing else in the engine rests on a study: the fights, the dungeon and the elements are made up.

- **Measured** means that somebody measured it in people or in objects, and published it.
- **Worked out** means that it follows from other numbers by an equation.
- **Guess** means that we chose it.

## How far each was checked

In December 2026 each link was tried twice. The first time the network let none of them through. The second time three opened: the CDC study, Harbo and Hof. Our numbers were compared with their tables, and **none differs** but by rounding. The other three did not open, and **nobody has read those in full for this page**: what stands here of them comes from what a web search shows, and from pages that quote them. If you rely on one of those, look it up in the source first.

| Source | Seen | Agrees with our numbers |
| --- | --- | --- |
| de Leva, 1996 | Tables that others copied from it. The server of our link does not prove who it is, so we did not open it | In part |
| CDC joint study | The page, with its tables | Yes, all seven directions we take from it |
| Harbo, Brincks and Andersen, 2012 | The paper | Yes, all twelve numbers |
| Hof, Gazendam and Sinke, 2005 | The paper, for the rule and the length | Yes |
| The Met, on armour | One passage. The site turned our request away | Yes |
| ARMA, on swords | One passage. Not opened | Yes |

## Weight of each part

P. de Leva, *Adjustments to Zatsiorsky-Seluyanov's segment inertia parameters*, Journal of Biomechanics 29(9), 1996, pages 1223 to 1230. [doi:10.1016/0021-9290(95)00178-6](https://doi.org/10.1016/0021-9290(95)00178-6) · [the copy we link to](https://ebm.ufabc.edu.br/wp-content/uploads/2013/12/Leva-1996.pdf)

**Used for:** `SHARE` in `core/body.js`, the weight of each part as a share of the body, its balance point and its turning radius, for women and men. **Measured.**

- The weight, balance point and turning radius of the thigh, and the weight of the trunk, are the same in tables that others copied from the paper.
- The balance point of the trunk is not the one in those tables. The paper measures the trunk between different ends, and gives a number for each pair of ends, so ours may be another of its rows. This was not confirmed. The head has the same question, and its balance point is rounded to the middle.
- The other parts were not found in what we could see.

## How far joints bend

US Centers for Disease Control and Prevention, *Normal Joint Range of Motion Study*, [archived page](https://archive.cdc.gov/www_cdc_gov/ncbddd/jointrom/index.html). Published as J. M. Soucie and others, *Range of motion measurements: reference values and a database for comparison studies*, Haemophilia 17(3), 2011, pages 500 to 507.

**Used for:** `RANGE` in `core/body.js`. **Measured**, but for what is named below.

| Ages 20 to 44, degrees | Women | Men | Ours |
| --- | --: | --: | --: |
| Hip forwards | 133.8 | 130.4 | 134 |
| Hip back | 18.1 | 17.4 | 18 |
| Knee | 141.9 | 137.7 | 142 |
| Ankle up | 13.8 | 12.7 | 14 |
| Ankle down | 62.1 | 54.6 | 62 |
| Shoulder forwards | 172.0 | 168.8 | 172 |
| Elbow | 150.0 | 144.6 | 150 |

- Ours are the averages for women, rounded, and every knight has them. Men bend a few degrees less.
- Some pages quote 20.5 and 18.2 for the hip going back. In the study those belong to ages 9 to 19.
- **Guess:** the shoulder going back, 60, which the study did not measure. The waist, 65 each way, and the wrist, 80 each way.
- Only the hip and the knee are used today, to draw the legs.

## Strength

T. Harbo, J. Brincks and H. Andersen, *Maximal isokinetic and isometric muscle strength of major muscle groups related to age, body mass, height, and sex in 178 healthy subjects*, European Journal of Applied Physiology 112(1), 2012, pages 267 to 275. [doi:10.1007/s00421-011-1975-3](https://doi.org/10.1007/s00421-011-1975-3) · [the copy we link to](https://scispace.com/pdf/maximal-isokinetic-and-isometric-muscle-strength-of-major-4p5ixgnfk2.pdf)

**Used for:** `TORQUE` in `core/body.js`, in newton metres. **Measured.** They are the averages of the youngest group, up to 30 years, in its Table 5, for moving joints (isokinetic).

| Newton metres | Direction in the study | Women | Men | Ours |
| --- | --- | --: | --: | --: |
| Hip | Extension | 151 | 197 | 151, 197 |
| Knee | Extension | 138 | 215 | 138, 215 |
| Ankle | Flexion | 89 | 128 | 89, 128 |
| Shoulder | Adduction | 46 | 77 | 46, 77 |
| Elbow | Flexion | 30 | 52 | 30, 52 |
| Wrist | Flexion | 13 | 21 | 13, 21 |

- The study measured 93 men and 85 women, aged 15 to 83. People differ a lot: the hip of the men is 197 give or take 58.
- We use one number for each joint, whichever way it turns. The study has others for the other way: 154 for the hip of the men going forwards, for example.
- Our notes once named another study as the source: B. Danneskiold-Samsøe and others, *Isokinetic and isometric muscle strength in a healthy population with special reference to age and gender*, Acta Physiologica, 2009, [doi:10.1111/j.1748-1716.2009.02022.x](https://doi.org/10.1111/j.1748-1716.2009.02022.x). The numbers are Harbo's.
- **Guess:** the waist, 110 and 150. That everybody is 1.3 times as strong.

## Balance

A. L. Hof, M. G. J. Gazendam and W. E. Sinke, *The condition for dynamic stability*, Journal of Biomechanics 38(1), 2005, pages 1 to 8. [doi:10.1016/j.jbiomech.2004.03.025](https://doi.org/10.1016/j.jbiomech.2004.03.025) · [the copy we link to](https://braceworks.ca/wp-content/uploads/2016/05/hof-condition-for-dynamic-stability.pdf)

**Used for:** the rule that the weight, carried on by its own speed, has to stay over the feet, and for the length `l` in it. **A result of mechanics**, not a measured number.

- The rule is the one in the abstract.
- For forwards and back the paper has a pendulum of 1.20 times the height of the hip when the trunk stays upright, and 1.24 when it moves with the legs. Ours is 1.2. From side to side it has 1.34, which we do not use: we take 1.2 every way.
- Our leg is thigh and shin, without the height of the ankle, so it is a little shorter than theirs.

## Armour

*Arms and Armor: Common Misconceptions and Frequently Asked Questions*, The Metropolitan Museum of Art, 2004. [The essay](https://www.metmuseum.org/essays/arms-and-armor-common-misconceptions-and-frequently-asked-questions)

**Used for:** nothing in the code. It is there to compare with. A whole suit of armour for battle usually weighs 20 to 25 kg. **Measured.**

- **Guess:** the armour of our knights, 9 to 37 kg. Sigrid's is in that range, the two heavy knights are above it and the other three below.

## Swords

*What Did Historical Swords Weigh?*, The Association for Renaissance Martial Arts. [The essay](https://thearma.org/essays/weights.htm)

**Used for:** nothing in the code. It is there to compare with. It names about two pounds for a sword in one hand and four and a half for one in two, which is 0.9 to 2 kg. It is an essay and not a study.

- **Guess:** the weapons of our knights, 0.8 to 4.8 kg. Those of the two heavy knights are above the range.

## Worked out

The time of a cut, a turn, a step and a jump, how high a jump goes and how far the legs fold follow from the numbers above by the equations in [the connected body](10-connected-body.md#the-equations). Those are ordinary mechanics. Since guesses go in, the results describe these knights and no real person.

All other guesses about the body are at the end of [that page](10-connected-body.md#measured-and-guessed).
