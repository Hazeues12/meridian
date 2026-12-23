// Bus and tram timetables as the operators publish them (public/bus/<city>.json.z, made by tools/bake-bus.py; src/data/local/bus.json says where and by whom):
// which routes call at a stop, where they go and the minute they are due on a working day, a Saturday, or a Sunday or holiday.
const unstep = (a) => { let w = 0; return a.map((v) => (w += v)); };
export class BusTimes {
  /** raw: the inflated file. */
  constructor(raw, city = '') {
    this.city = city; this.names = raw.S[0]; this.lat = unstep(raw.S[1]).map((v) => v / 1e5); this.lon = unstep(raw.S[2]).map((v) => v / 1e5); this.routes = raw.R; this.P = raw.P; this.calls = new Map(); this.grid = new Map();
    raw.P.forEach((p, n) => { p.stops = unstep(p[2]); p.go = [4, 5, 6].map((k) => unstep(p[k] ?? p[4])); let t = 0; p.at = p.stops.map((s, k) => { if (k) t += p[3][k - 1] * 10; const l = this.calls.get(s); if (l) l.push([n, k]); else this.calls.set(s, [[n, k]]); return t; }); });
    for (let i = 0; i < this.lat.length; i++) { const k = Math.floor(this.lat[i] * 200) + ',' + Math.floor(this.lon[i] * 200), l = this.grid.get(k); if (l) l.push(i); else this.grid.set(k, [i]); }
  }
  /** Stops within r metres: [{ i, name, lat, lon, d }], nearest first. */
  near(lat, lon, r) { const out = [], c = Math.cos((lat * Math.PI) / 180), n = Math.ceil(r / 111320 * 200) + 1, m = Math.ceil(r / 111320 / c * 200) + 1; for (let a = -n; a <= n; a++) for (let b = -m; b <= m; b++) for (const i of this.grid.get(Math.floor(lat * 200) + a + ',' + (Math.floor(lon * 200) + b)) ?? []) { const d = Math.hypot((this.lat[i] - lat) * 111320, (this.lon[i] - lon) * 111320 * c); if (d < r) out.push({ i, name: this.names[i], lat: this.lat[i], lon: this.lon[i], d }); } return out.sort((a, b) => a.d - b.d); }
  /** The numbers on the pole. */
  routesAt(i) { return [...new Set((this.calls.get(i) ?? []).filter(([n, k]) => k < this.P[n].stops.length - 1).map(([n]) => this.routes[this.P[n][0]][0]))]; }
  /** The next buses at a stop. now: seconds of the day; kinds: which timetable (0 working day, 1 Saturday, 2 Sunday) ran yesterday, runs today and tomorrow. Returns [{ route, to, wait (s), colour, tram, id }], soonest first; id names the run. */
  next(i, now, n = 4, kinds = [0, 0, 0]) {
    const out = []; for (const [p, k] of this.calls.get(i) ?? []) { const P = this.P[p]; if (k >= P.stops.length - 1) continue; const from = now - P.at[k]; for (const w of [0, 1, 2]) { const day = (w - 1) * 86400, go = P.go[kinds[w]], lim = (from - day) / 60; let a = 0, b = go.length; while (a < b) { const m = (a + b) >> 1; if (go[m] < lim) a = m + 1; else b = m; } for (let q = a; q < Math.min(go.length, a + 3); q++) { const wait = go[q] * 60 + day - from; if (wait < 7200) { const R = this.routes[P[0]]; out.push({ route: R[0], to: P[1], wait, colour: R[1], tram: !!R[2], id: p + ':' + kinds[w] + ':' + q }); } } } }
    return out.sort((x, y) => x.wait - y.wait).slice(0, n);
  }
}
/** Which city's file covers a place, or null. */
export const busCity = (index, lat, lon) => index.C.find(([, , , , b]) => lat > b[0] && lat < b[2] && lon > b[1] && lon < b[3]) ?? null;
export const waitWords = (s) => (s < 45 ? 'due' : `${Math.max(1, Math.round(s / 60))} min`);
