import { worldTile } from '../data/world-tile-cache.js';
import { fetchStarterMap, starterMapBase } from '../data/starter-map.js';
// Real elevation anywhere, streamed from AWS Terrain Tiles (Terrarium PNGs: USGS 3DEP in the US, SRTM / GEBCO elsewhere).
// Three zooms: z12 (~30 m pixels) close to the hero, z9 (~240 m) out to the horizon rings, z6 (~2 km) for the far ring.
// HeightField asks sample() first and falls back to the baked 0.2-degree world grid when nothing is loaded yet (or offline).
import { lon2tx, lat2ty, llToPixel, tileKey, tileBounds, wrapTileX, unwrapNear } from '../core/tiles.js';

const URL_T = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const LEVELS = [{ z: 12, radius: 9000 }, { z: 9, radius: 90000 }, { z: 6, radius: 700000 }];
const MAX_INFLIGHT = 6, RETRY_MS = 60000;

/** Decode Terrarium RGBA pixels to metres. Exported for tests. */
export function decodeTerrarium(rgba) {
  const out = new Float32Array(rgba.length / 4);
  for (let i = 0, o = 0; o < out.length; i += 4, o++) out[o] = rgba[i] * 256 + rgba[i + 1] + rgba[i + 2] / 256 - 32768;
  return out;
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
    const fx = Math.min(255, Math.max(0, px - x * 256 - 0.5)), fy = Math.min(255, Math.max(0, py - y * 256 - 0.5));
    const x0 = Math.min(254, Math.floor(fx)), y0 = Math.min(254, Math.floor(fy)), tx = fx - x0, ty = fy - y0, d = t.data;
    const a = d[y0 * 256 + x0], b = d[y0 * 256 + x0 + 1], c = d[(y0 + 1) * 256 + x0], e = d[(y0 + 1) * 256 + x0 + 1];
    return a * (1 - tx) * (1 - ty) + b * tx * (1 - ty) + c * (1 - tx) * ty + e * tx * ty;
  }

  /** Elevation in metres at (lat, lon) from the finest loaded tile, or null. */
  sample(lat, lon) {
    const fine = this._at(LEVELS[0], lat, lon), mid = this._at(LEVELS[1], lat, lon);
    if (fine !== null) {
      // The source mixes surveys; over tidal flats and some coasts the fine tiles carry 50-200 m bumps where the sea is.
      // Where the coarse tile says open water, a tall fine-tile bump is that artifact, not a hill.
      if (mid !== null && mid <= 8 && fine > mid + 40) return mid;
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
    const now = Date.now();
    this.queue = [...want.values()].filter((w) => { const t = this.tiles.get(tileKey(w.z, w.x, w.y)); return !t || (t.state === 'failed' && now - t.at > RETRY_MS); }).sort((a, b) => a.d - b.d);
    while (this.inflight < MAX_INFLIGHT && this.queue.length) this._load(this.queue.shift());
    if (this.tiles.size > want.size + 40) for (const [k, t] of this.tiles) if (!want.has(k) && t.state !== 'loading') this.tiles.delete(k);
  }

  _load({ z, x, y }) {
    const key = tileKey(z, x, y), t = { z, x, y, state: 'loading', data: null, at: Date.now() };
    this.tiles.set(key, t); this.inflight++;
    this.loader(z, x, y).then((data) => {
      t.data = data; t.state = 'ready'; this.stats.loaded++; this.offline = false;
      this.onTile(tileBounds(x, y, z), z);
    }).catch(() => { t.state = 'failed'; t.at = Date.now(); this.stats.failed++; if (!this.stats.loaded) this.offline = true; })
      .finally(() => { this.inflight--; this._wake(); });
  }

  /** Resolves once the z12 tiles under a lat/lon box are loaded or have failed (or after timeoutMs), so buildings get real bases. */
  ready(B, timeoutMs = 5000) {
    const keys = [];
    for (let x = lon2tx(B.west, 12); x <= lon2tx(B.east - 1e-9, 12); x++) for (let y = lat2ty(B.north, 12); y <= lat2ty(B.south + 1e-9, 12); y++) keys.push({ x:wrapTileX(x,12), y });
    const done = () => keys.every(({ x, y }) => { const t = this.tiles.get(tileKey(12, x, y)); return t && t.state !== 'loading'; });
    for (const { x, y } of keys) if (!this.tiles.has(tileKey(12, x, y)) && this.inflight < MAX_INFLIGHT + 4) this._load({ z: 12, x, y });
    if (done()) return Promise.resolve();
    return new Promise((res) => { const w = { done, res, until: Date.now() + timeoutMs }; this.waiters.push(w); setTimeout(() => this._wake(), timeoutMs + 10); });
  }
  _wake() { const now = Date.now(); this.waiters = this.waiters.filter((w) => { if (w.done() || now >= w.until) { w.res(); return false; } return true; }); }
}

let _canvas = null;
async function defaultLoader(z, x, y) {
  const base=starterMapBase();
  const r = await fetchStarterMap('terrain',z,x,y,base) ?? await worldTile('terrain',z,x,y,base,()=>fetch(URL_T(z,x,y),{mode:'cors',signal:AbortSignal.timeout(12000)}));
  if (!r.ok) throw new Error(`elevation ${r.status}`);
  const bmp = await createImageBitmap(await r.blob());
  if (!_canvas) _canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(256, 256) : Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  const ctx = _canvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, 256, 256); ctx.drawImage(bmp, 0, 0); bmp.close?.();
  return decodeTerrarium(ctx.getImageData(0, 0, 256, 256).data);
}
