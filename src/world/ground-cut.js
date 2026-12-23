// Holes in the drawn ground, for tunnel mouths and the open cuts that lead to them (world/tunnels.js). Every material that paints the ground or
// a road drops the pixels inside these boxes; physics asks the tunnels themselves.
import * as THREE from 'three';
import { LOW_POWER } from '../core/device.js';
export const CUT_MAX = LOW_POWER ? 10 : 20;
export const CUTS = { uCutN: { value: 0 }, uCutA: { value: Array.from({ length: CUT_MAX }, () => new THREE.Vector4()) }, uCutB: { value: Array.from({ length: CUT_MAX }, () => new THREE.Vector2()) } };
export function setCuts(list) { const n = Math.min(CUT_MAX, list.length); for (let i = 0; i < n; i++) { const c = list[i]; CUTS.uCutA.value[i].set(c[0], c[1], c[2], c[3]); CUTS.uCutB.value[i].set(c[4], c[5]); } CUTS.uCutN.value = n; }
/** Add the cut to a material that already has (or doesn't have) its own shader changes. */
export function cutGround(m) {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (s, r) => {
    was?.call(m, s, r); Object.assign(s.uniforms, CUTS);
    s.vertexShader = 'varying vec2 vCutXZ;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vCutXZ = (modelMatrix * vec4(position, 1.)).xz;');
    s.fragmentShader = `varying vec2 vCutXZ; uniform int uCutN; uniform vec4 uCutA[${CUT_MAX}]; uniform vec2 uCutB[${CUT_MAX}];\n` + s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      for (int i = 0; i < ${CUT_MAX}; i++) { if (i >= uCutN) break; vec2 q = vCutXZ - uCutA[i].xy, d = uCutA[i].zw; if (abs(dot(q, d)) < uCutB[i].x && abs(q.x * d.y - q.y * d.x) < uCutB[i].y) discard; }`);
  };
  m.customProgramCacheKey = () => (key ? key() : '') + '-cut'; return m;
}
