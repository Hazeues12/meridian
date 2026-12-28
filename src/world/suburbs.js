// The land between the cities, out to the horizon. Three things, all from open data for the whole world:
//  1. Suburbs: every building in the Overture maps (OpenStreetMap, Microsoft, Google and others) as a light house or block, until the full
//     building arrives near you. Close by from the full map tiles, further out from the thinned ones.
//  2. Cover: what grows or stands on the ground (ESA WorldCover through Overture), for forests and for spotting towns nobody has mapped.
//  3. Estimated houses along real streets in such towns.
import { until as till } from '../core/allowance.js';
import * as THREE from 'three';
import { lon2tx, lat2ty, tileBounds, wrapTileX } from '../core/tiles.js';
import { CURV } from './terrain.js'; import { applySeason } from './season.js';
import { inferHouses, bareSettlements, COVER, COVER_N } from '../data/suburb-tile.js';

const CZ = 12;
export class Cover {
  constructor(client) { this.client = client; this.tiles = new Map(); this.version = 0; this.busy = 0; }
  reset(frame) { this.frame = frame; this.busy = 0; for (const [k, t] of this.tiles) if (!t.g) this.tiles.delete(k); }
  /** Load the squares around a place. */
  want(lat, lon, r = 9000) {
    if (!this.client?.workers?.length) return; const dx = r / (111320 * Math.max(0.05, Math.cos(lat * Math.PI / 180))), dy = r / 111320;
    for (let x = lon2tx(lon - dx, CZ); x <= lon2tx(lon + dx, CZ); x++) for (let y = lat2ty(lat + dy, CZ); y <= lat2ty(lat - dy, CZ); y++) { const X = wrapTileX(x, CZ), k = X + '/' + y, t = this.tiles.get(k); if (t?.g || t?.wait || t?.retry > Date.now() || this.busy >= 2) continue; const n = { wait: true }; this.tiles.set(k, n); this.busy++;
      this.client.area('cover', X, y, CZ, { lat, lon }).then((g) => { n.g = g; n.b = tileBounds(X, y, CZ); this.version++; }).catch(() => { n.retry = Date.now() + 30000; }).finally(() => { n.wait = false; this.busy = Math.max(0, this.busy - 1); }); }
    if (this.tiles.size > 40) for (const k of this.tiles.keys()) { this.tiles.delete(k); if (this.tiles.size <= 30) break; }
  }
  atLL(lat, lon) { const x = ((lon + 180) / 360) * 4096, s = Math.sin(lat * Math.PI / 180), y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 4096, X = Math.floor(x), Y = Math.floor(y), t = this.tiles.get(wrapTileX(X, CZ) + '/' + Y); return t?.g ? t.g[Math.min(COVER_N - 1, Math.floor((y - Y) * COVER_N)) * COVER_N + Math.min(COVER_N - 1, Math.floor((x - X) * COVER_N))] : -1; }
  at(x, z) { const p = this.frame.toLL(x, z); return this.atLL(p.lat, p.lon); }
}

const WALLS = [0xd8d0c0, 0xc9bda8, 0xe3ddd0, 0xb9a48c, 0xcfc9c0, 0xa89a8a, 0xe8e2d6, 0xbfae98], ROOFS = { north: [0x5b5551, 0x6f625a, 0x4b4d50, 0x7d6a5a, 0x59606a], warm: [0xa0614a, 0xab735b, 0x8e5642, 0xb58268, 0x86645a], tin: [0x9a9f9c, 0x8a6a55, 0xb0aca2, 0x7d5743, 0x6f8894], east: [0x4f555c, 0x5e646a, 0x7a4a3c, 0x3f474f, 0x8a8f94] };
const roofSet = (r) => (r?.region === 'Africa' ? 'tin' : r?.region === 'Asia' ? ([392, 156, 158, 344, 408, 410, 446].includes(r.id) ? 'east' : 'tin') : r?.region === 'Europe' || r?.region === 'Latin America & Caribbean' ? 'warm' : 'north');
/** A block, or a house with a gable roof: aRoof is 1 on the roof. The box is 1 x 1 x 1 and the gable rises above it. */
function shape(house) {
  const p = [], r = [], q = (a, b, c, d, k) => { for (const v of [a, b, c, a, c, d]) { p.push(...v); r.push(k); } }, A = [-0.5, 0, -0.5], B = [0.5, 0, -0.5], C = [0.5, 0, 0.5], D = [-0.5, 0, 0.5], t = house ? 0.68 : 1, up = (v) => [v[0], t, v[2]];
  q(B, A, up(A), up(B), 0); q(C, B, up(B), up(C), 0); q(D, C, up(C), up(D), 0); q(A, D, up(D), up(A), 0);
  if (house) { const E = [-0.5, 1, 0], F = [0.5, 1, 0], o = 0.54, y = t - 0.03, a = [-0.53, y, -o], b = [0.53, y, -o], c = [0.53, y, o], d = [-0.53, y, o]; q(b, a, [-0.53, 1, 0], [0.53, 1, 0], 1); q(d, c, [0.53, 1, 0], [-0.53, 1, 0], 1); for (const v of [up(B), F, up(C)].reverse()) { p.push(...v); r.push(0); } for (const v of [up(D), E, up(A)].reverse()) { p.push(...v); r.push(0); } } else q(up(D), up(C), up(B), up(A), 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aRoof', new THREE.Float32BufferAttribute(r, 1)); g.computeVertexNormals(); return g;
}
function material(night) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => {
    applySeason(s); s.uniforms.uNight = night;
    s.vertexShader = 'attribute float aRoof; attribute vec3 aRoofCol; varying vec3 vRoofC, vAt; varying float vRoofK, vSide;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec4 w_ = modelMatrix * instanceMatrix * vec4(transformed, 1.); vec2 d_ = w_.xz - cameraPosition.xz; transformed.y -= dot(d_, d_) * ${CURV.toExponential(4)} / max(length(instanceMatrix[1].xyz), .001); vAt = vec3((abs(normal.x) > .5 ? position.z * length(instanceMatrix[2].xyz) : position.x * length(instanceMatrix[0].xyz)), position.y * length(instanceMatrix[1].xyz), fract(instanceMatrix[3].x * .137 + instanceMatrix[3].z * .071)); vRoofC = aRoofCol; vRoofK = aRoof; vSide = 1. - abs(normal.y); }`);
    s.fragmentShader = 'uniform float uNight; varying vec3 vRoofC, vAt; varying float vRoofK, vSide; float winK;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      winK = 0.; if (vRoofK > .5) diffuseColor.rgb = vRoofC; else if (vSide > .5) { vec2 c_ = vec2(vAt.x / 3.1, vAt.y / 3.); vec2 f_ = fract(c_); float aa = 1. - smoothstep(.2, .7, max(fwidth(c_.x), fwidth(c_.y))); winK = mix(.12, step(.32, f_.x) * step(f_.x, .68) * step(.34, f_.y) * step(f_.y, .78), aa); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20, .25, .31), winK * .75); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uNight > .01 && winK > 0.) totalEmissiveRadiance += vec3(1., .76, .42) * winK * uNight * step(.45, fract(sin(dot(floor(vec2(vAt.x / 3.1, vAt.y / 3.)) + vAt.z * 91., vec2(12.98, 78.23))) * 43758.5)) * 1.1;`);
  }; m.customProgramCacheKey = () => 'suburb'; return m;
}

/** Is a full building already drawn here, or was it until someone broke it? Its middle can be a courtyard, so look at the quarters too.
 *  One that is known but not drawn yet does not count: its stand-in stays until then, or the street would blink. */
function stands(g, x, y, z, w, d, a) {
  const B = g.buildings, is = (px, pz) => { const i = B.containsAt(px, y, pz, true); return i >= 0 && (g.city.shows?.(i) ?? true); };
  if (is(x, z)) return true; const c = Math.cos(a), s = Math.sin(a);
  for (const [u, v] of [[.42, 0], [-.42, 0], [0, .42], [0, -.42], [.3, .3], [-.3, -.3], [.3, -.3], [-.3, .3]]) { const p = u * w, q = v * d; if (is(x + p * c - q * s, z + p * s + q * c)) return true; }
  return false;
}

/** Is a spot inside a park, lawn or wood the map draws? Nobody lives there, and beside streets full of mapped houses an empty lot is simply empty. */
export function greenAt(a) {
  const P = a?.p_poly, R = a?.p_ring, v = a?.p_v, list = []; if (P && R && v) for (let i = 0; i + 1 < P.length; i++) { const s = R[P[i]], e = R[P[i] + 1]; if (e - s < 3) continue; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let k = s; k < e; k++) { x0 = Math.min(x0, v[2 * k]); x1 = Math.max(x1, v[2 * k]); z0 = Math.min(z0, v[2 * k + 1]); z1 = Math.max(z1, v[2 * k + 1]); } list.push([s, e, x0, z0, x1, z1]); }
  return (x, z) => { for (const [s, e, x0, z0, x1, z1] of list) { if (x < x0 || x > x1 || z < z0 || z > z1) continue; let c = false; for (let i = s, j = e - 1; i < e; j = i++) { const zi = v[2 * i + 1], zj = v[2 * j + 1]; if ((zi > z) !== (zj > z) && x < ((v[2 * j] - v[2 * i]) * (z - zi)) / (zj - zi) + v[2 * i]) c = !c; } if (c) return true; } return false; };
}

export class Suburbs {
  /** g: the game. client: a TileClient of its own, so this never delays the streets around you. */
  constructor(g, client, { low = false, light = false } = {}) {
    this.g = g; this.client = client; this.root = new THREE.Group(); this.root.name = 'Suburbs'; g.scene.add(this.root); this.mat = material(g.sky.uniforms.uNight); this.geo = [shape(false), shape(true)]; this.cover = new Cover(client);
    // [zoom, from, to, most per tile]: full tiles near, thinned tiles beyond
    this.rings = light ? [[14, 0, 1700, 1500], [13, 1700, 4500, 900]] : low ? [[14, 0, 2600, 2600], [13, 2600, 7000, 1600]] : [[14, 0, 5200, 7000], [13, 5200, 11500, 5000], [12, 11500, 20000, 3000]]; this.parallel = low ? 1 : 2;
    this.recs = new Map(); this.busy = 0; this.fid = 0; this.t = 0; this.dirty = new Set(); this.stats = { tiles: 0, shown: 0, estimated: 0 }; this.o = new THREE.Object3D(); this.c = new THREE.Color(); this.reset(g.frame);
  }
  reset(frame) { this.frame = frame; this.fid++; this.busy = 0; for (const r of this.recs.values()) this._drop(r); this.recs.clear(); this.dirty.clear(); this.job = null; this.client?.recenter?.(); this.cover.reset(frame); }
  _drop(r) { if (r.mesh) this.stats.tiles--; r.shown = 0; for (const m of r.mesh || []) { this.root.remove(m); m.dispose(); m.geometry.dispose(); } r.mesh = null; }
  _bounds(x, y, z) { const B = tileBounds(x, y, z), a = this.frame.toLocal(B.north, B.west), b = this.frame.toLocal(B.south, B.east); return { x0: a.x, z0: a.z, x1: b.x, z1: b.z }; }
  /** The full buildings changed somewhere: look again at what to hide there. */
  changed(b) { for (const r of this.recs.values()) if (r.mesh && (!b || (r.b.x0 < b.x1 && r.b.x1 > b.x0 && r.b.z0 < b.z1 && r.b.z1 > b.z0))) this.dirty.add(r); }

  /** Are the stand-ins of an area still to be put up? */
  pending(b) { const on = (r) => r.b.x0 < b.x1 && r.b.x1 > b.x0 && r.b.z0 < b.z1 && r.b.z1 > b.z0; if (this.job && on(this.job.r)) return true; for (const r of this.dirty) if (on(r)) return true; return false; }

  update(dt, hero, fs, speed, alt) {
    if (!this.client?.workers?.length) return; const on = !this.g.space?.active && alt < 24000; this.root.visible = on && !this.g.underwater?.active && !this.g.interior?.active; if (!on) return;
    if (this.job) this._work(till(2.2)); else if (this.dirty.size) { let r = null, best = Infinity; for (const q of this.dirty) { const b = q.b, d = Math.hypot(Math.max(0, b.x0 - fs.x, fs.x - b.x1), Math.max(0, b.z0 - fs.z, fs.z - b.z1)) + (14 - q.z) * 900; if (d < best) { best = d; r = q; } } this.dirty.delete(r); if (r.data) this.job = { r, i: 0, first: false, shown: [0, 0] }; }
    if ((this.t -= dt) > 0) return; this.t = 0.5; this.cover.want(hero.lat, hero.lon); if (speed < 900) this._estimate(fs);
    const want = [], keep = new Set(), kx = 111320 * Math.max(0.05, Math.cos(hero.lat * Math.PI / 180));
    for (const [z, r0, r1, cap] of this.rings) { const dx = r1 / kx, dy = r1 / 111320;
      for (let X = lon2tx(hero.lon - dx, z); X <= lon2tx(hero.lon + dx, z); X++) for (let y = lat2ty(hero.lat + dy, z); y <= lat2ty(hero.lat - dy, z); y++) {
        const x = wrapTileX(X, z), key = z + '/' + x + '/' + y; let r = this.recs.get(key); const b = r?.b ?? this._bounds(x, y, z), d = Math.hypot(Math.max(0, b.x0 - fs.x, fs.x - b.x1), Math.max(0, b.z0 - fs.z, fs.z - b.z1)), far = Math.hypot(Math.max(Math.abs(b.x0 - fs.x), Math.abs(b.x1 - fs.x)), Math.max(Math.abs(b.z0 - fs.z), Math.abs(b.z1 - fs.z))); if (d > r1 || far < r0) continue; keep.add(key);
        if (!r) this.recs.set(key, (r = { key, x, y, z, b, cap, ring0: r0 })); if (!r.data && !r.wait && !(r.retry > Date.now())) want.push([d + (z < 14 ? 1500 : 0), r]); } }
    for (const [k, r] of this.recs) if (!keep.has(k) && !r.wait) { const b = r.b, d = Math.hypot(Math.max(0, b.x0 - fs.x, fs.x - b.x1), Math.max(0, b.z0 - fs.z, fs.z - b.z1)); if (d > (this.rings.find((q) => q[0] === r.z)?.[2] ?? 0) + 1200 || !keep.size) { this._drop(r); this.recs.delete(k); this.dirty.delete(r); if (this.job?.r === r) this.job = null; } }
    // which tiles hide under finer ones: a coarse tile keeps only what lies outside the finer ring
    for (const r of this.recs.values()) if (r.mesh && r.ring0 && Math.hypot(fs.x - (r.cx ?? 1e9), fs.z - (r.cz ?? 1e9)) > r.ring0 * 0.14) { const b = r.b, d = Math.hypot(Math.max(0, b.x0 - fs.x, fs.x - b.x1), Math.max(0, b.z0 - fs.z, fs.z - b.z1)); if (d < r.ring0 + 900) this.dirty.add(r); else { r.cx = fs.x; r.cz = fs.z; } }
    if (speed > 2500) return; want.sort((a, b) => a[0] - b[0]);
    for (const [, r] of want) { if (this.busy >= this.parallel) break; const fid = this.fid; r.wait = true; this.busy++;
      this.client.area('boxes', r.x, r.y, r.z, { lat: this.frame.lat0, lon: this.frame.lon0 }, r.cap).then((d) => { if (fid !== this.fid || this.recs.get(r.key) !== r) return; r.data = d; this.dirty.add(r); }).catch(() => { r.retry = Date.now() + 20000; }).finally(() => { r.wait = false; if (fid === this.fid) this.busy--; }); }
  }

  /** Fill one tile's houses and blocks, a little each frame. */
  _work(until) {
    const J = this.job, { r } = J, { box, big } = r.data, n = big.length, tone = r.data.tone, fs = this.g.fs, O = this.o; if (this.recs.get(r.key) !== r) { this.job = null; return; }
    if (!r.mesh) {
      let houses = 0; for (let i = 0; i < n; i++) if (box[i * 6 + 5] < 8.5 && box[i * 6 + 2] * box[i * 6 + 3] < 420) houses++; const counts = [n - houses, houses], cx = (r.b.x0 + r.b.x1) / 2, cz = (r.b.z0 + r.b.z1) / 2;
      r.mesh = counts.map((c, k) => { const g = new THREE.BufferGeometry(); for (const a in this.geo[k].attributes) g.setAttribute(a, this.geo[k].attributes[a]); g.setAttribute('aRoofCol', new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, c) * 3), 3)); const m = new THREE.InstancedMesh(g, this.mat, Math.max(1, c)); m.count = 0; m.position.set(cx, 0, cz); m.name = 'suburb ' + r.key; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, Math.max(0, this.g.terrain.groundAt(cx, cz) || 0) + 100, 0), Math.hypot(r.b.x1 - r.b.x0, r.b.z1 - r.b.z0) / 2 + 700); this.root.add(m); return m; });
      r.roofs = ROOFS[roofSet(this.g.town?.region)]; this.stats.tiles++;
    }
    J.m ??= r.mesh.map((m) => ({ mat: new Float32Array(m.instanceMatrix.count * 16), col: new Float32Array(m.instanceMatrix.count * 3), roof: new Float32Array(m.instanceMatrix.count * 3) })); const cx = r.mesh[0].position.x, cz = r.mesh[0].position.z;
    J.full ??= (this.g.stream?.near?.(cx, cz, 1) ?? []).filter((q) => q.detailDone && !q.detailCut && !q.tile?.baked && q.blk?.n && this.g.city.recs.get(q.key)?.cell?.detail === 0); const full = J.full; // tiles whose every building already stands there in full
    J.taken ??= [...this.g.city.recs.values()].filter((q) => q.cell?.bMesh && !q.key.includes(':')).map((q) => q.b); // blocks the far skyline has handed over: what they leave out for being small is ours
    const taken = (x, z) => J.taken.some((q) => x >= q.x0 && x < q.x1 && z >= q.z0 && z < q.z1);
    for (; J.i < n; J.i++) {
      if ((J.i & 63) === 0 && performance.now() > until) return; const o = J.i * 6, x = box[o], z = box[o + 1], w = box[o + 2], d = box[o + 3], h = box[o + 5];
      if (r.ring0 && Math.hypot(x - fs.x, z - fs.z) < r.ring0) continue; if (big[J.i] && !taken(x, z)) continue; if (Math.hypot(x - fs.x, z - fs.z) < 5200 && full.some((q) => x >= q.b.x0 && x < q.b.x1 && z >= q.b.z0 && z < q.b.z1)) continue; // the skyline (world/farcity.js) or the full tile has it
      const y = this.g.terrain.groundAt(x, z); if (y < -0.4 && h < 9) continue; if (Math.hypot(x - fs.x, z - fs.z) < 9500 && stands(this.g, x, y + 1.2, z, w, d, box[o + 4])) continue; // the full building is here
      const k = h < 8.5 && w * d < 420 ? 1 : 0, s = J.shown[k]++, M = J.m[k], v = tone[J.i] / 256; O.position.set(x - cx, y - 1, z - cz); O.rotation.set(0, -box[o + 4], 0); O.scale.set(w, (k ? h + Math.min(2.4, d * 0.22) : h) + 1, d); O.updateMatrix(); O.matrix.toArray(M.mat, s * 16);
      const c = this.c.setHex(WALLS[Math.floor(v * WALLS.length)]); M.col.set([c.r, c.g, c.b], s * 3); const q = this.c.setHex(k ? r.roofs[Math.floor(v * 31) % r.roofs.length] : [0x8b8a86, 0x9d9a93, 0x77797b][Math.floor(v * 17) % 3]); M.roof.set([q.r, q.g, q.b], s * 3);
    }
    let shown = 0; r.mesh.forEach((m, k) => { m.instanceMatrix.array.set(J.m[k].mat); m.instanceMatrix.needsUpdate = true; m.instanceColor ??= new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3); m.instanceColor.array.set(J.m[k].col); m.instanceColor.needsUpdate = true; const R = m.geometry.attributes.aRoofCol; R.array.set(J.m[k].roof); R.needsUpdate = true; m.count = J.shown[k]; m.visible = m.count > 0; shown += m.count; });
    r.shown = shown; r.cx = fs.x; r.cz = fs.z; this.job = null; let all = 0; for (const q of this.recs.values()) all += q.shown || 0; this.stats.shown = all;
  }

  /** Towns that satellites see but no map has buildings for: put estimated houses along their real streets. */
  _estimate(fs) {
    const S = this.g.stream, B = this.g.buildings; for (const r of S.near(fs.x, fs.z, 900)) {
      if (r.estDone || !r.detailDone || r.detailCut || r.tile.baked) continue; const cells = []; let ready = true; for (let i = 0; i < 24 && ready; i++) for (let j = 0; j < 24; j++) { const c = this.cover.at(r.b.x0 + (r.b.x1 - r.b.x0) * (i + 0.5) / 24, r.b.z0 + (r.b.z1 - r.b.z0) * (j + 0.5) / 24); if (c < 0) { ready = false; break; } if (c === COVER.urban) cells.push(1); } if (!ready) continue; r.estDone = true;
      const km2 = (r.b.x1 - r.b.x0) * (r.b.z1 - r.b.z0) / 1e6 * cells.length / 576, known = r.blk.n + (r.extra?.blk.n ?? 0), town = km2 >= 0.02 && known <= km2 * 420; // about 4 buildings a hectare means it is mapped
      const count = (x, z, q) => { let n = 0; B.queryRadius(x, z, q, () => { n++; }); return n; }, dry = (x, z) => !this.g.env.waterColumn(x, z), green = greenAt(r.tile.arrays), open = (x, z) => !green(x, z) && count(x, z, 260) < 14, bare = bareSettlements(r.tile.places, count, dry); if (!town && !bare.length) continue;
      const inBare = (x, z) => bare.some((q) => Math.hypot(x - q.x, z - q.z) < q.r), tile = inferHouses(r.tile.arrays, (x, z) => (town && this.cover.at(x, z) === COVER.urban) || inBare(x, z), (x, z, q) => count(x, z, q) === 0 && dry(x, z) && open(x, z), Math.round((town ? km2 * 900 : 0) + bare.reduce((n, q) => n + q.n * 2, 0)), bare, r.x * 4099 + r.y); if (tile) { tile.keys = tile.keys.map((k) => { const [X, Z] = k.slice(4).split(',').map(Number), q = this.frame.toLL(X / 10, Z / 10); return `est:${q.lat.toFixed(5)},${q.lon.toFixed(5)}`; }); S.addEstimated(r, tile); this.stats.estimated += tile.keys.length; this.changed(r.b); } return;
    }
  }
}
