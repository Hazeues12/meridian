import { worldTile } from './world-tile-cache.js';
import { fetchStarterMap, setInlineStarterMap } from './starter-map.js';
// Web Worker: fetches OpenFreeMap vector tiles and decodes them off the main thread, so flying never hitches on a big city tile.
import { decodeTile, transferablesOf } from './tiledecode.js';
import { PMTiles } from 'pmtiles';

// Overture buildings (OpenStreetMap merged with Microsoft and Google machine-mapped footprints, most with heights).
// Overture keeps about three monthly releases online, so the release is looked up in its catalog, newest first.
const OV_CATALOG = 'https://stac.overturemaps.org/catalog.json';
const ovUrl = (rel) => `https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/${rel}/buildings.pmtiles`;
let ovP = null, ovRetryAt = 0;
function overture() {
  if (!ovP && Date.now() >= ovRetryAt) ovP = (async () => {
    const j = await (await fetch(OV_CATALOG, { signal: AbortSignal.timeout(8000) })).json();
    const rels = [j.latest, ...(j.links || []).filter((l) => l.rel === 'child').map((l) => (l.href.match(/(\d{4}-\d{2}-\d{2}\.\d+)/) || [])[1]).filter(Boolean).reverse()];
    for (const rel of [...new Set(rels.filter(Boolean))]) { try { const pm = new PMTiles(ovUrl(rel)); await pm.getHeader(); return pm; } catch { /* that release is gone: try the one before */ } }
    throw Error('no Overture release reachable');
  })().catch((e) => { ovP = null; ovRetryAt = Date.now() + 300000; throw e; });
  return ovP;
}
async function overtureTile(z, x, y, want) {
  if (!want || z !== 14 || globalThis.navigator?.onLine === false) return null;
  try {
    // Extra building heights must not hold the base OpenStreetMap geometry.
    // The same small budget includes both provider discovery and tile fetch.
    let timer;
    const rich=(async()=>{const pm=await overture();return pm?.getZxy(14,x,y);})();
    const r=await Promise.race([rich,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),3500);})])
      .finally(()=>clearTimeout(timer));
    return r?.data ? new Uint8Array(r.data) : null;
  } catch { return null; } // Overture is extra detail: without it the tile still loads from OpenStreetMap alone
}

const TILEJSON = 'https://tiles.openfreemap.org/planet';
let template = null, templateFailedAt = 0;
async function urlFor(z, x, y) {
  if (!template) {
    if (Date.now() - templateFailedAt < 30000) throw new Error('tile service unreachable');
    try { const j = await (await fetch(TILEJSON,{signal:AbortSignal.timeout(6000)})).json(); template = j.tiles[0]; } catch (e) { templateFailedAt = Date.now(); throw e; }
  }
  return template.replace('{z}', z).replace('{x}', x).replace('{y}', y);
}

self.onmessage = async (e) => {
  if(e.data.inlineStarter){ setInlineStarterMap(e.data.inlineStarter); return; }
  const { id, x, y, z, origin, base, overture: wantOverture = true } = e.data;
  const ovTile = overtureTile(z, x, y, wantOverture);
  try {
    const r = await fetchStarterMap('vector', z, x, y, base) ?? await worldTile('vector',z,x,y,base,async()=>fetch(await urlFor(z,x,y),{signal:AbortSignal.timeout(12000)}));
    let buf = new Uint8Array(0);
    if (r.ok) buf = new Uint8Array(await r.arrayBuffer());
    else if (r.status !== 404 && r.status !== 204) throw new Error(`tile ${r.status}`);
    const tile = decodeTile(buf, x, y, z, origin, { overture: await ovTile });
    self.postMessage({ id, tile }, transferablesOf(tile));
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};
