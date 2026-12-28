// Far skyline: low-detail 3D buildings beyond the detailed city, out to ~14 km, so cities stand up as skylines from the air
// and on the horizon. Real footprints (OpenStreetMap z14 tiles, painted-map worker) reduced to oriented boxes with real heights;
// only taller or bigger buildings, tallest first. No collision, no damage: these are scenery. A far box hides itself as soon as
// the detailed tile it sits in is loaded, so the two never double up or leave a gap.
import * as THREE from 'three';
import { lon2tx, lat2ty, tileBounds, tileKey, wrapTileX } from '../core/tiles.js';
import { CURV } from './terrain.js';
import { LOW_POWER,PC_FAST } from '../core/device.js';
import { applySeason } from './season.js';

const Z = 14;
export const FAR = PC_FAST?{r:8500,cap:450,inflight:1}:LOW_POWER ? { r: 10000, cap: 900, inflight: 2 } : { r: 18000, cap: 3400, inflight: 3 };
const PALETTE = [0xc9c3b8, 0xb8b2a8, 0xa9a49d, 0xd3cdc2, 0xa88f7c, 0x9aa3ad, 0xbfc6cc, 0x8e959c];

function farMaterial() {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (sh) => {
    applySeason(sh);
    sh.uniforms.uNight = m.userData.uNight;
    sh.vertexShader = 'varying vec3 vWP_; varying float vSide_;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec4 wp_ = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vWP_ = wp_.xyz; vSide_ = 1.0 - abs(objectNormal.y);
        vec2 d_ = wp_.xz - cameraPosition.xz; transformed.y -= dot(d_, d_) * ${CURV.toExponential(4)} / max(length(instanceMatrix[1].xyz), 0.001); } // the drop is in metres; the box is scaled per building`);
    // lit windows at night: floors every 3.4 m, bays every 4 m, about half of them on
    sh.fragmentShader = 'uniform float uNight; varying vec3 vWP_; varying float vSide_;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (vSide_ > 0.5) { // by day: rows of windows, darker glass with a little sky in it, fading to an even tone far off
        float fy = fract(vWP_.y / 3.4), bx = (vWP_.x + vWP_.z) / 4.0, fx = fract(bx);
        float aa = 1.0 - smoothstep(0.15, 0.5, max(fwidth(bx), fwidth(vWP_.y / 3.4)));
        float win = mix(0.35, step(0.32, fy) * step(fy, 0.82) * step(0.22, fx) * step(fx, 0.82), aa);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.4, 0.5), win * 0.55 * (1.0 - uNight));
      }`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (uNight > 0.01 && vSide_ > 0.5) {
        float fl = floor(vWP_.y / 3.4), fy = fract(vWP_.y / 3.4), bx = (vWP_.x + vWP_.z) / 4.0, fx = fract(bx);
        float aa = 1.0 - smoothstep(0.12, 0.42, max(fwidth(bx), fwidth(vWP_.y / 3.4))); // far away: the average glow, not static
        float lit = mix(0.08 + 0.3 * fract(sin(dot(floor(vWP_.xz * 0.02), vec2(12.9898, 78.233))) * 43758.5453), step(0.52, fract(sin(fl * 12.9898 + floor(bx) * 78.233) * 43758.5453)), aa);
        float win = mix(0.27, step(0.3, fy) * step(fy, 0.8) * step(0.25, fx) * step(fx, 0.8), aa);
        totalEmissiveRadiance += vec3(1.0, 0.82, 0.55) * win * lit * uNight * 0.9;
      }`);
  };
  m.userData.uNight = { value: 0 };
  m.customProgramCacheKey = () => 'far-city';
  return m;
}

export class FarCity {
  /** deps: { scene, client (DrapeClient), frame, groundAt(x,z), nearReady(key) -> bool } */
  constructor(deps) {
    Object.assign(this, deps);
    this.group = new THREE.Group(); this.scene.add(this.group);
    this.geo = new THREE.BoxGeometry(1, 1, 1); this.geo.translate(0, 0.5, 0);
    this.mat = farMaterial();
    this.recs = new Map(); this.inflight = 0; this.frameId = 0; this.dirty = new Set();
    this.stats = { tiles: 0, buildings: 0, failed: 0 };
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._p = new THREE.Vector3(); this._y = new THREE.Vector3(0, 1, 0); this._c = new THREE.Color();
  }

  reset(frame) { for (const r of this.recs.values()) this._drop(r); this.recs.clear(); this.dirty.clear(); this.frame = frame; this.frameId++;this.inflight=0; }

  _box(x, y) {
    const B = tileBounds(x, y, Z), a = this.frame.toLocal(B.north, B.west), b = this.frame.toLocal(B.south, B.east);
    return { cx: (a.x + b.x) / 2, cz: (a.z + b.z) / 2, r: Math.hypot(b.x - a.x, b.z - a.z) / 2 };
  }

  /** The detailed city changed: re-check which far boxes to hide (cheap; a few tiles per frame). */
  nearChanged() { for (const r of this.recs.values()) if (r.mesh) this.dirty.add(r.key); }
  /** Finer ground arrived: re-seat far boxes too. */
  reground() { this.nearChanged(); }

  update(lat, lon, hx, hz, speed, night) {
    this.mat.userData.uNight.value = night;
    if (!this.client?.ok) return;
    const R = this.stabilityTier>=2?4200:this.stabilityTier===1?6200:FAR.r, kx = Math.max(0.05, Math.cos((lat * Math.PI) / 180)) * 111320;
    const x0 = lon2tx(lon - R / kx, Z), x1 = lon2tx(lon + R / kx, Z), y0 = lat2ty(lat + R / 111320, Z), y1 = lat2ty(lat - R / 111320, Z);
    const want = [];
    for (let rawX=x0;rawX<=x1;rawX++) for (let y=y0;y<=y1;y++) {
      const x=wrapTileX(rawX,Z);
      const key = tileKey(Z, x, y);
      let r = this.recs.get(key);
      if (!r) { r = { key, x, y, state: 'idle', b: this._box(x, y) }; this.recs.set(key, r); }
      const d = Math.hypot(r.b.cx - hx, r.b.cz - hz);
      if (d - r.b.r > R) continue;
      if (r.state === 'idle' && !this.nearReady(key)) want.push({ r, d });
    }
    for (const r of this.recs.values()) if (Math.hypot(r.b.cx - hx, r.b.cz - hz) - r.b.r > R + 2500) { this._drop(r); if (r.state !== 'loading') this.recs.delete(r.key); }
    let n = 0; for (const key of this.dirty) { const r = this.recs.get(key); if (r?.mesh) this._fill(r); this.dirty.delete(key); if (++n >= 3) break; }
    if (speed > 700||this.deferNew) return;
    want.sort((a, b) => a.d - b.d);
    for (const { r, d } of want) {
      if (this.inflight >= (this.ascentLoad?1:FAR.inflight)) break;
      const fid = this.frameId; r.state = 'loading'; this.inflight++;
      const farOut = d > R * 0.7; // the outer ring keeps only the bigger buildings
      this.client.paint({ kind: 'buildings', origin: { lat: this.frame.lat0, lon: this.frame.lon0 }, x: r.x, y: r.y, minH: farOut ? 20 : 10, minArea: farOut ? 3000 : 800, cap: farOut ? (this.stabilityTier>=2?100:FAR.cap / 3 | 0) : this.stabilityTier>=2?180:FAR.cap })
        .then((res) => { if (fid !== this.frameId || this.recs.get(r.key) !== r) return; r.data = res; r.state = 'ready'; this._make(r); })
        .catch(() => { if (fid === this.frameId) { r.state = 'idle'; this.stats.failed++; } })
        .finally(() => { if(fid===this.frameId)this.inflight--; });
    }
  }

  _make(r) {
    const n = r.data.col.length; if (!n) return;
    const mesh = new THREE.InstancedMesh(this.geo, this.mat, n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    for (let i = 0; i < n; i++) {
      const c = r.data.col[i] || PALETTE[(i * 2654435761 >>> 28) % PALETTE.length];
      this._c.setHex(c); if (r.data.box[i * 7 + 5] > 60) this._c.lerp(new THREE.Color(0x8fa2b5), 0.35); // towers read glassier
      mesh.setColorAt(i, this._c);
    }
    r.mesh = mesh; this.group.add(mesh); this._fill(r); this.stats.tiles++; this.stats.buildings += n;
  }

  _fill(r) {
    const b = r.data.box, n = r.data.col.length, hide = this.nearReady(r.key), m = this._m;
    let shown = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 7;
      if (hide) m.makeScale(0, 0, 0);
      else {
        const g = this.groundAt(b[o], b[o + 1]);
        this._p.set(b[o], g + b[o + 6] - (b[o + 6] > 0 ? 0 : 2), b[o + 1]);
        this._q.setFromAxisAngle(this._y, -b[o + 4]);
        this._s.set(b[o + 2], b[o + 5] - b[o + 6] + (b[o + 6] > 0 ? 0 : 2), b[o + 3]);
        m.compose(this._p, this._q, this._s); shown++;
      }
      r.mesh.setMatrixAt(i, m);
    }
    r.mesh.instanceMatrix.needsUpdate = true; r.mesh.visible = shown > 0; r.shown = shown;
  }

  _drop(r) {
    if (r.mesh) { this.group.remove(r.mesh); r.mesh.dispose(); this.stats.buildings -= r.data.col.length; this.stats.tiles--; }
    r.mesh = null; r.data = null; if (r.state === 'ready') r.state = 'idle';
  }

  /** Far buildings currently drawn. */
  shown() { let n = 0; for (const r of this.recs.values()) if (r.mesh?.visible) n += r.shown; return n; }
}
