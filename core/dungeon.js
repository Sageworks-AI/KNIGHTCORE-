/* Makes a dungeon map from a seed. Anchors are polygons; where their rays cross there is a room.
 *   const { anchors, nodes, edges, W, H } = buildField(43);    // nodes are rooms, edges are corridors
 */
import { anchorRays, distortionColor, distortionLabel, distortionScale, extAngle, intAngle, mergeNodes, pdist, rayX } from './geometry.js';
import { mkRng } from './rng.js';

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

export function buildField(seed) {
  const rng = mkRng(seed);
  const W=480, H=580, MARGIN=55;

  const nAnchors = 4 + Math.floor(rng()*4); // 4..7
  const anchors = [];
  for (let i=0; i<nAnchors; i++) {
    const n = 3 + Math.floor(rng()*6); // 3..8 sides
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
  nodes.forEach((nd,i) => {
    nd.id = i;
    // Inherit dominant anchor's distortion
    const A = anchors[nd.anchorA||0];
    nd.distScale = A.distScale;
    nd.distColor = A.distColor;
    nd.distLabel = A.distLabel;
    nd.interior  = A.interior;
    nd.exterior  = A.exterior;
    nd.n         = A.n;
    nd.name      = A.name + ' ' + (i+1);
  });

  // Edges
  const edges=[], edgeSet=new Set();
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
        if (!edgeSet.has(k)) { edgeSet.add(k); edges.push({from:i,to:j}); }
      }
    }
  }
  // Nearest-neighbor fallback
  for (let i=0; i<nodes.length; i++) {
    const sorted = nodes.map((n,j)=>({j,d:pdist(nodes[i],n)}))
      .filter(x=>x.j!==i).sort((a,b)=>a.d-b.d).slice(0,2);
    for (const nb of sorted) {
      const k=`${Math.min(i,nb.j)}-${Math.max(i,nb.j)}`;
      if (!edgeSet.has(k)&&nb.d<200) { edgeSet.add(k); edges.push({from:i,to:nb.j,soft:true}); }
    }
  }

  return { anchors, nodes, edges, rawNodes, W, H };
}
