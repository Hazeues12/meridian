import {destroyedTileSlots} from '../data/exact-building-duplicates.js';
import { until as till } from '../core/allowance.js';
import {nearPublicPlaces} from '../data/public-places.js';
import {pickDetails} from '../data/detail-pick.js';
import {Frame} from '../core/geo.js';
import {openPassagesSoon} from './passages.js';
import {KnownBridges,knownFor,layDecks} from './bridge-deck.js';
import {seamAt} from '../data/road-detail.js';
import { inferredWalk, canDriveClass } from '../data/road-rules.js';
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
    this.radius = deps.radius ?? 7600;this.maxInflight=deps.maxInflight??MAX_INFLIGHT;
    this.recs = new Map(); this.inflight = 0; this.frameId = 0;
    this.stats = { net: 0, baked: 0, failed: 0, buildings: 0 };
    this.lastNetError = null;
    this.detailJob=null; this.detailCount=0;this.roadJob=null;
    this.detailTileLimit=deps.detailTileLimit??2400;
    this.detailResidentLimit=deps.detailResidentLimit??9000;
  }

  reset(frame) {
    for (const r of this.recs.values()) if (r.state === 'ready') this._drop(r);
    this.recs.clear(); this.frame = frame; this.frameId++;
    this.inflight=0;this.roadJob=null;this.detailJob=null;this.detailJobs=0;this.detailCount=0;this.detailFocus=null;this.lastNetError=null;
    this.net?.recenter?.();
  }

  /** A slow baked-city download must not leave its roads waiting behind
   * failed/stalled live tile requests from the startup fallback. Keep
   * already integrated tiles (and saved destruction) intact. */
  installLaunch(tile){
    this.launchTile=tile;
    const key=tileKey(Z,tile.x,tile.y),r=this.recs.get(key);
    if(r?.state==='loading'){
      r.superseded=true;this.inflight=Math.max(0,this.inflight-1);
      this.recs.set(key,{key,x:r.x,y:r.y,b:r.b,state:'idle',at:0});
    }else if(r?.state==='failed'){r.state='idle';r.at=0;}
  }
  _launchFor(r){
    const t=this.launchTile;
    return t&&t.x===r.x&&t.y===r.y&&Math.abs(this.frame.lat0-t.origin.lat)<1e-9&&Math.abs(this.frame.lon0-t.origin.lon)<1e-9?t:null;
  }
  installBaked(baked){
    this.baked=baked;this.bakedBox=null;this.launchTile=null;
    for(const r of this.recs.values()){
      if(r.state==='ready'||!baked.any(r.x,r.y))continue;
      if(r.state==='loading'&&baked.full(r.x,r.y)){
        r.superseded=true;this.inflight=Math.max(0,this.inflight-1);
        this.recs.set(r.key,{key:r.key,x:r.x,y:r.y,b:r.b,state:'idle',at:0});
      }else if(r.state==='failed'){r.state='idle';r.at=0;}
    }
  }

  _bounds(x, y) { // a tile's local box (axis-aligned around its projected corners)
    const B = tileBounds(x, y, Z), f = this.frame;
    const c = [f.toLocal(B.north, B.west), f.toLocal(B.north, B.east), f.toLocal(B.south, B.west), f.toLocal(B.south, B.east)];
    const x0 = Math.min(...c.map((p) => p.x)), x1 = Math.max(...c.map((p) => p.x)), z0 = Math.min(...c.map((p) => p.z)), z1 = Math.max(...c.map((p) => p.z));
    return { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2 + 200, ll: B };
  }

  /** Call every frame. speed in m/s: nothing new is requested above 700 m/s, since the city can't be seen at those speeds anyway. */
  update(lat, lon, hx, hz, speed = 0) {
    this.seat();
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
      if (this.bakedBox && this._inBox(r.b.ll) && !this._launchFor(r)) continue; // waiting for the baked pack that covers this tile
      if (r.state === 'idle' || (r.state === 'failed' && Date.now() - r.at > RETRY_MS)) want.push({ r, d });
    }
    // drop what is well out of range
    for (const r of this.recs.values()) {
      const d = Math.hypot(r.b.cx - hx, r.b.cz - hz) - r.b.r * 0.6;
      if (d > R + (this.retentionMargin??2500)) { if (r.state === 'ready') this._drop(r); if (r.state !== 'loading') this.recs.delete(r.key); }
    }
    this.detailFocus={x:hx,z:hz,speed};
    if (speed > 700) return;
    const target=tileKey(Z,wrapTileX(lon2tx(lon,Z),Z),lat2ty(lat,Z));
    want.sort((a,b)=>Number(b.r.key===target)-Number(a.r.key===target)||a.d-b.d);
    for (const { r } of want) { if (this.inflight >= (this.ascentLoad?Math.min(1,this.maxInflight):this.maxInflight)) break; this._load(r); }
    if(!this.ascentLoad&&speed<420&&(!this.deferDetail||!this.inflight&&!want.length)){this._nearbyDetail(lon2tx(lon,Z),lat2ty(lat,Z),hx,hz);if(speed<65)this._nearbyBakedRoads(target,hx,hz);}
  }

  // The legacy NYC bake intentionally omitted service roads and paths. Keep the
  // baked buildings and playable launch; replace only roads from a successful
  // detailed tile, one nearby tile at a time. Offline fallback stays intact.
  _nearbyBakedRoads(target,hx,hz){
    if(this.roadJob||this.inflight>=this.maxInflight-1||!this.net?.getRoads)return;
    const eligible=r=>r?.state==='ready'&&r.tile?.baked&&!r.roadDetail&&Date.now()>=(r.roadRetry??0);
    let next=this.recs.get(target);
    if(!eligible(next))next=this.near(hx,hz,1300).filter(eligible).sort((a,b)=>Math.hypot(a.b.cx-hx,a.b.cz-hz)-Math.hypot(b.b.cx-hx,b.b.cz-hz))[0];
    if(!next)return;
    const fid=this.frameId,origin={lat:this.frame.lat0,lon:this.frame.lon0};this.roadJob=next;
    void this.net.getRoads(next.x,next.y,Z,origin).then(snapshot=>{
      if(fid!==this.frameId||this.recs.get(next.key)!==next||next.state!=='ready')return;
      if(!snapshot?.arrays?.r_class?.length){next.roadRetry=Date.now()+60000;return;}
      // No guessed omissions: a suspiciously empty replacement does not remove the baked roads.
      const prior=next.tile.arrays.r_class.length;
      if(prior>10&&snapshot.arrays.r_class.length<prior*.35){next.roadRetry=Date.now()+60000;return;}
      Object.assign(next.tile.arrays,snapshot.arrays);next.tile.roadNames=snapshot.roadNames;next.tile.roadGuide=snapshot.roadGuide;next.tile.roadJunctions=snapshot.roadJunctions;next.tile.stations=snapshot.stations;next.tile.stops=snapshot.stops;next.tile.lots=snapshot.lots;next.tile.hiddenRoadNames=snapshot.hiddenRoadNames;
      Object.assign(next.tile.stats,snapshot.stats);next.roadDetail=true;
      this.city?.replaceRoads?.(next.key);this.onRoadDetail?.(next);
    }).catch(()=>{if(fid===this.frameId)next.roadRetry=Date.now()+60000;}).finally(()=>{if(this.roadJob===next)this.roadJob=null;});
  }

  _nearbyDetail(x,y,hx,hz){
    if(this.detailJobs>=(this.detailParallel??1)||!this.net?.overture||!this.net.getDetail||this.detailResidentLimit-this.detailCount<120)return;
    const here=this.recs.get(tileKey(Z,wrapTileX(x,Z),y));
    if(here?.state!=='ready')return; // never queue ahead of the playable base tile
    const due=r=>r?.state==='ready'&&!r.detailBusy&&r.vecOnline&&!r.extra&&Date.now()>=(r.detailRetry??0);
    let next=due(here)?here:null;
    if(!next){
      const reach=this.detailReach??325;let best=reach;
      for(const r of this.near(hx,hz,reach)){
        if(!due(r))continue;
        const b=r.b,d=Math.hypot(Math.max(0,b.x0-hx,hx-b.x1),Math.max(0,b.z0-hz,hz-b.z1));
        if(d<best){best=d;next=r;}
      }
    }
    if(next)void this._loadDetail(next);
  }

  async _loadDetail(r){
    const fid=this.frameId, origin={lat:this.frame.lat0,lon:this.frame.lon0};
    this.detailJob=r;r.detailBusy=true;this.detailJobs=(this.detailJobs||0)+1;
    try{
      const raw=await this.net.getDetail(r.x,r.y,Z,origin);
      if(fid!==this.frameId||this.recs.get(r.key)!==r||r.state!=='ready'||!this.net.overture)return;
      if(this.ascentLoad){r.detailRetry=Date.now()+3000;return;}
      if(!raw){r.detailRetry=Date.now()+60000;return;}
      r.detailDone=true;
      // Optional richer style data can arrive after the playable footprint.
      // Update only the exact resident source feature + centroid, not the road
      // graph, height, damage state or building slots.
      if(raw.archUpdates?.length&&r.tile.arrays.b_id){
        const updates=new Map(raw.archUpdates.map(([id,coord,meta])=>[id+'|'+coord,meta]));
        let changed=false;
        for(let j=0;j<r.blk.n;j++){
          const id=r.tile.arrays.b_id[j];if(!id)continue;
          const coord=r.tile.keys[j].split(',').slice(0,2).join(','),meta=updates.get(id+'|'+coord),slot=r.blk.start+j;
          if(meta&&!this.index.architecture.has(slot)){this.index.setArchitecture(slot,meta);changed=true;}
        }
        if(changed)this.city?.markDirty?.(r.key);
      }
      if(!raw.keys.length){r.detailRetry=Infinity;return;}
      const f=this.detailFocus,b=r.b;
      if(!f||Math.hypot(Math.max(0,b.x0-f.x,f.x-b.x1),Math.max(0,b.z0-f.z,f.z-b.z1))>(this.detailReach??325)+700){
        r.detailRetry=Date.now()+3000;return;
      }
      const limit=Math.min(this.detailTileLimit,this.detailResidentLimit-this.detailCount);
      if(limit<120)return;
      const picked=pickDetails(raw,f.x,f.z,limit);
      if(!picked.keys.length){r.detailRetry=Date.now()+8000;return;}
      const tile=await this._passages(r,picked,r.tile);
      if(fid!==this.frameId||this.recs.get(r.key)!==r||r.state!=='ready')return;
      r.detailCut=picked.keys.length<raw.keys.length;
      const I=this.index, blk=await I.addBlockSoon(tile.arrays,this.groundAt,()=>till(2)), key=r.key+':detail';
      if(fid!==this.frameId||this.recs.get(r.key)!==r||r.state!=='ready'||!blk){if(blk)I.removeBlock(blk);return;}
      r.extra={tile,blk,key}; this.detailCount+=blk.n; this.stats.buildings+=blk.n;
      for(const k of destroyedTileSlots(tile,this.destroyed))this.index.kill(blk.start+k);
      this.city?.addTile(key,tile,blk,r.b);this.onDetail?.(r);
    }catch{r.detailRetry=Date.now()+60000;}
    finally{r.detailBusy=false;if(fid===this.frameId)this.detailJobs=Math.max(0,this.detailJobs-1);if(this.detailJob===r)this.detailJob=null;}
  }

  /** Estimated houses for a mapped town without mapped buildings (world/suburbs.js decides where). */
  addEstimated(r,tile){
    if(r.est||r.state!=='ready')return;const blk=this.index.addBlock(tile.arrays,this.groundAt),key=r.key+':est';r.est={tile,blk,key};this.stats.buildings+=blk.n;
    for(const k of destroyedTileSlots(tile,this.destroyed))this.index.kill(blk.start+k);
    this.city?.addTile(key,tile,blk,r.b);
  }

  async _fetch(r, origin) {
    const { baked, net } = this; const fid=this.frameId;
    if (baked?.full(r.x, r.y)) { this.stats.baked++; return baked.get(r.x, r.y, origin); }
    const launch=this._launchFor(r);if(launch){this.stats.baked++;return launch;}
    if (net?.ok) {
      try { const t = await net.get(r.x, r.y, Z, origin); if(fid!==this.frameId||this.recs.get(r.key)!==r)throw Error('Old map request');r.vecOnline=true; this.stats.net++; return t; } catch (e) { if(fid!==this.frameId||this.recs.get(r.key)!==r)throw e;this.lastNetError = e.message; }
    }
    if (this.baked?.any(r.x, r.y)) { this.stats.baked++; return this.baked.get(r.x, r.y, origin); }
    throw new Error(this.lastNetError || 'no source for this tile');
  }

  async _load(r) {
    const fid = this.frameId, origin = { lat: this.frame.lat0, lon: this.frame.lon0 };
    r.state = 'loading'; this.inflight++;
    try {
      // Start the exact height request concurrently with the vector request.
      // Baked NYC already owns the correct grid, so don't wait on remote DEM.
      const ownBake=this.baked?.full(r.x,r.y)||this._launchFor(r);
      const heightWait=!ownBake&&this.elev?.cancelPending?this.elev.ready(r.b.ll):null;
      heightWait?.catch(()=>{});
      const tile = await this._fetch(r, origin);
      if(fid!==this.frameId||this.recs.get(r.key)!==r)return; // do not start old-city elevation after travel
      if (!tile.baked && this.elev) await (heightWait??this.elev.ready(r.b.ll)); // real ground before buildings get their bases
      if (fid !== this.frameId || this.recs.get(r.key) !== r) return; // frame changed or dropped while loading
      const cut = await this._passages(r, tile);
      if (fid !== this.frameId || this.recs.get(r.key) !== r) return;
      const I = this.index, blk = this.stats.buildings ? await I.addBlockSoon(cut.arrays, this.groundAt, () => till(2)) : I.addBlock(cut.arrays, this.groundAt); // the ground you start on comes in one go
      if (fid !== this.frameId || this.recs.get(r.key) !== r || !blk) { if (blk) I.removeBlock(blk); return; }
      this._integrate(r, cut, blk);
    } catch {
      if (fid === this.frameId && this.recs.get(r.key)===r) { r.state = 'failed'; r.at = Date.now(); this.stats.failed++; }
    } finally { if(fid===this.frameId&&!r.superseded)this.inflight--; }
  }

  /** Cut the ways that this tile's roads take through its buildings (world/passages.js). roads: a tile to take the roads from, when the buildings came alone. */
  async _passages(r, tile, roads = null) {
    if (!r.b || !tile?.arrays?.b_n?.length) return tile;
    try {
      const net = roads?.arrays, a = net ? { ...tile.arrays, ...Object.fromEntries(Object.entries(net).filter(([k]) => k.startsWith('r_') || k.startsWith('x_'))) } : tile.arrays, whole = net ? { ...tile, arrays: a } : tile;
      const decks = () => { const known = this.city ? (this.city.known ??= new KnownBridges()) : null, q = { tile: whole, b: r.b }; layDecks(q, [q], this.groundAt, knownFor(known, this.frame, r.b, this.groundAt)); return q.roadY; };
      const out = await openPassagesSoon(whole, decks, this.groundAt, this.stats.buildings ? 3 : 1e9); // the ground you start on comes in one go
      if (out === whole) return tile;
      return net ? { ...out, arrays: { ...tile.arrays, ...Object.fromEntries(Object.entries(out.arrays).filter(([k]) => k.startsWith('b_'))) } } : out;
    } catch (e) { this.passageError = String(e?.message ?? e).slice(0, 160); return tile; }
  }

  _integrate(r, tile, blk) {
    r.tile = tile;
    r.blk = blk ?? this.index.addBlock(tile.arrays, this.groundAt);
    r.state = 'ready'; this.stats.buildings += r.blk.n;
    for(const k of destroyedTileSlots(tile,this.destroyed))this.index.kill(r.blk.start+k);
    this.city?.addTile(r.key, tile, r.blk, r.b);
    this.onLoaded?.(r);
  }

  _drop(r) {
    this.onDropped?.(r);
    this.city?.removeTile(r.key);
    if(r.extra){const {key,blk}=r.extra;this.city?.removeTile(key);this.index.removeBlock(blk);this.detailCount-=blk.n;this.stats.buildings-=blk.n;r.extra=null;}
    if(r.est){this.city?.removeTile(r.est.key);this.index.removeBlock(r.est.blk);this.stats.buildings-=r.est.blk.n;r.est=null;}
    r.detailDone=r.detailCut=r.estDone=r.roadDetail=false;r.detailRetry=0;
    if (r.blk) { this.index.removeBlock(r.blk); this.stats.buildings -= r.blk.n; }
    r.state = 'idle'; r.tile = null; r.blk = null;
  }

  _inBox(B) { const b = this.bakedBox; return B.east > b.minLon && B.west < b.maxLon && B.north > b.minLat && B.south < b.maxLat; }

  /** Finer elevation arrived for a lat/lon box: re-seat buildings of loaded tiles there and have the city rebuild them. */
  /** The ground changed under these tiles: put their buildings back on it, a few milliseconds a frame. */
  reseat(B) {
    this.seats ??= new Map();
    for (const r of this.recs.values()) {
      if (r.state !== 'ready') continue;
      const L = r.b.ll; if (L.east < B.west || L.west > B.east || L.north < B.south || L.south > B.north) continue;
      for (const q of [{ blk: r.blk, key: r.key }, r.extra, r.est]) if (q) this.seats.set(q.key, { r, q, i: q.blk.start });
    }
  }
  seat(budget = 2) {
    const S = this.seats; if (!S?.size) return; const I = this.index, end = till(budget);
    for (const [key, s] of S) {
      const b = s.q.blk, stop = b.start + b.n; if (this.recs.get(s.r.key) !== s.r || s.r.state !== 'ready' || I.blocks && !I.blocks.has(b)) { S.delete(key); continue; }
      for (; s.i < stop; s.i++) { if (I.valid[s.i]) I._seat(s.i, this.groundAt); if ((s.i & 7) === 7 && performance.now() > end) { s.i++; if (s.i < stop) return; break; } }
      if (s.i >= stop) { S.delete(key); this.city?.markDirty?.(s.q.key); } if (performance.now() > end) return;
    }
  }

  /** Location key of a building slot (for saving destruction), or null. */
  keyOf(i) { for (const r of this.recs.values()) for(const part of [r,r.extra,r.est]) if (part?.blk && i >= part.blk.start && i < part.blk.start + part.blk.n) return part.tile.keys[i - part.blk.start] ?? null; return null; }

  tileAt(lat,lon) {
    const r=this.recs.get(tileKey(Z,wrapTileX(lon2tx(lon,Z),Z),lat2ty(lat,Z)));
    return r?.state==='ready'?[r]:[];
  }

  coverageAt(lat,lon){
    const r=this.recs.get(tileKey(Z,wrapTileX(lon2tx(lon,Z),Z),lat2ty(lat,Z)));
    if(!r||r.state==='idle'||r.state==='loading')return {mode:'loading',roads:0,buildings:0};
    if(r.state!=='ready')return {mode:'overview',roads:0,buildings:0};
    const roads=r.tile?.arrays?.r_class?.length??0,mapOnly=r.tile?.arrays?.u_kind?.length??0,buildings=(r.blk?.n??0)+(r.extra?.blk.n??0);
    const natural=(r.tile?.arrays?.w_poly?.length??0)>1||(r.tile?.arrays?.p_poly?.length??0)>1;
    return {mode:roads||buildings||mapOnly?'mapped':natural?'open':'overview',roads,buildings,...(r.tile?.estimated?{estimated:true}:{}),...(mapOnly?{mapOnly}:{}),...(r.tile?.stats?.serviceRoads?{serviceRoads:r.tile.stats.serviceRoads}:{}),...(r.tile?.stats?.restrictedRoads?{restrictedRoads:r.tile.stats.restrictedRoads}:{}),...(r.tile?.baked?{roadSource:r.roadDetail?'OSM detail + baked buildings':'baked snapshot'}:{}),...(r.extra?{supplement:r.extra.blk.n}:{}),...(r.tile?.stats?.addedFromLINZ?{localFootprints:r.tile.stats.addedFromLINZ}:{})};
  }

  /** Loaded tiles whose box comes within m metres of (x,z). */
  near(x, z, m = 0) { const out = []; for (const r of this.recs.values()) if (r.state === 'ready' && x > r.b.x0 - m && x < r.b.x1 + m && z > r.b.z0 - m && z < r.b.z1 + m) out.push(r); return out; }

  publicPlacesNear(x,z,max=1200,limit=12){return nearPublicPlaces(this.near(x,z,max),x,z,max,limit);}

  /** Nearest named place in loaded tiles (best rank wins within ~2.5 km), or null. */
  placeNear(x, z, settlementOnly=false) {
    let best = null, bs = Infinity;
    for (const r of this.near(x, z, 4000)) for (const p of r.tile.places) { if(settlementOnly&&!['city','town','village','hamlet'].includes(p.cls))continue; const d=Math.hypot(p.x-x,p.z-z); if(d>2500)continue; const s=d+p.rank*350; if (s < bs) { bs = s; best = p; } }
    return best;
  }

  /** Out in the wild: the park or reserve this spot lies in (a national park first), and the named summit close by. */
  wildNear(x, z) {
    let park = null, peak = null, bd = 1800; const rank = (c) => (/national/.test(c) ? 0 : /reserve|protected/.test(c) ? 2 : 1), inside = (r) => { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; };
    for (const r of this.near(x, z, 1800)) for (const n of r.tile?.nature ?? []) { if (n.cls === 'peak') { const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; peak = n; } } else if ((!park || rank(n.cls) < rank(park.cls) || rank(n.cls) === rank(park.cls) && /National Park/.test(n.name) && !/National Park/.test(park.name)) && inside(n.ring)) park = n; }
    return { park, peak, distance: bd };
  }

  /** True if tiles with buildings or roads are loaded close to (x,z). */
  hasCity(x, z, m = 400) { return this.near(x, z, m).some((r) => r.blk.n > 0 || r.tile.arrays.r_class.length > 0); }

  pending() { let n = 0; for (const r of this.recs.values()) if (r.state === 'loading') n++; return n; }
}

/** Concatenate the road arrays (and per-vertex road heights) of several tiles, for one Traffic instance. */
export function mergeRoads(recs,roadYOf){const gen=mergeRoadsSteps(recs,roadYOf);let r;do{r=gen.next();}while(!r.done);return r.value;}
export function* mergeRoadsSteps(recs, roadYOf) {
  let nP = 0, nV = 0;
  for (const r of recs) { nP += r.tile.arrays.r_class.length; nV += r.tile.arrays.r_v.length / 2; }
  const r_class = new Uint8Array(nP), r_dir = new Int8Array(nP), r_flag = new Uint8Array(nP), r_walk = new Uint8Array(nP), r_drive = new Uint8Array(nP), r_vstart = new Uint32Array(nP + 1), r_v = new Float32Array(nV * 2), roadY = new Float32Array(nV);
  const r_layer=new Int8Array(nP),r_form=new Uint8Array(nP),r_lanes=new Uint8Array(nP),r_surface=new Uint8Array(nP),r_tile=new Uint16Array(nP),r_seam=new Uint8Array(nV),r_bank=new Uint8Array(nP),roadNames=new Array(nP),roadGuide=new Array(nP),roadJunctions=[];
  let p0 = 0, v0 = 0, id=0;
  for (const r of recs) {
    yield;const a = r.tile.arrays, n = a.r_class.length, y = roadYOf(r);
    r_class.set(a.r_class, p0); r_flag.set(a.r_flag, p0); if(a.r_bank)r_bank.set(a.r_bank,p0); if(a.r_dir)r_dir.set(a.r_dir,p0);
    let bounds=r.b;
    if(!bounds&&r.tile.origin&&Number.isInteger(r.tile.z)){
      const ll=tileBounds(r.tile.x,r.tile.y,r.tile.z),f=new Frame(r.tile.origin.lat,r.tile.origin.lon);
      const a=f.toLocal(ll.north,ll.west),b=f.toLocal(ll.south,ll.east);bounds={x0:a.x,z0:a.z,x1:b.x,z1:b.z};
    }
    id++;roadJunctions.push(...(r.tile.roadJunctions??[]));
    for (let k = 0; k < n; k++) {
      if(k%256===0)yield;
      const first=a.r_vstart[k],last=a.r_vstart[k+1]-1,j=p0+k;
      r_vstart[j]=first+v0;r_walk[j]=a.r_walk?.[k]??inferredWalk(a.r_class[k]);r_drive[j]=a.r_drive?.[k]??(canDriveClass(a.r_class[k])?1:0);
      r_layer[j]=a.r_layer?.[k]??(a.r_flag[k]===1?1:0);r_form[j]=a.r_form?.[k]??0;r_lanes[j]=a.r_lanes?.[k]??0;r_surface[j]=a.r_surface?.[k]??0;r_tile[j]=id;
      roadNames[j]=r.tile.roadNames?.[k]??'';roadGuide[j]=r.tile.roadGuide?.[k]??null;
      for(const v of [first,last])r_seam[v0+v]=seamAt(a.r_v[2*v],a.r_v[2*v+1],bounds);
    }
    r_v.set(a.r_v, v0 * 2); if (y) roadY.set(y, v0);
    p0 += n; v0 += a.r_v.length / 2;
  }
  r_vstart[nP] = v0;
  return { arrays: { r_class, ...(recs.some(r=>r.tile.arrays.r_dir)?{r_dir}:{}), r_flag, r_walk, r_drive, r_layer,r_form,r_lanes,r_surface,r_tile,r_seam,r_bank,r_vstart, r_v }, roadY,roadNames,roadGuide,roadJunctions };
}
