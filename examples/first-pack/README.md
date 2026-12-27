# The Drowned Mill

An example of a pack: one knight, one monster and a dungeon of two floors, added from outside. Nothing in `core/` or `view-3d/` knows about them.

| File | What it holds |
|---|---|
| `pack.js` | Everything: Wenna, the Quern, a look, a roof, an object, a trap and two floors |
| `quern.js` | The body of the Quern, built from simple shapes |
| `index.html` | A page that shows them |

To see it, serve the whole repo (`python3 -m http.server 8000`) and open `/examples/first-pack/`.

## Make your own

1. Copy this folder to `examples/<your name>/`, and in `pack.js` change `id` to the same name.
2. Change the entries, or throw them out and write your own. `docs/14-packs.md` lists every word.
3. Run `node examples/<your name>/pack.js`. It says nothing if all is well, and names every mistake if not.
4. See if it is fair: `node tools/simulate.js --packs <your name> 60 --version v6`.
5. Look at it:
   - `/demos/passage.html?packs=<your name>` for the fighters: it opens with your knights against your monsters, and **One character** shows each of them with every skill
   - `/demos/dungeon.html?packs=<your name>&plan=<your name>` for the floors

Make your own designs. Do not copy a character from somewhere else.
