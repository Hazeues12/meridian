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
  [23.12, -82.42, 23.16, -82.33, 'e6cf9ad9b98fa9c3bfe2a98fcfd8b8e9dfc8c98f7ab7a58a', null, 2], // Havana: faded pastel stucco
  [-13.56, -72.02, -13.49, -71.92, 'efe9dcf3efe5e6dcc8f0eadeb98d68efe9dcd8c4a2e9e2d2', 'a9623eb56d469c5838b36a44a9623ebd7a509c5838b06640', 2], // Cusco: whitewash under clay tile
  [64.12, -22.02, 64.17, -21.80, 'd8b23fb8413a3f6f9ae9e6dd4f8a63e9e6ddc9c4b87b8f9e', 'a33b30505a604a7a5ca33b303f5f86505a607d8488a33b30', 3], // Reykjavik: painted corrugated iron
  [-33.925, 18.408, -33.915, 18.420, 'e5528ff0b52a3fa7c4ed7a3a8fc24af2d94e9a62b0e8e3d6', null, 2], // Bo-Kaap: every house its own bright colour
  [21.02, 105.83, 21.05, 105.865, 'd9b45fe3c983cfa84fe9dcb8c8b48aa8b89adfcfa6d3a75a', 'a4553ab061429a4e36a4553a8d8a84a4553ab0614296918a', 2], // Hanoi Old Quarter: ochre lime wash
  [15.86, 108.31, 15.89, 108.345, 'e0ac38dca22fe6b94fd89a2ae0ac38e8c266d29428e3b246', '8a4a329652387f422c8a4a3296523874402e8a4a32965238', 2], // Hoi An: deep yellow
  [10.415, -75.555, 10.435, -75.54, 'e8b23de2773f3f86b8f0e6d2d65f4ae9c65b7fb29ae8dcc0', null, 2], // Cartagena
  [-34.64, -58.385, -34.605, -58.36, 'dccfb2e4dac2c9b591d9b98fcfc4aee6e0d0b98f6cd3c3a0', null, 2], // San Telmo
  [-22.92, -43.20, -22.90, -43.16, 'e9d9b5d9c08fe8cfa2c9d3c4e6b48ff0e9dad2a679e2d6bd', null, 2], // old Rio
  [-12.985, -38.52, -12.965, -38.50, 'e9b84f6fa8c9e58b6af0e6d29cc48fd96f6ae8d8a8c98fb5', null, 2], // Salvador, Pelourinho
  [41.02, 28.965, 41.035, 28.985, 'd8cbb2c9b594e2d8c4b89f7edcc6a0cfae86e6dfd0bfae98', null, 2], // Galata
  [55.72, 37.57, 55.78, 37.67, 'e6d49fd9c07de8dfc8d6a27ac9d0b8eee6d3dfb98fcdbf9f', null, 2], // old Moscow: yellow and cream stucco
  [59.92, 30.27, 59.95, 30.38, 'e3c878d9b35fc9d4c2e8b79ae6dcbca9bfc9dcc28cd89f7a', null, 2], // St Petersburg
  [50.08, 14.40, 50.095, 14.43, 'ecd9a8e5c9a3d9c08fe9b9a0d4dcc2f0e6cfdcab84e2d3ac', 'a8553ab4613f9c4d34b4613fa8553abd6d489c4d34b0583c', 2], // Prague Old Town
  [47.49, 19.03, 47.51, 19.07, 'd9c69bcdb58ae2d5b5bfa27de0c08cd4b9a0c9b897e6dcc4', null, 2], // Budapest
  [40.41, -3.72, 40.43, -3.69, 'dfb98ad5a77ae6cda3cf966beddcb9c98c66e2c49be8d8ba', null, 2], // Madrid
  [37.38, -6.00, 37.40, -5.98, 'f1ebdcf4efe4e9c06af1ebdce3b356f4efe4d98f5ff1ebdc', 'a8683fb5744a9c5e3bb5744aa8683fbd7f559c5e3bb06d44', 2], // Seville
  [26.89, 70.90, 26.93, 70.93, 'd9b26ccfa55ee2bf7fc99a53d9b26ce6c98ed0a662dcb877', null, 1], // Jaisalmer: yellow sandstone
  [26.28, 73.01, 26.31, 73.04, '7fa6cf96b6d86d97c4a9c3dc7fa6cfe6e0d08cb0d6d6cdb8', null, 2], // Jodhpur: blue wash
  [35.165, -5.27, 35.175, -5.255, '6f9fcf8bb4dc5b8dc39ec2e36f9fcfe9edf07faad64f82ba', null, 2], // Chefchaouen
  [35.75, 51.38, 35.80, 51.50, 'd9cdb5cfc1a5e2d8c4c2b091d9cdb5b9a684e6dccaccbb9a', null, 1], // north Tehran: pale stone cladding
  [4, -13, 9.5, 9.5, 'd8ccb0c9b890e2d8c4bfae8ed6b98ca8a498c4a27cdcd4c8', null], // Gulf of Guinea coast: rendered block, not bare brick
];
const WOOD = 'e9e6dcf1efe8d9d6c9b9c4c6c8c0a68c3a33a9b39ce4d9b8', STUCCO = 'e2d3b8d6c3a3cdb594e8dcc6c9ab88dccbb0bfa98ce5d8c2';
/** What small houses are made of where the map does not say: 1 painted boards, 2 render over block or frame, 0 no strong habit. Estimated from national housing surveys' broad picture, not house by house. */
export function houseHabit(lat, lon) {
  if (lat > 24 && lat < 62 && lon > -128 && lon < -52) return lat < 37.5 && lon < -102.5 || lat < 30.5 && lon > -88 || lat < 25.9 ? 2 : lat > 25.9 ? 1 : 0;
  if (lat > 55.5 && lon > 4 && lon < 31.5 || lat > 61 && lon > -25 && lon < -5 || lat < -34 && lon > 166 && lon < 179 || lat < -39 && lon < -71 && lon > -76) return 1; return 0;
}
export const habitWalls = (m) => (m === 1 ? woodL ??= dec(WOOD) : stuccoL ??= dec(STUCCO)); let woodL, stuccoL;
/** 1 in a town built of cut stone, 2 where walls are rendered or limewashed, else 0. */
// Quarters still built the old way: 1 Japanese timber townhouses, 2 Korean hanok, 3 grey-brick Chinese lanes. The districts are real and well known;
// which single house in them is old is not recorded here, so low buildings take the look and tall ones do not. [south, west, north, east, kind]
const OLD_QUARTERS = [
  [34.9925, 135.7675, 35.0125, 135.787, 1], [35.0265, 135.739, 35.0335, 135.747, 1], [36.570, 136.664, 36.575, 136.670, 1], [36.140, 137.256, 36.147, 137.264, 1], [34.673, 135.826, 34.683, 135.834, 1], [35.907, 139.478, 35.925, 139.489, 1], [35.716, 139.762, 35.730, 139.773, 1], [34.592, 133.768, 34.598, 133.774, 1], [32.742, 129.866, 32.750, 129.882, 1],
  [37.5785, 126.9795, 37.5875, 126.9895, 2], [37.5715, 126.984, 37.576, 126.9885, 2], [35.8105, 127.147, 35.820, 127.157, 2], [35.828, 129.210, 35.840, 129.222, 2],
  [39.930, 116.373, 39.950, 116.418, 3], [39.889, 116.386, 39.901, 116.397, 3], [37.194, 112.166, 37.211, 112.190, 3], [26.866, 100.226, 26.883, 100.241, 3], [31.305, 120.620, 31.330, 120.640, 3], [34.255, 108.935, 34.268, 108.948, 3],
];
export const oldQuarter = (lat, lon) => (OLD_QUARTERS.find((q) => lat > q[0] && lat < q[2] && lon > q[1] && lon < q[3]) ?? [])[4] ?? 0;
export const stoneTown = (lat, lon) => (KNOWN.find((q) => q[6] && lat > q[0] && lat < q[2] && lon > q[1] && lon < q[3]) ?? [])[6] ?? 0;
const known = (lat, lon, k) => KNOWN.find((q) => lat > q[0] && lat < q[2] && lon > q[1] && lon < q[3] && q[k])?.[k];
function look(kind, FINE, COARSE, lat, lon, reach, last) {
  const own = known(lat, lon, kind === 'w' ? 4 : 5); if (own) { if (!memo.has(own)) memo.set(own, dec(own)); return memo.get(own); } const y = Math.floor(lat * 4), x = Math.floor(lon * 4), id = `${kind}${y},${x}`; if (memo.has(id)) return memo.get(id);
  let s = FINE[`${y},${x}`]; for (const [i, j] of NEAR) { if (s) break; s = FINE[`${y + i},${x + j}`]; } // a town near a mapped city looks like it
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

// Ancient sites: what the map calls a building there is a tomb, a temple or a ruin. Cut stone and no windows. [lat, lon, km, stone colour]
const RELICS = [
  [29.9765, 31.1310, 1.35, [203, 180, 140]], [29.8713, 31.2165, 0.9, [200, 177, 137]], [29.7999, 31.2085, 2.4, [196, 168, 128]], [29.8955, 31.2030, 0.5, [198, 174, 134]], [29.3885, 31.1570, 0.5, [198, 172, 130]], [25.7188, 32.6573, 0.45, [201, 176, 136]], [25.6997, 32.6391, 0.16, [203, 178, 138]], [25.7380, 32.6065, 0.3, [205, 182, 144]], [25.7195, 32.6005, 0.25, [203, 178, 138]], [22.3369, 31.6256, 0.2, [196, 158, 112]], [24.0250, 32.8843, 0.2, [196, 170, 130]], [24.9779, 32.8734, 0.15, [200, 174, 132]], [26.1850, 31.9190, 0.25, [202, 178, 140]], [26.1420, 32.6700, 0.2, [200, 174, 134]], [16.9380, 33.7490, 0.9, [150, 104, 74]],
  [13.4125, 103.8667, 0.95, [128, 122, 108]], [13.4413, 103.8590, 1.4, [126, 120, 106]], [13.4350, 103.8890, 0.35, [124, 120, 106]], [-7.6079, 110.2038, 0.2, [110, 108, 102]], [-7.7520, 110.4914, 0.3, [104, 100, 92]], [21.1717, 94.8585, 4.2, [158, 92, 66]], [14.3570, 100.5650, 0.8, [150, 96, 72]], [17.0170, 99.7040, 0.9, [146, 104, 82]],
  [19.6900, -98.8460, 1.5, [138, 124, 104]], [20.6835, -88.5690, 0.8, [186, 180, 162]], [20.3595, -89.7715, 0.5, [190, 180, 156]], [17.2220, -89.6237, 0.8, [170, 166, 150]], [17.4838, -92.0463, 0.5, [176, 172, 158]], [17.0437, -96.7678, 0.5, [160, 150, 126]], [20.2145, -87.4290, 0.3, [180, 176, 160]], [-13.1631, -72.5450, 0.45, [158, 154, 144]],
  [37.9715, 23.7260, 0.16, [226, 214, 190]], [37.9755, 23.7225, 0.2, [210, 196, 168]], [40.7497, 14.4870, 0.75, [186, 156, 124]], [41.8925, 12.4853, 0.26, [196, 168, 134]], [37.9395, 27.3415, 0.9, [214, 204, 182]], [30.3270, 35.4480, 1.6, [190, 120, 92]], [29.9350, 52.8900, 0.4, [168, 156, 136]], [32.5410, 44.4210, 0.7, [190, 160, 116]], [34.0067, 36.2039, 0.3, [206, 184, 146]], [34.5510, 38.2690, 1.0, [212, 188, 146]], [32.2800, 35.8910, 0.6, [204, 186, 152]], [37.2900, 13.5910, 0.9, [200, 160, 108]], [51.1789, -1.8262, 0.15, [142, 140, 132]],
];
/** The stone of the ancient site this spot lies in, or null. */
export const relicAt = (lat, lon) => RELICS.find((q) => Math.hypot((lat - q[0]) * 111.2, (lon - q[1]) * 111.2 * Math.cos(lat * 0.01745)) < q[2])?.[3] ?? null;
