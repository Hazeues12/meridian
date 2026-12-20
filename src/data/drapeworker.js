// Web Worker: fetches OpenFreeMap vector tiles at the zoom that suits a terrain patch and paints the map image for it (data/drape.js).
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { Frame } from '../core/geo.js';
import { paintPatch, tilesFor } from './drape.js';

const TILEJSON = 'https://tiles.openfreemap.org/planet';
let template = null, templateP = null;
const cache = new Map(); // "z/x/y" -> Promise<VectorTile|null>, oldest first
const MAX_CACHE = 260;

async function urlFor(z, x, y) {
  if (!template) { templateP ??= fetch(TILEJSON).then((r) => r.json()).then((j) => (template = j.tiles[0])).catch((e) => { templateP = null; throw e; }); await templateP; }
  return template.replace('{z}', z).replace('{x}', x).replace('{y}', y);
}
function getTile(z, x, y) {
  const key = `${z}/${x}/${y}`;
  let p = cache.get(key);
  if (p) { cache.delete(key); cache.set(key, p); return p; }
  p = (async () => {
    const r = await fetch(await urlFor(z, x, y));
    if (r.status === 404 || r.status === 204) return null;
    if (!r.ok) throw new Error(`tile ${r.status}`);
    return new VectorTile(new PbfReader(new Uint8Array(await r.arrayBuffer())));
  })();
  p.catch(() => cache.delete(key));
  cache.set(key, p);
  while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
  return p;
}

self.onmessage = async (e) => {
  const { id, origin, x0, z0, S, px, zoom } = e.data;
  try {
    const frame = new Frame(origin.lat, origin.lon);
    const c = [frame.toLL(x0, z0), frame.toLL(x0 + S, z0), frame.toLL(x0, z0 + S), frame.toLL(x0 + S, z0 + S)];
    const B = { north: Math.max(...c.map((q) => q.lat)), south: Math.min(...c.map((q) => q.lat)), west: Math.min(...c.map((q) => q.lon)), east: Math.max(...c.map((q) => q.lon)) };
    if (B.east - B.west > 180) { B.west = -180; B.east = 180; } // patch straddles the antimeridian: take the whole band
    const want = tilesFor(zoom, B).slice(0, 36);
    const got = await Promise.allSettled(want.map((t) => getTile(zoom, t.x, t.y)));
    const tiles = []; let failed = 0;
    got.forEach((g, i) => { if (g.status === 'fulfilled') { if (g.value) tiles.push({ vt: g.value, z: zoom, x: want[i].x, y: want[i].y }); } else failed++; });
    if (failed && failed === want.length) throw new Error('map tiles unreachable');
    const canvas = new OffscreenCanvas(px, px), ctx = canvas.getContext('2d');
    const drawn = paintPatch(ctx, tiles, { frame, x0, z0, S, px, layer: () => new OffscreenCanvas(px, px) });
    const bitmap = canvas.transferToImageBitmap();
    self.postMessage({ id, bitmap, drawn, partial: failed > 0 }, [bitmap]);
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
