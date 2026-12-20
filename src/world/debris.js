// Building pieces with real physics. A collapsing building is cut into storey blocks (walls plus floor slab, its real
// footprint and colour; tall towers a few storeys per block, big footprints split side to side). Each block is a rigid box
// (sim/rigid.js) with the mass of its volume. The part above where it broke topples in the push direction; below, storeys
// give way one after another from the break down, leaving a stump. Blocks that strike standing buildings damage them by the
// energy of the blow (chain collapses), and crush or fling cars and people. The hero can also lift a whole building and
// throw it; a hard landing breaks it into storeys. Settled blocks stay where they land as the debris field.
import * as THREE from 'three';
import { RigidWorld, Box, qaxis, qmul, qrot, DENSITY } from '../sim/rigid.js';
import { paletteColor } from './citygeo.js';
import { applyCurvature } from './terrain.js';

const STOREY = 3.4, MAX_PER_BUILDING = 40, MAX_BOXES = 520, MAX_LATERAL = 42;
const J_PER_HP = 1.5e5; // joules of impact per hit point of building damage

/** Oriented footprint box of building i: centre, axis angle, half sizes, and the footprint in that box's frame. */
export function footprintOBB(I, i) {
  const o = I.vo[i], n = I.vn[i], xz = I.xz, pts = [];
  for (let j = 0; j < n; j++) pts.push([xz[2 * (o + j)], xz[2 * (o + j) + 1]]);
  let cx = 0, cz = 0; for (const p of pts) { cx += p[0]; cz += p[1]; } cx /= n; cz /= n;
  let sxx = 0, szz = 0, sxz = 0; for (const p of pts) { const dx = p[0] - cx, dz = p[1] - cz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
  const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(ang), uz = Math.sin(ang);
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  const loc = pts.map(([x, z]) => { const dx = x - cx, dz = z - cz, u = dx * ux + dz * uz, v = -dx * uz + dz * ux; a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v); return [u, v]; });
  const mu = (a0 + a1) / 2, mv = (b0 + b1) / 2;
  return { cx: cx + ux * mu - uz * mv, cz: cz + uz * mu + ux * mv, ang, ha: Math.max(1, (a1 - a0) / 2), hb: Math.max(1, (b1 - b0) / 2), poly: loc.map(([u, v]) => [u - mu, v - mv]) };
}

function clipPoly(poly, x0, z0, x1, z1) { // Sutherland-Hodgman against an axis-aligned rectangle
  let out = poly;
  const edges = [[(p) => p[0] >= x0, (a, b) => a[0] + ((x0 - a[0]) / (b[0] - a[0])) * 0, 0, x0], [(p) => p[0] <= x1, null, 0, x1], [(p) => p[1] >= z0, null, 1, z0], [(p) => p[1] <= z1, null, 1, z1]];
  for (const [inside, , ax, val] of edges) {
    const inp = out; out = []; if (!inp.length) break;
    for (let k = 0; k < inp.length; k++) {
      const a = inp[k], b = inp[(k + 1) % inp.length], ia = inside(a), ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) { const t = (val - a[ax]) / (b[ax] - a[ax]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
  }
  return out;
}

/** Prism geometry for a piece: footprint polygon (piece frame, x=u, z=v) from -hy to +hy, walls in the building colour, broken slabs grey. */
function pieceGeometry(poly, hy, rgb) {
  const pos = [], col = [], nor = [], idx = [];
  const push = (p, c, n) => { pos.push(...p); col.push(...c); nor.push(...n); return pos.length / 3 - 1; };
  const n = poly.length;
  let area = 0; for (let k = 0; k < n; k++) { const a = poly[k], b = poly[(k + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const ccw = area > 0;
  for (let k = 0; k < n; k++) {
    const a = poly[k], b = poly[(k + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
    const nx = (ccw ? dz : -dz) / L, nz = (ccw ? -dx : dx) / L, shade = rgb.map((c, q) => c * (0.88 + 0.12 * Math.abs(nx)) * (q === 2 ? 1.02 : 1));
    const i0 = push([a[0], -hy, a[1]], shade, [nx, 0, nz]), i1 = push([b[0], -hy, b[1]], shade, [nx, 0, nz]), i2 = push([b[0], hy, b[1]], shade, [nx, 0, nz]), i3 = push([a[0], hy, a[1]], shade, [nx, 0, nz]);
    if (ccw) idx.push(i0, i2, i1, i0, i3, i2); else idx.push(i0, i1, i2, i0, i2, i3);
  }
  const tris = THREE.ShapeUtils.triangulateShape(poly.map(([x, z]) => new THREE.Vector2(x, z)), []);
  const slab = [0.6, 0.59, 0.56];
  for (const [y, ny] of [[hy, 1], [-hy, -1]]) {
    const base = pos.length / 3; for (const [x, z] of poly) push([x, y, z], slab, [0, ny, 0]);
    for (const t of tris) { if ((ny > 0) === ccw) idx.push(base + t[0], base + t[2], base + t[1]); else idx.push(base + t[0], base + t[1], base + t[2]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

function debrisMaterial() { // walls with storey windows that stay put on the moving piece (object-space pattern)
  const m = applyCurvature(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const curv = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    curv(sh, r);
    sh.vertexShader = 'varying vec3 vOP_; varying vec3 vON_;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP_ = position; vON_ = normal;');
    sh.fragmentShader = 'varying vec3 vOP_; varying vec3 vON_;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (abs(vON_.y) < 0.5) { float u = (abs(vON_.x) > 0.5 ? vOP_.z : vOP_.x) / 3.6, v = (vOP_.y + 100.0) / 3.4;
        float win = step(0.16, fract(u)) * step(fract(u), 0.84) * step(0.25, fract(v)) * step(fract(v), 0.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.2, 0.25), win * 0.7); }`);
  };
  m.customProgramCacheKey = () => 'debris';
  return m;
}

export class Debris {
  /** deps: { scene, index (BuildingIndex), groundAt, damage (DamageModel), physics (legacy bodies: cars, people), fx, bus } */
  constructor(deps) {
    Object.assign(this, deps);
    this.world = new RigidWorld({
      groundAt: this.groundAt, buildings: this.index,
      onBuilding: (i, E, pt, vel) => this._hitBuilding(i, E, pt, vel),
      onGround: (b, E, pt) => { if (E > 4e6 && this.fx && Math.random() < 0.35) this.fx.emit('dust', pt, 4 + Math.min(20, E / 2e7) | 0, [0, 3, 0], 6 + b.r * 0.4); },
    });
    this.group = new THREE.Group(); this.scene.add(this.group);
    this.mat = debrisMaterial();
    this.pieces = []; // { box, mesh, bid }
    this.held = null; this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
    this.stats = { fractured: 0, chain: 0, lifted: 0 };
  }

  clear() { for (const p of this.pieces) { this.group.remove(p.mesh); p.mesh.geometry.dispose(); } this.pieces = []; this.world.boxes = []; this.held = null; }

  _add(box, geo, bid) {
    while (this.pieces.length >= MAX_BOXES) { const p = this.pieces.find((q) => q.box.asleep) || this.pieces[0]; this._remove(p); } // oldest settled blocks make room
    const mesh = new THREE.Mesh(geo, this.mat); mesh.matrixAutoUpdate = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    this.group.add(mesh); this.world.add(box); const p = { box, mesh, bid }; this.pieces.push(p); this._place(p); return p;
  }
  _remove(p) { this.group.remove(p.mesh); p.mesh.geometry.dispose(); this.world.remove(p.box); this.pieces.splice(this.pieces.indexOf(p), 1); }
  _place(p) { const b = p.box; this._q.set(...b.q); this._v.set(...b.p); p.mesh.matrix.compose(this._v, this._q, this._s); }

  /**
   * Break building i into storey blocks and let them fall. hit: { point:[x,y,z] (where it broke), push:[x,y,z] (m/s, the blow) }.
   * Returns the number of blocks, or 0 if the building could not be cut (it then falls the simple way).
   */
  fracture(i, hit = {}) {
    const I = this.index, f = footprintOBB(I, i), bot = I.bot[i], top = I.top[i], h = top - bot;
    if (!(h > 2) || !(f.ha > 0.8)) return 0;
    const rgb = paletteColor(i, h, I.col[i]).map((c) => c / 255);
    const nx = Math.min(3, Math.ceil((2 * f.ha) / MAX_LATERAL)), nz = Math.min(3, Math.ceil((2 * f.hb) / MAX_LATERAL));
    const storeys = Math.max(1, Math.round(h / STOREY)), nv = Math.max(1, Math.min(storeys, Math.floor(MAX_PER_BUILDING / (nx * nz)))), ch = h / nv;
    const push = hit.push || [0, 0, 0], pl = Math.hypot(push[0], push[2]);
    const onGround = bot <= this.groundAt(f.cx, f.cz) + 3 && nv >= 3; // only a part standing on the ground leaves a stump
    const breakY = hit.point ? Math.max(bot + (onGround ? ch : 0), Math.min(top - ch, hit.point[1])) : bot + h * 0.35;
    const qb = qaxis([0, 1, 0], -f.ang), axu = [Math.cos(f.ang), 0, Math.sin(f.ang)], axv = [-Math.sin(f.ang), 0, Math.cos(f.ang)];
    // topple axis: horizontal, across the push; pivot at the break, on the far side from the blow
    const dir = pl > 0.5 ? [push[0] / pl, 0, push[2] / pl] : [Math.cos(i * 2.4), 0, Math.sin(i * 2.4)];
    const tilt = [dir[2], 0, -dir[0]], spin = Math.min(0.25, 0.04 + pl / 400), reach = Math.abs(dir[0] * axu[0] + dir[2] * axu[2]) * f.ha + Math.abs(dir[0] * axv[0] + dir[2] * axv[2]) * f.hb;
    const pivot = [f.cx + dir[0] * reach, breakY, f.cz + dir[2] * reach];
    let made = 0;
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      const u0 = -f.ha + (2 * f.ha * a) / nx, u1 = -f.ha + (2 * f.ha * (a + 1)) / nx, v0 = -f.hb + (2 * f.hb * b) / nz, v1 = -f.hb + (2 * f.hb * (b + 1)) / nz;
      const cell = nx * nz > 1 ? clipPoly(f.poly, u0, v0, u1, v1) : f.poly; if (cell.length < 3) continue;
      const mu = (u0 + u1) / 2, mv = (v0 + v1) / 2, local = cell.map(([u, v]) => [u - mu, v - mv]);
      let area = 0; for (let k = 0; k < local.length; k++) { const p = local[k], q = local[(k + 1) % local.length]; area += p[0] * q[1] - q[0] * p[1]; } area = Math.abs(area) / 2;
      if (area < 4) continue;
      const fill = area / ((u1 - u0) * (v1 - v0)); // the real footprint fills only part of its box: mass from the real area
      for (let k = 0; k < nv; k++) {
        const y = bot + ch * (k + 0.5), cx = f.cx + axu[0] * mu + axv[0] * mv, cz = f.cz + axu[2] * mu + axv[2] * mv;
        const half = [(u1 - u0) / 2, ch / 2, (v1 - v0) / 2], mass = 8 * half[0] * half[1] * half[2] * DENSITY * fill;
        const box = new Box({ p: [cx, y, cz], q: qb, half, mass, data: { bid: i } });
        if (y > breakY) { // above the break: the top section rotates about the pivot as one, then breaks up as it lands
          const r = [cx - pivot[0], y - pivot[1], cz - pivot[2]], w = tilt.map((t) => t * spin);
          box.w = [...w]; box.v = [w[1] * r[2] - w[2] * r[1] + push[0] * 0.15, w[2] * r[0] - w[0] * r[2], w[0] * r[1] - w[1] * r[0] + push[2] * 0.15];
        } else if (k === 0 && onGround) { box.kinematic = true; box.invM = 0; box.invIb = [0, 0, 0]; } // the stump stays
        else { box.kinematic = true; box.releaseAt = 0.25 + (breakY - y) / 9; box.kick = [(Math.sin(i * 7 + k) * 0.8), 0, (Math.cos(i * 5 + k) * 0.8)]; } // storeys give way from the break down
        this._add(box, pieceGeometry(local, half[1], rgb), i); made++;
      }
    }
    if (made) { this.stats.fractured++; this.bus?.emit('debris:fracture', { id: i, blocks: made }); }
    return made;
  }

  /** Lift building i whole (the caller checks strength). Returns the held piece. */
  lift(i) {
    const I = this.index, f = footprintOBB(I, i), bot = I.bot[i], top = I.top[i], h = top - bot;
    const rgb = paletteColor(i, h, I.col[i]).map((c) => c / 255);
    let area = 0; const P = f.poly; for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length]; area += p[0] * q[1] - q[0] * p[1]; } area = Math.abs(area) / 2;
    const box = new Box({ p: [f.cx, bot + h / 2, f.cz], q: qaxis([0, 1, 0], -f.ang), half: [f.ha, h / 2, f.hb], mass: area * h * DENSITY, kinematic: true, data: { bid: i, whole: true, poly: P, rgb, f } });
    this.held = this._add(box, pieceGeometry(P, h / 2, rgb), i); this.stats.lifted++;
    return this.held;
  }
  /** Move the held piece toward a target point (in front of the hero), with a velocity so collisions see its motion. */
  carry(target, dt) {
    const b = this.held?.box; if (!b) return;
    const k = Math.min(1, dt * 6); const nv = [0, 1, 2].map((q) => ((target[q] - b.p[q]) * k) / Math.max(dt, 1e-3));
    b.v = nv; b.p = b.p.map((x, q) => x + nv[q] * dt); b.w = [0, 0, 0];
  }
  throwHeld(vel) {
    const p = this.held; if (!p) return null; this.held = null;
    const b = p.box; b.kinematic = false; b.invM = 1 / b.m; const [a, c, d] = b.half; b.invIb = [3 / (b.m * (c * c + d * d)), 3 / (b.m * (a * a + d * d)), 3 / (b.m * (a * a + c * c))];
    b.v = [...vel]; b.w = [(Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4]; b.wake(); b.thrown = true;
    return p;
  }
  /** Drop the held piece where it is (out of energy). */
  drop() { return this.throwHeld([0, 0, 0]); }

  update(dt, hero) {
    for (const p of this.pieces) { const b = p.box; if (b.releaseAt !== undefined && b.age >= b.releaseAt) { b.kinematic = false; b.invM = 1 / b.m; const [a, c, d] = b.half; b.invIb = [3 / (b.m * (c * c + d * d)), 3 / (b.m * (a * a + d * d)), 3 / (b.m * (a * a + c * c))]; b.v = [...b.kick]; b.w = [b.kick[2] * 0.05, 0, -b.kick[0] * 0.05]; delete b.releaseAt; b.wake(); } }
    this.world.step(dt);
    for (const p of [...this.pieces]) {
      this._place(p); const b = p.box;
      // a thrown whole building that lands hard breaks into storeys where it lies
      if (b.data?.whole && b.thrown && b.hitE > 8e7) this._breakWhole(p);
      if (!b.asleep && b.dynamic) this._crushBodies(b);
    }
  }

  _breakWhole(p) {
    const b = p.box, d = b.data, f = d.f, h = b.half[1] * 2, nv = Math.max(2, Math.min(MAX_PER_BUILDING, Math.round(h / STOREY))), ch = h / nv;
    const up = qrot(b.q, [0, 1, 0]);
    this._remove(p);
    for (let k = 0; k < nv; k++) {
      const off = -h / 2 + ch * (k + 0.5), c = [b.p[0] + up[0] * off, b.p[1] + up[1] * off, b.p[2] + up[2] * off];
      const box = new Box({ p: c, q: b.q, half: [b.half[0], ch / 2, b.half[2]], mass: b.m / nv, v: b.v.map((x) => x * 0.7), w: b.w.map((x) => x + (Math.random() - 0.5) * 0.3), data: { bid: d.bid } });
      this._add(box, pieceGeometry(d.poly, ch / 2, d.rgb), d.bid);
    }
    this.fx?.emit('dust', b.p, 50, [0, 6, 0], 10 + b.r * 0.5);
  }

  _hitBuilding(i, E, pt, vel) {
    for (const p of this.pieces) if (p.box.data?.whole && p.box.thrown && Math.hypot(p.box.p[0] - pt[0], p.box.p[2] - pt[2]) < p.box.r + 2) p.box.hitE += E;
    if (E < 2e5 || !this.damage) return;
    const l = Math.hypot(...vel) || 1;
    const r = this.damage.damage(i, E / J_PER_HP, pt, { fire: false, push: vel.map((x) => (x / l) * Math.min(60, l)) });
    if (r === 'collapsed') this.stats.chain++;
    if (E > 2e6 && this.fx && Math.random() < 0.5) this.fx.emit('dust', pt, 6, [0, 2, 0], 4);
  }

  _crushBodies(b) { // cars and people caught under or in front of a moving block
    if (!this.physics) return;
    const sp = Math.hypot(...b.v); if (sp < 2) return;
    if (this.peds) for (const a of this.peds()) { if (a.rag) continue; const dx = a.x - b.p[0], dz = a.z - b.p[2]; if (dx * dx + dz * dz > (b.r + 1.5) ** 2) continue; const v = b.velAt([a.x, a.y || 0, a.z]); this.bus?.emit('ped:struck', { agent: a, vel: [v[0] + dx * 0.1, Math.max(2, v[1]), v[2] + dz * 0.1] }); }
    for (const o of this.physics.bodies) {
      if (o.kind === 'debris') continue;
      const dx = o.x - b.p[0], dy = o.y - b.p[1], dz = o.z - b.p[2]; if (dx * dx + dy * dy + dz * dz > (b.r + o.r) ** 2) continue;
      const l = qrot([-b.q[0], -b.q[1], -b.q[2], b.q[3]], [dx, dy, dz]);
      if (Math.abs(l[0]) > b.half[0] + o.r || Math.abs(l[1]) > b.half[1] + o.r || Math.abs(l[2]) > b.half[2] + o.r) continue;
      const v = b.velAt([o.x, o.y, o.z]);
      o.vx = v[0] * 1.1 + dx * 0.05; o.vy = Math.max(v[1], 2); o.vz = v[2] * 1.1 + dz * 0.05; o.asleep = false; o.pinned = false;
      o.hp -= sp * 12; this.bus?.emit('body:hit', { body: o, by: 'crush', hp: o.hp });
    }
  }

  /** The heaviest building the hero can lift (kg). */
  static liftLimit(energy) { return 2.5e8 * (0.3 + 0.7 * energy / 100); } // ~250,000 tonnes at full strength: up to a mid-size office tower
}
