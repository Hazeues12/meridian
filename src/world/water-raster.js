// Where the map says water is. Each loaded vector tile's water polygons (OpenMapTiles: ocean, river, lake, pond)
// are scanline-filled once into a small grid, so "is this point sea?" is a lookup instead of a polygon test.
// The terrain uses it so the sea is drawn only where the map has sea, not wherever low, noisy coastal elevation
// dips below zero (which flooded Miami Beach and the Keys in the first phone pictures).
import { WATER } from '../data/water-types.js';

export const RES = 160; // cells per tile side: ~15 m at zoom 14
const cache = new WeakMap();

/** Rasterise tile arrays a (w_v, w_ring, w_poly, w_cls) over box b {x0,z0,x1,z1}. Returns { b, n, cls: Uint8Array }. */
export function rasterWater(a, b, n = RES) {
  const cls = new Uint8Array(n * n), sx = (b.x1 - b.x0) / n, sz = (b.z1 - b.z0) / n;
  if (!a?.w_poly || !a.w_v) return { b, n, cls };
  const xs = [];
  for (let p = 0; p < a.w_poly.length - 1; p++) {
    const c = a.w_cls?.[p] || WATER.LAKE, r0 = a.w_poly[p], r1 = a.w_poly[p + 1];
    for (let row = 0; row < n; row++) {
      const z = b.z0 + (row + 0.5) * sz; xs.length = 0;
      for (let r = r0; r < r1; r++) { // outer ring and holes together: even-odd fill does the rest
        const s = a.w_ring[r], e = a.w_ring[r + 1];
        for (let i = s, j = e - 1; i < e; j = i++) {
          const az = a.w_v[2 * i + 1], bz = a.w_v[2 * j + 1];
          if ((az > z) !== (bz > z)) { const ax = a.w_v[2 * i], bx = a.w_v[2 * j]; xs.push(ax + ((z - az) * (bx - ax)) / (bz - az)); }
        }
      }
      if (xs.length < 2) continue;
      xs.sort((u, v) => u - v);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.ceil((xs[k] - b.x0) / sx - 0.5)), c1 = Math.min(n - 1, Math.floor((xs[k + 1] - b.x0) / sx - 0.5));
        for (let col = c0; col <= c1; col++) cls[row * n + col] = c;
      }
    }
  }
  return { b, n, cls };
}

/** The map's word on (x, z): WATER.* class (0 = land), or null when no loaded tile covers it. */
export function mapWaterAt(records, x, z) {
  for (const r of records) {
    const a = r.tile?.arrays, b = r.b; if (!a || !b || x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
    let m = cache.get(a); if (!m || m.b !== b) cache.set(a, (m = rasterWater(a, b)));
    const i = Math.min(m.n - 1, Math.floor(((x - b.x0) / (b.x1 - b.x0)) * m.n)), j = Math.min(m.n - 1, Math.floor(((z - b.z0) / (b.z1 - b.z0)) * m.n));
    return m.cls[j * m.n + i];
  }
  return null;
}
