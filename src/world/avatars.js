// Real people for the streets: Microsoft Rocketbox avatars (MIT licence, see tools/bake-people.mjs) walking on the graphics chip.
// Every pose of every movement is laid out once in a small texture per person, so a street full of them needs no work per bone on the processor:
// the vertex shader reads the two nearest moments and blends. One draw per kind of person in view and detail level.
import * as THREE from 'three';
import { inflate } from '../data/pack.js';
const N = 22, W = N * 3;
const hash = (n) => { const s = Math.sin(n * 91.7 + 17.3) * 43758.5453; return s - Math.floor(s); };
export const WOMEN = ['F08', 'F01', 'F09', 'F03', 'F11', 'F05', 'F02', 'F14', 'F07', 'FB1', 'F12', 'F17'], MEN = ['M04', 'M02', 'M12', 'M08', 'M06', 'M05', 'MW1', 'M10', 'MB5', 'M09', 'M18', 'M03', 'M17', 'MB2', 'M13', 'MD1'], GIRLS = ['KF1'], BOYS = ['KM1', 'KM2'];
const GULF = new Set([682, 784, 634, 414, 512, 48]), VEILED = new Set([818, 504, 788, 12, 400, 368, 422, 586, 360, 458, 50, 364, 887, 434, 729]);
/** Who can be met on a street here. some: how many of each list a weak machine keeps. */
export function poolFor(region = 0, some = 99) {
  const cut = (l, n) => l.slice(0, Math.max(1, Math.min(l.length, n))), gulf = GULF.has(region), veil = gulf || VEILED.has(region);
  return { f: [...cut(WOMEN, some), ...(veil ? ['F06', 'F06', 'F06', 'F06'] : [])], m: [...cut(MEN, some), ...(gulf ? Array(Math.min(14, some * 2)).fill('M21') : [])], girl: [...GIRLS, ...(veil ? ['KF2'] : [])], boy: BOYS };
}
/** The same person every time, from the id. */
export const whoIs = (id, look, pool) => { const l = look.kid ? (look.her ? pool.girl : pool.boy) : look.her ? pool.f : pool.m; return l[Math.floor(hash(id * 1.31 + 4.7) * l.length) % l.length]; };

const unpack = (buf) => { const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let at = 4 + n; return { head, take: (T, count) => { const a = new T(buf, at, count); at += Math.ceil(a.byteLength / 4) * 4; return a; } }; };
/** Pose table of one person: for each moment, three rows of a matrix for each bone. Every clip ends with its first moment again, so it wraps without a seam. */
export function poseTable(moves, rest, sex) {
  const { head, rot, pel } = moves, C = head.clips[sex], P = head.parent, clips = {}; let rows = 0; for (const k in C) { clips[k] = { ...C[k], from: C[k].row, row: rows }; rows += C[k].frames + 1; }
  const out = new Float32Array(rows * W * 4), q = new THREE.Quaternion(), v = new THREE.Vector3(), M = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), bind = rest.map((r) => new THREE.Matrix4().compose(new THREE.Vector3(r[0], r[1], r[2]), new THREE.Quaternion(r[3], r[4], r[5], r[6]), one)), inv = bind.map((m) => m.clone().invert());
  const off = rest.map((r, b) => (P[b] < 0 ? null : new THREE.Vector3(r[0], r[1], r[2]).applyMatrix4(inv[P[b]]))), at = rest.map(() => new THREE.Vector3()), turn = rest.map(() => new THREE.Quaternion()), hip = pel[C.stand.row * 3 + 1], size = rest[0][1] / hip;
  for (const k in clips) { const c = clips[k]; for (let f = 0; f <= c.frames; f++) { const s = c.from + (f % c.frames); for (let b = 0; b < N; b++) {
    const i = (s * N + b) * 4; turn[b].set(rot[i], rot[i + 1], rot[i + 2], rot[i + 3]).normalize(); if (P[b] < 0) at[b].set(pel[3 * s] * size, pel[3 * s + 1] * size, pel[3 * s + 2] * size); else at[b].copy(off[b]).applyQuaternion(turn[P[b]]).add(at[P[b]]);
    const e = M.compose(at[b], turn[b], one).multiply(inv[b]).elements, o = ((c.row + f) * W + b * 3) * 4; for (let r = 0; r < 3; r++) { out[o + 4 * r] = e[r]; out[o + 4 * r + 1] = e[4 + r]; out[o + 4 * r + 2] = e[8 + r]; out[o + 4 * r + 3] = e[12 + r]; }
  } } c.go *= size; }
  return { data: out, rows, clips, bind, inv, size };
}
const SKIN = `attribute vec4 aJ, aW, aAct; attribute vec4 aWear; uniform sampler2D uPose, uLimp; uniform vec2 uPoseSize; varying vec4 vWear;
mat4 rowAt_(float b, float row) { vec3 x = (b * 3. + vec3(.5, 1.5, 2.5)) / ${W}.; float y = (row + .5) / uPoseSize.y; return mat4(texture2D(uPose, vec2(x.x, y)), texture2D(uPose, vec2(x.y, y)), texture2D(uPose, vec2(x.z, y)), vec4(0., 0., 0., 1.)); }
mat4 limpAt_(float b, float row) { ivec2 p = ivec2(int(b) * 3, int(row)); return mat4(texelFetch(uLimp, p, 0), texelFetch(uLimp, p + ivec2(1, 0), 0), texelFetch(uLimp, p + ivec2(2, 0), 0), vec4(0., 0., 0., 1.)); }
mat4 body_(float row) { mat4 m = rowAt_(aJ.x, row) * aW.x; if (aW.y > 0.) m += rowAt_(aJ.y, row) * aW.y; if (aW.z > 0.) m += rowAt_(aJ.z, row) * aW.z; if (aW.w > 0.) m += rowAt_(aJ.w, row) * aW.w; return m; }
mat4 pose_() { if (aAct.w > .5) { float r = aAct.w - 1.; return limpAt_(aJ.x, r) * aW.x + limpAt_(aJ.y, r) * aW.y + limpAt_(aJ.z, r) * aW.z + limpAt_(aJ.w, r) * aW.w; } mat4 m = body_(aAct.x); if (aAct.z > .01) m = m * (1. - aAct.z) + body_(aAct.y) * aAct.z; return m; }`;
const LIMP = 64;
export class AvatarLibrary {
  /** base: where people/ lies. half: smaller pictures for weak machines. */
  constructor(base, { half = false, get } = {}) {
    this.base = base; this.half = half; this.own = !!get; this.get = get ?? (async (f) => { const r = await fetch(new URL('people/' + f, base)); if (!r.ok) throw Error('people ' + r.status); const b = await r.arrayBuffer(); return new Uint8Array(b)[0] === 0x78 ? (await inflate(new Uint8Array(b))).buffer : b; }); this.kinds = new Map(); this.queue = []; this.busy = false; this.dead = false;
    this.limp = new THREE.DataTexture(new Float32Array(LIMP * W * 4), W, LIMP, THREE.RGBAFormat, THREE.FloatType); this.limp.needsUpdate = true;
  }
  want(id) { if (globalThis.location?.protocol === 'file:' && !this.own) this.dead = true; if (this.kinds.has(id) || this.dead) return this.kinds.get(id)?.ready ? this.kinds.get(id) : null; this.kinds.set(id, { id, ready: false }); this.queue.push(id); if (!this.busy) this._next(); return null; }
  async _next() {
    this.busy = true;
    try { this.moves ??= await this.get('moves.bin').then((b) => { const { head, take } = unpack(b), q = take(Int16Array, head.rows * N * 4), rot = Float32Array.from(q, (v) => v / 32767); return { head, rot, pel: take(Float32Array, head.rows * 3) }; }); } catch { this.dead = true; this.busy = false; return; }
    while (this.queue.length) { const id = this.queue.shift(); try { await this._load(id); } catch (e) { this.kinds.get(id).error = String(e?.message ?? e); } }
    this.busy = false;
  }
  async _load(id) {
    const { head: J, take } = unpack(await this.get(id + '.bin')), n = J.verts, G = new THREE.BufferGeometry(), at = (name, a, s, norm) => G.setAttribute(name, new THREE.BufferAttribute(a, s, norm));
    at('position', Float32Array.from(take(Int16Array, n * 3), (v) => v / 12000), 3); at('normal', take(Int8Array, n * 3), 3, true); { const q = take(Uint16Array, n * 2); at('uv', q, 2, true); } at('aJ', take(Uint8Array, n * 4), 4); at('aW', take(Uint8Array, n * 4), 4, true); const lods = J.index.map((k) => new THREE.BufferAttribute(take(Uint16Array, k), 1));
    const T = poseTable(this.moves, J.rest, J.sex), pose = new THREE.DataTexture(Uint16Array.from(T.data, THREE.DataUtils.toHalfFloat), W, T.rows, THREE.RGBAFormat, THREE.HalfFloatType); pose.minFilter = pose.magFilter = THREE.LinearFilter; pose.needsUpdate = true;
    const bmp = await createImageBitmap(new Blob([take(Uint8Array, J.image)], { type: 'image/webp' }), { imageOrientation: 'flipY', premultiplyAlpha: 'none', ...(this.half ? { resizeWidth: 768, resizeHeight: 256, resizeQuality: 'high' } : {}) }), map = new THREE.Texture(bmp); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = this.half ? 1 : 4; map.needsUpdate = true;
    const uni = { uPose: { value: pose }, uPoseSize: { value: new THREE.Vector2(W, T.rows) }, uLimp: { value: this.limp } }, dress = (shade) => (s) => {
      Object.assign(s.uniforms, uni); s.vertexShader = SKIN + '\n' + s.vertexShader.replace('#include <begin_vertex>', (shade ? '' : 'mat4 b_ = pose_(); ') + 'vec3 transformed = (vec4(position, 1.) * b_).xyz;'); if (!shade) { s.vertexShader = s.vertexShader.replace('void main() {', 'void main() { vWear = aWear;'); return; }
      s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 b_ = pose_(); vec3 objectNormal = normalize((vec4(normal, 0.) * b_).xyz); vWear = aWear;');
      s.fragmentShader = 'varying vec4 vWear;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n { float cloth_ = 1. - step(.3333, vMapUv.x); vec3 k_ = sqrt(max(diffuseColor.rgb, 0.)); float hi_ = max(k_.r, max(k_.g, k_.b)), lo_ = min(k_.r, min(k_.g, k_.b)), sat_ = (hi_ - lo_) / max(hi_, .02), warm_ = (k_.g - lo_) / max(hi_ - lo_, .02), skin_ = step(hi_, k_.r + .001) * step(lo_, k_.b) * step(k_.b, lo_ + .001) * smoothstep(.12, .22, warm_) * (1. - smoothstep(.78, .92, warm_));\n   float dye_ = cloth_ * (1. - skin_) * mix(smoothstep(.12, .3, sat_) * .16, 1., smoothstep(.42, .6, sat_)); /* loud cloth takes any colour, denim only drifts, skin never */\n   float an_ = vWear.a * dye_, c_ = cos(an_), s_ = sin(an_); vec3 ax_ = vec3(.57735); vec3 t_ = k_ * c_ + cross(ax_, k_) * s_ + ax_ * dot(ax_, k_) * (1. - c_); t_ = clamp(t_, 0., 1.); t_ = mix(vec3(dot(t_, vec3(.3, .59, .11))), t_, 1. - .35 * dye_);\n   diffuseColor.rgb = mix(diffuseColor.rgb, t_ * t_, step(.001, dye_)) * mix(vec3(min(1., min(vWear.r, min(vWear.g, vWear.b)) * 1.6)), vWear.rgb, cloth_); }');
    };
    const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide }); mat.onBeforeCompile = dress(true); mat.customProgramCacheKey = () => 'avatar2'; const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.45, side: THREE.DoubleSide }); depth.onBeforeCompile = dress(false); depth.customProgramCacheKey = () => 'avatar2';
    Object.assign(this.kinds.get(id), { ready: true, G, lods, mat, depth, clips: T.clips, inv: T.inv, bind: T.bind, tall: J.tall, sex: J.sex });
  }
}
const GROUP = [0, 0, 0, 0, 1, 1, 0, 2, 2, 2, 0, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5]; // which stiff piece of a knocked-out body each bone goes with
export class AvatarCrowd {
  /** caps: how many of one kind each detail level can hold. first: the finest level used (phones start at 1). */
  constructor(lib, parent, { caps = [22, 40, 60], first = 0, shadow = true } = {}) { Object.assign(this, { lib, parent, caps, first, shadow }); this.sets = new Map(); this.m = []; this.limp = 0; this.drawn = 0; }
  _set(k) {
    let s = this.sets.get(k.id); if (s) return s; s = { k, n: [0, 0, 0], mesh: k.lods.map((ix, l) => {
      const cap = this.caps[l], g = new THREE.BufferGeometry(); for (const a in k.G.attributes) g.setAttribute(a, k.G.attributes[a]); g.setIndex(ix); const act = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), wear = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); for (const a of [act, wear]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aAct', act); g.setAttribute('aWear', wear);
      const m = new THREE.InstancedMesh(g, k.mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = k.depth; m.frustumCulled = false; m.count = 0; m.visible = false; m.castShadow = this.shadow && l < 2; m.receiveShadow = true; m.name = `Person ${k.id} ${l}`; m.act = act; m.wear = wear; this.parent.add(m); this.m.push(m); return m;
    }) }; this.sets.set(k.id, s); return s;
  }
  begin() { for (const s of this.sets.values()) s.n.fill(0); this.limp = 0; this.drawn = 0; }
  _slot(k, lod) { const s = this._set(k); for (let l = Math.max(lod, this.first); l < 3; l++) if (s.n[l] < this.caps[l]) return [s.mesh[l], s.n[l]++]; return null; }
  _wear(a, tint) { if (tint) return tint; return (a.wear ??= [0, 1, 2].map((k) => 0.86 + 0.24 * hash(a.id * 3.1 + 0.5) + 0.1 * (hash(a.id * 1.7 + k) - 0.5)).concat((hash(a.id * 5.3 + 2.2) - 0.5) * 6.0)); }
  /** Draw person a (kind k) at matrix m. v: metres a second. scale: their size against the model's. False when there is no room. */
  put(k, a, m, { v = 0, scale = 1, dt = 0, lod = 0, tint = null, still = false, chat = '' } = {}) {
    const at = this._slot(k, lod); if (!at) return false; const [mesh, i] = at, A = (a.act ??= { clip: '', t: hash(a.id), mix: 0, old: 0, idle: 0 }), C = k.clips; if (A.kind !== k.id) { A.kind = k.id; A.clip = ''; }
    let want = v > 2.4 ? 'run' : v > 0.15 ? (hash(a.id * 2.3) < 0.5 ? 'walk' : 'stroll') : ''; A.idle -= dt; if (!want) { const resting = A.clip && !C[A.clip].go; if (resting && A.idle > 0 && !chat) want = A.clip; else { const h = hash(a.id + (A.turn = (A.turn ?? 0) + 1) * 7.7); want = chat || (h < 0.45 ? 'stand' : h < 0.72 ? 'shift' : 'look'); A.idle = C[want].secs * (want === 'look' ? 1 : 1 + Math.floor(h * 2)); } }
    if (want !== A.clip) { if (A.clip) { A.old = A.row; A.mix = 1; } else A.mix = 0; if (!A.clip || !C[A.clip].go || !C[want].go) A.t = C[want].go ? hash(a.id) : 0; A.clip = want; }
    const c = C[want]; if (!still) A.t = (A.t + (c.go ? v * dt / (c.go * scale) : dt / c.secs)) % 1; A.mix = Math.max(0, A.mix - dt * 4.5); A.row = c.row + A.t * c.frames;
    mesh.setMatrixAt(i, m); mesh.act.setXYZW(i, A.row, A.old, A.mix * A.mix * (3 - 2 * A.mix), 0); const w = this._wear(a, tint); mesh.wear.setXYZW(i, w[0], w[1], w[2], w[3] ?? 0); this.drawn++; return true;
  }
  /** Someone knocked off their feet: six stiff pieces hung between the joints of sim/ragdoll.js. frames: how each piece lies in the world (Matrix4: joint, axes). */
  putLimp(k, a, frames, origin, scale, tint = null) {
    if (this.limp >= LIMP) return false; const at = this._slot(k, 0); if (!at) return false; const [mesh, i] = at, row = this.limp++, D = this.lib.limp.image.data, B = this._frames(k), M = (this._M ??= new THREE.Matrix4()), Z = (this._Z ??= new THREE.Matrix4());
    for (let b = 0; b < N; b++) { const g = GROUP[b]; M.multiplyMatrices(frames[g], B[g]); const e = M.elements, o = (row * W + b * 3) * 4; for (let r = 0; r < 3; r++) { D[o + 4 * r] = e[r]; D[o + 4 * r + 1] = e[4 + r]; D[o + 4 * r + 2] = e[8 + r]; D[o + 4 * r + 3] = e[12 + r]; } }
    mesh.setMatrixAt(i, Z.makeTranslation(origin.x, origin.y, origin.z)); mesh.act.setXYZW(i, 0, 0, 0, row + 1); const w = this._wear(a, tint); mesh.wear.setXYZW(i, w[0], w[1], w[2], w[3] ?? 0); this.drawn++; return true;
  }
  /** For each stiff piece, the way back from the model's own pose to "joint at the origin, y up the piece, x to the person's right". */
  _frames(k) {
    if (k.back) return k.back; const p = (b) => new THREE.Vector3().setFromMatrixPosition(k.bind[b]), X = new THREE.Vector3(1, 0, 0), side = p(11).x > p(7).x ? 1 : -1, x = X.multiplyScalar(side), frame = (from, up) => { const y = up.normalize(), xx = x.clone().addScaledVector(y, -x.dot(y)).normalize(), z = new THREE.Vector3().crossVectors(xx, y); return new THREE.Matrix4().makeBasis(xx, y, z).setPosition(from).invert(); };
    return (k.back = [frame(p(0), new THREE.Vector3(0, 1, 0)), frame(p(4), new THREE.Vector3(0, 1, 0)), frame(p(7), p(7).sub(p(9))), frame(p(11), p(11).sub(p(13))), frame(p(14), p(14).sub(p(16))), frame(p(18), p(18).sub(p(20)))]);
  }
  end(visible = true) {
    for (const s of this.sets.values()) s.mesh.forEach((m, l) => { const n = s.n[l]; m.count = n; m.visible = visible && n > 0; if (!n) return; m.instanceMatrix.needsUpdate = true; for (const a of [m.act, m.wear]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } });
    if (this.limp) this.lib.limp.needsUpdate = true;
  }
}
