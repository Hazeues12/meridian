// Street lamps that really light things. Every lamp near the camera is drawn into one small map seen from above (512 m across); every lit material in the
// game reads it, so the road, the pavement, walls, cars and people near a lamp are lit by it, walls most on the side that faces it. On wet ground the
// same map gives each lamp its reflection. One texture instead of hundreds of lights. Real lamp positions where they are mapped, else evenly along the streets.
import * as THREE from 'three';
import { LOW_POWER, LIGHT } from '../core/device.js';
import { roadHalfWidth } from '../data/world-traffic.js';
export const BEAMS = LIGHT ? 2 : LOW_POWER ? 3 : 8; // cars near you whose headlights light the road
export const MAP_N = 256, MAP_M = 448, HGT = 64, POLE = 5.7;
class SharedTexture extends THREE.DataTexture { clone() { return this; } } // materials copy their uniforms: they must all keep this one
const tex = new SharedTexture(new Uint8Array(MAP_N * MAP_N * 4), MAP_N, MAP_N, THREE.RGBAFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
export const LAMP = { map: { value: tex }, rect: { value: { x: 0, y: 0, z: 1 / MAP_M, w: 0 } }, k: { value: { x: 0, y: 0 } }, beam: { value: Array.from({ length: BEAMS }, () => new THREE.Vector4()) }, beamY: { value: new Float32Array(BEAMS).fill(-1e6) } }; // rect: corner x z, 1/size, height of zero; k: strength, wetness
for (const id of ['lambert', 'phong', 'standard', 'physical', 'toon']) { const u = THREE.ShaderLib[id].uniforms; u.uLampMap = LAMP.map; u.uLampRect = LAMP.rect; u.uLampK = LAMP.k; u.uBeam = LAMP.beam; u.uBeamY = LAMP.beamY; }
const DECL = `
#ifndef LAMP_LIGHT
#define LAMP_LIGHT
uniform sampler2D uLampMap; uniform vec4 uLampRect; uniform vec2 uLampK;
uniform vec4 uBeam[${BEAMS}]; uniform float uBeamY[${BEAMS}];
vec3 beamLight(vec3 vp, vec3 vn) { // headlights: a pool that widens ahead of each car, and falls on whatever faces it
  if (uLampK.x < .01) return vec3(0.);
  vec3 wp = cameraPosition - (vec4(vp, 0.) * viewMatrix).xyz, n = inverseTransformDirection(vn, viewMatrix); float s = 0.;
  for (int i = 0; i < ${BEAMS}; i++) { float dy = wp.y - uBeamY[i]; if (dy > 4. || dy < -4.) continue; vec2 d = wp.xz - uBeam[i].xy; float a = dot(d, uBeam[i].zw); if (a < .1 || a > 46.) continue; float l = d.y * uBeam[i].z - d.x * uBeam[i].w, w = .85 + a * .16, two = abs(l) - .5 * (1. - smoothstep(3., 12., a));
    s += exp(-two * two / (w * w * .55)) * smoothstep(.1, 3.5, a) * (1. - smoothstep(12., 46., a)) * (n.y > .6 ? .62 : max(0., -dot(n.xz, uBeam[i].zw)) * .85) * (1. - smoothstep(.9, 3.2, dy)); }
  return vec3(1., .92, .76) * min(s, 1.6) * uLampK.x;
}
vec3 lampLight(vec3 vp, vec3 vn) {
  if (uLampK.x < .01) return vec3(0.);
  vec3 wp = cameraPosition - (vec4(vp, 0.) * viewMatrix).xyz, n = inverseTransformDirection(vn, viewMatrix); vec2 uv = (wp.xz - uLampRect.xy) * uLampRect.z, e = min(uv, 1. - uv); float m = min(e.x, e.y); if (m <= 0.) return vec3(0.);
  vec4 t = texture2D(uLampMap, uv); float h = wp.y - uLampRect.w - (t.a - .5) * ${HGT}.; if (h < -3.) return vec3(0.); vec3 c = t.rgb * 2.; float k = 1.;
  if (abs(n.y) < .7) { const vec3 L = vec3(.34, .5, .16); vec2 g = vec2(dot(texture2D(uLampMap, uv + vec2(.0065, 0.)).rgb - texture2D(uLampMap, uv - vec2(.0065, 0.)).rgb, L), dot(texture2D(uLampMap, uv + vec2(0., .0065)).rgb - texture2D(uLampMap, uv - vec2(0., .0065)).rgb, L)); k = .4 + .75 * max(0., dot(n.xz, g) / (length(g) + .004)); } else if (n.y < 0.) k = .25;
  c *= k * (1. - smoothstep(4.2, 15., h)) * smoothstep(0., .06, m);
  return c * uLampK.x;
}
vec3 lampGloss(vec3 vp, vec3 vn) { // the lamp heads mirrored in standing water
  if (uLampK.x < .01 || uLampK.y < .03) return vec3(0.); vec3 n = inverseTransformDirection(vn, viewMatrix); if (n.y < .85) return vec3(0.); vec3 v = -(vec4(vp, 0.) * viewMatrix).xyz; vec3 wp = cameraPosition + v; float hor = max(.01, length(v.xz)), dn = max(.02, -v.y), far = ${POLE} * hor / dn; if (far > 90.) return vec3(0.);
  vec3 s = vec3(0.); for (int i = 0; i < 3; i++) { vec2 uv = (wp.xz + v.xz / hor * far * (.8 + .2 * float(i)) - uLampRect.xy) * uLampRect.z; vec3 q = texture2D(uLampMap, uv).rgb; s += q * q * q * 9.; }
  float puddle = .45 + .55 * smoothstep(.35, .75, .5 + .25 * sin(wp.x * .9 + sin(wp.z * .7) * 1.6) + .25 * sin(wp.z * 1.1 + wp.x * .3)); return s * puddle * uLampK.x * uLampK.y * (.12 + .5 * pow(1. - dn / length(v), 3.));
}
#endif
`;
THREE.ShaderChunk.lights_pars_begin = THREE.ShaderChunk.lights_pars_begin + DECL;
THREE.ShaderChunk.lights_fragment_end += '\n reflectedLight.directDiffuse += diffuseColor.rgb * (lampLight(vViewPosition, normal) + beamLight(vViewPosition, normal)); totalEmissiveRadiance += lampGloss(vViewPosition, normal);\n';

/** Adds one lamp's pool of light to the map. out: Float32Array RGB + height. Pure, for tests. */
export function splat(out, N, u, v, r, col, y) { const x0 = Math.max(0, Math.floor(u - r)), x1 = Math.min(N - 1, Math.ceil(u + r)), y0 = Math.max(0, Math.floor(v - r)), y1 = Math.min(N - 1, Math.ceil(v + r)); for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const d = Math.hypot(i + 0.5 - u, j + 0.5 - v) / r; if (d >= 1) continue; const f = (1 - d * d) ** 2 / (1 + d * d * 9), o = (j * N + i) * 4; out[o] += col[0] * f; out[o + 1] += col[1] * f; out[o + 2] += col[2] * f; if (d < 0.6 || out[o + 3] === 0) out[o + 3] = y; } }
const WARM = [0.66, 0.43, 0.2], WHITE = [0.52, 0.55, 0.56], GAP = { 1: 44, 2: 34, 3: 31, 4: 31, 5: 35 };

// Inference only: do not put a pole inside the drawn surface of any nearby
// ground-level carriageway (including another street at a junction). Real mapped
// positions are not moved. Reuse the existing traffic grid, so the work is bounded
// to nearby segments rather than sweeping the whole city.
const widthOf = (T,p) => roadHalfWidth(T.cls[p],T.lanes?.[p],T.form?.[p],!!T.dir?.[p]);
export function inferredLampClear(T,x,z,r=.35) {
  const gx=Math.floor(x/128),gz=Math.floor(z/128);
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const v of T.grid.get((gx+i)*65537+gz+j)??[]){
    const p=T.segPoly[v];
    if(T.flags?.[p]||T.layer?.[p])continue;
    const k=2*v,ax=T.rv[k],az=T.rv[k+1],dx=T.rv[k+2]-ax,dz=T.rv[k+3]-az,L=dx*dx+dz*dz;
    if(L<.01)continue;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/L));
    const d2=(x-ax-t*dx)**2+(z-az-t*dz)**2,half=widthOf(T,p)+r;
    if(d2<half*half)return false;
  }
  return true;
}

export class LampLight {
  constructor(g) { this.g = g; this.t = 0; this.buf = new Float32Array(MAP_N * MAP_N * 4); this.at = null; this.list = []; this.cum = null; }
  reset() { this.at = null; this.list = []; this.for = null; }
  /** Lamps along the streets near a point, both sides in turn: [x, z, y, class]. Stable: measured from the start of each mapped street. */
  _streets(x, z, R) {
    const T = this.g.traffic, B = this.g.buildings, out = []; if (!T?.grid) return out; if (this.cumFor !== T) { this.cumFor = T; const c = this.cum = new Float32Array(T.rv.length / 2); for (let p = 0; p < T.cls.length; p++) for (let v = T.vs[p] + 1; v < T.vs[p + 1]; v++) c[v] = c[v - 1] + Math.hypot(T.rv[2 * v] - T.rv[2 * v - 2], T.rv[2 * v + 1] - T.rv[2 * v - 1]); }
    const c = this.cum, seen = new Set(), G = 128, spots = new Map(); for (let gx = Math.floor((x - R) / G); gx <= Math.floor((x + R) / G); gx++) for (let gz = Math.floor((z - R) / G); gz <= Math.floor((z + R) / G); gz++) for (const v of T.grid.get(gx * 65537 + gz) ?? []) { if (seen.has(v)) continue; seen.add(v); const p = T.segPoly[v], k = T.cls[p]; if (k < 1 || k > 5 || T.flags?.[p] || T.layer?.[p] || T.form?.[p]===3) continue; const step = GAP[k], a = c[v], b = c[v + 1], end = c[T.vs[p + 1] - 1], hw = widthOf(T,p) + 0.8, ax = T.rv[2 * v], az = T.rv[2 * v + 1], L = b - a || 1, ux = (T.rv[2 * v + 2] - ax) / L, uz = (T.rv[2 * v + 3] - az) / L;
      for (let n = Math.ceil((a - 7) / step); n * step + 7 < b; n++) { const s = n * step + 7; if (s < a || (end > 34 && s > end - 7)) continue; for (const e of k <= 2 ? [1, -1] : [n % 2 ? 1 : -1]) { const X = ax + ux * (s - a) - uz * hw * e, Z = az + uz * (s - a) + ux * hw * e; if (Math.hypot(X - x, Z - z) > R || !inferredLampClear(T,X,Z) || this.g.env?.waterColumn?.(X,Z)) continue; const key = Math.round(X / 9) + ',' + Math.round(Z / 9); if (spots.has(key)) continue; spots.set(key, 1); const y = this.g.terrain.surfaceAt(X, Z); if (B.containsAt(X, y + 1, Z) >= 0) continue; out.push([X, Z, y, k]); } } } return out;
  }
  /** What the street furniture should stand on: the same lamps that light the map. */
  near(x, z, r) { return this.list.filter((l) => Math.hypot(l[0] - x, l[1] - z) < r); }
  /** The nearest cars' headlights, yours first. */
  _beams(cam) {
    const g = this.g, B = LAMP.beam.value, Y = LAMP.beamY.value, own = g.driving, list = []; let n = 0; const add = (x, y, z, hx, hz, L) => { if (n >= BEAMS) return; B[n].set(x + hx * L, z + hz * L, hx, hz); Y[n++] = y; };
    if (own) { const [hx, hz] = own.veh.heading; add(own.veh.x, own.veh.y, own.veh.z, hx, hz, (own.agent.car?.model?.L ?? 4.6) / 2); }
    for (const a of g.traffic?.cars ?? []) { if (a.yard || a.dead || a.detached || a.hidden || a.gone || a === own?.agent) continue; const dx = a.x + a.hx * 12 - cam.x, dz = a.z + a.hz * 12 - cam.z, d = dx * dx + dz * dz; if (d < 8100) list.push([d, a]); } list.sort((p, q) => p[0] - q[0]);
    for (const [, a] of list.slice(0, BEAMS)) add(a.x, a.y - 0.75, a.z, a.hx, a.hz, (a.car?.model?.L ?? 4.6) / 2); for (; n < BEAMS; n++) Y[n] = -1e6;
  }
  update(dt, night, wet) {
    const g = this.g, c = g.camera.position, k = THREE.MathUtils.smoothstep(night, 0.3, 0.8), low = c.y - g.terrain.groundAt(c.x, c.z) < 420 && !g.space?.active && !g.underwater?.active; LAMP.k.value.x = low ? k * 1.15 : 0; LAMP.k.value.y = Math.min(1, wet); if (low && k > 0) this._beams(c); if ((this.t -= dt) > 0) return; this.t = 0.5; if (!low) return;
    if (this.at && this.for === g.traffic && Math.hypot(c.x - this.at[0], c.z - this.at[1]) < 36 && this.fall === (g.traffic.shut?.size ?? 0) && performance.now() - this.at[2] < 9000) return; this.at = [c.x, c.z, performance.now()]; this.for = g.traffic; this.fall = g.traffic.shut?.size ?? 0;
    const R = MAP_M / 2 - 6, real = g.town?.street?.near('lamps', c.x, c.z, R) ?? [];
    // Even one surveyed lamp is preferable to an inferred one. Reject impossible
    // terrain/building positions, but do not relocate valid mapped poles.
    this.list = [];
    for(const [x,z] of real){const y=g.terrain.surfaceAt(x,z);if(!Number.isFinite(y)||g.env?.waterColumn?.(x,z)||g.buildings.containsAt(x,y+1,z)>=0||this.list.some(q=>Math.hypot(q[0]-x,q[1]-z)<1.6))continue;this.list.push([x,z,y,4]);}
    const mapped=this.list.slice(),inferred=this._streets(c.x,c.z,R);
    for(const l of inferred)if(!mapped.some(q=>Math.hypot(q[0]-l[0],q[1]-l[1])<17))this.list.push(l); // mapped lamps, estimates only in gaps
    if (k <= 0) return; const px = MAP_M / MAP_N, x0 = Math.round((c.x - MAP_M / 2) / px) * px, z0 = Math.round((c.z - MAP_M / 2) / px) * px, y0 = g.terrain.groundAt(c.x, c.z), B = this.buf.fill(0);
    for (const [x, z, y, cls] of this.list) splat(B, MAP_N, (x - x0) / px, (z - z0) / px, (cls <= 2 ? 23 : 18) / px, Math.abs(Math.sin(x * 0.7 + z * 1.3)) > 0.35 ? WARM : WHITE, y - y0);
    for (const s of g.town?.fronts?.(c.x, c.z, 150) ?? []) splat(B, MAP_N, (s[0] - x0) / px, (s[1] - z0) / px, 8 / px, [0.42, 0.37, 0.28], g.terrain.surfaceAt(s[0], s[1]) - y0); // lit shop windows spill onto the pavement
    const D = tex.image.data; for (let i = 0; i < B.length; i += 4) { D[i] = Math.min(255, B[i] * 127); D[i + 1] = Math.min(255, B[i + 1] * 127); D[i + 2] = Math.min(255, B[i + 2] * 127); D[i + 3] = Math.max(0, Math.min(255, (B[i + 3] / HGT + 0.5) * 255)); } tex.needsUpdate = true; Object.assign(LAMP.rect.value, { x: x0, y: z0, w: y0 });
  }
}
