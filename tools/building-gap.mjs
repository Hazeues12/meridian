// How complete are building footprints and heights? Compares OpenFreeMap (OpenStreetMap) with Overture for z14 tiles
// at a set of US places. node tools/building-gap.mjs
import { PMTiles } from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader as Pbf } from 'pbf';
const OV = 'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/2026-11-18.0/buildings.pmtiles';
const PLACES = [['Manhattan', 40.758, -73.985], ['Chicago bungalows', 41.94, -87.75], ['Orlando suburb', 28.47, -81.25], ['Houston suburb', 29.73, -95.62], ['Phoenix suburb', 33.5, -112.0], ['Atlanta', 33.76, -84.39], ['Rural Georgia town', 32.08, -84.2], ['Miami Beach', 25.79, -80.13], ['Kansas City', 39.1, -94.58], ['Seattle', 47.61, -122.33]];
const tj = await (await fetch('https://tiles.openfreemap.org/planet')).json(), OFM = tj.tiles[0];
const pm = new PMTiles(OV), hdr = await pm.getHeader();
const tile = (lat, lon, z) => { const n = 2 ** z, r = (lat * Math.PI) / 180; return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)]; };
const Z = Math.min(14, hdr.maxZoom);
console.log(`Overture tiles max zoom ${hdr.maxZoom}; comparing at z${Z}`);
console.log('place'.padEnd(20), 'OSM bldgs  OSM w/height |  Overture bldgs  w/height  from ML');
for (const [name, lat, lon] of PLACES) {
  const [x, y] = tile(lat, lon, Z);
  const ob = await (await fetch(OFM.replace('{z}', Z).replace('{x}', x).replace('{y}', y))).arrayBuffer();
  const L = new VectorTile(new Pbf(new Uint8Array(ob))).layers.building; let on = 0, oh = 0;
  if (L) for (let i = 0; i < L.length; i++) { const f = L.feature(i), p = f.properties, g = f.toGeoJSON(x, y, Z).geometry, k = g.type === 'MultiPolygon' ? g.coordinates.length : 1; on += k; const h = Number(p.render_height); if (h > 0 && h !== 5) oh += k; } // tiles merge same-height buildings into one shape
  const r = await pm.getZxy(Z, x, y); let vn = 0, vh = 0, ml = 0, keys = new Set();
  if (r) { const vt = new VectorTile(new Pbf(new Uint8Array(r.data))); for (const ln of Object.keys(vt.layers)) { const V = vt.layers[ln]; if (!/building/.test(ln)) continue; for (let i = 0; i < V.length; i++) { const f = V.feature(i), p = f.properties; if (f.type !== 3) continue; Object.keys(p).forEach((k) => keys.add(k)); vn++; if (Number(p.height) > 0 || Number(p.num_floors) > 0) vh++; if (/Microsoft|Google|ml/i.test(JSON.stringify(p['@sources'] || p.sources || ''))) ml++; } } }
  console.log(name.padEnd(20), String(on).padStart(9), `${Math.round((100 * oh) / Math.max(1, on))}%`.padStart(13), '|', String(vn).padStart(14), `${Math.round((100 * vh) / Math.max(1, vn))}%`.padStart(9), String(ml).padStart(8));
  if (name === 'Orlando suburb') console.log('  Overture fields:', [...keys].slice(0, 30).join(', '));
}

// The game's own decoder, with and without Overture merged in
const { decodeTile } = await import('../src/data/tiledecode.js');
console.log('\nplace'.padEnd(21), 'before: bldgs  guessed h | after: bldgs  guessed h  (heights from Overture, added)');
for (const [name, lat, lon] of PLACES) {
  const [x, y] = tile(lat, lon, 14);
  const ob = new Uint8Array(await (await fetch(OFM.replace('{z}', 14).replace('{x}', x).replace('{y}', y))).arrayBuffer());
  const r = await pm.getZxy(14, x, y), ov = r ? new Uint8Array(r.data) : null;
  const a = decodeTile(ob, x, y, 14, { lat, lon }).stats, b = decodeTile(ob, x, y, 14, { lat, lon }, { overture: ov }).stats;
  console.log(name.padEnd(20), String(a.buildings).padStart(13), `${Math.round((100 * a.untagged) / Math.max(1, a.seen))}%`.padStart(10), '|', String(b.buildings).padStart(12), `${Math.round((100 * b.untagged) / Math.max(1, b.seen))}%`.padStart(10), `  (${b.heightsFromOverture}, +${b.addedFromOverture})`);
}
