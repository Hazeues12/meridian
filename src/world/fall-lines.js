// The brinks of the great waterfalls, as mapped (© OpenStreetMap contributors), and the cliffs under them. Height grids smear a 100 m cliff into a hillside, or, at Victoria Falls, leave it out.
import DATA from '../data/waterfalls.json' with {type:'json'};
const LIP = 15; // the rock face stands this far behind the brink, so that the water hangs clear of it
export const BRINKS = DATA.map((q) => { const la0 = q.p[0][0], lo0 = q.p[0][1], kx = 111320 * Math.cos((la0 * Math.PI) / 180), m = q.p.map(([a, b]) => [(b - lo0) * kx, (a - la0) * 111320]), xs = m.map((v) => v[0]), ys = m.map((v) => v[1]), R = q.gorge + 70;
  return { ...q, la0, lo0, kx, m, box: [Math.min(...xs) - R, Math.min(...ys) - R, Math.max(...xs) + R, Math.max(...ys) + R] }; });
/** Signed distance to a brink in metres (+ below the falls, - above them), or null off its ends. */
export function offBrink(q, lat, lon) {
  const x = (lon - q.lo0) * q.kx, y = (lat - q.la0) * 111320; if (x < q.box[0] || y < q.box[1] || x > q.box[2] || y > q.box[3]) return null; let best = 1e9, sign = 0, end = false;
  for (let i = 0; i + 1 < q.m.length; i++) { const a = q.m[i], b = q.m[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, t0 = ((x - a[0]) * dx + (y - a[1]) * dy) / L, t = Math.max(0, Math.min(1, t0)), d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); if (d < best) { best = d; sign = dx * (y - a[1]) - dy * (x - a[0]) < 0 ? 1 : -1; end = (i === 0 && t0 < 0) || (i + 2 === q.m.length && t0 > 1); } }
  return end || best > q.gorge + 70 ? null : best * sign;
}
/** The ground with the real cliffs put in. */
export function cutFalls(lat, lon, h) {
  let low = Infinity, up = h; for (const q of BRINKS) { if (Math.abs(lat - q.la0) > .04 || Math.abs(lon - q.lo0) > .04) continue; const s = offBrink(q, lat, lon); if (s === null) continue;
    if (s > (q.dam ? -3 : -LIP)) { if (s < q.gorge) low = Math.min(low, q.top - q.drop); } else if (s > -60 && Math.abs(h - q.top) < 45) up = Math.max(up, q.top - 0.4); }
  return Math.min(up, low);
}
