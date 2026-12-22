/* Draws a world of elements into an <svg>. It reads the world and never changes it.
 *   const view = elementsView(world, svg);  world.step(1 / 60);  view.draw();
 */
import { ELEMENTS, gateOf } from '../core/elements.js';

// ── SVG view: one <g> per body, moved by transform ──
export function elementsView(world, svg) {
  const NS = 'http://www.w3.org/2000/svg';
  const make = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  svg.setAttribute('viewBox', `0 0 ${world.w} ${world.h}`);
  const L = ['fields', 'seeds', 'marks', 'bodies'].map(() => make('g', {}, svg));
  const nodes = new Map(), pools = { 1: [], 2: [] };
  const pool = (i, n, tag) => { while (pools[i].length < n) pools[i].push(make(tag, { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, L[i])); pools[i].forEach((e, k) => { if (k >= n) e.setAttribute('visibility', 'hidden'); }); return pools[i]; };
  return {
    focus: null,
    draw() {
      const alive = new Set(world.bodies);
      for (const [b, n] of nodes) if (!alive.has(b)) { n.g.remove(); n.field.remove(); nodes.delete(b); }
      for (const b of world.bodies) {
        const E = ELEMENTS[b.el]; let n = nodes.get(b);
        if (!n) {
          const field = make('circle', { fill: E.color, stroke: E.color, 'stroke-width': 1 }, L[0]);
          const g = make('g', { 'data-id': b.id }, L[3]);
          make('circle', { r: 13, fill: '#0a0f1c', stroke: E.color, 'stroke-width': 1.6 }, g);
          const life = make('circle', { r: 16.5, fill: 'none', stroke: E.color, 'stroke-width': 2, pathLength: 100, transform: 'rotate(-90)' }, g);
          const state = make('circle', { r: 20, fill: 'none', 'stroke-width': 2 }, g);
          make('path', { d: E.glyph, fill: 'none', stroke: E.color, 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', transform: 'translate(-9 -9) scale(.75)' }, g);
          n = { g, field, life, state }; nodes.set(b, n);
        }
        const faded = this.focus && this.focus !== b.el, size = 1 + (gateOf(b.level) - 1) * 0.1 + (b.rose || 0) * 0.25;
        n.g.setAttribute('transform', `translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) scale(${size.toFixed(2)})`);
        n.g.setAttribute('opacity', faded ? 0.8 : 1);
        n.life.setAttribute('stroke-dasharray', `${Math.max(0, b.hp).toFixed(0)} 100`);
        const st = b.frozen > 0 ? ['#ffffff', ''] : b.silence > 0 ? [ELEMENTS.void.color, '2 5'] : b.burn > 0 ? [ELEMENTS.fire.color, ''] : b.root > 0 ? [ELEMENTS.nature.color, '5 3'] : b.drench > 0 ? [ELEMENTS.water.color, '1 5'] : ['none', ''];
        n.state.setAttribute('stroke', st[0]); n.state.setAttribute('stroke-dasharray', st[1]);
        const on = b.silence <= 0 && b.frozen <= 0 && (b.el !== 'earth' || b.held) && b.el !== 'lightning';
        n.field.setAttribute('cx', b.x.toFixed(1)); n.field.setAttribute('cy', b.y.toFixed(1)); n.field.setAttribute('r', b.stats.reach.toFixed(1));
        n.field.setAttribute('fill-opacity', !on ? 0 : b.held ? 0.32 : faded ? 0.06 : 0.12); n.field.setAttribute('stroke-opacity', !on ? 0 : faded ? 0.25 : 0.5);
      }
      const seeds = pool(1, world.seeds.length, 'path');
      world.seeds.forEach((s, i) => { const e = seeds[i]; e.setAttribute('visibility', 'visible'); e.setAttribute('d', ELEMENTS.nature.glyph); e.setAttribute('stroke', ELEMENTS.nature.color); e.setAttribute('stroke-width', 2); e.setAttribute('opacity', Math.min(1, s.life / 3)); e.setAttribute('transform', `translate(${(s.x - 7).toFixed(1)} ${(s.y - 7).toFixed(1)}) scale(.6)`); });
      const marks = pool(2, world.marks.length, 'path');
      world.marks.forEach((m, i) => { const e = marks[i], k = m.life / m.full; e.setAttribute('visibility', 'visible'); e.setAttribute('d', m.d); e.setAttribute('stroke', ELEMENTS[m.el].color); e.setAttribute('stroke-width', m.width); e.setAttribute('opacity', k.toFixed(2)); });
    },
    destroy() { L.forEach(g => g.remove()); nodes.clear(); }
  };
}
