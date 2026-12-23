// Tree crowns close up: leafy broken edges in leaf, and in winter a net of bare twigs you can see through instead of a brown ball.
// Which it is comes from the crown's own colour (grey-brown means bare), so it needs nothing extra per tree.
const FN = `varying vec3 vLeafP; varying vec2 vLeafD;
float lfH(vec3 p) { p = fract(p * vec3(.1031, .1131, .0973)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z * 5.37); }
float lfN(vec3 p) { vec3 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(mix(lfH(i), lfH(i + vec3(1., 0., 0.)), f.x), mix(lfH(i + vec3(0., 1., 0.)), lfH(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(lfH(i + vec3(0., 0., 1.)), lfH(i + vec3(1., 0., 1.)), f.x), mix(lfH(i + vec3(0., 1., 1.)), lfH(i + vec3(1.)), f.x), f.y), f.z); }
`;
/** trunkTo: height (0..1 of the tree) below which it is trunk and left alone, for trees drawn in one piece. */
export function foliage(m, trunkTo = -1) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m); m.onBeforeCompile = (s, r) => {
    before?.call(m, s, r);
    s.vertexShader = 'varying vec3 vLeafP; varying vec2 vLeafD;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n { vec4 o_ = instanceMatrix * vec4(0., 0., 0., 1.); vLeafP = position * length(instanceMatrix[1].xyz) + vec3(o_.x, 0., o_.z) * .37; vLeafD = vec2(-mvPosition.z, position.y); }');
    s.fragmentShader = FN + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (vLeafD.y > ${trunkTo.toFixed(2)}) { vec3 k_ = vColor.rgb; float bare_ = step(k_.g * 1.05, k_.r) * (1. - smoothstep(.46, .6, (k_.r - k_.b) / max(k_.r, .01))), far_ = clamp(vLeafD.x / 140., 0., 1.);
        if (bare_ > .5) { float a_ = abs(lfN(vLeafP * 1.7) - .5), b_ = abs(lfN(vLeafP * vec3(3.9, 3.1, 3.9) + 7.) - .5), w_ = .02 + .06 * far_; if (min(a_ * .8, b_) > w_) discard; diffuseColor.rgb *= vec3(.36, .37, .38) + .2 * b_ / w_; }
        else { float n_ = lfN(vLeafP * 7.) * .6 + lfN(vLeafP * 16.) * .4, near_ = 1. - smoothstep(25., 90., vLeafD.x); if (n_ < .33 * near_) discard; diffuseColor.rgb *= mix(1., .55 + .9 * n_, near_ * .8 + .2); } }`);
  }; m.customProgramCacheKey = () => (key ? key() : '') + '+leaf' + trunkTo; return m;
}
