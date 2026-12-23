// Japan's buildings as surveyed: Project PLATEAU (Ministry of Land, Infrastructure, Transport and Tourism, Japan; CC BY 4.0), 3D Tiles, one b3dm a block.
// Turns a block into buildings: { lat, lon, h, floors, use, tri } where tri holds x (east), y (above the building's foot) and z (south) in metres, nine numbers a triangle.
const A = 6378137, E2 = 6.69437999014e-3, DEG = 180 / Math.PI;
export function ecefToGeo(x, y, z) { const p = Math.hypot(x, y); let la = Math.atan2(z, p * (1 - E2)), h = 0; for (let i = 0; i < 5; i++) { const s = Math.sin(la), n = A / Math.sqrt(1 - E2 * s * s); h = p / Math.cos(la) - n; la = Math.atan2(z, p * (1 - (E2 * n) / (n + h))); } return [la, Math.atan2(y, x), h]; }
/** Split a b3dm into its glTF json, binary chunk and per-building table. */
export function openB3dm(buf) {
  const d = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), T = new TextDecoder(), u = (o) => d.getUint32(o, true); const mg = T.decode(buf.subarray(0, 4)); if (mg === 'glTF') { const n = u(12), json = JSON.parse(T.decode(buf.subarray(20, 20 + n))), bin = buf.subarray(20 + n + 8), P = json.extensions?.EXT_structural_metadata?.propertyTables?.[0]; return { n: P?.count ?? 0, rtc: [0, 0, 0], table: {}, tb: bin, json, bin }; } if (mg !== 'b3dm') throw Error('not a building tile');
  const fj = u(12), fb = u(16), bj = u(20), bb = u(24); let o = 28; const feat = JSON.parse(T.decode(buf.subarray(o, o + fj)) || '{}'); o += fj + fb; const table = bj ? JSON.parse(T.decode(buf.subarray(o, o + bj))) : {}, tb = buf.subarray(o + bj, o + bj + bb); o += bj + bb;
  const n = u(o + 12), json = JSON.parse(T.decode(buf.subarray(o + 20, o + 20 + n))), bin = buf.subarray(o + 20 + n + 8); return { n: feat.BATCH_LENGTH ?? 0, rtc: feat.RTC_CENTER ?? json.extensions?.CESIUM_RTC?.center ?? [0, 0, 0], table, tb, json, bin };
}
const col = (t, tb, k, n) => { const v = t[k]; if (Array.isArray(v)) return v; if (!v || v.byteOffset == null) return []; const S = { DOUBLE: 8, FLOAT: 4, INT: 4, UNSIGNED_INT: 4, SHORT: 2, UNSIGNED_SHORT: 2, BYTE: 1, UNSIGNED_BYTE: 1 }[v.componentType], d = new DataView(tb.buffer, tb.byteOffset, tb.byteLength), f = { DOUBLE: 'getFloat64', FLOAT: 'getFloat32', INT: 'getInt32', UNSIGNED_INT: 'getUint32', SHORT: 'getInt16', UNSIGNED_SHORT: 'getUint16', BYTE: 'getInt8', UNSIGNED_BYTE: 'getUint8' }[v.componentType]; return Array.from({ length: n }, (_, i) => d[f](v.byteOffset + i * S, true)); };
/** One draw list out of the glTF: positions, building number per vertex, triangle corners. draco: the decoder module. */
function lists(t, draco) {
  const out = [], G = t.json, part = (i) => { const v = G.bufferViews[i]; return t.bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); }, T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const plain = (i) => { const a = G.accessors[i], v = G.bufferViews[a.bufferView], C = T[a.componentType], k = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], b = part(a.bufferView), st = v.byteStride || k * C.BYTES_PER_ELEMENT, r = new Float64Array(a.count * k), d = new DataView(b.buffer, b.byteOffset + (a.byteOffset ?? 0)), g = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType]; for (let j = 0; j < a.count; j++) for (let c = 0; c < k; c++) r[j * k + c] = d[g](j * st + c * C.BYTES_PER_ELEMENT, true); return r; };
  for (const m of G.meshes ?? []) for (const p of m.primitives) {
    if ((p.mode ?? 4) !== 4) continue; const x = p.extensions?.KHR_draco_mesh_compression, id = p.attributes._BATCHID ?? p.attributes.BATCHID ?? p.attributes._FEATURE_ID_0; if (!x) { const pos = plain(p.attributes.POSITION); out.push({ pos, id: id != null ? plain(id) : new Float64Array(pos.length / 3), idx: p.indices != null ? plain(p.indices) : Float64Array.from({ length: pos.length / 3 }, (_, i) => i) }); continue; }
    const D = new draco.Decoder(), B = new draco.DecoderBuffer(), bytes = part(x.bufferView); B.Init(new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), bytes.byteLength); const M = new draco.Mesh(), st = D.DecodeBufferToMesh(B, M); if (!st.ok()) throw Error('draco: ' + st.error_msg());
    const read = (u) => { const at = D.GetAttributeByUniqueId(M, u), f = new draco.DracoFloat32Array(); D.GetAttributeFloatForAllPoints(M, at, f); const r = new Float64Array(f.size()); for (let i = 0; i < r.length; i++) r[i] = f.GetValue(i); draco.destroy(f); return r; };
    const pos = read(x.attributes.POSITION), bid = x.attributes._BATCHID ?? x.attributes.BATCHID ?? x.attributes._FEATURE_ID_0, ids = bid != null ? read(bid) : new Float64Array(pos.length / 3), nf = M.num_faces(), idx = new Float64Array(nf * 3), f3 = new draco.DracoInt32Array(); for (let i = 0; i < nf; i++) { D.GetFaceFromMesh(M, i, f3); for (let k = 0; k < 3; k++) idx[3 * i + k] = f3.GetValue(k); }
    draco.destroy(f3); draco.destroy(M); draco.destroy(B); draco.destroy(D); out.push({ pos, id: ids, idx });
  }
  return out;
}
export function decodePlateau(buf, draco, limit = 900) {
  const t = openB3dm(buf), per = new Map(), [cx, cy, cz] = t.rtc, nm = t.json.nodes?.[0]?.matrix, tr = t.json.nodes?.[0]?.translation, off = nm ? [nm[12], nm[13], nm[14]] : tr ?? [0, 0, 0]; const [la, lo] = ecefToGeo(cx + off[0], cy - off[2], cz + off[1]), sa = Math.sin(la), ca = Math.cos(la), so = Math.sin(lo), co = Math.cos(lo);
  for (const L of lists(t, draco)) for (let i = 0; i < L.idx.length; i += 3) {
    const k = L.id[L.idx[i]]; let a = per.get(k); if (!a) per.set(k, (a = [])); for (const q of [L.idx[i], L.idx[i + 1], L.idx[i + 2]]) { const x = L.pos[3 * q], y = -L.pos[3 * q + 2], z = L.pos[3 * q + 1]; a.push(-so * x + co * y, ca * co * x + ca * so * y + sa * z, sa * co * x + sa * so * y - ca * z); } } // glTF's y-up to the globe's axes, then to east, up and south at the block's middle
  const H = col(t.table, t.tb, 'bldg:storeysAboveGround', t.n), U = col(t.table, t.tb, 'bldg:usage', t.n), out = [], R = la * DEG, mLat = 111132.95 - 559.85 * Math.cos(2 * la), mLon = 111412.88 * ca - 93.5 * Math.cos(3 * la);
  for (const [k, a] of per) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < a.length; i += 3) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]); z0 = Math.min(z0, a[i + 2]); z1 = Math.max(z1, a[i + 2]); }
    if (y1 - y0 < 1.5 || a.length < 27 || a.length / 9 > limit * 12) continue; const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, tri = []; for (let i = 0; i < a.length; i += 9) { const v = [0, 3, 6].map((q) => [a[i + q] - mx, a[i + q + 1] - y0, a[i + q + 2] - mz]), ux = v[1][0] - v[0][0], uy = v[1][1] - v[0][1], uz = v[1][2] - v[0][2], wx = v[2][0] - v[0][0], wy = v[2][1] - v[0][1], wz = v[2][2] - v[0][2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, n = Math.hypot(nx, ny, nz); if (n < 0.02 || (ny / n < -0.9 && v.every((p) => p[1] < 0.6))) continue; tri.push(...v[0], ...v[1], ...v[2]); } // no slivers, no underside
    out.push({ lat: R - mz / mLat, lon: lo * DEG + mx / mLon, h: y1 - y0, floors: Number(H[k]) || 0, use: USE.findIndex((r) => r.test(U[k] ?? '')) + 1, tri: Float32Array.from(tri), g: raster(tri) });
  }
  return out;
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
