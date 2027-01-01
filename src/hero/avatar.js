// The hero's body: an original character sculpted in code (body-shape.js), plus a verlet-simulated cape.
// Local model frame: origin at the hero's centre (feet at y = -1.0), front faces -z, up is +y.
import * as THREE from 'three';
import { disposeMeshRoots } from '../core/dispose-meshes.js';
import { HERO } from '../config/hero.js';
import { LOW_POWER } from '../core/device.js';
import { sculpt, sculpted, sculptSteps, HEAD } from './body-shape.js';

// Which cloth, skin or paint covers each point, decided in the shader from the point's place on the resting body, so every edge is crisp.
// The face moves in the vertex shader: uFace = blink, jaw, smile, brow (each about -1..1).
const FACE_MOVE = `
 { float ax = abs(position.x), y = position.y, fr = smoothstep(.015, -.045, position.z);
   float jaw = smoothstep(-.0683, -.0718, y) * smoothstep(-.15, -.112, y) * fr; transformed.y -= uFace.y * .0125 * jaw; transformed.z += uFace.y * .004 * jaw;
   float corner = exp(-(ax - .021) * (ax - .021) / 1.1e-4 - (y + .069) * (y + .069) / 1.5e-4) * fr; transformed.y += uFace.z * .0052 * corner; transformed.x += sign(position.x) * max(0., uFace.z) * .0034 * corner;
   float cheek = exp(-(ax - .044) * (ax - .044) / 3e-4 - (y + .028) * (y + .028) / 3e-4) * fr; transformed.z -= max(0., uFace.z) * .003 * cheek; transformed.y += max(0., uFace.z) * .002 * cheek;
   float br = exp(-(y - .021) * (y - .021) / 7e-5) * step(ax, .06) * fr; transformed.y += br * uFace.w * (uFace.w < 0. ? .0052 * smoothstep(.045, .008, ax) : .0045); }`;
const PAINT = {
  torso: `float up_ = vRest.y - .6; float neck_ = (1. - smoothstep(.0845, .0865, length(vRest.xz - vec2(0., .02)))) * step(.0, up_); float tw_ = 0.;
    if (uCut > .5 && uCut < 1.5) tw_ = smoothstep(.0015, 0., .118 + .22 * abs(vRest.y - .16) - ax_);
    else if (uCut > 1.5 && uCut < 2.5) tw_ = smoothstep(0., .0015, vRest.y - .37 - .42 * ax_ + .1 * step(0., vRest.z));
    else if (uCut > 2.5 && uCut < 3.5) tw_ = smoothstep(.0015, 0., ax_ - .05 - .09 * max(0., vRest.y - .3));
    else if (uCut > 3.5 && uCut < 4.5) tw_ = smoothstep(0., .0015, vRest.x * sign(-vRest.z) + .75 * (vRest.y - .28));
    col_ = mix(uSuit, uTwo, tw_); float seam_ = uCiv > .5 ? 0. : (1. - smoothstep(.0, .012, abs(tw_ - .5) - .36)) * step(.01, tw_) * step(tw_, .99); col_ *= 1. - .4 * seam_;
    if (vRest.y < -.02) col_ = mix(col_, uLegs, uCiv);
    if (uCiv > .5 && vRest.z < 0.) { float open_ = .012 + .2 * max(0., vRest.y - .1); col_ = mix(col_, uAccent, step(ax_, open_) * step(.03, vRest.y)); col_ *= 1. - .35 * step(abs(ax_ - open_), .003) * step(.03, vRest.y); }
    col_ = mix(col_, uSkin, neck_); rough_ = mix(.62, .5, neck_); cloth_ = 1. - neck_;
    float belt_ = 1. - step(.0262, abs(vRest.y - .005)); vec3 bc_ = mix(uAccent * .82, vec3(.05, .025, .014), uCiv); col_ = mix(col_, bc_, belt_); rough_ = mix(rough_, .34, belt_); cloth_ *= 1. - belt_; float bk_ = belt_ * (1. - step(.036, length(vRest.xy - vec2(0., .005)))); col_ = mix(col_, mix(uAccent * 1.1, vec3(.5, .47, .4), uCiv), bk_);
    if (vRest.z < 0. && uEmblem > -.5) { float s_ = emb(uEmblem, vec2(-vRest.x, vRest.y - .425)), w_ = fwidth(s_) + 1e-5; col_ = mix(col_, uSuit * .4, 1. - smoothstep(.0055 - w_, .0055 + w_, s_)); float in_ = 1. - smoothstep(-w_, w_, s_); col_ = mix(col_, uAccent, in_); rough_ = mix(rough_, .36, in_); cloth_ *= 1. - in_; glow_ = in_ * uGlow; }
    metal_ = uMetal * (1. - neck_);`,
  arm: `float g_ = 1. - step(-.4782, vRest.y), cuff_ = g_ * step(-.492, vRest.y); float tw_ = 0.; if (uCut > 1.5 && uCut < 2.5) tw_ = step(-.13, vRest.y); else if (uCut > .5 && uCut < 1.5) tw_ = step(ax_, .014) * step(vRest.y, -.02); vec3 sl_ = mix(uSuit, uTwo, tw_); rough_ = .62; cloth_ = 1. - g_;
    if (uCut > 4.5 && uCiv < .5) { float bare_ = step(vRest.y, -.105); sl_ = mix(uSuit, uSkin, bare_); rough_ = mix(.62, .5, bare_); cloth_ *= 1. - bare_; }
    col_ = mix(mix(sl_, uBoots, g_), uAccent, cuff_); rough_ = mix(rough_, .45, g_); if (uCiv > .5) { float hand_ = step(vRest.y, -.565); col_ = mix(uSuit, uSkin, hand_); cloth_ = 1. - hand_; rough_ = .55; } metal_ = uMetal;`,
  leg: `float t_ = vRest.y + vRest.z * .12, g_ = 1. - step(-.6122, t_), cuff_ = g_ * step(-.627, t_), sole_ = 1. - step(-.9, vRest.y); float tw_ = uCut > .5 && uCut < 1.5 ? step(abs(vRest.z), .02) * step(0., vRest.x * uSide) : 0.; col_ = mix(mix(mix(uLegs, uTwo, tw_), uBoots, g_), uAccent, cuff_); if (uCiv > .5) { float sh_ = step(vRest.y, -.835); col_ = mix(uLegs, uBoots, sh_); g_ = sh_; } col_ *= 1. - .55 * sole_; rough_ = mix(.62, .42, g_); cloth_ = 1. - g_; metal_ = uMetal;`,
  face: `col_ = uSkin; rough_ = .52; float front_ = step(vRest.z, -.03);
    col_ *= mix(vec3(1.), vec3(1.05, .9, .87), (1. - smoothstep(.012, .034, length(vec2(ax_ - .043, vRest.y + .026)))) * front_ * .5);
    vec2 l_ = vec2(ax_, vRest.y + .069); float lip_ = (1. - smoothstep(.75, 1.05, length(l_ / vec2(.0225, .0115 - .1 * ax_)))) * front_; col_ = mix(col_, col_ * mix(vec3(.84, .56, .54), vec3(.95, .42, .42), uBodyB), lip_ * .8);
    { float gap_ = smoothstep(.0215, .0185, ax_ + .004 * (1. - uFace.y)) * front_, in_ = smoothstep(-.0676, -.0688, vRest.y) * smoothstep(-.0728, -.0716, vRest.y); in_ *= gap_ * smoothstep(.06, .2, uFace.y); float teeth_ = smoothstep(-.0702, -.0698, vRest.y) * step(ax_, .0155); col_ = mix(col_, mix(vec3(.045, .012, .012), vec3(.72, .7, .66), teeth_), in_); rough_ = mix(rough_, .35, in_); }
    float bx_ = clamp((ax_ - .011) / .036, 0., 1.), by_ = .0195 + .0065 * sin(bx_ * 2.3) + .002 * uBodyB; float brow_ = (1. - smoothstep(.0022, .0042 - .001 * uBodyB, abs(vRest.y - by_) + .0016 * bx_ + .0007 * uBodyB)) * step(.011, ax_) * step(ax_, .048) * front_; col_ = mix(col_, uHair * .8, brow_ * .92);
    vec3 e_ = vec3(ax_ - .0305, vRest.y, vRest.z + .0675); float eye_ = step(length(e_), .0134) * step(vRest.z, -.07);
    float lid_ = max(smoothstep(.0040, .0054, vRest.y + .16 * max(0., .03 - ax_)), smoothstep(-.0052, -.0062, vRest.y) * .5);
    if (eye_ > .5) { e_.xy -= vec2(uGaze.x * sign(vRest.x), uGaze.y); float r_ = length(e_.xy); vec3 iris_ = mix(uEye, uEye * .35, smoothstep(.0035, .0058, r_)); col_ = mix(vec3(.74, .72, .7), iris_, 1. - smoothstep(.0057, .0064, r_)); col_ = mix(col_, vec3(.012), 1. - smoothstep(.0021, .0027, r_)); col_ = mix(col_, vec3(1.), 1. - smoothstep(.0008, .0014, length(e_.xy - vec2(-.0022, .0026)))); col_ = mix(col_, uHair * .25, lid_); rough_ = .12; float shut_ = mix(.0056, -.0072, uFace.x); if (uFace.x > .03 && vRest.y > shut_) { col_ = mix(uHair * .25, uSkin * .86, step(shut_ + .0015, vRest.y)); rough_ = .5; } }
    else col_ *= 1. - (.45 + .2 * uBodyB) * (1. - smoothstep(.0135, .019, length(e_))) * front_;
    if (uMask > .5) { // 1 cowl, 2 living shadow, 3 helmet with a visor, 4 full mask with lenses, 5 eye mask, 6 scarf over nose and mouth
      float on_ = uMask > 5.5 ? step(vRest.y, -.021 - .1 * max(0., ax_ - .03)) : uMask > 4.5 ? front_ * smoothstep(.0165, .0155, abs(vRest.y - .004 - .25 * max(0., ax_ - .03))) * step(ax_, .066) : uMask < 1.5 ? step(-.024 - .35 * max(0., .02 - ax_) - .9 * max(0., ax_ - .038), vRest.y) : 1.;
      float neckline_ = step(-.135, vRest.y); on_ *= max(neckline_, step(1.5, uMask)); col_ = mix(col_, mix(uSuit, uTwo, step(4.5, uMask) * step(uMask, 5.5)), on_); rough_ = mix(rough_, .5, on_); cloth_ = on_ * step(uMask, 1.5);
      vec2 q_ = vec2(ax_ - .034, vRest.y - .003); q_ = vec2(q_.x * .95 + q_.y * .3, q_.y * .95 - q_.x * .3); float lens_ = length(q_ / vec2(.0225, .0135));
      if (uMask > 5.5) { cloth_ = on_; } else if (uMask < 1.5 || uMask > 4.5) { if (eye_ > .5) { col_ = mix(vec3(.86, .9, .93), vec3(.01), lid_); glow_ = .25 * (1. - lid_); } }
      else if (uMask < 2.5) { rough_ = .8; if (front_ > .5 && length(q_ / vec2(.015, .0065)) < 1.) { col_ = uAccent; glow_ = 2.2; } }
      else if (uMask < 3.5) { metal_ = 1.; rough_ = .3; col_ = uSuit; float v_ = abs(vRest.y - .001 + .1 * ax_); if (front_ > .5 && ax_ < .058) { col_ = mix(col_, uSuit * .12, step(v_, .0125)); if (v_ < .0072) { col_ = uAccent; glow_ = 2.; metal_ = 0.; } } col_ *= 1. - .5 * step(abs(vRest.y + .052 + .2 * ax_), .0012) * front_; }
      else if (front_ > .5 && lens_ < 1.16) { col_ = lens_ < 1. ? uAccent : vec3(.012); rough_ = .12; glow_ = lens_ < 1. ? .12 : 0.; } }`,
  hair: `col_ = uHair * (.82 + .3 * sin(vRest.x * 420. + vRest.z * 90.) * sin(vRest.x * 130. - vRest.z * 60.)); rough_ = .62;`,
};
// Emblems: distance in metres to an original mark, negative inside. One for each hero type.
const EMBLEM = `float dsk(vec2 p, float r) { return length(p) - r; }
float seg2(vec2 p, vec2 a, vec2 b, float w) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - w; }
float emb(float k, vec2 p) { vec2 a = abs(p); float r = length(p);
  if (k < .5) return (pow(a.x, .52) + pow(a.y, .52) - .318) * .19;                                                          // compass star
  if (k < 1.5) return min(max(abs(p.x - .008 - .3 * p.y) - .5 * (.008 + .3 * (.062 - p.y)), max(-p.y - .006, p.y - .062)), max(abs(p.x + .006 - .3 * p.y) - .42 * (.066 + p.y) * .6, max(p.y - .01, -p.y - .066))); // bolt
  if (k < 2.5) return min(max(min(abs(p.y - .013 - .009 * sin(p.x * 105.)), abs(p.y + .017 - .009 * sin(p.x * 105. + 1.6))) - .0065, r - .052), abs(r - .056) - .004); // swell
  if (k < 3.5) return min(max(abs(length(p - vec2(-.018, 0.)) - .03) - .0042, -max(abs(length(p - vec2(.018, 0.)) - .03) - .0075, -p.y)), max(abs(length(p - vec2(.018, 0.)) - .03) - .0042, -max(abs(length(p + vec2(.018, 0.)) - .03) - .0075, p.y))); // two linked rings
  if (k < 4.5) return max(max(a.x * .82 + p.y * -.57 - .036, p.y - .046), -max(max(a.x * .82 + p.y * -.57 - .015, p.y - .028), -9.)); // wedge
  if (k < 5.5) return min(max(max(dsk(p + vec2(0., .04), .07), dsk(p - vec2(0., .04), .07)), -max(dsk(p + vec2(0., .04), .061), dsk(p - vec2(0., .04), .061))), dsk(p, .013)); // eye
  if (k < 6.5) { float c = abs(p.x + a.y * .8 - .012); return max(min(c - .0075, abs(p.x + a.y * .8 + .018) - .0075), a.y - .046); } // double chevron
  if (k < 7.5) return min(max(dsk(p + vec2(0., .018), .036), -dsk(p + vec2(-.004, .03), .016)), max(max(abs(p.x + .007 * sin(p.y * 70.)) - .5 * (.066 - p.y) * .58, p.y - .066), -p.y - .004)); // flame
  if (k < 8.5) return min(dsk(p, .021), abs(r - .042) - .0055);                                                              // core
  if (k < 9.5) return max(dsk(p, .05), -dsk(p - vec2(.02, .012), .043));                                                      // crescent
  if (k < 10.5) { float t = atan(p.y, p.x); t = mod(t + .5236, 1.0472) - .5236; vec2 q = r * vec2(cos(t), abs(sin(t))); return min(seg2(q, vec2(0.), vec2(.058, 0.), .0042), seg2(q, vec2(.032, 0.), vec2(.045, .014), .0036)); } // snow crystal
  if (k < 11.5) { vec2 q = vec2(p.x * .8 - p.y * .6, p.y * .8 + p.x * .6); return max(max(dsk(q - vec2(.034, 0.), .062), dsk(q + vec2(.034, 0.), .062)), -(abs(q.x) - .0022)); } // leaf
  if (k < 12.5) return min(length((p + vec2(0., .016)) / vec2(1.15, .9)) - .024, min(dsk(vec2(a.x - .037, p.y - .006), .0115), dsk(vec2(a.x - .015, p.y - .03), .0125))); // paw
  if (k < 13.5) { float d = a.x * 1.25 + a.y; return min(abs(d - .056) * .62 - .0036, (d - .028) * .62); }                    // diamond
  if (k < 14.5) { float i = floor(p.x / .018 + .5), h = i == 0. ? .05 : abs(i) == 1. ? .032 : .018; return max(max(abs(p.x - i * .018) - .0055, a.y - h), a.x - .046); } // sound bars
  if (k < 15.5) { vec2 q = vec2(p.x - p.y * .45, p.y); float i = clamp(floor(q.x / .026 + .5), -1., 1.); return max(abs(q.x - i * .026) - .0062, abs(q.y) - .046 + .012 * abs(i)); } // three strokes
  return min(abs(r - .05) - .0035, min(abs(r - .031) - .003, dsk(p - vec2(.022, .022), .009)));                               // orbit
}`;
// What sets each type apart: emblem, cut of the suit (1 side panels, 2 yoke, 3 centre panel, 4 diagonal, 5 bare arms), mask, hair, eyes.
const KIT_LOOK = {
  flier: [0, 0, 0, 'hair', 0x4f86b8], runner: [6, 1, 5, 'crop', 0x6a8a4a], swimmer: [2, 2, 0, 'long', 0x3aa08a], crawler: [3, 3, 6, 'crop', 0x4a3020], giant: [4, 5, 0, 'crop', 0x5a3a20], mystic: [5, 3, 0, 'long', 0x9a7a3a], blinker: [13, 4, 5, 'spiky', 0x2fb8a8],
  psychic: [8, 2, 0, 'long', 0x9a6ad0], flame: [7, 4, 0, 'spiky', 0xc0702a], armored: [8, 1, 3, 'crop', 0x4f86b8], gravity: [16, 3, 5, 'crop', 0x9a6ad0], skater: [10, 2, 0, 'hair', 0x8ac8e8], storm: [1, 4, 0, 'spiky', 0x9fd8ff], ki: [8, 5, 0, 'spiky', 0x2a1a10],
  beast: [12, 5, 0, 'long', 0xc0a030], phantom: [9, 1, 5, 'long', 0xa8b8e8], vigilante: [15, 1, 5, 'crop', 0x4a5a6a], sylvan: [11, 5, 0, 'long', 0x5a9a4a], shade: [9, 0, 2, 'crop', 0x7a5cff], sonic: [14, 1, 0, 'hair', 0x3aa08a], shrinker: [13, 3, 4, 'crop', 0x5a3a20],
};
import { Motion, moveFor, POSE } from './motion.js';
export const HAIR_STYLES = ['hair', 'crop', 'long', 'spiky'];
const GEO = new Map(); // one copy of each sculpted part, shared by every hero shown
const FINE = LOW_POWER ? 0.72 : 1, ROUGH = 0.4, rough = []; // the body is there at once in a rough cut; refineBody() carves each part properly between frames
function dressPart(g, name, left, s) {
  if (left) { const f = (a) => a.map((v, i) => (i % 3 ? v : -v)), idx = s.idx.slice(); for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } s = { pos: f(s.pos), nor: f(s.nor), idx }; } // the left limb is the right one in a mirror
  g.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3)); g.setIndex(new THREE.BufferAttribute(s.idx, 1));
  const joint = { arm: [-0.32, 0.055], leg: [-0.42, 0.07] }[name]; // the elbow and the knee bend softly
  if (joint) { const n = s.pos.length / 3, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const t = Math.max(0, Math.min(1, (joint[0] + joint[1] - s.pos[i * 3 + 1]) / (joint[1] * 2))), w = t * t * (3 - 2 * t); si[i * 4 + 1] = 1; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
}
function partGeometry(name, left = false) {
  const key = name + (left ? '-' : ''); if (GEO.has(key)) return GEO.get(key); const g = new THREE.BufferGeometry(), now = sculpted(name, FINE); dressPart(g, name, left, sculpt(name, now ? FINE : ROUGH)); if (!now) rough.push([g, name, left]); GEO.set(key, g); return g;
}
let carving = null;
/** Carve for a few milliseconds; call once a frame. Returns whether anything is left to do. */
export function refineBody(ms = 2) {
  if (!rough.length) return false; const end = performance.now() + ms, name = rough[0][1];
  if (!sculpted(name, FINE)) { carving ??= sculptSteps(name, FINE); let r; do { r = carving.next(); if (performance.now() > end && !r.done) return true; } while (!r.done); carving = null; }
  for (let i = rough.length - 1; i >= 0; i--) if (rough[i][1] === name) { const [g, n, left] = rough.splice(i, 1)[0]; g.dispose(); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); dressPart(g, n, left, sculpt(name, FINE)); g.boundingSphere = g.boundingBox = null; } return rough.length > 0;
}

/** A smooth sheet over a coarse net of ROWS x COLS points: curved between them, with soft gathers that start at the shoulders and open toward the hem. */
export function capeGrid(R, C, mr, mc) {
  const nr = (R - 1) * mr + 1, nc = (C - 1) * mc + 1, n = nr * nc, geo = new THREE.BufferGeometry(), idx = [], v = new Float32Array(n), W = [], P = new Float32Array(n * 3), S = new Float32Array(nr * C * 6);
  for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) { const i = r * nc + c; v[i] = r / (nr - 1); if (r < nr - 1 && c < nc - 1) idx.push(i, i + nc, i + 1, i + 1, i + nc, i + nc + 1); }
  const cr = (t) => [(-t + 2 * t * t - t * t * t) / 2, (2 - 5 * t * t + 3 * t * t * t) / 2, (t + 4 * t * t - 3 * t * t * t) / 2, (t * t * t - t * t) / 2], cl = (a, m) => Math.max(0, Math.min(m, a));
  const row = Array.from({ length: nr }, (_, r) => { const a = Math.min(R - 2, Math.floor(r / mr)), t = r / mr - a; return [cl(a - 1, R - 1), a, a + 1, cl(a + 2, R - 1), ...cr(t)]; }), col = Array.from({ length: nc }, (_, c) => { const a = Math.min(C - 2, Math.floor(c / mc)), t = c / mc - a; W.push(c / (nc - 1)); return [cl(a - 1, C - 1), a, a + 1, cl(a + 2, C - 1), ...cr(t)]; });
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setIndex(idx);
  const fit = (p, m) => {
    for (let r = 0; r < nr; r++) { const w = row[r]; for (let c = 0; c < C; c++) for (let a = 0; a < 3; a++) { let s = 0, q = 0; for (let k = 0; k < 4; k++) { const j = (w[k] * C + c) * 3 + a; s += p[j] * w[4 + k]; q += m[j] * w[4 + k]; } S[(r * C + c) * 6 + a] = s; S[(r * C + c) * 6 + 3 + a] = q; } }
    for (let r = 0; r < nr; r++) { const d = r / (nr - 1), amp = 0.011 + 0.03 * Math.sqrt(d); for (let c = 0; c < nc; c++) { const w = col[c], i = (r * nc + c) * 3, u = W[c], g = (Math.sin(u * 37.7 + Math.sin(d * 3 + u * 5) * 0.7) + 0.45 * Math.sin(u * 23 + 1.3 + d * 2)) * amp * Math.min(1, Math.min(u, 1 - u) * 14 + 0.25); for (let a = 0; a < 3; a++) { let s = 0, q = 0; for (let k = 0; k < 4; k++) { const j = (r * C + w[k]) * 6 + a; s += S[j] * w[4 + k]; q += S[j + 3] * w[4 + k]; } P[i + a] = s + q * g; } } }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  };
  return { geo, n, v, fit };
}
export class Avatar {
  /** scene: THREE.Scene. groundAt(x,z) keeps the cape off the street. */
  constructor(scene, groundAt) {
    this.groundAt = groundAt;
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; // yaw, then pitch
    this.bank = new THREE.Group(); this.root.add(this.bank);        // roll about the body axis
    this.mats = new Map(); // costume colour → the uniforms that hold it, so the hero can change into civilian clothes
    const U = this.paint = { uSuit: { value: new THREE.Color(HERO.suit) }, uAccent: { value: new THREE.Color(HERO.accent) }, uBoots: { value: new THREE.Color(HERO.boots) }, uSkin: { value: new THREE.Color(HERO.skin) }, uHair: { value: new THREE.Color(HERO.hair) }, uEye: { value: new THREE.Color(0x4f86b8) }, uEmblem: { value: 0 }, uTwo: { value: new THREE.Color(0x2c4690) }, uLegs: { value: new THREE.Color(HERO.suit) }, uCut: { value: 0 }, uMask: { value: 0 }, uMetal: { value: 0 }, uGlow: { value: 0 }, uCiv: { value: 0 }, uBodyB: { value: 0 }, uFace: { value: new THREE.Vector4() }, uGaze: { value: new THREE.Vector2() } }; this.face = { blink: 0, jaw: 0, smile: 0, brow: 0, next: 2, look: 1, talk: 0, mood: null, moodT: 0, t: 0 };
    for (const [c, u] of [[HERO.suit, U.uSuit], [HERO.accent, U.uAccent], [HERO.boots, U.uBoots], [HERO.skin, U.uSkin], [HERO.hair, U.uHair]]) this.mats.set(c, [{ color: u.value }]);
    const body = this._body = (name, parent, at = [0, 0, 0], skin = null, left = false) => {
      const paint = name.replace(/B$/, '').replace(/^(crop|long|spiky)$/, 'hair'), mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0 });
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U, { uSide: { value: left ? -1 : 1 } });
        sh.vertexShader = 'varying vec3 vRest; uniform vec4 uFace;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = position;' + (paint === 'face' ? FACE_MOVE : ''));
        sh.fragmentShader = 'varying vec3 vRest; uniform vec3 uSuit, uAccent, uBoots, uSkin, uHair, uEye, uTwo, uLegs; uniform vec4 uFace; uniform vec2 uGaze; uniform float uEmblem, uCut, uMask, uMetal, uGlow, uCiv, uBodyB, uSide;\n' + EMBLEM + '\n' + sh.fragmentShader
          .replace('#include <color_fragment>', `vec3 col_ = uSuit; float rough_ = .6, cloth_ = 0., metal_ = 0., glow_ = 0., ax_ = abs(vRest.x); { ${PAINT[paint]} } float near_ = 1. - smoothstep(.6, 3., length(vViewPosition)); col_ *= 1. - cloth_ * near_ * .16 * step(.5, fract((vRest.x + vRest.y) * 180.)) * step(.5, fract((vRest.y - vRest.x) * 180.)); diffuseColor.rgb = col_;`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(rough_, .3, metal_);')
          .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal_ * .55;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += col_ * glow_ + col_ * .2 + vec3(.010, .012, .015) + (col_ * .12 + .006) * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.5);'); // cloth catches light at its edge
      };
      mat.customProgramCacheKey = () => 'hero-' + paint;
      const m = skin ? new THREE.SkinnedMesh(partGeometry(name, left), mat) : new THREE.Mesh(partGeometry(name), mat); m.position.set(...at); m.frustumCulled = false; m.castShadow = true; parent.add(m);
      if (skin) { this.root.updateMatrixWorld(true); m.bind(new THREE.Skeleton(skin), m.matrixWorld); }
      return m;
    };
    this.torsoMesh = body('torso', this.bank); this.faceMesh = body('face', this.bank, [0, HEAD.y, HEAD.z]); this.hairMesh = body('hair', this.bank, [0, HEAD.y, HEAD.z]); for (const m of [this.faceMesh, this.hairMesh]) m.scale.setScalar(HEAD.k);
    const limb = (name, sx, x, y, z, bend) => { // shoulder or hip pivot → elbow or knee pivot; the skin runs over both
      const piv = new THREE.Group(); piv.position.set(sx * x, y, z); this.bank.add(piv);
      const low = new THREE.Group(); low.position.set(0, bend, 0); piv.add(low);
      body(name, piv, [0, 0, 0], [piv, low], sx < 0);
      piv.userData[name === 'arm' ? 'elbow' : 'knee'] = low; return piv;
    };
    this.armL = limb('arm', -1, 0.312, 0.53, 0.01, -0.32); this.armR = limb('arm', 1, 0.312, 0.53, 0.01, -0.32);
    this.legL = limb('leg', -1, 0.1, -0.08, 0, -0.42); this.legR = limb('leg', 1, 0.1, -0.08, 0, -0.42);
    scene.add(this.root);
    this._fly = 0; this._phase = 0; this._swim=0;this._kick=0;this._swimPitch=0;
    this._initCape(scene);
  }

  // ---- cape: cloth. ROWS x COLS particles (about 0.6 kg in all), top row pinned behind the shoulders, flaring toward the hem.
  // Structural, shear and bending links; aerodynamic drag on each patch from the hero's motion plus the real wind
  // (force grows with airspeed squared along the cloth normal, which is what makes it billow and flap); collides with the body.
  // Real cloth hardly stretches: after each solve no link may exceed 110% of its length (enforced from the shoulders down).
  _initCape(scene) {
    const ROWS = 14, COLS = 11, N = ROWS * COLS;
    this.cape = { ROWS, COLS, seg: 0.1, top: 0.66, hem: 1.5, p: new Float32Array(N * 3), q: new Float32Array(N * 3), n: new Float32Array(N * 3), ready: false, acc: 0, links: [] };
    const C = this.cape, rowW = (r) => C.top + (C.hem - C.top) * (r / (ROWS - 1)), id = (r, c) => r * COLS + c;
    const restBetween = (r1, c1, r2, c2) => { const x1 = (c1 / (COLS - 1) - 0.5) * rowW(r1), x2 = (c2 / (COLS - 1) - 0.5) * rowW(r2); return Math.hypot(x2 - x1, (r2 - r1) * C.seg); };
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (c < COLS - 1) C.links.push([id(r, c), id(r, c + 1), restBetween(r, c, r, c + 1), 1]);
      if (r < ROWS - 1) C.links.push([id(r, c), id(r + 1, c), restBetween(r, c, r + 1, c), 1]);
      if (r < ROWS - 1 && c < COLS - 1) { C.links.push([id(r, c), id(r + 1, c + 1), restBetween(r, c, r + 1, c + 1), 0.6]); C.links.push([id(r, c + 1), id(r + 1, c), restBetween(r, c + 1, r + 1, c), 0.6]); }
      if (c < COLS - 2) C.links.push([id(r, c), id(r, c + 2), restBetween(r, c, r, c + 2), 0.05]); // soft across: the edges fall over the sides instead of lying like a board
      if (r < ROWS - 2) C.links.push([id(r, c), id(r + 2, c), restBetween(r, c, r + 2, c), 0.12]);
    }
    C.area = (((C.top + C.hem) / 2) * (ROWS - 1) * C.seg) / N; C.mass = 1.4 / N; // m2 and kg per particle: heavy wool, ~1.4 kg
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const idx = [];
    for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS - 1; c++) { const a = id(r, c), b = a + 1, d = a + COLS, e = d + 1; idx.push(a, d, b, b, d, e); }
    geo.setIndex(idx);
    const base = new THREE.Color(HERO.cape), trim = new THREE.Color(HERO.capeTrim), col = geo.attributes.color;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const t = r >= ROWS - 2 ? trim : base; const k = 1 - (r / ROWS) * 0.18; col.setXYZ(id(r, c), t.r * k, t.g * k, t.b * k); }
    // smooth cloth shading (not the body's cel bands), so folds and the curve over the back read as fabric
    const fine = this._capeFine = capeGrid(ROWS, COLS, 2, 3); for (let i = 0; i < fine.n; i++) { const t = fine.v[i] > 0.93 ? trim : base, k = 1 - fine.v[i] * 0.15; fine.geo.attributes.color.setXYZ(i, t.r * k, t.g * k, t.b * k); }
    this._capeGeo = geo; this.capeMesh = new THREE.Mesh(fine.geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }));
    this.capeMesh.frustumCulled = false; this.capeMesh.castShadow = true;
    scene.add(this.capeMesh);
  }

  /** Retire this avatar without disposing the shared sculpt cache. */
  dispose() { if (this.disposed) return; this.disposed = true; disposeMeshRoots([this.root, this.capeMesh], new Set(GEO.values())); }

  /** Forget the cape's history (teleports, frame re-anchors). */
  reset() { this.cape.ready = false;this._swim=0;this._kick=0;this._swimPitch=0; }

  /** How far behind the body's middle its back reaches (m) at height y in its own frame, outline and belt included. */
  static back(y) { const c = (y - 0.42) / 0.24, chest = Math.abs(c) < 1 ? 0.212 * Math.sqrt(1 - c * c) : 0, belt = Math.abs(y) < 0.075 ? 0.15 : 0; return Math.max(chest, belt, y > 0.06 && y < 0.36 ? 0.178 : 0, y < 0.62 && y > -0.2 ? 0.17 : y <= -0.2 ? 0.125 : 0.05) + 0.012; }

  /** body: world-space collision spheres [[x,y,z,r], ...]; wind: real wind [x,z] m/s. */
  _stepCape(dt, s, anchorL, anchorR, body, wind, F) {
    const C = this.cape, { ROWS, COLS, seg, p, q } = C, N = ROWS * COLS;
    // the cloth stays on the hero's back: nothing passes through the torso or swings round to the chest. F: the body frame, [ox oy oz, x axis, y axis, z axis (behind), scale]
    const keep = (i) => { const dx = p[i] - F[0], dy = p[i + 1] - F[1], dz = p[i + 2] - F[2], z = dx * F[9] + dy * F[10] + dz * F[11], y = dx * F[6] + dy * F[7] + dz * F[8], side = Math.abs(dx * F[3] + dy * F[4] + dz * F[5]) / F[12] - 0.33, w = Avatar.back(y / F[12]) * F[12] * (side > 0 ? Math.max(0, 1 - side / 0.3) : 1); if (z < w) { const k = w - z; p[i] += F[9] * k; p[i + 1] += F[10] * k; p[i + 2] += F[11] * k; const v = (p[i] - q[i]) * F[9] + (p[i + 1] - q[i + 1]) * F[10] + (p[i + 2] - q[i + 2]) * F[11]; if (v > 0) { q[i] += F[9] * v; q[i + 1] += F[10] * v; q[i + 2] += F[11] * v; } } };
    if (!C.ready) { // hang straight down from the shoulders, behind the body
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const t = c / (COLS - 1), i = (r * COLS + c) * 3;
        p[i] = anchorL[0] + (anchorR[0] - anchorL[0]) * t; p[i + 1] = anchorL[1] - r * seg; p[i + 2] = anchorL[2] + (anchorR[2] - anchorL[2]) * t; for (let a = 0; a < 3; a++) p[i + a] += F[9 + a] * 0.05 * Math.min(1, r / 2);
        q[i] = p[i]; q[i + 1] = p[i + 1]; q[i + 2] = p[i + 2];
      }
      C.ready = true; C.acc = 0; C.prev = null;
    }
    const H=1/90, wet=this._swim??0, RHO=1.2+wet*3.5, CD=1.2,m=C.mass,A=C.area;
    // carry the cloth with the body (simulate in the hero's moving frame): shift every particle by the anchors' motion
    const mx = (anchorL[0] + anchorR[0]) / 2, my = (anchorL[1] + anchorR[1]) / 2, mz = (anchorL[2] + anchorR[2]) / 2;
    if (C.prev) { const dx = mx - C.prev[0], dy = my - C.prev[1], dz = mz - C.prev[2]; if (Math.hypot(dx, dy, dz) < 500) for (let i = 0; i < N * 3; i += 3) { p[i] += dx; p[i + 1] += dy; p[i + 2] += dz; q[i] += dx; q[i + 1] += dy; q[i + 2] += dz; } }
    C.prev = [mx, my, mz];
    C.acc = Math.min(C.acc + dt, 4 * H);
    // air the cloth feels: the real wind minus the hero's own motion, capped (past ~90 m/s it is just a streaming flag either way)
    const pin = (c) => { const t = c / (COLS - 1), i = c * 3; p[i] = q[i] = anchorL[0] + (anchorR[0] - anchorL[0]) * t; p[i + 1] = q[i + 1] = anchorL[1] + (anchorR[1] - anchorL[1]) * t; p[i + 2] = q[i + 2] = anchorL[2] + (anchorR[2] - anchorL[2]) * t; };
    const nrm = this._capeGeo.attributes.normal?.array;
    while (C.acc >= H) {
      C.acc -= H;
      const t = performance.now() * 0.001;
      for (let k = COLS; k < N; k++) {
        const i = k * 3, r = (k / COLS) | 0;
        // particle velocity (m/s) and air relative to it
        const vx = (p[i] - q[i]) / H, vy = (p[i + 1] - q[i + 1]) / H, vz = (p[i + 2] - q[i + 2]) / H;
        let rx = (wind?.[0] || 0)*(1-wet*.86) - s.vx - vx, ry = -s.vy - vy, rz = (wind?.[1] || 0)*(1-wet*.86) - s.vz - vz; // the real wind, minus the hero's speed, minus this patch's own motion
        const limit=90-70*wet,rl0 = Math.hypot(rx, ry, rz); if (rl0 > limit) { const c = limit / rl0; rx *= c; ry *= c; rz *= c; } // past ~90 m/s it just streams
        // pressure on the cloth: along its normal, 1/2 rho Cd A (v.n)|v.n|; a little skin friction along it
        let fx = 0, fy = 0, fz = 0;
        if (nrm) { const nx = nrm[i], ny = nrm[i + 1], nz = nrm[i + 2], vn = rx * nx + ry * ny + rz * nz, f = 0.5 * RHO * CD * A * vn * Math.abs(vn); fx = nx * f; fy = ny * f; fz = nz * f; }
        const rl = Math.hypot(rx, ry, rz), skin = 0.5 * RHO * 0.05 * A * rl; fx += rx * skin; fy += ry * skin; fz += rz * skin;
        // vortex shedding: the flapping a real cape does, faster and stronger with speed, larger toward the hem
        const fl = Math.min(1, rl / 25) * (r / ROWS)*(1-.73*wet), w = 6 + Math.min(rl, 60) * (0.35-.24*wet), fx2 = Math.sin(t * w + r * 0.7 + (k % COLS) * 0.45) * fl * 0.9;
        const ox = vx * H * (.992-.087*wet), oy = vy * H * (.992-.087*wet), oz = vz * H * (.992-.087*wet);
        q[i] = p[i]; q[i + 1] = p[i + 1]; q[i + 2] = p[i + 2];
        p[i] += ox + (fx / m) * H * H; p[i + 1] += oy + (fy / m - 9.81 + wet*8.8) * H * H + fx2 * H * H * 9.81 * 0.5; p[i + 2] += oz + (fz / m) * H * H;
      }
      const L = C.flat ??= Float64Array.from(C.links.flatMap(([a, b, len, stiff]) => { const wa = a < COLS ? 0 : 1, wb = b < COLS ? 0 : 1, sw = wa + wb || 1; return [a * 3, b * 3, len, stiff * wa / sw, stiff * wb / sw]; }));
      for (let it = 0; it < 4; it++) {
        for (let c = 0; c < COLS; c++) pin(c);
        for (let l = 0; l < L.length; l += 5) { // [corner a, corner b, rest length, share taken by a, share taken by b]
          const ia = L[l], ib = L[l + 1], dx = p[ib] - p[ia], dy = p[ib + 1] - p[ia + 1], dz = p[ib + 2] - p[ia + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, k = (d - L[l + 2]) / d, wa = k * L[l + 3], wb = k * L[l + 4];
          p[ia] += dx * wa; p[ia + 1] += dy * wa; p[ia + 2] += dz * wa; p[ib] -= dx * wb; p[ib + 1] -= dy * wb; p[ib + 2] -= dz * wb;
        }
        for (let k = COLS; k < N; k++) { // the body: the cape slides over back, hips and legs instead of through them
          const i = k * 3;
          for (let o = 0; o < body.length; o++) { const S = body[o], bx = S[0], by = S[1], bz = S[2], br = S[3], dx = p[i] - bx, dy = p[i + 1] - by, dz = p[i + 2] - bz, dd = dx * dx + dy * dy + dz * dz; if (dd < br * br && dd > 1e-12) { const d = Math.sqrt(dd); const f = br / d; p[i] = bx + dx * f; p[i + 1] = by + dy * f; p[i + 2] = bz + dz * f; } }
          keep(i);
        }
      }
      for (let c = 0; c < COLS; c++) pin(c);
      for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) { // strain limit, top down: move the lower particle (and its history, so no energy is added)
        const a = ((r - 1) * COLS + c) * 3, b = (r * COLS + c) * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.hypot(dx, dy, dz), mx2 = seg * 1.1;
        if (d > mx2) { const f = mx2 / d, nx = p[a] + dx * f, ny = p[a + 1] + dy * f, nz = p[a + 2] + dz * f; q[b] += nx - p[b]; q[b + 1] += ny - p[b + 1]; q[b + 2] += nz - p[b + 2]; p[b] = nx; p[b + 1] = ny; p[b + 2] = nz; }
        keep(b);
      }
    }
    const pos = this._capeGeo.attributes.position.array, bs = this.buildings; let walls = false; bs?.queryRadius(mx, mz, 4, () => { walls = true; }); // nothing to bump into: skip every wall test
    for (let k = 0; k < N; k++) {
      const i=k*3,gy=(s.wetColumn&&wet>.12?s.wetColumn.bed:this.groundAt(p[i],p[i+2]))+.03;
      if (walls && k >= COLS && bs.containsAt(p[i], p[i + 1], p[i + 2]) >= 0) { p[i] = q[i]; p[i + 1] = q[i + 1]; p[i + 2] = q[i + 2]; } // walls and roofs push the cloth back out
      if (p[i + 1] < gy) { p[i + 1] = gy; q[i] += (p[i] - q[i]) * 0.5; q[i + 1] = gy; q[i + 2] += (p[i + 2] - q[i + 2]) * 0.5; } // drags on the ground with friction
      pos[i] = p[i]; pos[i + 1] = p[i + 1]; pos[i + 2] = p[i + 2];
    }
    this._capeGeo.computeVertexNormals(); this._capeFine.fit(pos, this._capeGeo.attributes.normal.array); // the cloth is worked out on a coarse net and drawn as a smooth, gathered sheet
  }

  /** s: flight state {x,y,z,vx,vy,vz,yaw,pitch,roll,mode,grounded,hSpeed}. */
  /** Civilian clothes: jacket and jeans instead of the suit, no emblem, no cape. */
  setCivilian(on) {
    if (this.civilian === on) return; this.civilian = on;
    const L = this.look || {}, U = this.paint, set = (u, now, to) => u.value.setHex(on ? to : now);
    set(U.uSuit, L.suit ?? HERO.suit, 0x3b4656); set(U.uBoots, L.boots ?? HERO.boots, 0x6b4a33); set(U.uAccent, L.accent ?? HERO.accent, 0xe8e2d6); set(U.uLegs, L.suit ?? HERO.suit, 0x2b3a55);
    U.uCiv.value = on ? 1 : 0; U.uEmblem.value = on ? -1 : L.emblem ?? 0; U.uMask.value = on ? 0 : L.mask ?? 0; U.uMetal.value = on ? 0 : L.metal ?? 0;
    this.hairMesh.visible = on || !(L.mask >= 1 && L.mask <= 4); if (this.gear) this.gear.visible = !on; for (const m of this._armGear || []) m.visible = !on;
    if (this.capeMesh) this.capeMesh.visible = !on && L.cape !== false;
  }

  /** The created character's colours, size and cape (hero/archetypes.js). Materials are found by the default colour they were built with. */
  setLook(ch, a) {
    const c = ch.colors, dark = (v) => { const k = new THREE.Color(v).multiplyScalar(0.45); return k.getHex(); };
    const [emblem, cut, mask, cutHair, eye] = KIT_LOOK[a?.style] || KIT_LOOK.flier, U = this.paint, B = ch.body === 'b';
    this.look = { suit: c.suit, accent: c.accent, boots: dark(c.suit), cape: ch.cape, emblem, mask, metal: a?.style === 'armored' ? 1 : 0 };
    U.uSkin.value.setHex(ch.skin ?? HERO.skin); U.uHair.value.setHex(ch.hair ?? HERO.hair); U.uEye.value.setHex(eye); U.uCut.value = cut; U.uGlow.value = ['armored', 'storm', 'flame', 'gravity', 'shade'].includes(a?.style) ? 0.9 : 0; U.uBodyB.value = B ? 1 : 0;
    const two = new THREE.Color(c.suit), lum = two.r * 0.3 + two.g * 0.59 + two.b * 0.11; if (lum < 0.09) two.multiplyScalar(1.9).lerp(new THREE.Color(c.accent), 0.09); else two.multiplyScalar(0.42); U.uTwo.value.copy(two);
    const wear = (m, name) => { const g = partGeometry(name); if (m.geometry !== g) m.geometry = g; }; wear(this.torsoMesh, B ? 'torsoB' : 'torso'); wear(this.faceMesh, B ? 'faceB' : 'face'); wear(this.hairMesh, HAIR_STYLES.includes(ch.hairCut) ? ch.hairCut : B && cutHair === 'hair' ? 'long' : cutHair);
    const lean = B ? 0.84 : 1; for (const [piv, x] of [[this.armL, -0.312], [this.armR, 0.312], [this.legL, -0.1], [this.legR, 0.1]]) { piv.scale.set(lean, 1, lean); piv.position.x = x * (B && Math.abs(x) > 0.2 ? 0.86 : 1); }
    const w = { slim: 0.88, athletic: 1, heavy: 1.16 }[ch.build] || 1; this.bank.scale.set(w, 1, w * (ch.build === 'heavy' ? 1.08 : 1)); // body build
    if (this.capeMesh) { // the cape's vertex colours are the default cream; tint by the ratio so shading and trim survive
      this.capeMesh.visible = ch.cape && !this.civilian;
      const base = new THREE.Color(HERO.cape), want = new THREE.Color(c.cape);
      this.capeMesh.material.color.setRGB(want.r / Math.max(0.05, base.r), want.g / Math.max(0.05, base.g), want.b / Math.max(0.05, base.b));
    }
    this.kitScale = (a?.scale || 1) * (ch.height || 1);
    this._lookColors = c; this._gear(a?.style, c); const civ = !!this.civilian; this.civilian = null; this.setCivilian(civ);
  }

  /** Costume pieces that make a hero type read at a glance: armour plates, ice crystals, storm spikes, orbiting gravity stones. */
  _gear(style, c) {
    disposeMeshRoots([this.gear, ...(this._armGear || [])]); this.gear = null; this.orbs = null; this.aura = null; this.wings = null; this.tail = null; this.smoke = false;
    this._armGear = []; const onArm = (arm, m) => { arm.userData.elbow.add(m); this._armGear.push(m); return m; };
    if (!['armored', 'skater', 'storm', 'gravity', 'ki', 'beast', 'phantom', 'vigilante', 'sylvan', 'shade', 'sonic', 'shrinker'].includes(style)) return;
    const G = this.gear = new THREE.Group(); this.bank.add(G);
    const toon = (col) => new THREE.MeshStandardMaterial({ color: col, roughness: style === 'armored' ? 0.32 : 0.55, metalness: style === 'armored' ? 0.55 : 0 }), glow = (col) => new THREE.MeshBasicMaterial({ color: col });
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; G.add(m); return m; };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    if (style === 'armored') { // a full suit: helmet with a lit visor slit, chest plate, big shoulder plates, gauntlets
      const plate = toon(c.suit), trim = toon(c.trim ?? 0x2a2f36);
      add(new THREE.SphereGeometry(1, 24, 16), plate, 0, 0.415, -0.07).scale.set(0.215, 0.15, 0.115); // breastplate, over the suit's own muscles
      for (const sx of [-1, 1]) { const m = add(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), trim, sx * 0.315, 0.525, 0.01); m.scale.set(0.115, 0.13, 0.12); m.rotation.z = sx * -0.35; }
      for (const sx of [-1, 1]) add(new THREE.CapsuleGeometry(0.012, 0.09, 4, 8), glow(c.accent), sx * 0.12, 0.42, -0.165);
      for (const [arm, sx] of [[this.armL, -1], [this.armR, 1]]) { const m = onArm(arm, new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.09, 4, 14), trim)); m.position.set(sx * 0.008, -0.08, 0); m.scale.z = 0.95; }
    } else if (style === 'skater') { // a crown of ice crystals and frost at the shoulders
      const ice = new THREE.MeshStandardMaterial({ color: 0xd6f4ff, roughness: 0.15, emissive: 0x3a7fa8, emissiveIntensity: 0.4 });
      for (let k = -2; k <= 2; k++) add(new THREE.ConeGeometry(0.025, 0.12 + (2 - Math.abs(k)) * 0.04, 5), ice, k * 0.05, 0.98 + (2 - Math.abs(k)) * 0.015, -0.07 + Math.abs(k) * 0.02, 0).rotation.z = -k * 0.25;
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) add(new THREE.ConeGeometry(0.03, 0.14, 5), ice, sx * (0.3 + k * 0.04), 0.62 + k * 0.03, 0.02, 0).rotation.z = sx * (-0.6 - k * 0.3);
    } else if (style === 'storm') { // a bolt on each forearm
      for (const [arm, sx] of [[this.armL, -1], [this.armR, 1]]) { const m = new THREE.Mesh(box(0.025, 0.16, 0.03), glow(c.accent)); m.position.set(sx * 0.07, -0.12, 0); m.rotation.z = 0.5; onArm(arm, m); }
    } else if (style === 'ki') { // a fighter's sash and wristbands, and an aura that flickers around the body
      const band = toon(c.trim ?? 0x1e2a5a), sash = add(new THREE.TorusGeometry(0.148, 0.03, 10, 28), band, 0, 0.1, 0); sash.rotation.x = Math.PI / 2; sash.scale.set(1, 0.74, 1.3);
      for (const arm of [this.armL, this.armR]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.043, 0.07, 14), band); m.position.y = -0.14; onArm(arm, m); }
      this.aura = new THREE.Mesh(new THREE.SphereGeometry(0.7, 18, 14), new THREE.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false })); this.aura.scale.set(0.8, 1.3, 0.8); this.aura.position.y = 0.4; G.add(this.aura);
    } else if (style === 'beast') { // ears and a tail; the hawk gets wings, the bear a heavy hide
      const fur = toon(c.suit), form = this.form || 'cheetah';
      for (const sx of [-1, 1]) add(new THREE.ConeGeometry(0.045, 0.1, 6), fur, sx * 0.08, 0.97, 0, 0).rotation.z = -sx * 0.3;
      const tail = add(new THREE.CylinderGeometry(0.03, 0.012, form === 'bear' ? 0.15 : 0.55, 8), fur, 0, 0.05, 0.2); tail.rotation.x = form === 'hawk' ? 0.4 : 1.1; this.tail = tail;
      if (form === 'hawk') for (const sx of [-1, 1]) { const w = add(new THREE.BoxGeometry(0.7, 0.02, 0.3), toon(c.accent), sx * 0.45, 0.55, 0.06); w.rotation.z = sx * 0.15; (this.wings ||= []).push(w); }
      if (form === 'bear') add(new THREE.SphereGeometry(0.33, 14, 10), fur, 0, 0.45, 0.02).scale.set(1, 1.1, 0.8);
    } else if (style === 'phantom') { // a hood and a trailing hem that fades into nothing
      const hood = add(partGeometry('long'), toon(c.suit), 0, HEAD.y, HEAD.z); hood.scale.set(1.36, 1.24, 1.3); hood.position.z += 0.012;
      const hem = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 16, 1, true), new THREE.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })); hem.position.y = -0.15; hem.rotation.x = Math.PI; G.add(hem);
    } else if (style === 'vigilante') { // a deep hood, a utility belt, gauntlet fins
      const dark = toon(c.suit), gold = toon(c.accent);
      const hood = add(partGeometry('long'), dark, 0, HEAD.y, HEAD.z + 0.012); hood.scale.set(1.36, 1.24, 1.3);
      for (let k = 0; k < 5; k++) { const an = -1.2 + k * 0.6; add(box(0.045, 0.055, 0.03), gold, Math.sin(an) * 0.19, 0.0, -Math.cos(an) * 0.135).rotation.y = -an; }
    } else if (style === 'sylvan') { // a crown of leaves, leaves at the shoulders
      const leaf = toon(c.accent);
      for (let k = 0; k < 8; k++) { const an = (k / 8) * Math.PI * 2; const m = add(new THREE.ConeGeometry(0.03, 0.1, 4), leaf, Math.cos(an) * 0.13, 0.94, Math.sin(an) * 0.13, 0); m.rotation.set(Math.sin(an) * 0.5, 0, -Math.cos(an) * 0.5); }
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) add(new THREE.SphereGeometry(0.06, 6, 4), leaf, sx * (0.28 + k * 0.03), 0.62 - k * 0.02, (k - 1) * 0.06, 0).scale.set(1.4, 0.4, 1);
    } else if (style === 'shade') { // a mask of black smoke with two violet eyes
      this.smoke = true;
    } else if (style === 'sonic') { // headphones and a ring speaker on the chest
      const dark = toon(c.trim ?? 0xe8f0ef); for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 14), dark, sx * 0.14, 0.86, 0, 0).rotation.z = Math.PI / 2;
      add(new THREE.TorusGeometry(0.15, 0.015, 6, 20, Math.PI), dark, 0, 0.9, 0, 0);
    } else if (style === 'gravity') { // three dark stones circling the body: the gravity it carries
      this.orbs = []; const stone = new THREE.MeshStandardMaterial({ color: 0x1a1024, roughness: 0.5, emissive: c.accent, emissiveIntensity: 0.35 });
      for (let k = 0; k < 3; k++) { const m = add(new THREE.IcosahedronGeometry(0.07, 0), stone, 0, 0.4, 0); this.orbs.push(m); }
    }
  }

  /** Move the mouth for some seconds, with a mood: smile, sad, stern. */
  speak(secs, mood = null) { this.face.talk = secs; if (mood) this.feel(mood, secs + 1.6); }
  feel(mood, secs = 2) { this.face.mood = mood; this.face.moodT = secs; }
  /** Blinks, glances, talking and feelings; squints into the wind at speed. */
  _face(dt, s) {
    const F = this.face, U = this.paint, k = 1 - Math.exp(-dt * 11), sp = Math.hypot(s.vx || 0, s.vy || 0, s.vz || 0); F.t += dt; F.talk = Math.max(0, F.talk - dt); if ((F.moodT -= dt) <= 0) F.mood = null;
    if ((F.next -= dt) <= 0) { F.shut = 0.15; F.next = Math.random() < 0.15 ? 0.25 : 1.8 + Math.random() * 3.8; } F.shut = Math.max(0, (F.shut || 0) - dt);
    const wind = Math.min(0.42, Math.max(0, (sp - 60) / 500)), wince = F.mood === 'wince', want = Math.max(F.shut > 0 ? 1 : 0, wince ? 0.9 : wind, F.mood === 'smile' ? 0.14 : 0, F.mood === 'stern' ? 0.18 : 0); F.blink += (want - F.blink) * (1 - Math.exp(-dt * 38));
    const syl = F.talk > 0 ? Math.max(0, Math.sin(F.t * 17.3) * 0.55 + Math.sin(F.t * 10.7 + 1) * 0.35 + 0.28) : 0; F.jaw += ((wince ? 0.35 : Math.min(1, syl)) - F.jaw) * (1 - Math.exp(-dt * 26));
    F.smile += (({ smile: 1, sad: -0.9, stern: -0.35, wince: -0.7 }[F.mood] ?? 0.08) - F.smile) * k; F.brow += (({ smile: 0.35, sad: 0.6, stern: -1, wince: -1 }[F.mood] ?? (wind > 0.1 ? -0.6 : 0)) - F.brow) * k;
    if ((F.look -= dt) <= 0) { F.look = 0.7 + Math.random() * 2.4; const away = Math.random() < 0.45; F.gx = away ? (Math.random() - 0.5) * 0.0062 : 0; F.gy = away ? (Math.random() - 0.5) * 0.0026 : 0; }
    U.uGaze.value.x += ((F.gx || 0) - U.uGaze.value.x) * (1 - Math.exp(-dt * 30)); U.uGaze.value.y += ((F.gy || 0) - U.uGaze.value.y) * (1 - Math.exp(-dt * 30)); U.uFace.value.set(F.blink, F.jaw, F.smile, F.brow);
  }

  update(dt, s) {
    this._face(dt, s);
    if (this.aura) { const k = 0.14 + Math.sin(performance.now() / 70) * 0.04 + (s?.mode === 'fly' ? 0.08 : 0); this.aura.material.opacity = k; this.aura.scale.set(0.8 + Math.random() * 0.04, 1.3 + Math.random() * 0.06, 0.8); }
    if (this.wings) { const f = Math.sin(performance.now() / 120) * 0.5; this.wings[0].rotation.z = 0.15 + f; this.wings[1].rotation.z = -0.15 - f; }
    if (this._ghostWas !== !!this.ghost) { this._ghostWas = !!this.ghost; this.root.traverse((o) => { if (o.material && o.material.blending !== THREE.AdditiveBlending) { o.material.transparent = this.ghost || o.material.userData?.wasT; o.material.opacity = this.ghost ? 0.35 : 1; o.material.needsUpdate = true; } }); } // phased: half there
    if (this.orbs) { const t = (this._orbT = (this._orbT || 0) + dt); this.orbs.forEach((m, k) => { const an = t * 1.6 + k * 2.094; m.position.set(Math.cos(an) * 0.55, 0.35 + Math.sin(t * 2 + k) * 0.25, Math.sin(an) * 0.55); m.rotation.set(t * 2, t * 3, 0); }); }
    const flying = s.mode === 'fly' && !(s.grounded && s.hSpeed < 3);
    this._fly += ((flying ? 1 : 0) - this._fly) * (1 - Math.exp(-9 * dt));
    this._moving = s.hSpeed || 0; this._phase += dt * (s.hSpeed > 0.5 && !flying ? 1.2 + s.hSpeed * 0.28 : 0.5);
    const f = this._fly;
    this.bank.rotation.set(0, 0, 0); this.bank.position.set(0, 0, 0); for (const l of [this.armL, this.armR, this.legL, this.legR]) l.rotation.set(0, 0, 0);
    this.root.position.set(s.x, s.y, s.z);
    if (this.kitScale && this.root.scale.x !== this.kitScale) this.root.scale.setScalar(this.kitScale);
    this.root.rotation.y = -s.yaw;
    // hovering (barely moving) the hero stands upright in the air; flying, they lie along the flight direction
    // Keep an upright silhouette on a vertical ascent or while hovering.
    // Only forward movement (or a dive) should pitch the body into flight.
    const sp3 = Math.hypot(s.hSpeed || 0, Math.min(0,s.vy || 0)*.65), want0 = 1 - Math.max(0, Math.min(1, (sp3 - 3) / 11));
    const want = this.style === 'mystic' || this.style === 'psychic' ? 1 : want0; // levitators stay upright whatever their speed
    this._hover = (this._hover ?? 0) + (want - (this._hover ?? 0)) * (1 - Math.exp(-4 * dt));
    this.root.rotation.x = -(Math.PI / 2 - s.pitch) * f * (1 - this._hover * 0.98);
    this.bank.rotation.y = -s.roll * f * 0.9;
    // pose. Flying fast: both arms out ahead. Flying slowly: one fist forward, the other arm along the body. Walking: counter-swing with bent elbows and knees.
    const swing = Math.sin(this._phase * 3.2) * Math.min(1, s.hSpeed / 8) * (1 - f);
    const both = Math.min(1, Math.max(0, (Math.hypot(s.vx, s.vy, s.vz) - 40) / 60)); // 0 at 40 m/s, 1 at 100 m/s
    const fa = f * (1 - this._hover * 0.96); // hovering: arms rest by the sides instead of reaching ahead
    const rx = Math.PI * 0.97 * fa, lx = Math.PI * 0.97 * fa * both + 0.25 * fa * (1 - both);
    this.armR.rotation.x = rx - swing * 0.9; this.armL.rotation.x = lx + swing * 0.9;
    this.armL.rotation.z = 0.08 * (1 - f) + 0.08 * f; this.armR.rotation.z = -0.08 * (1 - f) - 0.08 * f;
    this.armL.userData.elbow.rotation.x = 0.35 * (1 - f) + Math.max(0, swing) * 0.5 + 0.3 * fa * (1 - both);
    this.armR.userData.elbow.rotation.x = 0.35 * (1 - f) + Math.max(0, -swing) * 0.5;
    this.legL.rotation.x = -swing * 0.8 + 0.18 * fa; this.legR.rotation.x = swing * 0.8 + 0.06 * fa;
    this.legL.userData.knee.rotation.x = -(Math.max(0, swing) * 0.9 + 0.25 * fa); this.legR.userData.knee.rotation.x = -(Math.max(0, -swing) * 0.9 + 0.1 * fa);
    const swimTarget=s.wetColumn?Math.min(1,(s.depth+.04)*2.5):0;
    this._swim+=(swimTarget-this._swim)*(1-Math.exp(-dt*(swimTarget>this._swim?9:5.5)));
    const w=this._swim;
    if(w>.003){
      const speed=Math.hypot(s.vx,s.vy,s.vz), thrust=Math.min(1,speed/17);
      this._kick+=dt*(3.2+5.9*thrust);
      const cross=Math.sin(this._kick), lean=Math.max(-1.2,Math.min(1.2,Math.atan2(s.vy,s.hSpeed+1.9)));
      this._swimPitch+=(lean-this._swimPitch)*(1-Math.exp(-dt*6.6));
      // Long glide ahead, slight torso roll, alternating soft knees and a slower scull when hovering.
      const pitch=-1.28+this._swimPitch*.91+.064*Math.sin(this._kick*2);
      this.root.rotation.x+=(pitch-this.root.rotation.x)*w;
      this.bank.rotation.z=w*.083*cross*thrust;
      const left=1.2+1.55*thrust+.17*Math.sin(this._kick*.54);
      const right=1.2+1.55*thrust+.17*Math.sin(this._kick*.54+.94);
      this.armL.rotation.x+=(left-this.armL.rotation.x)*w;
      this.armR.rotation.x+=(right-this.armR.rotation.x)*w;
      this.armL.rotation.z+=(.26-.17*thrust-this.armL.rotation.z)*w;
      this.armR.rotation.z+=(-.26+.17*thrust-this.armR.rotation.z)*w;
      this.armL.userData.elbow.rotation.x+=(.40-.18*thrust-this.armL.userData.elbow.rotation.x)*w;
      this.armR.userData.elbow.rotation.x+=(.40-.18*thrust-this.armR.userData.elbow.rotation.x)*w;
      const amp=.11+.22*thrust;
      this.legL.rotation.x+=(.04+amp*cross-this.legL.rotation.x)*w;
      this.legR.rotation.x+=(.04-amp*cross-this.legR.rotation.x)*w;
      this.legL.userData.knee.rotation.x+=(-.16-Math.max(0,-cross)*amp-this.legL.userData.knee.rotation.x)*w;
      this.legR.userData.knee.rotation.x+=(-.16-Math.max(0,cross)*amp-this.legR.userData.knee.rotation.x)*w;
    }else this.bank.rotation.z=0;
    if (w < 0.5) this._stylePose(dt, s, f);
    this._clip(dt, s, w);
    this.root.updateMatrixWorld(true);
    const a = new THREE.Vector3(-0.27, 0.565, 0.2), b = new THREE.Vector3(0.27, 0.565, 0.2); // cape pins just behind the shoulders
    this.bank.localToWorld(a); this.bank.localToWorld(b);
    // collision spheres in the body frame: upper back, lower back, hips, thighs, shins (local y up the body, +z behind)
    const body = (this._bodyS ||= [[0, 0.42, 0, 0.2], [0, 0.18, 0, 0.19], [0, -0.05, 0, 0.19], [-0.11, -0.3, 0, 0.12], [0.11, -0.3, 0, 0.12], [-0.11, -0.58, 0, 0.11], [0.11, -0.58, 0, 0.11], [-0.11, -0.82, 0, 0.1], [0.11, -0.82, 0, 0.1]]).map(([x, y, z, r]) => { const v = new THREE.Vector3(x, y, z); this.bank.localToWorld(v); return [v.x, v.y, v.z, r]; });
    const M = this.bank.matrixWorld.elements, K = Math.hypot(M[0], M[1], M[2]) || 1, F = [M[12], M[13], M[14], ...[0, 1, 2, 4, 5, 6, 8, 9, 10].map((i) => M[i] / K), K];
    this._stepCape(dt, s, [a.x, a.y, a.z], [b.x, b.y, b.z], body, s.wind, F);
  }

  /** Lay the captured movement over the pose above: standing, walking, running, hovering, climbing, landing and striking. */
  _clip(dt, s, wet) {
    const M = (this.motion ||= new Motion()), K = this.root.scale.x || 1, flying = this._fly > 0.5, want = wet > 0.5 ? null : moveFor(this.style, { v: s.hSpeed || 0, flying, grounded: s.grounded, hover: this._hover, climbing: s.climbing, swinging: s.swinging, vy: s.vy || 0, her: this.look?.build === 'her' || this.look?.her, form: this.form });
    if (s.grounded && this._air && wet < 0.5 && (s.hSpeed || 0) < 6) { if (this._air < -22) M.play('land', { rate: 1.1 }); else if (this._air < -9) M.play('landsoft', { rate: 1.5 }); } this._air = s.grounded ? 0 : Math.min(-0.01, s.vy || 0);
    if (M.shot && /^land/.test(M.shot.name) && (!s.grounded || s.hSpeed > 3)) M.stop();
    const k = (this._clipW = (this._clipW ?? 1) + ((want ? 1 : 0) - (this._clipW ?? 1)) * (1 - Math.exp(-9 * dt))), P = M.step(dt, want || M.name, (s.hSpeed || 0) / K, !want), arms = Math.max(k, M.shot ? Math.min(1, M.shot.t / 0.07, Math.max(0, (M.shot.secs + M.shot.hold - M.shot.t) / 0.16)) : 0);
    if (arms < 0.004) return; const q = (this._cq ||= new THREE.Quaternion());
    if (k > 0.004) { this.root.rotation.x *= 1 - k * (want === 'glide' || M.name === 'glide' ? 0.75 : 1); q.fromArray(P, 0); this.bank.quaternion.slerp(q, k); this.bank.position.y = P[4] * k; }
    const limb = (piv, low, o, w) => { q.fromArray(P, o); piv.quaternion.slerp(q, w); low.rotation.x += (P[o + 4] - low.rotation.x) * w; };
    limb(this.armL, this.armL.userData.elbow, 5, arms); limb(this.armR, this.armR.userData.elbow, 10, arms); limb(this.legL, this.legL.userData.knee, 15, k); limb(this.legR, this.legR.userData.knee, 20, k);
  }

  /** A short action: punch, smash, clap, cast, shoot, push, hold, spin. */
  act(name) {
    this._act = { name, t: name === 'hold' || name === 'spin' ? 0.12 : 0.3 }; this.onAct?.(name); const M = (this.motion ||= new Motion()), S = M.shot;
    const pick = name === 'punch' ? ['cross', 'jab', 'hook'][this._blow = ((this._blow ?? -1) + 1) % 3] : { smash: 'pound', cast: 'spell', shoot: 'spell', push: 'blast', hold: 'blast', clap: 'clap' }[name]; if (!pick) return;
    if (name === 'hold' && S?.name === 'blast') { S.t = Math.min(S.t, S.secs * 0.6); return; } // held for as long as the power runs
    M.play(pick, { rate: { punch: 1.25, clap: 2.6 }[name] ?? 1.15, upper: this._moving > 2 || name !== 'smash' && name !== 'punch', hold: 0.06 });
  }

  /** Flying and gliding poses that belong to one hero type; standing, running and hovering come from captured movement (_clip). */
  _stylePose(dt, s, f) {
    const st = this.style, A = this._act; if (A) { A.t -= dt; if (A.t <= 0) this._act = null; }
    const L = this.legL, R = this.legR, aL = this.armL, aR = this.armR, t = (this._clk = (this._clk || 0) + dt), ground = f < 0.5, run = Math.min(1, (s.hSpeed || 0) / 12);
    if (st === 'flame' && !ground && (s.hSpeed || 0) > 20) { // a fireball in flight: tucked, arms back
      aL.rotation.x = -0.6; aR.rotation.x = -0.6; aL.rotation.z = 0.3; aR.rotation.z = -0.3; L.userData.knee.rotation.x = -0.8; R.userData.knee.rotation.x = -0.5;
    } else if (st === 'armored') { // a suit: square shoulders; in flight, palms down and back like thrusters
      if (!ground) { aL.rotation.x = -0.35; aR.rotation.x = -0.35; aL.rotation.z = 0.35; aR.rotation.z = -0.35; aL.userData.elbow.rotation.x = aR.userData.elbow.rotation.x = 0.05; L.rotation.x = 0.08; R.rotation.x = 0.02; L.userData.knee.rotation.x = -0.1; R.userData.knee.rotation.x = -0.15; }
    } else if (st === 'skater' && ground && run > 0.3) { // long skating strides: deep side-to-side push, arms swinging across
      const ph = this._phase * 1.4; this.root.rotation.x = -0.4 * run; this.bank.rotation.z = Math.sin(ph) * 0.18 * run;
      L.rotation.z = -Math.max(0, Math.sin(ph)) * 0.6; R.rotation.z = Math.max(0, -Math.sin(ph)) * 0.6; L.userData.knee.rotation.x = R.userData.knee.rotation.x = -0.7;
      aL.rotation.x = Math.sin(ph) * 0.9; aR.rotation.x = -Math.sin(ph) * 0.9; aL.rotation.z = 0.3; aR.rotation.z = -0.3;
    } else if (st === 'storm' && !ground) { // arms up, reaching for the clouds
      aL.rotation.x = aR.rotation.x = 2.8; aL.rotation.z = 0.3; aR.rotation.z = -0.3;
    } else if (st === 'ki' && !ground) { // fist first, legs together
      aR.rotation.x = 2.9; aL.rotation.x = 0.4; aL.rotation.z = 0.25; L.rotation.x = R.rotation.x = 0.15; L.userData.knee.rotation.x = -0.25; R.userData.knee.rotation.x = -0.05;
    } else if (st === 'beast' && this.form === 'hawk' && !ground) { aL.rotation.z = 1.4; aR.rotation.z = -1.4; this.root.rotation.x = -1.1; L.rotation.x = R.rotation.x = 0.3; // arms spread like wings
    } else if (st === 'vigilante' && !ground) { aL.rotation.z = 1.35; aR.rotation.z = -1.35; aL.rotation.x = aR.rotation.x = 0.25; this.root.rotation.x = -0.6; L.rotation.x = R.rotation.x = 0.2; // arms out, holding the cape wide
    } else if (st === 'sonic' && !ground) { aL.rotation.z = 1.0; aR.rotation.z = -1.0; L.userData.knee.rotation.x = R.userData.knee.rotation.x = -1.2; // tucked in the air after a boom
    }
    if (A?.name === 'spin') { aL.rotation.z = 1.3; aR.rotation.z = -1.3; }
  }

  setVisible(v) { this.root.visible = v; this.capeMesh.visible = v && !this.civilian && this.look?.cape !== false; }
}
