---
name: add-fighter
description: Use when adding or changing a knight, monster, boss, weapon skill, basic cut or guard in the Night Core engine.
---
# Add a fighter

**For a project of your own, or to try something: a pack.** Do not touch `core/` or `view-3d/`. Copy `examples/first-pack/`, write one entry in `pack.js`, run `node examples/<name>/pack.js` until it is silent, and look at `demos/passage.html?packs=<name>`, which opens with your knights against your monsters. `docs/14-packs.md` lists every word, what is left out, and what a body has to give back. Steps 2, 3 and 6 below hold for packs too. Simulate with `node tools/simulate.js --packs <name> 60 --version v6`, or one match-up with `--knights <name>:<id>,kara --monsters grave`. In a fight of your own code, give it `packs:[...]`.

**To change the fighters of this repo itself:** the steps below. Whatever is new about a fighter must also become a word of an entry in `core/packs.js` and a line in `docs/14-packs.md`, and be read through the entry (`d.kit`), never by id.

1. **Data first.** Copy the nearest entry of the same kind in the roster.
   - Knight: one element, a class picked by weapon only, an ether core and an element core with passives and actives in each, a technique of three of its own actives, a chain, a style (home guard, five or six basics, odds to parry, step back and go under) and a feel. No two knights share a set of basics.
   - Monster: two elements, a core, at least three attacks with different shapes, a `hold` range, and `roam`, how it moves about the dungeon (`drift`, `chase`, `orbit` or `keep`). It never guards. Reuse a core if one fits. A new core needs one clear rule the player can see.
   - Boss: one attack that changes the room, one moment when it is open, and life that grows with the number of knights.
2. **Range.** Swift reaches at most 2 m, middle and heavy at most 5.5 m. Dashes and floating monsters are the exceptions.
3. **Basics** join two existing guards. Check that every guard the fighter can end in has a way out.
4. **Body.** Add it to the figures. Read the pose state (`act`, `guard`, `moving`, and for monsters `shell`, `throat`, `breath`). Moving parts must not be merged with still ones.
5. **Events.** If the rules say something new, add an event, and draw it in the view. Do not draw from inside the rules.
6. **Check.** Run the tests, then simulate at least 60 fights against each opposing set. Aim for 30 to 90% knight wins. Then look at it: walk, each attack, being hit, falling, at desktop size and at 390 px.

Make original designs. Do not copy a picture or a character from somewhere else.
