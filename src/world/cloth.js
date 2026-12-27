// Cloth that hangs and flies by its own weight and the real wind: flags on roof poles near you. Each is a net of 13 by 8 points tied by threads (the same kind of
// simulation as the hero's cape); the wind pushes on each little face by how squarely it meets it, which is what makes a flag roll and snap by itself.
// Only flags that can be drawn exactly from plain shapes are used; elsewhere no flag flies rather than a wrong one. Which roofs carry a pole is made up.
import * as THREE from 'three';
export const NX = 13, NY = 8;
const V = (...c) => ({ d: 'v', c }), Hh = (...c) => ({ d: 'h', c }), X = (bg, a, b) => ({ d: 'x', bg, a, b }), O = (bg, o, at = 0.5) => ({ d: 'o', bg, o, at });
/** ISO number -> how to draw it. */
export const FLAGS = { 250: V('#002654', '#fff', '#ce1126'), 380: V('#009246', '#fff', '#ce2b37'), 56: V('#111', '#fdda24', '#ef3340'), 372: V('#169b62', '#fff', '#ff883e'), 642: V('#002b7f', '#fcd116', '#ce1126'), 566: V('#008751', '#fff', '#008751'), 466: V('#14b53a', '#fcd116', '#ce1126'), 324: V('#ce1126', '#fcd116', '#009460'), 384: V('#f77f00', '#fff', '#009e60'), 148: V('#002664', '#fecb00', '#c60c30'), 604: V('#d91023', '#fff', '#d91023'),
  276: Hh('#111', '#dd0000', '#ffce00'), 528: Hh('#ae1c28', '#fff', '#21468b'), 442: Hh('#ed2939', '#fff', '#00a1de'), 40: Hh('#ed2939', '#fff', '#ed2939'), 348: Hh('#ce2939', '#fff', '#477050'), 100: Hh('#fff', '#00966e', '#d62612'), 233: Hh('#0072ce', '#111', '#fff'), 440: Hh('#fdb913', '#006a44', '#c1272d'), 428: Hh('#9e3039', '#9e3039', '#fff', '#9e3039', '#9e3039'), 804: Hh('#0057b7', '#ffd700'), 616: Hh('#fff', '#dc143c'), 360: Hh('#ce1126', '#fff'), 492: Hh('#ce1126', '#fff'), 51: Hh('#d90012', '#0033a0', '#f2a800'), 170: Hh('#fcd116', '#fcd116', '#003893', '#ce1126'), 887: Hh('#ce1126', '#fff', '#111'), 694: Hh('#1eb53a', '#fff', '#0072c6'), 266: Hh('#009e60', '#fcd116', '#3a75c4'), 764: Hh('#a51931', '#f4f5f8', '#2d2a4a', '#2d2a4a', '#f4f5f8', '#a51931'),
  208: X('#c8102e', '#fff'), 752: X('#006aa7', '#fecc02'), 246: X('#fff', '#003580'), 578: X('#ba0c2f', '#fff', '#00205b'), 352: X('#02529c', '#fff', '#dc1e35'), 392: O('#fff', '#bc002d'), 50: O('#006a4e', '#f42a41', 0.45), 756: { d: 'swiss' }, 840: { d: 'us' } };
export function paintFlag(q, c, w, h) { // q: 2D context
  const R = (x, y, a, b, f) => { q.fillStyle = f; q.fillRect(x * w, y * h, a * w, b * h); };
  if (c.d === 'v') c.c.forEach((f, i) => R(i / c.c.length, 0, 1 / c.c.length + 0.01, 1, f)); else if (c.d === 'h') c.c.forEach((f, i) => R(0, i / c.c.length, 1, 1 / c.c.length + 0.01, f));
  else if (c.d === 'x') { R(0, 0, 1, 1, c.bg); R(0.29, 0, 0.13, 1, c.a); R(0, 0.40, 1, 0.20, c.a); if (c.b) { R(0.322, 0, 0.066, 1, c.b); R(0, 0.45, 1, 0.10, c.b); } }
  else if (c.d === 'o') { R(0, 0, 1, 1, c.bg); q.fillStyle = c.o; q.beginPath(); q.arc(c.at * w, h / 2, h * 0.3, 0, 7); q.fill(); }
  else if (c.d === 'swiss') { R(0, 0, 1, 1, '#d52b1e'); q.fillStyle = '#fff'; q.fillRect(w / 2 - h * 0.1, h * 0.2, h * 0.2, h * 0.6); q.fillRect(w / 2 - h * 0.3, h * 0.4, h * 0.6, h * 0.2); }
  else { for (let i = 0; i < 13; i++) R(0, i / 13, 1, 1 / 13 + 0.004, i % 2 ? '#fff' : '#b31942'); R(0, 0, 0.4, 7 / 13, '#0a3161'); q.fillStyle = '#fff'; for (let r = 0; r < 9; r++) for (let k = 0; k < (r % 2 ? 5 : 6); k++) { const x = (r % 2 ? 0.0667 : 0.0333) + k * 0.0667, y = (r + 1) * 0.0538, s = h * 0.0215; q.beginPath(); for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + j * Math.PI / 5, m = j % 2 ? s * 0.42 : s; q.lineTo(x * w + Math.cos(a) * m, y * h + Math.sin(a) * m); } q.fill(); } }
}
/** One flag, first column tied to the pole. All numbers in metres, seconds and rough kilograms. */
export class Cloth {
  constructor(w = 2.7, h = 1.7) { this.w = w; this.h = h; const N = NX * NY; this.p = new Float64Array(N * 3); this.q = new Float64Array(N * 3); this.acc = 0; this.t = 0; const L = this.L = [], id = (i, j) => j * NX + i, link = (a, b) => L.push([a, b, 0]);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { if (i) link(id(i - 1, j), id(i, j)); if (j) link(id(i, j - 1), id(i, j)); if (i && j) { link(id(i - 1, j - 1), id(i, j)); link(id(i, j - 1), id(i - 1, j)); } if (i > 1) link(id(i - 2, j), id(i, j)); } for (const l of L) l[2] = Math.hypot(((l[0] % NX) - (l[1] % NX)) / (NX - 1) * w, (Math.floor(l[0] / NX) - Math.floor(l[1] / NX)) / (NY - 1) * h); this.rest(1, 0); }
  _len(a, b) { const p = this.p; return Math.sqrt((p[3 * a] - p[3 * b]) ** 2 + (p[3 * a + 1] - p[3 * b + 1]) ** 2 + (p[3 * a + 2] - p[3 * b + 2]) ** 2); }
  rest(dx, dz) { for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k = (j * NX + i) * 3, s = i / (NX - 1) * this.w; this.p[k] = dx * s; this.p[k + 1] = -j / (NY - 1) * this.h; this.p[k + 2] = dz * s; this.p[k] -= dz * 0.05 * Math.sin(i * 1.1 + j); this.p[k + 2] += dx * 0.05 * Math.sin(i * 1.1 + j); } this.q.set(this.p); }
  step(dt, wx, wz) { this.acc = Math.min(0.05, this.acc + dt); while (this.acc >= 1 / 60) { this.acc -= 1 / 60; this._sub(1 / 60, wx, wz); } }
  _sub(dt, wx, wz) {
    const { p, q, L } = this, sp = Math.sqrt(wx * wx + wz * wz), t = (this.t += dt), gust = 1 + 0.28 * Math.sin(t * 0.83) + 0.17 * Math.sin(t * 2.1 + 1), ux = sp ? wx / sp : 1, uz = sp ? wz / sp : 0;
    for (let j = 0; j < NY; j++) for (let i = 1; i < NX; i++) { const k = (j * NX + i) * 3, l = k - 3, r = i < NX - 1 ? k + 3 : k, u = j ? k - NX * 3 : k, d = j < NY - 1 ? k + NX * 3 : k;
      const ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2], bx = p[d] - p[u], by = p[d + 1] - p[u + 1], bz = p[d + 2] - p[u + 2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const m = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= m; ny /= m; nz /= m;
      const vx = (p[k] - q[k]) / dt, vy = (p[k + 1] - q[k + 1]) / dt, vz = (p[k + 2] - q[k + 2]) / dt, eddy = Math.sin(t * (3 + sp * 0.9) - i * 0.95 + j * 0.35) * 0.30 * (i / NX), W = Math.max(0.5, sp * gust), ax2 = W * (ux - uz * eddy) - vx, az2 = W * (uz + ux * eddy) - vz, face = (ax2 * nx - vy * ny + az2 * nz) * Math.min(1.6, 0.35 + 0.05 * W);
      const fx = nx * face * 3.4 + ax2 * 0.55, fy = ny * face * 3.4 - vy * 0.3 - 9.8, fz = nz * face * 3.4 + az2 * 0.55; const X = p[k], Y = p[k + 1], Z = p[k + 2]; p[k] += (X - q[k]) * 0.985 + fx * dt * dt; p[k + 1] += (Y - q[k + 1]) * 0.985 + fy * dt * dt; p[k + 2] += (Z - q[k + 2]) * 0.985 + fz * dt * dt; q[k] = X; q[k + 1] = Y; q[k + 2] = Z; }
    for (let n = 0; n < 5; n++) for (const [a, b, r] of L) { const A = a * 3, B = b * 3, dx = p[B] - p[A], dy = p[B + 1] - p[A + 1], dz = p[B + 2] - p[A + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, pa = a % NX === 0, pb = b % NX === 0; if (pa && pb) continue; const f = (d - r) / d * (pa || pb ? 1 : 0.5); if (!pa) { p[A] += dx * f; p[A + 1] += dy * f; p[A + 2] += dz * f; } if (!pb) { p[B] -= dx * f; p[B + 1] -= dy * f; p[B + 2] -= dz * f; } }
  }
}
const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
export class Flags {
  constructor(g, { n = 5, R = 190 } = {}) {
    this.g = g; this.R = R; this.t = 0; this.root = new THREE.Group(); this.root.name = 'Flags'; g.scene.add(this.root); this.tex = new Map(); const idx = []; for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = j * NX + i; idx.push(a, a + NX, a + 1, a + 1, a + NX, a + NX + 1); }
    const uv = new Float32Array(NX * NY * 2); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { uv[2 * (j * NX + i)] = i / (NX - 1); uv[2 * (j * NX + i) + 1] = 1 - j / (NY - 1); } const pole = new THREE.CylinderGeometry(0.045, 0.07, 1, 8).translate(0, 0.5, 0), ball = new THREE.SphereGeometry(0.1, 10, 8), steel = new THREE.MeshStandardMaterial({ color: 0xd8dadb, roughness: 0.35, metalness: 0.5 }), gilt = new THREE.MeshStandardMaterial({ color: 0xc9a243, roughness: 0.3, metalness: 0.6 });
    this.f = Array.from({ length: n }, () => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NX * NY * 3), 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(NX * NY * 3), 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); const root = new THREE.Group(), mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })), P = new THREE.Mesh(pole, steel), b = new THREE.Mesh(ball, gilt); mesh.frustumCulled = false; mesh.castShadow = P.castShadow = true; root.add(mesh, P, b); root.visible = false; this.root.add(root); return { root, mesh, P, b, cloth: new Cloth(), id: null }; });
    this.stats = { up: 0 };
  }
  reset() { for (const f of this.f) { f.id = null; f.root.visible = false; } this.t = 0; }
  _texture(id) { let t = this.tex.get(id); if (!t) { const c = document.createElement('canvas'); c.width = 384; c.height = 240; paintFlag(c.getContext('2d'), FLAGS[id], 384, 240); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.tex.set(id, t); } return t; }
  _place() {
    const g = this.g, B = g.buildings, c = g.camera.position, id = g.town?.region?.id; if (!FLAGS[id]) return this.reset(); const list = [];
    B.queryRadius(c.x, c.z, this.R, (i) => { const tall = B.top[i] - B.base[i]; if (!B.alive[i] || tall < 11 || tall > 75 || B.roofPlans.has(i)) return; const x = (B.bb[4 * i] + B.bb[4 * i + 2]) / 2, z = (B.bb[4 * i + 1] + B.bb[4 * i + 3]) / 2; if (hash(Math.round(x), Math.round(z)) > 0.07 || B.containsAt(x, B.top[i] - 0.4, z) !== i) return; list.push([Math.hypot(x - c.x, z - c.z), i, x, z]); });
    list.sort((a, b) => a[0] - b[0]); const want = list.slice(0, this.f.length); for (const f of this.f) if (f.id != null && !want.some((w) => w[1] === f.id)) { f.id = null; f.root.visible = false; }
    for (const [, i, x, z] of want) { if (this.f.some((f) => f.id === i)) continue; const f = this.f.find((q) => q.id == null); if (!f) break; f.id = i; const y = B.exact.has(i) ? B.roofAt(i, x, z) : B.top[i]; f.H = 7.5; f.root.position.set(x, y > 0 ? y : B.top[i], z); f.P.scale.y = f.H; f.b.position.y = f.H + 0.07; f.mesh.position.y = f.H - 0.2; f.mesh.material.map = this._texture(id); f.mesh.material.needsUpdate = true; const w = g.weather.wind, l = Math.hypot(w.x, w.z) || 1; f.cloth.rest(w.x / l, w.z / l); f.root.visible = true; }
    this.stats.up = want.length;
  }
  update(dt) {
    const g = this.g, c = g.camera.position; this.root.visible = !g.space?.active && !g.underwater?.active && c.y - g.terrain.groundAt(c.x, c.z) < 600; if (!this.root.visible) return; if ((this.t -= dt) <= 0) { this.t = 1.1; this._place(); } const w = g.weather.wind;
    for (const f of this.f) { if (f.id == null) continue; if (!g.buildings.alive[f.id]) { f.id = null; f.root.visible = false; continue; } let gx = 0, gz = 0; const h = g.fs, dx = f.root.position.x - h.x, dy = f.root.position.y + 6 - h.y, dz = f.root.position.z - h.z, d = Math.hypot(dx, dy, dz); if (d < 45) { const k = (1 - d / 45) * 0.8; gx = h.vx * k; gz = h.vz * k; } // the wake of someone flying past
      f.cloth.step(dt, Math.max(-45, Math.min(45, w.x * 1.35 + gx)), Math.max(-45, Math.min(45, w.z * 1.35 + gz))); const a = f.mesh.geometry.attributes; a.position.array.set(f.cloth.p); a.position.needsUpdate = true; f.mesh.geometry.computeVertexNormals(); }
  }
}
