// Buildings that really break. The moment you hurt one it is rebuilt, in place and looking exactly the same, as solid blocks that hold on to each other
// (sim/structure.js). From then on it obeys weight: heat vision cuts it where the beam went, a body flown through it leaves a tunnel, and what is no longer held
// up falls as real rigid bodies in the Rapier physics engine, breaks where it lands and breaks what it lands on. The laws come from Hazzybae's own game
// "Seeker's Codex: Necromancer". A lightly hurt building still counts as a building for everyone else; a broken one is matter.
import * as THREE from 'three';
import * as S from '../sim/structure.js';
import { footprintOBB } from './debris.js';
import { ruinSkin } from './city.js';
import { applyCurvature } from './terrain.js';
import { inflate } from '../data/pack.js';
const { M, dot, sub, norm, cross } = S, G = 9.81, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a);
const J_PER_HP = 1.5e5;
export const RUIN_TIME = { value: 0 };
const qrot = (q, v) => { const { x, y, z, w } = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2]; return [ix * w - iw * x - iy * z + iz * y, iy * w - iw * y - iz * x + ix * z, iz * w - iw * z - ix * y + iy * x]; };
const qinv = (q) => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });

/** What a building looks like where it has been opened: floors, ceilings, partition walls and rooms you can look into, or raw rubble on small pieces. Cut steel glows. */
function innards(night) {
  const m = applyCurvature(new THREE.MeshLambertMaterial({ color: 0xffffff })); const curv = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { curv(s, r); s.uniforms.uT = RUIN_TIME; s.uniforms.uNight = night;
    s.vertexShader = 'attribute vec4 aQ; attribute vec4 aI; attribute vec3 aC; varying vec3 vQ, vN_, vV_, vC_; flat varying vec4 vI;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { float ca = cos(aQ.w), sa = sin(aQ.w); vQ = vec3(aQ.x * ca + aQ.z * sa, aQ.y, -aQ.x * sa + aQ.z * ca); vN_ = vec3(normal.x * ca + normal.z * sa, normal.y, -normal.x * sa + normal.z * ca);
        vec3 v0 = transpose(mat3(modelMatrix)) * ((modelMatrix * vec4(position, 1.)).xyz - cameraPosition); vV_ = vec3(v0.x * ca + v0.z * sa, v0.y, -v0.x * sa + v0.z * ca); vI = aI; vC_ = aC; }`);
    s.fragmentShader = `varying vec3 vQ, vN_, vV_, vC_; flat varying vec4 vI; uniform float uT, uNight; float glow_ = 0.; vec3 lamp_ = vec3(0.);
      float rh(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float rn(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(rh(vec3(i, 1.)), rh(vec3(i + vec2(1., 0.), 1.)), f.x), mix(rh(vec3(i + vec2(0., 1.), 1.)), rh(vec3(i + 1., 1.)), f.x), f.y); }\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float fh = vI.y, kind = vI.z; vec3 n = normalize(vN_), an = abs(n); vec2 uv = an.y > .6 ? vQ.xz : an.x > an.z ? vQ.zy : vQ.xy; float near_ = 1. - smoothstep(40., 160., length(vV_));
        float gr = rn(uv * 1.3) * .5 + rn(uv * 5.1) * .3 + rn(uv * 19.) * .2 * near_; vec3 raw = vC_ * (.62 + .72 * gr) * (1. - .35 * step(.8, rn(uv * 9.)) * near_); vec3 c = raw; float slab = 1.;
        if (kind < .5) { // a room behind the cut: follow the eye into it
          vec3 rs = vec3(4.6, fh, 5.4), q = vQ / rs; vec3 cell = floor(q), f = fract(q) * rs; float th = .34, wt = .13; bool inSlab = f.y < th || (an.y < .6 && (f.x < wt || f.z < wt) && rh(cell + 3.) > .3);
          if (!inSlab) { slab = 0.; vec3 d = normalize(vV_), lo = vec3(wt, th, wt), hi = rs; vec3 t3 = mix((lo - f) / min(d, -1e-4), (hi - f) / max(d, 1e-4), step(0., d)); t3 = mix(vec3(1e3), t3, step(1e-4, abs(d))); float t = max(0., min(t3.x, min(t3.y, t3.z))); vec3 h = f + d * t; float id = rh(cell), id2 = rh(cell + 7.7);
            vec3 paint = mix(vec3(.62, .60, .55), id < .3 ? vec3(.46, .52, .55) : id < .55 ? vec3(.60, .50, .38) : vec3(.70, .69, .66), .8); 
            if (t == t3.y) c = d.y < 0. ? (id2 < .5 ? vec3(.30, .20, .12) * (.8 + .4 * step(.5, fract(h.x * 3.2))) : vec3(.30, .32, .35) * (.85 + .3 * rn(h.xz * 9.))) : vec3(.66, .65, .62) * (.9 + .1 * step(.04, fract(h.x / 1.2)) * step(.04, fract(h.z / 1.2)));
            else { float along = t == t3.x ? h.z : h.x, w_ = t == t3.x ? rs.z : rs.x; c = paint * (.93 + .14 * rn(vec2(along, h.y) * 2.)); float dx = abs(along - w_ * (.3 + .4 * id2)); if (dx < .47 && h.y < 2.4 && id > .35) c = vec3(.20, .13, .08); else if (h.y < th + .12) c *= .5; else if (id2 > .6 && dx > .9 && dx < 1.7 && h.y > 1.5 && h.y < 2.3) c = mix(vec3(.12, .2, .28), vec3(.45, .3, .16), rh(cell + 1.3)); }
            float desk = step(.45, id2) * step(abs(h.x - rs.x * .62), .8) * step(abs(h.z - rs.z * .55), .45); if (t == t3.y && d.y < 0.) c = mix(c, vec3(.13, .10, .08), desk);
            float ao = smoothstep(0., .7, min(min(h.x - wt, rs.x - h.x), min(h.z - wt, rs.z - h.z)) + (t == t3.y ? .25 : .5)); c *= mix(.45, 1., ao) * exp(-t * .13) * .92; lamp_ = c * vec3(1., .82, .55) * step(.62, id) * uNight * .5;
          } else c = raw * mix(1., .8, step(f.y, .06)) + vec3(.05) * step(.93, rn(vec2(uv.x * 4., f.y * 9.)));
        }
        float age = uT - vI.w; if (vI.w > 0. && age < 26.) glow_ = exp(-age * .19) * (slab > .5 ? 1. : .16) * (.55 + .9 * rn(uv * 2.3 + 5.)); if (vI.w > 0.) c = mix(c, c * .28, .8 * slab); // burnt where the beam went
        diffuseColor.rgb = c; }`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += lamp_ + glow_ * mix(vec3(1.5, .16, .02), vec3(2.6, 1.3, .45), smoothstep(.55, 1.25, glow_));');
  };
  m.customProgramCacheKey = () => 'innards1'; return m;
}

let uid = 1;
class Chunk {
  constructor(R, pieces, o) {
    this.R = R; this.id = uid++; this.pieces = new Set(pieces); this.fixed = !!o.fixed; this.home = o.home; this.born = R.t; this.still = 0; this.pv = [0, 0, 0]; const A = R.api, p = o.p, q = o.q ?? { x: 0, y: 0, z: 0, w: 1 };
    this.body = R.phys.createRigidBody((this.fixed ? A.RigidBodyDesc.fixed() : A.RigidBodyDesc.dynamic().setLinearDamping(0.012).setAngularDamping(0.12).setCanSleep(true)).setTranslation(...p).setRotation(q)); this.body.userData = this;
    this.skin = new THREE.Mesh(new THREE.BufferGeometry(), this.home.mats ?? R.skinMat); this.inner = new THREE.Mesh(new THREE.BufferGeometry(), R.innerMat); this.mesh = new THREE.Group(); this.mesh.add(this.skin, this.inner); for (const m of this.mesh.children) { m.castShadow = m.receiveShadow = true; } R.group.add(this.mesh);
    try { for (const x of this.pieces) this.collide(x); this.weigh(); R.chunks.add(this); this.sync(); }
    catch (error) { // A partial collider allocation must not leave a body, mesh or stale work behind.
      R.chunks.delete(this); R.stale.delete(this); R.group.remove(this.mesh); this.skin.geometry.dispose(); this.inner.geometry.dispose();
      try { R.phys.removeRigidBody(this.body); } catch { /* keep the original allocation error */ }
      for (const x of this.pieces) { if (x.body === this) { x.body = null; x.col = null; } }
      throw error;
    }
  }
  collide(x) { x.body = this; const A = this.R.api, pts = M.hull(x.poly); let d = A.ColliderDesc.convexHull(pts); if (!d) { const s = x.poly; d = A.ColliderDesc.cuboid(...[0, 1, 2].map((k) => Math.max(0.05, (s.max[k] - s.min[k]) / 2))).setTranslation(...s.c); } if (this.home.sorts) d.setCollisionGroups(this.home.sorts); x.col = this.R.phys.createCollider(d.setDensity(this.home.frame.density).setFriction(0.72).setRestitution(0.03), this.body); }
  loosen(x) { if (x.col) { this.R.phys.removeCollider(x.col, true); x.col = null; } }
  drop(x) { this.pieces.delete(x); this.loosen(x); S.free(x); }
  /** After pieces were swapped for fragments: give the new ones a body, take it from the old. */
  mend(before) { for (const x of before) if (!this.pieces.has(x)) this.loosen(x); for (const x of this.pieces) if (x.body !== this || !x.col) this.collide(x); }
  weigh() { let v = 0, a = 0, b = 0, c = 0, r = 0; for (const x of this.pieces) { const w = x.poly.vol, q = x.poly.c; v += w; a += q[0] * w; b += q[1] * w; c += q[2] * w; } const k = v || 1; this.c = [a / k, b / k, c / k]; this.vol = v; this.mass = v * this.home.frame.density; for (const x of this.pieces) for (const f of x.poly.f) for (const p of f.p) r = Math.max(r, (p[0] - this.c[0]) ** 2 + (p[1] - this.c[1]) ** 2 + (p[2] - this.c[2]) ** 2); this.r = Math.sqrt(r); this.R.stale.add(this); }
  sync() { const p = this.body.translation(), q = this.body.rotation(); this.p = p; this.q = q; this.mesh.position.set(p.x, p.y, p.z); this.mesh.quaternion.set(q.x, q.y, q.z, q.w); this.wc = this.world(this.c); }
  local(p) { return qrot(qinv(this.q), [p[0] - this.p.x, p[1] - this.p.y, p[2] - this.p.z]); }
  localDir(d) { return qrot(qinv(this.q), d); }
  world(p) { const c = qrot(this.q, p); return [c[0] + this.p.x, c[1] + this.p.y, c[2] + this.p.z]; }
  speedAt(p) { const v = this.body.linvel(), w = this.body.angvel(), r = sub(p, this.wc); return [v.x + w.y * r[2] - w.z * r[1], v.y + w.z * r[0] - w.x * r[2], v.z + w.x * r[1] - w.y * r[0]]; }
  push(v, spin = 0) { if (this.fixed) return; const o = this.body.linvel(); this.body.setLinvel({ x: o.x + v[0], y: o.y + v[1], z: o.z + v[2] }, true); if (spin) { const w = this.body.angvel(); this.body.setAngvel({ x: w.x + rnd(-spin, spin), y: w.y + rnd(-spin, spin), z: w.z + rnd(-spin, spin) }, true); } }
  gone() { if (this.dead) return; this.dead = true; this.R.chunks.delete(this); this.R.stale.delete(this); this.R.group.remove(this.mesh); this.skin.geometry.dispose(); this.inner.geometry.dispose(); this.R.phys.removeRigidBody(this.body); }
  paint() {
    if (this.dead) return; const H = this.home; if (H.paint) return this._paintParts(); if (H.mats) return this._paintModel();
    const O = H.o, P = [], N = [], C = [], B = [], W = [], Rp = [], T = []; const p2 = [], n2 = [], Q = [], I = [], C2 = [];
    for (const x of this.pieces) {
      for (const f of x.skin) for (let i = 1; i + 1 < f.p.length; i++) for (const v of [f.p[0], f.p[i], f.p[i + 1]]) { P.push(v[0], v[1], v[2]); N.push(...f.n); C.push(...f.c); B.push(...f.b); W.push(v[3], f.w[0], f.w[1], f.w[2]); Rp.push(v[0] + O[0], v[1] + O[1], v[2] + O[2]); T.push(H.t[0], H.t[1]); }
      const solid = x.poly.vol < 9 || x.rubble ? 1 : 0; for (const f of x.poly.f) { if (f.k === M.OUT || !S.open(x, f)) continue; for (let i = 1; i + 1 < f.p.length; i++) for (const v of [f.p[0], f.p[i], f.p[i + 1]]) { p2.push(v[0], v[1], v[2]); n2.push(...f.n); Q.push(v[0], v[1], v[2], H.ang); I.push(0, H.floor, solid, f.h ?? 0); C2.push(...H.frame.rubble); } }
      if (H.bars && x.gen > 0) bars(x, p2, n2, Q, I, C2, H);
    }
    const put = (mesh, L) => { const g = new THREE.BufferGeometry(); for (const [n, a, k] of L) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...this.c), this.r + 2); mesh.geometry.dispose(); mesh.geometry = g; mesh.visible = L[0][1].length > 0; };
    put(this.skin, [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['aBH', B, 3], ['aWL', W, 4], ['aR', Rp, 3], ['aT', T, 2]]); put(this.inner, [['position', p2, 3], ['normal', n2, 3], ['aQ', Q, 4], ['aI', I, 4], ['aC', C2, 3]]);
  }
}
/** A landmark wears the materials of its own model. */
Chunk.prototype._paintModel = function () {
  const H = this.home, by = H.mats.map(() => []), P = [], N = [], T = []; for (const x of this.pieces) for (const f of x.skin) by[f.m].push(f); const g = new THREE.BufferGeometry(); by.forEach((list, m) => { const a = P.length / 3; for (const f of list) for (let i = 1; i + 1 < f.p.length; i++) for (const v of [f.p[0], f.p[i], f.p[i + 1]]) { P.push(v[0], v[1], v[2]); N.push(...f.n); T.push(v[3], v[4] ?? 0); } if (P.length / 3 > a) g.addGroup(a, P.length / 3 - a, m); });
  const ball = () => new THREE.Sphere(new THREE.Vector3(...this.c), this.r + 6), set = (g, n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); set(g, 'position', P, 3); set(g, 'normal', N, 3); set(g, 'uv', T, 2); g.boundingSphere = ball(); this.skin.geometry.dispose(); this.skin.geometry = g; this.skin.visible = P.length > 0;
  const p2 = [], n2 = [], Q = [], I = [], C2 = []; if (!H.hollow) for (const x of this.pieces) for (const f of x.poly.f) { if (f.k === M.OUT || !S.open(x, f)) continue; for (let i = 1; i + 1 < f.p.length; i++) for (const v of [f.p[0], f.p[i], f.p[i + 1]]) { p2.push(v[0], v[1], v[2]); n2.push(...f.n); Q.push(v[0], v[1], v[2], H.ang); I.push(0, H.floor, 1, f.h ?? 0); C2.push(...H.frame.rubble); } }
  const q = new THREE.BufferGeometry(); set(q, 'position', p2, 3); set(q, 'normal', n2, 3); set(q, 'aQ', Q, 4); set(q, 'aI', I, 4); set(q, 'aC', C2, 3); q.boundingSphere = ball(); this.inner.geometry.dispose(); this.inner.geometry = q; this.inner.visible = p2.length > 0;
};
/** A piece of bridge keeps the road markings, kerbs and paint it was drawn with: corners carry [x, y, z, colour x 3, road paint x 4]. */
Chunk.prototype._paintParts = function () {
  const H = this.home, by = H.mats.map(() => []), P = [], N = [], C = [], T = []; for (const x of this.pieces) for (const f of x.skin) by[f.m].push(f); const g = new THREE.BufferGeometry(); by.forEach((list, m) => { const a = P.length / 3; for (const f of list) for (let i = 1; i + 1 < f.p.length; i++) for (const v of [f.p[0], f.p[i], f.p[i + 1]]) { P.push(v[0], v[1], v[2]); N.push(...f.n); C.push(v[3], v[4], v[5]); T.push(v[6], v[7], v[8], v[9]); } if (P.length / 3 > a) g.addGroup(a, P.length / 3 - a, m); });
  const ball = () => new THREE.Sphere(new THREE.Vector3(...this.c), this.r + 12), set = (g, n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); set(g, 'position', P, 3); set(g, 'normal', N, 3); set(g, 'color', C, 3); set(g, 'aRoadPaint', T, 4); g.boundingSphere = ball(); this.skin.geometry.dispose(); this.skin.geometry = g; this.skin.visible = P.length > 0;
  const p2 = [], n2 = [], Q = [], I = [], C2 = []; for (const x of this.pieces) { for (const f of x.poly.f) { if (f.k === M.OUT || !S.open(x, f)) continue; for (let i = 1; i + 1 < f.p.length; i++) for (const v of [f.p[0], f.p[i], f.p[i + 1]]) { p2.push(v[0], v[1], v[2]); n2.push(...f.n); Q.push(v[0], v[1], v[2], H.ang); I.push(0, H.floor, 1, f.h ?? 0); C2.push(...H.frame.rubble); } } if (H.bars) bars(x, p2, n2, Q, I, C2, H); }
  const q = new THREE.BufferGeometry(); set(q, 'position', p2, 3); set(q, 'normal', n2, 3); set(q, 'aQ', Q, 4); set(q, 'aI', I, 4); set(q, 'aC', C2, 3); q.boundingSphere = ball(); this.inner.geometry.dispose(); this.inner.geometry = q; this.inner.visible = p2.length > 0;
};
/** Steel in the concrete: bars and beams that stay in a broken face, bent the way it was torn and sagging under their own weight. The same bars every time, from the piece's number. */
function bars(x, P, N, Q, I, C, H) {
  let s = (x.id * 48271) % 2147483647; const r = () => (s = (s * 48271) % 2147483647) / 2147483647, steel = H.steel; let left = steel ? 3 : 4;
  for (const f of x.poly.f) { if (f.k === M.OUT || left <= 0 || Math.abs(f.n[1]) > 0.93 || !S.open(x, f)) continue; const a = f.area ??= M.faceArea(f), n = Math.min(left, Math.round(a / (steel ? 14 : 5) + r() * 0.7)); left -= n; const m = f.p.reduce((t, p) => [t[0] + p[0] / f.p.length, t[1] + p[1] / f.p.length, t[2] + p[2] / f.p.length], [0, 0, 0]);
    for (let k = 0; k < n; k++) { const q = f.p[Math.floor(r() * f.p.length)], t = 0.25 + 0.6 * r(), o = [0, 1, 2].map((j) => m[j] + (q[j] - m[j]) * t), big = steel && r() < 0.6, L = big ? 0.7 + r() * 1.7 : 0.4 + r() * 0.9, w = big ? 0.1 : 0.018, sag = (0.05 + r() * r() * 0.7) * L * (f.h ? 1.8 : 1), sx = (r() - 0.5) * L * 0.5, pts = []; const side = norm(cross(f.n, [0, 1, 0.001]));
      for (let j = 0; j <= 4; j++) { const u = j / 4; pts.push([o[0] + f.n[0] * L * (u - 0.25 * u * u) + side[0] * sx * u * u, o[1] + f.n[1] * L * u - sag * u * u * u + (r() - 0.5) * 0.03, o[2] + f.n[2] * L * (u - 0.25 * u * u) + side[2] * sx * u * u]); }
      for (let j = 0; j < 4; j++) { const A = pts[j], B = pts[j + 1]; for (const [ux, uy] of big ? [[1, 0], [0, 1.5]] : [[1, 0], [0, 1]]) { const e = [side[0] * w * ux, w * uy, side[2] * w * ux], nn = uy ? side : [0, 1, 0]; for (const dir of [1, -1]) { const V = dir > 0 ? [[A, -1], [A, 1], [B, 1], [A, -1], [B, 1], [B, -1]] : [[A, -1], [B, 1], [A, 1], [A, -1], [B, -1], [B, 1]]; for (const [b, g] of V) { P.push(b[0] + e[0] * g, b[1] + e[1] * g, b[2] + e[2] * g); N.push(nn[0] * dir, nn[1] * dir, nn[2] * dir); Q.push(b[0], b[1], b[2], 0); I.push(0, 3.4, 1, f.h && j < 2 ? f.h : 0); C.push(...(big ? [0.2, 0.15, 0.13] : [0.16, 0.1, 0.075])); } } } } } }
}

export class Ruins {
  constructor(deps) {
    Object.assign(this, deps); const low = this.low; this.max = low ? 70 : 170; this.cap = low ? 90 : 170; this.live = low ? 4 : 9; this.chunks = new Set(); this.homes = new Map(); this.stale = new Set(); this.t = 0.001; this.acc = 0; this.group = new THREE.Group(); this.group.name = 'Ruins'; this.scene.add(this.group);
    this.near = new Map(); this.stats = { cuts: 0, tunnels: 0, fell: 0, broke: 0, ms: 0 }; this.cool = new Map(); this.scars = new Scars(this.scene, low); this._probeT = 0; this.rays = new Set();
  }
  get ready() { return !!this.api; }
  async start(source) { if (this.api || this._starting) return this._starting; return this._starting = (async () => { try { const { start } = await import('../vendor/rapier/rapier.js'); const z = await source(); this.api = await start(await inflate(z)); this.phys = new this.api.World({ x: 0, y: -G, z: 0 }); this.phys.timestep = 1 / 60; this.skinMat = ruinSkin(this.city); this.innerMat = innards(this.city.sharedNight); } catch (e) { this.api = null; this.failed = String(e?.message ?? e); } })(); }
  /** Everything a first blow needs, made ready beforehand: practice on a building nobody sees, and one speck of each new surface for the renderer to prepare. */
  rehearse() {
    if (!this.ready || this._ready2) return null; this._ready2 = true; const sq = [[-14, -9], [14, -9], [14, 9], [-14, 9]]; for (let k = 0; k < 3; k++) { const g = new Set(S.blocks({ poly: sq, ha: 14, hb: 9, cos: 1, sin: 0, h: 40, cap: 60 })), was = S.loads(g, 290); S.carve(g, [-14, 20, 0], 3); S.failing(S.loads(g, 290, was), was, 2.8); for (const x of g) for (const f of x.poly.f) S.open(x, f); }
    const g = new THREE.BufferGeometry(), at = (n, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(new Float32Array(k * 3), k)); for (const [n, k] of [['position', 3], ['normal', 3], ['color', 3], ['aBH', 3], ['aWL', 4], ['aR', 3], ['aT', 2], ['aQ', 4], ['aI', 4], ['aC', 3], ['aA', 2]]) at(n, k);
    const G = new THREE.Group(); for (const m of [this.skinMat, this.innerMat, this.scars.mesh.material, ...(this.extra ?? [])]) { const s = new THREE.Mesh(g, m); s.frustumCulled = false; s.receiveShadow = true; G.add(s); } return G;
  }
  clear() { for (const q of this.pins ?? []) this.phys.removeRigidBody(q.a); this.pins = []; this.waiting?.clear(); for (const c of [...this.chunks]) c.gone(); for (const b of this.near.values()) this.phys.removeRigidBody(b.body); this.near.clear(); for (const h of new Set(this.homes.values())) if (!h.broken && this.index.valid[h.i]) h.show(); this.homes.clear(); if (this.field) { this.phys.removeRigidBody(this.field.body); this.field = null; } this.scars.clear(); this.rays.clear(); }
  /** The hurt building's body, made on the spot if it was whole. Null when this one cannot be turned into matter. */
  open(i) { try { return this._open(i); } catch (error) { this.stats.openFailed = (this.stats.openFailed || 0) + 1; this.liftError = String(error?.message ?? error).slice(0, 180); return null; } } // out of physics memory: the building keeps standing, the game keeps running
  _open(i) {
    let had = this.homes.get(i); if (had && had.vo !== this.index.vo[i]) { this.homes.delete(i); had = null; } /* the slot belongs to another building now */ if (had) return had.main && !had.main.dead ? had : null; const I = this.index; if (!this.ready || !I.alive[i] || !I.valid[i] || new Set(this.homes.values()).size >= this.live && !this._retire()) return null;
    const own = this.modelOf?.(i) ?? null; if (own) return this._openModel(i, own);
    const f = footprintOBB(I, i), bot = I.bot[i], h = I.top[i] - bot; if (!(h > 1.5) || !(Math.min(f.ha, f.hb) > 0.8) || Math.max(f.ha, f.hb) > 420) return null;
    const src = this.city.trianglesOf(i), o = [f.cx, bot, f.cz], faces = []; let top = h; if (!src) return null;
    for (let t = 0; t + 2 < src.n; t += 3) { const v = [0, 1, 2].map((k) => { const j = 3 * (t + k); return [src.pos[j] + src.off.x - o[0], src.pos[j + 1] + src.off.y - o[1], src.pos[j + 2] + src.off.z - o[2], src.wl ? src.wl[4 * (t + k)] : 0]; }), a = cross(sub(v[1], v[0]), sub(v[2], v[0])); if (Math.hypot(...a) < 1e-6) continue; const L = t + 2; top = Math.max(top, v[0][1], v[1][1], v[2][1]);
      faces.push({ p: v, n: norm(a), c: [0, 1, 2].map((k) => src.col[3 * L + k] / 255), b: [src.bh[3 * L], src.bh[3 * L + 1], src.bh[3 * L + 2]], w: src.wl ? [src.wl[4 * L + 1], src.wl[4 * L + 2], src.wl[4 * L + 3]] : [0, 7, 0] }); }
    const ground = this.groundAt(f.cx, f.cz), floating = bot > ground + 3 && ![[0, 0], [f.ha * 0.6, 0], [-f.ha * 0.6, 0]].some(([u, v]) => bot <= this.groundAt(f.cx + u * Math.cos(f.ang) - v * Math.sin(f.ang), f.cz + u * Math.sin(f.ang) + v * Math.cos(f.ang)) + 3), cos = Math.cos(f.ang), sin = Math.sin(f.ang);
    const P = S.blocks({ poly: f.poly, ha: f.ha, hb: f.hb, cos, sin, h: top, skin: faces, cap: this.cap, least: h < 14 ? 4.5 : 8, roof: (u, v) => { const y = I.roofAt(i, f.cx + u * cos - v * sin, f.cz + u * sin + v * cos); return Number.isFinite(y) ? y - bot : 0; } }); if (!P.length) return null;
    const kind = S.frameOf(h), H = { i, o, t: [src.off.x, src.off.z], ang: f.ang, h, floor: h > 24 ? 3.6 : 3.1, frame: S.FRAMES[kind], kind, bars: kind !== 'brick', steel: kind === 'steel', broken: false, vo: I.vo[i], mats: null, veil: () => this.city.veil(i), show: () => this.city.show(i), key: this.city.meshOf(i), at: this.t, floating, hits: 0 };
    // Commit the replacement only after its rigid body and mesh exist.
    H.main = new Chunk(this, P, { fixed: true, home: H, p: o });
    try { H.vol = H.main.vol; H.load = S.loads(H.main.pieces, H.frame.density); H.veil(); this._unnear(i); }
    catch (error) { H.main.gone(); H.show(); throw error; }
    this.homes.set(i, H); return H;
  }
  /** A landmark becomes one body of matter: all its parts, holding on to each other where they rest on one another. */
  _openModel(i, own) {
    const I = this.index, all = [], a = 4 * i, o = [(I.bb[a] + I.bb[a + 2]) / 2, own.ground, (I.bb[a + 1] + I.bb[a + 3]) / 2], each = Math.max(5, Math.floor(this.cap * 1.3 / own.parts.length)); let H0 = 0;
    for (const P of own.parts) { const f = footprintOBB(I, P.i), bot = Math.max(I.bot[P.i], own.ground - 0.5), h = I.top[P.i] - bot, dx = f.cx - o[0], dy = bot - o[1], dz = f.cz - o[2]; if (!(h > 0.1)) continue; H0 = Math.max(H0, dy + h); const faces = [];
      for (let t = 0; t + 2 < P.n; t += 3) { const v = [0, 1, 2].map((k) => { const j = 3 * (t + k); return [P.pos[j] - f.cx, P.pos[j + 1] - bot, P.pos[j + 2] - f.cz, P.uv[2 * (t + k)], P.uv[2 * (t + k) + 1]]; }), c = cross(sub(v[1], v[0]), sub(v[2], v[0])); if (Math.hypot(...c) > 1e-7) faces.push({ p: v, n: norm(c), m: P.mat[t] }); }
      const low = dy < 3, B = S.blocks({ poly: f.poly, ha: f.ha, hb: f.hb, cos: Math.cos(f.ang), sin: Math.sin(f.ang), h, skin: faces, cap: each, least: clamp(Math.min(f.ha, f.hb), 1.5, 8), floating: !low }); for (const x of B) { x.poly = M.map(x.poly, (p) => [p[0] + dx, p[1] + dy, p[2] + dz], (n) => n); x.skin = x.skin.map((s) => ({ ...s, p: s.p.map((p) => [p[0] + dx, p[1] + dy, p[2] + dz, p[3], p[4]]) })); x.part = P.i; all.push(x); } }
    if (!all.length) return null; { // a figure drawn as one mesh over several blocks: each bit of it goes with the block it is next to
      const boxes = new Map(); for (const x of all) { const b = boxes.get(x.part) ?? [1e9, -1e9]; b[0] = Math.min(b[0], x.poly.min[1]); b[1] = Math.max(b[1], x.poly.max[1]); boxes.set(x.part, b); } const pool = []; for (const x of all) { const b = boxes.get(x.part), stay = []; for (const s of x.skin) { let y = 0; for (const p of s.p) y += p[1] / s.p.length; if (y > b[1] + 1.5 || y < b[0] - 1.5) pool.push([s, s.p[0]]); else stay.push(s); } x.skin = stay; }
      for (const [s, p] of pool) { let best = all[0], bd = 1e9; for (const x of all) { let d = 0; for (let k = 0; k < 3; k++) d += Math.max(0, x.poly.min[k] - p[k], p[k] - x.poly.max[k]) ** 2; if (d < bd) { bd = d; best = x; } } best.skin.push(s); } }
    S.bond(all, all); // models leave small gaps: a part that touches nothing below hangs on to the nearest piece that is there
    for (let round = 0; round < 40; round++) { const loose = S.islands(new Set(all)).filter((g) => !g.some((x) => x.anchor)); if (!loose.length) break; const g = loose[0], mine = new Set(g); let best = null, bd = 1e9; for (const x of g) for (const y of all) { if (mine.has(y)) continue; let d = 0; for (let k = 0; k < 3; k++) d += Math.max(0, x.poly.min[k] - y.poly.max[k], y.poly.min[k] - x.poly.max[k]) ** 2; if (d < bd) { bd = d; best = [x, y]; } } if (!best) { for (const x of g) x.anchor = true; break; } best[0].bonds.add(best[1]); best[1].bonds.add(best[0]); }
    const frame = own.hollow ? { ...S.FRAMES.steel, density: 60, hold: 5 } : S.FRAMES.concrete, H = { i, o, t: [0, 0], ang: 0, h: H0, floor: 4, frame, kind: 'model', bars: false, steel: false, broken: false, vo: I.vo[i], mats: own.mats, hollow: own.hollow, veil: own.veil, show: own.show, key: null, at: this.t, floating: false, hits: 0, parts: new Map(own.parts.map((p) => [p.i, 0])) };
    for (const x of all) H.parts.set(x.part, (H.parts.get(x.part) || 0) + x.poly.vol); H.main = new Chunk(this, all, { fixed: true, home: H, p: o });
    try { H.vol = H.main.vol; H.load = S.loads(H.main.pieces, frame.density); H.veil(); } catch (error) { H.main.gone(); H.show(); throw error; }
    for (const q of H.parts.keys()) { this.homes.set(q, H); this._unnear(q); } return H;
  }
  /** Tell the game which parts of a landmark are no longer there. */
  _partsGone(H) { const left = new Map(); if (H.main && !H.main.dead) for (const x of H.main.pieces) left.set(x.part, (left.get(x.part) || 0) + x.poly.vol); for (const [q, v] of H.parts) if (this.index.alive[q] && (left.get(q) || 0) < v * 0.55) { H.broken = true; const was = this._telling; this._telling = q; try { this.damage.collapse(q, null, null); } finally { this._telling = was; } } }
  _retire() { let best = null; for (const h of this.homes.values()) if (!h.broken && h.hits < 2 && this.t - h.at > 20 && (!best || h.at < best.at)) best = h; if (!best) { for (const h of this.homes.values()) if (h.broken && this.t - h.at > 25 && (!best || h.at < best.at)) best = h; } if (!best) return false; this.forget(best); return true; }
  /** Let go of a building: whole again if it was only scratched, otherwise its remains stay as scenery without weight. */
  _unlist(H) { this.homes.delete(H.i); if (H.parts) for (const q of H.parts.keys()) if (this.homes.get(q) === H) this.homes.delete(q); }
  forget(H) { this._unlist(H); if (!H.broken) { H.main?.gone(); if (this.index.valid[H.i]) H.show(); } else if (H.main && !H.main.dead) { H.main.resting = true; } }

  /** After damage: what is no longer held up comes loose as its own body. kick(chunk) gives it a velocity. */
  settle(c, loose, kick) {
    if (c.dead) return []; const H = c.home, made = []; for (const x of loose) S.free(x);
    if (c.fixed && H.load) { const rest = new Set([...c.pieces].filter((x) => !loose.has(x))), l = rest.size ? S.failing(S.loads(rest, H.frame.density, H.load), H.load, H.frame.hold) : null; if (l) { const a = rnd(0, 6.28), lean = rnd(0.12, 0.3), ox = l.cx - (l.b[0] + l.b[2]) / 2, oz = l.cz - (l.b[1] + l.b[3]) / 2, ol = Math.hypot(ox, oz), dx = ol > 0.6 ? ox / ol : Math.cos(a), dz = ol > 0.6 ? oz / ol : Math.sin(a), n = norm([dx * lean, 1, dz * lean]); S.shear(rest, n, dot(n, [(l.b[0] + l.b[2]) / 2, l.y, (l.b[1] + l.b[3]) / 2])); this.stats.load = (this.stats.load || 0) + 1; this.fx?.emit('dust', c.world([l.cx, l.y, l.cz]), 30, [0, 1, 0], 8); } }
    const groups = S.islands(c.pieces); const stay = c.fixed ? null : groups.reduce((a, b) => (b.length > a.length ? b : a), groups[0]); let out = 0;
    for (const g of groups) {
      if (c.fixed ? g.some((x) => x.anchor) && !(g.length === 1 && loose.has(g[0])) : g === stay) continue; const v = S.volume(g), full = this.chunks.size / this.max; out += v;
      if (v < (full > 1.15 ? 14 : full > 0.8 ? 3 : 0.3)) { for (const x of g) { const p = c.world(x.poly.c); this._bits(p, Math.min(3, 1 + x.poly.vol), c.fixed ? [0, 0, 0] : c.speedAt(p)); c.drop(x); } continue; } // crumbs, sooner when the air is already full
      const at = c.world(g[0].poly.c), sp = c.fixed ? [0, 0, 0] : c.speedAt(at), w = c.body.angvel(); for (const x of g) { c.pieces.delete(x); c.loosen(x); x.anchor = false; } const n = new Chunk(this, g, { p: [c.p.x, c.p.y, c.p.z], q: c.q, home: H }); n.body.setLinvel({ x: sp[0], y: sp[1], z: sp[2] }, true); if (!c.fixed) n.body.setAngvel(w, true); n.pv = sp; const k = kick?.(n); if (k) n.push(k, clamp(3 / (n.r + 0.4), 0.02, 3)); made.push(n);
    }
    if (!c.pieces.size) c.gone(); else c.weigh();
    if (c.fixed && H.parts) { this._partsGone(H); return made; }
    if (c.fixed && !H.broken && (c.dead || (H.out = (H.out || 0) + out) > H.vol * 0.12)) this._broke(H, made);
    return made;
  }
  /** Too much is gone for it to go on being a building: the rest of the game is told it fell. */
  _broke(H, made) { H.broken = true; this.stats.broke++; const big = made.reduce((a, b) => (!a || b.vol > a.vol ? b : a), null), c = big?.wc ?? H.o; if (this.index.alive[H.i]) { this._telling = H.i; try { this.damage.collapse(H.i, c, big ? big.body.linvel() && [0, 0, 0] : null); } finally { this._telling = -1; } } }
  /** Called when the damage model says a building falls. Returns how many pieces came of it, 0 if it must fall the old way. */
  fell(i, hit = {}) {
    if (this._telling === i) return 1; { const L = this.homes.get(i); if (L?.parts && (!hit.point || !L.main || L.main.dead)) return 1; } const H = this.open(i); if (!H) return 0; const c = H.main, f = this.index, push = hit.push || [0, 0, 0], pl = Math.hypot(push[0], push[2]), dir = pl > 0.5 ? [push[0] / pl, 0, push[2] / pl] : [Math.cos(i * 2.4), 0, Math.sin(i * 2.4)]; H.broken = true;
    if (H.floating) { const g = [...c.pieces]; for (const x of g) x.anchor = false; this.settle(c, new Set(), () => [dir[0] * 0.6, 0, dir[2] * 0.6]); return Math.max(1, this.chunks.size); }
    const y = clamp(hit.point ? hit.point[1] - H.o[1] : H.h * 0.3, Math.min(3, H.h * 0.4), Math.max(H.h * 0.6, H.h - 14)), at = hit.point ? [hit.point[0] - H.o[0], y, hit.point[2] - H.o[2]] : [0, y, 0], before = [...c.pieces], r = clamp(Math.cbrt(H.vol) * 0.24, 2.2, this.low ? 6.5 : 8.5);
    const loose = S.carve(c.pieces, at, r, { budget: this.low ? 34 : 70 }); // the wound, then the break runs from it across the building, leaning the way it was hit
    // A building that fails loses a wedge of its frame: crushed on the side it is going to fall toward, still hinged on the other. What stands above swings down into the gap.
    let near = 1e9, far = -1e9; for (const x of c.pieces) for (const q of [x.poly.min, x.poly.max]) { const t = q[0] * dir[0] + q[2] * dir[2]; near = Math.min(near, t); far = Math.max(far, t); } const span = far - near, hinge = near + span * rnd(0.12, 0.3), open = clamp(span * rnd(0.2, 0.3), 2.5, Math.min(11, H.h * 0.35)), a = Math.atan2(open, far - hinge), foot = [dir[0] * hinge, y, dir[2] * hinge], flat = [0, 1, 0], up = [-dir[0] * Math.sin(a), Math.cos(a), -dir[2] * Math.sin(a)], y0 = y, yu = dot(up, foot);
    for (const x of [...c.pieces]) if (!loose.has(x) && x.poly.min[1] < y0 - 0.2 && x.poly.max[1] > y0 + 0.2) S.slice(c.pieces, x, flat, y0, M.INNER); for (const x of [...c.pieces]) if (!loose.has(x) && x.poly.max[1] > y0) S.slice(c.pieces, x, up, yu, M.INNER);
    let q = this.low ? 7 : 16; for (const x of [...c.pieces]) { if (loose.has(x) || x.poly.c[1] < y0 || dot(up, x.poly.c) > yu) continue; if (x.poly.c[0] * dir[0] + x.poly.c[2] * dir[2] < hinge) continue; const f = x.poly.vol > 20 && q-- > 0 ? S.shatter(c.pieces, x, 6, null, 1) : [x]; for (const g of f) { if (Math.random() < 0.55) { this._bits(c.world(g.poly.c), 1, [dir[0] * 4, 0, dir[2] * 4]); S.free(g); c.pieces.delete(g); } else loose.add(g); } }
    for (const x of c.pieces) if (x.poly.c[1] > y0) for (const b of [...x.bonds]) if (b.poly.c[1] <= y0) { x.bonds.delete(b); b.bonds.delete(x); } c.mend(before);
    const sp = Math.min(pl, 60), made = this.settle(c, loose, (k) => { const far = clamp((k.wc[1] - H.o[1] - y) / 30, 0, 1), s = clamp(sp * 2e4 / Math.sqrt(k.mass), 0, sp * 0.4); return [dir[0] * (s + 0.5 + far), 0, dir[2] * (s + 0.5 + far)]; });
    for (const m of made) if (m.r > 9) { const w = clamp(0.05 + sp / 500, 0.05, 0.2); m.slick = this.t + 4; for (const x of m.pieces) x.col?.setFriction(0.3); m.body.setAngvel({ x: dir[2] * w, y: 0, z: -dir[0] * w }, true); } this.stats.fell++; this.glass?.(c.world(at), 24 + r * 2); return Math.max(1, made.length);
  }
  /** Carve a hole where something hard went through: at world point p, radius r, moving with velocity v. */
  tunnel(i, p, r, v) {
    const H = this.open(i); if (!H) return false; H.at = this.t; H.hits++; this._carve(H.main, p, r, v); this.stats.tunnels++; return true;
  }
  _carve(c, p, r, v) {
    if (c.dead) return; const before = [...c.pieces], loose = S.carve(c.pieces, c.local(p), r, { budget: this.low ? 24 : 46 }); if (!loose.size) return; c.mend(before); const sp = Math.hypot(...v) || 1, u = v.map((x) => x / sp);
    this.settle(c, loose, (n) => { const o = sub(n.wc, p), l = Math.hypot(...o) || 1, k = clamp(9e3 / Math.sqrt(n.mass * 40 + 1), 0.05, 1) * Math.min(sp, 160) * 0.16; return [u[0] * k + (o[0] / l) * k * 0.55, u[1] * k + (o[1] / l) * k * 0.4 + k * 0.12, u[2] * k + (o[2] / l) * k * 0.55]; }); this.glass?.(p, r * 4.5);
    this.fx?.emit('dust', p, 5, [u[0] * 5, 1, u[2] * 5], 1 + r * 0.7); if (!c.dead && !c.fixed) c.push(v.map((x) => x * clamp(4e4 / c.mass, 0, 0.3)), 0.3);
  }

  /* ---------- heat vision: a line that cuts exactly where it went ---------- */
  /** The nearest loose or broken piece on a ray, for aiming. */
  ray(o, d, range) { if (!this.ready || !this.chunks.size) return null; const h = this.phys.castRayAndGetNormal(new this.api.Ray({ x: o[0], y: o[1], z: o[2] }, { x: d[0], y: d[1], z: d[2] }), range, true, undefined, undefined, undefined, undefined, (k) => { const u = k.parent()?.userData; return u instanceof Chunk && (u.home.broken || !u.fixed); }); if (!h) return null; const t = h.timeOfImpact; return { kind: 'ruin', t, point: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], normal: [h.normal.x, h.normal.y, h.normal.z], chunk: h.collider.parent().userData }; }
  /** Every frame the beam burns: o eye, d direction, hit what it struck. */
  beam(o, d, hit, dt, reach = 900) {
    this._beam = this.t; if (hit?.point && hit.kind !== 'body' && hit.kind !== 'foliage') this.scars.trace(hit.point, hit.normal ?? [0, 1, 0], this.t); if (!this.ready) return;
    if (hit?.kind === 'building') { this._dwell = this._dwellAt === hit.id ? this._dwell + dt : dt; this._dwellAt = hit.id; if (this._dwell > 0.15) { const H = this.open(hit.id); if (H) H.at = this.t; } }
    if (!hit) reach = 0; const end = hit ? Math.min(reach, (hit.t ?? Math.hypot(...sub(hit.point, o))) + 85) : 0; this._mark = (this._mark || 0) + 1;
    const only = hit?.kind === 'building' ? this.homes.get(hit.id) : hit?.kind === 'ruin' ? hit.chunk.home : null; // it goes right through what it strikes, not through the whole street behind
    for (const c of [...this.chunks]) { if (c.home !== only) continue; const w = sub(c.wc, o), t = dot(w, d); if (t < -c.r || t > end + c.r || dot(w, w) - t * t > c.r * c.r) continue; const lo = c.local(o), ld = c.localDir(d);
      for (const x of c.pieces) { const s = M.through(x.poly, lo, ld); if (!s || s[0] > end || s[1] - s[0] < 0.02) continue; const m = (s[0] + s[1]) / 2, p = [lo[0] + ld[0] * m, lo[1] + ld[1] * m, lo[2] + ld[2] * m]; if (!x.ray) { x.ray = { a: p, d0: ld }; this.rays.add(x); } x.ray.b = p; x.ray.d1 = ld; x.ray.mark = this._mark; } }
    this._cutDone(false);
  }
  _cutDone(all) { // pieces the beam has crossed and left are cut along the way it took
    if (!this.rays.size) return; const by = new Map(); for (const x of this.rays) { if (!x.ray || !x.body || x.body.dead || !x.body.pieces.has(x)) { this.rays.delete(x); continue; } if (!all && x.ray.mark === this._mark) continue; this.rays.delete(x); const q = by.get(x.body) ?? []; q.push(x); by.set(x.body, q); }
    let n0 = 0; for (const [c, list] of by) { const before = [...c.pieces], cuts = []; for (const x of list) { const { a, b, d0, d1 } = x.ray; x.ray = null; const w = sub(b, a), dm = norm([d0[0] + d1[0], d0[1] + d1[1], d0[2] + d1[2]]), side = sub(w, dm.map((v) => v * dot(w, dm))), wide = Math.hypot(...side), size = Math.cbrt(x.poly.vol); if (wide < size * 0.32) continue; const n = norm(cross(side, dm)), d = dot(n, a); const f = S.slice(c.pieces, x, n, d, M.CUT, this.t); if (f.length > 1) { cuts.push([n, d, x.poly.c, size * 1.4]); n0++; } }
      if (!cuts.length) continue; for (const k of cuts) S.part(c.pieces, ...k); c.mend(before); c.home.hits++; c.home.at = this.t; const made = this.settle(c, new Set(), (k) => { const n = cuts[0][0]; const s = n[1] < 0 ? -1 : 1, sl = [-n[0] * s, 0, -n[2] * s], l = Math.hypot(...sl); return l > 0.02 ? [-(sl[0] / l) * 1.3, 0, -(sl[2] / l) * 1.3] : [rnd(-0.3, 0.3), 0, rnd(-0.3, 0.3)]; });
      for (const m of made) if (m.vol > 6) for (const x of m.pieces) if (x.col) { x.col.setFriction(0.012); x.col.setFrictionCombineRule(this.api.CoefficientCombineRule.Min); m.slick = this.t + 7; } } // a fresh cut is smooth: a heavy top slides down it
    this.stats.cuts += n0;
  }

  /* ---------- time ---------- */
  update(dt, hero) {
    this.t += dt; RUIN_TIME.value = this.t; this.scars.update(this.t); if (!this.ready) return; if (this._beam !== undefined && this.t - this._beam > 0.12) { this._beam = undefined; this._dwell = 0; this._cutDone(true); }
    for (const H of new Set(this.homes.values())) { if (!this.index.valid[H.i] || H.vo !== this.index.vo[H.i]) { if (!H.broken) { H.main?.gone(); this._unlist(H); } else if (hero && Math.hypot(H.o[0] - hero.x, H.o[2] - hero.z) > 2500) this._unlist(H); } else if (!H.broken) { const k = this.city.meshOf(H.i); if (k && k !== H.key) { H.key = k; this.city.veil(H.i); } if (hero && Math.hypot(H.o[0] - hero.x, H.o[2] - hero.z) > 900 && this.t - H.at > 20) this.forget(H); } }
    this._spans(); this.awake = 0; for (const c of this.chunks) if (!c.fixed && !c.body.isSleeping()) this.awake++; if (hero) this._hero(hero, dt);
    if (this.awake) { if ((this._probeT -= dt) <= 0) { this._probeT = 0.4; this._around(); } const t0 = performance.now(); this.acc = Math.min(this.acc + dt, 3 / 60); while (this.acc >= 1 / 60) { this.acc -= 1 / 60; this._sub(); if (performance.now() - t0 > (this.low ? 9 : 12)) { this.acc = 0; break; } } this.stats.ms = performance.now() - t0; } // too much at once runs in slow motion instead of stopping the picture
    if (this.stale.size) { let k = this.low ? 6 : 14; for (const c of this.stale) { c.paint(); this.stale.delete(c); if (--k <= 0) break; } } this._tidy(hero);
  }
  _sub() {
    for (const c of this.chunks) if (!c.fixed && !c.body.isSleeping()) { const v = c.body.linvel(); c.pv = [v.x, v.y, v.z]; } this.phys.step(); const land = [];
    for (const c of this.chunks) { if (c.fixed || c.body.isSleeping()) continue; c.sync(); if (this.water) this._wet(c); const v = c.body.linvel(), w = c.body.angvel(), dv = Math.hypot(v.x - c.pv[0], v.y - c.pv[1], v.z - c.pv[2]); if (c.slick && this.t > c.slick) { c.slick = 0; for (const x of c.pieces) if (x.col) { x.col.setFriction(0.7); x.col.setFrictionCombineRule(this.api.CoefficientCombineRule.Average); } }
      if (c.held) continue; if (!c.slick && v.x * v.x + v.y * v.y + v.z * v.z < 0.4 && w.x * w.x + w.y * w.y + w.z * w.z < 0.3 && this.t - c.born > 1.2) { if ((c.calm = (c.calm || 0) + 1) > 20) { c.calm = 0; c.body.sleep(); continue; } } else if (this.t - c.born > 16 && v.x * v.x + v.y * v.y + v.z * v.z < 2.5) { c.body.sleep(); continue; } else c.calm = 0; /* what has all but stopped is put to rest, so a finished collapse costs nothing */ if (dv > 1.4 && this.t - c.born > 0.08) land.push([c, dv]); else if (c.pieces.size > 24 && c.r > 16 && this.t - (c.bent ?? c.born) > 0.7 && Math.hypot(w.x, w.y, w.z) * c.r > 7) this._bend(c); // a falling tower cannot swing its own weight: it snaps on the way down
      if (this.crush && c.vol > 1.5 && v.x * v.x + v.y * v.y + v.z * v.z > 4) this.crush({ p: c.wc, v: [v.x, v.y, v.z], r: c.r, q: [c.q.x, c.q.y, c.q.z, c.q.w], half: c.half ??= this._half(c), velAt: (p) => c.speedAt(p) }); if (c.p.y + c.c[1] < -400) c.gone(); }
    land.sort((a, b) => b[0].mass * b[1] - a[0].mass * a[1]); for (const [c, dv] of land.slice(0, this.low ? 2 : 4)) if (!c.dead) this._impact(c, dv);
  }
  /** In a river or the sea: a splash on the way in, then the water slows it as it sinks. Its own weight still wins. */
  _wet(c) {
    if (this.t - (c.wetAt ?? -9) > 0.12) { c.wetAt = this.t; c.sea = this.water(c.wc[0], c.wc[2]); } const w = c.sea, low = c.wc[1] - Math.min(c.r, 3); if (!w || low > w.surface) { c.wet = false; return; } const v = c.body.linvel(), a = c.body.angvel(), sp = Math.hypot(v.x, v.y, v.z);
    if (!c.wet) { c.wet = true; if (sp > 4 && c.vol > 1) { const n = Math.min(40, 6 + Math.cbrt(c.mass) / 3); this.fx?.emit('spray', [c.wc[0], w.surface, c.wc[2]], n | 0, [0, 6 + sp * 0.3, 0], 4 + Math.min(9, c.r * 0.5)); if (c.mass > 2e5) this.boom?.([c.wc[0], w.surface, c.wc[2]], 0.5 * c.mass * sp * sp * 0.3); } }
    const k = Math.exp(-(1 / 60) * 2.6 / (1 + Math.cbrt(c.vol) * 0.12)); c.body.setLinvel({ x: v.x * k, y: v.y * k + (1 / 60) * G * 0.42, z: v.z * k }, false); c.body.setAngvel({ x: a.x * k, y: a.y * k, z: a.z * k }, false); const u = c.body.linvel(); c.pv = [u.x, u.y, u.z];
  }
  _half(c) { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const x of c.pieces) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], x.poly.min[k]); b[k] = Math.max(b[k], x.poly.max[k]); } return [0, 1, 2].map((k) => (b[k] - a[k]) / 2); }
  _bend(c) { c.bent = this.t; const h = this._half(c), k = h[1] >= Math.max(h[0], h[2]) ? 1 : h[0] > h[2] ? 0 : 2, n = [rnd(-0.3, 0.3), rnd(-0.3, 0.3), rnd(-0.3, 0.3)]; n[k] = 1; const u = norm(n); S.shear(c.pieces, u, dot(u, c.c) + rnd(-0.3, 0.3) * h[k]); this.settle(c, new Set(), null); this.fx?.emit('dust', c.wc, 14, [0, 1, 0], 6); }
  /** What a landing piece touches: standing buildings, other pieces, the ground. */
  _touch(c) { const out = []; for (const x of c.pieces) { if (!x.col) continue; this.phys.contactPairsWith(x.col, (k) => { const u = k.parent()?.userData; if (u === c) return; let p = null, deep = 1e9; this.phys.contactPair(x.col, k, (m) => { for (let i = 0, n = m.numSolverContacts(); i < n; i++) { const d = m.solverContactDist(i); if (d < deep) { deep = d; const q = m.solverContactPoint(i); p = [q.x, q.y, q.z]; } } }); if (p) out.push({ x, u, p }); }); if (out.length > 40) break; } return out; }
  /** The law of weight: half the mass times the square of the speed lost, shared between the two that met, the softer taking more. */
  _impact(c, dv) {
    const T = this._touch(c), E = 0.5 * c.mass * dv * dv, at = T[0]?.p ?? c.wc, dir = norm(Math.hypot(...c.pv) > 0.5 ? c.pv : [0, -1, 0]), F = c.home.frame, seen = new Set(); let given = 0;
    for (const t of T) { const u = t.u; if (!u || seen.has(u)) continue; seen.add(u);
      if (u.near !== undefined) { const i = u.near; if (this.t - (this.cool.get(i) ?? -9) < 0.22) continue; this.cool.set(i, this.t); given = 0.5; const hard = E * 0.5; if (hard > 2e5) { const r = clamp(Math.cbrt(hard / 9e4) * 0.75, 1.2, this.low ? 5 : 7); if (hard > 6e6 && this.index.alive[i] && this.open(i)) { const H = this.homes.get(i); H.at = this.t; H.hits++; this._carve(H.main, t.p.map((v, k) => v + dir[k] * r * 0.4), r, c.pv); } if (this.index.alive[i]) this._hurt(i, hard / J_PER_HP * (this.homes.has(i) ? 0.25 : 1), t.p, { fire: false, push: c.pv.map((v) => clamp(v, -60, 60)) }); } }
      else if (u instanceof Chunk && !u.dead && u.mass > c.mass * 0.05 && this.t - (u.struck ?? -9) > 0.2 && E * 0.5 / u.mass > 3) { u.struck = this.t; given = 0.45; if (u.home.hits !== undefined) this._carve(u, t.p.map((v, k) => v + dir[k] * 0.8), clamp(Math.cbrt(E * 0.5 / 9e4) * 0.6, 0.9, this.low ? 4 : 5.5), c.pv); }
      else if (u.ground) { given = Math.max(given, 0.35); if (E > 5e7 && dir[1] < -0.4) this.dent?.(t.p, clamp(Math.cbrt(E) / 95, 1.6, 8)); } }
    if (E > 2e6 && this.fx && !c.wet) this.fx.emit('dust', at, Math.min(26, 5 + Math.cbrt(E) / 40) | 0, [0, 2, 0], 3 + Math.min(10, Math.cbrt(E) / 90)); if (E > 4e6) this.boom?.(at, E); if (c.dead) return;
    const force = dv * Math.sqrt(1 - given * 0.6) * (c.pieces.size > 12 ? 1.35 : 1); if (force < F.snap || c.vol < 0.8 || this.chunks.size > this.max * 1.2 && c.vol < 60) return; this.stats.broke++;
    const before = [...c.pieces], la = c.local(at); for (const x of before) { const far = Math.hypot(...sub(x.poly.c, la)) / (c.r * 2 + 0.1); for (const b of [...x.bonds]) if (Math.random() < clamp((force / F.snap - 0.65) * (1.1 - far) * 0.8, 0, 0.93)) { x.bonds.delete(b); b.bonds.delete(x); } }
    const room = this.max * 1.05 - this.chunks.size; if (room > 6) { const big = [...new Set(T.map((t) => t.x))].filter((x) => c.pieces.has(x) && x.poly.vol > 2.5 && x.gen < 4).sort((a, b) => b.poly.vol - a.poly.vol).slice(0, c.pieces.size > 20 ? 4 : 2); for (const x of big.length ? big : before.length === 1 && before[0].poly.vol > 2.5 && before[0].gen < 4 ? before : []) S.shatter(c.pieces, x, clamp(3 + x.poly.vol / 60, 3, this.low ? 6 : 9), la, 3); }
    c.mend(before); const out = clamp(dv * 0.22, 0.4, 5); this.settle(c, new Set(), (n) => { const q = sub(n.wc, at), l = Math.hypot(q[0], q[2]) || 1, s = out * clamp(3e3 / Math.sqrt(n.mass * 30), 0.12, 1); return [(q[0] / l) * s, rnd(0.1, 0.5) * s, (q[2] / l) * s]; }); if (c.home.steel && E > 1e6) this.glass?.(at, 14);
  }
  _hurt(...a) { this._busy = true; try { this.damage.damage(...a); } finally { this._busy = false; } }
  _bits(p, n, v) { this.fx?.emit('dust', p, 1, [0, 1, 0], 1.2); if (!this.physics) return; let have = 0; for (const o of this.physics.bodies) if (o.kind === 'debris') have++; for (let k = 0; k < n && have + k < (this.low ? 50 : 110); k++) this.physics.add({ pos: [p[0] + rnd(-0.6, 0.6), p[1] + rnd(-0.4, 0.4), p[2] + rnd(-0.6, 0.6)], vel: [v[0] + rnd(-3, 3), v[1] + rnd(0, 3), v[2] + rnd(-3, 3)], radius: rnd(0.12, 0.42), mass: 0.12, kind: 'debris', bounce: 0.2 }); }
  /** The hero against loose matter: slow, it is solid; fast, he goes through it. */
  _hero(fs) {
    if (fs.ghost) return; const sp = Math.hypot(fs.vx, fs.vy || 0, fs.vz); for (const c of [...this.chunks]) { if (c.held || c.fixed && !c.home.broken) continue; if (Math.hypot(c.wc[0] - fs.x, c.wc[1] - fs.y, c.wc[2] - fs.z) > c.r + 2) continue; const l = c.local([fs.x, fs.y, fs.z]); let x = null, bd = 0.9; for (const y of c.pieces) { const q = M.dist(y.poly, l); if (q < bd) { bd = q; x = y; } } if (!x) continue;
      if (sp > 28) { if (this.t - (this._bored ?? -9) > 0.04) { this._bored = this.t; this._carve(c, [fs.x, fs.y, fs.z], 1.9 + Math.min(3.2, sp / 130), [fs.vx, fs.vy, fs.vz]); } return; }
      let f = null, m = -1e9; for (const g of x.poly.f) { const s = dot(g.n, sub(l, g.p[0])); if (s > m) { m = s; f = g; } } const n = qrot(c.q, f.n), k = 0.9 - m; if (k > 0 && k < 6) { fs.x += n[0] * k; fs.y += n[1] * k; fs.z += n[2] * k; const vn = fs.vx * n[0] + (fs.vy || 0) * n[1] + fs.vz * n[2]; if (vn < 0) { fs.vx -= n[0] * vn; fs.vy -= n[1] * vn; fs.vz -= n[2] * vn; } } return; }
  }
  /** Solid ground and solid neighbours round whatever is moving. */
  _around() {
    let x = 0, z = 0, w = 0; const mov = []; for (const c of this.chunks) if (!c.fixed && !c.body.isSleeping()) { const m = Math.cbrt(c.mass); x += c.wc[0] * m; z += c.wc[2] * m; w += m; mov.push(c); } if (!w) return; x /= w; z /= w; let R = 60; for (const c of mov) R = Math.max(R, Math.hypot(c.wc[0] - x, c.wc[2] - z) + c.r + 30); R = Math.min(R, this.pins ? 620 : 260);
    const F = this.field, wet = this.water && (this.pins?.length || mov.some((c) => c.sea)); if (!F || wet && !F.wet || F.dents !== this.dents?.() || Math.hypot(x - F.x, z - F.z) + R * 0.8 > F.R) { const n = this.low ? 40 : 56, S2 = Math.max(100, R * 1.5), h = new Float32Array((n + 1) * (n + 1)); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const X = x + (j / n - 0.5) * 2 * S2, Z = z + (i / n - 0.5) * 2 * S2, y = this.groundAt(X, Z), w = wet ? this.water(X, Z) : null; h[i + j * (n + 1)] = w && Number.isFinite(w.bed) ? Math.min(y, w.bed) : y; } let body;
      try { body = this.phys.createRigidBody(this.api.RigidBodyDesc.fixed().setTranslation(x, 0, z)); body.userData = { ground: true }; this.phys.createCollider(this.api.ColliderDesc.heightfield(n, n, h, { x: 2 * S2, y: 1, z: 2 * S2 }).setFriction(0.85), body); }
      catch (error) { if (body) this.phys.removeRigidBody(body); this._probeFailure(error); return; } // retain the old physical ground, retry on the next probe
      if (F) this.phys.removeRigidBody(F.body); this.field = { x, z, R: S2, body, wet: !!wet, dents: this.dents?.() }; }
    const want = new Map(), I = this.index; for (const c of mov) { const low = c.wc[1] - c.r; I.queryRadius(c.wc[0], c.wc[2], c.r + 14 + Math.hypot(...c.pv) * 0.6, (i) => { if (I.alive[i] && !this.homes.has(i) && I.top[i] > low - 5 && !this.city._recOf?.(i)?.quiet?.has(i) /* not the map's hidden twin of a bridge tower */) want.set(i, Math.min(want.get(i) ?? 1e9, Math.hypot((I.bb[4 * i] + I.bb[4 * i + 2]) / 2 - c.wc[0], (I.bb[4 * i + 1] + I.bb[4 * i + 3]) / 2 - c.wc[2]))); }); }
    const keep = new Set([...want].sort((a, b) => a[1] - b[1]).slice(0, this.low ? 18 : 40).map((q) => q[0])); for (const i of [...this.near.keys()]) if (!keep.has(i)) this._unnear(i);
    for (const i of keep) if (!this.near.has(i)) { const f = footprintOBB(I, i), h = I.top[i] - I.bot[i]; if (!(h > 0.5)) continue; let body;
      try { body = this.phys.createRigidBody(this.api.RigidBodyDesc.fixed().setTranslation(f.cx, I.bot[i], f.cz)); body.userData = { near: i }; const co = Math.cos(f.ang), si = Math.sin(f.ang); let count = 0;
        for (const c of S.plan(f.poly, f.ha, f.hb, Math.max(16, Math.max(f.ha, f.hb) * 0.7)).cells) { const pts = []; for (const [u, v] of c.ring) for (const y of [0, h]) pts.push(u * co - v * si, y, u * si + v * co); const d = this.api.ColliderDesc.convexHull(new Float32Array(pts)); if (d) { this.phys.createCollider(d.setFriction(0.6), body); count++; } }
        if (!count) { this.phys.removeRigidBody(body); continue; } this.near.set(i, { body });
      } catch (error) { if (body) this.phys.removeRigidBody(body); this._probeFailure(error); break; } } // don't start another allocation cascade after a failed probe
  }
  _probeFailure(error) { this.stats.probeFailed = (this.stats.probeFailed || 0) + 1; this.probeError = String(error?.message ?? error).slice(0, 180); this._probeT = 1; }
  _unnear(i) { const b = this.near.get(i); if (b) { this.phys.removeRigidBody(b.body); this.near.delete(i); } }
  _tidy(hero) {
    const loose = []; for (const c of [...this.chunks]) { if (hero && Math.hypot(c.wc[0] - hero.x, c.wc[2] - hero.z) > 2400 && !c.held) { c.gone(); continue; } if (!c.fixed && !c.held) loose.push(c); } const cap = this.max * 1.25; if (loose.length <= cap) return; // the smallest, longest-settled rubble goes first, and never what you are looking at from close by
    loose.filter((c) => c.body.isSleeping() || this.t - c.born > 12).sort((a, b) => a.vol - b.vol).slice(0, loose.length - cap | 0).forEach((c) => { if (!hero || Math.hypot(c.wc[0] - hero.x, c.wc[2] - hero.z) > 12) { this._bits(c.wc, 1, [0, 0, 0]); c.gone(); } });
  }
  /** Take hold of a building whole: its body, free of the ground. */
  lift(i) {
    let H;
    try {
      H = this._open(i); if (!H) return null; const c = H.main;
      // The fixed body already owns the exact building colliders. Promote it
      // in place: duplicating a whole compound is needless work on the grab frame.
      c.body.setBodyType(this.api.RigidBodyType.KinematicVelocityBased, true);
      // Match the previous dynamic body's damping when the held shell is released.
      c.body.setLinearDamping(0.012); c.body.setAngularDamping(0.12);
      c.fixed = false; c.held = true; H.broken = true; H.main = null; for (const x of c.pieces) x.anchor = false;
      return { chunk: c, box: { get p() { return c.wc; }, get r() { return c.r; }, get m() { return c.mass; }, data: {} } };
    } catch (error) {
      this.stats.liftFallback = (this.stats.liftFallback || 0) + 1;
      this.liftError = String(error?.message ?? error).slice(0, 180);
      // The caller has the established simpler rigid-box lift. A failed solid
      // promotion must not hide the original building or leave a stale home.
      if (H && !H.broken) this.forget(H);
      return null;
    }
  }
  /**
   * Something long that was held up and no longer is: a stretch of bridge, a pier, a tower. It becomes solid blocks that fall by their own weight.
   * o: where local coordinates start; mats: its materials; parts: [{ x, z, ux, uz, hl, hw, y0, y1, top0, top1, faces }] end to end, in metres from o, top0 and top1 being the
   * height at either end when it slopes; from: where along the row it broke; hinge: { a, b } ends still fixed to what stands; kick: { dir, w } to topple a tower.
   */
  span({ o, mats, parts, density = 900, bars = true, steel = false, hinge = null, kick = null, wave = 70, push = [0, 0, 0] }) {
    if (!this.ready) return 0; const room = Math.max(24, Math.min(this.low ? 90 : 220, (this.low ? 150 : 420) - this.chunks.size)), each = Math.max(3, Math.floor(room / parts.length)), out = [], first = this.t;
    const H = { i: -1, o, t: [0, 0], ang: Math.atan2(parts[0].uz, parts[0].ux), floor: 40, frame: { ...S.FRAMES[steel ? 'steel' : 'concrete'], density, snap: steel ? 9 : 5.5 }, kind: 'span', bars, steel, broken: true, mats, paint: true, /* a tower and the deck that ran through it start in the same place: they pass each other by */ sorts: kick ? 0x0002fffb : 0x0004fffd, hits: 0, at: this.t, veil() {}, show() {} };
    try { for (const [k, q] of parts.entries()) {
      const lift = (p) => (((p[0] - q.x) * q.ux + (p[2] - q.z) * q.uz) / (2 * q.hl)) * (q.top1 - q.top0), mid = (q.top0 + q.top1) / 2, h = q.y1 - q.y0, flat = M.tiltSkin(q.faces, (p) => -lift(p)).map((f) => ({ ...f, p: f.p.map((v) => { const u = [...v]; u[0] -= q.x; u[1] -= q.y0; u[2] -= q.z; return u; }) }));
      const c = q.ux, s = q.uz, sq = [[-q.hl, -q.hw], [q.hl, -q.hw], [q.hl, q.hw], [-q.hl, q.hw]], B = S.blocks({ poly: sq, ha: q.hl, hb: q.hw, cos: c, sin: s, h, skin: flat, cap: each, least: this.low ? 9 : 6.5, floating: true });
      for (const x of B) { const put = (p) => [p[0] + q.x, p[1] + q.y0, p[2] + q.z]; x.poly = M.tilt(M.map(x.poly, put, (n) => n), lift); x.skin = M.tiltSkin(x.skin.map((f) => ({ ...f, p: f.p.map((v) => { const u = [...v]; u[0] += q.x; u[1] += q.y0; u[2] += q.z; return u; }) })), lift); if (!kick) for (const f of x.poly.f) if (Math.abs(f.n[0] * c + f.n[2] * s) > 0.97) f.k = M.INNER; for (const f of x.skin) { const a = M.V.cross(M.V.sub(f.p[1], f.p[0]), M.V.sub(f.p[2], f.p[0])); f.n = norm(a); } }
      if (kick && B.length > 2) { const set = new Set(B), R0 = Math.hypot(q.hl, q.hw); for (let n = this.low ? 3 : 7; n > 0; n--) { const y = q.y0 + h * rnd(0.08, 0.96), m = norm([rnd(-0.7, 0.7), 1, rnd(-0.7, 0.7)]), d = dot(m, [q.x, y, q.z]); for (const x of [...set]) if (Math.abs(x.poly.c[1] - y) < R0 + 6 && x.poly.vol > 4) S.slice(set, x, m, d, M.INNER); } B.length = 0; B.push(...set); } // masonry does not part along neat courses
      const C = new Chunk(this, B, { fixed: q.wait > 0, home: H, p: o }); if (!B.length) { C.gone(); continue; } C.row = k; C.pv = [0, 0, 0]; if (q.wait > 0) { C.due = this.t + q.wait; (this.waiting ??= new Set()).add(C); } out.push([C, q]);
    } } catch (error) { for (const [C] of out) C.gone(); this.liftError = String(error?.message ?? error).slice(0, 180); return 0; }
    for (const [C, q] of out) { if (q.pin) { const p = q.pin, a = this.phys.createRigidBody(this.api.RigidBodyDesc.fixed().setTranslation(p[0] + o[0], p[1] + o[1], p[2] + o[2])), z = { x: 0, y: 0, z: 0 }, ax = { x: -q.uz, y: 0, z: q.ux }, J = this.phys.createImpulseJoint(this.api.JointData.revolute(z, { x: p[0], y: p[1], z: p[2] }, kick ? { x: kick.dir[1], y: 0, z: -kick.dir[0] } : ax), a, C.body, true); (this.pins ??= []).push({ J, a, C, tilt: q.tilt ?? 0.55, until: first + (q.wait || 0) + (q.hold ?? 5) }); }
      if (q.spin && !C.fixed) C.body.setAngvel({ x: q.spin[0], y: q.spin[1], z: q.spin[2] }, true); if (!C.fixed && Math.hypot(...push) > 1) C.push(push.map((v) => clamp(v * 3e4 / Math.sqrt(C.mass) / 30, -6, 6)), 0); C.start = q.spin; }
    this.stats.spans = (this.stats.spans || 0) + 1; return out.length;
  }
  /** Stretches that let go one after another, and hinges that tear once a piece hangs too steeply. */
  _spans() {
    if (this.waiting) for (const C of this.waiting) { if (C.dead || !C.fixed) { this.waiting.delete(C); continue; } if (this.t < C.due) continue; this.waiting.delete(C); C.fixed = false; C.born = this.t; C.body.setBodyType(this.api.RigidBodyType.Dynamic, true); C.body.setLinearDamping(0.012); C.body.setAngularDamping(0.12); C.body.enableCcd?.(false); if (C.start) C.body.setAngvel({ x: C.start[0], y: C.start[1], z: C.start[2] }, true); this.fx?.emit('dust', C.wc, 8, [0, -1, 0], 4); }
    if (this.pins?.length) this.pins = this.pins.filter((q) => { const c = q.C, tilt = c.dead ? 9 : 2 * Math.asin(Math.min(1, Math.hypot(c.q.x, c.q.y, c.q.z))); if (!c.dead && this.t < q.until && tilt < q.tilt) return true; this.phys.removeRigidBody(q.a); if (!c.dead) { c.body.wakeUp(); this.fx?.emit('dust', c.wc, 6, [0, 0, 0], 5); } return false; });
  }
  carry(h, target, dt) {
    const c = h.chunk; if (c.dead) return; c.sync(); const k = Math.min(1, dt * 6) / Math.max(dt, 1e-3), v = [0, 1, 2].map((q) => clamp((target[q] - c.wc[q]) * k, -140, 140)); c.body.setLinvel({ x: v[0], y: v[1], z: v[2] }, true); const sp = Math.hypot(...v); if (sp < 6) return; const u = v.map((x) => x / sp), hf = c.half ??= this._half(c); // swung into another building, it goes through it
    // Neighbour probes can all hit distinct buildings in one carry frame. Keep
    // the expensive fracture work bounded; untouched probes can be retried on
    // the next frame, rather than starting five cascades synchronously.
    let budget = this.low ? 1 : 2;
    for (const [a, b] of [[0, 0], [0.7, 0.5], [-0.7, 0.5], [0.7, -0.5], [-0.7, -0.5]]) { if (budget <= 0) break; const p = c.world([c.c[0] + hf[0] * a, c.c[1] + hf[1] * b, c.c[2] + hf[2] * a]).map((x, q) => x + u[q] * hf[0] * 0.8), i = this.index.containsAt(...p); if (i < 0 || this.t - (this.cool.get(i) ?? -9) < 0.3) continue; budget--; this.cool.set(i, this.t); const E = 0.5 * Math.min(c.mass, 2e7) * sp * sp; this._busy = true; try { this.damage.damage(i, E / J_PER_HP, p, { fire: false, push: v }); } finally { this._busy = false; } if (this.index.alive[i]) this.tunnel(i, p, clamp(Math.cbrt(E / 1e5), 2, 6), v); this.bus?.emit('collateral', { by: 'hero', pos: p, weight: 2 }); }
  }
  release(h, vel) { const c = h.chunk; if (c.dead) return; c.held = false; c.body.setBodyType(this.api.RigidBodyType.Dynamic, true); c.body.setLinvel({ x: vel[0], y: vel[1], z: vel[2] }, true); c.body.setAngvel({ x: rnd(-0.2, 0.2), y: rnd(-0.2, 0.2), z: rnd(-0.2, 0.2) }, true); c.pv = [...vel]; c.born = this.t; }
  report() { return { ready: this.ready, failed: this.failed, liftError: this.liftError, probeError: this.probeError, homes: this.homes.size, chunks: this.chunks.size, awake: this.awake, ...this.stats }; }
}

/** The line heat vision draws on walls and ground: white-hot, then red, then a burn that stays a while. */
export class Scars {
  constructor(scene, low) { this.n = low ? 260 : 700; this.k = 0; this.last = null; const g = new THREE.BufferGeometry(), N = this.n * 4; this.P = new Float32Array(N * 3); this.A = new Float32Array(N * 2); const idx = []; for (let i = 0; i < this.n; i++) idx.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 2, 4 * i + 1, 4 * i + 3); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('aA', new THREE.BufferAttribute(this.A, 2)); g.setIndex(idx); this.g = g;
    const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); applyCurvature(m); const c = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { c(s, r); s.uniforms.uT = RUIN_TIME; s.vertexShader = 'attribute vec2 aA; varying vec2 vA;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vA = aA;'); s.fragmentShader = 'varying vec2 vA; uniform float uT;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n float age = uT - vA.y, e = 1. - abs(vA.x), hot = exp(-age * .5) * smoothstep(0., .8, e); diffuseColor = vec4(mix(vec3(.012), mix(vec3(1.6, .18, .03), vec3(3., 2., 1.1), smoothstep(.4, 1., hot)), smoothstep(.03, .25, hot)), smoothstep(0., .35, e) * (.88 * (1. - smoothstep(24., 45., age)))); if (vA.y <= 0. || diffuseColor.a < .01) discard;'); }; m.customProgramCacheKey = () => 'scar1';
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.visible = false; scene.add(this.mesh); }
  trace(p, n, t) { const L = this.last; if (L && t - L.t < 0.15) { const d = sub(p, L.p), l = Math.hypot(...d); if (l < 0.16) { L.t = t; return; } if (l < 9 && dot(n, L.n) > 0.9) { const s = norm(cross(d, n)), w = 0.2, i = this.k++ % this.n; let j = i * 12; for (const [q, tt] of [[L.p, L.t], [p, t]]) for (const e of [-1, 1]) { for (let k = 0; k < 3; k++) this.P[j++] = q[k] + s[k] * w * e + n[k] * 0.05; const a = (j / 3 - 1) * 2; this.A[a] = e; this.A[a + 1] = tt; } this.g.attributes.position.needsUpdate = this.g.attributes.aA.needsUpdate = true; this.mesh.visible = true; this.until = t + 45; } } this.last = { p: [...p], n: [...n], t }; }
  update(t) { if (this.mesh.visible && t > this.until) this.mesh.visible = false; }
  clear() { this.A.fill(0); this.g.attributes.aA.needsUpdate = true; this.last = null; this.mesh.visible = false; }
}
