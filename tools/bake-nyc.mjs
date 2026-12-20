// Bakes real New York data (OpenFreeMap/OSM vector tiles + AWS Terrain Tiles) into data/nyc.pack.
import fs from 'node:fs';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { PNG } from 'pngjs';
import { NYC, tileRange, tileLon, tileLat } from './region.mjs';
import { Frame } from '../src/core/geo.js';
import { writePack } from '../src/data/pack.js';
import { fillPolygon } from './raster.mjs';

const Z = 14;
const frame = new Frame(NYC.lat0, NYC.lon0);
const B = NYC.bbox;
const inBbox = (lon, lat) => lon >= B.minLon && lon <= B.maxLon && lat >= B.minLat && lat <= B.maxLat;

class PolySet {
  constructor() { this.polys = [0]; this.rings = [0]; this.v = []; this.cls = []; }
  add(cls, rings) {
    for (const r of rings) { for (const p of r) this.v.push(p.x, p.z); this.rings.push(this.v.length / 2); }
    this.polys.push(this.rings.length - 1); this.cls.push(cls);
  }
  arrays(p) {
    return { [p + '_poly']: Uint32Array.from(this.polys), [p + '_ring']: Uint32Array.from(this.rings), [p + '_v']: Float32Array.from(this.v), [p + '_cls']: Uint8Array.from(this.cls) };
  }
}
const area = (pts) => { let s = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += pts[j].x * pts[i].z - pts[i].x * pts[j].z; return Math.abs(s) / 2; };
const toLocalRing = (ring) => {
  const pts = ring.map(([lon, lat]) => frame.toLocal(lat, lon));
  const a = pts[0], b = pts[pts.length - 1];
  if (pts.length > 1 && Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.z - b.z) < 1e-6) pts.pop();
  return pts;
};
function simplify(pts) { // drop vertices within 0.15 m of the line through their neighbours
  if (pts.length < 5) return pts;
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
    const dx = c.x - a.x, dz = c.z - a.z, L = Math.hypot(dx, dz) || 1;
    const d = Math.abs((b.x - a.x) * dz - (b.z - a.z) * dx) / L;
    if (d > 0.25) out.push(b);
  }
  return out.length >= 3 ? out : pts;
}
const polysOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
const linesOf = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);

const bld = { anchor: [], h: [], minh: [], col: [], n: [], v: [] };
const road = { cls: [], flag: [], vstart: [0], v: [] };
const water = new PolySet(), parks = new PolySet();
const waterLL = [];
const landmarks = new Map(), districts = new Map();
const ROAD = { motorway: 1, trunk: 1, primary: 2, secondary: 3, tertiary: 4, minor: 5, rail: 8, pier: 10 }; // service roads and footpaths dropped for size
const LM_A = new Set(['attraction', 'stadium', 'museum', 'monument', 'zoo', 'castle', 'aerodrome']);
const isLandmark = (p) => LM_A.has(p.class) || (p.class === 'hospital' && /Hospital|Medical Center/i.test(p.name)) || p.class === 'university';
const PLACE = new Set(['neighbourhood', 'suburb', 'quarter', 'borough', 'town', 'city', 'village', 'island']);
let nSeen = 0, nDropped = 0;

const r = tileRange(B, Z);
for (let x = r.x0; x <= r.x1; x++) for (let y = r.y0; y <= r.y1; y++) {
  const f = `cache/v/${Z}_${x}_${y}.pbf`;
  if (!fs.existsSync(f)) continue;
  const buf = fs.readFileSync(f);
  if (!buf.length) continue;
  const vt = new VectorTile(new PbfReader(buf));
  const west = tileLon(x, Z), east = tileLon(x + 1, Z), north = tileLat(y, Z), south = tileLat(y + 1, Z);
  const inTile = (lon, lat) => lon >= west && lon < east && lat <= north && lat > south;

  const L = vt.layers;
  if (L.building) for (let i = 0; i < L.building.length; i++) {
    const ft = L.building.feature(i), p = ft.properties, g = ft.toGeoJSON(x, y, Z).geometry;
    for (const poly of polysOf(g)) {
      const outer = poly[0];
      let cx = 0, cy = 0; for (const q of outer) { cx += q[0]; cy += q[1]; } cx /= outer.length; cy /= outer.length;
      if (!inTile(cx, cy) || !inBbox(cx, cy)) continue; // dedupe across tile buffers
      nSeen++;
      let pts = toLocalRing(outer);
      pts = simplify(pts);
      if (pts.length < 3 || pts.length > 255) continue;
      const h = Math.max(1, Number(p.render_height) || 3), mh = Math.min(h - 1, Math.max(0, Number(p.render_min_height) || 0));
      const a = area(pts);
      const o = frame.toLocal(NYC.lat0, NYC.lon0), far = Math.hypot(pts[0].x - o.x, pts[0].z - o.z) > 7000;
      if ((a < 60 && h < 15) || (far && a < 130 && h < 20)) { nDropped++; continue; } // thin out distant sheds/rowhouses for size
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const q of pts) { minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x); minZ = Math.min(minZ, q.z); maxZ = Math.max(maxZ, q.z); }
      const ax = (minX + maxX) / 2, az = (minZ + maxZ) / 2;
      bld.anchor.push(Math.round(ax * 10), Math.round(az * 10)); bld.h.push(Math.min(65535, Math.round(h * 10))); bld.minh.push(Math.round(mh * 10));
      const hex = typeof p.colour === 'string' && /^#[0-9a-f]{6}$/i.test(p.colour) ? parseInt(p.colour.slice(1), 16) : 0;
      bld.col.push(hex);
      // vertices: first = offset from anchor (dm), then deltas (dm); compresses far better than absolutes
      let px = Math.round(ax * 10) / 10, pz = Math.round(az * 10) / 10;
      for (const q of pts) { const dx = Math.round((q.x - px) * 10), dz = Math.round((q.z - pz) * 10); bld.v.push(dx, dz); px += dx / 10; pz += dz / 10; }
      bld.n.push(pts.length);
    }
  }
  if (L.transportation) for (let i = 0; i < L.transportation.length; i++) {
    const ft = L.transportation.feature(i), p = ft.properties;
    const cls = ROAD[p.class]; if (!cls || p.brunnel === 'tunnel') continue;
    const flag = p.brunnel === 'bridge' ? 1 : 0;
    for (const line of linesOf(ft.toGeoJSON(x, y, Z).geometry)) {
      let cur = [];
      const flush = () => { if (cur.length >= 2) { road.cls.push(cls); road.flag.push(flag); for (const q of cur) road.v.push(q.x, q.z); road.vstart.push(road.v.length / 2); } cur = []; };
      for (let k = 0; k + 1 < line.length; k++) {
        const mx = (line[k][0] + line[k + 1][0]) / 2, my = (line[k][1] + line[k + 1][1]) / 2;
        if (!inTile(mx, my)) { flush(); continue; }
        if (!cur.length) cur.push(frame.toLocal(line[k][1], line[k][0]));
        cur.push(frame.toLocal(line[k + 1][1], line[k + 1][0]));
      }
      flush();
    }
  }
  if (L.water) for (let i = 0; i < L.water.length; i++) {
    for (const poly of polysOf(L.water.feature(i).toGeoJSON(x, y, Z).geometry)) {
      water.add(0, poly.map(toLocalRing)); waterLL.push(poly);
    }
  }
  if (L.park) for (let i = 0; i < L.park.length; i++) {
    for (const poly of polysOf(L.park.feature(i).toGeoJSON(x, y, Z).geometry)) parks.add(0, poly.map(toLocalRing));
  }
  if (L.landcover) for (let i = 0; i < L.landcover.length; i++) {
    const ft = L.landcover.feature(i), c = { grass: 1, wood: 2, sand: 3 }[ft.properties.class];
    if (!c) continue;
    for (const poly of polysOf(ft.toGeoJSON(x, y, Z).geometry)) {
      const rings = poly.map(toLocalRing);
      if (rings[0].length >= 3 && area(rings[0]) >= 1500) parks.add(c, rings);
    }
  }
  if (L.poi) for (let i = 0; i < L.poi.length; i++) {
    const ft = L.poi.feature(i), p = ft.properties;
    if (!p.name || !isLandmark(p)) continue;
    const [lon, lat] = ft.toGeoJSON(x, y, Z).geometry.coordinates;
    if (!inBbox(lon, lat)) continue;
    const key = p.name + '|' + p.class;
    if (!landmarks.has(key)) landmarks.set(key, { name: p.name, class: p.class, rank: p.rank ?? 99, lat: +lat.toFixed(5), lon: +lon.toFixed(5) });
  }
  if (L.place) for (let i = 0; i < L.place.length; i++) {
    const ft = L.place.feature(i), p = ft.properties;
    if (!p.name || !PLACE.has(p.class)) continue;
    const [lon, lat] = ft.toGeoJSON(x, y, Z).geometry.coordinates;
    if (!districts.has(p.name)) districts.set(p.name, { name: p.name, class: p.class, lat: +lat.toFixed(5), lon: +lon.toFixed(5) });
  }
}
console.log(`buildings kept ${bld.h.length} (seen ${nSeen}, dropped small ${nDropped}), verts ${bld.v.length / 2}`);
console.log(`roads ${road.cls.length}, water polys ${water.cls.length}, parks ${parks.cls.length}, landmarks ${landmarks.size}, districts ${districts.size}`);

// ---- elevation: Terrarium z13 mosaic resampled to a lat/lon grid; water forced below sea level ----
const r13 = tileRange(B, 13, 0.02);
const TW = (r13.x1 - r13.x0 + 1) * 256, TH = (r13.y1 - r13.y0 + 1) * 256;
const mosaic = new Float32Array(TW * TH);
for (let x = r13.x0; x <= r13.x1; x++) for (let y = r13.y0; y <= r13.y1; y++) {
  const buf = fs.readFileSync(`cache/t13/13_${x}_${y}.png`);
  if (!buf.length) continue;
  const png = PNG.sync.read(buf);
  for (let py = 0; py < 256; py++) for (let px = 0; px < 256; px++) {
    const o = (py * 256 + px) * 4;
    mosaic[((y - r13.y0) * 256 + py) * TW + (x - r13.x0) * 256 + px] = png.data[o] * 256 + png.data[o + 1] + png.data[o + 2] / 256 - 32768;
  }
}
const n13 = 2 ** 13;
function sampleMosaic(lat, lon) {
  const rl = (lat * Math.PI) / 180;
  const X = ((lon + 180) / 360) * n13 * 256 - r13.x0 * 256 - 0.5;
  const Y = ((1 - Math.log(Math.tan(rl) + 1 / Math.cos(rl)) / Math.PI) / 2) * n13 * 256 - r13.y0 * 256 - 0.5;
  const x0 = Math.max(0, Math.min(TW - 2, Math.floor(X))), y0 = Math.max(0, Math.min(TH - 2, Math.floor(Y)));
  const fx = Math.max(0, Math.min(1, X - x0)), fy = Math.max(0, Math.min(1, Y - y0));
  const a = mosaic[y0 * TW + x0], b = mosaic[y0 * TW + x0 + 1], c = mosaic[(y0 + 1) * TW + x0], d = mosaic[(y0 + 1) * TW + x0 + 1];
  return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
}
const D = 0.00016;
const EW = Math.ceil((B.maxLon - B.minLon) / D), EH = Math.ceil((B.maxLat - B.minLat) / D);
const elev = new Float32Array(EW * EH);
for (let j = 0; j < EH; j++) for (let i = 0; i < EW; i++) elev[j * EW + i] = sampleMosaic(B.maxLat - (j + 0.5) * D, B.minLon + (i + 0.5) * D);
const wmask = new Uint8Array(EW * EH);
for (const poly of waterLL) fillPolygon(wmask, EW, EH, poly.map((ring) => ring.map(([lon, lat]) => [(lon - B.minLon) / D, (B.maxLat - lat) / D])), 1);
const EMIN = -4, ESTEP = 0.55;
const elevU8 = new Uint8Array(EW * EH);
let wcells = 0;
for (let k = 0; k < elev.length; k++) {
  let h = elev[k];
  if (wmask[k] && h < 6) { h = Math.min(h, -2); wcells++; } // tidal water only: lakes and reservoirs keep their real surface height
  elevU8[k] = Math.max(0, Math.min(255, Math.round((h - EMIN) / ESTEP)));
}
console.log(`elevation grid ${EW}x${EH}, water cells ${wcells}`);

const arrays = {
  b_anchor: Int32Array.from(bld.anchor), b_h: Uint16Array.from(bld.h), b_minh: Uint16Array.from(bld.minh), b_col: Uint32Array.from(bld.col),
  b_n: Uint8Array.from(bld.n), b_v: Int16Array.from(bld.v),
  r_class: Uint8Array.from(road.cls), r_flag: Uint8Array.from(road.flag), r_vstart: Uint32Array.from(road.vstart), r_v: Float32Array.from(road.v),
  ...water.arrays('w'), ...parks.arrays('p'), elev: elevU8,
};
const header = {
  name: 'New York City', buildingFormat: 'b_anchor Int32 dm; b_v first vertex is offset from anchor, then deltas, dm; b_n vertex counts', origin: { lat: NYC.lat0, lon: NYC.lon0 }, bbox: B,
  sources: 'OpenStreetMap contributors via OpenFreeMap (ODbL); AWS Terrain Tiles (USGS 3DEP, SRTM, GEBCO et al.)',
  elev: { w: EW, h: EH, lat0: B.maxLat, lon0: B.minLon, dlat: D, dlon: D, min: EMIN, step: ESTEP },
  landmarks: [...landmarks.values()].sort((a, b) => (LM_A.has(a.class) ? 0 : 1) - (LM_A.has(b.class) ? 0 : 1) || a.rank - b.rank).slice(0, 700),
  districts: [...districts.values()],
};
fs.mkdirSync('data', { recursive: true });
const bytes = writePack(header, arrays);
fs.writeFileSync('data/nyc.pack', bytes);
console.log(`wrote data/nyc.pack ${(bytes.length / 1048576).toFixed(1)} MB`);
