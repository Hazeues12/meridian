// Underground railways as their operators publish them (data/local/metro.json, baked from GTFS by tools/bake-metro.py): which lines call at a station, where
// the track runs, how long each hop takes and how many trains leave in each hour. The minute each train sets out is the published one for an ordinary
// weekday, Saturday or Sunday; the calls after it follow the published running times. Where no timetable is packed, a line is guessed from the stations on the map, and says so.
import { rush } from './transit.js';
const RAD = Math.PI / 180, dist = (a, b, c, d) => Math.hypot((a - c) * 111320, (b - d) * 111320 * Math.cos(a * RAD));
/** Google's polyline text to [lat, lon] pairs. */
export function unpackLine(s) { const out = []; let i = 0, a = 0, b = 0; const n = () => { let r = 0, k = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << k; k += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }; while (i < s.length) { a += n(); b += n(); out.push([a / 1e5, b / 1e5]); } return out; }
export const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\b(station|stn|metro|subway|u-bahn|platform|avenue|street|av|ave|st)\b/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export class MetroNet {
  constructor(data) { this.systems = (data?.systems ?? []).map((s) => { const la = s.S.map((q) => q[1]), lo = s.S.map((q) => q[2]); return { ...s, box: [Math.min(...la), Math.min(...lo), Math.max(...la), Math.max(...lo)] }; }); this.lines = new Map(); }
  /** The published station at a place, or null: the nearest, unless one a little further has the same name as the sign. */
  station(lat, lon, name = '', r = 260) { let best = null, bs = Infinity; const want = plain(name); for (const sys of this.systems) { const b = sys.box; if (lat < b[0] - 0.01 || lat > b[2] + 0.01 || lon < b[1] - 0.02 || lon > b[3] + 0.02) continue; sys.S.forEach((q, i) => { const d = dist(lat, lon, q[1], q[2]); if (d > r) return; const same = want && plain(q[0]) === want, s = d - (same ? 220 : 0); if (s < bs) { bs = s; best = { sys, i, name: q[0], lat: q[1], lon: q[2], d }; } }); } return best; }
  /** Stations within r metres: [{ sys, i, name, lat, lon, d }]. */
  near(lat, lon, r) { const out = []; for (const sys of this.systems) { const b = sys.box, m = r / 111320, k = m / Math.cos(lat * RAD); if (lat < b[0] - m || lat > b[2] + m || lon < b[1] - k || lon > b[3] + k) continue; sys.S.forEach((q, i) => { const d = dist(lat, lon, q[1], q[2]); if (d < r) out.push({ sys, i, name: q[0], lat: q[1], lon: q[2], d }); }); } return out.sort((a, b) => a.d - b.d); }
  /** Services that call at a station and go on from it: [{ p, k, route, colour, to }]. */
  services(sys, i) { const out = []; sys.P.forEach((p, n) => { const k = p[2].indexOf(i); if (k < 0 || k >= p[2].length - 1) return; const [route, colour] = sys.R[p[0]]; out.push({ sys, p, n, k, route, colour: parseInt(colour, 16) || 0x2b5fa8, to: sys.S[p[2].at(-1)][0] }); }); return out; }
  /** Track of a pattern: { pts: [[lat, lon]...], at: metres along at each station, len }. */
  track(sys, n, plain = false) {
    const key = sys.name + n, hit = !plain && this.lines.get(key); if (hit) return hit; const p = sys.P[n]; let pts = p[1] >= 0 ? this.track(sys, p[1]).pts.slice().reverse() : unpackLine(p[5]); if (plain || pts.length < 2) pts = p[2].map((i) => [sys.S[i][1], sys.S[i][2]]);
    let off = 0; const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + dist(...pts[i - 1], ...pts[i])); let from = 0; const at = p[2].map((i, q) => { const [, la, lo] = sys.S[i], C = Math.cos(la * RAD); let bd = Infinity, bs = from, miss = 1e9; for (let j = 1; j < pts.length; j++) { if (s[j] < from) continue; const ax = (pts[j - 1][1] - lo) * C, ay = pts[j - 1][0] - la, dx = (pts[j][1] - pts[j - 1][1]) * C, dy = pts[j][0] - pts[j - 1][0], L = dx * dx + dy * dy || 1e-12, u = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)), d = Math.hypot(ax + dx * u, ay + dy * u) * 111320, at1 = s[j - 1] + (s[j] - s[j - 1]) * u; if (at1 < from) continue; const cost = d + (at1 - from) * 0.004; if (cost < bd) { bd = cost; bs = at1; miss = d; } } off = Math.max(off, miss); from = q ? Math.max(bs, from + 40) : bs; return from; }); if (off > 220 && !plain) { const t = this.track(sys, n, true); this.lines.set(key, t); return t; } // the drawn track misses a station: go straight from stop to stop
    const t = { pts, s, at, len: s.at(-1) }; if (at.at(-1) > t.len) { const f = t.len / at.at(-1); for (let i = 0; i < at.length; i++) at[i] *= f; } if (plain) return t; this.lines.set(key, t); if (this.lines.size > 40) this.lines.delete(this.lines.keys().next().value); return t;
  }
  /** Seconds after leaving the first station that a train is at stop k. */
  offset(p, k) { let t = 0; for (let i = 0; i < k; i++) t += p[3][i]; return t; }
  /** Saturday's and Sunday's trains, by system name (public/bus/metro-weekend.json.z). */
  weekend(d) { for (const s of this.systems) d[s.name]?.forEach((v, n) => { if (s.P[n]) s.P[n].ends = v.map(unpackMinutes); }); this.ends = true; }
  /** The next trains at stop k of a service: seconds from `now` (seconds of the day). `kind` is today's timetable: 0 working day, 1 Saturday, 2 Sunday or holiday. */
  next(sv, now, n = 2) { if (typeof sv.p[4] === 'string') return nextRuns(this.kind && sv.p.ends?.[this.kind - 1]?.length ? sv.p.ends[this.kind - 1] : (sv.p.go ??= unpackMinutes(sv.p[4])), now - this.offset(sv.p, sv.k), n); const c = sv.p[4], off = this.offset(sv.p, sv.k), shift = ((sv.n * 37) % 100) / 100; return departures(c, now - off, n, shift); }
  /** The board for a station: the soonest trains, one entry each: { ...service, wait }. */
  board(sys, i, now, n = 6) { const out = []; for (const sv of this.services(sys, i)) for (const w of this.next(sv, now, 3)) out.push({ ...sv, wait: w }); return out.sort((a, b) => a.wait - b.wait).slice(0, n); }
}
/** Start minutes from their packed text (tools/bake-metro.py). */
export function unpackMinutes(s) { const out = []; let w = 0; for (const c of s) { if (c === '~') { w += 84; continue; } w += c.charCodeAt(0) - 40; out.push(w); } return out; }
/** Seconds from t until each of the next n runs that set out at the minutes in `go`, round the clock. */
export function nextRuns(go, t, n = 2) { const out = []; if (!go.length) return out; const day = 86400; t = ((t % day) + day) % day; let i = go.findIndex((m) => m * 60 >= t), d = 0; if (i < 0) { i = 0; d = day; } while (out.length < n) { out.push(go[i] * 60 + d - t); if (++i >= go.length) { i = 0; d += day; } } return out; }
/** The next n departures when c[h] trains leave in hour h, evenly spaced; seconds from t. shift 0..1 keeps lines out of step. */
export function departures(c, t, n = 2, shift = 0.5) {
  const out = [], day = 86400; let h = Math.floor(t / 3600), guard = 0; while (out.length < n && guard++ < 50) { const k = c[((h % 24) + 24) % 24]; for (let i = 0; i < k && out.length < n; i++) { const at = h * 3600 + ((i + shift) / k) * 3600; if (at >= t) out.push(at - t); } h++; } void day; return out;
}
/** Stations from the map alone, strung into one line through `here`: the straightest neighbours either way. list: [{ name, lat, lon }]. */
export function guessSystem(list, here, hourNow = 12) {
  const chain = [here], used = new Set([here]); const step = (from, dx, dy) => { let best = null, bs = -Infinity; for (const q of list) { if (used.has(q)) continue; const d = dist(from.lat, from.lon, q.lat, q.lon); if (d < 280 || d > 2300) continue; const x = ((q.lon - from.lon) * 111320 * Math.cos(from.lat * RAD)) / d, y = ((q.lat - from.lat) * 111320) / d, s = (dx === null ? 0.5 : x * dx + y * dy) - d / 2600; if (dx !== null && x * dx + y * dy < 0.35) continue; if (s > bs) { bs = s; best = [q, x, y]; } } return best; };
  const a = step(here, null, null); if (!a) return null; used.add(a[0]); chain.push(a[0]); let f = a; for (let i = 0; i < 5; i++) { const n = step(f[0], f[1], f[2]); if (!n) break; used.add(n[0]); chain.push(n[0]); f = n; } f = [here, -a[1], -a[2]]; for (let i = 0; i < 5; i++) { const n = step(f[0], f[1], f[2]); if (!n) break; used.add(n[0]); chain.unshift(n[0]); f = n; }
  const S = chain.map((q) => [q.name, q.lat, q.lon]), ids = S.map((_, i) => i), run = ids.slice(1).map((i) => Math.round(dist(S[i][1], S[i][2], S[i - 1][1], S[i - 1][2]) / 11 + 30)), c = Array.from({ length: 24 }, (_, h) => (h >= 1 && h < 5 ? 0 : Math.round(4 + 14 * rush(h)))); void hourNow;
  return { name: 'Underground', guess: true, S, R: [['', '3a6ea5']], P: [[0, -1, ids, run, c, ''], [0, 0, ids.slice().reverse(), run.slice().reverse(), c, '']], i: chain.indexOf(here) };
}
/** Where a stopping train is, in metres from its stopping mark, `t` seconds from when it stops (before: negative). It stands for `dwell`. */
export function glide(t, dwell, v = 15, a = 1.05) { const T = v / a, D = (v * v) / (2 * a), f = (x) => (x < T ? 0.5 * a * x * x : D + (x - T) * v); return t < 0 ? -f(-t) : t < dwell ? 0 : f(t - dwell); }
/** Share of a hop done after share x of its time. */
export const hop = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
