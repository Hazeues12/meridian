// What a camera and a colourist do to the light: the glow of bright things, and the colour grade of the hour and the weather. Used at every quality:
// the full picture passes (world/post.js) and the light finish that Low gets (core/depth.js hands it the frame).
import * as THREE from 'three';
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export const LOOKS = { natural: 'Natural', film: 'Film', warm: 'Golden', cold: 'Steel', noir: 'Noir', vivid: 'Vivid' };
export const GRADE_GLSL = `uniform vec3 uLift, uGain; uniform vec4 uGrade; // uGrade: saturation, contrast, split toning, strength of the edge shade
vec3 grade(vec3 c) { c = max(c, vec3(0.)); c = c * uGain + uLift * (1. - c) * (1. - c); float l = dot(c, vec3(.2126, .7152, .0722)); c = l + (c - l) * uGrade.x;
  c = mix(c, c * c * (3. - 2. * c), uGrade.y); l = dot(c, vec3(.2126, .7152, .0722)); c += uGrade.z * (mix(vec3(-.030, .004, .034), vec3(.034, .008, -.036), smoothstep(.12, .72, l)) * (1. - abs(l * 2. - 1.) * .55)); return clamp(c, 0., 1.); }`;
export const GRADE = { uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uGrade: { value: new THREE.Vector4(1, 0, 0, 0.28) } };
const mix = (a, b, k) => a + (b - a) * k, clamp01 = (v) => Math.max(0, Math.min(1, v));
/** The grade for a moment. elev: the sun's height (sine), wet and grey 0..1. Pure, for tests. */
export function gradeFor({ elev = 0.6, wet = 0, grey = 0, look = 'natural' } = {}) {
  const night = clamp01((0.02 - elev) / 0.2), gold = clamp01(1 - Math.abs(elev - 0.09) / 0.17) * (1 - grey) * (1 - night), rain = Math.max(wet, grey * 0.6) * (1 - night * 0.6);
  let gain = [1 + 0.045 * gold - 0.03 * rain - 0.02 * night, 1 + 0.004 * gold, 1 - 0.05 * gold + 0.02 * rain + 0.03 * night], lift = [0.004 * gold, 0.002 * rain, 0.006 * gold + 0.010 * rain + 0.012 * night], sat = 1.0 + 0.05 * gold - 0.17 * rain - 0.04 * night, con = 0.04 + 0.05 * gold - 0.03 * rain + 0.06 * night, split = 0.12 + 0.45 * gold + 0.3 * night + 0.2 * rain, edge = 0.28;
  if (look === 'film') { sat *= 0.94; con += 0.16; split += 0.5; lift = lift.map((v, i) => v + [0.012, 0.012, 0.018][i]); edge = 0.42; }
  else if (look === 'warm') { gain = [gain[0] * 1.06, gain[1] * 1.005, gain[2] * 0.90]; split += 0.35; con += 0.06; }
  else if (look === 'cold') { gain = [gain[0] * 0.94, gain[1], gain[2] * 1.06]; sat *= 0.82; con += 0.14; }
  else if (look === 'noir') { sat = 0; con += 0.45; split = 0; edge = 0.75; }
  else if (look === 'vivid') { sat *= 1.22; con += 0.12; }
  return { gain, lift, sat, con, split, edge };
}
/** Eases the picture toward the grade of the moment, so weather and dusk come over it slowly. */
export function easeGrade(dt, moment) {
  const q = gradeFor(moment), k = moment.look !== easeGrade.look ? 1 : Math.min(1, dt * 0.5), G = GRADE.uGain.value, L = GRADE.uLift.value, V = GRADE.uGrade.value; easeGrade.look = moment.look;
  G.set(mix(G.x, q.gain[0], k), mix(G.y, q.gain[1], k), mix(G.z, q.gain[2], k)); L.set(mix(L.x, q.lift[0], k), mix(L.y, q.lift[1], k), mix(L.z, q.lift[2], k)); V.set(mix(V.x, q.sat, k), mix(V.y, q.con, k), mix(V.z, q.split, k), mix(V.w, q.edge, k));
}

/** Glow from bright things: the picture's highlights, halved again and again and added back up, so a lamp has a tight core and a wide soft halo. */
export class Glow {
  constructor(renderer, { levels = 5, pre, uniforms = {}, type = THREE.HalfFloatType }) {
    this.r = renderer; this.t = Array.from({ length: levels }, () => new THREE.WebGLRenderTarget(2, 2, { type, depthBuffer: false })); this.w = 0;
    const mk = (fragmentShader, u, o) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o });
    this.pre = mk(pre, { uThr: { value: 1 }, uPx: { value: new THREE.Vector2() }, ...uniforms }); this.u = { tIn: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 1 } };
    this.down = mk('varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx; void main() { vec3 s = texture2D(tIn, vUv).rgb * 4.; for (int i = 0; i < 4; i++) s += texture2D(tIn, vUv + (vec2(i & 1, i >> 1) * 2. - 1.) * uPx).rgb; gl_FragColor = vec4(s / 8., 1.); }', this.u);
    this.up = mk('varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx; uniform float uK; void main() { vec3 s = texture2D(tIn, vUv).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 d = vec2(i & 1, i >> 1) * 2. - 1.; s += texture2D(tIn, vUv + d * uPx).rgb; s += texture2D(tIn, vUv + (i < 2 ? vec2(d.x, 0.) : vec2(0., d.x)) * uPx).rgb * 2.; } gl_FragColor = vec4(s / 16. * uK, 1.); }', this.u, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.pre); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  get texture() { return this.t[0].texture; }
  _draw(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  run(w, h, thr) {
    const r = this.r, auto = r.autoClear, { t, u } = this; if (w !== this.w || h !== this.h) { this.w = w; this.h = h; t.forEach((q, i) => q.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); }
    this.pre.uniforms.uThr.value = thr; this.pre.uniforms.uPx.value.set(1 / w, 1 / h); r.autoClear = false; this._draw(this.pre, t[0]);
    for (let i = 1; i < t.length; i++) { u.tIn.value = t[i - 1].texture; u.uPx.value.set(1 / t[i - 1].width, 1 / t[i - 1].height); this._draw(this.down, t[i]); }
    u.uK.value = 0.86; for (let i = t.length - 1; i > 0; i--) { u.tIn.value = t[i].texture; u.uPx.value.set(1 / t[i].width, 1 / t[i].height); this._draw(this.up, t[i - 1]); }
    r.autoClear = auto;
  }
  dispose() { for (const q of this.t) q.dispose(); this.pre.dispose(); this.down.dispose(); this.up.dispose(); this.quad.geometry.dispose(); }
}

/** Low's finish: the grade of the hour, and at night a glow taken from a quarter-size copy. Works on the finished 8-bit frame, so it costs two cheap passes. */
export class LightFinish {
  constructor(renderer, screen) {
    this.r = renderer; this.night = 0; const tColor = { value: null };
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { ...GRADE, tColor, tGlow: { value: null }, uGlow: { value: 0 } }, fragmentShader: `varying vec2 vUv; uniform sampler2D tColor, tGlow; uniform float uGlow; ${GRADE_GLSL}\nvoid main() { vec3 c = texture2D(tColor, vUv).rgb; if (uGlow > .01) { vec3 b = texture2D(tGlow, vUv).rgb * uGlow; c = 1. - (1. - c) * (1. - clamp(b, 0., 1.)); } vec2 q = vUv - .5; c = grade(c) * (1. - dot(q, q) * uGrade.w * .8); gl_FragColor = vec4(c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255., 1.); }` });
    this.glow = new Glow(renderer, { levels: 4, type: THREE.UnsignedByteType, uniforms: { tColor }, pre: 'varying vec2 vUv; uniform sampler2D tColor; uniform float uThr; uniform vec2 uPx; void main() { vec3 s = vec3(0.); for (int i = 0; i < 4; i++) { vec3 c = texture2D(tColor, vUv + (vec2(i & 1, i >> 1) * 2. - 1.) * uPx).rgb; float m = max(c.r, max(c.g, c.b)); s += c * c * smoothstep(uThr, 1., m); } gl_FragColor = vec4(s * .25, 1.); }' });
    screen.finish = (tex, w, h) => this.draw(tex, w, h);
  }
  draw(tex, w, h) {
    const r = this.r, U = this.mat.uniforms, g = this.night > 0.15, auto = r.info.autoReset; r.info.autoReset = false; U.tColor.value = tex; this.glow.pre.uniforms.tColor.value = tex; if (g) this.glow.run(w >> 1, h >> 1, 0.62); U.tGlow.value = this.glow.texture; U.uGlow.value = g ? 0.5 * this.night : 0;
    this.glow._draw(this.mat, null); r.info.autoReset = auto;
  }
}
