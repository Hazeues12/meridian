// Where streets and buildings stand lower than the sea does at high water, a quay wall holds it back. Natural shores get none: there the water simply comes in.
import * as THREE from 'three';
const S = 6, N = 84, THICK = 0.7;
/** Coast lines in a grid of sea / not sea, by marching squares: [ax, az, bx, bz, nx, nz] in cells, n pointing to land. wet(i, j) -> bool. */
export function coastLines(n, wet) {
  const out = [], E = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]; for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const c = [wet(i, j), wet(i + 1, j), wet(i + 1, j + 1), wet(i, j + 1)], cut = []; for (let k = 0; k < 4; k++) if (c[k] !== c[(k + 1) % 4]) cut.push(k); if (!cut.length) continue; const pairs = cut.length === 2 ? [cut] : c[0] ? [[0, 1], [2, 3]] : [[3, 0], [1, 2]];
    for (const [a, b] of pairs) { const p = E[a], q = E[b]; let nx = -(q[1] - p[1]), nz = q[0] - p[0]; const L = Math.hypot(nx, nz) || 1; nx /= L; nz /= L; const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2; let v = 0; [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([x, z], k) => { v += ((x - mx) * nx + (z - mz) * nz) * (c[k] ? -1 : 1); }); if (v < 0) { nx = -nx; nz = -nz; } out.push([i + p[0], j + p[1], i + q[0], j + q[1], nx, nz]); } }
  return out;
}
export class SeaWall {
  constructor(g) { this.g = g; this.at = null; this.tide = 0; this.segs = []; this.cells = new Map(); this.mesh = null; this.mat = new THREE.MeshStandardMaterial({ color: 0x8d8a82, roughness: 0.95 }); }
  reset() { this.job = null; this.at = null; this.segs = []; this.cells.clear(); if (this.mesh) this.mesh.visible = false; }
  update(tide) {
    const f = this.g.fs; if (tide < 0.4 || f.y > 900 || this.g.space?.active) { if (this.segs.length) this.reset(); return; } if (this.job) { const t = performance.now(); while (performance.now() - t < 1.5) if (this.job.next().done) { this.job = null; break; } return; }
    if (this.at && Math.hypot(f.x - this.at.x, f.z - this.at.z) < 90 && Math.abs(tide - this.tide) < 0.2) return; if (Math.hypot(f.vx || 0, f.vz || 0) > 150) return; this.job = this._build(f.x, f.z, tide);
  }
  flush() { while (this.job && !this.job.next().done); this.job = null; }
  *_build(cx, cz, tide) {
    const g = this.g, x0 = Math.floor((cx - (N * S) / 2) / S) * S, z0 = Math.floor((cz - (N * S) / 2) / S) * S, W = new Uint8Array(N * N); this.at = { x: cx, z: cz }; this.tide = tide; let any = 0;
    for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) { const ll = g.frame.toLL(x0 + i * S, z0 + j * S); if (g.hf.oceanColumn(ll.lat, ll.lon)?.type === 'sea') { W[j * N + i] = 1; any++; } } yield; }
    const segs = [], top = tide + 0.7; if (any && any < N * N) { let n = 0; for (const [ax, az, bx, bz, nx, nz] of coastLines(N, (i, j) => W[j * N + i] === 1)) { if (++n % 40 === 0) yield; const X = x0 + ((ax + bx) / 2) * S, Z = z0 + ((az + bz) / 2) * S; if (g.terrain.groundAt(X + nx * 6, Z + nz * 6) > tide + 0.25 || !this._built(X + nx * 12, Z + nz * 12)) continue; segs.push([x0 + ax * S, z0 + az * S, x0 + bx * S, z0 + bz * S, nx, nz, Math.min(g.terrain.groundAt(X + nx * 4, Z + nz * 4), 0) - 1.5, top]); } }
    this.segs = segs; this.cells.clear(); segs.forEach((s, k) => { const key = Math.floor((s[0] + s[2]) / 2 / 12) + ',' + Math.floor((s[1] + s[3]) / 2 / 12), l = this.cells.get(key); if (l) l.push(k); else this.cells.set(key, [k]); }); this._draw();
  }
  /** People live or drive here: a building close behind the shore. */
  _built(x, z) { let hit = false; this.g.buildings.queryRadius(x, z, 45, (i) => { if (this.g.buildings.alive[i] && this.g.buildings.areaOf(i) > 80) hit = true; }); return hit; }
  _draw() {
    const n = this.segs.length; if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.removeFromParent(); this.mesh = null; } if (!n) return; const P = [], q = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (const [ax, az, bx, bz, nx, nz, lo, hi] of this.segs) { const w = THICK, ex = (bx - ax) * 0.06, ez = (bz - az) * 0.06, A = [ax - ex, az - ez], B = [bx + ex, bz + ez], v = (p, o, y) => [p[0] + nx * o, y, p[1] + nz * o], flip = (B[0] - A[0]) * nz - (B[1] - A[1]) * nx > 0, f = (a, b, c, d) => (flip ? q(d, c, b, a) : q(a, b, c, d)); f(v(A, 0, lo), v(B, 0, lo), v(B, 0, hi), v(A, 0, hi)); f(v(B, w, lo), v(A, w, lo), v(A, w, hi), v(B, w, hi)); f(v(A, 0, hi), v(B, 0, hi), v(B, w, hi), v(A, w, hi)); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.computeVertexNormals(); this.mesh = new THREE.Mesh(G, this.mat); this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.g.scene.add(this.mesh);
  }
  /** Top of the wall under a point, or null. */
  topAt(x, z) { if (!this.segs.length) return null; const i = Math.floor(x / 12), j = Math.floor(z / 12); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const k of this.cells.get(i + a + ',' + (j + b)) ?? []) { const s = this.segs[k], dx = s[2] - s[0], dz = s[3] - s[1], u = ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz), v = (x - s[0]) * s[4] + (z - s[1]) * s[5]; if (u >= -0.06 && u <= 1.06 && v >= -0.1 && v <= THICK + 0.1) return s[7]; } return null; }
}
