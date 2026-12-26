// Real surfaces: photo scans of brick, stone, plaster, asphalt, tiles, grass and rock (Poly Haven, CC0), laid at their true size on every wall, roof, road and
// field on Earth. A scan gives the grain, the joints and the relief; the colour stays the one recorded for that building or seen in the aerial photo there.
import * as THREE from 'three';
import { SCANS } from '../data/scan-list.js';
export const LAYER = Object.fromEntries(SCANS.map((s, i) => [s[0], i]));
const none = () => { const t = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1); t.needsUpdate = true; return t; };
export const SCAN = { uScA: { value: none() }, uScN: { value: none() }, uScan: { value: 0 } };
export const scanUniforms = (sh) => Object.assign(sh.uniforms, SCAN);
export const SCAN_GLSL = `
uniform highp sampler2DArray uScA, uScN; uniform float uScan; vec3 scC = vec3(1.), scN = vec3(0., 0., .5); // the colour against its own mean; slope along, slope up, height
const vec4 SCM[${SCANS.length}] = vec4[${SCANS.length}](${SCANS.map((s) => `vec4(${s[3].map((v) => v.toFixed(4)).join()},${s[2].toFixed(3)})`).join()});
float scH(vec2 p) { p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x * 7.31); }
float scV(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(scH(i), scH(i + vec2(1., 0.)), f.x), mix(scH(i + vec2(0., 1.)), scH(i + vec2(1., 1.)), f.x), f.y); }
void scan(int L, vec2 p, vec2 dx, vec2 dy) { vec4 m = SCM[L]; float k = 1. / m.w; vec3 q = vec3(p * k, float(L)); scC = textureGrad(uScA, q, dx * k, dy * k).rgb / m.rgb; if (max(dot(dx, dx), dot(dy, dy)) * k * k > 5e-5) scN = vec3(0., 0., .5); else { scN = textureGrad(uScN, q, dx * k, dy * k).rgb; scN.xy = scN.xy * 2. - 1.; } } // relief only where a pixel can show it
// For surfaces with no courses: two turned copies woven together, so the eye finds no repeat.
void scanWoven(int L, vec2 p, vec2 dx, vec2 dy) { scan(L, p, dx, dy); if (max(dot(dx, dx), dot(dy, dy)) > 6e-3) return; vec3 a = scC, n = scN; const mat2 R = mat2(.788, .616, -.616, .788); vec2 q = R * p * .73 + 3.7; scan(L, q, R * dx * .73, R * dy * .73); vec2 s = scN.xy * R; scN.xy = s;
  float w = smoothstep(.38, .62, scV(p * .37) + (scN.z - n.z) * .5); scC = mix(a, scC, w); scN = mix(n, scN, w); }
`;
/** Loads one scan layer at a time; drawn patterns stay until both arrays are uploaded. */
export class Scans {
  /** Recovery drops optional GPU allocations and stops in-flight decodes. */
  ease(tier) {
    this.tier = tier;
    if (tier >= 2) {
      this.pending?.abort();
      if (this.px) {
        for (const u of ['uScA', 'uScN']) {
          const old = SCAN[u].value; SCAN[u].value = none(); old.dispose();
        }
        this.px = 0;
      }
    }
    SCAN.uScan.value = this.px && tier < 2 ? 1 : 0;
  }
  constructor(renderer) { this.r = renderer; this.px = 0; this.tier = 0; }
  async load(px) {
    if (this.small) px = 512;
    if (this.tier >= 2 || this.px >= px || this.busy || this.failed) return;
    if (location.protocol === 'file:') { this.failed = 'opened as a file'; return; }
    this.busy = true;
    const n = SCANS.length, controller = new AbortController(), signal = controller.signal, out = {};
    this.pending = controller;
    const check = () => { if (signal.aborted) throw new Error('scan load canceled'); };
    try {
      for (const k of ['a', 'n']) {
        check();
        const data = new Uint8Array(px * px * 4 * n), c = document.createElement('canvas');
        c.width = c.height = px; const x = c.getContext('2d', { willReadFrequently: true });
        // Do not queue 21 decoded bitmaps alongside the large texture array.
        for (let i = 0; i < n; i++) {
          check();
          const r = await fetch(`scan/${px}/${i}${k}.webp`, {signal});
          if (!r.ok) throw new Error('scan ' + r.status);
          const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
          try { check(); x.drawImage(b, 0, 0, px, px); data.set(x.getImageData(0, 0, px, px).data, i * px * px * 4); }
          finally { b.close(); }
          await new Promise(r => setTimeout(r));
        }
        const t = new THREE.DataArrayTexture(data, px, px, n);
        t.colorSpace = k === 'a' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
        t.anisotropy = Math.min(px > 512 ? 8 : 4, this.r.capabilities.getMaxAnisotropy());
        t.needsUpdate = true; t.onUpdate = () => { t.source.data = { width: px, height: px, depth: n, data: null }; };
        out[k] = t;
        check(); this.r.initTexture(t); // release CPU array on upload before allocating the next
        await new Promise(r => setTimeout(r, 30));
      }
      check();
      // Publish both together; a failed or canceled upgrade leaves neither half installed.
      for (const [u, k] of [['uScA', 'a'], ['uScN', 'n']]) {
        const old = SCAN[u].value; SCAN[u].value = out[k]; delete out[k]; old.dispose();
      }
      SCAN.uScan.value = 1; this.px = px;
    } catch (e) {
      if (!signal.aborted) { if (px > 512) this.small = true; else this.failed = String(e); }
    } finally {
      for (const t of Object.values(out)) t.dispose();
      this.pending = null; this.busy = false;
    }
  }
}
