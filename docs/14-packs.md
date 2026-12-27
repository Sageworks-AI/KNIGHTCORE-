# Packs: add your own content

A pack is one object with everything you add: knights, monsters, looks, roofs, objects, traps and floors. Nothing in `core/` or `view-3d/` has to change. The roster and the ten floors of this repo come in as a pack too (`core/own-pack.js`), through the same door.

![The example pack](pictures/first-pack.jpg)

`examples/first-pack/` is a whole one: `pack.js`, a body of its own in `quern.js`, and a page. Copy the folder and begin there.

## The shortest one

```js
import { definePack } from '../../core/packs.js';

export default definePack({
  id:'mine', name:'My pack', version:'1.0.0',
  knights:[{ id:'rowan', name:'Rowan', el:'nature', weapon:'Greatsword' }],
  monsters:[{ id:'bell', name:'The Bell', like:'cairn' }],
  floors:[{ id:'yard', name:'The Yard', lives:['bell', 'loom'] }]
});
```

What you leave out comes from the entry you name with `like`, or for a knight from its weapon. To see what ours are made of, look in `data/`: `knights.json` and `monsters.json` have each fighter, `combat.json` the classes, cores, guards and basics, `metrics.json` sizes, beasts, auras, roofs, objects and traps, `floors.json` the ten floors, `dungeon-looks.json` walls, grounds and lights.

## Handing it in

```js
battle({ packs:[mine], knights:['mine:rowan', 'kara'], monsters:['mine:bell'], seed:7, version:'v6' });

const dungeon = buildDungeon(43, mine.floors);                       // its floors bring the pack along
const life = createLife(dungeon, { knights:['mine:rowan', 'sigrid', 'kara'], version:'v6' });

const run = play({ packs:[mine], knights:['mine:rowan'], monsters:['loom'], seed:7, version:'v6' }), saved = run.record();
replay(saved, { packs:[mine] });
```

- **Names.** Inside a pack an entry is called `rowan`. Everywhere else it is `mine:rowan`, so two packs can use the same name. A plain name is one of ours. Inside a pack your own names go before ours. `createLife` without `knights` brings our six and none of yours, so name them.
- **Passed in.** Nothing is kept in a global table. A fight knows only the packs it was given.
- **Records.** A recorded fight names its packs and their versions, not what is in them. `replay` says which one is missing, or has another version. Change `version` whenever a number changes.
- **Pages.** `demos/passage.html?packs=mine` opens with your knights against your monsters, and with ours where you have none. **One character** there shows each of them with every skill. `&knights=` and `&monsters=` take a set: `mine:knights`, `mine:monsters`, or one of ours, such as `night` or `grave`. A fighter by itself is not a set. `demos/dungeon.html?packs=mine&plan=mine` is your dungeon, to walk through. Both read `examples/mine/pack.js`, and only folders in `examples/`, so a link can bring no code from elsewhere. A copied fight has its packs in the link.
- **Mistakes.** `definePack` looks at everything and throws once, with a line for each problem: where it is, what is wrong, and what is allowed.

To see if a pack is right, run `node examples/mine/pack.js`. No output means no mistakes.

To see if it is fair, run `node tools/simulate.js --packs mine 60 --version v6`: your knights against our sets, and our knights against your monsters, sixty fights each. `--knights mine:rowan,kara --monsters watcher` picks one match-up.

## A knight

| Word | What it is | Left out |
| --- | --- | --- |
| `id`, `name` | A short name without a colon, and the name to show | Needed |
| `el` | `lightning`, `fire`, `wind`, `earth`, `water`, `ice`, `nature` or `void` | Needed |
| `weapon` | Picks the class. Heavy: `Greatsword`, `Slab blade`. Middle: `Sword and shield`, `Dual blades`. Light: `Long thin blade`, `Short curved blade` | Needed |
| `like` | Take over everything from another knight, ours or yours. Then only `id` and `name` are needed | |
| `says`, `rune`, `set`, `pace` | Words for the sheet. Knights of one `set` walk together | All of a pack are one set |
| `shield` | 0 to 0.8. Only with a Sword and shield | 0.4 |
| `build` | Numbers of its own: `life speed dodge armour glance block swing power weight reach hold burst`. See below, and `classes` in `data/combat.json` | From the class |
| `ether` | Two skills: a passive, then an active | A plain pair |
| `element` | Four skills: a passive, then three actives | Four plain ones |
| `tech` | `{ name, says, pattern, rests, holds }`. `pattern` is three of its active skills by id. See below | Its last three |
| `chain` | `{ name, beats }`, two beats or more: its normal cuts, one after the other. See below | From its weapon |
| `style` | `{ home, basics, answers }`. `answers` is the chance to parry, step back and go under | From its weapon |
| `feel` | `{ says, cock, snap, stop, gap, late, aura }`: the rhythm of its cuts. See below | From its weapon |
| `aura` | `{ nature, mastery }`. Nature: `ki`, `life`, `divine`, `ether` and the others in `core/aura.js`. Mastery 0 to 1 | `ki`, 0.6 |
| `far` | What it throws at whoever floats: `{ like, name }`, like `furnace`, `stones`, `disc` or `bolts` | A cut |
| `body` | See below | From its weapon |

**An active skill** is `{ id, name, says, shape, range, power, cost, cool, wind, time, move, cuts, dash }`.

- `shape`: `arc`, `line`, `ring`, `self` or `ally`. `range`: from and to, in metres. Swift knights reach 2 m, the others 5.5. With a `dash` (metres it carries them) everybody may reach 5.5.
- `wind`: seconds until it lands, less than `time`, the whole of it. `cost` is aura, `cool` seconds until the next. The plain skills cost 13 to 30 for a `power` of 21 to 38.
- `move`: how the body does it: `cleave`, `slam`, `thrust`, `cross`, `spin`, `strike` or `draw`. Or say `cuts`.
- `burn`: the share of its whole life it pays, 0.12 for an eighth. What it buys, and these do nothing without `burn`:

| Word | What it gives |
| --- | --- |
| `aura` | Aura, up to 100 in all |
| `boost:[2, 1.4]` | The next 2 skills hit × 1.4 |
| `haste:[4, 1.3]` | 4 seconds of moving and cutting × 1.3 as fast |
| `guard:[5, 0.5]` | 5 seconds of taking × 0.5 of the damage |
| `surge:[5, 1.3]` | 5 seconds of hitting × 1.3 |
| `share` | Heals the friend who needs it most, within `range`, by this share of the friend's whole life |
| `lifeBlow` | Hits one foe within `range` for about this many times the life paid. Armour does not count |

- `step`: metres it is carried towards the foe as it lands. Below 0 it goes through, and comes out behind.
- `coldPlus`: more layers of cold with each hit, for ice. Five freeze.

**A passive** has no shape: `{ id, name, says }` and one rule or more. Ours have one each. If both passives of a knight have the same rule, the one in `element` counts.

| Rule | What it does | Ours |
| --- | --- | --- |
| `low` | Below half life its damage is times this | 1.25 |
| `aura4` | Friends within 4 m, itself too, get back this share of their life each second | 0.01 |
| `dodgeAura` | Aura for each dodge | 7 |
| `deathless` | `true`: once a fight, a killing blow leaves it 8% of its life | |
| `leech` | It gets back this share of the damage it does | 0.2 |
| `killLife` | It gets back this share of its whole life for each kill | 0.3 |
| `pierce` | Ignores this share of armour | 0.2 |
| `reachPlus` | Metres more for its normal cuts. Only in `element`, and it counts towards the reach of its class | 0.3 |
| `stagger` | A shield does not stop its blows. For earth also the seconds its hits stagger, else 0.6 | 0.7 |
| `cold`, `chain`, `nul` | Only a note. Ice, lightning and void do this by themselves (`docs/02-elements.md`) | |

**The numbers of `build`.** `data/combat.json` has them for each class, and these are what they mean.

- `life`, `speed` (metres a second), `dodge` (the chance), `armour` (the share it takes off a blow), `power` (times the damage), `weight` (1 to 3), `reach` (metres).
- `hold:[inner, outer]`: the distance it likes to keep, in metres. Nearer than `inner` it steps back, further than `outer` it comes closer.
- `burst:[metres, seconds, wait]`: how far a rush carries it, how long that takes, and the seconds until the next.
- `glance`: added to `armour`, except while it is frozen, rooted or staggered. It is what makes the swift hard to hurt.
- `block`: how likely it is to catch a blow from the front on its blade while it is free, if it has no shield. Six in ten of this number is the chance.
- `swing`: seconds of one normal cut: 1.75 heavy, 1 middle, 0.44 light.

**The technique.** `rests:[0.1, 0.3]`: seconds between the first and second strike, and the second and third. `holds:[65, 42, 20]`: the aura it must have before each strike, or it breaks off. It begins at 12 above the first. With `strict:true` a miss ends it as well.

**A beat of the chain** is `{ cut }` and what is special about it. `x`: times the damage. `slow`: times the length of a swing. `step`: as in a skill. `wind` and `time`: its own seconds until it lands and in all, in place of 0.42 of a swing and a whole one. `leap:{ h, from, to, says }`: jumps `h` metres high, between these seconds of the beat.

**The feel.** `cock`: how much of the wind-up goes into raising the blade, 0 to 1. The rest is a held pose. `snap`: seconds the blade takes to come through. `stop`: how long both freeze when it lands, 1 is usual, 0.4 light and 2 very heavy. `gap`: seconds between its cuts. `late`: seconds until the mark of a cut shows. `stop` and `gap` count in the fight, the others are only drawn. `aura` is six numbers: how many wisps, how high and how wide in metres, how fast, how much they sway and how jagged they are. Knights are drawn with the `aura` of the table above instead, so leave these out.

**A cut** is `{ roll, from, to }` in degrees: `roll` 0 is level, 90 straight down, and it goes from one angle to the other. `{ thrust:true }` is a thrust. `hand` is `R`, `L` or `both`. A `roll` above 90 is the mirror image, for the left hand: `{ roll:32, from:112, to:-80, hand:'R' }` and `{ roll:148, from:112, to:-80, hand:'L' }` close from two sides.

**Basics** start in one guard and end in another (`BASICS` in `core/roster.js`): `fall` high to low, `shoulder` side to low, `rise` tail to high, `back` low to side, `level` side to tail, `cross` low to middle, `thrust` middle to middle, `draw` close to side, `hang` hanging to low, `legs` press to tail, `lunge` close to middle. Take five or six. If one starts where nothing of yours ends, and it is not your home guard, you are told which would lead there. No basic ends in close, press or hanging, so nothing is said about `draw`, `lunge`, `legs` and `hang`. They are used all the same, but less: now and then a knight changes its guard without a cut, and a parry leaves it hanging.

## A monster

Say `like` and change what you want, or write everything. Ours are `loom`, `cairn`, `squall`, `silt`, `coil`, `watcher`, `leech` and `ashmaw`.

| Word | What it is |
| --- | --- |
| `els`, `core` | Two elements. One of the cores in `CORES`, `core/roster.js` |
| `life speed r dodge armour fly high` | Its numbers. `r` is how wide it is, `fly` how high it floats, and with `high:true` a sword cannot reach it |
| `hold` | How near it lets anybody come, and how far away it still strikes |
| `roam`, `rank`, `set`, `boss` | In a dungeon: `drift`, `chase`, `orbit` or `keep`. Rank `D C B A S` or `Boss`. `shallow`, `deep`, `grave` or `boss` |
| `attacks` | Three, the third with both elements. A boss has four. `{ id, name, says, shape, range, el, power, wind, time, dash }`. `el` is 0, 1 or 2 for both. Shapes also `rain` (with `drops`) and `breath` (with `dur`) |
| `beast` | From `v2` on. `{ tempo, cull, basics, skills, frenzy, end }`. `basics` are moves of `METRICS.moves` that go with its limbs, `skills` two more attacks, `frenzy` what it does in turn, `end` the blow that kills |
| `aura` | `{ form, says, wisps, height, width, speed, sway, jagged }` |
| `clash` | `[force, seconds, weight, 'arc' or 'line']`: its blow against a blade (`v3`) |
| `trio` | `{ name, ill, blows }`: three blows in a row (`v5`), each `[move, degrees]` |
| `ills`, `weaves`, `latches` | What its elements do by distance, if it walks on webs, if it holds on (`v5`) |

`beast.skills` that are taken over keep their ids, so your attacks need others. You are told if two are the same.

## A body

`body` is where a figure comes from. There are two ways.

**Borrow one**, in a size and colours of your own:

```js
body:{ like:'eira', tall:1.74, colours:['#1f9fd0', '#6f8c86', '#c9b27a'] }
```

- `like`: whose body. Without it, that of the entry you are like, or of ours with the same weapon.
- `tall`: metres, 1.2 to 2.6 for a knight. A monster grows whole: its limbs, its reach and its picture.
- `colours`: up to three, `null` to leave one. For a knight the light, the plates, the edges. For a monster its two lights and its hide.
- A knight may also have `sex`, `mass`, `armour` (kg), `both` (a two-handed grip) and `held`, from which its times are worked out in `v4`.
- A monster may have `vary` (smallest and largest at birth), `foot`, `arm`, `far` and `limbs`, `[{ id, at, kind }]`: `at` in degrees round the body, `kind` one of `leg stump jaw wing tail claw root`. On a borrowed body the ids stay as they are.

**Bring your own**: `make`, a function. This is all it is asked for:

```js
make(def, { tall, size, three, colours, glow, pointOf }) => { root, pose, ... }
```

`three` is three.js itself, so your file imports nothing. `size` is a multiple for a monster, `tall` metres for a knight (nothing in `v1`, so have a height of your own). `glow` is the colour of each element. `pointOf(cut, degrees, metres)` is where a cut is, one metre and a bit above the floor.

| It gives back | What it is | |
| --- | --- | --- |
| `root` | A group that stands on y 0 and faces +x. The view moves and turns it. Do not put your own turning on it | Needed |
| `pose(state, dt)` | Called on every frame | Needed |
| `body` | A group in `root` that holds the figure | `root` |
| `tip` | What a throw or a breath leaves from | `root` |
| `k`, `height` | How much larger than drawn it is, and metres to its top, for the name tag | `size`, `tall` |
| `tint`, `tint2` | Two colours for its light | Its elements |
| `blades` | A knight needs it: `[{ g, from, reach, half, bend }]`, along +x of the group `g`, half as wide as `half` | |
| `limbs` | A knight needs it: `[[from, to, r0, r1]]`, two objects and how thick the body is there. The aura lies on these | |

What `state` tells, and you use what you want of it:

- `time`, `moving` (0 to 1), `v` metres a second, `fwd` and `lat` (-1 to 1), `y`, `fly`, `crouch`, `dash`, `brace`.
- `act`, or null: `{ id, move, p, wind, cuts, limbs, R, low }`. `p` runs from 0 to 1, and the blow lands at `wind`. `limbs` are the ids of the limbs that strike.
- `hurt` (1 when hit, fading), `fallen` (0 to 1), `guard`, `feet`, `tech` for a knight. `open`, `coreOff`, `throat`, `breath`, `frenzy`, `spent`, `ends` for a monster.

Meshes in one group that share a material are joined into one after `make`. Give a mesh that moves by itself a group of its own, or `userData.solo = true`. `examples/first-pack/quern.js` is a whole body in fifty lines.

## Looks, roofs, objects, traps

- **Look** `{ id, name, walls, ground, light, bright }`. `walls` and `ground` are a name of ours or a material: `{ like, label, color, back, rough, glow, build }`. `light` is a name or a colour. A wall's `build(rng, length, height)` gives blocks `{ x, y, z, w, h, d, tint, color }`: the middle of the block, x along the wall, y up from the floor and z into the room, then its width, height and depth, all in metres. `tint` is how much its shade may differ, 0 to 0.35. A block that crosses a door is cut back to the sides of the door, so a rail may run along the whole wall. A ground's `build(rng, size)` fills a square of `size` by `size` metres with the middle of the room at 0, their tops near 0. What is outside the walls is left out. Use only the `rng` you are given.
- **Roof** `{ id, name, says, like, pitch, lean, twist, tiers, open, hole, tall, climb }`. `like` is `spire`, `beams`, `tent`, `ribs`, `broken`, `dome`, `barrel`, `steps` or `fold`. `pitch` (degrees), `lean`, `twist` and `tiers` are the least and the most, `open` the chance of a hole. `climb(q)` goes from 0 at the wall to 1 at the top and never down. `fold` and `steps` have no `climb`.
- **Object** `{ id, name, like, on, wide, lies, long, build }`. `like` is `urn pillar rubble chain banner bowl slab ring`, and says where it can be. A corner has room for about 0.3 to 0.5 m, so let `wide` begin at 0.24 or it is hardly ever there. `build(rng, object, sides)` gives blocks `{ x, y, z, w, h, d, tint, shape, paint }`, and `rx`, `ry`, `rz` to turn one, in radians. `object.size` is how large it should be, in metres. The point 0, 0, 0 is its foot on the floor, y goes up and z the way it faces. On a wall it is the spot where it hangs, with z out of the wall. Under a roof it is the point it hangs from, so y goes down, below 0. `shape` is `box` or `column`. `paint` is `pale dark metal cloth ember mark`, or left out for the stone of the wall.
- **Trap** `{ id, name, like, warn, lasts, every, force }`. `like` is `spikes blade falling fire frost gas`. It warns for at least 0.6 s.

In a dungeon an object or a trap of yours keeps the kind it is like, and `of` says that it is yours: `room.traps` holds `{ kind:'falling', of:'mine:weight', … }`, and `room.objects` the same.

## A floor

`{ id, name, says, colour, sides, looks, roof, objects, passages, traps, trapsInRoom, lives, stay, crowd }`, as in `core/floors.js`. Any name may be one of yours or of ours. `looks` and `roof` may be the name of a look or a roof. `like:'square'` takes over one of the ten. Only `id`, `name` and `lives` are needed. A list inside `lives` is a pack that keeps together: `lives:[['bell', 'bell'], 'loom']`. `docs/03-dungeon.md` tells more about each.

- `looks`: `{ walls, ground, light, or }`. `or` is a list of changes, each of one part: `or:[{ light:'gold' }, { ground:'earth' }]`. One room in four takes one of them.
- `roof`: a wish. What it does not say comes from the angles of the room. `vault` is a list of shapes, `pitch` and `twist` (degrees), `lean` (metres) and `tiers` the least and the most, `open` the chance of a hole from 0 to 1, `hole` `top` or `side`, `tall` 0.7 to 2.5 how high.
- `sides`: how many sides its rooms may have, 3 to 8. `trapsInRoom`: 1 or 2.
- `stay`: seconds until a knight has had enough of the floor, 70 if left out. `crowd`: the most monsters on its first page, 6 if left out. In a small floor there are fewer, one for eight rooms, but each of `lives` is there once.

## What a pack cannot do yet

- New elements, cores, guards, basics, monster moves, passages, or kinds of trap and object with rules of their own. It chooses from ours.
- Its monsters do not find each other as a group of `v5` with a plan of its own (`GROUPS.list`). They do fight side by side.
- A monster `like:'ashmaw'` fights as a boss, but the big moves of `v6` are only Ashmaw's.
- Rules of its own. A new rule is a new version (`core/versions.js`).
