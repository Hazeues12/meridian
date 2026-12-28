// What holds a building up. A building is a set of solid pieces that hold on to each other where they meet; the lowest stand on the ground. Cut the holds, carve
// pieces out, or overload what is left, and whatever is no longer held up comes away. The rules (bonds, load, islands) are brought over from Hazzybae's own
// game "Seeker's Codex: Necromancer" (engine.js) and scaled from stone houses to city buildings. No three.js or physics engine in here, so it can be tested alone.
import * as M from './matter.js';
const { dot, sub, norm, cross } = M.V;
let uid = 1;
/** kg per cubic metre of the whole building, air included; hold: times its normal load it can carry; snap: m/s lost in a blow that breaks it; hue of a broken face. */
export const FRAMES = {
  brick: { density: 330, hold: 2.3, snap: 4.6, rubble: [0.42, 0.24, 0.18] },
  concrete: { density: 290, hold: 2.8, snap: 6.5, rubble: [0.46, 0.45, 0.42] },
  steel: { density: 210, hold: 3.4, snap: 8, rubble: [0.44, 0.45, 0.46] }
};
export const frameOf = (h) => (h > 55 ? 'steel' : h < 13 ? 'brick' : 'concrete');
export const piece = (poly, skin, o = {}) => ({ id: uid++, poly, skin, bonds: new Set(), anchor: false, gen: 0, ...o });

function hull2(pts) { // counter-clockwise ring round the points
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l) => { const o = []; for (const q of l) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (q[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (q[0] - o.at(-2)[0]) <= 1e-6) o.pop(); o.push(q); } o.pop(); return o; };
  return [...half(p), ...half([...p].reverse())];
}
function clip2(poly, ax, v, keepBelow) { const out = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], sa = keepBelow ? a[ax] - v : v - a[ax], sb = keepBelow ? b[ax] - v : v - b[ax]; if (sa <= 0) out.push(a); if (sa * sb < 0) { const t = sa / (sa - sb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return out; }
const area2 = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };

/**
 * The plan of a building cut into blocks: [{ ring: [[u, v]...], a, b }], convex, in the frame of its bounding box (half sizes ha, hb).
 * Blocks are at least `size` metres across; where the building has an inside corner the block fills it, which no one sees until it breaks.
 */
export function plan(poly, ha, hb, size) {
  const na = Math.max(1, Math.round((2 * ha) / size)), nb = Math.max(1, Math.round((2 * hb) / size)), out = [];
  for (let a = 0; a < na; a++) { const u0 = -ha + (2 * ha * a) / na, u1 = -ha + (2 * ha * (a + 1)) / na, strip = clip2(clip2(poly, 0, u1, true), 0, u0, false); if (strip.length < 3) continue;
    for (let b = 0; b < nb; b++) { const v0 = -hb + (2 * hb * b) / nb, v1 = -hb + (2 * hb * (b + 1)) / nb, r = clip2(clip2(strip, 1, v1, true), 1, v0, false); if (r.length < 3 || area2(r) < 1.5) continue; const ring = hull2(r); if (ring.length > 2) out.push({ ring, a, b, area: area2(r) }); } }
  return { cells: out, na, nb };
}
/**
 * Solid pieces for a building. poly/ha/hb/cos/sin: its footprint box; h: height; skin: its drawn faces in metres from the middle of its base; roof(u, v): real height there.
 */
export function blocks({ poly, ha, hb, cos, sin, h, skin = [], roof = null, cap = 160, least = 8, floating = false }) {
  let s = least, P, nh; for (;;) { P = plan(poly, ha, hb, s); nh = Math.max(1, Math.round(h / (s * 1.15))); if (P.cells.length * nh <= cap || s > 200) break; s *= 1.12; }
  const U = [cos, 0, sin], Vv = [-sin, 0, cos], { na, nb } = P, step = h / nh, cut = (list, n, k, lo, w) => { const bins = []; let rest = list; for (let i = 0; i < k - 1; i++) { const [x, y] = M.splitSkin(rest, n, lo + (w * (i + 1)) / k); bins.push(x); rest = y; } bins.push(rest); return bins; };
  const coat = new Map(); cut(skin, U, na, -ha, 2 * ha).forEach((A, a) => cut(A, Vv, nb, -hb, 2 * hb).forEach((B, b) => cut(B, [0, 1, 0], nh, 0, h).forEach((C, k) => { if (C.length) coat.set(a * 4096 + b * 64 + k, { C, a, b, k }); })));
  const out = [], where = [];
  for (const c of P.cells) { const mu = c.ring.reduce((t, p) => t + p[0], 0) / c.ring.length, mv = c.ring.reduce((t, p) => t + p[1], 0) / c.ring.length, tall = roof ? Math.min(h, Math.max(roof(mu, mv), ...c.ring.map((p) => roof(mu + (p[0] - mu) * 0.6, mv + (p[1] - mv) * 0.6)))) : h;
    const ring = c.ring.map(([u, v]) => [u * cos - v * sin, u * sin + v * cos]);
    for (let k = 0; k < nh; k++) { const y0 = k * step, y1 = Math.min((k + 1) * step, Math.max(tall, k === 0 ? 1 : 0)); if (y1 - y0 < 0.4) break; const q = M.place(M.prism(ring, y1 - y0), 0, (y0 + y1) / 2, 0); for (const f of q.f) f.k = f.n[1] > 0.9 ? (y1 < tall - 0.01 ? M.INNER : M.OUT) : f.n[1] < -0.9 ? M.INNER : side(f, U, ha, na) || side(f, Vv, hb, nb) ? M.INNER : M.OUT;
      const x = piece(q, []); x.anchor = !floating && k === 0; out.push(x); where.push([c.a, c.b, k]); } }
  for (const { C, a, b, k } of coat.values()) { let best = -1, bd = 1e9; for (let i = 0; i < where.length; i++) { const w = where[i], d = Math.abs(w[0] - a) * 2 + Math.abs(w[1] - b) * 2 + Math.abs(w[2] - k); if (d < bd) { bd = d; best = i; } } if (best >= 0) out[best].skin.push(...C); }
  bond(out, out); return out;
}
function side(f, n, half, k) { const c = dot(f.n, n); if (Math.abs(c) < 0.999) return false; const d = dot(n, f.p[0]), t = ((d + half) / (2 * half)) * k; return Math.abs(t - Math.round(t)) < 1e-3 && Math.round(t) > 0 && Math.round(t) < k; }

export function bond(A, B) { for (const a of A) for (const b of B) if (a !== b && (A !== B || a.id < b.id) && !a.bonds.has(b) && M.holds(a.poly, b.poly)) { a.bonds.add(b); b.bonds.add(a); } }
export function free(x) { for (const b of x.bonds) b.bonds.delete(x); x.bonds.clear(); }
/** Replace piece x of the set by its fragments, keeping the holds that survive. */
export function swap(set, x, polys, skins) {
  const old = [...x.bonds], parts = polys.map((p, i) => ({ ...x, id: uid++, poly: p, skin: skins[i], bonds: new Set(), gen: x.gen + 1, ray: null, body: null, anchor: x.anchor && p.min[1] < x.poly.min[1] + 0.1 }));
  free(x); set.delete(x); for (const p of parts) set.add(p); bond(parts, parts); bond(parts, old.filter((o) => set.has(o))); return parts;
}
/** One clean cut through a piece. heat: when it was made by something hot (its edges glow). Returns the piece itself if the plane misses it. */
export function slice(set, x, n, d, kind = M.CUT, heat) {
  const [p, q] = M.split(x.poly, n, d, kind, heat); if (!p || !q || p === x.poly || q === x.poly || p.vol < 0.02 || q.vol < 0.02) return [x]; return swap(set, x, [p, q], M.splitSkin(x.skin, n, d));
}
/** Break a piece into about n irregular fragments, more of them near a point. */
export function shatter(set, x, n, near, spread) {
  const s = M.seedsIn(x.poly, Math.round(n), near && near.map((v, k) => Math.max(x.poly.min[k], Math.min(x.poly.max[k], v))), spread); if (s.length < 2) return [x]; const f = M.shatter(x.poly, s); if (f.length < 2) return [x];
  return swap(set, x, f, f.map((c) => c.cuts.reduce((k, [m, d]) => (k.length ? M.clipSkin(k, m, d) : k), x.skin)));
}
/** Carve a hole of radius r at p: what it touches is broken up small, and what lies inside comes loose. Returns the loose pieces. */
export function carve(set, p, r, { budget = 60, grain = 1 } = {}) {
  const loose = new Set(), near = [...set].filter((x) => M.dist(x.poly, p) < r).sort((a, b) => M.dist(a.poly, p) - M.dist(b.poly, p));
  for (const x of near) { const big = x.poly.vol > r * r * r * 0.35 * grain, n = big && budget > 3 ? Math.min(budget, 7 + Math.min(9, Math.cbrt(x.poly.vol) / 1.6)) : 0; const f = n ? shatter(set, x, n, p, r * 1.25) : [x]; budget -= f.length > 1 ? f.length : 0; for (const y of f) if (Math.hypot(...sub(y.poly.c, p)) < r || M.dist(y.poly, p) < 0.05) loose.add(y); }
  return loose;
}
export function islands(set) { const left = new Set(set), out = []; for (const s of left) { left.delete(s); const g = [s]; for (let i = 0; i < g.length; i++) for (const b of g[i].bonds) if (left.has(b)) { left.delete(b); g.push(b); } out.push(g); } return out; }
/** Weight carried per square metre at each level, and what it stands on there. */
export function loads(set, density, at = null) { // at: the levels of an earlier look, to compare like with like
  const L = []; let lo = 1e9, hi = -1e9; for (const x of set) { lo = Math.min(lo, x.poly.min[1]); hi = Math.max(hi, x.poly.max[1]); } const step = Math.max(1.2, (hi - lo) / 36);
  const ys = at ? at.map((l) => l.y).filter((y) => y > lo && y < hi) : []; if (!at) for (let y = lo + 0.617; y < hi - 0.5; y += step) ys.push(y);
  for (const y of ys) { let area = 0, m = 0, cx = 0, cz = 0; const b = [1e9, 1e9, -1e9, -1e9]; for (const x of set) { const p = x.poly; if (p.min[1] <= y && p.max[1] > y) { area += p.vol / (p.max[1] - p.min[1]); b[0] = Math.min(b[0], p.min[0]); b[1] = Math.min(b[1], p.min[2]); b[2] = Math.max(b[2], p.max[0]); b[3] = Math.max(b[3], p.max[2]); } if (p.max[1] > y) { const w = p.vol * density * Math.min(1, (p.max[1] - y) / (p.max[1] - p.min[1] || 1)); m += w; cx += p.c[0] * w; cz += p.c[2] * w; } } L.push({ y, press: m / (area || 1e-6), area, m, cx: cx / (m || 1), cz: cz / (m || 1), b }); }
  return L;
}
/** The first level that can no longer carry what stands on it (or whose load hangs over empty air), against how it was when whole. */
export function failing(now, was, hold) {
  const hang = (q) => q.cx < q.b[0] || q.cx > q.b[2] || q.cz < q.b[1] || q.cz > q.b[3];
  for (const l of now) { if (l.m < 2e4) continue; let w = null; for (const q of was) if (!w || Math.abs(q.y - l.y) < Math.abs(w.y - l.y)) w = q; if (!w) continue; if ((hang(l) && !hang(w)) || l.press > w.press * hold) return l; } return null;
}
/** Let go of everything above a plane, n up. */
export function shear(set, n, d) { const up = (x) => dot(n, x.poly.c) > d; for (const x of set) if (up(x)) for (const b of [...x.bonds]) if (!up(b)) { x.bonds.delete(b); b.bonds.delete(x); } }
/** Neighbours that only met along a fresh cut let go of each other. */
export function part(set, n, d, at, reach) { for (const x of set) { const a = dot(n, x.poly.c) - d; for (const y of [...x.bonds]) { const b = dot(n, y.poly.c) - d; if (a * b < 0 && Math.hypot(...sub(x.poly.c, at)) < reach && x.poly.f.some((f) => f.k === M.CUT && Math.abs(dot(f.n, n)) > 0.98 && Math.abs(dot(n, f.p[0]) - d) < 0.03)) { x.bonds.delete(y); y.bonds.delete(x); } } } }
/** Is this inner face open to the air? Not while neighbours that still hold on cover it. */
export function open(x, f) {
  if (f.k === M.CUT) return true; const a = f.area ??= M.faceArea(f); let cover = 0; const h = dot(f.n, f.p[0]);
  for (const y of x.bonds) for (const g of y.poly.f) if (dot(g.n, f.n) < -0.995 && Math.abs(dot(f.n, g.p[0]) - h) < 0.06) { cover += Math.min(a, g.area ??= M.faceArea(g)); break; } return cover < a * 0.94;
}
export const volume = (g) => { let v = 0; for (const x of g) v += x.poly.vol; return v; };
export { M, norm, cross, dot, sub };
