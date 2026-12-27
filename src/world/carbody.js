// Car bodies as one smooth skin: cross-sections run from bumper to bumper, and the glass, lamps, grille and sills are areas of that same skin,
// so nothing is stuck on. Each shape comes from the model's own side profile in cars.js. Original designs; no real maker's styling.
import * as THREE from 'three';
import { TOUCH } from '../core/device.js';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const GLASS = [0.018, 0.03, 0.042], DARK = [0.05, 0.054, 0.062], CHROME = [0.42, 0.45, 0.48], LAMP = [0.36, 0.39, 0.43], TAIL = [0.5, 0.02, 0.025], AMBER = [0.72, 0.3, 0.04], WELL = [0.022, 0.022, 0.026];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
const BOXY = new Set(['bus', 'van', 'minibus', 'cityvan', 'armored', 'truck']);

/** Everything the skin needs to know about a model, read from its profile. */
export function layout(m) {
  const P = m.truck ? [...m.profile.slice(0, 5), [2.32, 2.58], [2.32, 0.55]] : m.profile, L = m.truck ? 2.32 : m.L, yb = P[0][1], sill = m.truck || m.bus ? yb * 0.8 : yb * 0.68, box = BOXY.has(m.id) || m.truck;
  let a = null, b = null; for (let k = 1; k + 1 < P.length; k++) { const [z, y] = P[k], [Z, Y] = P[k + 1]; if (!a && Y - y > 0.28 && Z > z) a = [P[k], P[k + 1]]; if (y - Y > 0.28 && Z > z && Y > yb + 0.3) b = [P[k], P[k + 1]]; }
  if (m.bus) a = [[0, 1.18], [0.02, 2.9]]; const top = Math.max(...P.map((p) => p[1])), cowl = a[0], front = a[1], back = b?.[0] ?? P.filter((p) => p[1] > top - 0.12).at(-1), deck = b?.[1] ?? [L, cowl[1] + (m.bus ? 0 : 0.05)];
  const line = P.slice(1, -1), raw = (z) => { for (let k = 0; k + 1 < line.length; k++) if (z >= line[k][0] && z <= line[k + 1][0] && line[k + 1][0] > line[k][0]) return mix(line[k][1], line[k + 1][1], (z - line[k][0]) / (line[k + 1][0] - line[k][0])); return z < line[0][0] ? line[0][1] : line.at(-1)[1]; };
  const R = m.bus ? 0.05 : 0.13, T = (z) => { let s = 0, w = 0; for (let i = -4; i <= 4; i++) { const k = 5 - Math.abs(i); s += raw(clamp(z + i * R / 4, 0, L)) * k; w += k; } const e = Math.min(z, L - z), r = box ? 0.12 : 0.16; return s / w - (e < r ? (box ? 0.07 : 0.06) * (1 - e / r) ** 2 : 0); };
  const belt = (z) => (z <= cowl[0] ? Math.min(T(z), mix(line[0][1], cowl[1], 1)) : z >= deck[0] ? Math.min(T(z), deck[1] + 0.02) : mix(cowl[1], deck[1], ((z - cowl[0]) / (deck[0] - cowl[0])) ** 1.2));
  return { L, sill, box, top, hatch: !b, cowl, front, back, deck, T, belt, bed: m.id === 'pickup' ? [deck[0] + 0.1, L - 0.1] : null, W: m.w / 2 };
}

/** axles: positions from the front bumper. wy: wheel centre height. lod 0 near, 1 far. Returns { shell, trim, side(y, z), lights, lay }. */
export function loftBody(m, axles, wy, lod = 0) {
  const S = layout(m), { L, sill, box, cowl, front, back, deck, T, belt, bed, W } = S, arch = m.wheel * 1.17, near = lod === 0;
  const plan = (z) => { const f = box ? 0.09 : 0.2, r = box ? 0.05 : 0.15, d = box ? 0.4 : 0.62, e = box ? 0.3 : 0.5; return W * (1 - (z < d ? f * (1 - z / d) ** 2.3 : 0) - (L - z < e ? r * (1 - (L - z) / e) ** 2.3 : 0)); };
  // half a cross-section, from the middle of the floor out, up the side, and over the roof
  const ring = (z) => { const w = plan(z), b = belt(z), g = Math.max(0, T(z) - b), t = box ? (m.bus ? 0.02 : 0.06) : 0.34, h = b - sill, up = ease(clamp(g / 0.22, 0, 1)), gw = Math.max(w * 0.5, w * (box ? 0.965 : 0.915) - t * g), inBed = bed && z > bed[0] && z < bed[1], c = box ? 0.012 : 0.03; let arc = -1; for (const a of axles) { const d = Math.abs(z - a); if (d < arch) arc = Math.max(arc, wy + Math.sqrt(arch * arch - d * d)); }
    const p = [[0, sill + 0.03], [w * 0.84, sill], [w * 0.965, sill + 0.05], [w * 0.995, sill + h * 0.34], [w, sill + h * 0.6], [w * 0.988, b - Math.min(0.1, h * 0.16)], [w * (box ? 0.985 : 0.945), b]];
    if (inBed) p.push([w * 0.9, b], [w * 0.885, b - 0.02], [w * 0.88, b - 0.44], [w * 0.5, b - 0.45], [0, b - 0.45]);
    else p.push([mix(w * 0.88, w * (box ? 0.972 : 0.925), up), b + 0.012], [mix(w * 0.76, gw, up), b + mix(0.022, g * 0.84, up)], [mix(w * 0.58, gw - 0.045, up), b + mix(0.032, g * 0.95, up)], [mix(w * 0.32, gw * 0.62, up), b + mix(0.042, g + c * 0.7, up)], [0, b + mix(0.047, g + c, up)]);
    if (arc > 0) for (let j = 0; j < 6; j++) { if (p[j][1] < arc) p[j] = [j < 2 ? p[j][0] : Math.max(p[j][0], w * 1.012), arc]; } return p; };
  const mid = mix(front[0], back[0], 0.5), pillars = m.bus ? Array.from({ length: 6 }, (_, i) => 1.7 + i * 1.62) : m.truck || m.id === 'van' ? [] : ['minibus', 'suv', 'wagon', 'patrol'].includes(m.id) ? [mix(front[0], back[0], 0.36), mix(front[0], back[0], 0.76)] : m.id === 'coupe' || m.id === 'pickup' ? [] : [mid + 0.08];
  const g0 = cowl[0] + (m.bus ? 0.3 : 0.16), g1 = m.bus ? L - 0.35 : Math.min(m.glass[1], m.truck ? 1.95 : (deck[0] < L - 0.05 ? deck[0] : L) - (box || deck[0] >= L - 0.05 ? 0.28 : 0.2)), q = 0.045;
  let zs = [0, 0.03, 0.1, 0.24, 0.46, cowl[0], front[0], back[0], deck[0], L - 0.4, L - 0.22, L - 0.1, L - 0.03, L]; if (near) zs.push(cowl[0] - 0.1, cowl[0] + 0.07, mix(cowl[0], front[0], 0.35), mix(cowl[0], front[0], 0.7), front[0] + 0.14, back[0] - 0.14, mix(back[0], deck[0], 0.35), mix(back[0], deck[0], 0.7), mix(0.46, cowl[0], 0.5)); zs.push(g0, g1); for (const p of pillars) zs.push(p - q, p + q); if (bed) zs.push(bed[0] - 0.01, bed[0] + 0.01, bed[1] - 0.01, bed[1] + 0.01);
  for (const a of axles) if (a < L) for (const k of near ? [-1, -0.92, -0.7, -0.38, 0, 0.38, 0.7, 0.92, 1] : [-1, -0.72, 0.72, 1]) zs.push(a + arch * k * 0.9999);
  zs = [...new Set(zs.map((z) => +clamp(z, 0, L).toFixed(4)))].sort((a, b) => a - b).filter((z, i, l) => i === 0 || z === L || (z - l[i - 1] > 0.008 && L - z > 0.008));
  const bands = near ? Array.from({ length: 11 }, (_, j) => [j, j + 1]) : [[1, 3], [3, 4], [4, 5], [5, 7], [7, 8], [8, 9], [9, 11]]; // far copies skip the finer steps
  const rings = zs.map(ring), pos = { shell: [], trim: [] }, tint = [], half = m.truck ? m.L / 2 : L / 2, zz = (z) => z - half;
  const face = (a, b, c, d, rgb) => { const t = rgb ? pos.trim : pos.shell; for (const v of [a, b, c, a, c, d]) t.push(...v); if (rgb) for (let i = 0; i < 6; i++) tint.push(...rgb); };
  const glassZ = (z) => z > g0 && z < g1 && !pillars.some((p) => Math.abs(z - p) < q), slopeF = (z) => z > cowl[0] + 0.02 && z < front[0] - 0.02, slopeB = (z) => !S.hatch && deck[0] - back[0] > 0.12 && z > back[0] + 0.03 && z < deck[0] - (deck[0] >= L - 0.05 ? 0.2 : 0.02);
  for (let i = 0; i + 1 < zs.length; i++) { const A = rings[i], B = rings[i + 1], z = (zs[i] + zs[i + 1]) / 2, za = zz(zs[i]), zb = zz(zs[i + 1]), g = T(z) - belt(z), inBed = bed && z > bed[0] - 0.01 && z < bed[1] + 0.01;
    for (const [j, J] of bands) { let c = null; if (j === 0) c = WELL; else if (j === 1) c = DARK; else if (j === 4 && z < 0.4 && !m.bus) c = LAMP; else if (j === 4 && L - z < 0.3 && !m.truck) c = TAIL; else if (g > 0.13 && j === 7 && glassZ(z)) c = GLASS; else if (g > 0.13 && j === 7 && z > g0 && z < g1) c = DARK; else if (j >= 9 && slopeF(z) && !m.bus) c = GLASS; else if (j >= 9 && slopeB(z) && !bed) c = GLASS; else if (inBed && j >= 8) c = DARK;
      if (A[j][0] === B[j][0] && A[j][1] === B[j][1] && A[J][1] === A[j][1] && B[J][1] === B[j][1] && A[J][0] === A[j][0]) continue;
      for (const s of [1, -1]) { const a = [s * A[j][0], A[j][1], za], b = [s * B[j][0], B[j][1], zb], d = [s * A[J][0], A[J][1], za], e = [s * B[J][0], B[J][1], zb]; if (s > 0) face(a, d, e, b, c); else face(a, b, e, d, c); } } }
  // the two ends, in bands across the car
  const lights = []; for (const [i, z, s, rear] of [[0, zz(0), 1, false], [rings.length - 1, zz(L), -1, true]]) { const R0 = rings[i], g = T(zs[i]) - belt(zs[i]); for (const [j, J] of bands) { if (!j) continue; const a = R0[j], b = R0[J]; if (Math.abs(b[1] - a[1]) < 1e-4) continue;
      const cut = near ? [-1, -0.62, -0.3, 0.3, 0.62, 1] : [-1, -0.62, 0.62, 1], N = cut.length - 1; for (let k = 0; k < N; k++) { const outer = k === 0 || k === N - 1, centre = near && k === 2; let c = null; if (j === 1) c = DARK; else if (!rear) { if (j === 4 && outer && !m.bus) c = LAMP; else if (j === 3 && !outer) c = DARK; else if (j === 4 && !outer && (m.id === 'pickup' || m.truck || m.id === 'armored')) c = DARK; else if (j === 2 && centre) c = DARK; else if (m.bus && j === 7) c = GLASS; else if (m.bus && j === 3 && outer) c = LAMP; }
        else { if (j === 4 && outer) c = TAIL; else if (j === 4 && ['hatch', 'suv', 'coupe'].includes(m.id)) c = TAIL.map((v) => v * 0.5); else if (j === 2 && !outer) c = DARK; else if (g > 0.2 && j === 7 && m.id !== 'van') c = GLASS; }
        const p = (r, u) => [r[0] * u, r[1], z], q1 = p(a, cut[k]), q2 = p(a, cut[k + 1]), q3 = p(b, cut[k + 1]), q4 = p(b, cut[k]); if (s > 0) face(q1, q4, q3, q2, c); else face(q1, q2, q3, q4, c); } }
    const lo = R0[m.bus && !rear ? 3 : 4], hi = R0[m.bus && !rear ? 4 : 5], lw = lo[0] * 0.36; for (const k of [-1, 1]) if (!(rear && m.truck)) lights.push({ x: k * lo[0] * 0.8, y: (lo[1] + hi[1]) / 2, z: z - s * 0.012, w: lw, h: Math.max(0.06, hi[1] - lo[1]) * 0.8, kind: rear ? 'rear' : 'front' }); }
  const finish = (p, crease) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return near ? toCreasedNormals(g, crease) : (g.computeVertexNormals(), toCreasedNormals(g, crease)); };
  const shell = finish(pos.shell, 0.62), trim = finish(pos.trim, 0.5); shell.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.shell.length).fill(1), 3)); trim.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  /** Half width of the body at a height and a distance from the front bumper. */
  const side = (y, z) => { const r = ring(z); for (let j = 1; j < 9; j++) if (r[j][1] <= y && r[j + 1][1] >= y) return mix(r[j][0], r[j + 1][0], (y - r[j][1]) / Math.max(1e-6, r[j + 1][1] - r[j][1])); return r[4][0]; };
  return { shell, trim, side, lights, lay: S, ring, zz, pillars };
}
export const indexed = (g) => mergeVertices(g, 1e-4);

/** Paint with a clear, glossy finish; glass that mirrors the sky; matt rubber and plastic. */
export function carMaterials() {
  const shell = new (TOUCH ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial)({ color: 0xffffff, vertexColors: true, metalness: 0.28, roughness: 0.26, envMapIntensity: 1 }), trim = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.1, roughness: 0.6, envMapIntensity: 1, side: THREE.DoubleSide });
  /* Two coats, as in a paint shop: flakes in the colour, and a hard clear lacquer over them. Full quality only; Low keeps one coat. */
  shell.userData.coat = (on) => { if (TOUCH) return; shell.clearcoat = on ? 1 : 0; shell.clearcoatRoughness = 0.035; shell.roughness = on ? 0.44 : 0.26; shell.needsUpdate = true; };
  if (!TOUCH) { shell.onBeforeCompile = (s) => { s.vertexShader = 'varying vec3 vFl;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFl = position;'); s.fragmentShader = 'varying vec3 vFl;\nvec3 flH(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }\n' + s.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>', `#include <clearcoat_normal_fragment_begin>
    { float px = max(length(dFdx(vFl)), length(dFdy(vFl))); normal = normalize(normal + (flH(floor(vFl * 420.)) - .5) * .34 * (1. - smoothstep(.0012, .006, px))); }`); }; shell.customProgramCacheKey = () => 'carpaint'; }
  trim.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
    { float lum_ = vColor.r + vColor.g + vColor.b; bool glass_ = vColor.b > vColor.r * 1.7 && lum_ < .2; if (glass_) roughnessFactor = .05; else if (lum_ > .9 && lum_ < 1.4 || (vColor.r > .3 && vColor.g < .1)) roughnessFactor = .18; }`); }; trim.customProgramCacheKey = () => 'cartrim'; return { shell, trim };
}
