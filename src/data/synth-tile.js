// Detail where the packed map only has an overview: zooms a coarse tile in (its real highways, main roads, rivers, lakes and towns keep their
// true places) and fills towns and countryside with ESTIMATED local streets, houses and blocks. How many comes from the real number of people
// living in each square kilometre (WorldPop). Everything is a pure function of where it is, so neighbouring tiles join up and nothing moves.
import { VectorTile } from '@mapbox/vector-tile'; import { PbfReader } from 'pbf';
import { writeTile } from './mvt-write.js'; import { tileLL } from './tiledecode.js';
const E = 4096, LAND = 40075016.686;
const h2 = (a, b) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function clipLine(line, lo, hi) { // Liang-Barsky per segment, keeps runs together
  const out = []; let cur = null; for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b.x - a.x, dy = b.y - a.y; let t0 = 0, t1 = 1, ok = true;
    for (const [p, q] of [[-dx, a.x - lo], [dx, hi - a.x], [-dy, a.y - lo], [dy, hi - a.y]]) { if (p === 0) { if (q < 0) ok = false; } else { const r = q / p; if (p < 0) { if (r > t1) ok = false; else if (r > t0) t0 = r; } else if (r < t0) ok = false; else if (r < t1) t1 = r; } }
    if (!ok || t0 > t1) { cur = null; continue; } const P = { x: Math.round(a.x + dx * t0), y: Math.round(a.y + dy * t0) }, Q = { x: Math.round(a.x + dx * t1), y: Math.round(a.y + dy * t1) };
    if (!cur || t0 > 0) out.push((cur = [P])); cur.push(Q); if (t1 < 1) cur = null;
  } return out.filter((l) => l.length > 1);
}
function clipRing(r, lo, hi) { // Sutherland-Hodgman
  let p = r; for (const [k, s, v] of [['x', 1, lo], ['x', -1, hi], ['y', 1, lo], ['y', -1, hi]]) { const o = []; for (let i = 0; i < p.length; i++) { const a = p[(i + p.length - 1) % p.length], b = p[i], ia = (a[k] - v) * s >= 0, ib = (b[k] - v) * s >= 0; if (ia !== ib) { const t = (v - a[k]) / (b[k] - a[k]); o.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); } if (ib) o.push(b); } p = o; if (p.length < 3) return null; }
  return p.map((q) => ({ x: Math.round(q.x), y: Math.round(q.y) }));
}
/** Coarse tile bytes -> layers of the finer tile z/x/y, geometry cut and scaled. */
export function zoomIn(bytes, from, z, x, y) {
  const L = new VectorTile(new PbfReader(bytes)).layers, k = 2 ** (z - from.z), ox = (x - from.x * k) * E, oy = (y - from.y * k) * E, out = {}, map = (r) => r.map((p) => ({ x: p.x * k - ox, y: p.y * k - oy })), lo = -80, hi = E + 80;
  for (const n of ['water', 'landcover', 'landuse', 'waterway', 'transportation', 'place']) { const l = L[n]; if (!l) continue; for (let i = 0; i < l.length; i++) {
    const f = l.feature(i), geom = []; for (const r of f.loadGeometry()) { const q = map(r); if (f.type === 1) { if (q[0].x >= 0 && q[0].y >= 0 && q[0].x < E && q[0].y < E) geom.push([{ x: Math.round(q[0].x), y: Math.round(q[0].y) }]); } else if (f.type === 2) geom.push(...clipLine(q, lo, hi)); else { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of q) { if (p.x < a) a = p.x; if (p.x > b) b = p.x; if (p.y < c) c = p.y; if (p.y > d) d = p.y; } if (b < lo || a > hi || d < lo || c > hi) continue; const w = clipRing(q, lo, hi); if (w) geom.push(w); } }
    if (geom.length) (out[n] ??= []).push({ type: f.type, props: { ...f.properties }, geom }); } }
  return out;
}

const N = 512; // occupancy grid over the tile
class Mask {
  constructor() { this.g = new Uint8Array(N * N); }
  at(x, y) { const i = Math.floor(x * N / E), j = Math.floor(y * N / E); return i < 0 || j < 0 || i >= N || j >= N ? 0 : this.g[j * N + i]; }
  dot(x, y, r, v) { const a = Math.max(0, Math.floor((x - r) * N / E)), b = Math.min(N - 1, Math.floor((x + r) * N / E)), c = Math.max(0, Math.floor((y - r) * N / E)), d = Math.min(N - 1, Math.floor((y + r) * N / E)); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) this.g[j * N + i] |= v; }
  line(l, r, v) { for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 7) || 1; for (let k = 0; k <= n; k++) this.dot(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n, r, v); } }
  fill(rings, v) { for (let j = 0; j < N; j++) { const Y = (j + 0.5) * E / N, xs = []; for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) if ((r[i].y > Y) !== (r[k].y > Y)) xs.push(r[i].x + (Y - r[i].y) / (r[k].y - r[i].y) * (r[k].x - r[i].x)); xs.sort((a, b) => a - b); for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.ceil(xs[q] * N / E - 0.5)); i <= Math.min(N - 1, Math.floor(xs[q + 1] * N / E - 0.5)); i++) this.g[j * N + i] |= v; } }
}
const WATER = 1, ROAD = 2, BLOCK = 4;
// the two families of streets: a grid bent by long waves, so blocks turn and curve from district to district
const VX = 92, HY = 168, bend = (t) => 330 * Math.sin(t / 1130) + 120 * Math.sin(t / 417 + 1.7), bend2 = (t) => 330 * Math.sin(t / 1130 + 0.4) + 90 * Math.sin(t / 503 + 4.1);
/** Is a street of rank i open where d people live per km2? Every street in town, one in four at the edge, a lane every few kilometres outside. */
const open = (i, d, u) => (d > 1100 ? true : d > 320 ? i % 2 === 0 : d > 70 ? i % 6 === 0 : d > 4 ? i % (u ? 18 : 12) === 0 : false);

/**
 * density(lat, lon): people per km2. from: { z, x, y, bytes } the packed ancestor or null. Returns tile bytes (or null for an empty tile).
 * houses: also place buildings (z14). Streets only reach zoom 12; coarser requests get the real overview alone.
 */
export function synthTile(from, z, x, y, density, { houses = true, streets = true, cap = 3600 } = {}) {
  const out = from ? zoomIn(from.bytes, from, z, x, y) : {}; if (!streets || z < 12) return writeTile(out);
  const mid = tileLL(x, y, z, 0.5, 0.5), row = tileLL(Math.floor(x / 2 ** (z - 8)), Math.floor(y / 2 ** (z - 8)), 8, 0.5, 0.5)[0], c = Math.cos(row * Math.PI / 180), size = LAND * c / 2 ** z, u = E / size; // tile units per metre
  // metres from the date line and equator, scaled for this row of zoom 8
  const X0 = x * size, Y0 = y * size, D = new Float32Array(17 * 17); let peak = 0; for (let j = 0; j < 17; j++) for (let i = 0; i < 17; i++) { const q = tileLL(x, y, z, i / 16, j / 16); peak = Math.max(peak, (D[j * 17 + i] = density(q[0], q[1]))); }
  if (peak < 4) return writeTile(out);
  const dens = (px, py) => { const a = Math.max(0, Math.min(15.999, px / E * 16)), b = Math.max(0, Math.min(15.999, py / E * 16)), i = Math.floor(a), j = Math.floor(b), s = a - i, t = b - j; return (D[j * 17 + i] * (1 - s) + D[j * 17 + i + 1] * s) * (1 - t) + (D[j * 17 + 17 + i] * (1 - s) + D[j * 17 + 18 + i] * s) * t; };
  const M = new Mask(); for (const f of out.water || []) M.fill(f.geom, WATER);
  const HALF = { motorway: 17, trunk: 13, primary: 10, secondary: 9, tertiary: 8, minor: 6, rail: 7 }, main = []; for (const f of out.transportation || []) for (const l of f.geom) { M.line(l, ((HALF[f.props.class] ?? 6) + 5) * u, ROAD); if (/primary|secondary|tertiary/.test(f.props.class)) main.push(l); }
  const lines = [], step = z >= 14 ? 26 : 90, lanes = [], ext = 60 * u, pt = (mx, my) => ({ x: (mx - X0) * u, y: (my - Y0) * u });
  const walk = (vert) => {
    const S = vert ? VX : HY, B = vert ? bend : bend2, w0 = vert ? X0 : Y0, t0 = vert ? Y0 : X0; const i0 = Math.floor((w0 - 460) / S), i1 = Math.ceil((w0 + size + 460) / S);
    for (let i = i0; i <= i1; i++) { let cur = null; const a = Math.floor((t0 - 60) / step), b = Math.ceil((t0 + size + 60) / step); for (let k = a; k <= b; k++) { const t = k * step, w = i * S + B(t) + (h2(i, vert ? 7 : 9) - 0.5) * 34, p = vert ? pt(w, t) : pt(t, w);
      const inside = p.x > -ext && p.y > -ext && p.x < E + ext && p.y < E + ext, d = inside ? dens(p.x, p.y) : 0; if (!inside || !open(((i % 360) + 360) % 360, d, vert) || M.at(p.x, p.y) & WATER) { cur = null; continue; }
      p.d = d; if (!cur) lines.push((cur = [])), (cur.lane = d < 70); cur.push(p); } }
  };
  walk(true); walk(false);
  const roads = lines.filter((l) => l.length > 2), keep = []; for (const l of roads) for (const s of clipLine(l.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })), -80, E + 80)) { keep.push(s); }
  if (keep.length) (out.transportation ??= []).push({ type: 2, props: { class: 'minor' }, geom: keep });
  if (z < 14 || !houses) return writeTile(out);
  for (const l of roads) M.line(l, 8 * u, ROAD);
  const B = []; const put = (px, py, ux, uy, w, d, h) => { if (B.length >= cap || px < 2 || py < 2 || px > E - 2 || py > E - 2) return; const hw = w * u / 2, hd = d * u / 2, P = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => ({ x: px + ux * a - uy * b, y: py + uy * a + ux * b })); if (M.at(px, py) || P.some((q) => M.at(q.x, q.y))) return; M.dot(px, py, Math.min(hw, hd), BLOCK); B.push({ type: 3, props: { render_height: h, height: h }, geom: [P.map((q) => ({ x: Math.round(q.x), y: Math.round(q.y) }))] }); };
  const along = (l, pitch, set, f) => { let left = pitch * 0.5 * u; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 1) continue; const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L; for (; left < L; left += pitch * u) { const cx = a.x + ux * left, cy = a.y + uy * left; for (const s of [-1, 1]) f(cx - uy * s * set * u, cy + ux * s * set * u, ux, uy, s, dens(cx, cy), h2(Math.round((X0 * u + cx) / 9), Math.round((Y0 * u + cy) / 9) * 2 + s)); } left -= L; } };
  for (const l of main) along(l, 38, 27, (px, py, ux, uy, s, d, r) => { if (d < 250 || r > Math.min(0.85, d / 3500)) return; const big = r * 97 % 1, fl = d > 9000 ? 3 + Math.floor(big * 9) : d > 4000 ? 2 + Math.floor(big * 4) : 1 + Math.floor(big * 2.2); put(px, py, ux, uy, 18 + big * 15, 14 + (r * 31 % 1) * 9, fl * 3.5 + 1.2); });
  for (const l of roads) along(l, 21, 17, (px, py, ux, uy, s, d, r) => {
    const v = r * 53 % 1; if (d > 5200) { if (r > 0.88) return; const fl = Math.max(2, Math.min(24, Math.round(d / 4200 * (0.5 + v * 1.3)))); put(px, py, ux, uy, 18.5, 13 + v * 5, fl * 3.1 + 1); return; }
    if (r > Math.min(0.9, d / 2.1 / (d > 1100 ? 1350 : d > 320 ? 700 : d > 70 ? 230 : 105))) return; put(px, py, ux, uy, 9 + v * 6, 8 + (v * 17 % 1) * 3.5, 4.6 + (v * 7 % 1) * 3.2); });
  if (B.length) out.building = B; if (peak > 900) { /* paint the ground of the built-up part */ const C = 24, sq = []; for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) if (dens((i + 0.5) * E / C, (j + 0.5) * E / C) > 900) { const a = i * E / C, b = j * E / C, e = E / C; sq.push([{ x: Math.round(a), y: Math.round(b) }, { x: Math.round(a + e), y: Math.round(b) }, { x: Math.round(a + e), y: Math.round(b + e) }, { x: Math.round(a), y: Math.round(b + e) }]); } if (sq.length) (out.landuse ??= []).push({ type: 3, props: { class: 'residential' }, geom: sq }); }
  return writeTile(out);
}
