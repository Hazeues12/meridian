// The whole planet, for when you fly high enough to see it curve away: a sphere built in the game's local frame
// (so it lines up with the detailed ground under you), painted from the same land/sea map the game uses,
// lit by the real sun, with a thin blue rim of atmosphere. Shown above ~15 km, fully from ~40 km.
import { LOW_POWER } from '../core/device.js';
import * as THREE from 'three';
import { SAT_URL } from '../data/drape.js';

const R = 6371e3, rad = (d) => (d * Math.PI) / 180;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Local frame (x east, y up, z south) position of a lat/lon/alt, relative to the frame origin on the surface. */
export function localOf(lat0, lon0, lat, lon, alt = 0) {
  const ec = (la, lo, h) => { const r = R + h, a = rad(la), b = rad(lo); return [r * Math.cos(a) * Math.cos(b), r * Math.cos(a) * Math.sin(b), r * Math.sin(a)]; };
  const o = ec(lat0, lon0, 0), p = ec(lat, lon, alt), d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
  const a = rad(lat0), b = rad(lon0);
  const E = [-Math.sin(b), Math.cos(b), 0], N = [-Math.sin(a) * Math.cos(b), -Math.sin(a) * Math.sin(b), Math.cos(a)], U = [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  return [dot(d, E), dot(d, U), -dot(d, N)];
}

export class Globe {
  /** colorAt(lat, lon) -> [r, g, b] 0..255, or isLand(lat, lon) for a plain land/sea picture. */
  constructor(scene, isLand, colorAt = null) {
    this.scene = scene; this.isLand = isLand; this.colorAt = colorAt; this.key = '';
    this.mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: true });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = -1;
    this.rim = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x6fa8ff, transparent: true, opacity: 0, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.rim.frustumCulled = false; this.rim.visible = false;
    scene.add(this.mesh, this.rim);
  }
  _texture() {
    if (this.tex || typeof document === 'undefined') return this.tex;
    const W = LOW_POWER ? 1024 : 2048, H = W / 2, c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d'), im = ctx.createImageData(W, H); // phones: a quarter of the memory
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const lat = 90 - ((y + 0.5) / H) * 180, lon = ((x + 0.5) / W) * 360 - 180, o = 4 * (y * W + x);
      let r, g, b;
      if (this.colorAt) [r, g, b] = this.colorAt(lat, lon);
      else { const land = this.isLand(lat, lon), ice = Math.abs(lat) > 66 && (land || Math.abs(lat) > 74); [r, g, b] = ice ? [235, 240, 246] : land ? (Math.abs(lat) < 30 && Math.abs(lat) > 15 ? [176, 156, 112] : [74, 104, 62]) : [18, 48, 92]; }
      im.data[o] = r; im.data[o + 1] = g; im.data[o + 2] = b; im.data[o + 3] = 255;
    }
    ctx.putImageData(im, 0, 0); this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.mat.map = this.tex; this.mat.needsUpdate = true;
    this._photo(c, ctx); // then the real planet: the satellite mosaic replaces the painted colours as it arrives
    return this.tex;
  }
  /** Sentinel-2 cloudless (EOX, CC BY 4.0) at zoom 3: 64 web-map tiles, re-projected from Mercator into the globe's lat/lon picture. */
  async _photo(c, ctx, z = 3) {
    if (this._photoBusy || typeof fetch !== 'function') return; this._photoBusy = true;
    const n = 2 ** z, T = 256, merc = new OffscreenCanvas(n * T, n * T), mc = merc.getContext('2d'); let ok = 0;
    await Promise.all(Array.from({ length: n * n }, async (_, k) => {
      const x = k % n, y = Math.floor(k / n);
      try { const r = await fetch(SAT_URL(z, x, y)); if (!r.ok) return; const b = await createImageBitmap(await r.blob()); mc.drawImage(b, x * T, y * T, T, T); b.close(); ok++; } catch { /* offline: keep the painted globe */ }
    }));
    if (ok < n * n * 0.8) { merc.width = merc.height = 1; this._photoBusy = false; return; }
    const W = c.width, H = c.height, M = merc.height;
    for (let row = 0; row < H; row++) { // each latitude row of the globe picture comes from its Mercator row
      const lat = 90 - ((row + 0.5) / H) * 180; if (Math.abs(lat) > 85) continue; // the mosaic stops at 85 degrees: the painted ice stays at the poles
      const yM = ((1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2) * M;
      ctx.drawImage(merc, 0, Math.floor(yM), M, 1, 0, row, W, 1);
    }
    merc.width = merc.height = 1; // let the 2048-pixel mosaic go at once
    this.tex.needsUpdate = true; this.photo = true;
  }
  _build(lat0, lon0) {
    const NX = 128, NY = 64, pos = [], uv = [], rim = [], idx = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
      const lat = 90 - (j / NY) * 180, lon = (i / NX) * 360 - 180;
      pos.push(...localOf(lat0, lon0, lat, lon, -400)); rim.push(...localOf(lat0, lon0, lat, lon, 90000)); uv.push(i / NX, 1 - j / NY);
    }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + NX + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(rim, 3)); h.setIndex(idx);
    this.mesh.geometry.dispose(); this.rim.geometry.dispose(); this.mesh.geometry = g; this.rim.geometry = h;
  }
  update(frame, alt) {
    const k = smooth(15000, 40000, alt);
    this.mesh.visible = this.rim.visible = k > 0.001;
    if (!this.mesh.visible) return;
    const key = `${frame.lat0},${frame.lon0}`; if (key !== this.key) { this.key = key; this._texture(); this._build(frame.lat0, frame.lon0); }
    this.mat.opacity = k; this.rim.material.opacity = 0.35 * k;
  }
}
