// The cables of real bridges are there to touch. A main cable as thick as a person stops you dead; slow down and you slide along it.
// A hanger or a stay is a steel rope: at speed you go through it, it parts with a crack, and a stretch that loses enough of them comes down.
import { failure } from './bridge-break.js';
export const WIRE = 8, SNAP = 90, LOSE = 7; // numbers per cable; m/s that parts a rope; ropes gone within 60 m before the deck there falls
const PAD = 0.45;

/** Closest points of segment p-q and cable a-b: [distance, along p-q 0..1, along a-b 0..1]. */
export function segSeg(p, q, W, o) {
  const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = W[o + 3] - W[o], vy = W[o + 4] - W[o + 1], vz = W[o + 5] - W[o + 2], wx = p[0] - W[o], wy = p[1] - W[o + 1], wz = p[2] - W[o + 2];
  const a = ux * ux + uy * uy + uz * uz, b = ux * vx + uy * vy + uz * vz, c = vx * vx + vy * vy + vz * vz || 1e-9, d = ux * wx + uy * wy + uz * wz, e = vx * wx + vy * wy + vz * wz, D = a * c - b * b, C = (v) => Math.max(0, Math.min(1, v));
  let s = a < 1e-9 ? 0 : D < 1e-9 ? 0 : C((b * e - c * d) / D), t = C((b * s + e) / c); if (a > 1e-9) s = C((b * t - d) / a);
  return [Math.hypot(wx + ux * s - vx * t, wy + uy * s - vy * t, wz + uz * s - vz * t), s, t];
}

export class BridgeWires {
  constructor(g) { this.g = g; this.was = null; this.lost = []; }
  update() {
    const g = this.g, fs = g.fs, now = [fs.x, fs.y, fs.z], was = this.was; this.was = now;
    if (!was || fs.phasing > 0 || fs.ghost || fs.driving || g.space?.active || fs.grounded) return null; const moved = Math.hypot(now[0] - was[0], now[1] - was[1], now[2] - was[2]); if (moved > 120) return null; // a jump, not a flight
    let best = null; const x0 = Math.min(was[0], now[0]) - 3, x1 = Math.max(was[0], now[0]) + 3, y0 = Math.min(was[1], now[1]) - 3, y1 = Math.max(was[1], now[1]) + 3, z0 = Math.min(was[2], now[2]) - 3, z1 = Math.max(was[2], now[2]) + 3;
    for (const rec of g.city.recs.values()) { const c = rec.cell, W = c?.wires; if (!W?.length || !c.works?.some((s) => Math.hypot(s.r.x - fs.x, s.r.z - fs.z) < s.r.len + 200)) continue;
      for (let o = 0; o < W.length; o += WIRE) { const r = W[o + 6]; if (r <= 0 || Math.min(W[o], W[o + 3]) > x1 || Math.max(W[o], W[o + 3]) < x0 || Math.min(W[o + 1], W[o + 4]) > y1 || Math.max(W[o + 1], W[o + 4]) < y0 || Math.min(W[o + 2], W[o + 5]) > z1 || Math.max(W[o + 2], W[o + 5]) < z0) continue;
        const h = segSeg(was, now, W, o); if (h[0] > r + PAD) continue; const at = [W[o] + (W[o + 3] - W[o]) * h[2], W[o + 1] + (W[o + 4] - W[o + 1]) * h[2], W[o + 2] + (W[o + 5] - W[o + 2]) * h[2]]; if (g.bridges?.broken(at[0], at[2], at[1])) continue;
        const v = Math.hypot(fs.vx, fs.vy, fs.vz); if (r < 0.15 && v > SNAP) { this._snap(c, W, o, at, v); continue; } if (!best || h[1] < best.s) best = { s: h[1], r, at }; } }
    if (!best) return null; const p = [0, 1, 2].map((k) => was[k] + (now[k] - was[k]) * best.s); let n = p.map((v, k) => v - best.at[k]), l = Math.hypot(...n);
    if (l < 1e-3 || moved > 1) { n = was.map((v, k) => v - best.at[k]); l = Math.hypot(...n) || 1; } n = n.map((v) => v / l); const vn = fs.vx * n[0] + fs.vy * n[1] + fs.vz * n[2], d = best.r + PAD + 0.02; // back to the side you came from
    fs.x = best.at[0] + n[0] * d; fs.y = best.at[1] + n[1] * d; fs.z = best.at[2] + n[2] * d; if (vn < 0) { const k = vn < -20 ? 1.12 : 1; fs.vx -= n[0] * vn * k; fs.vy -= n[1] * vn * k; fs.vz -= n[2] * vn * k; } this.was = [fs.x, fs.y, fs.z];
    if (vn < -45 && !(performance.now() - this.rang < 1500)) { this.rang = performance.now(); g.fx?.emit?.('spark', best.at, 14, [n[0] * 8, 3, n[2] * 8], 3); g.audio?.sfx?.('impact'); g.ui?.toast?.('The main cable holds.', 2.5); } return best;
  }
  _snap(c, W, o, at, v) {
    const g = this.g, I = c.worksMesh?.geometry.index, k = W[o + 7]; W[o + 6] = 0; if (I) { for (let i = 0; i < 24; i++) I.array[k + i] = 0; I.needsUpdate = true; }
    g.fx?.emit?.('spark', at, 10, [g.fs.vx * 0.05, 5, g.fs.vz * 0.05], 3); if (!(performance.now() - this.rang < 250)) { this.rang = performance.now(); g.audio?.sfx?.('impact'); }
    const T = performance.now(); this.lost = this.lost.filter((q) => T - q.t < 120000); this.lost.push({ t: T, at }); const near = this.lost.filter((q) => Math.hypot(q.at[0] - at[0], q.at[2] - at[2]) < 60).length; if (near === 2) g.ui?.toast?.('The hangers are snapping. This stretch cannot lose many more.', 4);
    if (near < LOSE) return; this.lost = []; let el = null, bd = 80; for (const e of g.bridges?.els?.values() ?? []) { if (e.role === 'tower' || !g.buildings.alive[e.i]) continue; const d = Math.hypot(e.x - at[0], e.z - at[2]); if (d < bd) { bd = d; el = e; } }
    if (el) { const own = failure({ ...el, site: null }); g.bridges._fail({ ...own, hl: Math.max(own.hl, 32) }, el, [el.x, el.y, el.z], [0, 0, 0]); }
  }
}
