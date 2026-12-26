// Trains, subways above ground, light rail and trams on the real mapped tracks around the hero. Pure simulation: world/trains.js draws it.
// Tracks come from the road tiles (class 8 with r_rail: the kind, and flags for yards and crossovers). They are joined end to end into lines as far as
// the loaded map goes; trains run along them, stop at the stations the map names, slow for bends, and leave by the far end (or into a tunnel).
// Times between trains are typical ones for each kind and hour, not a published timetable.
export const RAIL = { rail: 1, subway: 2, light_rail: 3, tram: 4, monorail: 5, funicular: 6, narrow_gauge: 1, preserved: 1 };
export const SERVICE = 8, CROSS = 16, ONBRIDGE = 32;
export function railCode(p) { const k = RAIL[p.subclass] ?? 1; return k | (/yard|siding|spur/.test(p.service || '') ? SERVICE : 0) | (p.service === 'crossover' ? CROSS : 0) | (p.brunnel === 'bridge' ? ONBRIDGE : 0); }
// cars: how many and how long; v: top speed m/s; a: pulls away; b: brakes; dwell: seconds at a stop; every: seconds between trains
export const KIND = {
  1: { name: 'train', cars: [5, 8], len: 23, gap: 0.9, w: 2.9, v: 34, a: 0.55, b: 0.8, dwell: 26, every: 260, min: 420, snap: 110 },
  2: { name: 'metro train', cars: [6, 8], len: 17, gap: 0.6, w: 2.75, v: 20, a: 1, b: 1.1, dwell: 18, every: 150, min: 260, snap: 75 },
  3: { name: 'light rail', cars: [2, 4], len: 20, gap: 0.6, w: 2.65, v: 17, a: 1, b: 1.2, dwell: 15, every: 200, min: 220, snap: 60 },
  4: { name: 'tram', cars: [3, 5], len: 8, gap: 0.35, w: 2.4, v: 11, a: 1, b: 1.3, dwell: 11, every: 170, min: 180, snap: 45 },
  5: { name: 'monorail', cars: [4, 6], len: 14, gap: 0.5, w: 2.8, v: 18, a: 0.9, b: 1, dwell: 18, every: 220, min: 220, snap: 60 },
  6: { name: 'funicular', cars: [1, 1], len: 10, gap: 0, w: 2.6, v: 4, a: 0.4, b: 0.6, dwell: 30, every: 300, min: 80, snap: 40 },
  7: { name: 'freight train', cars: [12, 26], len: 17, gap: 1, w: 3, v: 20, a: 0.12, b: 0.3, dwell: 0, every: 700, min: 600, snap: 0 },
};
/** Fewer trains at night, more in the rush. */
export const service = (hour, kind) => (kind === 7 ? 1 : hour < 1 || hour >= 5.5 ? (hour > 6.5 && hour < 9.5) || (hour > 16 && hour < 19) ? 1.5 : hour > 22 ? 0.6 : 1 : 0.18);
/** Places that drive on the left run their trains on the left too, and so do these. */
const LEFT_RAIL = new Set([392, 826, 356, 36, 554, 250, 380, 56, 756, 752, 156, 710, 764, 360, 372, 158]);

/** tracks: [{ code, x: [], z: [], y: [] }] -> lines [{ kind, x, z, y, s, L }], joined where two ends meet in a straight run. */
export function joinTracks(tracks, minLen = null) {
  const T = tracks.filter((t) => t.x.length > 1 && KIND[t.code & 7] && !(t.code & (SERVICE | CROSS))), ends = new Map(), key = (x, z) => Math.floor(x) + ',' + Math.floor(z);
  T.forEach((t, i) => { for (const e of [0, 1]) { const n = e ? t.x.length - 1 : 0, m = e ? n - 1 : 1, k = key(t.x[n], t.z[n]), d = Math.hypot(t.x[n] - t.x[m], t.z[n] - t.z[m]) || 1; let l = ends.get(k); if (!l) ends.set(k, (l = [])); l.push({ i, e, x: t.x[n], z: t.z[n], ux: (t.x[n] - t.x[m]) / d, uz: (t.z[n] - t.z[m]) / d }); } });
  const link = new Map(), pairs = [], id = (o) => o.i * 2 + o.e, kindOf = (i) => T[i].code & 7;
  for (const l of ends.values()) for (const a of l) for (let X = -1; X <= 1; X++) for (let Z = -1; Z <= 1; Z++) for (const b of ends.get(Math.floor(a.x) + X + ',' + (Math.floor(a.z) + Z)) ?? []) if (id(a) < id(b) && a.i !== b.i && kindOf(a.i) === kindOf(b.i) && Math.hypot(a.x - b.x, a.z - b.z) < 0.7) { const c = -(a.ux * b.ux + a.uz * b.uz); if (c > 0.86) pairs.push([c, a, b]); }
  pairs.sort((p, q) => q[0] - p[0]); for (const [, a, b] of pairs) if (!link.has(id(a)) && !link.has(id(b))) { link.set(id(a), b); link.set(id(b), a); }
  const used = new Uint8Array(T.length), out = [];
  const walk = (i, e) => { const seq = []; let cur = i, enter = e; while (cur !== undefined && !used[cur]) { used[cur] = 1; seq.push([cur, enter]); const n = link.get(cur * 2 + (1 - enter)); if (!n) break; cur = n.i; enter = n.e; } return seq; };
  const add = (seq) => { const x = [], z = [], y = [], s = []; for (const [i, e] of seq) { const t = T[i], n = t.x.length; for (let k = 0; k < n; k++) { const j = e ? n - 1 - k : k; if (x.length && Math.hypot(x.at(-1) - t.x[j], z.at(-1) - t.z[j]) < 0.7) continue; x.push(t.x[j]); z.push(t.z[j]); y.push(t.y[j]); } } let L = 0; for (let k = 0; k < x.length; k++) { if (k) L += Math.hypot(x[k] - x[k - 1], z[k] - z[k - 1]); s.push(L); } const kind = kindOf(seq[0][0]); if (L >= (minLen ?? KIND[kind].min)) out.push({ kind, x, z, y, s, L }); };
  for (let i = 0; i < T.length; i++) for (const e of [0, 1]) if (!used[i] && !link.has(i * 2 + e)) add(walk(i, e)); for (let i = 0; i < T.length; i++) if (!used[i]) add(walk(i, 0)); // open lines first, then rings
  return out;
}
/** No train climbs like a car: raise the low side of steps until the grade is gentle, so a viaduct gets its approach. */
export function easeGrade(line, max = 0.045) { const { y, s } = line; for (let k = 1; k < y.length; k++) y[k] = Math.max(y[k], y[k - 1] - (s[k] - s[k - 1]) * max); for (let k = y.length - 2; k >= 0; k--) y[k] = Math.max(y[k], y[k + 1] - (s[k + 1] - s[k]) * max); return line; }
/** Point on a line at distance s: [x, y, z, ux, uz]. */
export function along(l, s) { let a = 0, b = l.s.length - 1; if (s <= 0) b = 1; else if (s >= l.L) a = b - 1; else while (b - a > 1) { const m = (a + b) >> 1; if (l.s[m] <= s) a = m; else b = m; } const d = l.s[b] - l.s[a] || 1, t = (s - l.s[a]) / d, dx = l.x[b] - l.x[a], dz = l.z[b] - l.z[a], n = Math.hypot(dx, dz) || 1; return [l.x[a] + dx * t, l.y[a] + (l.y[b] - l.y[a]) * Math.max(0, Math.min(1, t)), l.z[a] + dz * t, dx / n, dz / n]; }
/** Nearest place on a line: { s, d }. */
export function project(l, x, z) { let best = { s: 0, d: 1e9 }; for (let k = 1; k < l.x.length; k++) { const dx = l.x[k] - l.x[k - 1], dz = l.z[k] - l.z[k - 1], q = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - l.x[k - 1]) * dx + (z - l.z[k - 1]) * dz) / q)), d = Math.hypot(l.x[k - 1] + dx * t - x, l.z[k - 1] + dz * t - z); if (d < best.d) best = { s: l.s[k - 1] + (l.s[k] - l.s[k - 1]) * t, d }; } return best; }
/** The speed bends allow, sampled every 20 m. */
function limits(l) { const n = Math.ceil(l.L / 20) + 1, v = new Float32Array(n), top = KIND[l.kind].v; for (let i = 0; i < n; i++) { const a = along(l, i * 20 - 18), b = along(l, i * 20 + 18), turn = Math.acos(Math.max(-1, Math.min(1, a[3] * b[3] + a[4] * b[4]))); v[i] = Math.max(4, Math.min(top, Math.sqrt(0.9 * 36 / Math.max(turn, 0.004)))); } return v; }

export class Rail {
  constructor({ rng = Math.random, max = 14 } = {}) { this.rng = rng; this.max = max; this.lines = []; this.trains = []; this.id = 0; this.hour = 12; }
  /** New tracks and stations around the hero; trains keep running where their line is still there. */
  set(tracks, stations, o) { for (const _ of this.setSteps(tracks, stations, o)); }
  /** The same work in small steps; the old lines stay in use until the last one. */
  *setSteps(tracks, stations = [], { country = 0, at = null } = {}) {
    const lines = joinTracks(tracks); yield; for (const l of lines) easeGrade(l); if (at) { for (const l of lines) l.near = project(l, at[0], at[1]).d; lines.sort((a, b) => a.near - b.near); } const left = LEFT_RAIL.has(country); yield;
    for (let i = 0; i < lines.length; i++) { const l = lines[i]; if (i % 3 === 2) yield; l.id = i; const mid = along(l, l.L / 2); let near = 0, bd = 9; for (const o of lines) if (o !== l && o.kind === l.kind) { const p = project(o, mid[0], mid[2]); if (p.d < bd && p.d > 2) { bd = p.d; const q = along(o, p.s); near = Math.sign((q[0] - mid[0]) * -mid[4] + (q[2] - mid[2]) * mid[3]); } } // which side the other track is on decides the direction
      l.dir = near ? (near > 0 ? -1 : 1) * (left ? -1 : 1) : i % 2 ? 1 : -1; l.two = !!near; l.vmax = limits(l); l.stops = []; const K = KIND[l.kind]; for (const q of stations) { const p = project(l, q.x, q.z); if (p.d < K.snap && p.s > 25 && p.s < l.L - 25 && !l.stops.some((o) => Math.abs(o.s - p.s) < 130)) l.stops.push({ s: p.s, name: q.name }); } l.stops.sort((a, b) => a.s - b.s);
      if (l.kind === 1 && !l.stops.length && !left && i % 3 === 0) l.freight = true; l.wait = this.rng() * 40; }
    yield; const old = this.trains; this.lines = lines; this.trains = []; for (const t of old) { let best = null, bd = 3; const from = along(t.line, t.s); for (const l of this.lines) if (l.kind === t.line.kind) { const p = project(l, from[0], from[2]); if (p.d < bd) { const q = along(l, p.s); bd = p.d; best = [l, p.s, Math.sign((q[3] * from[3] + q[4] * from[4]) * t.dir) || 1]; } } if (best && !(t.s < -5 || t.s > t.line.L + 5)) { [t.line, t.s, t.dir] = best; t.stop = null; if (t.dwell <= 0) t.done = null; this.trains.push(t); } else t.gone = true; }
    for (const l of this.lines) if (!this.trains.some((t) => t.line === l)) { const K = KIND[l.freight ? 7 : l.kind], n = Math.min(2, Math.round(l.L / (K.v * 0.5 * K.every) * service(this.hour, l.freight ? 7 : l.kind) + this.rng() * 0.9)); for (let i = 0; i < n; i++) this.spawn(l, l.L * (0.1 + 0.8 * this.rng())); }
  }
  spawn(l, s = null) {
    if (this.trains.length >= this.max) return null; const kind = l.freight ? 7 : l.kind, K = KIND[kind]; let n = K.cars[0] + Math.floor(this.rng() * (K.cars[1] - K.cars[0] + 1)); const len = n * (K.len + K.gap), dir = l.dir; s ??= dir > 0 ? 0 : l.L; if (this.trains.some((t) => t.line === l && Math.abs(t.s - s) < len + t.len + 90)) return null;
    const t = { id: ++this.id, kind, line: l, dir, n, len, s, v: s > 1 && s < l.L - 1 ? K.v * 0.4 : K.v * 0.6, dwell: 0, livery: Math.floor(this.rng() * 1e6), seed: this.rng(), push: 0 }; this.trains.push(t); return t;
  }
  /** The next stop ahead of the train's front, skipping the one it just served. */
  _next(t) { if (t.kind === 7 || t.runaway) return null; let best = null; for (const q of t.line.stops) { const half = Math.min(t.len, 170) / 2, target = q.s + t.dir * half, d = (target - t.s) * t.dir; if (q === t.done || d < -2) continue; if (!best || d < best.d) best = { q, d }; } return best; }
  /** blocked(line, s0, s1): distance along the line to the first gap, or null. */
  update(dt, { hour = this.hour, blocked = null } = {}) {
    this.hour = hour; for (const l of this.lines) { l.wait -= dt * service(hour, l.freight ? 7 : l.kind); if (l.wait <= 0) { this.spawn(l); l.wait = KIND[l.freight ? 7 : l.kind].every * (0.7 + 0.6 * this.rng()); } }
    for (const t of this.trains) {
      const K = KIND[t.kind], l = t.line; if (t.dwell > 0) { t.dwell -= dt; t.v = 0; if (t.dwell <= 0) t.leaving = true; continue; }
      let top = l.vmax[Math.max(0, Math.min(l.vmax.length - 1, Math.round(t.s / 20)))] ?? K.v; for (const a of [40, 90, 160]) { const w = l.vmax[Math.round((t.s + t.dir * a) / 20)]; if (w !== undefined) top = Math.min(top, Math.sqrt(w * w + 2 * K.b * a)); } top = Math.min(top, K.v); if (t.runaway) top = K.v * 1.5;
      const n = this._next(t); if (n) { if (n.d < 1.2 && t.v < 1.5) { t.dwell = K.dwell * (0.8 + 0.4 * this.rng()); t.done = n.q; t.at = n.q.name; t.v = 0; continue; } top = Math.min(top, Math.sqrt(Math.max(0.2, 2 * K.b * 0.8 * n.d))); }
      for (const o of this.trains) if (o !== t && o.line === l) { const d = (o.s - t.s) * t.dir - o.len * (o.dir === t.dir ? 1 : 0) - 40; if (d > -40 && d < 500 && o.dir === t.dir) top = Math.min(top, Math.sqrt(Math.max(0, 2 * K.b * d))); }
      const gap = blocked?.(l, t.s, t.dir); if (gap != null && !t.runaway) top = Math.min(top, Math.sqrt(Math.max(0, 2 * K.b * (gap - 12))));
      const acc = t.push > 0 ? -t.push : t.v > top ? -Math.max(K.b, (t.v - top) * 0.8) : K.a; t.v = Math.max(0, acc > 0 ? Math.min(top, t.v + acc * dt) : t.push > 0 ? t.v + acc * dt : Math.max(top, t.v + acc * dt)); if (t.push > 0 && t.v < 0.3) { t.v = 0; if (t.runaway) { t.runaway = false; t.saved = true; } t.dwell = 12; } t.push = 0;
      t.s += t.v * t.dir * dt; if (t.dir > 0 ? t.s - t.len > l.L + 5 : t.s + t.len < -5) t.gone = true;
    }
    if (this.trains.some((t) => t.gone)) this.trains = this.trains.filter((t) => !t.gone);
  }
  /** Middle of car i: [x, y, z, yaw, pitch] or null while it is in a tunnel or off the map. */
  car(t, i, out = []) { const K = KIND[t.kind], c = t.s - t.dir * (i * (K.len + K.gap) + K.len / 2), h = K.len * 0.34; if (c < K.len * 0.2 || c > t.line.L - K.len * 0.2) return null; const a = along(t.line, c + h * t.dir), b = along(t.line, c - h * t.dir), dx = a[0] - b[0], dz = a[2] - b[2]; out[0] = (a[0] + b[0]) / 2; out[1] = (a[1] + b[1]) / 2; out[2] = (a[2] + b[2]) / 2; out[3] = Math.atan2(-dz, dx); out[4] = Math.atan2(a[1] - b[1], Math.hypot(dx, dz)); return out; }
}
