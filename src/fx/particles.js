// One GPU Points object, CPU-simulated ring buffer. Kinds are plain data so adding an effect is one table row.
import * as THREE from 'three';
import { rawColour } from '../world/raw-colour.js';

export const KINDS = {
  spray: {life:[.36,1.40],size:[.17,1.02],grow:.21,drag:1.1,g:18,c0:[.87,.98,.99],c1:[.46,.78,.89],a:.85,add:0},
  leaf:{life:[.7,2.25],size:[.21,.49],grow:0,drag:2.3,g:3.8,c0:[.53,.67,.21],c1:[.28,.37,.12],a:.92,add:0},
  bubble:{life:[.58,2.35],size:[.11,.39],grow:.12,drag:2.2,g:-2.8,c0:[.70,.91,.95],c1:[.5,.82,.88],a:.62,add:0},
  //          life      size       grow   drag  gravity  color0            color1            alpha  additive
  fire:  { life: [0.5, 1.2], size: [3, 6],  grow: 1.6, drag: 0.8, g: -6,  c0: [1.0, 0.75, 0.25], c1: [0.8, 0.12, 0.02], a: 0.95, add: 1 },
  smoke: { life: [2.5, 5],   size: [5, 9],  grow: 2.4, drag: 0.6, g: -1.8, c0: [0.22, 0.22, 0.23], c1: [0.45, 0.45, 0.47], a: 0.55, add: 0 },
  spark: { life: [0.3, 0.9], size: [0.5, 1.1], grow: 0, drag: 0.2, g: 16,  c0: [1.0, 0.95, 0.6],  c1: [1.0, 0.4, 0.1],   a: 1,    add: 1 },
  magic: { life: [0.5, 1.2], size: [0.6, 1.6], grow: 0.6, drag: 1.2, g: -1, c0: [0.85, 0.65, 1.0], c1: [0.45, 0.2, 0.95], a: 0.9, add: 1 },
  web:   { life: [0.6, 1.4], size: [0.3, 0.8], grow: 0.2, drag: 0.8, g: 4, c0: [1, 1, 1], c1: [0.82, 0.84, 0.9], a: 0.9, add: 0 },
  ice:   { life: [0.8, 1.6], size: [1.5, 3], grow: 1.3, drag: 1.4, g: 1.5, c0: [0.85, 0.97, 1.0],  c1: [0.55, 0.8, 1.0],   a: 0.8,  add: 1 },
  dust:  { life: [2, 4.5],   size: [8, 16], grow: 2.2, drag: 1.0, g: -0.6, c0: [0.62, 0.58, 0.52], c1: [0.55, 0.52, 0.48], a: 0.5,  add: 0 },
  zap:   { life: [0.12, 0.35], size: [0.6, 1.4], grow: 0, drag: 0.5, g: 0, c0: [0.92, 0.97, 1.0], c1: [0.45, 0.7, 1.0], a: 1, add: 1 },
  grav:  { life: [0.6, 1.3], size: [0.8, 2.0], grow: -0.3, drag: 2.0, g: 0, c0: [0.75, 0.55, 1.0], c1: [0.2, 0.05, 0.35], a: 0.85, add: 1 },
  thrust: { life: [0.15, 0.4], size: [0.8, 1.6], grow: 1.2, drag: 1.5, g: 0, c0: [0.75, 0.92, 1.0], c1: [0.2, 0.5, 1.0], a: 0.9, add: 1 },
  frost: { life: [0.5, 1.1], size: [0.15, 0.45], grow: 0.4, drag: 1.6, g: 0.5, c0: [0.92, 0.99, 1.0], c1: [0.6, 0.85, 1.0], a: 0.7, add: 1 },
  trail: { life: [0.6, 1.4], size: [0.5, 1.0], grow: 1.6, drag: 1.2, g: -0.4, c0: [0.7, 0.7, 0.72], c1: [0.45, 0.45, 0.48], a: 0.5, add: 0 },
  sonic: { life: [0.3, 0.7], size: [0.3, 0.7], grow: 1.5, drag: 1.0, g: 0, c0: [0.6, 1.0, 0.92], c1: [0.2, 0.7, 0.65], a: 0.6, add: 1 },
  boom:  { life: [0.35, 0.7], size: [18, 32], grow: 2.5, drag: 2.0, g: 0,   c0: [1.0, 0.9, 0.6],   c1: [1.0, 0.35, 0.05],  a: 1,    add: 1 },
};
const KIND_LIST = Object.keys(KINDS);

const vert = `
attribute float aSize; attribute vec4 aColor; attribute float aWater; attribute float aSeed; attribute float aAge;
varying vec4 vColor; varying float vWater; varying float vSeed; varying float vAge;
uniform float uScale, uMaxPx;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vColor = aColor; vWater=aWater; vSeed = aSeed; vAge = aAge;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * uScale / max(1.0, -mv.z), 0.0, aWater > 2.5 ? uMaxPx : 220.0);
  if (aColor.a <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  #include <logdepthbuf_vertex>
}`;
const frag = `
varying vec4 vColor; varying float vWater; varying float vSeed; varying float vAge;
uniform sampler2D uNoise; uniform vec3 uSunV; uniform float uLight;
#include <common>
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  vec2 c = gl_PointCoord - 0.5; float d = dot(c, c) * 4.0;
  if (d > 1.0) discard;
  float shape=(1.-d)*(1.-d);
  vec3 color=vColor.rgb;
  if (vWater > 2.5) { // smoke, dust and flame: a puff with a ragged edge that wears away from the outside, lit by the sun
    float a_ = vSeed * 6.283 + vAge * (vSeed - .5) * 1.6; vec2 q = mat2(cos(a_), sin(a_), -sin(a_), cos(a_)) * c;
    vec2 n2 = texture2D(uNoise, q * .62 + vec2(vSeed * 7.3, vSeed * 3.1 - vAge * .12)).rg, n3 = texture2D(uNoise, q * 1.45 + vec2(vSeed * 2.7 + vAge * .1, vSeed * 5.9)).rg; float n = n2.r * .65 + n3.g * .35, body = 1. - d + (n - .5) * 1.25;
    if (vWater > 3.5) { float heat = clamp(body * 1.15 - vAge * .75, 0., 1.); shape = smoothstep(.08, .5, heat); color = mix(vec3(.55, .06, .01), vec3(1.5, .52, .08), smoothstep(.12, .5, heat)); color = mix(color, vec3(2.2, 1.7, .85), smoothstep(.55, .95, heat)); }
    else { shape = smoothstep(.12 + vAge * .3, .62 + vAge * .38, body); vec3 nrm = normalize(vec3(c.x, -c.y, .32) * 2. + vec3(n2.r - n2.g, n3.r - n3.g, 0.) * .9); float l = dot(nrm, uSunV); color *= (.62 + .55 * max(0., l) - .16 * max(0., -l)) * uLight; }
  }
  else if(vWater>1.5){
    float ring=smoothstep(.27,.70,d)*(1.-smoothstep(.77,1.,d));
    float glint=exp(-dot(c-vec2(-.19,.22),c-vec2(-.19,.22))*92.);
    shape=.09*(1.-d)+ring*.63+glint*.63;
    color=mix(color,vec3(.94,1.,1.),glint);
  }else if(vWater>.5){
    float drop=dot(c*vec2(1.29,.86),c*vec2(1.29,.86))*4.;
    shape=1.-smoothstep(.18,.98,drop);
  }
  gl_FragColor=vec4(color,vColor.a*shape);
}`;

/** Two soft fractal noises in one small tiling picture, shared by every puff. */
function noisePicture(N = 128) {
  const val = (seed, P) => { const g = Float32Array.from({ length: P * P }, (_, i) => { const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return s - Math.floor(s); }); return (x, y) => { const X = x * P, Y = y * P, i = Math.floor(X), j = Math.floor(Y); let u = X - i, v = Y - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); const a = (p, q) => g[(q % P) * P + (p % P)]; return (a(i, j) * (1 - u) + a(i + 1, j) * u) * (1 - v) + (a(i, j + 1) * (1 - u) + a(i + 1, j + 1) * u) * v; }; };
  const oct = [4, 8, 16, 32].map((P, k) => [val(k + 1, P), val(k + 21, P), 0.5 ** (k + 1) * 1.067]), d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = 0, b = 0; for (const [f, h, w] of oct) { a += f(x / N, y / N) * w; b += h(x / N, y / N) * w; } const i = (y * N + x) * 4; d[i] = a * 255; d[i + 1] = b * 255; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const PUFF = { smoke: 3, dust: 3, fire: 4 };

export class Particles {
  constructor(scene, capacity = 7000) {
    this.cap = capacity; this.head = 0;
    this.pos = new Float32Array(capacity * 3); this.vel = new Float32Array(capacity * 3);
    this.age = new Float32Array(capacity).fill(1e9); this.life = new Float32Array(capacity).fill(1);
    this.kind = new Uint8Array(capacity); this.size0 = new Float32Array(capacity);
    this.aSize = new Float32Array(capacity); this.aWater=new Float32Array(capacity); this.aAge = new Float32Array(capacity); this.aColor = new Float32Array(capacity * 4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.aSize, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aWater',new THREE.BufferAttribute(this.aWater,1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: capacity }, (_, i) => (i * 0.61803) % 1), 1)); geo.setAttribute('aAge', new THREE.BufferAttribute(this.aAge, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.aColor, 4).setUsage(THREE.DynamicDrawUsage));
    this.uniforms = { uScale: { value: 600 }, uMaxPx: { value: 260 }, uNoise: { value: noisePicture() }, uSunV: { value: new THREE.Vector3(0.3, 0.8, 0.5) }, uLight: { value: 1 } };
    const mk = (additive) => rawColour(new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: this.uniforms, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    // two draw calls over the same buffers: additive kinds and normal-blended kinds (the other kind's alpha is zeroed per frame via sorting by index range is overkill; use two attribute sets)
    this.geoAdd = geo; this.matAdd = mk(true);
    this.points = new THREE.Points(geo, this.matAdd); this.points.frustumCulled = false; scene.add(this.points);
    // normal-blended copy shares position/size, own colour buffer
    this.aColorN = new Float32Array(capacity * 4);
    const geoN = new THREE.BufferGeometry();
    geoN.setAttribute('position', geo.getAttribute('position')); geoN.setAttribute('aSize', geo.getAttribute('aSize'));
    geoN.setAttribute('aWater',geo.getAttribute('aWater')); geoN.setAttribute('aSeed', geo.getAttribute('aSeed')); geoN.setAttribute('aAge', geo.getAttribute('aAge'));
    geoN.setAttribute('aColor', new THREE.BufferAttribute(this.aColorN, 4).setUsage(THREE.DynamicDrawUsage));
    this.pointsN = new THREE.Points(geoN, mk(false)); this.pointsN.frustumCulled = false; scene.add(this.pointsN);
    this.rand = Math.random;
  }

  setViewport(heightPx, fovDeg) { this.uniforms.uScale.value = (heightPx * 0.5) / Math.tan((fovDeg * Math.PI) / 360); }

  /** Emit n particles of `kind` at pos, with initial velocity v plus random spread. */
  emit(kind, pos, n = 1, v = [0, 0, 0], spread = 1) {
    const ki = KIND_LIST.indexOf(kind), K = KINDS[kind];
    if (ki < 0) return;
    if (kind === 'boom' && this.onBoom) { this.onBoom(pos, n, spread); n = Math.min(2, n); } // the blast itself is drawn by fx/blast.js; a flash or two stays
    for (let j = 0; j < n; j++) {
      const i = this.head; this.head = (this.head + 1) % this.cap;
      const r = this.rand;
      this.pos[3 * i] = pos[0] + (r() - 0.5) * spread; this.pos[3 * i + 1] = pos[1] + (r() - 0.5) * spread; this.pos[3 * i + 2] = pos[2] + (r() - 0.5) * spread;
      const sp = kind === 'spark' ? 18 : kind === 'boom' ? 6 : 3;
      this.vel[3 * i] = v[0] + (r() - 0.5) * sp * spread; this.vel[3 * i + 1] = v[1] + (r() - 0.2) * sp * spread; this.vel[3 * i + 2] = v[2] + (r() - 0.5) * sp * spread;
      { const s = this.span ??= [0, 0]; if (s[1] <= s[0]) { s[0] = i; s[1] = i + 1; } else { if (i < s[0]) s[0] = i; if (i >= s[1]) s[1] = i + 1; } }
      this.age[i] = 0; this.life[i] = K.life[0] + r() * (K.life[1] - K.life[0]);
      this.aWater[i]=PUFF[kind]??(kind==='bubble'?2:kind==='spray'?1:0); this.kind[i] = ki; this.size0[i] = K.size[0] + r() * (K.size[1] - K.size[0]);
    }
  }

  alive() { let n = 0; for (let i = 0; i < this.cap; i++) if (this.age[i] < this.life[i]) n++; return n; }

  update(dt) {
    const d = Math.min(dt, 0.1), [from, to] = this.span ?? [0, this.cap]; let lo = this.cap, hi = 0; // only the stretch of the ring that holds living particles is stepped, sent and drawn
    for (let i = from; i < to; i++) {
      const a = this.age[i] += d;
      const dead = a >= this.life[i];
      const ci = 4 * i;
      if (dead) { this.aColor[ci + 3] = 0; this.aColorN[ci + 3] = 0; this.aSize[i] = 0; continue; }
      if (i < lo) lo = i; hi = i + 1;
      const K = KINDS[KIND_LIST[this.kind[i]]], t = a / this.life[i], drag = Math.exp(-K.drag * d);
      this.vel[3 * i] *= drag; this.vel[3 * i + 2] *= drag; this.vel[3 * i + 1] = this.vel[3 * i + 1] * drag - K.g * d; // K.g > 0 pulls down, < 0 lifts (smoke, fire)
      this.pos[3 * i] += this.vel[3 * i] * d; this.pos[3 * i + 1] += this.vel[3 * i + 1] * d; this.pos[3 * i + 2] += this.vel[3 * i + 2] * d;
      const col = K.add ? this.aColor : this.aColorN, other = K.add ? this.aColorN : this.aColor;
      col[ci] = K.c0[0] + (K.c1[0] - K.c0[0]) * t; col[ci + 1] = K.c0[1] + (K.c1[1] - K.c0[1]) * t; col[ci + 2] = K.c0[2] + (K.c1[2] - K.c0[2]) * t;
      col[ci + 3] = K.a * (t < 0.1 ? t / 0.1 : 1 - (t - 0.1) / 0.9); other[ci + 3] = 0;
      this.aAge[i] = t; this.aSize[i] = this.size0[i] * (1 + K.grow * t);
    }
    const some = hi > lo; this.span = some ? [lo, hi] : [0, 0]; this.points.visible = this.pointsN.visible = some; if (!some) return;
    const n = this.pointsN.geometry, all = [...['position', 'aSize', 'aWater', 'aAge', 'aColor'].map((k) => this.geoAdd.getAttribute(k)), n.getAttribute('aColor')];
    for (const at of all) { at.clearUpdateRanges(); at.addUpdateRange(lo * at.itemSize, (hi - lo) * at.itemSize); at.needsUpdate = true; }
    this.geoAdd.setDrawRange(lo, hi - lo); n.setDrawRange(lo, hi - lo);
  }

  /** Shift every live particle (local-frame re-anchor). */
  shift(dx, dz) { for (let i = 0; i < this.cap; i++) { this.pos[3 * i] += dx; this.pos[3 * i + 2] += dz; } }
}
