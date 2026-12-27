# Changelog

What each release holds, the newest first. What may not change between them is in [docs/stable.md](docs/stable.md).

## 1.0.0

Night Core is a free engine for the browser that works out living dungeons and sword fights: rooms made from the angles of polygons, and knights and monsters who fight by rules you can read. You give it a seed, it tells you where everybody is and what has just happened, and you draw that yourself or take the 3D view and the maps that come with it.

### What is in it

- **A dungeon** of ten floors that drift, turn and grow as they are explored, each with its own angles, looks, roofs, traps and monsters. Knights explore it, monsters roam it, and you can walk through it in first person and travel back to rooms that knights have won.
- **Fights** between six knights and eight monsters, one of them a dragon. The rules come in six versions, `v1` to `v6`, and a released version never changes its fights.
- **Eight elements**, each with its own few lines of code.
- **Packs**: your own knights, monsters, looks and floors, handed in from outside. The Drowned Mill is one to copy.
- **Records**: the same seed gives the same fight, and a fight can be saved and played again.
- Plain JavaScript modules, with nothing to install and nothing to build. three.js and the fonts are included, and nothing is loaded from another site.

### How to try it

- Open <https://sageworks-ai.github.io/KNIGHTCORE-/>, on a computer or a phone. Four short walks, in `docs/walkthroughs.md`, say what to press.
- Or unpack the web version attached to this release and serve the folder, for example with `python3 -m http.server 8000`.
- To build with it, take the source code and start with `docs/guide.md`.

### What it does not do yet

- It is an engine and not a game: nobody steers the fights, and there is nothing to win.
- There is no sound, and bodies are simple shapes.
- All knights fight with swords. There is no skill tree.
- It is not on npm. You copy the folder into your project.
- Fights have only been compared with their records in Node 22. Another browser may round a last digit differently, and a fight could then go another way.
- The weight of each part of a knight's body has not been checked against the full text of the study it comes from. Joints, strength and balance have. `docs/sources.md` has the comparison.

Claude Code helped to write it.
