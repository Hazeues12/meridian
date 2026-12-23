// How a city's underground stations look: a typical one per network, from what they are known for. Not a survey of each station.
// roof: arch (low vault), barrel (one deep curve), flat (beams and columns), rock (blasted cave), coffer (deep concrete panels), open (above ground)
const S = {
  plain: { roof: 'arch', wall: 0xe6e3d6, band: 0x33383c, floor: [0.5, 0.49, 0.47], col: 0x6d7a80, columns: 'square', top: 0xa7a49a },
  newyork: { roof: 'flat', wall: 0xf0eee6, band: 0x6b6f72, floor: [0.42, 0.41, 0.4], col: 0x2f5d50, columns: 'steel', top: 0x5c5a55, trim: true, tile: 0.18 },
  paris: { roof: 'barrel', wall: 0xf4f4ee, band: 0xf4f4ee, floor: [0.36, 0.36, 0.37], col: 0, columns: 'none', top: 0xf1f1ea, tile: 0.15, trim: false },
  berlin: { roof: 'flat', wall: 0xd9b23c, band: 0x3c3a36, floor: [0.55, 0.53, 0.5], col: 0x3f6d4b, columns: 'steel', top: 0xc9c5ba, tile: 0.2, vary: true },
  vienna: { roof: 'arch', wall: 0xeef0ef, band: 0xc9cdcc, floor: [0.5, 0.5, 0.5], col: 0xb9bfc0, columns: 'round', top: 0xdfe2e1, tint: true },
  milan: { roof: 'flat', wall: 0x5b4a44, band: 0x2a2523, floor: [0.24, 0.23, 0.23], col: 0xb7352c, columns: 'square', top: 0x7b7672, rail: 0xb7352c },
  madrid: { roof: 'barrel', wall: 0xe9ecef, band: 0x2a5ca8, floor: [0.47, 0.46, 0.45], col: 0, columns: 'none', top: 0xe4e8ea, tint: true },
  rome: { roof: 'arch', wall: 0xb8a48a, band: 0x5a4b3c, floor: [0.36, 0.33, 0.31], col: 0x8a7a68, columns: 'square', top: 0x7d766c },
  concrete: { roof: 'coffer', wall: 0xaaa69c, band: 0x8a867d, floor: [0.44, 0.3, 0.25], col: 0, columns: 'none', top: 0xb1ada3 },
  montreal: { roof: 'coffer', wall: 0x9c8f80, band: 0x5b4f45, floor: [0.42, 0.4, 0.39], col: 0, columns: 'none', top: 0x8d877e, tint: true },
  toronto: { roof: 'flat', wall: 0xc9ced0, band: 0x23282b, floor: [0.44, 0.42, 0.4], col: 0xb9c0c2, columns: 'round', top: 0xc7c9c6, tile: 0.3, tint: true },
  chicago: { roof: 'barrel', wall: 0xdad7cc, band: 0x7c3a30, floor: [0.5, 0.3, 0.26], col: 0x7d827f, columns: 'steel', top: 0xc5c1b5 },
  nordic: { roof: 'rock', wall: 0x7d7a75, band: 0x5b5955, floor: [0.55, 0.54, 0.52], col: 0, columns: 'none', top: 0x6e6b67 },
  asia: { roof: 'flat', wall: 0xdfe3e6, band: 0x9aa4aa, floor: [0.66, 0.65, 0.63], col: 0xd8dcdf, columns: 'round', top: 0xeceff0, gates: true, bright: true, tint: true },
  mexico: { roof: 'flat', wall: 0xd9cdb8, band: 0xe0702a, floor: [0.52, 0.47, 0.42], col: 0xc9bba4, columns: 'square', top: 0xb9b2a5, tint: true },
  east: { roof: 'arch', wall: 0xd6d9dc, band: 0x6a7076, floor: [0.6, 0.59, 0.58], col: 0xc7ccd0, columns: 'round', top: 0xd2d6d9, bright: true, tint: true },
  london: { roof: 'barrel', wall: 0xece7d8, band: 0x3b6b4b, floor: [0.34, 0.34, 0.35], col: 0, columns: 'none', top: 0xe8e4d6, tile: 0.17 },
};
const BY = { 'New York City Subway': 'newyork', BART: 'concrete', 'Los Angeles Metro Rail': 'concrete', 'Boston subway': 'newyork', 'SEPTA Metro': 'newyork', 'Chicago L': 'chicago', 'Toronto subway': 'toronto', 'Montréal métro': 'montreal', SkyTrain: 'concrete', 'Berlin U-Bahn': 'berlin', 'Vienna U-Bahn': 'vienna', 'Paris Métro': 'paris', 'Lyon métro': 'concrete', 'Lille métro': 'asia', 'Metro de Madrid': 'madrid', 'Metro Bilbao': 'concrete', 'Metro de Málaga': 'madrid', 'Warsaw Metro': 'east', 'Sofia Metro': 'east', 'Brussels metro': 'montreal', 'Rome Metro': 'rome', 'Milan Metro': 'milan', 'Oslo T-bane': 'nordic', 'Helsinki metro': 'nordic', 'Toei Subway': 'asia', 'Hyderabad Metro': 'asia', 'Delhi Metro': 'asia', 'Santiago Metro': 'mexico', 'Mexico City Metro': 'mexico' };
/** The look of a station. sys: a system from sim/metro.js; lat, lon: for places known only from the map. */
export function styleOf(sys, lat, lon) {
  if (BY[sys?.name]) return BY[sys.name]; if (lat > 51.2 && lat < 51.8 && lon > -0.7 && lon < 0.4) return 'london'; if (lat > 38.7 && lat < 39.2 && lon > -77.5 && lon < -76.8) return 'concrete'; if (lat > 59.2 && lat < 59.5 && lon > 17.7 && lon < 18.3) return 'nordic'; if (lon > 60 && lat > -12) return 'asia'; if (lon > 20 && lat > 40) return 'east'; if (lat > 24 && lat < 50 && lon < -66 && lon > -125) return 'newyork'; if (lat < 24 && lon < -30) return 'mexico'; return 'plain';
}
export const STYLES = { ...S, open: { roof: 'open', wall: 0x8c979b, band: 0x5a6468, floor: [0.55, 0.54, 0.52], col: 0x4f7a68, columns: 'steel', top: 0x6c7f7a } };
