// Build-time: real traffic signals, street trees, lamps, hydrants and statues around major cities, from Overture Maps'
// base theme (OpenStreetMap contributors, ODbL). One small binary per z13 tile: public/street/{x}-{y}.bin
//   Uint16 x6 header: counts of signals, trees, lamps, hydrants, statues, version; then Uint16 (x, y) pairs, 0..65535 across the tile.
// Usage: node tools/bake-street.mjs [ring]
import fs from 'node:fs';
import { PMTiles } from 'pmtiles'; import { VectorTile } from '@mapbox/vector-tile'; import { PbfReader } from 'pbf';
import { lon2tx, lat2ty } from '../src/core/tiles.js';
const CITIES = [[40.758,-73.9855,2],[40.7061,-74.0087,1],[40.6782,-73.9442,1],[35.6595,139.7005,2],[35.6812,139.7671,1],[34.6937,135.5023,1],[35.0116,135.7681,1],[51.5074,-0.1278,2],[48.8566,2.3522,2],[52.52,13.405,1],[41.9028,12.4964,1],[40.4168,-3.7038,1],[41.3874,2.1686,1],[52.3676,4.9041,1],[48.2082,16.3738,1],[59.3293,18.0686,1],[55.6761,12.5683,1],[53.3498,-6.2603,1],[50.0755,14.4378,1],[52.2297,21.0122,1],[47.4979,19.0402,1],[41.0082,28.9784,1],[37.9838,23.7275,1],[38.7223,-9.1393,1],[55.7558,37.6173,1],[25.7617,-80.1918,1],[25.7907,-80.13,1],[28.5383,-81.3792,1],[27.9506,-82.4572,1],[30.3322,-81.6557,1],[33.749,-84.388,1],[41.8781,-87.6298,2],[42.3601,-71.0589,1],[38.9072,-77.0369,1],[39.9526,-75.1652,1],[42.3314,-83.0458,1],[29.7604,-95.3698,1],[32.7767,-96.797,1],[30.2672,-97.7431,1],[39.7392,-104.9903,1],[36.1699,-115.1398,1],[33.4484,-112.074,1],[34.0522,-118.2437,1],[34.1016,-118.3267,1],[37.7749,-122.4194,1],[47.6062,-122.3321,1],[45.5152,-122.6784,1],[35.4676,-97.5164,1],[29.9511,-90.0715,1],[36.1627,-86.7816,1],[44.9778,-93.265,1],[35.2271,-80.8431,1],[43.6532,-79.3832,1],[45.5017,-73.5673,1],[49.2827,-123.1207,1],[19.4326,-99.1332,1],[-23.5505,-46.6333,1],[-22.9068,-43.1729,1],[-34.6037,-58.3816,1],[-33.4489,-70.6693,1],[-12.0464,-77.0428,1],[4.711,-74.0721,1],[-33.8688,151.2093,1],[-37.8136,144.9631,1],[-36.8485,174.7633,1],[1.2903,103.8519,1],[22.3193,114.1694,1],[25.033,121.5654,1],[37.5665,126.978,1],[39.9042,116.4074,1],[31.2304,121.4737,1],[13.7563,100.5018,1],[14.5995,120.9842,1],[-6.2088,106.8456,1],[3.139,101.6869,1],[19.076,72.8777,1],[28.6139,77.209,1],[25.2048,55.2708,1],[24.7136,46.6753,1],[32.0853,34.7818,1],[30.0444,31.2357,1],[6.4541,3.3947,1],[-1.2921,36.8219,1],[-26.2041,28.0473,1],[-33.9249,18.4241,1],[33.5731,-7.5898,1],[21.3069,-157.8583,1],[61.2181,-149.9003,1],[18.4655,-66.1057,1]];
const R = '2026-12-16.0', p = new PMTiles(`https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/${R}/base.pmtiles`);
const want = new Map(); for (const [lat, lon, r] of CITIES) { const x = lon2tx(lon, 13), y = lat2ty(lat, 13); for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) want.set(`${x + i}-${y + j}`, [x + i, y + j]); }
const RAW = process.env.RAW || '/tmp/rawstreet'; fs.mkdirSync(RAW, { recursive: true }); fs.mkdirSync('public/street', { recursive: true });
const KIND = { traffic_signals: 0, street_lamp: 2, fire_hydrant: 3, artwork: 4, memorial: 4, monument: 4, statue: 4 }, CAP = [2500, 5000, 3000, 1200, 400];
let done = 0, bytes = 0; const list = [...want.values()], index = []; const tot = [0, 0, 0, 0, 0];
async function one([x, y]) {
  const f = `${RAW}/${x}-${y}.bin`; if (fs.existsSync(f)) { index.push(`${x}-${y}`); return; }
  let t = null; for (let k = 0; k < 3 && !t; k++) { try { t = await p.getZxy(13, x, y); break; } catch { await new Promise((q) => setTimeout(q, 800)); } }
  if (!t) return; const vt = new VectorTile(new PbfReader(new Uint8Array(t.data))), out = [[], [], [], [], []];
  const take = (k, ft, E) => { const g = ft.loadGeometry()[0][0]; if (g.x < 0 || g.y < 0 || g.x >= E || g.y >= E || out[k].length >= CAP[k] * 2) return; out[k].push(Math.round(g.x / E * 65535), Math.round(g.y / E * 65535)); };
  for (const l of ['infrastructure', 'land']) { const L = vt.layers[l]; if (L) for (let i = 0; i < L.length; i++) { const ft = L.feature(i); if (ft.type !== 1) continue; const c = ft.properties.class; if (l === 'land') { if (c === 'tree') take(1, ft, L.extent); } else if (c in KIND) take(KIND[c], ft, L.extent); } }
  const n = out.map((o) => o.length / 2); if (!n.some(Boolean)) return; n.forEach((v, k) => (tot[k] += v));
  const a = Uint16Array.from([...n, 1, ...out.flat()]); fs.writeFileSync(f, new Uint8Array(a.buffer)); bytes += a.byteLength; index.push(`${x}-${y}`);
}
await Promise.all(Array.from({ length: 6 }, async () => { while (list.length) { await one(list.pop()); if (++done % 50 === 0) console.log(done, 'tiles', (bytes / 1e6).toFixed(2), 'MB', tot.join(' ')); } }));
// 16x16 tiles share one file: Uint16 [count, then per tile: x, y, offset / 4 (two Uint16), length], then the tiles
const groups = new Map(); for (const k of index) { const [x, y] = k.split('-').map(Number), g = `${x >> 4}-${y >> 4}`; (groups.get(g) || groups.set(g, []).get(g)).push([x, y]); }
for (const [g, tiles] of groups) {
  const bodies = tiles.map(([x, y]) => { const b = fs.readFileSync(`${RAW}/${x}-${y}.bin`); return new Uint16Array(new Uint8Array(b).buffer); });
  const head = [tiles.length]; let off = 1 + tiles.length * 5; tiles.forEach(([x, y], k) => { head.push(x, y, off >>> 16, off & 65535, 0); off += bodies[k].length; });
  const out = new Uint16Array(off); out.set(head); let o = 1 + tiles.length * 5; for (const b of bodies) { out.set(b, o); o += b.length; }
  fs.writeFileSync(`public/street/${g}.bin`, new Uint8Array(out.buffer));
}
fs.writeFileSync('src/data/local/street-tiles.json', JSON.stringify([...groups.keys()].sort()));
console.log('DONE', index.length, 'tiles in', groups.size, 'files; signals/trees/lamps/hydrants/statues', tot.join(' '));
