// Roads that the map runs through a building get a real way through it, everywhere on Earth: the walls are cut along the road before the building is
// made, so what you see, bump into and break is the same shape. Where the road passes under or through a block, the storeys above it stay as a bridge.
// Railways are left alone (stations have tracks inside), and so are tunnels, roads above a roof, and roads under a raised part of a building.
import clip from 'polygon-clipping';
import { halfWidth } from './citygeo.js';
import { holeRecords, holeArrays, ringContains } from '../data/building-rings.js';

const CELL = 64, area = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(s) / 2; };

/** Where a segment runs inside a ring (flat, metres): [t0, t1, enters through a wall, leaves through a wall]. */
export function inside(ring, holes, ax, az, bx, bz) {
  const ts = [0, 1], dx = bx - ax, dz = bz - az;
  for (const r of [ring, ...holes]) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const ex = r[i] - r[j], ez = r[i + 1] - r[j + 1], d = dx * ez - dz * ex; if (Math.abs(d) < 1e-9) continue; const t = ((r[j] - ax) * ez - (r[j + 1] - az) * ex) / d, u = ((r[j] - ax) * dz - (r[j + 1] - az) * dx) / d; if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t); }
  ts.sort((a, b) => a - b); const out = [];
  for (let k = 1; k < ts.length; k++) { const t0 = ts[k - 1], t1 = ts[k]; if (t1 - t0 < 1e-6) continue; const m = (t0 + t1) / 2, x = ax + dx * m, z = az + dz * m; if (!ringContains(ring, x, z) || holes.some((h) => ringContains(h, x, z))) continue; const last = out.at(-1); if (last && t0 - last[1] < 1e-6) last[1] = t1; else out.push([t0, t1]); }
  return out.map(([a, b]) => [a, b, a > 0, b < 1]);
}

/** roadY: the deck heights of this tile's roads, or a function that works them out (asked only when a raised road meets a wall). Yields now and then. */
export function* passageSteps(tile, roadY, ground = () => 0) {
  const a = tile.arrays, N = a.b_n?.length ?? 0, P = a.r_class?.length ?? 0; if (!N || !P) return tile;
  const box = new Float32Array(N * 4), off = new Uint32Array(N + 1), grid = new Map(); let k = 0;
  for (let j = 0; j < N; j++) { off[j] = k; let x = a.b_anchor[2 * j], z = a.b_anchor[2 * j + 1], l = 1e9, t = 1e9, r = -1e9, b = -1e9; for (let q = 0; q < a.b_n[j]; q++, k++) { x += a.b_v[2 * k]; z += a.b_v[2 * k + 1]; if (x < l) l = x; if (x > r) r = x; if (z < t) t = z; if (z > b) b = z; }
    box.set([l / 10, t / 10, r / 10, b / 10], 4 * j); for (let u = Math.floor(l / 10 / CELL); u <= Math.floor(r / 10 / CELL); u++) for (let v = Math.floor(t / 10 / CELL); v <= Math.floor(b / 10 / CELL); v++) { const c = u * 65537 + v, g = grid.get(c); if (g) g.push(j); else grid.set(c, [j]); } if ((j & 511) === 511) yield; }
  off[N] = k; const holesOf = holeRecords(a), rings = new Map(), ringOf = (j) => { let g = rings.get(j); if (g) return g; const o = []; let x = a.b_anchor[2 * j], z = a.b_anchor[2 * j + 1]; for (let q = off[j]; q < off[j + 1]; q++) { x += a.b_v[2 * q]; z += a.b_v[2 * q + 1]; o.push(x / 10, z / 10); } g = { o, h: (holesOf.get(j) ?? []).map((h) => Array.from(h, (v) => v / 10)) }; rings.set(j, g); return g; };
  const rv = a.r_v, vs = a.r_vstart, hits = new Map(), stamp = new Int32Array(N).fill(-1); let id = 0;
  for (let p = 0; p < P; p++) { const c = a.r_class[p], f = a.r_flag?.[p] ?? 0; if (c > 6 || f === 2 || a.r_layer?.[p] < 0) continue;
    for (let v = vs[p]; v + 1 < vs[p + 1]; v++) { if ((++id & 255) === 0) yield; const ax = rv[2 * v], az = rv[2 * v + 1], bx = rv[2 * v + 2], bz = rv[2 * v + 3], x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz);
      for (let u = Math.floor(x0 / CELL); u <= Math.floor(x1 / CELL); u++) for (let w = Math.floor(z0 / CELL); w <= Math.floor(z1 / CELL); w++) for (const j of grid.get(u * 65537 + w) ?? []) { if (stamp[j] === id) continue; stamp[j] = id; const q = 4 * j; if (x1 < box[q] || x0 > box[q + 2] || z1 < box[q + 1] || z0 > box[q + 3] || a.b_minh[j] >= (f === 1 ? 300 : 40)) continue;
        const g = ringOf(j); for (const [t0, t1, i, o] of inside(g.o, g.h, ax, az, bx, bz)) (hits.get(j) ?? hits.set(j, []).get(j)).push({ p, v, t0, t1, i, o, up: f === 1, L: Math.hypot(bx - ax, bz - az) * (t1 - t0) }); } } }
  if (!hits.size) return tile;
  let Y = null; const cuts = new Map();
  for (const [j, all] of hits) {
    yield; const g = ringOf(j), cx = (box[4 * j] + box[4 * j + 2]) / 2, cz = (box[4 * j + 1] + box[4 * j + 3]) / 2, G = Math.max(0, ground(cx, cz)), H = a.b_h[j] / 10, M = a.b_minh[j] / 10;
    let rows = all; if (rows.some((q) => q.up)) { Y ??= typeof roadY === 'function' ? roadY() : roadY; if (!Y) rows = rows.filter((q) => !q.up); }
    for (const q of rows) { const at = (t) => { const x = rv[2 * q.v] + (rv[2 * q.v + 2] - rv[2 * q.v]) * t, z = rv[2 * q.v + 1] + (rv[2 * q.v + 3] - rv[2 * q.v + 1]) * t; return (q.up ? Y[q.v] + (Y[q.v + 1] - Y[q.v]) * t : Math.max(0, ground(x, z))) - G; }; q.y0 = Math.min(at(q.t0), at(q.t1)); q.y1 = Math.max(at(q.t0), at(q.t1)); }
    rows = rows.filter((q) => q.y0 < H - 0.3 && q.y1 + 3.6 > M); if (!rows.length) continue; // over the roof, or under a raised part
    // pieces that touch inside the walls are one way through; it must come out twice, or it is a garage ramp or a yard, not a passage
    const node = new Map(), root = (q) => (q.r === q ? q : (q.r = root(q.r))); for (const q of rows) q.r = q;
    for (const q of rows) for (const e of [0, 1]) { if (e ? q.o : q.i) continue; const n = q.v + e, key = Math.round(rv[2 * n] * 4) + ',' + Math.round(rv[2 * n + 1] * 4), o = node.get(key); if (o) root(q).r = root(o); else node.set(key, q); }
    const sum = new Map(); for (const q of rows) { const r = root(q), s = sum.get(r) ?? sum.set(r, { out: 0, L: 0, up: false }).get(r); s.out += q.i + q.o; s.L += q.L; s.up ||= q.up; }
    rows = rows.filter((q) => { const s = sum.get(root(q)); return s.L > 2.5 && (s.out >= 2 || s.up); }); if (!rows.length) continue;
    const way = rows.map((q) => { const w = halfWidth(a, q.p) + (q.up ? 1 : 0.5), ax = rv[2 * q.v], az = rv[2 * q.v + 1], dx = rv[2 * q.v + 2] - ax, dz = rv[2 * q.v + 3] - az, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, s0 = q.t0 * l - (q.i ? w + 2 : w * 0.4), s1 = q.t1 * l + (q.o ? w + 2 : w * 0.4), c = (s, m) => [Math.round((ax + ux * s - uz * m) * 10), Math.round((az + uz * s + ux * m) * 10)]; const r = [c(s0, -w), c(s1, -w), c(s1, w), c(s0, w)]; return [[...r, r[0]]]; });
    const pair = (r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([Math.round(r[i] * 10), Math.round(r[i + 1] * 10)]); o.push(o[0]); return o; }, body = [pair(g.o), ...g.h.map(pair)];
    const tidy = (mp, least) => mp.map((poly) => poly.map((r) => { const o = []; for (const [x, z] of r) { const q = [Math.round(x), Math.round(z)], l = o.at(-1); if (!l || l[0] !== q[0] || l[1] !== q[1]) o.push(q); } if (o.length > 1 && o[0][0] === o.at(-1)[0] && o[0][1] === o.at(-1)[1]) o.pop(); return o; })).filter((poly) => poly[0].length >= 3 && area(poly[0]) >= least * 100).map((poly) => [poly[0], ...poly.slice(1).filter((r) => r.length >= 3 && area(r) > 200)]).sort((x, y) => area(y[0]) - area(x[0]));
    try {
      const lane = clip.union(way[0], ...way.slice(1)), sides = tidy(clip.difference(body, lane), 12);
      const top = Math.max(...rows.map((q) => q.y1)) + 5.2, out = sides.map((poly) => [poly, a.b_h[j], a.b_minh[j]]);
      if (sides.length > 1 && H - Math.max(top, M) > 2.6) for (const q of tidy(clip.intersection(body, lane), 6)) out.push([q, a.b_h[j], Math.round(Math.max(top, M) * 10)]);
      // what stands under the deck stays, as tall as the deck allows: in steps, the lowest road first, so nothing pokes through a ramp
      const steps = new Map(); rows.forEach((q, n) => { const h = q.up ? Math.floor((q.y0 - 1.5) / 1.2) * 1.2 : 0; (steps.get(h) ?? steps.set(h, []).get(h)).push(way[n]); }); let done = null;
      for (const h of [...steps.keys()].sort((x, y) => x - y)) { const w = steps.get(h), u = clip.union(w[0], ...w.slice(1)); if (h - M > (sides.length ? 2.8 : 0.6)) for (const q of tidy(done ? clip.difference(clip.intersection(body, u), done) : clip.intersection(body, u), 10)) out.push([q, Math.round(Math.min(h, H) * 10), a.b_minh[j]]); done = done ? clip.union(done, u) : u; }
      if (!out.length) continue; // the road is wider than the house and hardly above it: leave it as mapped
      if (out.some(([poly]) => poly[0].length > 255 || poly.some((r) => r.length > 255))) continue; cuts.set(j, out);
    } catch { /* an outline that folds over itself: leave the building as mapped */ }
  }
  if (!cuts.size) return tile; yield;
  const extra = []; for (const [j, out] of cuts) for (let q = 1; q < out.length; q++) extra.push([j, q, out[q]]);
  const M = N + extra.length, b_anchor = new Int32Array(M * 2), b_h = new Uint16Array(M), b_minh = new Uint16Array(M), b_col = new Uint32Array(M), b_n = new Uint8Array(M), v = [], keys = tile.keys.slice(), owner = [], hn = [], hv = [], kin = [], b_id = a.b_id ? new Float64Array(M) : null; if (b_id) b_id.set(a.b_id);
  const lay = (at, j, [poly, h, m]) => { const r = poly[0]; let [x, z] = r[0]; b_anchor[2 * at] = x; b_anchor[2 * at + 1] = z; for (const q of r) { v.push(q[0] - x, q[1] - z); [x, z] = q; } b_n[at] = r.length; b_h[at] = h; b_minh[at] = m; b_col[at] = a.b_col?.[j] ?? 0; for (const h of poly.slice(1)) { owner.push(at); hn.push(h.length); hv.push(...h.flat()); } kin.push(at, Math.round((box[4 * j] + box[4 * j + 2]) * 5), Math.round((box[4 * j + 1] + box[4 * j + 3]) * 5)); };
  for (let j = 0; j < N; j++) { const c = cuts.get(j); if (c) { lay(j, j, c[0]); continue; } b_anchor[2 * j] = a.b_anchor[2 * j]; b_anchor[2 * j + 1] = a.b_anchor[2 * j + 1]; b_h[j] = a.b_h[j]; b_minh[j] = a.b_minh[j]; b_col[j] = a.b_col?.[j] ?? 0; b_n[j] = a.b_n[j]; for (let q = 2 * off[j]; q < 2 * off[j + 1]; q++) v.push(a.b_v[q]); for (const h of holesOf.get(j) ?? []) { owner.push(j); hn.push(h.length / 2); hv.push(...h); } if ((j & 1023) === 1023) yield; }
  extra.forEach(([j, q, piece], e) => { lay(N + e, j, piece); keys.push(tile.keys[j] + '#' + q); });
  return { ...tile, keys, passages: cuts.size, stats: { ...tile.stats, buildings: M }, arrays: { ...a, b_anchor, b_h, b_minh, b_col, b_n, b_v: Int16Array.from(v), ...(b_id ? { b_id } : {}), ...holeArrays(owner, hn, hv), b_kin: Int32Array.from(kin) } };
}
export function openPassages(tile, roadY, ground) { const it = passageSteps(tile, roadY, ground); let r; do { r = it.next(); } while (!r.done); return r.value; }
/** The same, a few milliseconds at a time, so the frame rate does not notice. */
export async function openPassagesSoon(tile, roadY, ground, budget = 3) { const it = passageSteps(tile, roadY, ground); let end = performance.now() + budget; for (;;) { const r = it.next(); if (r.done) return r.value; if (performance.now() > end) { await new Promise((f) => setTimeout(f, 0)); end = performance.now() + budget; } } }
