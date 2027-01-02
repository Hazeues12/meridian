import {paintDecodedMap} from './decoded-map-paint.js';
import { aerialBatch, paintBitmap,usablePhotoSample,hazeOf } from './aerial-batch.js';
import { drapeCoverage } from './drape-coverage.js';
import {unwrapNear} from '../core/tiles.js';
import { readCachedWorldTile, worldTile } from './world-tile-cache.js';
import { fetchStarterMap, setInlineStarterMap } from './starter-map.js';
import { LOCAL, best } from './localmap.js'; import { localVector } from './local-tiles.js';
// Web Worker: fetches OpenFreeMap vector tiles at the zoom that suits a terrain patch and paints the map image for it (data/drape.js).
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { Frame } from '../core/geo.js';
import { paintPatch, tilesFor, tileXY2LL, inAerialCoverage, aerialZoom, tileCornerLL, AERIAL_URL, SAT_URL, satTone } from './drape.js';
import { canopyOf, crownsOf } from './canopy.js';
import { orthoFor, orthoResult, NAIP_URL, merc } from './ortho-sources.js';

const TILEJSON = 'https://tiles.openfreemap.org/planet';
let template = null, templateP = null;
const cache = new Map(); // "z/x/y" -> Promise<VectorTile|null>, oldest first
const MAX_CACHE = 260;const vectorSlot=aerialBatch(5);

async function urlFor(z, x, y) {
  if (!template) { templateP ??= fetch(TILEJSON,{signal:AbortSignal.timeout(6000)}).then((r) => r.json()).then((j) => (template = j.tiles[0])).catch((e) => { templateP = null; throw e; }); await templateP; }
  return template.replace('{z}', z).replace('{x}', x).replace('{y}', y);
}
function getTile(z, x, y, base) {
  const key = `${z}/${x}/${y}`;
  let p = cache.get(key);
  if (p) { cache.delete(key); cache.set(key, p); return p; }
  p = (async () => {
    if (LOCAL) { const b = await localVector(z, x, y, base); return b ? new VectorTile(new PbfReader(b)) : null; }
    const r = await fetchStarterMap('vector', z, x, y, base) ?? await worldTile('vector',z,x,y,base,async()=>{if(globalThis.navigator?.onLine===false)throw Error('offline');return vectorSlot(async()=>fetch(await urlFor(z,x,y),{signal:AbortSignal.timeout(8000),priority:'low'}));});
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
/** Draws one picture tile, or the part of a bigger one that covers it, onto a patch. */
function putTile(ctx, bmp, from, z, t, B, frame, x0, z0, k, comp) {
  const a = tileCornerLL(z, t.x, t.y), b = tileCornerLL(z, t.x + 1, t.y + 1), mid = (B.west + B.east) / 2, p = frame.toLocal(a.lat, unwrapNear(a.lon, mid)), q = frame.toLocal(b.lat, unwrapNear(b.lon, mid));
  const d = [(p.x - x0) * k, (p.z - z0) * k, (q.x - p.x) * k + 0.6, (q.z - p.z) * k + 0.6], f = 2 ** (z - from.z), w = bmp.width / f, src = [(t.x - from.x * f) * w, (t.y - from.y * f) * w, w, w]; // 0.6: no hairline between tiles
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(bmp, ...src, ...d); if (comp) { ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = comp; ctx.drawImage(bmp, ...src, ...d); } ctx.restore();
}
const PICS = /iPhone|iPad|Android|Mobile/.test(self.navigator?.userAgent ?? '') ? 12 : 40, pics = new Map(); // decoded packed pictures, about a megabyte each
async function localPic(kind, z, x, y, base) {
  const t = await best(kind, z, x, y, base); if (!t) return null; const key = kind + t.z + '/' + t.x + '/' + t.y; let p = pics.get(key);
  if (!p) { p = createImageBitmap(new Blob([t.bytes], { type: 'image/webp' })); pics.set(key, p); if (pics.size > PICS) { const k = pics.keys().next().value; pics.get(k).then((b) => b.close?.(), () => {}); pics.delete(k); } }
  return { bmp: await p, from: t };
}
/** The packed satellite picture. Where a patch is finer than the packed picture, the nearest coarser one is stretched. */
async function paintLocal(ctx, B, frame, x0, z0, S, px, base, kind = 'sat', comp = 0.45) {
  const mpp = S / px, k = px / S; let z = Math.max(0, Math.min(12, aerialZoom(B, mpp, 40, 12))), n = 0; ctx.save();
  // coarse first, fine on top: a town's sharp picture sits on its county's soft one with no hole
  const from = []; for (const t of tilesFor(z, B)) { const q = await best(kind, z, t.x, t.y, base); if (q) from.push([t, q.z]); } from.sort((a, b) => a[1] - b[1]);
  for (const [t] of from) { const q = await localPic(kind, z, t.x, t.y, base); if (q) { putTile(ctx, q.bmp, q.from, z, t, B, frame, x0, z0, k, comp); n++; } } ctx.restore(); return n ? 'ok' : 'none';
}
const NIGHT_URL = (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/${z}/${y}/${x}.png`; // NASA Earth Observatory / Suomi NPP VIIRS, public domain
let nightDown = 0; const nights = new Map();
async function nightPic(z, x, y) { const key = z + '/' + x + '/' + y; let p = nights.get(key); if (!p) { p = fetch(NIGHT_URL(z, x, y), { signal: AbortSignal.timeout(9000) }).then((r) => { if (!r.ok) throw Error(r.status); return r.blob(); }).then((b) => createImageBitmap(b)); nights.set(key, p); p.catch(() => nights.delete(key)); if (nights.size > 60) nights.delete(nights.keys().next().value); } return p; }
const LAMP = { motorway: [15, 0.8], trunk: [14, 0.78], primary: [12, 0.74], secondary: [11, 0.7], tertiary: [10, 0.6], minor: [7, 0.27], service: [5, 0.2] };
/** How the patch glows after dark: the city lights satellites measured, gathered onto the real streets as you come closer. */
async function paintGlow(tiles, B, frame, x0, z0, S, px, base) {
  if (Date.now() < nightDown) return null; const c = new OffscreenCanvas(px, px), g = c.getContext('2d'), mpp = S / px, k = px / S; g.fillStyle = '#000'; g.fillRect(0, 0, px, px); let n = 0;
  const bm = new OffscreenCanvas(px, px), b = bm.getContext('2d'); b.fillStyle = '#000'; b.fillRect(0, 0, px, px);
  if (LOCAL) n = (await paintLocal(b, B, frame, x0, z0, S, px, base, 'night', 0)) === 'ok' ? 1 : 0;
  else { const z = aerialZoom(B, mpp, 24, 8); try { await Promise.all(tilesFor(z, B).map(async (t) => { const q = await nightPic(z, t.x, t.y); putTile(b, q, { z, ...t }, z, t, B, frame, x0, z0, k, 0); n++; })); } catch { if (!n) { nightDown = Date.now() + 60000; return null; } } }
  if (!n) return null;
  if (mpp < 200) { // street lamps along the mapped roads
    g.lineCap = 'round'; g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter';
    for (const t of tiles) { const L = t.vt.layers.transportation; if (!L) continue; const lx = frame.toLocal(...tileXY2LL(t.z, t.x, t.y, 0, 0).reverse()), hx = frame.toLocal(...tileXY2LL(t.z, t.x, t.y, 4096, 4096).reverse()), sx = (hx.x - lx.x) / 4096 * k, sy = (hx.z - lx.z) / 4096 * k, ax = (lx.x - x0) * k, ay = (lx.z - z0) * k;
      g.save(); g.beginPath(); g.rect(ax, ay, 4096 * sx, 4096 * sy); g.clip();
      for (let i = 0; i < L.length; i++) { const f = L.feature(i), s = LAMP[f.properties.class]; if (!s || f.type !== 2 || f.properties.brunnel === 'tunnel' || (s[1] < 0.6 && mpp > 45)) continue; const geo = f.loadGeometry(); g.beginPath(); for (const r of geo) r.forEach((q, j) => (j ? g.lineTo(ax + q.x * sx, ay + q.y * sy) : g.moveTo(ax + q.x * sx, ay + q.y * sy)));
        const w = Math.max(s[1] > 0.7 ? 1.1 : 0.8, s[0] / mpp); g.strokeStyle = f.properties.class === 'motorway' ? '#ffdca8' : '#ffb765'; if (mpp < 40) { g.globalAlpha = s[1] * 0.16; g.lineWidth = w * 4.5; g.stroke(); } g.globalAlpha = s[1] * (mpp > 60 ? 0.6 : 1); g.lineWidth = w; g.stroke(); }
      g.restore(); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'multiply'; b.globalCompositeOperation = 'lighter'; b.drawImage(bm, 0, 0); b.drawImage(bm, 0, 0); g.drawImage(bm, 0, 0); // lit roads only where the satellite saw light; tripled, so a village still shows its streets
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = mpp < 20 ? 0.04 : mpp < 60 ? 0.07 : 0.12; g.drawImage(bm, 0, 0);
  } else { // from very high: bright cores, fine webs of light between them, warm as sodium lamps; squaring keeps the picture from washing out white
    g.globalCompositeOperation = 'lighter'; g.drawImage(bm, 0, 0); g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(0, 0, px, px); // the source's browns would square into fire
    { const lum = new OffscreenCanvas(px, px); lum.getContext('2d').drawImage(c, 0, 0); g.globalCompositeOperation = 'multiply'; g.drawImage(lum, 0, 0); g.drawImage(lum, 0, 0); } g.fillStyle = '#d6b07e'; g.fillRect(0, 0, px, px); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.08; g.drawImage(bm, 0, 0);
  }
  return c.transferToImageBitmap();
}
/** Cuts mapped water out of the light picture (alpha 0 = water): the ground shader reads its shoreline from it. Squares with no map tile at all are open sea. */
function seaMask(glow, tiles, want, zoom, frame, x0, z0, S, px) {
  const c = new OffscreenCanvas(px, px), g = c.getContext('2d'), k = px / S; if (glow) { g.drawImage(glow, 0, 0); glow.close?.(); } else { g.fillStyle = '#000'; g.fillRect(0, 0, px, px); }
  const box = (z, x, y) => { const a = frame.toLocal(...tileXY2LL(z, x, y, 0, 0).reverse()), b = frame.toLocal(...tileXY2LL(z, x, y, 4096, 4096).reverse()); return [(a.x - x0) * k, (a.z - z0) * k, (b.x - a.x) * k, (b.z - a.z) * k]; };
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; const have = new Set(tiles.map((t) => t.x + '/' + t.y));
  for (const t of want) if (!have.has(t.x + '/' + t.y)) { const b = box(zoom, t.x, t.y); g.fillRect(b[0], b[1], b[2] + 0.5, b[3] + 0.5); }
  for (const t of tiles) { const L = t.vt.layers.water; if (!L) continue; const [ax, ay, w, h] = box(t.z, t.x, t.y); g.save(); g.beginPath(); g.rect(ax, ay, w + 0.3, h + 0.3); g.clip(); // one path per feature: holes stay land
    for (let i = 0; i < L.length; i++) { const f = L.feature(i); if (f.type !== 3 || f.properties.brunnel === 'tunnel') continue; g.beginPath(); for (const r of f.loadGeometry()) { r.forEach((q, j) => { const u = ax + q.x / 4096 * w, v = ay + q.y / 4096 * h; j ? g.lineTo(u, v) : g.moveTo(u, v); }); g.closePath(); } g.fill('evenodd'); } g.restore(); }
  return c.transferToImageBitmap();
}
/** One layer of photo tiles onto a patch. Returns [tiles drawn, tiles wanted]. */
async function photoLayer(ctx, src, z, B, frame, x0, z0, S, px, load, draw) {
  const k = px / S, mid = (B.west + B.east) / 2, list = tilesFor(z, B);
  const got = await Promise.all(list.map((t) => aerialSlot(() => paintBitmap(() => load(z, t), (bmp) => {
    if (!photoUsable(bmp)) return false;
    const a = tileCornerLL(z, t.x, t.y), b = tileCornerLL(z, t.x + 1, t.y + 1), p = frame.toLocal(a.lat, unwrapNear(a.lon, mid)), q = frame.toLocal(b.lat, unwrapNear(b.lon, mid));
    draw(bmp, (p.x - x0) * k, (p.z - z0) * k, (q.x - p.x) * k, (q.z - p.z) * k); return true;
  }))));
  return [got.filter(Boolean).length, list.length];
}
const photoTile = (url, ms = 10000) => async (z, t) => { const r = await fetch(url(z, t.x, t.y), { signal: AbortSignal.timeout(ms), priority: 'low' }); return r.ok ? createImageBitmap(await r.blob()) : null; };
/** Takes the blue veil off a photo: what should be its darkest ground tells how much light the haze added to each colour. */
function clearHaze(g, px) {
  const c = new OffscreenCanvas(48, 48), h = c.getContext('2d'); h.drawImage(g.canvas, 0, 0, 48, 48); const q = h.getImageData(0, 0, 48, 48).data, off = hazeOf(q); if (!off) return;
  const im = g.getImageData(0, 0, px, px), d = im.data, lut = off.map((o) => Uint8ClampedArray.from({ length: 256 }, (_, v) => (v - o) * 255 / (255 - o))); for (let i = 0; i < d.length; i += 4) { d[i] = lut[0][d[i]]; d[i + 1] = lut[1][d[i + 1]]; d[i + 2] = lut[2][d[i + 2]]; } g.putImageData(im, 0, 0);
}
/** The hero's own 512 m of the United States, from the full-resolution server. */
async function naipClose(ctx, B, frame, x0, z0, S, px) {
  const a = merc(B.south, B.west), b = merc(B.north, B.east), n = Math.min(1600, Math.round(px * 1.1)), r = await fetch(NAIP_URL(a[0], a[1], b[0], b[1], n, n), { signal: AbortSignal.timeout(40000), priority: 'low' }); if (!r.ok) return 'none';
  const bmp = await createImageBitmap(await r.blob()); try { if (!photoUsable(bmp)) return 'none'; const k = px / S, mid = (B.west + B.east) / 2, p = frame.toLocal(B.north, unwrapNear(B.west, mid)), q = frame.toLocal(B.south, unwrapNear(B.east, mid)); ctx.drawImage(bmp, (p.x - x0) * k, (p.z - z0) * k, (q.x - p.x) * k, (q.z - p.z) * k); return 'ok'; } finally { bmp.close?.(); }
}
/** The satellite picture: everywhere on Earth, about 10 m per pixel. */
function paintSat(ctx, B, frame, x0, z0, S, px, maxTiles) {
  return photoLayer(ctx, null, aerialZoom(B, S / px, maxTiles, 14), B, frame, x0, z0, S, px, photoTile(SAT_URL), (bmp, dx, dy, dw, dh) => {
    const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
    const im = g.getImageData(0, 0, c.width, c.height); satTone(im.data); g.putImageData(im, 0, 0); ctx.drawImage(c, dx, dy, dw, dh);
  });
}
/** A mapping agency's own aerial photos over the satellite picture, cut to the outline they cover. */
async function paintOrtho(ctx, { source: s, rings }, B, frame, x0, z0, S, px, maxTiles) {
  const k = px / S, mid = (B.west + B.east) / 2, big = s.size === 512, z = Math.max(12, aerialZoom(B, S / px * (big ? 2 : 1), maxTiles, big ? s.max - 1 : s.max));
  const lay = new OffscreenCanvas(px, px), g = lay.getContext('2d');
  if (rings) { g.beginPath(); for (const r of rings) { for (let i = 0; i < r.length; i += 2) { const q = frame.toLocal(r[i + 1], unwrapNear(r[i], mid)); (i ? g.lineTo : g.moveTo).call(g, (q.x - x0) * k, (q.z - z0) * k); } g.closePath(); } g.clip(); }
  let reached = false; const load = photoTile(s.url, 9000);
  const [ok, n] = await photoLayer(g, s, z, B, frame, x0, z0, S, px, async (zz, t) => { const b = await load(zz, t); reached = true; return b; }, (bmp, dx, dy, dw, dh) => {
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(bmp, dx, dy, dw + 0.5, dh + 0.5);
    if (s.gain > 1) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = s.gain - 1; g.drawImage(bmp, dx, dy, dw + 0.5, dh + 0.5); }
  });
  orthoResult(s.id, reached); if (!ok) return 0; if (s.haze) clearHaze(g, px);
  if (s.gain < 1) { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 1 - s.gain; g.fillStyle = '#000'; g.fillRect(0, 0, px, px); }
  ctx.drawImage(lay, 0, 0); return ok / n;
}
async function paintAerial(ctx, B, frame, x0, z0, S, px, maxTiles = 64, base = null, photoOnly = false, info = null) {
  if (LOCAL) return paintLocal(ctx, B, frame, x0, z0, S, px, base);
  if (aerialDown >= 4 && Date.now() < aerialRetry) return 'fail';
  const mpp = S / px, close = mpp < 9, opens = close ? orthoFor(B) : []; // zoomed out: one consistent satellite mosaic everywhere (no colour seams between countries)
  let ok = 0, n = 1, part = 0;
  if (!opens.length && inAerialCoverage(B) && close && aerialZoom(B, mpp, maxTiles, 16) >= 15) { [ok, n] = await photoLayer(ctx, null, aerialZoom(B, mpp, maxTiles, 16), B, frame, x0, z0, S, px, photoTile(AERIAL_URL), (bmp, dx, dy, dw, dh) => ctx.drawImage(bmp, dx, dy, dw, dh)); part = ok / n; }
  else {
    if (!photoOnly) [ok, n] = await paintSat(ctx, B, frame, x0, z0, S, px, maxTiles); // underneath, so an edge or a missing tile never shows a hole
    for (const o of opens.slice(0, 4).reverse()) part = Math.max(part, await paintOrtho(ctx, o, B, frame, x0, z0, S, px, maxTiles));
    if (photoOnly) return part >= 0.6 ? 'ok' : 'none'; // see-through where there is no photo: the drawn roof stays there
    if (!ok && part) { ok = part * n; }
  }
  if (!ok) { aerialDown++; if (aerialDown >= 4) aerialRetry = Date.now() + 120000; return 'fail'; }
  aerialDown = 0; if (info) info.sharp = part >= 0.6;
  return ok >= n * 0.7 && !(opens.length && part < 0.6) ? 'ok' : 'partial'; // the sharp photo is still owed: painted again in a while
}
let aerialRetry = 0;
const WATER_KIND = { river: 'river', canal: 'river', dock: 'river', ocean: 'sea', bay: 'sea', lake: 'lake', pond: 'lake', reservoir: 'lake' };
/** The colour of the mapped water in the photo of this square, by kind: { river: [r, g, b] 0-255, ... }. Shores and bridges are left out by shrinking the outline. */
function waterTones(photo, tiles, frame, x0, z0, S) {
  const N = 160, k = N / S, c = new OffscreenCanvas(N, N), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(photo, 0, 0, N, N); const P = g.getImageData(0, 0, N, N).data, out = {}; let any = false;
  for (const kind of ['river', 'sea', 'lake']) {
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, N, N); g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2.6; let n = 0; const paths = [];
    for (const t of tiles) { const L = t.vt.layers.water; if (!L) continue; const a = frame.toLocal(...tileXY2LL(t.z, t.x, t.y, 0, 0).reverse()), b = frame.toLocal(...tileXY2LL(t.z, t.x, t.y, 4096, 4096).reverse()), w = (b.x - a.x) / 4096 * k, h = (b.z - a.z) / 4096 * k; for (let i = 0; i < L.length; i++) { const f = L.feature(i); if (f.type !== 3 || f.properties.brunnel === 'tunnel' || WATER_KIND[f.properties.class] !== kind) continue; g.beginPath(); for (const r of f.loadGeometry()) { r.forEach((q, j) => { const u = (a.x - x0) * k + q.x * w, v = (a.z - z0) * k + q.y * h; j ? g.lineTo(u, v) : g.moveTo(u, v); }); g.closePath(); } g.fill('evenodd'); g.globalCompositeOperation = 'destination-out'; g.stroke(); g.globalCompositeOperation = 'source-over'; n++; } }
    if (!n) continue; const M = g.getImageData(0, 0, N, N).data, v = [[], [], []]; for (let i = 0; i < M.length; i += 4) if (M[i + 3] > 250 && P[i + 3] > 250) for (let q = 0; q < 3; q++) v[q].push(P[i + q]);
    if (v[0].length < 14) continue; out[kind] = v.map((q) => { q.sort((x, y) => x - y); return q[Math.floor(q.length * 0.42)]; }); any = true; // a little below the middle: boats and glitter are bright
  }
  return any ? out : null;
}
function placesOf(tiles, frame, x0, z0, S) {
  const out = []; for (const t of tiles) { const L = t.vt.layers.place; if (L) for (let i = 0; i < L.length; i++) { const f = L.feature(i), p = f.properties; if (!/^(city|town|borough|suburb|village|hamlet)$/.test(p.class) || !(p['name:en'] || p.name)) continue; const g = f.loadGeometry()[0][0], [lon, lat] = tileXY2LL(t.z, t.x, t.y, g.x, g.y), q = frame.toLocal(lat, lon); if (q.x >= x0 && q.x < x0 + S && q.z >= z0 && q.z < z0 + S) out.push({ name: String(p['name:en'] || p.name), cls: p.class, x: q.x, z: q.z }); } } return out;
}

/** Mountain sides that lay in shadow when the photo was taken come out near-black and blue, and would look like ponds on the slope: open them up to dark green-grey. Real water is painted over afterwards from the map. */
function openShadows(g, px) {
  const c = new OffscreenCanvas(40, 40), h = c.getContext('2d'); h.drawImage(g.canvas, 0, 0, 40, 40); const q = h.getImageData(0, 0, 40, 40).data, blue = (d, i) => d[i + 2] > d[i] * 1.12 + 2 && d[i] < 62 && d[i + 2] < 112; let n = 0; for (let i = 0; i < q.length; i += 4) if (blue(q, i)) n++; if (n < 60) return;
  const im = g.getImageData(0, 0, px, px), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const r = d[i], b = d[i + 2], k = Math.min(1, Math.max(0, (b - r * 1.05) / 14)) * Math.min(1, Math.max(0, (78 - r) / 24)); if (k <= 0) continue; const l = 14 + 1.25 * (r * .35 + d[i + 1] * .5 + b * .15); d[i] += (l * .86 - r) * k; d[i + 1] += (l * 1.02 - d[i + 1]) * k; d[i + 2] += (l * .70 - b) * k; }
  g.putImageData(im, 0, 0);
}
self.onmessage = async (e) => {
  if(e.data.wmReply)return; // answered in localmap.js
  if(e.data.inlineStarter){ setInlineStarterMap(e.data.inlineStarter); return; }
  if(e.data.kind==='decoded'){
    try{const {id,px,records}=e.data,c=new OffscreenCanvas(px,px);paintDecodedMap(c.getContext('2d'),records,e.data);const bitmap=c.transferToImageBitmap();self.postMessage({id,bitmap,aerial:'none',decoded:true},[bitmap]);}
    catch(err){self.postMessage({id:e.data.id,error:String(err?.message??err)});}return;
  }
  if (e.data.kind === 'buildings') { try { await farBuildings(e.data); } catch (err) { self.postMessage({ id: e.data.id, error: String((err && err.message) || err) }); } return; }
  const { id, origin, x0, z0, S, px, zoom, base } = e.data;
  try {
    const frame = new Frame(origin.lat, origin.lon);
    const c = [frame.toLL(x0, z0), frame.toLL(x0 + S, z0), frame.toLL(x0, z0 + S), frame.toLL(x0 + S, z0 + S)];
    const near=frame.toLL(x0+S/2,z0+S/2).lon, lons=c.map(q=>unwrapNear(q.lon,near));
    const B={north:Math.max(...c.map(q=>q.lat)),south:Math.min(...c.map(q=>q.lat)),west:Math.min(...lons),east:Math.max(...lons)};
    if (e.data.photoOnly && LOCAL) throw Error('no roof photos in this copy'); if (e.data.photoOnly) { // roof photos: the aerial picture alone, no map drawn over it
      const canvas = new OffscreenCanvas(px, px), ctx = canvas.getContext('2d');
      const aerial = e.data.fine ? await naipClose(ctx, B, frame, x0, z0, S, px) : inAerialCoverage(B) || orthoFor(B).length ? await paintAerial(ctx, B, frame, x0, z0, S, px, e.data.fast?16:orthoFor(B).length?64:160, base, true) : 'none';
      if (aerial !== 'ok') throw Error('no aerial photo here');
      const bitmap = canvas.transferToImageBitmap(); self.postMessage({ id, bitmap, aerial }, [bitmap]); return;
    }
    const want = tilesFor(zoom, B).slice(0, 81);
    const {tiles, missing}=await drapeCoverage(zoom,want,(z,x,y)=>getTile(z,x,y,base),(z,x,y)=>cachedTile(z,x,y,base));
    if(missing && !tiles.length && missing===want.length) throw Error('map tiles unreachable');
    if(e.data.progressive&&tiles.length){
      const first=new OffscreenCanvas(px,px),fctx=first.getContext('2d');
      paintPatch(fctx,tiles,{frame,x0,z0,S,px,streetMeshes:!!e.data.streetMeshes,aerial:false,layer:()=>new OffscreenCanvas(px,px)});
      const bitmap=first.transferToImageBitmap();self.postMessage({id,preview:true,bitmap,aerial:'none',partial:missing>0},[bitmap]);
    }
    const canvas = new OffscreenCanvas(px, px), ctx = canvas.getContext('2d');
    const info = {}, aerial = e.data.aerial ? await paintAerial(ctx, B, frame, x0, z0, S, px, e.data.fast?36:64, base, false, info) : 'none'; // real photos of the ground everywhere on Earth
    const canopy = info.sharp ? canopyOf(ctx.getImageData(0, 0, px, px).data, px, Math.max(1, Math.round(4 * px / S))) : null; if (canopy) canopy.crowns = crownsOf(canopy); // before the map is drawn over it
    const water = S / px < 9 && (aerial === 'ok' || aerial === 'partial') ? waterTones(canvas, tiles, frame, x0, z0, S) : null;
    if (S / px > 24 && (aerial === 'ok' || aerial === 'partial')) { // haze eats contrast from high up: put it back into the picture itself
      const copy = new OffscreenCanvas(px, px); copy.getContext('2d').drawImage(canvas, 0, 0); ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.55; ctx.drawImage(copy, 0, 0); ctx.restore();
    }
    if (aerial === 'ok' || aerial === 'partial') openShadows(ctx, px);
    const drawn = paintPatch(ctx, tiles, { frame, x0, z0, S, px, streetMeshes: !!e.data.streetMeshes, aerial: aerial === 'ok' || aerial === 'partial', soft: !info.sharp, layer: () => new OffscreenCanvas(px, px) });
    if(e.data.progressive&&(aerial==='ok'||aerial==='partial')){
      const copy=new OffscreenCanvas(px,px);copy.getContext('2d').drawImage(canvas,0,0);const bitmap=copy.transferToImageBitmap();
      self.postMessage({id,preview:true,bitmap,aerial,partial:missing>0||aerial==='partial'},[bitmap]);
    }
    let glow = e.data.glow ? await paintGlow(tiles, B, frame, x0, z0, S, e.data.glow, base).catch(() => null) : null;
    const sea = !!e.data.sea && tiles.length > 0 && !missing; if (sea) glow = seaMask(glow, tiles, want, zoom, frame, x0, z0, S, e.data.glow);
    const bitmap = canvas.transferToImageBitmap();
    self.postMessage({ id, bitmap, glow, sea, places: zoom >= 9 && zoom < 14 ? placesOf(tiles, frame, x0, z0, S) : null, drawn, aerial, canopy, water, partial: missing > 0 || aerial === 'partial' }, [bitmap, ...(glow ? [glow] : []), ...(canopy ? [canopy.a.buffer, canopy.crowns.buffer] : [])]);
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
