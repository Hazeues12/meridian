// How a New York front is laid out: floors, bays, stoop, shopfront and colours. The wall shader (city.js) and the built details near you (ny-front.js)
// both read this, so a real stone sill sits exactly under the painted window.
const rgb = (s) => [0, 2, 4].map((k) => parseInt(s.substr(k, 2), 16));
const P = (s) => s.split(' ').map(rgb);
// what each material looks like: 1 red brick, 2 brownstone, 3 pale stone, 4 tan brick, 5 wood siding, 6 cast iron, 7 stucco
export const MATERIAL = [null, P('743f33 673830 7d493c 5b3029 6f4237 875748 61392e 774638'), P('66493c 715347 5a4236 7a5d4d'), P('b9ae99 c6bca9 aaa08d bfb39c'), P('a48c69 b09a78 95805f b8a583'), P('d2cec2 95a7ab c0b083 84937f dedad1 74838c'), P('d2cdbd bbbfbb dfd9c9 78847f'), P('cdc2aa bbae93 dad3c3')];
const PAINT = P('d6cfbf c4beb2 87837b 4c4f51 d9cfae 9c4a3c'); // brick painted over, about one front in six
export const CORNICE = P('2c3a33 262626 d8d0bd 5b4235 3a4650 8a8272'), TRIM = P('6f5142 b9ad97 d9d3c5 2b2b2c 8d7f6d'), FRAME = P('e8e5dc 232425 e8e5dc 2c3d33 d5cbb2 3a2b24'), SHOP = P('1f2123 20352b 1f2c44 4a1f22 2e2620 3b4a4c');
/** A steady 0..255 for a building, from where its middle is. */
export const rowSeed = (lat, lon) => Math.abs(Math.round(lat * 5e4) * 31 + Math.round(lon * 5e4) * 17) % 256;
const pick = (table, u) => { let s = 0; for (const [m, k] of table) if ((s += k) > u) return m; return table.at(-1)[0]; };
/** The front's material: as recorded, or the usual one for that kind and age. */
export function materialOf(f, u) {
  if (f.mat) return f.mat; const a = f.age || 4;
  if (f.kind === 0) return pick(a <= 1 ? [[1, 0.85], [5, 0.15]] : a <= 3 ? [[2, 0.42], [1, 0.46], [5, 0.12]] : a === 4 ? [[1, 0.42], [3, 0.16], [4, 0.24], [5, 0.18]] : [[1, 0.6], [4, 0.18], [7, 0.12], [5, 0.1]], u);
  if (f.kind === 1) return pick([[1, 0.66], [4, 0.2], [2, 0.08], [3, 0.06]], u); if (f.kind === 2) return pick([[1, 0.5], [4, 0.38], [3, 0.12]], u); if (f.kind === 3) return pick(a <= 3 ? [[1, 0.5], [6, 0.3], [4, 0.2]] : [[1, 0.55], [4, 0.45]], u);
  return pick(f.kind === 4 ? [[3, 0.4], [4, 0.32], [1, 0.28]] : [[1, 0.5], [3, 0.3], [4, 0.2]], u);
}
/** Towers clad in glass: the ones built since about 1980, and post-war offices. Older ones are brick and stone all the way up. */
export const glassTower = (f, H) => H >= 55 && !(f.age >= 1 && f.age <= 5) && !(f.kind <= 2 && f.age === 6);
/** Everything the layout needs, in whole numbers. s: a steady 0..255 for the building. */
export function rowPlan(f, H, s) {
  const u = s / 256, mat = !f.mat && H > 58 ? (s < 160 ? 3 : 4) : materialOf(f, (s * 0.6180339) % 1), shop = f.shop && H > 6 ? 1 : 0, stoop = !shop && f.kind <= 1 && f.age >= 1 && f.age <= 4 && H > 7.5 && (s * 0.7548) % 1 < (f.kind ? 0.6 : 0.85) ? 1 : 0, low = stoop ? 1.15 : shop ? 4.2 : 0.35, top = H < 8 ? 0.6 : 1;
  let n = Math.max(1, f.floors - shop), room = H - low - top; const fh = room / n; if (!f.floors || fh < 2.7 || fh > 4.7) n = Math.max(1, Math.round(room / 3.3)); n = Math.min(127, n);
  return { kind: f.kind, mat, shop, stoop, low, top, n, fh: room / n, age: f.age, s, u, code: f.kind + 8 * shop + 16 * f.age + 128 * n + 16384 * stoop, look: s + 256 * mat };
}
/** Window bays along one wall of length L: how many, how wide each, and the window inside it in metres. */
export function bays(p, L) { const want = p.kind <= 1 ? 1.95 : p.kind === 3 ? 2.9 : 2.5, n = L < 1.5 ? 0 : Math.max(1, Math.floor((L - 0.5) / want)), pitch = (L - 0.5) / Math.max(1, n), w = p.kind === 3 ? pitch * 0.76 : Math.min(p.kind <= 1 ? 1.0 : 1.35, pitch * 0.66); return { n, pitch, w, y0: p.kind === 3 ? 0.22 : 0.25, y1: p.kind === 3 ? 0.9 : 0.85 }; }
export function rowColour(p) { const s = p.s; if ((p.mat === 1 || p.mat === 4) && p.kind <= 1 && (s * 0.383) % 1 < 0.16) return PAINT[s % PAINT.length]; const M = MATERIAL[p.mat]; return M[(s * 7) % M.length].map((v) => v * (0.93 + 0.14 * ((s * 0.271) % 1))); }
export const choose = (list, s, k) => list[Math.floor(((s * 0.6180339 + k * 0.381) % 1) * list.length)];
export const hex = (c) => (c[0] << 16) + (c[1] << 8) + c[2];
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const list = (name, L) => `vec3 ${name}(float k){ ${L.map((c, i) => `${i < L.length - 1 ? `if(k<${((i + 1) / L.length).toFixed(4)})` : ''} return vec3(${c.map((v) => lin(v).toFixed(4)).join(',')});`).join(' ')} }`;
export const ROW_GLSL = [list('rowCornice', CORNICE), list('rowTrim', TRIM), list('rowFrame', FRAME), list('rowShop', SHOP)].join('\n') + '\nfloat rowPick(float s,float k){ return fract(s*.6180339+k*.381); }';
/** The separate flat walls in a surveyed shape's triangles (x, y, z, ...): where each starts, its direction, length and outward side. `of[t]` is the wall of triangle t, or -1 for roofs. */
export function wallsOf(T) {
  const walls = [], of = new Int16Array(T.length / 9).fill(-1);
  for (let t = 0; t < of.length; t++) {
    const o = t * 9, ax = T[o + 3] - T[o], ay = T[o + 4] - T[o + 1], az = T[o + 5] - T[o + 2], bx = T[o + 6] - T[o], by = T[o + 7] - T[o + 1], bz = T[o + 8] - T[o + 2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz); if (l < 1e-4 || Math.abs(ny / l) > 0.35) continue; const h = Math.hypot(nx, nz); nx /= h; nz /= h;
    const d = nx * T[o] + nz * T[o + 2]; let w = walls.findIndex((q) => q.nx * nx + q.nz * nz > 0.996 && Math.abs(q.d - d) < 0.35); if (w < 0) { w = walls.length; walls.push({ nx, nz, d, u0: 1e9, u1: -1e9, y0: 1e9, y1: -1e9 }); } const q = walls[w]; of[t] = w; for (let k = 0; k < 9; k += 3) { const u = -q.nz * T[o + k] + q.nx * T[o + k + 2], y = T[o + k + 1]; q.u0 = Math.min(q.u0, u); q.u1 = Math.max(q.u1, u); q.y0 = Math.min(q.y0, y); q.y1 = Math.max(q.y1, y); }
  }
  for (const q of walls) { q.L = q.u1 - q.u0; /** How high the wall stands u metres along it: one flat wall can be a low shop beside tall flats. */
    q.tris = []; q.topAt = (u) => { let y = -1; for (const p of q.tris) for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, x0 = p[2 * a] - q.u0, x1 = p[2 * b] - q.u0; if (u < Math.min(x0, x1) || u > Math.max(x0, x1)) continue; const t = Math.abs(x1 - x0) < 1e-6 ? 1 : (u - x0) / (x1 - x0); y = Math.max(y, p[2 * a + 1] + (p[2 * b + 1] - p[2 * a + 1]) * t); } return y; }; }
  for (let t = 0; t < of.length; t++) if (of[t] >= 0) { const q = walls[of[t]], p = []; for (let k = 0; k < 9; k += 3) p.push(-q.nz * T[t * 9 + k] + q.nx * T[t * 9 + k + 2], T[t * 9 + k + 1]); q.tris.push(p); }
  return { walls, of };
}
