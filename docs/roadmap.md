# Roadmap

## Done

- A dungeon made from the angles of polygons, drawn as a living map. Every room is one record that the map, the 3D room and the fight all read.
- Rooms that drift, floors that turn, stairs that open when two floors line up. At any setting of the dial nothing leaves the dungeon, and every room can still be reached.
- Knights who explore, monsters who roam, and fights that start where they meet.
- Ten floors, each with its own angles, looks, roofs, objects, traps and monsters, or a plan of your own. Floors grow page by page, without end.
- Walking through it in first person, along seven kinds of passage, and travelling back to cleared rooms.
- Six versions of the fight, each on top of the one before: plain rules, sizes, the codex, movement, groups, and a dragon with big moves.
- Knights with a body that moves as one, weighed and measured.
- Packs, so that anybody can add fighters, looks and floors from outside.
- One way in, `index.js`, a [guide](guide.md), and a list of [what stays](stable.md).

## What may come

Nothing here is promised, and none of it has a date.

- **Attacks that mirror the element.** Each knight's cuts behave like the code effect of its element: lightning calls itself again from foe to foe, fire keeps looping on whatever burns. The pieces are there: `code.run` in `core/elements.js` and the cut events in `core/battle.js`.
- **A heavy knight of lightning.** Each charge takes a little of the sword's weight away, so a slow giant speeds up through a fight, and slows again when the charge is spent.
- **A second type of fighter**, beside the ones with swords.
- **A skill tree**, where skills evolve and branch. Accounts to keep it in come last.
- **Skills that change the room more**, such as walls that break or water that stays.
- **Modelled bodies**, made in Blender. A body is one call, `make(def)` in `view-3d/figures.js`, so a model can take its place without the rules noticing.
- **More that a pack can add**: elements, cores, guards and passages of its own.
- **Bodies that go under and over any foe**, not only the dragon.
