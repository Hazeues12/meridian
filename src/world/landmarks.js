// Famous landmarks around the world, at their real places and roughly their real sizes, built from parts that can
// be broken. Each part goes into the building index, so flying into it, heat vision, smashes and thrown cars all
// damage it the same way as any building, and it breaks into real physics blocks. Parts stacked on a part that
// collapses lose their support and come down too, so knocking out the base of a tower brings the top down with it.
// Destroyed parts are remembered; crews rebuild a landmark a week (real time) after it falls.
import * as THREE from 'three';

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

/** The landmarks: id, name, country, lat, lon, and parts (x east, z south, metres; y above the ground). */
export const LANDMARKS = [
  { id: 'eiffel', name: 'Eiffel Tower', country: 'France', lat: 48.85837, lon: 2.29448, parts: lattice(0x6e5c48, 0x5e4e3e) },
  { id: 'tokyo-tower', name: 'Tokyo Tower', country: 'Japan', lat: 35.65858, lon: 139.74543, parts: lattice(0xe8642c, 0xf0f0f0, 333) },
  { id: 'liberty', name: 'Statue of Liberty', country: 'United States', lat: 40.68925, lon: -74.04450, parts: [B(0, 0, 90, 90, 0, 20, 0x9c9a92), B(0, 0, 20, 20, 20, 47, 0x9a8f80), CY(0, 0, 5.5, 47, 72, 0x5f9e8a, 4.6), CY(0, 0, 4.6, 72, 80, 0x5f9e8a, 3.4), CY(0, 0, 2.6, 80, 86, 0x5f9e8a, 2.2), B(3.2, 0, 1.8, 1.8, 80, 95, 0x5f9e8a), CY(3.2, 0, 1.6, 95, 99, 0xd6b24a, 2)] },
  { id: 'redeemer', name: 'Christ the Redeemer', country: 'Brazil', lat: -22.95192, lon: -43.21048, parts: [B(0, 0, 9, 9, 0, 8, 0xd8d2c6), CY(0, 0, 3.2, 8, 24, 0xe8e2d6, 2.4), B(0, 0, 28, 2.6, 24, 27, 0xe8e2d6), CY(0, 0, 1.4, 27, 33.8, 0xe8e2d6, 1.1)] },
  { id: 'big-ben', name: 'Elizabeth Tower (Big Ben)', country: 'United Kingdom', lat: 51.50073, lon: -0.12463, parts: [B(0, 0, 12, 12, 0, 55, 0xc8b07a), B(0, 0, 14, 14, 55, 68, 0xd2bc86), B(0, 0, 12, 12, 68, 78, 0xc8b07a), PY(0, 0, 11, 78, 96, 0x3c4a44)] },
  { id: 'giza', name: 'Great Pyramid of Giza', country: 'Egypt', lat: 29.97917, lon: 31.13417, parts: [PY(0, 0, 230, 0, 139, 0xc9b38a)] },
  { id: 'khafre', name: 'Pyramid of Khafre', country: 'Egypt', lat: 29.97611, lon: 31.13083, parts: [PY(0, 0, 215, 0, 136, 0xc2aa80)] },
  { id: 'burj', name: 'Burj Khalifa', country: 'United Arab Emirates', lat: 25.19718, lon: 55.27437, parts: [...tiers([[36, 150], [30, 150], [24, 150], [17, 135], [10, 75]], 0xb8c4cc), CO(0, 0, 6, 660, 828, 0xc8d2da)] },
  { id: 'cn-tower', name: 'CN Tower', country: 'Canada', lat: 43.64256, lon: -79.38706, parts: [CY(0, 0, 10, 0, 335, 0xc8c4bc, 7), CY(0, 0, 22, 335, 360, 0xb8b4ac), CY(0, 0, 5, 360, 447, 0xc8c4bc), CO(0, 0, 3, 447, 553, 0xd0d0d0)] },
  { id: 'space-needle', name: 'Space Needle', country: 'United States', lat: 47.62051, lon: -122.34931, parts: [CY(0, 0, 7, 0, 150, 0xe8e8e8, 4), CY(0, 0, 20, 150, 160, 0xf0f0f0), CO(0, 0, 9, 160, 184, 0xe0e0e0)] },
  { id: 'washington', name: 'Washington Monument', country: 'United States', lat: 38.88948, lon: -77.03528, parts: [B(0, 0, 16.8, 16.8, 0, 76, 0xe6e0d4), B(0, 0, 13.8, 13.8, 76, 152, 0xe6e0d4), PY(0, 0, 10.5, 152, 169, 0xe0dace)] },
  { id: 'capitol', name: 'United States Capitol', country: 'United States', lat: 38.88986, lon: -77.00905, parts: [B(0, 0, 229, 107, 0, 30, 0xeeeae2), CY(0, 0, 30, 30, 55, 0xf2eee6), DO(0, 0, 29, 55, 80, 0xf6f2ea), CY(0, 0, 4, 80, 88, 0xf2eee6)] },
  { id: 'gateway-arch', name: 'Gateway Arch', country: 'United States', lat: 38.62470, lon: -90.18478, parts: (() => { const P = [], c = 0xc8ccd0; for (const s of [-1, 1]) { let y = 0; for (const [x, h, w] of [[93, 48, 16], [86, 48, 14], [72, 40, 12], [50, 34, 10]]) { P.push(B(s * x, 0, w, 16, y, y + h, c)); y += h; } } P.push(B(0, 0, 112, 9, 170, 192, c)); return P; })() },
  { id: 'arc-triomphe', name: 'Arc de Triomphe', country: 'France', lat: 48.87380, lon: 2.29504, parts: [B(-16, 0, 13, 22, 0, 29, 0xd8c8a4), B(16, 0, 13, 22, 0, 29, 0xd8c8a4), B(0, 0, 45, 22, 29, 50, 0xdccca8)] },
  { id: 'colosseum', name: 'Colosseum', country: 'Italy', lat: 41.89021, lon: 12.49223, parts: [...ring(28, 94, 78, 12, 0, 30, 0xd2c2a0), ...ring(28, 94, 78, 12, 30, 48, 0xd8c8a6, (i) => i >= 16 && i <= 25)] },
  { id: 'pisa', name: 'Leaning Tower of Pisa', country: 'Italy', lat: 43.72297, lon: 10.39659, parts: Array.from({ length: 8 }, (_, i) => CY(0, i * 0.5, i === 7 ? 6 : 7.7, i * 7, i * 7 + 7, 0xeeeae0)) },
  { id: 'taj', name: 'Taj Mahal', country: 'India', lat: 27.17510, lon: 78.04215, parts: [B(0, 0, 95, 95, 0, 7, 0xe8e2d8), B(0, 0, 57, 57, 7, 35, 0xf2eee6), CY(0, 0, 14, 35, 45, 0xf2eee6), DO(0, 0, 17, 45, 73, 0xf6f2ea), CO(0, 0, 1.2, 73, 78, 0xd6b24a), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => CY(a * 43, b * 43, 3, 7, 47, 0xf2eee6, 2.6))] },
  { id: 'st-peters', name: "St Peter's Basilica", country: 'Vatican City', lat: 41.90216, lon: 12.45394, parts: [B(0, 0, 200, 140, 0, 45, 0xd8ccb0), CY(0, 0, 24, 45, 72, 0xdcd0b4), DO(0, 0, 21, 72, 119, 0xa8b0a8), CY(0, 0, 4, 119, 136, 0xdcd0b4)] },
  { id: 'hagia-sophia', name: 'Hagia Sophia', country: 'Turkey', lat: 41.00859, lon: 28.98017, parts: [B(0, 0, 75, 70, 0, 30, 0xd8a888), DO(0, 0, 16, 30, 55, 0x9aa4a8), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => CY(a * 42, b * 40, 2, 0, 60, 0xe8dcd0))] },
  { id: 'opera-house', name: 'Sydney Opera House', country: 'Australia', lat: -33.85678, lon: 151.21530, parts: [B(0, 0, 120, 180, 0, 8, 0xc8bca8), ...[-60, -25, 10, 42].map((z, i) => DO(-18, z, 22 - i * 2, 8, 65 - i * 6, 0xf4f2ea)), ...[-50, -18, 14].map((z, i) => DO(24, z, 18 - i * 2, 8, 52 - i * 6, 0xf4f2ea))] },
  { id: 'petronas', name: 'Petronas Towers', country: 'Malaysia', lat: 3.15785, lon: 101.71165, parts: [-29, 29].flatMap((x) => [CY(x, 0, 23, 0, 300, 0xc0c8d0, 20), CY(x, 0, 18, 300, 375, 0xc8d0d8, 12), CO(x, 0, 4, 375, 452, 0xd0d8e0)]) },
  { id: 'golden-gate-n', name: 'Golden Gate Bridge (north tower)', country: 'United States', lat: 37.82730, lon: -122.47867, parts: [B(-14, 0, 10, 10, 0, 227, 0xc0362c), B(14, 0, 10, 10, 0, 227, 0xc0362c)] },
  { id: 'golden-gate-s', name: 'Golden Gate Bridge (south tower)', country: 'United States', lat: 37.81070, lon: -122.47760, parts: [B(-14, 0, 10, 10, 0, 227, 0xc0362c), B(14, 0, 10, 10, 0, 227, 0xc0362c)] },
  { id: 'tower-bridge', name: 'Tower Bridge', country: 'United Kingdom', lat: 51.50546, lon: -0.07536, parts: [B(0, -60, 20, 20, 0, 55, 0xc8b89c), PY(0, -60, 18, 55, 65, 0x5a6a70), B(0, 60, 20, 20, 0, 55, 0xc8b89c), PY(0, 60, 18, 55, 65, 0x5a6a70)] },
  { id: 'st-basils', name: "St Basil's Cathedral", country: 'Russia', lat: 55.75253, lon: 37.62308, parts: [B(0, 0, 12, 12, 0, 30, 0xb84030), CO(0, 0, 6, 30, 47, 0xd8b048), ...[0xc0302a, 0x2a8a4a, 0x2a5aa8, 0xd8a830, 0x30a090, 0xc85a2a, 0x8a2a6a, 0x3a9a3a].flatMap((c, i) => { const t = (i / 8) * 6.283, x = Math.cos(t) * 16, z = Math.sin(t) * 16; return [CY(x, z, 4, 0, 20, 0xb84030), DO(x, z, 5, 20, 28, c)]; })] },
  { id: 'brandenburg', name: 'Brandenburg Gate', country: 'Germany', lat: 52.51628, lon: 13.37770, parts: [...[-25, -15, -5, 5, 15, 25].map((x) => B(x, 0, 2.4, 11, 0, 15, 0xd8ccb0)), B(0, 0, 65, 11, 15, 20, 0xdcd0b4), B(0, 0, 6, 4, 20, 26, 0x5a8a78)] },
  { id: 'parthenon', name: 'Parthenon', country: 'Greece', lat: 37.97153, lon: 23.72667, parts: [B(0, 0, 70, 31, 0, 3, 0xe0d8c8), ...(() => { const P = []; for (let i = 0; i < 17; i++) for (const z of [-14, 14]) P.push(CY(-33 + i * 4.125, z, 0.95, 3, 13.4, 0xe6dece)); for (let i = 1; i < 7; i++) for (const x of [-33, 33]) P.push(CY(x, -14 + i * 4, 0.95, 3, 13.4, 0xe6dece)); return P; })(), B(-24, -14, 22, 2.6, 13.4, 16, 0xe0d8c8), B(-24, 14, 22, 2.6, 13.4, 16, 0xe0d8c8)] },
  { id: 'stonehenge', name: 'Stonehenge', country: 'United Kingdom', lat: 51.17886, lon: -1.82621, parts: [...ring(30, 16.5, 16.5, 1.1, 0, 4.1, 0x9a968c, (i) => i % 4 === 3), ...[[-6, -3], [-3, -6], [3, -6], [6, -3], [0, 6]].flatMap(([x, z]) => [B(x - 1.2, z, 1.6, 1.2, 0, 7, 0x8e8a80), B(x + 1.2, z, 1.6, 1.2, 0, 7, 0x8e8a80), B(x, z, 4.6, 1.4, 7, 8, 0x8e8a80)])] },
  { id: 'great-wall', name: 'Great Wall at Badaling', country: 'China', lat: 40.35398, lon: 116.01637, own: true, parts: (() => { const P = []; for (let i = -6; i <= 6; i++) { P.push(B(i * 40, i * 18, 40, 6.5, 0, 7.8, 0xa8a090, -0.42)); if (i % 3 === 0) P.push(B(i * 40, i * 18, 11, 11, 0, 12, 0x9c9484)); } return P; })() },
  { id: 'angkor', name: 'Angkor Wat', country: 'Cambodia', lat: 13.41250, lon: 103.86700, parts: [B(0, 0, 187, 215, 0, 4, 0x9c8c70), B(0, 0, 115, 100, 4, 10, 0xa29276), B(0, 0, 75, 75, 10, 23, 0xa89a7c), CO(0, 0, 12, 23, 65, 0x9c8c70), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => CO(a * 30, b * 30, 7, 23, 50, 0x9c8c70))] },
  { id: 'sagrada', name: 'Sagrada Família', country: 'Spain', lat: 41.40363, lon: 2.17436, parts: [B(0, 0, 90, 60, 0, 45, 0xc8b496), CO(0, 0, 10, 45, 172, 0xd2c0a2), ...[-30, -10, 10, 30].flatMap((x) => [CO(x, -34, 4, 0, 105, 0xc8b496), CO(x, 34, 4, 0, 100, 0xc8b496)])] },
  { id: 'chichen-itza', name: 'El Castillo, Chichén Itzá', country: 'Mexico', lat: 20.68296, lon: -88.56868, parts: [...Array.from({ length: 9 }, (_, i) => B(0, 0, 55.3 - i * 4.2, 55.3 - i * 4.2, i * 2.67, (i + 1) * 2.67, 0xb8aa8c)), B(0, 0, 13, 13, 24, 30, 0xb0a284)] },
  { id: 'marina-bay', name: 'Marina Bay Sands', country: 'Singapore', lat: 1.28340, lon: 103.86070, parts: [...[-120, 0, 120].map((x) => B(x, 0, 40, 26, 0, 194, 0xd8dce0)), B(0, 0, 340, 38, 194, 200, 0xc8d0c8)] },
  { id: 'moai', name: 'Moai of Ahu Tongariki', country: 'Chile', lat: -27.12568, lon: -109.27675, parts: [B(0, 0, 100, 6, 0, 3, 0x6a645c), ...Array.from({ length: 15 }, (_, i) => B(-46 + i * 6.6, 0, 2.6, 2, 3, 12, 0x7a6e62))] },
];

const LATTICE = (() => { if (typeof document === 'undefined') return null; const S = 64, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(2, 2, S - 4, S - 4); g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(S, S); g.moveTo(S, 0); g.lineTo(0, S); g.moveTo(0, S / 2); g.lineTo(S, S / 2); g.stroke(); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
const D = Math.PI / 180;
/** The ground plan of a part as a polygon (metres, landmark-local): the shape the building index uses. Pure. */
export function footprint(p) {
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

function partMesh(p, mat) {
  const h = p.y1 - p.y0; let g;
  if (p.s === 'box') g = new THREE.BoxGeometry(p.w, h, p.d);
  else if (p.s === 'cyl') g = new THREE.CylinderGeometry(p.r2 ?? p.r, p.r, h, 24);
  else if (p.s === 'pyr') { g = new THREE.ConeGeometry(p.w / Math.SQRT2, h, 4); g.rotateY(Math.PI / 4); }
  else { g = new THREE.SphereGeometry(p.r, 28, 12, 0, 2 * Math.PI, 0, Math.PI / 2); g.scale(1, h / p.r, 1); g.translate(0, -h / 2, 0); }
  const m = new THREE.Mesh(g, mat); m.position.set(p.x, (p.y0 + p.y1) / 2, p.z); if (p.s === 'box') m.rotation.y = -(p.rot || 0); m.castShadow = m.receiveShadow = true; return m;
}

export class Landmarks {
  constructor(game) { this.g = game; this.live = new Map(); this.t = 0; this.root = new THREE.Group(); game.scene.add(this.root); game.state.landmarks ||= {}; game.bus?.on('building:collapsed', (e) => this._collapsed(e)); }

  /** Landmarks near (lat, lon), nearest first, with distance in km. */
  near(lat, lon, km = 50) {
    const out = []; for (const L of LANDMARKS) { const d = 6371 * 2 * Math.asin(Math.sqrt(Math.sin(((L.lat - lat) * D) / 2) ** 2 + Math.cos(lat * D) * Math.cos(L.lat * D) * Math.sin(((L.lon - lon) * D) / 2) ** 2)); if (d <= km) out.push({ L, d }); }
    return out.sort((a, b) => a.d - b.d);
  }

  update(dt) {
    this.t += dt; if (this.t < 1.5) { this._tint(); return; } this.t = 0;
    const g = this.g, f = g.frame, ll = f.toLL(g.fs.x, g.fs.z), key = `${f.lat0},${f.lon0}`;
    for (const [id, r] of this.live) if (r.frame !== key || this.near(ll.lat, ll.lon, 14).every((n) => n.L.id !== id)) this._remove(id);
    if (g.space?.active) return;
    for (const { L } of this.near(ll.lat, ll.lon, 9)) { if (!this.live.has(L.id)) this._add(L, key); else this._clearSite(this.live.get(L.id)); }
  }

  _add(L, frameKey) {
    const g = this.g, st = (g.state.landmarks[L.id] ||= { gone: [], t: 0 });
    if (st.gone.length && st.t && Date.now() - st.t > 7 * 864e5) { st.gone = []; st.t = 0; g.ui?.toast?.(`${L.name} has been rebuilt`, 4); }
    const p = g.frame.toLocal(L.lat, L.lon), skip = new Set(st.gone), { arrays, map } = landmarkArrays(L, p.x, p.z, skip);
    if (!map.length) { this.live.set(L.id, { L, frame: frameKey, blk: null, meshes: [], map, ids: new Map(), x: p.x, z: p.z }); return; }
    const ground = (x, z) => g.env.groundAt(x, z), g0 = ground(p.x, p.z), blk = g.buildings.addBlock(arrays, ground), ids = new Map();
    const grp = new THREE.Group(); grp.position.set(p.x, g0, p.z); this.root.add(grp); const meshes = [];
    map.forEach((k, j) => {
      const i = blk.start + j, I = g.buildings, part = L.parts[k];
      if (!L.own) { I.base[i] = g0; I.top[i] = g0 + I.hgt[i]; I.bot[i] = I.minh[i] > 0 ? g0 + I.minh[i] : g0 - 2; } // one level for the whole monument
      ids.set(i, k);
      const mat = new THREE.MeshStandardMaterial({ color: part.c, roughness: 0.82, metalness: part.c === 0xc8ccd0 || part.c === 0xb8c4cc ? 0.6 : 0.05, emissive: 0xffc070, emissiveIntensity: 0 });
      if (part.lat && LATTICE) { const t = LATTICE.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, Math.round(part.w / 6)), Math.max(1, Math.round((part.y1 - part.y0) / 6))); Object.assign(mat, { alphaMap: t, alphaTest: 0.5, side: THREE.DoubleSide, transparent: false }); }
      const m = partMesh(part, mat); if (L.own) m.position.y += I.base[i] - g0; grp.add(m); meshes[k] = m; mat.userData.base = new THREE.Color(part.c);
    });
    const r = { L, frame: frameKey, blk, grp, meshes, map, ids, x: p.x, z: p.z, R: Math.max(...L.parts.map((q) => Math.hypot(q.x, q.z) + Math.max(q.w || 0, q.d || 0, (q.r || 0) * 2))) };
    this.live.set(L.id, r); this._clearSite(r);
    g.bus?.emit('landmark:near', { id: L.id, name: L.name });
  }

  /** Map buildings already standing where the landmark is (plain boxes from map data) give way to the landmark. */
  _clearSite(r) {
    const g = this.g, I = g.buildings; if (!r.blk) return;
    I.queryRadius(r.x, r.z, r.R * 0.9, (i) => { if (r.ids.has(i) || !I.alive[i] || (i >= r.blk.start && i < r.blk.start + r.blk.n)) return; const cx = (I.bb[4 * i] + I.bb[4 * i + 2]) / 2, cz = (I.bb[4 * i + 1] + I.bb[4 * i + 3]) / 2; if (Math.hypot(cx - r.x, cz - r.z) < r.R * 0.85) g.city?.hide?.(i); });
  }

  _remove(id) {
    const r = this.live.get(id); if (!r) return; this.live.delete(id);
    if (r.blk) { this.g.damage?.forget(r.blk.start, r.blk.n); this.g.buildings.removeBlock(r.blk); }
    if (r.grp) { this.root.remove(r.grp); r.grp.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
  }

  _collapsed(e) {
    for (const r of this.live.values()) {
      if (!r.ids.has(e.id)) continue;
      const k = r.ids.get(e.id), m = r.meshes[k]; if (m) m.visible = false;
      const st = this.g.state.landmarks[r.L.id] ||= { gone: [], t: 0 }; if (!st.gone.includes(k)) st.gone.push(k); st.t = Date.now();
      // anything that was resting on what fell, and now rests on nothing, comes down next (legs gone: the platform falls)
      const I = this.g.buildings, ov = (a, b) => I.bb[4 * a] < I.bb[4 * b + 2] && I.bb[4 * a + 2] > I.bb[4 * b] && I.bb[4 * a + 1] < I.bb[4 * b + 3] && I.bb[4 * a + 3] > I.bb[4 * b + 1];
      setTimeout(() => { for (const [j] of r.ids) { if (!I.alive[j] || I.minh[j] <= 0) continue; let held = false; for (const [q] of r.ids) if (q !== j && I.alive[q] && Math.abs(I.top[q] - I.bot[j]) < 2.5 && ov(q, j)) { held = true; break; } if (!held) this.g.damage?.collapse(j, null, null); } }, 120);
      const share = st.gone.length / r.L.parts.length;
      if (st.gone.length === 1) this.g.ui?.toast?.(`The ${r.L.name} is damaged`, 4);
      if (share >= 0.5 && !st.fell) { st.fell = true; this.g.ui?.toast?.(`The ${r.L.name} has fallen. The world is watching.`, 6); this.g.bus?.emit('landmark:fallen', { id: r.L.id, name: r.L.name }); }
      return;
    }
  }

  /** Damaged parts darken and scorch as they lose strength. */
  _tint() {
    const g = this.g, D2 = g.damage; if (!D2) return; const night = g.sky?.uniforms?.uNight?.value || 0; // floodlit at night, as most of them are
    for (const r of this.live.values()) for (const [i, k] of r.ids) { const m = r.meshes[k]; if (!m || !m.visible) continue; const hp = D2.hp.has(i) ? D2.hp.get(i) / Math.max(1, D2.maxHp(i)) : 1, want = 0.35 + 0.65 * hp; if (Math.abs((m.userData.k ?? 1) - want) > 0.02) { m.userData.k = want; m.material.color.copy(m.material.userData.base).multiplyScalar(want); } m.material.emissiveIntensity = night * 0.35 * hp; }
  }
}
