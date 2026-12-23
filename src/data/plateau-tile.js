// Japan's buildings as surveyed: Project PLATEAU (Ministry of Land, Infrastructure, Transport and Tourism, Japan; CC BY 4.0), 3D Tiles, one b3dm a block.
// Turns a block into buildings: { lat, lon, h, floors, use, tri } where tri holds x (east), y (above the building's foot) and z (south) in metres, nine numbers a triangle.
import { grid } from './map-grids.js';
const RADS = Math.PI / 180, A = 6378137, E2 = 6.69437999014e-3, DEG = 180 / Math.PI;
export function ecefToGeo(x, y, z) { const p = Math.hypot(x, y); let la = Math.atan2(z, p * (1 - E2)), h = 0; for (let i = 0; i < 5; i++) { const s = Math.sin(la), n = A / Math.sqrt(1 - E2 * s * s); h = p / Math.cos(la) - n; la = Math.atan2(z, p * (1 - (E2 * n) / (n + h))); } return [la, Math.atan2(y, x), h]; }
/** Split a b3dm into its glTF json, binary chunk and per-building table. */
export function openB3dm(buf) {
  const d = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), T = new TextDecoder(), u = (o) => d.getUint32(o, true); const mg = T.decode(buf.subarray(0, 4)); if (mg === 'glTF') { const n = u(12), json = JSON.parse(T.decode(buf.subarray(20, 20 + n))), bin = buf.subarray(20 + n + 8), P = json.extensions?.EXT_structural_metadata?.propertyTables?.[0]; return { n: P?.count ?? 0, rtc: [0, 0, 0], table: {}, tb: bin, json, bin }; } if (mg !== 'b3dm') throw Error('not a building tile');
  const fj = u(12), fb = u(16), bj = u(20), bb = u(24); let o = 28; const feat = JSON.parse(T.decode(buf.subarray(o, o + fj)) || '{}'); o += fj + fb; const table = bj ? JSON.parse(T.decode(buf.subarray(o, o + bj))) : {}, tb = buf.subarray(o + bj, o + bj + bb); o += bj + bb;
  const n = u(o + 12), json = JSON.parse(T.decode(buf.subarray(o + 20, o + 20 + n))), bin = buf.subarray(o + 20 + n + 8); return { n: feat.BATCH_LENGTH ?? 0, rtc: feat.RTC_CENTER ?? json.extensions?.CESIUM_RTC?.center ?? [0, 0, 0], table, tb, json, bin };
}
const col = (t, tb, k, n) => { const v = t[k]; if (Array.isArray(v)) return v; if (!v || v.byteOffset == null) return []; const S = { DOUBLE: 8, FLOAT: 4, INT: 4, UNSIGNED_INT: 4, SHORT: 2, UNSIGNED_SHORT: 2, BYTE: 1, UNSIGNED_BYTE: 1 }[v.componentType], d = new DataView(tb.buffer, tb.byteOffset, tb.byteLength), f = { DOUBLE: 'getFloat64', FLOAT: 'getFloat32', INT: 'getInt32', UNSIGNED_INT: 'getUint32', SHORT: 'getInt16', UNSIGNED_SHORT: 'getUint16', BYTE: 'getInt8', UNSIGNED_BYTE: 'getUint8' }[v.componentType]; return Array.from({ length: n }, (_, i) => d[f](v.byteOffset + i * S, true)); };
const MUL = (a, b) => { const r = new Float64Array(16); for (let c = 0; c < 4; c++) for (let w = 0; w < 4; w++) r[4 * c + w] = a[w] * b[4 * c] + a[4 + w] * b[4 * c + 1] + a[8 + w] * b[4 * c + 2] + a[12 + w] * b[4 * c + 3]; return r; }, MOVE = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1], UP = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];
const nodeM = (n) => { if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [a, b, c] = n.scale ?? [1, 1, 1], t = n.translation ?? [0, 0, 0]; return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, ...t, 1]; };
/** Draw lists out of the glTF, one for each place a mesh is used: positions, building number per vertex, corners and the matrix to the globe. libs: { draco, meshopt }. */
function lists(t, { draco, meshopt }, tile) {
  const out = [], G = t.json, T = { 5120: ['getInt8', 1, 127], 5121: ['getUint8', 1, 255], 5122: ['getInt16', 2, 32767], 5123: ['getUint16', 2, 65535], 5125: ['getUint32', 4, 1], 5126: ['getFloat32', 4, 1] }, views = new Map();
  const part = (i) => { let q = views.get(i); if (q) return q; const v = G.bufferViews[i], x = v.extensions?.EXT_meshopt_compression ?? v.extensions?.KHR_meshopt_compression; if (x) { if (!meshopt) throw Error('meshopt decoder missing'); const o = new Uint8Array(x.count * x.byteStride); meshopt.decodeGltfBuffer(o, x.count, x.byteStride, t.bin.subarray(x.byteOffset ?? 0, (x.byteOffset ?? 0) + x.byteLength), x.mode, x.filter); q = o; } else q = t.bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); views.set(i, q); return q; };
  const plain = (i) => { const a = G.accessors[i], v = G.bufferViews[a.bufferView], [g, z, top] = T[a.componentType], k = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], b = part(a.bufferView), st = v.byteStride || v.extensions?.EXT_meshopt_compression?.byteStride || k * z, r = new Float64Array(a.count * k), d = new DataView(b.buffer, b.byteOffset + (a.byteOffset ?? 0)); for (let j = 0; j < a.count; j++) for (let c = 0; c < k; c++) r[j * k + c] = d[g](j * st + c * z, true) / (a.normalized ? top : 1); return r; };
  const meshes = (G.meshes ?? []).map((m) => m.primitives.filter((p) => (p.mode ?? 4) === 4).map((p) => {
    const x = p.extensions?.KHR_draco_mesh_compression, id = p.attributes._BATCHID ?? p.attributes.BATCHID ?? p.attributes._FEATURE_ID_0; if (!x) { const pos = plain(p.attributes.POSITION); return { pos, id: id != null ? plain(id) : new Float64Array(pos.length / 3), idx: p.indices != null ? plain(p.indices) : Float64Array.from({ length: pos.length / 3 }, (_, i) => i) }; }
    const D = new draco.Decoder(), B = new draco.DecoderBuffer(), bytes = part(x.bufferView); B.Init(new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), bytes.byteLength); const M = new draco.Mesh(), st = D.DecodeBufferToMesh(B, M); if (!st.ok()) throw Error('draco: ' + st.error_msg());
    const read = (u) => { const at = D.GetAttributeByUniqueId(M, u), f = new draco.DracoFloat32Array(); D.GetAttributeFloatForAllPoints(M, at, f); const r = new Float64Array(f.size()); for (let i = 0; i < r.length; i++) r[i] = f.GetValue(i); draco.destroy(f); return r; };
    const pos = read(x.attributes.POSITION), bid = x.attributes._BATCHID ?? x.attributes.BATCHID ?? x.attributes._FEATURE_ID_0, ids = bid != null ? read(bid) : new Float64Array(pos.length / 3), nf = M.num_faces(), idx = new Float64Array(nf * 3), f3 = new draco.DracoInt32Array(); for (let i = 0; i < nf; i++) { D.GetFaceFromMesh(M, i, f3); for (let k = 0; k < 3; k++) idx[3 * i + k] = f3.GetValue(k); }
    draco.destroy(f3); draco.destroy(M); draco.destroy(B); draco.destroy(D); return { pos, id: ids, idx };
  }));
  const root = MUL(tile ? MUL(tile, MOVE(...t.rtc)) : MOVE(...t.rtc), UP), walk = (i, m) => { const n = G.nodes[i], w = MUL(m, nodeM(n)); if (n.mesh != null) for (const p of meshes[n.mesh]) out.push({ ...p, m: w }); for (const c of n.children ?? []) walk(c, w); }; for (const i of G.scenes?.[G.scene ?? 0]?.nodes ?? G.nodes?.map((_, i) => i) ?? []) walk(i, root); return out;
}
/** Local triangles (east, up, south of lat, lon in radians) grouped by building -> finished buildings. info(k): { floors, use }. */
export function finish(per, la, lo, info = () => ({}), limit = 900) {
  const out = [], R = la * DEG, mLat = 111132.95 - 559.85 * Math.cos(2 * la), mLon = 111412.88 * Math.cos(la) - 93.5 * Math.cos(3 * la);
  for (const [k, a] of per) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9, vol = 0; for (let i = 0; i < a.length; i += 3) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]); z0 = Math.min(z0, a[i + 2]); z1 = Math.max(z1, a[i + 2]); }
    if (y1 - y0 < 1.5 || y1 - y0 > 900 || x1 - x0 > 1500 || z1 - z0 > 1500 || a.length < 27 || a.length / 9 > limit * 12) continue; const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, tri = [];
    for (let i = 0; i < a.length; i += 9) { const p = (q, c) => a[i + q + c] - (c === 0 ? mx : c === 1 ? y0 : mz); vol += p(0, 0) * (p(3, 1) * p(6, 2) - p(3, 2) * p(6, 1)) - p(0, 1) * (p(3, 0) * p(6, 2) - p(3, 2) * p(6, 0)) + p(0, 2) * (p(3, 0) * p(6, 1) - p(3, 1) * p(6, 0)); } const turn = vol < 0; // some makers wind their triangles the other way
    for (let i = 0; i < a.length; i += 9) { const v = (turn ? [0, 6, 3] : [0, 3, 6]).map((q) => [a[i + q] - mx, a[i + q + 1] - y0, a[i + q + 2] - mz]), ux = v[1][0] - v[0][0], uy = v[1][1] - v[0][1], uz = v[1][2] - v[0][2], wx = v[2][0] - v[0][0], wy = v[2][1] - v[0][1], wz = v[2][2] - v[0][2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, n = Math.hypot(nx, ny, nz); if (n < 0.02 || (Math.abs(ny) / n > 0.9 && v.every((p) => p[1] < 0.6))) continue; tri.push(...v[0], ...v[1], ...v[2]); } // no slivers, no underside
    if (tri.length < 18) continue; out.push({ lat: R - mz / mLat, lon: lo * DEG + mx / mLon, h: y1 - y0, floors: 0, use: 0, ...info(k), tri: Float32Array.from(tri), g: raster(tri) });
  }
  return out;
}
/** Where walls and roofs are listed apart, the building each belongs to: feature number -> id, or null. */
function owners(t) {
  const S = t.json.extensions?.EXT_structural_metadata?.propertyTables?.[0], p = S?.properties?.gml_id, V = t.json.bufferViews; if (!p || p.stringOffsets == null || !S.properties.surface) return null; const v = V[p.values], o = V[p.stringOffsets], d = new DataView(t.bin.buffer, t.bin.byteOffset + (o.byteOffset ?? 0)), z = { UINT8: 1, UINT16: 2 }[p.stringOffsetType] ?? 4, at = (i) => (z === 1 ? d.getUint8(i) : z === 2 ? d.getUint16(2 * i, true) : d.getUint32(4 * i, true)), T = new TextDecoder(), b = v.byteOffset ?? 0; return Array.from({ length: S.count }, (_, i) => T.decode(t.bin.subarray(b + at(i), b + at(i + 1))));
}
/** Any 3D Tiles block (b3dm or glb) -> buildings. tile: its matrix to the globe, or null. */
export function decodeBlock(buf, libs, tile = null, limit = 900) {
  const t = openB3dm(buf), L = lists(t, libs, tile), per = new Map(); const own = owners(t); let O = null, la, lo, sa, ca, so, co;
  for (const l of L) { const m = l.m, P = new Float64Array(l.pos.length); for (let i = 0; i < P.length; i += 3) for (let c = 0; c < 3; c++) P[i + c] = m[c] * l.pos[i] + m[4 + c] * l.pos[i + 1] + m[8 + c] * l.pos[i + 2] + m[12 + c]; if (!O && P.length) { O = [P[0], P[1], P[2]]; [la, lo] = ecefToGeo(...O); sa = Math.sin(la); ca = Math.cos(la); so = Math.sin(lo); co = Math.cos(lo); }
    for (let i = 0; i < l.idx.length; i += 3) { let k = l.id[l.idx[i]]; if (own) k = own[k] ?? k; let a = per.get(k); if (!a) per.set(k, (a = [])); for (const q of [l.idx[i], l.idx[i + 1], l.idx[i + 2]]) { const x = P[3 * q] - O[0], y = P[3 * q + 1] - O[1], z = P[3 * q + 2] - O[2]; a.push(-so * x + co * y, ca * co * x + ca * so * y + sa * z, sa * co * x + sa * so * y - ca * z); } } } if (!O) return [];
  const H = col(t.table, t.tb, 'bldg:storeysAboveGround', t.n), F = col(t.table, t.tb, 'bldg:usage', t.n); return finish(per, la, lo, (k) => ({ floors: Number(H[k]) || 0, use: USE.findIndex((r) => r.test(F[k] ?? '')) + 1 }), limit);
}
export const decodePlateau = (buf, draco, limit) => decodeBlock(buf, draco?.Decoder ? { draco } : draco ?? {}, null, limit);
/** An Esri scene layer block (uncompressed I3S geometry). at: its middle in the layer's own map grid (epsg, data/map-grids.js). split: buildings that were merged into one shape are taken apart again. */
export function decodeI3S(buf, at, epsg, { limit = 900, split = false, draco = null } = {}) {
  if (buf[0] === 68 && buf[1] === 82) return dracoI3S(buf, at, epsg, draco, limit);
  const d = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), n = d.getUint32(0, true), f = d.getUint32(4, true), G = grid(epsg), wide = 8 + n * 44 + f * 16 === buf.byteLength ? 44 : 36; if (!G || !n || n > 4e6 || 8 + n * wide + f * 16 > buf.byteLength) throw Error('not a scene geometry'); const r0 = 8 + n * wide + f * 8, per = new Map(), { la, lo, xe, xs, ye, ys } = slope(G, at); // the grid is straight enough over one block to use its slope at the middle
  for (let k = 0; k < f; k++) { const a = d.getUint32(r0 + 8 * k, true), b = Math.min(d.getUint32(r0 + 8 * k + 4, true), n / 3 - 1), t = []; for (let v = 3 * a; v < 3 * b + 3; v++) { const o = 8 + 12 * v, x = d.getFloat32(o, true), y = d.getFloat32(o + 4, true); t.push(x * xe + y * ye, at[2] + d.getFloat32(o + 8, true), x * xs + y * ys); } if (split) apart(t).forEach((q, i) => per.set(k + '.' + i, q)); else per.set(k, t); }
  return finish(per, la, lo, undefined, limit);
}
const slope = (G, at) => { const [la0, lo0] = G.from(at[0], at[1]), la = la0 * RADS, mLat = 111132.95 - 559.85 * Math.cos(2 * la), mLon = 111412.88 * Math.cos(la) - 93.5 * Math.cos(3 * la), s = G.deg ? 0.001 : 100, ex = G.from(at[0] + s, at[1]), ny = G.from(at[0], at[1] + s); return { la, lo: lo0 * RADS, xe: ((ex[1] - lo0) * mLon) / s, xs: (-(ex[0] - la0) * mLat) / s, ye: ((ny[1] - lo0) * mLon) / s, ys: (-(ny[0] - la0) * mLat) / s }; };
/** The compressed kind of scene layer block. */
function dracoI3S(buf, at, epsg, m, limit) {
  const G = grid(epsg); if (!m || !G) throw Error('no decoder'); const D = new m.Decoder(), B = new m.DecoderBuffer(); B.Init(new Int8Array(buf.buffer, buf.byteOffset, buf.byteLength), buf.byteLength); const M = new m.Mesh(); if (!D.DecodeBufferToMesh(B, M).ok()) throw Error('draco'); const Q = new m.MetadataQuerier(), val = (i, n, f) => { const e = D.GetAttributeMetadata(M, i); for (let k = 0; k < Q.NumEntries(e); k++) if (Q.GetEntryName(e, k) === n) return Q[f](e, n); return null; };
  const read = (i) => { const f = new m.DracoFloat32Array(); D.GetAttributeFloatForAllPoints(M, D.GetAttribute(M, i), f); const r = new Float64Array(f.size()); for (let k = 0; k < r.length; k++) r[k] = f.GetValue(k); m.destroy(f); return r; }; let P = null, kx = 1, ky = 1, id = null; for (let i = 0; i < M.num_attributes(); i++) { if (D.GetAttribute(M, i).attribute_type() === 0) { P = read(i); kx = val(i, 'i3s-scale_x', 'GetDoubleEntry') || 1; ky = val(i, 'i3s-scale_y', 'GetDoubleEntry') || 1; } else if (val(i, 'i3s-attribute-type', 'GetStringEntry') === 'feature-index') id = read(i); }
  const S = slope(G, at), per = new Map(), f3 = new m.DracoInt32Array(), n = M.num_faces(); for (let i = 0; i < n; i++) { D.GetFaceFromMesh(M, i, f3); const k = id ? id[f3.GetValue(0)] : 0; let a = per.get(k); if (!a) per.set(k, (a = [])); for (let c = 0; c < 3; c++) { const v = 3 * f3.GetValue(c), x = P[v] * kx, y = P[v + 1] * ky; a.push(x * S.xe + y * S.ye, at[2] + P[v + 2], x * S.xs + y * S.ys); } } m.destroy(f3); m.destroy(M); m.destroy(B); m.destroy(D); return finish(per, S.la, S.lo, undefined, limit);
}
/** Triangles that touch belong together: one list for each separate thing. */
export function apart(t) {
  const n = t.length / 3, up = Int32Array.from({ length: n / 3 }, (_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map(); for (let v = 0; v < n; v++) { const k = Math.round(t[3 * v] * 10) + ',' + Math.round(t[3 * v + 2] * 10), q = Math.floor(v / 3), o = seen.get(k); if (o == null) seen.set(k, q); else up[root(q)] = root(o); }
  const out = new Map(); for (let q = 0; q < n / 3; q++) { const r = root(q); let l = out.get(r); if (!l) out.set(r, (l = [])); for (let i = 0; i < 9; i++) l.push(t[9 * q + i]); } return [...out.values()];
}
/** What a building is for, from the survey: 1 home, 2 flats, 3 shop, 4 office, 5 hotel, 6 factory or store, 7 public. */
export const USE = [/^(戸建)?住宅|併用住宅/, /共同住宅/, /商業/, /業務/, /宿泊/, /工場|倉庫/, /官公庁|文教|厚生/];
/** The shape from above on a grid of about 1.5 m: { x0, z0, w, d, s, y } with the highest surface over each cell, or -1 outside. */
export function raster(tri, S = 1.5) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < tri.length; i += 3) { x0 = Math.min(x0, tri[i]); x1 = Math.max(x1, tri[i]); z0 = Math.min(z0, tri[i + 2]); z1 = Math.max(z1, tri[i + 2]); }
  const s = Math.max(S, Math.max(x1 - x0, z1 - z0) / 120), w = Math.max(1, Math.ceil((x1 - x0) / s)), d = Math.max(1, Math.ceil((z1 - z0) / s)), y = new Float32Array(w * d).fill(-1);
  for (let i = 0; i < tri.length; i += 9) {
    const ax = tri[i], az = tri[i + 2], bx = tri[i + 3], bz = tri[i + 5], cx = tri[i + 6], cz = tri[i + 8], D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(D) < 0.02) continue; const e = 0.02;
    for (let q = Math.max(0, Math.floor((Math.min(az, bz, cz) - z0) / s)); q < d && z0 + q * s <= Math.max(az, bz, cz); q++) for (let p = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / s)); p < w && x0 + p * s <= Math.max(ax, bx, cx); p++) {
      const X = x0 + (p + 0.5) * s, Z = z0 + (q + 0.5) * s, u = ((bz - cz) * (X - cx) + (cx - bx) * (Z - cz)) / D, v = ((cz - az) * (X - cx) + (ax - cx) * (Z - cz)) / D; if (u < -e || v < -e || u + v > 1 + e) continue; const h = u * tri[i + 1] + v * tri[i + 4] + (1 - u - v) * tri[i + 7]; if (h > y[q * w + p]) y[q * w + p] = h; }
  }
  return { x0, z0, w, d, s, y };
}
/** One centre out of the packed file (tools/bake-plateau-packs.mjs), as decodePlateau gives it. u: the inflated bytes. */
export function readPacked(u, name) {
  const v = new DataView(u.buffer, u.byteOffset, u.byteLength), hl = v.getUint32(0, true), H = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + hl))); if (name == null) return H.C; const nv = H.B.reduce((s, b) => s + b[4], 0), nt = H.B.reduce((s, b) => s + b[5], 0) * 3; let o = 4 + hl;
  const plane = (len) => { const r = new Int32Array(len); let w = 0; for (let i = 0; i < len; i++) { const z = u[o + i] | (u[o + len + i] << 8); w = (w + ((z >>> 1) ^ -(z & 1))) & 65535; r[i] = w; } o += 2 * len; return r; }, X = [plane(nv), plane(nv), plane(nv)], T = plane(nt), C = H.C.find((c) => c[0] === name), out = []; let a = 0, t = 0;
  H.B.forEach(([lat, lon, h, use, n, m], k) => { if (k >= C[4] && k < C[4] + C[5]) { const tri = new Float32Array(m * 9); for (let i = 0; i < m * 3; i++) for (let c = 0; c < 3; c++) tri[3 * i + c] = ((X[c][a + T[t + i]] << 16) >> 16) / 10; out.push({ lat, lon, h, floors: 0, use, tri, g: raster(tri) }); } a += n; t += m * 3; }); return out;
}
