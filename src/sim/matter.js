// Solid matter as convex shapes, brought over from Hazzybae's own game "Seeker's Codex: Necromancer" (matter.js).
// Solid matter as convex shapes. One operation, "cut by a plane", does every kind of breaking:
// a slice is one cut, a shatter is many. No three.js or physics in here, so it can be tested alone.
export const OUT = 0, INNER = 1, CUT = 2; // face kinds: original skin, broken inside (still holds), sliced (does not hold)
let rnd = Math.random; export const setRandom = (f) => { rnd = f ?? Math.random; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const V = { sub, dot, cross, norm };

export function finish(faces) {
  let vol = 0, c = [0, 0, 0]; const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9], o = faces[0].p[0];
  for (const f of faces) { const a = sub(f.p[0], o); for (let i = 1; i < f.p.length - 1; i++) { const b = sub(f.p[i], o), d = sub(f.p[i + 1], o), t = dot(a, cross(b, d)) / 6; vol += t; for (let k = 0; k < 3; k++) c[k] += t * (a[k] + b[k] + d[k]) / 4; } for (const q of f.p) for (let k = 0; k < 3; k++) { if (q[k] < min[k]) min[k] = q[k]; if (q[k] > max[k]) max[k] = q[k]; } }
  const ok = vol > 1e-9; return { f: faces, vol, c: ok ? c.map((x, k) => x / vol + o[k]) : [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2], min, max };
}
/** Keeps the part of a shape where n.x <= d, and closes it with a new face. Returns null if nothing is left. */
export function clip(poly, n, d, kind, heat) {
  let lo = 1e9, hi = -1e9; for (const f of poly.f) for (const p of f.p) { const s = dot(n, p) - d; if (s < lo) lo = s; if (s > hi) hi = s; }
  if (hi <= 1e-5) return poly; if (lo >= -1e-5) return null;
  const faces = [], cap = [];
  for (const f of poly.f) {
    const out = []; for (let i = 0; i < f.p.length; i++) { const a = f.p[i], b = f.p[(i + 1) % f.p.length], sa = dot(n, a) - d, sb = dot(n, b) - d; if (sa <= 1e-6) out.push(a); if ((sa < -1e-6 && sb > 1e-6) || (sa > 1e-6 && sb < -1e-6)) { const t = sa / (sa - sb), q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; out.push(q); cap.push(q); } else if (Math.abs(sa) <= 1e-6) cap.push(a); }
    if (out.length > 2) faces.push({ p: out, n: f.n, k: f.k, h: f.h });
  }
  const u = []; for (const p of cap) if (!u.some(q => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) < 1e-4)) u.push(p);
  if (u.length > 2) { const c = u.reduce((s, p) => [s[0] + p[0] / u.length, s[1] + p[1] / u.length, s[2] + p[2] / u.length], [0, 0, 0]), e = norm(sub(u[0], c)), g = cross(n, e); u.sort((a, b) => { const p = sub(a, c), q = sub(b, c); return Math.atan2(dot(p, g), dot(p, e)) - Math.atan2(dot(q, g), dot(q, e)); }); faces.push({ p: u, n: [...n], k: kind, h: heat }); }
  return faces.length > 3 ? finish(faces) : null;
}
export function split(poly, n, d, kind = CUT, heat) { return [clip(poly, n, d, kind, heat), clip(poly, [-n[0], -n[1], -n[2]], -d, kind, heat)]; }
/** Breaks a shape into Voronoi cells around seed points. */
export function shatter(poly, seeds, kind = INNER) {
  const out = []; for (let i = 0; i < seeds.length; i++) { let c = poly, m; const cuts = []; for (let j = 0; j < seeds.length && c; j++) { if (i === j) continue; const a = seeds[i], b = seeds[j], e = sub(b, a), l = Math.hypot(...e); if (l < 1e-4) { c = null; break; } const n = [e[0] / l, e[1] / l, e[2] / l]; c = clip(c, n, (m = dot(n, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])), kind); cuts.push([n, m]); } if (c && c.vol > 4e-5) { c.cuts = cuts; out.push(c); } } return out;
}
export function seedsIn(poly, count, near, spread) {
  const s = []; for (let t = 0; s.length < count && t < count * 30; t++) { let p; if (near && t % 3) { p = [0, 1, 2].map(k => near[k] + (rnd() - .5) * 2 * spread * rnd()); } else p = [0, 1, 2].map(k => poly.min[k] + rnd() * (poly.max[k] - poly.min[k])); if (inside(poly, p)) s.push(p); } return s;
}
export const inside = (poly, p) => poly.f.every(f => dot(f.n, sub(p, f.p[0])) <= 1e-4);
export function hull(points) { const u = []; for (const f of points.f) for (const p of f.p) if (!u.some(q => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) < 1e-3)) u.push(p); return new Float32Array(u.flat()); }
export function map(poly, fn, rot = fn) { return finish(poly.f.map(f => ({ p: f.p.map(fn), n: rot(f.n), k: f.k }))); }
/** Distance from a point to a shape (0 inside; a close lower bound outside). */
export function dist(poly, p) { let m = -1e9; for (const f of poly.f) { const s = dot(f.n, sub(p, f.p[0])); if (s > m) m = s; } return Math.max(0, m); }
/** Do two shapes hold on to each other? True where they meet face to face, unless that face was sliced. */
export function holds(A, B, eps = .05) {
  for (let k = 0; k < 3; k++) if (A.min[k] > B.max[k] + eps || B.min[k] > A.max[k] + eps) return false;
  let best = -1e9, cutFace = false; const near = [];
  for (const [P, Q] of [[A, B], [B, A]]) for (const f of P.f) { let m = 1e9; const h = dot(f.n, f.p[0]); for (const g of Q.f) for (const p of g.p) { const s = dot(f.n, p) - h; if (s < m) m = s; } if (m > eps) return false; if (m > -.03 && !near.some(n => Math.abs(dot(n, f.n)) > .97)) near.push(f.n); if (m > best + 1e-4) { best = m; cutFace = f.k === CUT; } else if (m > best - .012 && f.k === CUT) cutFace = true; }
  return near.length < 2 && !cutFace;
}
/** A box, or a tapered block, or any upright prism, turned and placed. */
export function prism(ring, h, taper = 1) { // ring: [[x,z]...] counter-clockwise seen from above
  const n = ring.length, B = ring.map(([x, z]) => [x, -h / 2, z]), T = ring.map(([x, z]) => [x * taper, h / 2, z * taper]), f = [{ p: [...B].reverse(), k: OUT }, { p: T, k: OUT }]; for (let i = 0; i < n; i++) { const j = (i + 1) % n; f.push({ p: [B[i], B[j], T[j], T[i]], k: OUT }); }
  for (const q of f) { q.n = norm(cross(sub(q.p[1], q.p[0]), sub(q.p[2], q.p[0]))); } if (finish(f).vol < 0) for (const q of f) { q.p.reverse(); q.n = q.n.map(x => -x); } return finish(f);
}
export const box = (w, h, d, taper) => prism([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], h, taper);
export const ngon = (r, h, n = 8, taper = 1) => prism(Array.from({ length: n }, (_, i) => [Math.cos(i / n * 6.28318) * r, Math.sin(i / n * 6.28318) * r]), h, taper);
export function place(poly, x, y, z, ry = 0, rx = 0, rz = 0) {
  const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz);
  const r = ([a, b, c]) => { let p = a * cz - b * sz, q = a * sz + b * cz, s = c, t = q * cx - s * sx; s = q * sx + s * cx; q = t; return [p * cy + s * sy, q, -p * sy + s * cy]; };
  return map(poly, p => { const q = r(p); return [q[0] + x, q[1] + y, q[2] + z]; }, r);
}
export function rock(r, n = 9) { let c = box(r * 2, r * 2, r * 2); for (let i = 0; i < n; i++) { const v = norm([rnd() - .5, rnd() - .5, rnd() - .5]); c = clip(c, v, r * (.72 + rnd() * .25), OUT) || c; } return c; }

/* ---------- the painted skin: the real walls and roof, cut along with the solid they cover ----------
   A skin face is { p: [[x, y, z, u] ...], ... } with u the distance along its wall, so windows stay exactly where they were. */
export function clipSkin(skin, n, d) { // the parts where n.x <= d
  const out = []; for (const f of skin) { let lo = 1e9, hi = -1e9; for (const p of f.p) { const s = dot(n, p) - d; if (s < lo) lo = s; if (s > hi) hi = s; } if (hi <= 1e-4) { out.push(f); continue; } if (lo >= -1e-4) continue;
    const q = []; for (let i = 0; i < f.p.length; i++) { const a = f.p[i], b = f.p[(i + 1) % f.p.length], sa = dot(n, a) - d, sb = dot(n, b) - d; if (sa <= 0) q.push(a); if ((sa < 0 && sb > 0) || (sa > 0 && sb < 0)) { const t = sa / (sa - sb); q.push(a.map((v, k) => v + (b[k] - v) * t)); /* wall distance, texture place, paint: whatever a corner carries */ } } if (q.length > 2) out.push({ ...f, p: q }); }
  return out;
}
export const splitSkin = (skin, n, d) => [clipSkin(skin, n, d), clipSkin(skin, [-n[0], -n[1], -n[2]], -d)];
/** Where a ray (from o along d) goes in and out of a shape, or null. */
export function through(poly, o, d) { let a = 0, b = 1e9; for (const f of poly.f) { const v = dot(f.n, d), s = dot(f.n, sub(f.p[0], o)); if (Math.abs(v) < 1e-9) { if (s < 0) return null; continue; } const t = s / v; if (v < 0) { if (t > a) a = t; } else if (t < b) b = t; if (a > b) return null; } return [a, b]; }
/** Tilt a shape or a skin: lift(p) metres of extra height at each corner. Its faces are given their new directions. */
export const tilt = (poly, lift) => finish(poly.f.map((f) => { const p = f.p.map((q) => [q[0], q[1] + lift(q), q[2]]); let n = f.n; for (let i = 1; i + 1 < p.length; i++) { const c = cross(sub(p[i], p[0]), sub(p[i + 1], p[0])); if (Math.hypot(...c) > 1e-6) { n = norm(c); break; } } return { ...f, p, n }; }));
export const tiltSkin = (skin, lift) => skin.map((f) => ({ ...f, p: f.p.map((q) => { const o = [...q]; o[1] += lift(q); return o; }) }));
export function faceArea(f) { let x = 0, y = 0, z = 0; const o = f.p[0]; for (let i = 1; i + 1 < f.p.length; i++) { const c = cross(sub(f.p[i], o), sub(f.p[i + 1], o)); x += c[0]; y += c[1]; z += c[2]; } return Math.hypot(x, y, z) / 2; }
