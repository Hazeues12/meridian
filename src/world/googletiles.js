// Google Photorealistic 3D Tiles as the far layer: the real scanned city beyond our breakable one.
// Google sends a single scanned shell (nothing in it can break), so it is cut away within `near` metres of the
// camera, where our own buildings stand. Tiles arrive in Earth-centred coordinates; every vertex is converted once,
// in double precision, into the game's flat local frame, and the shared curvature shader bends it like the rest.
// The player's own API key comes from Options and stays in their browser (localStorage). Nothing is cached:
// the Map Tiles API terms forbid storing the content, so tiles stream live only.
import * as THREE from 'three';
import { CURV } from './terrain.js';

export const GKEY = 'meridian.googleKey'; // the player's own Google Maps Platform key: kept in this browser only, never in a save or the repo
export function googleKey() { try { return localStorage.getItem(GKEY) || ''; } catch { return ''; } }
export function setGoogleKey(k) { try { if (k) localStorage.setItem(GKEY, k); else localStorage.removeItem(GKEY); } catch { /* private mode: key lasts this visit only */ } }

const A = 6378137, F = 1 / 298.257223563, E2 = F * (2 - F), B = A * (1 - F), EP2 = (A * A - B * B) / (B * B);
const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;

/** WGS84 lat/lon (deg) and ellipsoid height (m) → Earth-centred metres. */
export function geodeticToEcef(lat, lon, h, out = [0, 0, 0]) {
  const p = rad(lat), l = rad(lon), s = Math.sin(p), N = A / Math.sqrt(1 - E2 * s * s);
  out[0] = (N + h) * Math.cos(p) * Math.cos(l); out[1] = (N + h) * Math.cos(p) * Math.sin(l); out[2] = (N * (1 - E2) + h) * s;
  return out;
}

/** Earth-centred metres → WGS84 lat/lon (deg) and ellipsoid height (m). Bowring's method: millimetre-accurate near the surface. */
export function ecefToGeodetic(x, y, z, out = { lat: 0, lon: 0, h: 0 }) {
  const p = Math.hypot(x, y), th = Math.atan2(z * A, p * B), st = Math.sin(th), ct = Math.cos(th);
  const lat = Math.atan2(z + EP2 * B * st * st * st, p - E2 * A * ct * ct * ct), s = Math.sin(lat), N = A / Math.sqrt(1 - E2 * s * s);
  out.lat = deg(lat); out.lon = deg(Math.atan2(y, x));
  out.h = Math.abs(Math.cos(lat)) > 1e-6 ? p / Math.cos(lat) - N : Math.abs(z) / Math.abs(s) - N * (1 - E2);
  return out;
}

/**
 * Matrix taking Earth-centred coordinates to the game frame near one point: that point lands at (px, py, pz),
 * east → +x, up → +y, north → -z. Used only so the tile loader picks detail levels around the real camera.
 */
export function ecefToLocalMatrix(lat, lon, h, px, py, pz, out = new THREE.Matrix4()) {
  const p = rad(lat), l = rad(lon), sp = Math.sin(p), cp = Math.cos(p), sl = Math.sin(l), cl = Math.cos(l);
  const e = [-sl, cl, 0], n = [-sp * cl, -sp * sl, cp], u = [cp * cl, cp * sl, sp], o = geodeticToEcef(lat, lon, h);
  const row = (v, s) => [v[0] * s, v[1] * s, v[2] * s, -(v[0] * o[0] + v[1] * o[1] + v[2] * o[2]) * s];
  const rx = row(e, 1), ry = row(u, 1), rz = row(n, -1);
  return out.set(rx[0], rx[1], rx[2], rx[3] + px, ry[0], ry[1], ry[2], ry[3] + py, rz[0], rz[1], rz[2], rz[3] + pz, 0, 0, 0, 1);
}

/** Rewrite a tile mesh's positions (given its Earth-centred matrix) into the frame: x/z from lat/lon, y = ellipsoid height. */
export function warpPositions(pos, ecefMatrix, frame) {
  const m = ecefMatrix.elements, g = { lat: 0, lon: 0, h: 0 };
  for (let i = 0; i < pos.count; i++) {
    const x0 = pos.getX(i), y0 = pos.getY(i), z0 = pos.getZ(i);
    const x = m[0] * x0 + m[4] * y0 + m[8] * z0 + m[12], y = m[1] * x0 + m[5] * y0 + m[9] * z0 + m[13], z = m[2] * x0 + m[6] * y0 + m[10] * z0 + m[14];
    ecefToGeodetic(x, y, z, g);
    const L = frame.toLocal(g.lat, g.lon);
    pos.setXYZ(i, L.x, g.h, L.z);
  }
  pos.needsUpdate = true;
}

const NEAR_VERT_DECL = 'varying vec3 vGT;';
const NEAR_FRAG = `varying vec3 vGT; uniform float uGNear;
float gtHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`;

export class GoogleTiles {
  /** deps: { scene, camera, renderer, frame, groundAt(x,z), near (m), onCredit(text) } */
  constructor(deps) {
    Object.assign(this, deps);
    this.root = new THREE.Group(); this.root.name = 'google-3d'; this.scene.add(this.root);
    this.uNear = { value: this.near };
    this.datum = 0; this.aligned = false; this.meshes = new Set(); this.offset = new THREE.Matrix4();
    this.state = 'off'; this.error = ''; this.credit = ''; this._t = 0; this._ray = new THREE.Raycaster(); this._m = new THREE.Matrix4();
    this.stats = { tiles: 0, meshes: 0 };
  }

  get active() { return this.state === 'on' || this.state === 'loading'; }

  /** Start streaming. opts: { key } for Google, or { url } for a plain 3D Tiles tileset (tests). */
  async start(opts) {
    this.stop(); this.opts = opts; this.state = 'loading'; this.error = '';
    const gen = ++this._gen;
    try {
      const [{ TilesRenderer }, plugins] = await Promise.all([import('3d-tiles-renderer'), import('3d-tiles-renderer/plugins')]);
      if (gen !== this._gen) return;
      const url = opts.url || 'https://tile.googleapis.com/v1/3dtiles/root.json';
      const t = new TilesRenderer(url);
      if (opts.key) t.registerPlugin(new plugins.GoogleCloudAuthPlugin({ apiToken: opts.key, autoRefreshToken: true }));
      const { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js');
      const draco = new DRACOLoader().setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/'); // Google's tiles are Draco-compressed
      t.registerPlugin(new plugins.GLTFExtensionsPlugin({ dracoLoader: draco }));
      t.errorTarget = 16; // a backdrop: coarser than Google's default, far fewer downloads
      t.setCamera(this.camera); t.setResolutionFromRenderer(this.camera, this.renderer);
      t.group.matrixAutoUpdate = false; this.root.add(t.group);
      t.addEventListener('load-model', (e) => this._adopt(e.scene));
      t.addEventListener('dispose-model', (e) => e.scene.traverse((o) => this.meshes.delete(o)));
      t.addEventListener('load-error', (e) => { if (!e.tile) { this.state = 'error'; this.error = String(e.error?.message || e.error || 'could not load'); } });
      t.addEventListener('load-tileset', () => { if (this.state === 'loading') this.state = 'on'; });
      this.tiles = t;
    } catch (err) { this.state = "error"; this.error = String(err?.message || err); this.stack = err?.stack; }
  }

  stop() {
    this._gen = (this._gen || 0) + 1;
    if (this.tiles) { this.root.remove(this.tiles.group); this.tiles.dispose(); this.tiles = null; }
    this.meshes.clear(); this.state = 'off'; this.credit = ''; this.aligned = false; this.onCredit?.('');
  }

  /** The game moved to a new flat frame: every converted vertex is stale, so stream again. */
  reset(frame) { this.frame = frame; if (this.opts && this.state !== 'off') this.start(this.opts); }

  _adopt(tileScene) {
    tileScene.updateMatrixWorld(true); // tile-local → Earth-centred (the tileset group is not applied yet)
    tileScene.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry; if (!g?.attributes?.position) return;
      warpPositions(g.attributes.position, o.matrixWorld, this.frame);
      g.deleteAttribute('normal'); g.computeBoundingSphere(); g.computeBoundingBox();
      o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; o.matrixWorld.copy(this.offset);
      o.castShadow = false; o.receiveShadow = false;
      for (const m of [].concat(o.material)) this._patch(m);
      this.meshes.add(o);
    });
  }

  _patch(m) {
    if (m.userData.gt) return; m.userData.gt = true;
    m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4; // wins over our terrain where the two coincide
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uGNear = this.uNear;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + NEAR_VERT_DECL)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec4 wp_ = modelMatrix * vec4(transformed, 1.0); vGT = wp_.xyz; vec2 d_ = wp_.xz - cameraPosition.xz; transformed.y -= dot(d_, d_) * ${CURV.toExponential(4)}; }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + NEAR_FRAG)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          { float d_ = length(vGT.xz - cameraPosition.xz); if (d_ < uGNear - 180.0 * gtHash(floor(vGT.xz * 0.5))) discard; }`);
    };
    m.customProgramCacheKey = () => 'google-tile';
    m.needsUpdate = true;
  }

  /** Per frame: aim the loader at the real camera position, refresh credits, and keep heights matched to our ground. */
  update(dt, lat, lon) {
    const t = this.tiles; if (!t) return;
    const c = this.camera.position, ll = this.frame.toLL(c.x, c.z);
    ecefToLocalMatrix(ll.lat, ll.lon, c.y - this.datum, c.x, c.y, c.z, t.group.matrix);
    t.group.matrixWorld.copy(t.group.matrix); t.group.matrixWorldNeedsUpdate = false;
    t.setResolutionFromRenderer(this.camera, this.renderer);
    t.update();
    for (const o of this.meshes) o.matrixWorld.copy(this.offset); // the loader leaves ours alone, but tiles it re-shows need it again
    this.stats.meshes = this.meshes.size;
    this._t -= dt;
    if (this._t <= 0) {
      this._t = this.aligned ? 3 : 0.7;
      this._align();
      const parts = []; try { for (const a of t.getAttributions()) if (a.type === 'string' && a.value) parts.push(a.value); } catch { /* none yet */ }
      const credit = parts.length ? 'Google Maps · ' + [...new Set(parts.join('; ').split(/;\s*/))].filter(Boolean).join('; ') : (this.meshes.size ? 'Google Maps' : '');
      if (credit !== this.credit) { this.credit = credit; this.onCredit?.(credit); }
    }
  }

  /**
   * Google's heights are above the WGS84 ellipsoid; our terrain is above sea level, and the two differ by up to ~100 m
   * (about -33 m around New York). Measure the gap on a ring just outside the cut and shift Google to match.
   */
  _align() {
    if (!this.meshes.size || !this.groundAt) return;
    const c = this.camera.position, R = this.uNear.value + 400, diffs = [], down = new THREE.Vector3(0, -1, 0);
    const list = [...this.meshes];
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, x = c.x + Math.cos(a) * R, z = c.z + Math.sin(a) * R;
      const near = list.filter((o) => { const b = o.geometry.boundingBox; return b && x >= b.min.x && x <= b.max.x && z >= b.min.z && z <= b.max.z; });
      if (!near.length) continue;
      this._ray.set(new THREE.Vector3(x, 1e5, z), down); this._ray.far = 2e5;
      let best = null; for (const o of near) { const hit = this._ray.intersectObject(o, false)[0]; if (hit && (!best || hit.point.y < best)) best = hit.point.y; }
      // the hit includes the current shift; the lowest surface at a point is usually the ground, not a roof
      if (best != null) diffs.push(this.groundAt(x, z) - (best - this.datum));
    }
    if (diffs.length < 5) return;
    diffs.sort((p, q) => p - q);
    const target = diffs[Math.floor(diffs.length * 0.7)]; // roofs pull the gap down; lean to the ground side
    this.datum = this.aligned ? this.datum + (target - this.datum) * 0.3 : target; this.aligned = true;
    this.offset.makeTranslation(0, this.datum, 0);
  }
}
