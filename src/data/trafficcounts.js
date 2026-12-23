// Real traffic: FHWA Highway Performance Monitoring System (HPMS) road segments with annual average daily traffic (AADT),
// lanes, speed limits and truck counts, fetched live from the U.S. DOT's public map service for the area around the hero.
// Matched onto the OpenStreetMap streets the traffic sim drives on. Streets HPMS has no count for get an estimate by road class.
import { Frame } from '../core/geo.js';

const HOST = 'https://geo.dot.gov/server/rest/services/Hosted';
// rough state boxes [minLon, minLat, maxLon, maxLat]; overlaps are fine, a query outside a state just returns nothing
export const STATE_BOX = {
  AL: [-88.5, 30.1, -84.9, 35.0], AK: [-179.9, 51.2, -129.9, 71.4], AZ: [-114.9, 31.3, -109.0, 37.0], AR: [-94.7, 33.0, -89.6, 36.5], CA: [-124.5, 32.5, -114.1, 42.0],
  CO: [-109.1, 36.9, -102.0, 41.0], CT: [-73.8, 40.9, -71.8, 42.1], DE: [-75.8, 38.4, -75.0, 39.9], DC: [-77.12, 38.79, -76.9, 39.0], FL: [-87.7, 24.4, -79.9, 31.0],
  GA: [-85.7, 30.3, -80.8, 35.0], HI: [-160.3, 18.9, -154.8, 22.3], ID: [-117.3, 41.9, -111.0, 49.0], IL: [-91.6, 36.9, -87.0, 42.5], IN: [-88.1, 37.7, -84.7, 41.8],
  IA: [-96.7, 40.3, -90.1, 43.6], KS: [-102.1, 36.9, -94.6, 40.0], KY: [-89.6, 36.4, -81.9, 39.2], LA: [-94.1, 28.9, -88.8, 33.1], ME: [-71.1, 42.9, -66.9, 47.5],
  MD: [-79.5, 37.9, -75.0, 39.8], MA: [-73.6, 41.2, -69.9, 42.9], MI: [-90.5, 41.6, -82.1, 48.3], MN: [-97.3, 43.4, -89.4, 49.4], MS: [-91.7, 30.1, -88.0, 35.0],
  MO: [-95.8, 35.9, -89.1, 40.7], MT: [-116.1, 44.3, -104.0, 49.0], NE: [-104.1, 39.9, -95.3, 43.1], NV: [-120.1, 35.0, -114.0, 42.0], NH: [-72.6, 42.6, -70.6, 45.4],
  NJ: [-75.6, 38.9, -73.8, 41.4], NM: [-109.1, 31.3, -103.0, 37.0], NY: [-79.8, 40.4, -71.8, 45.1], NC: [-84.4, 33.8, -75.4, 36.6], ND: [-104.1, 45.9, -96.5, 49.0],
  OH: [-84.9, 38.4, -80.5, 42.0], OK: [-103.1, 33.6, -94.4, 37.1], OR: [-124.7, 41.9, -116.4, 46.3], PA: [-80.6, 39.7, -74.6, 42.3], RI: [-71.9, 41.1, -71.1, 42.1],
  SC: [-83.4, 32.0, -78.5, 35.3], SD: [-104.1, 42.4, -96.4, 46.0], TN: [-90.4, 34.9, -81.6, 36.7], TX: [-106.7, 25.8, -93.5, 36.6], UT: [-114.1, 36.9, -109.0, 42.0],
  VT: [-73.5, 42.7, -71.4, 45.1], VA: [-83.7, 36.5, -75.2, 39.5], WA: [-124.8, 45.5, -116.9, 49.1], WV: [-82.7, 37.2, -77.7, 40.7], WI: [-92.9, 42.4, -86.2, 47.4], WY: [-111.1, 40.9, -104.0, 45.1],
};
// what a street without a count typically carries (vehicles per day, both directions), by our road class
export const CLASS_AADT = { 1: 60000, 2: 18000, 3: 9000, 4: 4500, 5: 900 };
// share of a day's traffic in each hour (typical U.S. urban weekday: morning and evening peaks)
const HOUR = [1.2, 0.8, 0.6, 0.6, 1.0, 2.2, 4.8, 6.8, 6.4, 5.2, 5.0, 5.3, 5.6, 5.7, 6.0, 6.6, 7.3, 7.6, 6.2, 4.7, 3.8, 3.2, 2.5, 1.8];
const HSUM = HOUR.reduce((a, b) => a + b, 0);
export const hourShare = (h) => { const i = Math.floor(((h % 24) + 24) % 24), j = (i + 1) % 24, f = h - Math.floor(h); return (HOUR[i] * (1 - f) + HOUR[j] * f) / HSUM; };
// people on the street by hour (lunch and evening peaks, near empty before dawn)
const WALK = [0.15, 0.1, 0.06, 0.05, 0.06, 0.12, 0.3, 0.6, 0.8, 0.75, 0.8, 0.95, 1, 0.95, 0.85, 0.85, 0.95, 1, 0.95, 0.8, 0.65, 0.5, 0.35, 0.22];
export const walkShare = (h) => { const i = Math.floor(((h % 24) + 24) % 24), j = (i + 1) % 24, f = h - Math.floor(h); return WALK[i] * (1 - f) + WALK[j] * f; };

const CELL = 0.05; // degrees: data is fetched in ~5 km squares and cached

export class TrafficCounts {
  constructor({ fetchJson = defaultFetch } = {}) {
    this.fetchJson = fetchJson;
    this.services = null; this.servicesP = null;
    this.cells = new Map(); // "ix,iy" -> {state:'loading'|'ready'|'failed', feats:[{aadt, trucks, lanes, mph, path:[[lon,lat]...]}]}
    this.version = 0;       // bumps when new data arrives, so the game re-applies it
    this.stats = { segments: 0, failed: 0, states: new Set(), years: new Set() };
  }

  async _services() {
    if (this.services) return this.services;
    if (!this.servicesP) this.servicesP = this.fetchJson(`${HOST}?f=json`).then((j) => {
      const best = {};
      for (const s of j.services || []) {
        const m = /HPMS_FULL_([A-Z]{2})_(\d{4})$/i.exec(s.name); if (!m) continue;
        const st = m[1].toUpperCase(), yr = +m[2]; if (!best[st] || best[st].yr < yr) best[st] = { name: s.name.replace(/^Hosted\//i, ""), yr };
      }
      this.services = best; return best;
    }).catch((e) => { this.servicesP = null; throw e; });
    return this.servicesP;
  }

  /** Make sure the counts around (lat, lon) are loaded or loading. */
  want(lat, lon, radiusDeg = 0.03) {
    for (let iy = Math.floor((lat - radiusDeg) / CELL); iy <= Math.floor((lat + radiusDeg) / CELL); iy++) for (let ix = Math.floor((lon - radiusDeg) / CELL); ix <= Math.floor((lon + radiusDeg) / CELL); ix++) {
      const key = `${ix},${iy}`, c = this.cells.get(key);
      if (c && (c.state !== 'failed' || Date.now() - c.at < 60000)) continue;
      this._load(key, ix, iy);
    }
  }

  async _load(key, ix, iy) {
    const c = { state: 'loading', feats: [], at: Date.now(),ix,iy }; this.cells.set(key, c);
    while(this.cells.size>24){const first=this.cells.keys().next().value;if(first===key)break;const old=this.cells.get(first);this.stats.segments=Math.max(0,this.stats.segments-old.feats.length);this.cells.delete(first);}
    const box = [ix * CELL, iy * CELL, (ix + 1) * CELL, (iy + 1) * CELL];
    try {
      const svc = await this._services();
      const states = Object.entries(STATE_BOX).filter(([, b]) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1]).map(([s]) => s).filter((s) => svc[s]);
      for (const st of states) {
        for (let page = 0; page < 6; page++) {
          if(this.cells.get(key)!==c)return;
          const q = `${HOST}/${svc[st].name}/FeatureServer/0/query?geometry=${box.join(',')}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=aadt,through_lanes,speed_limit,aadt_single_unit,aadt_combination&returnGeometry=true&f=json&resultRecordCount=2000&resultOffset=${page * 2000}`;
          const j = await this.fetchJson(q);
          for (const f of j.features || []) {
            const a = f.attributes || {}; if (!(a.aadt > 0) || !f.geometry?.paths) continue;
            for (const path of f.geometry.paths) c.feats.push({ aadt: a.aadt, trucks: Math.min(1, ((a.aadt_single_unit || 0) + (a.aadt_combination || 0)) / a.aadt), lanes: a.through_lanes || 0, mph: a.speed_limit || 0, path });
          }
          if (!j.exceededTransferLimit) break;
        }
        this.stats.states.add(st); this.stats.years.add(svc[st].yr);
      }
      c.state = 'ready'; if(this.cells.get(key)===c){this.stats.segments += c.feats.length;this.version++;}
    } catch { c.state = 'failed'; c.at = Date.now(); this.stats.failed++; }
  }

  /**
   * Give each street segment of a Traffic network its real (or estimated) daily traffic, truck share and speed.
   * Writes traffic.flow (veh/day), traffic.trucks (0..1), traffic.speedLimit (m/s, 0 = unknown), traffic.measured (1 = from HPMS).
   */
  apply(traffic,frame){const g=this.applySteps(traffic,frame);let r;do{r=g.next();}while(!r.done);return r.value;}
  *applySteps(traffic, frame) {
    const f = frame instanceof Frame ? frame : new Frame(frame.lat0, frame.lon0);
    const G = 40, grid = new Map(), segs = [];let work=0;
    for (const c of this.cells.values()) if (c.state === 'ready'&&Math.abs(c.ix*CELL-f.lon0)<.3&&Math.abs(c.iy*CELL-f.lat0)<.3) for (const ft of c.feats) {
      let prev = null;
      for (const [lon, lat] of ft.path) {
        if(work++%64===0)yield;
        const p = f.toLocal(lat, lon);
        if (prev) {
          const s = { ax: prev.x, az: prev.z, bx: p.x, bz: p.z, ft }, id = segs.push(s) - 1;
          for (let gx = Math.floor(Math.min(s.ax, s.bx) / G); gx <= Math.floor(Math.max(s.ax, s.bx) / G); gx++) for (let gz = Math.floor(Math.min(s.az, s.bz) / G); gz <= Math.floor(Math.max(s.az, s.bz) / G); gz++) { const k = gx * 73856093 ^ gz * 19349663; const l = grid.get(k); if (l) l.push(id); else grid.set(k, [id]); }
        }
        prev = p;
      }
    }
    const { rv, cls, segPoly } = traffic, nV = rv.length / 2;
    const flow = traffic.flow??new Float32Array(nV), trucks = traffic.trucks??new Float32Array(nV), speed = traffic.speedLimit??new Float32Array(nV), measured = new Uint8Array(nV);
    let matched = 0;
    for (let v = 0; v + 1 < nV; v++) {
      if(v%32===0)yield;
      const p = segPoly[v]; if (v + 1 >= traffic.vs[p + 1]) continue;
      const ax = rv[2 * v], az = rv[2 * v + 1], bx = rv[2 * v + 2], bz = rv[2 * v + 3], mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
      let best = null, bd = 25;
      for (let gx = Math.floor((mx - 25) / G); gx <= Math.floor((mx + 25) / G); gx++) for (let gz = Math.floor((mz - 25) / G); gz <= Math.floor((mz + 25) / G); gz++) {
        for (const id of grid.get(gx * 73856093 ^ gz * 19349663) || []) {
          const s = segs[id], sx = s.bx - s.ax, sz = s.bz - s.az, sl = Math.hypot(sx, sz) || 1;
          if (Math.abs((dx * sx + dz * sz) / (L * sl)) < 0.85) continue; // must run the same way (within ~30 degrees)
          const t = Math.max(0, Math.min(1, ((mx - s.ax) * sx + (mz - s.az) * sz) / (sl * sl))), d = Math.hypot(mx - (s.ax + sx * t), mz - (s.az + sz * t));
          if (d < bd) { bd = d; best = s.ft; }
        }
      }
      const c = cls[p];
      if (best) { flow[v] = best.aadt; trucks[v] = best.trucks; speed[v] = best.mph * 0.447; measured[v] = 1; matched++; } else if(!traffic.flow) { flow[v] = CLASS_AADT[c] || 400; trucks[v] = c <= 2 ? 0.06 : 0.02; }
    }
    Object.assign(traffic, { flow, trucks, speedLimit: speed, measured });
    traffic.dataInfo = { source:'US FHWA', matched, total: nV - 1, states: [...this.stats.states], years: [...this.stats.years] };
    return traffic.dataInfo;
  }
}

async function defaultFetch(url) { const r = await fetch(url,{signal:AbortSignal.timeout(12000)}); if (!r.ok) throw new Error(`HPMS ${r.status}`); return r.json(); }
