// Surveyed building shapes laid over the map's footprints. A part is one surveyed building: { x, z, h, tri, g, use } with triangles in metres from (x, z) and its foot.
/** Height of a part's surface over a point, or -1 where it has none. */
export function partAt(p, x, z) { const g = p.g, i = Math.floor((x - p.x - g.x0) / g.s), j = Math.floor((z - p.z - g.z0) / g.s); return i < 0 || j < 0 || i >= g.w || j >= g.d ? -1 : g.y[j * g.w + i]; }
export function exactAt(e, x, z) { let y = -1; for (const p of e.parts) y = Math.max(y, partAt(p, x, z)); return y; }
/** First hit of a ray (world x, z; y from the building's foot) on the shape: { t, nx, ny, nz } or null. */
export function rayExact(e, ax, ay, az, dx, dy, dz, max) {
  let best = max, hit = null; for (const p of e.parts) {
    const ox = ax - p.x, oz = az - p.z, g = p.g; let a = 0, b = best; for (const [o, d, lo, hi] of [[ox, dx, g.x0 - 0.1, g.x0 + g.w * g.s + 0.1], [ay, dy, -3, p.h + 0.1], [oz, dz, g.z0 - 0.1, g.z0 + g.d * g.s + 0.1]]) { if (Math.abs(d) < 1e-12) { if (o < lo || o > hi) { a = 1; b = 0; } continue; } let t0 = (lo - o) / d, t1 = (hi - o) / d; if (t0 > t1) [t0, t1] = [t1, t0]; a = Math.max(a, t0); b = Math.min(b, t1); } if (a > b) continue;
    const T = p.tri; for (let i = 0; i < T.length; i += 9) {
      const X = T[i], Y = T[i + 1], Z = T[i + 2], ux = T[i + 3] - X, uy = T[i + 4] - Y, uz = T[i + 5] - Z, vx = T[i + 6] - X, vy = T[i + 7] - Y, vz = T[i + 8] - Z, px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, D = ux * px + uy * py + uz * pz; if (Math.abs(D) < 1e-12) continue;
      const sx = ox - X, sy = ay - Y, sz = oz - Z, u = (sx * px + sy * py + sz * pz) / D; if (u < 0 || u > 1) continue; const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (dx * qx + dy * qy + dz * qz) / D; if (v < 0 || u + v > 1) continue; const t = (vx * qx + vy * qy + vz * qz) / D; if (t < 0 || t >= best) continue;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const n = Math.hypot(nx, ny, nz) || 1, f = nx * dx + ny * dy + nz * dz > 0 ? -1 / n : 1 / n; best = t; hit = { t, nx: nx * f, ny: ny * f, nz: nz * f }; } }
  return hit;
}
/** Which map buildings a surveyed building stands on: { cells, votes: Map(id -> cells) }. at(x, z) lists the ids of the footprints over a point. */
export function footing(p, at) { const g = p.g, votes = new Map(); let cells = 0; for (let j = 0; j < g.d; j++) for (let i = 0; i < g.w; i++) { if (g.y[j * g.w + i] < 0) continue; cells++; for (const k of at(p.x + g.x0 + (i + 0.5) * g.s, p.z + g.z0 + (j + 0.5) * g.s)) votes.set(k, (votes.get(k) ?? 0) + 1); } return { cells, votes }; }
/**
 * Pair surveyed buildings with the map's. area(id): footprint in m2; upper(id): a part of a building that starts above the ground.
 * Returns { on: Map(id -> parts), gone: ids the survey covers with something else, extra: parts the map has no building for }.
 */
/** The same, a few buildings at a time: matching a block of Manhattan in one go stopped the picture for 70 ms. */
export function pair(...a) { const it = pairSteps(...a); let r; do r = it.next(); while (!r.done); return r.value; }
export function* pairSteps(parts, at, area, upper = () => false) {
  const on = new Map(), extra = [], cover = new Map(), F = []; let n_ = 0; for (const p of parts) { if (++n_ % 4 === 0) yield; const { cells, votes } = footing(p, at), s2 = p.g.s * p.g.s; if (!cells) continue; F.push([p, cells, votes, s2]); for (const [i, n] of votes) cover.set(i, (cover.get(i) ?? 0) + n * s2); }
  // a big map outline that only a shed fell inside keeps its own shape; where the map stacks outlines, the closest fit takes the survey
  for (const [p, cells, votes, s2] of F) { let best = -1, most = 0, small = 0, any = 0; for (const [i, n] of votes) { if (upper(i)) continue; any += n; const a = area(i); if (cover.get(i) < a * 0.35) continue; if (n > most * 1.05 || (n > most * 0.95 && a < small)) { most = Math.max(most, n); best = i; small = a; } } if (best >= 0 && (most > cells * 0.3 || most * s2 > small * 0.5)) { const l = on.get(best); if (l) l.push(p); else on.set(best, [p]); } else if (any < cells * 0.25) extra.push(p); }
  const gone = []; for (const [i, c] of cover) if (!on.has(i) && c > area(i) * 0.55) gone.push(i); return { on, gone, extra };
}
/** Outline for a surveyed building the map lacks: the hull of what it covers, [x, z, ...] in world metres. */
export function outline(p) {
  const P = []; for (let i = 0; i < p.tri.length; i += 3) P.push([p.tri[i] + p.x, p.tri[i + 2] + p.z]); P.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = (L) => { const h = []; for (const q of L) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (q[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (q[0] - h.at(-2)[0]) <= 0.02) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(P), ...half(P.reverse())].slice(0, 200).flat();
}
/** Building arrays for the index (sim/buildings.js) out of outlines and heights. */
export function blockOf(list) {
  const N = list.length, anchor = new Int32Array(N * 2), h = new Uint16Array(N), n = new Uint8Array(N), v = []; list.forEach((p, k) => { const o = outline(p), ax = Math.round(o[0] * 10), az = Math.round(o[1] * 10); anchor[2 * k] = ax; anchor[2 * k + 1] = az; h[k] = Math.round(p.h * 10); n[k] = o.length / 2; let x = ax, z = az; for (let i = 0; i < o.length; i += 2) { const X = Math.round(o[i] * 10), Z = Math.round(o[i + 1] * 10); v.push(X - x, Z - z); x = X; z = Z; } });
  return { b_anchor: anchor, b_h: h, b_minh: new Uint16Array(N), b_col: new Uint32Array(N), b_id: new Float64Array(N), b_n: n, b_v: Int16Array.from(v) };
}
