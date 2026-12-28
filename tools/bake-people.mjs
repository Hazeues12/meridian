// Turns Microsoft Rocketbox avatars (MIT, github.com/microsoft/Microsoft-Rocketbox) into the game's crowd: public/people/<id>.bin and moves.bin.
//   node tools/bake-people.mjs <rocketbox checkout>        (needs: npm i --no-save meshoptimizer; python3 with Pillow)
// Fingers are set in the relaxed pose of the standing clip and folded into the hand, the face into the head, so 22 bones carry a person.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
globalThis.window = globalThis; globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) }; console.warn = () => {};
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js'), { MeshoptSimplifier: MS } = await import('meshoptimizer'); await MS.ready;
const SRC = path.join(process.argv[2], 'Assets'), OUT = 'public/people', TMP = fs.mkdtempSync('/tmp/people-'); fs.mkdirSync(OUT, { recursive: true });
export const BONES = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'L_Clavicle', 'L_UpperArm', 'L_Forearm', 'L_Hand', 'R_Clavicle', 'R_UpperArm', 'R_Forearm', 'R_Hand', 'L_Thigh', 'L_Calf', 'L_Foot', 'L_Toe0', 'R_Thigh', 'R_Calf', 'R_Foot', 'R_Toe0'];
const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20], N = BONES.length, HALF = new THREE.Matrix4().makeRotationY(Math.PI).multiply(new THREE.Matrix4().makeScale(0.01, 0.01, 0.01)), TURN = new THREE.Quaternion(0, 1, 0, 0);
const load = (f) => { const b = fs.readFileSync(f), o = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''); o.traverse((q) => { q.name = q.name.replace(/^Bip02/, 'Bip01'); }); o.updateMatrixWorld(true); return o; }, bone = (o, n) => o.getObjectByName('Bip01_' + n);
// name, folder, file, rows, and for long clips the stretch used (its last second melts into its own beginning, so it loops)
const CLIPS = [['walk', 'xy', 'walk_neutral_01', 24], ['stroll', 'xy', 'walk_neutral_02', 24], ['run', 'xy', 'run_neutral_01', 18], ['stand', 'static', 'idle_neutral_01', 44, 9], ['shift', 'static', 'idle_neutral_03', 48, 10], ['look', 'static', 'idle_look_around_01', 32], ['talk', 'static', 'gestic_talk_neutral_02', 60, 10], ['listen', 'static', 'gestic_listen_neutral_01', 40, 8]];
// movement: the turn of every bone in the world, and where the pelvis is
const head = { bones: BONES, parent: PARENT, clips: {} }, rot = [], pel = [], relaxed = {}; let row = 0;
for (const sex of ['m', 'f']) {
  head.clips[sex] = {};
  for (const [name, kind, file, frames, part] of CLIPS) {
    const o = load(`${SRC}/Animations/all_animations_max_motextr_${kind}/${sex}_${file}.max.fbx`), c = o.animations.sort((a, b) => b.tracks.length - a.tracks.length)[0], M = new THREE.AnimationMixer(o); M.clipAction(c).play(); const whole = c.duration, T = part && part < whole - 2 ? part : whole, from = T < whole ? 1.2 : 0, v = new THREE.Vector3(), q = new THREE.Quaternion(), at = (t) => { M.setTime(Math.min(t + from, whole * 0.99999)); o.updateMatrixWorld(true); };
    at(0); const a = bone(o, 'Pelvis').getWorldPosition(new THREE.Vector3()); if (name === 'stand') relaxed[sex] = Object.fromEntries(['L', 'R'].flatMap((s) => [0, 1, 2, 3, 4].flatMap((f) => ['', 1, 2].map((k) => `${s}_Finger${f}${k}`))).map((n) => [n, bone(o, n)?.quaternion.clone()]));
    at(T); const b = bone(o, 'Pelvis').getWorldPosition(new THREE.Vector3()), go = Math.hypot(b.x - a.x, b.z - a.z) / 100;
    head.clips[sex][name] = { row, frames, secs: +T.toFixed(3), go: kind === 'static' ? 0 : +go.toFixed(3) };
    for (let f = 0; f < frames; f++) { const t = f / frames, melt = from ? Math.max(0, t * T - (T - 1)) : 0, early = []; if (melt) { at(t * T - T); for (const n of BONES) early.push(bone(o, n).getWorldQuaternion(new THREE.Quaternion())); } at(t * T); for (const [k, n] of BONES.entries()) { bone(o, n).getWorldQuaternion(q); if (melt) q.slerp(early[k], melt * melt * (3 - 2 * melt)); q.premultiply(TURN); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); rot.push(q.x, q.y, q.z, q.w); } bone(o, 'Pelvis').getWorldPosition(v); pel.push(-(v.x - a.x - (b.x - a.x) * t) / 100, v.y / 100, -(v.z - a.z - (b.z - a.z) * t) / 100); }
    row += frames;
  }
}
head.rows = row;
const pack = (json, ...parts) => { let j = Buffer.from(JSON.stringify(json)); j = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]); const n = Buffer.alloc(4); n.writeUInt32LE(j.length); return Buffer.concat([n, j, ...parts.flatMap((p) => { const b = Buffer.from(p.buffer, p.byteOffset, p.byteLength); return [b, Buffer.alloc((4 - b.length % 4) % 4)]; })]); };
fs.writeFileSync(OUT + '/moves.bin', pack(head, Int16Array.from(rot, (v) => Math.round(v * 32767)), Float32Array.from(pel)));
const LIST = `F01 Adults/Female_Adult_01|F02 Adults/Female_Adult_02|F03 Adults/Female_Adult_03|F05 Adults/Female_Adult_05|F06 Adults/Female_Adult_06|F07 Adults/Female_Adult_07|F08 Adults/Female_Adult_08|F09 Adults/Female_Adult_09|F11 Adults/Female_Adult_11|F12 Adults/Female_Adult_12|F14 Adults/Female_Adult_14|F17 Adults/Female_Adult_17|FB1 Professions/Business_Female_01|M02 Adults/Male_Adult_02|M03 Adults/Male_Adult_03|M04 Adults/Male_Adult_04|M05 Adults/Male_Adult_05|M06 Adults/Male_Adult_06|M08 Adults/Male_Adult_08|M09 Adults/Male_Adult_09|M10 Adults/Male_Adult_10|M12 Adults/Male_Adult_12|M13 Adults/Male_Adult_13|M17 Adults/Male_Adult_17|M18 Adults/Male_Adult_18|M21 Adults/Male_Adult_21|MB2 Professions/Business_Male_02|MB5 Professions/Business_Male_05|MW1 Professions/Wood_Male_01|MD1 Professions/Delivery_Male_01|KF1 Children/Female_Child_01|KF2 Children/Female_Child_02|KM1 Children/Male_Child_01|KM2 Children/Male_Child_02`.split('|').map((l) => l.split(' '));
const only = process.argv[3]?.split(',');
for (const [id, dir] of LIST) {
  if (only && !only.includes(id)) continue; const base = `${SRC}/Avatars/${dir}`, sex = /Female/.test(dir) ? 'f' : 'm', o = load(`${base}/Export/${dir.split('/')[1]}.fbx`); let m = null; o.traverse((q) => { if (q.isSkinnedMesh && (!m || q.geometry.attributes.position.count > m.geometry.attributes.position.count)) m = q; });
  const S = m.skeleton, bind = S.boneInverses.map((q) => q.clone().invert()), g = m.geometry, P = g.attributes.position, W = g.attributes.skinWeight, I = g.attributes.skinIndex, U = g.attributes.uv, Nn = g.attributes.normal;
  const idx = (n) => S.bones.findIndex((b) => b.name === 'Bip01_' + n), home = S.bones.map((b) => { for (let q = b; q; q = q.parent) { const k = BONES.indexOf(q.name?.replace('Bip01_', '')); if (k >= 0) return k; } return 0; });
  const restOf = new Map(); o.traverse((q) => { if (q.isBone) { const i = S.bones.indexOf(q); restOf.set(q.name, i >= 0 ? bind[i] : q.matrixWorld.clone()); } }); const rest = BONES.map((n) => restOf.get('Bip01_' + n).clone());
  // the hand as it hangs: fingers turned as in the standing clip, everything else as modelled
  const posed = S.bones.map((b, i) => { const n = b.name.replace('Bip01_', ''); if (!/Finger/.test(n)) return bind[i]; const chain = []; for (let q = b; /Finger/.test(q.name); q = q.parent) chain.unshift(q); let M = restOf.get(chain[0].parent.name).clone(); for (const q of chain) { const p = new THREE.Vector3(), r = new THREE.Quaternion(), s = new THREE.Vector3(); restOf.get(q.parent.name).clone().invert().multiply(restOf.get(q.name)).decompose(p, r, s); M.multiply(new THREE.Matrix4().compose(p, relaxed[sex][q.name.replace('Bip01_', '')] ?? r, s)); } return M; }), fix = posed.map((M, i) => M.clone().multiply(S.boneInverses[i]));
  const n = P.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), ji = new Uint8Array(n * 4), jw = new Uint8Array(n * 4), part = new Uint8Array(n), v = new THREE.Vector3(), w = new THREE.Vector3(), t = new THREE.Vector3(), mats = [].concat(m.material).map((q) => (/head/i.test(q.name) ? 1 : /opac|hair|keff/i.test(q.name) ? 2 : 0)); for (const q of g.groups) part.fill(mats[q.materialIndex], q.start, q.start + q.count); let wild = 0;
  for (let i = 0; i < n; i++) {
    v.set(0, 0, 0); w.set(0, 0, 0); const sum = new Map(); let tot = 0; for (let k = 0; k < 4; k++) { const b = I.getComponent(i, k), f = W.getComponent(i, k); if (!f) continue; tot += f; v.addScaledVector(t.fromBufferAttribute(P, i).applyMatrix4(m.bindMatrix).applyMatrix4(fix[b]), f); w.addScaledVector(t.fromBufferAttribute(Nn, i).transformDirection(m.bindMatrix).transformDirection(fix[b]), f); sum.set(home[b], (sum.get(home[b]) ?? 0) + f); }
    v.divideScalar(tot || 1).applyMatrix4(HALF).toArray(pos, 3 * i); w.normalize().applyQuaternion(TURN).toArray(nor, 3 * i); const L = [...sum].sort((a, b) => b[1] - a[1]); let left = 255; L.forEach(([b, f], k) => { const q = k === L.length - 1 ? left : Math.min(left, Math.round(255 * f / tot)); ji[4 * i + k] = b; jw[4 * i + k] = q; left -= q; });
    let a = U.getX(i), b = U.getY(i); if (a < -0.001 || a > 1.001 || b < -0.001 || b > 1.001) { wild++; a -= Math.floor(a); b -= Math.floor(b); } const e = 1.5 / 512; uv[2 * i] = (part[i] + Math.min(1 - e, Math.max(e, a))) / 3; uv[2 * i + 1] = Math.min(1 - e, Math.max(e, b));
  }
  const G0 = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['ji', Float32Array.from(ji), 4], ['jw', Float32Array.from(jw), 4]]) G0.setAttribute(k, new THREE.BufferAttribute(a, s)); const G = mergeVertices(G0, 1e-4), A = G.attributes, c = A.position.count, full = Uint32Array.from(G.index.array);
  // two lighter copies that share the same points; hair strips are thinned less than cloth
  const hair = [], body = []; for (let i = 0; i < full.length; i += 3) (A.uv.getX(full[i]) > 2 / 3 ? hair : body).push(full[i], full[i + 1], full[i + 2]); const attr = new Float32Array(c * 5); for (let i = 0; i < c; i++) { attr.set([A.normal.getX(i), A.normal.getY(i), A.normal.getZ(i), A.uv.getX(i) * 3, A.uv.getY(i)], 5 * i); }
  const thin = (list, want, err) => (list.length <= want * 3 ? Uint32Array.from(list) : MS.simplifyWithAttributes(Uint32Array.from(list), A.position.array, 3, attr, 5, [0.4, 0.4, 0.4, 0.9, 0.9], null, want * 3, err, [])[0]), sloppy = (list, want) => { let r = thin(list, want, 0.6); if (r.length > want * 3 * 1.3) r = MS.simplifySloppy(Uint32Array.from(list), A.position.array, 3, null, want * 3, 1)[0]; return r; };
  const lods = [[4600, 900, 0.02], [1150, 260, 0.2]].map(([b, h, e]) => { const x = thin(body, b, e), y = thin(hair, h, e); const r = new Uint32Array(x.length + y.length); r.set(x); r.set(y, x.length); return r; }); { const x = sloppy(body, 330), y = thin(hair, 60, 0.5), r = new Uint32Array(x.length + y.length); r.set(x); r.set(y, x.length); lods.push(r); }
  const used = new Map(), order = []; const ix = lods.map((l) => Uint16Array.from(l, (i) => { let k = used.get(i); if (k === undefined) { k = order.length; used.set(i, k); order.push(i); } return k; })); const nv = order.length, take = (a, s, T, f) => { const r = new T(nv * s); order.forEach((i, k) => { for (let j = 0; j < s; j++) r[k * s + j] = f(a.array[i * s + j]); }); return r; };
  const restL = rest.map((M) => { const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); HALF.clone().multiply(M).decompose(p, q, s); return [...p.toArray(), ...q.toArray()].map((x) => +x.toFixed(5)); });
  execFileSync('python3', ['-c', `
import sys,glob
from PIL import Image
d,out=sys.argv[1:3]; S=512; A=Image.new('RGBA',(3*S,S),(0,0,0,255)); f=glob.glob(d+'/*_color.tga'); pick=lambda k:next((x for x in f if k in x),None)
for i,k in enumerate(['body','head','opacity']):
    p=pick(k) or (pick('keffiyeh') if k=='opacity' else None)
    if not p: continue
    im=Image.open(p).convert('RGBA' if k=='opacity' and Image.open(p).mode=='RGBA' else 'RGB').resize((S,S),Image.LANCZOS)
    if im.mode!='RGBA': im.putalpha(255)
    A.paste(im,(i*S,0))
A.save(out,quality=82,method=6,alpha_quality=85,exact=False)`, base + '/Textures', `${TMP}/${id}.webp`]); const img = fs.readFileSync(`${TMP}/${id}.webp`);
  let top = 0; for (let i = 0; i < c; i++) top = Math.max(top, A.position.getY(i));
  const J = { id, sex, tall: +top.toFixed(3), verts: nv, index: ix.map((q) => q.length), rest: restL, image: img.length };
  fs.writeFileSync(`${OUT}/${id}.bin`, pack(J, take(A.position, 3, Int16Array, (x) => Math.round(x * 12000)), take(A.normal, 3, Int8Array, (x) => Math.round(x * 127)), take(A.uv, 2, Uint16Array, (x) => Math.round(x * 65535)), take(A.ji, 4, Uint8Array, (x) => x), take(A.jw, 4, Uint8Array, (x) => x), ...ix, img));
  console.log(id, dir.split('/')[1], 'tall', top.toFixed(2), 'verts', nv, 'tris', ix.map((q) => q.length / 3).join('/'), 'of', full.length / 3, 'uv out', wild, 'webp', (img.length / 1024 | 0) + 'k', 'file', (fs.statSync(`${OUT}/${id}.bin`).size / 1024 | 0) + 'k');
}
console.log('moves', row, 'rows', JSON.stringify(head.clips.m));
