# Repeat it

Everything this repo says about itself can be checked from a copy of it, without a network. It was last done in December 2026, on Linux, with **Node 22.24.0** and Chromium: a fresh clone in an empty folder, on a machine that had no network left after cloning.

## 1. Get it

```bash
git clone https://github.com/Sageworks-AI/KNIGHTCORE-.git
cd KNIGHTCORE-
```

Or unpack an archive of a release. There is nothing to install and nothing to build. From here on you can pull out the cable.

## 2. The tests

With Node 22 or later:

```bash
node --test
```

At the end it says `fail 0`. It takes two to four minutes on four cores. Among other things the tests

- play every seeded fight in `data/golden*.json` again, and compare it with the record to the last digit,
- build the ten floors of four seeds again, and compare them with `data/golden-floors.json`,
- run every sample in the README and the [guide](guide.md),
- check that the pages take nothing from another host,
- put the website together, and check that nothing it loads is missing and that every file names the same version.

Do not write the golden files anew to make a test pass. A difference is what they are there to show.

## 3. The pages

```bash
python3 -m http.server 8000
```

Any other static server will do. Open these. Three.js and the fonts come from `vendor/`.

| Page | What you see |
|---|---|
| `http://localhost:8000/` | A fight, and the way to everything else |
| `/demos/dungeon.html` | The dungeon of ten floors |
| `/demos/passage.html` | Knights and monsters, by any version of the rules |
| `/demos/codex.html` | One blow, worked out line by line |
| `/demos/elements.html` | The eight elements |
| `/examples/first-pack/` | The example pack |

3D needs a browser with WebGL. [Four short walks](walkthroughs.md) say what to press.

The website is the same pages, copied into a folder with what they load:

```bash
node tools/site.js ../night-core-site
```

The folder must be new or empty. Any static server can show it, also from a subfolder.

## 4. The example pack

```bash
node examples/first-pack/pack.js
node tools/simulate.js --packs first-pack 20 --version v6
```

The first says nothing if all is well. The second plays its knight and its monster against ours, twenty fights each.

## 5. The numbers in the documents

```bash
node tools/simulate.js --version v6
node tools/compare-clocks.js
```

The first gives the table of who wins for a version of the rules, `v1` to `v6`: a hundred seeded fights for each pairing, some minutes in all. The same seeds give the same table. The second gives the times in [the connected body](10-connected-body.md#the-times-of-the-rules-beside-the-times-of-a-body).

## How exact it is

- **A replay is exact within one JavaScript engine.** The rules use `Math.sin` and its kin, and how those round the last digit is up to the engine. The records were made in Node 22, which has V8, the engine of Chrome.
- In another browser, or a Node with another V8, a fight may differ. We have not compared them. If a golden test fails with another version of Node and passes with Node 22, that is the likely reason.
- Within one engine neither the frame rate nor the machine matters: a fight moves in steps of 1/60 of a second, and every chance comes from its seed.
- How a picture looks depends on the graphics card, and on the fonts you have.
