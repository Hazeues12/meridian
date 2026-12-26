// The wall colours of a place, measured from the buildings mapped there (walls-data.js), as linear colours for the lit world.
import { WALL_FINE, WALL_COARSE, ROOFS_FINE, ROOFS_COARSE } from './walls-data.js';
const lin = (v) => { const x = v / 255; return Math.round(255 * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); };
export const toLinear = (c) => c.map(lin);
const dec = (s) => Array.from({ length: 8 }, (_, i) => [0, 2, 4].map((k) => lin(parseInt(s.substr(i * 6 + k, 2), 16))));
// by climate, only where nothing is mapped for hundreds of kilometres
const HOT = 'dccdb0d2bf9cc9b48fbfae92e4dcc8b0a898c7a27ed8c9a8', WET = 'd9d3c4c9c0adb4aea3e3dfd4a9a59cc4b592d6c6a6b98f74', COLD = 'c9c2b2b7ab96a49a8bd8d2c4937766b3a48cc4a57a8f9a9c';
const NEAR = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1], [0, 2], [0, -2], [2, 0], [-2, 0]], memo = new Map();
// Well documented looks where few walls are tagged, or tagged by what is under the paint: [south, west, north, east, walls, roofs]
const KNOWN = [
  [36.3, 24.2, 37.7, 26.1, 'f2f1ecf2f1ecf2f1ece9e6dcf2f1ece4e0d4f2f1ecdfd2b8', 'eeece6eeece6e4e1d8eeece64a7fb0eeece6e4e1d8eeece6', 2], // Cyclades: whitewash
  [31.55, -8.1, 31.72, -7.9, 'b9694ac27852b06a4cc98a62b9694aa86046c27852d09a72', 'b88a68a87858b88a68c49a78a87858b88a68b07c5cb88a68', 2], // Marrakech: red earth plaster
  [29.7, 30.9, 30.3, 31.6, 'c8b08cb89c78a08468d2c0a09c8a74c4b49cae98808e7866', 'b0a08a9c8c78b0a08aa49480bcae98988872b0a08aa49480'], // Cairo: bare brick, render and dust
  [26.9, 75.78, 26.96, 75.87, 'c9785cd08a6cc06c52d49a7cc9785cb86850d08a6cdcaa8e', null, 2], // Jaipur old city: pink wash
  [51.62, -2.15, 52.09, -1.55, 'c9b083c2a878d0ba8fbda06fc9b083b8a07ac6b48fd3c09a', '8d8068958a727f745f9a8c70877c668d80687a705e958a72', 1], // Cotswolds: honey limestone, stone slates
  [51.34, -2.42, 51.42, -2.30, 'd2bc8ecbb383d8c59cc4ab7ad2bc8ecfb98acbb383d8c59c', null, 1], // Bath stone
  [55.90, -3.30, 55.99, -3.12, '9a8f7e8b80708f8474a59a867d7466958a78b0a592877c6c', null, 1], // Edinburgh: weathered sandstone
  [57.10, -2.22, 57.20, -2.05, '9b9c9da6a7a88f90929b9c9db0b1b1888a8c9fa0a0a6a7a8', null, 1], // Aberdeen granite
  [48.815, 2.24, 48.905, 2.42, 'd9cdb4d2c5aae0d5bfcdbfa3d9cdb4d6c9b0e4dbc8c6b99f', null, 1], // Paris: cut limestone and render
  [31.72, 35.15, 31.86, 35.27, 'd8c7a5cfbc97e0d1b2c9b68fd8c7a5d4c29ee0d1b2cbb992', null, 1], // Jerusalem stone, required by law
  [45.425, 12.30, 45.452, 12.37, 'c98d62b8694bd3a578c27a55d9b58cb86a50cfa07ad8bfa0', 'a8623fb56e489c5a3bb56e48a8623fbd7a549c5a3bb06843', 2], // Venice: worn brick and stucco
  [41.87, 12.44, 41.92, 12.52, 'd9a368cf9258dfb27ec98650e2c092d49a60cfa078dcc4a0', 'a8683fb5744a9c5e3bb5744aa8683fbd7f559c5e3bb06d44', 2], // Rome: ochre and apricot render
  [43.58, 1.41, 43.62, 1.47, 'c07a5cb86f52c98868b5694cc07a5cd09a7ac27f62d8b59a', null], // Toulouse: pink brick
  [38.70, -9.16, 38.73, -9.12, 'f0e9d8f3eee2e8cf8ce9b7a0b9cdd6f0e9d8e6dcc6f3eee2', null, 2], // old Lisbon: white, yellow, pink, blue tile
  [35.55, -106.08, 35.76, -105.86, 'b98a64c29570ae7f5accA37fb98a64b58660c29570a87a56', null, 2], // Santa Fe: adobe
  [32.76, -79.95, 32.80, -79.91, 'e8d5b5d9a99ae6c98fb9cbbfefe6d6dcb7a2d8cfa8f0e8da', null, 2], // old Charleston: painted stucco
  [29.95, -90.075, 29.97, -90.055, 'c9805fd8b487a9bfa3e3cf9ab86a50d9c7a8c4906edfd2b8', null, 2], // French Quarter
  [4, -13, 9.5, 9.5, 'd8ccb0c9b890e2d8c4bfae8ed6b98ca8a498c4a27cdcd4c8', null], // Gulf of Guinea coast: rendered block, not bare brick
];
/** 1 in a town built of cut stone, 2 where walls are rendered or limewashed, else 0. */
export const stoneTown = (lat, lon) => (KNOWN.find((q) => q[6] && lat > q[0] && lat < q[2] && lon > q[1] && lon < q[3]) ?? [])[6] ?? 0;
const known = (lat, lon, k) => KNOWN.find((q) => lat > q[0] && lat < q[2] && lon > q[1] && lon < q[3] && q[k])?.[k];
function look(kind, FINE, COARSE, lat, lon, reach, last) {
  const y = Math.floor(lat * 4), x = Math.floor(lon * 4), id = `${kind}${y},${x}`; if (memo.has(id)) return memo.get(id);
  let s = known(lat, lon, kind === 'w' ? 4 : 5) ?? FINE[`${y},${x}`]; for (const [i, j] of NEAR) { if (s) break; s = FINE[`${y + i},${x + j}`]; } // a town near a mapped city looks like it
  const a = Math.floor(lat / 2), b = Math.floor(lon / 2); s ??= COARSE[`${a},${b}`];
  if (!s) { let best = 1e9; for (let i = -reach; i <= reach; i++) for (let j = -reach - 1; j <= reach + 1; j++) { const c = COARSE[`${a + i},${((b + j + 270) % 180) - 90}`], d = Math.hypot(i * 1.4, j * Math.cos(lat * Math.PI / 180)); if (c && d < best) { best = d; s = c; } } } // looks follow latitude more than longitude
  s ??= last(lat); const q = s ? dec(s) : null; memo.set(id, q); if (memo.size > 600) memo.delete(memo.keys().next().value); return q;
}
/** Eight wall colours, each as common in the list as it is on the walls there. */
export const wallsAt = (lat, lon) => look('w', WALL_FINE, WALL_COARSE, lat, lon, 4, (l) => { const L = Math.abs(l); return L > 45 ? COLD : L > 14 && L < 34 ? HOT : WET; });
/** The same for roofs; null where too little is mapped nearby. */
export const roofsAt = (lat, lon) => look('r', ROOFS_FINE, ROOFS_COARSE, lat, lon, 1, () => null);
/** One building's wall: its place's palette, with a little difference between neighbours. `u`, `v`: two steady random numbers for the building. */
export function wallOf(pal, u, v) { const c = pal[Math.floor(u * 7.999)], k = 0.9 + v * 0.22, d = pal[Math.floor(v * 7.999)]; return c.map((x, i) => Math.min(235, (x * 0.88 + d[i] * 0.12) * k)); }
