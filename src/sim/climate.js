// What the weather is usually like anywhere on Earth in any month: 1991-2020 averages on a 2.5 degree grid (tools/climate-normals.py).
// Used for the simulated weather when no live reading can be had, and for where snow lies on the mountains around you, live or not.
import N from '../data/climate-normals.json' with {type:'json'};
const W = 144, H = 72, LAPSE = 0.0062, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), T = new Int8Array(bytes(N.t).buffer), P = bytes(N.p), S = bytes(N.s), R = bytes(N.r);
const nib = (A, m, c) => { const i = m * W * H + c; return (A[i >> 1] >> ((i & 1) * 4)) & 15; };
const rainOf = (q) => (q * q) / 12, depthOf = (q) => (q ? 0.35 * 2 ** ((q - 1) / 2) : 0); // mm a day; cm of snow lying

/** Blend the four cells around a place. f(cell index). */
function around(lat, lon, f) {
  const x = ((((lon + 180) % 360) + 360) % 360) / 2.5 - 0.5, y = clamp((lat + 90) / 2.5 - 0.5, 0, H - 1), x0 = Math.floor(x), y0 = Math.min(H - 2, Math.floor(y)), u = x - x0, v = y - y0; let s = 0;
  for (const [i, j, w] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) if (w > 0) s += w * f((y0 + j) * W + ((x0 + i + W) % W));
  return s;
}
/** The day's place between two mid-months: [month, next month, share of the next]. */
function monthsAt(day) { const m = (((day - 15) / 30.437) % 12 + 12) % 12, a = Math.floor(m); return [a, (a + 1) % 12, m - a]; }
const mixed = (day, f) => { const [a, b, k] = monthsAt(day); return f(a) * (1 - k) + f(b) * k; };

/** Usual temperature (C) at this height on this day of the year, over the whole day. */
export const meanTemp = (lat, lon, elev, day) => mixed(day, (m) => around(lat, lon, (c) => T[m * W * H + c] / 2)) - LAPSE * Math.max(0, elev);
/** Usual rain and snow, mm a day. */
export const meanRain = (lat, lon, day) => mixed(day, (m) => around(lat, lon, (c) => rainOf(nib(P, m, c))));
/** Temperature now: the season, the hour, and a spell of weather a few degrees either way that lasts some days. */
export function tempNow(lat, lon, elev, day, hour) {
  const range = around(lat, lon, (c) => R[c] / 8), spell = Math.sin(day * 0.9 + lat * 0.21) + Math.sin(day * 0.37 + lon * 0.13);
  return meanTemp(lat, lon, elev, day) + Math.cos(((hour - 15) / 12) * Math.PI) * range * 0.45 + spell * (0.5 + Math.abs(lat) / 35);
}
/** How much of the ground is under snow (0..1) at this height: what usually lies there, and what the cold months so far would have left. */
export function snowLying(lat, lon, elev, day) {
  if (lat < -62) return 1; // the ice sheet
  const sun = 5 * clamp(1 - (Math.abs(lat) - 18) / 12, 0, 1), [a, b, k] = monthsAt(day), of = (m) => { // a high sun strips tropical peaks long before the air thaws
    let left = 0; for (let q = 11; q >= 0; q--) { const i = (m - q + 12) % 12, t = around(lat, lon, (c) => T[i * W * H + c] / 2) - LAPSE * Math.max(0, elev), fell = around(lat, lon, (c) => rainOf(nib(P, i, c))) * 30 * clamp((1 - t) / 4, 0, 1); left = Math.max(0, left + fell - Math.max(0, t + 1 + sun) * 55); }
    return clamp((left - 10) / 45, 0, 1);
  };
  const grown = of(a) * (1 - k) + of(b) * k, base = around(lat, lon, (c) => N.e[c] * 25), known = mixed(day, (m) => around(lat, lon, (c) => depthOf(nib(S, m, c))));
  // at the height the record is for, go by the record; away from it, by the cold
  const near = clamp(1 - Math.abs(elev - base) / 500, 0, 1); return grown * (1 - near) + clamp((known - 1) / 6, 0, 1) * clamp((3 - meanTemp(lat, lon, elev, day)) / 3, 0, 1) * near;
}
/** The lowest height (m) where snow covers half the ground, or Infinity: the white line on the mountains. */
export function snowLine(lat, lon, day) {
  if (snowLying(lat, lon, 9000, day) < 0.5) return Infinity; let lo = 0, hi = 9000; if (snowLying(lat, lon, 0, day) >= 0.5) return 0;
  for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (snowLying(lat, lon, m, day) >= 0.5) hi = m; else lo = m; } return hi;
}
/** Chances for the simulated sky here in this season: how often it is wet, and how often that is a thunderstorm. */
export function skyOdds(lat, lon, day) { const r = meanRain(lat, lon, day), t = meanTemp(lat, lon, 0, day); return { wet: clamp(r * 0.055, 0.004, 0.5), cloudy: clamp(0.12 + r * 0.1, 0.1, 0.6), thunder: t > 18 ? clamp((t - 14) / 40, 0.05, 0.35) : 0.03 }; }
/** How much of the water is under ice: [sea, rivers and lakes], 0..1. Ice follows the last weeks' cold, not today's. */
export function waterIce(lat, lon, elev, day) { const t = (h) => (meanTemp(lat, lon, h, day) + meanTemp(lat, lon, h, day - 25)) / 2; return [clamp((-12 - t(0)) / 8, 0, 1), clamp((-4 - t(elev)) / 6, 0, 1)]; }
