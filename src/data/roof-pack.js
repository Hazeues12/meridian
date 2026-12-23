// Real roofs out of our own small city files (tools/bake-city.c): roof outlines with heights come in, whole buildings with walls go out.
import earcut from 'earcut';
import { finish } from './plateau-tile.js';
const RAD = Math.PI / 180;
export const packCell = (lat, lon) => [Math.floor(lat * 100), Math.floor(lon * 80)];
/** u: an inflated cell file. near: { lat, lon, r } keeps only what stands close. Returns { all, list } where list is like data/plateau-tile.js makes. */
export function decodePack(u, i, j, near = null) {
  const d = new DataView(u.buffer, u.byteOffset, u.byteLength), la = (i + 1) / 100, lo = j / 80, m = ((i + 0.5) / 100) * RAD, mLat = 111132.95 - 559.85 * Math.cos(2 * m), mLon = 111412.88 * Math.cos(m) - 93.5 * Math.cos(3 * m), cx = near && (near.lon - lo) * mLon, cz = near && (la - near.lat) * mLat; let o = 0, k = 0, all = true; const list = [];
  while (o < u.length) {
    let x = d.getUint16(o, true), z = d.getUint16(o + 2, true); const n = u[o + 4], R = [], far = near && Math.hypot(x / 10 - cx, z / 10 - cz) > near.r; if (far) all = false; const ax = x / 10, az = z / 10; o += 5;
    for (let q = 0; q < n; q++) { const c = u[o], flat = u[o + 1], y = o + 2, v = y + 2 * (flat ? 1 : c); o = v + 4 * c; if (far) continue; const p = []; for (let e = 0; e < c; e++) { x += d.getInt16(v + 4 * e, true); z += d.getInt16(v + 4 * e + 2, true); p.push(x / 10 - ax, d.getUint16(y + (flat ? 0 : 2 * e), true) / 10, z / 10 - az); } R.push(p); }
    if (far) { k++; continue; } const t = solid(R); if (t.length) for (const b of finish(new Map([[k, t]]), (la - az / mLat) * RAD, (lo + ax / mLon) * RAD)) list.push(b); k++;
  }
  return { all, list };
}
const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 3; i < p.length; j = i, i += 3) if (p[i + 2] > z !== p[j + 2] > z && x < ((p[j] - p[i]) * (z - p[i + 2])) / (p[j + 2] - p[i + 2]) + p[i]) c = !c; return c; };
/** Roof outlines [x, y, z, ...] -> triangles of the roofs and of the walls under their edges. A wall stops at the next lower roof of the same building. */
export function solid(roofs) {
  const T = [], P = []; for (const p of roofs) { let s = 0, nx = 0, ny = 0, nz = 0, mx = 0, my = 0, mz = 0; const n = p.length / 3; for (let i = 0; i < p.length; i += 3) { const j = (i + 3) % p.length; s += p[i] * p[j + 2] - p[j] * p[i + 2]; nx += (p[i + 1] - p[j + 1]) * (p[i + 2] + p[j + 2]); ny += (p[i + 2] - p[j + 2]) * (p[i] + p[j]); nz += (p[i] - p[j]) * (p[i + 1] + p[j + 1]); mx += p[i] / n; my += p[i + 1] / n; mz += p[i + 2] / n; } if (Math.abs(s) < 0.2) continue; const q = s > 0 ? Array.from({ length: n }, (_, i) => p.slice(3 * (n - 1 - i), 3 * (n - i))).flat() : p; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < q.length; i += 3) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); z0 = Math.min(z0, q[i + 2]); z1 = Math.max(z1, q[i + 2]); }
    P.push({ q, x0, x1, z0, z1, at: Math.abs(ny) < 1e-6 ? () => my : (x, z) => my - (nx * (x - mx) + nz * (z - mz)) / ny }); }
  const add = (a, b, c) => T.push(...a, ...b, ...c), cover = (me, x, z) => { let h = 0; for (const o of P) if (o !== me && x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && inside(o.q, x, z)) h = Math.max(h, o.at(x, z)); return h; };
  for (const p of P) {
    const q = p.q, f = []; for (let i = 0; i < q.length; i += 3) f.push(q[i], q[i + 2]); const e = earcut(f); for (let i = 0; i < e.length; i += 3) { const v = [e[i], e[i + 1], e[i + 2]].map((k) => q.slice(3 * k, 3 * k + 3)), up = (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]) - (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]); if (up > 0) add(v[0], v[1], v[2]); else add(v[0], v[2], v[1]); }
    for (let i = 0; i < q.length; i += 3) { const j = (i + 3) % q.length, dx = q[j] - q[i], dz = q[j + 2] - q[i + 2], L = Math.hypot(dx, dz); if (L < 0.05) continue; let low = 1e9; for (const t of [0.12, 0.5, 0.88]) { const x = q[i] + dx * t - (dz / L) * 0.25, z = q[i + 2] + dz * t + (dx / L) * 0.25, y = q[i + 1] + (q[j + 1] - q[i + 1]) * t, h = cover(p, x, z); low = Math.min(low, h > y - 0.3 ? 1e9 : h); } if (low > 1e8) continue;
      const a = [q[i], q[i + 1], q[i + 2]], b = [q[j], q[j + 1], q[j + 2]], A = [a[0], Math.min(low, a[1]), a[2]], B = [b[0], Math.min(low, b[1]), b[2]]; if (a[1] > A[1]) add(a, A, B); if (b[1] > B[1]) add(a, B, b); }
  }
  return T;
}
