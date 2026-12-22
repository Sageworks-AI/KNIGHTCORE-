# Dungeon

Source: `core/geometry.js` (the angle maths), `core/dungeon.js` (`buildField`), `core/room.js` (the room record), `core/looks.js` (materials and looks), `view-svg/map.js` (the map), `view-svg/room.js` (one room on it), `view-3d/room.js` (the rooms) and `demos/dungeon.html` (the page).

**How a map is made** (`buildField(seed)`). Four to seven anchors are placed, each a polygon of three to eight sides. Rays leave every anchor at its polygon's angles. Where rays from two anchors cross there is a room, and crossings that nearly touch are merged. Rooms on the same ray are joined by a corridor, and each room is also joined to near neighbours. A room takes its number of sides from its anchor.

A room that no corridor reaches is joined to the nearest room that can be reached. In seeds 1 to 1,000 that happens in 12 maps.

**One room, one description** (`core/room.js`). `buildField` returns `rooms`, and each one is a plain record: id, sides, position, radius, height, turn, floor, look, and doors with the room each leads to. The map, the 3D room and the battle all read it. `wallsOf(room)` gives its walls, and `doorAt`, `stretches` and `inDoor` say where they are open. Every room is on floor 0 until phase 5. A corridor that runs through a nearer room on the same ray (`through`) has no door of its own and is not drawn.

**The passage is a long room** (`makePassage()`): a rectangle with a doorway at each end. A battle takes any room: `battle({ knights, monsters, seed, room })`, and without one it is fought in the passage. `demos/passage.html?dungeon=43&room=5` shows a fight in a room of a dungeon.

**How a room feels.** The inside angle sets the scale: a triangle feels vast, an octagon tight. See `sides` in `data/dungeon-looks.json`. Rooms are three times as wide as in the prototype, triangles twice, so that three against three have room to fight (`ROOMY` in `core/room.js`). Heights are the prototype's.

**A look is plain data:** `{ light, bright, walls, ground }`. There are eight light settings (one of them mixed, with a colour per torch), six walls and seven grounds, counting the flat ones. Twelve presets combine them. Walls and ground are real blocks, so torchlight catches the edges. A new material is one entry in `WALLS` or `GROUNDS`.

**The drawn map** (`roomSvg(room)`). Each room is drawn from straight above out of the same blocks as the 3D room, so a new material appears on the map without more work. Walls lean outward, as they do when you look down into a room, and show their inner face. Stones are the same size in every room. Torches hang where the 3D room has them. The angle lines are helpers, and start switched off.

**Movement** (`core/drift.js`). `createDrift(field).step(dt)` moves the room records, and both views follow. Each room wanders at its own speed, small ones faster, and is drawn gently back to where it began. Rooms shy away from each other, near neighbours sway together, and a corridor at its full stretch pulls both ends in. Two rules are never broken: nothing leaves the dungeon (it ends `RIM` outside the page), and every room can still be reached, because no corridor is ever cut and every door keeps leading back. When a door faces too far away from where it leads, that room's doors are hung afresh and a `doors` event says so, about once in six minutes for a whole dungeon. The same seed and time always give the same dungeon: `demos/dungeon.html?seed=43&time=300`. With reduced motion the drift starts switched off.

**Who lives there** (`core/life.js`). `createLife(field).step(dt)` puts the whole roster in the dungeon and moves it on, drift included. Nobody is steered.
- *Monsters* roam by the word `roam` in their own entry in `core/roster.js`. `drift` wanders (Hollow Loom, Cairnback). `chase` goes where a knight is, up to three doors away (Siltjaw, Cinder Coil, Grave Leech). `orbit` circles its room, then visits a neighbour and comes back (Squall Splinter, The Unblinking). `keep` never leaves (Ashmaw).
- *Knights* take the door they have not been through for longest. They avoid a room with more monsters than there are knights where they stand, and Ashmaw counts as three. They rest below 60% life, and go to help when knights fight next door. They all set out from the first room.
- *A fight* starts the moment both sides are in one room. Every room has a battle of its own that waits (`life.scenes[id]`), and its units are whoever is in the room, with the life and aura they came with. Others can walk in halfway. Its marks stay, stop burning, and fade over 45 to 150 seconds.
- *The fallen* lie for seven seconds and return after 22 to 40, whole, in a room without foes. Ashmaw returns after 90, in its own room.
- *Elements.* On the road and in quiet rooms each may use the code effect of its element, from `core/elements.js` itself, on foes within 90 map units. It slows, pushes, burns or roots them, but cannot take anyone below a fifth of their life. In a fight only the fight's own rules count.
- *The lair.* Ashmaw has the room with the most floor, the first room excepted. No other monster goes in, knights may.

On the map a knight is a round token and a monster a square one (`view-svg/life.js`). A red ring marks a fight. Opening a room with somebody in it shows that same battle in 3D: `passage.follow(life.scenes[id])` draws it and does not move it on.

**Five views:** whole dungeon, one room, from above, first person with walking, and who is inside.

Known gaps:
- Floors and stairs are phase 5.
- The fighting passage has its own six looks (`PASSAGE_LOOKS` in `core/looks.js`), beside the twelve presets. Both have the same shape, so any room can wear either.
