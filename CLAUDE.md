# Night Core engine

A living dungeon engine: angle-made rooms, elements with code effects, and fighters with readable sword rules.

- `core/` is pure: no DOM, no three.js, no clock, no `Math.random`. Seed in, state and events out.
- `view-svg/` draws the dungeon from outside. `view-3d/` (three.js) is a window into one room. Views never decide anything.
- Data beats code. A new fighter, look or basic is an entry, not a new branch.
- A room is one record (`core/room.js`). Map, 3D room and battle read its walls and doors from there. Never work them out again in a view.
- Everyone in the dungeon lives in `core/life.js`, and every room has one battle that waits there. A view that shows a room follows that battle. It never starts its own.
- What a floor is made of and who lives there is one entry in the plan (`core/floors.js`). Never write a floor's number into a rule. Without a plan, `buildDungeon` gives the dungeon it always gave.
- Floors are in `core/layers.js`. A room's id is its place in `dungeon.rooms`, across all floors. Two rules hold at any setting of the dial: nothing leaves the dungeon, and every room can still be reached.
- Floors grow by pages (`core/growth.js`). Work done on every tick goes over `life.awake` and `life.up`, never over all rooms or all actors, or the dungeon slows down as it grows. `dungeon.floors[k]` is only the home page of a floor.
- `core/walk.js` moves the visitor on foot. Between rooms the visitor walks a passage (`core/passages.js`, drawn by `view-3d/way.js`): it has no id among the rooms, no fights, and a place in it is a metre along its line and a metre across. First person is drawn by `view-3d/passage.js`, and `view-3d/room.js` shows rooms from outside only.
- Rooms that knights have won can be travelled to again (`core/waypoints.js`). Travelling goes only through `travel`, and keeping the list never changes the dungeon.
- A cut is `{ roll, from, to }` in degrees. Body, arc and hit slice all come from it. Never give one of them numbers of its own.
- Sizes, reach, tempo, frenzy and room heights are numbers in `core/metrics.js`, and nowhere else. They only count in a fight given `metrics:METRICS`. A monster's arc, circle and hit all come from the `slice` of its attack (`core/measure.js`). `fight.height` is the height of the room.
- Fight rules come in versions (`core/versions.js`), each a layer over the one before. A released version never changes its fights: new rules are a new version, with a golden record of its own in `data/` and in `test/versions.test.js`.
- How a knight answers a blow is decided in `core/codex.js` (version `v3`), and how a knight's aura looks is described in `core/aura.js`. Views only draw what these say. Whatever the codex keeps on a knight is put down by `fight.forget(u)` between fights.
- Where fighters stand, when they commit and what walls do is decided in `core/movement.js` (version `v4`), in the times of the bodies in `core/knight-bodies.js`. `view-3d/joined.js` only corrects how a pose is drawn.
- What a monster's aura does by distance, its three blows in a row, webs and groups are in `core/groups.js` (version `v5`). An element of a monster reaches a knight only through `b.element`, so that the codex can ward it off. Monsters look for their group only in `toKin` of `core/life.js`.
- The big moves of Ashmaw, its legs, and who goes under or over it are in `core/ashmaw.js` (version `v6`). `poseOf` in `view-3d/ashmaw.js` passes them to the body in `view-3d/figures.js`, whose feet stand where the rules put them.
- Pages play fights through `core/play.js`, on a fixed step of 1/60. Never step a battle by the time a frame took.
- Content from outside comes in as a pack (`core/packs.js`, every word in `docs/14-packs.md`), and is passed in, never kept in a global table. The roster is a pack too (`core/own-pack.js`). Rules and views find the data of a fighter through its entry (`styleOf(d)`, `trioOf(d)`, `bodyFor(d)`, `carrierOf(d)`, `fight.M`), and walls and grounds through `wallsIn(look)` and `groundIn(look)`. Never look one up by id in a table, or packs cannot have it. `demos/packs.js` reads packs out of a link.
- Tests: `node --test`. The golden check compares seeded fights and maps with `data/golden.json`, `data/golden-metrics.json`, `data/golden-codex.json`, `data/golden-movement.json`, `data/golden-groups.json`, `data/golden-ashmaw.json` and `data/golden-floors.json`. Do not regenerate them to make them pass. If behaviour must change, say why in the pull request.
- After changing combat numbers, run the match-up simulation (`node tools/simulate.js --version v6`) and put the win rates in the pull request.
- `data/*.json` is a copy of `core`. After changing content run `node tools/export-data.js`. It never writes a golden file.
- `index.js` is the way in for others, and `docs/stable.md` lists what may not change without a new major version. Everything else is internal.
- Pages load nothing from another host: three.js and the fonts are in `vendor/`, each with its licence.
- The website is what `node tools/site.js <folder>` copies out, and it goes online when `main` changes and the tests pass (`.github/workflows/pages.yml`). A new page or folder that the pages load goes into `PARTS` there.
- A release: the same version in `package.json`, `ENGINE`, `core/own-pack.js`, `CITATION.cff` and on top of `CHANGELOG.md`, merged. Then the owner runs **Draft a release** under Actions and publishes the draft. Never tag or publish one yourself.
- No bundler and no new runtime packages. Must work at 390 px, by keyboard, and with reduced motion.
- The licence is Apache 2.0, chosen by the owner. The text is in `LICENSE`. Do not change it.
- `docs/01-decisions.md` marks which rules are the owner's. Ask before changing those.
