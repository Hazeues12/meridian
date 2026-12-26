// Waves arriving on a beach. Swells slow down and bunch together as the sea gets shallower, stand up, break into foam, then run up the sand as a
// thin clear sheet that drains back and leaves the sand dark. The idea of one shared wave train for the water and the sand comes from Cozywater
// (Ohad Barzilay, MIT licence); the numbers here are this game's, driven by the mapped shoreline and the real bed.
// `s` is metres from the waterline: positive out to sea, negative up the beach.
export const SURF_GLSL = `
const float SURF_T = 8.2, SURF_SLOPE = .045;
float sfH(float n) { return fract(sin(n * 78.233) * 43758.5453); }
float sfN(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1., 0.), vec2(127.1, 311.7)), dot(i + vec2(0., 1.), vec2(127.1, 311.7)), dot(i + 1., vec2(127.1, 311.7)))) * 43758.5453); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
/** Which wave this is, and how long ago (in periods) its crest came past. Shallow water carries waves at sqrt(g h). */
vec2 surfPhase(vec2 p, float s, float t) { float far = 2. * sqrt(max(0., s) / (9.8 * SURF_SLOPE)), n = (t + far) / SURF_T + sfN(p * .021) * .85 + sfN(p * .07) * .18; return vec2(floor(n), fract(n)); }
float surfSize(float n, float rough) { return (.45 + .75 * sfH(n)) * (.55 + .9 * rough); }
/** Height of the water over its rest level: a steep face in front, a long back, tallest just before it breaks. */
float surfHeight(vec2 p, float s, float t, float rough) { if (s <= 0. || s > 62.) return 0.; vec2 w = surfPhase(p, s, t); float a = surfSize(w.x, rough), b = surfSize(w.x + 1., rough), brk = 9. * a + 2., grow = smoothstep(62., 24., s) * smoothstep(0., brk * .8, s);
  float behind = exp(-w.y * SURF_T * .95), ahead = exp(-(1. - w.y) * SURF_T * mix(3.4, 1.2, smoothstep(brk, brk * 3., s))); return grow * (a * behind + b * ahead) * .92; }
/** White water: a bright roll on the breaking crest and a torn web behind it. */
float surfFoam(vec2 p, float s, float t, float rough) { if (s > 40.) return 0.; s = max(0., s + (sfN(p * .45) - .5) * 2.6 + (sfN(p * 1.9) - .5) * .8); vec2 w = surfPhase(p, max(0., s), t); float a = surfSize(w.x, rough), brk = 10. * a + 3., on = 1. - smoothstep(brk * .75, brk * 1.25, s + (sfN(p * .23) - .5) * 5.), age = w.y * SURF_T;
  float web = 1. - abs(sfN(p * 1.7 + vec2(t * .15, 0.)) * 2. - 1.); web = smoothstep(.45 + min(.5, age * .13), 1.02, web * .7 + sfN(p * 4.1) * .45); return on * max(smoothstep(.75, .1, age) * (.62 + .38 * sfN(p * 3.3)), web * exp(-age * .32)); }
/** How far up the sand (metres) the sheet reaches now, and how long ago it arrived. */
vec3 surfRun(vec2 p, float t, float rough) { vec2 w = surfPhase(p, 0., t); float top = (3.4 + 7. * sfH(w.x + 3.)) * (.55 + .7 * rough) * (.75 + .5 * sfN(p * .06 + w.x)), age = w.y * SURF_T, u = min(1., age / 7.4); return vec3(top * 4. * pow(u, .62) * (1. - pow(u, .62)), age, top); }
`;
export const SWASH_VERT = `attribute float aShore; varying vec3 q; varying float vS;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() { q = position; vS = aShore; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.);
#include <logdepthbuf_vertex>
#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
 vFragDepth *= .986; // a hair in front of the sand it lies on
#endif
}`;
export const swashFrag = (NOISE, FOG) => `varying vec3 q; varying float vS; uniform float uWaterTime, uWaterRough, uWaterNight; uniform vec3 uWaterSky, uWaterHorizon, uWaterSun, uTint, uSand;
#include <common>
#include <logdepthbuf_pars_fragment>
${NOISE}
${SURF_GLSL}
${FOG}
void main() {
#include <logdepthbuf_fragment>
  vec2 p = q.xz; float t = uWaterTime, up = -vS, day = 1. - .8 * uWaterNight; vec3 run = surfRun(p, t, uWaterRough), old = surfRun(p, t - SURF_T, uWaterRough); if (up > 15. || vS > 11.) discard;
  float shal = smoothstep(-.5, .4, vS + (sfN(p * 1.1) - .5) * .8); 
  float edge = run.x + (sfN(p * .9) - .5) * .9 + (sfN(p * 3.1) - .5) * .25, in_ = edge - up; // metres inside the sheet
  vec3 V = normalize(cameraPosition - q); float fr = .03 + .97 * pow(1. - max(0., V.y), 5.), rip = sfN(p * 5. + t * 1.4) - .5; vec3 sky = mix(uWaterHorizon, uWaterSky, clamp(V.y * 1.4 + rip * .15, 0., 1.));
  float reach = max(run.x, old.z * .9), damp = (1. - smoothstep(reach * .72, reach * 1.12 + .3, up + (sfN(p * .5) - .5) * 1.6)) * smoothstep(-1.5, 0.5, up); // sand the last waves reached stays dark and shiny
  float sheet = smoothstep(0., .5, in_) * smoothstep(0., .4, run.x + .3), rising = smoothstep(4.2, .6, run.y), lace = 1. - abs(sfN(p * 2.3 + vec2(0., run.x * .5)) * 2. - 1.);
  float foam = smoothstep(0., .06, in_) * (1. - smoothstep(.12, .35 + .9 * rising, in_)) * (.35 + .65 * rising) + sheet * smoothstep(.62 + .3 * smoothstep(1., 6., run.y), 1.1, lace * .75 + sfN(p * 6.) * .4) * exp(-max(0., run.y - 1.) * .35); foam += surfFoam(p, max(0., vS), t, uWaterRough) * smoothstep(-2.2, .8, vS + (sfN(p * .8) - .5) * 2.4); foam = clamp(foam, 0., 1.) * max(step(-.02, in_), shal);
  vec3 c = vec3(.02, .017, .012); float a = damp * .42; { float strip = smoothstep(-10., -5., vS + (sfN(p * .35) - .5) * 3.); vec3 sand = mix(uSand, vec3(.60, .53, .42), .6) * day * (.62 + .2 * sfN(p * 1.3) + .1 * sfN(p * 14.)) * (1. - .48 * damp); c = mix(c, sand, strip); a = max(a, strip); } float gl = damp * fr * .75; c = mix(c, sky, gl); a = max(a, gl); // wet sand
  { float lines = pow(1. - abs(sfN(p * .8 + t * .22) * 2. - 1.), 7.) * .35; vec3 bed = uSand * day * (.34 + .16 * sfN(p * 1.7) + lines) * exp(-max(0., vS) * vec3(.07, .03, .025)); bed = mix(bed, uTint * .5 * day, 1. - exp(-max(0., vS) * .05)); c = mix(c, mix(bed, sky, clamp(fr, 0., .8)), shal); a = max(a, shal); } // the last few metres: clear water over sand
  vec3 wat = mix(uTint * .55 * day, sky, clamp(fr + .08, 0., .8)); float wa = sheet * (.30 + .5 * fr); c = mix(c, wat, wa / max(.001, wa + a * (1. - wa))); a = a + wa * (1. - a);
  c = mix(c, vec3(.86, .92, .92) * day, foam); a = max(a, foam * .94); a *= 1. - smoothstep(6., 11., vS); if (a < .01) discard; gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb = waterFog(gl_FragColor.rgb, q);
}`;
/** Metres from every grid point to the waterline, positive in the water. wet[k]: depth there, or minus the height of the ground above the water. */
export function shoreDistance(wet, N, step, max = 64) {
  const X = [], n = N * N, out = new Float32Array(n); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, a = wet[k]; for (const [di, dj] of [[1, 0], [0, 1]]) { if (i + di >= N || j + dj >= N) continue; const b = wet[k + di + dj * N]; if ((a > 0) === (b > 0)) continue; const u = a / (a - b); X.push((i + di * u) * step, (j + dj * u) * step); } }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, x = i * step, z = j * step; let d = max * max; for (let q = 0; q < X.length; q += 2) { const e = (X[q] - x) ** 2 + (X[q + 1] - z) ** 2; if (e < d) d = e; } out[k] = Math.sqrt(d) * (wet[k] > 0 ? 1 : -1); } return out;
}
