/* Makes a dungeon map from a seed. Anchors are polygons; where their rays cross there is a room.
 *   const { anchors, rooms, corridors, W, H } = buildField(43);    // rooms are the records of room.js
 * corridors: [{ from, to, soft, joined, through }]. soft: a side way. joined: added so that no room is cut off.
 *            through: it runs through a nearer room on the same ray, so it has no door of its own.
 */
import { anchorRays, distortionColor, distortionLabel, distortionScale, extAngle, intAngle, isAcute, mergeNodes, pdist, rayX } from './geometry.js';
import { lookFor } from './looks.js';
import { mkRng } from './rng.js';
import { makeRoom, placeDoors } from './room.js';

/** One map unit in metres, when the whole dungeon is seen in 3D. */
export const MAP_K = 0.16;
/** The dungeon ends this far outside the page, in map units, so a room may stand at the page's edge. */
export const RIM = 44;

const ANCHOR_PALETTE = [
  { ray:'#5a3a9e', ring:'#8a60e0' },
  { ray:'#8a5a00', ring:'#c8941a' },
  { ray:'#1a4a6a', ring:'#4a8aae' },
  { ray:'#3a1a6a', ring:'#7a4ace' },
  { ray:'#1a4a2a', ring:'#3a9a5a' },
  { ray:'#6a1a1a', ring:'#ae4a3a' },
  { ray:'#4a3a00', ring:'#9a8020' },
];

const ROOM_NAMES = ['Vestibule','Antechamber','Sanctum','Nexus','Vault','Keep','Crypt','Reliquary','Observatory','Forge'];

/** sides: the numbers of sides its anchors may have, and so its rooms. Without it, any from 3 to 8. */
export function buildField(seed, sides = [3, 4, 5, 6, 7, 8]) {
  const rng = mkRng(seed);
  const W=480, H=580, MARGIN=55;

  const nAnchors = 4 + Math.floor(rng()*4); // 4..7
  const anchors = [];
  for (let i=0; i<nAnchors; i++) {
    const n = sides[Math.floor(rng()*sides.length)];
    const cx = MARGIN + rng()*(W-2*MARGIN);
    const cy = MARGIN + rng()*(H-2*MARGIN);
    const startDeg = rng()*360;
    const pal = ANCHOR_PALETTE[i%ANCHOR_PALETTE.length];
    anchors.push({
      id:i, n, cx, cy, startDeg,
      rays: anchorRays(n, startDeg),
      interior: intAngle(n),
      exterior: extAngle(n),
      distScale: distortionScale(n),
      distColor: distortionColor(n),
      distLabel: distortionLabel(n),
      pal,
      name: ROOM_NAMES[i%ROOM_NAMES.length],
      radius: 28 + rng()*18,
    });
  }

  // Ray intersections
  const rawNodes = [];
  for (let ai=0; ai<anchors.length; ai++) {
    const A = anchors[ai];
    for (let ri=0; ri<A.rays.length; ri++) {
      const oA = {x:A.cx, y:A.cy};
      for (let bi=ai+1; bi<anchors.length; bi++) {
        const B = anchors[bi];
        for (let rj=0; rj<B.rays.length; rj++) {
          const oB = {x:B.cx, y:B.cy};
          const pt = rayX(oA, A.rays[ri], oB, B.rays[rj]);
          if (!pt) continue;
          if (pt.x<10||pt.x>W-10||pt.y<10||pt.y>H-10) continue;
          rawNodes.push({
            x:pt.x, y:pt.y,
            anchorA:ai, rayA:ri,
            anchorB:bi, rayB:rj,
          });
        }
      }
    }
  }

  const nodes = mergeNodes(rawNodes, 24);

  // Edges
  const corridors=[], edgeSet=new Set();
  for (let i=0; i<nodes.length; i++) {
    for (let j=i+1; j<nodes.length; j++) {
      const a=nodes[i], b=nodes[j];
      const share =
        (a.anchorA===b.anchorA&&a.rayA===b.rayA)||
        (a.anchorA===b.anchorB&&a.rayA===b.rayB)||
        (a.anchorB===b.anchorA&&a.rayB===b.rayA)||
        (a.anchorB===b.anchorB&&a.rayB===b.rayB);
      if (share) {
        const k=`${Math.min(i,j)}-${Math.max(i,j)}`;
        if (!edgeSet.has(k)) { edgeSet.add(k); corridors.push({from:i,to:j}); }
      }
    }
  }
  // Nearest neighbours
  for (let i=0; i<nodes.length; i++) {
    const sorted = nodes.map((n,j)=>({j,d:pdist(nodes[i],n)}))
      .filter(x=>x.j!==i).sort((a,b)=>a.d-b.d).slice(0,2);
    for (const nb of sorted) {
      const k=`${Math.min(i,nb.j)}-${Math.max(i,nb.j)}`;
      if (!edgeSet.has(k)&&nb.d<200) { edgeSet.add(k); corridors.push({from:i,to:nb.j,soft:true}); }
    }
  }

  joinUp(nodes, corridors);
  markThrough(nodes, corridors);

  const rooms = nodes.map((nd,i) => {
    const near = Math.min(...nodes.map((o,j) => j===i ? 99/MAP_K : pdist(nd,o))), A = anchors[nd.anchorA];
    return makeRoom({ sides:A.n, id:i, name:A.name + ' ' + (i+1), x:nd.x, y:nd.y, weight:nd.weight, look:lookFor(seed, i), seed:seed*17 + i*101,
      outer:Math.min((isAcute(A.n) ? 6.8 : 5)/MAP_K, near*0.46) });
  });
  for (const r of rooms) r.doors = placeDoors(r, corridors.filter(c => !c.through && (c.from===r.id || c.to===r.id)).map(c => {
    const o = rooms[c.from===r.id ? c.to : c.from]; return { to:o.id, dx:o.x-r.x, dz:o.y-r.y, soft:c.soft };
  }));

  return { seed, anchors, rooms, corridors, W, H };
}

const sharesRay = (a, b) => [[a.anchorA,a.rayA],[a.anchorB,a.rayB]].filter(p => (p[0]===b.anchorA && p[1]===b.rayA) || (p[0]===b.anchorB && p[1]===b.rayB));

/** Rooms no corridor reaches are joined to the nearest room on the other side, until all of them can be reached. */
function joinUp(nodes, corridors) {
  for (;;) {
    const seen = reachable(nodes.length, corridors); if (seen.size===nodes.length) return;
    let best = null;
    for (const i of seen) for (let j=0; j<nodes.length; j++) if (!seen.has(j)) { const d = pdist(nodes[i],nodes[j]); if (!best || d<best.d) best = { d, from:Math.min(i,j), to:Math.max(i,j) }; }
    corridors.push({ from:best.from, to:best.to, soft:true, joined:true });
  }
}

/** A corridor along a ray that runs past a nearer room on the same ray goes through that room, and needs no door of its own. */
function markThrough(nodes, corridors) {
  const joined = new Set(corridors.map(c => c.from + '-' + c.to)), has = (i,j) => joined.has(Math.min(i,j) + '-' + Math.max(i,j));
  for (const c of corridors) {
    const a = nodes[c.from], b = nodes[c.to], D = pdist(a,b), rays = sharesRay(a,b); if (!rays.length) continue;
    if (nodes.some((k,i) => k!==a && k!==b && has(c.from,i) && has(i,c.to) && rays.some(r => sharesRay(a,k).some(q => q[0]===r[0] && q[1]===r[1])) && pdist(a,k)<D && pdist(b,k)<D)) c.through = true;
  }
}

/** The ids that can be reached from the first room. links: [{ from, to }]. */
export function reachable(count, links) {
  const next = Array.from({ length:count }, () => []); for (const { from, to } of links) { next[from].push(to); next[to].push(from); }
  const seen = new Set(count ? [0] : []), left = [...seen];
  while (left.length) for (const j of next[left.pop()]) if (!seen.has(j)) { seen.add(j); left.push(j); }
  return seen;
}
