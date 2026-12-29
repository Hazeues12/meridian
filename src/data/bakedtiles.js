import { prepArrays } from './bridge-prep.js';
import nycPublicPlaces from './local/nyc-public-places.json' with {type:'json'};
import nycArchitecture from './local/architecture-nyc.js';
import viaduct from './local/nyc-viaduct-clearance.json' with {type:'json'};
// Serves the baked New York pack as z14 tiles in the same shape tiledecode.js produces, so the city streams the same way online
// or offline (and inside the Claude artifact, which blocks network tiles). Tiles fully inside the baked area come from here first;
// edge tiles that the bake only partly covers prefer the network and fall back to the partial baked tile.
import { Frame } from '../core/geo.js';
import { tileLL } from './tiledecode.js';
import { lon2tx, lat2ty, tileBounds, tileKey } from '../core/tiles.js';

const Z = 14;
export const llKey = (lat, lon, h, mh) => `${lat.toFixed(5)},${lon.toFixed(5)},${h},${mh}`; // h, mh in decimetres

// Exact packed footprint identity, independent of ring start/winding. Do not
// collapse outlines/annexes or different vertical parts that share a save key.
function packedRingKey(a,vStart,i){
  let x=a.b_anchor[2*i],z=a.b_anchor[2*i+1];const pts=[];
  for(let j=vStart[i];j<vStart[i+1];j++){x+=a.b_v[2*j];z+=a.b_v[2*j+1];pts.push(x+','+z);}
  if(pts.length>1&&pts[0]===pts.at(-1))pts.pop();
  let low=pts[0],best=null;for(const q of pts)if(q<low)low=q;
  for(let n=0;n<pts.length;n++)if(pts[n]===low)for(const d of [1,-1]){
    const seq=[];for(let j=0;j<pts.length;j++)seq.push(pts[(n+d*j+pts.length)%pts.length]);
    const key=seq.join(';');if(best===null||key<best)best=key;
  }
  return best;
}
// Candidate lookup by existing physical location/height key keeps the expensive
// exact comparison limited to rare collisions. Original baked IDs/keys survive.
export function uniqueBakedSlots(a,vStart,keys,ids){
  const groups=new Map(),out=[];
  for(const i of ids){
    const k=keys[i],group=groups.get(k);
    if(group===undefined){groups.set(k,out.length);out.push(i);continue;}
    const candidates=typeof group==='number'?[group]:group;
    const ring=packedRingKey(a,vStart,i);let matched=-1;
    for(const at of candidates)if(packedRingKey(a,vStart,out[at])===ring){matched=at;break;}
    if(matched>=0){
      // Prefer a source-supplied color over unknown, not invented architecture.
      if(!a.b_col[out[matched]]&&a.b_col[i])out[matched]=i;
      continue;
    }
    candidates.push(out.length);groups.set(k,candidates);out.push(i);
  }
  return out;
}

export class BakedTiles {
  constructor(pack) {
    const a = this.a = pack.arrays, h = pack.header;
    this.bbox = h.bbox; this.frame = new Frame(h.origin.lat, h.origin.lon); this.origin = h.origin;
    const bt = new Map(), get = (m, k) => m.get(k) || m.set(k, []).get(k);
    const N = a.b_n.length;
    this.vStart = new Uint32Array(N + 1); for (let i = 0; i < N; i++) this.vStart[i + 1] = this.vStart[i] + a.b_n[i];
    this.keys = new Array(N);
    for (let i = 0; i < N; i++) {
      const ll = this.frame.toLL(a.b_anchor[2 * i] / 10, a.b_anchor[2 * i + 1] / 10);
      this.keys[i] = llKey(ll.lat, ll.lon, a.b_h[i], a.b_minh[i]);
      get(bt, tileKey(Z, lon2tx(ll.lon, Z), lat2ty(ll.lat, Z))).push(i);
    }
    this.bTiles = bt;this.uniqueTiles=new Map();
    // road segments by midpoint tile
    const rt = new Map(), vs = a.r_vstart, rv = a.r_v;
    for (let p = 0; p + 1 < vs.length; p++) for (let v = vs[p]; v + 1 < vs[p + 1]; v++) {
      const ll = this.frame.toLL((rv[2 * v] + rv[2 * v + 2]) / 2, (rv[2 * v + 1] + rv[2 * v + 3]) / 2);
      get(rt, tileKey(Z, lon2tx(ll.lon, Z), lat2ty(ll.lat, Z))).push(v);
    }
    this.rTiles = rt;
    this.segPoly = new Uint32Array(rv.length / 2); for (let p = 0; p + 1 < vs.length; p++) for (let v = vs[p]; v < vs[p + 1]; v++) this.segPoly[v] = p;
    this.shopRows = h.shops || {}; this.statueRows = h.statues || {};
    this.places = (h.districts || []).map((d) => ({ name: d.name, cls: d.class, rank: d.class === 'borough' ? 2 : 4, lat: d.lat, lon: d.lon }));
  }

  /** True when the bake covers the whole tile, so it is the best source. */
  full(x, y) { const B = tileBounds(x, y, Z), b = this.bbox; return B.west >= b.minLon && B.east <= b.maxLon && B.south >= b.minLat && B.north <= b.maxLat; }
  /** True when the bake has anything for this tile. */
  any(x, y) { const B = tileBounds(x, y, Z), b = this.bbox; return B.east > b.minLon && B.west < b.maxLon && B.north > b.minLat && B.south < b.maxLat; }
  /** Old saves stored baked building ids; map them to the location keys streamed buildings use. */
  keyOfId(id) { return Number.isInteger(id) && id >= 0 && id < this.keys.length ? this.keys[id] : null; }

  get(x, y, origin) {
    const a = this.a, key = tileKey(Z, x, y), same = Math.abs(origin.lat - this.origin.lat) < 1e-9 && Math.abs(origin.lon - this.origin.lon) < 1e-9;
    const to = same ? (px, pz) => [px, pz] : (() => { const f = new Frame(origin.lat, origin.lon); return (px, pz) => { const ll = this.frame.toLL(px, pz), q = f.toLocal(ll.lat, ll.lon); return [q.x, q.z]; }; })();
    // buildings: copy their packed records; only the anchor moves when the frame differs
    // Only inspect the requested tile, never stall startup to scan all NYC.
    const rawIds=this.bTiles.get(key)??[];
    if(!this.uniqueTiles.has(key))this.uniqueTiles.set(key,uniqueBakedSlots(a,this.vStart,this.keys,rawIds));
    const ids=this.uniqueTiles.get(key);
    const rows = ids.map(i=>({i,key:this.keys[i]}));
    // Grand Central's old generalized footprint includes the open-air Park
    // Avenue viaduct terraces. Match the exact source ring before applying a
    // reviewed upper-body outline; retain the station below the roadway.
    const candidate = key === tileKey(14,4825,6157) && this.origin.lat===viaduct.origin[0] && this.origin.lon===viaduct.origin[1] ? rows.find(r=>r.key===viaduct.key) : null;
    if(candidate){const i=candidate.i,n=a.b_n[i],v=this.vStart[i];let X=a.b_anchor[2*i],Z=a.b_anchor[2*i+1],match=n===viaduct.expected.length;
      for(let k=0;k<n&&match;k++){X+=a.b_v[2*(v+k)];Z+=a.b_v[2*(v+k)+1];match=X===viaduct.expected[k][0]&&Z===viaduct.expected[k][1];}
      if(match){candidate.ring=viaduct.upperRing;candidate.min=25;const ll=this.frame.toLL(a.b_anchor[2*i]/10,a.b_anchor[2*i+1]/10);rows.push({i,h:25,key:llKey(ll.lat,ll.lon,25,0)});}}
    let V = 0; for (const r of rows) V += r.ring?.length ?? a.b_n[r.i];
    const b = { b_anchor: new Int32Array(rows.length * 2), b_h: new Uint16Array(rows.length), b_minh: new Uint16Array(rows.length), b_col: new Uint32Array(rows.length), b_n: new Uint8Array(rows.length), b_v: new Int16Array(V * 2) };
    let o = 0;const arch=[];
    rows.forEach((r, j) => {const i=r.i;
      const A=r.ring?.[0]??[a.b_anchor[2*i],a.b_anchor[2*i+1]], [ax, az] = to(A[0]/10,A[1]/10);
      b.b_anchor[2 * j] = Math.round(ax * 10); b.b_anchor[2 * j + 1] = Math.round(az * 10);
      const meta=nycArchitecture[r.key];if(meta)arch.push(j,...meta);
      b.b_h[j] = r.h??a.b_h[i]; b.b_minh[j] = r.min??a.b_minh[i]; b.b_col[j] = a.b_col[i]; b.b_n[j] = r.ring?.length??a.b_n[i];
      if(r.ring){let [X,Z]=A;for(const [x,z] of r.ring){b.b_v[2*o]=x-X;b.b_v[2*o+1]=z-Z;X=x;Z=z;o++;}}
      else{b.b_v.set(a.b_v.subarray(2 * this.vStart[i], 2 * this.vStart[i + 1]), 2 * o); o += a.b_n[i];}
    });
    b.b_arch=Uint32Array.from(arch);
    // roads: consecutive segments of one polyline inside this tile become one polyline
    const segs = this.rTiles.get(key) || [];
    const cls = [], flag = [], vstart = [0], v = [];
    let prevV = -2, prevP = -1;
    for (const s of segs) {
      const p = this.segPoly[s];
      if (s !== prevV + 1 || p !== prevP) { if (v.length / 2 > vstart[vstart.length - 1]) { vstart.push(v.length / 2); } cls.push(a.r_class[p]); flag.push(a.r_flag[p]); const q = to(a.r_v[2 * s], a.r_v[2 * s + 1]); v.push(q[0], q[1]); }
      const q = to(a.r_v[2 * s + 2], a.r_v[2 * s + 3]); v.push(q[0], q[1]);
      prevV = s; prevP = p;
    }
    if (v.length / 2 > vstart[vstart.length - 1]) vstart.push(v.length / 2);
    while (cls.length > vstart.length - 1) { cls.pop(); flag.pop(); } // guard: one class per polyline
    // water and parks: every polygon whose box touches the tile; the city clips them to the tile
    const B = tileBounds(x, y, Z), c0 = this.frame.toLocal(B.north, B.west), c1 = this.frame.toLocal(B.south, B.east);
    const polys = (prefix) => {
      const poly = a[prefix + '_poly'], ring = a[prefix + '_ring'], pv = a[prefix + '_v'], pc = a[prefix + '_cls'];
      const out = { poly: [0], ring: [0], v: [], cls: [] };
      for (let k = 0; k + 1 < poly.length; k++) {
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (let q = ring[poly[k]]; q < ring[poly[k] + 1]; q++) { const px = pv[2 * q], pz = pv[2 * q + 1]; if (px < x0) x0 = px; if (px > x1) x1 = px; if (pz < z0) z0 = pz; if (pz > z1) z1 = pz; }
        if (x1 < c0.x || x0 > c1.x || z1 < c0.z || z0 > c1.z) continue;
        for (let r = poly[k]; r < poly[k + 1]; r++) { for (let q = ring[r]; q < ring[r + 1]; q++) { const t = to(pv[2 * q], pv[2 * q + 1]); out.v.push(t[0], t[1]); } out.ring.push(out.v.length / 2); }
        out.poly.push(out.ring.length - 1); out.cls.push(pc[k]);
      }
      return { [prefix + '_poly']: Uint32Array.from(out.poly), [prefix + '_ring']: Uint32Array.from(out.ring), [prefix + '_v']: Float32Array.from(out.v), [prefix + '_cls']: Uint8Array.from(out.cls) };
    };
    const f = same ? this.frame : new Frame(origin.lat, origin.lon);
    const at = (u, v) => { const q = f.toLocal(...tileLL(x, y, Z, u / 4096, v / 4096)); return [Math.round(q.x * 10) / 10, Math.round(q.z * 10) / 10]; };
    const places = this.places.filter((p) => lon2tx(p.lon, Z) === x && lat2ty(p.lat, Z) === y).map((p) => { const q = f.toLocal(p.lat, p.lon); return { ...p, x: q.x, z: q.z }; });
    return {
      x, y, z: Z, origin: { lat: origin.lat, lon: origin.lon }, baked: true,
      arrays: prepArrays({ ...b, r_class: Uint8Array.from(cls), r_flag: Uint8Array.from(flag), r_vstart: Uint32Array.from(vstart), r_v: Float32Array.from(v), ...polys('w'), ...polys('p') }).arrays,
      keys: rows.map(r=>r.key), places,pois:(nycPublicPlaces[x+'/'+y]??[]).map(p=>({...p,...f.toLocal(p.lat,p.lon)})),
      shops: (this.shopRows[x + '/' + y] ?? []).map((r) => [...at(r[0], r[1]), r[2], r[3], r[4] || '']), statues: (this.statueRows[x + '/' + y] ?? []).map((r) => at(r[0], r[1])), stats: { buildings: rows.length, roads: cls.length, exactSourceDuplicates:rawIds.length-ids.length },
    };
  }
}
