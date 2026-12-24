// Explosions with a body: a boiling fireball that burns out to soot, a pressure dome, a dust ring along the ground, a flash on the street and a scorch mark.
// Beat by beat it follows the effects recipe in Three.js Game Skills (MIT, Majid Manzarpour). A small pool, so a chain of blasts costs a few draw calls.
import * as THREE from 'three';
const NOISE = `float bH(vec3 p) { p = fract(p * vec3(.1031, .1131, .0973)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z * 5.37); }
float bN(vec3 p) { vec3 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(mix(bH(i), bH(i + vec3(1., 0., 0.)), f.x), mix(bH(i + vec3(0., 1., 0.)), bH(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(bH(i + vec3(0., 0., 1.)), bH(i + vec3(1., 0., 1.)), f.x), mix(bH(i + vec3(0., 1., 1.)), bH(i + vec3(1.)), f.x), f.y), f.z); }
float bF(vec3 p) { return bN(p) * .55 + bN(p * 2.1 + 3.1) * .3 + bN(p * 4.3 + 7.7) * .15; }`;
const LV = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', LF = '#include <common>\n#include <logdepthbuf_pars_fragment>\n', END = '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const shader = (v, f, o) => new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uSeed: { value: 0 }, uDay: { value: 1 } }, vertexShader: LV + v, fragmentShader: LF + 'uniform float uT, uSeed, uDay;\n' + f, transparent: true, depthWrite: false, ...o });
const FIRE = () => shader(`varying vec3 vP; varying vec3 vN; varying vec3 vE; varying float vD; uniform float uT, uSeed;\n${NOISE}
void main() { vec3 q = position * 1.7 + uSeed * 9.; float d = bF(q + vec3(0., -uT * 1.6, 0.)); vD = d; vP = position; vec3 p = position * (.62 + .8 * d); p.y *= 1. + uT * .35; vec4 mv = modelViewMatrix * vec4(p, 1.); vN = normalize(normalMatrix * normal); vE = normalize(-mv.xyz); gl_Position = projectionMatrix * mv;\n#include <logdepthbuf_vertex>\n}`,
`varying vec3 vP; varying vec3 vN; varying vec3 vE; varying float vD;\n${NOISE}
void main() {\n#include <logdepthbuf_fragment>
  float n = bF(vP * 3.1 + uSeed * 9. + vec3(0., -uT * 2.4, 0.)), rim = max(0., dot(normalize(vN), normalize(vE))), heat = clamp((1. - uT * 1.35) * 1.25 + (n - .5) * 1.7 - (1. - rim) * .35, 0., 1.);
  float a = smoothstep(uT * 1.12 - .12, uT * 1.12 + .16, n * .75 + rim * .45) * smoothstep(0., .25, rim) * (1. - smoothstep(.8, 1., uT)); if (a < .02) discard;
  vec3 soot = vec3(.055, .05, .048) * (.35 + .9 * uDay) * (.6 + n), c = mix(soot, vec3(.75, .09, .012), smoothstep(.08, .34, heat)); c = mix(c, vec3(1.7, .42, .04), smoothstep(.3, .66, heat)); c = mix(c, vec3(2.6, 1.65, .62), smoothstep(.72, 1.05, heat));
  gl_FragColor = vec4(c, a * .96);\n${END}}`, { side: THREE.FrontSide });
const DOME = () => shader(`varying vec3 vN; varying vec3 vE;\nvoid main() { vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vE = normalize(-mv.xyz); gl_Position = projectionMatrix * mv;\n#include <logdepthbuf_vertex>\n}`,
`varying vec3 vN; varying vec3 vE;\nvoid main() {\n#include <logdepthbuf_fragment>
  float f = 1. - abs(dot(normalize(vN), normalize(vE))), e = f * f * f * f * f; gl_FragColor = vec4(vec3(1., .93, .82) * e * (1. - uT) * (1. - uT) * .3, 1.);\n${END}}`, { side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
const FLAT = `varying vec2 vQ; void main() { vQ = position.xz; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv;\n#include <logdepthbuf_vertex>\n}`;
const RING = () => shader(FLAT, `varying vec2 vQ;\n${NOISE}
void main() {\n#include <logdepthbuf_fragment>
  float r = length(vQ), n = bF(vec3(vQ * 4.5, uSeed * 7. + uT)), front = .25 + .72 * (1. - (1. - uT) * (1. - uT)), band = smoothstep(front - .42, front - .04, r + (n - .5) * .22) * (1. - smoothstep(front, front + .06, r + (n - .5) * .22));
  vec3 dust = vec3(.47, .42, .36) * (.12 + uDay * .95) + vec3(1.6, .6, .12) * pow(max(0., 1. - uT * 2.6), 2.); gl_FragColor = vec4(dust, band * (.35 + .8 * n) * (1. - uT) * .85);\n${END}}`, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
const GLOW = () => shader(FLAT, `varying vec2 vQ;\nvoid main() {\n#include <logdepthbuf_fragment>
  float r = length(vQ), k = max(0., 1. - r); gl_FragColor = vec4(vec3(1., .5, .16) * k * k * (1. - uT) * (1.3 - .95 * uDay), 1.);\n${END}}`, { blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
const SCORCH = () => shader(FLAT, `varying vec2 vQ;\n${NOISE}
void main() {\n#include <logdepthbuf_fragment>
  float r = length(vQ), n = bF(vec3(vQ * 5., uSeed * 5.)), k = 1. - smoothstep(.2, .85, r + (n - .5) * .75); gl_FragColor = vec4(vec3(.018, .016, .015), k * .78 * (1. - smoothstep(.75, 1., uT)));\n${END}}`, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

/** How big a blast is, in metres, from the way effects are asked for: n puffs over a spread. */
export const blastRadius = (n, spread) => Math.max(2.4, Math.min(150, (2.6 + spread * 1.05) * (Math.max(1, n) / 4) ** 0.2));
export class Blasts {
  constructor(scene, fx, { low = false, groundAt = () => null } = {}) {
    this.fx = fx; this.low = low; this.groundAt = groundAt; this.day = 1; this.root = new THREE.Group(); this.root.name = 'Blasts'; scene.add(this.root); this.shocks = []; // shocks: read by the picture pass, which bends the view around them
    const ball = new THREE.IcosahedronGeometry(1, low ? 5 : 9), dome = new THREE.SphereGeometry(1, low ? 20 : 32, low ? 10 : 18), disc = new THREE.CircleGeometry(1, low ? 24 : 40).rotateX(-Math.PI / 2);
    this.pool = Array.from({ length: low ? 4 : 8 }, () => { const m = (g, mat) => { const o = new THREE.Mesh(g, mat); o.visible = false; o.frustumCulled = false; this.root.add(o); return o; }, b = { t: 1e9, fire: m(ball, FIRE()), dome: m(dome, DOME()), ring: m(disc, RING()), glow: m(disc, GLOW()), scorch: m(disc, SCORCH()) }; b.scorch.renderOrder = 1; b.glow.renderOrder = 2; b.ring.renderOrder = 12; b.fire.renderOrder = 14; b.dome.renderOrder = 15; return b; });
  }
  fire(p, n = 4, spread = 6) {
    const R = blastRadius(n, spread), same = this.pool.find((b) => b.t < 0.18 && Math.hypot(b.x - p[0], b.y - p[1], b.z - p[2]) < b.R + R); if (same) { if (R <= same.R * 1.15) return null; } // one bang, however many parts report it
    const b = same ?? this.pool.reduce((a, c) => (c.t / c.life > a.t / a.life || c.t > 1e8 ? c : a)), s = Math.random(), gy = this.groundAt(p[0], p[2]), near = gy != null && Number.isFinite(gy) && p[1] - gy < R * 1.6 && p[1] - gy > -3;
    Object.assign(b, { t: 0, x: p[0], y: p[1], z: p[2], R, life: Math.min(3.4, 0.55 + 0.16 * Math.sqrt(R) * 1.5), near, gy }); for (const k of ['fire', 'dome', 'ring', 'glow', 'scorch']) { b[k].material.uniforms.uSeed.value = s; b[k].rotation.y = s * 6.28; b[k].visible = k === 'fire' || k === 'dome' || near; b[k].position.set(p[0], k === 'fire' || k === 'dome' ? p[1] : gy + 0.12, p[2]); }
    const k = Math.min(3, R / 6), c = this.low ? 0.6 : 1; this.fx.emit('spark', p, Math.round((8 + R) * c), [0, 6 * k, 0], 1.2 * k); this.fx.emit('smoke', [p[0], p[1] + R * 0.35, p[2]], Math.round(Math.min(26, 4 + R * 0.7) * c), [0, 2.5 * k, 0], R * 0.55); this.shocks.push({ x: p[0], y: p[1], z: p[2], R: R * 3.2, t: 0, life: 0.45 + R * 0.012 }); if (this.shocks.length > 3) this.shocks.shift(); return b;
  }
  update(dt, night = 0) {
    this.day = 1 - night; for (const s of this.shocks) s.t += dt; while (this.shocks[0]?.t > this.shocks[0]?.life) this.shocks.shift();
    for (const b of this.pool) {
      if (b.t > 1e8) continue; b.t += dt; const u = b.t / b.life, set = (o, t, on, s) => { o.visible = on; if (!on) return; o.material.uniforms.uT.value = t; o.material.uniforms.uDay.value = this.day; o.scale.setScalar(s); }, pop = 1 - Math.exp(-7 * u);
      set(b.fire, Math.min(1, u), u < 1, b.R * (0.35 + 0.75 * pop)); if (u < 1) b.fire.position.y = b.y + b.R * 0.55 * u * u; const d = b.t / 0.5; set(b.dome, d, d < 1, b.R * (0.6 + 2.6 * (1 - (1 - Math.min(1, d)) ** 2)));
      const r = b.t / (b.life * 1.2); set(b.ring, r, b.near && r < 1, b.R * 2.7); const g = b.t / (b.life * 0.55); set(b.glow, g, b.near && g < 1, b.R * 3.4); const sc = b.t / 26; set(b.scorch, sc, b.near && sc < 1, b.R * 1.15); if (sc >= 1) b.t = 1e9;
    }
  }
  shift(dx, dz) { for (const b of this.pool) { b.x += dx; b.z += dz; for (const k of ['fire', 'dome', 'ring', 'glow', 'scorch']) { b[k].position.x += dx; b[k].position.z += dz; } } for (const s of this.shocks) { s.x += dx; s.z += dz; } }
  reset() { for (const b of this.pool) { b.t = 1e9; for (const k of ['fire', 'dome', 'ring', 'glow', 'scorch']) b[k].visible = false; } this.shocks.length = 0; }
}
