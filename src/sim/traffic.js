import {weatherTravel} from './surface-weather.js';
import {roadHalfWidth,laneOffset} from '../data/world-traffic.js';
import {oppositeSeams} from '../data/road-detail.js';
// Ambient life: cars and pedestrians that follow the baked street polylines. Pure simulation (no THREE) — rendering is in world/crowdview.js.
// Roads: r_class[p], vertices r_vstart[p]..r_vstart[p+1] in r_v (x,z). Classes 1..7 carry traffic where access permits; rail, paths and piers are skipped.
const CLASS_SPEED = { 1: 24, 2: 15, 3: 12, 4: 10, 5: 7.5, 6: 4.5, 7: 5 };
const CLASS_HALF = { 1: 7, 2: 5.5, 3: 4.5, 4: 3.6, 5: 3, 6: 2.25, 7: 1.8 };   // rough half road width, for lane and sidewalk offsets
const GRID = 128;
import { roadLift } from '../world/surface-mesh.js';
import { inferredWalk, canDriveClass } from '../data/road-rules.js';
import { hourShare as hourShareOf, walkShare as walkShareOf } from '../data/trafficcounts.js';

const drivable = canDriveClass;

export class Traffic {
  /** arrays: nyc pack arrays. opts: { roadY: Float32Array per vertex (optional), rng: ()=>[0,1), maxCars, maxPeds } */
  constructor(arrays, opts = {}) {
    this.spawnBurst=opts.spawnBurst??6;
    this.cls = arrays.r_class; this.drive=arrays.r_drive; this.dir = arrays.r_dir; this.flags = arrays.r_flag; this.bank = arrays.r_bank; this.foot = arrays.r_walk ?? Uint8Array.from(this.cls, inferredWalk); this.vs = arrays.r_vstart; this.rv = arrays.r_v;
    this.layer=arrays.r_layer;this.form=arrays.r_form;this.lanes=arrays.r_lanes;this.surface=arrays.r_surface;this.tile=arrays.r_tile;this.seam=arrays.r_seam;this.names=opts.roadNames;this.roadGuide=opts.roadGuide;this.roadJunctions=opts.roadJunctions??[];
    this.roadY = opts.roadY || null; this.groundAt = opts.groundAt || null; this.rng = opts.rng || Math.random;
    this.surfaceAt=opts.surfaceAt; this.pedSurfaceAt=opts.pedSurfaceAt;
    this.services = opts.services || {};this.coastalAt=opts.coastalAt;this.roadSurface=opts.roadSurface;
    this.pedClear = opts.pedClear || null;
    this.locateProfile=opts.locateProfile||null;this.roadProfiles=new Map();
    this.maxCars = opts.maxCars ?? 220; this.maxPeds = opts.maxPeds ?? 360;
    this.cars = []; this.peds = []; this.events = [];
    // real-world data, when the game has it (see data/trafficcounts.js): veh/day, truck share and speed limit per segment, a walk weight per segment
    this.flow = null; this.trucks = null; this.speedLimit = null; this.walk = null; this.hour = 12;
    this.carTarget = this.maxCars; this.pedTarget = this.maxPeds;
    if(opts.deferBuild)this.buildJob=this._buildSteps();else this._build();
    this.cand = { x: 1e9, z: 1e9, t: -1e9, list: [] };
    this.time = 0;
  }

  /** A tile arriving should not make the people on unchanged nearby blocks vanish. */
  carryPedestrians(previous) {
    this._id = Math.max(this._id || 0, previous._id || 0);
    const used = new Map();
    for (const a of previous.peds) {
      if (a.wait) { this.peds.push(a); continue; } // waiting for a ride: world/transit.js looks after them
      if (a.keep && (a.detached || a.rag)) { this.peds.push(a); continue; } // people in an emergency (a thief, a victim) stay put
      if (this.peds.length >= this.maxPeds && !a.keep) break;
      if (a.dead || a.detached || a.rag) continue;
      const j = a.v * 2, rv = previous.rv;
      if (!used.has(a.v)) {
        const gx = Math.floor((rv[j] + rv[j + 2]) / (2 * GRID)), gz = Math.floor((rv[j + 1] + rv[j + 3]) / (2 * GRID));
        const same = (k, u) => Math.abs(this.rv[k] - rv[u]) < .05 && Math.abs(this.rv[k + 1] - rv[u + 1]) < .05;
        let replacement = null;
        for (let dx = -1; dx <= 1 && !replacement; dx++) for (let dz = -1; dz <= 1 && !replacement; dz++) {
          for (const v of this.pedGrid.get((gx + dx) * 65537 + gz + dz) || []) {
            if (same(v * 2, j) && same(v * 2 + 2, j + 2)) { replacement = { v, reverse: false }; break; }
            if (same(v * 2, j + 2) && same(v * 2 + 2, j)) { replacement = { v, reverse: true }; break; }
          }
        }
        used.set(a.v, replacement);
      }
      const match = used.get(a.v);
      if (match) {
        this._place(a, match.v, match.reverse ? 1 - a.u : a.u, match.reverse ? -a.dir : a.dir);
        this.peds.push(a);
      } else if (a.keep) { a.detached = true; a.noRoad = true; this.peds.push(a); } // their street changed under them: they stop where they are
    }
  }

  /** Keep the same vehicle and lane on unchanged mapped segments as nearby tiles stream. */
  carryCars(previous,hero){
    const carried=new Set(), matches=new Map();
    this._id=Math.max(this._id||0,previous._id||0);
    const same=(x,y)=>Math.abs(this.rv[x]-previous.rv[y])<.05&&Math.abs(this.rv[x+1]-previous.rv[y+1])<.05;
    for(const a of previous.cars){
      if(a.detached||a.dead||a.gone||a.incident||a.body||a.yard||Math.hypot(a.x-hero.x,a.z-hero.z)>725)continue;
      if(this.cars.length>=this.maxCars)break;
      if(!matches.has(a.v)){
        const old=a.v,j=old*2,p=previous.segPoly[old];
        const x=Math.floor((previous.rv[j]+previous.rv[j+2])/(GRID*2)),z=Math.floor((previous.rv[j+1]+previous.rv[j+3])/(GRID*2));
        const candidates=[];
        for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(const v of this.grid.get((x+dx)*65537+z+dz)??[]){
          const q=this.segPoly[v],w=v*2;
          if(this.cls[q]!==previous.cls[p]||(this.layer?.[q]??0)!==(previous.layer?.[p]??0)||
             (this.flags?.[q]??0)!==(previous.flags?.[p]??0))continue;
          const reverse=same(w,j+2)&&same(w+2,j);
          if(!reverse&&!(same(w,j)&&same(w+2,j+2)))continue;
          const d=reverse?1:0;
          if(this.roadY&&previous.roadY&&
            (Math.abs(this.roadY[v+d]-previous.roadY[old])>1||
             Math.abs(this.roadY[v+1-d]-previous.roadY[old+1])>1))continue;
          candidates.push({v,reverse,dir:this.dir?.[q]??0});
        }
        matches.set(old,candidates);
      }
      const match=matches.get(a.v).find(c=>!c.dir||c.dir===a.dir*(c.reverse?-1:1));
      if(!match)continue;
      this._place(a,match.v,match.reverse?1-a.u:a.u,match.reverse?-a.dir:a.dir);
      a.recentTurns=null; // segment indices belong to the old streamed graph
      this.cars.push(a);carried.add(a);
    }
    return carried;
  }

  _canDrive(p){return drivable(this.cls[p])&&(this.drive?.[p]??1)===1;}

  _build(){for(const _ of this._buildSteps()){};}
  *_buildSteps() {
    const { cls, vs, rv } = this, nP = cls.length, nV = rv.length / 2;
    this.segPoly = new Uint32Array(nV);
    for (let p = 0; p < nP; p++) {if(p%128===0)yield;for (let v = vs[p]; v < vs[p + 1]; v++) this.segPoly[v] = p;}
    this.grid = new Map(); this.pedGrid = new Map(); this.ends = new Map();this.bridgeGrid=new Map();
    const key = (x, z) => Math.round(x) + ',' + Math.round(z);
    for (let p = 0; p < nP; p++) {
      if(p%64===0)yield;
      const car = this._canDrive(p), ped = !!this.foot[p];
      if (!car && !ped) continue;
      const a = vs[p], b = vs[p + 1] - 1; if (b <= a) continue;
      for (let v = a; v < b; v++) {
        if(v%256===0)yield;
        if(Math.hypot(rv[2*v+2]-rv[2*v],rv[2*v+3]-rv[2*v+1])<.045)continue;
        const gx = Math.floor(((rv[2 * v] + rv[2 * v + 2]) / 2) / GRID), gz = Math.floor(((rv[2 * v + 1] + rv[2 * v + 3]) / 2) / GRID), k = gx * 65537 + gz;
        if (car) { let l = this.grid.get(k); if (!l) this.grid.set(k, (l = [])); l.push(v); }
        if(car&&this.flags?.[p]===1&&this.roadY){
          const x=rv[2*v],z=rv[2*v+1],X=rv[2*v+2],Z=rv[2*v+3],n=Math.ceil(Math.hypot(X-x,Z-z)/64);
          // Sample by distance, not bounding-box area: long diagonal bridges stay cheap.
          for(let j=0,prior=null;j<=n;j++){
            const t=n?j/n:0,b=Math.floor((x+(X-x)*t)/GRID)*65537+Math.floor((z+(Z-z)*t)/GRID);
            if(b===prior)continue;prior=b;
            const items=this.bridgeGrid.get(b);if(items)items.push(v);else this.bridgeGrid.set(b,[v]);
          }
        }
        if (ped) { let l = this.pedGrid.get(k); if (!l) this.pedGrid.set(k, (l = [])); l.push(v); }
      }
      for(let v=a;v<=b;v++){
        if(v%256===0)yield;
        // The older NYC bake has no direction data, so keep its endpoint graph.
        if(!this.dir && !this.tile && v!==a && v!==b)continue;
        const k=key(rv[2*v],rv[2*v+1]); let list=this.ends.get(k);
        if(!list)this.ends.set(k,(list=[]));
        if(v<b)list.push({p,v,dir:1,point:v});
        if(v>a)list.push({p,v:v-1,dir:-1,point:v});
      }
    }
    this._key = key;
  }

  _candidates(hx, hz) {
    const c = this.cand;
    if (Math.hypot(hx - c.x, hz - c.z) < 80 && this.time - c.t < 4) return c.list;
    const list = [], pedList = [], R = 620, gx0 = Math.floor((hx - R) / GRID), gx1 = Math.floor((hx + R) / GRID), gz0 = Math.floor((hz - R) / GRID), gz1 = Math.floor((hz + R) / GRID);
    const collect = (grid, out, min, max) => {
      for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
        for (const v of grid.get(gx * 65537 + gz) || []) {
          const x = (this.rv[2 * v] + this.rv[2 * v + 2]) / 2, z = (this.rv[2 * v + 1] + this.rv[2 * v + 3]) / 2;
          const d = Math.hypot(x - hx, z - hz);
          if (d > min && d < max) out.push(v);
        }
      }
    };
    collect(this.grid, list, 55, R);
    collect(this.pedGrid, pedList, 14, 540);
    Object.assign(c, { x: hx, z: hz, t: this.time, list, pedList });
    this._targets(list, pedList);
    return list;
  }

  /** Cars on a segment per metre, from its real daily traffic at this hour (both directions), or null without data. */
  carDensity(v) {
    if (!this.flow) return null;
    const sp = (this.speedLimit && this.speedLimit[v]) || CLASS_SPEED[this.cls[this.segPoly[v]]] || 8;
    return (this.flow[v] * hourShareOf(this.hour)) / (sp * 3600);
  }
  /** How many cars and people the neighbourhood should hold right now. Without data: the old fixed caps. */
  _targets(list, pedList) {
    let cars = 0, dm = 0,arterial=0;this._carCdf=[];this._carWeight=0;
    const length = (v) => Math.hypot(this.rv[2 * v + 2] - this.rv[2 * v], this.rv[2 * v + 3] - this.rv[2 * v + 1]);
    for (const v of list) if (this.flow) {
      const d=this.carDensity(v),weight=d*length(v);
      if(!(weight>0))continue;
      cars+=weight;dm=Math.max(dm,d);this._carWeight+=weight;this._carCdf.push([this._carWeight,v]);
      if(this.cls[this.segPoly[v]]<=2)arterial+=weight;
    }
    this.carTarget = this.flow ? Math.min(this.maxCars, Math.round(Math.min(cars,(this.carAreaLimit?.(this.cand.x,this.cand.z,arterial)??Infinity)*Math.max(.10,Math.min(1.25,hourShareOf(this.hour)/hourShareOf(12))),1.1*this.maxCars*Math.max(.10,Math.min(1.25,hourShareOf(this.hour)/hourShareOf(12)))))) : this.maxCars;
    this._dMax = dm || 1;
    this._pedCdf = []; this._nearPedCdf = [];
    this._pedWeight = 0; this._nearPedWeight = 0;
    // A crowd bigger than the device can show: the full people stand close to you, where you would miss them; simple figures (world/farcrowd.js) fill the
    // streets beyond. Where everyone fits, they are spread as they really are.
    let real = 0; for (const v of pedList) real += (this.walk?.[v] ?? 0.025) * length(v); const share = walkShareOf(this.hour), R = this.maxPeds <= 200 ? 62 : 120; this.crush = Math.max(0, Math.min(1, 1 - this.maxPeds / Math.max(1, real * share))); this.crushR = R; let sum = 0;
    for (const v of pedList) {
      const raw = (this.walk?.[v] ?? 0.025) * length(v), away = Math.hypot((this.rv[2 * v] + this.rv[2 * v + 2]) / 2 - this.cand.x, (this.rv[2 * v + 1] + this.rv[2 * v + 3]) / 2 - this.cand.z), weight = raw * (1 - this.crush * (1 - 0.004 - 0.996 * Math.exp(-((away / R) ** 2))));
      if (!(weight > 0)) continue; sum += raw;
      this._pedWeight += weight;
      this._pedCdf.push([this._pedWeight, v]);
      const x = (this.rv[2 * v] + this.rv[2 * v + 2]) / 2, z = (this.rv[2 * v + 1] + this.rv[2 * v + 3]) / 2;
      if (Math.hypot(x - this.cand.x, z - this.cand.z) < 230) {
        this._nearPedWeight += weight;
        this._nearPedCdf.push([this._nearPedWeight, v]);
      }
    }
    // Apply the device's representation budget before the hour curve. Otherwise dense downtowns
    // stay at the cap at 3 a.m. despite a large drop in the underlying estimate.
    this.pedTarget = Math.min(this.maxPeds, Math.round(Math.min(sum, this.pedAreaLimit?.(this.cand.x,this.cand.z)??Infinity, 1.15 * this.maxPeds) * walkShareOf(this.hour)));
  }
  _sampleFoot(preferNear = false) {
    const near = preferNear && this._nearPedWeight > 0;
    const weight = near ? this._nearPedWeight : this._pedWeight;
    if (!weight) return null;
    const x = this.rng() * weight, cdf = near ? this._nearPedCdf : this._pedCdf;
    let lo = 0, hi = cdf.length - 1;
    while (lo < hi) { const m = (lo + hi) >>> 1; if (cdf[m][0] > x) hi = m; else lo = m + 1; }
    return cdf[lo][1];
  }

  _sampleCar(){
    if(!this._carWeight)return null;
    const x=this.rng()*this._carWeight,cdf=this._carCdf;
    let lo=0,hi=cdf.length-1;
    while(lo<hi){const mid=(lo+hi)>>>1;if(cdf[mid][0]>x)hi=mid;else lo=mid+1;}
    return cdf[lo][1];
  }
  profileOf(v) {
    if(!this.locateProfile)return null;
    let region=this.roadProfiles.get(v);
    if(!region){const rv=this.rv;region=this.locateProfile((rv[2*v]+rv[2*v+2])*.5,(rv[2*v+1]+rv[2*v+3])*.5);this.roadProfiles.set(v,region);}
    return region;
  }

  /** Pedestrians stand on the currently visible terrain while finer chunks stream. */
  _pedSurface(x, z, fallback) {
    const drawn = this.pedSurfaceAt?.(x,z); if (Number.isFinite(drawn)) return drawn + .035;
    const surface = this.surfaceAt?.(x,z); if (Number.isFinite(surface)) return surface + .035;
    const ground = this.groundAt?.(x,z); if (Number.isFinite(ground)) return Math.max(0,ground) + .22;
    return Number.isFinite(fallback) ? fallback : 0;
  }

  _place(a, v, u, dir) {
    const { rv } = this, ax = rv[2 * v], az = rv[2 * v + 1], bx = rv[2 * v + 2], bz = rv[2 * v + 3];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1e-6, hx = (dx / len) * dir, hz = (dz / len) * dir;
    const p=this.segPoly[v],cls=this.cls[p],lanes=this.lanes?.[p]??0,form=this.form?.[p]??0,oneway=!!this.dir?.[p];
    const half = roadHalfWidth(cls,lanes,form,oneway), off = a.kind === 'car' ? laneOffset(cls,lanes,form,oneway,a.laneIndex??0) : this.foot[this.segPoly[v]] === 2 ? (a.pathOffset ?? .4) : half + (this.bay?.get(v) ?? 0) + (a.pathOffset ?? 1.4), side = a.kind === 'car' ? (this.profileOf(v)?.side??1) : a.side;
    const rx = -hz * side, rz = hx * side; // right of heading (x east, z south)
    if(a.kind==='car'&&!a.service&&!a.incident&&a.v!==undefined&&this.segPoly[a.v]!==p){
      const speed=this.speedLimit?.[v]||CLASS_SPEED[cls]||8;
      a.base=speed*(a.driverPace??1);
    }
    a.v = v; a.u = u; a.dir = dir; a.len = len; a.hx = hx; a.hz = hz;
    a.x = ax + dx * u + rx * off; a.z = az + dz * u + rz * off;
    const y0 = this.roadY ? this.roadY[v] : 0, y1 = this.roadY ? this.roadY[v + 1] : 0;
    // Ordinary road ribbons sample the ground between source vertices.
    // Cars need the same surface on hill crests; bridges keep their deck profile.
    const bridge=this.flags?.[this.segPoly[v]]===1;
    const surface=bridge?y0+(y1-y0)*u:
      a.kind==='ped'?this._pedSurface(a.x,a.z,y0+(y1-y0)*u):
      this.surfaceAt?this.surfaceAt(a.x,a.z)+(a.kind==='car'?roadLift(this.cls[this.segPoly[v]]):.035):
      this.groundAt?Math.max(0,this.groundAt(a.kind==='ped'?a.x:ax+dx*u,a.kind==='ped'?a.z:az+dz*u))+.22:y0+(y1-y0)*u;
    a.y = surface + (a.kind === 'car' ? 0.75 : 0.0);
  }

  spawn(kind, v) {
    const rng = this.rng, p = this.segPoly[v], c = this.cls[p];
    const a = { kind, id: ++this._id || (this._id = 1), speed: 0, target: 0, base: (CLASS_SPEED[c] || 8) * (0.8 + rng() * 0.3), side: rng() < 0.5 ? -1 : 1, panicT: 0, stopT: 0, frozenT: 0, dead: false, deadT: 0, detached: false, occupants: 1 + Math.floor(rng() * 3), color: Math.floor(rng() * 8), phase: rng() * 6.28, body: null };
    a.profile=this.profileOf(v);
    if(kind==='car'){const lanes=this.lanes?.[p]??0,available=this.dir?.[p]?lanes:Math.floor(lanes/2);a.laneIndex=available>1?Math.floor(rng()*available):0;}
    a.driverSide=a.profile?.side===-1?1:-1;a.driverPace=kind==='car'?a.base/(CLASS_SPEED[c]||8):1;
    if (kind === 'ped') { a.base = 1.05 + rng() * 0.65; a.pathOffset = this.foot[p] === 2 ? 0.25 + rng() * 0.55 : 0.9 + rng() * 1.2; }
    a.speed = kind === 'car' ? a.base * 0.8 : a.base; a.target = a.base;
    this._place(a, v, rng(), (kind==='car'&&this.dir?.[p]) || (rng() < 0.5 ? 1 : -1));
    return a;
  }

  // Shared by ambient traffic and the corridor QA. Search all rounded buckets
  // intersecting the allowed radius; a ±0.55 m probe can miss a valid neighbor.
  junctionOptions(endV, p, kind = 'car') {
    const rv = this.rv, x = rv[2 * endV], z = rv[2 * endV + 1], radius = 1.35;
    const keys = [];
    if (this.dir||this.tile) {
      for (let a = Math.round(x - radius); a <= Math.round(x + radius); a++)
        for (let b = Math.round(z - radius); b <= Math.round(z + radius); b++) keys.push(a + ',' + b);
    } else keys.push(this._key(x, z));
    const opts = [];
    for (const key of keys) for (const o of this.ends.get(key) || []) {
      if (o.p === p || (kind === 'ped' && !this.foot[o.p]) || (kind === 'car' && (!this._canDrive(o.p) || (this.dir?.[o.p] && this.dir[o.p] !== o.dir)))) continue;
      if (this.roadY && Math.abs(this.roadY[endV] - this.roadY[o.point]) > 2.25) continue;
      const gap=Math.hypot(x-rv[2*o.point],z-rv[2*o.point+1]);
      if(gap>radius)continue;
      const endpoint=(v,p)=>v===this.vs[p]||v===this.vs[p+1]-1;
      const ends=endpoint(endV,p)&&endpoint(o.point,o.p);
      const deck=(q)=>this.bank?.[q]?0:this.flags?.[q]??0, differentStructure=deck(p)!==deck(o.p); // a ramp up to a bridge is still the street
      const gradeDiff=(this.layer?.[p]??0)!==(this.layer?.[o.p]??0);
      // Retain the intentional endpoint behaviour of the unmodified legacy NYC pack.
      if(!this.dir&&!this.tile){if(!differentStructure||this.roadY)opts.push(o);continue;}
      if(gap<=.12){
        const dy=this.roadY?Math.abs(this.roadY[endV]-this.roadY[o.point]):0;
        if(!gradeDiff&&!differentStructure || ends&&differentStructure&&dy<.82&&
          (this.cls[p]===this.cls[o.p]||this.form?.[p]===3||this.form?.[o.p]===3))opts.push(o);
        continue;
      }
      if(!ends||differentStructure||gradeDiff||!this.tile||this.tile[p]===this.tile[o.p]||
         !oppositeSeams(this.seam?.[endV]??0,this.seam?.[o.point]??0)||this.cls[p]!==this.cls[o.p])continue;
      const v1=endV===this.vs[p]?endV+1:endV-1,v2=o.point===o.v?o.v+1:o.v;
      const ax=rv[2*v1]-x,az=rv[2*v1+1]-z,bx=rv[2*v2]-rv[2*o.point],bz=rv[2*v2+1]-rv[2*o.point+1];
      if(ax*bx+az*bz<=-.75*Math.hypot(ax,az)*Math.hypot(bx,bz))opts.push(o);
    }
    return opts;
  }

  /** Is this road up in the air at a vertex: a bridge, or a ramp that has left the ground? */
  lifted(p, v) { return !!this.flags?.[p] && (!this.bank?.[p] || !this.roadY || this.roadY[v] - 0.22 - Math.max(0, this.groundAt?.(this.rv[2 * v], this.rv[2 * v + 1]) ?? 0) > 0.7); }
  deckAt(x,z,y,hx,hz){
    if(!this.bridgeGrid.size)return null;
    const cx=Math.floor(x/GRID),cz=Math.floor(z/GRID);
    let best=Infinity,deck=null;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const v of this.bridgeGrid.get((cx+i)*65537+cz+j)??[]){
      const k=2*v,ax=this.rv[k],az=this.rv[k+1],dx=this.rv[k+2]-ax,dz=this.rv[k+3]-az,L=Math.hypot(dx,dz);
      if(L<.045||Math.abs(dx*hx+dz*hz)<.48*L||this.shut?.has(v))continue;
      const u=((x-ax)*dx+(z-az)*dz)/(L*L);
      if(u<-.35/L||u>1+.35/L)continue;
      const t=Math.max(0,Math.min(1,u)),distance=Math.hypot(x-ax-t*dx,z-az-t*dz);
      const p=this.segPoly[v],width=this.form?.[p]===3?2.8:CLASS_HALF[this.cls[p]]??3;
      if(distance>width-.20)continue;
      const height=this.roadY[v]+t*(this.roadY[v+1]-this.roadY[v]),delta=Math.abs(height-y);
      if(delta>1.55)continue; // Never snap a car directly from the street underneath onto a deck.
      const score=distance*.12+delta;
      if(score<best){best=score;deck=height;}
    }
    return deck;
  }

  _locationSegments(){
    if(this._roadLocations)return this._roadLocations;
    const grid=new Map();
    for(let p=0;p<this.cls.length;p++){
      if(!drivable(this.cls[p])&&!(this.cls[p]===9&&this.names?.[p]))continue;
      for(let v=this.vs[p];v<this.vs[p+1]-1;v++){
        const k=2*v,x=this.rv[k],z=this.rv[k+1],dx=this.rv[k+2]-x,dz=this.rv[k+3]-z;
        const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/63));let previous=null;
        for(let i=0;i<=steps;i++){
          const key=Math.floor((x+dx*i/steps)/GRID)*65537+Math.floor((z+dz*i/steps)/GRID);
          if(key===previous)continue;previous=key;
          let a=grid.get(key);if(!a)grid.set(key,a=[]);a.push(v);
        }
      }
    }
    return this._roadLocations=grid;
  }

  roadContext(x,z,y,{hx=0,hz=0,driving=false,above=0,prior=''}={}){
    if(!this.names?.length||above>26)return null;
    const grid=this._locationSegments(),cx=Math.floor(x/GRID),cz=Math.floor(z/GRID),
      hlen=Math.hypot(hx,hz),nearFly=above>5.5,seen=new Set();
    let best=null,score=Infinity;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const v of grid.get((cx+i)*65537+cz+j)??[]){
      if(seen.has(v))continue;seen.add(v);
      const p=this.segPoly[v],cls=this.cls[p],flag=this.flags?.[p]??0;
      if(driving&&!this._canDrive(p)||nearFly&&!drivable(cls))continue;
      if(flag===2||(flag!==1&&(this.layer?.[p]??0)<0))continue; // buried roads are not the street above
      const k=2*v,ax=this.rv[k],az=this.rv[k+1],dx=this.rv[k+2]-ax,dz=this.rv[k+3]-az,L=Math.hypot(dx,dz);
      if(L<.06)continue;
      const u=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(L*L)));
      const px=ax+u*dx,pz=az+u*dz,d=Math.hypot(x-px,z-pz),half=roadHalfWidth(cls,this.lanes?.[p],this.form?.[p],!!this.dir?.[p]);
      if(d>(nearFly?30:driving?half+2.2:half+3.1))continue;
      const h=flag===1&&this.roadY?this.roadY[v]+u*(this.roadY[v+1]-this.roadY[v]):this.surfaceAt?.(px,pz)??this.groundAt?.(px,pz)??0;
      const dy=Math.abs(y-h);
      if(dy>(nearFly?28:4.1))continue;
      const aligned=hlen>.01?Math.abs((hx*dx+hz*dz)/(hlen*L)):1,name=this.names[p]??'';
      let value=d+.8*dy+(driving?(1-aligned)*5:0)+(name&&name===prior&&d<=half+1&&aligned>.55?-.7:0);
      if(value<score){score=value;best={name,near:nearFly||(!driving&&d>half+.7),class:cls,distance:d};}
    }
    return best;
  }

  /** Yaw that puts a lamp's arm over the nearest road (the lamp model reaches along its -Z). */
  towardRoad(x,z){
    let best=1e9,yaw=0;const gx=Math.floor(x/GRID),gz=Math.floor(z/GRID);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const v of this.grid.get((gx+i)*65537+gz+j)??[]){
      const k=2*v,ax=this.rv[k],az=this.rv[k+1],dx=this.rv[k+2]-ax,dz=this.rv[k+3]-az,L=dx*dx+dz*dz||1,u=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/L)),px=ax+dx*u-x,pz=az+dz*u-z,d=px*px+pz*pz;
      if(d<best){best=d;yaw=Math.atan2(-px,-pz);}
    }
    return yaw;
  }
  roadNear(x,z,y){return this.roadContext(x,z,y)?.name??'';}

  /** Craters and rubble in the road (hazards: [{ x, z, r, y }]): a driver brakes in front of them, waits, then turns round. */
  _minding(a, dt) {
    let near = Infinity; for (const h of this.hazards) { const dx = h.x - a.x, dz = h.z - a.z, ahead = dx * a.hx + dz * a.hz; if (ahead < -h.r * 0.5 || ahead > 30 + h.r + a.speed * 2 || Math.abs(dx * -a.hz + dz * a.hx) > h.r + 1.3 || Math.abs(h.y - a.y) > 6 + h.r) continue; near = Math.min(near, ahead - h.r); }
    if (near === Infinity) { a.balked = 0; return; } a.target = Math.min(a.target, near < 5 ? 0 : (near - 5) * 0.6); if (near < 8 && a.speed < 1.2) { a.balked = (a.balked || 0) + dt; if (a.balked > 2.5 + (a.id ?? 0) % 4) { a.balked = -6; this._place(a, a.v, a.u, -a.dir); } }
  }
  _advance(a, dist) {
    const { vs, rv } = this;
    let guard = 0;
    while (dist > 0 && guard++ < 8) {
      const p = this.segPoly[a.v], first = vs[p], last = vs[p + 1] - 2; // last segment start
      const remain = a.dir > 0 ? (1 - a.u) * a.len : a.u * a.len;
      if (dist < remain) { a.u += (dist / a.len) * a.dir; dist = 0; break; }
      dist -= remain;
      const next = a.v + a.dir;
      const shut=a.evac?null:this.shut,ahead=next>=first&&next<=last; // evac: already on a failing bridge and driving off it
      if(shut&&(shut.has(a.v)||ahead&&shut.has(next))){ // the bridge ahead is down: stop at the edge, or turn back where that is allowed
        if(this.dir?.[p]&&a.kind==='car'){a.u=a.dir>0?1:0;a.speed=0;a.stopT=4;break;}
        if(a.kind==='ped')a.side*=-1;this._place(a,a.v,a.dir>0?1:0,-a.dir);if(shut.has(a.v))break;continue;}
      const continuous=ahead, endV=a.dir>0?a.v+1:a.v;
      // Through traffic stays on its mapped way; deviations can start at shared junctions.
      const kind = a.kind;
      let opts = !continuous || (this.dir && this.rng() < (a.dest ? 0.7 : 0.12)) ? this.junctionOptions(endV, p, kind) : [];
      if(shut&&opts.length)opts=opts.filter(o=>!shut.has(o.v));
      if(opts.length&&(a.kind==='car'||this.rng()<0.8)){
        if(a.kind==='car'&&this.dir&&!continuous){
          // Prefer following the same heading on a seam instead of taking a sharp exit at random.
          const score=o=>{
            const dx=(rv[2*o.v+2]-rv[2*o.v])*o.dir,dz=(rv[2*o.v+3]-rv[2*o.v+1])*o.dir;
            return (dx*a.hx+dz*a.hz)/(Math.hypot(dx,dz)||1)+(this.cls[o.p]===this.cls[p]?0.2:0);
          };
          opts.sort((l,r)=>score(r)-score(l));
        }
        if(a.dest&&!a.panicT&&this.rng()<.8){ // someone with somewhere to be takes the turn that leads there
          const px=a.dest.x-rv[2*endV],pz=a.dest.z-rv[2*endV+1],w=o=>{const dx=(rv[2*o.v+2]-rv[2*o.v])*o.dir,dz=(rv[2*o.v+3]-rv[2*o.v+1])*o.dir;return (dx*px+dz*pz)/(Math.hypot(dx,dz)||1);};
          opts.sort((l,r)=>w(r)-w(l));if(continuous&&w(opts[0])<=(a.hx*px+a.hz*pz)){this._place(a,next,a.dir>0?0:1,a.dir);continue;}
          this._place(a,opts[0].v,opts[0].dir>0?0:1,opts[0].dir);continue;
        }
        const ambient = kind==='car' && !a.dest && !a.incident && !a.service && !a.bus && !a.truck;
        // A deterministic same-heading preference must not trap an ordinary
        // car on a circuit when an alternate legal exit exists. Keep only
        // the last few branching choices, not every polyline vertex.
        const recent = ambient && opts.length > 1 ? (a.recentTurns ??= []) : null;
        if (recent?.length) {
          const fresh = opts.filter(o=>!recent.includes(o.v*2+(o.dir>0?1:0)));
          if (fresh.length) opts = fresh;
        }
        const o=a.kind==='car'&&this.dir&&!continuous?opts[0]:opts[Math.floor(this.rng()*opts.length)];
        if (recent) { recent.push(o.v*2+(o.dir>0?1:0)); if (recent.length>8) recent.shift(); }
        this._place(a,o.v,o.dir>0?0:1,o.dir);
      }else if(continuous)this._place(a,next,a.dir>0?0:1,a.dir);
      else if(a.kind==='car'&&this.portals?.has(this._key(rv[2*endV],rv[2*endV+1]))&&!a.incident&&!a.service){a.gone=true;return;} // into the tunnel: world/tunnels.js carries on
      else if(a.kind==='car'&&this.dir?.[p]) {a.u=a.dir>0?1:0;a.speed=0;break;}
      else { if (a.kind === 'ped') a.side *= -1; this._place(a,a.v,a.dir>0?1:0,-a.dir); }

    }
    this._place(a, a.v, Math.min(1, Math.max(0, a.u)), a.dir);
  }

  /** Make everyone within r of pos flee (pedestrians run, cars stop). */
  panic(pos, r) {
    for (const a of this.peds) {
      if (a.dead) continue; const dx = a.x - pos[0], dz = a.z - pos[2];
      if (dx * dx + dz * dz > r * r) continue;
      a.panicT = 6; if (a.hx * dx + a.hz * dz < 0) { a.side *= -1; this._place(a, a.v, a.u, -a.dir); } // face away from the danger
    }
    for (const a of this.cars) { if (a.dead || a.detached) continue; const dx = a.x - pos[0], dz = a.z - pos[2]; if (dx * dx + dz * dz < r * r * 0.5) a.stopT = 4; }
  }

  carsNear(pos, r) { return this.cars.filter((a) => !a.detached && Math.hypot(a.x - pos[0], a.z - pos[2]) < r); }
  near(pos, r) { let n = 0; for (const a of this.peds) if (Math.hypot(a.x - pos[0], a.z - pos[2]) < r) n++; return n; }

  // A bounded presence drawn from the same directed road graph, not real agencies or schedules.
  _services(cand, hero) {
    if (!this.services.police && !this.services.relief) return;
    for (const role of ['police', 'relief']) {
      const cap=this.services[role]||0;
      if (!cap || this.cars.length>=this.maxCars ||
          this.cars.filter(a=>a.service===role&&!a.dead&&!a.detached).length>=cap) continue;
      const preferred=cand.filter(v=>{
        const c=this.cls[this.segPoly[v]], x=this.rv[2*v],z=this.rv[2*v+1];
        return c>=(role==='relief'?1:2)&&c<=(role==='relief'?3:5)&&
          Math.hypot(x-hero.x,z-hero.z)<480&&Math.hypot(this.rv[2*v+2]-x,this.rv[2*v+3]-z)>8;
      });
      for(let i=0;i<Math.min(preferred.length,12);i++){
        const a=this.spawn('car', preferred[Math.floor(this.rng()*preferred.length)]);
        if(this.cars.some(b=>Math.hypot(a.x-b.x,a.z-b.z)<17))continue;
        a.service=role; a.occupants=2;
        const speedLimit=this.speedLimit?.[a.v];
        a.base=Math.min(a.base*(role==='relief'?.78:1),speedLimit>0?speedLimit:Infinity);
        a.speed=a.target=a.base;
        this.cars.push(a); break;
      }
    }
  }

  /** The ground can settle after people are standing on it (sharper heights arrive): put anyone left hanging or buried back on it, a few at a time. */
  _reseat() {
    if (!this.surfaceAt && !this.pedSurfaceAt) return; for (const L of [this.peds, this.cars]) for (let k = 0; k < Math.min(24, L.length); k++) { const a = L[this._seat = ((this._seat ?? 0) + 1) % L.length]; if (!a || a.detached || a.dead || a.v === undefined || this.flags?.[this.segPoly[a.v]]) continue; const car = a.kind === 'car', y = car ? this.surfaceAt?.(a.x,a.z) + roadLift(this.cls[this.segPoly[a.v]]) + .75 : this._pedSurface(a.x,a.z,a.y); if (Number.isFinite(y) && (!Number.isFinite(a.y) || Math.abs(a.y - y) > (car ? .6 : .09))) a.y = y; }
  }

  update(dtRaw, hero) {
    this._reseat();
    const dt = Math.min(Math.max(Number.isFinite(dtRaw) ? dtRaw : 0, 0), 0.1); this.time += dt;
    const hx = hero.x, hz = hero.z;
    // despawn far / long-dead agents
    for (const list of [this.cars, this.peds]) for (let i = list.length - 1; i >= 0; i--) {
      const a = list[i]; if (a.dead) a.deadT += dt;
      if (!a.incident && (Math.hypot(a.x - hx, a.z - hz) > 760 || a.deadT > 30)) { a.gone = true; list.splice(i, 1); } // incident actors are kept alive by their incident
    }
    // spawn toward the targets, a few per frame
    const cand = this._candidates(hx, hz);
    if(cand.length && this.time >= (this.nextService ?? 0)){this.nextService=this.time+1; this._services(cand,hero);}
    // Cull only far, ordinary ambient cars when night or a device budget lowers demand.
    if(this.flow&&this.cars.length>this.carTarget+4&&this.time>=(this.nextCarCull??0)){
      this.nextCarCull=this.time+.35;let leaving=0;
      for(let i=this.cars.length-1;i>=0&&leaving<4&&this.cars.length>this.carTarget;i--){
        const a=this.cars[i];if(a.detached||a.incident||a.yard||a.driven||a.service||a.dead||a.body||Math.hypot(a.x-hx,a.z-hz)<180)continue;
        a.gone=true;this.cars.splice(i,1);leaving++;
      }
    }
    if(cand.length)for(let n=0;n<this.spawnBurst&&this.cars.length<this.carTarget;n++){
      const v=this.flow?this._sampleCar():cand[Math.floor(this.rng()*cand.length)];
      if(v==null)break;
      if(this.shut?.has(v))continue;
      const c=this.cls[this.segPoly[v]];
      if(!this.flow&&c>4&&this.rng()>.4)continue;
      const a=this.spawn('car',v);
      if(this.flow&&this.cars.length>this.carTarget*.55&&Math.hypot(a.x-hx,a.z-hz)<65)continue;
      if(this.trucks)a.truck=this.rng()<this.trucks[v];
      if(!a.truck&&c<=2&&this.busShare)a.bus=this.rng()<this.busShare[v];
      if(!a.truck&&!a.bus&&this.stopRoads?.has(this.segPoly[v]))a.bus=this.rng()<(this.busChance??.12);
      if(!a.bus&&!a.truck&&this.truckRoads?.has(this.segPoly[v]))a.truck=this.rng()<.09;
      if(this.speedLimit&&this.speedLimit[v]>0){a.base=this.speedLimit[v]*(.8+this.rng()*.25);a.speed=a.base*.8;a.target=a.base;}
      // Use actual heading/vertical separation, keeping ordinary moving vehicles from spawning inside each other.
      if(this.flow&&this.cars.some(o=>!o.gone&&Math.abs(o.y-a.y)<2.2&&Math.hypot(o.x-a.x,o.z-a.z)<(a.bus||o.bus?9:a.truck||o.truck?7:4.7)))continue;
      this.cars.push(a);
    }
    // Sample by path length × expected density. Real blocks draw crowds, not tiles with more vertices.
    if (this.peds.length > this.pedTarget + 5 && this.time >= (this.nextPedCull ?? 0)) {
      this.nextPedCull = this.time + .25;
      let leaving = 0;
      for (let i = this.peds.length - 1; i >= 0 && leaving < 4 && this.peds.length > this.pedTarget; i--) {
        const a = this.peds[i];
        if (!a.rag && !a.detached && !a.keep && !a.wait && Math.hypot(a.x - hx, a.z - hz) > 170) { this.peds.splice(i, 1); leaving++; }
      }
    }
    if (this.crush > .3 && this.peds.length > this.pedTarget * .7 && this.time >= (this.nextPull ?? 0)) { // those who have wandered far off are simple figures again, and someone new steps out near you
      this.nextPull = this.time + .4; const out = this.crushR * 2.6; let n = 0; for (let i = this.peds.length - 1; i >= 0 && n < 3; i--) { const a = this.peds[i]; if (!a.rag && !a.detached && !a.keep && !a.wait && !a.dead && !(a.panicT > 0) && Math.hypot(a.x - hx, a.z - hz) > out) { this.peds.splice(i, 1); n++; } }
    }
    if (this.peds.length < this.pedTarget) for (let tries = 0; tries < (this.maxPeds>360?5:3) && this.peds.length < this.pedTarget; tries++) {
      const v = this._sampleFoot(this.peds.length < this.pedTarget * .60);
      if (v === null) break;
      if (this.shut?.has(v)) continue;
      const a = this.spawn('ped', v), mode = this.foot[this.segPoly[v]], bridge = this.flags?.[this.segPoly[v]] === 1;
      if (this.peds.length > this.pedTarget * .55 && Math.hypot(a.x - hx, a.z - hz) < (this.crush > .3 ? 20 : 48)) continue;
      if (this.pedClear && !this.pedClear(a.x, a.y, a.z, bridge)) {
        if (mode !== 1) continue;
        a.side *= -1; this._place(a, v, a.u, a.dir);
        if (!this.pedClear(a.x, a.y, a.z, bridge)) continue;
      }
      if (!this.peds.some(p => Math.abs(p.x - a.x) < .9 && Math.abs(p.z - a.z) < .9)) { this.peds.push(a); this.onPed?.(a); }
    }
    // cars: follow the car ahead
    const cell = 12, grid = new Map();
    const peopleGrid=new Map();
    for(const p of this.peds){if(p.dead||p.detached||p.rag)continue;const k=Math.floor(p.x/cell)*65537+Math.floor(p.z/cell);let l=peopleGrid.get(k);if(!l)peopleGrid.set(k,l=[]);l.push(p);}
    for (const a of this.cars) { const k = Math.floor(a.x / cell) * 65537 + Math.floor(a.z / cell); let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(a); }
    for (const a of this.cars) {
      if (a.detached||a.yard) continue;
      if (a.dead || a.bridgeHold || a.frozenT > 0 || a.stopT > 0) { a.target = 0; a.frozenT = Math.max(0, a.frozenT - dt); a.stopT = Math.max(0, a.stopT - dt); }
      else {
        const here=this.coastalAt?.(a.x,a.z), aheadWater=this.coastalAt?.(a.x+a.hx*11,a.z+a.hz*11);
        const depth=Math.max(here&&here.level>a.y-.72?here.depth:0,aheadWater&&aheadWater.level>a.y-.72?aheadWater.depth:0);
        const caution=weatherTravel(!a.incident&&!a.driven?this.roadSurface?.(a.x,a.z):null);
        a.target = depth>.42?0:a.base*(1-depth*1.45)*caution.speed;
        if (this.hazards?.length) this._minding(a, dt);
        const gx = Math.floor(a.x / cell), gz = Math.floor(a.z / cell), scan=caution.headway>0?2:1;
        for (let i = -scan; i <= scan; i++) for (let j = -scan; j <= scan; j++) {
          const key=(gx+i)*65537+gz+j;
          for(const p of peopleGrid.get(key)??[]){
            if(Math.abs(p.y-(a.y-.75))>1.6)continue;
            const dx=p.x-a.x,dz=p.z-a.z,ahead=dx*a.hx+dz*a.hz,side=Math.abs(dx*-a.hz+dz*a.hx);
            if(ahead>0&&ahead<Math.min(12+caution.headway*.5,3+a.speed*.8+caution.headway*.5)&&side<1.4)a.target=Math.min(a.target,ahead<4?0:Math.max(1,(ahead-4)*.8));
          }
          const l = grid.get(key); if (!l) continue;
          for (const o of l) {
            if (o === a || Math.abs(o.y-a.y)>2.2) continue;
            const dx = o.x - a.x, dz = o.z - a.z, ahead = dx * a.hx + dz * a.hz, lat = Math.abs(dx * -a.hz + dz * a.hx);
            const space=(a.bus||o.bus?10:a.truck||o.truck?7.5:5.5)+caution.headway,look=space+Math.min(18,a.speed*.9);
            if(ahead>0&&ahead<look&&lat<2.25&&o.hx*a.hx+o.hz*a.hz>.5)
              a.target=Math.min(a.target,ahead<space?0:Math.max(o.speed*.9,(ahead-space)*.85));
          }
        }
      }
      const fence = this._signalFence ??= {distance: Infinity}; fence.distance = Infinity;
      if (this.signals && !a.incident) a.target = Math.min(a.target, this.signals.limit(a, fence)); // red light ahead
      if (a.bus && a.target > 0 && this.busLimit && !a.incident) a.target = Math.min(a.target, this.busLimit(a)); // its stop
      if (a.truck && a.target > 0 && this.truckLimit && !a.incident) a.target = Math.min(a.target, this.truckLimit(a)); // a shop to unload at
      a.speed += (a.target - a.speed) * (1 - Math.exp(-(a.target < a.speed ? 4 : 1.5) * dt));
      if (a.speed > 0.02) {
        const travel = a.speed * dt, allowed = Math.min(travel, fence.distance);
        if (allowed > 0) this._advance(a, allowed);
        if (allowed < travel) a.speed = 0;
      }
    }
    for (const a of this.peds) {
      if (a.dead || a.detached || a.rag) continue; a.panicT = Math.max(0, a.panicT - dt); if (a.wait) continue;
      const here=this.coastalAt?.(a.x,a.z), aheadWater=this.coastalAt?.(a.x+a.hx*5,a.z+a.hz*5);
      const depth=here&&here.level>a.y?here.depth:0, ahead=aheadWater&&aheadWater.level>a.y?aheadWater.depth:0;
      if(ahead>.30&&ahead>depth+.10&&this.time>(a.nextFloodTurn??0)){
        a.nextFloodTurn=this.time+1.7;a.side*=-1;this._place(a,a.v,a.u,-a.dir);
      }
      a.target = a.base * (a.panicT > 0 ? 2.6 : 1)*Math.max(.22,1-depth*.65)*weatherTravel(!a.panicT&&!a.keep?this.roadSurface?.(a.x,a.z):null).ped;
      if(!a.panicT&&this.walk){
        const gx=Math.floor(a.x/cell),gz=Math.floor(a.z/cell);
        // Keep walkers from passing through the person directly ahead. A small stationary
        // pause is restricted to actual mapped footways; panic and mission actors override it.
        if(!a.keep&&this.foot[this.segPoly[a.v]]===2){
          if(a.nextPause==null)a.nextPause=this.time+12+(a.id%31);
          if(this.time>=a.nextPause){a.pauseUntil=this.time+1+(a.id%4)*.45;a.nextPause=this.time+25+(a.id%37);}
          if(this.time<(a.pauseUntil??0))a.target=0;
        }
        for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
          for(const p of peopleGrid.get((gx+i)*65537+gz+j)??[]){
            if(a===p||Math.abs(p.y-a.y)>1.4||p.hx*a.hx+p.hz*a.hz<.5)continue;
            const dx=p.x-a.x,dz=p.z-a.z,front=dx*a.hx+dz*a.hz,side=Math.abs(dx*-a.hz+dz*a.hx);
            if(front>0&&front<1.4&&side<.5)a.target=Math.min(a.target,front<.55?0:p.speed*.9);
          }
      }
      const fence = this._signalFence ??= {distance: Infinity}; fence.distance = Infinity;
      if (this.signals && !a.panicT && !a.keep) a.target = Math.min(a.target, this.signals.limit(a, fence)); // wait at the kerb, including residual walking inertia
      if (a.talkT > 0) { a.talkT -= dt; a.target = 0; } // stopped to talk to you
      a.speed += (a.target - a.speed) * (1 - Math.exp(-6 * dt));
      const travel = a.speed * dt, allowed = Math.min(travel, fence.distance);
      this._advance(a, allowed); // stationary walkers still reseat on changing ground
      if (allowed < travel) a.speed = 0;
    }
  }
}
