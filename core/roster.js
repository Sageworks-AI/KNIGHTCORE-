/* The roster: who the knights and monsters are, as plain data, and a few ways to read it.
 * The rules they fight by are in battle.js.
 *
 * KNIGHT   two cores.  ether:   natural ether, the life force. Heals, or is burnt for power.
 *                      element: where the element skills come from.
 *          Each core holds passive and active skills. The weapon picks the class, never the element.
 * MONSTER  pure offence. Two elements, three attacks, and one core that decides how it behaves.
 * CUTS     every swing is an angle: roll (0 level, 90 upright), and where the blade starts and stops, in degrees,
 *          0 being straight ahead. The body and the arc of light are both drawn from those three numbers.
 * Distances are metres, times are seconds, aura runs 0 to 100.
 */

// ── range zones: the band's name and how far out it ends ──
export const ZONES = [['close', 2], ['sub-mid', 3.5], ['mid', 5.5], ['long', 99]];
export const zoneOf = m => ZONES.find(z => m <= z[1])[0];

// ── swordsman, split by weapon ──
export const CLASSES = {
  // hold: the inner and outer circle. block: how often a free knight catches a blow on the weapon
  // burst: how far one rush carries, how long it takes, and the wait before the next
  heavy:  { name:'Heavy knight',  life:300, speed:1.4, dodge:0.03, armour:0.3,  power:2.1,  reach:4.4, hold:[2.6,4], block:0.5, swing:1.75, weight:3, burst:[1.4,0.34,5],
            says:'One great blade. Slow, and every blow is heavy.' },
  middle: { name:'Middle knight', life:205, speed:2.4, dodge:0.13, armour:0.25, power:1.0,  reach:3, hold:[1.6,2.7], block:0.35, swing:1.0,  weight:2, burst:[2.6,0.2,3],
            says:'Balanced. Built slow behind a shield, or fast with two blades.' },
  light:  { name:'Light knight',  life:140, speed:5.2, dodge:0.36, armour:0.1, glance:0.38, power:0.46, reach:1.7, hold:[0.5,1.5], block:0.12, swing:0.44, weight:1, burst:[5,0.13,1.3],
            says:'The fastest. Light cuts, and blows glance off while moving.' }
};

// ── sword paths. d degrees: roll, from, to. hand R, L or both. thrust: straight ahead. step: metres carried ──
const cut = (roll, from, to, o) => ({ roll, from, to, hand:'R', ...o });
export const PATHS = {
  cleave: [cut(26, 120, -125)], slam: [cut(88, 135, -40)], thrust: [cut(0, 0, 0, { thrust:true })],
  cross: [cut(40, 110, -80), cut(-40, -110, 80)], spin: [cut(16, 200, -210)], strike: [cut(24, 95, -95)], draw: []
};
export const CHAINS = {
  thorin: { name:'The falling gate', beats:[{ cut:cut(-22, 120, -120) }, { cut:cut(38, -115, 110), x:1.1 }, { cut:cut(88, 140, -45), x:1.6, slow:1.25 }] },
  ragnar: { name:'Lift and bury',    beats:[{ cut:cut(72, -60, 135) }, { cut:cut(90, 150, -50), x:1.8, slow:1.3 }] },
  sigrid: { name:'Wall and answer',  beats:[{ cut:cut(-35, -100, 85) }, { cut:cut(30, 95, -95) }, { cut:cut(0, 0, 0, { thrust:true }), x:1.4, step:0.9 }] },
  freya:  { name:'Two currents',     beats:[{ cut:cut(40, 110, -75) }, { cut:cut(140, 110, -75, { hand:'L' }) }, { cut:cut(30, -80, 105) }, { cut:cut(45, 120, -65, { hand:'both' }), x:1.15 }, { cut:cut(16, 200, -205, { hand:'both' }), x:1.6, slow:1.4 }] },
  kara:   { name:'Five winds',       beats:[{ cut:cut(-24, 85, -130) }, { cut:cut(35, -110, 95) }, { cut:cut(-35, -110, 95), step:-1 }, { cut:cut(0, 0, 0, { thrust:true }) }, { cut:cut(88, 150, -60), x:1.8, wind:0.5, time:0.85, leap:{ h:2.3, from:0.18, to:0.54, says:'crouch, leap, fall on it' } }] },
  eira:   { name:'Four small absences', beats:[{ cut:cut(-25, -70, 85) }, { cut:cut(25, 80, -80), step:-1 }, { cut:cut(62, 110, -55) }, { cut:cut(80, -80, 125), x:1.9, wind:0.24, time:0.8, step:-1, leap:{ h:1.6, from:0.2, to:0.68, says:'crouch, rise with the cut' } }] }
};

// ── the basics of the sword ──
export const GUARDS = {
  high:    { name:'High guard',    says:'Blade above the head. The strongest cuts fall from here.' },
  side:    { name:'Side guard',    says:'Blade upright at the shoulder. Diagonals, either way.' },
  middle:  { name:'Middle guard',  says:'Point at the throat. The shortest road to a thrust.' },
  low:     { name:'Low guard',     says:'Point at the floor. Looks open, and is not.' },
  tail:    { name:'Tail guard',    says:'Blade behind the body, its length hidden. Rising cuts start here.' },
  hanging: { name:'Hanging guard', says:'Hands high, point down. Blows slide off it.' },
  close:   { name:'Close guard',   says:'Hands at the hip. The draw cut lives here.' },
  press:   { name:'Pressing guard',says:'Almost sitting, blade across. For the legs.' }
};
// from and to are guards. x: force. t: tempo. far: extra reach. low: cut at leg height. step: metres carried
export const BASICS = {
  fall:     { name:'Falling cut',    from:'high',    to:'low',    cut:cut(88, 135, -48),  x:1.15, t:1.05, says:'Straight down.' },
  shoulder: { name:'Shoulder cut',   from:'side',    to:'low',    cut:cut(50, 122, -78),  x:1.05, t:1,    says:'Shoulder to opposite hip.' },
  rise:     { name:'Rising cut',     from:'tail',    to:'high',   cut:cut(-44, 124, -98), x:1,    t:0.95, says:'From behind the hip, up and across.' },
  back:     { name:'Returning cut',  from:'low',     to:'side',   cut:cut(42, -112, 102), x:0.95, t:0.85, says:'The way back up is also a cut.' },
  level:    { name:'Level cut',      from:'side',    to:'tail',   cut:cut(20, 104, -112), x:1,    t:1,    says:'Side to side, hips first.' },
  cross:    { name:'Crossing cut',   from:'low',     to:'middle', cut:cut(-20, -106, 98), x:0.95, t:0.9,  says:'Hands cross, then open.' },
  thrust:   { name:'Thrust',         from:'middle',  to:'middle', cut:cut(0, 0, 0, { thrust:true }), x:1, t:0.9, far:0.5, says:'The point goes first.' },
  draw:     { name:'Draw cut',       from:'close',   to:'side',   cut:cut(-14, -104, 96), x:1.05, t:0.7,  says:'Out of the hip in one line.' },
  hang:     { name:'Hanging cut',    from:'hanging', to:'low',    cut:cut(62, 134, -66),  x:1.1,  t:0.85, says:'Turns the slope of the guard into a blow.' },
  legs:     { name:'Leg cut',        from:'press',   to:'tail',   cut:cut(12, 112, -108), x:0.9,  t:0.9,  low:true, says:'Down, and through the knees.' },
  lunge:    { name:'Long lunge',     from:'close',   to:'middle', cut:cut(0, 0, 0, { thrust:true }), x:1.1, t:1.1, far:1.3, step:0.8, says:'Everything behind the point.' }
};
/** Which basics each knight has made their own. The first guard is where they come back to. answers: chance to [parry, step back, go under]. */
export const STYLE = {
  thorin: { home:'side',    basics:['fall','shoulder','back','level','rise','hang'],  answers:[0.5, 0.16, 0] },
  ragnar: { home:'tail',    basics:['rise','fall','level','back','lunge'],            answers:[0.55, 0.06, 0] },
  sigrid: { home:'middle',  basics:['thrust','shoulder','cross','hang','lunge','back'], answers:[0.62, 0.12, 0] },
  freya:  { home:'low',     basics:['cross','back','shoulder','thrust','level','rise'], answers:[0.36, 0.28, 0] },
  kara:   { home:'close',   basics:['draw','shoulder','legs','rise','thrust','cross'], answers:[0.14, 0.3, 0.28] },
  eira:   { home:'press',   basics:['legs','rise','hang','back','draw'],               answers:[0.14, 0.18, 0.42] }
};

/** How each knight feels to watch. The rules use stop and gap, the drawing uses the rest. Their elements can branch from here later.
 *  cock: how much of the wind-up is spent getting there, the rest is a held pose. snap: seconds the blade takes. stop: how long both bodies
 *  freeze on contact. gap: seconds between cuts. late: the mark shows this long after the cut. aura: [wisps, height, width, speed, sway, jagged] */
export const FEEL = {
  thorin: { says:'A long hold, then everything at once.',            cock:0.4,  snap:0.11,  stop:1.5, gap:0.14, late:0,    aura:[11, 1.5, 0.2, 1.1, 0.12, 0.1] },
  ragnar: { says:'Slow to start and impossible to stop. The longest freeze.', cock:0.62, snap:0.17, stop:2, gap:0.2, late:0, aura:[12, 0.8, 0.3, 0.55, 0.05, 0.05] },
  sigrid: { says:'An even, measured beat behind the shield.',        cock:0.7,  snap:0.095, stop:0.9, gap:0.1,  late:0,    aura:[14, 0.75, 0.1, 0.4, 0.02, 0] },
  freya:  { says:'No pauses. Each cut starts inside the last one.',  cock:0.5,  snap:0.065, stop:0.45, gap:0, late:0,     aura:[10, 1.1, 0.09, 2.6, 0.2, 0.5] },
  kara:   { says:'Quick, quick, then she hangs in the air.',         cock:0.45, snap:0.055, stop:0.7, gap:0.03, late:0,    aura:[8, 1.7, 0.07, 1.8, 0.4, 0] },
  eira:   { says:'Still. The cut is over before the mark appears.',  cock:0.25, snap:0.04,  stop:0.4, gap:0.09, late:0.13, aura:[9, 1, 0.13, -0.8, 0.1, 0.15] }
};

// ── what a landed blow does, by element (the blade column of the codex) ──
export const ON_HIT = {
  fire:'burns for 3 s', ice:'adds cold, five layers freeze', wind:'pushes 1.2 m', earth:'staggers', lightning:'leaps to a second foe at half force',
  void:'switches the target\'s core off for 2.5 s', water:'pushes and slips past shields', nature:'roots for 1 s and feeds the attacker'
};

/** What a skill leaves on the room. r: size. life: seconds it can be seen. hot: seconds it still acts. dps, slow: what it does to a foe standing on it. */
export const MARKS = {
  fire:{ name:'scorch', life:45, hot:3.5, dps:5 }, ice:{ name:'frost', life:22, hot:6, slow:0.45 }, earth:{ name:'cracks', life:60, hot:4, slow:0.25 }, lightning:{ name:'burn lines', life:35 },
  wind:{ name:'scour lines', life:25 }, void:{ name:'dark', life:20, hot:3, slow:0.2 }, water:{ name:'wet floor', life:18, hot:5, slow:0.2 }, nature:{ name:'roots', life:30, hot:5, slow:0.4 }, slash:{ name:'cut', life:50 }
};

// shape: arc (in front), line (straight ahead), ring (all around), self, ally
const P = (id, name, says, rule) => ({ id, name, says, kind:'passive', ...rule });
const A = (id, name, shape, range, o) => ({ id, name, kind:'active', shape, range, wind:0.4, time:0.9, cost:0, cool:5, power:0, move:'cleave', ...o });

export const KNIGHTS = [
  { id:'thorin', name:'Thorin', rune:'ᚦ', set:'ember', cls:'heavy', weapon:'Greatsword', el:'fire',
    ether:[ P('deep-ember','Deep ember','Below half life, every blow lands 25% harder.',{ low:1.25 }),
            A('marrow','Burn the marrow','self',[0,0],{ burn:0.12, aura:35, boost:[2,1.4], cool:11, move:'draw', says:'Gives 35 aura and makes the next two skills 40% stronger.' }) ],
    element:[ P('brand','Brand edge','Ignores a fifth of armour, and every wound burns.',{ pierce:0.2 }),
              A('cleave','Furnace cleave','arc',[0,4.8],{ power:34, cost:18, cool:4, wind:0.55, time:1.1, says:'A wide sweep of heated steel.' }),
              A('wake','Ember wake','line',[0,5.5],{ power:28, cost:22, cool:6, wind:0.5, time:1.1, move:'slam', says:'The blade strikes the ground and fire runs ahead of it.' }),
              A('eruption','Eruption','ring',[0,4.6],{ power:40, cost:30, cool:9, wind:0.7, time:1.3, move:'slam', says:'Everything around the blade goes up.' }) ],
    tech:{ name:'Iron Wrath', says:'Three strikes become one catastrophe.', pattern:['cleave','marrow','eruption'], rests:[0.1,0.35], holds:[70,40,20] } },

  { id:'sigrid', name:'Sigrid', rune:'ᛊ', set:'ember', cls:'middle', weapon:'Sword and shield', el:'ice', shield:0.4, pace:'slow build', build:{ speed:2, swing:1.15, power:1.25, life:200, burst:[2.1,0.24,3.6] },
    ether:[ P('steady','Steady breath','Allies within 4 m, Sigrid too, regain 1% of their life each second.',{ aura4:0.01 }),
            A('shared','Shared breath','ally',[0,8],{ burn:0.1, share:0.2, cool:9, move:'draw', says:'The most wounded ally in reach regains 20% of their life.' }) ],
    element:[ P('rime','Rime edge','Each cut slows by a tenth. The fifth freezes.',{ cold:1 }),
              A('shard','Shard cut','line',[0,5],{ power:27, cost:14, cool:3.5, says:'The cut throws a line of frost off the blade.' }),
              A('rush','Shield rush','line',[1,4.5],{ power:22, cost:16, cool:6, dash:3.2, move:'thrust', says:'Closes the gap behind the shield.' }),
              A('frost','Frost ring','ring',[0,3.4],{ power:24, cost:26, cool:8, wind:0.55, time:1.1, coldPlus:2, move:'slam', says:'Cold spreads underfoot. Counts as three cuts.' }) ],
    tech:{ name:'Reversal Codex', says:'Every attack feeds the counter.', pattern:['rush','shared','frost'], rests:[0.3,0.1], holds:[60,38,18] } },

  { id:'kara', name:'Kára', rune:'ᚲ', set:'ember', cls:'light', weapon:'Long thin blade', el:'wind',
    ether:[ P('lungs','Light lungs','Every dodge gives back 7 aura.',{ dodgeAura:7 }),
            A('breath','Spend a breath','self',[0,0],{ burn:0.07, haste:[3,1.6], cool:9, wind:0.15, time:0.35, move:'draw', says:'Three seconds of moving and cutting 60% faster.' }) ],
    element:[ P('vacuum','Vacuum cut','The edge cuts the air ahead of it: normal cuts reach 0.3 m further.',{ reachPlus:0.3 }),
              A('drawcut','Draw cut','line',[0,5],{ power:30, cost:15, cool:4, wind:0.25, time:0.6, dash:4.4, move:'thrust', says:'Through the target and out the other side.' }),
              A('crescent','Air crescent','arc',[0,2],{ power:24, cost:16, cool:4.5, wind:0.3, time:0.7, says:'A blade of air, let go at arm\'s length.' }),
              A('gale','Gale step','ring',[0,2],{ power:20, cost:18, cool:6, wind:0.2, time:0.6, move:'spin', says:'A spinning cut that throws back whatever is close.' }) ],
    tech:{ name:'Phantom Cut', says:'Strike before the eye perceives motion.', pattern:['crescent','drawcut','gale'], rests:[0.05,0.4], holds:[65,42,20] } },

  { id:'ragnar', name:'Ragnar', rune:'ᚱ', set:'night', cls:'heavy', weapon:'Slab blade', el:'earth', build:{ power:2.5, life:330 },
    ether:[ P('bones','Old bones','Once a fight, a killing blow leaves him with a sliver of life instead.',{ deathless:true }),
            A('bury','Bury the heart','self',[0,0],{ burn:0.1, guard:[4,0.5], cool:11, move:'draw', says:'Four seconds of taking half damage.' }) ],
    element:[ P('breaker','Stonebreaker','Heavy blows stagger, and nothing can block them.',{ stagger:0.7 }),
              A('rampart','Rampart swing','arc',[0,5],{ power:36, cost:18, cool:4.5, wind:0.6, time:1.2, says:'A wall of iron, swung sideways.' }),
              A('fault','Fault line','line',[0,5.5],{ power:27, cost:22, cool:6.5, wind:0.6, time:1.2, move:'slam', says:'The floor splits in a straight line.' }),
              A('quake','Quake drop','ring',[0,4.8],{ power:38, cost:30, cool:9, wind:0.75, time:1.4, move:'slam', says:'The whole passage feels it land.' }) ],
    tech:{ name:'Earthfall Verdict', says:'The ground itself becomes the weapon.', pattern:['fault','rampart','quake'], rests:[0.4,0.1], holds:[66,42,22] } },

  { id:'freya', name:'Freya', rune:'ᚠ', set:'night', cls:'middle', weapon:'Dual blades', el:'lightning', pace:'fast build', build:{ speed:3.5, swing:0.62, power:0.9, dodge:0.2, armour:0.24, burst:[3.6,0.16,2] },
    ether:[ P('pulse','Borrowed pulse','Regains 20% of the damage she deals.',{ leech:0.2 }),
            A('overpulse','Overpulse','self',[0,0],{ burn:0.14, surge:[4,1.5], cool:11, wind:0.2, time:0.5, move:'draw', says:'Four seconds of blows that land half as hard again.' }) ],
    element:[ P('arcedge','Arc edge','Every hit leaps to a second foe at half force.',{ chain:0.5 }),
              A('cathode','Cathode cut','arc',[0,3.2],{ cuts:[cut(140, 115, -85, { hand:'L' })], power:24, cost:12, cool:3, wind:0.28, time:0.65, says:'The left blade leaves a charge behind.' }),
              A('anode','Anode cut','arc',[0,3.2],{ power:26, cost:12, cool:3, wind:0.28, time:0.65, cuts:[cut(40, 115, -85)], says:'The right blade answers it.' }),
              A('circuit','Closed circuit','line',[0,5.5],{ power:32, cost:26, cool:7, wind:0.45, time:1, move:'thrust', cuts:[cut(0, 0, 0, { thrust:true, hand:'both' })], says:'Both blades together. The current runs straight through.' }) ],
    tech:{ name:'Torrent of Blades', says:'Cease not until silence falls.', pattern:['cathode','anode','circuit'], rests:[0.05,0.3], holds:[65,42,22] } },

  { id:'eira', name:'Eira', rune:'ᛖ', set:'night', cls:'light', weapon:'Short curved blade', el:'void',
    ether:[ P('coldblood','Cold blood','Each kill returns 30% of her life.',{ killLife:0.3 }),
            A('thread','Cut the thread','arc',[0,2],{ burn:0.1, lifeBlow:1.7, cool:8, wind:0.25, time:0.6, move:'cross', says:'Deals 1.7 times the life burnt. No armour or element stands in its way.' }) ],
    element:[ P('null','Null edge','A landed cut switches the target\'s core off for 2.5 s.',{ nul:2.5 }),
              A('slip','Slip through','line',[0,4.5],{ power:27, cost:14, cool:4, wind:0.2, time:0.55, dash:4, move:'thrust', says:'She is in front of it, then behind it.' }),
              A('fold','Fold','arc',[0,2],{ power:33, cost:16, cool:4, wind:0.25, time:0.6, says:'The cut arrives before the blade does.' }),
              A('hush','Hush','ring',[0,2],{ power:26, cost:20, cool:7, wind:0.3, time:0.7, move:'spin', says:'A small silence. Every core inside it stops.' }) ],
    tech:{ name:'Aura Severance', says:'Cut not the body, but the will.', strict:true, pattern:['slip','thread','fold'], rests:[0.1,0.15], holds:[72,45,22] } }
];

// ── monster cores: four pieces of the dungeon heart (energy, corruption, hunger and pressure in v4) ──
export const CORES = {
  energy:     { name:'Energy core',     says:'Every second attack fuses both elements. Other cores need four.' },
  corruption: { name:'Corruption core', says:'Its hits can stain a knight\'s element core. That is the only thing that stops a technique once its last skill has begun.' },
  hunger:     { name:'Hunger core',     says:'Eats burnt life. Whenever a knight nearby burns ether, it heals by twice as much.' },
  husk:       { name:'Husk core',       says:'Every time it attacks it grows a plate of bone, up to three. Each plate swallows most of one blow, then breaks.' },
  furnace:    { name:'Furnace core',    says:'After it breathes fire its throat stays open for three seconds and takes 60% more. At two thirds and one third of its life it roars, and everyone is thrown back.' },
  pressure:   { name:'Pressure core',   says:'The more it is hurt, the harder it hits, up to 70% harder.' }
};

export const MONSTERS = [
  { id:'loom', name:'Hollow Loom', roam:'drift', rank:'D', set:'shallow', els:['void','nature'], core:'corruption', life:210, speed:2.3, hold:[1.8,3], r:0.8, dodge:0.1, armour:0.1,
    says:'It does not hunt. It ties the passage shut and waits.',
    attacks:[ A('tug','Thread tug','line',[0,5],{ el:0, power:17, wind:0.5, time:1.3, says:'A black thread, pulled tight.' }),
              A('snare','Root snare','arc',[0,2.4],{ el:1, power:18, wind:0.5, time:1.3, says:'Eight legs close at once.' }),
              A('unweave','Unweave','ring',[0,3.4],{ el:2, power:24, wind:0.8, time:1.8, says:'Every thread in reach is cut.' }) ] },
  { id:'cairn', name:'Cairnback', roam:'drift', rank:'C', set:'shallow', els:['earth','fire'], core:'pressure', life:295, speed:1.8, hold:[1.8,3.1], r:1.05, dodge:0.02, armour:0.3,
    says:'A burial mound that learned to run.',
    attacks:[ A('gore','Slab charge','line',[0,4.5],{ el:0, power:22, wind:0.7, time:1.6, dash:2.6, says:'Head down, straight ahead.' }),
              A('vent','Kiln breath','arc',[0,3],{ el:1, power:20, wind:0.6, time:1.5, says:'The cracks in its back open.' }),
              A('cavein','Cave-in','ring',[0,3.8],{ el:2, power:29, wind:0.9, time:2, says:'It rears, and brings the floor down.' }) ] },
  { id:'squall', name:'Squall Splinter', roam:'orbit', rank:'C', set:'shallow', els:['wind','lightning'], core:'energy', life:190, speed:3.4, hold:[2.5,5], r:0.7, dodge:0.2, armour:0.04, fly:2.5, high:true,
    says:'Broken glass that still remembers flying.',
    attacks:[ A('shear','Splinter rain','rain',[0,7],{ el:0, power:13, drops:4, wind:0.5, time:1.3, says:'It lets go of its feathers from above.' }),
              A('spark','Falling spark','line',[0,7],{ el:1, power:14, wind:0.45, time:1.2, says:'One charge, thrown straight down the line.' }),
              A('eye','Eye of it','rain',[0,7],{ el:2, power:16, drops:8, wind:0.8, time:1.8, says:'Wind turns overhead and lightning falls out of it.' }) ] },

  { id:'silt', name:'Siltjaw', roam:'chase', rank:'B', set:'deep', els:['water','ice'], core:'hunger', life:260, speed:1.9, hold:[1.8,2.9], r:1.0, dodge:0.04, armour:0.24,
    says:'The cold end of the river, with teeth.',
    attacks:[ A('surge','Undertow','line',[0,6],{ el:0, power:19, wind:0.55, time:1.4, says:'A wave along the floor.' }),
              A('snap','Ice snap','arc',[0,2.6],{ el:1, power:24, wind:0.5, time:1.3, says:'The jaw shuts and the wound freezes.' }),
              A('drown','Black ice','ring',[0,3.8],{ el:2, power:26, wind:0.85, time:1.9, says:'It floods the floor, then freezes it.' }) ] },
  { id:'coil', name:'Cinder Coil', roam:'chase', rank:'A', set:'deep', els:['fire','wind'], core:'pressure', life:275, speed:2.2, hold:[2,3.4], r:0.9, dodge:0.1, armour:0.16, fly:0.5,
    says:'A chimney fire with no chimney.',
    attacks:[ A('lance','Fire lance','line',[0,7],{ el:0, power:21, wind:0.6, time:1.4, says:'One long breath.' }),
              A('lash','Tail lash','arc',[0,3.4],{ el:1, power:20, wind:0.45, time:1.2, says:'The far end arrives first.' }),
              A('storm','Firestorm','ring',[0,4],{ el:2, power:28, wind:0.85, time:1.9, says:'Wind feeds the flame and the flame feeds the wind.' }) ] },
  { id:'watcher', name:'The Unblinking', roam:'orbit', rank:'S', set:'deep', els:['void','lightning'], core:'corruption', life:200, speed:1.7, hold:[3,5.5], r:0.85, dodge:0.06, armour:0.12, fly:2.6, high:true,
    says:'It has already seen how this ends.',
    attacks:[ A('gaze','Long gaze','line',[0,8],{ el:1, power:20, wind:0.7, time:1.5, says:'A thin white line.' }),
              A('lid','Closing lids','rain',[0,8],{ el:0, power:16, drops:4, wind:0.6, time:1.4, says:'Pieces of dark fall where you stand.' }),
              A('verdict','Second sight','rain',[0,8],{ el:2, power:19, drops:9, wind:1, time:2, says:'It looks everywhere at once, and everywhere is struck.' }) ] },
  { id:'leech', name:'Grave Leech', roam:'chase', rank:'B', set:'grave', els:['void','nature'], core:'husk', life:200, speed:2.6, hold:[1.7,2.9], r:0.75, dodge:0.08, armour:0.08,
    says:'It feeds on what was buried, and wears what it finds.',
    attacks:[ A('rake','Grave rake','arc',[0,3],{ el:0, power:15, wind:0.42, time:1.15, says:'Both long arms, one after the other.' }),
              A('latch','Latch','line',[0,4.6],{ el:1, power:16, wind:0.5, time:1.25, dash:2.6, says:'It throws itself at you and feeds.' }),
              A('exhume','Exhume','ring',[0,3.4],{ el:2, power:16, wind:0.8, time:1.7, says:'The floor gives up its dead.' }) ] },
  { id:'ashmaw', name:'Ashmaw', roam:'keep', rank:'Boss', set:'boss', boss:true, els:['fire','earth'], core:'furnace', life:1450, speed:1.5, hold:[1.7,4.2], r:1.75, dodge:0, armour:0.2,
    says:'The passage was not built around it. It burnt its way in.',
    attacks:[ A('claw','Claw','arc',[0,3.4],{ el:1, power:17, wind:0.6, time:1.3, says:'One foreleg, all its weight.' }),
              A('breath','Fire breath','breath',[0,9.5],{ el:0, power:5.5, wind:0.95, time:3.1, dur:1.55, says:'A river of fire, dragged from one wall to the other.' }),
              A('tail','Tail sweep','ring',[0,3.6],{ el:1, power:20, wind:0.7, time:1.5, says:'Everything beside and behind it.' }),
              A('embers','Falling embers','rain',[0,10],{ el:0, power:15, drops:8, wind:0.7, time:1.6, says:'It spits at the ceiling. The ceiling answers.' }) ] }
];

// depth: where in the dungeon a set of monsters lives, from 0 at the top floor to 1 at the bottom
export const SETS = {
  ember:  { name:'Ember Watch', side:'knights',  says:'Fire, ice and wind.' },
  night:  { name:'Night Oath',  side:'knights',  says:'Earth, lightning and void.' },
  shallow:{ name:'The Shallow Brood', side:'monsters', depth:0, says:'Ranks D and C, from the upper layers.' },
  deep:   { name:'The Deep Brood',    side:'monsters', depth:1, says:'Ranks B to S, from below.' },
  grave:  { name:'The Grave Pack',    side:'monsters', depth:0.5, says:'Three of a kind. They only know how to attack.', pick:['leech', 'leech', 'leech'] },
  boss:   { name:'Ashmaw',            side:'monsters', depth:1, says:'The boss. Fire, and what fire leaves behind.', pick:['ashmaw'] }
};
// Whoever comes out of a pack (packs.js) has all of its data with it, in def.kit. The tables above are for a bare entry of this file.
export const styleOf = d => d.kit ? d.kit.style : STYLE[d.id], feelOf = d => d.kit ? d.kit.feel : FEEL[d.id], beatsOf = d => d.kit ? d.kit.chain : CHAINS[d.id];
export const byId = Object.fromEntries([...KNIGHTS, ...MONSTERS].map(d => [d.id, d]));
export const activesOf = d => d.attacks || [...d.ether, ...d.element].filter(s => s.kind === 'active');
export const statsOf = d => d.cls ? { ...CLASSES[d.cls], ...d.build } : { weight: d.armour > 0.2 ? 3 : 2, burst:[2.4, 0.24, 3.4], ...d };
/** One beat of a knight's chain. The last beat is the heavy one. */
export const strikeOf = (d, i = 0) => { const c = statsOf(d), more = d.element[0].reachPlus || 0, chain = beatsOf(d), B = chain.beats, b = B[i % B.length], t = c.swing * (b.slow || 1);
  return A('strike', chain.name, 'arc', [0, c.reach + more], { power:16 * (b.x || 1), wind:b.wind || t * 0.42, time:b.time || t, leap:b.leap, move:'strike', cool:0, cuts:[b.cut], step:b.step, beat:i % B.length, last:i % B.length === B.length - 1, says:'The weapon alone. Costs nothing and builds aura.' }); };
export const cutsOf = (d, sk) => !d.cls ? [] : sk.cuts || (PATHS[sk.move] || []).map(c => d.weapon === 'Dual blades' && !c.thrust && sk.move === 'spin' ? { ...c, hand:'both' } : c);
/** One basic, ready to be used by this knight. The left blade takes the returning cuts of a knight with two. */
export const basicOf = (d, id) => {
  const c = statsOf(d), b = BASICS[id], more = d.element[0].reachPlus || 0, t = c.swing * b.t, left = d.weapon === 'Dual blades' && (id === 'back' || id === 'cross');
  const q = left ? { ...b.cut, hand:'L' } : b.cut;
  return A('strike', b.name, 'arc', [0, c.reach + more + (b.far || 0)], { basic:id, power:18.6 * b.x, wind:t * 0.42, time:t, move:'strike', cool:0, cuts:[q], low:b.low, step:b.step, to:b.to, says:b.says });
};
