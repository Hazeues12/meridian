// The packed Earth. The copy inside the Claude app may not download maps from anywhere, so tools/pack-world.mjs lays real map data beside the
// page as plain files (wm/index.bin + wm/<n>.bin) and every map reader asks here first. Kinds:
//   sat     Sentinel-2 cloudless ground pictures      night  NASA Black Marble city lights      ter  elevation (step-coded, see heights())
//   vector  slimmed OpenStreetMap vector tiles        pop    WorldPop people per km2, 12*log2(d+1) in a byte, 150 x 150 cells of 30 arc-seconds
// Tiles exist at the zooms where they are worth their size; best() walks up to the nearest ancestor that is there.
/* global __LOCAL_MAP__ */
export const KINDS = ['sat', 'night', 'ter', 'vector', 'pop'];
export const LOCAL = typeof __LOCAL_MAP__ !== 'undefined' ? __LOCAL_MAP__ : false;
let idx = null, idxP = null, idxRetry = 0; const packs = new Map(), KEEP = 9;
const inflate = async (u8) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
const WORKER = typeof document === 'undefined' && typeof self !== 'undefined' && typeof self.postMessage === 'function'; let viaPage = false, asks = 0; const asked = new Map();
if (WORKER && LOCAL) self.addEventListener('message', (e) => { const w = e.data?.wmReply; if (w) { const a = asked.get(w.id); asked.delete(w.id); w.bytes ? a?.[0](new Uint8Array(w.bytes)) : a?.[1](Error('packed map not reachable')); } });
const askPage = (url) => new Promise((res, rej) => { const id = ++asks; asked.set(id, [res, rej]); self.postMessage({ wmAsk: { id, url: String(url) } }); });
/** Main thread: read a packed file for a worker that may not. Returns true when the message was such a request. */
export function answerWorker(w, data) { const a = data?.wmAsk; if (!a) return false; direct(a.url).then((u) => w.postMessage({ wmReply: { id: a.id, bytes: u.buffer } }, [u.buffer]), () => w.postMessage({ wmReply: { id: a.id } })); return true; }
/** Workers read the files themselves; where the host only lets the page do it, the page reads for them. */
const get = async (url) => { if (viaPage) return askPage(url); try { return await direct(url); } catch (e) { if (!WORKER) throw e; const u = await askPage(url); viaPage = true; return u; } };
const direct = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(45000) }); if (!r.ok) throw Error(`packed map ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };

/** Index bytes -> Map 'kind/z' -> Map(y * 2^z + x -> [pack, offset, length]) */
export function readIndex(u8) {
  const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), out = new Map(); let o = 0; const n = v.getUint16(o, true); o += 2;
  for (let i = 0; i < n; i++) {
    const kind = KINDS[v.getUint8(o)], z = v.getUint8(o + 1), c = v.getUint32(o + 2, true), m = new Map(); o += 6; let pack = -1, off = 4; // every pack starts with 'WMAP'
    for (let k = 0; k < c; k++) { const x = v.getUint16(o, true), y = v.getUint16(o + 2, true), p = v.getUint16(o + 4, true), len = v.getUint32(o + 6, true); o += 10; if (p !== pack) { pack = p; off = 4; } m.set(y * 2 ** z + x, [p, off, len]); off += len; }
    out.set(kind + '/' + z, m);
  }
  return out;
}
export function localIndex(base) {
  if (idx) return Promise.resolve(idx); if (!base) return Promise.reject(Error('no page address')); if (!idxP && Date.now() < idxRetry) return Promise.reject(Error('packed map not reachable'));
  return (idxP ??= get(new URL('wm/index.bin', base)).then(inflate).then((u) => (idx = readIndex(u))).catch((e) => { idxP = null; idxRetry = Date.now() + 8000; throw e; }));
}
function pack(n, base) {
  let p = packs.get(n); if (p) { packs.delete(n); packs.set(n, p); return p; }
  p = get(new URL(`wm/${n}.bin`, base)); p.catch(() => packs.delete(n)); packs.set(n, p); while (packs.size > KEEP) packs.delete(packs.keys().next().value); return p;
}
/** The tile itself or its nearest packed ancestor: { z, x, y, bytes } or null where the pack has nothing (open sea). */
export async function best(kind, z, x, y, base, min = 0, max = 99) {
  const I = await localIndex(base);
  for (let q = z; q >= min; q--) { if (q > max) continue; const k = z - q, X = Math.floor(x / 2 ** k), Y = Math.floor(y / 2 ** k), e = I.get(kind + '/' + q)?.get(Y * 2 ** q + X); if (e) { const b = await pack(e[0], base); return { z: q, x: X, y: Y, bytes: b.subarray(e[1], e[1] + e[2]) }; } }
  return null;
}
export async function has(kind, z, x, y, base) { return !!(await localIndex(base)).get(kind + '/' + z)?.has(y * 2 ** z + x); }

/** Elevation tile bytes -> 256 x 256 metres. */
export async function heights(bytes) {
  const s = bytes[0], u = await inflate(bytes.subarray(1)), N = 65536, q = new Int32Array(N), out = new Float32Array(N);
  for (let i = 0; i < N; i++) { const v = u[i] | (u[N + i] << 8); q[i] = (v >>> 1) ^ -(v & 1); }
  for (let i = 256; i < N; i++) q[i] += q[i - 256]; for (let r = 0; r < N; r += 256) for (let c = 1; c < 256; c++) q[r + c] += q[r + c - 1];
  for (let i = 0; i < N; i++) { const n = Math.abs(q[i]); out[i] = Math.sign(q[i]) * (n < 24 ? n : 24 + (n - 24) * s); } return out; // 1 m steps near sea level, s metres beyond
}
/** 256 x 256 metres for any tile, cut from the nearest packed ancestor and smoothed in between. */
export async function localHeights(z, x, y, base) {
  const t = await best('ter', z, x, y, base); if (!t) return new Float32Array(65536); const h = await heights(t.bytes); if (t.z === z) return h;
  const k = 2 ** (z - t.z), ox = (x - t.x * k) * 256 / k, oy = (y - t.y * k) * 256 / k, out = new Float32Array(65536), at = (i, j) => h[Math.max(0, Math.min(255, j)) * 256 + Math.max(0, Math.min(255, i))];
  const w = (f) => [((-0.5 * f + 1) * f - 0.5) * f, (1.5 * f - 2.5) * f * f + 1, ((-1.5 * f + 2) * f + 0.5) * f, (0.5 * f - 0.5) * f * f];
  for (let j = 0; j < 256; j++) { const v = oy + (j + 0.5) / k - 0.5, J = Math.floor(v), wy = w(v - J); for (let i = 0; i < 256; i++) { const u = ox + (i + 0.5) / k - 0.5, I = Math.floor(u), wx = w(u - I); let s = 0; for (let b = 0; b < 4; b++) s += wy[b] * (wx[0] * at(I - 1, J + b - 1) + wx[1] * at(I, J + b - 1) + wx[2] * at(I + 1, J + b - 1) + wx[3] * at(I + 2, J + b - 1)); out[j * 256 + i] = s; } }
  return out;
}

const pops = new Map(); export const POP_N = 150, POP_DEG = 1.25; // one block: 150 cells of 1/120 degree
/** density(lat, lon) in people per km2 for a box, smooth between cells. */
export async function localDensity(B, base) {
  const I = (await localIndex(base)).get('pop/9'), want = []; for (let y = Math.floor((90 - B.north - 0.02) / POP_DEG); y <= Math.floor((90 - B.south + 0.02) / POP_DEG); y++) for (let x = Math.floor((B.west + 180 - 0.02) / POP_DEG); x <= Math.floor((B.east + 180 + 0.02) / POP_DEG); x++) want.push([((x % 288) + 288) % 288, y]);
  await Promise.all(want.map(async ([x, y]) => { const k = y * 288 + x; if (pops.has(k)) return; const e = I?.get(y * 512 + x) ?? null; let d = null; if (e) { const b = await pack(e[0], base); d = await inflate(b.subarray(e[1], e[1] + e[2])); } pops.set(k, d); while (pops.size > 60) pops.delete(pops.keys().next().value); }));
  const cell = (i, j) => { const x = Math.floor((((i / POP_N) % 288) + 288) % 288), y = Math.floor(j / POP_N), d = pops.get(y * 288 + x); return d ? 2 ** (d[(j - y * POP_N) * POP_N + (((i % POP_N) + POP_N) % POP_N)] / 12) - 1 : 0; };
  return (lat, lon) => { const u = (lon + 180) * 120 - 0.5, v = (90 - lat) * 120 - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return (cell(i, j) * (1 - a) + cell(i + 1, j) * a) * (1 - b) + (cell(i, j + 1) * (1 - a) + cell(i + 1, j + 1) * a) * b; };
}
/** Any other packed, deflated file beside the page. */
export const packed = async (name, base) => inflate(await get(new URL(name, base)));
