// Parked cars (sim/parking.js says where). Most are light copies drawn together; the few beside you are real cars, so you can get in one and drive off,
// lift it or wreck it, and its space stays empty.
import * as THREE from 'three';
import { LiteCars, LITE } from './lite-cars.js';
import { CAR_MODELS, pickCar } from './cars.js';
import { kerbSpaces, lotSpaces, kerbShare, lotShare, parkingPoints, parkingOverlap } from '../sim/parking.js';
import { regionAt } from '../data/world-regions.js';
import { surfaceTriangles, roadLift } from './surface-mesh.js';
import { NEAR_SURFACE_STEP } from './terrain.js';
import { cutGround } from './ground-cut.js';
import { sceneryRoadClear } from './scenery-clearance.js';
export class Parking {
  constructor(g, { low = false } = {}) {
    this.g = g; this.low = low; this.cap = low ? 130 : 420; this.R = low ? 150 : 270; this.cars = new LiteCars(g.scene, { cap: low ? 34 : 110 }); this.real = new Map(); this.gone = new Set(); this.list = []; this.t = 0;
    this.paint = new THREE.Mesh(new THREE.BufferGeometry(), cutGround(new THREE.MeshLambertMaterial({ color: 0xc9cac4, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }))); this.pad=new THREE.Mesh(new THREE.BufferGeometry(),cutGround(new THREE.MeshLambertMaterial({color:0x66696b,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})));this.pad.name='Parking pavement';this.pad.frustumCulled=false;g.scene.add(this.pad);
    this.paint.name = 'Parking bays'; this.paint.frustumCulled = false; g.scene.add(this.paint);
  }
  reset() { this.list = []; this.pads=[]; this.activeSlots=new Map();this.bays=0; this.at = null; this.real.clear(); this.gone.clear(); this.cars.begin(); this.cars.end(); this.paint.visible = false; this.pad.visible=false; }
  _plan() {
    const g = this.g, f = g.fs, T = g.traffic, ll = g.frame.toLL(f.x, f.z), reg = regionAt(ll.lat, ll.lon), B = g.buildings, ground = (x, z) => g.terrain.surfaceAt(x, z), hour = g.clock.civilHour, dens = g.populationDensity?.(ll.lat, ll.lon) || 800;
    const recs=[...g.city.recs.values()].filter(a=>a.b&&Math.hypot(a.b.cx-f.x,a.b.cz-f.z)<this.R+a.b.r+20);
    const clear = (x,z,q) => {
      if (q.bay) return Number.isFinite(ground(x, z)) && B.containsAt(x, ground(x, z) + .8, z) < 0 && g.tunnels?.cutAt(x, z) == null && !(g.streetKit?.rows ?? []).some((o) => o.kind === 'hydrant' && Math.hypot(o.x - x, o.z - z) < 4.5);
      const y=ground(x,z),points=parkingPoints(q,6,2.7);
      if(!Number.isFinite(y))return false;
      for(const [a,b] of points){
        const yy=ground(a,b);
        if(!Number.isFinite(yy)||Math.abs(yy-y)>1.15||B.containsAt(a,yy+.8,b)>=0||
           g.tunnels?.cutAt(a,b)!=null||g.env.waterColumn?.(a,b)||!sceneryRoadClear(recs,a,b,.18))return false;
      }
      // Do not plant a fictional bay over a mapped tree, bench or lamp.
      const occupied=(o,r)=>{
        const dx=o.x-x,dz=o.z-z;return Math.abs(dx*q.hx+dz*q.hz)<3+r&&Math.abs(-dx*q.hz+dz*q.hx)<1.25+r;
      };
      if((g.breakables?.plants??[]).some(o=>!o.dead&&occupied(o,.65))||(g.streetKit?.rows??[]).some(o=>occupied(o,.65)))return false;
      return true;
    };
    const aisles = []; for (const r of g.city.recs.values()) { const a = r.tile.arrays; if (!a.r_rail || !r.b || Math.hypot(r.b.cx - f.x, r.b.cz - f.z) > this.R + r.b.r) continue; for (let p = 0; p < a.r_class.length; p++) if (a.r_rail[p] & 128 && !a.r_flag[p]) { const l = []; for (let v = a.r_vstart[p]; v < a.r_vstart[p + 1]; v++) l.push({ x: a.r_v[2 * v], z: a.r_v[2 * v + 1] }); if (l.some((q) => Math.hypot(q.x - f.x, q.z - f.z) < this.R + 60)) aisles.push(l); } }
    const lot = lotSpaces(aisles, f.x, f.z, this.R, lotShare(hour), clear, Math.round(this.cap * 0.55)), kerb = kerbSpaces(T, f.x, f.z, this.R, kerbShare(dens, reg.id, hour), reg.side ?? 1, this.cap - lot.spaces.length,(x,z,q)=>clear(x,z,q)&&!lot.bays.some(b=>parkingOverlap(b,q)));
    // Lay out pavement before paint. No painted lines floating on grass or
    // beyond the footprint of the simulated parking bay.
    const pads=[...lot.bays,...kerb.filter((q)=>!q.bay)], pavement=[];
    for(const q of pads){
      const P=(a,b)=>[q.x+q.hx*a-q.hz*b,q.z+q.hz*a+q.hx*b];
      surfaceTriangles([P(-3,-1.35),P(3,-1.35),P(3,1.35),P(-3,1.35)],NEAR_SURFACE_STEP,(...pts)=>{
        for(const [x,z] of pts)pavement.push(x,ground(x,z)+roadLift(6),z);
      });
    }
    const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.Float32BufferAttribute(pavement,3));pg.computeVertexNormals();this.pad.geometry.dispose();this.pad.geometry=pg;this.pad.visible=pads.length>0;
    this.pads=pads;this.bayMap=T.bay;
    this.list = [...lot.spaces, ...kerb]; for (const q of this.list) { const m = pickCar(q.seed % 99991, 5, reg.style, reg.id); q.id = LITE.includes(m.model.id) ? m.model.id : 'sedan'; q.paint = m.paint; q.y = ground(q.x, q.z) + roadLift(6); const h = ground(q.x + q.hx * 1.4, q.z + q.hz * 1.4) - ground(q.x - q.hx * 1.4, q.z - q.hz * 1.4); q.pitch = Math.atan(h / 2.8); }
    const pos = []; for (const [a, b, c, d] of lot.lines) { const L = Math.hypot(c - a, d - b), nx = (-(d - b) / L) * 0.055, nz = ((c - a) / L) * 0.055; surfaceTriangles([[a + nx, b + nz], [c + nx, d + nz], [c - nx, d - nz], [a - nx, b - nz]], NEAR_SURFACE_STEP, (...pts) => { for (const [x, z] of pts) pos.push(x, ground(x, z) + roadLift(6) + 0.03, z); }); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.computeVertexNormals(); this.paint.geometry.dispose(); this.paint.geometry = G; this.bays = lot.bays.length; this.activeSlots=new Map(this.list.map(q=>[q.seed,q])); this.at = { x: f.x, z: f.z, T, hour, n: aisles.length, r: g.city.renderVersion, surface:g.terrain.surfaceVersion, plants:g.breakables?.plants, props:g.streetKit?.rows };
  }
  _draw() { const C = this.cars; C.begin(); for (const q of this.list) if (!this.gone.has(q.seed) && !this.real.has(q.seed)) C.put(q.id, q.x, q.y, q.z, Math.atan2(q.hx, -q.hz), q.paint, q.pitch); C.end(); }
  /** Real cars for the spaces beside the hero, light ones again once he leaves them alone. */
  _swap() {
    const g = this.g, f = g.fs, T = g.traffic, on = new Set(T.cars); let n = 0, changed = false;
    for (const [k, a] of this.real) { const moved = a.detached || a.dead || a.driven || Math.hypot(a.x - a.home.x, a.z - a.home.z) > 1; if (moved) { this.gone.add(k); this.real.delete(k); } else if (!on.has(a) || !this.activeSlots?.has(k) || Math.hypot(a.x - f.x, a.z - f.z) > 38) { const i = T.cars.indexOf(a); if (i >= 0) T.cars.splice(i, 1); if (a.body) { g.physics.remove(a.body); a.body = null; } this.real.delete(k); changed = true; } else {
      // An updated elevation tile can change the parked body's height.
      // Keep the untouched pinned car and its collision body aligned.
      const q=this.activeSlots.get(k);a.y=q.y+.75;a.visualPitch=q.pitch;
      if(a.body?.pinned){a.body.y=a.y;a.body.pitch=q.pitch;}
      n++;
    } }
    if (f.y - g.terrain.surfaceAt(f.x, f.z) < 30) for (const q of this.list) { if (n >= (this.low ? 6 : 12)) break; if (this.real.has(q.seed) || this.gone.has(q.seed) || Math.hypot(q.x - f.x, q.z - f.z) > 24) continue;
      const a = { id: -(q.seed % 1e9) - 10, x: q.x, y: q.y + 0.75, z: q.z, hx: q.hx, hz: q.hz, kind: 'car', speed: 0, occupants: 0, deadT: 0, yard: true, parked: true, visualPitch:q.pitch, base: 0, target: 0, stopT: 1e9, v: 0, detached: false, home: { x: q.x, z: q.z }, car: { model: CAR_MODELS.find((m) => m.id === q.id), paint: q.paint } }; T.cars.push(a); this.real.set(q.seed, a); n++; changed = true; }
    if (this.gone.size > 400) this.gone.delete(this.gone.values().next().value); return changed;
  }
  update(dt) {
    const g = this.g, f = g.fs, above = g.camera.position.y - g.terrain.surfaceAt(f.x, f.z), show = !g.space?.active && !g.underwater?.active && !g.interior?.active && above < 420 && !g.tunnels?.under && !!g.traffic; this.cars.root.visible = show; this.paint.visible = show && this.bays > 0; this.pad.visible=show&&!!this.pads?.length; if (!show) return;
    if ((this.t -= dt) > 0) return; this.t = 0.3; const a = this.at, V = g.city.renderVersion; if (Math.hypot(f.vx, f.vz) > 260) return; let draw = false;
    if (!a || a.T !== g.traffic || this.bayMap !== g.traffic.bay || Math.hypot(f.x - a.x, f.z - a.z) > 70 || Math.abs(a.hour - g.clock.civilHour) > 1.2 || ((a.r!==V||a.surface!==g.terrain.surfaceVersion||a.plants!==g.breakables?.plants||a.props!==g.streetKit?.rows) && performance.now()-(this.when??0)>3000)) { this._plan(); this.when = performance.now(); draw = true; } if (this._swap()) draw = true; if (draw || this.shown !== this.gone.size) { this.shown = this.gone.size; this._draw(); }
  }
}
