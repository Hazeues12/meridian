// The finished picture on computers (Medium and High), all from one drawing of the world that keeps its depth:
//  - light that bounces off nearby surfaces, and the soft dark where surfaces meet, near (a tyre on the road) and wide (the foot of a street);
//  - the air itself: distance turns bluer and paler, brighter toward the sun, with the real scattering numbers for clear air;
//  - sun shafts, glow, the bending air of a blast, streaking at speed, and wet streets that mirror what stands on them.
import { behind } from '../core/depth.js';
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RAW } from './raw-colour.js';
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const DEPTH = `uniform sampler2D tDepth; uniform float uLog; uniform vec2 uTan, uNF;
#ifdef USE_REVERSED_DEPTH_BUFFER
float viewZ(vec2 u) { return uNF.x / (texture2D(tDepth, u).r + uNF.y); }
#else
float viewZ(vec2 u) { return exp2(texture2D(tDepth, u).r * uLog) - 1.; }
#endif
 vec3 at(vec2 u) { u = (floor(u * vec2(textureSize(tDepth, 0))) + .5) / vec2(textureSize(tDepth, 0)); float z = viewZ(u); return vec3((u * 2. - 1.) * uTan * z, -z); }
vec3 facing(vec2 u, vec3 P, vec2 px) { vec3 r = at(u + vec2(px.x, 0.)) - P, l = P - at(u - vec2(px.x, 0.)), t = at(u + vec2(0., px.y)) - P, b = P - at(u - vec2(0., px.y)); return normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b)); }`; // the world uses a logarithmic depth buffer
const GATHER = `layout(location = 0) out vec4 oLight; layout(location = 1) out vec4 oSky; varying vec2 vUv; uniform vec2 uPx, uSun; uniform sampler2D tColor;\n${DEPTH}
void main() {
  vec3 P = at(vUv); float z = -P.z, sky = step(2e5, z), ao = 1.; vec3 gi = vec3(0.);
  if (z < 700.) { vec3 N = facing(vUv, P, uPx); float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), j = fract(a * 7.31 + .37), shut = 0.; // how much sky each point can see: seven ways out, the highest thing met on each
    for (int k = 0; k < 7; k++) { float t = (float(k) + a) * .89760, top = 0.; vec2 dir = vec2(cos(t), sin(t)); float R = max(.09, z * .005) * pow(2.7, j);
      for (int i = 0; i < 6; i++) { vec2 st = R / (uTan * z) * .5, u = vUv + dir * max(st, uPx * float(i + 1) * 1.5); R *= 2.7; if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) { top = max(top, .12); break; } // nothing known past the picture's edge
        vec3 D = at(u) - P; float d = length(D), c = (dot(N, D) / max(d, 1e-4) - .06) * (1. - smoothstep(18., 60., d)) * smoothstep(R * 3.2, R * 1.1, d); if (c > top) { gi += min(texture2D(tColor, u).rgb, vec3(2.5)) * (c - top); top = c; } }
      shut += top; }
    float fade = 1. - smoothstep(380., 700., z); ao = 1. - fade * clamp(shut / 7. * 1.2, 0., .68); gi *= fade / 7.; }
  vec3 c = texture2D(tColor, vUv).rgb; vec2 q = (vUv - uSun) * vec2(uTan.x / uTan.y, 1.); oLight = vec4(gi, ao); oSky = vec4(sky * min(2., dot(c, vec3(.3, .6, .1))) * smoothstep(.75, .05, length(q)));
}`;
const BLUR = `varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uHalf; uniform float uStep;\n${DEPTH}
void main() { float z = viewZ(vUv), W = 0.; vec4 s = vec4(0.); for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec2 v = vUv + (vec2(x, y) + .5) * uHalf * uStep; float w = 1. / (.02 + abs(viewZ(v) - z) / max(.6, z * .05)); s += texture2D(tIn, v) * w; W += w; } gl_FragColor = s / W; }`;
const FINAL = `varying vec2 vUv; uniform sampler2D tColor, tLight, tSky; uniform vec2 uPx, uSun; uniform float uShaft, uSpeed, uAspect, uAO, uAirK, uCamY, uWet, uTime; uniform vec3 uSunC, uHaze, uSunV, uUpV; uniform mat3 uToWorld; uniform vec3 uCam; uniform vec4 uShock[3];\n${DEPTH}
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1., 0.), vec2(127.1, 311.7)), dot(i + vec2(0., 1.), vec2(127.1, 311.7)), dot(i + 1., vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
void main() {
  vec2 u = vUv; for (int i = 0; i < 3; i++) { vec4 s = uShock[i]; if (s.w > 0.) { vec2 d = (vUv - s.xy) * vec2(uAspect, 1.); float r = length(d), w = .018 + s.z * .22, e = (r - s.z) / w; u -= d / max(r, 1e-3) * vec2(1. / uAspect, 1.) * exp(-e * e) * s.w; } }
  vec3 c = texture2D(tColor, u).rgb; vec2 q = u - .5; float edge = dot(q, q), grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  if (uSpeed > .01) { vec3 a = c; for (int i = 1; i < 6; i++) a += texture2D(tColor, u - q * edge * uSpeed * float(i) * .05).rgb; c = a / 6.; } // speed: the edges streak, the middle stays sharp
  float z = viewZ(u);
  if (z < 700.) { vec4 g = vec4(0.); float W = 0.; for (int i = 0; i < 4; i++) { vec2 v = u + (vec2(i & 1, i >> 1) * 2. - 1.) * uPx; float w = 1. / (.02 + abs(viewZ(v) - z) / max(.6, z * .05)); g += texture2D(tLight, v) * w; W += w; } g /= W;
    float l = dot(c, vec3(.2126, .7152, .0722)), ao = mix(1., pow(g.a, 1.2), uAO); c *= mix(ao, 1., .5 * smoothstep(.35, 1.1, l)); c += g.rgb * (c / (l + .03)) * .42 * uAO; } // bounced light takes the colour of what it lands on; full sun drowns most of the shade
  if (uWet > .02 && z < 160. && z > .8) { // wet ground: march the mirrored ray through the picture
    vec3 P = at(u), N = facing(u, P, uPx); if (dot(N, uUpV) > .985) { vec3 V = normalize(P), wp = uCam + uToWorld * P; float pud = smoothstep(.50, .66, n2(wp.xz * .33) * .65 + n2(wp.xz * 1.3) * .35) * uWet; vec3 up = normalize(uUpV + (vec3(n2(wp.xz * 9. + uTime) - .5, 0., n2(wp.xz * 9. + 7. - uTime) - .5) * uToWorld) * .035 * (1.2 - pud)); vec3 R = reflect(V, up); float t = .3, t0 = .0; vec3 hit = vec3(0.); float ok = 0.;
      for (int i = 0; i < 34; i++) { vec3 X = P + R * t; if (X.z > -.2) break; vec2 s = X.xy / (-X.z * uTan) * .5 + .5; if (s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1.) break; float dz = -X.z - viewZ(s); if (dz > 0. && dz < .4 + t * .30) { for (int k = 0; k < 5; k++) { float m = (t0 + t) * .5; vec3 Y = P + R * m; vec2 v = Y.xy / (-Y.z * uTan) * .5 + .5; if (-Y.z - viewZ(v) > 0.) { t = m; s = v; } else t0 = m; } hit = texture2D(tColor, s).rgb; ok = 1. - smoothstep(.40, .5, max(abs(s.x - .5), s.y - .5)); break; } t0 = t; t *= 1.17; }
      float fr = .03 + .97 * pow(1. - max(0., dot(-V, uUpV)), 5.); vec3 mir = mix(uHaze * .42, min(hit, vec3(4.)), ok); float k = clamp(fr * (.10 + .75 * pud) + pud * .03, 0., .62) * smoothstep(0., .35, uWet) * (1. - smoothstep(110., 160., z)); c = mix(c * (1. - .28 * uWet), mir, k); } }
  if (z < 2e5 && uAirK > .001) { vec3 dir = normalize(vec3((u * 2. - 1.) * uTan, -1.)); float mu = dot(dir, uSunV), up = dot(dir, uUpV), H = 7600., k = clamp(up * z / H, -4., 30.), path = min(z, 1.2e5) * (abs(k) < .01 ? 1. - k * .5 : (1. - exp(-k)) / k); path *= exp(-uCamY / H) * uAirK;
    vec3 T = exp(-path * (vec3(5.8e-6, 13.5e-6, 33.1e-6) + .9e-5)); vec3 glow = uHaze * .56 * mix(vec3(.60, .82, 1.12), vec3(1.06, 1.01, .94), .35) + uSunC * .22 * pow(max(0., mu), 6.); c = c * T + glow * (1. - T); } // clear air, by the numbers
  /*DBG*/
  if (uShaft > .004) { vec2 d = (uSun - u) / 16.; float s = 0., k = 1.; vec2 v = u + d * grain; for (int i = 0; i < 14; i++) { s += texture2D(tSky, v).r * k; k *= .92; v += d; } c += uSunC * s / 14. * uShaft; }
  c *= 1. - edge * .28; c *= 1. + (grain - .5) * .018; gl_FragColor = vec4(max(c, vec3(0.)), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export class Post {
  constructor(renderer, { bloom = false } = {}) {
    this.r = renderer; const T = (o) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, ...o }); this.main = T({ samples: 4, depthTexture: new THREE.DepthTexture(4, 4, renderer.capabilities?.reversedDepthBuffer ? THREE.FloatType : THREE.UnsignedIntType) }); this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = THREE.NearestFilter; this.gather = T({ depthBuffer: false, count: 2 }); this.half = T({ depthBuffer: false }); this.size = new THREE.Vector2(); this.w = 0;
    const d = { tDepth: { value: this.main.depthTexture }, uLog: { value: 1 }, uNF: { value: new THREE.Vector2(1, 0) }, uTan: { value: new THREE.Vector2(1, 1) }, uPx: { value: new THREE.Vector2() }, uSun: { value: new THREE.Vector2(9, 9) }, tColor: { value: this.main.texture } }, mk = (fragmentShader, u, glslVersion = null) => new THREE.ShaderMaterial({ glslVersion, vertexShader: VERT, fragmentShader, uniforms: { ...d, ...u }, depthTest: false, depthWrite: false });
    this.ao = mk(GATHER, {}, THREE.GLSL3); this.blur = mk(BLUR, { tIn: { value: this.gather.textures[0] }, uHalf: { value: new THREE.Vector2() }, uStep: { value: 1 } }); this.half2 = T({ depthBuffer: false }); this.final = mk(FINAL, { tLight: { value: this.half.texture }, tSky: { value: this.gather.textures[1] }, uAirK: { value: 0 }, uCamY: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 }, uHaze: { value: new THREE.Color() }, uSunV: { value: new THREE.Vector3() }, uUpV: { value: new THREE.Vector3() }, uToWorld: { value: new THREE.Matrix3() }, uCam: { value: new THREE.Vector3() }, uShaft: { value: 0 }, uSpeed: { value: 0 }, uAspect: { value: 1 }, uAO: { value: 1 }, uSunC: { value: new THREE.Color(1, 0.86, 0.66) }, uShock: { value: [0, 1, 2].map(() => new THREE.Vector4()) } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.ao); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.bloom = bloom ? new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.35, 0.92) : null; this.v = new THREE.Vector3();
  }
  /** s: { sunDir, day, speed, shocks, night } */
  render(world, camera, s) {
    const r = this.r, { size } = this; r.getDrawingBufferSize(size); if (size.x !== this.w || size.y !== this.h) { this.w = size.x; this.h = size.y; this.main.setSize(size.x, size.y); for (const t of [this.half, this.half2, this.gather]) t.setSize(Math.max(2, size.x >> 1), Math.max(2, size.y >> 1)); this.blur.uniforms.uHalf.value.set(1 / Math.max(2, size.x >> 1), 1 / Math.max(2, size.y >> 1)); this.bloom?.setSize(size.x, size.y); }
    const U = this.final.uniforms, A = this.ao.uniforms, t = Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1); U.uLog.value = Math.log2(camera.far + 1); U.uNF.value.set(camera.near * camera.far, camera.near).divideScalar(camera.far - camera.near); U.uPx.value.set(1 / size.x, 1 / size.y); A.uTan.value.set(t * camera.aspect, t); U.uAspect.value = camera.aspect;
    const v = this.v.copy(s.sunDir).multiplyScalar(1e5).add(camera.position), front = v.clone().sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3())) > 0; v.project(camera); const on = front && Math.abs(v.x) < 1.5 && Math.abs(v.y) < 1.5; U.uSun.value.set(on ? v.x * 0.5 + 0.5 : 9, on ? v.y * 0.5 + 0.5 : 9); U.uShaft.value = on ? 0.15 * s.day * (1 - 0.5 * Math.max(Math.abs(v.x), Math.abs(v.y), 1) + 0.5) * (s.clear ?? 1) : 0;
    U.uAirK.value = s.air ?? 0; U.uCamY.value = Math.max(0, camera.position.y); U.uWet.value = s.wet ?? 0; U.uTime.value = (U.uTime.value + 0.05) % 100; if (s.haze) U.uHaze.value.copy(s.haze);
    U.uToWorld.value.setFromMatrix4(camera.matrixWorld); U.uCam.value.copy(camera.position); U.uUpV.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse); U.uSunV.value.copy(s.sunDir).transformDirection(camera.matrixWorldInverse);
    U.uSpeed.value += (Math.min(1, Math.max(0, (s.speed - 70) / 500)) - U.uSpeed.value) * 0.15;
    U.uShock.value.forEach((q, i) => { const b = s.shocks?.[i]; if (!b) return void (q.w = 0); v.set(b.x, b.y, b.z); const dist = v.distanceTo(camera.position), k = b.t / b.life; v.project(camera); q.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, b.R * (1 - (1 - k) ** 2) / (dist * t * 2), !behind(camera, v) && dist > b.R * 0.2 ? 0.028 * (1 - k) * Math.min(1, b.R * 2 / dist) : 0); });
    RAW.value = 1; r.setRenderTarget(this.main); r.render(world, camera); RAW.value = 0; const auto = r.info.autoReset; r.info.autoReset = false; // the numbers shown are for the world, not these passes
    this.quad.material = this.ao; r.setRenderTarget(this.gather); r.render(this.scene, this.cam); this.quad.material = this.blur; const Q = this.blur.uniforms; Q.uStep.value = 1; Q.tIn.value = this.gather.textures[0]; r.setRenderTarget(this.half2); r.render(this.scene, this.cam); Q.uStep.value = 2.4; Q.tIn.value = this.half2.texture; r.setRenderTarget(this.half); r.render(this.scene, this.cam); if (this.bloom && s.night > 0.25) { this.bloom.strength = 0.1 + 0.3 * s.night; this.bloom.render(r, null, this.main, 0, false); }
    this.quad.material = this.final; r.setRenderTarget(null); r.render(this.scene, this.cam); r.info.autoReset = auto;
  }
  dispose() { this.main.depthTexture.dispose(); this.main.dispose(); this.half.dispose(); this.half2.dispose(); this.gather.dispose(); this.ao.dispose(); this.blur.dispose(); this.final.dispose(); this.quad.geometry.dispose(); this.bloom?.dispose(); }
}
