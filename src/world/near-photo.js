// The sharp aerial photo that travels with the hero: about 512 m across at a quarter to half a metre a pixel, laid over the coarser ground and the low roofs around you.
import * as THREE from 'three';
const NONE = new THREE.DataTexture(new Uint8Array([128, 128, 128, 0]), 1, 1); NONE.needsUpdate = true;
export const NEAR_TEX = { value: NONE }, NEAR_BOX = { value: new THREE.Vector4(0, 0, 1, 0) }; // x0, z0, size, strength
export const NEAR_DECL = 'uniform sampler2D uNearTex; uniform vec4 uNearBox;\nvec4 nearPhoto(vec2 xz) { vec2 q = (xz - uNearBox.xy) / uNearBox.z; if (uNearBox.w <= 0. || q.x <= 0. || q.y <= 0. || q.x >= 1. || q.y >= 1.) return vec4(0.); vec2 e = smoothstep(vec2(0.), vec2(.09), min(q, 1. - q)); vec4 c = texture2D(uNearTex, q); return vec4(c.rgb, c.a * e.x * e.y * uNearBox.w); }\n';
export const nearUniforms = (sh) => { sh.uniforms.uNearTex = NEAR_TEX; sh.uniforms.uNearBox = NEAR_BOX; };

export class NearPhoto {
  /** @param paint (job) => Promise<{bitmap}>  @param source (x, z) => 'open' | 'us' | null */
  constructor(paint, source, { S = 512, px = 1024, low = false } = {}) { this.paint = paint; this.source = source; this.S = S; this.px = px; this.low = low; this.wait = 0; this.busy = false; this.gen = 0; this.at = null; this.fine = false; }
  clear() { this.gen++; this.busy = false; this.at = null; this.fine = false; this.wait = 0; this._show(null); }
  _show(bitmap, x0 = 0, z0 = 0) {
    const old = this.tex; this.tex = null;
    if (bitmap) { const t = new THREE.Texture(bitmap); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.low ? 4 : 8; t.needsUpdate = true; this.tex = t; NEAR_TEX.value = t; NEAR_BOX.value.set(x0, z0, this.S, old && this.at ? 1 : 0); } else { NEAR_TEX.value = NONE; NEAR_BOX.value.w = 0; }
    if (old) { old.dispose(); old.image?.close?.(); }
  }
  async _get(x, z, fine) {
    const gen = this.gen, x0 = x - this.S / 2, z0 = z - this.S / 2; this.busy = true;
    try { const { bitmap } = await this.paint({ x0, z0, S: this.S, px: this.px, photoOnly: true, fine }); if (gen !== this.gen) { bitmap.close?.(); return; } this._show(bitmap, x0, z0); this.at = { x, z }; this.fine = fine; }
    catch { if (gen === this.gen) { this.wait = fine ? 60 : 12; if (fine) this.fine = true; } } // no sharp photo here now: the ordinary ground stays
    finally { if (gen === this.gen) this.busy = false; }
  }
  update(dt, x, z, alt, speed) {
    if (NEAR_BOX.value.w > 0 || this.at) NEAR_BOX.value.w = this.tex ? Math.min(1, NEAR_BOX.value.w + dt * 1.2) : 0;
    if ((this.wait -= dt) > 0 || this.busy) return;
    if (alt > 700 || speed > 110) return; // too high to see it, or moving on before it lands
    const far = this.at ? Math.hypot(x - this.at.x, z - this.at.z) : Infinity, src = this.source(x, z);
    if (!src) { if (far > this.S) this._drop(); this.wait = 2; return; }
    if (far > this.S * 0.24) { this.wait = 1.5; this._get(x, z, false); }
    else if (src === 'us' && !this.fine && speed < 12) { this.wait = 1.5; this._get(this.at.x, this.at.z, true); } // the full-resolution US server is slow: only once you slow down
  }
  _drop() { this.at = null; this._show(null); }
}
