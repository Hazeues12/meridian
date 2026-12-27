// Matte paint is not the whole of a surface: rough asphalt, dry sand, brick and snow all throw some of the sun back at a low angle, more when they are wet.
// The world's materials say how rough they are (gRough); the sun's glint then follows the same microfacet law as the car paint. Zero means off.
import { LOW_POWER } from '../core/device.js';
import * as THREE from 'three';
export const PBR_GLSL = `
float gRough = 0.; float gSpark = 0.;
vec3 sunGlint(vec3 N, vec3 V, vec3 L) { vec3 H = normalize(L + V); float a = max(.06, gRough * gRough), a2 = a * a, nh = max(0., dot(N, H)), nl = max(0., dot(N, L)), nv = max(.02, dot(N, V)), d = nh * nh * (a2 - 1.) + 1.;
  float D = a2 / (3.14159 * d * d), Vv = .5 / (nl * sqrt(nv * nv * (1. - a2) + a2) + nv * sqrt(nl * nl * (1. - a2) + a2) + 1e-4), F = .04 + .96 * pow(1. - max(0., dot(V, H)), 5.); return vec3(min(D * Vv * F, 3.) + gSpark); }
`;
const C = THREE.ShaderChunk, had = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
if (!C.lights_lambert_pars_fragment.includes(had)) throw Error('three.js changed its matte light');
C.lights_lambert_pars_fragment = PBR_GLSL + C.lights_lambert_pars_fragment.replace(had, had + (LOW_POWER ? '' : '\n if (gRough > 0.) reflectedLight.directDiffuse += irradiance * sunGlint(geometryNormal, geometryViewDir, directLight.direction);'));

/** Sand worked out from how wind builds it: ripples a hand apart with a steep lee side, broader swells under them, footprints and grains that catch the sun. p in metres. */
export const SAND_GLSL = `
float saH(vec2 p) { p = fract(p * vec2(.1031, .11369)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x * 7.31); }
float saN(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(saH(i), saH(i + vec2(1., 0.)), f.x), mix(saH(i + vec2(0., 1.)), saH(i + vec2(1., 1.)), f.x), f.y); }
float sandHeight(vec2 p, float fine) { vec2 w = vec2(.83, .56); vec2 q = p + (vec2(saN(p * .55), saN(p * .55 + 40.)) - .5) * 1.3 + (vec2(saN(p * 1.9 + 9.), saN(p * 1.9 + 60.)) - .5) * .28; float s = dot(q, w) / .19, t = fract(s), ridge = t < .68 ? t / .68 : (1. - t) / .32; ridge = ridge * ridge * (3. - 2. * ridge);
  float keep = smoothstep(.34, .62, saN(p * .16 + 5.) * .7 + saN(p * .6) * .3); return ridge * .012 * fine * keep + saN(p * .9) * .05 + saN(p * 2.6 + 3.) * .02 + (saN(p * 14.) - .5) * .006 * fine; }
float sandPrints(vec2 p) { vec2 g = p / 1.4, c = floor(g); float h = saH(c); if (h < .62) return 0.; vec2 d = (fract(g) - .5 - (vec2(saH(c + 3.), saH(c + 8.)) - .5) * .5) * 1.4; float a = saH(c + 5.) * 6.28; d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d; d.x += d.y * d.y * 1.6; float r = length(d / vec2(.052 + .018 * smoothstep(-.1, .12, d.y), .15)) + (saN(p * 26.) - .5) * .28; return -.017 * (1. - smoothstep(.35, 1.05, r)) + .0045 * smoothstep(.85, 1.15, r) * (1. - smoothstep(1.15, 1.7, r)); }
/** xy: slope; z: hollows darker than crests. */
vec3 sandShape(vec2 p, float fine) { const float e = .012; float h = sandHeight(p, fine) + sandPrints(p) * fine, x = sandHeight(p + vec2(e, 0.), fine) + sandPrints(p + vec2(e, 0.)) * fine, y = sandHeight(p + vec2(0., e), fine) + sandPrints(p + vec2(0., e)) * fine; return vec3((h - x) / e, (h - y) / e, h); }
/** Single grains turned just right: they flash as you move. */
float grains(vec2 p, vec3 V, vec3 L, float cell) { vec2 c = floor(p / cell); float a = saH(c), b = saH(c + 17.); vec3 n = normalize(vec3((a - .5) * 1.6, 1., (b - .5) * 1.6)); return pow(max(0., dot(n, normalize(V + L))), 420.) * step(.82, saH(c + 31.)); }
`;
