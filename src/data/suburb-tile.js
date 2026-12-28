// Two light views of Overture Maps tiles for the land between cities, decoded in the tile worker:
//  boxesOf  - every mapped building of a tile as an oriented box (OpenStreetMap, Microsoft, Google and East Asian footprints);
//  coverOf  - what covers the ground (Overture land cover, made from ESA WorldCover 2020), as a small grid of classes.
import { VectorTile } from '@mapbox/vector-tile'; import { PbfReader } from 'pbf';
import { Frame } from '../core/geo.js'; import { tileLL } from './tiledecode.js';

/** Tile coordinates -> local metres, by the tile's corners (exact enough for a tile a few km wide). */
function mapper(x, y, z, origin) { const f = new Frame(origin.lat, origin.lon), a = f.toLocal(...tileLL(x, y, z, 0, 0)), b = f.toLocal(...tileLL(x, y, z, 1, 0)), c = f.toLocal(...tileLL(x, y, z, 0, 1)); return (u, v) => [a.x + (b.x - a.x) * u + (c.x - a.x) * v, a.z + (b.z - a.z) * u + (c.z - a.z) * v]; }
const rnd = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

/** { box: [x, z, width, depth, angle, height] per building, big: 1 where the far skyline already shows it, tone: 0-255 for its paint }.
 *  Guessed heights, paint and which ones are left out come from the building's place in its map tile, never from local metres: those change
 *  when the game moves its origin, and every guess would change with them. */
export function boxesOf(buf, x, y, z, origin, cap = 9000) {
  const L = buf?.length ? new VectorTile(new PbfReader(buf)).layers.building : null, rows = []; if (L) {
    const at = mapper(x, y, z, origin), E = L.extent;
    for (let i = 0; i < L.length; i++) {
      const ft = L.feature(i), p = ft.properties; if (ft.type !== 3 || p.is_underground === true || p.has_parts === 'x') continue; const osm = p.render_height !== undefined || /OpenStreetMap/i.test(String(p['@geometry_source'] || ''));
      for (const ring of ft.loadGeometry()) {
        let ar = 0, sx = 0, sy = 0; const n = ring.length - 1; if (n < 3) continue; for (let k = 0; k < n; k++) { ar += ring[k].x * ring[k + 1].y - ring[k + 1].x * ring[k].y; sx += ring[k].x; sy += ring[k].y; } if (ar <= 0) continue; // holes wind the other way
        const cu = sx / n / E, cv = sy / n / E; if (cu < 0 || cv < 0 || cu >= 1 || cv >= 1) continue; // the neighbouring tile has it
        const pts = ring.slice(0, n).map((q) => at(q.x / E, q.y / E)); let best = 0, ang = 0; for (let k = 0; k < n; k++) { const q = pts[(k + 1) % n], dx = q[0] - pts[k][0], dz = q[1] - pts[k][1], l = dx * dx + dz * dz; if (l > best) { best = l; ang = Math.atan2(dz, dx); } }
        const c = Math.cos(ang), s = Math.sin(ang); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const [px, pz] of pts) { const u = px * c + pz * s, v = -px * s + pz * c; a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
        let w = a1 - a0, d = b1 - b0; if (w < 2.5 || d < 2.5 || w > 900 || d > 900) continue; const um = (a0 + a1) / 2, vm = (b0 + b1) / 2, mx = um * c - vm * s, mz = um * s + vm * c, area = w * d, ka = Math.round(sx / n) + (x % 1009) * 5, kb = Math.round(sy / n) + (y % 1013) * 7;
        let h = Number(p.height ?? p.render_height); if (!(h > 0)) { const f = Number(p.num_floors); h = f > 0 ? f * 3.2 + 1 : area > 2500 ? 9 : area > 600 ? 7 : 4.2 + rnd(ka, kb) * 2.4; }
        if (d > w) { [w, d] = [d, w]; ang += Math.PI / 2; } rows.push([mx, mz, w, d, ang, Math.min(500, h), osm && (h >= 10 || area >= 800) ? 1 : 0, area * h, rnd(kb, ka)]);
      }
    }
  }
  if (rows.length > cap) { rows.sort((a, b) => b[7] * (0.3 + b[8]) - a[7] * (0.3 + a[8])); rows.length = cap; } // an even thinning that keeps the bigger ones
  const box = new Float32Array(rows.length * 6), big = new Uint8Array(rows.length), tone = new Uint8Array(rows.length); rows.forEach((r, i) => { box.set(r.slice(0, 6), i * 6); big[i] = r[6]; tone[i] = r[8] * 255.99; }); return { x, y, z, box, big, tone };
}

export const COVER = { none: 0, forest: 1, shrub: 2, grass: 3, crop: 4, urban: 5, wetland: 6, barren: 7, mangrove: 8, snow: 9, moss: 10 };
export const COVER_N = 192;
/** N x N classes, row by row from the north-west corner. Pure scanline fill: no canvas needed, so it runs in tests too. */
export function coverOf(buf, N = COVER_N) {
  const out = new Uint8Array(N * N), L = buf?.length ? new VectorTile(new PbfReader(buf)).layers.land_cover : null; if (!L) return out; const E = L.extent, order = [];
  for (let i = 0; i < L.length; i++) { const ft = L.feature(i), c = COVER[ft.properties.subtype ?? ft.properties.class]; if (c && ft.type === 3) order.push([c, ft.loadGeometry()]); }
  for (const [c, rings] of order) {
    let y0 = 1e9, y1 = -1e9; for (const r of rings) for (const q of r) { if (q.y < y0) y0 = q.y; if (q.y > y1) y1 = q.y; }
    for (let j = Math.max(0, Math.floor(y0 / E * N)); j <= Math.min(N - 1, Math.floor(y1 / E * N)); j++) { const yy = (j + 0.5) / N * E, xs = [];
      for (const r of rings) for (let k = 0; k + 1 < r.length; k++) { const a = r[k], b = r[k + 1]; if ((a.y > yy) !== (b.y > yy)) xs.push(a.x + (yy - a.y) / (b.y - a.y) * (b.x - a.x)); } xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil(xs[k] / E * N - 0.5)); i <= Math.min(N - 1, Math.floor(xs[k + 1] / E * N - 0.5)); i++) out[j * N + i] = c; }
  }
  return out;
}

function onRoad(a, x, z) { for (let p = 0; p < a.r_class.length; p++) for (let k = a.r_vstart[p]; k + 1 < a.r_vstart[p + 1]; k++) { const ax = a.r_v[2 * k], az = a.r_v[2 * k + 1], dx = a.r_v[2 * k + 2] - ax, dz = a.r_v[2 * k + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 9) return true; } return false; }
const SIZE = { city: [500, 260], town: [420, 170], village: [210, 45], hamlet: [90, 11], isolated_dwelling: [30, 2] };
/** Named settlements of a tile with hardly a building near them: [{ x, z, r, n }]. count(x, z, r): known buildings there. */
export const bareSettlements = (places, count, dry) => (places || []).filter((q) => SIZE[q.cls]).map((q) => ({ x: q.x, z: q.z, r: SIZE[q.cls][0], n: SIZE[q.cls][1], dry })).filter((q) => count(q.x, q.z, q.r) < Math.max(1, q.n * 0.12));
/**
 * Houses for a town that satellites see but nobody has mapped: along its real small streets, only on ground classed as built-up and only where
 * no known building stands. Returns tile arrays like tiledecode.js, or null. roads: tile arrays; urban(x, z); free(x, z, r).
 * salt: the tile's own number. Sizes come from the street's place in the tile, so the same homes come back on every visit.
 */
export function inferHouses(a, urban, free, limit = 1500, clusters = [], salt = 0) {
  const anchor = [], h = [], v = [], keys = [], seen = new Set();
  const put = (x, z, ux, uz, W, D, r) => { const cell = Math.round(x / 12) + ',' + Math.round(z / 12); if (seen.has(cell)) return false; seen.add(cell); const X = Math.round(x * 10), Z = Math.round(z * 10), P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [Math.round((ux * i * W - uz * j * D) * 5), Math.round((uz * i * W + ux * j * D) * 5)]); anchor.push(X, Z); h.push(Math.round((3.6 + (r > 0.55 ? 3 : 0) + r) * 10)); v.push(...P[0], P[1][0] - P[0][0], P[1][1] - P[0][1], P[2][0] - P[1][0], P[2][1] - P[1][1], P[3][0] - P[2][0], P[3][1] - P[2][1]); keys.push(`est:${X},${Z}`); return true; };
  for (let p = 0; p < a.r_class.length && keys.length < limit; p++) { const c = a.r_class[p]; if (c < 3 || c > 5 || a.r_flag?.[p]) continue; const half = c === 3 ? 6 : c === 4 ? 5 : 4;
    for (let k = a.r_vstart[p]; k + 1 < a.r_vstart[p + 1] && keys.length < limit; k++) { const ax = a.r_v[2 * k], az = a.r_v[2 * k + 1], dx = a.r_v[2 * k + 2] - ax, dz = a.r_v[2 * k + 3] - az, L = Math.hypot(dx, dz); if (L < 18) continue; const ux = dx / L, uz = dz / L;
      for (let s = 10, lot = 0; s < L - 8; s += 19, lot++) for (const side of [-1, 1]) {
        const r = rnd(p * 7 + (k - a.r_vstart[p]) * 3 + lot * 131 + salt % 7919, lot * 2 + side + salt % 101), W = 8 + r * 5, D = 7 + rnd(lot + p, r * 9) * 4, off = half + 4 + D / 2 + r * 3, x = ax + ux * s - uz * off * side, z = az + uz * s + ux * off * side; if (r > 0.86 || !urban(x, z) || !free(x, z, 9)) continue;
        put(x, z, ux, uz, W, D, r);
      } } }
  for (const [qi, q] of clusters.entries()) { const kq = salt % 7907 + qi * 17; // a named village with no buildings on any map, and too few streets to follow: homes gathered round its centre
    let near = 0; for (let i = 0; i < anchor.length; i += 2) if (Math.hypot(anchor[i] / 10 - q.x, anchor[i + 1] / 10 - q.z) < q.r * 1.3) near++;
    for (let k = 1; near < q.n && k < q.n * 3; k++) { const ang = k * 2.39996 + rnd(kq, k) * 0.7, R = 13 * Math.sqrt(k) * (0.95 + rnd(k, kq) * 0.25), x = q.x + Math.cos(ang) * R, z = q.z + Math.sin(ang) * R, r = rnd(k * 3 + 1, kq); if (R > q.r * 1.4 || !free(x, z, 8) || (q.dry && !q.dry(x, z))) continue; if (onRoad(a, x, z)) continue; if (put(x, z, Math.cos(ang + 1.57), Math.sin(ang + 1.57), 6 + r * 4, 5.5 + r * 3, r * 0.7)) near++; }
  }
  const n = keys.length; if (n < 4) return null; const e = (T) => new T(0);
  return { keys, arrays: { b_anchor: Int32Array.from(anchor), b_h: Uint16Array.from(h), b_minh: new Uint16Array(n), b_col: new Uint32Array(n), b_id: new Float64Array(n), b_n: new Uint8Array(n).fill(4), b_v: Int16Array.from(v), b_hole_owner: e(Uint32Array), b_arch: e(Uint32Array), r_class: e(Uint8Array), r_dir: e(Int8Array), r_flag: e(Uint8Array), r_walk: e(Uint8Array), r_vstart: Uint32Array.of(0), r_v: e(Float32Array), r_layer: e(Int8Array), r_form: e(Uint8Array), r_lanes: e(Uint8Array), r_surface: e(Uint8Array), w_line: e(Float32Array), w_poly: Uint32Array.of(0), w_ring: Uint32Array.of(0), w_v: e(Float32Array), w_cls: e(Uint8Array), p_poly: Uint32Array.of(0), p_ring: Uint32Array.of(0), p_v: e(Float32Array), p_cls: e(Uint8Array) }, places: [], pois: [], roadNames: [], stats: { buildings: n, estimated: n } };
}
