// Bakes global data: elevation/bathymetry (AWS Terrain Tiles z4), land mask + borders (Natural Earth via world-atlas), cities.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { PNG } from 'pngjs';
import { feature, mesh } from 'topojson-client';
import { writePack } from '../src/data/pack.js';
import {correctCountryAnchor} from '../src/data/country-anchors.js';
import { fillPolygon } from './raster.mjs';

const require = createRequire(import.meta.url);
const land50 = JSON.parse(fs.readFileSync(require.resolve('world-atlas/land-50m.json')));
const countries50 = JSON.parse(fs.readFileSync(require.resolve('world-atlas/countries-50m.json')));

// ---- elevation mosaic (Web Mercator z4: 16x16 tiles) ----
const TZ = 4, N = 2 ** TZ, SZ = N * 256;
const mosaic = new Float32Array(SZ * SZ);
for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) {
  const buf = fs.readFileSync(`cache/t4/4_${x}_${y}.png`);
  if (!buf.length) throw new Error(`missing tile ${x},${y}`);
  const png = PNG.sync.read(buf);
  for (let py = 0; py < 256; py++) for (let px = 0; px < 256; px++) {
    const o = (py * 256 + px) * 4;
    mosaic[(y * 256 + py) * SZ + x * 256 + px] = png.data[o] * 256 + png.data[o + 1] + png.data[o + 2] / 256 - 32768;
  }
}
const MAXLAT = 85.0511;
function sample(lat, lon) {
  lat = Math.max(-MAXLAT, Math.min(MAXLAT, lat));
  const rl = (lat * Math.PI) / 180;
  const X = (((lon + 180) / 360) * SZ) - 0.5;
  const Y = ((1 - Math.log(Math.tan(rl) + 1 / Math.cos(rl)) / Math.PI) / 2) * SZ - 0.5;
  const x0 = Math.max(0, Math.min(SZ - 2, Math.floor(X))), y0 = Math.max(0, Math.min(SZ - 2, Math.floor(Y)));
  const fx = Math.max(0, Math.min(1, X - x0)), fy = Math.max(0, Math.min(1, Y - y0));
  const a = mosaic[y0 * SZ + x0], b = mosaic[y0 * SZ + x0 + 1], c = mosaic[(y0 + 1) * SZ + x0], d = mosaic[(y0 + 1) * SZ + x0 + 1];
  return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
}
const GD = 0.2, GW = 1800, GH = 900;
const elev = new Int16Array(GW * GH);
for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
  let s = 0;
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) s += sample(90 - (j + (a + 0.5) / 3) * GD, -180 + (i + (b + 0.5) / 3) * GD);
  elev[j * GW + i] = Math.round(s / 9);
}

// ---- land mask at 0.1 deg ----
const LD = 0.1, LW = 3600, LH = 1800;
const land = new Uint8Array(LW * LH);
const landFeat = feature(land50, land50.objects.land);
const geoms = landFeat.type === 'FeatureCollection' ? landFeat.features.map((f) => f.geometry) : [landFeat.geometry || landFeat];
// Rings that cross the antimeridian jump from +180 to -180 and would fill the whole row between. Unwrap them into a continuous longitude range and
// paint the polygon at -360/0/+360 so the part that spills past +-180 wraps to the other edge. A ring that circles the pole (Antarctica) is left alone.
function unwrapRing(ring) {
  const out = []; let off = 0, prev = null;
  for (const [lon, lat] of ring) { if (prev !== null) { const d = lon + off - prev; if (d > 180) off -= 360; else if (d < -180) off += 360; } prev = lon + off; out.push([prev, lat]); }
  return off === 0 ? out : ring.map(([lon, lat]) => [lon, lat]);
}
for (const g of geoms) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const poly of polys) {
    const rings = poly.map(unwrapRing);
    for (let k = 1; k < rings.length; k++) { const dl = rings[0][0][0] - rings[k][0][0], sh = Math.round(dl / 360) * 360; if (sh) rings[k] = rings[k].map(([lon, lat]) => [lon + sh, lat]); } // holes follow their outer ring
    for (const sh of [-360, 0, 360]) fillPolygon(land, LW, LH, rings.map((ring) => ring.map(([lon, lat]) => [(lon + sh + 180) / LD, (90 - lat) / LD])), 1);
  }
}

// ---- countries + shared borders ----
const cf = feature(countries50, countries50.objects.countries).features;
const countries = [];
for (const f of cf) {
  if (!f.properties?.name) continue;
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  let best = null, bestA = -1;
  for (const p of polys) {
    const r = p[0]; let A = 0, cx = 0, cy = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const cr = r[j][0] * r[i][1] - r[i][0] * r[j][1]; A += cr; cx += (r[j][0] + r[i][0]) * cr; cy += (r[j][1] + r[i][1]) * cr;
    }
    A /= 2; if (Math.abs(A) > bestA && A !== 0) { bestA = Math.abs(A); best = [cx / (6 * A), cy / (6 * A)]; }
  }
  if (best) countries.push({ id: f.id ?? null, name: f.properties.name, lat: +best[1].toFixed(3), lon: +best[0].toFixed(3) });
}
const lines = mesh(countries50, countries50.objects.countries, (a, b) => a !== b);
const bl = [];
for (const line of lines.coordinates) {
  let last = null;
  line.forEach((p, k) => {
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= 0.03 || k === line.length - 1) { bl.push(p[0], p[1]); last = p; }
  });
  bl.push(NaN, NaN);
}
const borders = Float32Array.from(bl);

// ---- cities (Natural Earth populated places) ----
const places = JSON.parse(fs.readFileSync('cache/places50.geojson'));
const cities = places.features
  .map((f) => f.properties)
  .filter((p) => p.pop_max >= 1000000 || /capital/i.test(p.featurecla || ''))
  .map((p) => ({ name: p.name, country: p.adm0name, pop: p.pop_max, lat: +p.latitude.toFixed(3), lon: +p.longitude.toFixed(3), capital: /capital/i.test(p.featurecla || '') }))
  .sort((a, b) => b.pop - a.pop);

const header = {
  sources: 'AWS Terrain Tiles (GEBCO, SRTM, et al.); Natural Earth (public domain) via world-atlas',
  grid: { w: GW, h: GH, lat0: 90, lon0: -180, d: GD },
  land: { w: LW, h: LH, lat0: 90, lon0: -180, d: LD },
  countries: countries.map(correctCountryAnchor), cities,
};
const bytes = writePack(header, { elev, land, borders });
fs.writeFileSync('data/world.pack', bytes);
console.log(`countries ${countries.length}, cities ${cities.length}, border floats ${borders.length}, wrote data/world.pack ${(bytes.length / 1048576).toFixed(1)} MB`);
