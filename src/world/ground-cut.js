// Holes in the drawn ground, for tunnel mouths and the open cuts that lead to them (world/tunnels.js). Every material that paints the ground or
// a road drops the pixels inside these boxes; physics asks the tunnels themselves.
import * as THREE from 'three';
import { LOW_POWER } from '../core/device.js';
export const CUT_MAX = LOW_POWER ? 10 : 20;
export const CUTS = { uCutN: { value: 0 }, uCutA: { value: Array.from({ length: CUT_MAX }, () => new THREE.Vector4()) }, uCutB: { value: Array.from({ length: CUT_MAX }, () => new THREE.Vector2()) } };
/** Craters (world/ground-break.js): x, z, radius, and the number its ragged rim is drawn from. */
export const PIT_MAX = LOW_POWER ? 8 : 14;
export const PITS = { uPitN: { value: 0 }, uPit: { value: Array.from({ length: PIT_MAX }, () => new THREE.Vector4()) } };
export function setCuts(list) { const n = Math.min(CUT_MAX, list.length); for (let i = 0; i < n; i++) { const c = list[i]; CUTS.uCutA.value[i].set(c[0], c[1], c[2], c[3]); CUTS.uCutB.value[i].set(c[4], c[5]); } CUTS.uCutN.value = n; }
/** Add the cut to a material that already has (or doesn't have) its own shader changes. */
export function cutGround(m) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (s, r) => {
    was?.call(m, s, r); Object.assign(s.uniforms, CUTS, PITS);
    s.vertexShader = 'varying vec2 vCutXZ;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vCutXZ = (modelMatrix * vec4(position, 1.)).xz;');
    s.fragmentShader = `varying vec2 vCutXZ; uniform int uCutN; uniform vec4 uCutA[${CUT_MAX}]; uniform vec2 uCutB[${CUT_MAX}]; uniform int uPitN; uniform vec4 uPit[${PIT_MAX}];\n` + s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      for (int i = 0; i < ${CUT_MAX}; i++) { if (i >= uCutN) break; vec2 q = vCutXZ - uCutA[i].xy, d = uCutA[i].zw; if (abs(dot(q, d)) < uCutB[i].x && abs(q.x * d.y - q.y * d.x) < uCutB[i].y) discard; }
      float crack_ = 1.; for (int i = 0; i < ${PIT_MAX}; i++) { if (i >= uPitN) break; vec2 q = vCutXZ - uPit[i].xy; float R = uPit[i].z, d = length(q); if (d > R * 3.4) continue; float a = atan(q.y, q.x), s = uPit[i].w, rim = R * (1. + .07 * sin(3. * a + s) + .055 * sin(7. * a + 2.3 * s) + .035 * sin(13. * a + 5. * s)); if (d < rim) discard;
        float o = (d - rim) / R, k = floor(9. + mod(s * 7., 5.)), wig = .5 * abs(fract(d * .33 + s) - .5) + .3 * abs(fract(d * .81 + s * 2.) - .5) + .16 * abs(fract(d * 2.3 + s * 3.) - .5) + .07 * abs(fract(d * 6.1) - .5), p = a * k / 6.2832 + wig * .8 / (1. + .12 * d), id = floor(p), len = .5 + 1.9 * fract(sin(id * 12.98 + s * 43.) * 437.5), w = (.022 + .009 * R) * max(0., 1. - o / len), off = abs(fract(p) - .5) * 6.2832 * d / k; float px = fwidth(d) + .004;
        float ln = 1. - smoothstep(w, w + px, off), p2 = p * 2.7 + 3.1, id2 = floor(p2), arc = rim + R * (.22 + .5 * fract(sin(id2 * 7.1 + s) * 91.7)), ar = (1. - smoothstep(w * .6, w * .6 + px, abs(d - arc - wig * R * .35))) * step(o, .9) * step(.35, fract(sin(id2 * 3.7 + s) * 57.3)); if (w < .002) ln = ar = 0.; crack_ = min(crack_, 1. - .86 * max(ln, ar)); crack_ *= 1. - .3 * exp(-o * 5.); }`).replace('#include <opaque_fragment>', 'outgoingLight *= crack_;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => (key ? key() : '') + '-cut2'; return m;
}
