/* Draws a dungeon map from outside, into an <svg>. It reads the field and never changes it.
 *   drawMap(svg, buildField(43), { active:0, onPick:id => {} });
 * angles, vectors and distort switch the helper lines. Without them it is the finished picture. Calling it again draws the whole map afresh.
 */
import { D2R, polyVerts } from '../core/geometry.js';
import { mkRng } from '../core/rng.js';
import { cornersOf, doorAt, doorTo } from '../core/room.js';
import { roomSvg } from './room.js';

const EDGE = 44;                   // room around the page for rooms that stand at its edge

// Pictures are kept until the room's look changes
const kept = new WeakMap();
function picture(room) {
  const key = JSON.stringify([room.look, room.doors, room.outer]); let had = kept.get(room);
  if (!had || had.key !== key) kept.set(room, had = { key, svg:roomSvg(room) });
  return had.svg;
}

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

export function drawMap(svg, field, { angles = false, vectors = false, distort = false, active = -1, onPick, onHover, onMove, onLeave } = {}) {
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

  // Bedrock: the dark, and the chisel marks in it
  svg.setAttribute('viewBox',`${-EDGE} ${-EDGE} ${W+EDGE*2} ${H+EDGE*2}`);
  el('rect',{x:-EDGE*9,y:-EDGE*9,width:W+EDGE*18,height:H+EDGE*18,fill:'#07060c'});
  const rng = mkRng(field.seed*31+7), chips = ['','','']; for (let i=0;i<900;i++) { const x=rng()*(W+EDGE*8)-EDGE*4, y=rng()*(H+EDGE*8)-EDGE*4, a=rng()*6.3, r=1.5+rng()*5; chips[i%3] += `M${x.toFixed(1)} ${y.toFixed(1)}l${(Math.cos(a)*r).toFixed(1)} ${(Math.sin(a)*r).toFixed(1)}`; }
  chips.forEach((d,i) => el('path',{d,stroke:['#15121f','#1a1626','#100e18'][i],'stroke-width':[1.6,0.9,2.6][i],'stroke-linecap':'round'}));

  // ── Rays, one of the helper lines
  const rayG = el('g',{id:'rays',opacity:'0.35'});
  if (angles || vectors) for (const anch of anchors) {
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
  const edgeG = el('g',{id:'edges','stroke-linecap':'butt'});
  const ways = corridors.filter(c => !c.through).map(c => { const a = rooms[c.from], b = rooms[c.to], p = at(a, doorTo(a,b.id)), q = at(b, doorTo(b,a.id)); return { c, x1:p.x, y1:p.y, x2:q.x, y2:q.y }; });
  for (const [soft, layers] of [[true, [['#050408',4.4],['#1d1927',3.2],['#37314a',2.2,'2.6,0.7']]], [false, [['#050408',7],['#2a2536',5.4],['#6a6379',3.8,'3.4,0.8'],['#827a92',1.5,'3.4,0.8']]]])
    for (const [stroke,width,dash] of layers) for (const { c, ...line } of ways) if (!!c.soft===soft) el('line',{...line,stroke,'stroke-width':width,'stroke-dasharray':dash||'none'},edgeG);

  // ── Rooms, as they look inside
  const nodeG = el('g',{id:'nodes'});
  for (const nd of rooms) {
    const g = el('g',{class:'node',style:'cursor:pointer'},nodeG), col = nd.tint, r = nd.outer;
    const outline = grow => cornersOf(nd,r/nd.radius*grow).map(v => `${(nd.x+v.x).toFixed(1)},${(nd.y+v.z).toFixed(1)}`).join(' ');
    el('circle',{cx:nd.x.toFixed(1),cy:nd.y.toFixed(1),r:Math.max(14,r).toFixed(1),fill:'transparent'},g);   // a wide place to tap
    el('g',{transform:`translate(${nd.x.toFixed(1)} ${nd.y.toFixed(1)})`},g).innerHTML = picture(nd);

    // Debug: angle labels
    if (angles) {
      txt(g, nd.sides+'∠', {
        x:(nd.x).toFixed(1), y:(nd.y-r-4).toFixed(1),
        'text-anchor':'middle','font-family':'Share Tech Mono,monospace',
        'font-size':'8', fill:col, stroke:'#07060c', 'stroke-width':'2', 'paint-order':'stroke',
      });
    }

    // Active highlight
    if (nd.id === active) {
      el('polygon',{points:outline(1.2),fill:'none',stroke:'#f0c840','stroke-width':'1.4','stroke-linejoin':'round',filter:'url(#fx-glow-a)'},g);
    }

    if (onHover) g.addEventListener('mouseenter', e => onHover(nd, e));
    if (onMove) g.addEventListener('mousemove', onMove);
    if (onLeave) g.addEventListener('mouseleave', onLeave);
    if (onPick) g.addEventListener('click', () => onPick(nd.id));
  }

  // ── Anchors (ghost polygon origins)
  const anchG = el('g',{id:'anchors',opacity:'0.6'});
  if (angles || vectors || distort) for (const anch of anchors) {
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
