import { slice } from '../core/allowance.js';
import { nearerGLSL } from '../core/depth.js';
import { groundDetail } from './ground-detail.js';
import {CityMeshClient} from './city-mesh-client.js';
import { cutGround } from './ground-cut.js';
import { NEAR_DECL, nearUniforms } from './near-photo.js';
import { MIRROR_GLSL, mirrorUniforms } from './mirror.js';
import { SCAN_GLSL, scanUniforms } from './scans.js';
import { photoDistrictsForTile } from '../data/district-materials.js';
import {regionAt} from '../data/world-regions.js';
import { WATER, nearestFlow } from '../data/water-types.js';
import { animateWater } from './water.js';
// Streaming real-city renderer: one cell per loaded map tile (z14, about 1.5-2.4 km across), with buildings, roads, water and parks.
// Tiles arrive from WorldStream (network or the baked New York pack); cells build incrementally under a per-frame time budget so flying never hitches.
import * as THREE from 'three';
import { applyCurvature, NEAR_SURFACE_STEP } from './terrain.js';
import { planarGround } from './surface-mesh.js';
import { buildBuildings, ribbonSteps, orderedRoadSegments, flatPolySteps, roadYFor, halfWidth } from './citygeo.js';
import earcut from 'earcut';
import { KnownBridges, knownFor, layDecks } from './bridge-deck.js';
import { spanClear, tileWorks } from './bridge-works.js';

const STOREY = 3.4, MAX_INTERIORS = 4;
const hashI = (n) => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };

/** A rubble mound on a fallen building's footprint: sloped skirt to the ground, a broken crest, height from the building's size. */
export function rubbleGeometry(I, i) {
  const o = I.vo[i], n = I.vn[i], b = 4 * i, cx = (I.bb[b] + I.bb[b + 2]) / 2, cz = (I.bb[b + 1] + I.bb[b + 3]) / 2;
  const h = I.top[i] - I.base[i], low = Math.min(I.base[i], I.bot[i] + 2), hm = Math.max(1.5, Math.min(18, h * 0.11 + 1));
  const step = Math.max(1, Math.floor(n / 48)), ring = [];
  for (let k = 0; k < n; k += step) ring.push([I.xz[2 * (o + k)] - cx, I.xz[2 * (o + k) + 1] - cz]);
  const pos = [], col = [];
  const P = (x, y, z, s) => { pos.push(x, y, z); const g = 0.42 + 0.22 * hashI(s), w = 0.05 * hashI(s + 7); col.push(g + w, g, g - w); };
  const outer = (k) => ring[k].map((v) => v * (1.12 + 0.06 * hashI(i + k)));
  const mid = (k) => ring[k].map((v) => v * (0.55 + 0.15 * hashI(i * 3 + k)));
  const midY = (k) => low + hm * (0.55 + 0.35 * hashI(i * 5 + k));
  for (let k = 0; k < ring.length; k++) {
    const k2 = (k + 1) % ring.length, a = outer(k), c = outer(k2), m1 = mid(k), m2 = mid(k2);
    P(a[0], low - 0.3, a[1], i + k); P(m1[0], midY(k), m1[1], i + k + 0.5); P(c[0], low - 0.3, c[1], i + k2);
    P(c[0], low - 0.3, c[1], i + k2); P(m1[0], midY(k), m1[1], i + k + 0.5); P(m2[0], midY(k2), m2[1], i + k2 + 0.5);
    P(m1[0], midY(k), m1[1], i + k + 0.5); P(0, low + hm, 0, i + 99); P(m2[0], midY(k2), m2[1], i + k2 + 0.5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3));
  g.computeVertexNormals();
  return { geo: g, cx, cz };
}

import { ROW_GLSL } from './row-plan.js';
import { LOW_POWER, LIGHT, PC_FAST } from '../core/device.js';
export const NEAR = LIGHT ? 900 : LOW_POWER ? 1300 : 2200, FAR = LIGHT ? 2600 : LOW_POWER ? 4000 : 7000; // lighter mode after a crash loads far less // detail-0 radius / outer load radius (meters); phones load far less

export const OLD_WORLD = { value: 0 }; // 1 in Europe: low and middling blocks keep upright windows, no ribbons of glass
export const ROOF_TONE = { value: new THREE.Vector4(0.43, 0.42, 0.4, 0) }; // rgb: the local roofing, w: how common it is on low flat-topped buildings
export const LED = { value: 0 }; // seconds, for the lights that run on tall buildings at night
// vLPos: metres from the middle of the map cell. Distances along a wall are measured in it: far from the map's origin the world position times a
// slightly noisy wall direction is off by metres, and every window would shimmer.
const WINDOWS_VERT_DECL = 'varying vec3 vWPos, vLPos; attribute vec3 aBH; flat varying vec3 vBH; attribute vec4 aWL; varying float vAlong; flat varying vec3 vWall;';
export const MAX_HOLES = 24;
export const PANES = { value: Array.from({ length: LOW_POWER ? 6 : 12 }, () => new THREE.Vector4()) }; let paneN = 0; // where a shock has broken the windows: x, y, z, reach
export function breakPanes(p, r) { for (const q of PANES.value) if (q.w > 0 && Math.hypot(q.x - p[0], q.y - p[1], q.z - p[2]) < Math.max(q.w, r) * 0.35) { q.w = Math.max(q.w, r); return; } PANES.value[paneN++ % PANES.value.length].set(p[0], p[1], p[2], r); }
const WINDOWS_FRAG_DECL = `varying vec3 vWPos, vLPos; flat varying vec3 vBH; varying float vAlong; flat varying vec3 vWall; uniform float uNight, uLed; uniform vec4 uTone; uniform float uOldWorld; uniform vec4 uXray; uniform vec4 uPanes[${PANES.value.length}]; uniform int uHoleCount; uniform vec4 uHoles[${MAX_HOLES}]; uniform sampler2D uRoof; uniform vec4 uRoofBox;
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
${ROW_GLSL}`;
// A New York front, laid out by row-plan.js: courses of brick, stone sills and lintels, sash windows set back in the wall, a cornice, a shopfront or a stoop floor.
// The same few numbers place the real sills, doors and stoops of world/ny-front.js on top of it.
const ROW_BODY = `
  float kind = mod(wcode, 8.), shopR = mod(floor(wcode / 8.), 2.), ageR = mod(floor(wcode / 16.), 8.), nF = max(1., mod(floor(wcode / 128.), 128.)), stoop = floor(wcode / 16384.);
  float sd = mod(vWall.z, 256.), matR = floor(vWall.z / 256.), u = vAlong, topH = H < 8. ? .6 : 1., low = stoop > .5 ? 1.15 : shopR > .5 ? 4.2 : .35, fh = (H - low - topH) / nF;
  float want = kind < 1.5 ? 1.95 : kind > 2.5 && kind < 3.5 ? 2.9 : 2.5, nB = max(1., floor((WL - .5) / want)), pitch = (WL - .5) / nB, loft = kind > 2.5 && kind < 3.5 ? 1. : 0.;
  float ww = loft > .5 ? pitch * .76 : min(kind < 1.5 ? 1. : 1.35, pitch * .66), y0 = loft > .5 ? .22 : .25, y1 = loft > .5 ? .9 : .85;
  cell = vec2((u - .25) / pitch, (yb - low) / fh); f = fract(cell); id = floor(cell) + vec2(sd * 3., floor(vBH.x)); shop = 0.; win = 0.;
  float px = max(fwidth(u), fwidth(yb)), fine = 1. - smoothstep(.012, .05, px), mid = 1. - smoothstep(.05, .22, px), blind = kind < 1.5 && WL > 11.5 ? step(.5, h21(id * 1.3 + 4.7)) : 1.; // a long side wall of a row house is mostly bare brick
  vec3 wallC = mix(mix(diffuseColor.rgb / .97, diffuseColor.rgb, .5), diffuseColor.rgb, 1.);
  vec3 wall0 = wallC; vec3 trimC = matR == 2. ? wallC * 1.12 : rowTrim(rowPick(sd, 1.)), frameC = rowFrame(rowPick(sd, 2.)), corn = matR == 2. ? wallC * .8 : rowCornice(rowPick(sd, 3.));
  if (scOn > .5) { int L = matR == 1. ? (wallC.r < .1 ? 1 : wallC.r > wallC.g * 1.75 ? (sd > 150. ? 3 : 0) : 2) : matR == 4. ? (sd > 120. ? 2 : 0) : matR == 5. ? 9 : matR == 2. ? 4 : sd > 190. ? 5 : 4;
    vec2 sp = vec2(u + sd * 1.7, yb + sd * .3); scan(L, sp, scDx, scDy); wallC *= mix(vec3(1.), scC, matR == 5. ? .7 : .92); scB = scN.xy * (matR == 5. ? .5 : 1.); wallC *= .86 + .28 * scV(vec2(u, yb) * .31 + sd); wallC *= 1. - .22 * smoothstep(.55, .9, scV(vec2(u * 2.7, yb * .16) + sd)); wallC *= .74 + .26 * smoothstep(0., 2.4, yb + scV(vec2(u, 3.)) * .8); }
  else { // brick by brick, or blocks of stone, or boards
    float big = h21(floor(vec2(u, yb) * .7) + sd) * .5 + h21(floor(vec2(u + 3., yb) * 1.9) + sd) * .5;
    if (matR == 1. || matR == 4.) { vec2 b = vec2(u / .215, yb / .075); b.x += .5 * mod(floor(b.y), 2.); vec2 bf = fract(b); float r1 = h21(floor(b) + sd), m = max(step(bf.x, .055), step(bf.y, .16));
      vec3 br = wallC * (.78 + .44 * r1) * mix(vec3(1.), vec3(1.1, .92, .86), step(.86, h21(floor(b) * 1.7 + 2.))); wallC = mix(wallC * (.9 + .16 * big), mix(br, mix(wallC, vec3(.36, .33, .30), .55) * .92, m), fine); }
    else if (matR == 5.) { float bd = fract(yb / .13); wallC *= mix(1., .82 + .22 * bd, mid); }
    else { vec2 b = vec2(u / (matR == 2. ? .9 : .75), yb / .42); b.x += .5 * mod(floor(b.y), 2.); vec2 bf = fract(b); float joint = max(step(bf.x, .014), step(bf.y, .03)); wallC *= (.93 + .1 * h21(floor(b) + sd)) * (1. - .28 * joint * mid) * (.96 + .08 * big); }
    float run = h21(vec2(floor(u * 5.), sd)); wallC *= 1. - .16 * run * smoothstep(.0, .8, fract((yb - low) / fh + .75)) * mid; // rain streaks under the sills
    wallC *= .80 + .20 * smoothstep(0., 2.2, yb);
  }
  float side0 = u - .25, inB = step(0., side0) * step(side0, WL - .5) * step(1.5, WL) * step(low, yb) * step(yb, H - topH) * blind;
  float xm = (f.x - .5) * pitch, ym = f.y * fh, a0 = y0 * fh, a1 = y1 * fh;
  if (stoop > .5 && cell.y < 1. && cell.y > 0.) a0 = .12 * fh; // tall parlour windows
  if (inB > .5) {
    float cap = step(abs(xm), ww * .5 + .13) * step(a1, ym) * step(ym, a1 + .22), sill = step(abs(xm), ww * .5 + .11) * step(a0 - .13, ym) * step(ym, a0);
    wallC = mix(wallC, trimC * (.92 + .08 * h21(id)), max(cap, sill) * (matR == 5. ? .6 : 1.) * (1. - loft * .7)); wallC *= 1. - .35 * step(abs(xm), ww * .5 + .11) * step(a0 - .22, ym) * step(ym, a0 - .13) * mid;
    if (max(cap, sill) > .5) scB *= .35;
    if (abs(xm) < ww * .5 && ym > a0 && ym < a1) { scB = vec2(0.);
      vec3 Vr = normalize(vWPos - cameraPosition); vec2 sz = vec2(ww, a1 - a0), q = vec2(xm + ww * .5, ym - a0), sh = vec2(dot(Vr, tng), Vr.y) / max(.08, dot(Vr, -wn)) * .14; vec2 q2 = q + sh * mid; // the sash sits 14 cm back in the wall
      if (q2.x < 0. || q2.x > sz.x || q2.y < 0. || q2.y > sz.y) { wallC = q2.y < 0. ? trimC * 1.05 : wallC * (q2.y > sz.y ? .3 : .62); }
      else {
        float bar = max(max(step(q2.x, .06), step(sz.x - .06, q2.x)), max(step(q2.y, .07), step(sz.y - .06, q2.y))), midY = sz.y * .5; bar = max(bar, step(abs(q2.y - midY), .028));
        vec2 nm = loft > .5 ? vec2(4., 4.) : ageR < 1.5 ? vec2(3., 4.) : ageR < 3.5 && sd > 90. ? vec2(2., 2.) : vec2(1., 2.); vec2 mf = abs(fract(q2 / sz * nm + .5) - .5) * sz / nm; bar = max(bar, (nm.x > 1.5 || nm.y > 2.5 ? step(min(nm.x > 1.5 ? mf.x : 9., nm.y > 2.5 ? mf.y : 9.), .013) : 0.) * (1. - smoothstep(.02, .05, px)));
        vec3 fr = loft > .5 ? vec3(.03, .032, .035) : frameC; wallC = fr * (q2.y > midY ? 1. : .82) * (1. - .45 * smoothstep(sz.y - .3, sz.y, q2.y)); win = 1. - bar; wuv = q2 / sz; wsz = sz; rowGlass = 1. - .5 * smoothstep(sz.y - .35, sz.y, q2.y);
      }
    }
  }
  if (stoop > .5 && yb < low) { // the basement: rougher stone, small barred windows
    vec3 bs = matR == 2. ? wallC * .86 : mix(wallC, vec3(.17, .13, .105), .7); wallC = bs * (.9 + .12 * h21(floor(vec2(u * 1.6, yb * 2.6)) + sd)); float bx = abs((fract((u - .25) / pitch) - .5) * pitch); if (bx < ww * .45 && yb > .22 && yb < .9 && blind > .5) { wallC = vec3(.02); win = 0.; if (fract((u) / .13) < .16) wallC = vec3(.05); } wallC = mix(wallC, trimC, step(low - .12, yb));
  }
  if (shopR > .5 && yb < 4.2) { // shopfront: painted timber, stall riser, plate glass, transom lights, fascia
    vec3 sc = rowShop(rowPick(sd, 4.)); float np = max(1., floor(WL / 2.3)), pw = WL / np, sx = mod(u, pw), e = min(sx, pw - sx); wallC = sc * (.9 + .15 * step(.5, fract(yb * 2.)) * step(yb, .5)); if (e > .07 && yb > .55 && yb < 3.25 && abs(yb - 2.55) > .035) { win = 1.; f = vec2(sx / pw, (yb - .55) / 2.7); wuv = f; wsz = vec2(pw, 2.7); id = vec2(floor(u / pw) + sd, floor(vBH.x)); rowGlass = .8; }
    if (yb > 3.3) wallC = sc * (yb > 4.05 ? 1.6 : 1.); if (WL > 11.5 && kind < 1.5) { }
  }
  if (H - yb < topH) { float cy = (H - yb) / topH; vec3 cc = corn * (cy < .22 ? 1.12 : cy < .34 ? .55 : 1.); if (cy > .34 && cy < .8) cc *= mix(.85, step(.42, fract(u / .42)) * .5 + .62, mid); if (cy > .8) cc *= .8; wallC = matR == 5. || kind > 3.5 ? mix(wallC, cc, .55) : cc; win = 0.; }
  else if (H - yb < topH + .35) wallC *= .62 + .38 * smoothstep(0., .35, H - yb - topH); // the cornice's shadow
  if (H - yb < topH || shopR > .5 && yb < 4.2) scB *= .15;
  float blur_ = smoothstep(.34, 1.15, px); if (blur_ > 0.) { float share = inB * ww / pitch * (y1 - y0); wallC = mix(wallC, wall0 * (1. - share * .9) + trimC * share * .16 + vec3(.05, .055, .06) * share, blur_); win *= 1. - blur_; } // far off a window is less than a pixel: show the wall as the eye averages it, not as stripes
  diffuseColor.rgb = wallC; win *= wall;
`;
const WINDOWS_FRAG_BODY = `
{
  { // holes the hero punched through walls: cut them out, scorch the rim
    float rim = 0.0;
    for (int k = 0; k < ${MAX_HOLES}; k++) { if(k>=uHoleCount)break; vec4 hh = uHoles[k]; if (hh.w <= 0.0) continue; float d = length(vWPos - hh.xyz) / hh.w; if (d < 1.0) discard; rim = max(rim, 1.0 - smoothstep(1.0, 1.5, d)); }
    diffuseColor.rgb *= 1.0 - 0.75 * rim;
  }
  { // walls right in front of the camera fade out instead of the camera jumping around them
    float cd = length(vWPos - cameraPosition);
    if (cd < 3.5) { float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (dither < 1.0 - cd / 3.5) discard; }
  }
  if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.58, 0.56, 0.52); // the inside of an outer wall: plain plaster, no windows drawn on it
  if (uXray.w > 0.0) { // x-ray vision: screen-door dither away everything near the hero
    float xd = length(vWPos - uXray.xyz);
    if (xd < uXray.w) {
      float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      if (dither < (1.0 - xd / uXray.w) * 0.92 + 0.06) discard;
    }
  }
  if (!(dot(normal, normal) > .2)) normal = vec3(0., 0., 1.); /* a wall seen exactly edge-on has no direction */ vec3 wn = normalize(inverseTransformDirection(normal, viewMatrix));
  float wall = gl_FrontFacing ? 1.0 - smoothstep(0.35, 0.6, abs(wn.y)) : 0.0;
  vec3 roofK = vec3(1.); float code=floor(fract(vBH.z)*100.+.5);
  float materialCode=code;bool madeRoof=code>=39.5,mappedRoof=code>=20.&&!madeRoof;
  if(madeRoof){wall=0.;materialCode=0.;} // a roof the game pitched itself: always tiles or shingles, never windows, however shallow
  if(mappedRoof){wall=0.;materialCode=code-20.;} // windows and rooms only on the outside
  bool relic = code > 13.5 && code < 15.5;
  if (code > 14.5 && code < 15.5) { wall = 0.; materialCode = 0.; // the steep face of a mansard: slates in courses, a dormer over every bay, a zinc gutter below
    float dn_ = vBH.x + vBH.y - vWPos.y, W_ = vWall.x, nb_ = max(1., floor(W_ / 3.0)), b_ = W_ > 0. ? vAlong / W_ * nb_ : vAlong / 3.0, u_ = (fract(b_) - .5) * (W_ > 0. ? W_ / nb_ : 3.0), pw_ = max(fwidth(vAlong), fwidth(vWPos.y)), sharp_ = 1. - smoothstep(.10, .55, pw_);
    vec2 sl_ = vec2(vAlong / .28, dn_ / .21); sl_.x += .5 * mod(floor(sl_.y), 2.); diffuseColor.rgb *= mix(1., (.84 + .30 * h21(floor(sl_))) * mix(.72, 1., smoothstep(0., .16, fract(sl_.y))), 1. - smoothstep(.06, .22, pw_));
    float box_ = step(abs(u_), .74) * step(.45, dn_) * step(dn_, 2.55), pane_ = step(abs(u_), .50) * step(.80, dn_) * step(dn_, 2.35) * step(.035, abs(u_)), lit_ = step(.6, h21(vec2(floor(b_) + 7., floor(vBH.x * 3.))));
    vec3 dorm_ = mix(vec3(.56, .55, .52), mix(vec3(.035, .042, .05), vec3(1., .72, .38), uNight * lit_), pane_); diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(.13, .135, .14), .26), mix(diffuseColor.rgb, dorm_, box_), sharp_); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .36, .38), step(2.95, dn_)); }
  else if (relic) { wall = 0.; materialCode = 0.; // an ancient tomb or temple: weathered blocks, no windows
    vec3 an_ = abs(wn); vec2 q_ = an_.y > .8 ? vWPos.xz / 1.4 : vec2((an_.x > an_.z ? vWPos.z : vWPos.x) / 1.5, vWPos.y / .8); float rw_ = floor(q_.y); q_.x += .5 * mod(rw_, 2.) + .3 * h21(vec2(rw_, 3.)); float nr_ = 1. - smoothstep(.2, .8, max(fwidth(q_.x), fwidth(q_.y))); vec2 f_ = fract(q_);
    float big_ = scV(vWPos.xz * .07 + vWPos.y * .11) * .6 + scV(vec2(vWPos.x + vWPos.z, vWPos.y) * .6) * .4; diffuseColor.rgb *= (.74 + .46 * big_) * mix(1., (.82 + .28 * h21(floor(q_))) * mix(.5, 1., smoothstep(0., .06, f_.x) * smoothstep(0., .08, f_.y)), nr_); }
  if (!relic && gl_FrontFacing && (madeRoof ? wn.y < .9995 : (mappedRoof || wn.y > 0.6) && wn.y < (mappedRoof ? .991 : .978))) { // pitched roofs: courses of shingles or tiles running along the slope
    if (uScan > .5 && length(vWPos - cameraPosition) < 420.) { bool rz = abs(wn.x) > abs(wn.z); vec3 rt = rz ? vec3(0., 0., 1.) : vec3(1., 0., 0.); float ru = rz ? vLPos.z : vLPos.x, rv = (vWPos.y - vBH.x) / max(.2, sqrt(max(.04, 1. - wn.y * wn.y))); int L = materialCode == 2. || materialCode == 3. || vColor.r > vColor.b * 2.2 ? 13 : 14; scan(L, vec2(ru, rv), vec2(dFdx(ru), dFdx(rv)), vec2(dFdy(ru), dFdy(rv))); roofK = mix(vec3(1.), L == 14 ? vec3(dot(scC, vec3(.3333))) : scC, .85); normal = normalize(normal + (viewMatrix * vec4(rt * scN.x + normalize(vec3(-wn.x * wn.y, 1. - wn.y * wn.y, -wn.z * wn.y)) * scN.y, 0.)).xyz); }
    else { float course = fract(vWPos.y * 4.2 + 0.0); diffuseColor.rgb *= 0.88 + 0.12 * step(0.3, course) + 0.05 * h21(floor(vWPos.xz * 1.5)); }
    if((mappedRoof&&(materialCode==2.||materialCode==3.||materialCode==4.))||(!mappedRoof&&(materialCode==2.||materialCode==3.))){
      float coord=(abs(wn.x)>abs(wn.z)?vWPos.z:vWPos.x)*6.;
      float ribs=pow(.5+.5*cos(coord*6.283),6.)*(1.-smoothstep(.12,.7,fwidth(coord)));
      diffuseColor.rgb*=.91+.12*ribs;
    }
  } else if (!relic && gl_FrontFacing && wn.y >= 0.978 && !madeRoof) { // flat roofs: gravel, with darker plant rooms and water tanks here and there
    vec2 rc = floor(vWPos.xz / 6.0); float unit = step(0.82, h21(rc + 3.7)) * step(0.15, fract(vWPos.x / 6.0)) * step(fract(vWPos.x / 6.0), 0.75) * step(0.2, fract(vWPos.z / 6.0)) * step(fract(vWPos.z / 6.0), 0.7);
    if (uScan > .5 && length(vWPos - cameraPosition) < 420.) { scanWoven(15, vLPos.xz, dFdx(vLPos.xz), dFdy(vLPos.xz)); roofK = mix(vec3(1.), scC, .6); }
    if(mappedRoof)diffuseColor.rgb*=.95+.08*h21(floor(vWPos.xz*2.));
    else diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.43, 0.42, 0.4), uTone.rgb * (0.75 + 0.45 * h21(vBH.xy + 2.7)), step(h21(vBH.yx * 1.7 + 0.3), uTone.w) * step(vBH.y, 13.0)) * (0.92 + 0.16 * h21(floor(vWPos.xz * 0.8))), 0.65) * (1.0 - 0.35 * unit);
  }
  // the real roof from the aerial photo, on low buildings only: a tall tower leans in the photo, so its roof would land beside it
  if (gl_FrontFacing && wn.y > 0.6 && uRoofBox.w > 0.0 && vBH.y > 0.0 && vBH.y < 58.0) {
    vec2 ruv = (vWPos.xz - uRoofBox.xy) / uRoofBox.z;
    if (ruv.x > 0.0 && ruv.x < 1.0 && ruv.y > 0.0 && ruv.y < 1.0) { vec4 ph = texture2D(uRoof, ruv);
      float grain = clamp(dot(diffuseColor.rgb, vec3(0.3333)) / 0.42, 0.75, 1.25);        // keep the drawn roof's fine detail (gravel, plant rooms, shingle courses)
      float far = 0.82 + 0.18 * smoothstep(40.0, 220.0, length(vWPos - cameraPosition)); // the photo is 1 to 4 m a pixel: its real colour always, with the drawn grain over its blur
      diffuseColor.rgb = mix(diffuseColor.rgb, ph.rgb * 1.05 * grain, ph.a * uRoofBox.w * far); }
  }
  if (gl_FrontFacing && wn.y > 0.5 && vBH.y > 0.0 && vBH.y < 58.0) { vec4 nq = nearPhoto(vWPos.xz); diffuseColor.rgb = mix(diffuseColor.rgb, nq.rgb * 1.05, nq.a * 0.96); } // close to the hero: every skylight and tile of the real roof
  diffuseColor.rgb *= roofK;
  if (wall > 0.0) {
    float wa_ = floor(atan(wn.z, wn.x) * 512. + .5) / 512.; vec3 tng = vec3(-sin(wa_), 0.0, cos(wa_)); // a flat wall's direction, free of rounding noise
    // facade style from the building's real height: glass curtain walls on towers, punched windows on offices and flats, small windows on houses
    float H = vBH.y, yb = vWPos.y - vBH.x, glassT = materialCode==6.?1.:materialCode>0.||(vWall.x > 0. && mod(vWall.y, 8.) < 6.5)||(vWall.x<=0.&&vAlong>1300.)?0.:step(55.0, H)*step(h21(floor(vBH.xy*4.)+5.7),H>130.?.78:.44), house = step(1.5, vBH.z), shed = step(0.5, vBH.z) * (1.0 - house); // style: inferred from size (house, warehouse/factory, other)
    float fkR = h21(floor(vBH.xy * 4.) + 9.1); int fk = fkR < .30 ? 0 : fkR < .48 ? 1 : fkR < .66 ? 2 : fkR < .84 ? 3 : 4; // five ways to open a wall, one for each building: even bays, ribbons, tall and narrow, wide panes, small and square
    if (uOldWorld > .5 && H < 34.) fk = fkR < .62 ? 2 : fkR < .84 ? 0 : 4;
    vec2 csz = glassT > 0.5 ? vec2(1.8, 3.8) : house > 0.5 ? vec2(fk == 1 ? 3.8 : fk == 2 ? 2.5 : 3.0, 3.0) : H < 26. ? vec2((fk == 1 ? 5.2 : fk == 2 ? 2.3 : fk == 3 ? 3.7 : 2.7) + .7 * h21(vec2(vBH.x, 3.)), 3.3) : vec2(fk == 1 ? 6.4 : fk == 2 ? 2.2 : fk == 3 ? 4.6 : fk == 4 ? 2.9 : 3.6, 3.4);
    if (glassT < .5 && shed < .5 && H > 0.) csz.y = (H - .55) / max(1., floor((H - .55) / csz.y + .3)); // whole floors, spaced to fit this height
    float WL = vWall.x, wcode = vWall.y, row = WL > 0. && mod(wcode, 8.) < 6.5 ? 1. : 0., fit = WL > 0. && glassT < .5 ? 1. : 0.;
    float bayW = csz.x; if (fit > .5) bayW = max(.6, WL - .6) / max(1., floor((WL - .6) / csz.x + .25)); // whole windows, spaced to fit this wall
    vec2 cell = vec2(fit > .5 ? (vAlong - .3) / bayW + floor(vBH.x) * 7. : dot(vLPos, tng) / csz.x, (H > 0.0 ? yb : vWPos.y) / csz.y); if (fit > .5) csz.x = bayW; float nbay = max(1., floor((WL - .6) / bayW + .5));
    vec2 f = fract(cell), id = floor(cell);
    float scU = WL > 0. ? vAlong : dot(vLPos, tng), camS = length(vWPos - cameraPosition), scOn = uScan * step(camS, 420.); vec2 scDx = vec2(dFdx(scU), dFdx(vWPos.y)), scDy = vec2(dFdy(scU), dFdy(vWPos.y)), scB = vec2(0.); float scSide = dot(vec2(dot(dFdx(vWPos), tng), dot(dFdy(vWPos), tng)), vec2(scDx.x, scDy.x)) < 0. ? -1. : 1.;
    vec4 wr = glassT > 0.5 ? vec4(0.05, 0.95, 0.12, 0.94) : house > 0.5 ? (fk == 1 ? vec4(.20, .80, .34, .76) : fk == 2 ? vec4(.29, .71, .24, .78) : vec4(0.30, 0.70, 0.30, 0.76))
      : H < 26. ? (fk == 1 ? vec4(.08, .92, .32, .76) : fk == 2 ? vec4(.27, .73, .10, .80) : fk == 3 ? vec4(.17, .83, .26, .78) : fk == 4 ? vec4(.33, .67, .36, .74) : vec4(.29, .71, .24, .76))
      : fk == 1 ? vec4(.03, .97, .30, .80) : fk == 2 ? vec4(.24, .76, .10, .88) : fk == 3 ? vec4(.11, .89, .24, .84) : fk == 4 ? vec4(.28, .72, .32, .76) : vec4(0.16, 0.84, 0.2, 0.8);
    float win = step(wr.x, f.x) * step(f.x, wr.y) * step(wr.z, f.y) * step(f.y, wr.w);
    if (fit > .5) win *= step(.3, vAlong) * step(vAlong, WL - .3) * step(1.5, WL);
    float top = H > 0.0 ? step(H - yb, 1.1) : 0.0;                  // parapet and cornice: no windows in the top metre
    float shop = H > 0.0 && materialCode < 10.5 ? (1.0 - house) * step(yb, 4.6) * step(H < 6.5 ? .8 : H < 26. ? .5 : .25, h21(floor(vBH.xy * 4.) + 8.3)) : 0.0; // most streets are homes: a front door and windows, not a shop     // shops and lobbies on the ground floor
    win *= (1.0 - top) * (H > 0. ? step(0., yb) : 1.);
    if (shop > 0.5) { float sx = fract(dot(vLPos, tng) / 2.4); win = step(0.06, sx) * step(sx, 0.94) * step(0.35, yb) * step(yb, 3.7); }
    float door = 0.0;
    if (shed > 0.5) { // warehouses and factories: a strip of high windows, roller doors at ground level, no office windows
      float u = dot(vLPos, tng), su = fract(u / 6.0);
      win = step(H - 2.4, yb) * step(yb, H - 1.4) * step(0.08, su) * step(su, 0.92);
      door = step(0.55, h21(vec2(floor(u / 14.0), vBH.x))) * step(0.3, fract(u / 14.0)) * step(fract(u / 14.0), 0.62) * step(yb, 4.6);
      shop = 0.0;
    }
    { // the wall itself: floor-slab ledges, a lighter cornice, shop sign bands, grime at street level, weathering
      vec3 base = diffuseColor.rgb;
      base *= 1.0 + 0.12 * (1.0 - glassT) * (1.0 - house) * (1.0 - step(0.07, f.y));
      base = mix(base, base * 1.2, top);
      if (shop > 0.5) { float band = step(3.75, yb) * step(yb, 4.5); float unit = floor(scU / 7.2) + floor(vBH.x) * 3., bs = h21(vec2(unit, 5.)); vec3 fas = bs < .3 ? vec3(.045, .05, .055) : bs < .5 ? vec3(.30, .27, .22) : bs < .62 ? vec3(.05, .10, .08) : bs < .74 ? vec3(.17, .035, .03) : bs < .84 ? vec3(.04, .07, .15) : vec3(.16, .15, .14); base = mix(base, fas, band); }
      base *= 0.84 + 0.16 * smoothstep(0.0, 2.5, max(yb, 0.0));
      if (scOn > .5 && row < .5 && glassT < .5) { // which scan: the recorded material when the map has one, else what a wall of this colour and size usually is
        float mx = max(base.r, max(base.g, base.b)), who = h21(floor(vBH.xy * 4.) + 1.7), red = base.r / max(.003, base.b); int L; bool woven = false;
        if (shed > .5) L = who < .35 ? 0 : 10; else if (materialCode == 1.) L = 9; else if (materialCode == 2. || materialCode == 3.) { L = 7; woven = true; } else if (materialCode == 4.) L = H < 10. && who < .4 ? 6 : who < .55 && H < 16. ? 5 : 4; else if (materialCode == 5.) L = red > 2.1 ? (who < .5 ? 0 : 3) : mx < .1 ? 1 : 2;
        else if (red > 2.6 && base.r > base.g * 1.7) L = who < .6 ? 0 : 3; else if (mx < .09) L = 1; else if (red > 1.5 && who < .35) L = 2; else if (H > 22. || red < 1.12) { L = who < .25 ? 4 : 8; } else { L = 7; woven = true; }
        vec2 sp = vec2(scU + who * 41., yb + who * 3.); if (woven) scanWoven(L, sp * .6, scDx * .6, scDy * .6); else scan(L, sp, scDx, scDy);
        if (shop > .5 && yb > 3.75 && yb < 4.5) { scC = vec3(1.); scN.xy = vec2(0.); } // a painted fascia, not masonry
        base *= mix(vec3(1.), scC, L == 7 ? .8 : L == 9 ? .7 : .9); scB = scN.xy * (L == 7 ? 1.3 : L == 9 ? .6 : 1.); base *= .86 + .28 * scV(vec2(scU, yb) * .27 + who * 50.); base *= 1. - .2 * smoothstep(.55, .9, scV(vec2(scU * 2.3, yb * .14) + who * 90.)); // slow stains, and streaks the rain left
      }
      // Material-specific surface detail is intentionally restrained at a
      // distance; keep real tagged wall colors and the original collision hull.
      float along=dot(vLPos, tng);
      if(scOn>.5){}else if(materialCode==1.){
        float plank=yb*6.0;float seam=(1.-smoothstep(.045,.12,abs(fract(plank)-.5)))*(1.-smoothstep(.1,.7,fwidth(plank)));
        base*=1.-.20*seam+.06*h21(vec2(floor(along*1.8),floor(plank)));
      }else if(materialCode==2.||materialCode==3.){
        float aaStucco=1.-smoothstep(.22,.9,max(fwidth(along*9.),fwidth(yb*9.)));
        base*=.98+.065*h21(floor(vec2(along,yb)*9.))*aaStucco;
      }else if(materialCode==4.||materialCode==5.){
        float scale=materialCode==5.?2.4:1.;vec2 blocks=vec2(along*1.9*scale+mod(floor(yb*2.9*scale),2.)*.5,yb*2.9*scale);
        float seams=(1.-smoothstep(.035,.12,min(abs(fract(blocks.x)-.5),abs(fract(blocks.y)-.5))))*(1.-smoothstep(.12,.7,max(fwidth(blocks.x),fwidth(blocks.y))));
        base*=1.-.13*seams+.035*h21(floor(blocks));
      }
      if (glassT > 0.5) base = mix(base, vec3(0.34, 0.38, 0.43), 0.6); // curtain-wall mullions read as metal
      if (shed > 0.5) { base = mix(base, vec3(0.66, 0.68, 0.7), 0.45) * (0.93 + 0.07 * step(0.5, fract(dot(vLPos, tng) / 0.35))); // ribbed metal cladding
        base = mix(base, vec3(0.42, 0.44, 0.46) * (0.9 + 0.1 * step(0.5, fract(yb * 3.0))), door); }                          // roller doors
      if (row < .5) diffuseColor.rgb = base;
    }
    vec2 wuv = vec2((f.x - 0.16) / 0.68, (f.y - 0.2) / 0.6), wsz = vec2(csz.x * .68, csz.y * .6);
    float rowGlass = .5, who0 = h21(floor(vBH.xy * 4.) + 6.1);
    if (materialCode > 10.5 && wall > .5 && row < .5) { // the old quarters of East Asia, drawn board by board
      float u = scU + who0 * 3., px3 = max(fwidth(scU), fwidth(yb)), fine = 1. - smoothstep(.02, .07, px3), md3 = 1. - smoothstep(.1, .5, px3), up2 = max(.1, H - yb); win = 0.; vec3 cW = vec3(.075, .045, .028) * (.75 + .5 * h21(vec2(floor(u / .11), 3.))) * (.9 + .2 * scV(vec2(u * 3., yb * .7))), wc = cW; scB *= .2; shop = 0.;
      if (materialCode < 11.5) { // machiya: fine lattice below, a tiled lip, plaster with slatted 'insect cage' windows above
        float bay2 = 1.91, b2 = mod(u, bay2), post = 1. - step(.12, min(b2, bay2 - b2)), id2 = h21(vec2(floor(u / bay2), floor(vBH.x) + 2.)), lower = min(2.9, H * .52);
        if (yb < lower) { wc = yb < .22 ? vec3(.24, .235, .225) : cW; if (post < .5 && yb > .5 && yb < lower - .35) { float sl = step(.45, fract(b2 / (id2 < .5 ? .075 : .11))); wc = mix(cW * .55, mix(vec3(.012, .010, .009) + vec3(1., .72, .38) * uNight * .22, cW * 1.25, sl), fine); if (id2 > .82) { wc = mix(vec3(.05, .06, .13), vec3(.30, .28, .25), step(.96, fract(b2 / .62))); if (yb < 1.5) wc = vec3(.02, .016, .013); } } if (yb > lower - .16) wc = vec3(.055, .057, .062) * (.6 + .8 * step(.35, fract(u / .27))); }
        else { vec3 pl = who0 < .45 ? vec3(.52, .49, .43) : who0 < .8 ? vec3(.36, .27, .17) : cW * 1.3; wc = pl * (.86 + .22 * scV(vec2(u, yb) * .6)); if (post > .5 || up2 < .2) wc = cW; float q = (yb - lower) / max(.5, H - lower); if (post < .5 && q > .28 && q < .72 && b2 > .3 && b2 < bay2 - .3) wc = mix(cW, mix(vec3(.014) + vec3(1., .72, .38) * uNight * .25, pl * .9, step(.5, fract(b2 / .13))), md3); } }
      else if (materialCode < 12.5) { // hanok: a stone footing, white plaster in a dark timber frame, papered lattice doors
        float bay2 = 2.4, b2 = mod(u, bay2), id2 = h21(vec2(floor(u / bay2), floor(vBH.x) + 2.)), post = 1. - step(.16, min(b2, bay2 - b2)); wc = vec3(.60, .585, .55) * (.9 + .16 * scV(vec2(u, yb) * .7)); vec3 tb = vec3(.14, .075, .04) * (.8 + .4 * scV(vec2(u * 5., yb)));
        if (yb < .95) { vec2 s2 = vec2(u / .34, yb / .235); s2.x += .5 * mod(floor(s2.y), 2.); vec2 s3 = fract(s2); wc = mix(vec3(.25, .24, .23) * (.75 + .5 * h21(floor(s2))), vec3(.55, .54, .51), max(step(s3.x, .1), step(s3.y, .14)) * md3); }
        else if (post > .5 || abs(yb - 1.05) < .09 || up2 < .3) wc = tb; else if (id2 > .42 && b2 > .45 && b2 < bay2 - .45 && yb > 1.2 && yb < H - .55) { vec2 g2 = abs(fract(vec2(b2 / .17, yb / .24)) - .5); wc = mix(vec3(.62, .57, .47) + vec3(.9, .6, .3) * uNight * .5, tb * 1.2, max(step(.40, g2.x), step(.42, g2.y)) * fine + (1. - fine) * .3); } }
      else { // siheyuan and lane houses: fine grey brick, red doors, small high windows
        vec2 s2 = vec2(u / .24, yb / .07); s2.x += .5 * mod(floor(s2.y), 2.); vec2 s3 = fract(s2); wc = vec3(.17, .175, .18) * (.82 + .34 * h21(floor(s2))) * (.85 + .25 * scV(vec2(u, yb) * .35)); wc = mix(wc, vec3(.27, .27, .265), max(step(s3.x, .05), step(s3.y, .14)) * fine * .8); float bay2 = 7.5, b2 = mod(u, bay2), id2 = h21(vec2(floor(u / bay2), floor(vBH.x) + 2.));
        if (id2 > .45 && abs(b2 - 3.7) < 1. && yb < 2.5) { wc = vec3(.20, .022, .016); if (abs(b2 - 3.7) > .86 || yb > 2.32) wc *= .5; if (abs(b2 - 3.7) < .012) wc *= .2; if (length(vec2(abs(b2 - 3.7) - .16, yb - 1.2)) < .055) wc = vec3(.42, .30, .10); } else if (abs(b2 - 6.3) < .5 && yb > 1.7 && yb < 2.6) { vec2 g2 = abs(fract(vec2(b2 / .2, yb / .2)) - .5); wc = mix(vec3(.02) + vec3(1., .7, .35) * uNight * .3, vec3(.10, .03, .02), max(step(.38, g2.x), step(.38, g2.y)) * fine); } if (up2 < .35) wc = vec3(.09, .06, .045); }
      diffuseColor.rgb = wc; }
    else if (row > .5) { ${ROW_BODY} }
    else if (fit > .5 && shop > .5 && camS < 260. && yb > 0. && yb < 4.5) { // street level: plate glass in painted frames between piers of the building's own wall, under a fascia
      float np = max(1., floor(WL / 2.5 + .3)), pw = WL / np, bi = floor(scU / pw), sx = mod(scU, pw), e = min(sx, pw - sx), pier = mod(bi, 3.) < .5 ? step(sx, .5) : 0., un = floor(bi / 3.) + floor(vBH.x) * 3., sh = h21(vec2(un, 11.)), door = step(.8, h21(vec2(bi, vBH.x + 3.))); win = 0.;
      vec3 paint = sh < .3 ? vec3(.03, .032, .035) : sh < .5 ? vec3(.10, .055, .03) : sh < .64 ? vec3(.025, .055, .04) : sh < .76 ? vec3(.12, .02, .018) : sh < .86 ? vec3(.025, .04, .09) : vec3(.42, .40, .36);
      if (pier < .5 && yb < 3.75) { float riser = door > .5 ? .08 : .55; diffuseColor.rgb = paint * (.85 + .15 * step(.5, fract(yb * 2.2))); scB *= .1; if (e > .055 && yb > riser && yb < 3.6 && abs(yb - 2.75) > .035 && (door < .5 || abs(sx - pw * .5) > .03)) { win = 1.; wuv = vec2(sx / pw, (yb - riser) / (3.6 - riser)); wsz = vec2(pw, 3.6 - riser); id = vec2(bi, floor(vBH.x) + 77.); } }
      else if (yb > 3.75) scB *= .15;
    }
    else if (fit > .5 && shed < .5 && shop < .5 && camS < 200. && yb > 0. && yb < 2.75 && WL > 3.2 && abs(vAlong - (.3 + bayW * (.5 + floor(h21(vec2(WL, vBH.x)) * min(5., nbay)) + 5. * floor(max(0., vAlong - .3) / bayW / 5.)))) < .72) { // the front door: a panelled leaf in a frame, a light over it and a step under it
      float dc = .3 + bayW * (.5 + floor(h21(vec2(WL, vBH.x)) * min(5., nbay)) + 5. * floor(max(0., vAlong - .3) / bayW / 5.)), dx = vAlong - dc, ax = abs(dx), hd = h21(vec2(floor(dc), vBH.x + 2.)); win = 0.; scB *= .1;
      vec3 leaf = hd < .22 ? vec3(.16, .085, .04) : hd < .4 ? vec3(.07, .045, .03) : hd < .54 ? vec3(.02, .055, .035) : hd < .66 ? vec3(.02, .035, .085) : hd < .76 ? vec3(.13, .02, .018) : hd < .88 ? vec3(.03, .03, .032) : vec3(.42, .41, .38);
      if (ax > .58 || yb > 2.6) diffuseColor.rgb = hd < .5 ? vec3(.50, .48, .44) : diffuseColor.rgb * 1.2; else if (yb < .14) diffuseColor.rgb = vec3(.30, .29, .27); else if (yb > 2.2) { diffuseColor.rgb = ax > .54 || yb < 2.26 || yb > 2.55 ? leaf : vec3(.035, .04, .045); }
      else { vec2 pq = vec2(abs(ax - .27), abs(fract((yb - .2) / .98) - .5)); float edge = step(.18, pq.x) + step(.40, pq.y); diffuseColor.rgb = leaf * (edge > .5 ? 1. : pq.x > .155 || pq.y > .375 ? .55 : .86); if (abs(dx - .44) < .03 && abs(yb - 1.12) < .05) diffuseColor.rgb = vec3(.45, .36, .16); if (ax > .53) diffuseColor.rgb *= .5; }
    }
    else if (fit > .5 && shed < .5 && shop < .5 && camS < 160. && vAlong > .3 && vAlong < WL - .3 && top < .5) { // set back in the wall, with a frame and a sill, like any real window
      vec2 sz = vec2((wr.y - wr.x) * csz.x, (wr.w - wr.z) * csz.y), q = (f - wr.xz) * csz; float who = h21(floor(vBH.xy * 4.) + 6.1), px2 = max(fwidth(scU), fwidth(yb)), md = 1. - smoothstep(.04, .16, px2); vec3 trim = who < .5 ? vec3(.52, .50, .46) : diffuseColor.rgb * 1.18;
      if (win > .5) { vec3 Vr = normalize(vWPos - cameraPosition); vec2 sh = vec2(dot(Vr, tng) * scSide, Vr.y) / max(.08, dot(Vr, -wn)) * .13, q2 = q + sh * md; scB = vec2(0.);
        if (q2.x < 0. || q2.x > sz.x || q2.y < 0. || q2.y > sz.y) { win = 0.; diffuseColor.rgb = q2.y < 0. ? trim : diffuseColor.rgb * (q2.y > sz.y ? .32 : .62); }
        else { vec3 fr = who < .62 ? vec3(.62, .61, .58) : who < .86 ? vec3(.05, .052, .055) : vec3(.20, .12, .07); float bar = max(max(step(q2.x, .06), step(sz.x - .06, q2.x)), max(step(q2.y, .06), step(sz.y - .06, q2.y))); bar = max(bar, step(abs(fract(q2.x / sz.x * floor(sz.x / 1.1 + .6)) - .5) * sz.x / max(1., floor(sz.x / 1.1 + .6)), .0) ); float nb = max(1., floor(sz.x / 1.05 + .5)), mb = abs(fract(q2.x / sz.x * nb + .5) - .5) * sz.x / nb; if (nb > 1.5) bar = max(bar, step(mb, .028));
          if (bar > .5) { win = 0.; diffuseColor.rgb = fr * (1. - .4 * smoothstep(sz.y - .3, sz.y, q2.y)); } else { wuv = q2 / sz; wsz = sz; } } }
      else if (q.x > -.1 && q.x < sz.x + .1 && q.y < 0. && q.y > -.12) { diffuseColor.rgb = trim * 1.05; scB *= .3; } else if (q.x > -.1 && q.x < sz.x + .1 && q.y <= -.12 && q.y > -.24) diffuseColor.rgb *= .62;
    }
    float aa = 1.0 - smoothstep(0.12, 0.42, max(fwidth(cell.x), fwidth(cell.y)));
    { float shock_ = 0.; for (int i = 0; i < ${PANES.value.length}; i++) { vec4 q = uPanes[i]; if (q.w > 0.) shock_ = max(shock_, 1. - length(vWPos - q.xyz) / q.w); }
      if (shock_ > 0. && win > .3 && h21(id + vBH.xy * .37) < shock_ * 1.8) { vec2 c_ = f - .5; float an_ = atan(c_.y, c_.x), jag_ = .16 + .3 * h21(vec2(floor(an_ * 2.6), id.x + id.y * 3.)) + .08 * sin(an_ * 9. + id.x), gone_ = step(length(c_), jag_ + .12 * shock_); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .013, .015), gone_); win *= 1. - gone_; } } // broken panes: a dark hole with teeth of glass round it
    if (row < .5) { // far away a window is smaller than a pixel: count exactly how much of each pixel is glass, so rows and columns fade one after the other instead of all at once into grey
      vec2 fw = max(fwidth(cell), vec2(1e-4)), a0 = cell - fw * .5, a1 = cell + fw * .5, span = wr.yw - wr.xz, c0 = floor(a0) * span + clamp(fract(a0) - wr.xz, vec2(0.), span), c1 = floor(a1) * span + clamp(fract(a1) - wr.xz, vec2(0.), span), cov = clamp((c1 - c0) / fw, 0., 1.);
      win = mix(cov.x * cov.y * (glassT > .5 ? 1. : .9), win, aa);
      if (H > 30.) { // what still reads from a kilometre up: pier lines every few bays, darker plant floors, a crown
        float far1 = (1. - aa), px4 = fwidth(cell.x) / 4., pier = smoothstep(.0, .14 + px4, abs(fract(cell.x / 4.) - .5)) , belt = 15. + floor(h21(floor(vBH.xy * 4.) + 2.2) * 8.), by = fract((cell.y + 1.) / belt) * belt, plant = (1. - smoothstep(.9, 1.1 + fwidth(cell.y), by)) * step(70., H) * step(belt, cell.y), crown = smoothstep(H - csz.y * 1.6, H - csz.y * 1.2, yb);
        diffuseColor.rgb *= 1. + wall * (far1 * (.16 * (1. - pier) * (1. - smoothstep(.25, .6, px4)) - .05)); win *= 1. - .85 * plant * far1; diffuseColor.rgb *= 1. - wall * plant * far1 * .5; win *= 1. - .6 * crown * far1; } }
    float seed = h21(id + floor(vWPos.xz * 0.02));
    vec3 glass = mix(vec3(0.10, 0.15, 0.21), vec3(0.24, 0.33, 0.42), seed);
    float camD = length(vWPos - cameraPosition), near = 1.0 - smoothstep(500.0, 2600.0, camD);
    float lampK = fract(seed * 7.0); vec3 lightCol = lampK < .62 ? mix(vec3(1.0, .66, .32), vec3(1.0, .80, .52), lampK / .62) : lampK < .9 ? vec3(.92, .88, .76) : vec3(.62, .78, 1.0); lightCol *= .55 + .6 * fract(seed * 31.0); // lamps, ceiling lights, and here and there a television
    float blockLit = 0.08 + 0.3 * h21(floor(vWPos.xz * 0.02) + 7.0); // far away: a dim glow that varies block by block, not static
    float isLit = mix(blockLit, step(0.52, seed), aa);
    lightCol = mix(vec3(0.85, 0.68, 0.45), lightCol, aa);
    vec3 pane = glass * mix(.2, 1., uNight), glow = lightCol;
    if (camD < ${PC_FAST?'100.0':'450.0'} && win > 0.5 && aa > 0.97) { // rooms behind windows only when a window is big on screen; smaller, they turn to speckle
      // interior mapping: trace the view ray into a box-shaped room behind this window (3.6 m wide, 3.4 m tall, 4.5 m deep)
      vec3 V = normalize(vWPos - cameraPosition);
      vec3 d = vec3(dot(V, tng) / wsz.x, V.y / wsz.y, dot(V, -wn) / 4.5);
      if (d.z > 0.001) {
        vec2 w = wuv;
        float tx = d.x > 0.0 ? (1.0 - w.x) / d.x : (d.x < 0.0 ? -w.x / d.x : 1e9);
        float ty = d.y > 0.0 ? (1.0 - w.y) / d.y : (d.y < 0.0 ? -w.y / d.y : 1e9);
        float tz = 1.0 / d.z, t = min(tx, min(ty, tz));
        vec3 hp = vec3(w, 0.0) + d * t;
        float r1 = h21(id * 1.7 + 3.1), r2 = h21(id * 2.3 + 9.4);
        vec3 wallC = mix(vec3(0.82, 0.78, 0.70), vec3(0.62, 0.68, 0.74), r1);
        vec3 floorC = mix(vec3(0.42, 0.30, 0.20), vec3(0.36, 0.37, 0.40), step(0.5, r2));
        vec3 room;
        if (t == tz) { room = wallC * 0.85; if (hp.y < 0.32 && abs(hp.x - 0.5) < 0.28 + 0.15 * r2) room = vec3(0.22, 0.18, 0.15); } // back wall, often a desk or sofa
        else if (t == ty) room = d.y < 0.0 ? floorC : vec3(0.9, 0.9, 0.88);                                                         // floor / ceiling
        else room = wallC * 0.95;                                                                                                   // side walls
        room *= 1.0 - 0.45 * clamp(t * d.z, 0.0, 1.0); // deeper is darker
        float fres = pow(1.0 - clamp(dot(-V, wn), 0.0, 1.0), 3.0);
        pane = room * mix(.035 + .06 * r1, .6, uNight); // the room, behind a reflective pane
        float r3 = h21(id * 3.9 + 1.3); // blinds or curtains in about a third of windows, drawn part-way down
        if (r3 > 0.62 && (yb > 4.5 || uNight > .5) && w.y > 1.0 - (0.25 + 0.6 * fract(r3 * 13.0))) { vec3 bc = mix(vec3(0.86, 0.84, 0.78), vec3(0.55, 0.42, 0.33), step(0.85, r3)); pane = bc * (0.8 + 0.2 * step(0.5, fract(w.y * 18.0))) * mix(.62, 1., uNight); glow = bc * lightCol; }
        glow = room * lightCol * 1.3;
      }
    }
    if (row > .5 && camD > ${PC_FAST?'100.0':'450.0'}) pane = mix(vec3(.03, .035, .04), vec3(.06, .066, .075), seed); diffuseColor.rgb = mix(diffuseColor.rgb, pane * (row > .5 ? rowGlass : 1.), win * wall * (row > .5 ? .97 : .95) * near);
    if (glassT < .5 && win > .05 && (uNight < .95 || uMirP.w > 0.)) { // by day a window is a dark room behind a mirror: the sky and the houses opposite, strongest at a glancing angle
      vec3 Vw = normalize(vWPos - cameraPosition); vec2 hang = (vec2(h21(id + 1.3), h21(id + 4.1)) - .5) * .05 * near; vec3 Rw = reflect(Vw, normalize(wn + tng * hang.x + vec3(0., hang.y, 0.))); float fr = .10 + .90 * pow(1. - clamp(abs(dot(Vw, wn)), 0., 1.), 4.), turn = atan(Rw.z, Rw.x) * 6. + floor(vBH.x), sk = (.22 + .34 * h21(vec2(floor(turn), 3.))) * clamp(1.15 - yb / 45., .12, 1.);
      vec3 sky = mix(vec3(.72, .80, .88), vec3(.26, .44, .70), pow(clamp(Rw.y, 0., 1.), .6)), opp = mix(vec3(.085, .055, .04), vec3(.13, .12, .105), h21(vec2(floor(turn), 9.))) * (.88 + .16 * step(.55, fract(turn * 3.)) * step(.5, fract(Rw.y * 11.)));
      vec4 sm = streetMirror(vWPos, Rw, 0.); vec3 seen = mix(sky, opp, 1. - smoothstep(sk - .012, sk + .012, Rw.y)) * (1. - uNight) * mix(.45, .85, near);
      totalEmissiveRadiance += mix(seen, sm.rgb, sm.a) * fr * win * wall;
    }
    if (glassT > 0.5) { // glass towers: tinted curtain walls at every distance (teal, blue, silver or bronze), mirroring the sky mostly at grazing angles
      // Stable facade tint; per-pane variation is restrained, not a
      // randomly colored checkerboard of glass tiles.
      float gs = h21(vec2(floor(dot(vWPos,wn)/2.), vBH.x+vBH.y));
      vec3 tint = gs < 0.38 ? vec3(0.13, 0.27, 0.31) : gs < 0.7 ? vec3(0.14, 0.20, 0.30) : gs < 0.88 ? vec3(0.30, 0.32, 0.34) : vec3(0.22, 0.18, 0.14);
      tint *= .92 + .14 * h21(id*5.3+2.1);
      diffuseColor.rgb = mix(diffuseColor.rgb, tint * .55, wall * 0.9); // the whole face is glass, near or far (no window speckle)
      // curtain wall: aluminium mullions, an opaque band at each floor slab, and panes that mirror the sky and the skyline opposite
      float mu = (WL > 0. ? vAlong : dot(vLPos, tng)) / 1.5, fl = yb / 3.8, wM = fwidth(mu), wF = fwidth(fl);
      float bar = (1.0 - smoothstep(0.03, 0.03 + max(wM, 0.004), abs(fract(mu + 0.5) - 0.5))) * (1.0 - smoothstep(0.12, 0.45, wM));
      float ff = fract(fl), band = mix(smoothstep(0.0, max(wF, 0.004), ff) * (1.0 - smoothstep(0.2, 0.2 + max(wF, 0.004), ff)), 0.21, smoothstep(0.25, 0.7, wF));
      vec2 paneId = floor(vec2(mu, fl)); vec3 Vg = normalize(vWPos - cameraPosition);
      vec3 wob = wn + (tng * (h21(paneId + 1.3) - 0.5) + vec3(0.0, h21(paneId + 4.1) - 0.5, 0.0)) * 0.035 * (1.0 - smoothstep(0.1, 0.5, wM)); // no two panes hang perfectly flat
      vec3 Rg = reflect(Vg, normalize(wob)); float fr = pow(1.0 - clamp(abs(dot(Vg, wn)), 0.0, 1.0), 4.0), day = 1.0 - uNight;
      float turn = atan(Rg.z, Rg.x) * 9.0 + floor(vBH.x), roofs = 0.05 + 0.26 * h21(vec2(floor(turn), 3.0)) * h21(vec2(floor(turn * 0.37), 8.0)), town = 1.0 - smoothstep(roofs, roofs + 0.012 + fwidth(Rg.y), Rg.y);
      vec3 sky = mix(vec3(0.74, 0.83, 0.92), vec3(0.20, 0.42, 0.74), pow(clamp(Rg.y, 0.0, 1.0), 0.55)); sky += 0.10 * smoothstep(0.35, 1.0, sin(Rg.x * 7.0 + Rg.y * 11.0) * sin(Rg.z * 6.0 - Rg.y * 5.0));
      sky = mix(sky, vec3(0.30, 0.33, 0.37) * (0.8 + 0.4 * h21(vec2(floor(turn), 1.0))), town * 0.8);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.145, 0.16) + tint * 0.3, band * wall * 0.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.16, 0.17), bar * wall * 0.8);
      vec4 sg = streetMirror(vWPos, Rg, 0.);
      float shine = wall * (1.0 - bar * 0.85) * (1.0 - band * 0.55) * (0.10 + 0.66 * fr);
      totalEmissiveRadiance += mix(sky * day * 0.52, sg.rgb * .95, sg.a) * shine + tint * fr * uNight * 0.05;
      #if NUM_DIR_LIGHTS > 0
        totalEmissiveRadiance += directionalLights[0].color * pow(max(dot(Rg, inverseTransformDirection(directionalLights[0].direction, viewMatrix)), 0.0), 260.0) * wall * (1.0 - band) * day * 1.6; // the sun, caught in the glass
      #endif
    }
    if (H > 60.0 && uNight > 0.05) { // LED lighting on tall buildings: a lit crown, and on some, running edges or a slow colour wash
      float who = h21(vec2(vBH.x + 0.7, vBH.y * 1.3)), hueL = fract(who * 7.3 + uLed * 0.012), up = yb / H, along = dot(vLPos, tng);
      vec3 led = 0.5 + 0.5 * cos(6.2832 * (hueL + vec3(0.0, 0.33, 0.67))); led = mix(led, vec3(1.0, 0.9, 0.75), step(0.62, fract(who * 3.1)) * 0.8);
      float crown = smoothstep(0.90, 0.985, up) * 0.9, fins = 0.0, scan = 0.0;
      if (who > 0.55) { float fu = abs(fract(along / 7.2) - 0.5), fa = fwidth(along / 7.2); fins = (1.0 - smoothstep(0.018, 0.018 + max(fa, 0.004), fu)) * (1.0 - smoothstep(0.15, 0.6, fa)) * (0.45 + 0.55 * sin(up * 14.0 - uLed * 1.7 + who * 20.0)); }
      if (who > 0.82) scan = pow(0.5 + 0.5 * sin(up * 9.0 - uLed * 0.8), 8.0) * 0.5;
      totalEmissiveRadiance += led * (crown + max(fins, 0.0) * 1.3 + scan) * wall * uNight * step(0.22, who);
    }
    if (scOn > .5) { scB *= (1. - smoothstep(.5, 1., win)) * wall; normal = normalize(normal + (viewMatrix * vec4(tng * scB.x * scSide + vec3(0., scB.y, 0.), 0.)).xyz * 1.25); }
    if (glassT < .5) { gRough = mix(.74 - .25 * win, .34, uLampK.y * .7); if (camS < 260.) { float seep = scV(vec2(scU * 1.7, yb * .16)) * .65 + scV(vec2(scU * 5.3, yb * .4)) * .35, foot_ = exp(-max(0., yb) * 1.5) * (.55 + .45 * scV(vec2(scU * 2.2, 3.))), top_ = exp(-max(0., H - yb) * .55); // years of rain: streaks under the roof line and the sills, splash and damp at the foot
      float soil = wall * (1. - win) * (.26 * smoothstep(.46, .78, seep) * (.35 + .65 * top_) + .30 * foot_) * (1. - smoothstep(150., 260., camS)); diffuseColor.rgb *= 1. - soil * vec3(.86, .94, 1.); } }
    float lit = isLit * win * wall * uNight * (0.35 + 0.65 * near);
    totalEmissiveRadiance += glow * vec3(1., .86, .68) * lit * 0.5;
  }
}`;


// Roof photo for the cell being drawn: each near cell's mesh swaps these in just before it draws (onBeforeRender)
const ROOF_NONE = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); ROOF_NONE.needsUpdate = true;
const NO_ROOF = { tex: { value: ROOF_NONE }, box: { value: new THREE.Vector4(0, 0, 1, 0) } }; // box: x0, z0, size, strength (0 = none)

function buildingMaterial(night, xray, holes, holeCount, roof = NO_ROOF) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }); // double-sided so a hole shows the inside, not the sky
  applyCurvature(m);
  const curv = m.onBeforeCompile;
  m.onBeforeCompile = (shader, r) => {
    curv(shader, r);
    shader.uniforms.uLed = LED; shader.uniforms.uTone = ROOF_TONE; shader.uniforms.uOldWorld = OLD_WORLD; shader.uniforms.uNight = night; shader.uniforms.uXray = xray; shader.uniforms.uHoles = holes;shader.uniforms.uHoleCount=holeCount; shader.uniforms.uPanes = PANES; shader.uniforms.uRoof = roof.tex; shader.uniforms.uRoofBox = roof.box; nearUniforms(shader); scanUniforms(shader); mirrorUniforms(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + WINDOWS_VERT_DECL)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vLPos = transformed; vBH = aBH; vAlong = aWL.x * .02; vWall = vec3(aWL.y * .02, aWL.zw);`)
      // maps often stack a part exactly on its outline: draw the lower one a hair nearer, so the two walls stop flickering through each other
      .replace('#include <logdepthbuf_vertex>', '#include <logdepthbuf_vertex>\n' + nearerGLSL('(1.0 - exp(-aBH.y / 40.0) * 0.005)'));
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + SCAN_GLSL + MIRROR_GLSL + NEAR_DECL + WINDOWS_FRAG_DECL)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + WINDOWS_FRAG_BODY);
  };
  m.customProgramCacheKey = () => 'cityg25';
  return m;
}

/** The same walls on a building that has come apart (world/ruins.js): windows and surfaces stay where they were on the wall while the piece tumbles. */
export function ruinSkin(city) {
  const m = buildingMaterial(city.sharedNight, city.xray, city.holes, { value: 0 }), was = m.onBeforeCompile, swap = (s, a, b) => { if (!s.includes(a)) throw Error('ruin skin: ' + a.slice(0, 40)); return s.replace(a, b); };
  m.onBeforeCompile = (s, r) => { was(s, r); s.vertexShader = 'attribute vec3 aR; attribute vec2 aT; varying vec3 vRN;\n' + swap(s.vertexShader, 'vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vLPos = transformed;', 'vWPos = aR; vLPos = vec3(aR.x - aT.x, aR.y, aR.z - aT.y); vRN = normal;');
    s.fragmentShader = 'varying vec3 vRN;\n' + swap(s.fragmentShader, 'vec3 wn = normalize(inverseTransformDirection(normal, viewMatrix));', 'vec3 wn = normalize(vRN);'); };
  m.customProgramCacheKey = () => 'cityg25-ruin'; return m;
}

// Floor slabs inside a broken-into building: concrete on top, lighter ceiling below, cut away around the hero and the wall holes.
function interiorMaterial(holes, hero, holeCount) {
  const m = new THREE.MeshLambertMaterial({ color: 0x8a847b, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uHoles = holes;shader.uniforms.uHoleCount=holeCount; shader.uniforms.uHero = hero;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWPos; uniform vec3 uHero; uniform int uHoleCount; uniform vec4 uHoles[${MAX_HOLES}];`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (length(vWPos - uHero) < 4.0) discard; // never a slab across the hero's face
      for (int k = 0; k < ${MAX_HOLES}; k++) { if(k>=uHoleCount)break; vec4 hh = uHoles[k]; if (hh.w > 0.0 && length(vWPos - hh.xyz) < hh.w * 1.4) discard; }
      if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.86, 0.85, 0.82); // ceiling
      diffuseColor.rgb *= 0.75 + 0.25 * fract(sin(dot(floor(vWPos.xz / 1.2), vec2(12.9898, 78.233))) * 43758.5453); // floor tiles`);
  };
  m.customProgramCacheKey = () => 'interior';
  return m;
}

function flatMaterial() {
  return applyCurvature(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
}
function roadMaterial(){
 const m=flatMaterial(),curvature=m.onBeforeCompile;
 m.polygonOffset=true;m.polygonOffsetFactor=-.4;m.polygonOffsetUnits=-1;
 m.customProgramCacheKey=()=>'surface-road8';
 m.onBeforeCompile=(sh)=>{
  curvature(sh);
  sh.vertexShader='attribute vec4 aRoadPaint;varying vec4 vRoadPaint;varying vec2 streetXZ;\n'+sh.vertexShader.replace('#include <project_vertex>',`streetXZ=(modelMatrix*vec4(position,1.)).xz;vRoadPaint=aRoadPaint;
    #include <project_vertex>`);
  scanUniforms(sh);sh.fragmentShader=SCAN_GLSL+'varying vec4 vRoadPaint;varying vec2 streetXZ;vec2 rdB=vec2(0.);\nfloat rdH(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\nfloat rdN(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(rdH(i),rdH(i+vec2(1.,0.)),f.x),mix(rdH(i+vec2(0.,1.)),rdH(i+vec2(1.,1.)),f.x),f.y);}\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    if(uScan>.5){scanWoven(11,streetXZ,dFdx(streetXZ),dFdy(streetXZ));diffuseColor.rgb*=mix(vec3(1.),scC,.6);rdB=scN.xy;}
    vec2 grainGrid=streetXZ*20.;
    float grain=fract(sin(dot(floor(grainGrid),vec2(23.47,87.13)))*28657.619)-.5;
    float stipple=1.-smoothstep(.23,.95,max(fwidth(grainGrid.x),fwidth(grainGrid.y)));
    float asphaltPatch=.96+.035*sin(streetXZ.x*.13+sin(streetXZ.y*.17))+.033*cos(streetXZ.y*.21);
    diffuseColor.rgb*=asphaltPatch+.065*grain*stipple*(1.-uScan);
    // Worn asphalt: relaid utility cuts with tar edges, wandering cracks sealed and unsealed, wheel tracks, oil down the middle, manhole covers.
    {float px=max(fwidth(streetXZ.x),fwidth(streetXZ.y)),nr=1.-smoothstep(.015,.07,px),md=1.-smoothstep(.08,.5,px),big=rdN(streetXZ*.31)*.6+rdN(streetXZ*1.1)*.4;vec3 rc=diffuseColor.rgb;rc*=(.84+.32*big)*.60;
     if(vRoadPaint.w>.5&&md>0.){vec2 q=vRoadPaint.xy;float w=vRoadPaint.w,lane=abs(abs(q.x)-w*.45);rc*=1.+.07*(1.-smoothstep(.25,.7,abs(lane-.75)))*md;rc*=1.-.42*(1.-smoothstep(.0,1.1,w-abs(q.x)))*(.35+.65*rdN(q*vec2(2.,.5)))*md;rc*=1.-.13*(1.-smoothstep(.1,.55,lane))*(.5+rdN(q*vec2(1.,.15)))*md;
      vec2 cell=floor(vec2(q.x/2.6+40.,q.y/7.)),f=vec2(fract(q.x/2.6+40.),fract(q.y/7.));float pick=rdH(cell+3.3);if(pick>.78){vec2 a=vec2(.1+.2*rdH(cell),.12+.25*rdH(cell+5.)),b=vec2(.7+.25*rdH(cell+8.),.55+.4*rdH(cell+11.));vec2 e2=min(f-a,b-f)*vec2(2.6,7.);float e=min(e2.x,e2.y);if(e>0.)rc*=mix(1.,pick>.9?.62:1.34,md);rc*=1.-(.5-.28*uScan)*(1.-smoothstep(.02,.055,abs(e)))*md;}
      vec2 mc=vec2(floor(q.y/31.),7.);float mx=(rdH(mc)-.5)*w,my=(floor(q.y/31.)+.2+.6*rdH(mc+2.))*31.,mr=length(q-vec2(mx,my));if(mr<.42){float tread=step(.5,fract(q.x*9.))*step(.5,fract(q.y*9.));rc=vec3(.062,.06,.058)*(1.+.7*tread*nr);if(mr>.36)rc*=.55;}}
     vec2 wv=streetXZ*vec2(1.,1.)+(vec2(rdN(streetXZ*2.3),rdN(streetXZ*2.3+17.))-.5)*.8+(vec2(rdN(streetXZ*7.),rdN(streetXZ*7.+31.))-.5)*.22;vec2 wc=floor(wv/2.3),wf=wv/2.3-wc;float d1=9.,d2=9.;for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){vec2 o=vec2(float(i),float(j)),cp=o+vec2(rdH(wc+o),rdH(wc+o+47.))-wf;float dd=dot(cp,cp);if(dd<d1){d2=d1;d1=dd;}else if(dd<d2)d2=dd;} // cracked into plates, only where the surface is tired
     float ed=sqrt(d2)-sqrt(d1),tired=smoothstep(.48,.66,rdN(streetXZ*.11+3.)*.65+rdN(streetXZ*.5)*.35);rc*=1.-(.5-.24*uScan)*(1.-smoothstep(.004,.014+px*.4,ed))*tired*nr*(1.-uScan*.6*step(.5,rdH(wc+3.)));rc*=mix(vec3(.94,.90,.84),vec3(.70,.675,.64),uScan)*(1.-.10*smoothstep(.6,.85,rdN(streetXZ*2.6+90.)*.7+rdN(streetXZ*9.)*.3)*md);diffuseColor.rgb=rc;}
    float code=floor(vRoadPaint.z+.0001), halfW=vRoadPaint.w, across=vRoadPaint.x;
    float family=floor(max(0.,code-1.)/4.);
    float kind=code<.5?0.:mod(code-1.,4.)+1.;
    float footprint=max(.014,fwidth(across));
    float dashAA=clamp(fwidth(vRoadPaint.y),.01,2.);
    float span=family==1.?6.:family==2.?12.:family==3.?10.:13.;
    float size=family==1.?1.:family>=2.?1.5:3.2;
    float dash=1.-smoothstep(size-dashAA,size+dashAA,abs(mod(vRoadPaint.y,span)-span*.5));
    float clarity=(1.-smoothstep(.16,.72,footprint))*(uScan>.5?.72+.28*smoothstep(.35,.6,scN.z+scV(streetXZ*3.)*.4-.1):1.);
    float slots=max(2.,floor(fract(vRoadPaint.z+.0001)*10.+.25));
    float laneW=max(.8,(2.*halfW-1.7)/slots);
    float divider=abs(mod(across+halfW-.85+laneW*.5,laneW)-laneW*.5);
    float dist=kind==3.?divider:abs(across);
    float center=(1.-smoothstep(.062,.062+footprint,dist))*dash*clarity;
    center*=step(.5,kind)*step(kind,3.)*step(abs(across),halfW-1.4);
    float edge=(1.-smoothstep(.060,.060+footprint,abs(abs(across)-halfW+.34)))*max(step(2.5,kind),step(3.5,family))*clarity;
    vec3 stripe=kind==1.?vec3(.72,.48,.095):vec3(.71,.73,.72);
    diffuseColor.rgb=mix(diffuseColor.rgb,stripe,center*.88);
    float yellowEdge=family==4.?1.:family==5.?1.-step(0.,across):family==6.?step(0.,across):0.;
    vec3 edgeStripe=mix(vec3(.74,.75,.73),vec3(.78,.54,.09),yellowEdge);
    diffuseColor.rgb=mix(diffuseColor.rgb,edgeStripe,edge*.88);`).replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n if(uScan>.5)normal=normalize(normal+(viewMatrix*vec4(rdB.x,0.,rdB.y,0.)).xyz*1.1);\n gRough=mix(.62+.16*(1.-scN.z)*uScan,.20,uLampK.y*.85);');
 };
 return m;
}

function concat(parts) {
  let nv = 0, ni = 0, nr = 0;
  for (const p of parts) { nv += p.pos.length; ni += p.idx ? p.idx.length : 0; nr += p.ranges ? p.ranges.length : 0; }
  const pos = new Float32Array(nv), col = new Uint8Array(nv), idx = new Uint32Array(ni), ranges = new Uint32Array(nr), hasBH = parts.every((p) => p.bh), bh = hasBH ? new Float32Array(nv) : null, wl = parts.every((p) => p.wl) ? new Uint16Array(nv / 3 * 4) : null;
  let vo = 0, io = 0, ro = 0;
  for (const p of parts) {
    pos.set(p.pos, vo); col.set(p.col, vo); if (bh) bh.set(p.bh, vo); if (wl) wl.set(p.wl, vo / 3 * 4);
    if (p.idx) { for (let k = 0; k < p.idx.length; k++) idx[io + k] = p.idx[k] + vo / 3; }
    if (p.ranges) { for (let k = 0; k < p.ranges.length; k += 2) { ranges[ro + k] = p.ranges[k] + io; ranges[ro + k + 1] = p.ranges[k + 1]; } ro += p.ranges.length; }
    vo += p.pos.length; io += p.idx ? p.idx.length : 0;
  }
  return { pos, col, idx, ranges, bh, wl };
}

/** Join non-indexed flat-polygon geometries (every typed-array attribute they share). */
function joinFlat(parts) {
  if (!parts.length) return null; if (parts.length === 1) return parts[0];
  const out = {};
  for (const k of Object.keys(parts[0])) {
    const v = parts[0][k]; if (!ArrayBuffer.isView(v)) { out[k] = v; continue; }
    if (!parts.every((p) => ArrayBuffer.isView(p[k]))) continue;
    const n = parts.reduce((s, p) => s + p[k].length, 0), arr = new v.constructor(n); let o = 0;
    for (const p of parts) { arr.set(p[k], o); o += p[k].length; }
    out[k] = arr;
  }
  return out;
}

/** Join indexed geometries: attributes end to end, indices shifted past the vertices before them. */
function joinIndexed(parts) {
  const out = joinFlat(parts.map(({ idx, ...rest }) => rest)) || {}; let total = 0, n = 0;
  for (const p of parts) n += p.idx.length;
  const idx = new (n > 65535 * 3 || parts.some((p) => p.idx instanceof Uint32Array) ? Uint32Array : parts[0].idx.constructor)(n); let o = 0;
  for (const p of parts) { for (let i = 0; i < p.idx.length; i++) idx[o + i] = p.idx[i] + total; o += p.idx.length; total += p.pos.length / 3; }
  if (total > 65535 && !(idx instanceof Uint32Array)) { out.idx = Uint32Array.from(idx); return out; }
  out.idx = idx; return out;
}

export class City {
  constructor(scene, index, groundAt, nightUniform, water = null) {
    this.scene = scene; this.index = index; this.groundAt = groundAt;
    this.group = new THREE.Group(); scene.add(this.group);
    this.xray = { value: new THREE.Vector4(0, 0, 0, 0) }; // xyz = centre, w = radius (0 = off)
    this.holes = { value: Array.from({ length: MAX_HOLES }, () => new THREE.Vector4(0, 0, 0, 0)) }; this.holeN = 0;this.holeCount={value:0};
    this.sharedNight = nightUniform; this.matB = buildingMaterial(nightUniform, this.xray, this.holes,this.holeCount);
    this.matF = groundDetail(flatMaterial());
    this.matRoad=cutGround(roadMaterial());
    if (water) {
      this.matWater = flatMaterial();
      this.matWater.userData.water = water;
      animateWater(this.matWater, false, water.lowPower);
    }
    this.hero = { value: new THREE.Vector3(0, -1e6, 0) };
    this.matI = interiorMaterial(this.holes, this.hero,this.holeCount);
    this.interiors = new Map(); // building id -> mesh of real floor slabs (buildings the hero broke into)
    this.falling = [];          // buildings coming down right now
    this.rubble = new Map();    // building id -> rubble mound mesh
    this.matR = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.recs = new Map();  // tile key -> {key, tile, blk, b:{x0,z0,x1,z1,cx,cz,r}, segs, roadY, cell, task}
    this.active = true;this.meshWorker=new CityMeshClient();
    this.stats = { cells: 0, tris: 0 }; this.renderVersion=0;
  }

  setVisible(v) { this.group.visible = v; this.active = v; }

  /** A tile's data is indexed and ready to draw. b: its local bounds. */
  addTile(key, tile, blk, b) {
    const a = tile.arrays, segs = [];
    for (let p = 0; p + 1 < a.r_vstart.length; p++) for (let v = a.r_vstart[p]; v + 1 < a.r_vstart[p + 1]; v++) segs.push(v);
    const rec = { key, tile, blk, b, segs, cell: null, task: null, due: true }, city = this; let y = null, br = null; // decks are worked out when first needed, and again only when the ground under them has settled
    Object.defineProperties(rec, { roadY: { get() { if (rec.due) city._decks(rec); return y; }, set(v) { y = v; } }, bridges: { get() { return br; }, set(v) { br = v; } } });
    this.removeTile(key);
    this.recs.set(key, rec);
    return rec;
  }
  replaceRoads(key){const r=this.recs.get(key);if(!r)return;const a=r.tile.arrays,segs=[];for(let p=0;p+1<a.r_vstart.length;p++)for(let v=a.r_vstart[p];v+1<a.r_vstart[p+1];v++)segs.push(v);r.segs=segs;r.task=null;this.markDirty(key);}
  /** Rebuild a tile's cell (its ground changed); the old cell stays on screen until the new one is ready. */
  markDirty(key) { const r = this.recs.get(key); if (!r) return; r.due = true; r.dirty = true; }
  /** Only the houses changed (their style, or a surveyed shape): build new walls and keep the block's roads, parks and water as they stand. */
  markWalls(key) { const r = this.recs.get(key); if (r) r.walls = true; }
  _keepGround(cell, old) {
    for (const k of ['roads', 'bridgeWalls', 'worksMesh', 'waterMesh', 'parks']) { const v = old[k]; if (!v) continue; for (const m of [].concat(v)) cell.group.add(m); cell[k] = v; old[k] = null; }
    for (const k of ['works', 'solids', 'wires', 'piers']) if (old[k]) cell[k] = old[k];
  }
  /** Bridge decks of a tile, solved together with the tiles around it. */
  _decks(rec) {
    rec.due = false;
    if (!rec.tile.arrays.r_flag?.includes(1) || !this.frame) { rec.bridges = []; rec.roadY = roadYFor(rec.tile.arrays, this.groundAt); return; }
    this.known ??= new KnownBridges(); rec.known = knownFor(this.known, this.frame, rec.b, this.groundAt); rec.noPier = spanClear(rec.known);
    for (const r of layDecks(rec, [...this.recs.values()], this.groundAt, rec.known).moved) if (r.cell || r.task) r.dirty = true;
  }
  removeTile(key) {
    const r = this.recs.get(key); if (!r) return;
    for (const i of [...this.rubble.keys()]) if (i >= r.blk.start && i < r.blk.start + r.blk.n) this._dropRubble(i);
    this.falling = this.falling.filter((f) => { const own = f.i >= r.blk.start && f.i < r.blk.start + r.blk.n; if (own && f.mesh) { this.group.remove(f.mesh); f.mesh.geometry.dispose(); } return !own; });
    this._dropCell(r); r.task = null; this.recs.delete(key);
  }
  clear() { this._leave(true); this.meshWorker?.reset();for (const f of this.falling) if (f.mesh) { this.group.remove(f.mesh); f.mesh.geometry.dispose(); } this.falling = []; for (const i of [...this.rubble.keys()]) this._dropRubble(i); for (const i of [...this.interiors.keys()]) this._dropInterior(i); for (const k of [...this.recs.keys()]) this.removeTile(k); for (const v of this.holes.value) v.set(0, 0, 0, 0); this.holeN = 0;this.holeCount.value=0; }
  /** Give building i real floors (one slab per 3.4 m storey), so breaking in means flying between storeys, not into an empty shell. */
  showInterior(i) {
    const I = this.index;
    if (this.interiors.has(i) || !I.valid[i]) return;
    const o = I.vo[i], n = I.vn[i], ring = [];
    for (let k = 0; k < n; k++) ring.push(I.xz[2 * (o + k)], I.xz[2 * (o + k) + 1]);
    const offsets=[];for(const r of I.courtyards?.get(i)??[]){offsets.push(ring.length/2);ring.push(...r);}
    const tri = earcut(ring, offsets, 2); if (!tri.length) return;
    const levels = Math.max(0, Math.min(160, Math.floor(((I.exact?.has(i)?I.base[i]+I.exact.get(i).eave:I.roofPlans?.get(i)?.eave??I.top[i]) - I.base[i] - 1) / STOREY)));
    const pos = new Float32Array(tri.length * 3 * levels), cx = (I.bb[4 * i] + I.bb[4 * i + 2]) / 2, cz = (I.bb[4 * i + 1] + I.bb[4 * i + 3]) / 2;
    let q = 0;
    for (let L = 1; L <= levels; L++) {
      const y = I.base[i] + L * STOREY;
      for (let t = 0; t < tri.length; t += 3) for (const k of [tri[t], tri[t + 2], tri[t + 1]]) { pos[q++] = ring[2 * k] - cx; pos[q++] = y; pos[q++] = ring[2 * k + 1] - cz; }
    }
    if (!levels) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.matI); m.position.set(cx, 0, cz); m.matrixAutoUpdate = false; m.updateMatrix(); m.frustumCulled = false;
    this.group.add(m); this.interiors.set(i, m);
    if (this.interiors.size > MAX_INTERIORS) { const [first] = this.interiors.keys(); this._dropInterior(first); }
  }
  _dropInterior(i) { const m = this.interiors.get(i); if (!m) return; this.group.remove(m); m.geometry.dispose(); this.interiors.delete(i); }
  /** Keep interiors in step with the world: drop them when their building falls or its tile unloads. */
  tickInteriors(hx, hy, hz) {
    this.hero.value.set(hx, hy, hz);
    for (const i of [...this.interiors.keys()]) if (!this.index.alive[i] || !this.index.valid[i]) this._dropInterior(i);
  }

  /** Bring building i down: copy its triangles out of the merged cell mesh, hide it there, and let the copy fall. */
  collapse(i) {
    const I = this.index, rec = this._recOf(i), c = rec?.cell, k = c?.slot?.get(i);
    let mesh = null;
    if (k !== undefined && c.bMesh) {
      const src = c.bMesh.geometry, idx = src.index.array, s0 = c.ranges[2 * k], n = c.ranges[2 * k + 1];
      const P = src.attributes.position.array, C = src.attributes.color.array, pos = new Float32Array(n * 3), col = new Uint8Array(n * 3);
      for (let t = 0; t < n; t++) { const v = idx[s0 + t]; pos.set(P.subarray(3 * v, 3 * v + 3), 3 * t); col.set(C.subarray(3 * v, 3 * v + 3), 3 * t); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
      mesh = new THREE.Mesh(g, c.bMesh.material); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.userData.off = c.bMesh.position.clone();
      this.group.add(mesh);
    }
    this.hide(i); this._dropInterior(i);
    const b = 4 * i, h = I.top[i] - I.base[i], a = hashI(i) * Math.PI * 2;
    this.falling.push({ i, mesh, t: 0, T: Math.min(7, 2.2 + h / 55), bot: I.bot[i], cx: (I.bb[b] + I.bb[b + 2]) / 2, cz: (I.bb[b + 1] + I.bb[b + 3]) / 2, r: Math.max(I.bb[b + 2] - I.bb[b], I.bb[b + 3] - I.bb[b + 1]) / 2, h, ax: Math.cos(a), az: Math.sin(a) });
  }
  /** Advance falling buildings: crush from the top with gravity-like speed-up and a slight lean, dust at the base, then rubble. */
  tickCollapses(dt, fx) {
    const M = this._cm || (this._cm = { m: new THREE.Matrix4(), t: new THREE.Matrix4(), r: new THREE.Matrix4(), s: new THREE.Matrix4(), v: new THREE.Vector3() });
    for (const f of this.falling) {
      f.t += dt; const u = Math.min(1, f.t / f.T), e = u * u;
      if (f.mesh) {
        const o = f.mesh.userData.off;
        M.v.set(f.az, 0, -f.ax);
        M.m.makeTranslation(o.x + f.ax * e * f.r * 0.3, f.bot, o.z + f.az * e * f.r * 0.3); // pivot at the base, drifting a little as it goes
        M.r.makeRotationAxis(M.v, 0.16 * e); M.s.makeScale(1, Math.max(0.02, 1 - 0.98 * e), 1); M.t.makeTranslation(0, -f.bot, 0);
        f.mesh.matrix.copy(M.m).multiply(M.r).multiply(M.s).multiply(M.t);
      }
      if (fx && Math.random() < dt * 30) fx.emit('dust', [f.cx + (Math.random() - 0.5) * f.r * 2, f.bot + 2 + f.h * (1 - e) * Math.random() * 0.3, f.cz + (Math.random() - 0.5) * f.r * 2], 3 + Math.round(f.r / 6), [0, 3 + 4 * e, 0], 4 + f.r * 0.4);
      if (u >= 1) {
        f.done = true;
        if (f.mesh) { this.group.remove(f.mesh); f.mesh.geometry.dispose(); }
        fx?.emit('dust', [f.cx, f.bot + 3, f.cz], 40 + Math.round(f.r), [0, 6, 0], 10 + f.r); // the final plume
        this.addRubble(f.i);
      }
    }
    if (this.falling.some((f) => f.done)) this.falling = this.falling.filter((f) => !f.done);
  }
  addRubble(i) {
    if (this.rubble.has(i) || !this.index.valid[i]) return;
    const { geo, cx, cz } = rubbleGeometry(this.index, i), m = new THREE.Mesh(geo, this.matR);
    m.position.set(cx, 0, cz); m.matrixAutoUpdate = false; m.updateMatrix(); this.group.add(m); this.rubble.set(i, m);
  }
  _dropRubble(i) { const m = this.rubble.get(i); if (!m) return; this.group.remove(m); m.geometry.dispose(); this.rubble.delete(i); }

  /** Punch a round hole (radius r) at a point on a wall. The oldest hole closes when there are more than MAX_HOLES. */
  holeAt(x, y, z) { for (const v of this.holes.value) if (v.w > 0 && (x - v.x) ** 2 + (y - v.y) ** 2 + (z - v.z) ** 2 < (v.w * 0.95) ** 2) return true; return false; }
  addHole(p, r) { this.holes.value[this.holeN++ % MAX_HOLES].set(p[0], p[1], p[2], r);this.holeCount.value=Math.min(MAX_HOLES,this.holeN); }

  *_build(rec, detail, hx=rec.b.cx,hz=rec.b.cz,preview=false) {
    preview=preview&&this.stats.cells===0;
    const { cx, cz, x0, z0, x1, z1, r } = rec.b, a = rec.tile.arrays, I = this.index;
    const all = []; for (let i = rec.blk.start; i < rec.blk.start + rec.blk.n; i++) if (I.valid[i]) all.push(i);
    const ids = detail === 0 || rec.key.endsWith(':est') ? all /* estimated homes have no stand-ins (world/suburbs.js) */ : all.filter((i) => { const b = 4 * i; return I.top[i] - I.bot[i] >= 36 || (I.bb[b + 2] - I.bb[b]) * (I.bb[b + 3] - I.bb[b + 1]) >= 1500; });
    const parts = [], districts = photoDistrictsForTile(this.frame, rec.b);
    if(preview)ids.sort((i,j)=>{const a=4*i,b=4*j;return Math.hypot((I.bb[a]+I.bb[a+2])*.5-hx,(I.bb[a+1]+I.bb[a+3])*.5-hz)-Math.hypot((I.bb[b]+I.bb[b+2])*.5-hx,(I.bb[b+1]+I.bb[b+3])*.5-hz)});
    const mk = (geo, mat, indexed,group) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(geo.pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(geo.col, 3, true));
      if (geo.roadPaint) g.setAttribute('aRoadPaint',new THREE.BufferAttribute(geo.roadPaint,4));
      if (geo.water) g.setAttribute('aWater', new THREE.BufferAttribute(geo.water, 3));
      if (geo.bh) g.setAttribute('aBH', new THREE.BufferAttribute(geo.bh, 3));
      if (geo.wl) g.setAttribute('aWL', new THREE.BufferAttribute(geo.wl, 4));
      if (indexed) g.setIndex(new THREE.BufferAttribute(geo.idx, 1));
      // Centred on what is really there: a town in the Andes stands thousands of metres above the sea.
      let lo = Infinity, hi = -Infinity; for (let i = 1; i < geo.pos.length; i += 3) { const y = geo.pos[i]; if (y < lo) lo = y; if (y > hi) hi = y; }
      if (!(hi >= lo)) lo = hi = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (lo + hi) / 2, 0), Math.hypot(r, (hi - lo) / 2));
      const m = new THREE.Mesh(g, mat);
      m.position.set(cx, 0, cz); m.matrixAutoUpdate = false; m.updateMatrix();
      m.receiveShadow = true; m.castShadow = mat === this.matB && detail === 0; // near buildings throw real shadows
      group.add(m);
      return m;
    };
    const buildingCell=(bgeo,list,isPreview=false)=>{
      const group=new THREE.Group(),cell={detail,group,ranges:null,slot:null,orig:null,bMesh:null,preview:isPreview};
      if(bgeo&&bgeo.idx.length){if(isPreview)bgeo={...bgeo,idx:bgeo.idx.slice()};cell.bMesh=mk(bgeo,this.matB,true,group);cell.ranges=bgeo.ranges;cell.slot=new Map(list.map((id,k)=>[id,k]));}
      return cell;
    };
    const batch=PC_FAST?160:350,opts={cx,cz,frame:this.frame,districts};
    let bgeo=null,ticket=null,first=0;
    // Launch exact building geometry on another CPU core while the renderer
    // continues streaming roads and terrain. Small test/standalone cells
    // retain the original synchronous generator.
    if(!this.forceLocal&&ids.length>=160&&this.meshWorker?.ok){
      while(this.meshWorker.ok&&!this.meshWorker.available)yield {wait:true};
      if(this.meshWorker.ok){ticket=this.meshWorker.build(I,rec.blk,ids,opts);if(rec.task)rec.task.workerTicket=ticket;}
    }
    if(preview&&ids.length>batch){
      const p=buildBuildings(I,ids.slice(0,batch),opts);parts.push(p);first=batch;
      yield {phase:'preview',cell:buildingCell(p,ids.slice(0,batch),true)};
    }
    if(ticket){while(!ticket.done)yield {wait:true};if(!ticket.error)bgeo=ticket.geo;}
    if(!bgeo){for(let s=first;s<ids.length;s+=48){parts.push(buildBuildings(I,ids.slice(s,s+48),opts));yield 'buildings';} // on this thread: a few houses at a time
      bgeo=parts.length?concat(parts):null;}
    const cell=buildingCell(bgeo,ids),group=cell.group;
    const mesh=(geo,mat,indexed)=>mk(geo,mat,indexed,group);
    if(rec.task?.walls){const old=rec.cell;if(old&&old!==cell&&old.detail===detail&&!old.preview){this._keepGround(cell,old);return cell;}}
    yield {phase:'mesh',cell};
    const shared=detail===0?planarGround(NEAR_SURFACE_STEP,this.groundAt):null; // the ground under this block, looked up once for its roads, parks and water
    if(rec.segs.length){
      if(rec.due)this._decks(rec);
      const ll=rec.b.ll??{south:rec.tile.origin?.lat??0,north:rec.tile.origin?.lat??0,west:rec.tile.origin?.lon??0,east:rec.tile.origin?.lon??0};
      const region=regionAt((ll.north+ll.south)/2,(ll.west+ll.east)/2);
      // near blocks: roads in strips, a strip per frame (each strip clips the same roads to its own slice)
      const rStrips = detail === 0 ? (PC_FAST?12:8) : 1, ordered=orderedRoadSegments(a,rec.segs), rw = (rec.b.x1 - rec.b.x0) / rStrips, rparts = new Array(rStrips),temp=[];
      const strips=Array.from({length:rStrips},(_,k)=>k);
      if(PC_FAST)strips.sort((i,j)=>Math.abs(rec.b.x0+(i+.5)*rw-hx)-Math.abs(rec.b.x0+(j+.5)*rw-hx));
      for (const k of strips) {
        const bx0 = rec.b.x0 + k * rw, bounds = rStrips === 1 ? rec.b : { ...rec.b, x0: bx0, x1: k === rStrips - 1 ? rec.b.x1 : bx0 + rw };
        const part=rparts[k]=yield* ribbonSteps(a,rec.segs,{shared,cx,cz,countryId:region.id,groundAt:this.groundAt,roadY:rec.roadY,detail,bridgeBedAt:this.bridgeBedAt,noPier:rec.noPier,surfaceStep:detail===0?NEAR_SURFACE_STEP:0,bounds,ordered});
        // Publish the real road strips close to the hero immediately rather
        // than holding every street until the final merge. The final merged
        // mesh replaces these temporary visuals, not the collision data.
        if(PC_FAST&&rStrips>1&&rec.cell===cell){
          if(part.idx.length)temp.push(mesh(part,this.matRoad,true));
          if(part.deck.idx.length)temp.push(mesh(part.deck,this.matF,true));
          cell.roadPreview=true;
        }
        if (rStrips > 1) yield 'roads';
      }
      for(const m of temp){group.remove(m);m.geometry.dispose();}cell.roadPreview=false;
      const rg = rparts.length === 1 ? rparts[0] : { ...joinIndexed(rparts), deck: joinIndexed(rparts.map((r) => r.deck)) };
      cell.piers=rparts.flatMap((r)=>r.piers); if(rg.idx.length)cell.roads=mesh(rg,this.matRoad,true);
      if(rg.deck.idx.length)cell.bridgeWalls=mesh(rg.deck,this.matF,true);
      if (rec.known?.length && rec.bridges?.length) { const w = tileWorks(rec, this.groundAt, this.bridgeBedAt, (p) => halfWidth(a, p), detail === 0); cell.works = w.sites; cell.solids = w.solids; cell.wires = w.wires; if (w.idx.length) { const m = cell.worksMesh = mesh(w, this.matF, true); m.geometry.boundingSphere.radius += 1200; m.castShadow = detail === 0; } }
    }
    yield {phase:'roads',cell};
    const all2 = (prefix) => { const n = a[prefix + '_poly'].length - 1, o = []; for (let k = 0; k < n; k++) o.push(k); return o; };
    const pw = detail>0 ? [] : all2('p'),parkParts=[]; // real aerial photo underneath: its own grass, trees and sand beat flat colour
    for(let q=0;q<pw.length;q+=8){ // a few polygons at a time, each in strips: one big park draped at once stalled a frame
      for(let k=0;k<4;k++){
        const px0=x0+k*(x1-x0)/4, px1=k===3?x1:x0+(k+1)*(x1-x0)/4;
        const pg=yield* flatPolySteps(a,"p",pw.slice(q,q+8),{shared,cx,cz,x0:px0,z0,x1:px1,z1,groundAt:this.groundAt,lift:.016,flat:false,surfaceStep:NEAR_SURFACE_STEP});
        if(pg.pos.length)parkParts.push(pg);
        yield 'parks';
      }
    }
    const parks=joinFlat(parkParts);if(parks)cell.parks=[mesh(parks,this.matF,false)];
    yield 'parks-done';
    const ww = all2('w'); // draped, not flat: lakes and rivers inland sit well above sea level
    if (ww.length) {
      const waterAt = this.matWater ? (type, x, z, eastWest) => {
        if (!type) return this.legacyWater?.(x, z) ?? {type: WATER.LAKE};
        return { type, surfaceAt:type===WATER.RIVER?this.riverSurfaceAt:null, flow: type === WATER.RIVER ? nearestFlow(a.w_line, x, z) ?? (eastWest ? [1,0] : [0,1]) : null };
      } : null;
      // built in strips across the block, a strip per frame: one big harbour polygon draped at once froze the game for half a second
      const strips = detail === 0 ? 16 : 3, sw = (x1 - x0) / strips, parts = [];
      for (let k = 0; k < strips; k++) {
        const sx0 = x0 + k * sw, sx1 = k === strips - 1 ? x1 : sx0 + sw;
        const wg = yield* flatPolySteps(a, 'w', ww, { shared, cx, cz, x0: sx0, z0, x1: sx1, z1, groundAt: this.groundAt, lift: 0.19, maxEdge: detail === 0 ? 55 : 140, flat: false, waterAt, surfaceStep: detail === 0 ? NEAR_SURFACE_STEP : 0 });
        if (wg.pos.length) parts.push(wg);
        yield 'water';
      }
      const wg = joinFlat(parts);
      if (wg) cell.waterMesh = mesh(wg, this.matWater ?? this.matF, false);
    }
    return cell;
  }

  /** Real roof photos, nearest cells first and one or two at a time. A cell whose turn has not come, or whose photo failed, is asked again. */
  _roofQueue(hx, hz) {
    const now = performance.now(); if (!this.roofJob || this.ascentLoad || this.stabilityTier >= 2 || now < (this.roofT ?? 0) || (this.roofBusy ?? 0) >= (LOW_POWER ? 1 : 2)) return; this.roofT = now + 120;
    let best = null, bd = Infinity; for (const rec of this.recs.values()) { const c = rec.cell; if (rec.heldRoof && c?.bMesh) { this._putRoof(c, rec.heldRoof); rec.heldRoof = null; } if (c?.bMesh && rec.key.endsWith(':detail')) { const o = this.roofOver(rec.b.cx, rec.b.cz); if (o && c.wears !== o) { c.wears = o; this._wearRoof(c.bMesh, o); } } if (!c?.bMesh || (c.roofTex && !(c.roofFar && !c.detail)) || c.roofBusy || c.preview || rec.key.endsWith(':detail') || now < (c.roofWait ?? 0) || !this.aerialAt?.(rec.b.cx, rec.b.cz)) continue; const d = Math.hypot(rec.b.cx - hx, rec.b.cz - hz) + c.detail * 1500 + (c.roofTex ? 900 : 0); if (d < bd) { bd = d; best = rec; } }
    if (best) this._roofPhoto(best);
  }
  /** Lay the real photo of a cell on the roofs of its low buildings. */
  _roofPhoto(rec) {
    const c = rec.cell, { x0, z0, x1, z1 } = rec.b, S = Math.max(x1 - x0, z1 - z0); c.roofBusy = true; this.roofBusy = (this.roofBusy ?? 0) + 1;
    this.roofJob(x0, z0, S, c.detail).then((bitmap) => {
      if (this.ascentLoad) { bitmap?.close?.(); return; }
      if (!bitmap) { c.roofWait = performance.now() + 4000; return; }
      const now = rec.cell; if (!now?.bMesh || (now !== c && now.roofTex && !(now.roofFar && !c.detail))) { bitmap.close?.(); return; } // rebuilt while the photo was on its way: the new block wears it
      const from = now.roofTex ? { tex: now.roofTex } : null, tex = new THREE.Texture(bitmap); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.needsUpdate = true;
      this._putRoof(now, { tex, roof: { tex: { value: tex }, box: { value: new THREE.Vector4(x0, z0, S, 0) } }, fade: from ? 1 : 0, far: c.detail }); if (from) { from.tex.dispose(); from.tex.image?.close?.(); }
    }).catch(() => { c.roofWait = performance.now() + 45000; }).finally(() => { c.roofBusy = false; this.roofBusy--; }); // no photo: the drawn roofs stay
  }
  _putRoof(c, { tex, roof, fade, far }) { c.roofTex = tex; c.roof = roof; c.roofFade = fade; c.roofFar = far; this._wearRoof(c.bMesh, roof, () => { c.roof.box.value.w = c.roofFade = Math.min(1, c.roofFade + 0.04); }); }
  /** Give a mesh its own copy of the building material (the same compiled program), so each cell keeps its own photo: a shared one is only refreshed for the first mesh drawn. */
  _wearRoof(mesh, roof, tick) { const own = buildingMaterial(this.sharedNight, this.xray, this.holes, this.holeCount, roof); if (mesh.material !== this.matB) mesh.material.dispose(); mesh.material = own; if (tick) mesh.onBeforeRender = tick; }
  /** The roof photo already loaded over a spot: extra-detail cells share their parent's. */
  roofOver(x, z) { for (const r of this.recs.values()) { const c = r.cell, b = r.b; if (c?.roof && x >= b.x0 && x < b.x1 && z >= b.z0 && z < b.z1) return c.roof; } return null; }

  /** Take away blocks that were only waiting for their stand-ins. */
  _leave(all = false) { for (let k = (this.leaving?.length ?? 0) - 1; k >= 0; k--) { const L = this.leaving[k], age = performance.now() - L.at; if (all || age > 4000 || age > 120 && !this.standIns?.(L.b)) { this.leaving.splice(k, 1); this._dropCell(L); } } }
  _dropCell(rec) {
    if (rec.heldRoof) { rec.heldRoof.tex.dispose(); rec.heldRoof.tex.image?.close?.(); rec.heldRoof = null; }
    const c = rec.cell; if (!c) return;
    if (c.roofTex) { c.roof.tex.value = ROOF_NONE; c.roof.box.value.w = 0; c.roof = null; c.roofTex.dispose(); c.roofTex.image?.close?.(); c.roofTex = null; } // the shared slot must not keep a freed photo: drawing it again re-uploads it as a texture nothing frees (the phone leak)
    if (c.bMesh) { c.bMesh.onBeforeRender = () => {}; if (c.bMesh.material !== this.matB) { c.bMesh.material.dispose(); c.bMesh.material = this.matB; } }
    this.group.remove(c.group);
    c.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    rec.cell = null;this.stats.cells=Math.max(0,this.stats.cells-1); this.renderVersion++;
  }

  // First appearance can be progressive: building shells are visible
  // while the road, park and water generators continue. A replacement
  // keeps the previous completed mesh until the new one finishes.
  _publishCell(rec,cell){
    if(rec.cell===cell)return;
    const old=rec.cell,keep=old?.roofTex?{tex:old.roofTex,roof:old.roof,fade:old.roofFade,far:old.roofFar}:rec.heldRoof;if(old)old.roofTex=null;rec.heldRoof=null; // a rebuilt block keeps its roof photo: no second download, no flash of guessed roofs
    const first=!old||old.preview||old.detail!==cell.detail;if(old?.detail===0&&cell.detail===1&&old.bMesh&&this.standIns){for(const o of old.group.children)o.visible=o===old.bMesh;(this.leaving??=[]).push({cell:old,b:rec.b,at:performance.now()});rec.cell=null;}else this._dropCell(rec); /* the small houses stay until their stand-ins are up */rec.cell=cell;if(keep){if(cell.bMesh)this._putRoof(cell,keep);else rec.heldRoof=keep;}this.group.add(cell.group);
    this.stats.cells++;this.renderVersion++;this.onVisibleCell?.(rec,first);
    for(const id of cell.slot?cell.slot.keys():[])if(!this.index.alive[id]){
      this._hideIn(cell,id);
      if(!rec.quiet?.has(id)&&!this.falling.some(f=>f.i===id))this.addRubble(id);
    }
  }
  /** Build or refresh cells around (hx,hz) within the time budget. Returns the number of cells still being built. */
  update(hx, hz, budgetMs = 6) {
    if (!this.active) return 0;
    if (this.leaving?.length) this._leave();
    if (this.tooHigh) { for (const rec of this.recs.values()) { rec.task = null; if (rec.cell) { this._dropCell(rec); this.onHiddenCell?.(rec); break; } } return 0; } // one block a frame; they are built again on the way down
    budgetMs = slice(budgetMs, 1.5); const t0 = performance.now(); if (this.roofJob) this._roofQueue(hx, hz);
    const work = [];
    for (const rec of this.recs.values()) {
      const d = Math.hypot(rec.b.cx - hx, rec.b.cz - hz) - rec.b.r * 0.5;
      if (d > (this.farRadius??FAR) + (this.stabilityTier?400:1500)) { if (rec.cell) { this._dropCell(rec); this.onHiddenCell?.(rec); } rec.task = null; continue; }
      if (d > (this.farRadius??FAR)) continue;
      const near=this.nearRadius??NEAR, inside=this.stabilityTier&&hx>=rec.b.x0-100&&hx<=rec.b.x1+100&&hz>=rec.b.z0-100&&hz<=rec.b.z1+100;
      let detail = inside||d<near ? 0 : 1;
      const cur = rec.cell;
      if(cur?.parks?.length){const b=rec.b,v=!(this.hasAerial?.(Math.max(b.x0+1,Math.min(b.x1-1,hx)),Math.max(b.z0+1,Math.min(b.z1-1,hz)))||this.hasAerial?.(b.cx,b.cz));for(const m of cur.parks)m.visible=v;}
      if(cur&&!inside){if(cur.detail===0&&d<near+(this.stabilityTier?150:600))detail=0;if(cur.detail===1&&d>near-(this.stabilityTier?100:300))detail=1;}
      // Keep an in-progress same-detail reseat alive across frame budgets.
      // Cancelling it here left streets on the old coarse terrain indefinitely.
      if (cur && cur.detail === detail && !rec.dirty && !rec.walls && !rec.task) continue;
      if (!rec.task || rec.task.detail !== detail) { rec.task = { gen: this._build(rec, detail, hx,hz,PC_FAST&&!this.stats.cells&&!rec.cell), detail, walls: !!rec.walls && !rec.dirty && !!cur && cur.detail === detail && !cur.preview && (!rec.segs.length || !!cur.done) }; rec.dirty = rec.walls = false; }
      const playerCell=hx>=rec.b.x0&&hx<=rec.b.x1&&hz>=rec.b.z0&&hz<=rec.b.z1;
      const rank=PC_FAST?(playerCell&&(!cur?.bMesh||cur.preview||!cur.roads&&!cur.roadPreview)?0:d<300&&cur?.bMesh&&!cur.roads?1:!cur?.bMesh||cur.preview?2:!cur.roads?3:rec.task?4:5):0; // the streets around you before the houses far off
      work.push({rec,d,rank});
    }
    work.sort((a,b)=>a.rank-b.rank||a.d-b.d);
    for (const { rec } of work) {
      for (;;) {
        const r2 = rec.task.gen.next();
        if (r2.done) {
          r2.value.done=true;this._publishCell(rec,r2.value);
          delete rec.cell.stamp;this.onCell?.(rec);this.renderVersion++;rec.task=null;
          break;
        }
        if(r2.value?.wait)break;
        if(r2.value?.cell){
          if((!rec.cell||rec.cell.preview&&r2.value.phase==='mesh')&&r2.value.cell.group.children.length)this._publishCell(rec,r2.value.cell);
          if(rec.cell===r2.value.cell&&r2.value.phase==='roads'){
            delete rec.cell.stamp;this.renderVersion++;
          }
        }
        if (performance.now() - t0 > budgetMs) return work.length;
      }
    }
    let pending = 0; for (const r of this.recs.values()) if (r.task) pending++;
    return pending;
  }

  /** Build everything near (hx,hz) now (teleport / tests). */
  flush(hx,hz){
    this.forceLocal=true;
    try{for(const rec of this.recs.values())if(rec.task?.workerTicket&&!rec.task.workerTicket.done){rec.task=null;rec.dirty=true;}
      let n=1,g=0;while(n&&g++<400)n=this.update(hx,hz,1e9);
    }finally{this.forceLocal=false;}
  }

  /** Detail props must not render ahead of their supporting city mesh. */
  renderedBuilding(i) { return !!this._recOf(i)?.cell?.slot?.has(i); }
  renderedRoad(x,z) { for(const r of this.recs.values()) if(r.cell?.detail===0 && r.cell.roads && x>=r.b.x0 && x<=r.b.x1 && z>=r.b.z0 && z<=r.b.z1) return true;return false; }
  _recOf(i) { for (const r of this.recs.values()) if (i >= r.blk.start && i < r.blk.start + r.blk.n) return r; return null; }
  _hideIn(cell, i) {
    const k = cell.slot?.get(i);
    if (k === undefined) return;
    const idx = cell.bMesh.geometry.index;
    if (!cell.orig) cell.orig = idx.array.slice();
    const s = cell.ranges[2 * k], n = cell.ranges[2 * k + 1];
    idx.array.fill(0, s, s + n); idx.needsUpdate = true;
  }
  /** The mesh a building is drawn in (it changes when its block is rebuilt), and hiding only the picture of it: the building itself stays. */
  shows(i) { const c = this._recOf(i)?.cell; return !!c?.bMesh && !!c.slot?.has(i); }
  meshOf(i) { return this._recOf(i)?.cell?.bMesh ?? null; }
  veil(i) { const c = this._recOf(i)?.cell; if (c) this._hideIn(c, i); }
  /** A copy of the triangles building i is drawn with, or null while it has none. */
  trianglesOf(i) {
    const c = this._recOf(i)?.cell, k = c?.slot?.get(i); if (k === undefined || !c.bMesh) return null; const g = c.bMesh.geometry, idx = c.orig ?? g.index.array, s0 = c.ranges[2 * k], n = c.ranges[2 * k + 1]; if (!n) return null;
    const A = g.attributes, pick = (a, w, T) => { const o = new T(n * w); for (let t = 0; t < n; t++) { const v = idx[s0 + t] * w; for (let q = 0; q < w; q++) o[t * w + q] = a[v + q]; } return o; };
    return { n, off: c.bMesh.position, pos: pick(A.position.array, 3, Float32Array), col: pick(A.color.array, 3, Uint8Array), bh: pick(A.aBH.array, 3, Float32Array), wl: A.aWL ? pick(A.aWL.array, 4, Float32Array) : null };
  }
  /** Remove a building's mesh (its index range is collapsed to degenerate triangles). */
  hide(i, reveal = true) {
    this.index.kill(i); const r = this._recOf(i), c = r?.cell; if (c) this._hideIn(c, i);
    if (r && reveal) this.index.nest?.(i);
    if (r && reveal && this.index.nested?.size) for (const [k, l] of this.index.nested) if (this.index.alive[k] && l.includes(i)) { r.walls = true; break; } // what stood inside it shows its own walls again
  }
  show(i) {
    this.index.revive(i);
    const c = this._recOf(i)?.cell; const k = c?.slot?.get(i);
    if (k === undefined || !c.orig) return;
    const idx = c.bMesh.geometry.index;
    idx.array.set(c.orig.subarray(c.ranges[2 * k], c.ranges[2 * k] + c.ranges[2 * k + 1]), c.ranges[2 * k]); idx.needsUpdate = true;
  }
}
