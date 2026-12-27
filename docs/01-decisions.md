# What is decided, and what is still a guess

**Owner** means the owner of this repo said it. **Guess** means it was filled in so the work could go on, and the owner has not confirmed it. **From the owner's request** means the owner asked for it, and the wording is not theirs.

## The project
| | |
|---|---|
| Dungeon first, skill tree later | Owner |
| One complete dungeon matters more than endless variation | Owner |
| The core engine is free first. Lore and the game come after | Owner |
| May be posted on itch. Blender only later, light version for now | Owner |
| SVG is the dungeon, three.js is a window into one room | Guess. First person needs 3D |
| The seven steps the engine was first built in | Guess, not approved line by line |
| The licence is Apache 2.0 | Owner |
| Repo name | Open |

## Elements
| | |
|---|---|
| Every element has a code effect and a scaling effect of its own | Owner |
| Which effect belongs to which element | Guess. The owner called the result splendid |
| The eight elements, what beats what, the seven gates | Owner |

## Knights
| | |
|---|---|
| One element, an ether core (life force that heals or is burnt) and an element core, both with passives and actives | Owner |
| Swordsmen are split by weapon only: heavy, middle, light | Owner |
| Light is fastest and deals least. Middle is a slow or a speedy build. Heavy is slow and hits hardest | Owner |
| Techniques are Easter eggs: three skills in a pattern, gated by aura, mostly not ended by a miss. The kill skill stops only if the knight's internal system is changed | Owner |
| Heavy fights at mid range, balanced at sub-mid and mid, swift up close | Owner. The metres are a guess |
| The range circle closes to where the sword is going, and ends with the arc | Owner |
| The sword is the point, and the body follows | Owner |
| Full plate for everyone, weight by class. Pale arcs | Owner |
| Only swift knights climb walls | Owner |
| Fights are mostly basic sword work, skills are used sparingly, pauses are filled with sword motion | Owner |
| The eight guards, eleven basics, and which knight prefers which | Guess, built from ideas of the owner |
| Parry, step back and go under, then answer | Guess, from the same ideas |
| Two sets of three knights | Guess |

## Monsters
| | |
|---|---|
| Pure offence, two elements, and a core that makes each different | Owner |
| Floating monsters that rain attacks | Owner |
| Grave Leech as a regular attacker. It gains a plate whenever it attacks | Owner |
| A fire-breathing dragon as a real boss, with scorches on walls and floor | Owner |
| The name Ashmaw, its open throat after breathing, and its two roars | Guess |
| What the cores do | Guess |

## Metrics
| | |
|---|---|
| Monsters differ in height, spiders most of all, and bosses are much bigger | Owner. The metres are a guess |
| Clean arcs for monsters, from the angle area round each leg, at close, mid and far | Owner |
| Reaching further keeps the area and closes the angle | Guess |
| Basic attacks, more skills, and an aura of its own for every monster | Owner. Names, numbers and forms are a guess |
| Frenzy when overloaded, above all the boss | Owner. The meter, the sequence and the tiredness after it are a guess |
| Monsters go for the weakest | Owner. How weakness is counted, and two hunters at most, are a guess |
| Monsters differ in speed and force, and the stronger ones are faster | Owner |
| Instant kills with a long wait | Owner. That they can be broken or stepped out of is a guess |
| Tall rooms that show how small people are, driven by the angles, taller for bigger monsters | Owner. Half the outside angle is a guess |
| Marks that react with each other and wear the room down | Guess, from "more effects to the environment" |

## Codex
| | |
|---|---|
| Pages with conditions, whose equation gives the outcome. Weight class first and aura last. Every page says what the engine gains | Owner |
| The foot in front and its angle decide how strong the sword is | Owner |
| A blocked blow moves the feet: stumble, long back, lock forward, shield bash | Owner |
| Aura let out in costly bursts for attack, block, parry, debuffs and motion, or held open by high-level knights until it is gone | Owner |
| The six names of the laws, the word radiance, and nearly all the numbers (`TUNE`, `LEVELS` and `BUILD` in `core/codex.js`) | Guess |
| Waste is lack of mastery, and mastery is aura that keeps its shape, like ground that takes water | Owner |
| Effects drawn from what an element means, and everything is aura, whatever the element | Owner |
| Skin first, then a wider circle as the fighter rises, sword and body in one sequence | Owner |
| Hidden angles for aura that move with the angles of the attack | Owner |
| The numbers, the five names for mastery, one blade layer for each stage, the four patterns, aura that trails behind, and each knight's mastery | Guess |
| What earth, lightning, ice, nature, void and the five kinds of aura mean | Guess |
| What the codex keeps on a knight is put down between fights, a held radiance too | Guess |
| The dungeon and the passage use the codex. A character shown alone uses the rules below it | Guess |

## The connected body
| | |
|---|---|
| A body is one system: when one part moves, the parts joined to it answer | Owner |
| It is made from human measures, weights, joints and the centre of gravity, and covers jumping back and folding the legs | Owner |
| Every part has its own clock | Owner |
| It changes how a move looks from `v3` on, and how long it takes from `v4` on | Guess |
| What each knight, armour and weapon weighs, and that everybody is as strong for their size | Guess |
| How a sweep is shared out between hips, arm and blade | Guess |
| When a foot steps, how far the hips may go and how much the trunk may answer (the numbers at the top of `view-3d/joined.js`) | Guess |
| A rush lifts both feet off the floor, and a cut that turns the body round lifts them a little | Guess |
| A character shown alone is drawn this way too when `v3` is chosen | Guess |

## Movement
| | |
|---|---|
| Every joint has an area it can move in, under the rules of mechanics, and a move that asks for more is slower | Owner |
| Stepping away in two steps, and pauses to charge | Owner |
| Heavy knights block. A shield blocks and bashes | Owner |
| Blows from afar and from the middle distance, each different | Owner |
| Heavy in front, swift behind and beside, middle in between | Owner |
| Under the foe and over it as well | Owner. Built in `v6` for Ashmaw, by swift knights. Not for other monsters |
| A taunt for heavy knights | Owner |
| Every number at the top of `core/movement.js` that is not worked out from a body | Guess |
| The degrees of each place, and that nobody waits longer than 2.2 seconds for the foe to begin | Guess |
| When a heavy knight calls, that it stands planted, and what its guard then takes off | Guess |
| Knights and monsters hold blows in the same way. How far the field reaches, and what breaks it | Guess |
| What the four blows that travel look like, their names, and that they start with a held blow | Guess |
| A wall hurts for the way a body had left. Swift ones leave it mirrored. Stone stops steel, but not the limbs of monsters | Guess |
| A cut that takes longer than before lands harder, and one that is over sooner is followed by a pause | Guess |
| In a run every step after the first counts half | Guess. In full, a rush would be a walk |
| Ashmaw hits 16% softer than in `v3`, and the Grave Pack 23% harder | Guess, to keep every pairing between 30% and 90% |

## Groups
| | |
|---|---|
| Burning that grows the closer you stand | Owner |
| Stuns, and debuffs that are different for every monster | Owner |
| A web that holds with 3, 4 or 9 strings, by the build of the knight, and has a life bar. Friends cut it open | Owner |
| Triple attacks | Owner |
| The monsters there are fight in groups | Owner |
| Every number at the top of `core/groups.js` | Guess |
| How a debuff fades: `(1 - d / R)` squared, from skin to skin. Two at most, never the same one twice, six seconds between two stuns | Guess |
| Which monster gives which debuff, and what ends it: water ends burn, Sigrid's life field ends rot, an open aura keeps all of them off | Guess |
| How much life a web has, that it dries by itself, that strings let go after five seconds, and that the web falls when its spider does | Guess |
| Nobody aims a killing blow at a knight in a web, and one spider holds one knight | Guess |
| What the three blows of each monster are, and that it is open after them | Guess |
| Who is in which group, that the largest leads, and what each group does in a round | Guess |
| The ones in a group hit for less each, share aura within 4 m, and scatter for two seconds when the leader falls | Guess |
| On a floor, monsters of one group look for each other about two times in three | Guess |
| Ashmaw has no debuff, no chain of three and no group here | Guess. `v6` gives it big moves of its own |

## Ashmaw
| | |
|---|---|
| A crouching breath that aims, with its aura rising before it, and short bursts | Owner |
| Rings of fire from above, and the dome | Owner |
| Burning that grows the closer you stand | Owner |
| Every big move has a posture you can read and an opening after it. The dome is made of plates, and a badly hurt leg makes it kneel | Guess |
| The dome reaches 6.5 metres from its middle, and less where the room is narrow: 3.8 in the passage | Guess |
| Never the same big move twice in a row, and plain blows between them | Guess |
| A crowd in front draws the breath, a crowd all round the crown, hard and fast blows the dome | Guess |
| All numbers in `core/ashmaw.js`: seconds, metres, harm, how many plates and holes | Guess |
| Which build breaks which row of plates | Guess |
| Only swift knights fit under it, and only they climb it | Guess, from their height and its belly |
| It hits harder than in `v5`, and has less life against six | Guess, for 30% to 70% wins for three knights and shorter fights for six |

## Living in the dungeon
| | |
|---|---|
| Monsters roam (drift, chase, orbit), knights explore (seek a door, avoid a crowd), Ashmaw keeps one large room | From the owner's request |
| Which monster roams in which way | Guess |
| Knights rest when hurt, and go to help a fight next door | Guess |
| The fallen come back after a while | Guess |
| Element effects on the road wound but never kill | Guess |
| Knights may walk into Ashmaw's room | Guess |

## Floors and the dial
| | |
|---|---|
| Several floors, each with its own speed and direction. Stairs open only while two floors line up. One dial | From the owner's request |
| Ten floors, each much more particular | Owner |
| What makes them so: the angles, look, roof, passages, trap and monsters of each, and their names (`core/floors.js`) | Guess |
| The plain dungeon of three floors stays beside them, as it was | Guess |
| How fast floors turn, up to four stairs between two | Guess |
| In the plain dungeon: shallow monsters on top, the Grave Pack in the middle, deep ones and Ashmaw below | Guess, from "upper layers" and "from below" in the sets |
| More than one of each monster in a large dungeon, but one Ashmaw | Guess |
| The dial does not touch Ashmaw's room or the rules of a fight | Guess |
| At least three stairs between every two of the ten floors, and some knights reach the last | Guess |
| Which objects stand on which floor, the colours of the floors, and what every fourth room changes | Guess |
| How much lower or higher than its angles a floor is: 0.7 to 2.3 times as steep | Guess |
| 14 to 34 rooms on the first page of each of the ten, one monster for every eight, at most two to four of them | Guess |
| Monsters of the ten floors never leave their floor | Guess |
| Knights stay half a minute on a floor and three on the last, and turn back up after half an hour | Guess |
| On the ten floors the knights of a set travel together, rest together, and come back beside each other | Guess. Alone, most fell on the floor of the Grave Leeches |

## Without end
| | |
|---|---|
| New rooms appear as explorers reach the edge, and far ones go to sleep | From the owner's request |
| Floors grow sideways, a page of rooms at a time, without end. There are ten, and three in the plain dungeon | Owner. The plain one is a guess |
| Stairs and Ashmaw stay on the home pages, which never sleep | Owner, confirmed |
| Knights seek rooms no knight has seen, and half of those who fall far out come back there | Owner, confirmed |
| One monster for every eight rooms on a new page. With one for every five, knights lost two fights in three | Owner, confirmed |
| The visitor's walking makes the dungeon grow too | Owner, confirmed |

## On foot
| | |
|---|---|
| Open any room from the map and walk through its doors to the next, in first person | From the owner's request |
| The dungeon has different passages, and you walk through them | Owner |
| Seven kinds: straight, bent, narrow, sloping, gallery, broken, ring. Each takes its shape from the angles of the rooms it joins | Guess |
| A passage follows its corridor on the map, but takes 5 to 18 m on foot | Guess, at 0.16 m to a unit of the map |
| How wide, high and deep each kind is (`METRICS.passages`), and how much narrower a side way is (0.82) | Guess |
| No fights in a passage. Those on the way walk past you, no larger than fits, and fade as you go through each other | Guess |
| Behind the doors nearest to you the passage is there before you reach it, two at most. In a passage you see into the room you face | Guess |
| A moment of dark is left for stairs, for the plain dungeon, and for whoever asked for less motion | Guess |
| The map draws a corridor in the shape of its passage, where a dungeon has a plan | Guess |
| You are a visitor: nobody sees you, fights you or is stopped by you | Guess |
| Stairs keep their rule for you too: only while open | Guess, from the rule for floors |
| Every room that has been cleared can be teleported to again | Owner |
| A room is cleared when a fight in it ends and the knights stand, whoever they are, and it stays so | Guess |
| You can travel from anywhere, also out of a passage or while a stair takes you | Guess |
| The mark on the floor: the polygon of the room, its sides running on past the corners so that the outside angle shows | Guess. Turned by its outside angle, a regular polygon covers itself |
| Key T and a list by floor. On foot, tapping a cleared room on the map travels, and tapping any other still puts you in it at once | Guess |
| A quarter of a second of light on leaving, half a second on arriving, none with reduced motion | Guess |

## The room
| | |
|---|---|
| Skills leave marks on the dungeon | Owner |
| Dungeon rooms are about three times as wide as the prototype's, triangles twice | Owner |
| The angle logic on the rooms and their design, a few objects here and there in each, and much more variety in the roofs, for each and every room | Owner |
| The nine shapes, how far a roof leans, twists and rises, and one in six open | Guess |
| The eight kinds of object, one to four in a room, and where they are | Guess |
| Objects never touch a fight | Guess |
| A room has a roof and objects of its own only when asked for. The dungeon page asks for every room | Guess |
| One room opens with its roof off | Guess |
| A few traps here and there | Owner |
| The six kinds of trap, how hard each hits, and which floor has which | Guess |
| At most one room in five and one passage in ten, two in a room only on the last three floors, none on floor 1, by a stair, in the first room or in the lair | Guess |
| A trap warns for at least 0.8 seconds, leaves a way round, and never takes the last tenth of a life | Guess |
| Traps hurt monsters as well. Monsters know those of their floor, knights learn them by seeing one go off, and nobody minds them in a fight | Guess |
| A visitor sets traps off and is not hurt | Guess |
| Fire and roots hurt or hold, ice slows, the rest only show | Guess. See `data/combat.json` |

## Packs
| | |
|---|---|
| Content from outside is a pack: one object, checked when it is defined, and passed in. Ours is one too | Guess |
| Outside its pack a thing is called by the id of the pack and its own: `mine:rowan` | Guess |
| A record and a link name the packs and their versions, and never what is in them. Another version is refused by `replay`, and a page plays on and says so | Guess |
| A link can only name a pack in `examples/`, so that it brings no code from elsewhere | Guess |
| A knight who says nothing about skills gets three plain ones of its class, and passives that do nothing | Guess |
| Reach is checked: 2 m for swift knights, 5.5 m for the others, and with a dash 5.5 m for all | Guess. The numbers are those of the roster |
| Everybody in a pack who names no set walks together as one | Guess |
| The example: Wenna the ferry keeper, the Quern, and the two floors of the Drowned Mill | Guess |

## For people who use it
| | |
|---|---|
| The name is Night Core everywhere. The repo keeps its own | Guess |
| `index.js` is the way in, with seventeen names. Drawing has two of its own, `view-3d/index.js` and `view-svg/index.js`, so that whoever needs only the rules loads no three.js | Guess |
| What is named in [stable.md](stable.md) stays until a new major version, and the promise begins with `1.0.0` | Guess |
| Without a version a fight goes by `v1`, and that stays | Guess |
| three.js and the fonts are copies in `vendor/`. Two of the fonts are whole and unchanged, as their licences keep their names for the original | Guess |
| The front page shows three knights against Ashmaw, nine seconds in. For whoever asked for less motion it stands still until told | Guess |
| Names that would lie over each other in a fight stand in a pile. On a small screen three pairs are named at the top, not all six | Guess |
| The pictures under Variations on the dungeon page are drawn when that tab is opened, not before | Guess |
