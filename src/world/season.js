// Season on every surface, one shader piece shared by the terrain, the painted map, city buildings and the far skyline:
// green land browns in winter (deciduous trees, dormant grass), and snow settles on flat ground and roofs.
// uWinter comes from the date and latitude (core/clock.js), uSnow from the weather (live snow depth, or falling snow building up).
export const SEASON = { uWinter: { value: 0 }, uSnow: { value: 0 } };

const GLSL = `{
  vec3 wN_ = inverseTransformDirection(normal, viewMatrix);
  float gr_ = diffuseColor.g - max(diffuseColor.r, diffuseColor.b);
  vec3 dead_ = vec3(dot(diffuseColor.rgb, vec3(0.5, 0.4, 0.1))) * vec3(1.12, 0.93, 0.7);
  diffuseColor.rgb = mix(diffuseColor.rgb, dead_, uWinter * smoothstep(0.0, 0.05, gr_) * 0.72);
  float flat_ = smoothstep(0.6, 0.9, wN_.y);
  float water_ = smoothstep(0.03, 0.12, diffuseColor.b - diffuseColor.r);         // open water stays water
  float dark_ = 1.0 - 0.45 * smoothstep(0.35, 0.15, dot(diffuseColor.rgb, vec3(0.33))); // dark asphalt is plowed and slushy
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.92, 0.95), uSnow * flat_ * (1.0 - water_) * dark_ * 0.55); // snow lies on the ground, but roads, towns and forests still show through
}
#include <emissivemap_fragment>`;

/** Call first inside a Lambert/Standard material's onBeforeCompile. */
export function applySeason(sh) {
  sh.uniforms.uWinter = SEASON.uWinter; sh.uniforms.uSnow = SEASON.uSnow;
  sh.fragmentShader = 'uniform float uWinter; uniform float uSnow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', GLSL);
}
