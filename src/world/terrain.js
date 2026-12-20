// Real terrain: nested LOD rings of chunk meshes sampled from the analytic HeightField.
import * as THREE from 'three';
import { LOW_POWER } from '../core/device.js';

export const CURV = 1 / (2 * 6371008.8); // Earth curvature: drop = d^2 / 2R, applied in the shader

/** Adds Earth-curvature drop (relative to the camera) to a static-mesh material. */
export function applyCurvature(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       { vec4 wp_ = modelMatrix * vec4(transformed, 1.0); vec2 d_ = wp_.xz - cameraPosition.xz; transformed.y -= dot(d_, d_) * ${CURV.toExponential(4)}; }`,
    );
  };
  material.customProgramCacheKey = () => 'curv';
  return material;
}

const LEVELS = [
  { size: 2000, n: LOW_POWER ? 80 : 160, radius: LOW_POWER ? 3000 : 3600, drop: 0 }, // phones: a quarter of the triangles close in
  { size: 16000, n: 64, radius: 30000, drop: 6 },
  { size: 128000, n: 64, radius: 260000, drop: 50 },
  { size: 1024000, n: 64, radius: 2200000, drop: 400 },
];

// Stylised land tint from real geography: boxes of well-known arid / forest / ice regions (lat0,lat1,lon0,lon1).
const DESERTS = [[15, 31, -17, 36], [12, 32, 35, 60], [36, 46, 85, 120], [-31, -18, 118, 142], [26, 36, -118, -103], [-28, -17, 12, 26], [-28, -18, -71, -68], [24, 34, 60, 74]];
const inBox = (lat, lon, b) => lat >= b[0] && lat <= b[1] && lon >= b[2] && lon <= b[3];
const noise = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };

export function biomeColor(c, lat, lon, h, ny, nyBlend) {
  if (h <= 0) { // sea surface tinted by depth
    const d = Math.min(1, -h / 3500), sh = Math.min(1, -h / 80);
    c.setRGB(0.10 - 0.08 * d, 0.40 - 0.31 * d - 0.05 * sh, 0.55 - 0.40 * d - 0.04 * sh);
    return;
  }
  const alat = Math.abs(lat), n = noise(lat * 40, lon * 40);
  let r = 0.22, g = 0.38, b = 0.18; // temperate green
  if (alat > 55) { r = 0.36; g = 0.42; b = 0.34; }
  for (const box of DESERTS) if (inBox(lat, lon, box)) { r = 0.70; g = 0.58; b = 0.38; break; }
  if (alat < 12) { r = 0.12; g = 0.34; b = 0.14; }
  const rock = Math.min(1, Math.max(0, (h - 1800) / 1800 + (1 - ny) * 1.4));
  r += (0.43 - r) * rock; g += (0.40 - g) * rock; b += (0.38 - b) * rock;
  const snow = alat > 72 ? 1 : Math.min(1, Math.max(0, (h - (4200 - alat * 40)) / 800));
  r += (0.95 - r) * snow; g += (0.96 - g) * snow; b += (0.98 - b) * snow;
  const v = 0.92 + n * 0.16; r *= v; g *= v; b *= v;
  if (nyBlend > 0) { // urban ground under the city
    r += (0.56 - r) * nyBlend; g += (0.56 - g) * nyBlend; b += (0.53 - b) * nyBlend;
  }
  c.setRGB(r, g, b);
}

export class Terrain {
  constructor(scene, hf, frame) {
    this.scene = scene; this.hf = hf; this.frame = frame;
    this.group = new THREE.Group(); scene.add(this.group);
    this.chunks = new Map();
    this.queue = [];
    this.material = applyCurvature(new THREE.MeshLambertMaterial({ vertexColors: true }));
    this._c = new THREE.Color();
    this.budget = 2;
    this.dirty = new Set(); // chunks whose ground got finer data since they were built
  }

  /** New elevation arrived for a lat/lon box: rebuild the chunks it touches (the old mesh stays until the new one is ready). */
  invalidate(B) {
    const a = this.frame.toLocal(B.north, B.west), b = this.frame.toLocal(B.south, B.east);
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), z0 = Math.min(a.z, b.z), z1 = Math.max(a.z, b.z);
    for (const key of this.chunks.keys()) {
      const [k, ix, iz] = key.split(':').map(Number), S = LEVELS[k].size;
      if (ix * S < x1 && (ix + 1) * S > x0 && iz * S < z1 && (iz + 1) * S > z0) this.dirty.add(key);
    }
  }

  setFrame(frame) { this.frame = frame; this.clear(); }
  clear() {
    for (const m of this.chunks.values()) { this.group.remove(m); m.geometry.dispose(); }
    this.chunks.clear(); this.queue.length = 0; this.dirty.clear();
  }

  /** Analytic ground height in local coordinates (sea level is the floor). */
  groundAt(x, z) {
    const ll = this.frame.toLL(x, z);
    return Math.max(0, this.hf.heightAt(ll.lat, ll.lon));
  }

  _wanted(hx, hz) {
    const want = new Map();
    LEVELS.forEach((L, k) => {
      const ix0 = Math.floor((hx - L.radius) / L.size), ix1 = Math.floor((hx + L.radius) / L.size);
      const iz0 = Math.floor((hz - L.radius) / L.size), iz1 = Math.floor((hz + L.radius) / L.size);
      const inner = k > 0 ? LEVELS[k - 1].radius : -1;
      for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        const cx = (ix + 0.5) * L.size, cz = (iz + 0.5) * L.size;
        const d = Math.hypot(cx - hx, cz - hz);
        if (d > L.radius + L.size * 0.71) continue;
        if (k > 0 && d + L.size * 0.71 < inner) continue; // completely inside the finer ring
        want.set(`${k}:${ix}:${iz}`, { k, ix, iz, d });
      }
    });
    return want;
  }

  update(hx, hz) {
    const want = this._wanted(hx, hz);
    for (const [key, m] of this.chunks) if (!want.has(key)) { this.group.remove(m); m.geometry.dispose(); this.chunks.delete(key); this.dirty.delete(key); }
    this.queue = [...want.values()].filter((w) => !this.chunks.has(`${w.k}:${w.ix}:${w.iz}`)).sort((a, b) => a.k - b.k || a.d - b.d);
    let built = 0;
    while (this.queue.length && built < this.budget) { const w = this.queue.shift(); this._build(w.k, w.ix, w.iz); built++; }
    if (built < this.budget && this.dirty.size) { // refine, nearest and finest first
      const order = [...this.dirty].map((key) => { const w = want.get(key); return w ? { key, ...w } : null; }).filter(Boolean).sort((a, b) => a.k - b.k || a.d - b.d);
      this.dirty.clear(); // anything not rebuilt this frame is re-added below
      for (const w of order) { if (built < this.budget) { this._build(w.k, w.ix, w.iz); built++; } else this.dirty.add(w.key); }
    }
    return this.queue.length; // chunks still pending
  }

  /** Build everything now (used on teleport / tests). */
  flush(hx, hz) { const save = this.budget; this.budget = 1e9; this.update(hx, hz); this.budget = save; }

  _build(k, ix, iz) {
    const L = LEVELS[k], n = L.n, S = L.size, N = n + 1;
    const cx = (ix + 0.5) * S, cz = (iz + 0.5) * S;
    const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3);
    const hs = new Float32Array(N * N), lat = new Float32Array(N * N), lon = new Float32Array(N * N), nyb = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = cx - S / 2 + (i * S) / n, z = cz - S / 2 + (j * S) / n, q = j * N + i;
      const ll = this.frame.toLL(x, z);
      const h = this.hf.heightAt(ll.lat, ll.lon);
      hs[q] = h; lat[q] = ll.lat; lon[q] = ll.lon; nyb[q] = k < 2 ? this.hf.nycBlend(ll.lat, ll.lon) : 0;
      pos[q * 3] = x - cx; pos[q * 3 + 1] = (h > 0 ? h : 0) - L.drop; pos[q * 3 + 2] = z - cz;
    }
    const idx = new Uint32Array(n * n * 6);
    let t = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
      idx[t++] = a; idx[t++] = c; idx[t++] = b; idx[t++] = b; idx[t++] = c; idx[t++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    const nrm = g.attributes.normal.array;
    for (let q = 0; q < N * N; q++) {
      biomeColor(this._c, lat[q], lon[q], hs[q], nrm[q * 3 + 1], nyb[q]);
      col[q * 3] = this._c.r; col[q * 3 + 1] = this._c.g; col[q * 3 + 2] = this._c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.material);
    m.position.set(cx, 0, cz);
    m.frustumCulled = k < 2; m.receiveShadow = k === 0;
    m.matrixAutoUpdate = false; m.updateMatrix();
    this.group.add(m);
    const key = `${k}:${ix}:${iz}`, old = this.chunks.get(key);
    if (old) { this.group.remove(old); old.geometry.dispose(); }
    this.chunks.set(key, m);
  }
}
