// Pure geometry builders for the city (typed arrays out, no THREE): buildings, road ribbons, draped polygons.
// All positions are written relative to a cell center (cx, cz) so Float32 stays precise far from the origin.
import earcut from 'earcut';

export const CELL = 1024;
const ROAD_W = { 1: 16, 2: 11, 3: 9, 4: 7.5, 5: 6, 7: 3.6, 9: 1.9, 8: 2.8, 10: 12 };
const ROAD_C = { 1: [46, 46, 50], 2: [50, 50, 54], 3: [54, 54, 58], 4: [58, 58, 62], 5: [62, 62, 65], 7: [102, 88, 67], 9: [115, 101, 81], 8: [74, 66, 60], 10: [98, 84, 68] };
const PARK_C = [[64, 112, 52], [78, 128, 60], [38, 84, 44], [214, 196, 150]]; // park, grass, wood, sand
const WATER_C = [22, 74, 112];

const hash = (a) => { let h = (a | 0) * 2654435761 >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };

// ---------- 2D helpers ----------
/** Sutherland–Hodgman clip of a flat [x,z,...] ring to an axis-aligned window. */
export function clipRing(ring, x0, z0, x1, z1) {
  let pts = Array.from(ring);
  const pass = (inside, inter) => {
    const out = [];
    const n = pts.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + n - 1) % n;
      const ax = pts[2 * j], az = pts[2 * j + 1], bx = pts[2 * i], bz = pts[2 * i + 1];
      const ia = inside(ax, az), ib = inside(bx, bz);
      if (ib) { if (!ia) out.push(...inter(ax, az, bx, bz)); out.push(bx, bz); } else if (ia) out.push(...inter(ax, az, bx, bz));
    }
    pts = out;
  };
  pass((x) => x >= x0, (ax, az, bx, bz) => [x0, az + ((bz - az) * (x0 - ax)) / (bx - ax)]);
  if (pts.length >= 6) pass((x) => x <= x1, (ax, az, bx, bz) => [x1, az + ((bz - az) * (x1 - ax)) / (bx - ax)]);
  if (pts.length >= 6) pass((x, z) => z >= z0, (ax, az, bx, bz) => [ax + ((bx - ax) * (z0 - az)) / (bz - az), z0]);
  if (pts.length >= 6) pass((x, z) => z <= z1, (ax, az, bx, bz) => [ax + ((bx - ax) * (z1 - az)) / (bz - az), z1]);
  return pts.length >= 6 ? pts : [];
}

/** Split triangles (6 floats each) at their longest edge until every edge <= maxEdge. */
export function tessellate(tris, maxEdge) {
  const out = [];
  const stack = [];
  for (let i = 0; i < tris.length; i += 6) stack.push([tris[i], tris[i + 1], tris[i + 2], tris[i + 3], tris[i + 4], tris[i + 5]]);
  const m2 = maxEdge * maxEdge;
  while (stack.length) {
    const t = stack.pop();
    const e = [
      (t[2] - t[0]) ** 2 + (t[3] - t[1]) ** 2,
      (t[4] - t[2]) ** 2 + (t[5] - t[3]) ** 2,
      (t[0] - t[4]) ** 2 + (t[1] - t[5]) ** 2,
    ];
    const k = e[0] >= e[1] && e[0] >= e[2] ? 0 : e[1] >= e[2] ? 1 : 2;
    if (e[k] <= m2) { out.push(...t); continue; }
    // longest edge is between vertex k and k+1; apex is k+2
    const a = k, b = (k + 1) % 3, c = (k + 2) % 3;
    const ax = t[2 * a], az = t[2 * a + 1], bx = t[2 * b], bz = t[2 * b + 1], cx = t[2 * c], cz = t[2 * c + 1];
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    stack.push([ax, az, mx, mz, cx, cz], [mx, mz, bx, bz, cx, cz]);
  }
  return Float32Array.from(out);
}

// ---------- buildings ----------
export function paletteColor(i, h, col) {
  if (col) {
    let r = (col >> 16) & 255, g = (col >> 8) & 255, b = col & 255;
    const l = (r + g + b) / 3; // tame extremes: pure white/black OSM tags look wrong under flat shading
    const k = l > 215 ? 215 / l : l < 55 ? 1 + (55 - l) / 55 : 1;
    return [Math.min(255, r * k), Math.min(255, g * k), Math.min(255, b * k)];
  }
  const u = hash(i * 3 + 1), v = hash(i * 7 + 5);
  const lerp = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t);
  let p;
  if (h < 25) p = [[140, 78, 62], [118, 92, 76], [168, 148, 118], [140, 140, 138], [198, 188, 162]][(u * 5) | 0];
  else if (h < 90) p = [[158, 158, 162], [184, 168, 142], [128, 76, 64], [108, 134, 158], [172, 166, 156]][(u * 5) | 0];
  else p = [[96, 132, 168], [140, 152, 168], [56, 76, 102], [196, 188, 168], [110, 124, 138]][(u * 5) | 0];
  return lerp(p, [p[1], p[2], p[0]], v * 0.18);
}

/** Extruded footprints for the given building ids. Output is indexed, shared top/bottom rings (flat shading uses derivatives). */
// Roof colours: asphalt shingles across most of the US; clay and concrete tile in the hot south (Florida, the Gulf, the Southwest)
const SHINGLE = [[74, 74, 76], [58, 60, 64], [90, 70, 54], [107, 102, 96], [77, 85, 96], [62, 52, 46]], TILE = [[166, 90, 60], [184, 111, 74], [196, 160, 120], [150, 76, 54]];
const hashB = (i) => { const s = Math.sin(i * 12.9898) * 43758.5453; return s - Math.floor(s); };
/** Style of a building from what is known about it (inferred: the map has no architecture data). 0 general, 1 warehouse or factory, 2 house. */
export function styleOf(h, area) { return area > 2500 && h < 16 ? 1 : h <= 12 && area >= 35 && area <= 420 ? 2 : 0; }

export function buildBuildings(index, ids, { cx, cz, lat = 40 }) {
  let maxV = 0, maxI = 0;
  for (const i of ids) {
    const n = index.vn[i];
    if (!index.alive[i] || n < 3) continue;
    maxV += 4 * n + 12; maxI += 18 * n + 3 * (n - 2) + 24; // room for a pitched or hipped roof
  }
  const pos = new Float32Array(maxV * 3), col = new Uint8Array(maxV * 3), idx = new Uint32Array(maxI), bh = new Float32Array(maxV * 3); // bh: building base y, height and style, for facades and roofs
  const ranges = new Uint32Array(ids.length * 2);
  let nv = 0, ni = 0;
  const ring = [];
  for (let k = 0; k < ids.length; k++) {
    const i = ids[k];
    const o = index.vo[i], n = index.vn[i];
    if (!index.alive[i] || n < 3) continue;
    const start = ni;
    const top = index.top[i], bot = index.bot[i];
    // footprint box, to decide on a pitched roof: houses whose footprint is close to a rectangle get a gable along their long side
    let area0 = 0; for (let j = 0; j < n; j++) { const a = 2 * (o + j), b = 2 * (o + ((j + 1) % n)); area0 += index.xz[a] * index.xz[b + 1] - index.xz[b] * index.xz[a + 1]; } area0 = Math.abs(area0) / 2;
    const style = styleOf(top - bot, area0);
    let gable = null, hip = null;
    if (style === 2) {
      let mx = 0, mz = 0; for (let j = 0; j < n; j++) { mx += index.xz[2 * (o + j)]; mz += index.xz[2 * (o + j) + 1]; } mx /= n; mz /= n;
      let sxx = 0, szz = 0, sxz = 0; for (let j = 0; j < n; j++) { const dx = index.xz[2 * (o + j)] - mx, dz = index.xz[2 * (o + j) + 1] - mz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
      const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(ang), uz = Math.sin(ang);
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (let j = 0; j < n; j++) { const dx = index.xz[2 * (o + j)] - mx, dz = index.xz[2 * (o + j) + 1] - mz, u = dx * ux + dz * uz, v = -dx * uz + dz * ux; a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
      const fill = area0 / ((a1 - a0) * (b1 - b0));
      if (fill <= 0.82 && fill > 0.45) { // not a rectangle (L-shapes, garages, porches): a hipped roof rising from every wall to a smaller copy of the outline
        const rh = Math.min(Math.tan(0.5) * (b1 - b0) * 0.4, (top - bot) * 0.4);
        if (rh > 0.8) hip = { rh, mx: mx - cx, mz: mz - cz, k: 0.3, col: (lat < 31.5 && hashB(i) < 0.6 ? TILE : SHINGLE)[Math.floor(hashB(i + 7) * 6) % (lat < 31.5 && hashB(i) < 0.6 ? TILE : SHINGLE).length] };
      }
      if (fill > 0.82) {
        const halfShort = (b1 - b0) / 2, rh = Math.min(Math.tan(0.55) * halfShort, (top - bot) * 0.45); // a pitch of about 30 degrees
        const c = (u, v) => [mx + ux * u - uz * v - cx, mz + uz * u + ux * v - cz];
        gable = { rh, corners: [c(a0, b0), c(a1, b0), c(a1, b1), c(a0, b1)], ridge: [c(a0, (b0 + b1) / 2), c(a1, (b0 + b1) / 2)], col: (lat < 31.5 && hashB(i) < 0.6 ? TILE : SHINGLE)[Math.floor(hashB(i + 7) * 6) % (lat < 31.5 ? 4 : 6)] };
      }
    }
    const wallTop = gable ? top - gable.rh : hip ? top - hip.rh : top;
    const [r, g, b] = paletteColor(i, top - bot, index.col[i]);
    ring.length = 0;
    let S = 0;
    for (let j = 0; j < n; j++) {
      const x = index.xz[2 * (o + j)] - cx, z = index.xz[2 * (o + j) + 1] - cz;
      ring.push(x, z);
      const x2 = index.xz[2 * (o + ((j + 1) % n))] - cx, z2 = index.xz[2 * (o + ((j + 1) % n)) + 1] - cz;
      S += x * z2 - x2 * z;
      const vb = nv + j, vt = nv + n + j;
      pos[3 * vb] = x; pos[3 * vb + 1] = bot; pos[3 * vb + 2] = z;
      pos[3 * vt] = x; pos[3 * vt + 1] = wallTop; pos[3 * vt + 2] = z;
      col[3 * vb] = r * 0.72; col[3 * vb + 1] = g * 0.72; col[3 * vb + 2] = b * 0.72;
      col[3 * vt] = r; col[3 * vt + 1] = g; col[3 * vt + 2] = b;
      bh[3 * vb] = bh[3 * vt] = bot; bh[3 * vb + 1] = bh[3 * vt + 1] = top - bot; bh[3 * vb + 2] = bh[3 * vt + 2] = style;
    }
    for (let j = 0; j < n; j++) {
      const j2 = (j + 1) % n;
      const b0 = nv + j, b1 = nv + j2, t0 = nv + n + j, t1 = nv + n + j2;
      if (S < 0) { idx[ni++] = b0; idx[ni++] = b1; idx[ni++] = t1; idx[ni++] = b0; idx[ni++] = t1; idx[ni++] = t0; }
      else { idx[ni++] = b0; idx[ni++] = t1; idx[ni++] = b1; idx[ni++] = b0; idx[ni++] = t0; idx[ni++] = t1; }
    }
    if (gable) { // the roof: two slopes up to the ridge, and a gable triangle at each end in the wall colour
      const e = wallTop, t = top, [p0, p1, p2, p3] = gable.corners, [r0, r1] = gable.ridge, rc = gable.col;
      const V = (p, y, c) => { const k = nv + 2 * n + (V.k = (V.k || 0) + 1) - 1; pos[3 * k] = p[0]; pos[3 * k + 1] = y; pos[3 * k + 2] = p[1]; col[3 * k] = c[0]; col[3 * k + 1] = c[1]; col[3 * k + 2] = c[2]; bh[3 * k] = bot; bh[3 * k + 1] = top - bot; bh[3 * k + 2] = 2; return k; };
      const q0 = V(p0, e, rc), q1 = V(p1, e, rc), q2 = V(p2, e, rc), q3 = V(p3, e, rc), s0 = V(r0, t, rc), s1 = V(r1, t, rc);
      const w = [r, g, b], g0 = V(p0, e, w), g3 = V(p3, e, w), gs0 = V(r0, t, w), g1 = V(p1, e, w), g2 = V(p2, e, w), gs1 = V(r1, t, w);
      const quad = (a, b2, c2, d2) => { idx[ni++] = a; idx[ni++] = b2; idx[ni++] = c2; idx[ni++] = a; idx[ni++] = c2; idx[ni++] = d2; idx[ni++] = a; idx[ni++] = c2; idx[ni++] = b2; idx[ni++] = a; idx[ni++] = d2; idx[ni++] = c2; }; // both windings: no gaps whichever way the footprint runs
      quad(q0, q1, s1, s0); quad(q3, q2, s1, s0);
      idx[ni++] = g0; idx[ni++] = g3; idx[ni++] = gs0; idx[ni++] = g0; idx[ni++] = gs0; idx[ni++] = g3;
      idx[ni++] = g1; idx[ni++] = g2; idx[ni++] = gs1; idx[ni++] = g1; idx[ni++] = gs1; idx[ni++] = g2;
      ranges[2 * k] = start; ranges[2 * k + 1] = ni - start;
      nv += 2 * n + V.k;
      continue;
    }
    if (hip) { // slopes from the wall tops up to the inner outline, then a small flat cap
      const rc = hip.col, base = nv + 2 * n;
      for (let j = 0; j < n; j++) {
        const x = ring[2 * j], z = ring[2 * j + 1], ix = hip.mx + (x - hip.mx) * hip.k, iz = hip.mz + (z - hip.mz) * hip.k;
        for (const [k2, px, py, pz] of [[base + j, x, wallTop, z], [base + n + j, ix, top, iz]]) { pos[3 * k2] = px; pos[3 * k2 + 1] = py; pos[3 * k2 + 2] = pz; col[3 * k2] = rc[0]; col[3 * k2 + 1] = rc[1]; col[3 * k2 + 2] = rc[2]; bh[3 * k2] = bot; bh[3 * k2 + 1] = top - bot; bh[3 * k2 + 2] = style; }
      }
      for (let j = 0; j < n; j++) {
        const j2 = (j + 1) % n, a = base + j, b2 = base + j2, c2 = base + n + j2, d2 = base + n + j;
        idx[ni++] = a; idx[ni++] = b2; idx[ni++] = c2; idx[ni++] = a; idx[ni++] = c2; idx[ni++] = d2; idx[ni++] = a; idx[ni++] = c2; idx[ni++] = b2; idx[ni++] = a; idx[ni++] = d2; idx[ni++] = c2; // both windings, like the gable
      }
      const tri = earcut(ring, null, 2); // same triangles as the full outline, on the shrunken copy
      for (let t = 0; t < tri.length; t += 3) {
        let a = tri[t], bb = tri[t + 1], c = tri[t + 2];
        const ux = ring[2 * bb] - ring[2 * a], uz = ring[2 * bb + 1] - ring[2 * a + 1], vx = ring[2 * c] - ring[2 * a], vz = ring[2 * c + 1] - ring[2 * a + 1];
        if (uz * vx - ux * vz < 0) { const tmp = bb; bb = c; c = tmp; }
        idx[ni++] = base + n + a; idx[ni++] = base + n + bb; idx[ni++] = base + n + c;
      }
      ranges[2 * k] = start; ranges[2 * k + 1] = ni - start;
      nv += 4 * n;
      continue;
    }
    const tri = earcut(ring, null, 2);
    for (let t = 0; t < tri.length; t += 3) {
      let a = tri[t], bb = tri[t + 1], c = tri[t + 2];
      const ux = ring[2 * bb] - ring[2 * a], uz = ring[2 * bb + 1] - ring[2 * a + 1];
      const vx = ring[2 * c] - ring[2 * a], vz = ring[2 * c + 1] - ring[2 * a + 1];
      if (uz * vx - ux * vz < 0) { const tmp = bb; bb = c; c = tmp; }
      idx[ni++] = nv + n + a; idx[ni++] = nv + n + bb; idx[ni++] = nv + n + c;
    }
    ranges[2 * k] = start; ranges[2 * k + 1] = ni - start;
    nv += 2 * n;
  }
  return { pos: pos.slice(0, nv * 3), col: col.slice(0, nv * 3), idx: idx.slice(0, ni), ranges, bh: bh.slice(0, nv * 3) };
}

// ---------- roads, bridges, bucketing ----------
const keyOf = (ix, iz) => `${ix},${iz}`;

/** Join bridge polylines that share endpoints into chains, ordered end to end. */
export function chainBridges(arrays) {
  const { r_flag: flag, r_vstart: vs, r_v: rv } = arrays;
  const P = flag.length;
  const q = (x, z) => `${Math.round(x * 2)},${Math.round(z * 2)}`;
  const ends = new Map(); // key -> [poly ids]
  const bridges = [];
  for (let p = 0; p < P; p++) {
    if (flag[p] !== 1) continue;
    bridges.push(p);
    for (const v of [vs[p], vs[p + 1] - 1]) { const k = q(rv[2 * v], rv[2 * v + 1]); (ends.get(k) ?? ends.set(k, []).get(k)).push(p); }
  }
  const seen = new Set();
  const chains = [];
  const walk = (p0, startAtFirst) => {
    const ids = [], s = [];
    let p = p0, forward = startAtFirst, acc = 0, lx = 0, lz = 0, first = true;
    for (;;) {
      seen.add(p);
      const a = vs[p], b = vs[p + 1];
      const order = []; for (let v = a; v < b; v++) order.push(v);
      if (!forward) order.reverse();
      for (const v of order) {
        const x = rv[2 * v], z = rv[2 * v + 1];
        if (!first) acc += Math.hypot(x - lx, z - lz);
        first = false; lx = x; lz = z;
        ids.push(v); s.push(acc);
      }
      const endV = order[order.length - 1];
      const nexts = (ends.get(q(rv[2 * endV], rv[2 * endV + 1])) || []).filter((c) => c !== p && !seen.has(c));
      if (nexts.length !== 1) break;
      const c = nexts[0];
      forward = q(rv[2 * vs[c]], rv[2 * vs[c] + 1]) === q(rv[2 * endV], rv[2 * endV + 1]);
      p = c;
    }
    const xz = new Float32Array(ids.length * 2);
    ids.forEach((v, k) => { xz[2 * k] = rv[2 * v]; xz[2 * k + 1] = rv[2 * v + 1]; });
    chains.push({ ids, s: Float32Array.from(s), len: acc, xz });
  };
  for (const p of bridges) { // chain ends first
    if (seen.has(p)) continue;
    const kA = q(rv[2 * vs[p]], rv[2 * vs[p] + 1]), kB = q(rv[2 * (vs[p + 1] - 1)], rv[2 * (vs[p + 1] - 1) + 1]);
    if (ends.get(kA).length === 1) walk(p, true);
    else if (ends.get(kB).length === 1) walk(p, false);
  }
  for (const p of bridges) if (!seen.has(p)) walk(p, true); // loops / junctions
  return chains;
}

/** Deck height per chain vertex: ground at both ends plus an arch that scales with the span. */
export function bridgeProfile(chain, groundAt) {
  const n = chain.ids.length;
  const y = new Float32Array(n);
  const L = Math.max(chain.len, 1);
  const g = (k) => Math.max(0, groundAt(chain.xz[2 * k], chain.xz[2 * k + 1])) + 0.22;
  const y0 = g(0), y1 = g(n - 1);
  const peak = Math.min(45, Math.max(4, L * 0.03));
  for (let k = 0; k < n; k++) {
    const u = chain.s[k] / L;
    y[k] = y0 + (y1 - y0) * u + peak * Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.8);
  }
  return y;
}

/** Spatial buckets (1024 m cells): road segments, water polygons, park polygons. Also caches bridge chains. */
export function bucketCells(arrays) {
  const { r_class: cls, r_vstart: vs, r_v: rv } = arrays;
  const roads = new Map();
  const add = (map, key, val) => { const a = map.get(key); if (a) a.push(val); else map.set(key, [val]); };
  for (let p = 0; p < cls.length; p++) {
    for (let v = vs[p]; v + 1 < vs[p + 1]; v++) {
      const mx = (rv[2 * v] + rv[2 * v + 2]) / 2, mz = (rv[2 * v + 1] + rv[2 * v + 3]) / 2;
      add(roads, keyOf(Math.floor(mx / CELL), Math.floor(mz / CELL)), v);
    }
  }
  const polyBuckets = (prefix) => {
    const m = new Map();
    const poly = arrays[prefix + '_poly'], ringS = arrays[prefix + '_ring'], pv = arrays[prefix + '_v'];
    for (let k = 0; k < poly.length - 1; k++) {
      const r = poly[k];
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let v = ringS[r]; v < ringS[r + 1]; v++) { const x = pv[2 * v], z = pv[2 * v + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      for (let iz = Math.floor(z0 / CELL); iz <= Math.floor(z1 / CELL); iz++) for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++) add(m, keyOf(ix, iz), k);
    }
    return m;
  };
  let roadYCache = null;
  const chains = chainBridges(arrays);
  return {
    roads, chains,
    water: polyBuckets('w'), parks: polyBuckets('p'),
    roadY(groundAt) {
      if (roadYCache) return roadYCache;
      const nV = rv.length / 2;
      const y = new Float32Array(nV);
      for (let v = 0; v < nV; v++) y[v] = Math.max(0, groundAt(rv[2 * v], rv[2 * v + 1])) + 0.22;
      for (const c of chains) { const prof = bridgeProfile(c, groundAt); c.ids.forEach((v, k) => { y[v] = prof[k]; }); }
      roadYCache = y;
      return y;
    },
  };
}

/** Road surface height per vertex for one tile's roads: ground plus bridge decks arched over their span. */
export function roadYFor(arrays, groundAt) {
  const rv = arrays.r_v, nV = rv.length / 2, y = new Float32Array(nV);
  for (let v = 0; v < nV; v++) y[v] = Math.max(0, groundAt(rv[2 * v], rv[2 * v + 1])) + 0.22;
  for (const c of chainBridges(arrays)) { const prof = bridgeProfile(c, groundAt); c.ids.forEach((v, k) => { y[v] = prof[k]; }); }
  return y;
}

function polyOf(vs, v) { // binary search: polyline containing global vertex v
  let lo = 0, hi = vs.length - 2;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (vs[mid] <= v) lo = mid; else hi = mid - 1; }
  return lo;
}

/** Flat ribbons for road segments (global start-vertex ids). */
export function buildRibbons(arrays, segs, { cx, cz, groundAt, roadY, detail = 0 }) {
  const { r_class: cls, r_flag: flag, r_vstart: vs, r_v: rv } = arrays;
  const pos = [], col = [], idx = [];
  let nv = 0;
  for (const v of segs) {
    const p = polyOf(vs, v), c = cls[p];
    if (detail > 0 && c > 3 && c !== 10) continue;
    if (detail > 0 && c === 8) continue;
    const w = (ROAD_W[c] || 6) * (detail > 0 ? 1.4 : 1);
    const bridge = flag[p] === 1;
    const ax = rv[2 * v], az = rv[2 * v + 1], bx = rv[2 * v + 2], bz = rv[2 * v + 3];
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.05) continue;
    const pieces = Math.max(1, Math.ceil(len / 24));
    const dx = (bx - ax) / len, dz = (bz - az) / len, px = -dz * w / 2, pz = dx * w / 2;
    const ext = bridge ? 0 : w * 0.5;
    const base = ROAD_C[c] || [60, 60, 64];
    const jitter = 1 + (hash(v) - 0.5) * 0.08;
    const [r, g, b] = [base[0] * jitter, base[1] * jitter, base[2] * jitter];
    for (let k = 0; k < pieces; k++) {
      const t0 = k / pieces, t1 = (k + 1) / pieces;
      let x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
      let y0, y1;
      if (bridge) { y0 = roadY[v] + (roadY[v + 1] - roadY[v]) * t0; y1 = roadY[v] + (roadY[v + 1] - roadY[v]) * t1; }
      else { y0 = Math.max(0, groundAt(x0, z0)) + 0.22; y1 = Math.max(0, groundAt(x1, z1)) + 0.22; }
      if (k === 0) { x0 -= dx * ext; z0 -= dz * ext; }
      if (k === pieces - 1) { x1 += dx * ext; z1 += dz * ext; }
      pos.push(x0 - px - cx, y0, z0 - pz - cz, x0 + px - cx, y0, z0 + pz - cz, x1 + px - cx, y1, z1 + pz - cz, x1 - px - cx, y1, z1 - pz - cz);
      for (let q = 0; q < 4; q++) col.push(r, g, b);
      // vertices: 0 = start-left(-p), 1 = start-right(+p), 2 = end-right, 3 = end-left. Counter-clockwise seen from above: (0,2,3) and (0,1,2).
      idx.push(nv, nv + 2, nv + 3, nv, nv + 1, nv + 2);
      nv += 4;
    }
  }
  return { pos: Float32Array.from(pos), col: Uint8Array.from(col), idx: Uint32Array.from(idx) };
}

/** Clipped, optionally draped polygons from a PolySet ('w' or 'p'). Outer rings only (holes are covered by the layer above). */
export function buildFlatPolys(arrays, prefix, ids, { cx, cz, x0, z0, x1, z1, groundAt, lift, maxEdge, flat, waterAt }) {
  const poly = arrays[prefix + '_poly'], ringS = arrays[prefix + '_ring'], pv = arrays[prefix + '_v'], cls = arrays[prefix + '_cls'];
  const pos = [], col = [], water = waterAt ? [] : null;
  for (const k of ids) {
    const r = poly[k];
    const ring = [];
    for (let v = ringS[r]; v < ringS[r + 1]; v++) ring.push(pv[2 * v], pv[2 * v + 1]);
    const c = clipRing(ring, x0, z0, x1, z1);
    if (c.length < 6) continue;
    const outerLength = c.length;
    const holes = [];
    if (waterAt) for (let h = r + 1; h < poly[k+1]; h++) {
      const raw = [];
      for (let v = ringS[h]; v < ringS[h+1]; v++) raw.push(pv[2*v], pv[2*v+1]);
      const hole = clipRing(raw, x0, z0, x1, z1);
      if (hole.length >= 6) { holes.push(c.length / 2); for (const n of hole) c.push(n); }
    }
    const tri = earcut(c, holes, 2);
    const flatTris = new Float32Array(tri.length * 2);
    for (let t = 0; t < tri.length; t++) { flatTris[2 * t] = c[2 * tri[t]]; flatTris[2 * t + 1] = c[2 * tri[t] + 1]; }
    const tess = flat ? flatTris : tessellate(flatTris, maxEdge);
    let wet = null;
    if (waterAt) {
      let wx = 0, wz = 0, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let j = 0; j < outerLength; j += 2) {
        wx += c[j]; wz += c[j + 1]; minX = Math.min(minX, c[j]); maxX = Math.max(maxX, c[j]);
        minZ = Math.min(minZ, c[j + 1]); maxZ = Math.max(maxZ, c[j + 1]);
      }
      wet = waterAt(cls[k], wx / (outerLength / 2), wz / (outerLength / 2), maxX-minX > maxZ-minZ);
    }
    const rgb = prefix === 'w' ? WATER_C : PARK_C[cls[k]] || PARK_C[0];
    for (let t = 0; t < tess.length; t += 6) {
      let a = [tess[t], tess[t + 1]], b = [tess[t + 2], tess[t + 3]], d = [tess[t + 4], tess[t + 5]];
      if ((b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]) < 0) { const tmp = b; b = d; d = tmp; }
      for (const q of [a, b, d]) {
        pos.push(q[0] - cx, flat ? lift : Math.max(0, groundAt(q[0], q[1])) + lift, q[1] - cz);
        col.push(rgb[0], rgb[1], rgb[2]);
        if (wet) water.push(wet.type, wet.flow?.[0] ?? 0., wet.flow?.[1] ?? 1.);
      }
    }
  }
  return { pos: Float32Array.from(pos), col: Uint8Array.from(col), ...(water ? { water: Float32Array.from(water) } : {}) };
}
