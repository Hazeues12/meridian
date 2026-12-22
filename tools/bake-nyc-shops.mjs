// Adds New York's mapped shops (already renamed, see src/data/businesses.js) and statues to data/nyc.pack, so they are there offline too.
import fs from 'node:fs'; import { VectorTile } from '@mapbox/vector-tile'; import { PbfReader } from 'pbf';
import { readPack, writePack } from '../src/data/pack.js'; import { businessRow } from '../src/data/businesses.js'; import { lon2tx, lat2ty } from '../src/core/tiles.js';
const buf = fs.readFileSync('data/nyc.pack'), { header, arrays } = readPack(new Uint8Array(buf)), b = header.bbox;
const url = (await (await fetch('https://tiles.openfreemap.org/planet')).json()).tiles[0], shops = {}, statues = {}; let n = 0, m = 0;
for (let x = lon2tx(b.minLon, 14); x <= lon2tx(b.maxLon, 14); x++) for (let y = lat2ty(b.maxLat, 14); y <= lat2ty(b.minLat, 14); y++) {
  const r = await fetch(url.replace('{z}', 14).replace('{x}', x).replace('{y}', y)); if (!r.ok) continue;
  const L = new VectorTile(new PbfReader(new Uint8Array(await r.arrayBuffer()))).layers.poi; if (!L) continue; const S = [], T = [];
  for (let i = 0; i < L.length; i++) { const f = L.feature(i); if (f.type !== 1) continue; const g = f.loadGeometry()[0][0]; if (g.x < 0 || g.y < 0 || g.x >= L.extent || g.y >= L.extent) continue;
    const u = Math.round(g.x / L.extent * 4096), v = Math.round(g.y / L.extent * 4096), p = f.properties;
    if (['artwork', 'monument', 'memorial'].includes(p.subclass)) T.push([u, v]); else { const row = businessRow(p); if (row) S.push(row[2] ? [u, v, ...row] : [u, v, row[0], row[1]]); } }
  if (S.length) { shops[x + '/' + y] = S; n += S.length; } if (T.length) { statues[x + '/' + y] = T; m += T.length; }
}
delete header.__arrays; fs.writeFileSync('data/nyc.pack', writePack({ ...header, shops, statues }, arrays)); console.log('shops', n, 'statues', m, 'pack', (fs.statSync('data/nyc.pack').size / 1e6).toFixed(1), 'MB');
