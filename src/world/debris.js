import { GRAVITY, relativeDrag } from '../sim/environment-forces.js';
// Building pieces with real physics. A collapsing building is cut into storey blocks (walls plus floor slab, its real
// footprint and colour; tall towers a few storeys per block, big footprints split side to side). Each block is a rigid box
// (sim/rigid.js) with the mass of its volume. The part above where it broke topples in the push direction; below, storeys
// give way one after another from the break down, leaving a stump. Blocks that strike standing buildings damage them by the
// energy of the blow (chain collapses), and crush or fling cars and people. The hero can also lift a whole building and
// throw it; a hard landing breaks it into storeys. Settled blocks stay where they land as the debris field.
import * as THREE from 'three';
import { RigidWorld, Box, qaxis, qmul, qrot, DENSITY } from '../sim/rigid.js';
import { voronoiCells, fragmentCount } from '../sim/fracture.js';
import { paletteColor } from './citygeo.js';
import { applyCurvature } from './terrain.js';

const STOREY = 3.4, MAX_PER_BUILDING = 40, MAX_ACTIVE = 160, MAX_BOXES = 1400, MAX_LATERAL = 42, MAX_GLASS = 800;
// toughness: energy per kilogram (J/kg) a piece takes before it shatters. Brick walls break easiest; reinforced concrete is held
// together by its steel, and a fragment that already broke off needs a harder blow to break again.
const TOUGH = { brick: 14, concrete: 38, glass: 38 };
const materialOf = (h) => (h > 55 ? 'glass' : h < 11 ? 'brick' : 'concrete');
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
  const pos = [], col = [], nor = [], idx = [], aw = [], ao = [];
  const push = (p, c, n, out = 1) => { pos.push(...p); col.push(...c); nor.push(...n); aw.push(...p); ao.push(out); return pos.length / 3 - 1; };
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
    const base = pos.length / 3; for (const [x, z] of poly) push([x, y, z], slab, [0, ny, 0], 0);
    for (const t of tris) { if ((ny > 0) === ccw) idx.push(base + t[0], base + t[2], base + t[1]); else idx.push(base + t[0], base + t[1], base + t[2]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aW', new THREE.Float32BufferAttribute(aw, 3)); g.setAttribute('aOut', new THREE.Float32BufferAttribute(ao, 1));
  g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

const CONCRETE = [0.56, 0.55, 0.51], REBAR = [0.27, 0.17, 0.12];
/**
 * Geometry for one Voronoi fragment: its faces relative to its own centre. Outside faces keep the wall colour and the
 * window pattern (aW carries the position on the original wall, so windows stay where they were); broken faces are raw
 * concrete, and on reinforced concrete a few bent steel bars stick out of the larger ones.
 * parentW: offset of the parent piece in wall coordinates. rebar: true for concrete frames.
 */
export function fragmentGeometry(cell, rgb, parentW, rebar, rng = Math.random) {
  const pos = [], col = [], nor = [], aw = [], ao = [], c = cell.centre;
  const tri = (a, b, d, n, colr, out, w) => { for (const p of [a, b, d]) { pos.push(p[0] - c[0], p[1] - c[1], p[2] - c[2]); nor.push(...n); col.push(...colr); ao.push(out); aw.push(...(w || [p[0] + parentW[0], p[1] + parentW[1], p[2] + parentW[2]])); } };
  for (const f of cell.faces) {
    const v = f.v; if (v.length < 3) continue;
    let nx = 0, ny = 0, nz = 0; for (let i = 0; i < v.length; i++) { const a = v[i], b = v[(i + 1) % v.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    const fc = v.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((x) => x / v.length);
    let l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    let flip = (fc[0] - c[0]) * nx + (fc[1] - c[1]) * ny + (fc[2] - c[2]) * nz < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
    const k = 0.88 + 0.24 * rng(), colr = f.outer ? (Math.abs(ny) > 0.5 ? CONCRETE : rgb) : CONCRETE.map((x) => x * k);
    for (let i = 1; i + 1 < v.length; i++) { if (flip) tri(v[0], v[i + 1], v[i], [nx, ny, nz], colr, f.outer && Math.abs(ny) < 0.5 ? 1 : 0); else tri(v[0], v[i], v[i + 1], [nx, ny, nz], colr, f.outer && Math.abs(ny) < 0.5 ? 1 : 0); }
    if (rebar && !f.outer) { // reinforcing bars: a few on each larger broken face, sticking out and bent a little
      let area = 0; for (let i = 1; i + 1 < v.length; i++) { const a = v[0], b = v[i], d = v[i + 1], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; area += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; }
      const nb = Math.min(4, Math.floor(area / 1.5));
      for (let r = 0; r < nb; r++) {
        const q = v[Math.floor(rng() * v.length)], t = 0.3 + 0.5 * rng(), o = [fc[0] + (q[0] - fc[0]) * t, fc[1] + (q[1] - fc[1]) * t, fc[2] + (q[2] - fc[2]) * t];
        const L = 0.3 + rng() * 0.9, bend = [(rng() - 0.5) * 0.4, (rng() - 0.5) * 0.4, (rng() - 0.5) * 0.4], e = [o[0] + (nx + bend[0]) * L, o[1] + (ny + bend[1]) * L, o[2] + (nz + bend[2]) * L], s2 = 0.018;
        // a thin square bar from o to e (two crossed quads read as a rod from any side)
        for (const side of [[s2, 0, 0], [0, s2, 0]]) {
          const a = [o[0] - side[0], o[1] - side[1], o[2]], b = [o[0] + side[0], o[1] + side[1], o[2]], a2 = [e[0] - side[0], e[1] - side[1], e[2]], b2 = [e[0] + side[0], e[1] + side[1], e[2]];
          tri(a, b, b2, [nx, ny, nz], REBAR, 0); tri(a, b2, a2, [nx, ny, nz], REBAR, 0); tri(a, b2, b, [-nx, -ny, -nz], REBAR, 0); tri(a, a2, b2, [-nx, -ny, -nz], REBAR, 0);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aW', new THREE.Float32BufferAttribute(aw, 3)); g.setAttribute('aOut', new THREE.Float32BufferAttribute(ao, 1));
  g.computeBoundingSphere();
  return g;
}

function debrisMaterial() { // walls with storey windows that stay put on the moving piece (object-space pattern)
  const m = applyCurvature(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const curv = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    curv(sh, r);
    sh.vertexShader = 'attribute vec3 aW; attribute float aOut; varying vec3 vOP_; varying vec3 vON_; varying float vOut_;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP_ = aW; vON_ = normal; vOut_ = aOut;');
    sh.fragmentShader = 'varying vec3 vOP_; varying vec3 vON_; varying float vOut_;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (vOut_ > 0.5 && abs(vON_.y) < 0.5) { float u = (abs(vON_.x) > 0.5 ? vOP_.z : vOP_.x) / 3.6, v = (vOP_.y + 100.0) / 3.4;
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
    this.batches = []; this._bakeT = 0; this.baked = [];  // settled pieces merged into static meshes (no draw call each, no physics cost)
    this.rng = Math.random; this.cool = new Map();      // building -> time of the last smash by a carried building
    // glass shards from curtain walls: cheap particles that tumble, glint and settle
    this.glassMat = new THREE.MeshStandardMaterial({ color: 0xd4e8f4, metalness: 0.85, roughness: 0.06, transparent: true, opacity: 0.8 });
    this.glass = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.01, 0.24), this.glassMat, MAX_GLASS); this.glass.count = 0; this.glass.frustumCulled = false;
    this.glass.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(this.glass);
    this.shards = []; // { p:[x,y,z], v:[...], r:[x,y,z], w:[...], t }
    this.held = null; this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
    this.stats = { fractured: 0, chain: 0, lifted: 0 };
  }

  clear() {
    for (const p of this.pieces) if (p.mesh) { this.group.remove(p.mesh); p.mesh.geometry.dispose(); }
    for (const b of this.batches) if(b.mesh){this.group.remove(b.mesh);b.mesh.geometry.dispose();}
    this.pieces = []; this.batches = []; this.baked = []; this.world.boxes = []; this.held = null; this.shards = []; this.glass.count = 0;this.cool.clear();this.thrownWhole=false;
  }

  _add(box, geo, bid) {
    while (this.pieces.length >= MAX_ACTIVE) { const p = this.pieces.find((q) => q.box.asleep && q !== this.held) || this.pieces.find((q) => q !== this.held); if (!p) break; this._bake(p); } // oldest settled pieces become scenery
    while (this.world.boxes.length >= MAX_BOXES && this.baked.length) this.world.remove(this.baked.shift()); // the oldest scenery stops colliding (it stays visible)
    const mesh = new THREE.Mesh(geo, this.mat); mesh.matrixAutoUpdate = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    this.group.add(mesh); this.world.add(box); const p = { box, mesh, bid }; this.pieces.push(p); this._place(p); return p;
  }
  _remove(p) { if (p.mesh) { this.group.remove(p.mesh); p.mesh.geometry.dispose(); } this.world.remove(p.box); const k = this.pieces.indexOf(p); if (k >= 0) this.pieces.splice(k, 1); }
  _place(p) { if (!p.mesh) return; const b = p.box; this._q.set(...b.q); this._v.set(...b.p); p.mesh.matrix.compose(this._v, this._q, this._s); }

  /**
   * Break building i into storey blocks and let them fall. hit: { point:[x,y,z] (where it broke), push:[x,y,z] (m/s, the blow) }.
   * Returns the number of blocks, or 0 if the building could not be cut (it then falls the simple way).
   */
  fracture(i, hit = {}) {
    const real = this.ruins?.ready ? this.ruins.fell(i, hit) : 0; if (real) return real; // solid matter (world/ruins.js); the blocks below are for machines that cannot run it
    const I = this.index, f = footprintOBB(I, i), bot = I.bot[i], top = I.top[i], h = top - bot;
    if (!(h > 2) || !(f.ha > 0.8)) return 0;
    const rgb = (this.wallRgb?.(i, h) ?? paletteColor(i, h, I.col[i])).map((c) => c / 255);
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
        const box = new Box({ p: [cx, y, cz], q: qb, half, mass, data: { bid: i, gen: 1, rgb, mat: materialOf(h), w: [0, 0, 0] } });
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
    const solid = this.ruins?.ready ? this.ruins.lift(i) : null; if (solid) { this.stats.lifted++; return this.held = solid; }
    const I = this.index, f = footprintOBB(I, i), bot = I.bot[i], top = I.top[i], h = top - bot;
    if (!(h > 0) || ![f.cx, f.cz, f.ha, f.hb, f.ang, bot, top].every(Number.isFinite) || f.poly.length < 3 || f.poly.some(p => !p.every(Number.isFinite))) return null;
    const rgb = (this.wallRgb?.(i, h) ?? paletteColor(i, h, I.col[i])).map((c) => c / 255);
    let area = 0; const P = f.poly; for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length]; area += p[0] * q[1] - q[0] * p[1]; } area = Math.abs(area) / 2;
    if (!(area > 0) || !Number.isFinite(area)) return null;
    const box = new Box({ p: [f.cx, bot + h / 2, f.cz], q: qaxis([0, 1, 0], -f.ang), half: [f.ha, h / 2, f.hb], mass: area * h * DENSITY, kinematic: true, data: { bid: i, whole: true, poly: P, rgb, f } });
    this.held = this._add(box, pieceGeometry(P, h / 2, rgb), i); this.stats.lifted++;
    return this.held;
  }
  /** Move the held piece toward a target point (in front of the hero), with a velocity so collisions see its motion. */
  carry(target, dt) {
    if (this.held?.chunk) return this.ruins.carry(this.held, target, dt);
    const b = this.held?.box; if (!b) return;
    const k = Math.min(1, dt * 6); const nv = [0, 1, 2].map((q) => ((target[q] - b.p[q]) * k) / Math.max(dt, 1e-3));
    b.v = nv; b.p = b.p.map((x, q) => x + nv[q] * dt); b.w = [0, 0, 0];
    // swinging a building into another one smashes it: the blow carries the held building's energy (capped at 20,000 t moving)
    const sp = Math.hypot(...nv); if (sp < 3 || !this.damage) return;
    const now = performance.now(), seen = new Set();
    for (const c of b.probes()) {
      const i = this.index.containsAt(c[0], c[1], c[2]); if (i < 0 || seen.has(i) || now - (this.cool.get(i) || 0) < 300) continue;
      seen.add(i); this.cool.set(i, now);
      const E = 0.5 * Math.min(b.m, 2e7) * sp * sp;
      this.damage.damage(i, E / J_PER_HP, c, { fire: false, push: nv });
      this.fx?.emit('dust', c, 20, [0, 3, 0], 6); this.fx?.emit('spark', c, 8, [0, 4, 0], 2);
      this.bus?.emit('collateral', { by: 'hero', pos: c, weight: 2 });
    }
  }
  throwHeld(vel) {
    if (this.held?.chunk) { const p = this.held; this.held = null; this.ruins.release(p, vel); return p; }
    const p = this.held; if (!p) return null; this.held = null;
    const b = p.box; b.kinematic = false; b.invM = 1 / b.m; const [a, c, d] = b.half; b.invIb = [3 / (b.m * (c * c + d * d)), 3 / (b.m * (a * a + d * d)), 3 / (b.m * (a * a + c * c))];
    b.v = [...vel]; b.w = [(Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4]; b.wake(); b.thrown = true; this.thrownWhole = true;
    return p;
  }
  /** Drop the held piece where it is (out of energy). */
  drop() { return this.throwHeld([0, 0, 0]); }

  update(dt, hero) {
    for (const p of this.pieces) { const b = p.box; if (b.releaseAt !== undefined && b.age >= b.releaseAt) { b.kinematic = false; b.invM = 1 / b.m; const [a, c, d] = b.half; b.invIb = [3 / (b.m * (c * c + d * d)), 3 / (b.m * (a * a + d * d)), 3 / (b.m * (a * a + c * c))]; b.v = [...b.kick]; b.w = [b.kick[2] * 0.05, 0, -b.kick[0] * 0.05]; delete b.releaseAt; b.wake(); } }
    if (hero) for (const p of this.pieces) { const b = p.box; if (!b.asleep && b.dynamic && b.age > 2 && Math.hypot(b.p[0] - hero.x, b.p[2] - hero.z) > 800 && b.v[0] * b.v[0] + b.v[1] * b.v[1] + b.v[2] * b.v[2] < 9) { b.asleep = true; b.v = [0, 0, 0]; b.w = [0, 0, 0]; } } // far away and slow: settle now
    this.world.step(dt, 6);
    for (const p of [...this.pieces]) {
      this._place(p); const b = p.box, d = b.data || {};
      // a thrown whole building that lands hard breaks into storeys where it lies
      if (d.whole) { if (b.thrown && b.hitE > 8e7) { this._breakWhole(p); this.thrownWhole = this.pieces.some((q) => q.box.data?.whole && q.box.thrown); } else b.hitE = 0; continue; }
      if (b.hitE > 0 && p !== this.held) {
        const perKg = b.hitE / b.m, tough = (TOUGH[d.mat] || 30) * (d.gen >= 2 ? 4 : 1);
        if (d.gen < 3 && perKg > tough) this.shatter(p, b.hitE); else if (perKg > 6) this._gravel(b, Math.min(6, perKg / 6 | 0));
        b.hitE = 0; b.hitAt = null; b.hitMax = 0;
      }
      if (!b.asleep && b.dynamic) this._crushBodies(b);
    }
    if ((this._bakeT -= dt) <= 0) { this._bakeT = 0.5; for (const p of [...this.pieces]) if (p.box.asleep && p.box.age > 4 && p !== this.held && !p.box.data?.whole) this._bake(p); this._flushBatch(); }
    this._stepGlass(dt);
  }

  /** Break piece p into Voronoi fragments (energy E of the blow sets how many; smaller pieces where it was struck). */
  shatter(p, E) {
    const b = p.box, d = b.data, active = this.pieces.length;
    let n = fragmentCount(E, b.m, TOUGH[d.mat] || 30);
    n = Math.min(n, MAX_ACTIVE - active + 1);
    const hitW = b.hitAt || b.p, iq = [-b.q[0], -b.q[1], -b.q[2], b.q[3]], hitL = qrot(iq, [hitW[0] - b.p[0], hitW[1] - b.p[1], hitW[2] - b.p[2]]);
    if (n < 3) { this._gravel(b, 8); return; }
    const cells = voronoiCells(b.half, n, hitL, this.rng); if (cells.length < 2) return;
    const vol = 8 * b.half[0] * b.half[1] * b.half[2], kick = Math.min(7, Math.sqrt((0.12 * E) / b.m)); // ~12% of the blow goes into flinging pieces apart
    this._remove(p);
    for (const c of cells) {
      const off = qrot(b.q, c.centre), wp = [b.p[0] + off[0], b.p[1] + off[1], b.p[2] + off[2]];
      const dir = [c.centre[0] - hitL[0], c.centre[1] - hitL[1], c.centre[2] - hitL[2]], dl = Math.hypot(...dir) || 1, dw = qrot(b.q, dir.map((x) => x / dl));
      const v0 = b.velAt(wp), box = new Box({ p: wp, q: b.q, half: c.half, mass: Math.max(50, b.m * (c.volume / vol)),
        v: [v0[0] + dw[0] * kick, v0[1] + dw[1] * kick * 0.6, v0[2] + dw[2] * kick], w: b.w.map((x) => x + (this.rng() - 0.5) * 0.8),
        data: { bid: d.bid, gen: d.gen + 1, rgb: d.rgb, mat: d.mat, w: [d.w[0] + c.centre[0], d.w[1] + c.centre[1], d.w[2] + c.centre[2]] } });
      this._add(box, fragmentGeometry(c, d.rgb, d.w, d.mat !== 'brick', this.rng), d.bid);
    }
    this._gravel(b, Math.min(14, 2 * n));
    this.fx?.emit('dust', hitW, 10 + n * 2, [0, 3, 0], 3 + Math.sqrt(b.r) * 1.5);
    if (d.mat === 'glass' && d.gen === 1) this._shed(b, 28);
    this.stats.shattered = (this.stats.shattered || 0) + 1;
  }

  /** Gravel: the smallest rubble as cheap tumbling particles (sizes follow a power law: many small, few big). */
  _gravel(b, n) {
    if (!this.physics || n <= 0) return;
    const now = performance.now(); if (now - (b.gravelAt || 0) < 500) return; b.gravelAt = now; // one burst per piece per half second
    let have = 0; for (const o of this.physics.bodies) if (o.kind === 'debris') have++; n = Math.min(n, 100 - have); if (n <= 0) return;
    const at = b.hitAt || b.p;
    for (let k = 0; k < n; k++) {
      const r = 0.12 + 0.5 * Math.pow(this.rng(), 2.5);
      this.physics.add({ pos: [at[0] + (this.rng() - 0.5) * 2, at[1] + this.rng(), at[2] + (this.rng() - 0.5) * 2], vel: [b.v[0] + (this.rng() - 0.5) * 9, b.v[1] * 0.5 + this.rng() * 5, b.v[2] + (this.rng() - 0.5) * 9], radius: r, mass: 2.4 * r * r * r * 1000 / 1000, kind: 'debris', bounce: 0.2 });
    }
  }

  /** Glass from a curtain wall: shards fly off the faces and flutter down. */
  _shed(b, n) {
    for (let k = 0; k < n && this.shards.length < MAX_GLASS; k++) {
      const side = this.rng() < 0.5 ? 0 : 2, sgn = this.rng() < 0.5 ? -1 : 1, l = [0, 0, 0]; l[side] = sgn * b.half[side]; l[1] = (this.rng() - 0.5) * 2 * b.half[1]; l[2 - side] = (this.rng() - 0.5) * 2 * b.half[2 - side];
      const o = qrot(b.q, l), out = qrot(b.q, side === 0 ? [sgn, 0, 0] : [0, 0, sgn]), sp = 2 + this.rng() * 6;
      this.shards.push({ p: [b.p[0] + o[0], b.p[1] + o[1], b.p[2] + o[2]], v: [b.v[0] + out[0] * sp, b.v[1] + this.rng() * 2, b.v[2] + out[2] * sp], r: [this.rng() * 6, this.rng() * 6, this.rng() * 6], w: [(this.rng() - 0.5) * 12, (this.rng() - 0.5) * 12, (this.rng() - 0.5) * 12], t: 0 });
    }
  }
  _stepGlass(dt) {
    const S = this.shards, m = this._m, e = this._e || (this._e = new THREE.Euler()), q = this._q, v = this._v, s = this._sg || (this._sg = new THREE.Vector3(1, 1, 1));
    for (let i = S.length - 1; i >= 0; i--) {
      const g = S[i]; g.t += dt; if (g.t > 45) { S.splice(i, 1); continue; }
      if (!g.rest) {
        const wind=this.world.env.windAt?.(...g.p)??{x:0,z:0};
        const drag=.27+.12*Math.abs(Math.sin(g.r[2])); // tumbling shards show a changing cross-section to the air
        g.v=relativeDrag(g.v[0],g.v[1]-GRAVITY*dt,g.v[2],wind.x,0,wind.z,drag,dt);
        for (let k = 0; k < 3; k++) { g.p[k] += g.v[k] * dt; g.r[k] += g.w[k] * dt; }
        const gy = this.groundAt(g.p[0], g.p[2]) + 0.01;
        if (g.p[1] < gy) { g.p[1] = gy; g.rest = true; }
        else if (this.index.containsAt(g.p[0], g.p[1], g.p[2]) >= 0) { g.p[1] = this.index.topAt(g.p[0], g.p[2]) + 0.01; g.rest = true; } // landed on a roof
      }
    }
    const n = Math.min(S.length, MAX_GLASS);
    for (let i = 0; i < n; i++) { const g = S[i]; e.set(g.rest ? 0 : g.r[0], g.r[1], g.rest ? 0 : g.r[2]); q.setFromEuler(e); v.set(g.p[0], g.p[1], g.p[2]); m.compose(v, q, s); this.glass.setMatrixAt(i, m); }
    this.glass.count = n; this.glass.instanceMatrix.needsUpdate = true;
  }

  /** A settled piece becomes part of a static batch mesh, and a fixed obstacle in the physics world. */
  _bake(p) {
    if (!p.mesh) return;
    const g = p.mesh.geometry.index ? p.mesh.geometry.toNonIndexed() : p.mesh.geometry, M = p.mesh.matrix, N = new THREE.Matrix3().getNormalMatrix(M);
    let B = this.batches[this.batches.length - 1];
    const batchCap=this.stabilityTier?24000:50000;
    if(!B||B.n+g.attributes.position.count>batchCap){B={pos:[],nor:[],col:[],aw:[],ao:[],n:0,mesh:null,dirty:false,boxes:[]};this.batches.push(B);}
    const P = g.attributes.position, No = g.attributes.normal, C = g.attributes.color, W = g.attributes.aW, O = g.attributes.aOut, t = new THREE.Vector3();
    for (let k = 0; k < P.count; k++) {
      t.fromBufferAttribute(P, k).applyMatrix4(M); B.pos.push(t.x, t.y, t.z);
      t.fromBufferAttribute(No, k).applyMatrix3(N).normalize(); B.nor.push(t.x, t.y, t.z);
      B.col.push(C.getX(k), C.getY(k), C.getZ(k)); B.aw.push(W ? W.getX(k) : 0, W ? W.getY(k) : 0, W ? W.getZ(k) : 0); B.ao.push(O ? O.getX(k) : 0);
    }
    B.n += P.count; B.dirty = true;
    if (g !== p.mesh.geometry) g.dispose();
    this.group.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh = null;
    const b = p.box; b.invM = 0; b.invIb = [0, 0, 0]; b.kinematic = false; b.asleep = true; this.baked.push(b);B.boxes.push(b);
    this.pieces.splice(this.pieces.indexOf(p), 1);this._trimBaked();
  }
  _trimBaked(){
    const cap=this.stabilityTier>=2?90000:this.stabilityTier===1?180000:450000;
    let total=this.batches.reduce((n,b)=>n+b.n,0);
    while(this.batches.length>1&&total>cap){
      const old=this.batches.shift(),boxes=new Set(old.boxes);total-=old.n;
      if(old.mesh){this.group.remove(old.mesh);old.mesh.geometry.dispose();}
      for(const b of boxes)this.world.remove(b);this.baked=this.baked.filter(b=>!boxes.has(b));
    }
  }
  _flushBatch() {
    this._trimBaked();
    for (const B of this.batches) {
      if (!B.dirty) continue; B.dirty = false;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
      g.setAttribute('aW', new THREE.Float32BufferAttribute(B.aw, 3)); g.setAttribute('aOut', new THREE.Float32BufferAttribute(B.ao, 1)); g.computeBoundingSphere();
      if (B.mesh) { B.mesh.geometry.dispose(); B.mesh.geometry = g; } else { B.mesh = new THREE.Mesh(g, this.mat); B.mesh.receiveShadow = true; B.mesh.castShadow = true; B.mesh.frustumCulled = true; this.group.add(B.mesh); }
    }
  }

  _breakWhole(p) {
    const b = p.box, d = b.data, f = d.f, h = b.half[1] * 2, nv = Math.max(2, Math.min(MAX_PER_BUILDING, Math.round(h / STOREY))), ch = h / nv;
    const up = qrot(b.q, [0, 1, 0]);
    this._remove(p);
    for (let k = 0; k < nv; k++) {
      const off = -h / 2 + ch * (k + 0.5), c = [b.p[0] + up[0] * off, b.p[1] + up[1] * off, b.p[2] + up[2] * off];
      const box = new Box({ p: c, q: b.q, half: [b.half[0], ch / 2, b.half[2]], mass: b.m / nv, v: b.v.map((x) => x * 0.7), w: b.w.map((x) => x + (Math.random() - 0.5) * 0.3), data: { bid: d.bid, gen: 1, rgb: d.rgb, mat: materialOf(h), w: [0, 0, 0] } });
      this._add(box, pieceGeometry(d.poly, ch / 2, d.rgb), d.bid);
    }
    this.fx?.emit('dust', b.p, 50, [0, 6, 0], 10 + b.r * 0.5);
  }

  _hitBuilding(i, E, pt, vel) {
    if (this.thrownWhole) for (const p of this.pieces) if (p.box.data?.whole && p.box.thrown && Math.hypot(p.box.p[0] - pt[0], p.box.p[2] - pt[2]) < p.box.r + 2) p.box.hitE += E;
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
