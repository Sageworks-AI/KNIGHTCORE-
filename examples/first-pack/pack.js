/* The Drowned Mill: an example of a pack. One knight, one monster, a dungeon of two floors, and what those floors are made of.
 * Copy this folder, change the id and the entries, and it is yours. docs/14-packs.md lists every word an entry may have.
 *
 * Nothing here is known to the engine beforehand. A page or a test hands it in: battle({ packs:[mill], knights:['first-pack:wenna'], monsters:['first-pack:quern'] }).
 */
import { definePack } from '../../core/packs.js';
import { quern } from './quern.js';

export default definePack({
  id:'first-pack', name:'The Drowned Mill', version:'1.0.0',

  knights:[
    { id:'wenna', name:'Wenna', says:'Kept the ferry until the river came indoors.', el:'water', weapon:'Long thin blade',                       // the weapon picks the class: this one is swift
      ether:[ { id:'tidesense', name:'Tide sense', says:'Every dodge gives back 6 aura.', dodgeAura:6 },                                        // no shape: a passive
              { id:'bail', name:'Bail out', shape:'self', range:[0, 0], burn:0.08, aura:28, cool:9, wind:0.15, time:0.35, move:'draw', says:'Life for 28 aura.' } ],
      element:[ { id:'wet-edge', name:'Wet edge', says:'The water runs ahead of the steel: plain cuts reach 0.2 m further.', reachPlus:0.2 },
                { id:'tow', name:'Tow line', shape:'line', range:[0, 4.8], power:29, cost:15, cool:4, wind:0.26, time:0.62, dash:4.2, move:'thrust', says:'Straight through, as if somebody pulled.' },
                { id:'wake', name:'Wake', shape:'arc', range:[0, 2], power:25, cost:16, cool:4.5, wind:0.3, time:0.7, says:'Two cuts that part like water behind a boat.', cuts:[{ roll:18, from:100, to:-100 }, { roll:-18, from:-100, to:100 }] },
                { id:'eddy', name:'Eddy', shape:'ring', range:[0, 2], power:21, cost:18, cool:6.5, wind:0.22, time:0.62, move:'spin', says:'Once round, and out again.' } ],
      tech:{ name:'High Water', says:'It comes up slowly, and then all at once.', pattern:['wake', 'bail', 'tow'], rests:[0.12, 0.25], holds:[60, 40, 20] },
      chain:{ name:'Four strokes of the oar', beats:[{ cut:{ roll:-20, from:90, to:-110 } }, { cut:{ roll:20, from:-100, to:95 } }, { cut:{ roll:52, from:125, to:-70 }, x:1.1 }, { cut:{ thrust:true }, x:1.7, wind:0.34, time:0.75, step:0.8 }] },
      style:{ home:'close', basics:['draw', 'level', 'rise', 'lunge', 'thrust', 'fall'], answers:[0.16, 0.36, 0.2] },
      feel:{ says:'Long even strokes, with the weight behind the last one.', gap:0.05 },
      body:{ like:'eira', tall:1.74, colours:['#1f9fd0', '#6f8c86', '#c9b27a'] } }                                                                // whose armour, how tall, and the colours of the light, the plates and the edges
  ],

  monsters:[
    { id:'quern', name:'The Quern', says:'The upper stone got up and took the lower one along.', like:'cairn', els:['earth', 'water'], life:270,  // what is not said here is as with the Cairnback
      attacks:[ { id:'tumble', name:'Roll out', shape:'line', range:[0, 4.4], el:0, power:21, wind:0.75, time:1.6, dash:2.4, says:'Tips on its edge and comes.' },
                { id:'spray', name:'Race water', shape:'arc', range:[0, 3], el:1, power:19, wind:0.6, time:1.45, says:'What was under the stone comes out from under it.' },
                { id:'grind', name:'Grind', shape:'ring', range:[0, 3.7], el:2, power:28, wind:0.95, time:2, says:'The stone lifts, turns, and comes down.' } ],
      beast:{ basics:['stomp', 'bite'], frenzy:['stomp', 'bite', 'stomp', 'grind'] },
      trio:{ name:'Three turns', ill:'weight', blows:[['stomp', -22], ['stomp', 22], ['bite', 0]] },
      body:{ tall:2, make:quern } }                                                                                                               // a body of its own: quern.js
  ],

  looks:[ { id:'sluice', name:'Sluice', light:'#6fd8c0', bright:0.95,
    walls:{ label:'Wet boards', color:0x4f5a48, back:0x1c2220, rough:0.8, build(rng, long, high) {                                                // boards from post to post, the lower ones darker
      const out = [], posts = Math.max(1, Math.round(long / 1.6)); for (let i = 0; i <= posts; i++) out.push({ x:i / posts * long, y:high / 2, z:0.13, w:0.18, h:high, d:0.26, tint:0.1 });
      for (let y = 0; y < high - 0.05; y += 0.34) { const h = Math.min(0.31, high - y); for (let i = 0; i < posts; i++) out.push({ x:(i + 0.5) / posts * long, y:y + h / 2, z:0.06, w:long / posts, h, d:0.08 + rng() * 0.05, tint:0.18, ...(y < 1 ? { color:0x33483f } : {}) }); } return out; } },
    ground:{ like:'paver', label:'Green brick', color:0x56665a } } ],

  roofs:[ { id:'millcap', name:'Mill cap', says:'Steep at the walls, then almost flat, with the stone chute through the middle.', like:'tent', pitch:[38, 46], tiers:[1, 1], open:0.5, hole:'top', climb:q => 1 - (1 - q) ** 1.7 } ],

  objects:[ { id:'sacks', name:'a heap of flour sacks', like:'urn', on:['corner'], wide:[0.24, 0.55], build(rng, o) {
    const w = o.size; return [[-0.2, 0, 0.1], [0.22, 0, 0], [0, 1, 0.05]].map(([x, up, z]) => ({ x:x * w, y:(0.22 + up * 0.36) * w, z:z * w, w:w * 0.5, h:w * 0.42, d:w * 0.62, ry:(rng() - 0.5) * 0.5, rz:(rng() - 0.5) * 0.12, tint:0.08, shape:'box', paint:'pale' })); } } ],

  traps:[ { id:'paddle', name:'a paddle of the old wheel', like:'blade', warn:1.3, force:12 } ],

  floors:[
    { id:'loft', name:'The Loft', says:'Where the sacks were hoisted. It is still dry.', colour:'#d8b978', sides:[4, 5], looks:{ walls:'wood', ground:'plank', light:'gold', or:[{ light:'sluice' }] },
      roof:'millcap', objects:['sacks', 'chain'], passages:['narrow'], lives:['loom'], stay:40, crowd:3 },
    { id:'race', name:'The Race', says:'The wheel stands. The water does not.', colour:'#4fb8a4', sides:[5, 6, 8], looks:'sluice',
      roof:{ vault:['barrel', 'beams'] }, objects:['sacks', 'ring', 'chain'], passages:['sloping', 'straight'], traps:['paddle', 'frost'], lives:['quern', 'coil'], stay:60, crowd:4 }
  ]
});
