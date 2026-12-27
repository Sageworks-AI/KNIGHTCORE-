/* A fight in 3D in any box of a page, for everybody (docs/stable.md). The page says where three.js is, in an import map:
 *   <script type="importmap">{ "imports": { "three": "./vendor/three/three.module.js" } }</script>
 *
 *   const show = showFight(document.querySelector('#box'), { knights:['thorin', 'sigrid', 'kara'], monsters:['ashmaw'], seed:7, version:'v6' });
 *   show.pause();  show.play();  show.paused
 *   show.next()              the next fight, with a seed one higher. By itself it comes six seconds after a fight is over
 *   show.show(run)           another fight: what play() gives back
 *   show.follow(scene)       a room of a living dungeon, life.scenes[id], which you move on yourself with life.step
 *   show.fight               the fight on show, to read. show.run is what play() gave back, with show.run.record() to save it
 *   show.ready               false where the browser has no WebGL. Then the box says so
 *
 * The second argument is what play() takes. The third is about the picture:
 *   view     'side', 'duel' (one pair at a time), 'top' or 'back' (behind a knight)
 *   look     'keep', 'vault', 'geode', 'forge', 'crypt' or 'mine', and 'crypt' if you do not say. 'own' is the look of the room, and is taken when setup has one
 *   from     how many seconds of the fight are over when it is first seen
 *   paused   by default true for whoever asked for less motion, and false for everybody else
 *   again    false: stop when the fight is over
 *   onEvent  a function that is given each event of the fight. The picture empties fight.events itself, so do not read them there
 *   turn     false: it cannot be turned or zoomed, so that a page scrolls on over it
 */
import { PASSAGE_LOOKS } from '../core/looks.js';
import { play } from '../core/play.js';
import { createPassage } from './passage.js';

export function showFight(box, setup = {}, { view = 'side', look = setup.room ? 'own' : 'crypt', from = 0, paused = matchMedia('(prefers-reduced-motion: reduce)').matches, again = true, turn = true, onEvent } = {}) {
  if (!box) throw new Error('showFight needs a box to draw in: showFight(document.querySelector("#box"), { ... }).'); if (look !== 'own' && !Object.hasOwn(PASSAGE_LOOKS, look)) throw new Error(`There is no look "${look}". Choose from own, ${Object.keys(PASSAGE_LOOKS).join(', ')}.`);
  const css = new URL('fight.css', import.meta.url).href; if (![...document.styleSheets].some(s => s.href === css) && !document.querySelector('link[data-night-core]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = css; l.dataset.nightCore = ''; document.head.append(l); }
  const part = (tag, name, more = {}) => { const e = document.createElement(tag); e.className = name; Object.assign(e, more); return e; };
  const stage = part('div', turn ? 'fight-view' : 'fight-view fixed'), canvas = part('canvas', 'fight-canvas'), lines = part('div', 'fight-lines'), tags = part('div', 'fight-tags'), caption = part('div', 'fight-cap'), log = part('div', 'fight-say'); canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'A fight between knights and monsters, in 3D'); lines.setAttribute('aria-hidden', 'true');
  stage.append(canvas, lines, tags, caption, log); box.append(stage);
  const state = { mode:'duel', who:'', look, view, speed:1, paused, open:{}, circles:false }; let seed = setup.seed ?? 1, first = from, last = null;
  const passage = createPassage({ stage, canvas, lines, tags, caption, log, state, onEvent, onStep() { const f = passage.fight; if (again && f.over && f.time - f.overAt > 6) next(); } }), ready = passage.start();
  if (!ready) stage.append(part('p', 'fight-none', { textContent:'This browser could not start 3D graphics (WebGL), so the fight cannot be drawn.' }));
  function show(run) { if (first) { for (let n = Math.round(first * 60); n > 0 && !run.fight.over; n--) { run.step(); run.fight.events.length = 0; } first = 0; } last = run; if (ready) passage.show(run); return run; }
  function next() { seed++; return show(play({ ...setup, seed })); }
  show(play({ ...setup, seed }));
  return { ready, show, next, follow:scene => passage.follow(scene), play() { state.paused = false; }, pause() { state.paused = true; }, get paused() { return state.paused; }, get fight() { return passage.fight || last.fight; }, get run() { return ready ? passage.playing : last; } };
}
