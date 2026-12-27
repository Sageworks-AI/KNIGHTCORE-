/* The connected body made visible, for building: ?body in the address of demos/passage.html.
 *   const v = bodyView(stage);  scene.add(v.mesh);  v.draw([{ name, id, f, act }]);  v.end();      // f: the figure of a knight (figures.js), act: the attack that runs, or null
 * JOINTS  a dot on each, with the bones between them.
 * WEIGHT  a cross where the centre of gravity is, and a line down to the floor. The shape of the feet that stand is drawn there, and a square where they push.
 * CLOCKS  a table of seconds: what a quarter turn costs each part, or what the cut that runs costs it. The part that turns now has a mark in front of it.
 * Everything here is read from link.now of joined.js and from knight-bodies.js. A knight whose pose is not corrected right now shows its joints only.
 */
import * as THREE from 'three';
import { clocksOf, cutClock } from '../core/knight-bodies.js';

const ROOM = 1600, PARTS = ['hips', 'trunk', 'arm', 'blade', 'foot'], INK = { bone:[0.75, 0.8, 0.9], joint:[1, 1, 1], weight:[1, 0.85, 0.2], feet:[0.4, 0.9, 1], push:[1, 0.45, 0.3] }, Q = Math.PI / 2;

/** Seconds for each part, and which of them turns now. Without a cut: a quarter turn, and a step of 0.6 m. */
export function clocksNow(id, act) {
  const C = clocksOf(id), cut = act && act.cuts[0], rest = { hips:C.hips(Q, 'in', 0.5), trunk:C.trunk(0.4, 'in'), arm:C.arm(0, Q, 'in'), blade:C.blade(0, Q, 'in'), foot:C.foot(0.6) }; if (!cut) return { times:rest, now:[] };
  const B = cutClock(id, cut), from = act.t - act.sk.wind + (B.lands - B.ready), now = []; for (const [n, a, b] of B.links) { rest[n] = b - a; if (from >= a && from <= b) now.push(n); } return { times:rest, now };        // the edge is halfway when the rules let the blow land
}

export function bodyView(stage) {
  const mesh = new THREE.Group(), P = new Float32Array(ROOM * 3), C = new Float32Array(ROOM * 3), geo = new THREE.BufferGeometry(); let n = 0;
  for (const [k, a] of [['position', P], ['color', C]]) geo.setAttribute(k, new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors:true, depthTest:false, transparent:true, toneMapped:false })); lines.frustumCulled = false; lines.renderOrder = 12; mesh.add(lines);
  const dots = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.035, 1), new THREE.MeshBasicMaterial({ color:'#ffffff', depthTest:false, transparent:true, toneMapped:false }), 120); dots.frustumCulled = false; dots.renderOrder = 13; mesh.add(dots);
  const box = document.createElement('table'), M = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(); box.className = 'clocks'; stage.append(box); let said = '';
  const put = (v, c) => { if (n >= ROOM) return; P.set([v.x, v.y, v.z], n * 3); C.set(c, n * 3); n++; }, line = (p, q, c) => { put(p, c); put(q, c); }, at = (o, v) => v.setFromMatrixPosition(o.matrixWorld);
  return {
    mesh,
    draw(list) {
      n = 0; let d = 0; const dot = v => { if (d < 120) dots.setMatrixAt(d++, M.makeTranslation(v.x, v.y, v.z)); };
      for (const { f } of list) {
        f.root.updateMatrixWorld(true); const { hips, torso, head, arms, legs } = f.rig, now = f.link?.now, bone = (p, q) => line(at(p, a), at(q, b), INK.bone);
        bone(hips, torso); bone(torso, head); for (const A of arms) { bone(torso, A.a); bone(A.a, A.e); bone(A.e, A.h); } for (const L of legs) { bone(hips, L.a); bone(L.a, L.k); bone(L.k, L.f); }
        for (const o of [hips, torso, head, ...arms.flatMap(A => [A.a, A.e, A.h]), ...legs.flatMap(L => [L.a, L.k, L.f])]) dot(at(o, a));
        if (!now?.on || !now.c) continue; const floor = (x, z, v) => { v.set(x, 0, z).applyMatrix4(f.root.matrixWorld); v.y += 0.03; return v; };
        a.set(...now.c).applyMatrix4(f.root.matrixWorld); for (const [x, y, z] of [[0.12, 0, 0], [0, 0.12, 0], [0, 0, 0.12]]) line(b.set(a.x - x, a.y - y, a.z - z).clone(), b.set(a.x + x, a.y + y, a.z + z), INK.weight); line(a, floor(now.c[0], now.c[2], b), INK.weight);
        now.shape?.forEach((p, i, all) => { const q = all[(i + 1) % all.length]; line(floor(...p, a), floor(...q, b), INK.feet); }); if (now.shape) { const [x, z] = now.p, s = 0.05; [[-s, -s], [s, -s], [s, s], [-s, s]].forEach(([i, j], k, all) => { const [u, v] = all[(k + 1) % 4]; line(floor(x + i, z + j, a), floor(x + u, z + v, b), INK.push); }); }
      }
      geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true; dots.count = d; dots.instanceMatrix.needsUpdate = true;
      const html = `<caption>Seconds for each part</caption><tr><th></th>${PARTS.map(p => `<th scope="col">${p}</th>`).join('')}</tr>` + list.map(({ name, id, act }) => { const { times, now } = clocksNow(id, act); return `<tr><th scope="row">${name}</th>${PARTS.map(p => `<td${now.includes(p) ? ' class="now"' : ''}>${now.includes(p) ? '▸' : ''}${times[p].toFixed(2)}</td>`).join('')}</tr>`; }).join(''); if (html !== said) box.innerHTML = said = html;
    },
    end() { mesh.parent?.remove(mesh); geo.dispose(); lines.material.dispose(); dots.geometry.dispose(); dots.material.dispose(); dots.dispose(); box.remove(); }
  };
}
