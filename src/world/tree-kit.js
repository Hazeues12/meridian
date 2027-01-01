// Real-shaped trees: branches grown with EZ-Tree (data/tree-shapes.js) and leaf clumps on small cards (data/leaf-sheet.js).
// Near trees are a wood mesh and a leaf mesh; far ones are one light mesh made from the same tree, so a tree keeps its shape as you walk up to it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TREE_SHAPES } from '../data/tree-shapes.js';
import { LEAF_SHEET } from '../data/leaf-sheet.js';

export const VARIANTS = { broadleaf: ['broad0', 'broad1', 'broad2'], cherry: ['cherry0'], gum: ['gum0'], pine: ['pine0', 'pine1'], brush: ['brush0'], palm: ['palm'], umbrella: ['umbrella'] };
const COLS = 3, ROWS = 2, rnd = (i, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const bytes = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

let sheet = null;
export function leafSheet() {
  if (sheet) return sheet; sheet = new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1); sheet.needsUpdate = true; sheet.colorSpace = THREE.SRGBColorSpace;
  if (typeof Image === 'undefined' || typeof document === 'undefined') return sheet;
  const t = sheet = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const im = new Image(); im.onload = () => { t.image = im; t.needsUpdate = true; }; im.src = LEAF_SHEET; return t;
}
/** Cards → geometry. Each: { p centre, r right, u up, s size, cell, foot: the card starts at p instead of being centred on it }. Leaves are lit as one soft crown, darker inside. */
function cards(list, mid, reach) {
  const n = list.length, pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), uv = new Float32Array(n * 8), col = new Float32Array(n * 12), idx = new Uint16Array(n * 6), a = V(), o = V();
  list.forEach(({ p, r, u, s, cell, foot }, k) => {
    const cx = cell % COLS, cy = Math.floor(cell / COLS), flip = rnd(k, 3) < 0.5 && !foot;
    [[-1, 1], [-1, -1], [1, -1], [1, 1]].forEach(([i, j], q) => {
      a.copy(p).addScaledVector(r, i * s / 2).addScaledVector(u, foot ? (j + 1) * s / 2 : j * s / 2); pos.set([a.x, a.y, a.z], k * 12 + q * 3);
      o.copy(a).sub(mid); o.y = o.y * 0.8 + reach * 0.35; o.normalize(); nor.set([o.x, o.y, o.z], k * 12 + q * 3);
      const d = Math.min(1, a.distanceTo(mid) / reach), v = (0.46 + 0.5 * d * d + 0.1 * Math.min(1, Math.max(0, (a.y - mid.y) / reach + 0.5))) * (0.9 + 0.2 * rnd(k, 5)); col.set([v, v, v], k * 12 + q * 3); // brightness only: the hue says whether the tree is bare
      const m = 0.006; uv.set([(cx + m + ((flip ? -i : i) + 1) / 2 * (1 - 2 * m)) / COLS, 1 - (cy + m + (1 - (j + 1) / 2) * (1 - 2 * m)) / ROWS], k * 8 + q * 2);
    }); idx.set([0, 1, 2, 0, 2, 3].map((q) => q + k * 4), k * 6);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}
const stick = (a, b, r0, r1, n = 5) => { const d = b.clone().sub(a); return new THREE.CylinderGeometry(r1, r0, d.length(), n, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };
function palm() { // a leaning, ringed trunk and a full head of arching fronds, each bent in three
  const wood = [stick(V(0, 0, 0), V(0.012, 0.3, 0), 0.026, 0.017, 7), stick(V(0.012, 0.3, 0), V(0.034, 0.62, 0.008), 0.017, 0.014, 7), stick(V(0.034, 0.62, 0.008), V(0.05, 0.84, 0.01), 0.014, 0.017, 7)], top = V(0.05, 0.85, 0.01), list = [];
  for (let k = 0; k < 17; k++) {
    const a = k * 2.39996, lift = 1.15 - (k / 17) * 1.75, dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a)), L = 0.13 + 0.02 * rnd(k); let p = top.clone(), t = lift;
    for (let j = 0; j < 3; j++) { const u = dir.clone().multiplyScalar(Math.cos(t)).add(V(0, Math.sin(t), 0)); list.push({ p: p.clone(), r: side, u, s: L, cell: 4, seg: j }); p.addScaledVector(u, L); t -= 0.62; }
  }
  const g = cards(list.map((c) => ({ ...c, foot: true })), V(0.05, 0.78, 0), 0.4), uv = g.attributes.uv, P = g.attributes.position;
  list.forEach((c, k) => { for (let q = 0; q < 4; q++) { const hi = q === 0 || q === 3, v = (c.seg + (hi ? 1 : 0)) / 3; uv.setY(k * 4 + q, 1 - (1.994 - v * 0.985) / ROWS); } // the three pieces share one frond picture, narrower across
    for (let q = 0; q < 4; q++) { const i = k * 4 + q, m = V(P.getX(i), P.getY(i), P.getZ(i)), sgn = q < 2 ? -1 : 1; m.addScaledVector(c.r, sgn * c.s * 0.12); m.y -= c.s * 0.16; P.setXYZ(i, m.x, m.y, m.z); } });
  return { wood: mergeGeometries(wood), leaf: g, list };
}
/** Bracken: a ring of arching fronds, each in two pieces, one metre across. */
export function frondRosette(n = 9) {
  const list = []; for (let k = 0; k < n; k++) { const a = k * 2.39996, lift = 1.05 - .3 * rnd(k, 2), dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-Math.sin(a), 0, Math.cos(a)), L = .3 + .1 * rnd(k); let p = V(0, 0, 0), t = lift; for (let j = 0; j < 2; j++) { const u = dir.clone().multiplyScalar(Math.cos(t)).add(V(0, Math.sin(t), 0)); list.push({ p: p.clone(), r: side, u, s: L, cell: 4, foot: true, seg: j }); p.addScaledVector(u, L); t -= .8; } }
  const g = cards(list, V(0, .1, 0), .6), uv = g.attributes.uv; list.forEach((c, k) => { for (let q = 0; q < 4; q++) { const hi = q === 0 || q === 3; uv.setY(k * 4 + q, 1 - (1.994 - (c.seg + (hi ? 1 : 0)) / 2 * .985) / ROWS); } }); return g;
}
function umbrella() { // savanna acacia: a few long arms holding a flat plate of leaves
  const wood = [stick(V(0, 0, 0), V(0.03, 0.42, 0), 0.034, 0.024, 6)], list = [];
  for (let i = 0; i < 7; i++) { const a = i * 0.8976 + 0.4, x = Math.cos(a), z = Math.sin(a), k = 0.62 + 0.4 * rnd(i), m = V(x * 0.2 * k, 0.66, z * 0.2 * k); wood.push(stick(V(0.03, 0.4, 0), m, 0.017, 0.01, 4), stick(m, V(x * 0.42 * k, 0.86, z * 0.42 * k), 0.01, 0.004, 3)); }
  for (let i = 0; i < 64; i++) { const a = i * 2.39996, q = Math.sqrt((i + 0.5) / 64), tilt = 0.35 * (rnd(i, 2) - 0.5); list.push({ p: V(Math.cos(a) * q * 0.47, 0.9 - 0.07 * q * q + 0.05 * (rnd(i) - 0.5), Math.sin(a) * q * 0.47), r: V(Math.cos(i), tilt, Math.sin(i)).normalize(), u: V(-Math.sin(i), 0.4, Math.cos(i)).normalize(), s: 0.2, cell: 1 }); }
  return { wood: mergeGeometries(wood), leaf: cards(list, V(0, 0.8, 0), 0.5), list };
}
const memo = new Map();
export function treeParts(name) {
  let T = memo.get(name); if (T) return T;
  if (name === 'palm') T = palm(); else if (name === 'umbrella') T = umbrella();
  else {
    const S = TREE_SHAPES[name], q = new Int16Array(bytes(S.wood)), L = new Int16Array(bytes(S.leaves)), wood = new THREE.BufferGeometry(), list = [], mid = V(), hi = V(0, 0, 0);
    wood.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(q, (n) => n / 30000), 3)); wood.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(S.index)), 1)); wood.computeVertexNormals(); wood.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(q.length / 3 * 2), 2));
    for (let i = 0; i < L.length; i += 10) { const c = { p: V(L[i] / 30000, L[i + 1] / 30000, L[i + 2] / 30000), r: V(L[i + 3], L[i + 4], L[i + 5]).normalize(), u: V(L[i + 6], L[i + 7], L[i + 8]).normalize(), s: L[i + 9] / 30000, cell: S.cell, foot: S.cell === 2 }; list.push(c); mid.add(c.p); }
    let half = 0; for (const c of list) half = Math.max(half, Math.hypot(c.p.x, c.p.z) + c.s * 0.35); const k = Math.min(1, (name === 'brush0' ? 0.62 : 0.47) / half); wood.scale(k, 1, k); for (const c of list) { c.p.x *= k; c.p.z *= k; } mid.x *= k; mid.z *= k; // no wider than a street tree's space
    mid.divideScalar(list.length); let reach = 0; for (const c of list) reach = Math.max(reach, c.p.distanceTo(mid)); if (S.cell === 2) mid.y = 0.3;
    list.sort((a, b) => rnd(a.p.x * 91 + a.p.y * 37, a.p.z * 53) - rnd(b.p.x * 91 + b.p.y * 37, b.p.z * 53)); // no order in space, so drawing the first part of them thins the crown evenly
    T = { wood, leaf: cards(list, mid, reach), list };
  }
  memo.set(name, T); return T;
}
/** The same tree for the distance: a stick and `n` big cards where its leaves are thickest. Wood is marked by a uv below zero. */
export function treeFar(name, n = 13) {
  const { list } = treeParts(name), K = name === 'palm' ? 8 : Math.min(n, list.length); let out;
  if (name === 'palm') out = Array.from({ length: K }, (_, k) => { const a = k * 2.39996, t = 0.5 - k / K * 1.15; return { p: V(0.05, 0.86, 0.01), r: V(-Math.sin(a), 0, Math.cos(a)), u: V(Math.cos(a) * Math.cos(t), Math.sin(t), Math.sin(a) * Math.cos(t)), s: 0.36, cell: 4, foot: true }; });
  else {
    const c = []; for (let k = 0; k < K; k++) { let best = null, bd = -1; for (const q of list) { const d = c.length ? Math.min(...c.map((o) => o.distanceToSquared(q.p))) : 1; if (d > bd) { bd = d; best = q.p; } } c.push(best.clone()); } let sum;
    for (let it = 0; it < 6; it++) { sum = c.map(() => [V(), 0, 0]); for (const q of list) { let b = 0; c.forEach((o, i) => { if (o.distanceToSquared(q.p) < c[b].distanceToSquared(q.p)) b = i; }); sum[b][0].add(q.p); sum[b][1]++; sum[b][2] = Math.max(sum[b][2], q.p.distanceTo(c[b]) + q.s * 0.45); } sum.forEach((s, i) => { if (s[1]) c[i].copy(s[0]).divideScalar(s[1]); }); }
    out = c.map((p, i) => { const a = i * 2.39996, t = (rnd(i, 8) - 0.5) * 1.1; return { p, r: V(Math.cos(a), 0, Math.sin(a)), u: V(-Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t)), s: Math.min(0.5, Math.max(0.2, sum[i][2] * 1.75)), cell: list[0].cell === 2 ? 2 : list[0].cell }; });
    if (list[0].cell === 2) out = out.map((c) => ({ ...c, foot: false }));
  }
  let mid = V(), reach = 0; for (const q of out) mid.add(q.p); mid.divideScalar(out.length); for (const q of out) reach = Math.max(reach, q.p.distanceTo(mid) + q.s * 0.3); if (name === 'palm') { mid = V(0.05, 0.76, 0); reach = 0.4; }
  const leaf = cards(out, mid, reach), h = name === 'palm' ? 0.86 : 0.6, w = stick(V(0, 0, 0), V(name === 'palm' ? 0.05 : 0.01, h, 0), name === 'palm' ? 0.02 : 0.034, name === 'palm' ? 0.014 : 0.014, 3), c = new Float32Array(w.attributes.position.count * 3).fill(1); w.setAttribute('color', new THREE.BufferAttribute(c, 3)); w.attributes.uv.array.fill(-1);
  return mergeGeometries([w, leaf]);
}
/** Dress a Lambert or Standard material as leaf cards. Grey-brown trees (winter) show bare twigs instead of leaves; `wood` colours the part marked as trunk. */
export function leafCards(m, { wood = 0x6a5440 } = {}) {
  m.map = leafSheet(); m.side = THREE.DoubleSide; m.vertexColors = true; m.alphaTest = 0.4; const before = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m), W = new THREE.Color(wood);
  m.onBeforeCompile = (s, r) => {
    before?.call(m, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularF90 = .05; material.specularColor *= .3; // leaves against the sun must not flash white')
      .replace('#include <map_fragment>', `vec3 k_ = vColor.rgb; float bare_ = step(k_.g * 1.05, k_.r) * (1. - smoothstep(.46, .6, (k_.r - k_.b) / max(k_.r, .01))); bool wood_ = vMapUv.x < -.5; vec2 lu_ = vMapUv;
        vec2 px_ = vMapUv * vec2(768., 512.); float lod_ = max(0., .5 * log2(max(dot(dFdx(px_), dFdx(px_)), dot(dFdy(px_), dFdy(px_)))));
        if (bare_ > .5 && vMapUv.y > .5 && vMapUv.x < .6667) lu_ = vec2(fract(vMapUv.x * 3.) / 3., vMapUv.y - .5);
        vec4 tx_ = texture2D(map, lu_); if (wood_) tx_ = vec4(1.); else tx_.a *= 1. + lod_ * (lu_.y < .5 && lu_.x < .3334 ? 1.15 : .24); diffuseColor.a = tx_.a;`)
      .replace('#include <color_fragment>', `if (wood_) diffuseColor.rgb = vec3(${W.r.toFixed(4)}, ${W.g.toFixed(4)}, ${W.b.toFixed(4)}); else diffuseColor.rgb *= tx_.rgb * 1.3 * mix(vColor.rgb, vec3(.2, .175, .155) * (.6 + vColor.g), step(.5, bare_) * step(lu_.y, .5) * step(lu_.x, .3334));`)
      .replace('#include <alphatest_fragment>', 'if (diffuseColor.a < .4) discard; diffuseColor.a = 1.;')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  m.customProgramCacheKey = () => (key ? key() : '') + '+cards3' + wood; return m;
}

/** Bark made in the shader: long plates and deep cracks running up the trunk, paler where the light has bleached it, green and damp near the ground.
 * Each tree gets its own tone from where it stands. Needs no picture and no uv. */
export function barkMaterial(m) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (s, r) => {
    before?.call(m, s, r);
    s.vertexShader = 'varying vec3 vBk; varying vec4 vBt;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { mat4 bm_ = modelMatrix;
      #ifdef USE_INSTANCING
        bm_ = modelMatrix * instanceMatrix;
      #endif
      vec3 o_ = bm_[3].xyz, w_ = (bm_ * vec4(position, 1.)).xyz; vBk = w_ - o_; vBt = vec4(fract(sin(dot(floor(o_.xz * 2.), vec2(12.99, 78.23))) * 43758.5), length(bm_[1].xyz), distance(w_, cameraPosition), position.y); }`);
    s.fragmentShader = `varying vec3 vBk; varying vec4 vBt;
      float bkH(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float bkN(vec3 p) { vec3 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(mix(bkH(i), bkH(i + vec3(1,0,0)), f.x), mix(bkH(i + vec3(0,1,0)), bkH(i + vec3(1,1,0)), f.x), f.y), mix(mix(bkH(i + vec3(0,0,1)), bkH(i + vec3(1,0,1)), f.x), mix(bkH(i + vec3(0,1,1)), bkH(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float bark(vec3 p) { vec3 q = p * vec3(15., 2.6, 15.) + 1.6 * bkN(p * vec3(5., 1.4, 5.)); float a = abs(bkN(q) * 2. - 1.), b = abs(bkN(q * vec3(2.1, 2.7, 2.1) + 9.) * 2. - 1.); return smoothstep(.02, .42, a) * .72 + smoothstep(.0, .5, b) * .28; }
      ` + s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float nr_ = 1. - smoothstep(9., 34., vBt.z), h_ = bark(vBk), big_ = bkN(vBk * 1.7 + vBt.x * 40.); 
        vec3 tone_ = mix(vec3(.80, .78, .76), vec3(1.18, 1.10, .98), vBt.x); diffuseColor.rgb *= tone_ * mix(.86, mix(.38, 1.22, h_), nr_) * (.78 + .44 * big_);
        float moss_ = smoothstep(.52, .74, bkN(vBk * 3.1 + 7.)) * (1. - smoothstep(.4, 2.4, vBk.y)) * .55; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .10, .035), moss_);
        if (nr_ > .01) { vec3 px_ = dFdx(-vViewPosition), py_ = dFdy(-vViewPosition); float hx_ = dFdx(h_), hy_ = dFdy(h_); vec3 r1_ = cross(py_, normal), r2_ = cross(normal, px_); float dt_ = dot(px_, r1_); vec3 g_ = sign(dt_) * (hx_ * r1_ + hy_ * r2_) * .022 * nr_; normal = normalize(abs(dt_) * normal - g_); } }`);
  };
  m.customProgramCacheKey = () => (key ? key() : '') + '+bark1'; return m;
}
