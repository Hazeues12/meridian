import { ATLANTIS, seamount } from '../sim/sea-city.js';
import {airportSurfaceAt} from './airport-surface.js';
import {faroeElevation} from '../data/local/faroe-elevation.js';
import {chicagoRiverLevel} from './chicago-water.js';
import {WATER} from '../data/water-types.js';
import {miamiCauseway} from './miami-causeways.js';
// Height sampling (no meshes). Order: the baked high-res New York grid, then streamed real elevation (ElevationStream), then the baked 0.2-degree world grid.
import { wrapLon, clampLat } from '../core/geo.js';
import harborWater from '../data/harbor-water.json' with {type:'json'};

export function mappedHarborWater(lat,lon){
  for(const {north,west,east,step,rows} of harborWater){
    if(lon<west||lon>east||lat>north||lat<north-step*rows.length)continue;
    const row=rows[Math.floor((north-lat)/step)];
    if(!row)return false;
    const x=Math.floor((lon-west)/step);
    for(let i=0;i<row.length;i+=2){if(x<row[i])return false;if(x<row[i+1])return true;}
    return false;
  }
  return false;
}

import southFlorida from '../data/south-florida-coast.json' with {type:'json'};
import miamiCoast from '../data/miami-coast.json' with {type:'json'};
import torshavnCoast from '../data/torshavn-coast.json' with {type:'json'};
export const torshavnSeaAt=(lat,lon)=>coastSeaAt(torshavnCoast,lat,lon);

/** True/false only inside the covered Miami seam; null elsewhere. */
export function miamiSeaAt(lat,lon){return coastSeaAt(miamiCoast,lat,lon);}
function coastSeaAt({north,west,east,step,rows},lat,lon){
  if(lon<west||lon>=east||lat>north||lat<=north-step*rows.length)return null;
  const row=rows[Math.floor((north-lat)/step)];
  if(!row)return null;
  const x=Math.floor((lon-west)/step);
  for(let i=0;i<row.length;i+=2){
    if(x<row[i])return false;
    if(x<row[i+1])return true;
  }
  return false;
}

const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const FEATHER_DEG = 0.012; // ~1.3 km blend into the coarse world grid at the NYC edge

const SUMMITS = [[-22.951916, -43.210487, 704, 16, 1.15], [-22.94926, -43.15465, 394, 26, 1.7], [-31.7542, 159.2514, 551, 8, 3.1]]; // Corcovado, Sugarloaf, Ball's Pyramid
import { iceSheet } from './elevation.js'; import { cutFalls } from './fall-lines.js';
export class HeightField {
  constructor(worldPack, nycPack) {
    this.wh = worldPack.header; this.we = worldPack.arrays.elev; this.land = worldPack.arrays.land;
    this.nh = nycPack?.header; this.ne = nycPack?.arrays.elev;
    this.stream = null; // set to an ElevationStream once the game starts streaming
  }

  /** Best coarse value outside New York: streamed tiles when loaded, otherwise the baked world grid. */
  _outside(lat, lon) {
    const local=faroeElevation(lat,lon);
    if(local?.weight>=.999)return local.height;
    const streamed=this.stream?.sample(lat,lon),base=streamed??(lat<-60||lat>59.4?iceSheet(lat,lon):null)??this._world(lat,lon);
    return local?base+(local.height-base)*local.weight:base;
  }

  _world(lat, lon) {
    const g = this.wh.grid;
    lat = clampLat(lat); lon = wrapLon(lon);
    const fx = (lon - g.lon0) / g.d - 0.5, fy = (g.lat0 - lat) / g.d - 0.5;
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const X = (x) => ((x % g.w) + g.w) % g.w, Y = (y) => Math.max(0, Math.min(g.h - 1, y));
    const e = this.we;
    const a = e[Y(y0) * g.w + X(x0)], b = e[Y(y0) * g.w + X(x0 + 1)], c = e[Y(y0 + 1) * g.w + X(x0)], d = e[Y(y0 + 1) * g.w + X(x0 + 1)];
    return a * (1 - tx) * (1 - ty) + b * tx * (1 - ty) + c * (1 - tx) * ty + d * tx * ty;
  }

  _nyc(lat, lon) {
    const e = this.nh.elev;
    const fx = (lon - e.lon0) / e.dlon - 0.5, fy = (e.lat0 - lat) / e.dlat - 0.5;
    const x0 = Math.max(0, Math.min(e.w - 2, Math.floor(fx))), y0 = Math.max(0, Math.min(e.h - 2, Math.floor(fy)));
    const tx = Math.max(0, Math.min(1, fx - x0)), ty = Math.max(0, Math.min(1, fy - y0));
    const u = this.ne;
    const a = u[y0 * e.w + x0], b = u[y0 * e.w + x0 + 1], c = u[(y0 + 1) * e.w + x0], d = u[(y0 + 1) * e.w + x0 + 1];
    return (a * (1 - tx) * (1 - ty) + b * tx * (1 - ty) + c * (1 - tx) * ty + d * tx * ty) * e.step + e.min;
  }

  /** 0 outside the NYC bbox, 1 deeper than the feather inside it. */
  nycBlend(lat, lon) {
    if (!this.nh) return 0;
    const b = this.nh.bbox;
    const d = Math.min(lat - b.minLat, b.maxLat - lat, lon - b.minLon, b.maxLon - lon);
    return d <= 0 ? 0 : smooth(d / FEATHER_DEG) >= 0.999 ? 1 : smooth(d / FEATHER_DEG);
  }

  /** Elevation grids see a bridge's deck as a hill standing in the river. Discs under real bridges bring mapped water back down. */
  /** A few famous summits are narrower than the survey's grid and come out 100 m too low: [lat, lon, metres, flat top radius, fall per metre]. */
  _summit(lat, lon, h) {
    for (const p of SUMMITS) { const dy = (lat - p[0]) * 111320; if (dy > 320 || dy < -320) continue; const d = Math.hypot(dy, (lon - p[1]) * 111320 * Math.cos(p[0] * 0.0174533)); if (d < 320) h = Math.max(h, p[2] - Math.max(0, d - p[3]) * p[4]); }
    return h;
  }
  addCarve(lat, lon, r, level) { this.carve ??= new Map(); this.carveNear ??= new Set(); if (this.carve.size > 6000) { this.carve.clear(); this.carveNear.clear(); } for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) this.carveNear.add(Math.floor(lat * 100 + i * 0.2) * 1e5 + Math.floor(lon * 100 + j * 0.2)); const k = Math.floor(lat * 500) * 1e6 + Math.floor(lon * 500); (this.carve.get(k) ?? this.carve.set(k, []).get(k)).push([lat, lon, r, level]); }
  heightAt(lat, lon) {
    const h = cutFalls(lat, lon, this._summit(lat, lon, this._height(lat, lon))); if (h < 0.3 || !this.carve || !this.carveNear.has(Math.floor(lat * 100) * 1e5 + Math.floor(lon * 100))) return h; let low = h; const a = Math.floor(lat * 500), b = Math.floor(lon * 500), kx = 111320 * Math.cos(lat * Math.PI / 180);
    for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const d of this.carve.get(i * 1e6 + j) ?? []) if (d[3] < low && Math.hypot((d[0] - lat) * 111320, (d[1] - lon) * kx) < d[2]) low = d[3];
    return low < h && this.mapWater?.(lat, lon) > 0 ? low : h;
  }
  _height(lat, lon) {
    const airport=airportSurfaceAt(lat,lon);
    if(airport?.weight>=.999)return airport.height;
    const natural=this._naturalHeight(lat,lon);
    return airport?natural+(airport.height-natural)*airport.weight:natural;
  }
  _naturalHeight(lat, lon) {
    const river=chicagoRiverLevel(lat,lon);
    if(river!=null&&this.mapWater?.(lat,lon)===WATER.RIVER)return river-.19;
    // Coarse global elevation can place positive-height land in narrow coastal
    // basins. Keep mapped harbor water below sea level even before tiles arrive.
    const coast=miamiSeaAt(lat,lon),faroe=torshavnSeaAt(lat,lon);
    if(faroe===true)return Math.min(-2,this._outside(lat,lon));
    if(mappedHarborWater(lat,lon)||coast===true)return Math.min(-2,this._outside(lat,lon));
    if(coast===null&&coastSeaAt(southFlorida,lat,lon)===true&&this.mapWater?.(lat,lon)!==0)return Math.min(-1.1,this._outside(lat,lon));
    const k = this.nycBlend(lat, lon);
    if (k === 1) { // a hill standing in New York's water is a bridge tower the survey hit: take the water beside it
      let v = this._nyc(lat, lon); if (v > 2.5 && this.mapWater?.(lat, lon) > 0) for (const [a, b] of [[0.0016, 0], [-0.0016, 0], [0, 0.0021], [0, -0.0021]]) { const u = this._nyc(lat + a, lon + b); if (u < v - 2 && this.mapWater(lat + a, lon + b) > 0) v = u; } return v; }
    const w = this._outside(lat, lon);
    const h = k === 0 ? w : w + (this._nyc(lat, lon) - w) * k;
    if(faroe===false&&h<.6)return .6; // mapped quay/land, not the coarse offshore basin
    // Low bay islands and embankments can receive spurious tall cells from
    // mixed coastal surveys. Keep isolated high samples from forming spikes.
    if(coast===false && h>8 && miamiCauseway(lat,lon)){
      const samples=[[-.00032,0],[.00032,0],[0,-.00035],[0,.00035],
       [-.00032,-.00035],[.00032,.00035],[.00032,-.00035],[-.00032,.00035]].map(([dy,dx])=>
        miamiSeaAt(lat+dy,lon+dx)===true ? 0 : this._outside(lat+dy,lon+dx)).sort((a,b)=>a-b);
      if(samples[4]<h-4)return Math.max(.6,(samples[3]+samples[4])*.5+2);
    }
    if(coast===false&&h>-.35&&h<.6)return .6;
    // Low coasts (Miami, the Keys, the Gulf, the Outer Banks): elevation grids are noisy near zero and dip under the sea.
    // Where the street map says land, keep it just above the water; real below-sea basins far inland are untouched.
    if (h > -4 && h < 0.6 && this.mapWater?.(lat, lon) === 0) return 0.6;
    // and the reverse: bad elevation samples in open water (a 99 m 'hill' in Biscayne Bay) where the map has sea
    if (h >= 0.6 && this.bathymetry?.sea(lat, lon) && this.mapWater?.(lat, lon) === 1) return -1.5;
    return h;
  }

  /** Preserve detailed mapped shallows; use NOAA's offline grids for shelf/open-ocean beds. */
  oceanColumn(lat,lon,knownHeight) {
    if(Math.abs(lat-ATLANTIS.lat)<.05&&Math.abs(lon-ATLANTIS.lon)<.06){const base=Math.min(-300,-(this.bathymetry?.sea(lat,lon)?.depth??1800)),y=seamount(lat,lon,base);if(y!=null)return {type:'sea',surface:0,bed:y,source:'Ampère Seamount',sourceKind:'seamount'};}
    const d=knownHeight??this.heightAt(lat,lon);
    const faroe=torshavnSeaAt(lat,lon);if(faroe===false)return null;
    const m=faroe===true?WATER.OCEAN:this.mapWater?.(lat,lon); // mapped shoreline is authoritative inside the audited harbor
    if(m!=null&&m!==1&&!mappedHarborWater(lat,lon))return null; // land, a river or a lake: never the sea
    if(m===1&&!(d<-.35)){const ref=this.bathymetry?.sea(lat,lon);return {type:'sea',surface:0,bed:-(ref?.depth>1?ref.depth:2.5),source:ref?.label||'Mapped coastline',sourceKind:'compiled-grid'};}
    if(m==null&&this.isLand(lat,lon))return null;
    const base=d<-.35?d:null;
    const ref=this.bathymetry?.sea(lat,lon);
    const harbor=lat>40.33&&lat<40.96&&lon>-74.31&&lon<-73.77&&mappedHarborWater(lat,lon);
    if(!harbor&&ref&&((ref.local&&(base==null||base<-7))||(!ref.local&&base<-85))){
      // Avoid erasing resolved shoreline relief with a coarser grid at its edge.
      if(base==null&&ref.depth<4)return null;
      return {type:'sea',surface:0,bed:-ref.depth,source:ref.label,sourceKind:'compiled-grid'};
    }
    return base==null?null:{type:'sea',surface:0,bed:base,source:'Terrain Tiles · bathymetric grid',sourceKind:'compiled-grid'};
  }

  oceanBed(lat,lon,knownHeight) { return this.oceanColumn(lat,lon,knownHeight)?.bed??null; }

  isLand(lat, lon) {
    const local=torshavnSeaAt(lat,lon);if(local!==null)return !local;
    const sea=miamiSeaAt(lat,lon);
    if(sea!==null)return !sea;
    if(mappedHarborWater(lat,lon))return false;
    const m=this.mapWater?.(lat,lon); if(m!=null)return m===0;
    const south=coastSeaAt(southFlorida,lat,lon);
    if(south!==null)return !south;
    if (this.nycBlend(lat, lon) > 0.5) return this._nyc(lat, lon) > 0;
    const g = this.wh.land;
    lat = clampLat(lat); lon = wrapLon(lon);
    const x = Math.min(g.w - 1, Math.max(0, Math.floor((lon - g.lon0) / g.d)));
    const y = Math.min(g.h - 1, Math.max(0, Math.floor((g.lat0 - lat) / g.d)));
    return this.land[y * g.w + x] === 1;
  }
}
