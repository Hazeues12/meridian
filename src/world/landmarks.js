// Famous landmarks around the world, at their real places and roughly their real sizes, built from parts that can
// be broken. Each part goes into the building index, so flying into it, heat vision, smashes and thrown cars all
// damage it the same way as any building, and it breaks into real physics blocks. Parts stacked on a part that
// collapses lose their support and come down too, so knocking out the base of a tower brings the top down with it.
// Destroyed parts are remembered; crews rebuild a landmark a week (real time) after it falls.
import * as THREE from 'three';
import {sourceLandmarks} from './landmark-source-models.js';
import { LIBERTY } from '../data/liberty.js';
import {landmarkSite,replacesFootprint} from './landmark-site.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addDetail, hooverParts, neuschwansteinParts, azadiParts, eyeParts } from './landmark-detail.js';

const B = (x, z, w, d, y0, y1, c, rot = 0) => ({ s: 'box', x, z, w, d, y0, y1, c, rot });
const BL = (...a) => ({ ...B(...a), lat: true }); // an open iron lattice: you see through it
const CY = (x, z, r, y0, y1, c, r2 = r) => ({ s: 'cyl', x, z, r, r2, y0, y1, c });
const CO = (x, z, r, y0, y1, c) => ({ s: 'cyl', x, z, r, r2: Math.max(0.15, r * 0.06), y0, y1, c });
const DO = (x, z, r, y0, y1, c) => ({ s: 'dome', x, z, r, y0, y1, c });
const PY = (x, z, w, y0, y1, c) => ({ s: 'pyr', x, z, w, y0, y1, c });
const ring = (n, a, b, w, y0, y1, c, skip = () => false) => { const out = []; for (let i = 0; i < n; i++) { if (skip(i)) continue; const t = (i / n) * 2 * Math.PI, x = Math.cos(t) * a, z = Math.sin(t) * b, seg = (2 * Math.PI * Math.sqrt((a * a + b * b) / 2)) / n; out.push(B(x, z, seg * 1.02, w, y0, y1, c, -Math.atan2(b * Math.cos(t), -a * Math.sin(t)))); } return out; };

function lattice(c1, c2 = c1, H = 330) { // Eiffel-type iron tower: legs, platforms, a tapering mast
  const k = H / 330, P = [];
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) P.push(BL(sx * 50 * k, sz * 50 * k, 26 * k, 26 * k, 0, 57 * k, c1));
  P.push(B(0, 0, 125 * k, 125 * k, 57 * k, 63 * k, c2));
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) P.push(BL(sx * 28 * k, sz * 28 * k, 16 * k, 16 * k, 63 * k, 115 * k, c1));
  P.push(B(0, 0, 70 * k, 70 * k, 115 * k, 119 * k, c2), BL(0, 0, 30 * k, 30 * k, 119 * k, 200 * k, c1), BL(0, 0, 18 * k, 18 * k, 200 * k, 276 * k, c2), BL(0, 0, 7 * k, 7 * k, 276 * k, 300 * k, c1), CO(0, 0, 2.5 * k, 300 * k, 330 * k, c2));
  return P;
}
const tiers = (rs, c, h0 = 0) => { const P = []; let y = h0; for (const [r, h] of rs) { P.push(CY(0, 0, r, y, y + h, c, r * 0.97)); y += h; } return P; };

/** The steel arch of Sydney Harbour Bridge: two trussed ribs 30 m apart and 503 m long, the top chord 134 m above the water, the road hung underneath. */
function harbourArch() {
  const P = [], c = 0x59616a, n = 28, H = 251.5, X = 15, top = (z) => 134 - 66 * (z / H) ** 2, low = (z) => 116 - 108 * (z / H) ** 2;
  for (let k = 0; k < n; k += 2) { const z0 = -H + k * 2 * H / n, z1 = z0 + 4 * H / n, zm = (z0 + z1) / 2, decor = [];
    for (const x of [-X, X]) for (const [a, b] of [[z0, zm], [zm, z1]]) { decor.push({ t: 'beam', a: [x, top(a), a], b: [x, top(b), b], w: 2.2, c }, { t: 'beam', a: [x, low(a), a], b: [x, low(b), b], w: 2.6, c }, { t: 'beam', a: [x, low(a), a], b: [x, top(a), a], w: 1.3, c }, { t: 'beam', a: a < 0 ? [x, top(a), a] : [x, low(a), a], b: a < 0 ? [x, low(b), b] : [x, top(b), b], w: 1.2, c }); if (low(a) > 62) decor.push({ t: 'beam', a: [x, 54, a], b: [x, low(a), a], w: 0.7, c }); }
    for (const a of [z0, zm]) { decor.push({ t: 'beam', a: [-X, top(a), a], b: [X, top(a), a], w: 1.1, c }); if (Math.abs(low(a) - 58) > 9) decor.push({ t: 'beam', a: [-X, low(a), a], b: [X, low(a), a], w: 1.2, c }); decor.push({ t: 'beam', a: [-X, top(a), a], b: [X, top(a + 2 * H / n), a + 2 * H / n], w: 0.8, c }, { t: 'beam', a: [X, top(a), a], b: [-X, top(a + 2 * H / n), a + 2 * H / n], w: 0.8, c }); }
    P.push({ ...B(0, zm, 32, z1 - z0, Math.max(0, Math.min(low(z0), low(z1))), Math.max(top(z0), top(z1)), c), hide: true, externalSupport: true, decor }); }
  return P;
}

/** The landmarks: id, name, country, lat, lon, and parts (x east, z south, metres; y above the ground). */
export const LANDMARKS = [
  { id: 'eiffel', name: 'Eiffel Tower', country: 'France', lat: 48.85826, lon: 2.29450, clear: 92, turn: Math.PI / 4, parts: lattice(0x6e5c48, 0x5e4e3e) },
  { id: 'tokyo-tower', name: 'Tokyo Tower', country: 'Japan', lat: 35.65858, lon: 139.74543, parts: lattice(0xe8642c, 0xf0f0f0, 333) },
  { id: 'liberty', name: 'Statue of Liberty', country: 'United States', lat: 40.689250, lon: -74.044500, clear: 52, parts: [{ s: 'poly', x: 0, z: 0, fp: Array.from({ length: 22 }, (_, k) => { const a = k / 22 * 6.28318 + 0.2, r = k % 2 ? 33 : 47; return [Math.cos(a) * r, Math.sin(a) * r]; }), y0: 0, y1: 8, c: 0x9a948a }, B(0, 0, 32, 32, 8, 20, 0xb3a790), B(0, 0, 19, 19, 20, 47, 0xb9ad96), CY(0, 0, 4.6, 47, 72, 0x5f9e8a, 3.9), CY(0, 0, 2.6, 72, 81.4, 0x5f9e8a, 1.6), B(-2.6, 2.8, 1.8, 1.8, 72, 89, 0x5f9e8a), CY(-2.66, 2.98, 1.4, 89, 93.3, 0xd6b24a, 0.6)] },
  { id: 'redeemer', name: 'Christ the Redeemer', country: 'Brazil', lat: -22.95192, lon: -43.21048, turn: -Math.PI / 2, parts: [B(0, 0, 8, 8, 0, 8, 0x8d8880), CY(0, 0, 3, 8, 24, 0xbfbdb3, 2.4), B(0, 0, 28, 2.6, 24, 27, 0xbfbdb3), CY(0, 0, 1.4, 27, 33.8, 0xbfbdb3, 1.1)] },
  { id: 'big-ben', name: 'Elizabeth Tower (Big Ben)', country: 'United Kingdom', lat: 51.500703, lon: -0.124572, parts: [B(0, 0, 12, 12, 0, 55, 0xc8b07a), B(0, 0, 14, 14, 55, 68, 0xd2bc86), B(0, 0, 12, 12, 68, 78, 0xc8b07a), PY(0, 0, 11, 78, 96, 0x3c4a44)] },
  { id: 'coit', name: 'Coit Tower', country: 'United States', lat: 37.802390, lon: -122.405820, clear: 24, parts: [B(0, 0, 21, 21, 0, 6, 0xd9d4c6), { ...CY(0, 0, 6.2, 6, 52, 0xdedacd, 5.7), decor: Array.from({ length: 24 }, (_, k) => ({ t: 'cyl', x: Math.cos(k / 24 * 6.28318) * 5.85, z: Math.sin(k / 24 * 6.28318) * 5.85, y: 28, r: 0.42, h: 45, seg: 6, c: 0xe6e2d6 })) }, { ...CY(0, 0, 5.9, 52, 61, 0xdedacd), decor: Array.from({ length: 12 }, (_, k) => ({ t: 'box', x: Math.cos((k + 0.5) / 12 * 6.28318) * 5.75, z: Math.sin((k + 0.5) / 12 * 6.28318) * 5.75, y: 56, w: 0.5, h: 6, d: 1.7, ry: -(k + 0.5) / 12 * 6.28318, c: 0x3a4046 })) }, CY(0, 0, 5, 61, 64, 0xd4cfc0)] },
  { id: 'menkaure', name: 'Pyramid of Menkaure', country: 'Egypt', lat: 29.972500, lon: 31.128280, clear: 62, parts: [PY(0, 0, 103, 0, 61, 0xb89c72)] },
  { id: 'giza', name: 'Great Pyramid of Giza', country: 'Egypt', lat: 29.97917, lon: 31.13417, parts: [PY(0, 0, 230, 0, 139, 0xc9b38a)] },
  { id: 'khafre', name: 'Pyramid of Khafre', country: 'Egypt', lat: 29.97611, lon: 31.13083, parts: [PY(0, 0, 215, 0, 136, 0xc2aa80)] },
  { id: 'burj', name: 'Burj Khalifa', country: 'United Arab Emirates', lat: 25.19718, lon: 55.27437, parts: [...tiers([[36, 150], [30, 150], [24, 150], [17, 135], [10, 75]], 0xb8c4cc), CO(0, 0, 6, 660, 828, 0xc8d2da)] },
  { id: 'cn-tower', name: 'CN Tower', country: 'Canada', lat: 43.642587, lon: -79.387085, parts: [CY(0, 0, 10, 0, 335, 0xc8c4bc, 7), CY(0, 0, 22, 335, 360, 0xb8b4ac), CY(0, 0, 5, 360, 447, 0xc8c4bc), CO(0, 0, 3, 447, 553, 0xd0d0d0)] },
  { id: 'space-needle', name: 'Space Needle', country: 'United States', lat: 47.62051, lon: -122.34931, parts: [CY(0, 0, 7, 0, 150, 0xe8e8e8, 4), CY(0, 0, 20, 150, 160, 0xf0f0f0), CO(0, 0, 9, 160, 184, 0xe0e0e0)] },
  { id: 'washington', name: 'Washington Monument', country: 'United States', lat: 38.889476, lon: -77.035245, clear: 14, parts: [B(0, 0, 16.8, 16.8, 0, 76, 0xe6e0d4), B(0, 0, 13.8, 13.8, 76, 152, 0xe6e0d4), PY(0, 0, 10.5, 152, 169, 0xe0dace)] },
  { id: 'capitol', name: 'United States Capitol', country: 'United States', lat: 38.889815, lon: -77.009292, clear: 150, turn: Math.PI / 2, parts: [B(0, 0, 108, 74, 0, 27, 0xeeeae2), B(-80, 0, 46, 82, 0, 24, 0xf0ece4), B(80, 0, 46, 82, 0, 24, 0xf0ece4), B(0, 0, 40, 40, 27, 36, 0xeeeae2), CY(0, 0, 18, 36, 52, 0xf2eee6, 17), CY(0, 0, 14.6, 52, 60, 0xf2eee6), DO(0, 0, 14.4, 60, 76, 0xf6f2ea), CY(0, 0, 3.4, 76, 83, 0xf2eee6), CY(0, 0, 0.9, 83, 89, 0x5f6a58, 0.5)] },
  { id: 'gateway-arch', name: 'Gateway Arch', country: 'United States', lat: 38.624700, lon: -90.184780, clear: 112, turn: Math.PI / 2, parts: (() => { const P = [], c = 0xc8ccd0; for (const s of [-1, 1]) { let y = 0; for (const [x, h, w] of [[93, 48, 16], [86, 48, 14], [72, 40, 12], [50, 34, 10]]) { P.push(B(s * x, 0, w, 16, y, y + h, c)); y += h; } } P.push(B(0, 0, 112, 9, 170, 192, c)); return P; })() },
  { id: 'arc-triomphe', name: 'Arc de Triomphe', country: 'France', lat: 48.873800, lon: 2.295040, clear: 42, turn: 0.43, parts: [B(-16, 0, 13, 22, 0, 29, 0xd8c8a4), B(16, 0, 13, 22, 0, 29, 0xd8c8a4), B(0, 0, 45, 22, 29, 50, 0xdccca8)] },
  { id: 'colosseum', name: 'Colosseum', country: 'Italy', lat: 41.890210, lon: 12.492314, clear: 112, turn: 0.12, parts: [...ring(40, 91, 75, 8, 0, 30, 0xcdbd9b), ...ring(40, 91, 75, 8, 30, 48, 0xd3c3a1, (i) => i >= 22 && i <= 36), ...ring(28, 66, 50, 22, 0, 14, 0xb5a58a)] },
  { id: 'pisa', name: 'Leaning Tower of Pisa', country: 'Italy', lat: 43.723006, lon: 10.396640, clear: 14, parts: Array.from({ length: 8 }, (_, i) => CY(0, i * 0.5, i === 7 ? 6 : 7.7, i * 7, i * 7 + 7, 0xeeeae0)) },
  { id: 'taj', name: 'Taj Mahal', country: 'India', lat: 27.175100, lon: 78.042150, clear: 70, parts: [B(0, 0, 95, 95, 0, 7, 0xe8e2d8), B(0, 0, 57, 57, 7, 35, 0xf2eee6), CY(0, 0, 14, 35, 45, 0xf2eee6), DO(0, 0, 17, 45, 73, 0xf6f2ea), CO(0, 0, 1.2, 73, 78, 0xd6b24a), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => CY(a * 43, b * 43, 3, 7, 47, 0xf2eee6, 2.6))] },
  { id: 'st-peters', name: "St Peter's Basilica", country: 'Vatican City', lat: 41.902000, lon: 12.453607, clear: 120, parts: [B(0, 0, 190, 112, 0, 45, 0xd8ccb0), CY(-34, 0, 24, 45, 72, 0xdcd0b4), DO(-34, 0, 21, 72, 119, 0x8f9aa0), CY(-34, 0, 4, 119, 136, 0xdcd0b4)] },
  { id: 'hagia-sophia', name: 'Hagia Sophia', country: 'Turkey', lat: 41.008527, lon: 28.980051, clear: 66, turn: 0.574, parts: [B(0, 0, 75, 70, 0, 30, 0xd8a888), DO(0, 0, 16, 30, 55, 0x9aa4a8), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => CY(a * 42, b * 40, 2, 0, 60, 0xe8dcd0))] },
  { id: 'opera-house', name: 'Sydney Opera House', country: 'Australia', lat: -33.85678, lon: 151.21530, parts: [B(0, 0, 120, 180, 0, 8, 0xc8bca8), ...[-60, -25, 10, 42].map((z, i) => DO(-18, z, 22 - i * 2, 8, 65 - i * 6, 0xf4f2ea)), ...[-50, -18, 14].map((z, i) => DO(24, z, 18 - i * 2, 8, 52 - i * 6, 0xf4f2ea))] },
  { id: 'petronas', name: 'Petronas Towers', country: 'Malaysia', lat: 3.15785, lon: 101.71165, parts: [-29, 29].flatMap((x) => [CY(x, 0, 23, 0, 300, 0xc0c8d0, 20), CY(x, 0, 18, 300, 375, 0xc8d0d8, 12), CO(x, 0, 4, 375, 452, 0xd0d8e0)]) },
  { id: 'golden-gate-n', name: 'Golden Gate Bridge (north tower)', country: 'United States', lat: 37.82545, lon: -122.47923, parts: [B(-14, 0, 10, 10, 0, 227, 0xc0362c), B(14, 0, 10, 10, 0, 227, 0xc0362c)] },
  { id: 'golden-gate-s', name: 'Golden Gate Bridge (south tower)', country: 'United States', lat: 37.81399, lon: -122.47789, parts: [B(-14, 0, 10, 10, 0, 227, 0xc0362c), B(14, 0, 10, 10, 0, 227, 0xc0362c)] },
  { id: 'tower-bridge', name: 'Tower Bridge', country: 'United Kingdom', lat: 51.50546, lon: -0.07536, parts: [B(0, -60, 20, 20, 0, 55, 0xc8b89c), PY(0, -60, 18, 55, 65, 0x5a6a70), B(0, 60, 20, 20, 0, 55, 0xc8b89c), PY(0, 60, 18, 55, 65, 0x5a6a70)] },
  { id: 'st-basils', name: "St Basil's Cathedral", country: 'Russia', lat: 55.752530, lon: 37.623080, clear: 32, parts: [B(0, 0, 12, 12, 0, 30, 0xb84030), CO(0, 0, 6, 30, 47, 0xd8b048), ...[0xc0302a, 0x2a8a4a, 0x2a5aa8, 0xd8a830, 0x30a090, 0xc85a2a, 0x8a2a6a, 0x3a9a3a].flatMap((c, i) => { const t = (i / 8) * 6.283, x = Math.cos(t) * 16, z = Math.sin(t) * 16; return [CY(x, z, 4, 0, 20, 0xb84030), DO(x, z, 5, 20, 28, c)]; })] },
  { id: 'brandenburg', name: 'Brandenburg Gate', country: 'Germany', lat: 52.516280, lon: 13.377700, clear: 34, turn: 1.464, parts: [...[-25, -15, -5, 5, 15, 25].map((x) => B(x, 0, 2.4, 11, 0, 15, 0xd8ccb0)), B(0, 0, 65, 11, 15, 20, 0xdcd0b4), B(0, 0, 6, 4, 20, 26, 0x5a8a78)] },
  { id: 'parthenon', name: 'Parthenon', country: 'Greece', lat: 37.971503, lon: 23.726613, clear: 46, turn: -0.227, parts: [B(0, 0, 70, 31, 0, 3, 0xe0d8c8), ...(() => { const P = []; for (let i = 0; i < 17; i++) for (const z of [-14, 14]) P.push(CY(-33 + i * 4.125, z, 0.95, 3, 13.4, 0xe6dece)); for (let i = 1; i < 7; i++) for (const x of [-33, 33]) P.push(CY(x, -14 + i * 4, 0.95, 3, 13.4, 0xe6dece)); return P; })(), B(-24, -14, 22, 2.6, 13.4, 16, 0xe0d8c8), B(-24, 14, 22, 2.6, 13.4, 16, 0xe0d8c8)] },
  { id: 'stonehenge', name: 'Stonehenge', country: 'United Kingdom', lat: 51.17886, lon: -1.82621, parts: [...ring(30, 16.5, 16.5, 1.1, 0, 4.1, 0x9a968c, (i) => i % 4 === 3), ...[[-6, -3], [-3, -6], [3, -6], [6, -3], [0, 6]].flatMap(([x, z]) => [B(x - 1.2, z, 1.6, 1.2, 0, 7, 0x8e8a80), B(x + 1.2, z, 1.6, 1.2, 0, 7, 0x8e8a80), B(x, z, 4.6, 1.4, 7, 8, 0x8e8a80)])] },
  { id: 'great-wall', name: 'Great Wall at Badaling', country: 'China', lat: 40.35398, lon: 116.01637, own: true, parts: (() => { const P = []; for (let i = -6; i <= 6; i++) { P.push(B(i * 40, i * 18, 40, 6.5, 0, 7.8, 0xa8a090, -0.42)); if (i % 3 === 0) P.push(B(i * 40, i * 18, 11, 11, 0, 12, 0x9c9484)); } return P; })() },
  { id: 'angkor', name: 'Angkor Wat', country: 'Cambodia', lat: 13.41250, lon: 103.86700, parts: [B(0, 0, 187, 215, 0, 4, 0x9c8c70), B(0, 0, 115, 100, 4, 10, 0xa29276), B(0, 0, 75, 75, 10, 23, 0xa89a7c), CO(0, 0, 12, 23, 65, 0x9c8c70), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => CO(a * 30, b * 30, 7, 23, 50, 0x9c8c70))] },
  { id: 'sagrada', name: 'Sagrada Família', country: 'Spain', lat: 41.40363, lon: 2.17436, parts: [B(0, 0, 90, 60, 0, 45, 0xc8b496), CO(0, 0, 10, 45, 172, 0xd2c0a2), ...[-30, -10, 10, 30].flatMap((x) => [CO(x, -34, 4, 0, 105, 0xc8b496), CO(x, 34, 4, 0, 100, 0xc8b496)])] },
  { id: 'chichen-itza', name: 'El Castillo, Chichén Itzá', country: 'Mexico', lat: 20.682987, lon: -88.568642, parts: [...Array.from({ length: 9 }, (_, i) => B(0, 0, 55.3 - i * 4.2, 55.3 - i * 4.2, i * 2.67, (i + 1) * 2.67, 0xb8aa8c)), B(0, 0, 13, 13, 24, 30, 0xb0a284)] },
  { id: 'marina-bay', name: 'Marina Bay Sands', country: 'Singapore', lat: 1.28340, lon: 103.86070, parts: [...[-120, 0, 120].map((x) => B(x, 0, 40, 26, 0, 194, 0xd8dce0)), B(0, 0, 340, 38, 194, 200, 0xc8d0c8)] },
  { id: 'moai', name: 'Moai of Ahu Tongariki', country: 'Chile', lat: -27.12568, lon: -109.27675, parts: [B(0, 0, 100, 6, 0, 3, 0x6a645c), ...Array.from({ length: 15 }, (_, i) => B(-46 + i * 6.6, 0, 2.6, 2, 3, 12, 0x7a6e62))] },
];


// More of the world: towers, bridges, castles, monuments and gates on every inhabited continent.
const sph = (x, y, z, r, c, o = {}) => ({ t: 'sph', x, y, z, r, c, ...o });
LANDMARKS.push(
  { id: 'spasskaya', name: 'Spasskaya Tower, Kremlin', country: 'Russia', lat: 55.752500, lon: 37.621400, clear: 16, parts: [B(0, 0, 18, 18, 0, 34, 0xa83a30), B(0, 0, 14, 14, 34, 48, 0xb04238), B(0, 0, 10, 10, 48, 56, 0xa83a30), { ...PY(0, 0, 9, 56, 67, 0x3e6a4a), decor: [sph(0, 69.5, 0, 1.8, 0xff2020, { emis: 0xff2020 })] }] },
  { id: 'motherland', name: 'The Motherland Calls', country: 'Russia', lat: 48.74250, lon: 44.53710, parts: [B(0, 0, 16, 16, 0, 16, 0x8a8a84), CY(0, 0, 4.5, 16, 52, 0xc8c4bc, 3), { ...CY(0, 0, 2, 52, 68, 0xc8c4bc, 1.6), decor: [{ t: 'beam', a: [3, 60, 0], b: [12, 85, -6], w: 1.2, c: 0xd8d8d8, metal: 1 }, { t: 'beam', a: [-3, 60, 0], b: [-10, 66, 4], w: 1.6, c: 0xc8c4bc }] }] },
  { id: 'neuschwanstein', name: 'Neuschwanstein Castle', country: 'Germany', lat: 47.55760, lon: 10.74980, clear: 74, parts: neuschwansteinParts(B, CY) },
  { id: 'fernsehturm', name: 'Berlin TV Tower', country: 'Germany', lat: 52.52080, lon: 13.40940, parts: [CY(0, 0, 9, 0, 200, 0xd8d8d4, 5), { ...CY(0, 0, 16, 200, 232, 0xb8bcc0), hide: true, decor: [sph(0, 216, 0, 16, 0xb8bcc0, { metal: 1 })] }, CY(0, 0, 3, 232, 300, 0xd8d8d4), { ...CO(0, 0, 1.6, 300, 368, 0xe8e8e8), decor: [{ t: 'box', y: 330, w: 0.8, h: 76, d: 0.8, c: 0xd83030 }] }] },
  { id: 'atomium', name: 'Atomium', country: 'Belgium', lat: 50.894927, lon: 4.341514, clear: 60, parts: (() => { const P = [], c = 0xc8ccd0, r = 9; const pts = [[0, 4, 0], [0, 98, 0], [0, 51, 0]]; for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { pts.push([sx * 26, 51 + (sx * sz > 0 ? 23 : -23), sz * 26]); } pts.push([36, 51, 0], [-36, 51, 0]); P.push({ ...B(0, 0, 4, 4, 0, 42, c), decor: [{ t: 'beam', a: [0, 4, 0], b: [0, 98, 0], w: 3.3, c, metal: 1 }] }); for (const [x, y, z] of pts) P.push({ ...B(x, z, r * 1.6, r * 1.6, Math.max(0, y - r), y + r, c), hide: true, decor: [sph(x, y, z, r, c, { metal: 1 }), { t: 'beam', a: [0, 51, 0], b: [x, y, z], w: 3, c, metal: 1 }] }); return P; })() },
  { id: 'kinderdijk', name: 'Windmills of Kinderdijk', country: 'Netherlands', lat: 51.88560, lon: 4.63770, parts: [0, 1, 2, 3, 4].map((i) => ({ ...CY(i * 90, i * 20, 6, 0, 18, 0x6a5a4a, 4.2), decor: [{ t: 'cyl', x: i * 90, z: i * 20, y: 20, r: 4.4, r2: 1.5, h: 4, c: 0x3a3a3a }, ...[0, 1, 2, 3].map((b) => ({ t: 'box', x: i * 90, y: 18, z: i * 20 - 5, w: 2, h: 26, d: 0.4, rz: b * Math.PI / 2 + 0.3, c: 0xd8d0c0 }))] })) },
  { id: 'belem', name: 'Belém Tower', country: 'Portugal', lat: 38.691726, lon: -9.215896, clear: 40, parts: [B(0, 0, 40, 30, 0, 9, 0xe8dcc4), B(-6, 0, 14, 14, 9, 30, 0xe8dcc4), { ...B(-6, 0, 15, 15, 30, 33, 0xdcd0b8), decor: [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => ({ t: 'cyl', x: -6 + a * 7, z: b * 7, y: 35, r: 1.2, h: 4, c: 0xe8dcc4 })) }] },
  { id: 'hu-parliament', name: 'Hungarian Parliament Building', country: 'Hungary', lat: 47.507100, lon: 19.045600, clear: 142, parts: [B(0, 0, 268, 60, 0, 30, 0xe6dcc8), { ...CY(0, 0, 22, 30, 66, 0xe6dcc8), decor: [{ t: 'cyl', y: 81, r: 20, r2: 1.5, h: 30, seg: 16, c: 0x8a3a30 }] }, ...[-110, -60, 60, 110].map((x) => ({ ...B(x, -28, 6, 6, 30, 58, 0xe6dcc8), decor: [{ t: 'cyl', x, z: -28, y: 62, r: 3, r2: 0.2, h: 8, c: 0x8a3a30 }] }))] },
  { id: 'edinburgh', name: 'Edinburgh Castle', country: 'United Kingdom', lat: 55.94860, lon: -3.19990, own: true, parts: [B(0, 0, 160, 70, 0, 12, 0x7a7468), B(-40, 0, 40, 26, 12, 28, 0x8a8478), B(30, -10, 30, 20, 12, 32, 0x8a8478), CY(-70, 10, 8, 12, 30, 0x8a8478)] },
  { id: 'galata', name: 'Galata Tower', country: 'Turkey', lat: 41.025636, lon: 28.974209, clear: 18, parts: [CY(0, 0, 8.5, 0, 52, 0xb0a08a, 8), { ...CO(0, 0, 9.2, 52, 67, 0x3a4a5a), decor: [{ t: 'cyl', y: 49, r: 9, h: 4, c: 0x605040, open: 1 }] }] },
  { id: 'azadi', name: 'Azadi Tower', country: 'Iran', lat: 35.699736, lon: 51.338055, clear: 36, parts: azadiParts(B) },
  { id: 'burj-al-arab', name: 'Burj Al Arab', country: 'United Arab Emirates', lat: 25.14120, lon: 55.18530, parts: [B(0, 0, 80, 60, 0, 12, 0xe0e0e0), { ...B(0, 0, 60, 40, 12, 200, 0xf2f2f2), hide: true, decor: [{ t: 'sph', y: 12, z: -10, r: 60, phi: Math.PI, theta: Math.PI / 2, sy: 3.2, ry: Math.PI / 2, c: 0xf6f6f6 }, { t: 'beam', a: [0, 12, 30], b: [0, 300, 0], w: 8, c: 0xd8d8d8 }] }, { ...B(0, 8, 30, 20, 200, 321, 0xf2f2f2), hide: true, decor: [{ t: 'cyl', y: 214, z: 40, r: 12, h: 2, c: 0xd8d8d8 }] }] },
  { id: 'kingdom-centre', name: 'Kingdom Centre', country: 'Saudi Arabia', lat: 24.71130, lon: 46.67440, parts: [B(0, 0, 60, 34, 0, 200, 0x8a9aa8), { ...B(-22, 0, 16, 34, 200, 302, 0x8a9aa8), decor: [{ t: 'beam', a: [-30, 200, 0], b: [0, 302, 0], w: 8, c: 0x9aaab8, metal: 1 }] }, { ...B(22, 0, 16, 34, 200, 302, 0x8a9aa8), decor: [{ t: 'beam', a: [30, 200, 0], b: [0, 302, 0], w: 8, c: 0x9aaab8, metal: 1 }, { t: 'box', y: 270, w: 50, h: 3, d: 30, c: 0x7a8a98 }] }] },
  { id: 'gateway-india', name: 'Gateway of India', country: 'India', lat: 18.922054, lon: 72.834681, clear: 24, turn: -0.67, parts: [B(-10, 0, 8, 15, 0, 18, 0xc8a878), B(10, 0, 8, 15, 0, 18, 0xc8a878), { ...B(0, 0, 28, 15, 18, 26, 0xc8a878), decor: [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => ({ t: 'cyl', x: a * 12, z: b * 6, y: 28, r: 1.4, r2: 0.3, h: 4, c: 0xc8a878 })) }] },
  { id: 'india-gate', name: 'India Gate', country: 'India', lat: 28.612927, lon: 77.229490, clear: 26, turn: Math.PI / 2, parts: [B(-9, 0, 8, 10, 0, 28, 0xc89a78), B(9, 0, 8, 10, 0, 28, 0xc89a78), B(0, 0, 26, 10, 28, 36, 0xc89a78), { ...B(0, 0, 12, 8, 36, 42, 0xc89a78), decor: [{ t: 'sph', y: 42, r: 3.5, theta: Math.PI / 2, c: 0xb88a68 }] }] },
  { id: 'oriental-pearl', name: 'Oriental Pearl Tower', country: 'China', lat: 31.23970, lon: 121.49980, parts: [{ ...B(0, 0, 30, 30, 0, 75, 0xc8c4c8), hide: true, decor: [0, 1, 2].flatMap((i) => { const a = (i / 3) * 2 * Math.PI; return [{ t: 'beam', a: [Math.cos(a) * 30, 0, Math.sin(a) * 30], b: [Math.cos(a) * 9, 75, Math.sin(a) * 9], w: 4, c: 0xd8d4d8 }, { t: 'cyl', x: Math.cos(a) * 9, z: Math.sin(a) * 9, y: 37, r: 3.5, h: 75, c: 0xd8d4d8 }]; }) }, { ...CY(0, 0, 25, 75, 118, 0xb03068), hide: true, decor: [sph(0, 93, 0, 25, 0xb03068, { metal: 1 })] }, CY(0, 0, 4.5, 118, 250, 0xd8d4d8), { ...CY(0, 0, 15, 250, 290, 0xb03068), hide: true, decor: [sph(0, 270, 0, 15, 0xb03068, { metal: 1 })] }, CY(0, 0, 3, 290, 350, 0xd8d4d8), { ...CO(0, 0, 2, 350, 468, 0xe8e8e8), decor: [sph(0, 350, 0, 5.5, 0xb03068)] }] },
  { id: 'shanghai-tower', name: 'Shanghai Tower', country: 'China', lat: 31.23350, lon: 121.50550, parts: Array.from({ length: 9 }, (_, i) => ({ ...CY(0, 0, 40 - i * 3, i * 63, i * 63 + 63, 0x9aaec0, 38 - i * 3), hide: true, decor: [{ t: 'cyl', y: i * 63 + 31.5, r: 40 - i * 3, r2: 38 - i * 3, h: 63, seg: 3, ry: i * 0.13, c: 0x9aaec0, metal: 1 }] })).concat([CO(0, 0, 10, 567, 632, 0xa8bcd0)]) },
  { id: 'taipei-101', name: 'Taipei 101', country: 'Taiwan', lat: 25.03400, lon: 121.56450, parts: [B(0, 0, 70, 70, 0, 100, 0x4a7a7a), ...Array.from({ length: 8 }, (_, i) => ({ ...B(0, 0, 52, 52, 100 + i * 32, 132 + i * 32, 0x4a7a7a), hide: true, decor: [{ t: 'cyl', y: 116 + i * 32, r: 32, r2: 38, h: 32, seg: 4, ry: Math.PI / 4, c: 0x4a8080, glass: 1 }] })), B(0, 0, 20, 20, 356, 448, 0x4a7a7a), CO(0, 0, 4, 448, 508, 0xc8d0d0)] },
  { id: 'n-seoul', name: 'N Seoul Tower', country: 'South Korea', lat: 37.551200, lon: 126.988223, parts: [CY(0, 0, 8, 0, 120, 0xe8e8e8, 6), CY(0, 0, 14, 120, 150, 0xd8d8d8), { ...CO(0, 0, 3, 150, 236, 0xe8e8e8), decor: [{ t: 'box', y: 200, w: 0.8, h: 70, d: 0.8, c: 0xd83030 }] }] },
  { id: 'lotte-tower', name: 'Lotte World Tower', country: 'South Korea', lat: 37.512537, lon: 127.102659, parts: [...Array.from({ length: 8 }, (_, i) => B(0, 0, 70 - i * 6, 70 - i * 6, i * 62, i * 62 + 62, 0xc8d4dc)), { ...B(0, 0, 18, 18, 496, 555, 0xd0dce4), decor: [{ t: 'cyl', y: 525, r: 13, r2: 0.5, h: 60, seg: 4, ry: Math.PI / 4, c: 0xd0dce4, lat: 1, w: 20 }] }] },
  { id: 'himeji', name: 'Himeji Castle', country: 'Japan', lat: 34.839400, lon: 134.693900, clear: 45, parts: [B(0, 0, 50, 40, 0, 15, 0x8a8478), ...Array.from({ length: 5 }, (_, i) => ({ ...B(0, 0, 38 - i * 6, 30 - i * 4.5, 15 + i * 6.5, 21.5 + i * 6.5, 0xf0eee8), decor: [{ t: 'cyl', y: 21.5 + i * 6.5, r: (38 - i * 6) * 0.82, r2: (38 - i * 6) * 0.55, h: 2.4, seg: 4, ry: Math.PI / 4, c: 0x5a6a74 }] }))] },
  { id: 'harbour-bridge', name: 'Sydney Harbour Bridge', country: 'Australia', lat: -33.85223, lon: 151.21068, turn: 0.489, parts: [...harbourArch(), B(0, -282, 38, 18, 0, 46, 0xa39883), B(0, 282, 38, 18, 0, 46, 0xa39883), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => ({ ...B(a * 24.5, b * 282, 11, 20, 0, 84, 0xb3a893), decor: [{ t: 'box', x: a * 24.5, y: 27, z: b * 282, w: 13.5, h: 54, d: 23, c: 0xaa9f8a }, { t: 'box', x: a * 24.5, y: 85.5, z: b * 282, w: 12, h: 3, d: 21, c: 0xbcb29e }, { t: 'box', x: a * 24.5, y: 88, z: b * 282, w: 8.5, h: 2.4, d: 16, c: 0xb3a893 }, ...[-1, 1].map((q) => ({ t: 'box', x: a * 24.5 + q * 5.6, y: 70, z: b * 282, w: 0.4, h: 9, d: 3.2, c: 0x3c3830 }))] }))] },
  { id: 'sky-tower', name: 'Sky Tower', country: 'New Zealand', lat: -36.84850, lon: 174.76220, parts: [CY(0, 0, 6, 0, 186, 0xe0dcd4), { ...CY(0, 0, 16, 186, 220, 0xd0ccc4), decor: [{ t: 'cyl', y: 200, r: 16.3, h: 6, c: 0x40505c, glass: 1 }] }, CO(0, 0, 2.2, 220, 328, 0xe8e8e8)] },
  { id: 'monas', name: 'National Monument (Monas)', country: 'Indonesia', lat: -6.175400, lon: 106.827164, parts: [B(0, 0, 45, 45, 0, 17, 0xe8e2d4), B(0, 0, 10, 10, 17, 100, 0xece6d8), { ...B(0, 0, 6, 6, 100, 132, 0xece6d8), decor: [{ t: 'sph', y: 127, r: 4, sy: 1.6, c: 0xe0b040, emis: 0xffb030, metal: 1 }] }] },
  { id: 'obelisco', name: 'Obelisco de Buenos Aires', country: 'Argentina', lat: -34.60370, lon: -58.38160, parts: [B(0, 0, 6.8, 6.8, 0, 63.5, 0xe8e2d6), PY(0, 0, 3.5, 63.5, 67.5, 0xe0dace)] },
  { id: 'sun-pyramid', name: 'Pyramid of the Sun, Teotihuacan', country: 'Mexico', lat: 19.692428, lon: -98.843609, clear: 150, parts: [B(0, 0, 225, 222, 0, 20, 0x9a8a72), B(0, 0, 180, 178, 20, 38, 0x9a8a72), B(0, 0, 130, 128, 38, 52, 0x9a8a72), B(0, 0, 80, 78, 52, 62, 0x9a8a72), B(0, 0, 40, 40, 62, 65, 0x9a8a72)] },
  { id: 'angel', name: 'Angel of Independence', country: 'Mexico', lat: 19.42700, lon: -99.16770, parts: [B(0, 0, 20, 20, 0, 8, 0xd8d0c0), CY(0, 0, 2.2, 8, 36, 0xe0d8c8, 1.8), { ...CY(0, 0, 1.4, 36, 45, 0xd6b24a), decor: [{ t: 'box', y: 42, w: 6, h: 0.4, d: 1.2, rz: 0.3, c: 0xd6b24a, metal: 1 }] }] },
  { id: 'lincoln', name: 'Lincoln Memorial', country: 'United States', lat: 38.889282, lon: -77.050165, clear: 44, turn: Math.PI / 2, parts: [B(0, 0, 62, 41, 0, 6, 0xe8e4dc), { ...B(0, 0, 52, 30, 6, 23, 0xe8e4dc), decor: [...Array.from({ length: 12 }, (_, i) => ({ t: 'cyl', x: -27.5 + i * 5, y: 14.5, z: -17.5, r: 1.1, h: 17, c: 0xf0ece4 })), ...Array.from({ length: 12 }, (_, i) => ({ t: 'cyl', x: -27.5 + i * 5, y: 14.5, z: 17.5, r: 1.1, h: 17, c: 0xf0ece4 }))] }, B(0, 0, 58, 36, 23, 30, 0xe8e4dc)] },
  { id: 'london-eye', name: 'London Eye', country: 'United Kingdom', lat: 51.503336, lon: -0.119673, clear: 72, turn: 0.11, parts: eyeParts(B) },
  { id: 'hoover', name: 'Hoover Dam', country: 'United States', lat: 36.01590, lon: -114.73665, level: 366, parts: hooverParts(B) },
  { id: 'louvre-pyramid', name: 'Louvre Pyramid', country: 'France', lat: 48.86100, lon: 2.33580, parts: [{ ...PY(0, 0, 35, 0, 21.6, 0x9ab0c0), hide: true, decor: [{ t: 'cyl', y: 10.8, r: 24.7, r2: 0.2, h: 21.6, seg: 4, ry: Math.PI / 4, c: 0xaac4d4, glass: 1 }, { t: 'cyl', y: 10.8, r: 24.8, r2: 0.25, h: 21.7, seg: 4, ry: Math.PI / 4, c: 0x6a7a84, lat: 1, w: 35, open: 1 }] }] },
);
// The red glass steps of Duffy Square: 27 lit steps over the ticket booth, on the outline the map gives.
{ const A = [9.6, -4.9], B2 = [1.35, 10.9], C = [-7.7, 6], D2 = [-3.1, -12.1], at = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], strip = (s, e) => [at(B2, A, s), at(C, D2, s), at(C, D2, e), at(B2, A, e)], parts = []; // B-C is the foot, A-D the top
  for (let k = 0; k < 9; k++) { const decor = []; for (let j = 0; j < 3; j++) { const i = k * 3 + j, y = 0.35 + (i + 1) * 0.172; decor.push({ t: 'polyTrim', fp: strip(i / 27, k === 8 && j === 2 ? 1 : (i + 1.12) / 27), y: y - 0.05, h: 0.1, c: 0xc8101c, emis: 0xb00810 }); decor.push({ t: 'polyTrim', fp: strip(i / 27, (i + 1) / 27), y: y / 2 - 0.05, h: y, c: 0x8e1018 }); } parts.push({ s: 'poly', x: 0, z: 0, fp: strip(k / 9, (k + 1) / 9), y0: -2, y1: 0.35 + (k * 3 + 1) * 0.172 - 0.12, c: 0x8e1018, decor }); }
  for (const [a, b] of [[B2, A], [C, D2]]) { const n = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / n, uz = (b[1] - a[1]) / n; for (let q = 0; q < 6; q++) { const p = at(a, b, (q + 0.5) / 6), h = 0.35 + (q + 0.5) / 6 * 4.65 + 1.05; parts[Math.min(8, Math.floor((q + 0.5) * 1.5))].decor.push({ t: 'box', x: p[0], y: h / 2, z: p[1], w: n / 6 + 0.02, h, d: 0.06, ry: -Math.atan2(uz, ux), glass: 1, c: 0xdfeef2 }); } }
  LANDMARKS.push({ id: 'red-steps', name: 'Red Steps, Duffy Square', country: 'United States', lat: 40.759148, lon: -73.984938, parts }); }
LANDMARKS.push(...sourceLandmarks());
addDetail(LANDMARKS); for (const L of LANDMARKS) if (L.turn) turnParts(L); // curved legs, clock faces, crowns, onion domes, arcades, sails (world/landmark-detail.js)

/** Turn a whole monument on its site (radians, clockwise seen from above): the Eiffel Tower's feet point north, east, south and west. */
function turnParts(L) { const c = Math.cos(L.turn), n = Math.sin(L.turn), at = (x, z) => [x * c - z * n, x * n + z * c]; for (const p of L.parts) { [p.x, p.z] = at(p.x ?? 0, p.z ?? 0); if (p.s === 'box') p.rot = (p.rot || 0) + L.turn; else if (p.s === 'poly') p.fp = p.fp.map(([x, z]) => at(x, z)); } }
const LATTICE = (() => { if (typeof document === 'undefined') return null; const S = 64, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(2, 2, S - 4, S - 4); g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(S, S); g.moveTo(S, 0); g.lineTo(0, S); g.moveTo(0, S / 2); g.lineTo(S, S / 2); g.stroke(); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
const D = Math.PI / 180;
/** The ground plan of a part as a polygon (metres, landmark-local): the shape the building index uses. Pure. */
export function footprint(p) {
  if(p.s==='poly')return p.fp.map(([x,z])=>[x+p.x,z+p.z]);
  if (p.s === 'box') { const c = Math.cos(p.rot || 0), s = Math.sin(p.rot || 0), hw = p.w / 2, hd = p.d / 2; return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => [p.x + x * c - z * s, p.z + x * s + z * c]); }
  if (p.s === 'pyr') { const h = p.w / 2; return [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, z]) => [p.x + x, p.z + z]); }
  const r = Math.max(p.r, p.r2 || 0), n = 10; return Array.from({ length: n }, (_, i) => [p.x + Math.cos((i / n) * 2 * Math.PI) * r, p.z + Math.sin((i / n) * 2 * Math.PI) * r]);
}
/** Building-index arrays for a landmark placed at (ox, oz) local. Pure. */
export function landmarkArrays(L, ox, oz, skip = new Set()) {
  const a = { b_anchor: [], b_v: [], b_n: [], b_h: [], b_minh: [], b_col: [] }, map = [];
  L.parts.forEach((p, k) => {
    if (skip.has(k)) return; const fp = footprint(p), dm = (v) => Math.round(v * 10);
    a.b_anchor.push(dm(ox + p.x), dm(oz + p.z)); let px = dm(ox + p.x), pz = dm(oz + p.z);
    for (const [x, z] of fp) { const X = dm(ox + x), Z = dm(oz + z); a.b_v.push(X - px, Z - pz); px = X; pz = Z; }
    a.b_n.push(fp.length); a.b_h.push(dm(p.y1)); a.b_minh.push(dm(p.y0)); a.b_col.push(p.c); map.push(k);
  });
  return { arrays: a, map };
}

/** Detail pieces that only show (they don't change collision): t = box | cyl | sph | torus | lathe | beam. Absolute landmark coords. */
export function decorMesh(d, mats) {
  let g;
  if(d.t==='facade'){
    // One batched panel mesh, rather than dozens of independently allocated
    // meshes per floor. Thin offsets sit on the real footprint wall.
    const pos=[],a=d.fp,sum=a.reduce((s,p,i)=>{const q=a[(i+1)%a.length];return s+p[0]*q[1]-q[0]*p[1];},0),side=sum>0?1:-1;
    for(let j=0;j<a.length;j++){
      const [x,z]=a[j],[bx,bz]=a[(j+1)%a.length],dx=bx-x,dz=bz-z,L=Math.hypot(dx,dz);if(L<.3)continue;
      const ox=side*dz/L*.045,oz=-side*dx/L*.045;
      const V=(u,y)=>[x+u*dx+ox,y,z+u*dz+oz];
      const quad=(u,v,y,h)=>{const A=V(u,y),B=V(v,y),C=V(v,h),D=V(u,h);pos.push(...A,...B,...C,...A,...C,...D);};
      const columns=d.pattern==='horizontal'?1:Math.max(1,Math.round(L/(d.width||3)));
      for(let y=d.y0+.65;y+1<d.y1;y+=d.step){
        const h=Math.min(d.y1-.1,y+d.step*(d.pattern==='vertical'?.83:d.pattern==='horizontal'?.45:.53));
        for(let i=0;i<columns;i++){const gap=d.pattern==='horizontal'?.025:d.pattern==='vertical'?.12:.24;quad((i+gap)/columns,(i+1-gap)/columns,y,h);}
      }
    }
    g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();
  }
  else if(d.t==='polyTrim'){
    const shape=new THREE.Shape();d.fp.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();
    g=new THREE.ExtrudeGeometry(shape,{depth:d.h,bevelEnabled:false});g.rotateX(-Math.PI/2);g.translate(0,-d.h/2,0);
  }
  else if (d.t === 'liberty') { const raw = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0)).buffer, [p, t] = LIBERTY[d.k]; g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(new Int16Array(raw(p)), (v) => v / 500), 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(raw(t)), 1)); g.computeVertexNormals(); }
  else if (d.t === 'loft') { const P = [], I = [], m = d.top.length, q = d.top.map((a, i) => { const b = d.foot[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a[0] + ((b[0] - a[0]) / L) * d.out, a[1] + ((b[1] - a[1]) / L) * d.out]; }); // a wall between two curves, bending out to its foot
    for (let r = 0; r <= d.n; r++) { const k = r / d.n, f = k ** d.bend; for (let i = 0; i < m; i++) P.push(q[i][0] + (d.foot[i][0] - q[i][0]) * f, d.y0 + (d.y1 - d.y0) * k, q[i][1] + (d.foot[i][1] - q[i][1]) * f); } for (let r = 0; r < d.n; r++) for (let i = 0; i + 1 < m; i++) { const a = r * m + i, c = a + m; I.push(a, c + 1, a + 1, a, c, c + 1); }
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap((v, i) => (i % 3 === 0 ? [v / 10] : i % 3 === 1 ? [v / 10] : [])), 2)); g.setIndex(I); g.computeVertexNormals(); }
  else if (d.t === 'box') g = new THREE.BoxGeometry(d.w, d.h, d.d);
  else if (d.t === 'cyl') g = new THREE.CylinderGeometry(d.r2 ?? d.r, d.r, d.h, d.seg || 20, 1, !!d.open);
  else if (d.t === 'sph') g = new THREE.SphereGeometry(d.r, 20, 14, 0, d.phi || 2 * Math.PI, 0, d.theta || Math.PI);
  else if (d.t === 'torus') g = new THREE.TorusGeometry(d.R, d.r, 8, 32, d.arc || 2 * Math.PI);
  else if (d.t === 'lathe') g = new THREE.LatheGeometry(d.pts.map(([r, y]) => new THREE.Vector2(r, y)), d.seg || 24);
  else if (d.t === 'beam') { const a = new THREE.Vector3(...d.a), b = new THREE.Vector3(...d.b), L = a.distanceTo(b); g = new THREE.CylinderGeometry((d.w2 ?? d.w) / Math.SQRT2, d.w / Math.SQRT2, L, 4, 1, true); g.rotateY(Math.PI / 4); const m = new THREE.Mesh(g, mats(d)); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); return m; }
  const m = new THREE.Mesh(g, mats(d)); m.position.set(d.x || 0, d.y || 0, d.z || 0);
  if (d.sy) m.scale.y = d.sy; if (d.rx) m.rotation.x = d.rx; if (d.ry) m.rotation.y = d.ry; if (d.rz) m.rotation.z = d.rz; m.castShadow = true; return m;
}

function partMesh(p, mat) {
  const h = p.y1 - p.y0; let g;
  if(p.s==='poly'){
    const shape=new THREE.Shape();p.fp.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();
    g=new THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false});g.rotateX(-Math.PI/2);g.translate(0,-h/2,0);
  }
  else if (p.s === 'box') g = new THREE.BoxGeometry(p.w, h, p.d);
  else if (p.s === 'cyl') g = new THREE.CylinderGeometry(p.r2 ?? p.r, p.r, h, 24);
  else if (p.s === 'pyr') { g = new THREE.ConeGeometry(p.w / Math.SQRT2, h, 4); g.rotateY(Math.PI / 4); }
  else { g = new THREE.SphereGeometry(p.r, 28, 12, 0, 2 * Math.PI, 0, Math.PI / 2); g.scale(1, h / p.r, 1); g.translate(0, -h / 2, 0); }
  const m = new THREE.Mesh(g, mat); m.position.set(p.x, (p.y0 + p.y1) / 2, p.z); if (p.s === 'box') m.rotation.y = -(p.rot || 0); m.castShadow = m.receiveShadow = true; return m;
}

/** Dressed stone instead of one flat colour: courses and blocks worked out from the place on the wall. Pyramids get real steps. */
function masonry(mat, steps = false) {
  mat.onBeforeCompile = (S) => {
    S.vertexShader = 'varying vec3 vMs; varying vec3 vMn;\n' + S.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMs = position; vMn = normal;');
    S.fragmentShader = `varying vec3 vMs; varying vec3 vMn;
float mh(vec2 p){ return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }
float mn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mh(i), mh(i+vec2(1,0)), f.x), mix(mh(i+vec2(0,1)), mh(i+vec2(1,1)), f.x), f.y); }
` + S.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{ float H = ${steps ? '1.15' : '0.62'}, W = ${steps ? '1.9' : '1.25'}; vec3 an = abs(vMn); float u = an.x > an.z ? vMs.z : vMs.x; vec2 q = an.y > .8 ? vec2(vMs.x / W, vMs.z / W) : vec2(u / W, vMs.y / H); float row = floor(q.y); q.x += .5 * mod(row, 2.) + .3 * mh(vec2(row, 3.));
  float near = 1. - smoothstep(.25, .9, max(fwidth(q.x), fwidth(q.y))), r = mh(floor(q)); vec2 f = fract(q); float joint = smoothstep(0., .05, f.x) * smoothstep(0., .07, f.y);
  float worn = mn(vec2(u, vMs.y) * .11) * .6 + mn(vec2(u, vMs.y) * .9) * .4, k = 1. + (worn - .5) * ${steps ? '.3' : '.16'};
  k *= mix(1., (${steps ? '.72 + .36' : '.93 + .12'} * r) * mix(${steps ? '.45' : '.78'}, 1., joint) ${steps ? '* (.72 + .4 * f.y)' : ''}, near); diffuseColor.rgb *= k; }`);
  }; mat.customProgramCacheKey = () => 'masonry1' + steps; return mat;
}

export class Landmarks {
  constructor(game) { this.g = game; this.live = new Map(); this.t = 0; this.root = new THREE.Group(); game.scene.add(this.root); game.state.landmarks ||= {}; game.bus?.on('building:collapsed', (e) => this._collapsed(e)); }

  /** Landmarks near (lat, lon), nearest first, with distance in km. */
  all() { return LANDMARKS; }
  near(lat, lon, km = 50) {
    const out = []; for (const L of LANDMARKS) { const d = 6371 * 2 * Math.asin(Math.sqrt(Math.sin(((L.lat - lat) * D) / 2) ** 2 + Math.cos(lat * D) * Math.cos(L.lat * D) * Math.sin(((L.lon - lon) * D) / 2) ** 2)); if (d <= km) out.push({ L, d }); }
    return out.sort((a, b) => a.d - b.d);
  }

  update(dt) {
    this.t += dt; if (this.t < 1.5) { this._tint(); return; } this.t = 0;
    const g = this.g, f = g.frame, ll = f.toLL(g.fs.x, g.fs.z), key = `${f.lat0},${f.lon0}`;
    for (const [id, r] of this.live) if (r.frame !== key || this.near(ll.lat, ll.lon, 14).every((n) => n.L.id !== id)) this._remove(id);
    if (g.space?.active) return;
    for (const { L } of this.near(ll.lat, ll.lon, 9)) { if (!this.live.has(L.id)) this._add(L, key); else {const r=this.live.get(L.id);this._reseat(r);this._clearSite(r);} }
  }

  _add(L, frameKey) {
    const g = this.g, st = (g.state.landmarks[L.id] ||= { gone: [], t: 0 });
    if (st.gone.length && st.t && Date.now() - st.t > 7 * 864e5) { st.gone = []; st.t = 0; st.fell=false; g.ui?.toast?.(`${L.name} has been rebuilt`, 4); }
    const p = g.frame.toLocal(L.lat, L.lon), skip = new Set(st.gone), { arrays, map } = landmarkArrays(L, p.x, p.z, skip);
    if (!map.length) { this.live.set(L.id, { L, frame: frameKey, blk: null, meshes: [], map, ids: new Map(), x: p.x, z: p.z }); return; }
    const ground = (x, z) => g.env.groundAt(x, z), g0 = L.level ?? ground(p.x, p.z), blk = g.buildings.addBlock(arrays, ground), ids = new Map();
    const grp = new THREE.Group(); grp.position.set(p.x, g0, p.z); this.root.add(grp); const meshes = [];
    map.forEach((k, j) => {
      const i = blk.start + j, I = g.buildings, part = L.parts[k];
      if (!L.own) { I.base[i] = g0; I.top[i] = g0 + I.hgt[i]; I.bot[i] = I.minh[i] > 0 ? g0 + I.minh[i] : g0 - 2; } // one level for the whole monument
      ids.set(i, k);
      const mat = new THREE.MeshStandardMaterial({ color: part.c, roughness: 0.82, metalness: part.c === 0xc8ccd0 || part.c === 0xb8c4cc ? 0.6 : 0.05, emissive: 0xffc070, emissiveIntensity: 0 });
      if (part.lat && LATTICE) { const t = LATTICE.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, Math.round(part.w / 6)), Math.max(1, Math.round((part.y1 - part.y0) / 6))); Object.assign(mat, { alphaMap: t, alphaTest: 0.5, side: THREE.DoubleSide, transparent: false }); }
      else if (!(mat.metalness > 0.3) && !L.smooth) masonry(mat, part.s === 'pyr');
      const pg = new THREE.Group(), m = partMesh(part, mat); if (part.hide) m.visible = false; pg.add(m); mat.userData.base = new THREE.Color(part.c);mat.userData.nightScale=part.nightScale; // the part and its detail come down together
      const deco = L.turn && part.decor?.length ? new THREE.Group() : pg; if (deco !== pg) { deco.rotation.y = -L.turn; pg.add(deco); }
      this._decorate(deco, part);
      if (L.own) pg.position.y += I.base[i] - g0; grp.add(pg); meshes[k] = pg;
    });
    const r = {L,frame:frameKey,blk,grp,meshes,map,ids,x:p.x,z:p.z,g0,suppressed:new Map()}; r.site=landmarkSite(L,p.x,p.z,ground,footprint);
    this.live.set(L.id, r); this._clearSite(r);
    g.bus?.emit('landmark:near', { id: L.id, name: L.name });
  }

  /** Hundreds of columns, windows and ribs, drawn as one piece per material: a landmark is a handful of draw calls, not five hundred. */
  _decorate(into, part) {
    const sets = new Map(); for (const d of part.decor || []) { const key = [d.c ?? part.c, d.glass, d.metal, d.emis, d.t === 'facade', d.open || d.t === 'beam' || d.t === 'sph', d.lat ? [d.w, d.h] : ''].join(); let q = sets.get(key); if (!q) sets.set(key, (q = { mat: this._mat(d, part), geos: [] })); const m = decorMesh(d, () => q.mat); m.updateMatrixWorld(true);
      m.traverse((o) => { if (!o.isMesh) return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); g.applyMatrix4(o.matrixWorld); for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n); if (!g.attributes.normal) g.computeVertexNormals(); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); q.geos.push(g); o.geometry.dispose(); }); }
    for (const { mat, geos } of sets.values()) { const g = geos.length > 1 ? mergeGeometries(geos) : geos[0]; if (!g) continue; const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; into.add(m); if (geos.length > 1) for (const q of geos) q.dispose(); }
  }

  _reseat(r){
    const g=this.g,I=g.buildings;if(!r.blk||!I.blocks.has(r.blk))return;
    const ground=(x,z)=>g.env.groundAt(x,z),g0=r.L.level??ground(r.x,r.z);
    if(!Number.isFinite(g0))return;
    let changed=Math.abs(g0-r.g0)>.18;
    if(r.L.own&&!changed)for(const [i,k]of r.ids){const p=r.L.parts[k];if(Math.abs(ground(r.x+p.x,r.z+p.z)-I.base[i])>.18){changed=true;break;}}
    if(!changed)return;
    r.g0=g0;r.grp.position.y=g0;
    for(const [i,k]of r.ids){
      if(r.L.own){I._seat(i,ground);r.meshes[k].position.y=I.base[i]-g0;}
      else {I.base[i]=g0;I.top[i]=g0+I.hgt[i];I.bot[i]=I.minh[i]>0?g0+I.minh[i]:g0-2;}
    }
    r.site=landmarkSite(r.L,r.x,r.z,ground,footprint);
  }
  /** Replace only proven model-overlapping source buildings, not a circular clearing. */
  _clearSite(r) {
    const g=this.g,I=g.buildings;if(!r.blk||!I.blocks.has(r.blk)||!r.site)return;
    for(const [i,rec]of r.suppressed)if(g.city?._recOf?.(i)!==rec)r.suppressed.delete(i);
    I.queryRadius(r.x,r.z,Math.max(r.site.R,(r.L.clear??0)*1.42),(i)=>{
      const rec=g.city?._recOf?.(i),b=4*i,mine=r.L.clear&&Math.max(Math.abs(I.bb[b]-r.x),Math.abs(I.bb[b+2]-r.x),Math.abs(I.bb[b+1]-r.z),Math.abs(I.bb[b+3]-r.z))<r.L.clear; // everything the map draws of the monument itself lies in this square
      if(!rec||r.ids.has(i)||!I.alive[i]||!mine&&!replacesFootprint(I,i,r.site))return;
      // New carefully sourced models may whitelist source feature IDs to avoid
      // replacing another mapped building with a similar footprint.
      if(r.L.sourceIds?.length&&!r.L.sourceIds.includes(Number(rec.tile?.arrays?.b_id?.[i-rec.blk.start])))return;
      r.suppressed.set(i,rec);g.city.hide(i);
    });
  }
  /** The landmark part i belongs to, for world/ruins.js: every part still standing with the triangles it is drawn with. A monument that is one thing is given whole, so it
   *  falls as one; scattered ones (standing stones, sails) part by part. Null when i is no landmark. */
  modelOf(i) {
    for (const r of this.live.values()) { if (!r.ids.has(i)) continue; const I = this.g.buildings, mats = [], parts = [], shown = [], v = new THREE.Vector3();
      for (const [q, k] of r.ids) { const pg = r.meshes[k]; if (!I.alive[q] || !pg?.visible || (r.L.own && q !== i)) continue; shown.push(pg); const pos = [], uv = [], mat = []; pg.updateWorldMatrix(true, true);
        pg.traverse((o) => { if (!o.isMesh || !o.visible || o.isInstancedMesh) return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, P = g.attributes.position, U = g.attributes.uv, n = P.count - (P.count % 3); if (pos.length / 3 + n > 24000) return; let m = mats.indexOf(o.material); if (m < 0) { m = mats.length; mats.push(o.material); } for (let c = 0; c < n; c++) { v.fromBufferAttribute(P, c).applyMatrix4(o.matrixWorld); pos.push(v.x, v.y, v.z); uv.push(U ? U.getX(c) : 0, U ? U.getY(c) : 0); mat.push(m); } if (g !== o.geometry) g.dispose(); });
        parts.push({ i: q, n: mat.length, pos, uv, mat }); }
      if (!parts.some((p) => p.i === i)) return null; const hollow = parts.filter((p) => r.L.parts[r.ids.get(p.i)].lat).length > parts.length / 3; return { parts, mats, hollow, ground: r.g0, veil: () => { for (const m of shown) m.visible = false; }, show: () => { for (const m of shown) m.visible = true; } }; }
    return null;
  }
  reset(){for(const id of [...this.live.keys()])this._remove(id);this.t=1.5;}

  _remove(id) {
    const r = this.live.get(id); if (!r) return; this.live.delete(id);
    for(const [i,rec]of r.suppressed??[])if(this.g.city?._recOf?.(i)===rec&&this.g.buildings.valid[i]&&!this.g.stream?.destroyed?.has(this.g.stream?.keyOf(i)))this.g.city.show(i);
    if (r.blk&&this.g.buildings.blocks.has(r.blk)) { this.g.damage?.forget(r.blk.start, r.blk.n); this.g.buildings.removeBlock(r.blk); }
    if (r.grp) { this.root.remove(r.grp); r.grp.traverse((o) => { o.geometry?.dispose(); o.material?.alphaMap?.dispose(); o.material?.dispose(); }); }
  }

  _collapsed(e) {
    for (const r of this.live.values()) {
      if (!r.ids.has(e.id)) continue;
      const k = r.ids.get(e.id), m = r.meshes[k]; if (m) m.visible = false;
      const st = this.g.state.landmarks[r.L.id] ||= { gone: [], t: 0 }; if (!st.gone.includes(k)) st.gone.push(k); st.t = Date.now();
      // anything that was resting on what fell, and now rests on nothing, comes down next (legs gone: the platform falls)
      const I = this.g.buildings, ov = (a, b) => I.bb[4 * a] < I.bb[4 * b + 2] && I.bb[4 * a + 2] > I.bb[4 * b] && I.bb[4 * a + 1] < I.bb[4 * b + 3] && I.bb[4 * a + 3] > I.bb[4 * b + 1];
      setTimeout(() => { if(this.live.get(r.L.id)!==r||!I.blocks.has(r.blk))return; for (const [j] of r.ids) { if (!I.alive[j] || I.minh[j] <= 0 || r.L.parts[r.ids.get(j)]?.externalSupport) continue; let held = false; for (const [q] of r.ids) if (q !== j && I.alive[q] && Math.abs(I.top[q] - I.bot[j]) < 2.5 && ov(q, j)) { held = true; break; } if (!held) this.g.damage?.collapse(j, null, null); } }, 120);
      const share = st.gone.length / r.L.parts.length;
      if (st.gone.length === 1) this.g.ui?.toast?.(`The ${r.L.name} is damaged`, 4);
      if (share >= 0.5 && !st.fell) { st.fell = true; this.g.ui?.toast?.(`The ${r.L.name} has fallen. The world is watching.`, 6); this.g.bus?.emit('landmark:fallen', { id: r.L.id, name: r.L.name }); }
      return;
    }
  }

  _mat(d, part) {
    const c = d.c ?? part.c, mat = new THREE.MeshStandardMaterial({ color: c, roughness: d.glass ? 0.15 : 0.8, metalness: d.glass ? 0.7 : d.metal ? 0.6 : 0.05, emissive: d.emis ?? (d.t==='facade'?0x162232:0xffc070), emissiveIntensity: d.emis ? 0.9 : 0, side: d.open || d.t === 'beam' || d.t === 'sph' || d.t === 'facade' ? THREE.DoubleSide : THREE.FrontSide });
    if (d.lat && LATTICE) { const t = LATTICE.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, Math.round((d.w || 8) / 5)), Math.max(1, Math.round((d.h || 20) / 5))); Object.assign(mat, { alphaMap: t, alphaTest: 0.5 }); }
    if (d.glass) { mat.transparent = true; mat.opacity = 0.55; }
    mat.userData.base = new THREE.Color(c); mat.userData.lit = !!d.emis;mat.userData.nightScale=d.t==='facade'?.08:part.nightScale; return mat;
  }

  /** Damaged parts darken and scorch as they lose strength. */
  _tint() {
    const g = this.g, D2 = g.damage; if (!D2) return; const night = g.sky?.uniforms?.uNight?.value || 0; // floodlit at night, as most of them are
    for (const r of this.live.values()) for (const [i, k] of r.ids) { const m = r.meshes[k]; if (!m || !m.visible) continue; const hp = D2.hp.has(i) ? D2.hp.get(i) / Math.max(1, D2.maxHp(i)) : 1, want = 0.35 + 0.65 * hp; const kk = Math.abs((m.userData.k ?? 1) - want) > 0.02; if (kk) m.userData.k = want; m.traverse((o) => { if (!o.material?.userData?.base) return; if (kk) o.material.color.copy(o.material.userData.base).multiplyScalar(want); o.material.emissiveIntensity = o.material.userData.lit ? 0.4 + night * 0.8 : night * (o.material.userData.nightScale??.35) * hp; }); }
  }
}
