/* Packs: how anybody adds fighters, looks, roofs, objects, traps and floors of their own, without touching this folder.
 *
 *   const mine = definePack({ id:'mine', name:'My pack', version:'1.0.0', knights:[...], monsters:[...], looks:[...], roofs:[...], objects:[...], traps:[...], floors:[...] });
 *   battle({ packs:[mine], knights:['mine:rowan'], monsters:['mine:bell', 'loom'], seed:7, version:'v6' });
 *   const dungeon = buildDungeon(43, mine.floors), life = createLife(dungeon, { knights:['mine:rowan'], version:'v6' });     // the floors of a pack bring the pack along
 *
 * ENTRY     one object holds everything about one thing. docs/14-packs.md lists every word it may have. What is left out comes from like:'loom', or for a knight from its weapon.
 * NAMES     inside a pack an entry is called rowan, and outside mine:rowan, so two packs can use the same name. A plain name is one of ours. Inside a pack its own names go before ours.
 * PASSED IN nothing is kept here between calls. A fight and a dungeon know only the packs they were given, and find the data of a fighter on the fighter: def.kit.
 * MISTAKES  definePack looks at everything and throws once, with one line for each problem: where, what, and what is allowed.
 * OURS      the roster and the ten floors are a pack too (own-pack.js), and come in through definePack like the others. CORE is that pack.
 *
 *   def.kit   knight:  { chain, style, feel, aura, person, far, tall, figure }
 *             monster: { beast, aura, clash, trio, ills, weaves, latches, body, figure }
 *   figure    { like, colours, scale, make }: which body view-3d/figures.js builds for it, or a function that makes one
 *   castOf(packs)      { packs, ids, shelf, looks, roofs, measure(M) }: everyone and everything a fight or a dungeon with these packs knows
 *   planWith(floors, packs)    a plan as floors.js has it, checked, with the names of those packs understood
 */
import { NATURES } from './aura.js';
import { ELEMENTS } from './elements.js';
import { checkPlan } from './floors.js';
import { GROUPS } from './groups.js';
import { personOf } from './knight-bodies.js';
import { GROUNDS, LIGHTS, WALLS } from './looks.js';
import { METRICS } from './metrics.js';
import { MOVEMENT } from './movement.js';
import { OWN } from './own-pack.js';
import { mkRng } from './rng.js';
import { BASICS, CLASSES, CORES, GUARDS, PATHS, SETS } from './roster.js';
import { shelfFrom, stock } from './shelf.js';

const has = (o, k) => typeof k === 'string' && !!o && Object.hasOwn(o, k), isObj = o => !!o && typeof o === 'object' && !Array.isArray(o), list = v => Array.isArray(v) ? v : [], num = v => typeof v === 'number' && Number.isFinite(v), names = o => Object.keys(o).join(', ');
const FROM = Symbol('pack');                                              // a floor that came out of a pack knows which

// ── what an entry may say ──
/** Which class a weapon makes, and who of ours fights with it: what a knight leaves out is taken from there. */
export const WEAPONS = { Greatsword:['heavy', 'thorin'], 'Slab blade':['heavy', 'ragnar'], 'Sword and shield':['middle', 'sigrid'], 'Dual blades':['middle', 'freya'], 'Long thin blade':['light', 'kara'], 'Short curved blade':['light', 'eira'] };
/** How far a knight may reach, in metres, by class. A skill that carries the knight along (dash) may reach DASH. */
export const REACH = { heavy:5.5, middle:5.5, light:2 }, DASH = 5.5;
const words = s => s.split(' '), SAY = 'id name says like';
const KEYS = {
  pack:words('id name version says knights monsters looks roofs objects traps floors'),
  knight:words(SAY + ' rune set cls weapon el shield pace build ether element tech chain style feel aura far body'), monster:words(SAY + ' roam rank set boss els core life speed hold r dodge armour fly high attacks body beast aura clash trio ills weaves latches'),
  passive:words('id name says kind low aura4 dodgeAura deathless leech killLife pierce reachPlus stagger cold chain nul'),
  skill:words('id name says kind shape range wind time cost cool power move cuts step dash burn aura boost haste guard surge share lifeBlow coldPlus'), attack:words('id name says kind shape range wind time cost cool power move el dash drops dur force first from execute'),
  build:Object.keys(CLASSES.light).filter(k => k !== 'name' && k !== 'says'), tech:words('name says pattern rests holds strict'), beat:words('cut x slow step wind time leap'), cut:words('roll from to hand thrust'), style:words('home basics answers'), feel:words('says cock snap stop gap late aura'),
  body:words('like tall colours make sex mass armour both held'), form:words('like tall colours make vary foot arm far limbs'), beast:words('tempo cull basics skills frenzy end'),
  look:words('id name says walls ground light bright'), material:words('like label color back rough glow shape flat bumpy molten build'), roof:words(SAY + ' climb pitch lean twist tiers open hole tall'), object:words(SAY + ' on wide lies long build'), trap:words(SAY + ' warn lasts every force'),
  floor:words(SAY + ' colour sides looks roof objects passages traps trapsInRoom lives stay crowd')
};
const RANKS = Object.keys(METRICS.ranks), ROAMS = ['drift', 'chase', 'orbit', 'keep'], LIVES = Object.keys(SETS).filter(k => SETS[k].side === 'monsters'), FORMS = Object.values(METRICS.auras).map(a => a.form), LIMBS = [...new Set(Object.values(METRICS.moves).flatMap(m => m.with || []))];
const FAR = Object.fromEntries(Object.values(MOVEMENT.far).filter(isObj).map(f => [f.id, f]));

// ── what a knight has when it says nothing ──
const passive = o => ({ ...o, kind:'passive' }), active = o => ({ wind:0.4, time:0.9, cost:0, cool:5, power:0, move:'cleave', ...o, kind:'active', ...(o.cuts ? { cuts:o.cuts.map(cutOf) } : {}) });
const cutOf = c => isObj(c) ? { roll:0, from:0, to:0, hand:'R', ...c } : c, skillOf = s => !isObj(s) ? s : s.kind === 'passive' || !s.kind && !has(s, 'shape') ? passive(s) : active(s);
const NOTHING = [{ id:'calm', name:'Calm', says:'Nothing of its own.' }, { id:'plain-edge', name:'Plain edge', says:'Nothing of its own.' }];
const PLAIN = {
  heavy:[{ id:'gather', name:'Gather', shape:'self', range:[0, 0], burn:0.12, aura:35, cool:11, move:'draw', says:'Life for 35 aura.' }, { id:'sweep', name:'Wide sweep', shape:'arc', range:[0, 4.8], power:34, cost:18, cool:4, wind:0.55, time:1.1, says:'All of the blade, from side to side.' },
    { id:'split', name:'Split', shape:'line', range:[0, 5.5], power:28, cost:22, cool:6, wind:0.55, time:1.15, move:'slam', says:'Straight down, and it runs on along the floor.' }, { id:'around', name:'All round', shape:'ring', range:[0, 4.6], power:38, cost:30, cool:9, wind:0.7, time:1.3, move:'slam', says:'Whoever is close, on every side.' }],
  middle:[{ id:'gather', name:'Gather', shape:'self', range:[0, 0], burn:0.12, aura:30, cool:10, move:'draw', says:'Life for 30 aura.' }, { id:'sweep', name:'Wide sweep', shape:'arc', range:[0, 3.2], power:25, cost:13, cool:3.2, wind:0.32, time:0.75, says:'All of the blade, from side to side.' },
    { id:'split', name:'Split', shape:'line', range:[0, 5], power:27, cost:16, cool:5, says:'Straight ahead, further than the steel.' }, { id:'around', name:'All round', shape:'ring', range:[0, 3.4], power:25, cost:26, cool:8, wind:0.55, time:1.1, move:'slam', says:'Whoever is close, on every side.' }],
  light:[{ id:'gather', name:'Gather', shape:'self', range:[0, 0], burn:0.08, aura:25, cool:9, wind:0.15, time:0.35, move:'draw', says:'Life for 25 aura.' }, { id:'sweep', name:'Wide sweep', shape:'arc', range:[0, 2], power:26, cost:16, cool:4.5, wind:0.28, time:0.65, says:'All of the blade, from side to side.' },
    { id:'split', name:'Through', shape:'line', range:[0, 4.8], power:28, cost:15, cool:4, wind:0.24, time:0.6, dash:4.2, move:'thrust', says:'In at the front and out at the back.' }, { id:'around', name:'All round', shape:'ring', range:[0, 2], power:23, cost:19, cool:6.5, wind:0.25, time:0.65, move:'spin', says:'Whoever is close, on every side.' }]
};

// ── defining one ──
export function definePack(pack) {
  if (!isObj(pack)) throw new Error('A pack is an object: { id, name, version, knights, monsters, looks, roofs, objects, traps, floors }.');
  const ours = pack === OWN, wrong = [], P = { id:pack.id, name:pack.name, version:pack.version, ids:{}, looks:{}, roofs:{}, bodies:{}, beasts:{}, auras:{}, shelf:{ walls:{}, grounds:{}, roofs:{}, objects:{}, traps:{} } };
  const full = id => ours ? id : `${pack.id}:${id}`, base = ours ? null : CORE, titled = typeof pack.id === 'string' ? pack.id : '?';
  const no = (ok, where, what) => { if (!ok) wrong.push(`${where}: ${what}`); return !!ok; };
  const only = (o, kind, where) => { for (const k of Object.keys(o)) no(KEYS[kind].includes(k), where, `"${k}" is not a word it knows. It may have ${KEYS[kind].join(', ')}.`); };
  const range = (v, lo, hi, where, what) => v === undefined || no(num(v) && v >= lo && v <= hi, where, `${what} is ${JSON.stringify(v)}. It is a number from ${lo} to ${hi}.`);
  const oneOf = (v, o, where, what) => no(Array.isArray(o) ? o.includes(v) : has(o, v), where, `${what} is ${JSON.stringify(v)}. Choose from ${Array.isArray(o) ? o.join(', ') : names(o)}.`);
  const text = (v, where, what) => v === undefined || no(typeof v === 'string', where, `${what} is a text.`);

  only(pack, 'pack', 'The pack'); no(ours || /^[a-z][a-z0-9-]*$/.test(pack.id) && pack.id !== 'core', 'The pack', `id is ${JSON.stringify(pack.id)}. It is a short name in small letters, digits and dashes, and not "core", which is ours.`);
  no(typeof pack.name === 'string' && pack.name, 'The pack', 'it needs a name.'); no(typeof pack.version === 'string' && pack.version, 'The pack', 'it needs a version, like "1.0.0". A recorded fight names it.');
  /** The entries of one kind by their ids, each with an id of its own. */
  const entries = (kind, key) => {
    const L = pack[key]; if (L === undefined) return {}; if (!no(Array.isArray(L), 'The pack', `${key} is a list of entries.`)) return {}; const out = {};
    L.forEach((e, i) => { if (!no(isObj(e), `${kind} ${i + 1}`, 'it is not an object.')) return; const where = `${kind} "${e.id ?? i + 1}"`; if (!no(typeof e.id === 'string' && /^[a-zA-Z][\w-]*$/.test(e.id), where, 'it needs an id: letters, digits and dashes, without a colon.')) return; if (no(!has(out, e.id), where, 'this id is there twice.')) { out[e.id] = e; only(e, kind.toLowerCase(), where); text(e.says, where, 'says'); } }); return out;
  };
  const E = { knights:entries('Knight', 'knights'), monsters:entries('Monster', 'monsters'), looks:entries('Look', 'looks'), roofs:entries('Roof', 'roofs'), objects:entries('Object', 'objects'), traps:entries('Trap', 'traps'), floors:entries('Floor', 'floors') };
  for (const id in E.knights) no(!has(E.monsters, id), `Knight "${id}"`, 'a monster of this pack has the same id.');

  /** Whoever an entry is like: one of its own pack, made first, or one of ours. */
  const under = [], makers = { knights:knight, monsters:monster }; let standin = false;      // standin: the rest of an entry is looked at with something of ours in the place of what is wrong, and what would only be wrong because of that is not said
  function fighter(kind, id) { const key = full(id); if (has(P.ids, key)) return P.ids[key]; if (under.includes(id)) return null; under.push(id); const d = makers[kind](E[kind][id], `${kind === 'knights' ? 'Knight' : 'Monster'} "${id}"`); under.pop(); return P.ids[key] = d; }
  function likeOf(e, kind, where) {
    if (e.like === undefined) return null; if (e.like !== e.id && has(E[kind], e.like) && !under.includes(e.like)) return fighter(kind, e.like); const d = base?.ids[e.like], fit = d && !!d.cls === (kind === 'knights');
    const can = [...Object.keys(E[kind]).filter(id => id !== e.id), ...Object.values(base?.ids || {}).filter(o => !!o.cls === (kind === 'knights')).map(o => o.id)]; no(fit, where, `like is ${JSON.stringify(e.like)}. Choose from ${can.join(', ')}${under.includes(e.like) ? ', and not in a circle' : ''}.`); return fit ? d : null;
  }
  function named(e, src, where) { no(typeof e.name === 'string' && e.name, where, 'it needs a name.'); return { id:full(e.id), name:e.name ?? e.id, says:e.says ?? src?.says ?? '' }; }
  const element = (el, where, what = 'el') => oneOf(el, ELEMENTS, where, what);
  /** Colours and a function of its own. */
  function figureOf(b, where) { const { colours, make } = b; no(colours === undefined || Array.isArray(colours) && colours.length < 4 && colours.every(c => c === null || /^#[0-9a-f]{6}$/i.test(c)), where, 'body.colours is a list of up to three colours like "#7ab8a0", or null to leave one as it is.'); no(make === undefined || typeof make === 'function', where, 'body.make is a function (docs/14-packs.md says what it returns).'); return { ...(colours ? { colours } : {}), ...(make ? { make } : {}) }; }

  function cut(c, where) { if (!no(isObj(c), where, 'a cut is { roll, from, to }, in degrees.')) return; only(c, 'cut', where); if (!c.thrust) for (const k of words('roll from to')) no(num(c[k]) && Math.abs(c[k]) <= 360, where, `the cut needs ${k}, in degrees.`); no(c.hand === undefined || ['R', 'L', 'both'].includes(c.hand), where, 'hand is R, L or both.'); }
  /** What holds for every skill and attack. */
  function skill(s, where, shapes, kind) {
    only(s, kind, where); no(typeof s.id === 'string' && s.id, where, 'it needs an id.'); no(typeof s.name === 'string' && s.name, where, 'it needs a name.'); oneOf(s.shape, shapes, where, 'shape');
    const far = isObj(s) && Array.isArray(s.range) && s.range.length === 2 && s.range.every(num) && s.range[0] >= 0 && s.range[1] >= s.range[0]; no(far, where, 'range is two numbers in metres, from where to where, like [0, 3].');
    range(s.time, 0.1, 10, where, 'time'); no(num(s.wind) && s.wind > 0 && s.wind < s.time, where, `wind, the seconds before it lands, is ${s.wind}. It is more than 0 and less than time, which is ${s.time}.`); for (const [k, hi] of [['cost', 100], ['cool', 120], ['power', 80], ['dash', 6]]) range(s[k], 0, hi, where, k);
    oneOf(s.move, PATHS, where, 'move'); list(s.cuts).forEach(c => cut(c, where)); return far;
  }

  const goOn = (make, e, where) => { const was = standin; standin = true; const d = make(e, where); standin = was; return d; };
  function knight(e, where) {
    const src = likeOf(e, 'knights', where), weapon = e.weapon ?? src?.weapon; if (!oneOf(weapon, WEAPONS, where, 'weapon')) return goOn(knight, { ...e, like:undefined, weapon:src?.weapon ?? 'Sword and shield' }, where);
    const [cls, who] = WEAPONS[weapon], twin = ours ? null : src && src.cls === cls ? src : base.ids[who], C = CLASSES[cls]; no(standin || e.cls === undefined || e.cls === cls, where, `cls is ${JSON.stringify(e.cls)}, but the weapon picks the class, and a ${weapon} is ${cls}. Leave cls out.`);
    const el = e.el ?? src?.el; element(el, where); const d = { ...named(e, src, where), rune:e.rune ?? src?.rune ?? '', set:ours ? e.set : full(e.set ?? 'knights'), cls, weapon, el };
    const shield = e.shield ?? (weapon === 'Sword and shield' ? src?.shield ?? 0.4 : undefined); if (shield !== undefined) { d.shield = shield; range(shield, 0, 0.8, where, 'shield'); no(standin || weapon === 'Sword and shield', where, 'shield only goes with a Sword and shield.'); }
    const build = { ...(cls === 'middle' || src ? twin?.build : {}), ...e.build }; if (Object.keys(build).length) d.build = build; if (e.pace) d.pace = e.pace; if (isObj(e.build)) { only(e.build, 'build', `${where}, build`); for (const k in e.build) if (!['hold', 'burst'].includes(k)) range(e.build[k], k === 'speed' || k === 'life' || k === 'reach' ? 0.1 : 0, { life:900, speed:8, dodge:0.6, armour:0.7, glance:0.6, block:0.9, swing:4, power:5, weight:3 }[k] ?? 10, `${where}, build`, k); }

    // skills: the rules read them by place
    const fill = (key, plain) => list(e[key] ?? src?.[key] ?? plain).map(skillOf), all = PLAIN[cls]; d.ether = fill('ether', [NOTHING[0], all[0]]); d.element = fill('element', [NOTHING[1], ...all.slice(1)]);
    no(d.ether.map(s => s?.kind).join() === 'passive,active', where, 'ether is a list of two: a passive, then a skill. A passive is one without a shape.'); no(d.element.map(s => s?.kind).join() === 'passive,active,active,active', where, 'element is a list of four: a passive, then three skills. A passive is one without a shape.');
    const stats = { ...C, ...d.build }, more = d.element[0]?.reachPlus || 0, most = REACH[cls], ids = [...d.ether, ...d.element].map(s => s?.id); no(standin || stats.reach + more <= most, where, `it reaches ${Math.round((stats.reach + more) * 100) / 100} m with the blade alone. ${C.name}s reach ${most} m at most.`);
    for (const s of [...d.ether, ...d.element]) {
      if (!isObj(s)) { no(false, where, 'a skill is an object.'); continue; } const at = `${where}, skill "${s.id}"`; no(ids.filter(i => i === s.id).length === 1, at, 'this id is there twice.'); if (s.kind === 'passive') { only(s, 'passive', at); continue; }
      if (!skill(s, at, ['arc', 'line', 'ring', 'self', 'ally'], 'skill') || s.shape === 'self' || s.shape === 'ally') continue;
      no(s.range[1] <= (s.dash || standin ? DASH : most), at, `it reaches ${s.range[1]} m. ${C.name}s reach ${most} m at most${s.dash ? `, and ${DASH} m with a dash` : cls === 'light' ? `, or ${DASH} m if the skill has a dash` : ''}.`);
    }
    const acts = [...d.ether, ...d.element].filter(s => s?.kind === 'active').map(s => s.id), copied = src?.tech && src.tech.pattern.every(p => acts.includes(p)) ? src.tech : null;
    const T = d.tech = e.tech ?? copied ?? { name:'Three as one', says:'One after the other, without a breath.', pattern:acts.slice(1), rests:[0.1, 0.3], holds:[65, 42, 20] }; if (e.tech !== undefined && no(isObj(e.tech), where, 'tech is an object.')) {
      const at = `${where}, technique`; only(T, 'tech', at); no(typeof T.name === 'string' && T.name, at, 'it needs a name.'); if (T.rests === undefined || T.holds === undefined) d.tech = { rests:[0.1, 0.3], holds:[65, 42, 20], ...T };
      if (no(list(T.pattern).length === 3, at, 'pattern is a list of three skills.')) for (const p of T.pattern) no(acts.includes(p) || standin && !(e.ether && e.element), at, `it names the skill ${JSON.stringify(p)}, which this knight does not have. It has ${acts.join(', ')}.`);
      no(list(d.tech.rests).length === 2 && d.tech.rests.every(num), at, 'rests is two numbers, the seconds between its strikes.'); no(list(d.tech.holds).length === 3 && d.tech.holds.every(num), at, 'holds is three numbers from 0 to 100.');
    }

    const chain = e.chain ?? src?.kit.chain ?? { ...twin.kit.chain, name:'Plain string' }, style = { ...(src || twin)?.kit.style, ...e.style }, feel = { ...(src || twin)?.kit.feel, ...(src ? {} : { says:'' }), ...e.feel }; let beats = [];
    if (no(isObj(chain) && list(chain.beats).length > 1 && chain.beats.every(isObj), `${where}, chain`, 'it is { name, beats:[...] } with two beats or more.')) { beats = chain.beats.map(b => ({ ...b, cut:cutOf(b.cut) })); chain.beats.forEach((b, i) => { const at = `${where}, chain, beat ${i + 1}`; only(b, 'beat', at); cut(b.cut, at); }); }
    if (e.style) { only(e.style, 'style', `${where}, style`); no(list(style.answers).length === 3 && style.answers.every(n => num(n) && n >= 0 && n <= 1), `${where}, style`, 'answers is three chances from 0 to 1: to parry, to step back, to go under.'); }
    if (oneOf(style.home, GUARDS, `${where}, style`, 'home') && no(list(style.basics).length > 0, `${where}, style`, `basics is a list out of ${names(BASICS)}.`)) for (const b of style.basics) {
      if (!oneOf(b, BASICS, `${where}, style`, 'a basic')) continue; const g = BASICS[b].from, ends = Object.values(BASICS).some(o => o.to === g); if (g === style.home || !ends || style.basics.some(o => o !== b && BASICS[o]?.to === g)) continue;
      no(false, `${where}, style`, `the basic "${b}" starts in the guard "${g}", and nothing this knight does leads there, though a basic can. Make ${g} its home, take the basic out, or add one that ends there: ${Object.keys(BASICS).filter(o => o !== b && BASICS[o].to === g).join(', ')}.`);
    }
    if (e.feel) { only(e.feel, 'feel', `${where}, feel`); for (const k of ['cock', 'snap', 'stop', 'gap', 'late']) range(feel[k], 0, 3, `${where}, feel`, k); }
    const aura = { nature:'ki', mastery:0.6, ...src?.kit.aura, ...e.aura, essence:el }; oneOf(aura.nature, NATURES, `${where}, aura`, 'nature'); range(aura.mastery, 0, 1, `${where}, aura`, 'mastery');
    const kit = { chain:{ ...chain, beats }, style, feel, aura }, F = e.far === undefined ? src?.kit.far : e.far; if (F) { const at = `${where}, far`; if (ours || F === src?.kit.far) kit.far = F; else if (no(isObj(F), at, `it is { like, name }. like is one of ${names(FAR)}.`) && oneOf(F.like, FAR, at, 'like')) { const { like, ...rest } = F; kit.far = { ...FAR[like], el, ...rest, id:like }; } }

    // the body: how tall and how heavy, and what it looks like
    const b = e.body ?? {}; no(isObj(b), where, 'body is an object.'); if (!ours) only(b, 'body', `${where}, body`); const B = b.like === undefined ? null : base?.ids[b.like]; no(b.like === undefined || B?.cls, `${where}, body`, `like is ${JSON.stringify(b.like)}. Choose from ${Object.values(base?.ids || {}).filter(o => o.cls).map(o => o.id).join(', ')}.`);
    const own = b.sex || b.mass || b.held, weigh = Object.fromEntries(words('sex mass armour both held').map(k => [k, b[k] ?? twin?.kit.weigh[k]]).filter(([, v]) => v !== undefined)), tall = b.tall ?? (src || twin)?.kit.tall; range(tall, 1.2, 2.6, `${where}, body`, 'tall'); range(weigh.mass, 30, 250, `${where}, body`, 'mass'); range(weigh.armour, 0, 90, `${where}, body`, 'armour');
    no(!own || ['m', 'f'].includes(weigh.sex), `${where}, body`, 'sex is m or f, for the table of weights.'); no(list(weigh.held).length === 2 && weigh.held.every(h => h === null || isObj(h) && num(h.mass) && num(h.length) && num(h.at)) && weigh.held[0], `${where}, body`, 'held is the right hand and the left: { mass, length, at }, or null for an empty left hand.');
    Object.assign(kit, { weigh, tall, figure:{ like:B?.id ?? src?.kit.figure.like ?? (ours ? e.id : null), ...src?.kit.figure, ...(B ? { like:B.id } : {}), ...figureOf(b, `${where}, body`) } }); if (!wrong.length) kit.person = personOf(d.id, weigh, cls, tall); P.bodies[d.id] = { tall }; d.kit = kit; return d;
  }

  function monster(e, where) {
    const src = likeOf(e, 'monsters', where), K = src?.kit, d = named(e, src, where), left = [], take = k => { const v = e[k] ?? src?.[k]; if (v === undefined) left.push(k); return v; };
    const b = e.body ?? {}; no(isObj(b), where, 'body is an object.'); only(b, 'form', `${where}, body`); const B = b.like === undefined ? K && { bodies:K.body, figure:K.figure } : base?.ids[b.like]?.kit.beast && { bodies:base.ids[b.like].kit.body, figure:base.ids[b.like].kit.figure }; no(b.like === undefined || B, `${where}, body`, `like is ${JSON.stringify(b.like)}. Choose from ${Object.values(base?.ids || {}).filter(o => !o.cls).map(o => o.id).join(', ')}.`);
    if (!src && !ours) for (const k of ['beast', 'aura', 'clash']) if (!e[k]) left.push(k); if (!B && !ours && !['tall', 'vary', 'foot', 'arm', 'limbs'].every(k => b[k])) left.push('body');
    Object.assign(d, { roam:e.roam ?? src?.roam ?? 'drift', rank:e.rank ?? src?.rank ?? 'D', set:e.set ?? src?.set ?? 'shallow', els:take('els'), core:take('core'), life:take('life'), speed:take('speed'), hold:take('hold'), r:e.r ?? (src ? src.r * (b.tall && K ? b.tall / K.body.tall : 1) : take('r')), dodge:e.dodge ?? src?.dodge ?? 0.05, armour:e.armour ?? src?.armour ?? 0.1 });
    for (const k of ['fly', 'high', 'boss']) { const v = e[k] ?? src?.[k]; if (v) d[k] = v; } const attacks = take('attacks');
    if (left.length) { no(false, where, `it says nothing about ${left.join(', ')}. Write that down, or say like:"loom" to take what is left out from one of ours: ${Object.values(base?.ids || {}).filter(o => !o.cls).map(o => o.id).join(', ')}.`); return goOn(monster, { ...e, like:'loom' }, where); }
    if (no(list(d.els).length === 2, where, 'els is a list of two elements.')) d.els.forEach(el => element(el, where, 'one of els')); oneOf(d.core, CORES, where, 'core'); oneOf(d.roam, ROAMS, where, 'roam'); oneOf(d.rank, RANKS, where, 'rank'); oneOf(d.set, LIVES, where, 'set');
    range(d.life, 1, 9000, where, 'life'); range(d.speed, 0.1, 8, where, 'speed'); range(d.r, 0.2, 3, where, 'r'); range(d.dodge, 0, 0.6, where, 'dodge'); range(d.armour, 0, 0.8, where, 'armour'); range(d.fly, 0, 5, where, 'fly'); no(list(d.hold).length === 2 && d.hold.every(num) && d.hold[0] < d.hold[1], where, 'hold is two numbers in metres: how near it lets anybody come, and how far away it still strikes.');
    const strike = (s, at) => { if (!no(isObj(s), at, 'an attack is an object.')) return; skill(s, at, ['arc', 'line', 'ring', 'rain', 'breath'], 'attack'); no([0, 1, 2].includes(s.el), at, `el is ${JSON.stringify(s.el)}. It is 0 for its first element, 1 for the second, 2 for both at once.`); range(s.range?.[1], 0, 10, at, 'its reach'); if (s.shape === 'rain') no(Number.isInteger(s.drops) && s.drops > 0 && s.drops < 13, at, 'rain needs drops, from 1 to 12.'); if (s.shape === 'breath') no(num(s.dur) && s.dur > 0, at, 'breath needs dur, the seconds it lasts.'); };
    d.attacks = list(attacks).map(s => isObj(s) ? active(s) : s); const many = d.boss ? 4 : 3; no(d.attacks.length === many, where, d.boss ? 'a boss has four attacks, in this order: close, far, all round, and one that falls from above.' : 'attacks is a list of three. The third is the strongest and has both elements.'); d.attacks.forEach(s => strike(s, `${where}, attack "${s?.id}"`));

    // the body plan. A borrowed one grows with its height, limbs and all
    const at = `${where}, body`, plan = B?.bodies, grow = plan && b.tall ? b.tall / plan.tall : 1, body = { ...plan, ...(grow !== 1 ? { foot:plan.foot * grow, arm:plan.arm * grow } : {}) }; for (const k of ['tall', 'vary', 'foot', 'arm', 'far', 'limbs']) if (b[k] !== undefined) body[k] = b[k]; body.far ??= 0; range(body.tall, 0.4, 6, at, 'tall'); range(body.foot, 0.1, 4, at, 'foot'); range(body.arm, 0.1, 5, at, 'arm'); no(list(body.vary).length === 2 && body.vary[0] > 0 && body.vary[1] >= body.vary[0], at, 'vary is the smallest and the largest size it is born with, like [0.8, 1.5].');
    if (no(list(body.limbs).length > 0 && body.limbs.every(l => isObj(l) && typeof l.id === 'string' && num(l.at)), at, 'limbs is a list of { id, at, kind }, at in degrees round the body.')) for (const l of body.limbs) { oneOf(l.kind, LIMBS, at, `the kind of "${l.id}"`); if (b.limbs && !b.make && plan && !standin) no(plan.limbs.some(o => o.id === l.id), at, `the borrowed body has no limb "${l.id}". It has ${plan.limbs.map(o => o.id).join(', ')}.`); }
    const figure = { ...B?.figure, ...figureOf(b, at), like:B?.figure.like ?? (ours ? e.id : null), scale:(B?.figure.scale ?? 1) * grow }; if (B && b.like !== undefined && !b.make) delete figure.make; if (B?.figure.make && !b.make && b.like === undefined) figure.make = B.figure.make; no(ours || figure.like || figure.make, at, 'it needs a figure: like:"loom" to borrow one, or make, a function of its own.');

    // how it fights when it has a size and limbs
    const beast = { cull:0.5, skills:[], ...K?.beast, ...e.beast }, bt = `${where}, beast`; if (e.beast) only(e.beast, 'beast', bt); beast.skills = list(beast.skills).map(s => isObj(s) ? active(s) : s); if (e.beast?.skills) { no(beast.skills.length === 2, bt, 'skills is a list of two more attacks.'); beast.skills.forEach(s => strike(s, `${bt}, skill "${s?.id}"`)); } else no(beast.skills.length === 2, bt, 'skills is a list of two more attacks.');
    oneOf(beast.tempo, METRICS.tempos, bt, 'tempo'); range(beast.cull, 0, 1, bt, 'cull'); const kinds = list(body.limbs).map(l => l.kind), able = m => !METRICS.moves[m].with || METRICS.moves[m].with.some(k => kinds.includes(k)), known = [...d.attacks, ...beast.skills].map(s => s?.id), twice = known.filter((id, i) => id !== undefined && known.indexOf(id) !== i), fit = m => has(METRICS.moves, m) && able(m);
    no(standin || !twice.length, bt, `${twice.join(', ')} is there twice. Its ${many} attacks and its two skills${e.beast?.skills ? '' : ' (taken over, if it does not say)'} each need an id of their own.`);
    const inherits = !e.beast?.basics; if (inherits && !ours) beast.basics = list(beast.basics).filter(fit); no(list(beast.basics).length > 0, bt, `basics is a list out of ${names(METRICS.moves)}${inherits ? ', and none of those it would take over goes with its limbs' : ''}.`);
    for (const m of list(beast.basics)) if (oneOf(m, METRICS.moves, bt, 'a basic')) no(able(m), bt, `the basic "${m}" needs a ${(METRICS.moves[m].with || []).join(' or a ')}, and this body has ${[...new Set(kinds)].join(', ')}.`);
    if (!e.beast?.frenzy && !ours) { beast.frenzy = list(beast.frenzy).filter(m => fit(m) || known.includes(m)); if (!beast.frenzy.length) beast.frenzy = [...beast.basics]; } no(list(beast.frenzy).length > 0, bt, 'frenzy is what it does in turn when it is overloaded: a list of its basics and attacks.'); for (const m of list(beast.frenzy)) no(fit(m) || known.includes(m), bt, `frenzy names ${JSON.stringify(m)}. Choose from ${[...Object.keys(METRICS.moves).filter(able), ...known].join(', ')}.`);
    if (beast.end && e.beast?.end) { beast.end = active({ cool:60, first:16, wind:2.6, time:3.6, ...beast.end, id:'end', power:0, execute:true, force:3 }); strike(beast.end, `${bt}, end`); }
    const aura = { ...K?.aura, ...e.aura }; if (oneOf(aura.form, FORMS, `${where}, aura`, 'form')) for (const k of ['wisps', 'height', 'width', 'speed', 'sway', 'jagged']) no(num(aura[k]), `${where}, aura`, `it needs ${k}, a number.`);
    const clash = e.clash ?? K?.clash; no(list(clash).length === 4 && clash.slice(0, 3).every(n => num(n) && n > 0) && ['arc', 'line'].includes(clash[3]), where, 'clash is [force, seconds, weight, "arc" or "line"]: how its blow meets a blade.');
    let trio = e.trio === undefined ? K?.trio : e.trio; const tt = `${where}, trio`; if (e.trio && no(isObj(trio) && list(trio.blows).length === 3, tt, 'it is { name, ill, blows } with three blows, each [move, degrees].')) { const I = GROUPS.ills, ills = Object.values(I.of).concat('rot'); oneOf(trio.ill, ills, tt, 'ill'); for (const [m, deg, ill] of trio.blows) { if (m !== 'strings' && oneOf(m, METRICS.moves, tt, 'a blow')) no(able(m) && METRICS.moves[m].with, tt, `the blow "${m}" needs a ${(METRICS.moves[m].with || ['limb']).join(' or a ')}, and this body has ${[...new Set(kinds)].join(', ')}.`); no(num(deg), tt, 'a blow is [move, degrees round the body].'); if (ill) oneOf(ill, ills, tt, 'ill'); } }
    else if (trio && !ours && !trio.blows.every(([m]) => m === 'strings' || able(m))) trio = null;
    d.kit = { beast, aura, clash, trio:d.boss ? null : trio || null, ills:e.ills ?? K?.ills ?? null, weaves:e.weaves ?? K?.weaves ?? false, latches:e.latches ?? K?.latches ?? false, body, figure }; Object.assign(P, { bodies:{ ...P.bodies, [d.id]:body }, beasts:{ ...P.beasts, [d.id]:beast }, auras:{ ...P.auras, [d.id]:aura } }); return d;
  }
  for (const kind of ['knights', 'monsters']) for (const id in E[kind]) fighter(kind, id);

  // ── rooms ──
  const S = P.shelf, colour = c => /^#[0-9a-f]{6}$/i.test(c);
  /** Blocks from a function of theirs, asked for once to see that it works. thing: they are of an object, whose blocks each have a shape and may have a paint. */
  const tries = (f, args, where, thing) => { try { const L = f(mkRng(1), ...args); if (!no(Array.isArray(L) && L.length > 0 && L.every(isObj), where, 'build gives back a list of blocks: { x, y, z, w, h, d, tint }.')) return;
    const gone = words('x y z w h d tint').filter(k => L.some(q => !num(q[k]))), odd = (k, can) => { const L2 = [...new Set(L.map(q => q[k]).filter(v => !can.includes(v)))]; no(!L2.length, where, `a block of build has the ${k} ${L2.map(v => JSON.stringify(v)).join(', ')}. Choose from ${can.filter(Boolean).join(', ')}${can.includes(undefined) ? ', or leave it out' : ''}.`); };
    no(!gone.length, where, `every block of build needs x, y, z, w, h, d and tint as numbers. Some have no ${gone.join(', ')}.`); if (thing) { odd('shape', ['box', 'column']); odd('paint', [undefined, ...words('pale dark metal cloth ember mark')]); } } catch (err) { no(false, where, `build does not work: ${err.message}`); } };
  function material(m, table, shelf, id, where, args) {
    if (typeof m === 'string') { if (has(table, m)) return m; no(false, where, `it is ${JSON.stringify(m)}. Choose from ${names(table)}, or write a material: { like, color, build }.`); return Object.keys(table)[0]; }
    if (!no(isObj(m), where, `it is the name of one of ours (${names(table)}), or a material: { like, color, build }.`)) return Object.keys(table)[0]; only(m, 'material', where); const { like, ...rest } = m; if (like !== undefined) oneOf(like, table, where, 'like'); const all = { rough:0.9, ...table[like], ...rest };
    no(all.shape === undefined || ['box', 'column', 'shard', 'pebble'].includes(all.shape), where, `shape is ${JSON.stringify(all.shape)}. Choose from box, column, shard, pebble.`); no(Number.isInteger(all.color) && all.color >= 0 && all.color <= 0xffffff, where, 'color is a number like 0x7ab8a0.'); all.back ??= 0x201d1c; if (!all.build) all.flat = true; else tries(all.build, args, where); if (m.build) delete all.flat; shelf[full(id)] = { label:id, ...all }; return full(id);
  }
  for (const [id, e] of Object.entries(E.looks)) { const where = `Look "${id}"`, light = e.light ?? 'torch'; no(has(LIGHTS, light) || colour(light), where, `light is ${JSON.stringify(light)}. Choose from ${names(LIGHTS)}, or give a colour like "#ffcc88".`); range(e.bright, 0.2, 2, where, 'bright');
    P.looks[full(id)] = { walls:material(e.walls ?? 'brick', WALLS, S.walls, id, `${where}, walls`, [4, 3]), ground:material(e.ground ?? 'flag', GROUNDS, S.grounds, id, `${where}, ground`, [6]), light, ...(e.bright ? { bright:e.bright } : {}) }; }
  const V = METRICS.roofs.vaults, two = v => list(v).length === 2 && v.every(num) && v[0] <= v[1];
  for (const [id, e] of Object.entries(E.roofs)) { const where = `Roof "${id}"`, { id:_, name, says, like:asked, climb, ...wish } = e, like = oneOf(asked, V, where, 'like') ? asked : 'tent'; for (const k of ['pitch', 'lean', 'twist', 'tiers']) no(wish[k] === undefined || two(wish[k]), where, `${k} is the least and the most, like [20, 40].`); range(wish.open, 0, 1, where, 'open'); range(wish.tall, 0.7, 2.5, where, 'tall'); no(wish.hole === undefined || ['top', 'side'].includes(wish.hole), where, 'hole is top or side.');
    if (climb !== undefined && no(typeof climb === 'function' && !['fold', 'steps'].includes(like), where, 'climb is a function from 0 at the wall to 1 at the top, for any roof but fold and steps.')) { let was = 0, ok = true; try { for (let q = 0; q <= 1.0001; q += 0.05) { const v = climb(Math.min(1, q), 1); ok &&= num(v) && v >= was - 1e-9 && v <= 1 + 1e-9; was = v; } ok &&= Math.abs(climb(0, 1)) < 1e-6 && Math.abs(climb(1, 1) - 1) < 1e-6; } catch { ok = false; } no(ok, where, 'climb goes from 0 to 1 and never down.'); }
    S.roofs[full(id)] = { like, climb, fits:V[like].fits }; P.roofs[full(id)] = { ...wish, vault:[like], of:full(id), says:says ?? V[like].says }; }
  const O = METRICS.objects.kinds, SPOTS = { corner:'wide', wall:'wide', roof:'long', floor:'lies' };
  for (const [id, e] of Object.entries(E.objects)) { const where = `Object "${id}"`; if (!oneOf(e.like, O, where, 'like')) { S.objects[full(id)] = O.urn; continue; } const { id:_, name, ...rest } = e, K = { ...O[e.like], ...rest, says:e.says ?? name ?? O[e.like].says }; for (const on of list(K.on)) if (no(O[e.like].on.includes(on), where, `on is ${JSON.stringify(on)}. A ${e.like} may be on ${O[e.like].on.join(', ')}.`)) no(two(K[SPOTS[on]]) && K[SPOTS[on]][0] > 0.1, where, `${SPOTS[on]} is the least and the most in metres, like [0.3, 0.6].`); no(list(K.on).length > 0, where, 'on is a list of places.');
    if (K.build !== undefined && no(typeof K.build === 'function', where, 'build is a function (rng, object, sides) that gives back blocks.')) for (const on of list(K.on)) if (two(K[SPOTS[on]])) tries(K.build, [{ kind:e.like, on, size:K[SPOTS[on]][0], x:0, y:0, z:0, turn:0 }, 5], where, true); S.objects[full(id)] = K; }
  const TR = METRICS.traps.kinds; for (const [id, e] of Object.entries(E.traps)) { const where = `Trap "${id}"`, { id:_, name, like:asked, ...rest } = e, like = oneOf(asked, TR, where, 'like') ? asked : 'blade'; for (const [k, lo, hi] of [['warn', 0.6, 5], ['lasts', 0.2, 12], ['every', 2, 60], ['force', 0, 25]]) range(rest[k], lo, hi, where, k); S.traps[full(id)] = { ...TR[like], ...rest, like, says:e.says ?? name ?? TR[like].says }; }

  const defs = { ...(base?.ids || {}), ...P.ids }, own = { ids:P.ids, looks:P.looks, roofs:P.roofs, shelf:S }; P.floors = ours ? OWN.floors : Object.values(E.floors).map(e => {
    const src = e.like === undefined ? null : OWN.floors.find(f => f.id === e.like); no(e.like === undefined || src, `Floor "${e.id}"`, `like is ${JSON.stringify(e.like)}. Choose from ${OWN.floors.map(f => f.id).join(', ')}.`); const { like, ...rest } = e;
    const F = floorWith({ sides:[4, 5, 6], looks:{ walls:'brick', ground:'flag', light:'torch' }, ...src, says:'', ...rest, id:full(e.id) }, own, full); F[FROM] = P; return stock(F, S); });
  if (P.floors.length && !ours) try { checkPlan(P.floors, { ids:defs, shelf:S, looks:P.looks, roofs:P.roofs }); } catch (err) { wrong.push(...err.message.split('\n')); }
  wrong.splice(0, Infinity, ...new Set(wrong)); if (wrong.length) throw new Error(`The pack "${titled}" has ${wrong.length === 1 ? 'a mistake' : wrong.length + ' mistakes'}.\n${wrong.join('\n')}`);
  return Object.assign(P, { knights:Object.values(P.ids).filter(d => d.cls), monsters:Object.values(P.ids).filter(d => !d.cls) });
}

/** The entry of a floor with every name made whole: what a pack has of its own goes before ours, and roofs and looks with a name are written out. */
function floorWith(F, own, full) {
  const out = { ...F }, find = (o, n) => typeof n !== 'string' ? n : has(o, full(n)) ? full(n) : has(o, n) ? n : n, look = n => own.looks[find(own.looks, n)], part = L => { const q = { ...L }; for (const k of ['walls', 'ground']) if (typeof q[k] === 'string' && look(q[k])) q[k] = look(q[k])[k]; if (typeof q.light === 'string' && look(q.light)) q.light = look(q.light).light; return q; };
  if (typeof F.looks === 'string') out.looks = look(F.looks) ?? F.looks; else if (isObj(F.looks)) { out.looks = part(F.looks); if (Array.isArray(F.looks.or)) out.looks.or = F.looks.or.map(o => isObj(o) ? part(o) : o); }
  if (typeof F.roof === 'string') out.roof = own.roofs[find(own.roofs, F.roof)] ?? (has(METRICS.roofs.vaults, F.roof) ? { vault:[F.roof] } : F.roof); if (Array.isArray(F.objects)) out.objects = F.objects.map(n => find(own.shelf.objects, n)); if (Array.isArray(F.traps)) out.traps = F.traps.map(n => find(own.shelf.traps, n));
  if (Array.isArray(F.lives)) out.lives = F.lives.map(p => Array.isArray(p) ? p.map(n => find(own.ids, n)) : find(own.ids, p)); return out;
}

// ── handing them in ──
let CORE = null; CORE = definePack(OWN);                                  // null while it is made: there is nobody to be like yet
export { CORE };
const casts = new WeakMap();
function made(packs) {
  for (const p of packs) if (!p || !p.ids || !p.shelf) throw new Error('packs is a list of what definePack gave back.');
  for (const [i, p] of packs.entries()) { const o = packs.findIndex(q => q.id === p.id); if (o !== i) throw new Error(`Two packs are called "${p.id}" (${packs[o].name} ${packs[o].version} and ${p.name} ${p.version}). Give one of them another id.`); }
  const all = [CORE, ...packs], put = k => Object.assign({}, ...all.map(p => p[k])), more = k => Object.assign({}, ...packs.map(p => p[k])), extra = { bodies:more('bodies'), beasts:more('beasts'), auras:more('auras') };
  return { packs:[...packs], ids:put('ids'), looks:put('looks'), roofs:put('roofs'), shelf:shelfFrom(packs.map(p => p.shelf)),
    /** The metrics of a fight, with the bodies of these packs among ours. */
    measure:M => !M || !packs.length ? M : { ...M, ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, { ...M[k], ...v }])) } };
}
const ALONE = made([]);
/** Everyone and everything that these packs and ours bring. The same list gives the same cast. */
export function castOf(packs = []) {
  if (!Array.isArray(packs)) throw new Error('packs is a list: packs:[mine].'); if (!packs.length) return ALONE; const old = casts.get(packs); if (old && old.packs.length === packs.length && old.packs.every((p, i) => p === packs[i])) return old; const cast = made(packs); casts.set(packs, cast); return cast;
}
/** The packs a plan needs: those handed in, and those its floors came out of. */
export const packsIn = (plan, packs = []) => [...new Set([...packs, ...plan.map(F => F?.[FROM]).filter(Boolean)])];
export function planWith(plan, packs = []) {
  if (!Array.isArray(plan)) return checkPlan(plan); const all = packsIn(plan, packs); if (!all.length) return checkPlan(plan); const cast = castOf(all);
  return checkPlan(plan.map(F => !isObj(F) || F[FROM] ? F : stock(floorWith(F, cast, n => n), cast.shelf)), cast);
}
