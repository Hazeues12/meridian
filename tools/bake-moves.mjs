// Real body movement for the heroes: node tools/bake-moves.mjs <mesh2motion>/static/assets/human/animations
// Reads Mesh2Motion's human clips (CC0) and keeps what the game's body has: torso, two-part arms and legs, and how high the hips ride.
// Limbs are stored as directions turned into the body's own hinges (hero/avatar.js), so nothing needs the original skeleton.
import fs from 'node:fs'; import * as THREE from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
globalThis.self = globalThis; globalThis.ProgressEvent ??= class {}; console.warn = () => {};
const D = process.argv[2], L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), V = (x, y, z) => new THREE.Vector3(x, y, z);
// our name: [clip, frames, loops, stands on the ground]
const CLIPS = { idle: ['idle-subtle', 16, 1, 1], walk: ['walk', 20, 1, 1], walkher: ['walk-female', 20, 1, 1], heavywalk: ['walk-large', 20, 1, 1], jog: ['jog', 16, 1, 1], sprint: ['sprint', 16, 1, 1], sneakrun: ['run-stealth', 16, 1, 1], armsback: ['run-anime', 16, 1, 1],
  guard: ['fighting-idle', 16, 1, 1], crouch: ['crouch-idle', 12, 1, 1], jab: ['fighting-left-jab', 14, 0, 1], cross: ['punch-cross', 14, 0, 1], hook: ['melee-hook', 16, 0, 1], pound: ['attack-ground-pound', 20, 0, 1], land: ['land-three-point', 24, 0, 1], landsoft: ['jump-land', 14, 0, 1],
  levitate: ['levitate-idle', 16, 1, 0], meditate: ['meditate', 12, 1, 0], glide: ['glide', 12, 1, 0], fall: ['freefall', 16, 1, 0], fly: ['flying-forward-super', 12, 1, 0], climb: ['climb-wall', 20, 1, 0], swing: ['rope-swing', 16, 1, 0],
  push: ['push', 12, 1, 1], blast: ['two-hand-blast', 16, 0, 1], spell: ['spell-simple-shoot', 14, 0, 1], powerup: ['power-up', 20, 0, 1], cheer: ['victory', 20, 1, 1], clap: ['clapping', 12, 1, 1] };
const HIP = 0.08, THIGH = 0.42, SHIN = 0.43, STAND = HIP + THIGH + SHIN, out = {}; let total = 0;
for (const [name, [file, n, loop, ground]] of Object.entries(CLIPS)) {
  const b = fs.readFileSync(`${D}/${file}.glb`), g = await L.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''), clip = g.animations[0], mix = new THREE.AnimationMixer(g.scene); mix.clipAction(clip).play();
  const at = (k) => { const v = V(), o = g.scene.getObjectByName(k); if (!o) throw new Error(k); o.getWorldPosition(v); return v.set(-v.x, v.y, -v.z); }; // ours look down -z
  const F = [], foot = []; const wobble = {};
  // one-off moves are cut to the part that matters: the seconds before and after the strike (hand furthest out, or lowest for a pound; first touch for a landing)
  let t0 = 0, len = clip.duration; const cut = { jab: [0.16, 0.34], cross: [0.2, 0.36], hook: [0.2, 0.26], pound: [0.42, 0.5], land: [0.02, 1.1], landsoft: [0.02, 0.6] }[name];
  if (cut) { let best = -1e9, peak = 0; for (let t = 0; t < clip.duration; t += 1 / 60) { mix.setTime(t); g.scene.updateMatrixWorld(true); const hands = ['hand_l', 'hand_r'].map((h) => at(h)), low = Math.min(at('foot_l').y, at('foot_r').y); const v = name === 'pound' ? -Math.max(hands[0].y, hands[1].y) - (t < 0.4 ? 9 : 0) : /^land/.test(name) ? (low < 0.16 ? 1000 - t : -t) : Math.max(...hands.map((h) => -h.z)); if (v > best + 1e-3) { best = v; peak = t; } } t0 = Math.max(0, peak - cut[0]); len = Math.min(clip.duration, peak + cut[1]) - t0; }
  for (let i = 0; i < n; i++) {
    mix.setTime(Math.min(clip.duration - 1e-4, t0 + i / (loop ? n : n - 1) * len)); g.scene.updateMatrixWorld(true);
    const up = at('neck_01').sub(at('pelvis')).normalize(), rt = at('upperarm_r').sub(at('upperarm_l')).normalize().add(at('thigh_r').sub(at('thigh_l')).normalize().multiplyScalar(0.8)); rt.addScaledVector(up, -rt.dot(up)).normalize();
    const T = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(rt, up, V().crossVectors(rt, up))), inv = T.clone().invert(), row = [...T.toArray(), 0], ends = [];
    for (const [a, m, e, sgn, pole] of [['upperarm_l', 'lowerarm_l', 'hand_l', -1, V(0, 0, -1)], ['upperarm_r', 'lowerarm_r', 'hand_r', -1, V(0, 0, -1)], ['thigh_l', 'calf_l', 'foot_l', 1, V(0, 0, 1)], ['thigh_r', 'calf_r', 'foot_r', 1, V(0, 0, 1)]]) {
      const A = at(a), M = at(m), E = at(e), U = M.clone().sub(A).applyQuaternion(inv).normalize(), W = E.clone().sub(M).applyQuaternion(inv).normalize(), bend = Math.acos(Math.max(-1, Math.min(1, U.dot(W))));
      let p = W.clone().addScaledVector(U, -W.dot(U)); const s = Math.min(1, Math.max(0, (bend - 0.08) / 0.25)); if (p.lengthSq() > 1e-8) p.normalize(); const q0 = pole.clone().addScaledVector(U, -pole.dot(U)).normalize(); p = q0.multiplyScalar(1 - s).addScaledVector(p, s).normalize(); // nearly straight limbs take the natural hinge
      const y = U.clone().negate(), z = p.clone().multiplyScalar(sgn), x = V().crossVectors(y, z).normalize(); z.crossVectors(x, y); const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      const key = a, w = wobble[key]; if (w && w.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); wobble[key] = q; row.push(...q.toArray(), sgn === -1 ? bend : -bend);
      if (sgn === 1) ends.push(V(a === 'thigh_l' ? -0.1 : 0.1, -HIP, 0).add(V(0, -THIGH, 0).applyQuaternion(q)).add(V(0, -SHIN * Math.cos(bend), SHIN * Math.sin(bend)).applyQuaternion(q)).applyQuaternion(T));
    }
    if (wobble.T && wobble.T.dot(T) < 0) for (let k = 0; k < 4; k++) row[k] *= -1; wobble.T = new THREE.Quaternion(...row.slice(0, 4));
    const clear = Math.min(at('foot_l').y, at('foot_r').y, at('ball_l').y + 0.09, at('ball_r').y + 0.09), low = Math.min(ends[0].y, ends[1].y); foot.push([ends, clear, low]); F.push(row);
  }
  const floor = Math.min(...foot.map((f) => f[1])); F.forEach((r, i) => { r[4] = ground ? -STAND - foot[i][2] + (foot[i][1] - floor) * 0.95 : 0; }); // hips ride so the lower foot touches, and leave the ground when the clip does
  let stride = 0; if (loop && ground) for (let i = 0; i < n; i++) { const a = foot[i][0], b = foot[(i + 1) % n][0], s = a[0].y < a[1].y ? 0 : 1; stride += Math.max(0, b[s].z - a[s].z); }
  const data = new Int16Array(F.flat().map((v) => Math.round(Math.max(-3.2, Math.min(3.2, v)) * 10000))); total += data.byteLength; out[name] = [n, loop, +len.toFixed(3), +stride.toFixed(3), Buffer.from(data.buffer).toString('base64')];
  const bob = F.map((r) => r[4]); console.log(name.padEnd(10), len.toFixed(2) + 's from ' + t0.toFixed(2), 'stride', stride.toFixed(2), 'speed', (stride / clip.duration).toFixed(1), 'bob', Math.min(...bob).toFixed(2), Math.max(...bob).toFixed(2), 'lean', (Math.asin(2 * (F[0][3] * F[0][0] - F[0][1] * F[0][2]) || 0)).toFixed(2));
}
fs.writeFileSync('src/data/moves.js', '// Body movement baked by tools/bake-moves.mjs from Mesh2Motion clips (CC0). [frames, loops, seconds, stride in body lengths, 25 numbers a frame x10000]\nexport const MOVES = ' + JSON.stringify(out) + ';\n'); console.log(total, 'bytes');
