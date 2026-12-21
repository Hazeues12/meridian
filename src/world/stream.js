import {Frame} from '../core/geo.js';
import {seamAt} from '../data/road-detail.js';
import { inferredWalk } from '../data/road-rules.js';
// Decides which map tiles the hero needs, loads them (baked New York first, then the network, then partial baked as a last resort),
// waits for real ground under them, then hands them to the building index and the city. Far tiles are dropped again.
// Everything is in the current local frame; reset() is called whenever the frame changes.
import { lon2tx, lat2ty, tileBounds, tileKey, wrapTileX } from '../core/tiles.js';

const Z = 14, MAX_INFLIGHT = 4, RETRY_MS = 30000;

export class WorldStream {
  /**
   * deps: { frame, index, city, groundAt(x,z), elev (ElevationStream|null), baked (BakedTiles|null), net (TileClient|null),
   *         destroyed: Set of location keys, onLoaded(rec), onDropped(rec), radius }
   */
  constructor(deps) {
    Object.assign(this, deps);
    this.radius = deps.radius ?? 7600;
    this.recs = new Map(); this.inflight = 0; this.frameId = 0;
    this.stats = { net: 0, baked: 0, failed: 0, buildings: 0 };
    this.lastNetError = null;
  }

  reset(frame) {
    for (const r of this.recs.values()) if (r.state === 'ready') this._drop(r);
    this.recs.clear(); this.frame = frame; this.frameId++;
  }

  _bounds(x, y) { // a tile's local box (axis-aligned around its projected corners)
    const B = tileBounds(x, y, Z), f = this.frame;
    const c = [f.toLocal(B.north, B.west), f.toLocal(B.north, B.east), f.toLocal(B.south, B.west), f.toLocal(B.south, B.east)];
    const x0 = Math.min(...c.map((p) => p.x)), x1 = Math.max(...c.map((p) => p.x)), z0 = Math.min(...c.map((p) => p.z)), z1 = Math.max(...c.map((p) => p.z));
    return { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2 + 200, ll: B };
  }

  /** Call every frame. speed in m/s: nothing new is requested above 700 m/s, since the city can't be seen at those speeds anyway. */
  update(lat, lon, hx, hz, speed = 0) {
    const kx = Math.max(0.05, Math.cos((lat * Math.PI) / 180)) * 111320, R = this.radius;
    const x0 = lon2tx(lon - R / kx, Z), x1 = lon2tx(lon + R / kx, Z), y0 = lat2ty(lat + R / 111320, Z), y1 = lat2ty(lat - R / 111320, Z);
    const want = [];
    for (let rawX=x0;rawX<=x1;rawX++) for (let y=y0;y<=y1;y++) {
      const x=wrapTileX(rawX,Z);
      const key = tileKey(Z, x, y);
      let r = this.recs.get(key);
      if (!r) { r = { key, x, y, state: 'idle', at: 0, b: this._bounds(x, y) }; this.recs.set(key, r); }
      const d = Math.hypot(r.b.cx - hx, r.b.cz - hz) - r.b.r * 0.6;
      if (d > R) continue;
      if (this.bakedBox && this._inBox(r.b.ll)) continue; // waiting for the baked pack that covers this tile
      if (r.state === 'idle' || (r.state === 'failed' && Date.now() - r.at > RETRY_MS)) want.push({ r, d });
    }
    // drop what is well out of range
    for (const r of this.recs.values()) {
      const d = Math.hypot(r.b.cx - hx, r.b.cz - hz) - r.b.r * 0.6;
      if (d > R + 2500) { if (r.state === 'ready') this._drop(r); if (r.state !== 'loading') this.recs.delete(r.key); }
    }
    if (speed > 700) return;
    want.sort((a, b) => a.d - b.d);
    for (const { r } of want) { if (this.inflight >= MAX_INFLIGHT) break; this._load(r); }
  }

  async _fetch(r, origin) {
    const { baked, net } = this;
    if (baked?.full(r.x, r.y)) { this.stats.baked++; return baked.get(r.x, r.y, origin); }
    if (net?.ok) {
      try { const t = await net.get(r.x, r.y, Z, origin); this.stats.net++; return t; } catch (e) { this.lastNetError = e.message; }
    }
    if (baked?.any(r.x, r.y)) { this.stats.baked++; return baked.get(r.x, r.y, origin); }
    throw new Error(this.lastNetError || 'no source for this tile');
  }

  async _load(r) {
    const fid = this.frameId, origin = { lat: this.frame.lat0, lon: this.frame.lon0 };
    r.state = 'loading'; this.inflight++;
    try {
      const tile = await this._fetch(r, origin);
      if (!tile.baked && this.elev) await this.elev.ready(r.b.ll); // real ground before buildings get their bases
      if (fid !== this.frameId || this.recs.get(r.key) !== r) return; // frame changed or dropped while loading
      this._integrate(r, tile);
    } catch {
      if (fid === this.frameId) { r.state = 'failed'; r.at = Date.now(); this.stats.failed++; }
    } finally { this.inflight--; }
  }

  _integrate(r, tile) {
    r.tile = tile;
    r.blk = this.index.addBlock(tile.arrays, this.groundAt);
    r.state = 'ready'; this.stats.buildings += r.blk.n;
    if (this.destroyed?.size) for (let k = 0; k < tile.keys.length; k++) if (this.destroyed.has(tile.keys[k])) this.index.kill(r.blk.start + k);
    this.city?.addTile(r.key, tile, r.blk, r.b);
    this.onLoaded?.(r);
  }

  _drop(r) {
    this.onDropped?.(r);
    this.city?.removeTile(r.key);
    if (r.blk) { this.index.removeBlock(r.blk); this.stats.buildings -= r.blk.n; }
    r.state = 'idle'; r.tile = null; r.blk = null;
  }

  _inBox(B) { const b = this.bakedBox; return B.east > b.minLon && B.west < b.maxLon && B.north > b.minLat && B.south < b.maxLat; }

  /** Finer elevation arrived for a lat/lon box: re-seat buildings of loaded tiles there and have the city rebuild them. */
  reseat(B) {
    for (const r of this.recs.values()) {
      if (r.state !== 'ready') continue;
      const L = r.b.ll; if (L.east < B.west || L.west > B.east || L.north < B.south || L.south > B.north) continue;
      this.index.reseatBlock(r.blk, this.groundAt); this.city?.markDirty?.(r.key);
    }
  }

  /** Location key of a building slot (for saving destruction), or null. */
  keyOf(i) { for (const r of this.recs.values()) if (r.blk && i >= r.blk.start && i < r.blk.start + r.blk.n) return r.tile.keys[i - r.blk.start] ?? null; return null; }

  tileAt(lat,lon) {
    const r=this.recs.get(tileKey(Z,wrapTileX(lon2tx(lon,Z),Z),lat2ty(lat,Z)));
    return r?.state==='ready'?[r]:[];
  }

  coverageAt(lat,lon){
    const r=this.recs.get(tileKey(Z,wrapTileX(lon2tx(lon,Z),Z),lat2ty(lat,Z)));
    if(!r||r.state==='idle'||r.state==='loading')return {mode:'loading',roads:0,buildings:0};
    if(r.state!=='ready')return {mode:'overview',roads:0,buildings:0};
    const roads=r.tile?.arrays?.r_class?.length??0,buildings=r.blk?.n??0;
    const natural=(r.tile?.arrays?.w_poly?.length??0)>1||(r.tile?.arrays?.p_poly?.length??0)>1;
    return {mode:roads||buildings?'mapped':natural?'open':'overview',roads,buildings};
  }

  /** Loaded tiles whose box comes within m metres of (x,z). */
  near(x, z, m = 0) { const out = []; for (const r of this.recs.values()) if (r.state === 'ready' && x > r.b.x0 - m && x < r.b.x1 + m && z > r.b.z0 - m && z < r.b.z1 + m) out.push(r); return out; }

  /** Nearest named place in loaded tiles (best rank wins within ~2.5 km), or null. */
  placeNear(x, z) {
    let best = null, bs = Infinity;
    for (const r of this.near(x, z, 4000)) for (const p of r.tile.places) { const d=Math.hypot(p.x-x,p.z-z); if(d>2500)continue; const s=d+p.rank*350; if (s < bs) { bs = s; best = p; } }
    return best;
  }

  /** True if tiles with buildings or roads are loaded close to (x,z). */
  hasCity(x, z, m = 400) { return this.near(x, z, m).some((r) => r.blk.n > 0 || r.tile.arrays.r_class.length > 0); }

  pending() { let n = 0; for (const r of this.recs.values()) if (r.state === 'loading') n++; return n; }
}

/** Concatenate the road arrays (and per-vertex road heights) of several tiles, for one Traffic instance. */
export function mergeRoads(recs, roadYOf) {
  let nP = 0, nV = 0;
  for (const r of recs) { nP += r.tile.arrays.r_class.length; nV += r.tile.arrays.r_v.length / 2; }
  const r_class = new Uint8Array(nP), r_dir = new Int8Array(nP), r_flag = new Uint8Array(nP), r_walk = new Uint8Array(nP), r_vstart = new Uint32Array(nP + 1), r_v = new Float32Array(nV * 2), roadY = new Float32Array(nV);
  const r_layer=new Int8Array(nP),r_form=new Uint8Array(nP),r_tile=new Uint16Array(nP),r_seam=new Uint8Array(nV),roadNames=new Array(nP);
  let p0 = 0, v0 = 0, id=0;
  for (const r of recs) {
    const a = r.tile.arrays, n = a.r_class.length, y = roadYOf(r);
    r_class.set(a.r_class, p0); r_flag.set(a.r_flag, p0); if(a.r_dir)r_dir.set(a.r_dir,p0);
    let bounds=r.b;
    if(!bounds&&r.tile.origin&&Number.isInteger(r.tile.z)){
      const ll=tileBounds(r.tile.x,r.tile.y,r.tile.z),f=new Frame(r.tile.origin.lat,r.tile.origin.lon);
      const a=f.toLocal(ll.north,ll.west),b=f.toLocal(ll.south,ll.east);bounds={x0:a.x,z0:a.z,x1:b.x,z1:b.z};
    }
    id++;
    for (let k = 0; k < n; k++) {
      const first=a.r_vstart[k],last=a.r_vstart[k+1]-1,j=p0+k;
      r_vstart[j]=first+v0;r_walk[j]=a.r_walk?.[k]??inferredWalk(a.r_class[k]);
      r_layer[j]=a.r_layer?.[k]??(a.r_flag[k]===1?1:0);r_form[j]=a.r_form?.[k]??0;r_tile[j]=id;
      roadNames[j]=r.tile.roadNames?.[k]??'';
      for(const v of [first,last])r_seam[v0+v]=seamAt(a.r_v[2*v],a.r_v[2*v+1],bounds);
    }
    r_v.set(a.r_v, v0 * 2); if (y) roadY.set(y, v0);
    p0 += n; v0 += a.r_v.length / 2;
  }
  r_vstart[nP] = v0;
  return { arrays: { r_class, ...(recs.some(r=>r.tile.arrays.r_dir)?{r_dir}:{}), r_flag, r_walk, r_layer,r_form,r_tile,r_seam,r_vstart, r_v }, roadY,roadNames };
}
