import {exactPolygonKey} from './exact-building-duplicates.js';
import {publicPlace,selectPublicPlaces} from './public-places.js';
import { businessRow } from './businesses.js';
import buildingStyles from './local/architecture-spots.js';
import linzMurchison from './local/linz-murchison.json' with {type:'json'};
import {architectureOf,boundsOf,similarFootprint} from './building-architecture.js';
import {holeArrays,validCourtyards} from './building-rings.js';
import {decodeRoadLayer} from './road-tile.js';
import { mappedWaterType } from './water-types.js';
// Turns one OpenMapTiles vector tile (OpenFreeMap, z14) into the game's arrays, already projected into the current local frame.
// Pure: runs in the tile Web Worker, in Node tests, and is the same layout the New York bake writes, so City / BuildingIndex /
// Traffic accept either. Features are kept only if their centre (buildings) lies inside this tile (buildings), or clipped to its bounds (roads),
// so neighbouring tiles never duplicate a building. Water and parks are clipped to the tile later by the city builder.
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { Frame } from '../core/geo.js';
import { tileBounds } from '../core/tiles.js';

import {clipRoad} from './road-rules.js';
export {ROAD} from './road-rules.js';
const PLACE_RANK = { city: 1, town: 2, borough: 2, suburb: 3, quarter: 4, village: 4, neighbourhood: 5, hamlet: 6, isolated_dwelling: 7 };
// Untagged buildings: OpenMapTiles fills render_height with 5 m when a building has no height or levels. Most of those are houses.
const DEFAULT_H = 5;

/** Metres for a building nobody has measured singly, from the mean height satellites saw on its block (WSF 3D): whole floors, varied as neighbours are. 0 when the block is unknown or low. */
export function guessHeight(mean, area, seed) {
  if (!(mean >= 4.5)) return 0; const u = (n) => { const v = Math.sin(seed * 0.0137 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
  const small = area < 45 ? 0.55 : area < 90 ? 0.85 : 1, floors = Math.max(1, Math.round(mean * small * (0.78 + 0.44 * (u(1) + u(2)) / 2 * 1.0) / 3.25)); return floors * 3.2 + 0.9 + 0.5 * u(3);
}
class PolySet {
  constructor() { this.polys = [0]; this.rings = [0]; this.v = []; this.cls = []; }
  add(cls, rings) {
    for (const r of rings) { for (const p of r) this.v.push(p.x, p.z); this.rings.push(this.v.length / 2); }
    this.polys.push(this.rings.length - 1); this.cls.push(cls);
  }
  arrays(p) { return { [p + '_poly']: Uint32Array.from(this.polys), [p + '_ring']: Uint32Array.from(this.rings), [p + '_v']: Float32Array.from(this.v), [p + '_cls']: Uint8Array.from(this.cls) }; }
}
const area = (pts) => { let s = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += pts[j].x * pts[i].z - pts[i].x * pts[j].z; return Math.abs(s) / 2; };
function simplify(pts) { // drop vertices within 0.25 m of the line through their neighbours
  if (pts.length < 5) return pts;
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
    const dx = c.x - a.x, dz = c.z - a.z, L = Math.hypot(dx, dz) || 1;
    if (Math.abs((b.x - a.x) * dz - (b.z - a.z) * dx) / L > 0.25) out.push(b);
  }
  return out.length >= 3 ? out : pts;
}
const polysOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
const linesOf = (g) => (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);

/**
 * @param buf ArrayBuffer|Uint8Array of the .pbf (may be empty: an ocean or empty-land tile)
 * @param {number} x @param {number} y @param {number} z tile address
 * @param {{lat:number, lon:number}} origin the game's current frame origin
 * @param {{overture?: Uint8Array}} [extra] Overture buildings tile for the same z/x/y: heights for unknown buildings, and footprints OpenStreetMap lacks
 * @returns tile object: arrays (b_*, r_*, w_*, p_*), places [{name,cls,rank,x,z,lat,lon}], stats
 */
export function decodeTile(buf, x, y, z, origin, extra = null) {
  const frame = new Frame(origin.lat, origin.lon);
  const B = tileBounds(x, y, z);
  const inTile = (lon, lat) => lon >= B.west && lon < B.east && lat <= B.north && lat > B.south;
  const toLocalRing = (ring) => {
    const pts = ring.map(([lon, lat]) => frame.toLocal(lat, lon));
    const a = pts[0], b = pts[pts.length - 1];
    if (pts.length > 1 && Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.z - b.z) < 1e-6) pts.pop();
    return pts;
  };
  const holeOwner=[],holeN=[],holeV=[],arch=[];
  const styleRows=buildingStyles[x+'/'+y]??{},archUpdates=[];
  const bld = { id:[],anchor: [], h: [], minh: [], col: [], n: [], v: [], key: [] };
  let road=decodeRoadLayer({},x,y,z,frame);
  const water = new PolySet(), parks = new PolySet(), flow = [];
  const places = [],poiRows=[],shops=[],statues=[],nature=[];
  let rejectedCourtyards=0,exactSourceDuplicates=0;const keyAliases=[];
  let seen = 0, untagged = 0, heightsFromOverture = 0, addedFromOverture = 0, addedFromLINZ = 0;
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf || 0);
  if (bytes.length) {
    const vt = new VectorTile(new PbfReader(bytes));
    const L = vt.layers;
    // One footprint into the arrays. ring: [[lon, lat], ...]; h: metres or NaN when nobody knows; colour: 0xRRGGBB or 0.
    const emit = (ring, h, mhIn, colour, cx, cy, holes=[],meta=null,id=0,sourceSeen=null,shapeKey=null) => {
      seen++;
      const rawPts=toLocalRing(ring);
      // Do not simplify across tiny connecting walls of a courtyard polygon.
      let pts = holes.length&&rawPts.length<=255?rawPts:simplify(rawPts);
      if (pts.length < 3 || pts.length > 255) return;
      const a = area(pts);
      if (a < 12) return; // sheds, kiosks, mapping slivers
      const tagged = Number.isFinite(h) && h > 0;
      if (!tagged) { untagged++; h = extra?.measured ? guessHeight(extra.measured(cx, cy), a, Math.round(cx * 1e5) * 31 + Math.round(cy * 1e5) * 17) : 0; h ||= a > 2500 ? 9 : a > 600 ? 7 : DEFAULT_H; } // big untagged footprints are warehouses and stores, not houses
      h = Math.max(2.5, Math.min(800, h));
      const mh = Math.min(h - 1, Math.max(0, mhIn || 0));
      const buildingKey=`${cy.toFixed(5)},${cx.toFixed(5)},${Math.round(h*10)},${Math.round(mh*10)}`;
      const signature=sourceSeen&&shapeKey!==null?shapeKey+'|'+Math.round(h*10)+'|'+Math.round(mh*10):null;
      if(signature!==null&&sourceSeen.has(signature)){
        const first=sourceSeen.get(signature);
        if(buildingKey!==first)keyAliases.push([first,buildingKey]);
        exactSourceDuplicates++;return;
      }
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const q of pts) { if (q.x < minX) minX = q.x; if (q.x > maxX) maxX = q.x; if (q.z < minZ) minZ = q.z; if (q.z > maxZ) maxZ = q.z; }
      if (maxX - minX > 3000 || maxZ - minZ > 3000) return; // Int16 decimetre deltas; nothing real is this big
      const ax = (minX + maxX) / 2, az = (minZ + maxZ) / 2;
      bld.anchor.push(Math.round(ax * 10), Math.round(az * 10)); bld.h.push(Math.round(h * 10)); bld.minh.push(Math.round(mh * 10));
      bld.col.push(colour);
      let px = Math.round(ax * 10) / 10, pz = Math.round(az * 10) / 10;
      for (const q of pts) { const dx = Math.round((q.x - px) * 10), dz = Math.round((q.z - pz) * 10); bld.v.push(dx, dz); px += dx / 10; pz += dz / 10; }
      // Retain mapped inner rings instead of filling real open-air courtyards.
      // Round to the same 0.1 m grid as the outer ring; retain no tiny slivers.
      const candidates=[];
      for(const raw of holes){
        const hp=toLocalRing(raw);
        if(hp.length<3||hp.length>2048||area(hp)<1)continue;
        const coords=[];
        for(const q of hp){const x=Math.round(q.x*10),z=Math.round(q.z*10);if(coords.at(-2)!==x||coords.at(-1)!==z)coords.push(x,z);}
        if(coords.length>=6&&coords[0]===coords.at(-2)&&coords[1]===coords.at(-1))coords.splice(-2);
        if(coords.length<6)continue;
        candidates.push(coords);
      }
      const outerDm=candidates.length?pts.flatMap(q=>[Math.round(q.x*10),Math.round(q.z*10)]):[];
      const valid=validCourtyards(outerDm,candidates);
      rejectedCourtyards+=candidates.length-valid.length;
      for(const coords of valid){holeOwner.push(bld.n.length);holeN.push(coords.length/2);holeV.push(...coords);}
      if(meta?.some(Boolean))arch.push(bld.n.length,...meta);
      bld.id.push(Number(id)||0);bld.n.push(pts.length);
      if(signature!==null)sourceSeen.set(signature,buildingKey);bld.key.push(buildingKey); // stable across data updates: where it is and its size (stacked parts share a centre), not its order in the tile
    };
    const ov = overtureFootprints(extra?.overture, x, y, z), osmGrid = new FootprintGrid();
    const localRings=z===14?linzMurchison[x+'/'+y]??[]:[];
    if (L.building) for (let i = 0; i < L.building.length; i++) {
      const ft = L.building.feature(i), p = ft.properties;
      if (p.hide_3d) continue;
      const polygons=polysOf(ft.toGeoJSON(x,y,z).geometry),sourceSeen=polygons.length>1?new Map():null;
      for (const poly of polygons) {
        const outer = poly[0];
        let cx = 0, cy = 0; for (const q of outer) { cx += q[0]; cy += q[1]; } cx /= outer.length; cy /= outer.length;
        const here=inTile(cx,cy);
        if(here||localRings.length)osmGrid.add(outer); // buffered neighbour also suppresses duplicate LINZ roofs
        if(!here)continue; // the neighbouring tile owns it
        let h = Number(p.render_height), mh = Number(p.render_min_height) || 0;
        const native=architectureOf(p),match=ov.match(outer,h,mh);
        const coord=cy.toFixed(5)+','+cx.toFixed(5),id=Number(ft.id)||0;
        const saved=z===14?styleRows[id+'|'+coord]:null;
        const meta=native??match?.arch??saved??null;
        if(extra?.onlyNew&&meta&&id)archUpdates.push([id,coord,meta]);
        if (!(Number.isFinite(h) && h > 0 && h !== DEFAULT_H)) { // OpenMapTiles' 5 m stands for "unknown": ask Overture
          const o = ov.at(cx, cy);
          if (o) { h = o.h; mh = o.minh; heightsFromOverture++; } else h = NaN;
        }
        if (!extra?.onlyNew) emit(outer, h, mh, typeof p.colour === 'string' && /^#[0-9a-f]{6}$/i.test(p.colour) ? parseInt(p.colour.slice(1), 16) : 0, cx, cy, poly.slice(1),meta,id,sourceSeen,sourceSeen?exactPolygonKey(poly):null);
      }
    }
    const linzGrid=new FootprintGrid();
    for(const [id,coords] of localRings){
      let a=1720000000,b=-420000000,cx=0,cy=0;const ring=[];
      for(let i=0;i<coords.length;i+=2){a+=coords[i];b+=coords[i+1];const lon=a/1e7,lat=b/1e7;ring.push([lon,lat]);cx+=lon;cy+=lat;}
      cx/=ring.length;cy/=ring.length;
      if(!inTile(cx,cy)||osmGrid.overlapsBox(ring)||linzGrid.overlapsBox(ring))continue;
      // Height isn't in the LINZ roof outline layer. Preserve the normal estimate.
      if(!extra?.onlyNew){
        const before=bld.n.length;emit(ring,NaN,0,0,cx,cy);
        if(bld.n.length>before){bld.key[bld.key.length-1]='linz:'+id;addedFromLINZ++;}
        else continue;
      }else if(area(toLocalRing(ring))<12)continue;
      linzGrid.add(ring);
    }
    // buildings only Overture knows (machine-mapped from aerial imagery by Microsoft and Google, or Esri community maps)
    if (!extra?.heightsOnly) for (const o of ov.list) {
      if (o.fromOsm || !inTile(o.cx, o.cy) || osmGrid.covers(o.cx, o.cy) || linzGrid.overlapsBox(o.ring)) continue;
      const before = bld.n.length;
      emit(o.ring, o.h, o.minh, 0, o.cx, o.cy, o.holes,o.arch); addedFromOverture += bld.n.length-before;
    }
    if (!extra?.onlyNew) {
    road=decodeRoadLayer(L,x,y,z,frame);
    if (L.water) for (let i = 0; i < L.water.length; i++) {
      const ft = L.water.feature(i);
      for (const poly of polysOf(ft.toGeoJSON(x, y, z).geometry)) water.add(mappedWaterType(ft.properties), poly.map(toLocalRing));
    }
    if (L.waterway) for (let i = 0; i < L.waterway.length; i++) {
      const ft = L.waterway.feature(i), q = ft.properties;
      if (!['river','canal','stream'].includes(q.class) || q.brunnel === 'tunnel') continue;
      for (const line of linesOf(ft.toGeoJSON(x, y, z).geometry)) for (let k = 1; k < line.length; k++) {
        const seg = clipRoad(line[k - 1], line[k], B); if (!seg) continue;
        for (const [lon, lat] of seg) { const pt = frame.toLocal(lat, lon); flow.push(pt.x, pt.z); }
      }
    }
    if (L.park) for (let i = 0; i < L.park.length; i++) {
      const ft = L.park.feature(i); if (ft.type !== 3) continue; const pr = ft.properties, nm = pr['name:en'] || pr.name;
      for (const poly of polysOf(ft.toGeoJSON(x, y, z).geometry)) { const rings = poly.map(toLocalRing); parks.add(0, rings); if (nm && nature.length < 24) nature.push({ name: String(nm), cls: String(pr.class ?? 'park'), ring: Float32Array.from(rings[0].flat()) }); }
    }
    if (L.mountain_peak) for (let i = 0; i < L.mountain_peak.length; i++) {
      const ft = L.mountain_peak.feature(i), pr = ft.properties; if (!pr.name || ft.type !== 1) continue; const [lon, lat] = ft.toGeoJSON(x, y, z).geometry.coordinates; if (!inTile(lon, lat)) continue;
      const q = frame.toLocal(lat, lon); nature.push({ name: String(pr['name:en'] || pr.name), cls: 'peak', x: q.x, z: q.z, ele: Number(pr.ele) || 0 });
    }
    if (L.landcover) for (let i = 0; i < L.landcover.length; i++) {
      const ft = L.landcover.feature(i), c = { grass: 1, wood: 2, sand: 3, farmland: 4 }[ft.properties.class];
      if (!c) continue;
      for (const poly of polysOf(ft.toGeoJSON(x, y, z).geometry)) { const rings = poly.map(toLocalRing); if (rings[0].length >= 3 && area(rings[0]) >= 1500) parks.add(c, rings); }
    }
    if(L.poi)for(let i=0;i<L.poi.length;i++){
      const ft=L.poi.feature(i);if(ft.type!==1)continue;const label=publicPlace(ft.properties);
      { // shops, offices and public buildings for the street signs and interiors; statues and artworks for the squares
        const pr=ft.properties,art=pr.subclass==='artwork'||pr.subclass==='monument'||pr.subclass==='memorial',row=art?null:shops.length<7000?businessRow(pr):null;
        if(row||(art&&statues.length<300)){
          const g=ft.loadGeometry()[0][0],E=L.poi.extent;
          if(g.x>=0&&g.y>=0&&g.x<E&&g.y<E){const q=frame.toLocal(...tileLL(x,y,z,g.x/E,g.y/E)),px=Math.round(q.x*10)/10,pz=Math.round(q.z*10)/10;if(row)shops.push([px,pz,...row]);else statues.push([px,pz]);}
        }
      }
      if(!label)continue;
      const geom=ft.toGeoJSON(x,y,z).geometry;if(geom.type!=='Point')continue;
      const [lon,lat]=geom.coordinates;if(!inTile(lon,lat))continue;
      const pt=frame.toLocal(lat,lon);poiRows.push({...label,lat,lon,x:pt.x,z:pt.z,sourceRank:Number(ft.properties.rank)||999});
    }
    if (L.place) for (let i = 0; i < L.place.length; i++) {
      const ft = L.place.feature(i), p = ft.properties, rank = PLACE_RANK[p.class];
      if (!p.name || !rank) continue;
      const [lon, lat] = ft.toGeoJSON(x, y, z).geometry.coordinates;
      if (!inTile(lon, lat)) continue;
      const q = frame.toLocal(lat, lon);
      places.push({ name: String(p['name:en'] || p.name), nativeName: String(p.name), cls: p.class, rank, x: q.x, z: q.z, lat, lon });
    }
  }
  }
  const arrays = {
    b_anchor: Int32Array.from(bld.anchor), b_h: Uint16Array.from(bld.h), b_minh: Uint16Array.from(bld.minh), b_col: Uint32Array.from(bld.col),
    b_id:Float64Array.from(bld.id), b_n: Uint8Array.from(bld.n), b_v: Int16Array.from(bld.v), ...holeArrays(holeOwner,holeN,holeV), b_arch:Uint32Array.from(arch),
    ...road.arrays,
    w_line: Float32Array.from(flow), ...water.arrays('w'), ...parks.arrays('p'),
  };
  return { x, y, z, origin: { lat: origin.lat, lon: origin.lon }, arrays,archUpdates, roadNames:road.roadNames,roadGuide:road.roadGuide,roadJunctions:road.roadJunctions,hiddenRoadNames:road.hiddenRoadNames, keys: bld.key, keyAliases, places,nature,pois:selectPublicPlaces(poiRows),stations:road.stations??[],stops:road.stops??[],lots:road.lots??[],shops,statues, stats: { buildings: bld.n.length, courtyardRings:holeN.length,architectureBuildings:arch.length/9,rejectedCourtyards, exactSourceDuplicates, seen, untagged, heightsFromOverture, addedFromOverture, addedFromLINZ, ...road.stats } };
}

/** Latitude and longitude of a point (fractions across and down) in a web-map tile. */
export const tileLL = (x, y, z, u, v) => { const n = 2 ** z; return [(Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + v)) / n))) * 180) / Math.PI, ((x + u) / n) * 360 - 180]; };

/** Typed arrays to hand to postMessage as transferables. */
export const transferablesOf = (tile) => Object.values(tile.arrays).map((a) => a.buffer);

/** Point in polygon (ring of [lon, lat]). */
function inRing(lon, lat, r) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > lat) !== (b[1] > lat) && lon < ((b[0] - a[0]) * (lat - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside; }
  return inside;
}
const CELL = 0.0005; // ~50 m grid for footprint lookups
const cellKey = (lon, lat) => `${Math.floor(lon / CELL)},${Math.floor(lat / CELL)}`;
/** Footprints bucketed by every grid cell their box touches, for "is this point inside a building?" */
export class FootprintGrid {
  constructor() { this.cells = new Map(); }
  add(ring, item = ring) {
    let w = Infinity, e = -Infinity, s = Infinity, n = -Infinity; for (const q of ring) { if (q[0] < w) w = q[0]; if (q[0] > e) e = q[0]; if (q[1] < s) s = q[1]; if (q[1] > n) n = q[1]; }
    if (e - w > 0.02 || n - s > 0.02) return; // a mapping error, not a building
    for (let gx = Math.floor(w / CELL); gx <= Math.floor(e / CELL); gx++) for (let gy = Math.floor(s / CELL); gy <= Math.floor(n / CELL); gy++) { const k = `${gx},${gy}`; let c = this.cells.get(k); if (!c) this.cells.set(k, (c = [])); c.push([ring, item]); }
  }
  /** Conservative merge: never overlay two roof outlines with intersecting bounds. */
  overlapsBox(ring) {
    const bounds=r=>{let w=Infinity,s=Infinity,e=-Infinity,n=-Infinity;for(const [x,y] of r){w=Math.min(w,x);s=Math.min(s,y);e=Math.max(e,x);n=Math.max(n,y);}return {w,s,e,n};};
    const {w,s,e,n}=bounds(ring);
    if(e-w>.02||n-s>.02)return true;
    const seen=new Set();
    for(let x=Math.floor(w/CELL);x<=Math.floor(e/CELL);x++)for(let y=Math.floor(s/CELL);y<=Math.floor(n/CELL);y++){
      for(const [other] of this.cells.get(x+','+y)??[]){
        if(seen.has(other))continue;seen.add(other);const q=bounds(other);
        if(e>=q.w&&q.e>=w&&n>=q.s&&q.n>=s)return true;
      }
    }
    return false;
  }
  find(lon, lat) { const c = this.cells.get(cellKey(lon, lat)); if (c) for (const [ring, item] of c) if (inRing(lon, lat, ring)) return item; return null; }
  covers(lon, lat) { return !!this.find(lon, lat); }
}
/** Decode an Overture buildings tile: [{ ring, cx, cy, h, minh, fromOsm }] plus a lookup by point. Empty when there is none. */
export function overtureFootprints(buf, x, y, z) {
  const list = [], grid = new FootprintGrid(),rich=new FootprintGrid();
  const bytes = buf instanceof Uint8Array ? buf : buf ? new Uint8Array(buf) : null;
  if (bytes?.length) {
    const vt = new VectorTile(new PbfReader(bytes));
    for (const name of Object.keys(vt.layers)) {
      if (!/building/.test(name)) continue;
      const V = vt.layers[name];
      for (let i = 0; i < V.length; i++) {
        const f = V.feature(i), p = f.properties; if (f.type !== 3 || p.is_underground === true) continue;
        let h = Number(p.height); if (!(h > 0)) { const fl = Number(p.num_floors); h = fl > 0 ? fl * 3.2 + 1 : NaN; }
        const minh = Math.max(0, Number(p.min_height) || 0), fromOsm = /OpenStreetMap/i.test(String(p['@geometry_source'] || ''));
        for (const poly of polysOf(f.toGeoJSON(x, y, z).geometry)) {
          const ring = poly[0]; let cx = 0, cy = 0; for (const q of ring) { cx += q[0]; cy += q[1]; } cx /= ring.length; cy /= ring.length;
          const arch=architectureOf(p);
          const o = { ring, holes:poly.slice(1), cx, cy, h, minh, fromOsm,arch }; list.push(o); if (h > 0) grid.add(ring, o);
          if(arch){o.bounds=boundsOf(ring);rich.add(ring,o);}
        }
      }
    }
  }
  return { list, at: (lon, lat) => grid.find(lon, lat),match:(ring,h,mh)=>{
    if(!rich.cells.size)return null;
    const b=boundsOf(ring),x=(b.w+b.e)/2,y=(b.s+b.n)/2;
    let best=null,score=0,ambiguous=false;
    for(const [,o]of rich.cells.get(cellKey(x,y))??[]){
      if(Math.abs(o.minh-mh)>1.1)continue;
      if(h>5&&o.h>0&&Math.abs(h-o.h)>Math.max(3,h*.25))continue;
      const a=similarFootprint(b,o.bounds);
      if(a>score+.005){best=o;score=a;ambiguous=false;}
      else if(a>0&&Math.abs(a-score)<=.005&&best&&String(best.arch)!==String(o.arch))ambiguous=true;
    }
    return ambiguous?null:best;
  } };
}
