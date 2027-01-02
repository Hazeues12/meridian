// Season on every surface, one shader piece shared by the terrain, the painted map, city buildings and the far skyline:
// green land browns in winter (deciduous trees, dormant grass), and snow settles on flat ground and roofs.
// uWinter comes from the date and latitude (core/clock.js), uSnow from the weather (live snow depth, or falling snow building up).
export const SEASON = { uWinter: { value: 0 }, uSnow: { value: 0 }, uSnowAt: { value: 0 }, uSnowLine: { value: 1e5 } };

const GLSL = `{
  vec3 wN_ = inverseTransformDirection(normal, viewMatrix);
  float gr_ = diffuseColor.g - max(diffuseColor.r, diffuseColor.b);
  vec3 dead_ = vec3(dot(diffuseColor.rgb, vec3(0.5, 0.4, 0.1))) * vec3(1.12, 0.93, 0.7);
  diffuseColor.rgb = mix(diffuseColor.rgb, dead_, uWinter * smoothstep(0.0, 0.05, gr_) * 0.72);
  float flat_ = smoothstep(0.5, 0.82, wN_.y);
  float water_ = smoothstep(0.03, 0.12, diffuseColor.b - diffuseColor.r);         // open water stays water
  float dark_ = 1.0 - 0.45 * smoothstep(0.35, 0.15, dot(diffuseColor.rgb, vec3(0.33))); // dark asphalt is plowed and slushy
  vec3 sp_ = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz; float sh_ = sp_.y + dot(vViewPosition, vViewPosition) * 7.8e-8, // its height above the sea, with the drop of the horizon put back
    drift_ = sin(sp_.x * 0.0131 + sin(sp_.z * 0.0087) * 2.0) * sin(sp_.z * 0.0117 + sin(sp_.x * 0.0071) * 2.0),
    lying_ = max(uSnow * smoothstep(-900.0, -250.0, sh_ - uSnowAt), smoothstep(-220.0, 260.0, sh_ - uSnowLine + drift_ * 130.0)); // on the mountains, white from the snow line up; the valley below a snowy peak is not
  lying_ = clamp(lying_ * 1.15 - (1.0 - lying_) * 0.22 * (0.5 + 0.5 * drift_), 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.905, 0.94), lying_ * flat_ * (1.0 - water_) * dark_ * 0.86); // snow lies on the ground, but roads, towns and forests still show through
}
#include <emissivemap_fragment>`;

/** Call first inside a Lambert/Standard material's onBeforeCompile. */
export function applySeason(sh) {
  sh.uniforms.uWinter = SEASON.uWinter; sh.uniforms.uSnow = SEASON.uSnow; sh.uniforms.uSnowAt = SEASON.uSnowAt; sh.uniforms.uSnowLine = SEASON.uSnowLine;
  sh.fragmentShader = 'uniform float uWinter; uniform float uSnow; uniform float uSnowAt; uniform float uSnowLine;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', GLSL);
}
