---
name: add-room-look
description: Use when adding or changing a wall, ground, light colour, room preset, roof shape or object in the Night Core dungeon.
---
# Add a room look

A look is `{ light, bright, walls, ground }`. Nothing else decides how a room appears.

**For a project of your own: a pack** (`docs/14-packs.md`). Looks, materials, roofs, objects, traps and floors are entries in it, and `core/` stays as it is. See `examples/first-pack/pack.js`. Steps 1 to 3 and 8 hold there too. Look at it with `demos/dungeon.html?packs=<name>&plan=<name>`. The steps below add to what the repo itself has. Read a material with `wallsIn(look)` or `groundIn(look)`, never out of the tables.

1. **Light:** one named colour. Check that fighters and element colours still read against it.
2. **Wall:** `build(rng, length, height)` returns blocks in wall space: x along the wall, y up, z into the room. Use the `rng` it is given, never `Math.random`, so a seed always draws the same wall.
3. **Ground:** `build(rng, size)` returns blocks in room space with their tops near 0, or feet will sink.
4. **Preset:** a name and the four values. Do not make a preset for every combination.
5. **Both views.** The SVG map must show the same material and light from above. A look that exists in one view only is not finished.
6. **Roof shape:** an entry in `METRICS.roofs.vaults` (which sides it fits, its ribs, its words) and one in `CLIMB` in `core/roofs.js`: how it climbs from 0 at the wall to 1 at the top. If it falls away differently by direction, one in `FALL` too. `ceilingAt`, ribs, holes and mesh follow from these. Never put a height in a view. Look at it with 3 to 8 sides, and take a number out of `fits` if the pair looks broken.
7. **Object:** an entry in `METRICS.objects.kinds` (where it may be and how large) and one in `BUILD` in `core/objects.js`: blocks, as walls have them. On the floor it is lower than `flat`, on a wall it stands out no more than 0.3 m. `test/roofs.test.js` says if it is in anybody's way.
8. **Check** in a triangle and an octagon, in all four views, and with fire and frost marks on it. Marks must stay visible on dark floors.
