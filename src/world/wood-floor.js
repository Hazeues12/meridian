// Where the ground near you lies under trees: a small map read by the ground's shader (ground-detail.js), which covers it with leaves, needles and moss
// instead of the lawn that a green photo from orbit would suggest.
import * as THREE from 'three'; import { isWood } from './plant-grid.js'; import { mappedSceneryCover } from './scenery-clearance.js'; import { conifers } from '../data/flora.js'; import { until as till } from '../core/allowance.js';
/** Is this spot under trees? The satellite says woods, and where a town's park is drawn and a sharp photo exists, the photo must show a crown: lawns stay lawns. */
export function underTrees(g, recs, x, z) {
  const cover = g.suburbs?.cover, s = cover?.frame ? cover.at(x, z) : 0, m = s > 0 && !isWood(s) ? 0 : mappedSceneryCover(recs, x, z); if (!isWood(s > 0 ? s : m)) return false;
  if (m === 5 || m === 3) { const seen = g.terrain.canopyAt?.(x, z) ?? -1; if (seen >= 0 && seen < .2) return false; } return true;
}
const N = 48, CELL = 8, tex = new THREE.DataTexture(new Uint8Array(N * N), N, N, THREE.RedFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
export const WOOD = { uWdM: { value: tex }, uWdB: { value: new THREE.Vector4(0, 0, 1, 0) }, uWdC: { value: new THREE.Vector3(.1, .07, .04) } };
export const woodUniforms = (sh) => Object.assign(sh.uniforms, WOOD);
export const WOOD_GLSL = `
uniform sampler2D uWdM; uniform vec4 uWdB; uniform vec3 uWdC;
float woodHere(vec2 p) { if (uWdB.w < .5) return 0.; vec2 q = (p - uWdB.xy) * uWdB.z; if (any(lessThan(q, vec2(0.))) || any(greaterThan(q, vec2(1.)))) return 0.; return smoothstep(.3, .7, texture2D(uWdM, q).r); }
`;
export const litter = (lat, lon, up) => (Math.abs(lat) < 23.5 ? [.074, .050, .026] : conifers(lat, lon, up) > .45 ? [.096, .060, .033] : [.118, .078, .039]);
export class WoodFloor {
  constructor(g) { this.g = g; this.a = new Uint8Array(N * N); }
  reset() { this.job = this.at = null; WOOD.uWdB.value.w = 0; }
  update(dt, cam) {
    const g = this.g, cover = g.suburbs?.cover; if ((this.wait = (this.wait ?? 0) - dt) <= 0) { this.wait = 1; this.key = (cover?.version ?? 0) + ':' + (g.terrain.canopyVersion ?? 0) + ':' + g.stream.near(cam.x, cam.z, 200).length; }
    const a = this.at; if (!this.job && (!a || a.key !== this.key || Math.hypot(cam.x - a.x, cam.z - a.z) > 30)) this.job = { x: Math.round(cam.x / CELL) * CELL, z: Math.round(cam.z / CELL) * CELL, key: this.key, j: 0, recs: g.stream.near(cam.x, cam.z, N * CELL * .7), any: false }; const J = this.job; if (!J) return; const end = till(.5);
    for (; J.j < N; J.j++) { if (performance.now() > end) return; for (let i = 0; i < N; i++) { const x = J.x + (i + .5 - N / 2) * CELL, z = J.z + (J.j + .5 - N / 2) * CELL, w = underTrees(g, J.recs, x, z); this.a[J.j * N + i] = w ? 255 : 0; J.any ||= w; } }
    tex.image.data.set(this.a); tex.needsUpdate = true; const h = g.state.hero; WOOD.uWdB.value.set(J.x - N * CELL / 2, J.z - N * CELL / 2, 1 / (N * CELL), J.any ? 1 : 0); WOOD.uWdC.value.set(...litter(h.lat, h.lon, g.terrain.groundAt(J.x, J.z))); this.at = { x: cam.x, z: cam.z, key: J.key }; this.job = null;
  }
}
