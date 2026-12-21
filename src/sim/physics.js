// Light rigid-body world: spheres vs terrain, swept against real buildings, with sleeping and a hard body cap. Pure (no THREE).
const MAX_BODIES = 400;
import { environmentalVelocity } from './environment-forces.js';

let nextId = 1;

export class Physics {
  /** env: { groundAt(x,z), buildings: BuildingIndex|null, buildingsActive: boolean } (read live, so frame changes just work) */
  constructor(env, onImpact = () => {}) { this.env = env; this.onImpact = onImpact; this.bodies = []; this.events = []; }

  add(d) {
    if (this.bodies.length >= MAX_BODIES) { // evict: oldest sleeping body first, else the oldest of all
      let k = this.bodies.findIndex((b) => b.asleep && !b.pinned); if (k < 0) k = this.bodies.findIndex((b) => !b.pinned);
      if (k < 0) return null;
      this.bodies.splice(k, 1);
    }
    const p = d.pos || [0, 0, 0], v = d.vel || [0, 0, 0];
    const b = { id: nextId++, x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], r: d.radius ?? 1, m: d.mass ?? 1, floorR:d.groundRadius??d.radius??1, kind: d.kind || 'debris', asleep: false, sleepT: 0, age: 0, pinned: false, hp: d.hp ?? 100, data: d.data || null, bounce: d.bounce ?? 0.35 };
    this.bodies.push(b);
    return b;
  }
  remove(b) { const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1); }
  impulse(b, [ix, iy, iz]) { b.vx += ix / b.m; b.vy += iy / b.m; b.vz += iz / b.m; b.asleep = false; b.sleepT = 0; }

  step(dtRaw) {
    const dt = Math.min(Math.max(Number.isFinite(dtRaw) ? dtRaw : 0, 0), 0.1);
    if (!(dt > 0)) return;
    const env = this.env, bs = env.buildings && env.buildingsActive ? env.buildings : null;
    for (const b of this.bodies) {
      b.age += dt;
      if (b.pinned) continue;
      if(b.asleep){
        const wet=env.coastalAt?.(b.x,b.z);
        if(!wet||wet.level<=b.y-b.r||Math.hypot(wet.vx,wet.vz)<.06)continue;
        b.asleep=false;b.sleepT=0;
      }
      const speed = Math.hypot(b.vx, b.vy, b.vz), n = Math.min(40, Math.max(1, Math.ceil((speed * dt) / Math.max(1, b.r))));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        [b.vx,b.vy,b.vz]=environmentalVelocity([b.vx,b.vy,b.vz],b,env,h);
        const x0 = b.x, y0 = b.y, z0 = b.z, x1 = x0 + b.vx * h, y1 = y0 + b.vy * h, z1 = z0 + b.vz * h;
        let nx = x1, ny = y1, nz = z1;
        if (bs) {
          const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
          if (len > 1e-9) {
            const ux = (x1 - x0) / len, uy = (y1 - y0) / len, uz = (z1 - z0) / len;
            const hit = bs.raycast(x0, y0, z0, x1 + ux * b.r, y1 + uy * b.r, z1 + uz * b.r);
            if (hit) {
              nx = hit.x + hit.nx * b.r; ny = hit.y + hit.ny * b.r; nz = hit.z + hit.nz * b.r;
              const vn = b.vx * hit.nx + b.vy * hit.ny + b.vz * hit.nz;
              if (vn < 0) {
                this.events.push({ kind: 'building', id: hit.i, body: b, speed: -vn, energy: 0.5 * b.m * vn * vn, point: [hit.x, hit.y, hit.z], normal: [hit.nx, hit.ny, hit.nz] });
                const e = 1 + b.bounce; b.vx -= vn * hit.nx * e; b.vy -= vn * hit.ny * e; b.vz -= vn * hit.nz * e;
                b.vx *= 0.9; b.vz *= 0.9;
              }
            }
          }
          if (bs.containsAt(nx, ny, nz) >= 0) { ny = bs.topAt(nx, nz) + b.r; if (b.vy < 0) b.vy = 0; } // tunnelled into a volume: sit on its roof
        }
        const g = env.groundAt(nx, nz);
        if (ny - b.floorR < g) {
          ny = g + b.floorR;
          if (b.vy < -2) { this.events.push({ kind: 'ground', body: b, speed: -b.vy, energy: 0.5 * b.m * b.vy * b.vy, point: [nx, g, nz], normal: [0, 1, 0] }); b.vy = -b.vy * b.bounce; } else b.vy = 0;
          const f = Math.exp(-3 * h); b.vx *= f; b.vz *= f;
        }
        b.x = nx; b.y = ny; b.z = nz;
      }
      if (Math.hypot(b.vx, b.vy, b.vz) < 0.35 && b.y - b.floorR <= env.groundAt(b.x, b.z) + 0.05) { b.sleepT += dt; if (b.sleepT > 0.6) { b.asleep = true; b.vx = b.vy = b.vz = 0; } } else b.sleepT = 0;
    }
    this._bodyPairs();
    for (const e of this.events) this.onImpact(e);
    this.events.length = 0;
  }

  _bodyPairs() { // uniform grid, awake bodies only against everything nearby
    const bs = this.bodies; if (bs.length < 2) return;
    const C = 8, grid = new Map();
    for (const b of bs) { const k = Math.floor(b.x / C) * 100003 + Math.floor(b.z / C); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(b); }
    for (const b of bs) {
      if (b.asleep || b.pinned) continue;
      const cx = Math.floor(b.x / C), cz = Math.floor(b.z / C);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const a = grid.get((cx + dx) * 100003 + (cz + dz)); if (!a) continue;
        for (const o of a) {
          if (o === b || o.id < b.id && !o.asleep && !o.pinned) continue;
          const ddx = o.x - b.x, ddy = o.y - b.y, ddz = o.z - b.z, rr = b.r + o.r, d2 = ddx * ddx + ddy * ddy + ddz * ddz;
          if (d2 >= rr * rr || d2 < 1e-9) continue;
          const d = Math.sqrt(d2), nx = ddx / d, ny = ddy / d, nz = ddz / d, push = rr - d, ib=1/b.m, io=o.pinned?0:1/o.m, denom=ib+io;
          b.x -= nx * push * ib / denom; b.y -= ny * push * ib / denom; b.z -= nz * push * ib / denom;
          if (!o.pinned) { o.x += nx * push * io / denom; o.y += ny * push * io / denom; o.z += nz * push * io / denom; }
          const rv = (b.vx - o.vx) * nx + (b.vy - o.vy) * ny + (b.vz - o.vz) * nz;
          if (rv > 0) {
            const j = 1.3 * rv / denom;
            b.vx -= j*ib*nx; b.vy -= j*ib*ny; b.vz -= j*ib*nz;
            if(!o.pinned){o.vx += j*io*nx;o.vy += j*io*ny;o.vz += j*io*nz;o.asleep=false;o.sleepT=0;}
            if (rv > 4) this.events.push({ kind: 'body', body: b, other: o, speed: rv, energy: 0.5 * rv * rv / denom, point: [b.x + nx * b.r, b.y + ny * b.r, b.z + nz * b.r], normal: [-nx, -ny, -nz] });
          }
        }
      }
    }
  }
}
