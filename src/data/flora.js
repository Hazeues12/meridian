// Which trees grow where, coarsely: the look of a region, not a survey. Used by the trees beside you (world/breakables.js) and the woods beyond (world/forest.js).
const IN = (la, lo, a, b, c, d) => la >= a && la <= b && lo >= c && lo <= d;
const pick = (r, list) => { for (const [k, w] of list) { if (r < w) return k; r -= w; } return 'broadleaf'; };
/** How much of a wild wood is conifers, by region and height above the sea: mountains and the north are dark with them, whatever grows in the valleys. */
export function conifers(lat, lon, up = 0) {
  const n = Math.abs(lat); if (n < 23.5 || IN(lat, lon, -50, 0, 110, 180) || IN(lat, lon, 15, 33, -17, 60)) return 0;
  const from = 4200 - n * 75, high = Math.max(0, Math.min(1, (up - from + 250) / 700)); // from about here up, conifers take over
  const base = IN(lat, lon, 42, 62, -135, -104) ? 0.84 : IN(lat, lon, 30, 37, -95, -76) ? 0.5 : n > 57 ? 0.82 : n > 52 && lon > 20 ? 0.5 : 0; return base + (Math.max(base, 0.84) - base) * high;
}
/** broadleaf, pine, palm, umbrella (acacias, stone pines), column (cypresses, poplars), gum (eucalyptus), cactus or cherry. r: 0..1, the same for the same tree. */
export function flora(lat, lon, r, street = false, up = 0) {
  if (!street && r > 1 - conifers(lat, lon, up)) return 'pine';
  const n = Math.abs(lat);
  if (IN(lat, lon, 30, 46, 129, 146)) return pick(r, street ? [['cherry', 0.4], ['broadleaf', 0.55], ['column', 0.03]] : [['broadleaf', 0.55], ['pine', 0.38], ['cherry', 0.07]]); // Japan
  if (IN(lat, lon, -44, -10, 112, 154)) return pick(r, lat > -20 ? [['gum', 0.65], ['palm', 0.2]] : [['gum', 0.84], ['pine', 0.05]]); // Australia
  if (IN(lat, lon, -5, 5, 8, 31)) return pick(r, [['broadleaf', 0.85], ['palm', 0.15]]); // the Congo basin
  if (IN(lat, lon, 15, 33, -17, 60)) return pick(r, [['palm', street ? 0.75 : 0.55], ['umbrella', 0.4]]); // Sahara and Arabia
  if (IN(lat, lon, -27, 15, -18, 52)) return pick(r, [['umbrella', street ? 0.3 : 0.72], ['palm', 0.08]]); // the savannas
  if (IN(lat, lon, -35, -27, 16, 33)) return pick(r, [['umbrella', 0.3], ['gum', 0.25], ['pine', 0.1]]);
  if (IN(lat, lon, 34, 45.6, -10, 37)) return pick(r, [['column', 0.2], ['umbrella', 0.24], ['pine', 0.14]]); // the Mediterranean
  if (IN(lat, lon, 23, 37, -118, -103)) return pick(r, street ? [['palm', 0.4], ['umbrella', 0.35], ['cactus', 0.12]] : [['cactus', 0.52], ['umbrella', 0.4], ['pine', 0.04]]); // the Sonoran and Mojave deserts
  if (IN(lat, lon, 32, 39, -124, -118)) return pick(r, street ? [['palm', 0.35], ['gum', 0.15], ['column', 0.1]] : [['broadleaf', 0.6], ['pine', 0.2], ['gum', 0.12]]); // California
  if (IN(lat, lon, 24, 31, -98, -79)) return pick(r, [['palm', lat < 27.5 ? 0.62 : 0.3], ['broadleaf', 0.26], ['pine', lat < 27.5 ? 0 : street ? 0.03 : 0.2]]); // the Gulf coast and Florida
  if (n < 23.5) return pick(r, [['palm', street ? 0.45 : 0.25], ['broadleaf', 0.7]]);
  if (n > 57) return pick(r, [['pine', street ? 0.35 : 0.78]]); if (n > 48) return pick(r, [['pine', street ? 0.04 : 0.22], ['column', 0.05]]); return pick(r, [['pine', street ? 0.05 : 0.18], ['column', 0.03]]);
}
/** How much blossom a cherry carries: the front moves north through spring. dayOfYear, north. */
export const blossom = (lat, day) => (lat > 0 ? Math.max(0, 1 - Math.abs(day - (84 + Math.max(0, lat - 33) * 3.2)) / 11) : 0);
/** A number for the place a local grid hangs from, so that tree patterns differ between places. */
export const seedOf = (f) => (f?.lat0 != null ? Math.round(Math.abs(f.lat0 * 9973 + f.lon0 * 6131)) % 997 : 0);
