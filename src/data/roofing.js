// What pitched roofs are covered with, by region, as linear colours. Where the map or a survey gives a roof's own colour that is used instead.
const C = { clay: [[140, 52, 27], [122, 45, 24], [154, 64, 35], [108, 42, 25], [131, 60, 38]], brown: [[86, 46, 32], [70, 41, 31], [98, 52, 34], [58, 38, 32]], slate: [[34, 37, 43], [42, 44, 49], [28, 31, 36], [51, 51, 53]], metal: [[96, 101, 104], [70, 78, 80], [58, 84, 74], [84, 40, 34]], sand: [[150, 84, 52], [168, 98, 62], [140, 74, 44], [158, 108, 74]] };
const mix = (...p) => p.flatMap(([k, n]) => Array.from({ length: n }, (_, i) => C[k][i % C[k].length])), R = [
  // south, west, north, east, colours; the first box that holds the place wins
  [43.2, -5.2, 48.7, 0.6, mix(['slate', 3], ['clay', 2])], [47.2, -5.2, 51.2, 4.2, mix(['slate', 5], ['brown', 2])], // west and north France: slate
  [50.7, 3.3, 53.7, 7.1, mix(['clay', 4], ['brown', 2], ['slate', 3])], [49.4, 2.5, 51.5, 6.4, mix(['clay', 3], ['slate', 4])], // Low Countries
  [49.8, -11, 61, 2, mix(['slate', 5], ['brown', 4], ['clay', 1])], // Britain and Ireland
  [54.5, 8, 58, 13, mix(['clay', 5], ['slate', 3])], [55.3, 4, 71.5, 19.5, mix(['clay', 3], ['slate', 3], ['metal', 3])], [59.6, 19.5, 70.5, 32, mix(['metal', 6], ['clay', 1], ['slate', 2])], [53.8, 20.5, 59.8, 28.3, mix(['clay', 4], ['metal', 4], ['brown', 1])], // north
  [47.2, 5.8, 55.2, 24.2, mix(['clay', 6], ['brown', 3], ['slate', 1])], [45.7, 5.8, 47.9, 17.2, mix(['clay', 4], ['brown', 5], ['slate', 1])], // Germany, Poland, Czechia; the Alps
  [34, -10, 45.8, 29.8, mix(['sand', 5], ['clay', 4])], [44, 16, 52.5, 41, mix(['clay', 4], ['brown', 2], ['metal', 3])], [36, 26, 42.2, 45, mix(['clay', 6], ['sand', 2])], // Mediterranean, Balkans, Turkey
  [6, 95, 24, 110, mix(['clay', 3], ['metal', 3], ['brown', 2])], [-11, 95, 6, 141, mix(['clay', 6], ['metal', 2])], [5, 72, 13, 80, mix(['clay', 5], ['sand', 2])], // south-east Asia
  [-35, -74, 13, -34, mix(['sand', 3], ['clay', 4], ['metal', 1])], [14, -118, 32, -86, mix(['sand', 3], ['clay', 1], ['metal', 2])], // Latin America
  [-44, 112, -10, 154, mix(['clay', 3], ['metal', 4], ['brown', 2])], [-48, 166, -34, 179, mix(['metal', 6], ['clay', 1], ['slate', 1])], [-35, 16, -22, 33, mix(['clay', 4], ['metal', 3], ['brown', 1])], // Australia, New Zealand, South Africa
];
/** The roof colours of a place, or null where the game's ordinary shingle does. */
export function roofingAt(lat, lon) { for (const [s, w, n, e, c] of R) if (lat > s && lat < n && lon > w && lon < e) return c; return null; }
