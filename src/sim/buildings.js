import { exactAt, rayExact } from './exact.js';
import {mappedRoofPlan,roofHeightAt,rayRoof} from '../data/building-roofs.js';
import {archRecords} from '../data/building-architecture.js';
import {holeRecords,ringContains} from '../data/building-rings.js';
// Pure spatial index over the baked building footprints (no THREE). Used by flight collision,
// powers (raycast), incidents (queries) and damage (kill/revive). Coordinates are game-local meters.

const CELL = 256;


/** Maps often draw a tower and the block it grows out of as two full outlines, or one building twice. Who stands inside whom among n slots from `from`
 *  on, so that walls shared by two of them are drawn once: see hiddenTo(). Works on the live index and on a worker's copy. */
export function nestOf(I, from, n, out = new Map()) {
  const X = I.xz, B = I.bb, near = 0.3, C = 48, grid = new Map(), end = from + n, pip = (j, x, z) => { const o = I.vo[j], m = I.vn[j]; let c = false; for (let a = 0, b = m - 1; a < m; b = a++) { const ax = X[2 * (o + a)], az = X[2 * (o + a) + 1], bx = X[2 * (o + b)], bz = X[2 * (o + b) + 1]; if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c; } return c; };
  const edge = (j, x, z) => { const o = I.vo[j], m = I.vn[j]; for (let a = 0, b = m - 1; a < m; b = a++) { const ax = X[2 * (o + b)], az = X[2 * (o + b) + 1], dx = X[2 * (o + a)] - ax, dz = X[2 * (o + a) + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if ((ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2 < near * near) return true; } return false; };
  const within = (i, j) => { const o = I.vo[i], m = I.vn[i]; for (let k = 0; k < m; k++) { const x = X[2 * (o + k)], z = X[2 * (o + k) + 1]; if (!pip(j, x, z) && !edge(j, x, z)) return false; } return true; };
  // only what is big enough to hold something goes on the grid, under every cell it covers
  for (let j = from; j < end; j++) { const c = 4 * j; if (I.vn[j] < 3 || I.valid && !I.valid[j] || I.courtyards?.has(j) || (B[c + 2] - B[c]) * (B[c + 3] - B[c + 1]) < 60) continue; for (let u = Math.floor(B[c] / C); u <= Math.floor(B[c + 2] / C); u++) for (let v = Math.floor(B[c + 1] / C); v <= Math.floor(B[c + 3] / C); v++) { const k = u * 65537 + v, l = grid.get(k); if (l) l.push(j); else grid.set(k, [j]); } }
  for (let i = from; i < end; i++) {
    const b = 4 * i, x0 = B[b], z0 = B[b + 1], x1 = B[b + 2], z1 = B[b + 3]; if (I.vn[i] < 3) continue; const l = grid.get(Math.floor((x0 + x1) / 2 / C) * 65537 + Math.floor((z0 + z1) / 2 / C)); if (!l) continue;
    for (const j of l) { const c = 4 * j; if (x0 < B[c] - near || z0 < B[c + 1] - near || x1 > B[c + 2] + near || z1 > B[c + 3] + near || j === i) continue;
      const hi = I.top[i] - I.base[i], hj = I.top[j] - I.base[j]; if ((B[c + 2] - B[c]) * (B[c + 3] - B[c + 1]) < (x1 - x0) * (z1 - z0) * 1.02 && (hi > hj || hi === hj && i < j) && within(j, i)) continue; /* the same outline twice: the lower one is the one inside */
      if (within(i, j)) { const r = out.get(i); if (r) r.push(j); else out.set(i, [j]); } }
  }
  return out;
}
/** How high building i is buried in standing ones around it: nothing below this height can be seen. Infinity when all of it is.  */
export function hiddenTo(I, i) {
  const around = I.nested?.get(i); if (!around || I.exact?.has(i)) return -Infinity; let to = -Infinity;
  const foot = (k) => (I.minh[k] > 0 ? I.bot[k] : I.base[k]);
  for (const j of around) { if (!I.alive[j] || I.exact?.has(j) || foot(j) > foot(i) + 0.5) continue; const h = I.top[j] - foot(j), plan = I.roofPlans?.get(j); to = Math.max(to, plan ? plan.eave : h < 14 ? foot(j) + h * 0.5 : I.top[j]); }
  return to < foot(i) + 0.5 ? -Infinity : to + 0.05 >= I.top[i] ? Infinity : to;
}
export class BuildingIndex {
  /**
   * A dynamic index: map tiles stream in and out, so buildings arrive in blocks (addBlock) and leave in blocks (removeBlock).
   * Ids are slots and stay stable while their block is loaded; freed slots are reused by later blocks.
   * @param pack optional pack (or tile) to load immediately as block 0, for tests and the offline city.
   * @param groundAt (x,z)=>ground height in meters (>=0)
   */
  constructor(pack = null, groundAt = () => 0) {
    this.cap = 0; this.vcap = 0;
    this.count = 0;  // high-water mark of used slots; check valid[i] when iterating
    this.vUsed = 0;
    this._grow(1024, 8192);
    this.grid = new Map(); // cell key -> array of slots
    this.free = [];this.freeVertices=[]; // independent reusable slot and vertex ranges
    this._stamp = 0;
    this.blocks = new Set();this.courtyards=new Map();this.architecture=new Map();this.fronts=new Map();this.roofPlans=new Map();this.exact=new Map();this.kin=new Map();this.nested=new Map();
    if (pack) this.addBlock(pack.arrays, groundAt);
  }

  _grow(cap, vcap) {
    const g = (A, old, n) => { const a = new A(n); if (old) a.set(old.subarray(0, Math.min(old.length, n))); return a; };
    if (cap > this.cap) {
      this.vo = g(Uint32Array, this.vo, cap); this.vn = g(Uint16Array, this.vn, cap);
      this.base = g(Float32Array, this.base, cap); this.top = g(Float32Array, this.top, cap); this.bot = g(Float32Array, this.bot, cap);
      this.bb = g(Float32Array, this.bb, cap * 4); this.col = g(Uint32Array, this.col, cap);
      this.hgt = g(Float32Array, this.hgt, cap); this.minh = g(Float32Array, this.minh, cap);
      this.alive = g(Uint8Array, this.alive, cap); this.valid = g(Uint8Array, this.valid, cap); this.stamp = g(Uint32Array, this.stamp, cap);
      this.cap = cap;
    }
    if (vcap > this.vcap) { this.xz = g(Float32Array, this.xz, vcap * 2); this.vcap = vcap; }
  }

  _alloc(n,vn){
    const take=(free,length,high)=>{
      if(!length)return [high,high];
      for(let k=0;k<free.length;k++){const f=free[k];if(f.n<length)continue;const start=f.start;f.start+=length;f.n-=length;if(!f.n)free.splice(k,1);return [start,high];}
      return [high,high+length];
    };
    const [start,count]=take(this.free,n,this.count),[vstart,vUsed]=take(this.freeVertices,vn,this.vUsed);
    this.count=count;this.vUsed=vUsed;
    // Growing vertices must not double all building arrays, and vice versa.
    if(count>this.cap||vUsed>this.vcap)this._grow(count>this.cap?Math.max(this.cap*2,count+1024):this.cap,vUsed>this.vcap?Math.max(this.vcap*2,vUsed+8192):this.vcap);
    return {start,n,vstart,vn};
  }
  _release(free,start,n,high){
    if(!n)return high;
    free.push({start,n});free.sort((a,b)=>a.start-b.start);
    for(let k=1;k<free.length;){const a=free[k-1],b=free[k];if(a.start+a.n===b.start){a.n+=b.n;free.splice(k,1);}else k++;}
    while(free.length&&free.at(-1).start+free.at(-1).n===high)high=free.pop().start;
    return high;
  }

  _key(cx, cz) { return ((cz & 0x7fff) << 15) | (cx & 0x7fff); } // stays a small integer: larger ones make every lookup several times slower

  /**
   * Add the buildings of one tile/pack. Arrays use the baked layout (b_anchor dm, b_v deltas dm, b_n, b_h dm, b_minh dm, b_col).
   * Returns a block handle {start, n, ...} whose ids are start..start+n-1 in source order.
   */
  addBlock(a, groundAt = () => 0) { const it = this.blockSteps(a, groundAt); for (;;) { const r = it.next(); if (r.done) return r.value; } }
  /** The same a few milliseconds at a time, while the game runs. Null when the world was swapped meanwhile. */
  async addBlockSoon(a, groundAt, until) {
    const it = this.blockSteps(a, groundAt), epoch = this.epoch; let end = until();
    for (;;) { const r = it.next(); if (r.done) return r.value; if (performance.now() > end) { await new Promise((f) => setTimeout(f, 0)); if (this.epoch !== epoch) return null; end = until(); } }
  }
  *blockSteps(a, groundAt) {
    const N = a.b_n.length;
    let V = 0; for (let i = 0; i < N; i++) V += a.b_n[i];
    const blk = this._alloc(N, V),holes=holeRecords(a),arch=archRecords(a);
    const kin=a.b_kin;if(kin?.length)for(let q=0;q<kin.length;q+=3)this.kin.set(blk.start+kin[q],[kin[q+1]/10,kin[q+2]/10]); // pieces of one building, cut where a road goes through, are painted as one
    let k = 0;
    for (let j = 0; j < N; j++) {
      if (j % 16 === 15) yield;
      const i = blk.start + j, n = a.b_n[j], vo = blk.vstart + k;
      this.vo[i] = vo; this.vn[i] = n;
      if(arch.has(j))this.architecture.set(i,arch.get(j));else this.architecture.delete(i);
      const rs=holes.get(j);if(rs?.length)this.courtyards.set(i,rs.map(r=>Float32Array.from(r,x=>x/10)));else this.courtyards.delete(i);
      let px = a.b_anchor[2 * j] / 10, pz = a.b_anchor[2 * j + 1] / 10;
      let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
      for (let q = 0; q < n; q++) {
        px += a.b_v[2 * (k + q)] / 10; pz += a.b_v[2 * (k + q) + 1] / 10;
        this.xz[2 * (vo + q)] = px; this.xz[2 * (vo + q) + 1] = pz;
        if (px < bx0) bx0 = px; if (px > bx1) bx1 = px; if (pz < bz0) bz0 = pz; if (pz > bz1) bz1 = pz;
      }
      k += n;
      this.bb[4 * i] = bx0; this.bb[4 * i + 1] = bz0; this.bb[4 * i + 2] = bx1; this.bb[4 * i + 3] = bz1;
      this.hgt[i] = a.b_h[j] / 10; this.minh[i] = a.b_minh[j] / 10;
      this._seat(i, groundAt);
      this.col[i] = a.b_col ? a.b_col[j] : 0;
      this.alive[i] = 1; this.valid[i] = 1; this.stamp[i] = 0;
      for (let cz = Math.floor(bz0 / CELL); cz <= Math.floor(bz1 / CELL); cz++) for (let cx = Math.floor(bx0 / CELL); cx <= Math.floor(bx1 / CELL); cx++) {
        const key = this._key(cx, cz); const l = this.grid.get(key); if (l) l.push(i); else this.grid.set(key, [i]);
      }
    }
    this.blocks.add(blk); blk.nest=false;
    return blk;
  }

  /** Put building i on the ground: floors start at the ground under its centre, walls reach down to the lowest ground under its footprint
   *  (a foundation), so on a slope nothing floats. Parts that start higher up (upper tiers) keep their height above the base. */
  _seat(i, groundAt) {
    const b = 4 * i, o = this.vo[i], n = this.vn[i], step = Math.max(1, Math.floor(n / 8));
    let base = groundAt((this.bb[b] + this.bb[b + 2]) / 2, (this.bb[b + 1] + this.bb[b + 3]) / 2);
    let low = base;
    for (let k = 0; k < n; k += step) low = Math.min(low, groundAt(this.xz[2 * (o + k)], this.xz[2 * (o + k) + 1]));
    if (!(this.minh[i] > 0)) base = low + (base - low) * (base - low < 5 ? 0.2 : 0.5); // the ground floor opens on the street, and height maps bulge under buildings
    this.base[i] = base; this.top[i] = base + this.hgt[i];
    this.bot[i] = this.minh[i] > 0 ? base + this.minh[i] : low - 2;
    this._planRoof(i);
  }
  /** Work out who stands inside whom in the block of building i, once. */
  nest(i) { for (const k of this.blocks) if (!k.nest && i >= k.start && i < k.start + k.n) { k.nest = true; nestOf(this, k.start, k.n, this.nested); return; } }
  _planRoof(i){
    const a=this.exact.has(i)?null:this.architecture.get(i),o=this.vo[i],n=this.vn[i];
    const plan=a&&!this.courtyards.has(i)?mappedRoofPlan(this.xz.subarray(2*o,2*(o+n)),a,this.top[i],this.base[i],this.minh[i]):null;
    if(plan)this.roofPlans.set(i,plan);else this.roofPlans.delete(i);
  }
  setArchitecture(i,a){if(this.valid[i]){this.architecture.set(i,a);this._planRoof(i);}}
  roofAt(i,x,z){const e=this.exact.get(i);if(e){const y=exactAt(e,x,z);return y<0?-Infinity:this.base[i]+y;}return roofHeightAt(this.roofPlans.get(i),x,z)??this.top[i];}
  /** Give building i its surveyed shape (sim/exact.js): what is drawn, stood on and hit from now on. */
  setExact(i, parts) {
    if (this.kin.has(i)) return; // a road goes through this one: the survey's closed walls would block it again
    let h = 0; const b = 4 * i, ys = []; for (const p of parts) { h = Math.max(h, p.h); for (const y of p.g.y) if (y >= 0) ys.push(y); } ys.sort((q, w) => q - w); this.exact.set(i, { parts, eave: ys[Math.floor(ys.length * 0.35)] ?? h }); this.roofPlans.delete(i); this.hgt[i] = h; this.minh[i] = 0; this.top[i] = this.base[i] + h; this.bot[i] = Math.min(this.bot[i], this.base[i]);
    const B = [this.bb[b], this.bb[b + 1], this.bb[b + 2], this.bb[b + 3]]; for (const p of parts) { B[0] = Math.min(B[0], p.x + p.g.x0); B[1] = Math.min(B[1], p.z + p.g.z0); B[2] = Math.max(B[2], p.x + p.g.x0 + p.g.w * p.g.s); B[3] = Math.max(B[3], p.z + p.g.z0 + p.g.d * p.g.s); } this.bb.set(B, b);
    for (let cz = Math.floor(B[1] / CELL); cz <= Math.floor(B[3] / CELL); cz++) for (let cx = Math.floor(B[0] / CELL); cx <= Math.floor(B[2] / CELL); cx++) { const k = this._key(cx, cz), l = this.grid.get(k); if (!l) this.grid.set(k, [i]); else if (!l.includes(i)) l.push(i); }
  }
  /** Ids of every footprint over a point, standing or not. */
  footprintsAt(x, z) { const out = []; for (const i of this._cellList(x, z) ?? []) { const b = 4 * i; if (this.valid[i] && x >= this.bb[b] && x <= this.bb[b + 2] && z >= this.bb[b + 1] && z <= this.bb[b + 3] && this._pip(i, x, z, true)) out.push(i); } return out; }
  areaOf(i) { const o = this.vo[i], n = this.vn[i], X = this.xz; let a = 0; for (let j = 0, k = n - 1; j < n; k = j++) a += X[2 * (o + k)] * X[2 * (o + j) + 1] - X[2 * (o + j)] * X[2 * (o + k) + 1]; for (const r of this.courtyards.get(i) ?? []) { let h = 0; for (let j = 0, k = r.length - 2; j < r.length; k = j, j += 2) h += r[k] * r[j + 1] - r[j] * r[k + 1]; a = Math.sign(a) * (Math.abs(a) - Math.abs(h)); } return Math.abs(a) / 2; }
  /** Ground changed under a block (finer elevation arrived): seat its buildings again. */
  reseatBlock(blk, groundAt) { for (let i = blk.start; i < blk.start + blk.n; i++) if (this.valid[i]) this._seat(i, groundAt); }

  /** Drop a block added earlier. Its ids become invalid and may be reused. */
  removeBlock(blk) {
    if (!this.blocks.delete(blk)) return;
    const touched = new Set();
    for (let i = blk.start; i < blk.start + blk.n; i++) {
      this.valid[i] = 0; this.alive[i] = 0; this.courtyards.delete(i);this.architecture.delete(i);this.fronts.delete(i);this.roofPlans.delete(i);this.exact.delete(i);this.kin.delete(i);this.nested.delete(i);
      const b = 4 * i;
      for (let cz = Math.floor(this.bb[b + 1] / CELL); cz <= Math.floor(this.bb[b + 3] / CELL); cz++) for (let cx = Math.floor(this.bb[b] / CELL); cx <= Math.floor(this.bb[b + 2] / CELL); cx++) touched.add(this._key(cx, cz));
    }
    for (const key of touched) { const l = this.grid.get(key); if (!l) continue; const f = l.filter((i) => i < blk.start || i >= blk.start + blk.n); if (f.length) this.grid.set(key, f); else this.grid.delete(key); }
    this.count=this._release(this.free,blk.start,blk.n,this.count);this.vUsed=this._release(this.freeVertices,blk.vstart,blk.vn,this.vUsed);
  }

  /** Remove everything (frame change). */
  clear() { this.epoch = (this.epoch ?? 0) + 1; this.grid.clear(); this.free = [];this.freeVertices=[]; this.blocks.clear(); this.courtyards.clear(); this.architecture.clear(); this.fronts.clear(); this.roofPlans.clear(); this.exact.clear(); this.kin.clear(); this.nested.clear(); this.count = 0; this.vUsed = 0; this.valid.fill(0); this.alive.fill(0); }

  kill(i) { this.alive[i] = 0; }
  revive(i) { this.alive[i] = 1; }

  _pip(i, x, z, map = false) {
    if (!map) { const e = this.exact.get(i); if (e) return exactAt(e, x, z) >= 0; }
    const o = this.vo[i], n = this.vn[i], xz = this.xz;
    let inside = false;
    for (let a = 0, b = n - 1; a < n; b = a++) {
      const ax = xz[2 * (o + a)], az = xz[2 * (o + a) + 1], bx = xz[2 * (o + b)], bz = xz[2 * (o + b) + 1];
      if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
    }
    return inside && !(this.courtyards.get(i)?.some(r=>ringContains(r,x,z)));
  }

  _cellList(x, z) { return this.grid.get(this._key(Math.floor(x / CELL), Math.floor(z / CELL))); }

  /** Highest alive roof over (x,z), or -Infinity. */
  topAt(x, z) {
    const l = this._cellList(x, z);
    if (!l) return -Infinity;
    let best = -Infinity;
    for (const i of l) {
      if (!this.alive[i] || this.top[i] <= best) continue;
      const b = 4 * i;
      if (x < this.bb[b] || x > this.bb[b + 2] || z < this.bb[b + 1] || z > this.bb[b + 3]) continue;
      if (this._pip(i, x, z)) best = Math.max(best,this.roofAt(i,x,z));
    }
    return best;
  }

  /** Index of an alive building whose volume contains the point, or -1. */
  /** any: also find a building that has been destroyed. */
  containsAt(x, y, z, any = false) {
    const l = this._cellList(x, z);
    if (!l) return -1;
    for (const i of l) {
      if (!this.alive[i] && !any || y > this.top[i] || y < this.bot[i]) continue;
      const b = 4 * i;
      if (x < this.bb[b] || x > this.bb[b + 2] || z < this.bb[b + 1] || z > this.bb[b + 3]) continue;
      if (y<=this.roofAt(i,x,z)&&this._pip(i, x, z)) return i;
    }
    return -1;
  }

  /** Call cb(i) for every alive building whose bbox overlaps the circle. */
  queryRadius(x, z, r, cb) {
    this._stamp++;
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
    const z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
    for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
      const l = this.grid.get(this._key(cx, cz)); if (!l) continue;
      for (const i of l) {
        if (this.stamp[i] === this._stamp || !this.alive[i]) continue;
        this.stamp[i] = this._stamp;
        const b = 4 * i;
        const dx = Math.max(this.bb[b] - x, 0, x - this.bb[b + 2]), dz = Math.max(this.bb[b + 1] - z, 0, z - this.bb[b + 3]);
        if (dx * dx + dz * dz <= r * r) cb(i);
      }
    }
  }

  _hitBuilding(i, ax, ay, az, dx, dy, dz, tMax) {
    const o = this.vo[i], n = this.vn[i], xz = this.xz;
    const top = this.top[i], bot = this.bot[i];
    const ex=this.exact.get(i);if(ex)return rayExact(ex,ax,ay-this.base[i],az,dx,dy,dz,tMax);
    let bt = tMax, hx = 0, hy = 0, hz = 0, found = false;
    // Test every exterior and courtyard boundary against the same volume.
    const holes=this.courtyards.get(i);
    for(let ri=-1;ri<(holes?.length??0);ri++){
      const ring=ri<0?xz:holes[ri],start=ri<0?2*o:0,end=ri<0?2*(o+n):ring.length;
      for(let a=start,b=end-2;a<end;b=a,a+=2){
        const px=ring[b],pz=ring[b+1],qx=ring[a],qz=ring[a+1];
        const ex=qx-px,ez=qz-pz,den=dx*ez-dz*ex;
        if(Math.abs(den)<1e-12)continue;
        const t=((px-ax)*ez-(pz-az)*ex)/den,s=((px-ax)*dz-(pz-az)*dx)/den;
        if(t<0||t>=bt||s<0||s>1)continue;
        const y=ay+dy*t;if(y<bot||y>this.roofAt(i,ax+dx*t,az+dz*t))continue;
        let nx=ez,nz=-ex;const len=Math.hypot(nx,nz)||1;nx/=len;nz/=len;
        if(nx*dx+nz*dz>0){nx=-nx;nz=-nz;}
        bt=t;hx=nx;hy=0;hz=nz;found=true;
      }
    }
    // roof (from above only)
    const plan=this.roofPlans.get(i);if(plan){const h=rayRoof(plan,ax,ay,az,dx,dy,dz,bt);if(h){bt=h.t;hx=h.nx;hy=h.ny;hz=h.nz;found=true;}}
    else if (dy < 0 && ay >= top) {
      const t = (top - ay) / dy;
      if (t >= 0 && t < bt && this._pip(i, ax + dx * t, az + dz * t)) { bt = t; hx = 0; hy = 1; hz = 0; found = true; }
    }
    return found ? { t: bt, nx: hx, ny: hy, nz: hz } : null;
  }

  /** First alive building hit by the segment a→b: {i,t,x,y,z,nx,ny,nz} or null. t in [0,1]. */
  /** True if (x,y,z) is inside building i's volume. */
  inside(i, x, y, z) {
    if (!this.valid[i] || y > this.top[i] || y < this.bot[i]) return false;
    const b = 4 * i; if (x < this.bb[b] || x > this.bb[b + 2] || z < this.bb[b + 1] || z > this.bb[b + 3]) return false;
    return y<=this.roofAt(i,x,z)&&this._pip(i, x, z);
  }

  raycast(ax, ay, az, bx, by, bz, exclude = -1) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    if (!this.grid.size) return null;
    let cx = Math.floor(ax / CELL), cz = Math.floor(az / CELL);
    const stepX = dx > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
    let tMaxX = dx === 0 ? Infinity : (dx > 0 ? (cx + 1) * CELL - ax : ax - cx * CELL) / Math.abs(dx);
    let tMaxZ = dz === 0 ? Infinity : (dz > 0 ? (cz + 1) * CELL - az : az - cz * CELL) / Math.abs(dz);
    const tDX = dx === 0 ? Infinity : CELL / Math.abs(dx), tDZ = dz === 0 ? Infinity : CELL / Math.abs(dz);
    const maxCells = Math.ceil((Math.abs(dx) + Math.abs(dz)) / CELL) + 2;
    this._stamp++;
    let best = null, bestT = 2;
    for (let guard = 0; guard <= maxCells; guard++) {
      const l = this.grid.get(this._key(cx, cz));
      if (l) for (const i of l) {
        if (this.stamp[i] === this._stamp || !this.alive[i] || i === exclude) continue;
        this.stamp[i] = this._stamp;
        const h = this._hitBuilding(i, ax, ay, az, dx, dy, dz, Math.min(bestT, 1 + 1e-9));
        if (h && h.t < bestT) { bestT = h.t; best = { i, ...h }; }
      }
      const tNext = Math.min(tMaxX, tMaxZ);
      if (bestT <= tNext || tNext > 1) break;
      if (tMaxX < tMaxZ) { cx += stepX; tMaxX += tDX; } else { cz += stepZ; tMaxZ += tDZ; }
    }
    if (!best || best.t > 1) return null;
    best.x = ax + dx * best.t; best.y = ay + dy * best.t; best.z = az + dz * best.t;
    return best;
  }
}
