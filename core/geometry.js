/* The angle maths. Two angles of one polygon do two jobs:
 *   the inside angle decides how a room FEELS: a triangle (60°) is vast, an octagon (135°) is tight
 *   the outside angle decides where corridors run
 */

export const TAU = Math.PI * 2;
export const D2R = Math.PI / 180;

// ── Polygon math ─────────────────────────────────────────────────
export const intAngle  = n => (n-2)*180/n;
export const extAngle  = n => 360/n;
export const isAcute   = n => intAngle(n) < 90;   // triangle only: 60°
export const isObtuse  = n => intAngle(n) > 90;   // n≥5: 108°+
export const isRight   = n => Math.abs(intAngle(n)-90) < 1; // square: exactly 90°

// Interior angle → distortion scale for 3D room
// acute (small int angle) → EXPAND (scale > 1)
// obtuse (large int angle) → COMPRESS (scale < 1)
export function distortionScale(n) {
  const ia = intAngle(n);
  // Map 60°→180° to 2.2→0.4 (inverted: smaller angle = bigger room)
  return 0.4 + (180 - ia) / (180 - 60) * 1.8;
}

// Distortion color for SVG overlay
export function distortionColor(n) {
  const ia = intAngle(n);
  if (ia < 90)  return '#8a60e0'; // acute → aura (expansion)
  if (ia > 90)  return '#c8941a'; // obtuse → gold (compression)
  return '#2a9e6a';                // right → moss (neutral)
}

export function distortionLabel(n) {
  const ia = intAngle(n);
  if (ia < 90)  return 'EXPANDED';
  if (ia > 90)  return 'COMPRESSED';
  return 'NEUTRAL';
}

// Polygon vertices centred at origin, radius r, start angle startRad
export function polyVerts(n, cx, cy, r, startRad) {
  const v = [];
  for (let i=0; i<n; i++) {
    const a = startRad + (TAU/n)*i;
    v.push({ x: cx + r*Math.cos(a), y: cy + r*Math.sin(a) });
  }
  return v;
}

// Exterior angle rays from anchor
export function anchorRays(n, startDeg) {
  const step = extAngle(n);
  return Array.from({length:n}, (_,i) => {
    const deg = startDeg + step*i;
    const rad = deg * D2R;
    return { dx: Math.cos(rad), dy: Math.sin(rad), deg, i };
  });
}

// Ray-ray intersection
export function rayX(oA, dA, oB, dB) {
  const den = dA.dx*(-dB.dy) - dA.dy*(-dB.dx);
  if (Math.abs(den) < 1e-9) return null;
  const ddx = oB.x-oA.x, ddy = oB.y-oA.y;
  const t = (ddx*(-dB.dy) - ddy*(-dB.dx)) / den;
  const s = (ddx*(-dA.dy) - ddy*(-dA.dx)) / den;
  if (t < 10 || s < 10) return null;
  return { x: oA.x + t*dA.dx, y: oA.y + t*dA.dy, t, s };
}

export function pdist(a,b) { return Math.hypot(a.x-b.x, a.y-b.y); }

export function mergeNodes(nodes, thresh=20) {
  const out = [];
  for (const n of nodes) {
    let found = null;
    for (const m of out) { if (pdist(n,m) < thresh) { found=m; break; } }
    if (found) {
      found.x = (found.x+n.x)/2; found.y = (found.y+n.y)/2;
      found.weight = (found.weight||1)+1;
      // blend anchor associations
    } else out.push({...n, weight:1});
  }
  return out;
}
