// Water polygons follow OpenMapTiles' water class. Zero is reserved for older baked packs.
export const WATER = Object.freeze({ UNKNOWN: 0, OCEAN: 1, RIVER: 2, LAKE: 3, POND: 4 });
export function mappedWaterType(p) {
  if (p.class === 'ocean') return WATER.OCEAN;
  if (['river','canal','stream','ditch','drain'].includes(p.class)) return WATER.RIVER;
  if (['reservoir','pond','basin'].includes(p.subclass ?? p.class)) return WATER.POND;
  return WATER.LAKE;
}
export function nearestFlow(lines, x, z, limit = 900) {
  let d = limit * limit, best = null;
  for (let i = 0; i < (lines?.length ?? 0); i += 4) {
    const ax = lines[i], az = lines[i + 1], dx = lines[i + 2] - ax, dz = lines[i + 3] - az;
    const l2 = dx * dx + dz * dz; if (l2 < .25) continue;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const q = (x - ax - u * dx) ** 2 + (z - az - u * dz) ** 2;
    if (q < d) { d = q; const n = Math.sqrt(l2); best = [dx / n, dz / n]; }
  }
  return best;
}

// Original offline NYC polygons predate water classes. This is an art
// baseline for its sea-level Hudson/Upper Bay transition, not live tidal current.
export function legacyWater(lat, lon, height) {
  const hudsonWestBank = -74.022 + .23 * (lat - 40.72);
  if (lat > 40.71 && lat < 40.90 && lon > hudsonWestBank - .016 && lon < hudsonWestBank + .017 && height < 3)
    return { type: WATER.RIVER, flow: [-.19, .982] };
  return { type: height < 3 ? WATER.OCEAN : WATER.LAKE, flow: null };
}

// Low-altitude viewpoints on three genuinely different mapped surfaces.
export const WATER_WATCH = [
  { id: 'shallows', name: 'Sandy shallows · Lake Michigan', lat: 41.8829, lon: -87.602, alt: 4.5, yaw: 1.63, pitch: -.58 },
  { id: 'swell', name: 'Open-ocean swell · Atlantic', lat: 40.35, lon: -73.72, alt: 5.6, yaw: .42, pitch: -.34 },
  { id: 'river', name: 'Thames · London', lat: 51.506, lon: -.122, alt: 19, yaw: 2.1 },
  { id: 'lake', name: 'Lake Michigan · Chicago', lat: 41.8829, lon: -87.6105, alt: 23, yaw: -1.57 },
  { id: 'ocean', name: 'Atlantic · New York coast', lat: 40.475, lon: -73.913, alt: 22, yaw: -.67 },
];
