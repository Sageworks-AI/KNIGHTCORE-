/* The world the elements act in: bodies that roam, collide, burn, freeze, fall and return.
 *
 *   const world = createWorld({ w: 960, h: 540, chaos: 0.3, seed: 7 });
 *   world.add('fire', { x: 200, y: 200, level: 13 });
 *   world.step(1 / 60);  world.bodies; world.seeds; world.marks;    // state to draw
 */
import { ELEMENTS, STATS, LEVELS, PER_GATE, METRE as M, gateOf, dist, affinity, aptitude } from './elements.js';
import { mix, STEP } from './rng.js';

export class World {
  constructor({ w = 960, h = 540, chaos = 0.3, seed = 1 } = {}) {
    Object.assign(this, { w, h, chaos, bodies: [], seeds: [], marks: [], fallen: [], time: 0, ids: 0, s: seed >>> 0 || 1 });
  }
  rand() { return mix(this.s += STEP); }
  /** Chaos is how far any number may stray: up to 40% either way, the codex's Unstable Core. */
  roll(n) { return n * (1 + (this.rand() * 2 - 1) * 0.4 * this.chaos); }
  keep(p) { return { x: Math.max(16, Math.min(this.w - 16, p.x)), y: Math.max(16, Math.min(this.h - 16, p.y)) }; }

  add(el, o = {}) {
    if (!ELEMENTS[el]) throw new Error('Unknown element: ' + el);
    const p = this.keep({ x: o.x ?? this.rand() * this.w, y: o.y ?? this.rand() * this.h });
    const b = { id: ++this.ids, el, x: p.x, y: p.y, vx: 0, vy: 0, dir: this.rand() * 6.283, level: 1, fuel: 0, core: { ...STATS, ...o.core }, hp: 100, max: 100,
      wait: this.rand() * 2, phase: this.rand() * 8, held: false, burn: 0, burnBy: null, drench: 0, cold: 0, frozen: 0, stagger: 0, silence: 0, root: 0, drag: 0 };
    b.level = Math.max(1, Math.min(LEVELS, Math.round(o.level ?? 1)));
    b.stats = ELEMENTS[el].scale.at(b.level, b, this);
    this.bodies.push(b);
    return b;
  }

  near(a, r) { return this.bodies.filter(b => b !== a && b.hp > 0 && dist(a, b) < r); }
  /** Nearest body, or with chaos sometimes any body in reach. */
  pick(from, r, seen) {
    const c = this.near(from, r).filter(b => !seen.has(b)).sort((a, b) => dist(from, a) - dist(from, b));
    return this.rand() < this.chaos * 0.5 ? c[Math.floor(this.rand() * c.length)] : c[0];
  }
  hurt(from, to, n) {
    if (from.el === to.el || to.hp <= 0) return;
    to.hp -= this.roll(n) * affinity(from.el, to.el) * (to.held ? to.stats.armour : 1);
    if (to.hp <= 0) this.grow(from, 5);
  }
  ignite(from, to) {
    if (to.el === 'fire' || to.drench > 0 || to.burn > 0) return;
    to.burn = 3; to.burnBy = from;
  }
  cost(L) { return 4 + L * 0.25; }
  grow(b, n) {
    if (b.level >= LEVELS) return;
    b.fuel += n * aptitude(b);
    while (b.level < LEVELS && b.fuel >= this.cost(b.level)) { b.fuel -= this.cost(b.level); b.level++; b.rose = 0.8; }
  }
  /** Lose growth, but never drop out of the current gate. Earth never loses any. */
  starve(b, n) {
    if (b.el === 'earth') return;
    b.fuel -= n;
    if (b.fuel < 0) { if ((b.level - 1) % PER_GATE) { b.level--; b.fuel = this.cost(b.level) - 0.01; } else b.fuel = 0; }
  }

  mark(d, el, life, width, r = 0) { if (this.marks.length < 160) this.marks.push({ d, el, life, full: life, width, r }); }
  bolt(a, b) {
    let d = `M${a.x.toFixed(1)} ${a.y.toFixed(1)}`;
    for (let i = 1; i < 5; i++) d += `L${(a.x + (b.x - a.x) * i / 5 + (this.rand() - 0.5) * 18).toFixed(1)} ${(a.y + (b.y - a.y) * i / 5 + (this.rand() - 0.5) * 18).toFixed(1)}`;
    return d + `L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  ring(a, r) { return `M${a.x - r} ${a.y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`; }
  swirl(a, r) { const t = this.rand() * 6.283, p = k => `${(a.x + Math.cos(t + k) * r).toFixed(1)} ${(a.y + Math.sin(t + k) * r).toFixed(1)}`; return `M${p(0)}A${r} ${r} 0 0 1 ${p(1.3)}`; }
  crack(a, b) { const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${(m.x + 6).toFixed(1)} ${(m.y - 5).toFixed(1)}L${(m.x - 4).toFixed(1)} ${(m.y + 4).toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`; }
  shards(a) { let d = ''; for (let i = 0; i < 6; i++) { const t = i * Math.PI / 3; d += `M${(a.x + Math.cos(t) * 12).toFixed(1)} ${(a.y + Math.sin(t) * 12).toFixed(1)}L${(a.x + Math.cos(t) * 24).toFixed(1)} ${(a.y + Math.sin(t) * 24).toFixed(1)}`; } return d; }

  /** Seedlings root and heal whoever is near, and what was drawn fades. */
  tend(dt) {
    for (const s of this.seeds) {
      s.life -= dt;
      for (const o of this.near(s, s.r)) {
        if (o === s.by) o.hp = Math.min(o.max, o.hp + o.max * o.stats.heal * dt);
        else if (o.el !== 'nature' && !(s.last === o && s.rest > this.time)) {
          o.root = 1; s.last = o; s.rest = this.time + 4;
          this.hurt(s.by, o, 5); this.grow(s.by, 5);
        }
      }
    }
    this.seeds = this.seeds.filter(s => s.life > 0);
    for (const m of this.marks) m.life -= dt;
    this.marks = this.marks.filter(m => m.life > 0);
  }

  step(dt) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    for (const b of this.bodies) {
      const E = ELEMENTS[b.el];
      const t = b.frozen > 0 ? 0 : dt * (1 - b.drag);           // each body lives on its own clock
      b.drag = 0;
      b.frozen = Math.max(0, b.frozen - dt);
      b.rose = Math.max(0, (b.rose || 0) - dt);
      for (const k of ['drench', 'stagger', 'silence', 'root']) b[k] = Math.max(0, b[k] - t);
      b.cold = Math.max(0, b.cold - dt * 0.3);
      if (b.burn > 0) { b.burn = Math.max(0, b.burn - t); this.hurt(b.burnBy, b, b.burnBy.stats.burn * t); }
      if (b.el === 'void') b.hp = Math.max(1, b.hp - b.max * 0.01 * t);
      b.stats = E.scale.at(b.level, b, this);

      if (b.silence > 0) b.held = false;
      else if (t > 0) {
        if (E.code.every) {
          b.wait -= t;
          if (b.wait <= 0) { b.wait = Math.max(0.3, this.roll(E.code.every)); E.code.run(b, this, t); }
        } else E.code.run(b, this, t);
      }

      // roam: a heading that drifts, more wildly with chaos
      const lean = E.code.steer && E.code.steer(b, this);
      if (lean != null) b.dir += Math.sin(lean - b.dir) * t * 2;
      b.dir += (this.rand() - 0.5) * (3 + 22 * this.chaos) * t;
      const pace = b.held || b.root > 0 || b.stagger > 0 ? 0 : (1.8 + 2.4 * this.chaos) * M, ease = Math.min(1, t * 2.5);
      b.vx += (Math.cos(b.dir) * pace - b.vx) * ease; b.vy += (Math.sin(b.dir) * pace - b.vy) * ease;
      const v = Math.hypot(b.vx, b.vy), top = 16 * M;
      if (v > top) { b.vx *= top / v; b.vy *= top / v; }
      if (!b.held && b.root <= 0) { b.x += b.vx * t; b.y += b.vy * t; }
    }
    // bodies push each other apart, like the drifting nodes of the AngleCore field
    for (let i = 0; i < this.bodies.length; i++) for (let j = i + 1; j < this.bodies.length; j++) {
      const a = this.bodies[i], b = this.bodies[j], d = dist(a, b) || 1, gap = 32 - d;
      if (gap <= 0) continue;
      const px = (b.x - a.x) / d * gap * dt * 4, py = (b.y - a.y) / d * gap * dt * 4;
      if (!a.held) { a.x -= px; a.y -= py; } if (!b.held) { b.x += px; b.y += py; }
    }
    for (const b of this.bodies) {
      const p = this.keep(b);
      if (p.x !== b.x) { b.vx *= -1; b.dir = Math.PI - b.dir; }
      if (p.y !== b.y) { b.vy *= -1; b.dir = -b.dir; }
      b.x = p.x; b.y = p.y;
    }
    this.tend(dt);

    // the fallen return at the start of the gate they had reached; earth keeps its level
    for (const b of this.bodies) if (b.hp <= 0) {
      this.fallen.push({ el: b.el, level: b.el === 'earth' ? b.level : (gateOf(b.level) - 1) * PER_GATE + 1, at: this.time + 3, core: b.core });
      this.seeds = this.seeds.filter(s => s.by !== b);
    }
    this.bodies = this.bodies.filter(b => b.hp > 0);
    const back = this.fallen.filter(f => f.at <= this.time);
    this.fallen = this.fallen.filter(f => f.at > this.time);
    for (const f of back) this.add(f.el, { level: f.level, core: f.core });
  }
}

export const createWorld = o => new World(o);
