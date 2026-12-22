---
name: add-room-look
description: Use when adding or changing a wall, ground, light colour or room preset in the Night Core dungeon.
---
# Add a room look

A look is `{ light, bright, walls, ground }`. Nothing else decides how a room appears.

1. **Light:** one named colour. Check that fighters and element colours still read against it.
2. **Wall:** `build(rng, length, height)` returns blocks in wall space: x along the wall, y up, z into the room. Use the `rng` it is given, never `Math.random`, so a seed always draws the same wall.
3. **Ground:** `build(rng, size)` returns blocks in room space with their tops near 0, or feet will sink.
4. **Preset:** a name and the four values. Do not make a preset for every combination.
5. **Both views.** The SVG map must show the same material and light from above. A look that exists in one view only is not finished.
6. **Check** in a triangle and an octagon, in all four views, and with fire and frost marks on it. Marks must stay visible on dark floors.
