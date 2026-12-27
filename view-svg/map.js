/* Draws a dungeon map from outside, into an <svg>. It reads the field and never changes it.
 *   drawMap(svg, buildField(43), { active:0, onPick:id => {} });
 * Rooms that drift are followed by moveMap(svg), which is cheap enough for every frame.
 * With a plan (floors.js) a corridor has the shape of its passage (passages.js), the same as on foot. Without one it is a curve from door to door.
 * markMap(svg, id) moves the frame round the active room, and draws nothing else again.
 * cleared(id) says which rooms are cleared (core/waypoints.js). They have the mark on their floor, and moveMap adds it when a room is won.
 * angles, vectors and distort switch the helper lines. Without them it is the finished picture. Calling it again draws the whole map afresh.
 */
import { D2R, polyVerts } from '../core/geometry.js';
import { mkRng } from '../core/rng.js';
import { onMapOf, passageOf } from '../core/passages.js';
import { FLOOR, cornersOf, wayBetween } from '../core/room.js';
import { markOf } from '../core/waypoints.js';
import { roomSvg } from './room.js';

const EDGE = 44;                   // room around the page for rooms that stand at its edge

// Pictures are kept until the room's look changes
const kept = new WeakMap();
function picture(room) {
  const key = JSON.stringify([room.look, room.doors, room.outer, room.roof, room.objects, room.traps]); let had = kept.get(room);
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

export function drawMap(svg, field, { angles = false, vectors = false, distort = false, plan = null, cleared = null, active = -1, onPick, onHover, onMove, onLeave } = {}) {
  const { anchors, rooms, corridors, W, H, ox:X = 0, oy:Y = 0 } = field;
  // a field may be one page of many (core/growth.js): then its corridors name rooms by their place in field.all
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
  svg.setAttribute('viewBox',`${X-EDGE} ${Y-EDGE} ${W+EDGE*2} ${H+EDGE*2}`);
  el('rect',{x:X-EDGE*9,y:Y-EDGE*9,width:W+EDGE*18,height:H+EDGE*18,fill:'#07060c'});
  const rng = mkRng(field.seed*31+7), chips = ['','','']; for (let i=0;i<900;i++) { const x=X+rng()*(W+EDGE*8)-EDGE*4, y=Y+rng()*(H+EDGE*8)-EDGE*4, a=rng()*6.3, r=1.5+rng()*5; chips[i%3] += `M${x.toFixed(1)} ${y.toFixed(1)}l${(Math.cos(a)*r).toFixed(1)} ${(Math.sin(a)*r).toFixed(1)}`; }
  chips.forEach((d,i) => el('path',{d,stroke:['#15121f','#1a1626','#100e18'][i],'stroke-width':[1.6,0.9,2.6][i],'stroke-linecap':'round'}));

  // ── Rays, one of the helper lines
  const rayG = el('g',{id:'rays',opacity:'0.35'});
  if (angles || vectors) for (const anch of anchors) {
    for (const ray of anch.rays) {
      const ox=anch.cx, oy=anch.cy;
      let tMax=1200;
      if (ray.dx>1e-6) tMax=Math.min(tMax,(X+W-ox)/ray.dx);
      if (ray.dx<-1e-6) tMax=Math.min(tMax,(X-ox)/ray.dx);
      if (ray.dy>1e-6) tMax=Math.min(tMax,(Y+H-oy)/ray.dy);
      if (ray.dy<-1e-6) tMax=Math.min(tMax,(Y-oy)/ray.dy);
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
  const edgeG = el('g',{id:'edges',fill:'none','stroke-linejoin':'round'}), ways = corridors.filter(c => !c.through).map(c => ({ c, lines:[] }));
  for (const [soft, layers] of [[true, [['#050408',4.4],['#1d1927',3.2],['#37314a',2.2,'2.6,0.7']]], [false, [['#050408',7],['#2a2536',5.4],['#6a6379',3.8,'3.4,0.8'],['#827a92',1.5,'3.4,0.8']]]])
    for (const [stroke,width,dash] of layers) for (const { c, lines } of ways) if (!!c.soft===soft) lines.push(el('path',{stroke,'stroke-width':width,'stroke-dasharray':dash||'none'},edgeG));

  // ── Rooms, as they look inside
  const nodeG = el('g',{id:'nodes'}), places = [];
  for (const nd of rooms) {
    const g = el('g',{class:'node',style:'cursor:pointer'},nodeG), col = nd.tint, r = nd.outer;
    el('circle',{r:Math.max(14,r).toFixed(1),fill:'transparent'},g);   // a wide place to tap
    const inner = el('g',{},g); inner.innerHTML = picture(nd); places.push({ room:nd, g, inner, doors:nd.doors });   // drawn around (0, 0), and put in place by moveMap

    // Debug: angle labels
    if (angles) {
      txt(g, nd.sides+'∠', {
        x:0, y:(-r-4).toFixed(1),
        'text-anchor':'middle','font-family':'Share Tech Mono,monospace',
        'font-size':'8', fill:col, stroke:'#07060c', 'stroke-width':'2', 'paint-order':'stroke',
      });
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
  shown.set(svg, { rooms:field.all || rooms, plan, cleared, ways, places }); markMap(svg, active); moveMap(svg);
}

const shown = new WeakMap();
/** Show which room is the one on show, without drawing the map again. */
export function markMap(svg, active) {
  const m = shown.get(svg); if (!m) return; m.ring?.remove(); m.ring = null; const at = m.places.find(p => p.room.id === active); if (!at) return;
  const nd = at.room, k = nd.outer / nd.radius * 1.2; m.ring = document.createElementNS('http://www.w3.org/2000/svg', 'polygon'); for (const [k1, v1] of Object.entries({ points:cornersOf(nd, k).map(v => `${v.x.toFixed(1)},${v.z.toFixed(1)}`).join(' '), fill:'none', stroke:'#f0c840', 'stroke-width':'1.4', 'stroke-linejoin':'round', filter:'url(#fx-glow-a)' })) m.ring.setAttribute(k1, v1); at.g.append(m.ring);
}
/** The mark of a cleared room, over its floor: light on dark, with the sides running on past their corners. */
function waymark(p) {
  const { room } = p, k = room.outer * FLOOR / room.radius, d = markOf(room).map(l => 'M' + l.map(([x, z]) => `${(x * k).toFixed(2)} ${(z * k).toFixed(2)}`).join('L')).join(''), g = p.mark = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'cleared'); g.setAttribute('pointer-events', 'none');
  g.innerHTML = `<path d="${d}" fill="none" stroke="#07060c" stroke-width="2.3" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#c9f2e6" stroke-width="1.1" stroke-linecap="round"/>`; p.inner.after(g);
}
/** Put the rooms of a drawn map where they are now, and stretch the corridors to follow. Nothing is drawn afresh but a room whose doors have moved. */
export function moveMap(svg) {
  const { rooms, plan, cleared, ways, places } = shown.get(svg);
  for (const p of places) {
    p.g.setAttribute('transform', `translate(${p.room.x.toFixed(2)} ${p.room.y.toFixed(2)})`);
    if (p.doors !== p.room.doors) { p.doors = p.room.doors; p.inner.innerHTML = picture(p.room); }
    if (!p.mark && cleared?.(p.room.id)) waymark(p);
  }
  if (plan) for (const w of ways) {
    const a = rooms[w.c.from], b = rooms[w.c.to], at = [a.x, a.y, b.x, b.y].map(v => Math.round(v * 20)).join(); if (w.at === at && w.a === a.doors && w.b === b.doors) continue;                              // nobody has moved
    const x = b.x - a.x, y = b.y - a.y; if (w.a !== a.doors || w.b !== b.doors || Math.hypot(x - w.x, y - w.y) > 3) Object.assign(w, { p:passageOf({ plan, rooms }, w.c), a:a.doors, b:b.doors, x, y }); w.at = at;      // a new shape only when they have gone a way. Its ends are always on the doors
    const M = onMapOf(rooms, w.p), d = (w.p.twin ? [0, 1] : [0]).map(n => 'M' + M.way(n).map(q => q[0].toFixed(2) + ' ' + q[1].toFixed(2)).join('L')).join(''); for (const l of w.lines) l.setAttribute('d', d);
  } else for (const { c, lines } of ways) { const [a,b,e,f] = wayBetween(rooms[c.from], rooms[c.to]).map(p => p.map(v => v.toFixed(2)).join(' ')); for (const l of lines) l.setAttribute('d', `M${a}C${b} ${e} ${f}`); }
}
