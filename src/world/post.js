// The finished picture on computers (Medium and High): soft shading where surfaces meet, sun shafts between towers, glow, the air bending around a blast,
// and streaking at speed. The world is drawn once into a picture that keeps its depth; two small passes do the rest. Phones skip all of it.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RAW } from './raw-colour.js';
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const DEPTH = `uniform sampler2D tDepth; uniform float uLog; float viewZ(vec2 u) { return exp2(texture2D(tDepth, u).r * uLog) - 1.; }`; // the world uses a logarithmic depth buffer
const AO = `varying vec2 vUv; uniform vec2 uTan, uPx; uniform vec2 uSun; uniform sampler2D tColor;\n${DEPTH}
vec3 at(vec2 u) { float z = viewZ(u); return vec3((u * 2. - 1.) * uTan * z, -z); }
float h(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main() {
  vec3 P = at(vUv); float z = -P.z, sky = step(2e5, z), ao = 0.;
  if (z < 420.) { vec3 r = at(vUv + vec2(uPx.x, 0.)) - P, l = P - at(vUv - vec2(uPx.x, 0.)), t = at(vUv + vec2(0., uPx.y)) - P, b = P - at(vUv - vec2(0., uPx.y)); vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
    float R = clamp(z * .05, .7, 9.), a = h(gl_FragCoord.xy) * 6.283, s = 0.; vec2 k = R / (uTan * z) * .5;
    for (int i = 0; i < 10; i++) { float f = (float(i) + .5) / 10.; a += 2.39996; vec3 D = at(vUv + vec2(cos(a), sin(a)) * k * f) - P; float d = length(D); s += max(0., dot(N, D) / max(d, 1e-4) - .12 - z * .0006) * smoothstep(R * 2., R * .4, d); }
    ao = clamp(s / 10. * 2.1, 0., 1.) * (1. - smoothstep(220., 420., z)) * smoothstep(1.8, 5.5, z); }
  vec3 c = texture2D(tColor, vUv).rgb; vec2 q = (vUv - uSun) * vec2(uTan.x / uTan.y, 1.); gl_FragColor = vec4(1. - ao, sky * min(2., dot(c, vec3(.3, .6, .1))) * smoothstep(.75, .05, length(q)), 0., 1.);
}`;
const FINAL = `varying vec2 vUv; uniform sampler2D tColor, tAO; uniform vec2 uPx, uSun; uniform float uShaft, uSpeed, uAspect, uAO; uniform vec3 uSunC; uniform vec4 uShock[3];\n${DEPTH}
void main() {
  vec2 u = vUv; for (int i = 0; i < 3; i++) { vec4 s = uShock[i]; if (s.w > 0.) { vec2 d = (vUv - s.xy) * vec2(uAspect, 1.); float r = length(d), w = .018 + s.z * .22, e = (r - s.z) / w; u -= d / max(r, 1e-3) * vec2(1. / uAspect, 1.) * exp(-e * e) * s.w; } }
  vec3 c = texture2D(tColor, u).rgb; vec2 q = u - .5; float edge = dot(q, q);
  if (uSpeed > .01) { vec3 a = c; for (int i = 1; i < 6; i++) a += texture2D(tColor, u - q * edge * uSpeed * float(i) * .05).rgb; c = a / 6.; } // speed: the edges streak, the middle stays sharp
  float z = viewZ(u), ao = 0., W = 0.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 v = u + vec2(x, y) * uPx * 2.; float w = 1. / (1. + abs(viewZ(v) - z) * 6. / max(1., z * .1)); ao += texture2D(tAO, v).r * w; W += w; } c *= mix(1., ao / W, uAO);
  if (uShaft > .004) { vec2 d = (uSun - u) / 16.; float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), s = 0., k = 1.; vec2 v = u + d * n; for (int i = 0; i < 14; i++) { s += texture2D(tAO, v).g * k; k *= .92; v += d; } c += uSunC * s / 14. * uShaft; }
  c *= 1. - edge * .34; gl_FragColor = vec4(max(c, vec3(0.)), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export class Post {
  constructor(renderer, { bloom = false } = {}) {
    this.r = renderer; const T = (o) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, ...o }); this.main = T({ samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }); this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = THREE.NearestFilter; this.half = T({ depthBuffer: false }); this.size = new THREE.Vector2(); this.w = 0;
    const d = { tDepth: { value: this.main.depthTexture }, uLog: { value: 1 }, uPx: { value: new THREE.Vector2() }, uSun: { value: new THREE.Vector2(9, 9) }, tColor: { value: this.main.texture } }, mk = (fragmentShader, u) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: { ...d, ...u }, depthTest: false, depthWrite: false });
    this.ao = mk(AO, { uTan: { value: new THREE.Vector2(1, 1) } }); this.final = mk(FINAL, { tAO: { value: this.half.texture }, uShaft: { value: 0 }, uSpeed: { value: 0 }, uAspect: { value: 1 }, uAO: { value: 0.8 }, uSunC: { value: new THREE.Color(1, 0.86, 0.66) }, uShock: { value: [0, 1, 2].map(() => new THREE.Vector4()) } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.ao); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad); this.cam = new THREE.Camera(); this.bloom = bloom ? new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.35, 0.92) : null; this.v = new THREE.Vector3();
  }
  /** s: { sunDir, day, speed, shocks, night } */
  render(world, camera, s) {
    const r = this.r, { size } = this; r.getDrawingBufferSize(size); if (size.x !== this.w || size.y !== this.h) { this.w = size.x; this.h = size.y; this.main.setSize(size.x, size.y); this.half.setSize(Math.max(2, size.x >> 1), Math.max(2, size.y >> 1)); this.bloom?.setSize(size.x, size.y); }
    const U = this.final.uniforms, A = this.ao.uniforms, t = Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1); U.uLog.value = Math.log2(camera.far + 1); U.uPx.value.set(1 / size.x, 1 / size.y); A.uTan.value.set(t * camera.aspect, t); U.uAspect.value = camera.aspect;
    const v = this.v.copy(s.sunDir).multiplyScalar(1e5).add(camera.position), front = v.clone().sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3())) > 0; v.project(camera); const on = front && Math.abs(v.x) < 1.5 && Math.abs(v.y) < 1.5; U.uSun.value.set(on ? v.x * 0.5 + 0.5 : 9, on ? v.y * 0.5 + 0.5 : 9); U.uShaft.value = on ? 0.15 * s.day * (1 - 0.5 * Math.max(Math.abs(v.x), Math.abs(v.y), 1) + 0.5) * (s.clear ?? 1) : 0;
    U.uSpeed.value += (Math.min(1, Math.max(0, (s.speed - 70) / 500)) - U.uSpeed.value) * 0.15;
    U.uShock.value.forEach((q, i) => { const b = s.shocks?.[i]; if (!b) return void (q.w = 0); v.set(b.x, b.y, b.z); const dist = v.distanceTo(camera.position), k = b.t / b.life; v.project(camera); q.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, b.R * (1 - (1 - k) ** 2) / (dist * t * 2), v.z < 1 && dist > b.R * 0.2 ? 0.028 * (1 - k) * Math.min(1, b.R * 2 / dist) : 0); });
    RAW.value = 1; r.setRenderTarget(this.main); r.render(world, camera); RAW.value = 0; const auto = r.info.autoReset; r.info.autoReset = false; // the numbers shown are for the world, not these passes
    this.quad.material = this.ao; r.setRenderTarget(this.half); r.render(this.scene, this.cam); if (this.bloom && s.night > 0.25) { this.bloom.strength = 0.1 + 0.3 * s.night; this.bloom.render(r, null, this.main, 0, false); }
    this.quad.material = this.final; r.setRenderTarget(null); r.render(this.scene, this.cam); r.info.autoReset = auto;
  }
  dispose() { this.main.depthTexture.dispose(); this.main.dispose(); this.half.dispose(); this.ao.dispose(); this.final.dispose(); this.quad.geometry.dispose(); this.bloom?.dispose(); }
}
