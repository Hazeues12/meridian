// Statues on their real mapped spots, hydrants at theirs, and the tower, dome, minaret or tiered roof that tells you what a place of worship is.
// The shapes are our own simple models, not copies of the real artworks or buildings.
import * as THREE from 'three';
import { until as till } from '../core/allowance.js'; import { propShape, propMaterial } from './prop-kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seedOf } from '../data/businesses.js';
const paint = (g, hex) => { if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const box = (w, h, d, x, y, z, c, rz = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z), c), cyl = (a, b, h, x, y, z, c, n = 10, rz = 0) => paint(new THREE.CylinderGeometry(a, b, h, n).rotateZ(rz).translate(x, y, z), c), ball = (r, x, y, z, c, sy = 1) => paint(new THREE.SphereGeometry(r, 14, 10).scale(1, sy, 1).translate(x, y, z), c);
const cone4 = (r, h, y, c) => paint(new THREE.ConeGeometry(r, h, 4).rotateY(Math.PI / 4).translate(0, y, 0), c), kit = (...p) => { const g = mergeGeometries(p); g.computeVertexNormals(); return g; };
const BR = 0x5c7a63, BZ = 0x6b5236, ST = 0xb9b4a8;
const man = (y, c, arm = 0) => [cyl(0.2, 0.3, 1.0, 0, y + 0.5, 0, c, 8), cyl(0.33, 0.22, 0.8, 0, y + 1.35, 0, c, 8), ball(0.19, 0, y + 2.02, 0, c), cyl(0.08, 0.09, 0.8, 0.42, y + (arm ? 1.85 : 1.35), 0, c, 6, arm ? -0.7 : 0.15), cyl(0.08, 0.09, 0.8, -0.42, y + 1.35, 0, c, 6, -0.15)];
const STATUES = () => [kit(box(1.5, 0.25, 1.5, 0, 0.12, 0, ST), box(1.1, 1.7, 1.1, 0, 1.0, 0, ST), ...man(1.85, BR, 1)), kit(box(1.3, 0.2, 1.3, 0, 0.1, 0, ST), cyl(0.42, 0.5, 1.5, 0, 0.95, 0, ST), ball(0.34, 0, 2.0, 0, BZ, 1.25), cyl(0.5, 0.3, 0.3, 0, 1.72, 0, BZ)),
  kit(box(1.6, 0.3, 1.6, 0, 0.15, 0, 0x8d8a83), paint(new THREE.TorusKnotGeometry(0.62, 0.16, 60, 8).translate(0, 1.55, 0), 0x9a6a3a)), kit(box(1.7, 0.4, 1.7, 0, 0.2, 0, ST), paint(new THREE.CylinderGeometry(0.28, 0.5, 5.2, 4).rotateY(Math.PI / 4).translate(0, 3, 0), ST), cone4(0.4, 0.6, 5.9, ST))];
// each unit is about 10 m wide at scale 1; y = 0 is the roof, and the tower reaches down through the building
const FAITH = () => ({
  christian: kit(box(4.4, 16, 4.4, 0, 1, 0, 0xb7ab98), box(4.8, 0.5, 4.8, 0, 9.1, 0, 0x9c917f), cone4(3.3, 11, 14.8, 0x4c5a62), box(0.18, 2.0, 0.18, 0, 21.2, 0, 0xd8b45a), box(1.0, 0.18, 0.18, 0, 21.5, 0, 0xd8b45a), ...[0, 1, 2, 3].map((k) => paint(new THREE.BoxGeometry(1.1, 2.6, 0.1).translate(0, 6.6, 2.24).rotateY((k * Math.PI) / 2), 0x2c2f33))),
  muslim: kit(ball(4.2, 0, 1.2, 0, 0x4f9a8a, 1.05), cyl(4.1, 4.1, 2.4, 0, 0, 0, 0xe6dfcf, 18), cyl(0.05, 0.05, 1.4, 0, 6.2, 0, 0xd8b45a, 6), cyl(0.7, 0.95, 22, 6.2, 4, 0, 0xe6dfcf), cyl(1.25, 1.0, 0.6, 6.2, 11, 0, 0xd4cbb7), paint(new THREE.ConeGeometry(0.85, 3, 10).translate(6.2, 16.4, 0), 0x4f9a8a)),
  tiers: kit(...[0, 1, 2].flatMap((k) => [box(6.5 - k * 1.5, 2.2, 6.5 - k * 1.5, 0, 1.0 + k * 3.3, 0, 0x7e2f26), cone4(6.4 - k * 1.3, 1.5, 2.7 + k * 3.3, 0x3c4a4c)]), cyl(0.08, 0.14, 3, 0, 12, 0, 0xc79a3c, 6)),
  hindu: kit(...[0, 1, 2, 3, 4].map((k) => cyl(2.9 - k * 0.52, 3.3 - k * 0.52, 2, 0, 1 + k * 1.95, 0, k % 2 ? 0xd6a35c : 0xe5c48f, 8)), ball(0.7, 0, 11, 0, 0xd8b45a)),
  dome: kit(cyl(3.6, 3.6, 2.4, 0, 0.6, 0, 0xd9d2c3, 16), ball(3.6, 0, 1.6, 0, 0x6f8f86, 0.95), cyl(0.08, 0.08, 1.2, 0, 5.4, 0, 0xd8b45a, 6)),
});
const TYPE = { christian: 'christian', muslim: 'muslim', shinto: 'tiers', buddhist: 'tiers', taoist: 'tiers', hindu: 'hindu', jain: 'hindu', jewish: 'dome', sikh: 'dome' };

/** Countries whose fire mains mostly end under an iron lid in the road or pavement; elsewhere a pillar stands at the kerb. By ISO number. */
const LIDS = new Set([276, 826, 372, 528, 56, 442, 392, 36, 554, 643, 112, 804, 752, 208, 246, 348, 428, 440, 233]);
export const hydrantKind = (country) => (LIDS.has(country) ? 'lid' : 'pillar');
export class CivicView {
  constructor(scene, { low = false } = {}) {
    this.low = low; this.root = new THREE.Group(); this.root.name = 'Civic'; scene.add(this.root); this.o = new THREE.Object3D(); this.t = 0; this.sets = null; this.stats = { statues: 0, towers: 0, hydrants: 0 };
  }
  _init() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.18 }), I = (g, n, name, own = m) => { const i = new THREE.InstancedMesh(g, own, n); i.name = name; i.count = 0; i.frustumCulled = false; i.receiveShadow = true; this.root.add(i); return i; };
    const hyd = propShape('hydrant'); // scanned (world/prop-kit.js)
    this.sets = { statue: STATUES().map((g, k) => I(g, this.low ? 16 : 40, 'statue ' + k)), hydrant: I(hyd, this.low ? 40 : 110, 'hydrants', propMaterial(this.low)), lid: I(kit(box(0.4, 0.024, 0.28, 0, 0.012, 0, 0x4a4845), box(0.32, 0.012, 0.2, 0, 0.03, 0, 0x373532)), this.low ? 40 : 110, 'hydrant lids') }; this.faith = Object.fromEntries(Object.entries(FAITH()).map(([k, g]) => [k, I(g, 24, 'faith ' + k)]));
  }
  reset() { this.last = null; }
  update(dt, cam, { street, stream, signs, B, ground, above, hidden, country }) {
    this.root.visible = !hidden && above < 900; if (!this.root.visible) { this.last = null; this.job = null; return; }
    if (this.job) { const end = till(1); do { if (this.job.next().done) { this.job = null; break; } } while (performance.now() < end); return; } this.t -= dt; if (this.t > 0 && this.last && Math.hypot(cam.x - this.last.x, cam.z - this.last.z) < 30) return; this.t = 1.1; this.last = { x: cam.x, z: cam.z }; if (!this.sets) this._init();
    this.job = this._lay({ x: cam.x, z: cam.z }, { street, stream, signs, B, ground, country });
  }
  /** Statues, hydrants and steeples around one spot, a few at a time. */
  *_lay(cam, { street, stream, signs, B, ground, country }) {
    const O = this.o, all = [...this.sets.statue, this.sets.hydrant, this.sets.lid, ...Object.values(this.faith)]; const N = new Map(all.map((m) => [m, 0]));
    const put = (m, x, y, z, yaw, s) => { const n = N.get(m); if (n >= m.instanceMatrix.count) return; N.set(m, n + 1); O.position.set(x, y, z); O.rotation.set(0, yaw, 0); O.scale.setScalar(s); O.updateMatrix(); m.setMatrixAt(n, O.matrix); };
    const R = this.low ? 200 : 380, pts = street.near('statues', cam.x, cam.z, R); if (!pts.length) for (const rec of stream.near(cam.x, cam.z, R)) for (const p of rec.tile.statues || []) if (Math.hypot(p[0] - cam.x, p[1] - cam.z) < R) pts.push(p);
    for (const [x, z] of pts) { yield; const y = ground(x, z), s = seedOf(Math.round(x * 2) + ',' + Math.round(z * 2)); if (B.containsAt(x, y + 1, z) >= 0) continue; put(this.sets.statue[s % 7 === 0 ? 3 : s % 3], x, y, z, (s % 628) / 100, 1); }
    const lid = hydrantKind(country) === 'lid'; for (const [x, z] of street.near('hydrants', cam.x, cam.z, this.low ? 80 : 150)) { yield; const y = ground(x, z); if (B.containsAt(x, y + 0.5, z) < 0) put(lid ? this.sets.lid : this.sets.hydrant, x, y, z, x % 6, 1); }
    const done = new Set(); for (const [, s] of signs.near(stream, cam.x, cam.z, this.low ? 450 : 900)) {
      if (s.cat !== 'worship' || !TYPE[s.faith]) continue; yield; let i = -1, bd = 1e9; B.queryRadius(s.x, s.z, 16, (q) => { if (!B.alive[q] || !B.valid[q]) return; const k = 4 * q, d = B._pip(q, s.x, s.z) ? 0 : Math.hypot((B.bb[k] + B.bb[k + 2]) / 2 - s.x, (B.bb[k + 1] + B.bb[k + 3]) / 2 - s.z); if (d < bd) { bd = d; i = q; } });
      if (i < 0 || done.has(i)) continue; done.add(i); const k = 4 * i, w = B.bb[k + 2] - B.bb[k], d = B.bb[k + 3] - B.bb[k + 1], size = Math.min(w, d), h = B.top[i] - B.base[i]; if (size < 7 || h > 26 || w * d > 9000) continue; // tall ones already have their tower in the map
      const sc = Math.min(1.25, Math.max(0.42, size / 20)), cx = (B.bb[k] + B.bb[k + 2]) / 2, cz = (B.bb[k + 1] + B.bb[k + 3]) / 2, long = w > d, off = s.faith === 'christian' ? Math.max(0, (long ? w : d) / 2 - 3 * sc) * 0.8 : 0, px = cx + (long ? off : 0), pz = cz + (long ? 0 : off), ok = B._pip(i, px, pz); put(this.faith[TYPE[s.faith]], ok ? px : s.x, B.top[i], ok ? pz : s.z, 0, sc);
    }
    for (const m of all) { m.count = N.get(m); m.instanceMatrix.needsUpdate = true; } this.stats = { statues: this.sets.statue.reduce((n, m) => n + m.count, 0), towers: Object.values(this.faith).reduce((n, m) => n + m.count, 0), hydrants: this.sets.hydrant.count };
  }
}
