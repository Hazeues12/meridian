// Real blades of grass around your feet. Now and then the ground near you is photographed from straight above (colour and depth, one small picture);
// blades then grow only where that picture is green, take its colour, and stand at its height. So lawns, verges and parks get grass, streets and roofs don't,
// and it always matches the ground. Placement is a repeating pattern worked out on the graphics chip: one draw call, no work per blade here.
import * as THREE from 'three';
export const GRASS_SPAN = 96;
const VERT = `#ifdef USE_REVERSED_DEPTH_BUFFER
#define down(d) (1. - (d))
#else
#define down(d) (d)
#endif
attribute vec4 aAt; uniform sampler2D uCol, uDep; uniform vec4 uBox, uEye, uWind; uniform float uT, uR, uTall; varying vec3 vC; varying float vK;
#include <common>
#include <logdepthbuf_pars_vertex>
#include <fog_pars_vertex>
void main() {
  vec2 p = mod(aAt.xy - uEye.xz + uR, 2. * uR) - uR + uEye.xz; float far = length(p - uEye.xz) / uR; vec2 q = (p - uBox.xy) / uBox.z; q.y = 1. - q.y;
  vec3 c = texture2D(uCol, q).rgb; float sum = c.r + c.g + c.b + 1e-4, green = smoothstep(.075, .17, (2. * c.g - c.r - c.b) / sum) * step(c.r * .98, c.g) * smoothstep(1.02, 1.18, c.g / (c.b + 1e-4)), y = uBox.w - down(texture2D(uDep, q).r) * ${(400).toFixed(1)}, y2 = uBox.w - down(texture2D(uDep, q + vec2(.004, .003)).r) * 400.;
  float tall = (.17 + .24 * aAt.w) * uTall * green * (1. - smoothstep(.72, 1., far)) * step(abs(y - y2), .5); if (tall < .02 || any(lessThan(q, vec2(.004))) || any(greaterThan(q, vec2(.996)))) { gl_Position = vec4(2., 2., 2., 1.); vC = vec3(0.); vK = 0.; return; }
  float a = aAt.z * 6.283, h = position.y, s = sin(a), k = cos(a); vec3 v = vec3(position.x * k - position.z * s, 0., position.x * s + position.z * k) * (.7 + .6 * aAt.w); v.y = h * tall;
  float gust = sin(uT * 1.7 + p.x * .35 + p.y * .22) * .5 + sin(uT * 3.9 + p.x * 1.3 - p.y * .9) * .25; vec2 lean = uWind.xy * (.35 + .65 * gust) + vec2(cos(a), s) * .28; vec2 away = p - uEye.xz; float near = 1. - smoothstep(.25, 1.1 + uWind.w, length(away)); lean += normalize(away + 1e-3) * near * (1.6 + uWind.w) * uWind.z; v.xz += lean * h * h * tall; v.y *= 1. - .65 * near * uWind.z * h;
  vec4 mv = viewMatrix * vec4(p.x + v.x, y + v.y, p.y + v.z, 1.); gl_Position = projectionMatrix * mv; vC = c * mix(.68, 1.2 + .3 * aAt.w, h) * mix(vec3(1.), vec3(1.06, 1.02, .84), h * aAt.z); vK = 1.;
  #include <logdepthbuf_vertex>
  #ifdef USE_FOG
  vFogDepth = -mv.z;
  #endif
}`;
const FRAG = `varying vec3 vC; varying float vK;
#include <common>
#include <logdepthbuf_pars_fragment>
#include <fog_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  if (vK < .5) discard; gl_FragColor = vec4(vC, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
/** One tuft: a few bent blades, each two triangles tall and one wide at the foot. */
function tuft(n) { const P = []; for (let i = 0; i < n; i++) { const a = i * 2.4, x = Math.cos(a) * 0.24 * (i / n + 0.35), z = Math.sin(a) * 0.24 * (i / n + 0.35), w = 0.03, dx = -Math.sin(a) * w, dz = Math.cos(a) * w, k = 0.72 + 0.28 * ((i * 0.618) % 1), m = 0.52 * k; P.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + dx * 0.62, m, z + dz * 0.62, x - dx, 0, z - dz, x + dx * 0.62, m, z + dz * 0.62, x - dx * 0.62, m, z - dz * 0.62, x - dx * 0.62, m, z - dz * 0.62, x + dx * 0.62, m, z + dz * 0.62, x, k, z); } return new Float32Array(P); }
export class Grass {
  constructor(g, { low = false, light = false } = {}) {
    this.g = g; const n = light ? 1400 : low ? 5200 : 16000, R = this.R = low ? 15 : 26; this.geo = new THREE.InstancedBufferGeometry(); this.geo.setAttribute('position', new THREE.BufferAttribute(tuft(low ? 5 : 7), 3)); const at = new Float32Array(n * 4); for (let i = 0; i < n; i++) at.set([(i * 0.7548776662) % 1 * 2 * R, (i * 0.5698402910) % 1 * 2 * R, (i * 0.618034) % 1, (i * 0.414214) % 1], i * 4); this.geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4)); this.geo.instanceCount = n; // an even, unrepeating scatter
    const px = low ? 256 : 384; this.rt = new THREE.WebGLRenderTarget(px, px, { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, depthTexture: new THREE.DepthTexture(px, px, THREE.UnsignedIntType) }); this.ok = g.renderer.extensions.has('EXT_color_buffer_float') || g.renderer.extensions.has('EXT_color_buffer_half_float');
    this.u = { uCol: { value: this.rt.texture }, uDep: { value: this.rt.depthTexture }, uBox: { value: new THREE.Vector4(0, 0, GRASS_SPAN, 0) }, uEye: { value: new THREE.Vector4() }, uWind: { value: new THREE.Vector4() }, uT: { value: 0 }, uR: { value: R }, uTall: { value: 1 }, ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog) };
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, side: THREE.DoubleSide, fog: true })); this.mesh.name = 'Grass'; this.mesh.frustumCulled = false; this.mesh.visible = false; g.scene.add(this.mesh); const S = GRASS_SPAN / 2; this.cam = new THREE.OrthographicCamera(-S, S, S, -S, 0, 400); this.cam.rotation.x = -Math.PI / 2; this.wait = 0; this.at = null; this.looks = 0;
  }
  reset() { this.at = null; this.mesh.visible = false; this.wait = 0.5; }
  update(dt, x, y, z, speed) {
    const g = this.g, T = g.terrain, high = y - T.groundAt(x, z), on = this.ok && high < 45 && speed < 60 && !g.space?.active && !g.underwater?.active && !g.interior?.active && !(g.stability?.tier >= 2) && g.state.flags.grass !== false; this.mesh.visible = !!(on && this.at); if (!on) return; this.wait -= dt;
    const sun = g.sky.sunDir.y, a = this.at; if (this.wait <= 0 && (!a || Math.hypot(x - a.x, z - a.z) > 14 || Math.abs(sun - a.sun) > 0.03 || a.age > [1.5, 3, 6, 12][this.looks] || a.age > 25 || a.walk !== g.sidewalks?.version)) { this.wait = 0.8; this.looks = a && Math.hypot(x - a.x, z - a.z) < 60 ? this.looks + 1 : 0; // the first few again soon: maps and photos are still arriving
      this._look(x, z, T.surfaceAt?.(x, z) ?? T.groundAt(x, z), sun); } if (this.at) this.at.age += dt;
    const u = this.u, w = g.weather?.wind, wx = w?.x ?? 1, wz = w?.z ?? 0, k = Math.min(1, 0.12 + Math.hypot(wx, wz) * 0.07) / Math.max(0.5, Math.hypot(wx, wz)); u.uT.value += dt; u.uEye.value.set(x, y, z, 0); const down = high < 3 ? 1 : high < 14 ? (14 - high) / 11 * 0.7 : 0; u.uWind.value.set(wx * k, wz * k, down, high > 2.2 && high < 14 ? 4 : 0); // hovering low, your downwash lays it flat in a ring
    u.uTall.value = 1 - 0.45 * Math.abs(g.clock?.winter?.(g.state.hero.lat) ?? 0);
  }
  /** Photograph the ground here from above: terrain, roads and buildings only, lit as they are now. */
  _look(x, z, y, sun) {
    const g = this.g, r = g.renderer, s = g.scene, keep = new Set([g.terrain.group, g.city.group, g.streetKit?.root, g.suburbs?.root, g.sidewalks?.mesh]), hid = []; for (const o of s.children) if (o.visible && !o.isLight && !keep.has(o) && !(o === g.sky.sun?.target)) { hid.push(o); o.visible = false; }
    const top = y + 60, c = this.cam; c.position.set(x, top, z); c.updateMatrixWorld(); const was = r.getRenderTarget(), fog = s.fog, auto = r.info.autoReset, sh = r.shadowMap.autoUpdate; s.fog = null; r.info.autoReset = false; r.shadowMap.autoUpdate = false; const night = g.sky.uniforms.uNight; void night;
    try { r.setRenderTarget(this.rt); r.clear(); r.render(s, c); } finally { r.setRenderTarget(was); s.fog = fog; r.info.autoReset = auto; r.shadowMap.autoUpdate = sh; for (const o of hid) o.visible = true; }
    this.u.uBox.value.set(x - GRASS_SPAN / 2, z - GRASS_SPAN / 2, GRASS_SPAN, top); this.at = { x, z, sun, age: 0, walk: g.sidewalks?.version };
  }
}
