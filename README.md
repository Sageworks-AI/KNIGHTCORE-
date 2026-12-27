# Night Core

A free engine for the browser: dungeons made from angles, and knights and monsters who fight by sword rules you can read. Plain JavaScript modules, with nothing to install and nothing to build.

![Three knights against a dragon, on the front page](docs/pictures/front-page.jpg)

The engine works out what happens. A seed goes in, and out comes where everybody is and what they have just done. You draw that yourself, or take the 3D view and the maps that come with it.

## See it

**<https://sageworks-ai.github.io/KNIGHTCORE-/>**, on a computer or a phone. [Four short walks](docs/walkthroughs.md) say what to press, without any code.

Or from a copy of your own:

```bash
git clone https://github.com/Sageworks-AI/KNIGHTCORE-.git
cd KNIGHTCORE-
python3 -m http.server 8000
```

Any other static server will do as well. Open `http://localhost:8000/`: a fight starts by itself, and from there you get to the demos. They need no network.

- **The dungeon**: ten floors of drifting rooms, from above and on foot. Knights explore them, monsters roam them.
- **Knights and monsters**: choose who fights and by which rules. A copied link plays the same fight again.
- **The codex**: the rules for one blow meeting one knight, worked out line by line.
- **The elements**: eight of them in a field, each with its own few lines of code.
- **The Drowned Mill**: an example of a knight, a monster and two floors added from outside.

## Use it

Save this as `my-fight.html` in the same folder, and open `http://localhost:8000/my-fight.html`:

```html
<!DOCTYPE html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>My fight</title>
<body style="margin:0">
<div id="box" style="height:100vh"></div>
<script type="importmap">{ "imports": { "three": "./vendor/three/three.module.js" } }</script>
<script type="module">
  import { showFight } from './view-3d/index.js';
  showFight(document.querySelector('#box'), { knights:['thorin', 'sigrid', 'kara'], monsters:['ashmaw'], seed:7, version:'v6' });
</script>
</html>
```

Without a page, in Node:

```js
import { play } from './index.js';

const run = play({ knights:['thorin', 'sigrid', 'kara'], monsters:['loom', 'coil'], seed:7, version:'v6' });
while (!run.fight.over && run.fight.time < 300) run.advance(1 / 60);
console.log(`The ${run.fight.over} win after ${Math.round(run.fight.time)} seconds.`);
```

**[The guide](docs/guide.md)** goes on from here: drawing it yourself, a dungeon of ten floors, a plan of your own, travelling back to cleared rooms, saving a fight, adding a fighter, and which version of the rules to take.

`index.js` is the way in. [What stays as it is](docs/stable.md) says what you can build on. Everything else is internal.

## What is where

| Folder | What it holds |
|---|---|
| `index.js` | What you import |
| `core` | Everything that decides. No page, no three.js, no clock |
| `view-3d` | Fights and rooms in three.js |
| `view-svg` | The dungeon and the elements from above |
| `demos`, `examples` | Pages to look at, and a pack to copy |
| `docs` | [Guide](docs/guide.md), [walks through the pages](docs/walkthroughs.md), [packs](docs/14-packs.md), [dungeon](docs/03-dungeon.md), [fighters and rules](docs/04-characters-and-combat.md), [decisions](docs/01-decisions.md), [sources](docs/sources.md), [roadmap](docs/roadmap.md) |
| `data` | The content as JSON, and the records that seeded fights and maps are checked against |
| `tools` | Export the data, count who wins over many fights, and put the website together |
| `vendor` | Copies of three.js and the fonts, each with its licence |

## Check it

With Node 22 or later:

```bash
node --test
```

It needs no network. [How to repeat it](docs/repeat.md) says what to expect.

## How to cite

[`CITATION.cff`](CITATION.cff) names the author, the title and the version. On GitHub, **Cite this repository** beside the code turns it into a reference to copy.

What each release holds is in the [changelog](CHANGELOG.md).

## Licence

Apache 2.0, in `LICENSE`, with a `NOTICE` that goes along with it. What is in `vendor` has [licences of its own](vendor/README.md).
