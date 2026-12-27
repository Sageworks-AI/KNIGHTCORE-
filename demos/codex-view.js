/* Draws what aura.js describes, on a 2D canvas: a knight, the sword, the shells round both, the path of a cut and what spills.
 * stage(canvas) makes one moving fighter. blade(ctx, ...) draws one sword alone. Metres in, pixels out. */
import * as A from '../core/aura.js';

const TAU = Math.PI * 2, rad = d => d * Math.PI / 180, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = x => x * x * (3 - 2 * x);
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), css = (c, a = 1) => `rgba(${c.map(Math.round).join()},${a})`, blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), WHITE = [255, 255, 255];
const colourOf = a => blend(rgb(A.ESSENCES[a.essence].colour), rgb(A.NATURES[a.nature].colour), 0.22);

// len, half: the blade in metres. tone: armour. size: bulk of the body. tall: metres
const LOOKS = {
  thorin: { len:1.5,  half:0.062, two:true, size:1.16, tall:1.02, tone:'#5b4a47', cloth:'#6d2a22', crest:'horns' }, ragnar: { len:1.5, half:0.115, two:true, size:1.24, tall:1.04, tone:'#4f4c47', cloth:'#3d3a2c', crest:'fur' },
  sigrid: { len:1.0,  half:0.044, shield:true, size:1, tall:1, tone:'#66727f', cloth:'#2b4a66', crest:'wing' },             freya:  { len:0.85, half:0.034, dual:true, size:0.95, tall:0.99, tone:'#5a5f78', cloth:'#3a3569', crest:'tail' },
  kara:   { len:1.2,  half:0.022, two:true, size:0.86, tall:0.97, tone:'#5d706d', cloth:'#235650', crest:'tail' },            eira:   { len:0.78, half:0.03, bend:0.16, size:0.84, tall:0.96, tone:'#4b4456', cloth:'#33204a', crest:'hood' }
};

function path(c, pts, close = true) { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); if (close) c.closePath(); }
function scrap(c, p, col, S) {                                             // one piece of waste
  const k = clamp(1 - p.age / p.life), z = p.size * S * (0.5 + 0.7 * k), sp = Math.hypot(p.vx, p.vy) || 1, ux = p.vx / sp, uy = p.vy / sp, x = p.x * S, y = p.y * S;
  c.globalAlpha = Math.min(1, k * 1.5) * 0.9; c.fillStyle = css(blend(col, WHITE, 0.35)); c.strokeStyle = c.fillStyle; c.lineWidth = Math.max(0.8, z * 0.16); c.beginPath();
  const along = (l, w) => { c.moveTo(x + ux * l, y + uy * l); c.quadraticCurveTo(x - uy * w, y + ux * w, x - ux * l, y - uy * l); c.quadraticCurveTo(x + uy * w, y - ux * w, x + ux * l, y + uy * l); c.fill(); };
  if (p.shape === 'drop') { const w = z * 0.3, n = Math.atan2(uy, ux); c.arc(x, y, w, n - 1.9, n + 1.9); c.lineTo(x - ux * z * 1.1, y - uy * z * 1.1); c.fill(); }
  else if (p.shape === 'streak') { c.moveTo(x, y); c.lineTo(x - ux * z * 3.4, y - uy * z * 3.4); c.stroke(); }
  else if (p.shape === 'fork') { c.moveTo(x, y); c.lineTo(x + ux * z * 1.3 - uy * z * 0.5, y + uy * z * 1.3 + ux * z * 0.5); c.lineTo(x + ux * z * 1.7 + uy * z * 0.4, y + uy * z * 1.7 - ux * z * 0.4); c.lineTo(x + ux * z * 3.1, y + uy * z * 3.1); c.stroke(); }
  else if (p.shape === 'crumb') { const a = p.at * 9; path(c, [0, 1.7, 3.4, 4.9].map((q, i) => [x + Math.cos(a + q) * z * (0.34 + 0.1 * (i % 2)), y + Math.sin(a + q) * z * 0.36])); c.fill(); }
  else if (p.shape === 'splinter') { path(c, [[x + ux * z, y + uy * z], [x - uy * z * 0.2, y + ux * z * 0.2], [x - ux * z * 0.7, y - uy * z * 0.7], [x + uy * z * 0.2, y - ux * z * 0.2]]); c.fill(); }
  else if (p.shape === 'hole') { c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgba(5,4,8,.95)'; c.arc(x, y, z * 0.42, 0, TAU); c.fill(); c.stroke(); c.globalCompositeOperation = 'lighter'; }
  else along(z * (p.shape === 'leaf' ? 0.7 : 1.1), z * (p.shape === 'leaf' ? 0.5 : 0.38));
  c.globalAlpha = 1;
}
function age(list, dt) { for (const p of list) { p.age += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; } let n = 0; for (const p of list) if (p.age < p.life) list[n++] = p; list.length = n; }

/** One sword. The guard is at 0,0 and the blade runs along +x. S: pixels in a metre. squash: foreshortening. */
function blade(c, a, look, S, t, { squash = 1, steel = true, aura = true } = {}) {
  const L = look.len, h = look.half, col = colourOf(a), bend = look.bend || 0, P = pts => pts.map(([x, y]) => [x * S * squash, (y + bend * x * x) * S]);
  const edgeAt = k => h * (k < 0.86 ? 1 : (1 - k) / 0.14), body = [...Array(25)].map((_, i) => [L * i / 24, edgeAt(i / 24)]), form = P(body.concat(body.map(([x, y]) => [x, -y]).reverse()));
  if (aura) { const Ls = A.layers(a); c.globalCompositeOperation = 'lighter';
    for (const l of Ls.slice().reverse()) {
      const sh = P(A.bladeShell(a, l, L, h, t)); path(c, sh); c.fillStyle = css(col, (0.17 + 0.035 * (4 - l.i)) * l.light); c.fill();
      c.strokeStyle = css(blend(col, WHITE, 0.3), 0.85 * l.light * (1 - 0.45 * a.waste)); c.lineWidth = Math.max(0.8, S * 0.006); c.lineJoin = 'round'; c.stroke();
      c.strokeStyle = css(col, 0.1 * l.light); c.lineWidth = S * 0.035; c.stroke();
      // the essence keeps moving inside the shape, however well the shape is held
      c.save(); path(c, sh); c.clip(); c.lineWidth = Math.max(0.7, S * 0.008); const run = A.ESSENCES[a.essence].run, mid = h + l.blade * 0.55;
      for (const side of [-1, 1]) { c.beginPath(); for (let j = 0; j <= 60; j++) { const x = L * 1.1 * j / 60, e = A.edge(a, x * 1.6 + l.i * 5 + (side > 0 ? 9 : 0), t), y = side * (mid + e * l.blade * 0.75 - l.blade * 0.3); c[j ? 'lineTo' : 'moveTo'](x * S * squash, (y + bend * x * x) * S); }
        c.setLineDash([S * 0.2, S * 0.09]); c.lineDashOffset = -t * run * S * 0.6; c.strokeStyle = css(blend(col, WHITE, 0.4), 0.42 * l.light); c.stroke(); } c.setLineDash([]); c.restore();
    }
    c.globalCompositeOperation = 'source-over'; }
  if (steel) { path(c, form); const g = c.createLinearGradient(0, -h * S, 0, h * S); g.addColorStop(0, '#f4f7fa'); g.addColorStop(0.49, '#aeb8c2'); g.addColorStop(0.51, '#5f6a76'); g.addColorStop(1, '#c9d2da'); c.fillStyle = g; c.fill();
    if (aura && a.stage) { c.globalCompositeOperation = 'lighter'; c.fillStyle = css(blend(col, WHITE, 0.35), 0.05 * a.stage); c.fill(); c.globalCompositeOperation = 'source-over'; } c.strokeStyle = 'rgba(12,14,18,.75)'; c.lineWidth = Math.max(0.6, S * 0.005); c.stroke();
    if (h > 0.05) { c.beginPath(); c.moveTo(0, 0); c.lineTo(L * 0.7 * S * squash, 0); c.strokeStyle = 'rgba(30,36,44,.55)'; c.lineWidth = h * S * 0.28; c.stroke(); } }
  if (aura && a.stage) { c.globalCompositeOperation = 'lighter'; const th = A.NATURES[a.nature].threads, turns = a.aura / 25, wide = h + A.STAGES[a.stage].blade * (th === 'loose' ? 1.5 : 0.95) + a.waste * 0.05;        // one turn for every 25 aura
    for (const s of [0, Math.PI]) { c.beginPath(); let on = false; for (let j = 0; j <= 90; j++) { const k = j / 90, x = k * L, ph = k * turns * TAU - t * 2.2 + s, y = th === 'straight' ? (s ? 1 : -1) * wide * (0.6 + 0.3 * Math.sign(Math.sin(ph))) : Math.sin(ph) * wide * (th === 'slow' ? 0.8 + 0.2 * Math.sin(t * 1.9) : 1) * (k > 0.86 ? (1 - k) / 0.14 : 1);
        const hide = th === 'broken' && A.hash(Math.floor(k * 14), Math.floor(t * 5)) < 0.35 || Math.cos(ph) < -0.15 && steel; if (hide) { on = false; continue; } c[on ? 'lineTo' : 'moveTo'](x * S * squash, (y + bend * x * x) * S); on = true; }
      c.strokeStyle = css(blend(col, WHITE, 0.5), 0.3); c.lineWidth = Math.max(0.6, S * 0.0055); c.stroke(); } c.globalCompositeOperation = 'source-over'; }
  // hilt
  const g = (look.half > 0.05 ? 0.34 : 0.22) * S; c.fillStyle = '#6b5040'; c.fillRect(-g, -S * 0.017, g, S * 0.034); c.fillStyle = '#b59a5e'; path(c, [[-S * 0.03, -(h + 0.075) * S], [S * 0.025, -(h + 0.05) * S], [S * 0.035, 0], [S * 0.025, (h + 0.05) * S], [-S * 0.03, (h + 0.075) * S], [-S * 0.01, 0]]); c.fill(); c.beginPath(); c.arc(-g, 0, S * 0.028, 0, TAU); c.fill();
}

// ── the knight ──
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a), unit = a => { const l = len(a) || 1; return a.map(v => v / l); };
const dirOf = (cut, deg) => { const a = rad(deg), r = rad(cut.roll); return [Math.cos(a), Math.sin(a) * Math.cos(r), Math.sin(a) * Math.sin(r)]; };       // forward, side, up: the engine's own turn
const project = p => [p[0] * 0.93 - p[1] * 0.36, -p[2] * 0.99 + (p[1] * 0.93 + p[0] * 0.36) * 0.14], depth = p => p[1] * 0.93 + p[0] * 0.36;
function elbow(s, h, a, b, pole) { const v = add(h, s, -1), d = Math.min(len(v), a + b - 0.005), n = unit(v), x = (d * d + a * a - b * b) / (2 * d), y = Math.sqrt(Math.max(0, a * a - x * x)), q = unit(add(pole, n, -dot(pole, n))); return add(add(s, n, x), q, y); }
const REST = unit([0.62, 0.18, 0.62]);
function pose(look, d, drive, t) {                                          // d: where the blade points. drive: -1 drawn back, 1 all the way in
  const T = look.tall, br = Math.sin(t * 1.7) * 0.008, low = 0.05 * Math.abs(drive), hip = [0.03 + 0.1 * drive, 0, (0.93 - low) * T], twist = clamp(Math.atan2(d[1], Math.max(0.35, d[0] + 0.5)) * 0.55 - 0.15, -0.8, 0.8);
  const chest = [hip[0] + 0.05 + 0.13 * drive, 0, hip[2] + 0.44 * T + br], w = 0.215 * look.size, sR = add(chest, [-Math.sin(twist) * w - 0.02, Math.cos(twist) * w, 0.05]), sL = add(chest, [Math.sin(twist) * w, -Math.cos(twist) * w, 0.05]);
  const mid = add(chest, [0.06, 0.05, -0.1]), hR = add(mid, d, 0.43), grip = add(hR, d, 0.07), one = look.shield || look.dual || look.half < 0.031 && !look.two, d2 = look.dual ? unit([d[0], -d[1] * 0.9 - 0.2, d[2] * 0.6 + 0.1]) : null, hL = look.shield ? add(chest, [0.36, -0.12, -0.12 + 0.05 * drive]) : look.dual ? add(add(chest, [0.05, -0.12, -0.12]), d2, 0.4) : one ? add(chest, [-0.02, -0.34, -0.3]) : add(hR, d, -0.17);
  const A1 = 0.29 * T, A2 = 0.28 * T, L1 = 0.47 * T, L2 = 0.47 * T, sp = 0.42, fd = look.feet ? rad(look.feet.deg) : 0.36, fs = look.feet && look.feet.lead === 'right' ? 1 : -1, ahead = [Math.max(0.13, Math.cos(fd) * sp) + 0.12 * Math.max(0, drive), fs * (0.05 + Math.sin(fd) * sp * 0.8), 0.05], behind = [-Math.max(0.13, Math.cos(fd) * sp) - 0.05 * drive, -fs * (0.05 + Math.sin(fd) * sp * 0.8), 0.05], fR = fs > 0 ? ahead : behind, fL = fs > 0 ? behind : ahead, pR = add(hip, [0, 0.1, -0.02]), pL = add(hip, [0, -0.1, -0.02]);
  return { d, d2, hip, chest, sR, sL, hR, hL, grip, eR:elbow(sR, hR, A1, A2, [-0.3, 0.6, -1]), eL:elbow(sL, hL, A1, A2, [-0.2, -0.7, -1]), kR:elbow(pR, fR, L1, L2, [1, 0.25, 0.2]), kL:elbow(pL, fL, L1, L2, [1, -0.1, 0.4]), fR, fL, pR, pL, head:add(chest, [0.05 + 0.03 * drive, 0, 0.29 * T]), twist };
}
/** The body as rounded sticks on the screen, in metres. The skin of the aura is measured from these. */
function sticks(q, look) { const z = look.size, P = project, c = (a, b, r, s) => [P(a), P(b), r * z, s * z];
  return [c(q.pR, q.kR, 0.092, 0.07), c(q.kR, q.fR, 0.068, 0.05), c(q.pL, q.kL, 0.092, 0.07), c(q.kL, q.fL, 0.068, 0.05), c(q.hip, q.chest, 0.15, 0.185), c(q.sR, q.eR, 0.075, 0.055), c(q.eR, q.hR, 0.056, 0.045), c(q.sL, q.eL, 0.075, 0.055), c(q.eL, q.hL, 0.056, 0.045), c(q.head, add(q.head, [0.01, 0, 0.05]), 0.115 / z, 0.115 / z), c(add(q.fR, [0.02, 0, -0.01]), add(q.fR, [0.18, 0, -0.03]), 0.045, 0.035), c(add(q.fL, [0.02, 0, -0.01]), add(q.fL, [0.18, 0, -0.03]), 0.045, 0.035)]; }
const away = (x, y, B) => { let m = 9; for (const [a, b, r, s] of B) { const dx = b[0] - a[0], dy = b[1] - a[1], k = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)); m = Math.min(m, Math.hypot(x - a[0] - dx * k, y - a[1] - dy * k) - mix(r, s, k)); } return m; };
const RAYS = 220;
function skinOf(B, o) { const out = new Float32Array(RAYS + 1); for (let i = 0; i < RAYS; i++) { const a = i / RAYS * TAU, x = Math.cos(a), y = -Math.sin(a); let r = 1.5; for (let n = 0; n < 40; n++) { const d = away(o[0] + x * r, o[1] + y * r, B); if (d < 0.012 || r < 0.08) break; r -= Math.max(0.01, d * 0.85); } out[i] = r; } out[RAYS] = out[0];
  // soften, so a shell bridges the gap between arm and body instead of falling into it
  const s = out.slice(); for (let i = 0; i < RAYS; i++) { let m = 0, w = 0; for (let j = -7; j <= 7; j++) { const g = 8 - Math.abs(j); m += out[(i + j + RAYS) % RAYS] * g; w += g; } s[i] = Math.max(m / w, out[i] * 0.93); } s[RAYS] = s[0]; return deg => { const k = ((deg % 360 + 360) % 360) / 360 * RAYS, i = Math.floor(k); return mix(s[i], s[Math.min(RAYS, i + 1)], k - i); }; }

function limb(c, S, a, b, r, s, tone, lit) {
  const p = project(a), q = project(b), dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1e-3, nx = -dy / l, ny = dx / l, an = Math.atan2(ny, nx);
  const shape = (e, f) => { c.beginPath(); c.arc((p[0] + f * nx) * S, (p[1] + f * ny) * S, r * e * S, an, an + Math.PI); c.arc((q[0] + f * nx) * S, (q[1] + f * ny) * S, s * e * S, an + Math.PI, an + TAU); c.closePath(); };
  shape(1.09, 0); c.fillStyle = '#0c0c10'; c.fill(); shape(0.96, 0); c.fillStyle = css(blend(tone, [10, 10, 16], 0.45)); c.fill(); const up = nx * -0.5 + ny * -0.8 > 0 ? 1 : -1; shape(0.62, r * 0.3 * up); c.fillStyle = css(tone); c.fill(); shape(0.2, r * 0.5 * up); c.fillStyle = css(blend(tone, lit, 0.62)); c.fill();
}
function knob(c, S, a, r, tone, lit) { const [x, y] = project(a); c.beginPath(); c.arc(x * S, y * S, r * 1.1 * S, 0, TAU); c.fillStyle = '#0c0c10'; c.fill(); c.beginPath(); c.arc(x * S, y * S, r * 0.96 * S, 0, TAU); c.fillStyle = css(blend(tone, [10, 10, 16], 0.2)); c.fill(); c.beginPath(); c.arc((x - r * 0.2) * S, (y - r * 0.25) * S, r * 0.55 * S, 0, TAU); c.fillStyle = css(blend(tone, lit, 0.4)); c.fill(); }
function knight(c, S, q, look, a, t, bladeAt) {
  const tone = rgb(look.tone), cloth = rgb(look.cloth), lit = a.stage ? blend(colourOf(a), WHITE, 0.35) : [214, 220, 228], z = look.size, P = p => project(p).map(v => v * S), wind = 0.05 * Math.sin(t * 2.1) + 0.05 * a.stage;
  const hold = () => { if (depth(q.d) < -0.15) { bladeAt(q.grip, q.d); } }, poly = (pts, col, edge = true) => { path(c, pts.map(P)); c.fillStyle = css(col); c.fill(); if (edge) { c.strokeStyle = '#0c0c10'; c.lineWidth = S * 0.014; c.lineJoin = 'round'; c.stroke(); } };
  hold();
  // cape
  const top1 = add(q.sL, [-0.08, 0, 0.03]), top2 = add(q.sR, [-0.08, 0, 0.03]), b = (k, s, u) => [q.hip[0] - 0.3 - k - wind * 2 * (1 + s), s * 0.3 * z, u]; path(c, [P(top1), P(b(0.12, -0.8, 0.95)), P(b(0.36 + wind, -0.9, 0.34)), P(b(0.24, -0.2, 0.26)), P(b(0.42 + wind, 0.4, 0.2)), P(b(0.2, 0.9, 0.36)), P(b(0, 1, 0.95)), P(top2)]); c.fillStyle = css(blend(cloth, [0, 0, 0], 0.35)); c.fill(); c.strokeStyle = '#0c0c10'; c.lineWidth = S * 0.014; c.stroke();
  for (const [x0, x1] of [[-0.3, -0.5], [0.3, 0.5]]) { c.beginPath(); c.moveTo(...P(add(q.chest, [-0.12, x0 * 0.4, 0]))); c.quadraticCurveTo(...P(b(0.02, x0, 0.9)), ...P(b(0.26 + wind, x1, 0.32))); c.strokeStyle = css(blend(cloth, [255, 255, 255], 0.12)); c.lineWidth = S * 0.02; c.stroke(); }
  const leg = (p, k, f) => { limb(c, S, p, k, 0.092 * z, 0.068 * z, tone, lit); limb(c, S, k, f, 0.07 * z, 0.048 * z, tone, lit); limb(c, S, add(f, [0, 0, -0.005]), add(f, [0.17, 0, -0.025]), 0.052 * z, 0.032 * z, tone, lit); knob(c, S, add(k, [0.03, 0, 0]), 0.062 * z, tone, lit); }, arm = (s, e, h) => { limb(c, S, s, e, 0.066 * z, 0.05 * z, blend(tone, [20, 20, 26], 0.25), lit); limb(c, S, e, h, 0.056 * z, 0.042 * z, tone, lit); knob(c, S, e, 0.046 * z, tone, lit); };
  arm(q.sL, q.eL, q.hL); knob(c, S, q.sL, 0.1 * z, tone, lit); if (look.dual) { bladeAt(add(q.hL, q.d2, 0.07), q.d2, 1); knob(c, S, q.hL, 0.045, tone, lit); }
  leg(q.pL, q.kL, q.fL);
  // torso: skirt, waist, breastplate
  const H = q.hip, C = q.chest, tw = Math.sin(q.twist) * 0.1;
  leg(q.pR, q.kR, q.fR);
  poly([add(H, [0.12, 0, 0.1]), add(H, [0.24, -0.06, -0.2]), add(H, [0.1, 0.16, -0.27]), add(H, [-0.12, 0.2, -0.24]), add(H, [-0.2, 0.05, -0.16]), add(H, [-0.13, 0, 0.1])], cloth); for (const x of [-0.05, 0.06]) { c.beginPath(); c.moveTo(...P(add(H, [x, 0.08, 0.06]))); c.lineTo(...P(add(H, [x * 1.7, 0.16, -0.24]))); c.strokeStyle = 'rgba(8,8,12,.55)'; c.lineWidth = S * 0.012; c.stroke(); }
  const f = 0.155 * z, k = 0.145 * z; poly([add(H, [f * 0.75, 0, 0.05]), add(C, [f * 1.28 + tw, 0, -0.1]), add(C, [f * 1.05 + tw, 0, 0.08]), add(C, [0.05, 0, 0.15]), add(C, [-k * 0.6, 0, 0.13]), add(C, [-k * 1.2, 0, 0.02]), add(C, [-k, 0, -0.16]), add(H, [-k * 0.8, 0, 0.05])], blend(tone, [10, 10, 16], 0.15));
  path(c, [add(C, [f * 0.5 + tw, 0, 0.09]), add(C, [f * 1.05 + tw, 0, -0.06]), add(C, [f * 0.75 + tw, 0, -0.2]), add(H, [f * 0.35, 0, 0.12]), add(C, [f * 0.1 + tw, 0, -0.12])].map(P)); c.fillStyle = css(blend(tone, lit, 0.32)); c.fill();
  for (const u of [0.07, 0.13]) { c.beginPath(); c.moveTo(...P(add(H, [-k * 0.85, 0, u]))); c.quadraticCurveTo(...P(add(H, [0, 0, u - 0.03])), ...P(add(H, [f * 0.85, 0, u + 0.01]))); c.strokeStyle = 'rgba(8,8,12,.7)'; c.lineWidth = S * 0.011; c.stroke(); } poly([add(H, [f * 0.85, 0, 0.055]), add(H, [f * 0.85, 0, 0.0]), add(H, [-k * 0.9, 0, 0.0]), add(H, [-k * 0.9, 0, 0.055])], [120, 98, 58]);
  // head
  const [hx, hy] = P(q.head), n = S * 0.128, at = pts => pts.map(([x, y]) => [hx + x * n, hy + y * n]), ink = () => { c.strokeStyle = '#0c0c10'; c.lineWidth = S * 0.013; c.lineJoin = 'round'; c.stroke(); }, sw = wind * 6;
  if (look.crest === 'tail') { c.beginPath(); c.moveTo(hx - n * 0.3, hy - n * 0.9); c.bezierCurveTo(hx - n * 2, hy - n * (1.5 + sw), hx - n * 2.6, hy + n * 0.3, hx - n * (3.2 + sw), hy + n * (1.2 - sw)); c.bezierCurveTo(hx - n * 2.1, hy + n * 1, hx - n * 1.5, hy - n * 0.1, hx - n * 0.5, hy - n * 0.2); c.closePath(); c.fillStyle = css(cloth); c.fill(); ink(); }
  if (look.crest === 'fur' || look.crest === 'hood') { path(c, at([[0.7, -0.75], [0, -1.35], [-0.9, -1.05], [-1.25, 0], [-1.6, 1], [-0.9, 1.05], [-0.5, 1.6], [0.2, 1.2], [0.75, 1.1]])); c.fillStyle = css(blend(cloth, [255, 255, 255], 0.08)); c.fill(); ink(); }
  if (look.crest === 'horns') { c.beginPath(); c.moveTo(hx - n * 0.1, hy - n * 0.75); c.quadraticCurveTo(hx - n * 1.1, hy - n * 1.1, hx - n * 1.0, hy - n * 2.1); c.quadraticCurveTo(hx - n * 1.9, hy - n * 1.1, hx - n * 0.8, hy - n * 0.2); c.closePath(); c.fillStyle = '#c9bda6'; c.fill(); ink(); }
  if (look.crest === 'wing') { path(c, at([[-0.2, -0.35], [-1, -1.9], [-1.05, -1.2], [-1.6, -1.45], [-1.35, -0.7], [-1.8, -0.7], [-0.7, 0.15]])); c.fillStyle = '#dfe6ec'; c.fill(); ink(); }
  c.beginPath(); c.moveTo(hx + n * 0.95, hy - n * 0.1); c.bezierCurveTo(hx + n * 0.95, hy - n * 1.15, hx - n * 0.95, hy - n * 1.2, hx - n * 0.95, hy); c.lineTo(hx - n * 0.75, hy + n * 0.95); c.lineTo(hx + n * 0.35, hy + n * 1.1); c.lineTo(hx + n * 1.02, hy + n * 0.55); c.closePath(); c.fillStyle = css(tone); c.fill(); ink();
  c.beginPath(); c.moveTo(hx + n * 0.5, hy - n * 0.72); c.bezierCurveTo(hx, hy - n * 1.02, hx - n * 0.7, hy - n * 0.8, hx - n * 0.78, hy - n * 0.1); c.quadraticCurveTo(hx - n * 0.3, hy - n * 0.6, hx + n * 0.5, hy - n * 0.72); c.fillStyle = css(blend(tone, lit, 0.55)); c.fill();
  path(c, at([[1.02, -0.02], [0.05, -0.12], [0.1, 0.12], [1.02, 0.18]])); c.fillStyle = '#07070a'; c.fill(); if (a.stage) { path(c, at([[0.82, 0.03], [0.38, -0.02], [0.4, 0.06], [0.8, 0.12]])); c.fillStyle = css(blend(colourOf(a), WHITE, 0.5), 0.4 + 0.15 * a.stage); c.fill(); } for (const x of [0.35, 0.55, 0.75]) { c.fillStyle = '#07070a'; c.fillRect(hx + x * n, hy + n * 0.4, n * 0.07, n * 0.3); }
  if (look.shield) { const s = add(q.hL, [0.07, 0.02, 0]), [x, y] = P(s), w = S * 0.2, e = S * 0.33; const sh = m => { c.beginPath(); c.moveTo(x - w * m, y - e * 0.8 * m); c.quadraticCurveTo(x, y - e * 1.05 * m, x + w * m, y - e * 0.75 * m); c.quadraticCurveTo(x + w * 1.05 * m, y + e * 0.4 * m, x + w * 0.1, y + e * 1.1 * m); c.quadraticCurveTo(x - w * 1.0 * m, y + e * 0.45 * m, x - w * m, y - e * 0.8 * m); }; sh(1); c.fillStyle = css(blend(tone, WHITE, 0.25)); c.fill(); ink(); sh(0.8); c.fillStyle = css(cloth); c.fill(); c.beginPath(); c.moveTo(x, y - e * 0.68); c.lineTo(x + w * 0.06, y + e * 0.7); c.moveTo(x - w * 0.72, y - e * 0.15); c.lineTo(x + w * 0.76, y - e * 0.12); c.strokeStyle = css(blend(tone, WHITE, 0.45)); c.lineWidth = S * 0.026; c.stroke(); }
  const front = depth(q.d) >= -0.15; if (front) bladeAt(q.grip, q.d); arm(q.sR, q.eR, q.hR); knob(c, S, q.hR, 0.047 * z, tone, lit); knob(c, S, q.sR, 0.115 * z, tone, lit);
}

/** One moving fighter. set({ who, aura, mastery, nature, essence, cut, angles, play }) then frame(dt). */
function stage(cv, o = {}) {
  const c = cv.getContext('2d'), st = { who:'sigrid', aura:100, mastery:0.86, nature:null, essence:null, cut:null, angles:false, play:true, scene:true, zoom:1, ...o }, bits = []; let t = o.t || 0, clock = 0, last = null, seed = 5;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647, TIMES = { rest:1.1, gear:0.75, path:0.42, through:0.65 }, WHOLE = 2.92;
  function size() { const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, globalThis.devicePixelRatio || 1); if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); } return [w, h, d]; }
  const at = () => { let k = clock; if (k < TIMES.rest) return ['rest', k / TIMES.rest]; k -= TIMES.rest; if (k < TIMES.gear) return ['gear', k / TIMES.gear]; k -= TIMES.gear; if (k < TIMES.path) return ['path', k / TIMES.path]; return ['through', clamp((k - TIMES.path) / TIMES.through)]; };
  function frame(dt = 0) {
    const [W, H, D] = size(); if (!W) return; t += dt; if (st.play && st.cut) clock = (clock + dt) % WHOLE;
    const look = st.feet ? { ...LOOKS[st.who], feet:st.feet } : LOOKS[st.who], a = A.fighter(st.who, { aura:st.aura, mastery:st.mastery, ...(st.nature && { nature:st.nature }), ...(st.essence && { essence:st.essence }) }), col = colourOf(a), cut = st.cut, [ph, k] = cut ? at() : ['rest', 0.5];
    let d = REST, drive = 0, p = null, since = 0, f = null; const from = cut && dirOf(cut, cut.thrust ? 0 : cut.from), to = cut && dirOf(cut, cut.thrust ? 0 : cut.to), turn = (x, y, e) => unit(add(x.map(v => v * (1 - e)), y, e).map((v, i) => v + (i === 2 ? 0.25 * Math.sin(Math.PI * e) : 0)));
    if (cut) { if (ph === 'gear') { d = turn(REST, cut.thrust ? unit([0.95, 0.1, 0.12]) : from, ease(clamp(k * 1.5))); drive = -0.75 * ease(clamp(k * 1.5)); } else if (ph === 'path') { p = ease(k); f = A.follow(a, cut, p); d = cut.thrust ? unit([1, 0, 0.03]) : dirOf(cut, f.blade); drive = mix(-0.75, 1, p); } else if (ph === 'through') { since = k * TIMES.through; f = A.follow(a, cut, 1); d = turn(cut.thrust ? unit([1, 0, 0.03]) : to, REST, ease(clamp(k * 1.9 - 0.9))); drive = 1 - ease(clamp(k * 1.9 - 0.9)); } else if (k < 0.01) bits.length > 400 && (bits.length = 0); }
    if (st.point && !cut) { d = turn(REST, st.point, st.pointK ?? 1); drive = st.drive || 0; }
    const q = pose(look, d, cut && cut.thrust ? drive * 1.6 : drive, t); if (cut && cut.thrust) { q.hR = add(add(q.chest, [0.08, 0.1, -0.12]), d, 0.12 + 0.42 * clamp((drive + 0.75) / 1.75)); q.grip = add(q.hR, d, 0.07); q.eR = elbow(q.sR, q.hR, 0.29, 0.28, [-0.3, 0.6, -1]); if (look.two) { q.hL = add(q.hR, d, -0.17); q.eL = elbow(q.sL, q.hL, 0.29, 0.28, [-0.2, -0.7, -1]); } }
    const S = (st.scale ? st.scale : Math.min(H / (2.35 + look.len * 1.15), W / (2.4 + look.len * 1.3))) * st.zoom, ox = W * (st.x ?? 0.44) + (st.shift || 0) * S, oy = H * (st.y ?? 0.83); c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, W, H);
    if (st.scene) room(c, W, H, oy, col, a, S);
    c.setTransform(D, 0, 0, D, ox * D, oy * D);
    // shadow, and the circle of the strike on the floor
    c.save(); c.scale(1, 0.2); c.beginPath(); c.arc(0, 0, S * 0.62, 0, TAU); c.fillStyle = 'rgba(0,0,0,.5)'; c.fill(); c.restore();
    const mid = project(add(q.hip, [0, 0, 0.16])), B = sticks(q, look), late = f && !cut.thrust ? (e => Math.atan2(-e[1], e[0]) * 180 / Math.PI)(project(dirOf(cut, f.aura))) : 0, open = A.layers(a), skin = a.stage || st.angles ? skinOf(B, mid) : null, swing = ph === 'path' ? { toward:cut.thrust ? 0 : late, force:f.force } : {}, circle = 1.02, rise = ph === 'gear' && a.stage >= 3 ? 30 + 60 * clamp(k * 1.4) : 90;
    const ringPts = (r, up = 0) => r.map(x => { const n = rad(x.deg); let y = mid[1] - Math.sin(n) * x.r - x.up * up; if (y > 0.05) y = 0.05 + (y - 0.05) * 0.22; return [(mid[0] + Math.cos(n) * x.r) * S, y * S]; });
    c.globalCompositeOperation = 'lighter';
    if (a.stage >= 3) { c.save(); c.scale(1, 0.2); for (const [r, w] of [[1.1 + 0.02 * Math.sin(t * 3), 0.012], [1.45, 0.007]]) { c.beginPath(); c.arc(0, 0, S * r, 0, TAU); c.strokeStyle = css(blend(col, WHITE, 0.3), 0.5); c.lineWidth = S * w * 2.5; c.stroke(); } c.restore(); }
    for (const l of open.slice().reverse()) { const r = A.bodyAngles(a, l, skin, circle, t, { ...swing, rise, steps:RAYS }), pts = ringPts(r, 1), lit = pts.filter((_, i) => r[i].lit); if (lit.length < 9) continue;
      const g = c.createRadialGradient(mid[0] * S, mid[1] * S, S * 0.15, mid[0] * S, mid[1] * S, S * (0.95 + 0.17 * l.i)); g.addColorStop(0, css(col, (0.2 - 0.03 * l.i) * l.light)); g.addColorStop(0.7, css(col, (0.22 - 0.03 * l.i) * l.light)); g.addColorStop(1, css(col, 0.08));
      path(c, pts); c.fillStyle = g; c.fill(); c.beginPath(); let pen = false; pts.forEach((p, i) => { const show = r[i].lit && !(a.waste > 0.1 && A.noise(i * 0.09 + l.i * 9, t * 0.8) < a.waste * 0.72); c[show && pen ? 'lineTo' : 'moveTo'](p[0], p[1]); pen = show; }); if (r[0].lit && pen) c.lineTo(...pts[0]);
      c.lineJoin = 'round'; c.strokeStyle = css(col, 0.15 * l.light); c.lineWidth = S * 0.05; c.stroke(); c.strokeStyle = css(blend(col, WHITE, 0.45), (0.85 - 0.1 * l.i) * l.light); c.lineWidth = Math.max(0.8, S * (0.011 - 0.0012 * l.i)); c.stroke();
      // grain: short strokes that climb the shell from the floor
      const run = A.ESSENCES[a.essence].run * 0.05; c.lineWidth = Math.max(0.7, S * 0.006); c.strokeStyle = css(blend(col, WHITE, 0.6), 0.5 * l.light); for (let j = 0; j < 7; j++) for (const s of [-1, 1]) { const u = ((j / 7 + t * run + A.hash(j, l.i) * 0.1) % 1 + 1) % 1; if (u * 90 > rise) continue; c.beginPath(); for (let m = 0; m < 9; m++) { const i = Math.round((((-90 + s * (u * 172 + m * 1.7)) % 360 + 360) % 360) / 360 * RAYS) % RAYS, y = 0.93 - 0.05 * l.i; c[m ? 'lineTo' : 'moveTo'](mix(mid[0] * S, pts[i][0], y), mix(mid[1] * S, pts[i][1], y)); } c.stroke(); } }
    if (a.stage) { const e = 0.03 * A.NATURES[a.nature].hug; c.lineCap = 'round'; for (const [w, al] of [[e * 3.4, 0.1], [e * 1.7, 0.2]]) for (const [m, n, r, s] of B) { c.beginPath(); c.moveTo(m[0] * S, m[1] * S); c.lineTo(n[0] * S, n[1] * S); c.lineWidth = (r + s + w * 2) * S; c.strokeStyle = css(col, al); c.stroke(); } c.lineCap = 'butt'; }
    // the mark of the cut
    const mark = f && a.stage ? A.trail(a, cut, cut.thrust ? p ?? 1 : p ?? 1, 0.5 + look.len, t, { since, hold:0.34 + 0.05 * a.stage }) : null, origin = add(q.chest, [0.06, 0.05, -0.1]), place = (e, r) => project(add(origin, cut.thrust ? [1, 0, 0.03] : dirOf(cut, e.deg), r)).map(v => v * S);
    const drawMark = () => { if (!mark || !mark.some(e => e.light > 0.02)) return; c.globalCompositeOperation = 'lighter';
      if (cut.thrust) { const e = mark[mark.length - 1], L0 = 0.55, L1 = 0.6 + look.len + (0.3 + 0.28 * a.stage) * e.reach, up = [], dn = [], w = look.half + 0.05 + 0.026 * a.stage; for (let j = 0; j <= 40; j++) { const m = j / 40, x = mix(L0, L1, m), h = w * Math.sin(Math.PI * Math.pow(m, 0.62)) , g = a.waste * 0.6 * A.edge(a, x * 1.4, t) * Math.sin(Math.PI * m), z = project(add(origin, [1, 0, 0.03], x)); up.push([z[0] * S, (z[1] - h - g) * S]); dn.push([(z[0]) * S, (z[1] + h + a.waste * 0.6 * A.edge(a, x * 1.4 + 20, t) * Math.sin(Math.PI * m)) * S]); } path(c, up.concat(dn.reverse())); c.fillStyle = css(col, 0.28 * e.light); c.fill(); c.strokeStyle = css(blend(col, WHITE, 0.7), 0.9 * e.light); c.lineWidth = S * 0.012; c.lineJoin = 'round'; c.stroke(); }
      else { for (let i = 1; i < mark.length; i++) { const x = mark[i - 1], y = mark[i]; if (y.gone) continue; const q0 = z => mix(z.r1, z.r0, z.whole), o0 = place(x, x.r1), o1 = place(y, y.r1), i0 = place(x, q0(x)), i1 = place(y, q0(y)), m0 = place(x, mix(q0(x), x.r1, 0.72)), m1 = place(y, mix(q0(y), y.r1, 0.72)); path(c, [o0, o1, i1, i0]); c.fillStyle = css(col, 0.34 * y.light); c.fill(); path(c, [o0, o1, m1, m0]); c.fillStyle = css(blend(col, WHITE, 0.45), 0.42 * y.light); c.fill(); c.beginPath(); c.moveTo(...o0); c.lineTo(...o1); c.strokeStyle = css(blend(col, WHITE, 0.75), y.light * (0.3 + 0.7 * y.whole)); c.lineWidth = S * 0.011; c.stroke(); } }
      c.globalCompositeOperation = 'source-over'; };
    c.globalCompositeOperation = 'source-over'; const behind = cut && !cut.thrust && depth(dirOf(cut, (cut.from + cut.to) / 2)) < 0; if (behind) drawMark();
    let tipLine = null; const bladeAt = (g, dir) => { const o = project(g), e = project(add(g, dir, 1)), ax = e[0] - o[0], ay = e[1] - o[1], sq = Math.max(0.3, Math.hypot(ax, ay)); c.save(); c.translate(o[0] * S, o[1] * S); c.rotate(Math.atan2(ay, ax)); blade(c, a, look, S, t, { squash:sq }); c.restore(); if (!tipLine || dir === d) tipLine = [o, [o[0] + ax * look.len, o[1] + ay * look.len], [ax / sq, ay / sq]]; };
    knight(c, S, q, look, a, t, bladeAt); if (!behind) drawMark();
    // waste
    if (dt && a.stage) { const T = tipLine, own = (s, x, y, nx, ny) => { s.x = x; s.y = y; const o = s.vx; s.vx = nx * o + (rand() - 0.5) * 0.3; s.vy = ny * o - s.vy; s.age = 0; bits.push(s); };
      for (const s of A.spill(a, look.len * (ph === 'path' ? 3 : 1), dt, rand)) own(s, mix(T[0][0], T[1][0], s.at), mix(T[0][1], T[1][1], s.at), -T[2][1] * s.side, T[2][0] * s.side);
      for (const s of A.spill(a, 1.2, dt, rand)) { const n = s.at * TAU, r = skin(s.at * 360) + A.STAGES[a.stage].body * 0.8; own(s, mid[0] + Math.cos(n) * r, mid[1] - Math.sin(n) * r, Math.cos(n), -Math.sin(n)); }
      age(bits, dt); if (bits.length > 500) bits.splice(0, bits.length - 500); }
    c.globalCompositeOperation = 'lighter'; for (const b of bits) { if (b.y > 0.06 && b.vy > 0) { b.y = 0.06; b.vy = 0; b.vx *= 0.8; } scrap(c, b, col, S); } c.globalCompositeOperation = 'source-over';
    if (st.angles) { c.lineWidth = 1; const ls = open.length ? open : []; for (const l of ls) { const r = A.bodyAngles(a, l, skin, circle, t, { ...swing, rise }), pts = ringPts(r); path(c, pts); c.setLineDash([3, 4]); c.strokeStyle = 'rgba(255,255,255,.45)'; c.stroke(); c.setLineDash([]); if (l === ls[ls.length - 1]) r.forEach((x, i) => { const n = rad(x.deg), s = x.skin; c.beginPath(); c.moveTo((mid[0] + Math.cos(n) * s) * S, (mid[1] - Math.sin(n) * s) * S); c.lineTo(...pts[i]); c.strokeStyle = `rgba(255,255,255,${x.lit ? 0.32 : 0.08})`; c.stroke(); c.fillStyle = '#fff'; c.fillRect(pts[i][0] - 1.2, pts[i][1] - 1.2, 2.4, 2.4); }); }
      if (cut && !cut.thrust) { const R1 = 0.5 + look.len; for (let i = 0; i <= A.STEPS; i++) { const g = { deg:mix(cut.from, cut.to, i / A.STEPS) }, x = place(g, R1 + 0.16), y = place(g, R1 + (i % 5 ? 0.22 : 0.28)); c.beginPath(); c.moveTo(...x); c.lineTo(...y); c.strokeStyle = f && i <= f.step ? '#fff' : 'rgba(255,255,255,.4)'; c.stroke(); }
        if (f) { for (const [g, s, w] of [[f.blade, '#fff', 2], [f.aura, css(blend(col, WHITE, 0.2)), 3]]) { c.beginPath(); c.moveTo(...place({ deg:g }, 0)); c.lineTo(...place({ deg:g }, R1 + 0.3)); c.strokeStyle = s; c.lineWidth = w; c.stroke(); } } } }
    if (o.onframe) o.onframe({ a, ph, f, cut });
  }
  return { set(x) { if (x.cut !== undefined && x.cut !== st.cut) clock = 0.9; if (['who', 'essence', 'nature'].some(k => k in x && x[k] !== st[k])) bits.length = 0; Object.assign(st, x); }, frame, seek(s) { clock = s; }, get clock() { return clock; }, WHOLE, TIMES, state:st };
}
function room(c, W, H, y, col, a, S) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, css(blend([13, 14, 18], col, 0.07))); g.addColorStop(y / H, css(blend([30, 31, 37], col, 0.16))); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = 2; const bh = S * 0.24, bw = S * 0.62; for (let r = 0; r * bh < y; r++) { const yy = y - S * 0.2 - r * bh; c.beginPath(); c.moveTo(0, yy); c.lineTo(W, yy); for (let x = (r % 2) * bw / 2 - bw * 0.3; x < W; x += bw) { c.moveTo(x, yy); c.lineTo(x, yy - bh); } c.stroke(); }
  for (const k of [0.06, 0.88]) { const x = W * k, w = S * 0.36; c.fillStyle = css(blend([18, 18, 23], col, 0.07)); c.fillRect(x - w / 2, 0, w, y - S * 0.2); c.fillStyle = css(blend([40, 41, 48], col, 0.16)); c.fillRect(x - w / 2, 0, w * 0.18, y - S * 0.2); c.fillStyle = css(blend([26, 26, 32], col, 0.1)); c.fillRect(x - w * 0.7, y - S * 0.36, w * 1.4, S * 0.17); }
  c.fillStyle = css(blend([20, 20, 25], col, 0.12)); c.fillRect(0, y - S * 0.2, W, H); c.fillStyle = css(blend([44, 45, 52], col, 0.22)); c.fillRect(0, y - S * 0.2, W, 2); c.strokeStyle = 'rgba(0,0,0,.35)'; for (let i = -9; i < 10; i++) { c.beginPath(); c.moveTo(W * 0.44 + i * S * 0.5, y - S * 0.2); c.lineTo(W * 0.44 + i * S * 1.15, H); c.stroke(); }
  if (a.stage) { const h = c.createRadialGradient(W * 0.44, y - S * 1.1, 0, W * 0.44, y - S * 1.1, S * (1.3 + 0.35 * a.stage)); h.addColorStop(0, css(col, 0.05 + 0.055 * a.stage)); h.addColorStop(1, css(col, 0)); c.fillStyle = h; c.fillRect(0, 0, W, H); }
}

/** A sword lying across a small canvas, with its own waste. */
function plate(cv, a0, look = LOOKS.thorin, o = {}) {
  const c = cv.getContext('2d'), bits = []; let seed = 11, t = o.t ?? 3; const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  return { frame(dt = 0) { const w = cv.clientWidth, h = cv.clientHeight, D = Math.min(2, globalThis.devicePixelRatio || 1); if (!w) return; if (cv.width !== Math.round(w * D)) { cv.width = Math.round(w * D); cv.height = Math.round(h * D); }
    const a = typeof a0 === 'function' ? a0() : a0, col = colourOf(a), tilt = o.tilt ?? -0.5; t += dt; const S = Math.min(w / ((look.len + 0.42) * Math.cos(tilt) + 0.22), h / ((look.len + 0.42) * Math.abs(Math.sin(tilt)) + 0.22)), m = (look.len * 0.5 - 0.06) * S, x0 = w / 2 - Math.cos(tilt) * m, y0 = h / 2 - Math.sin(tilt) * m;
    c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, w, h); c.translate(x0, y0); c.save(); c.rotate(tilt); blade(c, a, look, S, t); c.restore();
    if (dt) { for (const s of A.spill(a, look.len, dt, rand)) { const r = s.at * look.len, v = s.vx, nx = -Math.sin(tilt) * s.side, ny = Math.cos(tilt) * s.side; s.x = Math.cos(tilt) * r + nx * 0.1; s.y = Math.sin(tilt) * r + ny * 0.1; s.vx = nx * v; s.vy = ny * v - s.vy; s.age = 0; bits.push(s); } age(bits, dt); }
    c.globalCompositeOperation = 'lighter'; for (const b of bits) scrap(c, b, col, S); c.globalCompositeOperation = 'source-over'; } };
}
export { REST, dirOf, LOOKS, stage, plate, blade, colourOf };
