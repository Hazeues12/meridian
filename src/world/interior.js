// Walkable interiors. On foot, press E at a building's wall (or land inside one you broke into) to step in.
// Each storey is generated from the real footprint: an outer wall with windows, a corridor down the long axis,
// rooms off it through doorways, a stairwell at the corridor's end, furniture by building type, lights and people.
// You walk it in first person; stairs (Space up / C down) change storey. People trapped by an emergency are inside:
// hold E next to one to carry them out. E by the outer wall leaves on the ground floor; F (fly) leaves through a window.
import * as THREE from 'three';
import earcut from 'earcut';

export const STOREY = 3.4;
const EYE = 1.62, BODY = 0.35, WALK = 4.2, RUN = 7.5, WALL_T = 0.14, DOOR = 1.3, CORR = 2.4;
const hash = (n) => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

/** Lay out one storey of building i: walls as world-space segments, rooms, stair zone, furniture and people spots. Pure (testable). */
export function layoutStorey(I, i, storey) {
  const o = I.vo[i], n = I.vn[i], pts = [];
  for (let k = 0; k < n; k++) pts.push([I.xz[2 * (o + k)], I.xz[2 * (o + k) + 1]]);
  let mx = 0, mz = 0; for (const p of pts) { mx += p[0]; mz += p[1]; } mx /= n; mz /= n;
  let sxx = 0, szz = 0, sxz = 0; for (const p of pts) { const dx = p[0] - mx, dz = p[1] - mz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
  const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(ang), uz = Math.sin(ang);
  const toW = (u, v) => [mx + ux * u - uz * v, mz + uz * u + ux * v], toL = (x, z) => { const dx = x - mx, dz = z - mz; return [dx * ux + dz * uz, -dx * uz + dz * ux]; };
  let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of pts) { const [u, v] = toL(p[0], p[1]); a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
  const inside = (u, v) => I._pip(i, ...toW(u, v));
  const floorY = I.base[i] + storey * STOREY, h = I.top[i] - I.base[i];
  const office = h > 20 || (a1 - a0) * (b1 - b0) > 1500;
  const walls = [], rooms = [], seg = (ua, va, ub, vb) => { // keep only the parts of a wall that stand inside the footprint
    const L = Math.hypot(ub - ua, vb - va), steps = Math.max(1, Math.ceil(L / 0.8));
    let start = null;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, u = ua + (ub - ua) * t, v = va + (vb - va) * t, ok = s < steps && inside(u + (ub - ua) / steps / 2, v + (vb - va) / steps / 2);
      if (ok && start === null) start = t; if (!ok && start !== null) { walls.push([...toW(ua + (ub - ua) * start, va + (vb - va) * start), ...toW(u, v)]); start = null; }
    }
  };
  const W = b1 - b0, hasCorr = W > 9, vc = (b0 + b1) / 2, uc = (a0 + a1) / 2;
  if (W > 24) { // a big floor plate: open plan around a central core (stairs, lifts, washrooms), desks or living spaces in a grid
    const cu0 = uc - 6, cu1 = uc + 6, cv0 = vc - 4, cv1 = vc + 4, stair = { u0: cu0 + 0.4, u1: cu0 + 5, v0: cv0 + 0.4, v1: cv1 - 0.4 };
    seg(cu0, cv0, cu1, cv0); seg(cu1, cv0, cu1, cv1); seg(cu1, cv1, cu0, cv1); seg(cu0, cv1, cu0, (cv0 + cv1) / 2 + DOOR); seg(cu0, (cv0 + cv1) / 2 - DOOR, cu0, cv0); // core, its door facing the stairs
    seg(cu0 + 5.4, cv0, cu0 + 5.4, cv1);
    for (let u = a0; u < a1; u += 7) for (let v = b0; v < b1; v += 7) { const r = { u0: u, u1: u + 7, v0: v, v1: v + 7 }; if (!(u + 7 > cu0 - 1 && u < cu1 + 1 && v + 7 > cv0 - 1 && v < cv1 + 1)) rooms.push(r); }
    return furnish({ stair, rooms: rooms.sort((p, q) => Math.hypot((p.u0 + p.u1) / 2 - uc, (p.v0 + p.v1) / 2 - vc) - Math.hypot((q.u0 + q.u1) / 2 - uc, (q.v0 + q.v1) / 2 - vc)).slice(0, 140) });
  }
  const stair = { u0: a1 - 5, u1: a1 - 0.6, v0: hasCorr ? vc - CORR / 2 : b0 + 0.6, v1: hasCorr ? vc + CORR / 2 : b0 + 3 };
  // rooms along the long axis, both sides of the corridor (or one open row in a narrow building)
  const rw = office ? 6 : 4.5, cuts = []; for (let u = a0 + rw; u < stair.u0 - 1.5; u += rw * (0.85 + 0.3 * hash(i + Math.round(u * 7)))) cuts.push(u);
  const sides = hasCorr ? [[b0, vc - CORR / 2, vc - CORR / 2], [vc + CORR / 2, b1, vc + CORR / 2]] : [[b0, b1, null]];
  for (const [s0, s1, wallV] of sides) {
    let prev = a0;
    for (const u of [...cuts, stair.u0]) {
      if (wallV !== null) { const d = (prev + u) / 2; seg(prev, wallV, d - DOOR / 2, wallV); seg(d + DOOR / 2, wallV, u, wallV); }
      if (u < stair.u0) seg(u, s0, u, s1);
      rooms.push({ u0: prev, u1: u, v0: s0, v1: s1 }); prev = u;
    }
  }
  seg(stair.u0, stair.v0 - (hasCorr ? 0 : 0), stair.u0, hasCorr ? b0 : stair.v1); // the stairwell's side wall (open to the corridor)
  return furnish({ stair, rooms });
  function furnish({ stair, rooms }) {
  // furniture and people, room by room
  const furn = [], people = [];
  rooms.forEach((r, k) => {
    const cu = (r.u0 + r.u1) / 2, cv = (r.v0 + r.v1) / 2, s = i * 977 + storey * 131 + k * 17;
    if (!inside(cu, cv)) return;
    if (office) {
      for (let du = -1; du <= 1; du += 2) for (let dv = -1; dv <= 1; dv += 2) { const u = cu + du * Math.min(1.4, (r.u1 - r.u0) / 4), v = cv + dv * Math.min(1.2, (r.v1 - r.v0) / 4); if (inside(u, v)) furn.push({ kind: 'desk', at: toW(u, v), rot: ang }); }
    } else {
      const pick = hash(s) * 4 | 0; furn.push({ kind: ['bed', 'sofa', 'table', 'kitchen'][pick], at: toW(cu, cv), rot: ang + (hash(s + 1) < 0.5 ? 0 : Math.PI / 2) });
    }
    const nP = Math.floor(hash(s + 3) * (office ? 3 : 2.2));
    for (let p = 0; p < nP; p++) { const u = r.u0 + 0.8 + (r.u1 - r.u0 - 1.6) * hash(s + 5 + p), v = r.v0 + 0.8 + (r.v1 - r.v0 - 1.6) * hash(s + 9 + p); if (inside(u, v)) people.push({ at: toW(u, v), yaw: hash(s + 11 + p) * 6.28, shirt: hash(s + 13 + p) }); }
  });
  return { i, storey, floorY, top: I.top[i], storeys: storeysOf(h), ring: pts, walls, rooms, stair, toW, toL, inside, office, people: people.slice(0, 90), furn: furn.slice(0, 360), ang, entry: null };
  }
}

/** Push a circle at (x, z) out of wall segments. Returns the corrected point. */
/** Storeys in a building of height h (a 7 m house has two). */
export const storeysOf = (h) => Math.max(1, Math.round((h - 0.5) / STOREY));

export function collide(x, z, walls, r = BODY) {
  for (let pass = 0; pass < 2; pass++) for (const [ax, az, bx, bz] of walls) {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    const px = ax + dx * t, pz = az + dz * t, ex = x - px, ez = z - pz, d = Math.hypot(ex, ez), m = r + WALL_T / 2;
    if (d < m) { if (d < 1e-6) { const L = Math.sqrt(L2); x = px - (dz / L) * m; z = pz + (dx / L) * m; continue; } x = px + (ex / d) * m; z = pz + (ez / d) * m; } // standing exactly on the line: step off it sideways
  }
  return [x, z];
}

export class InteriorMode {
  constructor(scene, buildings) {
    this.scene = scene; this.B = buildings; this.active = false; this.group = new THREE.Group(); this.group.name = 'interior'; scene.add(this.group);
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    this.glass = new THREE.MeshStandardMaterial({ color: 0x9fc4dd, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.4, side: THREE.DoubleSide, depthWrite: false });
    this.lamp = new THREE.PointLight(0xfff0dc, 0, 14, 1.4); this.hemi = new THREE.HemisphereLight(0xf2eee6, 0x5c5248, 0); this.group.add(this.lamp, this.hemi);
    this.fire = new THREE.PointLight(0xff6a2a, 0, 25, 1.2); this.group.add(this.fire);
    this.pos = { x: 0, z: 0 }; this.t = 0; this.trapped = []; this.hold = 0;
  }

  /** Step in: building i at the storey nearest height y, standing at (x, z) or the nearest spot inside. */
  enter(i, x, y, z, trappedCount = 0) {
    const I = this.B; if (!I.valid[i]) return false;
    const storey = Math.max(0, Math.min(storeysOf(I.top[i] - I.base[i]) - 1, Math.floor((y - I.base[i]) / STOREY)));
    this.building = i; this.trappedLeft = trappedCount; this._build(storey);
    let p = [x, z]; if (!I._pip(i, x, z)) { const [cx, cz] = this.L.toW(...this._centreOfRoom()); p = [cx, cz]; }
    [this.pos.x, this.pos.z] = collide(p[0], p[1], this.L.walls); this.active = true; this.t = 0;
    return true;
  }
  leave() { this.active = false; this._clear(); this.lamp.intensity = 0; this.hemi.intensity = 0; this.fire.intensity = 0; }

  _centreOfRoom() { const r = this.L.rooms.find((q) => this.L.inside((q.u0 + q.u1) / 2, (q.v0 + q.v1) / 2)) || this.L.rooms[0]; return r ? [(r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2] : [0, 0]; }
  _clear() { for (const c of [...this.group.children]) if (c.isMesh) { this.group.remove(c); c.geometry.dispose(); } }

  _build(storey) {
    this._clear();
    const L = this.L = layoutStorey(this.B, this.building, storey), y = L.floorY, H = STOREY - 0.25;
    const pos = [], col = [], push = (x, yy, z, c) => { pos.push(x, yy, z); col.push(...c); };
    const quad = (a, b, c, d, cl) => { for (const p of [a, b, c, a, c, d]) push(p[0], p[1], p[2], cl); };
    const box = (cx, cy, cz, sx, sy, sz, rot, cl) => { // an oriented box
      const cs = Math.cos(rot), sn = Math.sin(rot), P = (dx, dy, dz) => [cx + dx * cs - dz * sn, cy + dy, cz + dx * sn + dz * cs];
      const X = sx / 2, Z = sz / 2, v = [P(-X, 0, -Z), P(X, 0, -Z), P(X, 0, Z), P(-X, 0, Z), P(-X, sy, -Z), P(X, sy, -Z), P(X, sy, Z), P(-X, sy, Z)];
      const sh = (k) => cl.map((q) => q * k);
      quad(v[4], v[5], v[6], v[7], cl); quad(v[0], v[1], v[5], v[4], sh(0.8)); quad(v[1], v[2], v[6], v[5], sh(0.7)); quad(v[2], v[3], v[7], v[6], sh(0.8)); quad(v[3], v[0], v[4], v[7], sh(0.7));
    };
    // floor and ceiling from the real footprint
    const ring = L.ring.flat(), tri = earcut(ring, null, 2), floorC = L.office ? [0.55, 0.56, 0.58] : [0.62, 0.48, 0.34], ceilC = [0.9, 0.9, 0.88];
    for (let t = 0; t < tri.length; t += 3) for (const [yy, c] of [[y, floorC], [y + H, ceilC]]) for (const k of [tri[t], tri[t + 1], tri[t + 2]]) push(ring[2 * k], yy, ring[2 * k + 1], c);
    // outer walls: solid below the sill and above the head, mullions between windows
    const wallC = L.office ? [0.82, 0.83, 0.84] : [0.86, 0.8, 0.7], glassQ = [];
    for (let k = 0; k < L.ring.length; k++) {
      const [ax, az] = L.ring[k], [bx, bz] = L.ring[(k + 1) % L.ring.length], len = Math.hypot(bx - ax, bz - az);
      quad([ax, y, az], [bx, y, bz], [bx, y + 0.9, bz], [ax, y + 0.9, az], wallC); quad([ax, y + 2.4, az], [bx, y + 2.4, bz], [bx, y + H, bz], [ax, y + H, az], wallC);
      const nm = Math.max(1, Math.floor(len / 1.6));
      for (let m = 0; m <= nm; m++) { const t = m / nm, px = ax + (bx - ax) * t, pz = az + (bz - az) * t, dx = (bx - ax) / len * 0.12, dz = (bz - az) / len * 0.12; quad([px - dx, y + 0.9, pz - dz], [px + dx, y + 0.9, pz + dz], [px + dx, y + 2.4, pz + dz], [px - dx, y + 2.4, pz - dz], wallC); }
      glassQ.push([ax, az, bx, bz]);
    }
    // partitions
    const partC = L.office ? [0.78, 0.8, 0.83] : [0.88, 0.84, 0.76];
    for (const [ax, az, bx, bz] of L.walls) { const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 0.2) continue; box((ax + bx) / 2, y, (az + bz) / 2, l, H, WALL_T, Math.atan2(dz, dx), partC); }
    // the stairwell: a flight going up (and one down, unless on the ground floor)
    const S = L.stair, steps = 10;
    for (let k = 0; k < steps; k++) { const u = S.u0 + 0.3 + (S.u1 - S.u0 - 0.6) * (k / steps), [sx, sz] = L.toW(u, (S.v0 + S.v1) / 2); box(sx, y, sz, (S.u1 - S.u0) / steps, (k + 1) * (H / steps) * 0.5, (S.v1 - S.v0) * 0.45, L.ang, [0.6, 0.6, 0.62]); }
    // furniture
    for (const f of L.furn) {
      const [x, z] = f.at;
      if (f.kind === 'desk') { box(x, y, z, 1.6, 0.74, 0.8, f.rot, [0.55, 0.45, 0.34]); box(x, y + 0.74, z - 0.2, 0.55, 0.38, 0.06, f.rot, [0.12, 0.13, 0.15]); box(x + 0.1, y, z + 0.7, 0.5, 0.48, 0.5, f.rot, [0.2, 0.22, 0.26]); }
      else if (f.kind === 'bed') { box(x, y, z, 2.0, 0.5, 1.6, f.rot, [0.85, 0.85, 0.9]); box(x - 0.85, y, z, 0.15, 1.0, 1.6, f.rot, [0.45, 0.32, 0.22]); }
      else if (f.kind === 'sofa') { box(x, y, z, 2.1, 0.45, 0.9, f.rot, [0.35, 0.42, 0.55]); box(x, y, z - 0.4, 2.1, 0.85, 0.2, f.rot, [0.33, 0.4, 0.52]); box(x, y, z + 1.4, 1.1, 0.42, 0.6, f.rot, [0.4, 0.3, 0.22]); }
      else if (f.kind === 'table') { box(x, y, z, 1.4, 0.75, 0.9, f.rot, [0.5, 0.36, 0.24]); for (const d of [-0.9, 0.9]) box(x + d, y, z, 0.45, 0.46, 0.45, f.rot, [0.4, 0.3, 0.2]); }
      else { box(x, y, z, 2.4, 0.9, 0.62, f.rot, [0.8, 0.8, 0.78]); box(x, y + 1.5, z - 0.1, 2.4, 0.7, 0.35, f.rot, [0.7, 0.55, 0.4]); }
    }
    // ceiling lights
    for (const r of L.rooms) { const [x, z] = L.toW((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2); if (L.inside((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2)) box(x, y + H - 0.04, z, 1.2, 0.03, 0.3, L.ang, [2.2, 2.2, 2.0]); }
    // people (and the trapped, standing by the windows furthest from the stairs)
    this.trapped = [];
    const person = (x, z, yaw, shirt, cl) => { box(x, y, z, 0.32, 0.85, 0.22, yaw, [0.22, 0.24, 0.3]); box(x, y + 0.85, z, 0.42, 0.62, 0.26, yaw, cl || [0.3 + shirt * 0.6, 0.35 + (1 - shirt) * 0.4, 0.55 - shirt * 0.3]); box(x, y + 1.47, z, 0.2, 0.24, 0.22, yaw, [0.78, 0.62, 0.5]); };
    for (const p of L.people) person(p.at[0], p.at[1], p.yaw, p.shirt);
    // the trapped wait in the rooms furthest from the stairs, a few per floor until everyone is placed
    const want = Math.min(this.trappedLeft, 6), su = (S.u0 + S.u1) / 2, sv = (S.v0 + S.v1) / 2;
    const far = L.rooms.filter((r) => L.inside((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2)).sort((a, b) => Math.hypot((b.u0 + b.u1) / 2 - su, (b.v0 + b.v1) / 2 - sv) - Math.hypot((a.u0 + a.u1) / 2 - su, (a.v0 + a.v1) / 2 - sv));
    for (let k = 0; k < far.length && this.trapped.length < want; k++) { const r = far[k], [x, z] = L.toW((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2); this.trapped.push({ x, z }); }
    this._trappedMesh();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; this.group.add(m);
    const gp = []; for (const [ax, az, bx, bz] of glassQ) for (const p of [[ax, y + 0.9, az], [bx, y + 0.9, bz], [bx, y + 2.4, bz], [ax, y + 0.9, az], [bx, y + 2.4, bz], [ax, y + 2.4, az]]) gp.push(...p);
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.computeVertexNormals(); const gm = new THREE.Mesh(gg, this.glass); gm.frustumCulled = false; this.group.add(gm);
    this.walls = [...L.walls]; for (let k = 0; k < L.ring.length; k++) this.walls.push([...L.ring[k], ...L.ring[(k + 1) % L.ring.length]]);
  }
  _trappedMesh() {
    if (this.trapMesh) { this.group.remove(this.trapMesh); this.trapMesh.geometry.dispose(); }
    const pos = [], y = this.L.floorY;
    for (const p of this.trapped) { const g = new THREE.CapsuleGeometry(0.22, 1.1, 3, 8); g.translate(p.x, y + 0.8, p.z); const a = g.toNonIndexed().attributes.position.array; for (let k = 0; k < a.length; k++) pos.push(a[k]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    this.trapMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xff7043, emissive: 0x7a1d00, emissiveIntensity: 0.6 })); this.trapMesh.frustumCulled = false; this.group.add(this.trapMesh);
  }

  /** One frame inside. inp: game input snapshot; aim: {yaw, pitch}. Returns events: [{kind:'exit'|'rescue'|'storey'|'fly'}]. */
  step(dt, inp, aim, opts = {}) {
    const ev = []; if (!this.active) return ev;
    this.t += dt; const L = this.L;
    // walk, relative to where you look
    const f = [Math.sin(aim.yaw), -Math.cos(aim.yaw)], r = [Math.cos(aim.yaw), Math.sin(aim.yaw)], sp = inp.boost || inp.run ? RUN : WALK;
    let vx = (f[0] * (inp.throttle || 0) + r[0] * (inp.strafe || 0)) * sp, vz = (f[1] * (inp.throttle || 0) + r[1] * (inp.strafe || 0)) * sp;
    [this.pos.x, this.pos.z] = collide(this.pos.x + vx * dt, this.pos.z + vz * dt, this.walls);
    // stairs: in the stairwell, Space climbs and C goes down a storey
    const [u, v] = L.toL(this.pos.x, this.pos.z), S = L.stair, onStair = u > S.u0 && u < S.u1 && v > S.v0 - 0.5 && v < S.v1 + 0.5;
    this.onStair = onStair;
    if (onStair && (this._stairT = (this._stairT || 0) - dt) <= 0) {
      const dir = inp.lift > 0.5 || inp.jump ? 1 : inp.lift < -0.5 ? -1 : 0;
      if (dir && L.storey + dir >= 0 && L.storey + dir < L.storeys) { const keep = [this.pos.x, this.pos.z]; this._build(L.storey + dir); [this.pos.x, this.pos.z] = collide(...keep, this.walls); this._stairT = 0.6; ev.push({ kind: 'storey', storey: this.L.storey }); }
    }
    // trapped people: hold E beside one to carry them out
    let nearT = -1; this.trapped.forEach((p, k) => { if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 1.6) nearT = k; });
    this.nearTrapped = nearT >= 0;
    if (nearT >= 0 && inp.interactHeld) { this.hold += dt; if (this.hold > 1.2) { this.hold = 0; this.trapped.splice(nearT, 1); this.trappedLeft = Math.max(0, this.trappedLeft - 1); this._trappedMesh(); ev.push({ kind: 'rescue' }); } } else this.hold = 0;
    // leaving: E by an outer wall on the ground floor; F through a window on any floor
    let wallD = 1e9; for (let k = 0; k < L.ring.length; k++) { const [ax, az] = L.ring[k], [bx, bz] = L.ring[(k + 1) % L.ring.length], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((this.pos.x - ax) * dx + (this.pos.z - az) * dz) / (dx * dx + dz * dz || 1))); wallD = Math.min(wallD, Math.hypot(this.pos.x - ax - dx * t, this.pos.z - az - dz * t)); }
    this.byOuterWall = wallD < 1.2;
    if (inp.interact && nearT < 0 && this.byOuterWall && L.storey === 0) ev.push({ kind: 'exit' });
    if (inp.toggleFly) ev.push({ kind: 'fly' });
    // light: warm room light that follows you, daylight through the windows, firelight in a burning building
    this.lamp.position.set(this.pos.x, L.floorY + 2.6, this.pos.z); this.lamp.intensity = 4;
    this.hemi.intensity = 0.25 + (1 - (opts.night ?? 0)) * 0.55;
    this.fire.intensity = opts.burning ? 12 * (0.8 + 0.2 * Math.sin(this.t * 13) * Math.sin(this.t * 7.3)) : 0; this.fire.position.set(...L.toW(L.rooms[0] ? L.rooms[0].u0 + 1 : 0, 0).flatMap((q, k) => k ? [L.floorY + 1.5, q] : [q]));
    return ev;
  }

  /** Camera: eye height, looking where you aim. */
  eye() { return [this.pos.x, this.L.floorY + EYE, this.pos.z]; }
  get label() { const L = this.L; return L ? `Inside · floor ${L.storey + 1} of ${L.storeys}${this.onStair ? ' · stairs: Space up, C down' : ''}${this.nearTrapped ? ' · hold E to carry them out' : ''}${this.byOuterWall && L.storey === 0 ? ' · E: go outside' : ''} · F: fly out` : ''; }
}
