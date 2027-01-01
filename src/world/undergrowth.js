// What grows on a forest floor: ferns, nettles, big-leaved jungle plants, saplings, stumps and fallen trunks. Scanned plants (Poly Haven, CC0;
// tools/bake-undergrowth.mjs) on one picture, plus bracken from the game's own frond. They stand where satellites see woods, on spots fixed to the
// Earth, thick in some places and thin in others, and only close to you, where they can be seen.
import * as THREE from 'three'; import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { until as till } from '../core/allowance.js'; import { bytesFromBase64 } from '../data/pack.js'; import { lateData } from '../core/late.js'; import { conifers } from '../data/flora.js';
import { PlantGrid, spot, isWood } from './plant-grid.js'; import { leafCards, frondRosette } from './tree-kit.js'; import { WoodFloor, underTrees } from './wood-floor.js'; import { applySeason } from './season.js'; import { sceneryRoadClear, buildingClearForTree, mappedSceneryCover } from './scenery-clearance.js';
// [plant, share, smallest and largest scale]
const WET = [['calathea', .24, 2.4, 4.6], ['anthurium', .2, 1.8, 3.4], ['fern', .2, 1.5, 2.8], ['sapling', .22, 1.6, 3.4], ['fernlow', .1, 1.4, 2.4], ['log', .025, 1.4, 2.6], ['stump', .015, .8, 1.3]];
const MILD = [['bracken', .5, .7, 1.35], ['nettle', .22, 3.2, 5.2], ['sapling', .1, 1.1, 2.1], ['log', .05, 1, 2.2], ['stump', .04, .6, 1.1], ['shrub', .09, 2, 3.4]], PINE = [['bracken', .56, .55, 1.1], ['log', .14, 1, 2.6], ['stump', .12, .6, 1.2], ['nettle', .18, 2.4, 3.8]], DRY = [['shrub', .8, 1.8, 3.6], ['stump', .05, .5, .9], ['log', .04, .8, 1.6], ['nettle', .11, 2, 3]];
/** What grows at a place: a list as above and how thickly, 0 to 1. cover: land cover class, north: latitude. */
export function floorOf(cover, lat, lon, up = 0) { const n = Math.abs(lat), wood = isWood(cover); if (cover === 8) return null; if (!wood) return cover === 2 ? [DRY, .2] : null; if (n < 23.5) return [WET, .72]; return conifers(lat, lon, up) > .45 ? [PINE, .3] : n < 45 && lon > -10 && lon < 37 && lat > 30 ? [DRY, .34] : [MILD, .46]; }
export function plantOf(list, r) { for (const q of list) { if (r < q[1]) return q; r -= q[1]; } return list[0]; }
export class Undergrowth {
  constructor(g, { low = false, light = false } = {}) {
    this.g = g; this.low = low; this.root = new THREE.Group(); this.root.name = 'Undergrowth'; g.scene.add(this.root); this.step = low ? 2.3 : 1.7; this.reach = light ? 20 : low ? 30 : 48; this.O = new THREE.Object3D(); this.c = new THREE.Color(); this.gone = new Set(); this.stats = { plants: 0 }; this.R = { value: this.reach }; this.floor = new WoodFloor(g); this.mesh = {}; this.ready = false;
    lateData('undergrowth').then((D) => this._make(D, low, light)).catch((e) => { this.failed = String(e?.message ?? e); });
  }
  _make({ UNDER_INDEX, UNDER_DATA }, low, light) {
    const room = light ? 16000 : low ? 42000 : 200000, // triangles for one kind of plant
      cap = light ? 60 : low ? 130 : 380, raw = ((b) => ({ p: new Int16Array(b(UNDER_DATA.p)), n: new Int8Array(b(UNDER_DATA.n)), u: new Uint16Array(b(UNDER_DATA.u)), i: new Uint16Array(b(UNDER_DATA.i)) }))((s) => { const b = bytesFromBase64(s); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); });
    const mat = this._dress(new THREE.MeshStandardMaterial({ roughness: .78, side: THREE.DoubleSide, color: 0x6a7a50 }), 'under'), frond = this._dress(leafCards(new THREE.MeshStandardMaterial({ roughness: .9 })), 'bracken');
    if (typeof Image !== 'undefined') { const t = new THREE.Texture(), im = new Image(); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; im.onload = () => { t.image = im; t.needsUpdate = true; mat.map = t; mat.color.set(0xffffff); mat.needsUpdate = true; }; im.src = 'data:image/webp;base64,' + UNDER_DATA.map; }
    const add = (id, geo, m, n) => { const q = this.mesh[id] = new THREE.InstancedMesh(geo, m, n); q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); q.count = 0; q.visible = false; q.frustumCulled = false; q.castShadow = !low; q.receiveShadow = true; q.name = 'undergrowth ' + id; this.root.add(q); };
    for (const [id, [v, vn, i, n]] of Object.entries(UNDER_INDEX)) { if (!n) continue; const geo = new THREE.BufferGeometry(), f = (a, k, d, w) => { const o = new Float32Array(vn * w); for (let q = 0; q < o.length; q++) o[q] = a[v * w + q] / d; geo.setAttribute(k, new THREE.BufferAttribute(o, w)); }; f(raw.p, 'position', 8000, 3); f(raw.n, 'normal', 127, 3); f(raw.u, 'uv', 65535, 2); geo.setIndex(new THREE.BufferAttribute(raw.i.slice(i, i + n), 1)); add(id, geo, mat, Math.min(cap, Math.floor(room / (n / 3)))); }
    add('bracken', frondRosette(), frond, cap * 2); this.ready = true;
  }
  /** Shrink to nothing at the rim, so that nothing pops in; take snow like everything else. */
  _dress(m, key) { const was = m.onBeforeCompile, k0 = m.customProgramCacheKey?.bind(m); m.onBeforeCompile = (s, r) => { was?.call(m, s, r); applySeason(s); s.uniforms.uReach = this.R; s.vertexShader = 'uniform float uReach;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n { vec4 o_ = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.); transformed *= 1. - smoothstep(.74, .98, distance(o_.xz, cameraPosition.xz) / uReach); }'); }; m.customProgramCacheKey = () => (k0 ? k0() : '') + '+' + key + '1'; return m; }
  reset() { this.floor.reset(); this.job = this.at = null; this.near = []; this.root.visible = false; for (const m of Object.values(this.mesh)) m.count = 0; }
  update(dt, cam, speed) {
    this.floor.update(dt, cam);
    const g = this.g, on = this.ready && !g.space?.active && !g.underwater?.active && !g.interior?.active && speed < 90 && cam.y - g.terrain.groundAt(cam.x, cam.z) < 48; this.root.visible = !!(on && this.at); if (!on) return;
    if ((this.wait = (this.wait ?? 0) - dt) <= 0) { this.wait = .9; this.key = (g.suburbs?.cover?.version ?? 0) + ':' + (g.terrain.surfaceVersion ?? 0) + ':' + g.stream.near(cam.x, cam.z, 60).length + ':' + this.gone.size; }
    const a = this.at; if (!this.job && (!a || a.key !== this.key || Math.hypot(cam.x - a.x, cam.z - a.z) > 6)) this.job = { x: cam.x, z: cam.z, key: this.key, lat: g.state.hero.lat, lon: g.state.hero.lon, j: null, out: [], recs: g.stream.near(cam.x, cam.z, this.reach + 20) };
    if (this.job) this._work(till(1.1));
  }
  _work(until) {
    const J = this.job, g = this.g, T = g.terrain, cover = g.suburbs?.cover, G = J.grid ??= new PlantGrid(g.frame, this.step), R = this.reach + 6, j0 = G.row(J.z), n = Math.ceil(R / this.step) + 1; J.j ??= -n;
    for (; J.j <= n; J.j++) {
      if (performance.now() > until) return; const j = j0 + J.j, i0 = G.col(J.x, j);
      for (let i = i0 - n; i <= i0 + n; i++) {
        const r = spot(i, j, 41); if (r > .75) continue; const [x, z] = G.at(i, j), d = Math.hypot(x - J.x, z - J.z); if (d > R || this.gone.has(i + ',' + j)) continue; const sat = cover?.frame ? cover.at(x, z) : 0, c = sat > 0 ? sat : mappedSceneryCover(J.recs, x, z); if (c !== 2 && !(isWood(c) && underTrees(g, J.recs, x, z))) continue;
        const y = T.surfaceAt?.(x, z) ?? T.groundAt(x, z); if (!Number.isFinite(y) || y < .3) continue; const f = floorOf(c, J.lat, J.lon, y); if (!f) continue; const patch = spot(Math.floor(i / 5), Math.floor(j / 5), 42); if (r > f[1] * (.45 + .9 * patch)) continue;
        const q = plantOf(f[0], spot(i, j, 43) * .62 + .38 * spot(Math.floor(i / 3), Math.floor(j / 3), 44)), v = spot(i, j, 45), s = q[2] + (q[3] - q[2]) * v; if (!sceneryRoadClear(J.recs, x, z, .5 + s * .2) || !buildingClearForTree(g.buildings, x, y, z, 1.4, true) || g.env.waterColumn?.(x, z)) continue;
        const lie = q[0] === 'log' ? Math.atan2((T.surfaceAt?.(x + 1.2, z) ?? y) - (T.surfaceAt?.(x - 1.2, z) ?? y), 2.4) : 0; J.out.push({ key: i + ',' + j, id: q[0], x, y, z, s, v, lie, d });
      }
    }
    const O = this.O, x0 = Math.round(J.x), z0 = Math.round(J.z), winter = Math.abs(J.lat) < 27 ? 0 : Math.max(0, Math.min(1, g.clock.winter(J.lat))); this.root.position.set(x0, 0, z0); for (const m of Object.values(this.mesh)) m.count = 0; J.out.sort((a, b) => a.d - b.d); let sum = 0;
    for (const q of J.out) { const m = this.mesh[q.id]; if (!m || m.count >= m.instanceMatrix.count) continue; const k = m.count++; sum++; O.position.set(q.x - x0, q.y - .03 * q.s, q.z - z0); O.rotation.set((q.v * 7 % 1 - .5) * .2, q.lie ? 0 : q.v * 6283 % 6.283, q.lie); O.scale.set(q.s, q.s * (.85 + .3 * (q.v * 13 % 1)), q.s); O.updateMatrix(); m.setMatrixAt(k, O.matrix);
      const t = .82 + .36 * (q.v * 29 % 1); if (q.id === 'bracken') this.c.setRGB(.11 + .07 * winter, .25 - .165 * winter, .05 - .025 * winter).multiplyScalar(t); else if (q.id === 'nettle' || q.id === 'shrub') this.c.setRGB(t * (1 + .25 * winter), t * (1 - .18 * winter), t * .9); else this.c.setRGB(t, t, t); m.setColorAt(k, this.c); }
    for (const m of Object.values(this.mesh)) { m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
    this.near = J.out; this.stats.plants = sum; this.at = { x: J.x, z: J.z, key: J.key }; this.root.visible = true; this.job = null;
  }
  /** A blast or a beam clears what grows there; it stays cleared. */
  clear(x, z, r) { let n = 0; for (const q of this.near ?? []) if (Math.hypot(q.x - x, q.z - z) < r && !this.gone.has(q.key)) { this.gone.add(q.key); if (n++ < 6) this.g.fx?.emit('leaf', [q.x, q.y + .4, q.z], 7, [0, 2, 0], 1); } if (this.gone.size > 6000) this.gone = new Set([...this.gone].slice(-4000)); return n; }
}
