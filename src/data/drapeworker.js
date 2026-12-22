import { aerialBatch, paintBitmap,usablePhotoSample } from './aerial-batch.js';
import { drapeCoverage } from './drape-coverage.js';
import {unwrapNear} from '../core/tiles.js';
import { readCachedWorldTile, worldTile } from './world-tile-cache.js';
import { fetchStarterMap, setInlineStarterMap } from './starter-map.js';
// Web Worker: fetches OpenFreeMap vector tiles at the zoom that suits a terrain patch and paints the map image for it (data/drape.js).
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { Frame } from '../core/geo.js';
import { paintPatch, tilesFor, tileXY2LL, inAerialCoverage, aerialZoom, tileCornerLL, aerialSource, SAT_URL } from './drape.js';

const TILEJSON = 'https://tiles.openfreemap.org/planet';
let template = null, templateP = null;
const cache = new Map(); // "z/x/y" -> Promise<VectorTile|null>, oldest first
const MAX_CACHE = 260;

async function urlFor(z, x, y) {
  if (!template) { templateP ??= fetch(TILEJSON,{signal:AbortSignal.timeout(6000)}).then((r) => r.json()).then((j) => (template = j.tiles[0])).catch((e) => { templateP = null; throw e; }); await templateP; }
  return template.replace('{z}', z).replace('{x}', x).replace('{y}', y);
}
function getTile(z, x, y, base) {
  const key = `${z}/${x}/${y}`;
  let p = cache.get(key);
  if (p) { cache.delete(key); cache.set(key, p); return p; }
  p = (async () => {
    const r = await fetchStarterMap('vector', z, x, y, base) ?? await worldTile('vector',z,x,y,base,async()=>{if(globalThis.navigator?.onLine===false)throw Error('offline');return fetch(await urlFor(z,x,y),{signal:AbortSignal.timeout(12000)});});
    if (r.status === 204) return null;
    if (!r.ok) throw new Error(`tile ${r.status}`);
    return new VectorTile(new PbfReader(new Uint8Array(await r.arrayBuffer())));
  })();
  p.catch(() => cache.delete(key));
  cache.set(key, p);
  while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
  return p;
}

async function cachedTile(z,x,y,base){
  const key=z+'/'+x+'/'+y;
  if(cache.has(key))try {return await cache.get(key);} catch {}
  const r=await fetchStarterMap('vector',z,x,y,base) ?? await readCachedWorldTile('vector',z,x,y,base);
  if(!r?.ok)return null;
  const tile=new VectorTile(new PbfReader(new Uint8Array(await r.arrayBuffer())));
  cache.set(key,Promise.resolve(tile));
  while(cache.size>MAX_CACHE)cache.delete(cache.keys().next().value);
  return tile;
}

// Far buildings: simple oriented boxes from one z14 tile (the tile's own buildings only, tallest first, capped).
async function farBuildings({ id, origin, x, y, minH, minArea, cap, base }) {
  const vt = await getTile(14, x, y, base);
  const frame = new Frame(origin.lat, origin.lon), out = [];
  const L = vt?.layers.building;
  if (L) for (let i = 0; i < L.length; i++) {
    const f = L.feature(i), p = f.properties; if (p.hide_3d || f.type !== 3) continue;
    for (const ring of f.loadGeometry()) {
      let a2 = 0; for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) a2 += ring[j].x * ring[k].y - ring[k].x * ring[j].y;
      if (a2 <= 0 || ring.length < 3) continue; // holes and slivers
      let gx = 0, gy = 0; for (const q of ring) { gx += q.x; gy += q.y; } gx /= ring.length; gy /= ring.length;
      if (gx < 0 || gx >= 4096 || gy < 0 || gy >= 4096) continue; // the neighbouring tile owns it
      const pts = ring.map((q) => { const [lon, lat] = tileXY2LL(14, x, y, q.x, q.y); return frame.toLocal(lat, lon); });
      let cx = 0, cz = 0; for (const q of pts) { cx += q.x; cz += q.z; } cx /= pts.length; cz /= pts.length;
      let sxx = 0, szz = 0, sxz = 0; for (const q of pts) { const dx = q.x - cx, dz = q.z - cz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
      const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(ang), uz = Math.sin(ang);
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const q of pts) { const dx = q.x - cx, dz = q.z - cz, u = dx * ux + dz * uz, v = -dx * uz + dz * ux; if (u < a0) a0 = u; if (u > a1) a1 = u; if (v < b0) b0 = v; if (v > b1) b1 = v; }
      const w = a1 - a0, d = b1 - b0, area = w * d * 0.8; if (w < 3 || d < 3 || w > 1500 || d > 1500) continue;
      let h = Number(p.render_height); if (!(h > 0) || h === 5) h = area > 2500 ? 9 : area > 600 ? 7 : 5;
      const mh = Math.min(h - 1, Math.max(0, Number(p.render_min_height) || 0));
      if (h < minH && area < minArea) continue;
      const mx = cx + ux * (a0 + a1) / 2 - uz * (b0 + b1) / 2, mz = cz + uz * (a0 + a1) / 2 + ux * (b0 + b1) / 2;
      const col = typeof p.colour === 'string' && /^#[0-9a-f]{6}$/i.test(p.colour) ? parseInt(p.colour.slice(1), 16) : 0;
      out.push([mx, mz, w, d, ang, h, mh, col, (h - mh) * area]);
    }
  }
  out.sort((a, b) => b[8] - a[8]); if (out.length > cap) out.length = cap;
  const box = new Float32Array(out.length * 7), col = new Uint32Array(out.length);
  out.forEach((b, i) => { box.set(b.slice(0, 7), i * 7); col[i] = b[7]; });
  self.postMessage({ id, box, col }, [box.buffer, col.buffer]);
}

const aerialSlot=aerialBatch(6);
let photoCheck;
function photoUsable(bmp){
 const ctx=photoCheck??=(new OffscreenCanvas(12,12)).getContext('2d',{willReadFrequently:true});
 ctx.clearRect(0,0,12,12);ctx.drawImage(bmp,0,0,12,12);
 return usablePhotoSample(ctx.getImageData(0,0,12,12).data);
}
let aerialDown = 0; // consecutive patches where no photo loaded (blocked or offline): stop asking for a while
async function paintAerial(ctx, B, frame, x0, z0, S, px, maxTiles = 64) {
  if (aerialDown >= 4 && Date.now() < aerialRetry) return 'fail';
  let src = aerialSource(B), z = aerialZoom(B, S / px, maxTiles, src.max);
  if (src.max > 14 && z < 15) { src = { url: SAT_URL, max: 14 }; z = aerialZoom(B, S / px, maxTiles, 14); } // zoomed out: one consistent satellite mosaic everywhere (no colour seams between US photos and the rest)
  const k = px / S, list = tilesFor(z, B);
  const got=await Promise.all(list.map(t=>aerialSlot(()=>paintBitmap(async()=>{
    const r=await fetch(src.url(z,t.x,t.y),{signal:AbortSignal.timeout(10000)});
    if(!r.ok)return null;
    return createImageBitmap(await r.blob());
  },bmp=>{
    if(!photoUsable(bmp))return false;
    const a=tileCornerLL(z,t.x,t.y), b=tileCornerLL(z,t.x+1,t.y+1);
    const p=frame.toLocal(a.lat,unwrapNear(a.lon,(B.west+B.east)/2)), q=frame.toLocal(b.lat,unwrapNear(b.lon,(B.west+B.east)/2));
    const dx=(p.x-x0)*k, dy=(p.z-z0)*k, dw=(q.x-p.x)*k, dh=(q.z-p.z)*k;
    ctx.drawImage(bmp,dx,dy,dw,dh);
    if(src.url===SAT_URL){
      ctx.save();
      try{ctx.globalCompositeOperation='screen';ctx.globalAlpha=.45;ctx.drawImage(bmp,dx,dy,dw,dh);}
      finally{ctx.restore();}
    }
  }))));
  const ok=got.filter(Boolean).length;
  if (!ok) { aerialDown++; if (aerialDown >= 4) aerialRetry = Date.now() + 120000; return 'fail'; }
  aerialDown = 0;
  return ok === list.length ? 'ok' : ok >= list.length * 0.7 ? 'ok' : 'partial';
}
let aerialRetry = 0;

self.onmessage = async (e) => {
  if(e.data.inlineStarter){ setInlineStarterMap(e.data.inlineStarter); return; }
  if (e.data.kind === 'buildings') { try { await farBuildings(e.data); } catch (err) { self.postMessage({ id: e.data.id, error: String((err && err.message) || err) }); } return; }
  const { id, origin, x0, z0, S, px, zoom, base } = e.data;
  try {
    const frame = new Frame(origin.lat, origin.lon);
    const c = [frame.toLL(x0, z0), frame.toLL(x0 + S, z0), frame.toLL(x0, z0 + S), frame.toLL(x0 + S, z0 + S)];
    const near=frame.toLL(x0+S/2,z0+S/2).lon, lons=c.map(q=>unwrapNear(q.lon,near));
    const B={north:Math.max(...c.map(q=>q.lat)),south:Math.min(...c.map(q=>q.lat)),west:Math.min(...lons),east:Math.max(...lons)};
    if (e.data.photoOnly) { // roof photos: the aerial picture alone, no map drawn over it
      const canvas = new OffscreenCanvas(px, px), ctx = canvas.getContext('2d');
      const aerial = inAerialCoverage(B) ? await paintAerial(ctx, B, frame, x0, z0, S, px, 160) : 'none';
      if (aerial !== 'ok') throw Error('no aerial photo here');
      const bitmap = canvas.transferToImageBitmap(); self.postMessage({ id, bitmap, aerial }, [bitmap]); return;
    }
    const want = tilesFor(zoom, B).slice(0, 36);
    const {tiles, missing}=await drapeCoverage(zoom,want,(z,x,y)=>getTile(z,x,y,base),(z,x,y)=>cachedTile(z,x,y,base));
    if(missing && !tiles.length && missing===want.length) throw Error('map tiles unreachable');
    const canvas = new OffscreenCanvas(px, px), ctx = canvas.getContext('2d');
    const aerial = e.data.aerial ? await paintAerial(ctx, B, frame, x0, z0, S, px) : 'none'; // real photos of the ground everywhere on Earth
    const drawn = paintPatch(ctx, tiles, { frame, x0, z0, S, px, streetMeshes: !!e.data.streetMeshes, aerial: aerial === 'ok' || aerial === 'partial', layer: () => new OffscreenCanvas(px, px) });
    const bitmap = canvas.transferToImageBitmap();
    self.postMessage({ id, bitmap, drawn, aerial, partial: missing > 0 || aerial === 'partial' }, [bitmap]);
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
