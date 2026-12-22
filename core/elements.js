/* The eight elements: every one carries its own code effect and its own scaling effect.
 *
 * code.run(self, world, dt)  what the element does to the things around it
 * scale.at(level, self, world)  the numbers that the code effect reads, so growth is part of the element
 * Levels run 1 to 84: seven gates of twelve, as in the codex. The world they act in is world.js.
 */

export const METRE = 14;            // one metre in SVG units
const M = METRE;
export const LEVELS = 84, PER_GATE = 12;
export const gateOf = L => Math.ceil(L / PER_GATE);
export const GATES = ['Root', 'Sacral', 'Solar', 'Heart', 'Throat', 'Third Eye', 'Crown'];
const FIB = [1, 2, 3, 5, 8, 13, 21];
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// attacker overcomes defender (codex, volume II)
const BEATS = new Set(['water>fire', 'water>earth', 'fire>ice', 'fire>nature', 'earth>lightning', 'earth>fire',
  'lightning>water', 'lightning>wind', 'wind>earth', 'ice>water', 'ice>wind', 'nature>earth', 'nature>water']);
export function affinity(a, d) {
  if (a === 'void' && d !== 'void') return 1.1;
  if (BEATS.has(a + '>' + d)) return 1.25;
  if (BEATS.has(d + '>' + a)) return 0.8;
  return 1;
}

// The five core stats and their starting values (CoreKnight constellation). Each scaling effect
// borrows one of that file's weighted skill formulas: scale.skill names it, scale.draws holds the weights.
export const STATS = { STR: 45, AGI: 50, VIT: 42, AUR: 55, INT: 48 };
/** How fast this body grows: 1 at the starting stats, 2 if the stats its element draws on are doubled. */
export function aptitude(b) {
  let mine = 0, base = 0; const d = ELEMENTS[b.el].scale.draws;
  for (const k in d) { mine += (b.core[k] ?? STATS[k]) * d[k]; base += STATS[k] * d[k]; }
  return mine / base;
}

export const ELEMENTS = {

  lightning: {
    name: 'Lightning', color: '#a8d8f0', glyph: 'M13 2L5 14h6l-1 8 8-12h-6z',
    code: {
      name: 'Recursion', every: 1.8,
      says: 'The strike calls itself. It hits the nearest body, then runs again from there, 15% weaker each time.',
      run(self, world) {
        const s = self.stats;
        const jump = (from, left, force, seen) => {
          const next = world.pick(from, 8 * M, seen);
          if (!left || !next) return;
          world.mark(world.bolt(from, next), self.el, 0.35, 2.4);
          world.hurt(self, next, force);
          world.grow(self, 0.45);
          seen.add(next);
          jump(next, left - 1, next.drench > 0 ? force : force * 0.85, seen);   // wet bodies lose nothing
        };
        jump(self, s.jumps, s.force, new Set([self]));
      }
    },
    scale: {
      name: 'One call deeper', feeds: 'every jump it lands',
      says: 'Each gate adds one more jump. It gains depth much faster than it gains force.',
      skill: 'Aura Instinct', draws: { AGI: 0.6, AUR: 0.7 },
      show: { label: 'jumps in a chain', at: L => 3 + gateOf(L) },
      at: L => ({ jumps: 3 + gateOf(L), force: 5 + L * 0.08, reach: 8 * M })
    }
  },

  fire: {
    name: 'Fire', color: '#e85d20', glyph: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 1 2 2 3 3 3 0-3-1-5 0-8z',
    code: {
      name: 'Loop', every: 0,
      says: 'For everything in reach: set it burning. Whatever burns passes the flame to whatever it touches.',
      run(self, world, dt) {
        for (const other of world.near(self, self.stats.reach)) world.ignite(self, other);
        const mine = world.bodies.filter(b => b.burn > 0 && b.burnBy === self);
        for (const b of mine) for (const c of world.near(b, 1.8 * M)) if (c !== self) world.ignite(self, c);
        if (mine.length) world.grow(self, mine.length * dt * 1.6);
        else world.starve(self, dt * 0.8);
      }
    },
    scale: {
      name: 'Compound', feeds: 'every second something burns',
      says: 'Each level multiplies the last by 1.02, so it starts small and runs away. With nothing to burn it shrinks, but never below its gate.',
      skill: 'Aura Pressure', draws: { AUR: 1.3 },
      show: { label: 'burn damage per second', at: L => 3 * Math.pow(1.02, L - 1) },
      at: L => ({ burn: 3 * Math.pow(1.02, L - 1), reach: 4 * M })
    }
  },

  wind: {
    name: 'Wind', color: '#7ecfcf', glyph: 'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h7',
    code: {
      name: 'Override', every: 0,
      says: 'It never strikes first. It rewrites the speed and direction of everything in its field.',
      run(self, world, dt) {
        for (const o of world.near(self, self.stats.reach)) {
          if (o.held) continue;                                   // earth that has set does not move
          const d = dist(self, o) || 1, pull = self.stats.push * affinity('wind', o.el) * dt * (1 - 0.6 * d / self.stats.reach);
          const nx = (o.x - self.x) / d, ny = (o.y - self.y) / d;
          o.vx += (-ny * 1.2 + nx * 0.35) * pull; o.vy += (nx * 1.2 + ny * 0.35) * pull;
        }
        world.grow(self, Math.hypot(self.vx, self.vy) * dt / M * 0.35);
        self.wait -= dt;
        if (self.wait <= 0) { self.wait = 0.5; world.mark(world.swirl(self, self.stats.reach * 0.75), self.el, 0.8, 1.4); }
      }
    },
    scale: {
      name: 'Straight line', feeds: 'every metre it travels',
      says: 'Ground covered becomes field, evenly, level after level. Hold it still and it stops growing.',
      skill: 'Speed', draws: { AGI: 1.3 },
      show: { label: 'field in metres', at: L => 6 + (L - 1) * 0.07 },
      at: L => ({ reach: (6 + (L - 1) * 0.07) * M, push: 130 + L * 2.2 })
    }
  },

  earth: {
    name: 'Earth', color: '#c49a3a', glyph: 'M2 20l7-12 4 6 3-4 6 10zM7 14l2 2',
    code: {
      name: 'Constant', every: 0,
      says: 'It walks, then sets. Once set its position cannot be changed, nothing passes through it, and what runs into it staggers.',
      run(self, world, dt) {
        self.phase = (self.phase + dt) % 8;
        self.held = self.phase > 2;
        if (!self.held) return;
        self.vx = self.vy = 0;
        world.grow(self, dt * 0.7);
        for (const o of world.near(self, self.stats.reach)) {
          const d = dist(self, o) || 1;
          o.x = self.x + (o.x - self.x) / d * self.stats.reach;
          o.y = self.y + (o.y - self.y) / d * self.stats.reach;
          if (o.stagger > 0 || o.held) continue;
          o.stagger = 1; o.vx = o.vy = 0;
          world.hurt(self, o, self.stats.force);
          world.mark(world.crack(self, o), self.el, 0.6, 2);
        }
      }
    },
    scale: {
      name: 'Stair', feeds: 'every second it stands still',
      says: 'Eleven levels of nothing, then a whole step at the gate. What it has gained it never loses, even when it falls.',
      skill: 'Defense', draws: { VIT: 1.4, STR: 0.3 },
      show: { label: 'wall radius in metres', at: L => 1.8 + (gateOf(L) - 1) * 0.45 },
      at: L => ({ reach: (1.8 + (gateOf(L) - 1) * 0.45) * M, force: 6 + gateOf(L) * 2, armour: 0.65 - gateOf(L) * 0.05 })
    }
  },

  water: {
    name: 'Water', color: '#3c9ee0', glyph: 'M2 9q2.5-3 5 0t5 0 5 0 5 0M2 15q2.5-3 5 0t5 0 5 0 5 0',
    code: {
      name: 'Flow', every: 2.6,
      says: 'It runs toward empty space and sends waves that push, drench and put out fire. From the Heart Gate it also evens out health between bodies.',
      run(self, world) {
        const hit = world.near(self, self.stats.reach);
        world.mark(world.ring(self, self.stats.reach), self.el, 0.9, 2.2, self.stats.reach);
        for (const o of hit) {
          const d = dist(self, o) || 1;
          if (!o.held) { o.vx += (o.x - self.x) / d * self.stats.push; o.vy += (o.y - self.y) / d * self.stats.push; }
          o.drench = 4; o.burn = 0;
          world.grow(self, 2.4);
          if (gateOf(self.level) >= 4) {                          // high runs to low
            const move = (self.hp / self.max - o.hp / o.max) * 12;
            self.hp = Math.min(self.max, self.hp - move); o.hp = Math.min(o.max, o.hp + move);
          } else world.hurt(self, o, self.stats.force);
        }
        self.burn = 0;
      },
      steer(self, world) {                                        // downhill is away from the crowd
        let x = 0, y = 0;
        for (const o of world.near(self, 9 * M)) if (o.el !== 'water') { const d = dist(self, o) || 1; x += (self.x - o.x) / d / d; y += (self.y - o.y) / d / d; }
        return x || y ? Math.atan2(y, x) : null;
      }
    },
    scale: {
      name: 'Pool', feeds: 'every body it drenches',
      says: 'Water adds up. Each other water within 8 metres lends half its level, so two streams make a river.',
      skill: 'Flow Control', draws: { AUR: 0.8, VIT: 0.4 },
      show: { label: 'wave in metres, alone', at: L => 5 + (L - 1) * 0.045 },
      at(L, self, world) {
        let pool = L;
        if (world) for (const o of world.bodies) if (o !== self && o.el === 'water' && dist(self, o) < 8 * M) pool += o.level / 2;
        return { reach: (5 + Math.min(pool - 1, 120) * 0.045) * M, push: 110 + Math.min(pool, 120), force: 4 + pool * 0.05, pool };
      }
    }
  },

  ice: {
    name: 'Ice', color: '#c0c0d0', glyph: 'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9 4.5l3 2 3-2M9 19.5l3-2 3 2',
    code: {
      name: 'Throttle', every: 0,
      says: 'Time runs slower near it. Every timer, step and burn inside its field ticks late, and five layers of cold stop it dead.',
      run(self, world, dt) {
        for (const o of world.near(self, self.stats.reach)) {
          if (o.el === 'ice') continue;
          const slow = Math.min(0.95, self.stats.slow * affinity('ice', o.el));
          o.drag = Math.max(o.drag, slow);
          o.cold += dt * 0.9 * (o.drench > 0 ? 2 : 1);
          world.grow(self, dt * slow * 2.6);
          if (o.cold >= 5 && o.frozen <= 0) {
            o.cold = 0; o.frozen = 1.5;
            world.hurt(self, o, 16);
            world.mark(world.shards(o), self.el, 1.4, 2);
          }
        }
      }
    },
    scale: {
      name: 'Approach', feeds: 'every second it steals from others',
      says: 'It closes in on a full stop and never arrives. Early levels are worth a lot, late ones almost nothing.',
      skill: 'Vision', draws: { INT: 0.8, AUR: 0.4 },
      show: { label: '% of time removed', at: L => 100 * (0.4 + 0.5 * (1 - Math.exp(-(L - 1) / 24))) },
      at: L => ({ slow: 0.4 + 0.5 * (1 - Math.exp(-(L - 1) / 24)), reach: 4.5 * M })
    }
  },

  nature: {
    name: 'Nature', color: '#7da87d', glyph: 'M5 19C5 9 11 5 19 5c0 8-4 14-14 14zM5 19l8-8',
    code: {
      name: 'Clone', every: 3,
      says: 'It copies itself into the ground. Each seedling roots whoever steps on it and heals the one that planted it.',
      run(self, world) {
        const mine = world.seeds.filter(s => s.by === self);
        if (mine.length >= self.stats.seeds) return;
        const a = world.rand() * 6.283, r = (1 + world.rand() * 3) * M, from = mine.length && world.rand() < 0.6 ? mine[mine.length - 1] : self;
        const s = world.keep({ x: from.x + Math.cos(a) * r, y: from.y + Math.sin(a) * r });
        world.seeds.push({ x: s.x, y: s.y, by: self, life: 22, r: 1.5 * M });
        world.mark(`M${from.x.toFixed(1)} ${from.y.toFixed(1)}Q${from.x.toFixed(1)} ${s.y.toFixed(1)} ${s.x.toFixed(1)} ${s.y.toFixed(1)}`, self.el, 2, 1.8);
      }
    },
    scale: {
      name: 'Branch', feeds: 'every body its seedlings root',
      says: 'It grows the way plants do, each gate the sum of the two before: 1, 2, 3, 5, 8, 13, 21 seedlings.',
      skill: 'Endurance', draws: { VIT: 1.2, STR: 0.5 },
      show: { label: 'seedlings alive at once', at: L => FIB[gateOf(L) - 1] },
      at: L => ({ seeds: FIB[gateOf(L) - 1], heal: 0.05, reach: 2 * M })
    }
  },

  void: {
    name: 'Void', color: '#9a55c4', glyph: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
    code: {
      name: 'Delete', every: 6,
      says: 'It removes effects instead of adding one. Flames, frost, water and seedlings in reach are erased, and every code effect there is silenced.',
      run(self, world) {
        const r = self.stats.reach; let gone = 0;
        world.mark(world.ring(self, r), self.el, 1.1, 3, r);
        for (const o of world.near(self, r)) {
          if (o.el === 'void') continue;
          for (const k of ['burn', 'drench', 'cold', 'frozen']) if (o[k] > 0) { o[k] = 0; gone++; }
          o.silence = Math.max(o.silence, self.stats.silence); gone++;
          world.starve(o, 1.5);
        }
        const before = world.seeds.length;
        world.seeds = world.seeds.filter(s => dist(s, self) > r);
        gone += before - world.seeds.length;
        self.hp = Math.min(self.max, self.hp + gone * 3);
        world.grow(self, gone * 1.4);
      }
    },
    scale: {
      name: 'Inverse', feeds: 'every effect it erases, taken from its owner',
      says: 'It grows on what others lose, and it is strongest when nearly gone. Its own life drains 1% a second to pay for it.',
      skill: 'Aura Vision', draws: { AUR: 0.8, INT: 0.7 },
      show: { label: 'reach in metres, at half life', at: L => (5 + (L - 1) * 0.03) * 1.3 },
      at(L, self) {
        const empty = self ? 1 - self.hp / self.max : 0;
        return { reach: (5 + (L - 1) * 0.03) * (1 + 0.6 * empty) * M, silence: 1.5 + L * 0.03 };
      }
    }
  }
};
for (const id in ELEMENTS) ELEMENTS[id].id = id;
