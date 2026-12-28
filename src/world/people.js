// The people of the crowds: one jointed body, shaped in rings like a tailor's dummy, with a face, five hairstyles, skirts, jackets and backpacks.
// Knees and elbows bend on the graphics card, so hundreds of walkers cost two draw calls. The same body cut at the joints serves people knocked limp.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addDetailedFace, FACE_MATERIAL as FM } from './person-face.js';

const hash = (n) => { const s = Math.sin(n * 91.7 + 17.3) * 43758.5453; return s - Math.floor(s); };
const pick = (list, r) => list[Math.floor(r * list.length) % list.length];

// A broad range of real skin tones, and everyday clothes
export const SKIN = [0xf1c9a5, 0xe0ac86, 0xc68a62, 0xa86c45, 0x8d5532, 0x6b3e25, 0x4a2a19, 0xf3d2b8];
const TOPS = [0xe8e6e1, 0x1d1f24, 0x2c4a7a, 0x8f2b2b, 0x3f6b46, 0x6e6e72, 0xc9b27a, 0x5b3f6e, 0xd77f3c, 0x9ab7d3, 0xb33b5a];
const BOTTOMS = [0x2a3448, 0x1a1a1e, 0x4b5160, 0xb7a685, 0x39404d, 0x5e4a3a];
// What each point of the body is made of, and which limb moves it.
const M = { skin: 0, top: 1, bottom: 2, hair: 3, shoe: 4, eye: 5, bag: 6, sleeve: 7, shin: 8, lip: 9, coat: 10 }, LIMB = { none: 0, armL: 1, armR: 2, legL: 3, legR: 4, head: 5, skirt: 6 };
// Pieces only some people have: 0 everyone; 1 short hair, 2 long hair, 3 bun, 4 curls, 5 cap; 6 skirt; 7 open jacket; 8 backpack
export const VAR = { short: 1, long: 2, bun: 3, curls: 4, cap: 5, skirt: 6, jacket: 7, pack: 8 };
const HAIR = [0x17120f, 0x17120f, 0x2b1c13, 0x4a2f1c, 0x7a5230, 0xb08a50, 0x8d8a86, 0xd9d6cf, 0x7a3a1e], BAGS = [0x23262d, 0x5b2f2f, 0x2f4a3a, 0x7a6a4c, 0x33425e];

class Dummy {
  constructor(seg) { this.seg = seg; this.p = []; this.a = []; this.i = []; }
  /** A tube of rings [y, half width, half depth, z offset, x offset]; sq squares it off a little. */
  tube(rings, mat, limb, v = 0, { seg = this.seg, cap = 3, sq = 0, x = 0, from = 0, to = 1 } = {}) {
    const n0 = this.p.length / 3, full = to - from >= 1, n = full ? seg : seg + 1; rings.forEach(([y, w, d, oz = 0, ox = 0], r) => { for (let k = 0; k < n; k++) { const t = (from + (to - from) * k / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), q = 1 + sq * (Math.abs(c * s) * 1.1); this.p.push(x + ox + s * w * q, y, oz + c * d * q); this.a.push(Array.isArray(mat) ? mat[r] : mat, limb, v); } });
    for (let r = 0; r + 1 < rings.length; r++) for (let k = 0; k < seg; k++) { const a = n0 + r * n + k, b = n0 + r * n + (full ? (k + 1) % n : k + 1); this.i.push(a, a + n, b, b, a + n, b + n); }
    for (const [bit, r, flip] of [[1, 0, true], [2, rings.length - 1, false]]) if (cap & bit && full) { const [y, , , oz = 0, ox = 0] = rings[r], c = this.p.length / 3; this.p.push(x + ox, y, oz); this.a.push(Array.isArray(mat) ? mat[r] : mat, limb, v); for (let k = 0; k < seg; k++) { const a = n0 + r * n + k, b = n0 + r * n + (k + 1) % n; if (flip) this.i.push(c, a, b); else this.i.push(c, b, a); } } return this;
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(this.a, 3)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
}
export const JOINT = { hip: 0.9, knee: 0.5, shoulder: 1.4, elbow: 1.13, neck: 1.48, hipX: 0.088, shoulderX: 0.185 };
/** One person, 1.74 m tall, facing -z. detail 0: near, with a face and hair; 1: a light copy for further off. */
export function buildPeople(detail = 0) {
  const near = detail === 0, D = new Dummy(near ? 12 : 6), few = near ? 8 : 5, pick2 = (l) => (near ? l : l.filter((_, i) => i % 2 === 0 || i === l.length - 1));
  // trunk: hips in trousers, then the shirt over shoulders that slope to the neck
  D.tube([[0.8, 0.12, 0.09, 0.005], [0.88, 0.16, 0.112, 0.012], [0.97, 0.158, 0.104, 0.006]], M.bottom, LIMB.none, 0, { cap: 1, sq: 0.12 });
  D.tube(pick2([[0.93, 0.165, 0.112, 0.008], [1.02, 0.15, 0.1, 0.002], [1.12, 0.152, 0.102, -0.002], [1.24, 0.172, 0.116, -0.004], [1.33, 0.184, 0.112, 0], [1.392, 0.176, 0.09, 0.006], [1.432, 0.118, 0.074, 0.012], [1.475, 0.062, 0.058, 0.012]]), M.top, LIMB.none, 0, { cap: 2, sq: 0.14 });
  D.tube([[1.44, 0.05, 0.052, 0.012], [1.545, 0.047, 0.052, 0.006]], M.skin, LIMB.head, 0, { cap: 0, seg: few });
  // Near pedestrians get a sculpted anatomical facial mesh. The distant
  // copy keeps its original inexpensive silhouette.
  if (near) addDetailedFace(D,M,LIMB);
  else D.tube(pick2([[1.502, 0.026, 0.03, -0.034], [1.514, 0.044, 0.054, -0.022], [1.545, 0.06, 0.08, -0.008], [1.585, 0.069, 0.09, 0], [1.625, 0.073, 0.095, 0.002], [1.665, 0.073, 0.094, 0.004], [1.7, 0.063, 0.08, 0.006], [1.726, 0.04, 0.052, 0.008], [1.738, 0.012, 0.016, 0.008]]), M.skin, LIMB.head, 0, { sq: 0.06 });
  // hair
  const crown = [[1.663, 0.086, 0.109, 0.008], [1.7, 0.079, 0.099, 0.009], [1.73, 0.053, 0.071, 0.010], [1.752, 0.014, 0.018, 0.012]], back = { from: -0.36, to: 0.36, cap: 0 };
  D.tube(pick2(crown), M.hair, LIMB.head, near ? VAR.short : 0, { cap: 2, seg: near ? 10 : 6 }); if (near) { D.tube([[1.55, 0.066, 0.086, 0.012], [1.6, 0.08, 0.1, 0.01], [1.668, 0.083, 0.1, 0.012]], M.hair, LIMB.head, VAR.short, { ...back, from: -0.27, to: 0.27, seg: 7 });
    D.tube(crown, M.hair, LIMB.head, VAR.long, { cap: 2, seg: 10 }); D.tube([[1.36, 0.098, 0.05, 0.062], [1.45, 0.1, 0.075, 0.045], [1.54, 0.088, 0.098, 0.018], [1.62, 0.086, 0.103, 0.01], [1.668, 0.083, 0.1, 0.012]], M.hair, LIMB.head, VAR.long, { ...back, from: -0.31, to: 0.31, seg: 9 });
    D.tube(crown, M.hair, LIMB.head, VAR.bun, { cap: 2, seg: 10 }); D.tube([[1.57, 0.06, 0.08, 0.016], [1.62, 0.08, 0.1, 0.01], [1.668, 0.083, 0.1, 0.012]], M.hair, LIMB.head, VAR.bun, { ...back, from: -0.26, to: 0.26, seg: 7 }); D.tube([[1.66, 0.02, 0.02, 0.118], [1.685, 0.042, 0.04, 0.118], [1.72, 0.036, 0.035, 0.116], [1.738, 0.012, 0.012, 0.114]], M.hair, LIMB.head, VAR.bun, { seg: 7 });
    D.tube([[1.56, 0.07, 0.07, 0.04], [1.61, 0.106, 0.118, 0.022], [1.67, 0.118, 0.132, 0.014], [1.73, 0.105, 0.118, 0.014], [1.775, 0.066, 0.075, 0.014], [1.79, 0.02, 0.022, 0.014]], M.hair, LIMB.head, VAR.curls, { cap: 2, from: -0.3, to: 0.3, seg: 9 }); D.tube([[1.678, 0.092, 0.104, 0.012], [1.73, 0.102, 0.114, 0.014], [1.775, 0.066, 0.075, 0.014], [1.79, 0.02, 0.022, 0.014]], M.hair, LIMB.head, VAR.curls, { cap: 2, seg: 10 });
    D.tube([[1.652, 0.086, 0.110, 0.006], [1.7, 0.082, 0.103, 0.009], [1.742, 0.054, 0.064, 0.012], [1.753, 0.012, 0.014, 0.012]], M.bag, LIMB.head, VAR.cap, { cap: 2, seg: 10 }); D.tube([[1.654, 0.062, 0.06, -0.094], [1.664, 0.062, 0.06, -0.09]], M.bag, LIMB.head, VAR.cap, { seg: 8 }); D.tube([[1.57, 0.06, 0.08, 0.016], [1.62, 0.079, 0.099, 0.01], [1.66, 0.08, 0.1, 0.01]], M.hair, LIMB.head, VAR.cap, { ...back, from: -0.25, to: 0.25, seg: 6 }); }
  for (const [s, arm, leg] of [[-1, LIMB.armL, LIMB.legL], [1, LIMB.armR, LIMB.legR]]) {
    // arm: shoulder cap, upper arm, elbow, forearm, hand
    D.tube(pick2([[1.412, 0.018, 0.024, 0.008, s * -0.012], [1.395, 0.036, 0.044, 0.006, s * -0.006], [1.345, 0.046, 0.052, 0.004, s * 0.008], [1.26, 0.045, 0.049, 0.002, s * 0.022], [1.17, 0.04, 0.044, 0.002, s * 0.026]]), M.top, arm, 0, { seg: few, x: s * JOINT.shoulderX, cap: 1 });
    D.tube(pick2([[1.175, 0.041, 0.045, 0.002, s * 0.026], [1.13, 0.0395, 0.043, 0, s * 0.03], [1.05, 0.036, 0.039, -0.002, s * 0.034], [0.93, 0.0265, 0.03, -0.004, s * 0.038], [0.9, 0.024, 0.028, -0.005, s * 0.038]]), M.sleeve, arm, 0, { seg: few, x: s * JOINT.shoulderX, cap: 0 });
    D.tube(pick2([[0.905, 0.019, 0.025, -0.005, s * 0.038], [0.87, 0.021, 0.039, -0.008, s * 0.038], [0.82, 0.02, 0.041, -0.012, s * 0.036], [0.77, 0.014, 0.028, -0.018, s * 0.032], [0.745, 0.008, 0.014, -0.02, s * 0.03]]), M.skin, arm, 0, { seg: near ? 6 : 4, x: s * JOINT.shoulderX, cap: 2 });
    // leg: thigh, knee, calf, shoe
    D.tube(pick2([[0.92, 0.07, 0.088, 0.008], [0.84, 0.081, 0.092, 0.006], [0.7, 0.07, 0.078, 0.002], [0.56, 0.057, 0.063, -0.002], [0.5, 0.053, 0.06, -0.004]]), M.bottom, leg, 0, { seg: few, x: s * JOINT.hipX, cap: 0 });
    D.tube(pick2([[0.5, 0.053, 0.06, -0.004], [0.42, 0.052, 0.061, 0.006], [0.32, 0.05, 0.058, 0.01], [0.2, 0.042, 0.047, 0.006], [0.085, 0.041, 0.047, 0.002]]), M.shin, leg, 0, { seg: few, x: s * JOINT.hipX, cap: 0 });
    D.tube(near ? [[0, 0.043, 0.132, -0.052], [0.03, 0.046, 0.135, -0.052], [0.058, 0.041, 0.112, -0.034], [0.09, 0.036, 0.062, 0.004], [0.115, 0.034, 0.046, 0.006]] : [[0, 0.043, 0.132, -0.052], [0.05, 0.043, 0.12, -0.044], [0.1, 0.034, 0.05, 0.004]], M.shoe, leg, 0, { seg: near ? 8 : 5, x: s * JOINT.hipX, cap: 3, sq: 0.1 });
  }
  D.tube(pick2([[1.0, 0.158, 0.11, 0.006], [0.92, 0.178, 0.13, 0.008], [0.78, 0.196, 0.155, 0.006], [0.62, 0.212, 0.176, 0.004], [0.55, 0.218, 0.184, 0.004]]).reverse(), M.bottom, LIMB.skirt, VAR.skirt, { cap: 0 });
  if (near) { D.tube([[0.8, 0.186, 0.132, 0.012], [0.93, 0.178, 0.126, 0.01], [1.1, 0.166, 0.116, 0.004], [1.26, 0.184, 0.128, 0], [1.37, 0.192, 0.116, 0.004], [1.43, 0.14, 0.09, 0.012], [1.47, 0.082, 0.078, 0.014]], M.coat, LIMB.none, VAR.jacket, { from: -0.43, to: 0.43, seg: 13, cap: 0, sq: 0.12 });
    D.tube([[0.98, 0.1, 0.05, 0.17], [1.02, 0.13, 0.075, 0.175], [1.2, 0.132, 0.078, 0.175], [1.33, 0.118, 0.066, 0.165], [1.38, 0.07, 0.04, 0.15]], M.bag, LIMB.none, VAR.pack, { seg: 8, sq: 0.35 }); for (const s of [-1, 1]) D.tube([[1.05, 0.017, 0.008, -0.108, s * 0.1], [1.25, 0.017, 0.008, -0.126, s * 0.105], [1.4, 0.02, 0.03, -0.075, s * 0.098], [1.44, 0.02, 0.06, 0.02, s * 0.092]], M.bag, LIMB.none, VAR.pack, { seg: 4, cap: 0 }); }
  return D.geometry();
}

/** The same body cut at its joints, for people knocked off their feet (sim/ragdoll.js moves the pieces). Each piece hangs from its joint. */
export function buildPersonParts() {
  const g = buildPeople(0), P = g.attributes.position.array, N = g.attributes.normal.array, A = g.attributes.aKind.array, I = g.index.array;
  const take = (limb, tone, dx, dy) => { const p = [], n = [], c = []; for (let t = 0; t < I.length; t += 3) { const v = I[t]; if (!limb.includes(A[3 * v + 1]) || (A[3 * v + 2] !== 0 && A[3 * v + 2] !== VAR.short)) continue; for (let k = 0; k < 3; k++) { const q = I[t + k]; p.push(P[3 * q] - dx, P[3 * q + 1] - dy, P[3 * q + 2]); n.push(N[3 * q], N[3 * q + 1], N[3 * q + 2]); c.push(...(tone[A[3 * q]] ?? [1, 1, 1])); } }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return mergeVertices(o, 1e-4); };
  const dark = [0.12, 0.12, 0.13], X = JOINT.shoulderX, H = JOINT.hipX;
  return { body: take([LIMB.none], { [M.bottom]: [0.4, 0.4, 0.46] }, 0, 0), head: take([LIMB.head], { [M.hair]: [0.16, 0.12, 0.1], [M.eye]: [0.08, 0.07, 0.07], [M.lip]: [0.7, 0.46, 0.42], [FM.white]: [.85,.82,.75], [FM.iris]: [.24,.16,.1], [FM.pupil]: [.03,.025,.02], [FM.lid]: [.6,.42,.36], [FM.crease]: [.35,.20,.17], [FM.ear]: [.7,.45,.38], [FM.brow]: [.19,.12,.08] }, 0, 0), arm: take([LIMB.armR], { [M.skin]: [0.95, 0.78, 0.66] }, X, JOINT.shoulder), leg: take([LIMB.legR], { [M.shoe]: dark }, H, JOINT.hip), shoulder: [X, JOINT.shoulder], hip: [H, JOINT.hip] };
}

/** Deterministic look for a pedestrian: clothes, skin, hair, build. Everything follows from the id (and the age, when it is known). */
export function lookOf(id, age = 0) {
  const h = (k) => hash(id + k), kid = age > 0 && age < 15, old = age >= 65 || (!age && h(0.91) < 0.1), her = h(0.57) < 0.5, u = h(0.43);
  const hair = kid ? (her ? (u < 0.6 ? VAR.long : VAR.bun) : VAR.short) : her ? (u < 0.46 ? VAR.long : u < 0.68 ? VAR.bun : u < 0.84 ? VAR.curls : u < 0.93 ? VAR.short : VAR.cap) : u < 0.66 ? VAR.short : u < 0.76 ? VAR.curls : u < 0.92 ? VAR.cap : u < 0.96 ? VAR.long : 0;
  const skirt = her && h(0.21) < 0.24, shorts = !skirt && h(0.23) < 0.14, coat = !kid && h(0.29) < 0.42, pack = h(0.37) < (kid ? 0.6 : 0.2), sleeve = coat || h(0.47) < 0.55;
  return { top: pick(TOPS, h(0)), bottom: pick(BOTTOMS, h(0.31)), skin: pick(SKIN, h(0.77)), hairColor: old ? pick([0x8d8a86, 0xd9d6cf, 0xb9b6b0], h(0.61)) : pick(HAIR.slice(0, 6), h(0.61)), coat: pick(TOPS.filter((_, i) => i !== 0), h(0.83)), bag: pick(BAGS, h(0.89)), scale: kid ? 0.6 + Math.max(0, age - 4) * 0.032 : 0.92 + h(0.13) * 0.14 - (her ? 0.02 : -0.02), kid, old, her,
    face: [h(1.17),h(1.91),h(2.49),h(3.37)], flags: hair + (skirt ? 8 : 0) + (coat ? 16 : 0) + (pack ? 32 : 0) + (sleeve ? 64 : 0) + (shorts || skirt ? 128 : 0) };
}

/** Cache appearance for this actor; named residents originate in their permanent household seed. */
export function lookForActor(a) {
  a.lookSeed ??= a.citizen?.s ?? a.id;
  a.lookAge ??= a.citizen?.age ?? 0;
  if (!a.look) a.look = lookOf(a.lookSeed, a.lookAge);
  return a.look;
}

const DECL = `attribute vec3 aKind; attribute vec4 aTone, aPose; attribute vec3 aTone2; attribute vec4 aFace; uniform float uFaceTime; varying vec3 vTone;
vec3 tone_(float v) { return vec3(floor(v / 65536.), mod(floor(v / 256.), 256.), mod(v, 256.)) / 255.; }
bool bit_(float f, float b) { return mod(floor(f / b), 2.) > .5; }
void bend_(inout vec3 p, inout vec3 n, float y0, float z0, float a) { float c = cos(a), s = sin(a), y = p.y - y0, z = p.z - z0; p.y = y0 + y * c - z * s; p.z = z0 + y * s + z * c; n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); }
// a captured walk and jog as short curves of the step phase (tools/fit-walk.mjs, Mesh2Motion CC0): positive swings forward
float hip_(float p, float r) { vec4 a = mix(vec4(0.205, 0., -0.427, -0.043), vec4(0.374, 0., -1.001, 0.182), r); vec3 b = mix(vec3(0.116, 0.039, -0.078), vec3(0.219, 0.067, -0.135), r); return a.x + dot(a.yz, vec2(cos(p), sin(p))) + a.w * cos(2. * p) + b.x * sin(2. * p) + b.y * cos(3. * p) + b.z * sin(3. * p); }
float knee_(float p, float r) { vec4 a = mix(vec4(0.604, -0.416, -0.226, 0.112), vec4(1.124, -0.404, -0.198, 0.461), r); vec3 b = mix(vec3(0.188, 0.038, -0.171), vec3(0.335, 0.083, 0.027), r); return a.x + dot(a.yz, vec2(cos(p), sin(p))) + a.w * cos(2. * p) + b.x * sin(2. * p) + b.y * cos(3. * p) + b.z * sin(3. * p); }
float arm_(float p, float r) { vec4 a = mix(vec4(-0.057, -0.118, 0.21, -0.022), vec4(-0.387, -0.249, 0.438, 0.038), r); vec3 b = mix(vec3(-0.033, 0.006, 0.011), vec3(-0.066, -0.007, 0.064), r); return a.x + dot(a.yz, vec2(cos(p), sin(p))) + a.w * cos(2. * p) + b.x * sin(2. * p) + b.y * cos(3. * p) + b.z * sin(3. * p); }
float elb_(float p, float r) { vec4 a = mix(vec4(0.649, -0.064, 0.051, 0.004), vec4(1.545, -0.123, 0.033, -0.012), r); vec3 b = mix(vec3(0.002, 0.001, 0.), vec3(0.025, 0.01, 0.003), r); return a.x + dot(a.yz, vec2(cos(p), sin(p))) + a.w * cos(2. * p) + b.x * sin(2. * p) + b.y * cos(3. * p) + b.z * sin(3. * p); }
float bob_(float p, float r) { vec4 a = mix(vec4(-0.039, 0.004, -0.001, 0.014), vec4(-0.137, -0.003, 0., -0.109), r); vec3 b = mix(vec3(0.014, 0.003, 0.002), vec3(-0.039, 0., -0.001), r); return a.x + dot(a.yz, vec2(cos(p), sin(p))) + a.w * cos(2. * p) + b.x * sin(2. * p) + b.y * cos(3. * p) + b.z * sin(3. * p); }
/** pose: x step phase, y stride (0 standing), z how hard they run, w what they wear. */
void pose_(inout vec3 p, inout vec3 n, float build) {
  float f = aPose.w, hair = mod(f, 8.), limb = aKind.y, var = aKind.z, st = aPose.y, run = aPose.z; bool show = var < .5 || (var < 5.5 ? abs(var - hair) < .5 : var < 6.5 ? bit_(f, 8.) : var < 7.5 ? bit_(f, 16.) : bit_(f, 32.));
  if (!show) { p = vec3(0., -9., 0.); return; }
  float w = 1.; if (limb < .5 || limb > 5.5) { w = build > .5 ? mix(1.05, .88, smoothstep(.95, 1.3, p.y)) - .07 * exp(-pow((p.y - 1.08) / .08, 2.)) : 1.03; p.x *= w; if (build > .5 && p.z < 0. && limb < .5) p.z *= 1. + .16 * exp(-pow((p.y - 1.25) / .06, 2.)); } else if (limb < 2.5) p.x += build > .5 ? -sign(p.x) * .02 : sign(p.x) * .006;
  float side = (limb == 1. || limb == 4.) ? 1. : -1., ph = aPose.x, rn = step(.5, run), q = side > 0. ? ph : ph + 3.14159265;
  if (limb > .5 && limb < 2.5) { float a = arm_(q, rn) * st, e = mix(.16, elb_(q, rn) * mix(.62, 1., rn), st), k = smoothstep(1.17, 1.09, p.y); bend_(p, n, ${JOINT.elbow}, 0., e * k); bend_(p, n, ${JOINT.shoulder}, .006, a); }
  else if (limb > 2.5 && limb < 4.5) { float a = hip_(q, rn) * st, k = max(.03, knee_(q, rn)) * st, z = smoothstep(.56, .44, p.y); if (p.y < .13) bend_(p, n, .08, .0, clamp((k - a) * .7, -.45, .6) * smoothstep(.13, .07, p.y)); bend_(p, n, ${JOINT.knee}, -.004, -k * z); bend_(p, n, ${JOINT.hip}, .006, a * smoothstep(.98, .84, p.y)); }
  else if (limb > 5.5) { float k = smoothstep(.95, .55, p.y); p.z += k * st * .05 * sin(ph) * sign(p.x) * -1.; p.z *= 1. + k * st * (.45 + .45 * abs(sin(ph))); }
  if (limb > 4.5 && limb < 5.5) {
    // A continuous morph shared by skin, hair, eyes and lips. Jaw/chin and
    // cheek breadth vary independently, with the neck anchored.
    float jaw=1.-smoothstep(1.55,1.635,p.y), upper=smoothstep(1.51,1.57,p.y);
    float sx=1.+upper*((aFace.x-.5)*.25*jaw+(aFace.y-.5)*.13*(1.-jaw));
    float sy=1.+(aFace.y-.5)*.14;
    p.x*=sx; p.x+=sign(p.x)*(aFace.z-.5)*.008*exp(-pow((abs(p.x)-.03)/.026,2.)-pow((p.y-1.628)/.023,2.))*smoothstep(.055,.085,-p.z); p.y=1.502+(p.y-1.502)*mix(1.,sy,upper);
    n=normalize(vec3(n.x/sx,n.y/sy,n.z));
    float isEye=step(10.5,aKind.x)*(1.-step(13.5,aKind.x));
    float sleep=abs(fract(uFaceTime/(3.3+2.*aFace.w)+aFace.w)-.5);
    float blink=smoothstep(.012,.034,sleep);
    if(isEye>.5){float cy=1.502+(1.627-1.502)*sy;p.y=cy+(p.y-cy)*mix(.07,1.,blink);}
    // A slight individual nose projection and an asymmetric resting mouth.
    float nose=exp(-pow(p.x/.024,2.)-pow((p.y-(1.502+.103*sy))/.039,2.))*smoothstep(.065,.12,-p.z);
    p.z-=(aFace.z-.5)*.016*nose;
    if(aKind.x==9. || aKind.x==15.)p.y+=(aFace.w-.48)*.005*clamp(abs(p.x)/.022,0.,1.);
  }
  if (run > .5 && (limb < 2.5 || limb > 4.5)) bend_(p, n, .9, 0., -.16);
  p.y += (bob_(ph, rn) * .9 + rn * .05) * st;
}
vec3 wear_() { float k = aKind.x, f = aPose.w; vec3 skin = tone_(aTone.z), top = tone_(aTone.x), bot = tone_(aTone.y); return k < .5 ? skin : k < 1.5 ? (bit_(f, 16.) && aKind.y > .5 ? tone_(aTone2.x) : top) : k < 2.5 ? (bit_(f, 8.) && aKind.y > 2.5 && aKind.y < 4.5 ? skin : bot) : k < 3.5 ? tone_(aTone.w) : k < 4.5 ? mix(vec3(.05), bot * .5, .3) : k < 5.5 ? vec3(.03, .025, .02) : k < 6.5 ? tone_(aTone2.y) : k < 7.5 ? (bit_(f, 64.) ? (bit_(f, 16.) ? tone_(aTone2.x) : top) : skin) : k < 8.5 ? (bit_(f, 128.) ? skin : bot) : k < 9.5 ? skin * vec3(.86,.66,.61) : k < 10.5 ? tone_(aTone2.x) :
    k < 11.5 ? vec3(.86,.84,.79) : k < 12.5 ? mix(vec3(.23,.13,.07),vec3(.27,.43,.40),smoothstep(.65,.98,aFace.z)) :
    k < 13.5 ? vec3(.035,.03,.025) : k < 14.5 ? skin*vec3(.77,.66,.62) :
    k < 15.5 ? skin*vec3(.46,.32,.28) : k < 16.5 ? skin*vec3(.84,.63,.58) : mix(tone_(aTone.w),skin,.12); }`;
/** Bend and dress the instanced body. Used by the drawn material and by the shadow. */
function dress(s, shade, clock) {
  s.uniforms.uFaceTime=clock;
  s.vertexShader = DECL + '\n' + s.vertexShader;
  if (shade) { s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 q_ = position, objectNormal = normal; pose_(q_, objectNormal, aTone2.z); { vec3 t_ = wear_(); vTone = t_ * (t_ * (t_ * .305306011 + .682171111) + .012522878); }').replace('#include <begin_vertex>', 'vec3 transformed = q_;'); s.fragmentShader = 'varying vec3 vTone;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vTone;'); }
  else s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position, m_ = vec3(0., 1., 0.); pose_(transformed, m_, aTone2.z); vTone = m_;');
}
export function peopleMaterials() {
  const clock={value:0}; const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); mat.onBeforeCompile = (s) => dress(s, true,clock); mat.customProgramCacheKey = () => 'people-face-v2'; const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = (s) => dress(s, false,clock); depth.customProgramCacheKey = () => 'peopledepth-face-v2'; return { mat, depth,clock };
}
/** Up to cap people in one mesh. put(k, matrix, look, phase, stride, run, tint) dresses and poses number k. */
export class PeopleMesh {
  constructor(cap, detail, mats = peopleMaterials()) {
    const g = buildPeople(detail); this.cap = cap; const A = (n, name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; }; this.tone = A(4, 'aTone'); this.pose = A(4, 'aPose'); this.tone2 = A(3, 'aTone2'); this.face=A(4,'aFace'); this.faceClock=mats.clock;
    this.mesh = new THREE.InstancedMesh(g, mats.mat, cap); this.mesh.customDepthMaterial = mats.depth; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.castShadow = detail === 0; this.mesh.receiveShadow = true; this.mesh.name = 'People ' + detail;
  }
  put(k, m, L, phase, stride, run, tint = 0) { this.mesh.setMatrixAt(k, m); if (tint) { this.tone.setXYZW(k, tint, tint, tint, tint); this.tone2.setXYZ(k, tint, tint, L.her ? 1 : 0); } else { this.tone.setXYZW(k, L.top, L.bottom, L.skin, L.hairColor); this.tone2.setXYZ(k, L.coat, L.bag, L.her && !L.kid ? 1 : 0); } this.face.setXYZW(k,...(L.face??[.5,.5,.5,.5])); this.pose.setXYZW(k, phase % (Math.PI * 2), stride, run, L.flags); }
  done(n) { if(this.faceClock)this.faceClock.value=(typeof performance!=='undefined'?performance.now():Date.now())*.001; this.mesh.count = n; if (n) for (const a of [this.mesh.instanceMatrix, this.tone, this.pose, this.tone2, this.face]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }
}
/** The simplest walker, for whole streets seen from afar (crowd-far.js): attribute aPart = [limb, what it is made of]. */
export function buildFarPerson() {
  const D = new Dummy(4), T = 0, B = 1, S = 2, H = 3; D.tube([[0.8, 0.15, 0.11], [1.36, 0.19, 0.105], [1.46, 0.07, 0.06]], T, 0, 0, { cap: 0 }); D.tube([[1.47, 0.045, 0.05], [1.56, 0.066, 0.086], [1.65, 0.07, 0.09]], S, 0, 0, { cap: 0 }); D.tube([[1.648, 0.074, 0.094, 0.006], [1.7, 0.068, 0.086, 0.008], [1.742, 0.034, 0.044, 0.008]], H, 0, 0, { cap: 2 });
  for (const [x, a, l] of [[-1, 3, 1], [1, 4, 2]]) { D.tube([[0.8, 0.026, 0.034, 0, x * 0.05], [1.4, 0.05, 0.055]], [S, T], a, 0, { seg: 3, x: x * 0.2, cap: 0 }); D.tube([[0, 0.045, 0.11, -0.03], [0.1, 0.045, 0.05], [0.88, 0.08, 0.09]], B, l, 0, { seg: 4, x: x * 0.09, cap: 0 }); }
  const g = D.geometry(), k = g.attributes.aKind, a = new Float32Array(k.count * 2); for (let i = 0; i < k.count; i++) { a[2 * i] = k.getY(i); a[2 * i + 1] = k.getX(i); } g.setAttribute('aPart', new THREE.BufferAttribute(a, 2)); g.deleteAttribute('aKind'); return g;
}
/** For the model sheet: a row of people walking, standing and running. */
export function sheet(T, scene, near) { const P = new PeopleMesh(40, 0), m = new T.Matrix4(); let k = 0; for (let i = 0; i < 15; i++) { const L = lookOf(i * 37 + 5, i === 4 ? 7 : i === 9 ? 11 : i === 12 ? 74 : 0), run = i === 13 ? 1 : 0, y = near ? [0.35, -0.5, Math.PI, 0.9, 0.2][i % 5] : 0.5 * Math.sin(i * 2); m.makeRotationY(y).scale(new T.Vector3(L.scale, L.scale, L.scale)); m.setPosition((near ? -5.6 : -6.6) + i * (near ? 0.8 : 0.95), 0, 0); P.put(k++, m, L, i * 1.1, i % 5 === 1 ? 0 : 1, run); } P.done(k); scene.add(P.mesh); }
