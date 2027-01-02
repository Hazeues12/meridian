import { worldTile } from '../data/world-tile-cache.js';
import { LOCAL, localHeights } from '../data/localmap.js';
import { fetchStarterMap, starterMapBase } from '../data/starter-map.js';
// Real elevation anywhere, streamed from AWS Terrain Tiles (Terrarium PNGs: USGS 3DEP in the US, SRTM / GEBCO elsewhere).
// Three zooms: z12 (~30 m pixels) close to the hero, z9 (~240 m) out to the horizon rings, z6 (~2 km) for the far ring.
// HeightField asks sample() first and falls back to the baked 0.2-degree world grid when nothing is loaded yet (or offline).
import ICE from '../data/ice-sheets.json' with {type:'json'};
import { lon2tx, lat2ty, llToPixel, tileKey, tileBounds, wrapTileX, unwrapNear } from '../core/tiles.js';

const URL_T = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const LEVELS = [{ z: 12, radius: 9000 }, { z: 9, radius: 90000 }, { z: 6, radius: 700000 }];
const mixHeight=(a,b,c,d,x,y)=>(a+(b-a)*x)*(1-y)+(c+(d-c)*x)*y;
const MAX_INFLIGHT = 6, RETRY_MS = 60000;

/** Decode Terrarium RGBA pixels to metres. Exported for tests. */
export function decodeTerrarium(rgba) {
  const out = new Float32Array(rgba.length / 4);
  for (let i = 0, o = 0; o < out.length; i += 4, o++) out[o] = rgba[i] * 256 + rgba[i + 1] + rgba[i + 2] / 256 - 32768;
  return out;
}

/** Surveys from space hold a few false needles: one stood 137 m high on the flat sand of Copacabana. A peak no wider than a couple of cells, with much
 *  lower ground in a full ring around it, is taken out and the ground carried across. Real rocks are wider than that, or stand among slopes or in the sea. */
export function pullNeedles(d, n = 256, r = 4, tall = 32) {
  let out = d, found = 0; for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const h = d[y * n + x]; if (h < tall || h < d[y * n + x - 1] || h < d[y * n + x + 1] || h < d[(y - 1) * n + x] || h < d[(y + 1) * n + x]) continue;
    let lo = 1e9, hi = -1e9, sum = 0, c = 0; for (let k = -r; k <= r && hi < h - tall; k++) for (const [i, j] of [[k, -r], [k, r], [-r, k], [r, k]]) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= n || Y >= n) continue; const v = d[Y * n + X]; if (v < lo) lo = v; if (v > hi) hi = v; sum += v; c++; }
    if (c < 4 * r || h - hi < tall || h - hi < 2 * (hi - Math.max(lo, 0)) || sum / c < 3) continue; let near = 0; for (let k = -2; k <= 2; k++) near = Math.max(near, d[Math.max(0, y - 2) * n + Math.min(n - 1, Math.max(0, x + k))], d[Math.min(n - 1, y + 2) * n + Math.min(n - 1, Math.max(0, x + k))], d[Math.min(n - 1, Math.max(0, y + k)) * n + Math.max(0, x - 2)], d[Math.min(n - 1, Math.max(0, y + k)) * n + Math.min(n - 1, x + 2)]); if (near > h * 0.7) continue; // a mountain is still high two cells out
    if (out === d) out = d.slice(); found++; const m = Math.max(0.6, sum / c);
    for (let j = 1 - r; j < r; j++) for (let i = 1 - r; i < r; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= n || Y >= n) continue; const q = Y * n + X; if (out[q] > m + 2) out[q] = m; } }
  return { out, found };
}
/** Where two surveys were joined along a coast the smoothing rang: 900 m up beside 400 m down in single cells (a dozen round Sydney stood on the horizon like tents).
 *  A cell, or a clump of four, that stands far off the middle value of the 25 around it goes back to that value. Cliffs and ridges have company and stay. */
export function calmRinging(d, n = 256, far = 80) {
  let out = d, found = 0; const w = new Float32Array(25), v2 = new Float32Array(25);
  for (let pass = 0; pass < 3; pass++) { let hit = 0; const src = out === d ? d : out.slice(); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const h = src[y * n + x]; let quiet = true; for (const [i, j] of CROSS) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= n || Y >= n) continue; if (Math.abs(src[Y * n + X] - h) > far * 0.7) { quiet = false; break; } } if (quiet) continue;
      let c = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < n && Y < n) w[c++] = src[Y * n + X]; }
      const s = v2.subarray(0, c); s.set(w.subarray(0, c)); s.sort(); const m = s[c >> 1], dev = h - m; if (Math.abs(dev) < far) continue; let like = 0; for (let k = 0; k < c; k++) if ((w[k] - m) / dev > 0.4) like++; if (like > 4) continue;
      for (let k = 0; k < c; k++) s[k] = Math.abs(w[k] - m); s.sort(); if (Math.abs(dev) < 5 * s[c >> 1]) continue; if (out === d) out = d.slice(); out[y * n + x] = m; hit++; }
    found += hit; if (!hit) break; }
  return { out, found };
}
const CROSS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const slide = (src, n, r, f) => { // running minimum or maximum over (2r+1) x (2r+1)
  const a = new Float32Array(src.length), b = new Float32Array(src.length); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = src[y * n + x]; for (let k = Math.max(0, x - r); k <= Math.min(n - 1, x + r); k++) v = f(v, src[y * n + k]); a[y * n + x] = v; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = a[y * n + x]; for (let k = Math.max(0, y - r); k <= Math.min(n - 1, y + r); k++) v = f(v, a[k * n + x]); b[y * n + x] = v; } return b;
};
/** Outside the countries with laser surveys, elevation from space sees the roofs of a dense city as ground: Cairo's Tahrir Square stood on a 30 m hill of hotels.
 *  Takes bumps narrower than about 300 m out of flat, crowded ground and leaves real hills alone. g: heights with a margin of pad all round (side n), px: metres a pixel, crowd(x, y): 0..1. */
export function flattenRoofs(g, n, pad, px, crowd) {
  const r = Math.max(2, Math.min(6, Math.round(150 / px))), low = slide(g, n, r, Math.min), open = slide(low, n, r, Math.max), hi = slide(open, n, r * 2, Math.max), lo = slide(open, n, r * 2, Math.min), m = n - 2 * pad, out = new Float32Array(m * m); let most = 0;
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const i = (y + pad) * n + x + pad, h = g[i], bump = h - open[i] - 1; let v = h; if (bump > 0 && h > 0.5) { const s = Math.min(1, Math.max(0, (hi[i] - lo[i] - 12) / 22)), w = crowd(x, y) * (1 - s * s * (3 - 2 * s)); if (w > 0) { v = h - bump * w; most = Math.max(most, bump * w); } } out[y * m + x] = v; }
  return { out, most };
}
/** Places whose tiles come from laser surveys of the bare ground already. */
const bareEarth = (la, lo) => (la > 24.3 && la < 72 && lo > -170 && lo < -66 && !(la < 32.4 && lo > -114.8 && lo < -97.2 && la < 25.8 + (-97.2 - lo) * 0.42)) || (la > 49.8 && la < 59 && lo > -8.2 && lo < 1.9);

/** The coarse height tiles give the rock under the ice sheets (Greenland's middle stood below the sea); the fine ones give the ice. Thickness and top of the ice, from ETOPO 2022. */
const SHEETS = [ICE.south, ICE.greenland].map((q) => ({ ...q, s: Uint8Array.from(atob(q.s), (c) => c.charCodeAt(0)), t: Uint8Array.from(atob(q.t), (c) => c.charCodeAt(0)) }));
const sheetAt = (la, lo) => (la < -60 ? SHEETS[0] : la > 59.4 && la < 83.9 && lo > -74.5 && lo < -10 && !(lo > -26 && la < 67.5) ? SHEETS[1] : null);
function iceOf(q, k, la, lo) {
  const y = Math.max(0, Math.min(q.h - 1.001, (la - q.lat) * 2)), x = lo - q.lon, j = Math.floor(y), i = Math.floor(x), v = y - j, u = x - i, A = k === 2 ? (q.f ??= q.s.map((v) => (v < 10 ? Math.min(v, 3) : v))) : k ? q.t : q.s, X = (i) => (q.w === 360 ? ((i % 360) + 360) % 360 : Math.max(0, Math.min(q.w - 1, i)));
  return mixHeight(A[j * q.w + X(i)], A[j * q.w + X(i + 1)], A[(j + 1) * q.w + X(i)], A[(j + 1) * q.w + X(i + 1)], u, v) * (k === 1 ? 20 : 16);
}
/** Top of the ice sheet (m) at a place in Antarctica or Greenland, or null anywhere else and where there is no ice. */
export function iceSheet(lat, lon) { const lo = unwrapNear(lon, 0), q = sheetAt(lat, lo); return q && iceOf(q, 1, lat, lo) > 60 ? iceOf(q, 0, lat, lo) : null; }
/** In the far north the fine tiles count from the ellipsoid, not from the sea: Reykjavik stood 75 m too high, its shore a wall. How much to take off one, judged against the coarse tile. */
export function ellipsoidLift(fine, coarseAt) {
  const d = []; for (let y = 4; y < 256; y += 8) for (let x = 4; x < 256; x += 8) { const f = fine[y * 256 + x], c = coarseAt(x, y); if (c > 2 && f > 2) d.push(f - c); }
  if (d.length < 40) return 0; d.sort((a, b) => a - b); const m = d[d.length >> 1], spread = d[(d.length * 3) >> 2] - d[d.length >> 2]; return m > 14 && spread < Math.max(30, m) ? m : 0;
}

export class ElevationStream {
  /** loader(z,x,y) -> Promise<Float32Array(65536)>; default uses fetch + createImageBitmap + canvas. */
  constructor({ loader = defaultLoader, onTile = () => {} } = {}) {
    this.loader = loader; this.onTile = onTile;
    this.tiles = new Map(); this.inflight = 0; this.queue = [];
    this.waiters = [];
    this.stats = { loaded: 0, failed: 0 };
    this.offline = false;
  }

  _at(L, lat, lon) {
    const normalLon = unwrapNear(lon,0), x = lon2tx(normalLon,L.z), y = lat2ty(lat, L.z), t = this.tiles.get(tileKey(L.z, x, y));
    if (!t || !t.data) return null;
    const { px, py } = llToPixel(lat, normalLon, L.z);
    const fx = px - x * 256 - 0.5, fy = py - y * 256 - 0.5;
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, d = t.data;
    if (x0 >= 0 && x0 < 255 && y0 >= 0 && y0 < 255) {
      const i = y0 * 256 + x0;
      return mixHeight(d[i], d[i + 1], d[i + 256], d[i + 257], tx, ty);
    }
    // Heights live at pixel centers. The samples straddling a tile edge
    // belong to two tiles. If the neighbor hasn't loaded, extend this edge.
    const pixel = (i, j) => {
      if (i >= 0 && i < 256 && j >= 0 && j < 256) return d[j * 256 + i];
      const dx = Math.floor(i / 256), dy = Math.floor(j / 256);
      const next = this.tiles.get(tileKey(L.z, wrapTileX(x + dx, L.z), y + dy))?.data;
      return next ? next[(j - 256 * dy) * 256 + i - 256 * dx] : d[Math.max(0,Math.min(255,j))*256+Math.max(0,Math.min(255,i))];
    };
    return mixHeight(pixel(x0,y0),pixel(x0+1,y0),pixel(x0,y0+1),pixel(x0+1,y0+1),tx,ty);
  }

  /** Elevation in metres at (lat, lon) from the finest loaded tile, or null. */
  sample(lat, lon) {
    const fine = this._at(LEVELS[0], lat, lon), ice = lat < -60 || lat > 59.4 ? sheetAt(lat, unwrapNear(lon, 0)) : null;
    if (ice) { // the ice sheets
      if (fine !== null && fine > 0.5 && lat > -85) return fine; const lo = unwrapNear(lon, 0), base = lat < -84.9 ? null : this._at(LEVELS[1], lat, lon) ?? this._at(LEVELS[2], lat, lon), thick = iceOf(ice, 1, lat, lo);
      if (base === null) return thick > 60 ? iceOf(ice, 0, lat, lo) : fine;
      const sea = iceOf(ice, 2, lat, lo), land = base + Math.max(0, thick - 100), w = Math.max(0, Math.min(1, base / 80)); return sea * (1 - w) + land * w; // over rock below the sea: shelf ice or open water; over land: the rock and the ice on it
    }
    const mid = this._at(LEVELS[1], lat, lon);
    if (fine !== null) {
      // The source mixes surveys; over tidal flats and some coasts the fine tiles carry 50-200 m bumps where the sea is.
      // Where the coarse tile says open water, a tall fine-tile bump is that artifact, not a hill.
      if (mid !== null && mid <= 8 && fine > mid + (lat > 60 ? 18 : 40)) return mid;
      return fine;
    }
    return mid ?? this._at(LEVELS[2], lat, lon);
  }

  /** Request what the hero needs at (lat, lon); unload what is far away. Cheap enough to call every frame. */
  update(lat, lon) {
    const kx = Math.max(0.05, Math.cos((lat * Math.PI) / 180)) * 111320;
    const want = new Map();
    for (const L of LEVELS) {
      const dLat = L.radius / 111320, dLon = L.radius / kx;
      const x0 = lon2tx(lon - dLon, L.z), x1 = lon2tx(lon + dLon, L.z), y0 = lat2ty(Math.min(85, lat + dLat), L.z), y1 = lat2ty(Math.max(-85, lat - dLat), L.z);
      for (let rawX=x0;rawX<=x1;rawX++) for (let y=y0;y<=y1;y++) {
        const x=wrapTileX(rawX,L.z);
        const B = tileBounds(x, y, L.z), cy = (B.north + B.south) / 2, cx = (B.west + B.east) / 2;
        const d = Math.hypot((cy - lat) * 111320, (unwrapNear(cx,lon) - lon) * kx);
        want.set(tileKey(L.z, x, y), { z: L.z, x, y, d: LEVELS.indexOf(L) * 10 + d / L.radius }); // finest level first: coarse data over a coast smears nearby mountains into the sea
      }
    }
    if (lat > 59.4) this._sink();
    const now = Date.now();
    this.queue = [...want.values()].filter((w) => { const t = this.tiles.get(tileKey(w.z, w.x, w.y)); return !t || (t.state === 'failed' && now - t.at > RETRY_MS); }).sort((a, b) => a.d - b.d);
    if (this.density && !this._dense) { this._dense = true; for (const t of [...this.tiles.values()]) this._tidy(t); }
    while (this.inflight < MAX_INFLIGHT && this.queue.length) this._load(this.queue.shift());
    if (this.tiles.size > want.size + 40) for (const [k, t] of this.tiles) if (!want.has(k) && t.state !== 'loading') this.tiles.delete(k);
  }

  cancelPending(){
    for(const [key,t] of this.tiles)if(t.state==='loading'){
      t.cancelled=true;this.tiles.delete(key);t.controller?.abort();
    }
    this.inflight=0;this.queue=[];
    for(const w of this.waiters)w.res();this.waiters=[];
  }

  _load({ z, x, y }) {
    const key = tileKey(z, x, y), t = { z, x, y, state: 'loading', data: null, at: Date.now(),controller:new AbortController() };
    this.tiles.set(key, t); this.inflight++;
    this.loader(z,x,y,t.controller.signal).then((data) => {
      if(t.cancelled)return;
      data = calmRinging(data, 256, z === 12 ? 80 : z === 9 ? 300 : 900).out; if (z === 12) data = pullNeedles(data).out; t.data = t.raw = data; t.state = 'ready'; this.stats.loaded++; this.offline = false;
      const B = tileBounds(x, y, z), lonPad=(B.east-B.west)/256;
      const latPad=Math.max(tileBounds(x,y-1,z).north-B.north,B.north-B.south,B.south-tileBounds(x,y+1,z).south)/256;
      this.onTile({west:B.west-lonPad,east:B.east+lonPad,north:B.north+latPad,south:B.south-latPad}, z);
    }).catch(() => { if(t.cancelled)return;t.state = 'failed'; t.at = Date.now(); this.stats.failed++; if (!this.stats.loaded) this.offline = true; })
      .finally(() => { if(!t.cancelled){this.inflight--;if(z===12)for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const q=this.tiles.get(tileKey(12,wrapTileX(x+i,12),y+j));if(q)this._tidy(q);}this._wake();} });
  }

  /** Resolves once the z12 tiles under a lat/lon box are loaded or have failed (or after timeoutMs), so buildings get real bases. */
  ready(B, timeoutMs = 5000) {
    const keys = [];
    for (let x = lon2tx(B.west, 12); x <= lon2tx(B.east - 1e-9, 12); x++) for (let y = lat2ty(B.north, 12); y <= lat2ty(B.south + 1e-9, 12); y++) keys.push({ x:wrapTileX(x,12), y });
    const done = () => keys.every(({ x, y }) => { const t = this.tiles.get(tileKey(12, x, y)); return t && t.state !== 'loading' && (t.sunk || t.state === 'failed' || B.south < 59.4) && (t.tidy || t.state === 'failed' || !this.density); });
    for (const { x, y } of keys) if (!this.tiles.has(tileKey(12, x, y)) && this.inflight < MAX_INFLIGHT + 4) this._load({ z: 12, x, y });
    if (done()) return Promise.resolve();
    return new Promise((res) => { const w = { done, res, until: Date.now() + timeoutMs }; this.waiters.push(w); setTimeout(() => this._wake(), timeoutMs + 10); });
  }
  /** Once a tile's neighbours are in, take the roofs out of it. density(lat, lon) -> people per km2, set by the game when the census grid is ready. */
  _tidy(t) {
    if (t.tidy || t.z !== 12 || !t.raw || !this.density) return; const B = tileBounds(t.x, t.y, 12), la = (B.north + B.south) / 2, lo = (B.west + B.east) / 2; if (bareEarth(la, lo)) { t.tidy = true; return; } const near = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = i || j ? this.tiles.get(tileKey(12, wrapTileX(t.x + i, 12), t.y + j)) : t; if (q?.state === 'loading') return; near.push(q?.raw ?? null); }
    t.tidy = true; const C = 17, w = new Float32Array(C * C); let any = 0;
    for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const d = this.density(B.north + ((B.south - B.north) * j) / (C - 1), B.west + ((B.east - B.west) * i) / (C - 1)) ?? 0; w[j * C + i] = Math.min(1, Math.max(0, (d - 1500) / 3500)); any = Math.max(any, w[j * C + i]); } if (!any) return;
    const P = 20, n = 256 + 2 * P, g = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x - P, Y = y - P, i = X < 0 ? 0 : X > 255 ? 2 : 1, j = Y < 0 ? 0 : Y > 255 ? 2 : 1, q = near[j * 3 + i]; g[y * n + x] = q ? q[((Y + 256) % 256) * 256 + ((X + 256) % 256)] : t.raw[Math.min(255, Math.max(0, Y)) * 256 + Math.min(255, Math.max(0, X))]; }
    const crowd = (x, y) => { const u = (x / 255) * (C - 1), v = (y / 255) * (C - 1), a = Math.min(C - 2, u | 0), b = Math.min(C - 2, v | 0), i = b * C + a; return mixHeight(w[i], w[i + 1], w[i + C], w[i + C + 1], u - a, v - b); };
    const { out, most } = flattenRoofs(g, n, P, 38.22 * Math.cos((la * Math.PI) / 180), crowd); if (most < 1.5) return; t.data = out; this.stats.tidied = (this.stats.tidied ?? 0) + 1; this.onTile({ west: B.west, east: B.east, north: B.north, south: B.south }, 12);
  }
  /** Far north: take the ellipsoid's lift out of the fine tiles once the coarse tile under them is in. */
  _sink() {
    for (const t of this.tiles.values()) { if (t.z !== 12 || t.sunk || !t.data) continue; const B = tileBounds(t.x, t.y, 12); if (B.south < 59.4 || sheetAt(B.north, B.west)) { t.sunk = true; continue; }
      const c = this.tiles.get(tileKey(9, t.x >> 3, t.y >> 3)); if (!c) { if (this.inflight < MAX_INFLIGHT + 4) this._load({ z: 9, x: t.x >> 3, y: t.y >> 3 }); continue; } if (c.state === 'loading') continue; t.sunk = true; if (!c.data) continue; const ox = (t.x & 7) * 32, oy = (t.y & 7) * 32, m = ellipsoidLift(t.data, (x, y) => c.data[(oy + (y >> 3)) * 256 + ox + (x >> 3)]); if (!m) continue;
      const low = (d) => { const o = d.slice(); for (let i = 0; i < o.length; i++) if (o[i] > 0) o[i] = o[i] > m + 1 ? o[i] - m : Math.min(o[i], 1); return o; }, raw = low(t.raw); t.data = t.data === t.raw ? raw : low(t.data); t.raw = raw; this.stats.sunk = (this.stats.sunk ?? 0) + 1; this.onTile({ west: B.west, east: B.east, north: B.north, south: B.south }, 12); }
  }
  _wake() { if (this.waiters.length) this._sink(); const now = Date.now(); this.waiters = this.waiters.filter((w) => { if (w.done() || now >= w.until) { w.res(); return false; } return true; }); }
}

let _canvas = null;
async function defaultLoader(z,x,y,signal) {
  const base=starterMapBase();
  if(LOCAL)return localHeights(z,x,y,base);
  const ctl=new AbortController(),abort=()=>ctl.abort();
  if(signal?.aborted)abort();
  else signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,12000);
  try{
    let r;
    r=await fetchStarterMap('terrain',z,x,y,base,ctl.signal) ?? await worldTile('terrain',z,x,y,base,()=>fetch(URL_T(z,x,y),{mode:'cors',signal:ctl.signal}));
    if(ctl.signal.aborted)throw Error('Elevation request cancelled');
  if (!r.ok) throw new Error(`elevation ${r.status}`);
  const bmp = await createImageBitmap(await r.blob());
  if (!_canvas) _canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(256, 256) : Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  const ctx = _canvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, 256, 256); ctx.drawImage(bmp, 0, 0); bmp.close?.();
  return decodeTerrarium(ctx.getImageData(0, 0, 256, 256).data);
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
