// Where the sand is, from the map: beaches and dunes near you painted into a small mask the ground shader reads. A photo of a beach at noon is
// nearly white, so colour alone cannot tell it from concrete.
import * as THREE from 'three';
const NONE = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); NONE.needsUpdate = true;
export const SAND_TEX = { value: NONE }, SAND_BOX = { value: new THREE.Vector3(0, 0, 0) }; // x0, z0, size (0: no sand here)
export const PAVED = { value: 0 }; // 0 open town .. 1 a downtown of tall buildings, where ground the map does not call a park is paving
export const SAND_MASK_GLSL = 'uniform sampler2D uSandTex; uniform vec3 uSandBox; uniform float uPaved;\nfloat paveHere(vec2 p) { if (uPaved <= 0.) return 0.; vec2 q = (p - uSandBox.xy) / uSandBox.z; if (uSandBox.z <= 0. || q.x <= 0. || q.y <= 0. || q.x >= 1. || q.y >= 1.) return 0.; vec2 e = smoothstep(vec2(0.), vec2(.08), min(q, 1. - q)); return uPaved * (1. - texture2D(uSandTex, q).g) * e.x * e.y; }\nfloat sandHere(vec2 p) { if (uSandBox.z <= 0.) return 0.; vec2 q = (p - uSandBox.xy) / uSandBox.z; if (q.x <= 0. || q.y <= 0. || q.x >= 1. || q.y >= 1.) return 0.; return texture2D(uSandTex, q).r; }\n';
export const sandUniforms = (sh) => { sh.uniforms.uSandTex = SAND_TEX; sh.uniforms.uSandBox = SAND_BOX; sh.uniforms.uPaved = PAVED; };

/** Rings of every sand polygon (class 3), or of every green one, that touches the box: [[[x, z, ...] outer, holes...], ...]. */
export function sandRings(a, x0, z0, x1, z1, green = false) {
  const P = a?.p_poly, R = a?.p_ring, v = a?.p_v, C = a?.p_cls, out = []; if (!P || !R || !v || !C) return out;
  for (let i = 0; i + 1 < P.length; i++) {
    if ((C[i] === 3) === green) continue; const rings = []; let ax = Infinity, az = Infinity, bx = -Infinity, bz = -Infinity;
    for (let r = P[i]; r < P[i + 1]; r++) { const ring = v.subarray(R[r] * 2, R[r + 1] * 2); if (ring.length < 6) continue; if (r === P[i]) for (let k = 0; k < ring.length; k += 2) { ax = Math.min(ax, ring[k]); bx = Math.max(bx, ring[k]); az = Math.min(az, ring[k + 1]); bz = Math.max(bz, ring[k + 1]); } rings.push(ring); }
    if (rings.length && ax < x1 && bx > x0 && az < z1 && bz > z0) out.push(rings);
  }
  return out;
}

export class SandMap {
  constructor({ size = 720, px = 256 } = {}) { this.S = size; this.px = px; this.wait = 0; this.key = ''; }
  clear() { this.key = ''; this.wait = 0; SAND_BOX.value.z = 0; }
  update(dt, x, z, tiles, tall = 0) {
    PAVED.value += (tall - PAVED.value) * Math.min(1, dt * 2); if (PAVED.value < 0.01 && !tall) PAVED.value = 0;
    if ((this.wait -= dt) > 0) return; this.wait = 1.1;
    const S = this.S, x0 = Math.round((x - S / 2) / 160) * 160, z0 = Math.round((z - S / 2) / 160) * 160, near = tiles(x, z, S), key = x0 + ':' + z0 + ':' + near.map((r) => r.key).join() + (tall > 0);
    if (key === this.key) return; this.key = key; const polys = near.flatMap((r) => sandRings(r.tile?.arrays, x0, z0, x0 + S, z0 + S));
    const greens = tall > 0 ? near.flatMap((r) => sandRings(r.tile?.arrays, x0, z0, x0 + S, z0 + S, true)) : [];
    if (!polys.length && !(tall > 0) || typeof document === 'undefined') { SAND_BOX.value.z = 0; return; }
    if (!this.c) { this.c = document.createElement('canvas'); this.c.width = this.c.height = this.px; this.t = new THREE.CanvasTexture(this.c); this.t.flipY = false; this.t.generateMipmaps = false; this.t.minFilter = THREE.LinearFilter; }
    const g = this.c.getContext('2d'), k = this.px / S; g.fillStyle = '#000'; g.fillRect(0, 0, this.px, this.px); 
    for (const [list, ink] of [[greens, '#0f0'], [polys, '#ff0']]) for (const rings of list) { g.fillStyle = ink; g.beginPath(); for (const r of rings) { for (let i = 0; i < r.length; i += 2) g[i ? 'lineTo' : 'moveTo']((r[i] - x0) * k, (r[i + 1] - z0) * k); g.closePath(); } g.fill('evenodd'); }
    this.t.needsUpdate = true; SAND_TEX.value = this.t; SAND_BOX.value.set(x0, z0, S);
  }
}
