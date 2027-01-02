// Trees beyond the ones you can touch. Woods stand where satellites see tree cover (ESA WorldCover through Overture Maps), with odd trees in
// scrub, farmland and gardens. Each spot is fixed, so the same tree is there when you come back. Every tree is one small shape, drawn in
// batches; further out one shape stands for a clump. Near trees (world/breakables.js) take over within about 150 m.
import { until as till } from '../core/allowance.js';
import * as THREE from 'three';
import { treeFar, leafCards } from './tree-kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flora } from '../data/flora.js'; import { PlantGrid, spot, pointKey, treeHeight, woodHeight, woodWidth, isWood, crownHeight } from './plant-grid.js';
import { treeChance, plantCrown } from '../data/canopy.js';
import { applySeason } from './season.js'; import { iceSheet } from './elevation.js'; import { CURV } from './terrain.js';
import { sceneryRoadClear, buildingClearForTree, sceneryMapKey, mappedSceneryCover } from './scenery-clearance.js';
/** How likely a tree spot is taken, by land cover class (see data/suburb-tile.js). */
export const COVER_TREES = { 1: 0.92, 8: 0.9, 2: 0.17, 3: 0.05, 4: 0.012, 5: 0.14, 6: 0.14, 7: 0.006 };
/** Metres between tree spots, strong machines and phones: the woods and the trees beside you must use the same. */
export const TREE_STEP = [10, 12];
function tint(g, hex, dark = 1) { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const c = new THREE.Color(hex), p = g.attributes.position, a = new Float32Array(p.count * 3); g.computeBoundingBox(); const b = g.boundingBox; for (let i = 0; i < p.count; i++) { const t = dark + (1 - dark) * (p.getY(i) - b.min.y) / (b.max.y - b.min.y || 1); a.set([c.r * t, c.g * t, c.b * t], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
// 0-3 and 5-7 are the kit's trees seen from afar; 4 is a plain cypress spire
const SHAPES = () => [treeFar('broad0'), treeFar('pine0'), treeFar('palm'), treeFar('umbrella'),
  mergeGeometries([tint(new THREE.CylinderGeometry(0.02, 0.03, 0.2, 4, 1, true).translate(0, 0.1, 0), 0x5b4636), tint(new THREE.IcosahedronGeometry(0.5, 0).scale(0.22, 0.95, 0.22).translate(0, 0.55, 0), 0xffffff, 0.55)]),
  treeFar('broad1'), treeFar('broad2'), treeFar('pine1')];
const LOOK = [0, 1, 2, 3, 4, 0, 0, 1], pick = (k, v) => k === 0 ? [0, 5, 6][Math.floor(v * 97) % 3] : k === 1 ? [1, 7][Math.floor(v * 97) % 2] : k;
const KIND = { broadleaf: 0, cherry: 0, gum: 0, pine: 1, palm: 2, umbrella: 3, cactus: 3, column: 4 }; // how each looks from afar
const GREEN = [[0x4f7a34, 0x5d8a3c, 0x466f33, 0x6d8f45], [0x2f5a3a, 0x3a6640, 0x2a4f38, 0x476f48], [0x6a9440, 0x7aa24a, 0x5d8a3a, 0x86a850], [0x6f7f3c, 0x7d8a45, 0x66773a, 0x8a914c], [0x2c4a30, 0x35543a, 0x27432c, 0x3d5c40]];

export class Forest {
  constructor(g, { low = false, light = false } = {}) {
    this.g = g; this.cap = light ? 1200 : low ? 4200 : 17000; this.root = new THREE.Group(); this.root.name = 'Forest'; g.scene.add(this.root); this.job = null; this.stats = { trees: 0 }; this.nextCheck=0;
    // [from, to, spots per side, size]: single trees, then clumps. A clump stands on one of the spots it stands for, and only if that tree exists.
    this.step = TREE_STEP[low ? 1 : 0]; this.rings = low ? [[105, 420, 1, 1], [420, 1100, 3, 2.2]] : [[145, 620, 1, 1], [620, 1500, 3, 1.9], [1500, 3600, 6, 3.6]];
    const mk = (flat) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: flat }); m.onBeforeCompile = (s) => { applySeason(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n { vec4 w_ = modelMatrix * instanceMatrix * vec4(transformed, 1.); vec2 d_ = w_.xz - cameraPosition.xz; transformed.y -= dot(d_, d_) * ${CURV.toExponential(4)} / max(length(instanceMatrix[1].xyz), .001); }`); }; m.customProgramCacheKey = () => 'forest'; return m; }, m = mk(true), leafy = leafCards(mk(false));
    this.mesh = SHAPES().map((geo, k) => { const n = Math.ceil(this.cap / 2), i = new THREE.InstancedMesh(geo, k === 4 ? m : leafy, n); i.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); i.count = 0; i.frustumCulled = false; i.name = 'forest ' + k; this.root.add(i); return i; }); this.o = new THREE.Object3D(); this.c = new THREE.Color(); this.d = new THREE.Color();
  }
  reset() { this.job = null; this.at = null; this.nextCheck=0; for (const m of this.mesh) m.count = 0; }
  update(dt, cam, speed) {
    const g = this.g, cover = g.suburbs?.cover, above = cam.y - g.terrain.groundAt(cam.x, cam.z), on = !g.space?.active && !g.underwater?.active && !g.interior?.active && above < 2600 && (cover?.frame||g.stream); this.root.visible = !!on; if (!on) return;
    this.nextCheck-=dt;const a=this.at;
    if(this.nextCheck<=0||this.mapKey==null){this.nextCheck=.85;this.mapKey=sceneryMapKey(g.stream.near(cam.x,cam.z,this.rings.at(-1)[1]+80));}
    const revision=this.mapKey+':'+(g.terrain.surfaceVersion??0)+':'+(g.terrain.canopyVersion??0),f=g.fs??cam;
    if (!this.job && speed < 1500 && (!a || Math.hypot(cam.x - a.x, cam.z - a.z) > 70 + speed * 0.25 || a.v !== (cover?.version??0)||a.revision!==revision)) this.job = { x: cam.x, z: cam.z, fx:f.x,fz:f.z,revision, v: cover?.version??0, ring: 0, j: null, n: [], lon: g.state.hero.lon ?? 0, out: this.mesh.map(() => []), lat: g.state.hero.lat, winter: Math.abs(g.state.hero.lat) < 27 ? 0 : g.clock.winter(g.state.hero.lat) };
    if (this.job) this._work(till(speed > 200 ? 2.4 : 1.4));
  }
  _work(until) {
    const J = this.job, g = this.g, cover = g.suburbs.cover, T = g.terrain, B = g.buildings, lat = Math.abs(J.lat), treeline = lat > 72.6 || J.lat < -56 || iceSheet(J.lat, J.lon) != null ? -1 : lat < 20 ? 3900 : Math.max(150, 4300 - (lat - 20) * 78);
    // single trees where the aerial photo shows a crown
    if (!J.crowns) { J.crowns = T.crownsNear?.(J.x, J.z, this.rings[0][0], this.rings[0][1]) ?? []; J.ci = 0; if (J.crowns.length > this.cap * 0.8) J.crowns.length = Math.floor(this.cap * 0.8); J.recs = g.stream.near(J.x, J.z, this.rings[0][1] + 50); }
    for (; J.ci < J.crowns.length; J.ci++) {
      if (!(J.ci & 7) && performance.now() > until) return; const [cx, cz, size] = J.crowns[J.ci], [a, b] = pointKey(g.frame, cx, cz), v = spot(a, b, 4);
      const y = T.scenerySurfaceAt?.(cx, cz) ?? T.groundAt(cx, cz); if (!Number.isFinite(y) || y < 0.4 || y > treeline) continue; const q = g.frame.toLL(cx, cz); if (g.hf.mapWater?.(q.lat, q.lon) > 0) continue;
      const sat = cover?.frame ? cover.at(cx, cz) : 0, wood = isWood(sat > 0 ? sat : mappedSceneryCover(J.recs, cx, cz)), sort = flora(J.lat, J.lon, v, !wood, y), k = KIND[sort] ?? 0;
      const t = plantCrown(cx, cz, crownHeight(size, spot(a, b, 5)) * (wood ? 1.7 : 1), (x, z, h) => sceneryRoadClear(J.recs, x, z, 0.4) && buildingClearForTree(B, x, y, z, h)); if (t) J.out[pick(k, v)].push(t.x, y - 0.2, t.z, wood ? woodWidth(sort, t.h) : t.h, t.h, v);
    }
    for (; J.ring < this.rings.length; J.ring++) {
      const [r0, r1, K, size] = this.rings[J.ring], G = J.grid ??= new PlantGrid(g.frame, this.step), S = this.step * K, j0 = Math.round(G.row(J.z) / K), n = Math.ceil(r1 / S) + 1; J.j ??= -n;
      for (; J.j <= n; J.j++) {
        if (performance.now() > until) return; const bj = j0 + J.j, recs = g.stream.near(J.x, bj * S + G.z0, r1 + 50), i0 = Math.round(G.col(J.x, bj * K) / K);
        for (let i = -n; i <= n; i++) {
          const [gi, gj] = G.lead(i0 + i, bj, K), [x, z] = G.at(gi, gj), d = Math.hypot(x - J.x, z - J.z); if (d < r0 || d >= r1) continue; const satellite=cover?.frame?cover.at(x,z):0,c=satellite>0?satellite:mappedSceneryCover(recs,x,z),seen=T.canopyAt?.(x,z)??-1,want=treeChance(COVER_TREES[c]??0,c,seen); if (!want||J.ring===0&&seen>=0&&!((c===1||c===8)&&seen<.2)) continue; if (spot(gi, gj, 6) < 0.25 && size === 1) continue; /* undergrowth: too low to see from here */ const h = spot(gi, gj, 3); if (h > want * (size > 1 && want < 0.5 ? 0.75 : 1)) continue;
          const y = T.scenerySurfaceAt?.(x,z)??T.surfaceAt?.(x,z)??T.groundAt(x,z);
          if(!Number.isFinite(y)||y<.4||y>treeline)continue;
          const q=g.frame.toLL(x,z);if(g.hf.mapWater?.(q.lat,q.lon)>0)continue;
          if(Math.hypot(x-J.fx,z-J.fz)<(this.rings[0][0]+7)&&recs.some(r=>x>=r.b.x0&&x<r.b.x1&&z>=r.b.z0&&z<r.b.z1))continue;
          const v = spot(gi, gj, 4), sort = flora(J.lat, J.lon, v, false, y), wood = isWood(c), k = y > treeline * 0.62 ? (v < 0.8 ? 1 : 0) : KIND[sort] ?? 0, H = (wood ? woodHeight : treeHeight)(sort, spot(gi, gj, 5), J.lat) * (c === 8 ? .55 : 1), Wd = wood ? woodWidth(sort, H) : H; if(!sceneryRoadClear(recs,x,z,Math.max(.7,H*size*.15))||!buildingClearForTree(B,x,y,z,H,false,size))continue; J.out[pick(k, v)].push(x, y - 0.2, z, Wd * (size > 1 ? size * 0.95 : 1), H * (size > 1 ? 1.05 : 1), v);
        }
      }
      J.j = null;
    }
    const x0 = Math.round(J.x), z0 = Math.round(J.z), O = this.o; this.root.position.set(x0, 0, z0); let total = 0;
    this.mesh.forEach((m, k) => { const q = J.out[k], all = q.length / 6, max = m.instanceMatrix.count, keep = max / Math.max(1, all); let s = 0; for (let f = 0; f < all && s < max; f++) { const o = f * 6; if (keep < 1 && q[o + 5] * 5077 % 1 > keep) continue; /* too many: always the same ones stay out */ O.position.set(q[o] - x0, q[o + 1], q[o + 2] - z0); O.rotation.set(0, q[o + 5] * 6.28, 0); O.scale.set(q[o + 3], q[o + 4], q[o + 3]); O.updateMatrix(); m.setMatrixAt(s, O.matrix); const G = GREEN[LOOK[k]]; this.c.setHex(G[Math.floor(q[o + 5] * 39) % G.length]); if (LOOK[k] === 0 && J.winter > 0) { const w = J.winter * (0.75 + 0.35 * q[o + 5]); this.c.lerp(this.d.setHex(0xb08355), Math.min(1, w * 1.5) * 0.85); if (w > 0.6) this.c.lerp(this.d.setHex(0x6d6258), Math.min(1, (w - 0.6) / 0.3)); } m.setColorAt(s++, this.c); } m.count = s; total += s; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
    this.stats.trees = total; this.at = { x: J.x, z: J.z, v: J.v,revision:J.revision }; this.job = null;
  }
}
