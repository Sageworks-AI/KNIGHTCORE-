# Dungeon

Source: `core/geometry.js` (the angle maths), `core/dungeon.js` (`buildField`), `core/room.js` (the room record), `core/looks.js` (materials and looks), `core/roofs.js` and `core/objects.js` (a roof and a few objects for a room), `core/floors.js` (the plan of floors), `core/waypoints.js` (cleared rooms), `view-svg/map.js` (the map), `view-svg/room.js` (one room on it), `view-3d/room.js` (the rooms) and `demos/dungeon.html` (the page).

**How a map is made** (`buildField(seed)`). Four to seven anchors are placed, each a polygon of three to eight sides. Rays leave every anchor at its polygon's angles. Where rays from two anchors cross there is a room, and crossings that nearly touch are merged. Rooms on the same ray are joined by a corridor, and each room is also joined to near neighbours. A room takes its number of sides from its anchor.

A room that no corridor reaches is joined to the nearest room that can be reached. In seeds 1 to 1,000 that happens in 12 maps.

**One room, one description** (`core/room.js`). `buildField` returns `rooms`, and each one is a plain record: id, sides, position, radius, height, turn, floor, look, and doors with the room each leads to. The map, the 3D room and the battle all read it. `wallsOf(room)` gives its walls, and `doorAt`, `stretches` and `inDoor` say where they are open. `floor` counts from 0 at the top. A corridor that runs through a nearer room on the same ray (`through`) has no door of its own and is not drawn.

**The passage is a long room** (`makePassage()`): a rectangle with a doorway at each end. A battle takes any room: `battle({ knights, monsters, seed, room })`, and without one it is fought in the passage. `demos/passage.html?dungeon=43&room=5` shows a fight in a room of a dungeon.

**How a room feels.** The inside angle sets the scale: a triangle feels vast, an octagon tight. See `sides` in `data/dungeon-looks.json`. Rooms are three times as wide as in the prototype, triangles twice, so that three against three have room to fight (`ROOMY` in `core/room.js`). Heights are the prototype's.

**A look is plain data:** `{ light, bright, walls, ground }`. There are eight light settings (one of them mixed, with a colour per torch), six walls and seven grounds, counting the flat ones. Twelve presets combine them. Walls and ground are real blocks, so torchlight catches the edges. A new material is one entry in `WALLS` or `GROUNDS`.

**A roof for each room** (`core/roofs.js`). `furnish(room, wish)` gives a room `roof` and `objects`. Without that call a room is what it always was. The same room always gets the same ones, and a fight never notices them.

| Part of `room.roof` | What it is | Comes from |
|---|---|---|
| `vault` | The shape: spire, beams, tent, ribs, broken, dome, barrel, steps or fold | The sides, then the seed. The shape a room of that many sides always had comes up twice as often |
| `pitch` | How steeply it leaves the wall | Half the outside angle |
| `lean`, `toward` | How far its top stands off the middle, and toward which corner | The seed, less for wide angles |
| `twist` | How far the ribs turn on their way up | The seed, up to half the outside angle |
| `tiers` | One to three rings, each steeper than the last | The size of the floor |
| `open` | A hole at the top, or a side that has fallen | The seed, in one room out of six |

![24 rooms from inside, looking up](pictures/roofs.jpg)

A wish narrows a part: `furnish(room, { vault:['ribs', 'steps'], tiers:[2, 3], open:0.5 })`. `hole` says `top` or `side`, `tall:1.5` lets the room rise half as steeply again as its angles would, and `objects` lists the kinds that may stand there. Two pairs are left out: ribs with a triangle, where the hollows hang like a sack, and rings with fold, whose facets would no longer be flat.

**A few objects** (`core/objects.js`). One to four in a room, most often two: `{ kind, x, y, z, turn, size, on }`. The kinds are urn, broken pillar, rubble, chain, banner, bowl of fire, slab, and a ring that repeats the angles of the room. Each stands in a corner, lies on the line from a corner to the middle, hangs where ribs run or meet, or is a quarter of the way along a wall.
- *Out of the way.* Bodies keep 0.3 m and their own radius off the walls, so a sharp corner has room that nobody can reach. Urns, pillars, bowls and heaps of rubble stand there, in triangles and squares. In wider rooms they hang above every head, are on a wall above the torches, or lie flat.
- *Never* before a door, on a stair or over a torch. When the doors of a room are hung afresh, call `furnish` again, as the demo does.
- *Made of blocks* in the material of the walls, by `blocksOf(room, object)`. Both views draw the same blocks.

On the map an object is a small shape, and an open roof is light on the floor. The rest of the roof is not drawn, as it would hide the room. In **One room**, **Put the roof on** and **Lift the roof off** do what they say, and the line beside the button tells what the roof is made of.

**The drawn map** (`roomSvg(room)`). Each room is drawn from straight above out of the same blocks as the 3D room, so a new material appears on the map without more work. Walls lean outward, as they do when you look down into a room, and show their inner face. Stones are the same size in every room. Torches hang where the 3D room has them. The angle lines are helpers, and start switched off.

**Movement** (`core/drift.js`). `createDrift(field).step(dt)` moves the room records, and both views follow. Each room wanders at its own speed, small ones faster, and is drawn gently back to where it began. Rooms shy away from each other, near neighbours sway together, and a corridor at its full stretch pulls both ends in. Two rules are never broken: nothing leaves the dungeon (it ends `RIM` outside the page), and every room can still be reached, because no corridor is ever cut and every door keeps leading back. When a door faces too far away from where it leads, that room's doors are hung afresh and a `doors` event says so, about once in six minutes for a whole dungeon. The same seed and time always give the same dungeon: `demos/dungeon.html?seed=43&time=300`. With reduced motion the drift starts switched off.

**Who lives there** (`core/life.js`). `createLife(field).step(dt)` puts the whole roster in the dungeon and moves it on, drift included. Nobody is steered.
- *Monsters* roam by the word `roam` in their own entry in `core/roster.js`. `drift` wanders (Hollow Loom, Cairnback). `chase` goes where a knight is, up to three doors away (Siltjaw, Cinder Coil, Grave Leech). `orbit` circles its room, then visits a neighbour and comes back (Squall Splinter, The Unblinking). `keep` never leaves (Ashmaw).
- *Knights* take the door they have not been through for longest. They avoid a room with more monsters than there are knights where they stand, and Ashmaw counts as three. They rest below 60% life, and go to help when knights fight next door. They all set out from the first room.
- *A fight* starts the moment both sides are in one room. Every room has a battle of its own that waits (`life.scenes[id]`), and its units are whoever is in the room, with the life and aura they came with. Others can walk in halfway. Its marks stay, stop burning, and fade over 45 to 150 seconds.
- *The fallen* lie for seven seconds and return after 22 to 40, whole, in a room without foes. Ashmaw returns after 90, in its own room.
- *Elements.* On the road and in quiet rooms each may use the code effect of its element, from `core/elements.js` itself, on foes within 90 map units. It slows, pushes, burns or roots them, but cannot take anyone below a fifth of their life. In a fight only the fight's own rules count.
- *The lair.* Ashmaw has the room with the most floor, the first room excepted. No other monster goes in, knights may.

On the map a knight is a round token and a monster a square one (`view-svg/life.js`). With metrics a bigger monster has a bigger token. A red ring marks a fight. Opening a room with somebody in it shows that same battle in 3D: `passage.follow(life.scenes[id])` draws it and does not move it on.

**Floors** (`core/layers.js`). `buildDungeon(seed)` stacks three maps. The top one is the map that seed always gave. Each floor turns about its middle at its own speed, 0.55 to 0.95 degrees a second, and neighbours turn against each other. The dungeon is the disc a turning floor needs, so nothing can swing out of it.
- *Stairs.* Up to four pairs of rooms join each two floors, chosen as far from the middle as each other so that they pass over each other. A stair is open only while its two rooms overlap, about 10 to 20 seconds at a time. Rooms with a stair wander less, so that they keep meeting.
- *Who lives how deep.* The Shallow Brood on the top floor, the Grave Pack in the middle, the Deep Brood and Ashmaw at the bottom (`depth` in `SETS`). A dungeon of floors holds more monsters, about one for every five rooms, up to 24. Knights set out from the top.
- *Taking a stair.* After 70 seconds on a floor a knight looks for a stair that opens soon, and waits there. Monsters use an open stair like a door. Whoever is on it when it shuts still arrives.

**Ten floors** (`core/floors.js`). `buildDungeon(seed, FLOORS)` makes a dungeon after a plan: a list with one entry for each floor. `buildDungeon(seed)` still makes the three plain floors.

| | Name | Sides | Walls, ground, light | Roof | Who lives there |
|---|---|---|---|---|---|
| 1 | The Square | 4 | brick, flagstone, torch | Low, beams or a barrel | Hollow Loom |
| 2 | The Timbers | 4, 5 | timber, planks, gold | A steep tent over open beams | Cairnback |
| 3 | The Wedge | 3 | stone, earth, torch | A spire, leaning hard into one corner | Squall Splinter |
| 4 | The Well | 5, 6 | stone, tile, ice | A tall tent, most often open at the top | Hollow Loom, Squall Splinter |
| 5 | The Graves | 4, 6 | stone, brick, moon | Low ribs, in steps | Grave Leeches, in threes |
| 6 | The Fan | 6 | brick, tile, blood | Ribs, turned as far as they go | Cairnback, Grave Leech |
| 7 | The Fault | 7 | basalt, planks, poison | Broken, one side open | Siltjaw |
| 8 | The Geode | 3, 8 | crystal, earth, arcane | Sharp facets | The Unblinking |
| 9 | The Rings | 8 | stone, tile, mixed | A dome in three rings | Siltjaw, Cinder Coil |
| 10 | The Furnace | 6, 8 | basalt, lava, blood | The highest of all, open | Ashmaw, Cinder Coil, The Unblinking |

![One room of each of the ten floors](pictures/ten-floors.jpg)

- *An entry* is `{ id, name, says, colour, sides, looks, roof, objects, passages, traps, trapsInRoom, lives, stay, crowd }`. The top of the file says what each part means. `passages` names the kinds of passage it has, `{ kind, wide }` for one that is wider than usual. `traps` names the kinds of trap it has, and `trapsInRoom` how many a room may have at most, 1 or 2.
- *Your own plan* has 1 to 20 floors. `checkPlan(plan)` looks it over before it is used and says all that is wrong with it.
- *Angles.* Anchors have only the numbers of sides their floor allows (`buildField(seed, sides)`), so rooms and corridors follow. New pages of a floor obey the same entry.
- *Looks.* Three rooms out of four wear the floor's own look, and every fourth changes one part of it. Rooms after a plan have their roof and objects from the start. `room.wish` keeps what their floor asks for, so `furnish(room)` gives the same again when doors have been hung afresh.
- *Stairs.* At least three between every two floors, most often four. The first page of a floor has 14 to 34 rooms, so there is room for them.
- *Who lives there.* Every floor has the monsters its entry names, and they never leave it. There is one for every eight rooms, up to the limit of the floor. A list inside `lives` is a pack: its members share a home and follow their first one. Ashmaw keeps the largest room of the last floor, alone.
- *The way down.* `stay` is how many seconds a knight stays before it looks for a stair down. It goes up again only to a floor it left half an hour ago. The knights of a set travel together and rest together, and one who falls comes back on the page where another of its set stands. In seeds 43, 5 and 3 they reach these floors after so many minutes:

| Seed | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|
| 43 | 3.3 | 4.3 | 6.5 | 10.8 | 16.4 | 18.4 | 20.4 | 24.3 | 26.9 |
| 5 | 2.1 | 3.9 | 6.1 | 7.5 | 12.9 | 14.9 | 17.0 | 22.5 | 25.2 |
| 3 | 1.5 | 3.5 | 4.2 | 5.0 | 7.4 | 9.4 | 14.6 | 18.9 | 20.4 |

These are three lives and not a promise: any small change to a dungeon gives other ones. Of 24 seeds, 19 reached floor 10 within 40 minutes with traps (placed by another number), and 16 without.

`data/golden-floors.json` holds the ten floors of four seeds.

**The dial** (`dungeon.chaos`, 0 to 1). Floors change pace and may turn back for a while, rooms wander faster and further, corridors stretch more, elements stray, and those who live there ignore their own rule now and then. It never touches the two rules. Rooms are still held inside, no corridor is cut, and two floors that have had no open stair for a minute turn steadily until they have one. The test runs 20 dungeons at full dial, and no two floors may wait 300 seconds. Ashmaw's room stays its own at any setting, and fights keep their own rules.

**From outside** (`view-svg/floors.js`). A floor's map keeps still, as if you stood on it, and the rooms of other floors that its stairs lead to pass over it as dashed outlines. Buttons beside the floors lead to the next page north, east, south or west, where there is one, and a sleeping page is drawn dark. **All floors** shows the whole stack turning, sleeping pages in grey, with a line of light for every open stair. Beside it is a list with the number, name and colour of each floor, each row at the height of its disc. Tap a row or a disc to go to that floor.

A link such as `dungeon.html?seed=43&room=5&time=240&chaos=50` lives the dungeon forward with the dial at that value all along. `plan=ten` or `plan=three` says which dungeon it is, and the address bar always has the plan and the seed on show. Without a plan in the link it is the ten floors. If you moved the dial on the way, the result differs.

**Without end** (`core/growth.js`). Every floor is made of pages, side by side like tiles. A page is one map from `buildField`, and the floors a dungeon starts with are its home pages, unchanged.
- *Growing.* Each page has a room nearest to each of its four sides. When a knight reaches that room, or you do on foot, the page beyond is made and a door to it opens. It is joined to every page already beside it. A new page has 8 to 40 rooms and about one monster for every eight, of the kinds that live on that floor.
- *Sleeping.* A page is awake while a knight or you are on it, or in a room with a door to it. Otherwise its rooms, monsters and marks stand still until somebody comes. The home pages never sleep, because the stairs are there. Monsters do not walk onto a sleeping page.
- *Explorers.* A knight who knows every room next door heads for the nearest room no knight has seen, at most twelve doors away. Knights look for a stair only on the home pages. One who falls further out comes back there half the time, and at home otherwise.
- *The two rules.* Rooms stay on their own page and pages do not overlap, so nothing leaves the dungeon, which is the disc its pages need to turn. No door is ever taken away, so every room can be reached.
- *Names.* A page and its rooms carry the tile: `Vestibule 4 N1 E2` is one page north and two east of home. A page is the same for a seed whoever finds it. Only the ids of its rooms depend on the order, so a link to such a room names its tile as well: `&tile=floor.east.south.room`, counting floors and rooms from 0.

In one hour the plain dungeon 43 grows from 50 rooms to 886. A minute costs no more to work out at the end than at the start.

**Passages** (`core/passages.js`). `passageOf(dungeon, corridor)` gives the way between two rooms of a dungeon after a plan: `{ kind, a, b, line, wide, high, drop, seed, ... }`. `line` is a few straight pieces that start and end in the middle of the two doors. The same line is drawn on the map and walked on foot, so both turn the same way.

| Kind | What it is | From the angles |
|---|---|---|
| straight | The plain way, in a gentle curve where the doors do not face each other | |
| bent | One or two sharp corners | One corner is the outside angle of the room it leaves |
| narrow | 1.4 m wide and low | |
| sloping | Down and up again, both ends on the floor | As steep as a quarter of the outside angle, at most 1.8 m deep |
| gallery | Ribs at even steps, with openings into a wide dark hall | Half the outside angle gives the step |
| broken | A piece of wall or roof has come down. There is always 1.35 m to pass | |
| ring | Round a pillar, two ways to the same door | A corner at every outside angle |

![One passage of each kind](pictures/passages.jpg)

- *Length.* 5 to 18 m, whatever the map says. A side way is the narrowest its floor has, and a little narrower still.
- *Looks.* Walls, ground and light run over from the look of one room to that of the other, block by block. The roof has a quarter of the outside angle of the room it is near.
- *Drift.* A passage keeps its shape while its rooms wander. `seatOf` says how a room stands to it, also after its doors have been hung afresh, so you always come out of the right door.
- *A place in it* is a metre along the line and a metre across, and `spotAt` turns that into a point. A passage has no id among the rooms, and nobody fights in one.
- *Those on the way* (`thoseIn`) are at the spot where the map has them. In a ring some go one way round and some the other.
- *Drawing* (`view-3d/way.js`). The passages behind the nearest doors are built while you are still in the room, one in a frame, two at most, and let go when you leave.

**Traps** (`core/traps.js`, numbers in `METRICS.traps`). A trap is data on a room: `room.traps` holds `{ kind, x, z, slice, reach, every, warn, lasts, force }`. `slice` is in degrees of the room and `reach` in metres, and what you see, what sets it off and what it hits all come from them.

| Kind | What it does | From the angles |
|---|---|---|
| spikes | A plate goes down, and spikes come up through it | On the line from a corner to the middle |
| blade | Swings round once, and pushes the way it swings | As wide as the outside angle of the room |
| falling | A stone out of the roof, with its shadow first | Where a rib runs, or where they meet |
| fire | A line of fire from a wall towards the middle. It burns on for a while | From a wall to the middle |
| frost | A patch where feet slow down and slip | On the line from a corner to the middle |
| gas | Fills a corner, then thins out. It slows, wounds a little at a time, and keeps a knight from its technique as corruption does | The inside angle of the corner |

![Each kind while it warns, in a dark room and in a bright one](pictures/traps.jpg)

- *Few.* At most one room in five on a page, and one passage in ten. One trap in a room, two where the plan has `trapsInRoom:2`. Never in the first room, in a room with a stair or in the lair. In the plan of ten floors, floor 1 has none and the last three may have two in a room. That is the plan, not a rule: a floor of yours may have traps at the top.
- *Fair.* Every trap warns for 0.9 to 1.2 seconds. The outline of what it will hit is drawn on the floor, pale on dark, and fills until it strikes. Then it rests for 7 to 10 seconds. There is a way round from every door to every other, which is checked again when doors are hung afresh. If no place fits, there is no trap.
- *For everybody.* Whoever stands in it sets it off, and whoever is in it when it strikes is hurt, wherever a push came from. It never takes the last tenth of a life. Monsters know the traps of their floor and walk round them. A knight does once it has been in the room when one went off. In a fight nobody looks out for them.
- *On foot* you set a trap off and are not hurt. `walk.js` says `{ type:'trap', room, kind, n }`, and `life.trip(room, n)` sets it off for everybody in the room.
- *In passages* only stones, blades and spikes, at one wall, with room to walk past at the other. Those who live there pass them by.
- *Kept apart.* Traps have random numbers of their own and are chosen last, so `data/golden-floors.json` holds without a change. A room without traps gives the fight it always gave.

**On foot** (`core/walk.js`). **Step inside** puts you in the room on show, in first person. Walk through a door, along the passage and out at the other door. You may turn round anywhere. In the plain dungeon, and with reduced motion, a door leads straight to the next room through a moment of dark. So does a stair while it is open, and it holds you back while it is shut. You have to face a door or stair to use it, so walking past one does nothing. A sign over each door names the room behind it, with ✓ if you have been there and ⚔ if there is a fight. An arrow on the map shows where you are. Nobody in the dungeon sees you, and all you change is that new pages appear and wake where you go. So a link with a time does not bring back a dungeon you have walked far in. `dungeon.html?seed=43&room=5&view=fp` opens on foot. The view is `view-3d/passage.js`, so whoever lives in the room is there too.

**Waypoints** (`core/waypoints.js`). A room is cleared when a fight in it ends and the knights stand. It stays cleared, even if monsters wander back in, and you can travel to it from then on.

![The mark on the map, and on the floor of a hexagon and of a triangle](pictures/waypoints.jpg)

- *The list.* `createWaypoints(life)` hears of every fight through `life.listen` and keeps `cleared`, in the order the rooms were won. `can(id)` says yes, or why not. Start it before `life` moves on, as it cannot know what was won earlier.
- *Travelling.* `travel(you, id)` puts you in the room, by the walk's own `enter`. It works from any room, on any floor, with every stair shut. Out of a passage it takes you at once, and it breaks off a way through a stair. A page that slept wakes, as it does when you walk there.
- *Saving.* `save()` gives plain JSON: the seed, and for each room its floor, its tile and its place on that page. Room ids are not in it, because on pages that were found later they follow the order of discovery. `load(saved)` opens pages that are not there yet, and refuses a list from another dungeon. The page does not store it.
- *Nothing changes.* Two runs of 15 minutes, one with the list kept, asked and saved and one without it, end the same in seeds 43, 5 and 3. Only travelling, and pages that `load` opens, change a dungeon.
- *The mark.* The sides of the room, each running on past its corner. So the outside angle stands open at every corner, and the mark cannot be taken for the closed rings cut into some floors, or for the wedge of a trap. Both views draw the same lines, from `markOf(room)`.
- *On the page.* On foot, **T** or the button **Cleared rooms** opens the list, by floor, with the number of sides and whether a fight is going on there. Arrow keys or Tab choose, Enter travels, Escape or T closes. On the map, tap a cleared room to travel there. If you are not on foot, tapping a room only shows it, as before, and **Travel here** takes you into a cleared one. There is a short light on leaving and arriving, and none with reduced motion.

**Five views:** the whole map (one page of a floor), one room, from above, first person with walking, and who is inside.

Known gaps:
- Stairs are only on the home pages.
- **Fight in this room** rebuilds a far page fresh, so its doors may hang a little differently than they did on the map.
- In a passage you see only into the room you face. The door behind you is dark until you turn round.
- If doors are hung so that they face right away from each other, a passage may cut a corner of a room behind its wall. Fifty dungeons that drift for 48 seconds have no such case.
- The fighting passage has its own six looks (`PASSAGE_LOOKS` in `core/looks.js`), beside the twelve presets. Both have the same shape, so any room can wear either.
