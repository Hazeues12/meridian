import { worldTile } from './world-tile-cache.js';
import { fetchStarterMap, setInlineStarterMap } from './starter-map.js';
// Web Worker: fetches OpenFreeMap vector tiles and decodes them off the main thread, so flying never hitches on a big city tile.
import { decodeTile, transferablesOf } from './tiledecode.js';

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
  const { id, x, y, z, origin, base } = e.data;
  try {
    const r = await fetchStarterMap('vector', z, x, y, base) ?? await worldTile('vector',z,x,y,base,async()=>fetch(await urlFor(z,x,y),{signal:AbortSignal.timeout(12000)}));
    let buf = new Uint8Array(0);
    if (r.ok) buf = new Uint8Array(await r.arrayBuffer());
    else if (r.status !== 404 && r.status !== 204) throw new Error(`tile ${r.status}`);
    const tile = decodeTile(buf, x, y, z, origin);
    self.postMessage({ id, tile }, transferablesOf(tile));
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};
