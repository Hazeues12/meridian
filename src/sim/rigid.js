import { environmentalVelocity } from './environment-forces.js';
// Rigid-body physics for building pieces: oriented boxes with real mass (kg), momentum, spin and friction.
// Contacts at box corners against the terrain, standing buildings and other boxes, resolved with impulses
// (sequential, Coulomb friction, restitution), in fixed 1/120 s substeps. Pure (no THREE): tests run it directly.
//
// Real numbers: g = 9.81 m/s2, building structure about 250 kg per cubic metre of gross volume, concrete friction ~0.6.
export const G = 9.81;
export const DENSITY = 250;
const H = 1 / 90, MU = 0.6, E_GROUND = 0.12, E_BOX = 0.08, SLOP = 0.02, BETA = 0.5;

// --- small vector / quaternion helpers on plain arrays ---
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function qrot(q, v) { // rotate v by unit quaternion q = [x,y,z,w]
  const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}
const qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
export function qaxis(ax, ang) { const s = Math.sin(ang / 2), l = Math.hypot(...ax) || 1; return [(ax[0] / l) * s, (ax[1] / l) * s, (ax[2] / l) * s, Math.cos(ang / 2)]; }
const SCR = [0, 0, 0], MV = [0, 0, 0];
/** 3x3 matrix times vector, into a shared scratch array (copy before the next call). */
function mulM(M, x, y, z) { MV[0] = M[0] * x + M[1] * y + M[2] * z; MV[1] = M[3] * x + M[4] * y + M[5] * z; MV[2] = M[6] * x + M[7] * y + M[8] * z; return MV; }
export function qmul(a, b) { return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; }

let nextId = 1;
export class Box {
  /** d: { p:[x,y,z], q:[x,y,z,w], v, w, half:[hx,hy,hz], mass (kg) or density, data } */
  constructor(d) {
    this.id = nextId++;
    this.p = [...d.p]; this.q = d.q ? [...d.q] : [0, 0, 0, 1]; this.v = d.v ? [...d.v] : [0, 0, 0]; this.w = d.w ? [...d.w] : [0, 0, 0];
    this.half = [...d.half];
    const [a, b, c] = this.half;
    this.m = d.mass ?? 8 * a * b * c * (d.density ?? DENSITY);
    this.invM = d.static ? 0 : 1 / this.m;
    this.invIb = d.static ? [0, 0, 0] : [3 / (this.m * (b * b + c * c)), 3 / (this.m * (a * a + c * c)), 3 / (this.m * (a * a + b * b))]; // solid box about its centre
    this.r = Math.hypot(a, b, c); // bounding sphere
    this.asleep = false; this.sleepT = 0; this.kinematic = !!d.kinematic; this.data = d.data || null; this.age = 0; this.hitE = 0;
  }
  /** World inverse inertia R diag(invIb) R^T, cached once per substep (orientation is fixed within it). */
  updateIw() {
    const [x, y, z, w] = this.q, R = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
    const d = this.invIb, M = this._Iw || (this._Iw = new Float64Array(9));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M[3 * i + j] = R[3 * i] * d[0] * R[3 * j] + R[3 * i + 1] * d[1] * R[3 * j + 1] + R[3 * i + 2] * d[2] * R[3 * j + 2];
    this._R = R;
  }
  /** Inverse inertia (world) applied to a vector. */
  invI(v) { const M = this._Iw; if (!M) { const l = qrot(qinv(this.q), v); return qrot(this.q, [l[0] * this.invIb[0], l[1] * this.invIb[1], l[2] * this.invIb[2]]); } return [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]]; }
  /** Contact probes for box-on-box: corners pulled in slightly and the 12 edge midpoints, so equal boxes stacked face to face still touch. */
  probes() {
    const out = [], [a, b, c] = this.half.map((x) => x * 0.97);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) out.push([sx * a, sy * b, sz * c]);
    return out.map((l) => { const r = qrot(this.q, l); return [this.p[0] + r[0], this.p[1] + r[1], this.p[2] + r[2]]; });
  }
  corners() { const out = [], [a, b, c] = this.half; for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { const r = qrot(this.q, [sx * a, sy * b, sz * c]); out.push([this.p[0] + r[0], this.p[1] + r[1], this.p[2] + r[2]]); } return out; }
  velAt(pt) { const r = [pt[0] - this.p[0], pt[1] - this.p[1], pt[2] - this.p[2]], wr = cross(this.w, r); return [this.v[0] + wr[0], this.v[1] + wr[1], this.v[2] + wr[2]]; }
  wake() { this.asleep = false; this.sleepT = 0; }
  get dynamic() { return this.invM > 0 && !this.kinematic; }
  kinetic() { return 0.5 * this.m * dot(this.v, this.v); }
}

/** Point in box (world) -> null, or { n (box face normal pointing out at the point), depth }. */
export function pointInBox(B, pt, pad = 0) {
  const l = qrot(qinv(B.q), [pt[0] - B.p[0], pt[1] - B.p[1], pt[2] - B.p[2]]);
  let best = -1, depth = Infinity;
  for (let k = 0; k < 3; k++) { const d = B.half[k] + pad - Math.abs(l[k]); if (d <= 0) return null; if (d < depth) { depth = d; best = k; } }
  const ax = [0, 0, 0]; ax[best] = l[best] >= 0 ? 1 : -1;
  return { n: qrot(B.q, ax), depth };
}

/** Box-box contact at probe c of A inside B: the push axis is B's face axis along which the two boxes are most separated
 *  (centre offset over combined extent), so a block resting on another is pushed up, one beside it sideways. */
export function boxContact(B, A, c) {
  const l = qrot(qinv(B.q), [c[0] - B.p[0], c[1] - B.p[1], c[2] - B.p[2]]);
  for (let k = 0; k < 3; k++) if (Math.abs(l[k]) >= B.half[k]) return null;
  const lc = qrot(qinv(B.q), [A.p[0] - B.p[0], A.p[1] - B.p[1], A.p[2] - B.p[2]]);
  const ax = [qrot(A.q, [1, 0, 0]), qrot(A.q, [0, 1, 0]), qrot(A.q, [0, 0, 1])].map((v) => qrot(qinv(B.q), v));
  let best = 0, ratio = -1;
  for (let k = 0; k < 3; k++) {
    const pa = Math.abs(ax[0][k]) * A.half[0] + Math.abs(ax[1][k]) * A.half[1] + Math.abs(ax[2][k]) * A.half[2];
    const r = Math.abs(lc[k]) / (B.half[k] + pa); if (r > ratio) { ratio = r; best = k; }
  }
  const sgn = lc[best] >= 0 ? 1 : -1, depth = B.half[best] - sgn * l[best];
  if (depth <= 0) return null;
  const n = [0, 0, 0]; n[best] = sgn;
  return { n: qrot(B.q, n), depth: Math.min(depth, 2 * B.half[best]) };
}

/** For probes of A against box B: the push axis (see boxContact), computed once per pair. */
export function pairAxis(B, A) {
  B._R || B.updateIw(); A._R || A.updateIw();
  const R = B._R, Ra = A._R, dx = A.p[0] - B.p[0], dy = A.p[1] - B.p[1], dz = A.p[2] - B.p[2];
  let best = 0, ratio = -1, lcb = 0;
  for (let k = 0; k < 3; k++) {
    const lc = R[k] * dx + R[3 + k] * dy + R[6 + k] * dz; // B's axis k is column k of R
    let pa = 0; for (let j = 0; j < 3; j++) pa += Math.abs(R[k] * Ra[j] + R[3 + k] * Ra[3 + j] + R[6 + k] * Ra[6 + j]) * A.half[j];
    const r = Math.abs(lc) / (B.half[k] + pa); if (r > ratio) { ratio = r; best = k; lcb = lc; }
  }
  const sgn = lcb >= 0 ? 1 : -1;
  return { k: best, sgn, n: [R[best] * sgn, R[3 + best] * sgn, R[6 + best] * sgn] };
}
/** Depth of point c inside B along the pair axis (<= 0: not inside). */
export function probeDepth(B, ax, c) {
  const R = B._R, dx = c[0] - B.p[0], dy = c[1] - B.p[1], dz = c[2] - B.p[2];
  for (let k = 0; k < 3; k++) { const l = R[k] * dx + R[3 + k] * dy + R[6 + k] * dz; if (Math.abs(l) >= B.half[k]) return 0; if (k === ax.k) var lk = l; }
  return Math.min(B.half[ax.k] - ax.sgn * lk, 2 * B.half[ax.k]);
}

export class RigidWorld {
  /**
   * env: { groundAt(x,z), buildings (BuildingIndex|null), onBuilding(i, energyJ, point, dir), onGround(box, energyJ, point), onBody(box, point, vel) }
   */
  constructor(env) { this.env = env; this.boxes = []; this.acc = 0; this.stats = { contacts: 0 }; }
  add(d) { const b = d instanceof Box ? d : new Box(d); this.boxes.push(b); return b; }
  remove(b) { const i = this.boxes.indexOf(b); if (i >= 0) this.boxes.splice(i, 1); }
  awake() { let n = 0; for (const b of this.boxes) if (!b.asleep && b.dynamic) n++; return n; }

  /** budget: ms this may take. A collapse that needs more runs in slow motion for a moment instead of stopping the picture. */
  step(dt, budget = Infinity) {
    if (!this.boxes.length) return; const t0 = budget < Infinity ? performance.now() : 0;
    // busy scenes (a big collapse) trade a little precision for speed: 60 steps a second and 8 passes instead of 90 and 10
    const busy = this.awake() > 60, h = busy ? 1 / 60 : H; this.iters = busy ? 8 : 10;
    this.acc = Math.min(this.acc + Math.max(0, dt), 4 * h); // never more than 4 substeps a frame (slow motion rather than a stall)
    while (this.acc >= h) { this._sub(h); this.acc -= h; if (budget < Infinity && performance.now() - t0 > budget) { this.acc = Math.min(this.acc, h * .99); break; } }
  }

  _sub(h) {
    const B = this.boxes, env = this.env;
    for (const b of B) {
      b.age += h;
      if(b.dynamic&&!b.asleep){
        [b.v[0],b.v[1],b.v[2]]=environmentalVelocity(b.v,{x:b.p[0],y:b.p[1],z:b.p[2],r:b.r*.6,m:b.m,kind:'debris'},env,h);
      }
    }
    // broad phase: grid of awake boxes' neighbours
    const C = 24, grid = new Map(), key = (x, z) => Math.floor(x / C) * 73856093 ^ Math.floor(z / C) * 19349663;
    for (const b of B) { if ((b.dynamic && !b.asleep) || b.kinematic || !b._c) { b._c = b.corners(); b._pr = null; b.updateIw(); } } // only moving boxes need fresh corners each substep
    let maxR = 0; for (const b of B) { const k = key(b.p[0], b.p[2]); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(b); if (b.r > maxR) maxR = b.r; }
    const list = []; const add = (A, Bx, c, n, depth, e, onHit) => list.push({ A, Bx, c, n, depth, e, onHit });
    for (const b of B) {
      if (!b.dynamic || b.asleep) continue;
      const cs = b._c;
      for (const c of cs) {
        // terrain
        const g = env.groundAt(c[0], c[2]);
        if (c[1] < g) { add(b, null, c, [0, 1, 0], g - c[1], E_GROUND, (E) => env.onGround?.(b, E, c)); }
        // standing buildings: push out through the wall the box came in by, or onto the roof
        const bs = env.buildings;
        if (bs) {
          const i = bs.containsAt(c[0], c[1], c[2]);
          if (i >= 0) {
            let n = [0, 1, 0], depth = bs.top[i] - c[1];
            if (depth > 1.5) {
              const hit = bs.raycast(b.p[0], b.p[1], b.p[2], c[0], c[1], c[2]);
              if (hit && hit.i === i) { n = [hit.nx, hit.ny, hit.nz]; depth = Math.max(0, (hit.x - c[0]) * n[0] + (hit.y - c[1]) * n[1] + (hit.z - c[2]) * n[2]); }
              else { const bb = bs.bb, cx = (bb[4 * i] + bb[4 * i + 2]) / 2, cz = (bb[4 * i + 1] + bb[4 * i + 3]) / 2, l = Math.hypot(c[0] - cx, c[2] - cz) || 1; n = [(c[0] - cx) / l, 0, (c[2] - cz) / l]; depth = 0.3; }
            }
            add(b, null, c, n, Math.min(depth, 1.5), E_BOX, (E, vel) => env.onBuilding?.(i, E, c, vel));
          }
        }
      }
      // other boxes: this box's corners inside them, and theirs inside this one
      const cx = Math.floor(b.p[0] / C), cz = Math.floor(b.p[2] / C), R = Math.ceil((b.r + maxR) / C);
      for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
        const list = grid.get(key((cx + dx) * C, (cz + dz) * C)); if (!list) continue;
        for (const o of list) {
          if (o === b || (o.dynamic && !o.asleep && o.id < b.id)) continue;
          const dd = Math.hypot(o.p[0] - b.p[0], o.p[1] - b.p[1], o.p[2] - b.p[2]); if (dd > b.r + o.r) continue;
          const ab = pairAxis(o, b); for (const c of (b._pr ||= b.probes())) { const d = probeDepth(o, ab, c); if (d > 0) add(b, o, c, ab.n, d, E_BOX); }
          if (o.dynamic) { const ba = pairAxis(b, o); for (const c of (o._pr ||= o.probes())) { const d = probeDepth(b, ba, c); if (d > 0) add(o, b, c, ba.n, d, E_BOX); } }
        }
      }
    }
    // solve all contacts together: positions once, then velocities over several passes so stacks settle
    for (const k of list) this._position(k);
    for (let it = 0, n = this.iters || 10; it < n; it++) for (const k of list) this._velocity(k, it === 0);
    const contacts = list.length;
    this.stats.contacts = contacts;
    for (const b of B) {
      if (!b.dynamic || b.asleep) continue;
      for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * h;
      const wl = Math.hypot(...b.w);
      if (wl > 1e-6) { b.q = qmul(qaxis(b.w, wl * h), b.q); const l = Math.hypot(...b.q); b.q = b.q.map((x) => x / l); }
      for (let k = 0; k < 3; k++) { b.w[k] *= 0.999; }
      const slow = dot(b.v, b.v) < 0.09 && dot(b.w, b.w) < 0.02;
      if (slow && b.age > 0.5) { b.sleepT += h; if (b.sleepT > 0.8) { b.asleep = true; b.v = [0, 0, 0]; b.w = [0, 0, 0]; } } else b.sleepT = 0;
    }
  }

  _position({ A, Bx, n, depth }) {
    const B = Bx && Bx.dynamic ? Bx : null, corr = (Math.min(Math.max(depth - SLOP, 0) * BETA, 0.04)) / (A.invM + (B ? B.invM : 0)); // at most 3 cm per contact per substep: no teleporting
    for (let k = 0; k < 3; k++) { A.p[k] += n[k] * corr * A.invM; if (B) B.p[k] -= n[k] * corr * B.invM; }
  }
  /** Contact at point c on A (and B, or the static world if B is null), normal n pointing out of the obstacle into A.
   *  Sequential impulses with accumulated, clamped normal and friction impulses (friction up to MU x the total push).
   *  Written with plain numbers and per-contact precomputation: it runs thousands of times a frame. */
  _velocity(K, first) {
    const A = K.A, Bx = K.Bx, B = Bx && Bx.dynamic ? Bx : null, kin = !B && Bx && Bx.kinematic ? Bx : null, n = K.n, nx = n[0], ny = n[1], nz = n[2];
    if (first) {
      const c = K.c;
      K.rax = c[0] - A.p[0]; K.ray = c[1] - A.p[1]; K.raz = c[2] - A.p[2];
      const X = B || kin; if (X) { K.rbx = c[0] - X.p[0]; K.rby = c[1] - X.p[1]; K.rbz = c[2] - X.p[2]; } else K.rbx = K.rby = K.rbz = 0;
      // angular response to a unit impulse along n: invI (r x n), for both bodies
      const ia = mulM(A._Iw, K.ray * nz - K.raz * ny, K.raz * nx - K.rax * nz, K.rax * ny - K.ray * nx); K.ax = ia[0]; K.ay = ia[1]; K.az = ia[2];
      let k = A.invM + nx * (K.ay * K.raz - K.az * K.ray) + ny * (K.az * K.rax - K.ax * K.raz) + nz * (K.ax * K.ray - K.ay * K.rax);
      if (B) { const ib = mulM(B._Iw, K.rby * nz - K.rbz * ny, K.rbz * nx - K.rbx * nz, K.rbx * ny - K.rby * nx); K.bx = ib[0]; K.by = ib[1]; K.bz = ib[2]; k += B.invM + nx * (K.by * K.rbz - K.bz * K.rby) + ny * (K.bz * K.rbx - K.bx * K.rbz) + nz * (K.bx * K.rby - K.by * K.rbx); }
      K.k = k; K.acc = 0; K.fx = 0; K.fy = 0; K.fz = 0;
    }
    // relative velocity at the contact
    const rel = (out) => {
      let x = A.v[0] + A.w[1] * K.raz - A.w[2] * K.ray, y = A.v[1] + A.w[2] * K.rax - A.w[0] * K.raz, z = A.v[2] + A.w[0] * K.ray - A.w[1] * K.rax;
      const X = B || kin; if (X) { x -= X.v[0] + X.w[1] * K.rbz - X.w[2] * K.rby; y -= X.v[1] + X.w[2] * K.rbx - X.w[0] * K.rbz; z -= X.v[2] + X.w[0] * K.rby - X.w[1] * K.rbx; }
      out[0] = x; out[1] = y; out[2] = z; return out;
    };
    const r = rel(SCR), vn = r[0] * nx + r[1] * ny + r[2] * nz;
    if (first) { K.bounce = vn < -1 ? -K.e * vn : 0; K.vn0 = vn; }
    if (first && vn >= 0) { K.k = 0; return; }
    if (!K.k) return;
    const hard = first && -vn > 0.8; // only a real knock wakes a sleeping block; resting contact does not
    const jn = (K.bounce - vn) / K.k, acc = Math.max(0, K.acc + jn), d = acc - K.acc; K.acc = acc;
    if (d !== 0) {
      A.v[0] += nx * d * A.invM; A.v[1] += ny * d * A.invM; A.v[2] += nz * d * A.invM; A.w[0] += K.ax * d; A.w[1] += K.ay * d; A.w[2] += K.az * d;
      if (B) { B.v[0] -= nx * d * B.invM; B.v[1] -= ny * d * B.invM; B.v[2] -= nz * d * B.invM; B.w[0] -= K.bx * d; B.w[1] -= K.by * d; B.w[2] -= K.bz * d; }
      if (hard) { A.wake(); if (B) B.wake(); }
    }
    // friction, clamped to MU x the accumulated normal impulse
    const r2 = rel(SCR), vn2 = r2[0] * nx + r2[1] * ny + r2[2] * nz, tx = r2[0] - vn2 * nx, ty = r2[1] - vn2 * ny, tz = r2[2] - vn2 * nz, vtl = Math.sqrt(tx * tx + ty * ty + tz * tz);
    if (vtl > 1e-5 && K.acc > 0) {
      const ux = tx / vtl, uy = ty / vtl, uz = tz / vtl;
      const ta = mulM(A._Iw, K.ray * uz - K.raz * uy, K.raz * ux - K.rax * uz, K.rax * uy - K.ray * ux), tax = ta[0], tay = ta[1], taz = ta[2];
      let kt = A.invM + ux * (tay * K.raz - taz * K.ray) + uy * (taz * K.rax - tax * K.raz) + uz * (tax * K.ray - tay * K.rax), tbx = 0, tby = 0, tbz = 0;
      if (B) { const tb = mulM(B._Iw, K.rby * uz - K.rbz * uy, K.rbz * ux - K.rbx * uz, K.rbx * uy - K.rby * ux); tbx = tb[0]; tby = tb[1]; tbz = tb[2]; kt += B.invM + ux * (tby * K.rbz - tbz * K.rby) + uy * (tbz * K.rbx - tbx * K.rbz) + uz * (tbx * K.rby - tby * K.rbx); }
      const jt = vtl / kt; let nfx = K.fx - ux * jt, nfy = K.fy - uy * jt, nfz = K.fz - uz * jt; const fl = Math.sqrt(nfx * nfx + nfy * nfy + nfz * nfz), max = MU * K.acc;
      if (fl > max) { const s2 = max / fl; nfx *= s2; nfy *= s2; nfz *= s2; }
      const dx = nfx - K.fx, dy = nfy - K.fy, dz = nfz - K.fz; K.fx = nfx; K.fy = nfy; K.fz = nfz;
      // apply the friction impulse (dx,dy,dz): linear, and angular invI (r x df)
      A.v[0] += dx * A.invM; A.v[1] += dy * A.invM; A.v[2] += dz * A.invM;
      const wa = mulM(A._Iw, K.ray * dz - K.raz * dy, K.raz * dx - K.rax * dz, K.rax * dy - K.ray * dx); A.w[0] += wa[0]; A.w[1] += wa[1]; A.w[2] += wa[2];
      if (B) { B.v[0] -= dx * B.invM; B.v[1] -= dy * B.invM; B.v[2] -= dz * B.invM; const wb = mulM(B._Iw, K.rby * dz - K.rbz * dy, K.rbz * dx - K.rbx * dz, K.rbx * dy - K.rby * dx); B.w[0] -= wb[0]; B.w[1] -= wb[1]; B.w[2] -= wb[2]; }
    }
    if (first && vn < -1.5) { const E = 0.5 * vn * vn / K.k; A.hitE += E; if (Bx) Bx.hitE = (Bx.hitE || 0) + E; if (!A.hitAt || E > A.hitMax) { A.hitAt = K.c; A.hitMax = E; } if (K.onHit) K.onHit(E, [r[0], r[1], r[2]]); } // energy of the blow (1/2 m_eff vn^2): damage and shattering
  }
}
