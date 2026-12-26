// Building shadows for phones and the fast PC mode. A real shadow map redraws the whole city every frame; this one looks down on the blocks around you and
// writes, for each spot, how high up the shade reaches there. It is redrawn only when you have moved on or the sun has, and costs one texture read per pixel.
// Every lit material asks it, so shade falls across streets, lower walls, cars, trees and people alike.
import * as THREE from 'three';
import { TOUCH } from '../core/device.js';
const NONE = new THREE.DataTexture(new Float32Array([-999, 0, 0, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType); NONE.needsUpdate = true;
export const SHADE = { uShadeTex: { value: NONE }, uShadeBox: { value: new THREE.Vector4(0, 0, 1, 0) }, uShadeY: { value: 0 } }; // x0, z0, size, strength; height of zero
const DECL = `${TOUCH ? '' : '#define SHADE_SOFT\n'}uniform sampler2D uShadeTex; uniform vec4 uShadeBox; uniform float uShadeY;
float cityShade(vec3 vp, vec3 n) { if (uShadeBox.w <= 0.) return 1.; mat3 R = transpose(mat3(viewMatrix)); vec3 w = cameraPosition - R * vp, m = R * n; vec2 q = (w.xz + m.xz * 1.3 - uShadeBox.xy) / uShadeBox.z, e = min(q, 1. - q); if (min(e.x, e.y) <= 0.) return 1.; float N = float(textureSize(uShadeTex, 0).x), lit = 0.; vec2 g = q * N; // each cell is asked first and the answers blended: blending the heights themselves draws stairs
#ifdef SHADE_SOFT
  vec2 c = floor(g), f = g - c, A = .5 * (1. - f) * (1. - f), Z = .5 * f * f, M = 1. - A - Z; for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 t = vec2(i < 0 ? A.x : i > 0 ? Z.x : M.x, j < 0 ? A.y : j > 0 ? Z.y : M.y); lit += t.x * t.y * smoothstep(.3, 1.9, texelFetch(uShadeTex, ivec2(c) + ivec2(i, j), 0).r + uShadeY - w.y); }
#else
  g -= .5; vec2 c = floor(g), f = g - c; f = f * f * (3. - 2. * f); for (int i = 0; i < 4; i++) { ivec2 o = ivec2(i & 1, i >> 1); vec2 t = mix(1. - f, f, vec2(o)); lit += t.x * t.y * smoothstep(.3, 1.9, texelFetch(uShadeTex, ivec2(c) + o, 0).r + uShadeY - w.y); }
#endif
  return 1. - lit * uShadeBox.w * smoothstep(0., .08, min(e.x, e.y)); }
`;
function inject(s) {
  if (s.__shade || !s.fragmentShader.includes('#include <lights_fragment_end>')) return; s.__shade = true; Object.assign(s.uniforms, SHADE);
  s.fragmentShader = s.fragmentShader.replace('void main() {', DECL + 'void main() {').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n { float cs_ = cityShade(vViewPosition, normal); reflectedLight.directDiffuse *= cs_; reflectedLight.directSpecular *= cs_; }');
}
let done = false;
/** Teach every lit material to ask for shade, whatever else it does to its shader. Runs as this file loads, so main.js brings it in first. */
export function installShade() {
  if (done) return; done = true;
  for (const M of [THREE.MeshLambertMaterial, THREE.MeshStandardMaterial]) {
    const plain = function (s) { inject(s); };
    Object.defineProperty(M.prototype, 'onBeforeCompile', { configurable: true, get() { return this._ask ?? plain; }, set(f) { const m = this; this._own = f; this._ask = f ? function (s, r) { f.call(m, s, r); inject(s); } : null; } });
    M.prototype.customProgramCacheKey = function () { return (this._own ? this._own.toString() : '') + '+shade2'; };
  }
}
installShade();
const LOW = new THREE.Color().setRGB(-60, 0, 0); // no shade here; not lower, or the edges turn to steps
const SPAN = 640, REACH = 330;
export class CityShade {
  constructor(g, { px = TOUCH ? 1024 : 2048 } = {}) {
    this.g = g; this.ok = !!(g.renderer.extensions.has('EXT_color_buffer_float') || g.renderer.extensions.has('EXT_color_buffer_half_float')); if (!this.ok) return;
    this.rt = [0, 1].map(() => new THREE.WebGLRenderTarget(px, px, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false })); this.flip = 0;
    this.mat = new THREE.ShaderMaterial({ vertexShader: 'varying float vH; void main() { vH = position.y; gl_Position = vec4(position.x, position.z, 0., 1.); }', fragmentShader: 'varying float vH; void main() { gl_FragColor = vec4(vH, 0., 0., 1.); }', side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.geo = new THREE.BufferGeometry(); this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.scene.add(this.mesh); this._size(6000); this.at = null; this.job = null; this.k = 0; this.wait = 0; g.bus.on('building:collapsed', () => { this.dirty = true; });
  }
  _size(q) { this.cap = q; this.geo.dispose(); this.geo = this.mesh.geometry = new THREE.BufferGeometry(); this.pos = new Float32Array(q * 12); this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); const ix = new Uint32Array(q * 6); for (let i = 0; i < q; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6); this.geo.setIndex(new THREE.BufferAttribute(ix, 1)); }
  reset() { this.at = null; this.job = null; SHADE.uShadeBox.value.w = 0; this.k = 0; }
  update(dt, x, y, z, speed) {
    if (!this.ok) return; const g = this.g, sun = g.sky.sunDir, B = SHADE.uShadeBox.value, on = g.gfx.level === 0 && sun.y > 0.045 && !g.space?.active && !g.underwater?.active && !g.interior?.active && y - g.terrain.groundAt(x, z) < 900 && g.state.flags.cityShade !== false;
    const want = on && this.at ? 0.88 * /* cloud already dims the sun itself */ Math.min(1, (sun.y - 0.045) * 12) : 0; B.w += (want - B.w) * Math.min(1, dt * 3); if (B.w < 0.004) B.w = 0; if (!on) return;
    this.wait -= dt; const a = this.at, v = g.buildings.version ?? g.buildings.blocks.size * 1e6 + g.buildings.count, moved = a ? Math.hypot(x - a.x, z - a.z) : 1e9;
    if (!this.job && this.wait <= 0 && (moved > 60 + speed * 0.5 || a.sun.angleTo(sun) > 0.012 || a.v !== v || this.dirty)) { this.wait = speed > 60 ? 1.2 : 0.5; this.dirty = false; const ids = []; g.buildings.queryRadius(x, z, REACH + 170, (i) => { ids.push(i); }); this.job = { x, z, y0: Math.round(g.terrain.groundAt(x, z)), sun: sun.clone(), v, ids, i: 0, n: 0 }; }
    if (this.job) this._work(performance.now() + 1.6);
  }
  _work(until) {
    const J = this.job, I = this.g.buildings, { sun } = J, flat = Math.hypot(sun.x, sun.z) || 1e-3, ax = -sun.x / flat, az = -sun.z / flat, tan = sun.y / flat, x0 = J.x - SPAN / 2, z0 = J.z - SPAN / 2, K = 2 / SPAN;
    for (; J.i < J.ids.length; J.i++) {
      if (!(J.i & 15) && performance.now() > until) return; const i = J.ids[J.i]; if (!I.alive[i] || !I.valid[i]) continue; const top = I.top[i], low = Math.min(I.bot[i], I.base[i]) - 12, d = Math.min(420, (top - low) / Math.max(0.02, tan)); if (top - low < 14.5) continue; // under 2.5 m: nothing to see
      const vo = I.vo[i], n = I.vn[i], P = I.xz; let area = 0; for (let a = 0, b = n - 1; a < n; b = a++) area += P[2 * (vo + b)] * P[2 * (vo + a) + 1] - P[2 * (vo + a)] * P[2 * (vo + b) + 1]; const w = area > 0 ? 1 : -1, end = top - d * tan;
      for (let a = 0, b = n - 1; a < n; b = a++) {
        const xa = P[2 * (vo + a)], za = P[2 * (vo + a) + 1], xb = P[2 * (vo + b)], zb = P[2 * (vo + b) + 1]; if (((za - zb) * ax - (xa - xb) * az) * w <= 0) continue; // only the walls that face away from the sun throw shade
        if (J.n >= this.cap) { const old = this.pos; this._size(this.cap * 2); this.pos.set(old); } const o = J.n++ * 12, X = (v) => (v - x0) * K - 1, Z = (v) => (v - z0) * K - 1, D = this.pos;
        D[o] = X(xa); D[o + 1] = top - J.y0; D[o + 2] = Z(za); D[o + 3] = X(xb); D[o + 4] = top - J.y0; D[o + 5] = Z(zb); D[o + 6] = X(xb + ax * d); D[o + 7] = end - J.y0; D[o + 8] = Z(zb + az * d); D[o + 9] = X(xa + ax * d); D[o + 10] = end - J.y0; D[o + 11] = Z(za + az * d);
      }
    }
    this.geo.setDrawRange(0, J.n * 6); this.geo.attributes.position.clearUpdateRanges(); this.geo.attributes.position.addUpdateRange(0, J.n * 12); this.geo.attributes.position.needsUpdate = true;
    const r = this.g.renderer, was = r.getRenderTarget(), col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(), t = this.rt[this.flip ^= 1], auto = r.info.autoReset; r.info.autoReset = false; r.setRenderTarget(t); r.setClearColor(LOW, 1); r.clear();
    r.render(this.scene, this.cam); r.setRenderTarget(was); r.setClearColor(col, al); r.info.autoReset = auto; SHADE.uShadeTex.value = t.texture; SHADE.uShadeY.value = J.y0; SHADE.uShadeBox.value.set(x0, z0, SPAN, SHADE.uShadeBox.value.w); this.at = { x: J.x, z: J.z, sun: J.sun, v: J.v }; this.quads = J.n; this.job = null;
  }
}
