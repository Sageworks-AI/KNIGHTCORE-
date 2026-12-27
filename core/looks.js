/* How a room looks, as plain data: { light, bright, walls, ground }. Nothing else decides it.
 * Walls and ground are lists of blocks. A new material is one entry in WALLS or GROUNDS, or a look in a pack (packs.js).
 * Read a material through wallsIn(look) and groundIn(look), never out of the tables, so that those of packs are found as well.
 */
import { between, mkRng } from './rng.js';
import { shelfOf } from './shelf.js';

export const LIGHTS = {
  torch:  { label:'Torch',  color:'#ff8a3c' },
  gold:   { label:'Gold',   color:'#ffd060' },
  ice:    { label:'Ice',    color:'#58c4ff' },
  arcane: { label:'Arcane', color:'#a06bff' },
  poison: { label:'Poison', color:'#6dff5a' },
  blood:  { label:'Blood',  color:'#ff3a30' },
  moon:   { label:'Moon',   color:'#cfdcff' },
  mixed:  { label:'Mixed',  color:null },      // every torch gets its own colour
};
export const MIX = ['#ff8a3c','#58c4ff','#a06bff','#6dff5a'];

// Rows of blocks across a w × h face. Each block: centre x,y / size w,h.
function courses(rng, W, H, { rowH, blockW, gap, bond=true }) {
  const out = [];
  let y = 0, row = 0;
  while (y < H - 0.02) {
    let h = Math.min(between(rng,...rowH), H-y);
    if (H-y-h < rowH[0]*0.5) h = H-y;
    let x = bond && row%2 ? -between(rng,...blockW)*0.5 : 0;
    while (x < W - 0.02) {
      const bw = between(rng,...blockW);
      const x0 = Math.max(0,x), x1 = Math.min(W,x+bw);
      if (x1-x0 > gap*2) out.push({ x:(x0+x1)/2, y:y+h/2, w:x1-x0-gap, h:h-gap, row });
      x += bw;
    }
    y += h; row++;
  }
  return out;
}

// Wall builders return parts in wall space: x along the wall, y up, z into the room.
export const WALLS = {
  brick: { label:'Brick', color:0x9a4a32, back:0x4a4038, rough:0.92, build:(rng,L,H) =>
    courses(rng,L,H,{rowH:[0.24,0.24],blockW:[0.58,0.58],gap:0.035}).map(b => {
      const d = rng()<0.04 ? 0.03 : between(rng,0.1,0.17);
      return { ...b, z:d/2, d, rz:between(rng,-0.012,0.012), tint:0.26 };
    }) },
  stone: { label:'Stone blocks', color:0x7c7a80, back:0x2c2a30, rough:0.96, build:(rng,L,H) =>
    courses(rng,L,H,{rowH:[0.42,0.72],blockW:[0.6,1.35],gap:0.05}).map(b => {
      const d = between(rng,0.1,0.3);
      return { ...b, z:d/2, d, rz:between(rng,-0.015,0.015), ry:between(rng,-0.03,0.03), tint:0.2 };
    }) },
  wood: { label:'Timber', color:0x7a4e2a, back:0x1c120a, rough:0.85, build:(rng,L,H) => {
    const out = [];
    for (let x=0; x<L-0.05;) {
      const w = Math.min(between(rng,0.28,0.44), L-x), h = H*between(rng,0.95,1);
      out.push({ x:x+w/2, y:h/2, z:0.05, w:w-0.03, h, d:between(rng,0.06,0.12), tint:0.3 });
      x += w;
    }
    for (const y of [H*0.2,H*0.82]) out.push({ x:L/2, y, z:0.16, w:L, h:0.2, d:0.12, tint:0.1 });
    return out;
  } },
  basalt: { label:'Basalt columns', color:0x5a6270, back:0x14161a, rough:0.7, shape:'column', build:(rng,L,H) => {
    const out = [];
    for (let x=0.12; x<L; x+=0.27) {
      const h = H*between(rng,0.72,1.04), r = between(rng,0.15,0.2);
      out.push({ x, y:h/2, z:between(rng,0,0.2), w:r*2, h, d:r*2, tint:0.22 });
    }
    return out;
  } },
  crystal: { label:'Crystal', color:0x9fb4dc, back:0x1c2034, rough:0.18, glow:0.16, shape:'shard', build:(rng,L,H) => {
    const out = [];
    const count = Math.round(L*H*4.5);
    for (let i=0; i<count; i++) {
      const h = between(rng,0.6,1.7), r = between(rng,0.16,0.38), y = rng()*rng()*H*0.95;
      out.push({ x:between(rng,0.1,L-0.1), y:y+h*0.3, z:0.05, w:r*2, h, d:r*2,
        rx:between(rng,0.15,0.75), rz:between(rng,-0.6,0.6), tint:0.3 });
    }
    return out;
  } },
  plain: { label:'Flat', color:0x332d44, flat:true },
};

// Ground builders return parts in room space: x,z across the floor, y up (top near 0).
const flat = (rng, size, opts, extra) => courses(rng,size,size,opts).map(b => ({
  x:b.x-size/2, z:b.y-size/2, w:b.w, d:b.h, h:0.12, y:-0.06+between(rng,-0.02,0.02),
  rx:between(rng,-0.012,0.012), rz:between(rng,-0.012,0.012), tint:0.2, ...(extra?extra(b,rng):{}) }));
export const GROUNDS = {
  flag:  { label:'Flagstone', color:0x6e6a66, back:0x201d1c, rough:0.95, build:(rng,S) => flat(rng,S,{rowH:[0.6,1.1],blockW:[0.7,1.5],gap:0.06}) },
  paver: { label:'Brick', color:0x8a4a36, back:0x3a322c, rough:0.95, build:(rng,S) => flat(rng,S,{rowH:[0.26,0.26],blockW:[0.54,0.54],gap:0.03}) },
  plank: { label:'Planks', color:0x74502e, back:0x120b06, rough:0.8, build:(rng,S) => flat(rng,S,{rowH:[0.32,0.42],blockW:[2,3.4],gap:0.025}) },
  tile:  { label:'Checker tile', color:0xffffff, back:0x15131a, rough:0.3, build:(rng,S) => {
    const out = [], t = 0.7, k = Math.ceil(S/2/t);
    for (let i=-k;i<=k;i++) for (let j=-k;j<=k;j++)
      out.push({ x:i*t, z:j*t, y:-0.06, w:t-0.02, d:t-0.02, h:0.12, tint:0.08, color:(i+j)&1 ? 0x2c2836 : 0xa8a094 });
    return out;
  } },
  earth: { label:'Earth', color:0x5e4632, back:0x3a2a1c, rough:1, bumpy:true, shape:'pebble', build:(rng,S) =>
    Array.from({length:Math.round(S*S*1.6)}, () => { const r=between(rng,0.05,0.2);
      return { x:between(rng,-S/2,S/2), z:between(rng,-S/2,S/2), y:0.01, w:r*2, d:r*2, h:r*1.1, ry:rng()*6, tint:0.35, color:0x6c5c4e }; }) },
  lava:  { label:'Lava cracks', color:0x2e2a2c, back:0xff5a10, molten:true, rough:0.9, build:(rng,S) => flat(rng,S,{rowH:[0.6,1.2],blockW:[0.6,1.5],gap:0.11}) },
  plain: { label:'Flat', color:0x3a3246, flat:true },
};

/** A light is one of LIGHTS, or any #rrggbb. */
export const lightHex = l => LIGHTS[l] ? LIGHTS[l].color : l;

/** What the walls and the ground of a look are made of: ours, or out of the pack that came with it. A name nobody knows is plain. */
export const wallsIn = look => WALLS[look.walls] || shelfOf(look).walls[look.walls] || WALLS.plain, groundIn = look => GROUNDS[look.ground] || shelfOf(look).grounds[look.ground] || GROUNDS.plain;

/** The look a room has until somebody picks another. The first room is always the torchlit one. */
export function lookFor(seed, id) {
  if (id === 0) return { light:'torch', bright:1, walls:'brick', ground:'flag' };
  const rng = mkRng(seed*131 + id*7919);
  const pick = o => { const k = Object.keys(o).filter(x=>x!=='plain'); return k[Math.floor(rng()*k.length)]; };
  return { light:pick(LIGHTS), bright:1, walls:pick(WALLS), ground:pick(GROUNDS) };
}

/** Ready-made looks for a room. */
export const PRESETS = [
  ['Torchlit keep','torch','brick','flag'], ['Frozen vault','ice','stone','tile'], ['Violet geode','arcane','crystal','earth'],
  ['Lava forge','blood','basalt','lava'], ['Poison pit','poison','stone','earth'], ['Moonlit crypt','moon','stone','paver'],
  ['Golden hall','gold','brick','tile'], ['Timber lodge','torch','wood','plank'], ['Ice caves','ice','crystal','flag'],
  ['Rainbow gate','mixed','stone','tile'], ['Toxic mine','poison','basalt','plank'], ['Red chapel','blood','brick','tile'],
].map(([name,light,walls,ground]) => ({ name, look:{ light, bright:1, walls, ground } }));

/** The six looks of the fighting passage, paler so that fighters read against them. Any room can wear them. */
export const PASSAGE_LOOKS = {
  keep:  { label:'Torchlit keep',  look:{ light:'#ff9a50', bright:1, walls:'brick', ground:'flag' } },
  vault: { label:'Frozen vault',   look:{ light:'#7accff', bright:1, walls:'stone', ground:'tile' } },
  geode: { label:'Violet geode',   look:{ light:'#b48aff', bright:1, walls:'crystal', ground:'earth' } },
  forge: { label:'Lava forge',     look:{ light:'#ff6a48', bright:1, walls:'basalt', ground:'lava' } },
  crypt: { label:'Moonlit crypt',  look:{ light:'#d4dfff', bright:1, walls:'stone', ground:'paver' } },
  mine:  { label:'Toxic mine',     look:{ light:'#9cf078', bright:1, walls:'wood', ground:'plank' } }
};
