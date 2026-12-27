/* The body of the Quern: a millstone on four timber legs, with a smaller stone under its front that opens as a jaw. An example of a body of one's own.
 *   quern(def, { size, three, colours, glow }) => { root, body, tip, k, height, pose(state, dt) }      // docs/14-packs.md says what each of these is
 * It faces +x and stands on y 0. three is handed in, so this file needs nothing of view-3d.
 */
export function quern(def, { size, three:T, glow }) {
  const root = new T.Group(), body = new T.Group(), group = (parent, x = 0, y = 0, z = 0) => { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const stone = new T.MeshStandardMaterial({ color:'#8d8a7e', roughness:0.95, flatShading:true }), dark = new T.MeshStandardMaterial({ color:'#55534c', roughness:1, flatShading:true }), wood = new T.MeshStandardMaterial({ color:'#5a4330', roughness:1, flatShading:true });
  const light = c => new T.MeshStandardMaterial({ color:'#10201e', emissive:new T.Color(c), emissiveIntensity:1, roughness:0.4, flatShading:true }), water = light(glow[def.els[1]]), seam = light(glow[def.els[0]]);
  const put = (parent, geometry, material, x = 0, y = 0, z = 0, turn = 0) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); m.rotation.y = turn; m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const HIP = 0.72, HIGH = 1.12, SNOUT = 0.42;                                            // where the legs begin, and the middle of the upper stone
  root.add(body); body.scale.setScalar(size);

  // the upper stone: a wheel lying flat, with furrows from the eye to the rim, and an iron band
  const top = group(body, -0.08, HIGH, 0); top.rotation.z = -0.1; put(top, new T.CylinderGeometry(1, 1.08, 0.5, 18), stone); put(top, new T.CylinderGeometry(1.1, 1.1, 0.12, 18), dark, 0, -0.02);
  put(top, new T.CylinderGeometry(0.62, 0.8, 0.12, 12), stone, 0, 0.29); put(top, new T.CylinderGeometry(0.24, 0.24, 0.16, 8), water, 0, 0.32);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; put(top, new T.BoxGeometry(0.44, 0.05, 0.05), i % 3 ? dark : seam, Math.cos(a) * 0.82, 0.255, Math.sin(a) * 0.82, -a + 0.5); }
  // the lower stone: smaller, under the front, and the water shows between the two
  const jaw = group(body, SNOUT, 0.76, 0); put(jaw, new T.CylinderGeometry(0.78, 0.78, 0.1, 14), water, 0, 0.1); put(jaw, new T.CylinderGeometry(0.84, 0.7, 0.3, 14), dark, 0, -0.1);
  for (let i = -2; i <= 2; i++) put(jaw, new T.BoxGeometry(0.16, 0.2, 0.12), stone, Math.cos(i * 0.34) * 0.8, 0.14, Math.sin(i * 0.34) * 0.8, -i * 0.34);
  // four legs, called as the limbs of the plan are: foreR, foreL, hindR, hindL. Beams go out and up from under the stone, and come down in a stone foot
  const legs = {}; for (const [id, deg] of [['foreR', 42], ['foreL', -42], ['hindR', 138], ['hindL', -138]]) {
    const a = deg * Math.PI / 180, g = legs[id] = group(body, Math.cos(a) * 0.7, HIP, Math.sin(a) * 0.7), out = group(g); out.rotation.y = -a;
    const beam = put(out, new T.BoxGeometry(0.9, 0.2, 0.24), wood, 0.36, 0.1); beam.rotation.z = 0.42; put(out, new T.IcosahedronGeometry(0.19, 0), dark, 0.76, 0.28); put(out, new T.CylinderGeometry(0.13, 0.2, 0.86, 6), wood, 0.82, -0.18); put(out, new T.CylinderGeometry(0.24, 0.33, 0.26, 7), stone, 0.84, 0.13 - HIP);
  }

  let up = 0, hit = 0, sag = 0;
  function pose(s, dt) {
    const act = s.act, wind = act ? Math.min(1, act.p / act.wind) : 0, landed = act && act.p >= act.wind ? Math.max(0, 1 - (act.p - act.wind) / (1 - act.wind) * 1.6) : 0, fallen = Math.min(1, s.fallen || 0), near = (v, to, rate) => v + (to - v) * Math.min(1, dt * rate), used = (act && act.limbs || []).map(l => l.id ?? l);
    up = near(up, act && !landed ? wind : 0, 14); hit = near(hit, landed, 26); sag = near(sag, s.spent ? 1 : 0, 4);
    const step = s.time * (3 + (s.v || 1)), walk = Math.min(1, s.moving || 0) * (1 - fallen);
    for (const [i, id] of ['foreR', 'hindL', 'foreL', 'hindR'].entries()) { const g = legs[id], on = used.includes(id), p = step + (i < 2 ? 0 : Math.PI); g.rotation.z = Math.sin(p) * 0.35 * walk + (on ? up * 0.9 - hit * 0.5 : 0); g.position.y = HIP + Math.max(0, Math.cos(p)) * 0.14 * walk + (on ? up * 0.3 : 0); }
    const whole = act && !used.length; top.position.y = HIGH + (whole ? up * 0.45 : 0) - hit * 0.12 - sag * 0.12 + Math.sin(s.time * 1.7) * 0.015; top.rotation.y += dt * (s.frenzy ? 6 : 0.25 + (whole ? up * 7 : 0)) * (1 - fallen);
    jaw.rotation.z = -0.16 - (used.includes('head') || whole ? up * 0.5 : 0) + hit * 0.2; jaw.position.x = SNOUT + (used.includes('head') ? hit * 0.35 : 0);
    body.position.x = -(s.hurt || 0) * 0.1; body.rotation.z = -0.1 * up + 0.12 * hit - 0.1 * sag; body.rotation.x = fallen * 0.5; body.scale.set(size, size * (1 - 0.5 * fallen - 0.08 * sag), size);
    water.emissiveIntensity = s.coreOff ? 0.05 : (s.open ? 2 : 0.8 + up) * (1 - 0.7 * sag); seam.emissiveIntensity = 0.5 + up * 0.9 + (s.frenzy ? 0.8 : 0);
  }
  return { root, body, tip:jaw, k:size, height:1.6 * size, pose };
}
