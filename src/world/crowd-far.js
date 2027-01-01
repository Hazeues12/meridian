// The rest of the crowd. People further down the street are simple figures that walk their stretch of real pavement entirely on the
// graphics card, so a packed avenue costs one draw call. Near you they give way to the full people of sim/traffic.js.
import * as THREE from 'three';
import { until as till } from '../core/allowance.js';
import { buildFarPerson } from './people.js';
import { walkShare } from '../data/trafficcounts.js';
const HALF = { 1: 7, 2: 5.5, 3: 4.5, 4: 3.6, 5: 3, 7: 1.8 };
const SKIN = [0xf0c8a4, 0xd9a57c, 0xb57b52, 0x8a5636, 0x5d3a26], CLOTH = [0x1d2230, 0x17181b, 0x2b3a55, 0x4a4d52, 0x8b8f96, 0xb9b2a2, 0x5a4a3c, 0x3d4a3a, 0xd6d2c8, 0x2a2c30, 0x6d3a3a, 0x3f5470, 0x7d6a52, 0x24262b, 0x9c5a4a];
const rnd = (n) => { const s = Math.sin(n * 91.3458) * 47453.5453; return s - Math.floor(s); };
/** Walkers per metre as the eye should see them: a busy street keeps its crowd, a suburban path gets a stroller or two. */
export const quiet = (w) => { const t = Math.max(0, Math.min(1, (w - 0.1) / 0.28)); return w * (t * t * (3 - 2 * t)) ** 1.4 + Math.min(w, 0.006); };
export class FarCrowd {
  constructor(scene, { low = false, light = false } = {}) {
    this.cap = light ? 700 : low ? 1300 : 5200; this.R = low ? 300 : 470; const g = new THREE.InstancedBufferGeometry(), f = buildFarPerson(); g.index = f.index; for (const k in f.attributes) g.setAttribute(k, f.attributes[k]);
    const A = (n, name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * n), n); g.setAttribute(name, a); return a; };
    this.a = A(4, 'aFrom'); this.b = A(4, 'aTo'); this.c1 = A(3, 'aShirt'); this.c2 = A(3, 'aLegs'); this.c3 = A(3, 'aSkin'); g.instanceCount = 0; this.geo = g; this.u = { uT: { value: 0 }, uHero: { value: new THREE.Vector3() } };
    const m = new THREE.MeshLambertMaterial(); m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = `uniform float uT; uniform vec3 uHero; attribute vec2 aPart; attribute vec4 aFrom, aTo; attribute vec3 aShirt, aLegs, aSkin; varying vec3 vTone;\n` + s.vertexShader.replace('#include <beginnormal_vertex>', `
        vec3 way = aTo.xyz - aFrom.xyz; float len = max(length(way), .1), trip = fract(aTo.w + uT * aFrom.w / len); vec2 fwd = way.xz / max(length(way.xz), .001);
        vec3 objectNormal = vec3(normal.x * -fwd.y + normal.z * fwd.x, normal.y, normal.x * fwd.x + normal.z * fwd.y);`).replace('#include <begin_vertex>', `
        vec3 at = aFrom.xyz + way * trip; float near = distance(at.xz, uHero.xz), keep = step(.01, aFrom.w) * smoothstep(19., 25., near) * smoothstep(0., .03, trip) * (1. - smoothstep(.97, 1., trip)); // the full people take over close by
        vec3 q = position; float beat = uT * aFrom.w * 4.4 + aTo.w * 40., sw = sin(beat) * .5; float joint = aPart.x > 2.5 ? 1.4 : .84; if (aPart.x > .5) { float an = (aPart.x == 1. || aPart.x == 4.) ? sw : -sw; q.z += (joint - q.y) * an * (q.y < joint ? 1. : 0.); }
        q *= keep * (.9 + .2 * fract(aTo.w * 7.3)); vec3 transformed = at + vec3(q.x * -fwd.y + q.z * fwd.x, q.y + abs(cos(beat)) * .03, q.x * fwd.x + q.z * fwd.y);
        vTone = aPart.y < .5 ? aShirt : aPart.y < 1.5 ? aLegs : aPart.y < 2.5 ? aSkin : mix(vec3(.02, .014, .01), aSkin * .35, step(.7, fract(aTo.w * 31.7)));`);
      s.fragmentShader = 'varying vec3 vTone;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vTone;');
    };
    this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'Far crowd'; this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh); this.col = new THREE.Color(); this.job = null; this.count = 0;
  }
  setBudget(n){this.baseCap??=this.cap;const cap=Math.min(this.baseCap,n);if(cap===this.cap)return;this.cap=cap;this.job=null;this.at=null;this.geo.instanceCount=this.count=Math.min(this.count,cap);}
  reset() { this.at = null; this.job = null; this.geo.instanceCount = 0; this.count = 0; }
  _begin(T, hero) {
    const { rv } = T, list = []; let total = 0, real = 0, G = 128, R = this.R;
    for (let gx = Math.floor((hero.x - R) / G); gx <= Math.floor((hero.x + R) / G); gx++) for (let gz = Math.floor((hero.z - R) / G); gz <= Math.floor((hero.z + R) / G); gz++) for (const v of T.pedGrid.get(gx * 65537 + gz) || []) {
      const L = Math.hypot(rv[2 * v + 2] - rv[2 * v], rv[2 * v + 3] - rv[2 * v + 1]), w = T.shut?.has(v) ? 0 : quiet(T.walk?.[v] ?? 0) * L; if (!(w > 0) || L < 3) continue; const d = Math.hypot((rv[2 * v] + rv[2 * v + 2]) / 2 - hero.x, (rv[2 * v + 1] + rv[2 * v + 3]) / 2 - hero.z); if (d > R) continue; real += w; list.push([(total += w * (d < 130 ? 2.6 : d < 250 ? 1.1 : 0.4)), v]); // most of them where you can see them
    }
    const want = Math.min(this.cap, Math.round(real * walkShare(T.hour) * 1.35)); this.estimate = Math.round(real * walkShare(T.hour));
    this.job = { T, list, total, want: list.length ? want : 0, k: 0, x: hero.x, z: hero.z }; this.at = { x: hero.x, z: hero.z, T, hour: T.hour, walk: T.walk, shut: T.shut };
  }
  _fill(J, ground, n) {
    const { T, list, total } = J, { rv } = T;
    for (const end = Math.min(J.want, J.k + n); J.k < end; J.k++) {
      const k = J.k, x = rnd(k + 0.5) * total; let lo = 0, hi = list.length - 1; while (lo < hi) { const m = (lo + hi) >>> 1; if (list[m][0] > x) hi = m; else lo = m + 1; }
      const v = list[lo][1], p = T.segPoly[v], ax = rv[2 * v], az = rv[2 * v + 1], dx = rv[2 * v + 2] - ax, dz = rv[2 * v + 3] - az, L = Math.hypot(dx, dz), side = rnd(k * 3.1) < 0.5 ? -1 : 1, half = T.foot[p] === 2 ? -0.5 + rnd(k * 1.7) * 1.8 : (HALF[T.cls[p]] ?? 1.5) + (T.bay?.get(v) ?? 0) + 0.8 + rnd(k * 1.7) * 2.1, ox = (-dz / L) * half * side, oz = (dx / L) * half * side;
      const seg = Math.min(L, 46), s0 = rnd(k * 5.3) * (L - seg), back = rnd(k * 7.7) < 0.5, P = (s) => { const px = ax + (dx / L) * s + ox, pz = az + (dz / L) * s + oz, i = T.flags?.[p] === 1 && T.roadY; return [px, i ? T.roadY[v] + (T.roadY[v + 1] - T.roadY[v]) * (s / L) + 0.05 : ground(px, pz) + 0.04, pz]; }; let A = P(s0), B = P(s0 + seg); if (back) [A, B] = [B, A];
      if (J.clear && !J.clear((A[0] + B[0]) / 2, (A[1] + B[1]) / 2 + 0.8, (A[2] + B[2]) / 2)) B = A; // that pavement runs through a wall: stand still, unseen
      this.a.setXYZW(k, ...A, B === A ? 0 : 0.95 + rnd(k * 11.1) * 0.7); this.b.setXYZW(k, ...B, rnd(k * 13.7)); const c = this.col;
      c.setHex(CLOTH[Math.floor(rnd(k * 17.1) * CLOTH.length)]); this.c1.setXYZ(k, c.r, c.g, c.b); c.setHex(CLOTH[Math.floor(rnd(k * 19.3) * 5)]); this.c2.setXYZ(k, c.r, c.g, c.b); c.setHex(SKIN[Math.floor(rnd(k * 23.9) * SKIN.length)]); this.c3.setXYZ(k, c.r, c.g, c.b);
    }
    if (J.k < J.want) return; for (const a of [this.a, this.b, this.c1, this.c2, this.c3]) a.needsUpdate = true; this.geo.instanceCount = this.count = J.want; this.job = null;
  }
  update(dt, T, hero, { ground, clear, above, hidden }) {
    this.u.uT.value += dt; this.u.uHero.value.set(hero.x, 0, hero.z); this.mesh.visible = !hidden && above < 520; if (!this.mesh.visible || !T) return;
    if (!this.job && this.count && (this.look = (this.look ?? 0) - dt) < 0) { this.look = 1.2; const F = this.a.array; let off = 0; for (let k = 0; k < 9; k++) { const i = 4 * Math.floor(rnd(k + this.u.uT.value) * this.count); if (F[i + 3] && Math.abs(F[i + 1] - ground(F[i], F[i + 2])) > 0.8) off++; } if (off > 2) this.at = null; } // sharper ground has loaded under them: set them down on it
    const a = this.at; if (!this.job && T.walk && (!a || a.T !== T || a.walk !== T.walk || a.shut !== T.shut || Math.hypot(hero.x - a.x, hero.z - a.z) > Math.max(85, this.R * 0.45) || Math.abs(a.hour - T.hour) > 0.4)) { this._begin(T, hero); this.job.clear = clear; }
    if (this.job) { const end = till(1.2), T0 = this.job; do this._fill(this.job, ground, 40); while (this.job === T0 && performance.now() < end); }
  }
}
