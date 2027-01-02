// Boulders, crags and strange stone where the ground is steep, bare or high. Shapes are made with GeoloJS (tools/bake-rocks.mjs) and wear the scanned rock
// surface; data/geology.js says which rock and which forms belong to a region. Every stone has a fixed place on Earth. Ones near you are solid: walk into them
// and they stop you, hit them hard and they burst.
import * as THREE from 'three';
import { until as till } from '../core/allowance.js';
import { inflate } from '../data/pack.js';
import { lateData } from '../core/late.js';
import { ROCKS, rockAt, ARCHES } from '../data/geology.js';
import { PlantGrid, spot } from './plant-grid.js';
import { CURV } from './terrain.js';
import { applySeason } from './season.js';
import { SCAN_GLSL, scanUniforms, LAYER } from './scans.js';
import { sceneryRoadClear, buildingClearForTree, mappedSceneryCover } from './scenery-clearance.js';

/** How much bare stone shows on level ground, by land cover class (numbers: COVER in data/suburb-tile.js). */
export const COVER_ROCKS = { 1: 0.02, 2: 0.07, 3: 0.03, 4: 0, 5: 0, 6: 0, 7: 0.16, 8: 0, 9: 0.03, 10: 0.1 };
/** 0 to 1: how likely a spot holds a stone. slope: rise over run. */
export function rockiness(slope, cover, high) { if (cover === 5 || cover === 4) return slope > 0.9 ? 0.25 : 0; const s = Math.max(0, Math.min(1, (slope - 0.24) / 0.6)); return Math.min(0.85, (COVER_ROCKS[cover] ?? 0.03) + s * (cover === 1 ? 0.34 : 0.7) + high * 0.2); }

/** Stones gather in fields some 60 to 200 m across: 0 to 1, smooth, fixed on the Earth. */
function field(G, i, j) { let v = 0, w = 0; for (const [S, a] of [[22, 0.65], [7, 0.35]]) { const x = i / S, y = j / S, X = Math.floor(x), Y = Math.floor(y), f = x - X, g = y - Y, u = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g), q = (p, r) => spot(X + p, Y + r, 60 + S); v += a * ((q(0, 0) * (1 - u) + q(1, 0) * u) * (1 - t) + (q(0, 1) * (1 - u) + q(1, 1) * u) * t); w += a; } v /= w; return Math.max(0, Math.min(1, (v - 0.32) / 0.42)); }
const BOULDERS = ['boulder0', 'boulder1', 'boulder2', 'slab0', 'slab1'];
export class Rocks {
  constructor(g, { low = false, light = false } = {}) {
    this.g = g; this.low = low; this.root = new THREE.Group(); this.root.name = 'Rocks'; g.scene.add(this.root); this.stats = { rocks: 0 }; this.gone = new Set(); this.near = []; this.O = new THREE.Object3D(); this.c = new THREE.Color(); this.job = null; this.step = 9;
    // [from, to, spots per side, smallest and largest in metres, crags?]
    this.rings = light ? [[0, 80, 1, 0.5, 2.2, 0], [0, 420, 5, 4, 9, 1]] : low ? [[0, 110, 1, 0.45, 2.4, 0], [0, 560, 3, 3.5, 10, 1], [380, 2200, 16, 16, 38, 1]] : [[0, 170, 1, 0.4, 2.6, 0], [0, 900, 3, 3.5, 11, 1], [600, 4200, 14, 18, 46, 1]]; this.cap = light ? 260 : low ? 700 : 2200;
    this.ready = false; Promise.resolve().then(async () => { const D = await lateData('rocks'), raw = await inflate(Uint8Array.from(atob(D.ROCK_DATA), (q) => q.charCodeAt(0))); this._make(raw.buffer ? raw : new Uint8Array(raw), D.ROCK_INDEX); }).catch((e) => { this.failed = String(e?.message ?? e); });
  }
  _make(raw, ROCK_INDEX) {
    const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), material = this._material(); this.sets = new Map();
    for (const [id, levels] of Object.entries(ROCK_INDEX)) this.sets.set(id, levels.map(([p, v, t, n, a], k) => {
      const g = new THREE.BufferGeometry(), P = new Int16Array(buf, p, v * 3), f = new Float32Array(v * 3); for (let i = 0; i < f.length; i++) f[i] = P[i] / 32000; g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, t, n).slice(), 1)); g.setAttribute('aShade', new THREE.BufferAttribute(new Uint8Array(buf, a, v).slice(), 1, true)); g.computeVertexNormals(); g.computeBoundingBox();
      const max = BOULDERS.includes(id) ? Math.ceil(this.cap / 4) : k ? 260 : 80, m = new THREE.InstancedMesh(g, material, this.low ? Math.ceil(max * 0.7) : max); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3); g.setAttribute('aRock', new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count), 1)); m.count = 0; m.frustumCulled = false; m.castShadow = !this.low; m.receiveShadow = true; m.name = 'rock ' + id + k; this.root.add(m); return m; })); this.ready = true;
  }
  _material() {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0 });
    m.onBeforeCompile = (s) => { scanUniforms(s); applySeason(s);
      s.vertexShader = 'attribute float aShade, aRock; varying float vShade, vBed; varying vec3 vRw, vRn;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        { mat3 r_ = mat3(modelMatrix) * mat3(instanceMatrix); vec4 w_ = modelMatrix * instanceMatrix * vec4(transformed, 1.); vShade = aShade; vBed = aRock; vRw = w_.xyz; vRn = normalize(r_ * objectNormal); vec2 d_ = w_.xz - cameraPosition.xz; transformed.y -= dot(d_, d_) * ${CURV.toExponential(4)} / max(length(instanceMatrix[1].xyz), .001); }`);
      s.fragmentShader = 'varying float vShade, vBed; varying vec3 vRw, vRn;\n' + SCAN_GLSL + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 rn_ = normalize(vRn), rb_ = pow(abs(rn_), vec3(4.)); rb_ /= rb_.x + rb_.y + rb_.z; vec3 rp_ = mod(vRw + 512., 1024.); vec3 rk_ = vec3(0.), rg_ = vec3(0.); float rd_ = distance(vRw, cameraPosition);
        if (uScan > .5 && rd_ < 500.) { vec3 ax_ = dFdx(vRw), ay_ = dFdy(vRw);
          if (rb_.x > .08) { scan(${LAYER.rock}, rp_.zy * .7, ax_.zy * .7, ay_.zy * .7); rk_ += scC * rb_.x; rg_ += vec3(0., scN.y, scN.x) * rb_.x; }
          if (rb_.y > .08) { scan(${LAYER.rock}, rp_.xz * .7, ax_.xz * .7, ay_.xz * .7); rk_ += scC * rb_.y; rg_ += vec3(scN.x, 0., scN.y) * rb_.y; }
          if (rb_.z > .08) { scan(${LAYER.rock}, rp_.xy * .7, ax_.xy * .7, ay_.xy * .7); rk_ += scC * rb_.z; rg_ += vec3(scN.x, scN.y, 0.) * rb_.z; }
          rk_ = mix(vec3(dot(rk_, vec3(.3333))), rk_, .4); rk_ = mix(vec3(1.), rk_, 1. - smoothstep(250., 500., rd_)); } else rk_ = vec3(.86 + .28 * scV(rp_.xz * .9 + rp_.y * 1.7));
        float bed_ = scV(vec2(vRw.y * 1.9 + scV(rp_.xz * .05) * 2., 3.)) * .65 + scV(vec2(vRw.y * 6.3, 9.)) * .35; diffuseColor.rgb *= rk_ * mix(1., .66 + .68 * bed_, vBed) * (.9 + .2 * scV(rp_.xz * .11)) * (1. - .72 * vShade);`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (uScan > .5 && rd_ < 120.) normal = normalize(normal - (viewMatrix * vec4(rg_, 0.)).xyz * .9 * (1. - smoothstep(60., 120., rd_)));'); };
    m.customProgramCacheKey = () => 'rocks1'; return m;
  }
  reset() { this.job = null; this.at = null; this.near = []; this.root.visible = false; if (this.sets) for (const L of this.sets.values()) for (const m of L) m.count = 0; }
  update(dt, cam, fs, speed) {
    if (!this.ready) return; const g = this.g, on = !g.space?.active && !g.underwater?.active && !g.interior?.active && cam.y - g.terrain.groundAt(cam.x, cam.z) < 3200; if (!on) { this.root.visible = false; return; } this.root.visible = !!this.at;
    if ((this.wait = (this.wait ?? 0) - dt) <= 0) { this.wait = 0.8; this.key = (g.suburbs?.cover?.version ?? 0) + ':' + (g.terrain.surfaceVersion ?? 0) + ':' + (g.terrain.tones ?? 0) + ':' + g.stream.near(cam.x, cam.z, 600).length; } const a = this.at;
    if (!this.job && speed < 1500 && (!a || Math.hypot(cam.x - a.x, cam.z - a.z) > 35 + speed * 0.3 || a.key !== this.key)) { const h = g.state.hero; this.job = { x: cam.x, z: cam.z, key: this.key, lat: h.lat, lon: h.lon, ring: 0, j: null, out: [], fam: rockAt(h.lat, h.lon) }; }
    if (this.job) this._work(till(speed > 200 ? 1.8 : 1.1)); if (fs) this._touch(fs, speed);
  }
  _work(until) {
    const J = this.job, g = this.g, T = g.terrain, B = g.buildings, cover = g.suburbs?.cover, ground = (x, z) => T.scenerySurfaceAt(x, z), lat = Math.abs(J.lat), line = lat < 20 ? 3900 : Math.max(150, 4300 - (lat - 20) * 78), fam = ROCKS[J.fam];
    for (; J.ring < this.rings.length; J.ring++) {
      const [r0, r1, K, s0, s1, crag] = this.rings[J.ring], G = J.grid ??= new PlantGrid(g.frame, this.step), S = this.step * K, j0 = Math.round(G.row(J.z) / K), n = Math.ceil(r1 / S) + 1; J.j ??= -n;
      for (; J.j <= n; J.j++) {
        if (performance.now() > until) return; const bj = j0 + J.j, recs = g.stream.near(J.x, bj * S + G.z0, r1 + 50), i0 = Math.round(G.col(J.x, bj * K) / K);
        for (let i = -n; i <= n; i++) {
          const [gi, gj] = G.lead(i0 + i, bj, K), key = K + ':' + gi + ',' + gj; if (this.gone.has(key)) continue; const h = spot(gi, gj, 20 + K); if (h > 0.85) continue; const [x, z] = G.at(gi, gj), d = Math.hypot(x - J.x, z - J.z); if (d < r0 || d >= r1) continue;
          const y = ground(x, z); if (!Number.isFinite(y) || y < 0.3) continue; const e = Math.max(4, s1 * 0.6), dx = (ground(x + e, z) - ground(x - e, z)) / (2 * e), dz = (ground(x, z + e) - ground(x, z - e)) / (2 * e), slope = Math.hypot(dx, dz), sat = cover?.frame ? cover.at(x, z) : 0, c = sat > 0 ? sat : mappedSceneryCover(recs, x, z), want = rockiness(slope, c, y > line ? 1 : 0) * (crag ? (slope > 0.3 || c === 7 ? 0.9 : 0.25) : 1) * fam[4] * (0.12 + 2.1 * field(G, gi, gj));
          if (h > want) continue; const q = g.frame.toLL(x, z); if (g.hf.mapWater?.(q.lat, q.lon) > 0) continue; const r = spot(gi, gj, 31), size = s0 + (s1 - s0) * r * r * (crag ? 1 : 0.6 + 0.4 * r); { const q = g.frame.toLL(x, z); if ((g.elev?.density?.(q.lat, q.lon) ?? 0) > 1800) continue; } /* the bank of a city river is a wall, not a crag */ if (!sceneryRoadClear(recs, x, z, size * 0.6 + 1) || !buildingClearForTree(B, x, y, z, size, false, 1.6)) continue;
          const pick = spot(gi, gj, 32), cliff = slope > 0.62, list = !crag ? BOULDERS : cliff ? fam[1] : fam[2], id = list[Math.floor(pick * list.length)], turn = cliff && crag ? Math.atan2(-dx, -dz) + (spot(gi, gj, 33) - 0.5) * 0.7 : spot(gi, gj, 33) * 6.283;
          J.out.push({ key, id, x, y: y - size * (crag ? (cliff ? 0.2 : 0.07) : 0.16) - (cliff ? slope * size * 0.18 : 0), z, size, turn, tilt: crag ? 0 : (spot(gi, gj, 34) - 0.5) * 0.7, d, c: fam[0][Math.floor(spot(gi, gj, 35) * 4)], bed: fam[3], v: spot(gi, gj, 36) });
        }
      }
      J.j = null;
    }
    for (const [name, la, lo, id, size, face, f] of ARCHES) { if (Math.abs(la - J.lat) > 0.06 || Math.abs(lo - J.lon) > 0.08) continue; const p = g.frame.toLocal(la, lo), d = Math.hypot(p.x - J.x, p.z - J.z), y = ground(p.x, p.z); if (d < 5000) J.out.push({ key: name, id, x: p.x, y: Math.max(y, 0) - size * 0.03, z: p.z, size, turn: -face * Math.PI / 180, tilt: 0, d: d * 0.15, c: ROCKS[f][0][1], bed: ROCKS[f][3], v: 0.5, arch: true }); }
    this._show(J); this.job = null;
  }
  _show(J) {
    const O = this.O, x0 = Math.round(J.x), z0 = Math.round(J.z); this.root.position.set(x0, 0, z0); for (const L of this.sets.values()) for (const m of L) m.count = 0; let n = 0; J.out.sort((a, b) => a.d / a.size - b.d / b.size);
    for (const q of J.out) { const L = this.sets.get(q.id), far = L.length > 1 && q.d / q.size > 14 ? 1 : 0, m = L[far].count < L[far].instanceMatrix.count ? L[far] : null; if (!m) continue; const k = m.count++; O.position.set(q.x - x0, q.y, q.z - z0); O.rotation.set(q.tilt, q.turn, q.tilt * 0.6, 'YXZ'); O.scale.setScalar(q.size); O.updateMatrix(); m.setMatrixAt(k, O.matrix); this._paint(q); m.setColorAt(k, this.c); m.geometry.attributes.aRock.setX(k, q.bed); q.m = m; n++; }
    for (const L of this.sets.values()) for (const m of L) { m.visible = m.count > 0; if (!m.count) continue; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = m.geometry.attributes.aRock.needsUpdate = true; }
    this.near = J.out.filter((q) => q.m && !q.arch && q.d < 130 + q.size); this.stats.rocks = n; this.at = { x: J.x, z: J.z, key: J.key }; this.root.visible = true;
  }
  /** Stone and the ground it lies on are the same rock: take the hue of the aerial photo there, unless it shows grass or trees. */
  _paint(q) {
    const c = this.c.setHex(q.c), t = this.g.terrain.toneAt?.(q.x, q.z); if (t) { const [r, g, b] = t, green = Math.max(0, Math.min(1, (g - Math.max(r, b)) * 14)), T = (this.t ??= new THREE.Color()).setRGB(r, g, b, THREE.SRGBColorSpace), lum = (k) => k.r * 0.3 + k.g * 0.55 + k.b * 0.15, l = lum(T), want = Math.max(0.09, Math.min(0.5, lum(c) * 0.45 + l * 0.42)); c.multiplyScalar(want / Math.max(0.01, lum(c))); T.multiplyScalar(want / Math.max(0.01, l)); c.lerp(T, 0.78 * (1 - green)); } else { const l = c.r * 0.3 + c.g * 0.55 + c.b * 0.15; c.lerp((this.t ??= new THREE.Color()).setRGB(l * 1.12, l, l * 0.82), 0.5); }
    c.multiplyScalar(0.88 + 0.24 * q.v);
  }
  /** Solid to you: a push aside at walking pace, a burst when you come through fast. */
  _touch(fs, speed) {
    if (fs.phasing > 0) return; for (let i = this.near.length - 1; i >= 0; i--) { const q = this.near[i], b = q.m.geometry.boundingBox, r = q.size * 0.36 * Math.max(b.max.x - b.min.x, b.max.z - b.min.z) + 0.25, top = q.y + q.size * b.max.y; const dx = fs.x - q.x, dz = fs.z - q.z, d = Math.hypot(dx, dz); if (d > r || fs.y > top - 0.1 || fs.y < q.y - 2.5) continue;
      if (speed > 28 + q.size * 5) { this.burst(q, fs); continue; } const k = (r - d) / (d || 1); fs.x += (dx || 1) * k; fs.z += dz * k; const into = -(fs.vx * dx + fs.vz * dz) / (d || 1); if (into > 0) { fs.vx += (dx / (d || 1)) * into; fs.vz += (dz / (d || 1)) * into; } }
  }
  burst(q, fs) {
    this.near.splice(this.near.indexOf(q), 1); this.gone.add(q.key); if (this.gone.size > 4000) this.gone.delete(this.gone.values().next().value); const v = [fs.vx * 0.25, 5, fs.vz * 0.25], at = [q.x, q.y + q.size * 0.3, q.z]; this.g.fx?.emit('dust', at, Math.min(40, 10 + q.size * 4) | 0, v, 2 + q.size * 0.5); this.g.fx?.emit('debris', at, Math.min(60, 12 + q.size * 7) | 0, v, 4 + q.size * 0.6); this.at = { ...this.at, key: '' }; this.wait = 0;
  }
  /** A blast or beam at a point breaks what stands there. */
  hit(p, r) { let n = 0; for (const q of [...this.near]) if (Math.hypot(p[0] - q.x, p[2] - q.z) < r + q.size * 0.4 && Math.abs(p[1] - q.y) < r + q.size) { this.burst(q, { vx: 0, vz: 0 }); n++; } return n; }
}
