// Trees beyond the ones you can touch. Woods stand where satellites see tree cover (ESA WorldCover through Overture Maps), with odd trees in
// scrub, farmland and gardens. Each spot is fixed, so the same tree is there when you come back. Every tree is one small shape, drawn in
// batches; further out one shape stands for a clump. Near trees (world/breakables.js) take over within about 150 m.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applySeason } from './season.js'; import { CURV } from './terrain.js';
/** How likely a tree spot is taken, by land cover class (see data/suburb-tile.js). */
export const COVER_TREES = { 1: 0.92, 8: 0.9, 2: 0.17, 3: 0.05, 4: 0.012, 5: 0.14, 6: 0.14, 7: 0.006 };
const hash = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
function tint(g, hex, dark = 1) { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const c = new THREE.Color(hex), p = g.attributes.position, a = new Float32Array(p.count * 3); g.computeBoundingBox(); const b = g.boundingBox; for (let i = 0; i < p.count; i++) { const t = dark + (1 - dark) * (p.getY(i) - b.min.y) / (b.max.y - b.min.y || 1); a.set([c.r * t, c.g * t, c.b * t], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
const SHAPES = () => [
  mergeGeometries([tint(new THREE.CylinderGeometry(0.03, 0.045, 0.4, 4, 1, true).translate(0, 0.2, 0), 0x6a5440), tint(new THREE.IcosahedronGeometry(0.36, 0).scale(1.05, 0.95, 1).translate(0, 0.62, 0), 0xffffff, 0.55), tint(new THREE.IcosahedronGeometry(0.22, 0).translate(0.2, 0.5, 0.1), 0xf0f0f0, 0.6)]),
  mergeGeometries([tint(new THREE.CylinderGeometry(0.02, 0.035, 0.22, 4, 1, true).translate(0, 0.11, 0), 0x5b4636), tint(new THREE.ConeGeometry(0.27, 0.6, 6, 1, true).translate(0, 0.42, 0), 0xffffff, 0.5), tint(new THREE.ConeGeometry(0.17, 0.45, 6, 1, true).translate(0, 0.775, 0), 0xffffff, 0.6)]),
  mergeGeometries([tint(new THREE.CylinderGeometry(0.018, 0.03, 0.85, 4, 1, true).translate(0, 0.42, 0), 0x8a7560), ...[0, 1, 2, 3, 4, 5].map((k) => tint(new THREE.PlaneGeometry(0.42, 0.11).rotateX(-Math.PI / 2).translate(0.2, 0, 0).rotateZ(-0.35).rotateY(k * 1.047).translate(0, 0.86, 0), 0xffffff, 0.8))]),
];
const GREEN = [[0x4f7a34, 0x5d8a3c, 0x466f33, 0x6d8f45], [0x2f5a3a, 0x3a6640, 0x2a4f38, 0x476f48], [0x6a9440, 0x7aa24a, 0x5d8a3a, 0x86a850]];

export class Forest {
  constructor(g, { low = false, light = false } = {}) {
    this.g = g; this.cap = light ? 1200 : low ? 4200 : 17000; this.root = new THREE.Group(); this.root.name = 'Forest'; g.scene.add(this.root); this.job = null; this.stats = { trees: 0 }; this.roads = new WeakMap();
    // [from, to, spacing, size]: single trees, then clumps
    this.rings = low ? [[105, 420, 15, 1], [420, 1100, 36, 2.2]] : [[145, 620, 13, 1], [620, 1500, 27, 1.9], [1500, 3600, 58, 3.6]];
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true }); m.onBeforeCompile = (s) => { applySeason(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n { vec4 w_ = modelMatrix * instanceMatrix * vec4(transformed, 1.); vec2 d_ = w_.xz - cameraPosition.xz; transformed.y -= dot(d_, d_) * ${CURV.toExponential(4)} / max(length(instanceMatrix[1].xyz), .001); }`); }; m.customProgramCacheKey = () => 'forest';
    this.mesh = SHAPES().map((geo, k) => { const n = k === 2 ? Math.ceil(this.cap / 2) : this.cap, i = new THREE.InstancedMesh(geo, m, n); i.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); i.count = 0; i.frustumCulled = false; i.name = 'forest ' + k; this.root.add(i); return i; }); this.o = new THREE.Object3D(); this.c = new THREE.Color(); this.d = new THREE.Color();
  }
  reset() { this.job = null; this.at = null; for (const m of this.mesh) m.count = 0; }
  /** Squares of 10 m that a road runs through. */
  _mask(rec) {
    let s = this.roads.get(rec.tile); if (s) return s; s = new Set(); const a = rec.tile.arrays; for (let p = 0; p < a.r_class.length; p++) { const c = a.r_class[p]; if (c > 7 && c !== 9) continue; for (let v = a.r_vstart[p]; v + 1 < a.r_vstart[p + 1]; v++) { const x = a.r_v[2 * v], z = a.r_v[2 * v + 1], dx = a.r_v[2 * v + 2] - x, dz = a.r_v[2 * v + 3] - z, n = Math.ceil(Math.hypot(dx, dz) / 7); for (let i = 0; i <= n; i++) s.add(Math.floor((x + dx * i / n) / 10) * 100003 + Math.floor((z + dz * i / n) / 10)); } } this.roads.set(rec.tile, s); return s;
  }
  update(dt, cam, speed) {
    const g = this.g, cover = g.suburbs?.cover, above = cam.y - g.terrain.groundAt(cam.x, cam.z), on = !g.space?.active && !g.underwater?.active && !g.interior?.active && above < 2600 && cover?.frame; this.root.visible = !!on; if (!on) return;
    const a = this.at; if (!this.job && speed < 1500 && (!a || Math.hypot(cam.x - a.x, cam.z - a.z) > 70 + speed * 0.25 || a.v !== cover.version)) this.job = { x: cam.x, z: cam.z, v: cover.version, ring: 0, j: null, n: [0, 0, 0], out: this.mesh.map(() => []), lat: g.state.hero.lat, winter: Math.abs(g.state.hero.lat) < 27 ? 0 : g.clock.winter(g.state.hero.lat) };
    if (this.job) this._work(performance.now() + (speed > 200 ? 2.4 : 1.4));
  }
  _work(until) {
    const J = this.job, g = this.g, cover = g.suburbs.cover, T = g.terrain, B = g.buildings, lat = Math.abs(J.lat), treeline = lat < 20 ? 3900 : Math.max(150, 4300 - (lat - 20) * 78);
    for (; J.ring < this.rings.length; J.ring++) {
      const [r0, r1, S, size] = this.rings[J.ring], i0 = Math.round(J.x / S), j0 = Math.round(J.z / S), n = Math.ceil(r1 / S); J.j ??= -n;
      for (; J.j <= n; J.j++) {
        if (performance.now() > until) return; const recs = r0 < 1600 ? g.stream.near(J.x, (j0 + J.j) * S, r1 + 50) : [];
        for (let i = -n; i <= n; i++) {
          const gi = i0 + i, gj = j0 + J.j, x = (gi + (hash(gi, gj, 1) - 0.5) * 0.86) * S, z = (gj + (hash(gi, gj, 2) - 0.5) * 0.86) * S, d = Math.hypot(x - J.x, z - J.z); if (d < r0 || d >= r1) continue; const c = cover.at(x, z), want = COVER_TREES[c]; if (!want) continue; const h = hash(gi, gj, 3); if (h > want * (size > 1 && want < 0.5 ? 0.75 : 1)) continue;
          if (d < 1650) { const rec = recs.find((r) => x >= r.b.x0 && x < r.b.x1 && z >= r.b.z0 && z < r.b.z1); if (rec) { const m = this._mask(rec), X = Math.floor(x / 10), Z = Math.floor(z / 10); if (m.has(X * 100003 + Z) || (size > 1 && (m.has((X + 1) * 100003 + Z) || m.has(X * 100003 + Z + 1) || m.has((X - 1) * 100003 + Z) || m.has(X * 100003 + Z - 1)))) continue; } }
          const y = T.groundAt(x, z); if (y < 0.4 || y > treeline) continue; if (d < 1650) { const q = g.frame.toLL(x, z); if (g.hf.mapWater?.(q.lat, q.lon) > 0) continue; } if (d < 1200 && B.containsAt(x, y + 1, z) >= 0) continue;
          const v = hash(gi, gj, 4), k = lat > 53 || y > treeline * 0.62 ? (v < 0.8 ? 1 : 0) : lat < 27 ? (c === 5 || c === 7 ? (v < 0.6 ? 2 : 0) : v < 0.12 ? 2 : 0) : v < 0.18 ? 1 : 0, H = (k === 1 ? 9 + hash(gi, gj, 5) * 10 : k === 2 ? 8 + hash(gi, gj, 5) * 7 : 7 + hash(gi, gj, 5) * 8) * (c === 2 ? 0.55 : 1) * (lat < 12 && c === 1 ? 1.7 : 1); J.out[k].push(x, y - 0.2, z, H * (size > 1 ? size * 0.95 : 1), H * (size > 1 ? 1.05 : 1), v);
        }
      }
      J.j = null;
    }
    const x0 = Math.round(J.x), z0 = Math.round(J.z), O = this.o; this.root.position.set(x0, 0, z0); let total = 0;
    this.mesh.forEach((m, k) => { const q = J.out[k], all = q.length / 6, max = m.instanceMatrix.count, step = Math.max(1, all / max); let s = 0; for (let f = 0; f < all && s < max; f += step) { const o = Math.floor(f) * 6; O.position.set(q[o] - x0, q[o + 1], q[o + 2] - z0); O.rotation.set(0, q[o + 5] * 6.28, 0); O.scale.set(q[o + 3], q[o + 4], q[o + 3]); O.updateMatrix(); m.setMatrixAt(s, O.matrix); const G = GREEN[k]; this.c.setHex(G[Math.floor(q[o + 5] * 39) % G.length]); if (k === 0 && J.winter > 0) this.c.lerp(this.d.setHex(0xb08355), J.winter * (0.55 + 0.4 * q[o + 5])); m.setColorAt(s++, this.c); } m.count = s; total += s; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
    this.stats.trees = total; this.at = { x: J.x, z: J.z, v: J.v }; this.job = null;
  }
}
