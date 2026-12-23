// Close to your feet the ground has a grain: blades and mottling on grass, ripples on sand, slabs and specks on paving. Drawn in the shader over whatever colour
// the map or the satellite gave, within about 100 m of the camera, so it costs nothing further out.
const GLSL = `
  float lift_ = (1. - smoothstep(250., 1200., vGd.z)) * (1. - .65 * np_);
  if (lift_ > .004) { // photos from orbit are darker than the ground looks from the street: open up dark ground near you, and give hazy grass its green back
    vec3 c0_ = diffuseColor.rgb; float l0_ = dot(c0_, vec3(.3333)), veg_ = smoothstep(-.018, .004, c0_.g - max(c0_.r, c0_.b)) * (1. - smoothstep(.12, .2, l0_));
    c0_ *= 1. + .95 * exp(-l0_ * 9.); c0_ = mix(c0_, dot(c0_, vec3(.3, .55, .15)) * vec3(.93, 1.32, .5), veg_ * .72); diffuseColor.rgb = mix(diffuseColor.rgb, c0_, lift_);
  }
  float low_ = 1. - smoothstep(45., 170., vGd.z);
  if (low_ > .004) { // a photo carries the shadows of the hour it was taken: standing in the street, the ground in them is paving or grass, not black
    vec3 c1_ = diffuseColor.rgb; float l1_ = dot(c1_, vec3(.3333)); vec3 floor_ = mix(vec3(.128, .124, .115), vec3(.066, .098, .040), smoothstep(1.15, 1.5, c1_.g / max(max(c1_.r, c1_.b), .002)) * smoothstep(.004, .016, c1_.g - max(c1_.r, c1_.b)));
    diffuseColor.rgb = mix(c1_, floor_ * (.82 + .3 * gdN(vGd.xy * .35)), low_ * .9 * (1. - smoothstep(.02, .1, l1_)));
  }
  float gn_ = 1. - smoothstep(30., 105., vGd.z);
  if (gn_ > .004) {
    vec3 gw_ = inverseTransformDirection(normal, viewMatrix); float up_ = smoothstep(.72, .93, gw_.y) * gn_, fine_ = 1. - smoothstep(9., 34., vGd.z); vec2 p_ = abs(mod(vGd.xy + 137., 1024.) - 512.); vec3 c_ = diffuseColor.rgb; float l_ = dot(c_, vec3(.3333));
    float big_ = gdN(p_ * .055) * .6 + gdN(p_ * .21) * .4 - .5, mid_ = gdN(p_ * 1.1) * .6 + gdN(p_ * 2.7) * .4 - .5;
    float grass_ = smoothstep(.004, .045, c_.g - max(c_.r * .97, c_.b)), sand_ = (1. - grass_) * smoothstep(.07, .16, c_.r - c_.b), pave_ = (1. - grass_) * (1. - sand_) * smoothstep(.12, .22, l_);
    vec2 q_ = vec2(p_.x * .8 + p_.y * .6, p_.y * .8 - p_.x * .6); float blade_ = (gdN(q_ * vec2(21., 5.)) + gdN(p_ * vec2(6., 24.)) - 1.) * fine_;
    c_ *= mix(vec3(1.), vec3(1. + .3 * big_ + .26 * mid_ + .42 * blade_) + vec3(.16, .05, -.05) * big_, grass_ * up_);
    float rip_ = sin(q_.x * 9. + gdN(p_ * .8) * 7.) * .5 * fine_; c_ *= 1. + sand_ * up_ * (.08 * rip_ + .14 * mid_ + .1 * big_ + .1 * (gdH(floor(p_ * 60.)) - .5) * fine_);
    vec2 s_ = abs(fract(p_ / 1.6) - .5) * 1.6; float w_ = .012 + fwidth(vGd.x) + fwidth(vGd.y), joint_ = 1. - min(smoothstep(0., w_, .8 - s_.x), smoothstep(0., w_, .8 - s_.y)), slab_ = gdH(floor(p_ / 1.6)) - .5;
    c_ *= 1. + pave_ * up_ * (.1 * big_ + .09 * mid_ + fine_ * (.075 * slab_ - .2 * joint_ * step(.98, gw_.y) + .1 * (gdH(floor(p_ * 45.)) - .5)));
    diffuseColor.rgb = max(c_, vec3(0.));
  }
#include <emissivemap_fragment>`;
const FN = `varying vec3 vGd; float np_ = 0.; // np_: how much of the sharp near photo shows here
float gdH(vec2 p) { p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x * 7.31); }
float gdN(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(gdH(i), gdH(i + vec2(1., 0.)), f.x), mix(gdH(i + vec2(0., 1.)), gdH(i + vec2(1., 1.)), f.x), f.y); }
`;
/** Adds the grain to a ground material. Call it last, after everything else that edits the shader. */
export function groundDetail(m) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m); m.onBeforeCompile = (sh, r) => {
    before?.call(m, sh, r); sh.vertexShader = 'varying vec3 vGd;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n { vec3 g_ = (modelMatrix * vec4(position, 1.)).xyz; vGd = vec3(g_.xz, distance(g_, cameraPosition)); }');
    sh.fragmentShader = FN + sh.fragmentShader.replace('#include <emissivemap_fragment>', GLSL);
  }; m.customProgramCacheKey = () => (key ? key() : '') + '+grain'; return m;
}
