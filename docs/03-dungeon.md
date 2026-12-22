# Dungeon

Source: `core/geometry.js` (the angle maths), `core/dungeon.js` (`buildField`), `core/looks.js` (materials and looks), `view-svg/map.js` (the map), `view-3d/room.js` (the rooms) and `demos/dungeon.html` (the page).

**How a map is made** (`buildField(seed)`). Four to seven anchors are placed, each a polygon of three to eight sides. Rays leave every anchor at its polygon's angles. Where rays from two anchors cross there is a room, and crossings that nearly touch are merged. Rooms on the same ray are joined by a corridor, and each room is also joined to near neighbours. A room takes its number of sides from its anchor.

**How a room feels.** The inside angle sets the scale: a triangle feels vast, an octagon tight. See `sides` in `data/dungeon-looks.json`.

**A look is plain data:** `{ light, bright, walls, ground }`. There are eight light settings (one of them mixed, with a colour per torch), six walls and seven grounds, counting the flat ones. Twelve presets combine them. Walls and ground are real blocks, so torchlight catches the edges. A new material is one entry in `WALLS` or `GROUNDS`.

**Four views:** whole dungeon, one room, from above, first person with walking.

Known gaps:
- About 1 seed in 200 leaves a room that cannot be reached (2 of 400 tested). Phase 1 fixes it.
- Rooms are still. Drift, floors and stairs are phases 3 and 5.
- The fighting passage has its own six looks (`PASSAGE_LOOKS` in `core/looks.js`), beside the twelve presets. The block builder is shared. Phase 1 joins the looks.
