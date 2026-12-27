/* The metrics: every number that says how big, how fast, how far and how fierce. Plain data, no rules.
 * measure.js turns them into heights, slices and room sizes. beasts.js lets monsters act on them.
 *   battle({ knights, monsters, seed, metrics:METRICS })     a fight that uses them
 *   battle({ knights, monsters, seed })                      the plain fight, exactly as it was before them
 * To try other numbers, pass a changed copy: { ...METRICS, frenzy:{ ...METRICS.frenzy, lasts:8 } }.
 * Metres, seconds, degrees. Angles go round the body: 0 ahead, 90 to its right, 180 behind.
 */
const both = (id, at, kind, o) => [{ id:id + 'R', at, kind, ...o }, { id:id + 'L', at:-at, kind, ...o }];

/** Body plans. tall: metres at size 1. vary: the smallest and the largest it is born. foot: how far out it stands. arm: how far a limb strikes past that.
 *  limbs: where each one is, round the body. far: how far it can throw something, if it can. */
const bodies = {
  thorin:{ tall:2.14 }, ragnar:{ tall:2.2 }, sigrid:{ tall:1.94 }, freya:{ tall:1.86 }, kara:{ tall:1.72 }, eira:{ tall:1.64 },
  loom:   { tall:2.15, vary:[0.55, 1.9], foot:1.15, arm:0.95, far:6, limbs:[...both('leg1', 32, 'leg'), ...both('leg2', 67, 'leg'), ...both('leg3', 103, 'leg'), ...both('leg4', 138, 'leg')] },
  cairn:  { tall:2.25, vary:[0.85, 1.6], foot:1.05, arm:1.25, far:0, limbs:[...both('fore', 36, 'stump'), ...both('hind', 144, 'stump'), { id:'head', at:0, kind:'jaw' }] },
  squall: { tall:1.3,  vary:[0.7, 1.4],  foot:0.7,  arm:1.6,  far:7, limbs:[...both('wing', 62, 'wing'), { id:'tail', at:180, kind:'tail' }, { id:'beak', at:0, kind:'jaw' }] },
  silt:   { tall:1.3,  vary:[0.75, 1.5], foot:0.9,  arm:1.45, far:6, limbs:[{ id:'jaw', at:0, kind:'jaw' }, ...both('fore', 58, 'claw'), ...both('hind', 122, 'leg'), { id:'tail', at:180, kind:'tail' }] },
  coil:   { tall:2.3,  vary:[0.8, 1.6],  foot:0.9,  arm:1.9,  far:7, limbs:[{ id:'jaw', at:0, kind:'jaw' }, ...both('flank', 75, 'tail'), { id:'tail', at:180, kind:'tail' }] },
  watcher:{ tall:1.5,  vary:[0.8, 1.5],  foot:0.8,  arm:1.8,  far:8, limbs:[0, 51, 103, 154, -154, -103, -51].map((at, i) => ({ id:'root' + (i + 1), at, kind:'root' })) },
  leech:  { tall:1.9,  vary:[0.7, 1.5],  foot:0.85, arm:1.65, far:5, limbs:[...both('arm', 42, 'claw'), ...both('hind', 140, 'leg')] },
  ashmaw: { tall:3.7,  vary:[1.6, 1.6],  foot:1.6,  arm:3.1,  far:10, limbs:[{ id:'jaw', at:0, kind:'jaw' }, ...both('fore', 40, 'claw'), ...both('wing', 88, 'wing'), ...both('hind', 143, 'leg'), { id:'tail', at:180, kind:'tail' }] }
};

/** What size does. Each is a power of the size: at size 2 and power 0.5, it is multiplied by 1.41. A boss keeps its own life. */
const growth = { round:0.7, reach:0.7, life:1.15, power:0.45, speed:-0.2, strike:-0.3, dodge:-1, aura:1 };
const sizes = [['small', 0.8], ['common', 1.2], ['great', 1.6], ['giant', 99]];     // a name, up to this size

/** How a kind of monster moves and hits, as multiples of its own numbers. walk, strike (how fast an attack plays), power, rest (between attacks), rush (how far and how often).
 *  gears: its walk while it circles, closes from far, and is spent. */
const tempos = {
  swarm:   { says:'Fast, and lands weak blows.',             walk:1.3,  strike:1.3,  power:0.66, rest:0.6,  rush:1.2, gears:[1, 1.3, 0.6] },
  hunter:  { says:'Fast, and lands strong ones.',            walk:1.35, strike:1.1,  power:0.95, rest:1.05, rush:1.4, gears:[0.7, 1.4, 0.4] },
  lurker:  { says:'Creeps, then is on you.',                 walk:0.85, strike:1.05, power:0.9,  rest:0.95, rush:1.8, gears:[0.5, 1.2, 0.5] },
  titan:   { says:'Slow feet, slow blows, and each counts.', walk:0.95, strike:0.85, power:1.15, rest:1.15, rush:1.1, gears:[0.8, 1.2, 0.5] },
  reaper:  { says:'Patient. One of its blows ends a life.',  walk:0.9,  strike:0.95, power:0.85, rest:1.1,  rush:1,   gears:[0.8, 1, 0.4] },
  sovereign:{ says:'As fast as it wants to be.',             walk:1.15, strike:1,    power:0.95, rest:0.95, rush:1.3, gears:[0.7, 1.35, 0.35] }
};
const ranks = { D:1, C:1.04, B:1.08, A:1.12, S:1.16, Boss:1.1 };                    // the stronger the rank, the faster on its feet
/** Knights keep their own speed. sprint: from more than 6 m away. circle: sideways, in range. falter: under a quarter of their life. */
const strides = { heavy:{ sprint:1.3, circle:0.8, falter:0.92 }, middle:{ sprint:1.25, circle:1, falter:0.88 }, light:{ sprint:1.15, circle:1.2, falter:0.85 } };

/** Plain attacks, made with a limb and without an element. band: close, mid or far. with: the limbs that can do it. roll: the slope of the arc.
 *  side: sweeps with every limb of that side. force: how hard the room feels it, 0 to 3. */
const moves = {
  rake:   { name:'Rake',        band:'close', with:['claw', 'leg'],          roll:28,  power:10, wind:0.36, time:0.9,  force:1, mark:'claw' },
  hook:   { name:'Rising hook', band:'close', with:['claw', 'leg', 'tail'],  roll:-52, power:11, wind:0.42, time:1,    force:1, mark:'claw' },
  bite:   { name:'Bite',        band:'close', with:['jaw'],                  roll:80,  power:13, wind:0.4,  time:1,    force:1 },
  stomp:  { name:'Stomp',       band:'close', with:['stump', 'leg', 'claw'], roll:86,  power:13, wind:0.52, time:1.2,  force:3, mark:'dent' },
  sweep:  { name:'Leg sweep',   band:'close', with:['leg', 'stump', 'root'], roll:6,   power:9,  wind:0.46, time:1.1,  force:1, side:true, low:true, mark:'gouge' },
  lash:   { name:'Back lash',   band:'close', with:['tail', 'root'],         roll:14,  power:11, wind:0.42, time:1.05, force:2, mark:'gouge' },
  buffet: { name:'Wing cut',    band:'close', with:['wing'],                 roll:20,  power:9,  wind:0.34, time:0.85, force:1, mark:'claw' },
  spear:  { name:'Leg spear',   band:'mid',   with:['leg', 'root', 'claw'],  roll:0,   power:11, wind:0.46, time:1.1,  force:1, mark:'dent' },
  pounce: { name:'Pounce',      band:'mid',   with:['claw', 'jaw', 'stump'], roll:60,  power:12, wind:0.55, time:1.25, force:2, dash:2.4, mark:'gouge' },
  dart:   { name:'Dart',        band:'mid',   with:['wing', 'jaw', 'tail'],  roll:24,  power:10, wind:0.4,  time:1,    force:1, dash:1.8 },
  spit:   { name:'Spit',        band:'far',   with:['jaw', 'root', 'leg', 'wing', 'claw'], roll:0, power:8, wind:0.5, time:1.15, force:0 },
  shed:   { name:'Shed',        band:'far',   shape:'rain', drops:2,         roll:0,   power:8,  wind:0.5,  time:1.2,  force:1 }
};

const S = (id, name, shape, range, o) => ({ id, name, kind:'active', shape, range, cost:0, cool:9, move:'cleave', wind:0.6, time:1.5, force:2, ...o });
const EX = (name, shape, range, o) => ({ id:'end', name, kind:'active', shape, range, cost:0, cool:60, first:16, move:'cleave', wind:2.6, time:3.6, power:0, force:3, execute:true, ...o });
/** Who does what. basics: its moves. skills: two more element attacks, beside the three it had. frenzy: what it does, in order, when it is overloaded.
 *  cull: how much it cares for the weakest, 0 to 1. end: a blow that kills. from: only at this size and above. */
const beasts = {
  loom:   { tempo:'lurker', cull:0.6, basics:['rake', 'sweep', 'spear', 'spit'], frenzy:['spear', 'spear', 'sweep', 'rake', 'sweep'],
    skills:[S('trip', 'Trip line', 'line', [0, 5], { el:1, power:14, wind:0.45, says:'A root pulled tight at ankle height.' }), S('needles', 'Needle fall', 'rain', [0, 6], { el:0, power:12, drops:5, wind:0.7, says:'It cuts loose what it hung from the ceiling.' })],
    end:EX('Last knot', 'line', [0, 4], { from:1.5, el:0, says:'Eight threads, one neck. Only the great ones can.' }) },
  cairn:  { tempo:'titan', cull:0.2, basics:['stomp', 'bite', 'pounce'], frenzy:['stomp', 'stomp', 'pounce', 'stomp', 'cavein'],
    skills:[S('roll', 'Rolling slab', 'line', [0, 5.5], { el:0, power:20, dash:4, wind:0.8, time:1.8, says:'It tucks in its head and comes.' }), S('slag', 'Slag spit', 'line', [0, 6], { el:1, power:17, says:'What the kiln could not keep down.' })],
    end:EX('Burial', 'ring', [0, 3.8], { el:0, cool:55, says:'It rises as high as it goes, and lies down.' }) },
  squall: { tempo:'swarm', cull:0.7, basics:['buffet', 'dart', 'spit', 'shed'], frenzy:['dart', 'buffet', 'dart', 'shed', 'shed'],
    skills:[S('dive', 'Glass dive', 'line', [0, 6], { el:0, power:14, dash:3, wind:0.5, says:'All of it, point first.' }), S('net', 'Static net', 'rain', [0, 7], { el:1, power:11, drops:6, wind:0.7, says:'Sparks fall in a ring, and the ring closes.' })] },
  silt:   { tempo:'hunter', cull:1, basics:['bite', 'rake', 'lash', 'pounce'], frenzy:['bite', 'rake', 'bite', 'lash', 'pounce'],
    skills:[S('rip', 'Riptide', 'arc', [0, 3.2], { el:0, power:18, says:'The floor runs, and takes your feet.' }), S('rime', 'Frost breath', 'line', [0, 5.5], { el:1, power:17, says:'The river breathing out in winter.' })] },
  coil:   { tempo:'hunter', cull:0.9, basics:['bite', 'lash', 'hook', 'dart', 'spit'], frenzy:['lash', 'hook', 'bite', 'lash', 'storm'],
    skills:[S('cinders', 'Ring of cinders', 'ring', [0, 3.4], { el:0, power:19, wind:0.7, says:'It bites its own tail, and turns.' }), S('updraft', 'Updraft', 'line', [0, 6], { el:1, power:16, says:'Hot air, thrown like a wall.' })] },
  watcher:{ tempo:'reaper', cull:1, basics:['lash', 'spear', 'spit', 'shed'], frenzy:['shed', 'spit', 'shed', 'spit', 'lid'],
    skills:[S('cross', 'Cross gaze', 'arc', [0, 6.5], { el:1, power:15, wind:0.7, says:'It looks from left to right, once.' }), S('bloom', 'Dark bloom', 'rain', [0, 8], { el:0, power:13, drops:6, wind:0.8, says:'Where it looked, the dark opens.' })],
    end:EX('Last look', 'line', [0, 9], { el:0, first:18, says:'The lids open all the way.' }) },
  leech:  { tempo:'swarm', cull:1, basics:['rake', 'hook', 'pounce', 'spit'], frenzy:['rake', 'hook', 'rake', 'hook', 'latch'],
    skills:[S('bones', 'Bone throw', 'line', [0, 6], { el:0, power:14, says:'It has more than it needs.' }), S('burrow', 'Hands below', 'rain', [0, 5], { el:1, power:12, drops:4, says:'Something takes hold from under the floor.' })] },
  ashmaw: { tempo:'sovereign', cull:0.6, basics:['rake', 'stomp', 'bite', 'lash', 'buffet', 'pounce'], frenzy:['rake', 'rake', 'lash', 'stomp', 'bite', 'breath'],
    skills:[S('gust', 'Wing storm', 'arc', [0, 6], { el:1, power:15, wind:0.8, time:1.7, says:'The wings it no longer flies with still move the air.' }), S('step', 'Magma step', 'ring', [0, 4.4], { el:0, power:17, wind:0.75, time:1.7, says:'Where it puts its weight, the floor melts.' })],
    end:EX('Kingsfall', 'arc', [0, 5.6], { el:1, wind:3, time:4.2, cool:70, first:24, says:'It stands up. There is nothing above it but ceiling.' }) }
};
/** The last dial to turn: how hard all of them hit, by set. Change it when the win rates in tools/simulate.js drift out of 30 to 90%. */
const balance = { shallow:1.35, deep:1.25, grave:1.28, boss:1.66 };
const rhythm = { basics:2, again:0.2 };                                    // plain attacks between two element ones, and how often it is one fewer

/** An instant kill can be seen coming, stepped out of, or broken. see: seconds left when a knight reacts. dodge: how often it gets clear. busy: times that in a technique.
 *  break: share of its life that, taken while it winds up, breaks it. spent: seconds it then stands open.
 *  fix: it follows its victim round until so many seconds before it lands. */
const ends = { see:1.1, dodge:{ heavy:0.72, middle:0.82, light:0.92 }, busy:0.6, break:0.09, breakBoss:0.045, spent:2.6, miss:1.4, fix:0.4 };

/** Overload. at: the share of its life that has to be taken faster than it leaks away. leak: share of the meter lost each second. crowd: added each second for every foe past the second.
 *  then for lasts seconds walk, strike and rest change and it works through its sequence, and is spent after it. */
const frenzy = { at:0.3, atBoss:0.13, leak:0.09, crowd:0.05, lasts:4.2, lastsBoss:6.5, walk:1.4, strike:1.35, rest:0.12, power:0.8, spent:2, cool:14 };

/** Hunting the weakest. weigh: what makes a knight weak. margin: how much weaker than the present foe. hunters: at most, on one knight. holds: how long. wait: before the pack does it again.
 *  tell: seconds between choosing and coming. gather: the longest they wait for each other. flank: degrees either side they come in from. */
const cull = { weigh:{ wounds:0.55, frail:0.15, caught:0.2, alone:0.1 }, near:4, margin:0.28, hunters:2, holds:6, wait:9, tell:0.6, gather:1.8, flank:55 };

/** Monster auras. form: how it moves, each kind its own. wisps, height, width, speed, sway, jagged: as FEEL.aura. from: feet, back, core or ring. in: it flows inwards. Colours are its two elements. */
const auras = {
  loom:   { form:'threads',  says:'Hangs from above, and drips upwards.',       wisps:16, height:1.9, width:0.035, speed:0.35, sway:0.06, jagged:0,    from:'ring' },
  cairn:  { form:'heat',     says:'Low, wide, and shaking the air above it.',   wisps:9,  height:0.8, width:0.5,   speed:0.4,  sway:0.05, jagged:0.05, from:'back' },
  squall: { form:'arcs',     says:'Never whole. Sparks from shard to shard.',   wisps:12, height:0.6, width:0.05,  speed:3.2,  sway:0.1,  jagged:0.9,  from:'core' },
  silt:   { form:'undertow', says:'Runs along the floor, towards it.',          wisps:14, height:0.35,width:0.28,  speed:0.8,  sway:0.3,  jagged:0,    from:'feet', in:true },
  coil:   { form:'chimney',  says:'One column, always climbing.',               wisps:8,  height:2.8, width:0.3,   speed:2.2,  sway:0.35, jagged:0.1,  from:'core' },
  watcher:{ form:'halo',     says:'A ring that turns, and stops when it looks.',wisps:18, height:0.3, width:0.08,  speed:0.5,  sway:0,    jagged:0,    from:'ring' },
  leech:  { form:'dust',     says:'Falls off it, and is breathed back in.',     wisps:20, height:0.7, width:0.12,  speed:-0.6, sway:0.25, jagged:0.15, from:'back', in:true },
  ashmaw: { form:'furnace',  says:'The heat of a whole room, from one throat.', wisps:26, height:3.4, width:0.45,  speed:1.5,  sway:0.3,  jagged:0.35, from:'back' }
};
/** How strong it is, by state. pulse: beats a second. */
const auraStates = { calm:{ level:0.2, pulse:0 }, wind:{ level:0.7, pulse:0 }, load:{ level:0.9, pulse:2 }, frenzy:{ level:1.5, pulse:5 }, end:{ level:1.8, pulse:1 }, spent:{ level:0.05, pulse:0 } };

/** More marks, in the shape of MARKS in roster.js. The plain attacks leave the first three. The rest are what happens when two marks meet. */
const marks = {
  claw:{ name:'claw marks', life:60 }, dent:{ name:'dent', life:70 }, gouge:{ name:'gouge', life:60 },
  steam:{ name:'steam', life:7 }, live:{ name:'live water', life:12, hot:4, dps:6 }, blaze:{ name:'blaze', life:40, hot:4.5, dps:7 }, sheet:{ name:'black ice', life:26, hot:8, slow:0.5 }, mud:{ name:'mud', life:30, hot:6, slow:0.4 }
};
/** Two marks that touch: what becomes of them. */
const reactions = { 'fire+ice':'steam', 'fire+water':'steam', 'lightning+water':'live', 'fire+nature':'blaze', 'fire+wind':'blaze', 'ice+water':'sheet', 'earth+water':'mud' };
const wear = { stages:[1, 3, 6], names:['chipped', 'cracked', 'broken'], near:1.2, cap:110 };    // force on one spot, added up, and how the spot then looks

/** Rooms. lift: half of the outside angle, the angle at which somebody back metres (times the way from the middle to a wall) from a wall sees its top. eye: how high they see from.
 *  headroom: the room is at least so many times as tall as whoever is in it. rise, settle: metres a second, up and down again. */
const rooms = { eye:1.65, back:1.25, headroom:1.55, rise:2.4, settle:0.35, door:2.7, torch:2.35, course:2.4, most:16 };
/** What stands between floor and ceiling, by the number of sides. Nobody walks into it. vault: the shape overhead. crown: how much of the height it takes. ribs: on each corner, and between. */
const structures = {
  3:{ vault:'spire',  crown:0.45, ribs:1, says:'Three walls that never quite meet.' },          4:{ vault:'beams',  crown:0.12, ribs:2, says:'Beams from wall to wall, and dark above.' },
  5:{ vault:'tent',   crown:0.28, ribs:1, says:'Five slopes to one stone.' },                   6:{ vault:'ribs',   crown:0.3,  ribs:2, says:'A rib from every corner.' },
  7:{ vault:'broken', crown:0.22, ribs:1, says:'It was a dome once. One side has come down.' }, 8:{ vault:'dome',   crown:0.35, ribs:1, says:'Low walls, and a dome that makes up for them.' }
};
/** A roof of its own for a room, and what stands in it, for whoever asks: roofs.js and objects.js. Without that, structures above holds.
 *  vaults: every shape. fits: the numbers of sides it goes with. Hollows between ribs hang like a sack in a triangle, so they are left out there. ribs: on each corner, and between. rings: whether it can rise in several.
 *  lean: how far off the middle the top stands at 60 degrees, as a share of the way to a wall. tiers: more square metres than this, one more ring.
 *  open: how often one is open. hole: from the top outwards. gap: how much of one wall a fallen side is wide. beams: metres between two. clear: a share of the height nobody's head reaches (1 / headroom), and a little more. */
const every = [3, 4, 5, 6, 7, 8];
const roofs = {
  vaults:{
    spire:{ fits:every, ribs:1, rings:true, says:'Walls that never quite meet.' },             beams:{ fits:every, ribs:0, rings:true, says:'Beams from wall to wall under a low slope.' },
    tent:{ fits:every, ribs:1, rings:true, says:'A slope from every wall to one stone.' },     ribs:{ fits:[4, 5, 6, 7, 8], ribs:2, rings:true, says:'A rib from every corner, and hollows between them.' },
    broken:{ fits:every, ribs:1, rings:true, says:'A dome once. One side has come down.' },    dome:{ fits:every, ribs:1, rings:true, says:'A dome, round over all its corners.' },
    barrel:{ fits:every, ribs:1, rings:true, says:'One long arch, from wall to wall.' },       steps:{ fits:every, ribs:0, rings:true, says:'Rings of stone, each further in than the last.' },
    fold:{ fits:every, ribs:0, rings:false, says:'Flat facets, like a cut stone.' }
  },
  lean:0.45, tiers:[100, 220], open:1 / 6, hole:[0.18, 0.3], gap:[0.45, 0.7], beams:1.5, clear:0.65
};
/** What stands in a furnished room (objects.js). many: how often there are one, two, three or four. body: the smallest body there is, half its width, and air: how far all of them stay off a wall. flat: nothing on the open floor is higher, so that marks stay on top of it.
 *  over: what is on a wall begins this high, above doors and torches. kinds: where each may be, in the order of trying. wide: metres, least and most, when it stands or lies. long: when it hangs. says: in words. */
const objects = {
  many:[0.2, 0.45, 0.25, 0.1], body:0.45, air:0.3, flat:0.06, over:3.3,
  kinds:{
    urn:{ on:['corner', 'wall'], wide:[0.24, 0.5], says:'an urn' },                        pillar:{ on:['corner', 'roof'], wide:[0.26, 0.56], long:[1, 2.2], says:'a broken pillar' },
    rubble:{ on:['corner', 'floor'], wide:[0.24, 0.6], lies:[0.9, 1.6], says:'rubble' },   chain:{ on:['roof'], long:[1.2, 3.4], says:'a chain' },
    banner:{ on:['wall'], wide:[0.8, 1.2], says:'a banner' },                              bowl:{ on:['corner', 'roof'], wide:[0.26, 0.56], long:[1, 2.6], says:'a bowl of fire' },
    slab:{ on:['floor'], lies:[1.1, 1.9], says:'a slab' },                                 ring:{ on:['floor'], lies:[1.6, 3], says:'a ring cut into the floor' }
  }
};
/** Passages between two rooms, for whoever walks (passages.js). long: metres, least and most, whatever the map says. soft: a side way is so much narrower. air: metres a body keeps off the walls, turn: to the inside of a corner.
 *  kinds: wide and high in metres, least: how long at least. drop: metres down, at most. pass: what a fallen wall leaves free. sill: openings from here to there. says: in words. */
const passages = {
  long:[5, 18], soft:0.82, air:0.4, turn:0.15, clear:0.3,
  kinds:{
    straight:{ wide:2.4, high:2.6, least:5, says:'a straight passage' },               bent:{ wide:2.2, high:2.6, least:8, says:'a bent passage' },
    narrow:{ wide:1.4, high:2.05, least:5, says:'a narrow passage' },                  sloping:{ wide:2.2, high:2.7, least:10, drop:1.8, says:'a passage that goes down and up again' },
    gallery:{ wide:2.6, high:3, least:9, sill:[0.95, 2.35], says:'a gallery' },        broken:{ wide:2.8, high:2.8, least:7, pass:1.35, says:'a broken passage' },
    ring:{ wide:1.9, high:2.6, least:10, core:0.9, says:'a passage that goes round' }
  }
};
/** Traps (traps.js). rooms, ways: at most this share of the rooms and of the passages has one. pass: metres kept clear of one by who knows it. leave: the share of a life that no trap touches.
 *  kinds: warn, lasts and every in seconds: how long it can be seen coming, how long it strikes, and how long it rests. force: hundredths of a whole life, in gas at every half second. passage: whether it can be in one. says: in words. */
const traps = {
  rooms:0.2, ways:0.1, pass:0.5, leave:0.1,
  kinds:{
    spikes:{ warn:0.9, lasts:0.8, every:7, force:12, passage:true, says:'a plate with spikes under it' },   blade:{ warn:1.1, lasts:0.6, every:8, force:14, passage:true, says:'a blade that swings' },
    falling:{ warn:1.2, lasts:0.4, every:10, force:15, passage:true, says:'a loose stone in the roof' },    fire:{ warn:1, lasts:1.2, every:9, force:8, says:'a spout of fire in the wall' },
    frost:{ warn:0.9, lasts:5, every:8, force:0, says:'a floor that freezes' },                             gas:{ warn:1.2, lasts:5, every:10, force:1.5, says:'gas in one corner' }
  }
};

export const METRICS = { bodies, growth, sizes, tempos, ranks, strides, moves, beasts, rhythm, balance, ends, frenzy, cull, auras, auraStates, marks, reactions, wear, rooms, structures, roofs, objects, passages, traps };
