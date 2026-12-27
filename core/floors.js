/* The plan of floors: what each floor of a dungeon is made of, and who lives there.
 *   const dungeon = buildDungeon(43, FLOORS);          // layers.js. Any list of 1 to 20 such entries will do, the top floor first
 *
 *   { id, name, says, colour, sides, looks, roof, objects, passages, traps, trapsInRoom, lives, stay, crowd }
 *
 * colour    of the floor in a drawing, beside its number        sides     how many sides its rooms may have, 3 to 8
 * looks     { walls, ground, light, or:[{ light }, ...] }: what three rooms out of four wear. The fourth changes one part, as an entry of or says
 * roof      a wish for roofOf (roofs.js)                        objects   the kinds that may stand there (METRICS.objects)
 * passages  kinds of PASSAGES (passages.js), or { kind, wide } for one that is so many times as wide. With several, each corridor gets one by its seed
 * traps     kinds of TRAPS (traps.js). A few of its rooms have one, and those of the kinds that fit a passage are in a few of those
 * trapsInRoom   how many a room may have at most, 1 or 2. Without it 1
 * lives     ids of monsters. A list among them is a pack: it has one home and keeps together. One who never leaves its room (roam keep) lives on the last floor
 * stay      seconds until a knight has had enough of the floor  crowd     the most monsters on its home page. Below that there is one for every eight rooms, and every pack at least once
 *
 * checkPlan(plan) gives the plan back, or throws and says all that is wrong with it. stay, crowd, colour, roof, objects, passages, traps and trapsInRoom may be left out.
 */
import { GROUNDS, LIGHTS, WALLS } from './looks.js';
import { METRICS } from './metrics.js';
import { MONSTERS } from './roster.js';
import { SHELF, shelfOf, stock } from './shelf.js';

export const PASSAGES = Object.keys(METRICS.passages.kinds), TRAPS = Object.keys(METRICS.traps.kinds);
export const STAY = 70, CROWD = 6;                                         // where an entry does not say

export const FLOORS = [
  { id:'square', name:'The Square', says:'Four right angles, and a low roof.', colour:'#e8925a', sides:[4],
    looks:{ walls:'brick', ground:'flag', light:'torch', or:[{ ground:'paver' }, { light:'gold' }] }, roof:{ vault:['beams', 'barrel'], pitch:[20, 28], tiers:[1, 1], tall:0.8 }, objects:['banner', 'urn', 'slab'],
    passages:['straight'], traps:[], lives:['loom'], stay:30, crowd:4 },
  { id:'timbers', name:'The Timbers', says:'A steep tent of planks over open beams.', colour:'#e6c235', sides:[4, 5],
    looks:{ walls:'wood', ground:'plank', light:'gold', or:[{ light:'torch' }, { ground:'earth' }] }, roof:{ vault:['beams'], pitch:[50, 60], tiers:[2, 3] }, objects:['chain', 'pillar', 'rubble'],
    passages:['narrow'], traps:['falling'], lives:['cairn'], stay:30, crowd:4 },
  { id:'wedge', name:'The Wedge', says:'Three walls, and a spire that leans into one corner.', colour:'#b98a62', sides:[3],
    looks:{ walls:'stone', ground:'earth', light:'torch', or:[{ ground:'flag' }, { light:'gold' }] }, roof:{ vault:['spire'], lean:[3.4, 4.2] }, objects:['rubble', 'urn', 'pillar'],
    passages:['bent'], traps:['spikes'], lives:['squall'], stay:30, crowd:4 },
  { id:'well', name:'The Well', says:'A tall tent, most often open at the top.', colour:'#58c4ff', sides:[5, 6],
    looks:{ walls:'stone', ground:'tile', light:'ice', or:[{ light:'moon' }, { ground:'flag' }] }, roof:{ vault:['tent'], pitch:[50, 60], open:0.8, hole:'top', tall:1.6 }, objects:['chain', 'ring'],
    passages:['sloping'], traps:['frost'], lives:['loom', 'squall'], stay:30, crowd:4 },
  { id:'graves', name:'The Graves', says:'Low ribs that come down in steps.', colour:'#cfdcff', sides:[4, 6],
    looks:{ walls:'stone', ground:'paver', light:'moon', or:[{ ground:'earth' }, { light:'ice' }] }, roof:{ vault:['ribs', 'steps'], pitch:[20, 28], tiers:[2, 3], tall:0.7 }, objects:['slab', 'urn'],
    passages:['narrow'], traps:['spikes'], lives:[['leech', 'leech', 'leech']], stay:30, crowd:3 },
  { id:'fan', name:'The Fan', says:'Six ribs, turned as far as they go.', colour:'#ff7ab0', sides:[6],
    looks:{ walls:'brick', ground:'tile', light:'blood', or:[{ ground:'flag' }, { light:'torch' }] }, roof:{ vault:['ribs'], twist:[30, 30], tiers:[1, 1] }, objects:['banner', 'bowl', 'ring'],
    passages:['gallery'], traps:['blade'], lives:['cairn', 'leech'], stay:30, crowd:3 },
  { id:'fault', name:'The Fault', says:'Seven walls, and a roof with one side down.', colour:'#7fe05a', sides:[7],
    looks:{ walls:'basalt', ground:'plank', light:'poison', or:[{ ground:'earth' }, { walls:'wood' }] }, roof:{ vault:['broken'], open:1, hole:'side' }, objects:['rubble', 'pillar', 'chain'],
    passages:['broken'], traps:['gas'], lives:['silt'], stay:30, crowd:2 },
  { id:'geode', name:'The Geode', says:'Sharp facets, three or eight.', colour:'#a98bff', sides:[3, 8],
    looks:{ walls:'crystal', ground:'earth', light:'arcane', or:[{ light:'ice' }, { ground:'tile' }] }, roof:{ vault:['fold'], pitch:[45, 60] }, objects:['rubble', 'slab', 'chain'],
    passages:['bent'], traps:['falling'], trapsInRoom:2, lives:['watcher'], stay:30, crowd:3 },
  { id:'rings', name:'The Rings', says:'A dome in three rings over eight walls.', colour:'#35d3b4', sides:[8],
    looks:{ walls:'stone', ground:'tile', light:'mixed', or:[{ ground:'flag' }, { walls:'brick' }] }, roof:{ vault:['dome'], tiers:[3, 3], pitch:[40, 50] }, objects:['ring', 'bowl', 'chain'],
    passages:['ring'], traps:['blade'], trapsInRoom:2, lives:['silt', 'coil'], stay:30, crowd:3 },
  { id:'furnace', name:'The Furnace', says:'The highest roof of all, and open.', colour:'#ff5236', sides:[6, 8],
    looks:{ walls:'basalt', ground:'lava', light:'blood', or:[{ light:'torch' }, { walls:'stone' }] }, roof:{ vault:['spire', 'tent'], pitch:[50, 60], tiers:[2, 3], open:1, hole:'top', tall:2.3 }, objects:['bowl', 'chain', 'pillar'],
    passages:[{ kind:'straight', wide:1.6 }], traps:['fire'], trapsInRoom:2, lives:['ashmaw', 'coil', 'watcher'], stay:180, crowd:4 }
];

/** Those who live on a floor, as packs. Most are a pack of one. */
export const packsOf = floor => floor.lives.map(p => [].concat(p));

/** cast: who and what else there is, when the plan is for packs (packs.js): { ids, shelf, looks, roofs }. */
export function checkPlan(plan, cast = null) {
  const wrong = [], has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k), list = v => Array.isArray(v) ? v : [], beasts = Object.fromEntries((cast ? Object.values(cast.ids).filter(d => !d.cls) : MONSTERS).map(d => [d.id, d])), { vaults } = METRICS.roofs, S = shelfOf({ [SHELF]:cast?.shelf }), all = (o, k) => ({ ...o, ...S[k] }), wall = all(WALLS, 'walls'), floor = all(GROUNDS, 'grounds'), things = all(METRICS.objects.kinds, 'objects'), traps = [...TRAPS, ...Object.keys(S.traps)];
  if (!Array.isArray(plan) || plan.length < 1 || plan.length > 20) throw new Error('A plan of floors is a list of 1 to 20 entries.');
  plan.forEach((F, k) => {
    const no = (ok, what) => { if (!ok) wrong.push(`Floor ${k + 1}${F?.name ? `, ${F.name}` : ''}: ${what}.`); }, every = (v, ok, what, some = false) => no((v === undefined && !some) || Array.isArray(v) && (!some || v.length > 0) && v.every(ok), what);
    const odd = (v, ok) => { const L = list(v).filter(x => !ok(x)); return L.length ? `, and ${L.map(x => JSON.stringify(x)).join(' and ')} ${L.length > 1 ? 'are' : 'is'} not` : ''; }, names = o => Object.keys(o || {}).join(', '), ours = o => names(o) ? ` or one by name: ${names(o)}` : '', out = { walls:names(wall), ground:names(floor), light:`${names(LIGHTS)}, or a colour like "#ffcc88"` };
    if (!F || typeof F !== 'object') return no(false, 'is not an entry');
    no(typeof F.id === 'string' && F.id && plan.findIndex(o => o?.id === F.id) === k, 'needs an id of its own'); no(typeof F.name === 'string' && F.name, 'needs a name');
    every(F.sides, n => Number.isInteger(n) && n >= 3 && n <= 8, 'sides is a list of numbers from 3 to 8', true);
    const part = (o, key) => key === 'walls' ? has(wall, o.walls) : key === 'ground' ? has(floor, o.ground) : key === 'light' && (has(LIGHTS, o.light) || /^#[0-9a-f]{6}$/i.test(o.light)), L = F.looks;
    if (!L || typeof L !== 'object') no(false, `looks is ${JSON.stringify(L)}. It is { walls, ground, light }${ours(cast?.looks)}`); else for (const q of ['walls', 'ground', 'light']) no(part(L, q), `looks.${q} is ${JSON.stringify(L[q])}. Choose from ${out[q]}`);
    const one = o => !!o && typeof o === 'object' && Object.keys(o).length === 1 && part(o, Object.keys(o)[0]); every(L?.or, one, `each entry of looks.or changes one of walls, ground and light, to something that is there${odd(L?.or, one)}`);
    no(F.roof === undefined || F.roof && typeof F.roof === 'object', `roof is ${JSON.stringify(F.roof)}. It is one of ${names(vaults)}${ours(cast?.roofs)}, or a wish: { vault, pitch, lean, twist, tiers, open, hole, tall }`); every(F.roof?.vault, v => has(vaults, v), `roof.vault is a list out of ${names(vaults)}${odd(F.roof?.vault, v => has(vaults, v))}`);
    if (list(F.roof?.vault).length) for (const n of list(F.sides)) no(F.roof.vault.some(v => vaults[v]?.fits.includes(n)), `no roof in roof.vault goes with ${n} sides`);
    no(F.roof?.hole === undefined || ['top', 'side'].includes(F.roof.hole), 'roof.hole is top or side'); no(F.roof?.tall === undefined || F.roof.tall >= 0.7 && F.roof.tall <= 2.5, 'roof.tall is between 0.7 and 2.5');
    every(F.objects, o => has(things, o), `objects are out of ${Object.keys(things).join(', ')}${odd(F.objects, o => has(things, o))}`, F.objects !== undefined); every(F.passages, p => PASSAGES.includes(p) || PASSAGES.includes(p?.kind) && (p.wide === undefined || p.wide > 0), `passages are out of ${PASSAGES.join(', ')}${odd(F.passages, p => PASSAGES.includes(p) || PASSAGES.includes(p?.kind) && (p.wide === undefined || p.wide > 0))}`); every(F.traps, t => traps.includes(t), `traps are out of ${traps.join(', ')}${odd(F.traps, t => traps.includes(t))}`); no(F.trapsInRoom === undefined || [1, 2].includes(F.trapsInRoom), 'trapsInRoom is 1 or 2');
    every(F.lives, p => [].concat(p).length > 0 && [].concat(p).length < 5 && [].concat(p).every(id => has(beasts, id)), `lives is a list of monsters, or of packs of up to four: ${Object.keys(beasts).join(', ')}${odd(F.lives, p => [].concat(p).length > 0 && [].concat(p).length < 5 && [].concat(p).every(id => has(beasts, id)))}`, true);
    const keeps = list(F.lives).flat().filter(id => beasts[id]?.roam === 'keep').length; no(!keeps || k === plan.length - 1 && keeps === 1 && list(F.lives).some(p => !Array.isArray(p) && beasts[p]?.roam === 'keep'), 'one who keeps a room lives on the last floor, once, and alone');
    no(F.stay === undefined || F.stay > 0, 'stay is in seconds'); no(F.crowd === undefined || Number.isInteger(F.crowd) && F.crowd > 0, 'crowd is a whole number'); no(F.colour === undefined || /^#[0-9a-f]{6}$/i.test(F.colour), 'colour is #rrggbb');
  });
  if (wrong.length) throw new Error(wrong.join('\n')); return plan;
}

/** The look of room number i of a page: the floor's own, but every fourth has one part changed. The first room of a page always has the floor's own. */
export function lookOn(floor, seed, i) {
  const { or = [], ...own } = floor.looks, n = (seed >>> 0) % 3 + i; return { bright:1, ...own, ...(n % 4 === 3 && or.length ? or[Math.floor(n / 4) % or.length] : {}) };
}
/** Give a freshly built field the look of its floor, and its rooms the wish for a roof and objects that furnish() reads. */
export function dress(field, floor) {
  const wish = { ...floor.roof, objects:floor.objects }; field.rooms.forEach((r, i) => { r.look = lookOn(floor, field.seed, i); r.wish = wish; stock(r, floor[SHELF]); }); return field;
}
