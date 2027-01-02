// Waterfalls: a hanging curtain along the mapped brink of Niagara, Iguazu and Victoria Falls, and single falls laid down the real steepest slope at other famous places, with spray rising from the foot.
import * as THREE from 'three';
import { BRINKS } from './fall-lines.js';
/** Falls that are one stream: [name, lat, lon, width m, longest drop m]. */
export const SINGLES = [['Angel Falls', 5.9675, -62.5356, 26, 979], ['Yosemite Falls', 37.7566, -119.5969, 16, 739], ['Kaieteur Falls', 5.175, -59.4803, 105, 226], ['Gullfoss', 64.3271, -20.1199, 60, 32], ['Skogafoss', 63.5321, -19.5114, 25, 60], ['Dettifoss', 65.8146, -16.3846, 95, 45], ['Multnomah Falls', 45.5762, -122.1158, 8, 189], ['Sutherland Falls', -44.8, 167.73, 22, 580], ['Tugela Falls', -28.7522, 28.8942, 12, 900], ['Vettisfossen', 61.3811, 7.9389, 10, 275], ['Seven Sisters', 62.1073, 7.0936, 30, 250], ['Jog Falls', 14.2294, 74.8127, 60, 253], ['Snoqualmie Falls', 47.5417, -121.8377, 30, 82], ['Lower Yellowstone Falls', 44.7181, -110.4961, 24, 94], ['Shoshone Falls', 42.5952, -114.4012, 180, 65], ['Rhine Falls', 47.6779, 8.6156, 130, 23]];
/** The famous falls within reach of a place, by name, or null. */
export function fallsNear(lat, lon, reach = 1400) { let best = null, d = reach; const k = Math.cos((lat * Math.PI) / 180), see = (n, a, b) => { const q = Math.hypot(a - lat, (b - lon) * k) * 111320; if (q < d) { d = q; best = n; } }; for (const q of BRINKS) if (!q.dam) see(q.of, ...q.p[q.p.length >> 1]); for (const f of SINGLES) see(f[0], f[1], f[2]); return best; }
const NEAR = 7000, M = new THREE.Matrix4();

export class Waterfalls {
  constructor(g) {
    this.g = g; this.root = new THREE.Group(); this.root.name = 'Waterfalls'; g.scene.add(this.root); this.time = { value: 0 }; this.shown = new Map(); this.after = 0;
    const night = g.sky?.uniforms?.uNight ?? { value: 0 }, T = this.time;
    this.mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true }); this.mat.onBeforeCompile = (s) => { s.uniforms.uFall = T;
      s.vertexShader = 'attribute vec3 aFall; varying vec3 vFall;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFall = aFall;');
      s.fragmentShader = `uniform float uFall; varying vec3 vFall;
        float fh(vec2 p) { p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x * 7.31); }
        float fn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(fh(i), fh(i + vec2(1., 0.)), f.x), mix(fh(i + vec2(0., 1.)), fh(i + vec2(1., 1.)), f.x), f.y); }\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { float a_ = vFall.x, d_ = max(0., vFall.y), lip_ = step(vFall.y, 0.), t_ = sqrt(d_ * 2. / 9.8); // metres along the brink, metres fallen, and how long that took: the streaks speed up as water does
          float s1_ = fn(vec2(a_ * .55, t_ * 2.6 - uFall * 2.6)), s2_ = fn(vec2(a_ * 1.9 + 7., t_ * 4.2 - uFall * 4.2)), s3_ = fn(vec2(a_ * .07 + 3., .5)), s4_ = fn(vec2(a_ * .2, t_ * 1.3 - uFall * 1.3));
          float white_ = clamp(.35 + d_ * .035, 0., 1.), thick_ = smoothstep(.18, .5, s3_ * vFall.z + (1. - vFall.z) + .12);
          vec3 green_ = vec3(.16, .36, .34), foam_ = vec3(.86, .91, .94); float w_ = clamp(white_ * (.45 + .8 * s1_ * .6 + .5 * s2_ * .5), 0., 1.);
          diffuseColor.rgb = mix(mix(green_, foam_, w_), mix(vec3(.075, .15, .155), foam_, .55 * smoothstep(.5, 1., fn(vec2(a_ * .22, vFall.y * .09 - uFall * .5))) * smoothstep(-40., -6., vFall.y) + .25 * smoothstep(-9., -1., vFall.y)), lip_);
          diffuseColor.a = mix(thick_ * clamp(.72 + .5 * s1_ + .2 * s2_ - .25 * s4_ * white_, 0., 1.), smoothstep(-40., -18., vFall.y), lip_); if (diffuseColor.a < .05) discard; }`); };
    this.mist = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uFall: T, uNight: night, uPx: { value: 900 } },
      vertexShader: 'attribute vec4 aSeed; uniform float uFall, uPx; varying float vA;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main() { float k = fract(aSeed.x + uFall * aSeed.y), R = aSeed.z; vec3 p = position + vec3(sin(aSeed.x * 40. + uFall * .2) * R * .5 * k, k * R * 1.9, cos(aSeed.x * 31.) * R * .5 * k); vec4 mvPosition = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition; gl_PointSize = min(420., uPx * R * (.7 + k) / max(1., -mvPosition.z)); vA = sin(k * 3.1416) * aSeed.w * smoothstep(4., 40., -mvPosition.z);\n#include <logdepthbuf_vertex>\n}',
      fragmentShader: 'uniform float uNight; varying float vA;\n#include <common>\n#include <logdepthbuf_pars_fragment>\nvoid main() {\n#include <logdepthbuf_fragment>\n float r = length(gl_PointCoord - .5) * 2.; float a = vA * pow(max(0., 1. - r), 1.5); if (a < .004) discard; gl_FragColor = vec4(mix(vec3(.86, .90, .93), vec3(.05, .06, .08), uNight), a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  }
  reset() { for (const k of [...this.shown.keys()]) this._drop(k); this.after = 0; }
  _drop(k) { const q = this.shown.get(k); for (const m of q.parts) { this.root.remove(m); m.geometry.dispose(); } this.shown.delete(k); }
  /** The falls within sight; laid again a few times while finer ground arrives. */
  update(dt) {
    this.time.value = (this.time.value + dt) % 3600; if ((this.after -= dt) > 0) return; this.after = 0.7; const g = this.g, ll = g.state.hero; if (g.space?.active) return; if (g.renderer) this.mist.uniforms.uPx.value = g.renderer.domElement.height * 0.9;
    const visit = (k, lat, lon, build) => { const d = Math.abs(lat - ll.lat) > 0.12 || Math.abs(lon - ll.lon) > 0.25 ? Infinity : g.frame.toLocal(lat, lon), far = d === Infinity ? d : Math.hypot(d.x - g.fs.x, d.z - g.fs.z), have = this.shown.get(k);
      if (far > NEAR * 1.3) { if (have) this._drop(k); return; } if (far > NEAR) return; const y = g.terrain.groundAt(d.x, d.z); if (have && Math.abs(have.y - y) < 1.5 && have.frame === g.frame && (have.n >= 3 || (have.age += 0.7) < 5)) return; const n = have?.frame === g.frame ? have.n + 1 : 0; if (have) this._drop(k); const parts = build(d).filter(Boolean); for (const m of parts) this.root.add(m); this.shown.set(k, { y, n, age: 0, frame: g.frame, parts }); };
    BRINKS.forEach((q, i) => q.dam || visit('b' + i, q.la0, q.lo0, () => this._curtain(q))); for (const f of SINGLES) visit(f[0], f[1], f[2], (p) => this._stream(f, p));
  }
  _mesh(P, F, I) { if (!I.length) return null; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aFall', new THREE.Float32BufferAttribute(F, 3)); geo.setIndex(I); geo.computeVertexNormals(); geo.computeBoundingSphere(); const m = new THREE.Mesh(geo, this.mat); m.renderOrder = 2; return m; }
  _mist(spots) { if (!spots.length) return null; const P = [], S = []; for (const [x, y, z, R, a] of spots) { P.push(x, y, z); S.push(Math.random(), 0.05 + Math.random() * 0.06, R, a); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(S, 4)); geo.computeBoundingSphere(); geo.boundingSphere.radius += 120; const m = new THREE.Points(geo, this.mist); m.renderOrder = 4; return m; }
  _curtain(q) {
    const g = this.g, pts = []; for (const [la, lo] of q.p) { const p = g.frame.toLocal(la, lo), b = pts.at(-1); if (b) { const L = Math.hypot(p.x - b.x, p.z - b.z), n = Math.max(1, Math.round(L / 9)); for (let i = 1; i < n; i++) pts.push({ x: b.x + ((p.x - b.x) * i) / n, z: b.z + ((p.z - b.z) * i) / n }); } pts.push({ x: p.x, z: p.z }); }
    const P = [], F = [], I = [], spots = [], rows = 9, N = pts.length; let along = 0; const foot0 = q.top - q.drop;
    for (let i = 0; i < N; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L, p = pts[i]; if (i) along += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      const foot = Math.min(foot0 + 2, g.terrain.groundAt(p.x + nx * 22, p.z + nz * 22)) - 0.5, drop = q.top - foot, jag = Math.sin(along * 0.21) * 0.9 + Math.sin(along * 0.067) * 1.3;
      for (let r = 0; r < rows; r++) { const k = r < 2 ? 0 : (r - 1) / (rows - 2), out = r === 0 ? -42 : jag + 5.5 * Math.sqrt(k) + (r === 1 ? -0.5 : 0), y = r === 0 ? q.top + 0.1 : q.top + 0.35 - drop * k; P.push(p.x + nx * out, y, p.z + nz * out); F.push(along, r === 0 ? -40 : drop * k, q.of === 'Niagara Falls' ? 0.1 : 1); if (i && r) { const v = i * rows + r, u = v - rows; I.push(u - 1, v - 1, v, u - 1, v, u); } }
      if (i % 2 === 0) { const R = Math.min(46, 12 + drop * 0.38); spots.push([p.x + nx * 12, foot + 2, p.z + nz * 12, R, 0.2]); if (i % 4 === 0) spots.push([p.x + nx * 26, foot + drop * 0.35, p.z + nz * 26, R * 1.5, 0.1]); } }
    return [this._mesh(P, F, I), this._mist(spots)];
  }
  /** One stream down the steepest way the ground gives. */
  _stream([, , , wide, most], c) {
    const g = this.g, H = (x, z) => g.terrain.groundAt(x, z); let best = null; for (let r = 0; r <= 180; r += 30) for (let a = 0; a < (r ? 12 : 1); a++) { const x = c.x + Math.cos(a * 0.5236) * r, z = c.z + Math.sin(a * 0.5236) * r, y = H(x, z); for (let b = 0; b < 16; b++) { const dx = Math.cos(b * 0.3927), dz = Math.sin(b * 0.3927), reach = Math.min(160, 30 + most * 0.6), fall = y - H(x + dx * reach, z + dz * reach) - r * 0.06; if (!best || fall > best.fall) best = { fall, x, z, dx, dz }; } }
    if (!best || best.fall < 8) return []; const B = best, line = []; let y0 = H(B.x, B.z), last = 1e9, flat = 0; for (let s = -24; s < 900; s += 6) { const x = B.x + B.dx * s, z = B.z + B.dz * s, y = H(x, z); line.push([s, x, Math.min(last, y), z]); if (last - y < 1.6 && s > 20) { if (++flat > 5) { line.length -= 5; break; } } else flat = 0; last = Math.min(last, y); if (y0 - y > most * 1.15) break; }
    const P = [], F = [], I = [], cols = 7, top = line[0][2], spots = []; line.forEach(([s, x, y, z], r) => { const spread = wide * (0.5 + 0.12 * Math.min(1, (top - y) / 200)) * (1 + 0.14 * Math.sin(r * 0.9)); for (let j = 0; j < cols; j++) { const e = (j / (cols - 1)) * 2 - 1, px = x - B.dz * e * spread + B.dx * 2, pz = z + B.dx * e * spread + B.dz * 2; P.push(px, Math.max(y, H(px, pz)) + 1.6 - Math.abs(e) * 1.2, pz); F.push((e + 1) * spread, s < 0 ? -1 : Math.max(0.1, top - y), 0.4); if (r && j) { const v = r * cols + j, u = v - cols; I.push(u - 1, v, v - 1, u - 1, u, v); } } });
    const f = line.at(-1), drop = top - f[2]; for (let i = 0; i < 16; i++) spots.push([f[1] + (Math.random() - 0.5) * wide, f[2] + 1, f[3] + (Math.random() - 0.5) * wide, Math.min(40, 8 + drop * 0.12), 0.2]); return [this._mesh(P, F, I), this._mist(spots)];
  }
}
