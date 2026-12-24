// Shadows where the renderer has none (phones and the fast PC mode): one soft dark shape on the ground for the hero, each near tree, car and person,
// stretched away from the sun and fading as it sinks or as the thing leaves the ground. One draw call.
import * as THREE from 'three';
import { floorAt } from '../hero/flight.js';
const VERT = `attribute vec4 aSh; varying vec2 vQ; varying vec4 vSh;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() { vQ = position.xz; vSh = aSh; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv;
#include <logdepthbuf_vertex>
}`;
const FRAG = `varying vec2 vQ; varying vec4 vSh; uniform float uK;
#include <common>
#include <logdepthbuf_pars_fragment>
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
void main() {
#include <logdepthbuf_fragment>
  float r = length(vQ), a; // aSh: strength, softness, 1 for a leafy crown, seed
  if (vSh.z > .5) { vec2 q = vQ * 3.2 + vSh.w * 31.; float d = n(q) * .6 + n(q * 2.7) * .4; a = smoothstep(.0, .34, (1. - r) + (d - .5) * .75) * (.62 + .38 * smoothstep(.32, .6, d)); }
  else a = 1. - smoothstep(1. - vSh.y, 1., r);
  gl_FragColor = vec4(.01, .015, .03, a * vSh.x * uK);
}`;
export class GroundShade {
  constructor(g, cap = 700) {
    this.g = g; this.cap = cap; const geo = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2); this.sh = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aSh', this.sh);
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uK: { value: 1 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, cap); this.mesh.name = 'Ground shade'; this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = -1; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.scene.add(this.mesh); this.t = 0;
  }
  /** One shape: centre, half width across the light, half length along it, facing ax,az, rise of the ground along it. */
  _put(x, y, z, w, l, ax, az, rise, strength, soft, leafy, seed) {
    const n = this.n; if (n >= this.cap) return; const m = this.mesh.instanceMatrix.array, o = n * 16; m[o] = -az * w; m[o + 1] = 0; m[o + 2] = ax * w; m[o + 3] = 0; m[o + 4] = 0; m[o + 5] = 1; m[o + 6] = 0; m[o + 7] = 0; m[o + 8] = ax * l; m[o + 9] = rise * l; m[o + 10] = az * l; m[o + 11] = 0; m[o + 12] = x; m[o + 13] = y + 0.05; m[o + 14] = z; m[o + 15] = 1;
    const s = this.sh.array, k = n * 4; s[k] = strength; s[k + 1] = soft; s[k + 2] = leafy; s[k + 3] = seed; this.n++;
  }
  update(dt) {
    const g = this.g, on = g.gfx.level === 0 && !g.space?.active && !g.underwater?.active; this.mesh.visible = on; if (!on) return;
    const sun = g.sky.sunDir, up = Math.max(0, sun.y), flat = Math.hypot(sun.x, sun.z) || 1, ax = -sun.x / flat, az = -sun.z / flat, reach = Math.min(2.6, flat / Math.max(0.2, up)), day = Math.min(1, Math.max(0, up * 6)) * (1 - 0.65 * (g.weather?.cloud ?? 0)), amb = 0.3; // under cloud or at night only the soft dark under things is left
    this.mat.uniforms.uK.value = 1; this.n = 0; const f = g.fs, T = g.terrain, at = (x, z) => T.surfaceAt?.(x, z) ?? T.groundAt(x, z), cam = g.camera.position;
    // the hero, also from the air, so you can see where you will land
    { const fl = floorAt(f, g.env), y = Math.max(at(f.x, f.z), Number.isFinite(fl) ? fl : -1e9), hgt = Math.max(0, f.y - 1 - y); if (hgt < 60) { const k = 1 - hgt / 60, s = this.g.avatar?.root?.scale?.x ?? 1, d = Math.min(12, hgt * reach) * day; this._put(f.x + ax * d, y, f.z + az * d, (0.42 + hgt * 0.02) * s, (0.42 + (hgt < 2 ? reach * 0.85 * day : 0.3) + hgt * 0.02) * s, ax, az, 0, (0.3 + 0.25 * day) * k, 0.75, 0, 0); if (hgt < 2 && day > 0.05) this._put(f.x + ax * reach * 0.9 * s, y, f.z + az * reach * 0.9 * s, 0.24 * s, reach * 0.95 * s, ax, az, 0, 0.34 * day, 0.6, 0, 0); } }
    for (const c of g.traffic?.cars ?? []) { if (c.air || Math.hypot(c.x - cam.x, c.z - cam.z) > 160) continue; const L = 2.3 * (c.type === 'bus' || c.type === 'truck' ? 2 : 1), sx = c.hx || 0, sz = c.hz ?? -1; this._put(c.x + ax * 0.5 * reach * day, c.y ?? at(c.x, c.z), c.z + az * 0.5 * reach * day, 1.25, L + 0.35, sx, sz, 0, 0.4 + 0.16 * day, 0.45, 0, 0); }
    for (const p of g.traffic?.peds ?? []) { if (p.rag || Math.hypot(p.x - cam.x, p.z - cam.z) > 70) continue; const l = 0.3 + reach * 0.75 * day; this._put(p.x + ax * (l - 0.25), p.y ?? at(p.x, p.z), p.z + az * (l - 0.25), 0.26, l, ax, az, 0, 0.26 + 0.16 * day, 0.7, 0, 0); }
    for (const p of g.breakables?.plants ?? []) {
      if (p.broken || Math.hypot(p.x - cam.x, p.z - cam.z) > 130) continue; const h = p.h, w = h * (p.kind === 'pine' || p.kind === 'column' ? 0.26 : p.kind === 'palm' ? 0.34 : 0.42), c = p.kind === 'brush' ? 0.35 : 0.62, d = Math.min(h * 1.7, h * c * reach) * day, x = p.x + ax * d, z = p.z + az * d; // the crown's shade falls away from the sun
      if (day > 0.05) { const y = at(x, z), l = w * (1 + 0.35 * reach); this._put(x, y, z, w, l, ax, az, (at(x + ax * l * 0.8, z + az * l * 0.8) - y) / (l * 0.8), 0.46 * day, 0.5, 1, Math.abs(p.x * 0.37 + p.z * 0.21) % 1); if (p.kind !== 'brush' && d > w * 0.6) this._put(p.x + ax * d * 0.42, p.y, p.z + az * d * 0.42, h * 0.035, d * 0.5, ax, az, (y - p.y) / d, 0.34 * day, 0.6, 0, 0); }
      this._put(p.x, p.y, p.z, h * 0.12, h * 0.12, ax, az, 0, amb, 0.9, 0, 0);
    }
    this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.sh.needsUpdate = true;
  }
}
