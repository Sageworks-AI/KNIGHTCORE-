# Later, on purpose

Nothing here is to be built yet.

- **Attacks that mirror the element.** Each knight's cuts behave like its element's code effect: Freya's lightning calls itself again from foe to foe, Thorin's fire keeps looping on whatever burns. Asked for as the step after the movement is right. The pieces are ready: `code.run` in `elements.js` and the cut events in `battle.js`.
- **The lightning heavy knight.** Magnetism offsets the weight of the sword a little more with each charge, so a slow giant speeds up through a fight. In data: a heavy build whose swing time falls with a charge counter, and rises again when the charge is spent.
- **A second type of fighter** beside the swordsman. It was mentioned but never named.
- **Skill tree with logins**, where skills evolve and branch. Tree first, logins last.
- **Skills with bigger effects on the room**, such as walls that break or water that stays.
- **Blender models.** Keep `figures.js` behind one call, `make(def)`, which returns `{ root, core, tip, pose }`. A model can then replace a body without the rules noticing.
- **Lore and the game.** The engine should not name a story.
