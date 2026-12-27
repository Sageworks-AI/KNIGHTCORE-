# The Nightcore codex

The codex works out what happens when one blow meets one knight. It takes the weapon, the feet, the speed, the angles and the aura of both fighters, and gives the result: who is hurt, whose guard holds, and where each foot lands.

It is made of **pages**. A page is one rule with a condition. It speaks only when its condition is met, and hands its number to the next. The many ways the pages combine are what give knights their range of answers.

The rules are in `core/codex.js`, the text of the pages in `core/codex-pages.js`, and `demos/codex.html` lets you set up a blow and read the pages that spoke. How aura looks is in `docs/09-aura.md`.

## What the engine gains

- Knights choose their answer from the blow in front of them, not from fixed odds.
- Every result can be explained. `resolve()` returns the lines that led to it.
- Footwork, aura and distance each matter, and each can be changed by itself.
- It is off unless a fight asks for it, so older fights stay exactly as they were.

## Six laws

Each law works on one thing and hands its result on. A blow starts at the feet and ends at the feet, so the end of one blow is the start of the next.

| Law | Works on | Gives | Hands on to |
| --- | --- | --- | --- |
| Law of Stance | The feet | How strong the sword is from here | Blade, Motion, Recoil |
| Law of Motion | The body moving | Speed carried into a blow, or out of one | Blade, Meeting |
| Law of the Blade | The sword moving | Path, speed and steel force | Aura |
| Law of Aura | What is added last | Every number above, multiplied | Meeting, Recoil |
| Law of Meeting | Two bodies at one point | What stops, and what goes on | Recoil |
| Law of Recoil | What the blow gives back | Where the feet land | Stance |

## The formula

The body comes first and aura last. Aura multiplies what the body has done.

- **Steel** = power × weight × level × stance × run × path × edge
- **Force** = steel × speed from aura × rise × radiance × element
- **Feet** = push from the force − what the stance can hold

| By weight | Heavy | Middle | Light |
| --- | --- | --- | --- |
| Weight | 3 | 2 | 1 |
| Power | 2.1 | 1 | 0.46 |
| Reach | 4.4 m | 3 m | 1.7 m |
| One whole swing | 1.75 s | 1 s | 0.44 s |
| Arms turn | 120° a second | 300° a second | 420° a second |
| Feet turn | 150° a second | 260° a second | 420° a second |
| Width of the stance | 0.85 m | 0.7 m | 0.55 m |
| Time to notice | 0.3 s | 0.22 s | 0.15 s |
| Furthest dodge | 1.4 m | 2.3 m | 3.4 m |

| By level of attack | Force | Width of the cut | Aura risen | May burst |
| --- | --- | --- | --- | --- |
| Plain cut | × 1 | × 1 | 0° | No |
| Heavy blow | × 1.6 | × 1.1 | 30° | Yes |
| Skill | × 2 | × 1.15 | 45° | Yes |
| Final attack | × 3 | × 1.25 | 90° | Yes |
| Killing blow | × 4 | × 1.25 | 90° | Yes |

## Radiance

Radiance is the aura round the body, let out on purpose. Letting it out shrinks the aura around the knight, one shell at a time.

|  | In a burst | Held open |
| --- | --- | --- |
| Who | Anyone with 50 aura | Mastery of 85% or more, starting from 75 aura |
| When | One heavy or final blow, block, parry, clash or rush | All the time until the aura is gone, about 8 s |
| Strength | Full, less what is wasted | 70%, less what is wasted |
| Price | 25 aura or more, one shell | 12 aura a second or more, then 1 s open and empty |

Either way it gives up to 35% more force and 20% more speed, half the strain on a block, a parry window half as wide again, and rushes and dodges up to 30% longer. At 60% strength or more it burns debuffs off.

## The pages

### Law of Stance

| Page | When it speaks | What it works out | What the engine gains |
| --- | --- | --- | --- |
| **Feet under the sword** | A knight begins a cut | strength = 0.6 + 0.5 × cos(feet − best feet) × (1, or 0.6 on the wrong front foot). Best feet = 10° for a thrust, up to 55° for a level cut | Standing well is worth up to 1.7 times standing badly, so footwork matters before any aura does |
| **Footing** | A push reaches the feet | hold = 0.5 × (0.25 + width × cos(feet − push)). Moved = push − hold. Up to 0.35 m is a half step | Feet in line with the push hold, feet across it slide. Every block looks different without a new animation |

### Law of Motion

| Page | When it speaks | What it works out | What the engine gains |
| --- | --- | --- | --- |
| **Running into a blow** | The attacker is moving as the cut lands | carry = 1 + 0.06 × metres a second. Moving away counts as less than nothing | A charge hits harder than a cut from standing, and a retreating cut is weak |
| **Time to act** | A blow is coming | time = gear up + half the path − time to notice (heavy 0.30 s, middle 0.22 s, light 0.15 s) | Quick blows beat slow readers. One number decides which answers are possible at all |
| **Dodging** | The answer is to leave | clear if the way out ≤ the distance this body can go, and it takes no longer than the time to act. Each recent dodge takes off a quarter | Dodging is strong once and poor three times running, so knights cannot live on it |

### Law of the Blade

| Page | When it speaks | What it works out | What the engine gains |
| --- | --- | --- | --- |
| **The path** | Any cut | path = angle in degrees ÷ time. Tip speed = angle × reach ÷ time | Your attack angles become real speeds, so a wide cut and a short one are different attacks |
| **Steel force** | Any cut | steel = power × weight × level × stance × run × place on the path × edge | What the body alone can do, worked out before aura. Heavy, middle and light part ways here |
| **Reach** | Every blow | lands if the distance ≤ the reach of this cut | Distance is a defence, and thrusts have a reason to exist |

### Law of Aura

| Page | When it speaks | What it works out | What the engine gains |
| --- | --- | --- | --- |
| **Aura in the swing** | The attacker has aura | speed = 1 + 0.25 × aura held × element (lightning 1.3 to earth 0.75) + 0.2 × radiance | Aura shortens the time a foe has to answer. It is felt as speed, not only as damage |
| **Aura on the steel** | After the steel is known | force = steel × speed × (1 + 0.8 × rise ÷ 90° × (1 − waste)) × (1 + 0.35 × radiance) | Aura multiplies good swordsmanship. It cannot replace it |
| **Element against element** | One element beats the other | force × 1.25 when yours wins, × 0.8 when it loses. Divine × 1.2 against void and chaos | Who fights whom matters |
| **Radiance, let out in a burst** | A heavy, skill or final blow, a block, a parry, a clash, or a rush, with 50 aura or more | spends 25 aura × (1 + waste), which is one shell. Works at 1 − waste | Aura becomes a choice: keep the shell, or spend it on this one moment |
| **Radiance, held open** | Mastery 85% or more, and 75 aura to begin | everything a burst does at 70%, without choosing. Drains 12 aura × (1 + waste) a second, then 1 s open and empty | A mode for high-level knights, about 8 seconds long, with a price everyone can see coming |
| **Warding** | A debuff arrives while radiance is out | radiance at 60% or more burns it off. Below that it is shorter by the same share | Burn, chill and the rest have an answer that is skill, not a potion |

### Law of Meeting

| Page | When it speaks | What it works out | What the engine gains |
| --- | --- | --- | --- |
| **The guard’s slice** | The answer is to block | caught if the blow is inside the guard: shield 120°, great blade 70°, two blades 50°. Arms turn 120°, 300° or 420° a second to get there | Where a blow comes from matters. A knight already in the right guard needs no time at all |
| **Folding elbows** | A block catches | fold = 25°, 40° or 60° × force ÷ 140, less with radiance. At 90° the guard breaks for 0.8 s | Blocking wears out, so nobody can hide behind it |
| **Parrying** | The answer is to meet the blade | met if the time left + 30° of the path ≥ 0.16 s, and more against a far heavier blow | The best result and the narrowest. Radiance widens it, which is a good use of a shell |
| **Two blows** | The answer is a blow of one’s own | up to 1.25 to 1: cancel, or glance on different beats. To 2: the weaker breaks. Beyond: it is overrun | Attack can be a defence, and equal knights stop each other dead |
| **Killing blows** | The level is a killing blow | no block and no parry. Leave, or meet it | One attack in the game that must be respected |
| **Harm** | Anything lands | life = force ÷ weight × 0.33 × (1 − armour) × what the answer let through | One line turns all the pages above into a number |

### Law of Recoil

| Page | When it speaks | What it works out | What the engine gains |
| --- | --- | --- | --- |
| **Long back** | Pushed 0.35 to 1.1 m, with the sword thrown to the side of the back foot | the back foot lands under the sword and the stance is whole again | A clean retreat. A knight who stood well loses ground but no time |
| **Stumble** | Pushed further, or thrown across the front foot | open for 0.35 s + 0.3 s a metre, up to 0.9 s | The price of a full swing from bad feet. It gives the other knight a moment to counter |
| **Lock forward** | The blow pushes the other more than it pushes back | the front foot follows by as much as they moved + 0.2 m, up to one lunge | The winner takes the ground, so a fight moves through the room |
| **Shield bash** | A shield has caught a blow within 1.9 m | half of a plain blow + a quarter of the force it caught | The harder you hit a shield, the harder it hits back |

## Use it

```js
import { battle } from './core/battle.js';
import { createLife } from './core/life.js';
import { knight, resolve } from './core/codex.js';

const fight = battle({ knights:['sigrid'], monsters:['leech'], seed:7, version:'v3' });     // knights in this fight answer by the codex
const life = createLife(dungeon, { version:'v3' });                                         // and here in every room. What the codex keeps on a knight is put down between fights

const r = resolve(knight('ragnar', { level:'heavy' }), knight('sigrid', { answer:'block' }), { gap:1.5 });
r.outcome; r.harm; r.lines;                                                                          // one blow, worked out by itself
```

New events in a fight: `codex` (answer and outcome), `radiance` (why, cost), `footing` (kind of step), `clash`, `bash`, `ward` and `empty`.

## What it does to a fight

100 fights for each pairing, with the same seeds for both versions: `node tools/simulate.js --version v3`. A change of less than about ten points can be chance.

| Knights | Against | Wins, `v2` | Wins, `v3` |
| --- | --- | --- | --- |
| Ember Watch | Shallow Brood | 77% | 86% |
| Ember Watch | Deep Brood | 57% | 67% |
| Ember Watch | Grave Pack | 97% | 98% |
| Ember Watch | Ashmaw | 86% | 91% |
| Night Oath | Shallow Brood | 80% | 89% |
| Night Oath | Deep Brood | 54% | 67% |
| Night Oath | Grave Pack | 49% | 82% |
| Night Oath | Ashmaw | 43% | 44% |
| Both | Both broods | 80% | 82% |
| Both | Ashmaw | 78% | 73% |

## Decided by the owner, and guessed

**Owner:** pages with conditions whose equation gives the outcome. Weight class first and aura last. Foot and foot angle decide how strong the sword is. A blocked blow moves the feet: stumble, long back, lock forward, shield bash. Aura let out in costly bursts for attack, block, parry, debuffs and motion, or held open by high-level knights until it is gone. Every page says what the engine gains.

**Guessed:** the six names, the word radiance, and nearly all the numbers. The numbers sit in `TUNE`, `LEVELS` and `BUILD` at the top of `core/codex.js`.

## Still open

- Monsters attack through the codex but do not answer with it.
- Sparring between knights is one-sided over a long bout: heavy beats light, and Freya beats Sigrid.
- Wasted aura already makes radiance and risen aura weaker. Whether mastery comes from the seven gates is not decided.
