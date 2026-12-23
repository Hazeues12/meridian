// Where the trees stand, read from an aerial photo: canopy is green, darker than its surroundings and rough; lawns and pitches are green, bright and smooth.
/** @param d RGBA bytes, @param px picture size, @param n picture pixels per cell. Returns { n: cells per side, a: Uint8Array canopy 0-255 }. */
export function canopyOf(d, px, n) {
  const N = Math.floor(px / n), R = new Float32Array(N * N), G = new Float32Array(N * N), B = new Float32Array(N * N), L = new Float32Array(N * N), S = new Float32Array(N * N), out = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let r = 0, g = 0, b = 0, l = 0, q = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = ((j * n + y) * px + i * n + x) * 4, v = 0.3 * d[o] + 0.59 * d[o + 1] + 0.11 * d[o + 2]; r += d[o]; g += d[o + 1]; b += d[o + 2]; l += v; q += v * v; }
    const m = n * n, k = j * N + i; R[k] = r / m; G[k] = g / m; B[k] = b / m; L[k] = l / m; S[k] = Math.sqrt(Math.max(0, q / m - (l / m) ** 2));
  }
  const sorted = Float32Array.from({ length: Math.min(4096, N * N) }, (_, i) => L[Math.floor(i * N * N / Math.min(4096, N * N))]).sort(), med = Math.max(55, Math.min(150, sorted[sorted.length >> 1]));
  const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, ex = (2 * G[k] - R[k] - B[k]) / (L[k] + 12), green = c01((ex - 0.035) / 0.09); if (!green) continue;
    let s = 0, q = 0, m = 0; for (let y = Math.max(0, j - 1); y <= Math.min(N - 1, j + 1); y++) for (let x = Math.max(0, i - 1); x <= Math.min(N - 1, i + 1); x++) { const v = L[y * N + x]; s += v; q += v * v; m++; }
    const rough = Math.max(S[k], Math.sqrt(Math.max(0, q / m - (s / m) ** 2))), dark = c01((med * 1.02 - L[k]) / (med * 0.32) + 0.25), tex = Math.max(c01((rough - 2.2) / 4), c01((med * 0.62 - L[k]) / 20));
    out[k] = 255 * green * dark * tex;
  }
  return { n: N, a: out };
}
/** Canopy 0-1 at a spot of a square { x0, z0, S } that has a canopy grid. */
export function canopyAt(c, x, z) { const i = Math.floor((x - c.x0) / c.S * c.n), j = Math.floor((z - c.z0) / c.S * c.n); return i < 0 || j < 0 || i >= c.n || j >= c.n ? -1 : c.a[j * c.n + i] / 255; }
/** How likely a tree stands on a spot: the photo decides where there is one; woods keep their trees even when a winter photo shows them bare. */
export function treeChance(want, cover, canopy) { if (canopy < 0) return want; if (canopy > 0.42) return Math.max(want, 0.9); return cover === 1 || cover === 8 ? want : want * (canopy > 0.2 ? 0.5 : 0.12); }
/** One entry per tree crown, strongest first and about `gap` cells apart: Float32Array of [u, v, size 0-1], u and v across the square. */
export function crownsOf({ n, a }, gap = 2, cap = 9000) {
  const s = new Float32Array(n * n), order = [];
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; if (a[k] < 70) continue; const v = (a[k] * 2 + a[k - 1] + a[k + 1] + a[k - n] + a[k + n]) / 6; s[k] = v; if (v > 72) order.push(k); }
  order.sort((p, q) => s[q] - s[p]); const taken = new Uint8Array(n * n), out = [];
  for (const k of order) {
    if (taken[k]) continue; const i = k % n, j = (k / n) | 0; let sum = 0, m = 0;
    for (let y = Math.max(0, j - gap); y <= Math.min(n - 1, j + gap); y++) for (let x = Math.max(0, i - gap); x <= Math.min(n - 1, i + gap); x++) { const d = Math.hypot(x - i, y - j); if (d <= gap) taken[y * n + x] = 1; sum += a[y * n + x]; m++; }
    out.push((i + 0.5) / n, (j + 0.5) / n, Math.min(1, sum / m / 200)); if (out.length >= cap * 3) break;
  }
  return Float32Array.from(out);
}
const NUDGE = [[0, 0], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4], [3.4, 3.4], [-3.4, 3.4], [3.4, -3.4], [-3.4, -3.4], [5.4, 0], [-5.4, 0], [0, 5.4], [0, -5.4]];
/** The trunk of a crown seen from above: it may lean over a street or a roof, so step to the nearest spot where a trunk can stand. `ok(x, z, h)` tests a spot. */
export function plantCrown(x, z, h, ok) { for (const k of [1, 0.66]) for (const [a, b] of NUDGE) if (ok(x + a, z + b, h * k)) return { x: x + a, z: z + b, h: h * k }; return null; }
