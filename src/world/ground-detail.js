import { SAND_GLSL } from './pbr.js';
import { SAND_MASK_GLSL, sandUniforms } from './sand.js';
import { TOUCH } from '../core/device.js';
import { SCAN_GLSL, scanUniforms } from './scans.js';
import { WOOD_GLSL, woodUniforms } from './wood-floor.js';
// Close to your feet the ground has a grain: blades and mottling on grass, ripples on sand, slabs and specks on paving. Drawn in the shader over whatever colour
// the map or the satellite gave, within about 100 m of the camera, so it costs nothing further out.
const GLSL = `
  float lift_ = (1. - smoothstep(250., 1200., vGd.z)) * (1. - .65 * np_);
  if (lift_ > .004) { // photos from orbit are darker than the ground looks from the street: open up dark ground near you, and give hazy grass its green back
    vec3 c0_ = diffuseColor.rgb; float l0_ = dot(c0_, vec3(.3333)), veg_ = smoothstep(-.018, .004, c0_.g - max(c0_.r, c0_.b)) * (1. - smoothstep(.12, .2, l0_));
    c0_ *= 1. + .95 * exp(-l0_ * 9.); c0_ = mix(c0_, dot(c0_, vec3(.3, .55, .15)) * vec3(.93, 1.32, .5), veg_ * .72); diffuseColor.rgb = mix(diffuseColor.rgb, c0_, lift_);
  }
  float pv_ = paveHere(vGd.xy) * (1. - smoothstep(220., 420., vGd.z));
  if (pv_ > .01) { // downtown the photo shows treetops, roof edges and shadows smeared over what is paving underfoot
    float lp_ = dot(diffuseColor.rgb, vec3(.3333)), t_ = gdN(vGd.xy * .11) * .6 + gdN(vGd.xy * .43) * .4; vec2 u_ = abs(fract(vGd.xy / 3.05) - .5) * 3.05; float jw_ = .02 + fwidth(vGd.x) + fwidth(vGd.y);
    vec3 pc_ = vec3(.300, .288, .264) * (.80 + .22 * t_ + .5 * (clamp(lp_, .06, .34) - .2)) * (1. - .13 * (1. - min(smoothstep(0., jw_, 1.525 - u_.x), smoothstep(0., jw_, 1.525 - u_.y))) * (1. - smoothstep(.1, .5, jw_))); diffuseColor.rgb = mix(diffuseColor.rgb, pc_, pv_ * .94);
  }
  float low_ = 1. - smoothstep(45., 170., vGd.z);
  if (low_ > .004) { // a photo carries the shadows of the hour it was taken: standing in the street, the ground in them is paving or grass, not black
    vec3 c1_ = diffuseColor.rgb; float l1_ = dot(c1_, vec3(.3333)); vec3 floor_ = mix(vec3(.128, .124, .115), vec3(.066, .098, .040), smoothstep(1.15, 1.5, c1_.g / max(max(c1_.r, c1_.b), .002)) * smoothstep(.004, .016, c1_.g - max(c1_.r, c1_.b)));
    diffuseColor.rgb = mix(c1_, floor_ * (.82 + .3 * gdN(vGd.xy * .35)), low_ * .9 * (1. - smoothstep(.02, .1, l1_)));
  }
  { vec3 c2_ = diffuseColor.rgb; float l2_ = dot(c2_, vec3(.3333)), bl_ = smoothstep(1.0, 1.35, c2_.b / max(c2_.r, .002)) * (1. - smoothstep(.16, .34, l2_)) * (1. - smoothstep(120., 420., vGd.z)); diffuseColor.rgb = mix(c2_, l2_ * mix(vec3(1.12, 1.05, .86), vec3(.86, 1.16, .56), smoothstep(1.02, 1.2, c2_.g / max(c2_.r, .002))), bl_); } // shade in a photo from the air is blue; standing in it, it is grass and paving
  if (vGd.z > 22. && vGd.z < 14000.) { // bare steep ground is rock: cracks that run down it and ledges that run along it, at a size that suits the distance
    vec3 wn_ = inverseTransformDirection(normal, viewMatrix), cc_ = diffuseColor.rgb; float cl_ = (1. - smoothstep(.70, .90, wn_.y)) * (1. - .8 * smoothstep(.0, .022, cc_.g - max(cc_.r, cc_.b))) * smoothstep(22., 60., vGd.z) * (1. - smoothstep(9000., 14000., vGd.z));
    if (cl_ > .01) { float lg_ = log2(max(1., vGd.z / 110.)), l0_ = floor(lg_), fl_ = lg_ - l0_, wx_ = abs(wn_.x) / (abs(wn_.x) + abs(wn_.z) + 1e-4), k0_ = .22 * exp2(-l0_), h_ = 0.; wx_ = smoothstep(.3, .7, wx_);
      for (int i_ = 0; i_ < 2; i_++) { float s_ = k0_ * (i_ == 0 ? 1. : .5), a_ = wx_ < .999 ? cliffH(vec2(vGd.x, vGd.w) * s_) : 0., b_ = wx_ > .001 ? cliffH(vec2(vGd.y + 91., vGd.w) * s_) : 0.; h_ += mix(a_, b_, wx_) * (i_ == 0 ? 1. - fl_ : fl_); }
      float sh_ = 1. - smoothstep(.22, .75, max(fwidth(vGd.w), max(fwidth(vGd.x), fwidth(vGd.y))) * k0_); h_ = mix(.66, h_, sh_); cl_ *= .35 + .65 * sh_; /* seen edge-on it would only shimmer */
      float lc_ = dot(cc_, vec3(.3333)), cb_ = smoothstep(.98, 1.3, cc_.b / max(cc_.r, .002)) * (1. - smoothstep(.2, .4, lc_)); cc_ = mix(cc_, lc_ * vec3(1.14, 1.02, .84), cb_ * cl_ * .85); // the photo's shade is blue sky light, which our own sky adds again
      diffuseColor.rgb = cc_ * mix(1., .52 + .80 * h_, cl_ * .85); vec3 px_ = dFdx(-vViewPosition), py_ = dFdy(-vViewPosition); vec3 r1_ = cross(py_, normal), r2_ = cross(normal, px_); float dt_ = dot(px_, r1_), am_ = 1.1 / k0_ * .22; vec3 g_ = sign(dt_) * (dFdx(h_) * r1_ + dFdy(h_) * r2_) * am_; normal = normalize(mix(normal, normalize(abs(dt_) * normal - g_), cl_ * .75)); } }
  float wd_ = vGd.z < 170. ? woodHere(vGd.xy) * (1. - smoothstep(85., 165., vGd.z)) : 0.;
  if (wd_ > .01) { float a_ = gdN(vGd.xy * .23), b_ = gdN(vGd.xy * 1.1 + 7.), m_ = smoothstep(.55, .8, gdN(vGd.xy * .47 + 31.)); // under trees lies what falls from them: leaves, needles, and moss where it is damp
    vec3 lt_ = uWdC * (.38 + .42 * a_ + .24 * b_); lt_ = mix(lt_, vec3(.022, .036, .011) * (.7 + .6 * b_), m_ * .55);
    float nl_ = 1. - smoothstep(14., 46., vGd.z); if (nl_ > .01) { vec2 wp_ = abs(mod(vGd.xy + 137., 1024.) - 512.); float top_ = 0.; vec3 lf_ = vec3(1.); // single leaves, three deep, each its own shade and turned its own way
      for (int i_ = 0; i_ < 3; i_++) { float fi_ = float(i_); vec2 g_ = mat2(.8, .6, -.6, .8) * wp_ * (8.5 + fi_ * 2.3) + fi_ * 17.3, c_ = floor(g_), o_ = fract(g_) - .5; float h_ = gdH(c_ + fi_ * 3.1), t_ = h_ * 6.283; o_ = mat2(cos(t_), sin(t_), -sin(t_), cos(t_)) * o_; float e_ = length(o_ * vec2(1., 2.1)), k_ = smoothstep(.47, .40, e_) * step(.3, h_); lf_ = mix(lf_, mix(vec3(.55, .5, .5), vec3(2.3, 1.75, 1.15), fract(h_ * 9.7)) * (1. - .45 * smoothstep(.06, .0, abs(o_.y))), k_); top_ = max(top_, k_); }
      lt_ *= mix(vec3(1.), lf_ * mix(.5, 1., top_), nl_ * (1. - .55 * m_)); } diffuseColor.rgb = mix(diffuseColor.rgb, lt_, wd_ * .94); }
  float gn_ = 1. - smoothstep(30., 105., vGd.z);
  if (gn_ > .004) {
    vec3 gw_ = inverseTransformDirection(normal, viewMatrix); float up_ = smoothstep(.72, .93, gw_.y) * gn_, fine_ = 1. - smoothstep(9., 34., vGd.z); vec2 p_ = abs(mod(vGd.xy + 137., 1024.) - 512.); vec3 c_ = diffuseColor.rgb; float l_ = dot(c_, vec3(.3333)), beach_ = sandHere(vGd.xy) * (1. - smoothstep(.0, .03, c_.g - max(c_.r, c_.b)));
    if (beach_ > .01) { c_ = mix(c_, vec3(1.22, 1.0, .68) * mix(.44, l_, .55), beach_ * .85 * gn_); l_ = dot(c_, vec3(.3333)); }
    if (uScan > .5) { // the real thing: scanned grass, soil, sand, paving or rock, tinted by the photo of this very ground
      float veg_ = smoothstep(.004, .045, c_.g - max(c_.r * .97, c_.b)), dry_ = max(max(beach_, wd_), smoothstep(.05, .12, c_.r - c_.b) * (1. - veg_)), steep_ = 1. - smoothstep(.70, .84, gw_.y); vec2 gx_ = dFdx(vGd.xy), gy_ = dFdy(vGd.xy); vec3 k_ = vec3(1.); vec2 b_ = vec2(0.);
      if (steep_ > .5) { vec2 sw_ = vec2(abs(gw_.x) > abs(gw_.z) ? p_.y : p_.x, vGd.w); scanWoven(18, sw_ * .5, dFdx(sw_) * .5, dFdy(sw_) * .5); /* a wall or bank is measured along itself, not from above */ k_ = scC; b_ = scN.xy; } else if (veg_ > .5 && wd_ < .5) { scanWoven(16, p_, gx_, gy_); k_ = mix(scC, vec3(dot(scC, vec3(.3333))), .35); b_ = scN.xy * .8; c_ = mix(c_, vec3(.092, .115, .042) * (.55 + min(1.1, l_ * 3.2)), .62 * gn_); } else if (dry_ > .5) { scanWoven(l_ > .2 ? 19 : 17, p_, gx_, gy_); k_ = mix(vec3(dot(scC, vec3(.3333))), scC, .5); b_ = scN.xy; } else { scanWoven(l_ < .1 ? 11 : 12, p_, gx_, gy_); k_ = mix(vec3(1.), scC, .48); b_ = scN.xy * .8; fine_ = max(fine_, .0) * 2.6; }
      k_ = mix(k_, vec3(1.), beach_ * .72); b_ *= 1. - .86 * beach_;
      c_ *= mix(vec3(1.), k_, gn_ * .85); normal = normalize(normal + (viewMatrix * vec4(b_.x, 0., b_.y, 0.)).xyz * gn_); fine_ *= .25; }
    float big_ = gdN(p_ * .055) * .6 + gdN(p_ * .21) * .4 - .5, mid_ = gdN(p_ * 1.1) * .6 + gdN(p_ * 2.7) * .4 - .5;
    float grass_ = smoothstep(.004, .045, c_.g - max(c_.r * .97, c_.b)), sand_ = (1. - grass_) * max(beach_, smoothstep(.07, .16, c_.r - c_.b)), pave_ = (1. - grass_) * (1. - sand_) * smoothstep(.12, .22, l_);
    vec2 q_ = vec2(p_.x * .8 + p_.y * .6, p_.y * .8 - p_.x * .6); float blade_ = (gdN(q_ * vec2(21., 5.)) + gdN(p_ * vec2(6., 24.)) - 1.) * fine_;
    c_ *= mix(vec3(1.), vec3(1. + .3 * big_ + .26 * mid_ + .42 * blade_) + vec3(.16, .05, -.05) * big_, grass_ * up_);
    float rip_ = sin(q_.x * 9. + gdN(p_ * .8) * 7.) * .5 * fine_; c_ *= 1. + sand_ * up_ * (.08 * rip_ + .14 * mid_ + .1 * big_ + .1 * (gdH(floor(p_ * 60.)) - .5) * fine_);
    vec2 s_ = abs(fract(p_ / 1.6) - .5) * 1.6; float w_ = .012 + fwidth(vGd.x) + fwidth(vGd.y), joint_ = 1. - min(smoothstep(0., w_, .8 - s_.x), smoothstep(0., w_, .8 - s_.y)), slab_ = gdH(floor(p_ / 1.6)) - .5;
    c_ *= 1. + pave_ * up_ * (.1 * big_ + .09 * mid_ + fine_ * (.075 * slab_ - .2 * joint_ * step(.98, gw_.y) + .1 * (gdH(floor(p_ * 45.)) - .5)));
    gRough = mix(mix(.70, .82, grass_), .30, uLampK.y * .7) * step(.004, up_);
#ifdef SAND_FINE
    float dune_ = sand_ * up_ * (1. - smoothstep(26., 80., vGd.z)); if (dune_ > .01) { // sand shaped by wind and feet, each grain a tiny mirror
      float fs_ = 1. - smoothstep(6., 24., vGd.z); vec3 sh_ = sandShape(p_, fs_); normal = normalize(normal + (viewMatrix * vec4(sh_.x, 0., sh_.y, 0.)).xyz * dune_ * .7); c_ *= mix(1., .90 + 3.2 * clamp(sh_.z, 0., .1) + .10 * (saH(floor(p_ * 220.)) - .5) * fs_, dune_); c_ = mix(c_, c_ * vec3(.62, .58, .54), uLampK.y * dune_); gRough = mix(gRough, mix(.80, .34, uLampK.y), dune_); }
    #if NUM_DIR_LIGHTS > 0
      float glit_ = max(sand_, smoothstep(.55, .75, l_)) * up_ * (1. - smoothstep(5., 20., vGd.z)); if (glit_ > .01) gSpark = glit_ * 2.2 * grains(p_, inverseTransformDirection(normalize(vViewPosition), viewMatrix), inverseTransformDirection(directionalLights[0].direction, viewMatrix), .006);
    #endif
#endif
    diffuseColor.rgb = max(c_, vec3(0.));
  }
#include <emissivemap_fragment>`;
const FN = WOOD_GLSL + SCAN_GLSL + SAND_MASK_GLSL + (TOUCH ? '' : '#define SAND_FINE\n' + SAND_GLSL) + `varying vec4 vGd; float np_ = 0.; // np_: how much of the sharp near photo shows here
float gdH(vec2 p) { p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x * 7.31); }
float gdN(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(gdH(i), gdH(i + vec2(1., 0.)), f.x), mix(gdH(i + vec2(0., 1.)), gdH(i + vec2(1., 1.)), f.x), f.y); }
float cliffH(vec2 p) { p.x += .7 * gdN(p * .6); p.y += .35 * gdN(p * vec2(.5, .9) + 5.); float crack_ = abs(gdN(p * vec2(1.5, .28)) * 2. - 1.), fine_ = abs(gdN(p * vec2(3.9, .9) + 11.) * 2. - 1.), ledge_ = fract(p.y * .55 + .6 * gdN(vec2(p.x * .35, p.y * .2)));
  return smoothstep(.0, .38, crack_) * .46 + smoothstep(.0, .5, fine_) * .22 + smoothstep(.0, .22, ledge_) * (1. - .35 * ledge_) * .32; }
`;
/** Adds the grain to a ground material. Call it last, after everything else that edits the shader. */
export function groundDetail(m) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m); m.onBeforeCompile = (sh, r) => {
    before?.call(m, sh, r); scanUniforms(sh); sandUniforms(sh); woodUniforms(sh); sh.vertexShader = 'varying vec4 vGd;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n { vec3 g_ = (modelMatrix * vec4(position, 1.)).xyz; vGd = vec4(g_.xz, distance(g_, cameraPosition), g_.y); }');
    sh.fragmentShader = FN + sh.fragmentShader.replace('#include <emissivemap_fragment>', GLSL);
  }; m.customProgramCacheKey = () => (key ? key() : '') + '+grain14'; return m;
}
