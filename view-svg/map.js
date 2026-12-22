/* Draws a dungeon map from outside, into an <svg>. It reads the field and never changes it.
 *   drawMap(svg, buildField(43), { active:0, onPick:id => {} });
 * angles, vectors and distort switch the helper lines. Calling it again draws the whole map afresh.
 */
import { D2R, polyVerts } from '../core/geometry.js';
import { cornersOf, doorAt, doorTo, stretches, wallsOf } from '../core/room.js';

const FILTERS = `
  <filter id="fx-glow-a">
    <feGaussianBlur stdDeviation="3" result="b"/>
    <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <filter id="fx-glow-b">
    <feGaussianBlur stdDeviation="7" result="b"/>
    <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <filter id="fx-blur">
    <feGaussianBlur stdDeviation="2"/>
  </filter>`;

export function drawMap(svg, field, { angles = true, vectors = true, distort = false, active = -1, onPick, onHover, onMove, onLeave } = {}) {
  const { anchors, rooms, corridors, W, H } = field;
  if (!svg.querySelector('.map-root')) svg.innerHTML = `<defs>${FILTERS}</defs><g class="map-root"></g>`;
  const root = svg.querySelector('.map-root'), defs = svg.querySelector('defs');
  root.innerHTML = '';

  // Clear old gradients
  defs.querySelectorAll('.dynamic-grad').forEach(e=>e.remove());

  function el(tag, attrs={}, parent=root) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k,v] of Object.entries(attrs)) e.setAttribute(k,String(v));
    if (parent) parent.appendChild(e);
    return e;
  }
  function txt(parent, str, attrs={}) {
    const t = el('text', attrs, parent);
    t.textContent = str; return t;
  }

  // Background
  el('rect',{width:W,height:H,fill:'#06050a'});

  // Subtle dot grid
  const gridG = el('g',{opacity:'0.07'});
  for (let gx=20;gx<W;gx+=24) for (let gy=20;gy<H;gy+=24)
    el('circle',{cx:gx,cy:gy,r:'0.7',fill:'#6a5a8a'},gridG);

  // ── Rays (phase 2)
  const rayG = el('g',{id:'rays',opacity:'0.35'});
  for (const anch of anchors) {
    for (const ray of anch.rays) {
      const ox=anch.cx, oy=anch.cy;
      let tMax=1200;
      if (ray.dx>1e-6) tMax=Math.min(tMax,(W-ox)/ray.dx);
      if (ray.dx<-1e-6) tMax=Math.min(tMax,(0-ox)/ray.dx);
      if (ray.dy>1e-6) tMax=Math.min(tMax,(H-oy)/ray.dy);
      if (ray.dy<-1e-6) tMax=Math.min(tMax,(0-oy)/ray.dy);
      const ex=(ox+ray.dx*tMax).toFixed(1), ey=(oy+ray.dy*tMax).toFixed(1);

      const gid=`rg-${anch.id}-${ray.i}`;
      const grad = document.createElementNS('http://www.w3.org/2000/svg','linearGradient');
      grad.setAttribute('id',gid); grad.setAttribute('class','dynamic-grad');
      grad.setAttribute('x1',ox); grad.setAttribute('y1',oy);
      grad.setAttribute('x2',ex); grad.setAttribute('y2',ey);
      grad.setAttribute('gradientUnits','userSpaceOnUse');
      const s0=document.createElementNS('http://www.w3.org/2000/svg','stop');
      s0.setAttribute('offset','0%'); s0.setAttribute('stop-color',anch.pal.ray); s0.setAttribute('stop-opacity','1');
      const s1=document.createElementNS('http://www.w3.org/2000/svg','stop');
      s1.setAttribute('offset','100%'); s1.setAttribute('stop-color',anch.pal.ray); s1.setAttribute('stop-opacity','0');
      grad.appendChild(s0); grad.appendChild(s1); defs.appendChild(grad);

      el('line',{x1:ox,y1:oy,x2:ex,y2:ey,stroke:`url(#${gid})`,'stroke-width':'0.9'},rayG);
    }
  }

  // ── Corridors, from door to door
  const at = (r, door) => { const p = doorAt(r, door, r.outer/r.radius); return { x:(r.x+p.x).toFixed(1), y:(r.y+p.z).toFixed(1) }; };
  const edgeG = el('g',{id:'edges'});
  for (const c of corridors) if (!c.through) {
    const a = rooms[c.from], b = rooms[c.to], p = at(a, doorTo(a,b.id)), q = at(b, doorTo(b,a.id)), line = { x1:p.x, y1:p.y, x2:q.x, y2:q.y };
    el('line',{...line,stroke:'#000','stroke-width':c.soft?'2':'4',opacity:'0.5'},edgeG);
    el('line',{...line,stroke:c.soft?'#6a5a92':'#7a6aa8','stroke-width':c.soft?'0.8':'1.8','stroke-dasharray':c.soft?'4,5':'none',opacity:'0.8'},edgeG);
  }

  // ── Rooms: the same outline and the same doors as inside
  const nodeG = el('g',{id:'nodes'});
  for (const nd of rooms) {
    const g = el('g',{class:'node',style:'cursor:pointer'},nodeG), col = nd.tint, r = nd.outer, k = r/nd.radius;
    const outline = grow => cornersOf(nd,k*grow).map(v => `${(nd.x+v.x).toFixed(1)},${(nd.y+v.z).toFixed(1)}`).join(' ');

    // Glow, and a wide place to tap
    el('circle',{cx:nd.x.toFixed(1),cy:nd.y.toFixed(1),r:Math.max(14,r*1.5).toFixed(1),fill:col,opacity:'0.1',filter:'url(#fx-glow-b)'},g);
    // Floor
    el('polygon',{points:outline(1),fill:'#0b0912'},g);
    el('polygon',{points:outline(1),fill:col,opacity:'0.3'},g);
    // Walls, open where the doors are
    wallsOf(nd).forEach((w,i) => { for (const [from,to] of stretches(nd,w,i)) {
      const p = t => [nd.x+(w.a.x+w.ex*t)*k, nd.y+(w.a.z+w.ez*t)*k].map(v => v.toFixed(1)), [x1,y1] = p(from), [x2,y2] = p(to);
      el('line',{x1,y1,x2,y2,stroke:col,'stroke-width':'1.8','stroke-linecap':'round'},g);
    } });

    // Debug: angle labels
    if (angles) {
      txt(g, nd.sides+'∠', {
        x:(nd.x).toFixed(1), y:(nd.y-r-4).toFixed(1),
        'text-anchor':'middle','font-family':'Share Tech Mono,monospace',
        'font-size':'6.5', fill:col, opacity:'0.9',
      });
    }

    // Active highlight
    if (nd.id === active) {
      el('polygon',{points:outline(1.4),fill:'none',stroke:col,'stroke-width':'1.5',opacity:'0.9',filter:'url(#fx-glow-a)'},g);
    }

    if (onHover) g.addEventListener('mouseenter', e => onHover(nd, e));
    if (onMove) g.addEventListener('mousemove', onMove);
    if (onLeave) g.addEventListener('mouseleave', onLeave);
    if (onPick) g.addEventListener('click', () => onPick(nd.id));
  }

  // ── Anchors (ghost polygon origins)
  const anchG = el('g',{id:'anchors',opacity:'0.6'});
  for (const anch of anchors) {
    const g = el('g',{},anchG);
    el('circle',{cx:anch.cx.toFixed(1),cy:anch.cy.toFixed(1),r:'14',
      fill:'none',stroke:anch.pal.ring,'stroke-width':'0.8',opacity:'0.5',filter:'url(#fx-glow-a)'},g);
    el('circle',{cx:anch.cx.toFixed(1),cy:anch.cy.toFixed(1),r:'3',
      fill:anch.pal.ring,opacity:'0.7'},g);

    if (angles) {
      // Ghost polygon outline
      const verts = polyVerts(anch.n, anch.cx, anch.cy, anch.radius, anch.startDeg*D2R);
      const pts = verts.map(v=>`${v.x.toFixed(1)},${v.y.toFixed(1)}`).join(' ');
      el('polygon',{points:pts,fill:'none',stroke:anch.pal.ring,
        'stroke-width':'0.5',opacity:'0.18','stroke-dasharray':'3,4'},g);
      txt(g, anch.n+'', {
        x:anch.cx.toFixed(1), y:(anch.cy-18).toFixed(1),
        'text-anchor':'middle','font-family':'Cinzel,serif',
        'font-size':'7',fill:anch.pal.ring,opacity:'0.7',
      });
    }

    // Exterior angle vectors
    if (vectors) {
      for (const ray of anch.rays) {
        const ex2=(anch.cx+ray.dx*30).toFixed(1), ey2=(anch.cy+ray.dy*30).toFixed(1);
        el('line',{x1:anch.cx.toFixed(1),y1:anch.cy.toFixed(1),x2:ex2,y2:ey2,
          stroke:anch.pal.ring,'stroke-width':'1.2',opacity:'0.5',
          'marker-end':'none'},g);
        // Arrowhead dot
        el('circle',{cx:ex2,cy:ey2,r:'1.2',fill:anch.pal.ring,opacity:'0.6'},g);
      }
    }

    // Distortion indicator
    if (distort) {
      el('circle',{cx:anch.cx.toFixed(1),cy:anch.cy.toFixed(1),
        r:(anch.radius*anch.distScale*0.4).toFixed(1),
        fill:anch.distColor,opacity:'0.08',filter:'url(#fx-glow-b)'},g);
    }
  }
}
