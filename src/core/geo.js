// Geographic helpers. Local frame: x = east, y = up, z = south (north is -z). Units: meters.
export const R_EARTH = 6371008.8;
export const M_PER_DEG = (R_EARTH * Math.PI) / 180;
const rad = (d) => (d * Math.PI) / 180;

/** Wrap a longitude into (-180, 180]. */
export function wrapLon(lon) {
  const w = ((((lon + 180) % 360) + 360) % 360) - 180;
  return w === -180 ? 180 : w;
}
export function clampLat(lat) { return Math.max(-90, Math.min(90, lat)); }

/** Flat local tangent frame around (lat0, lon0). Valid to ~200 km; re-anchor beyond that. */
export class Frame {
  constructor(lat0, lon0) {
    this.lat0 = clampLat(lat0);
    this.lon0 = wrapLon(lon0);
    this.kx = Math.max(Math.cos(rad(this.lat0)), 0.01) * M_PER_DEG; // clamp so poles stay finite
    this.kz = M_PER_DEG;
  }
  toLocal(lat, lon) {
    const dl = wrapLon(lon - this.lon0);
    return { x: dl * this.kx, z: -(lat - this.lat0) * this.kz };
  }
  toLL(x, z) {
    return { lat: clampLat(this.lat0 - z / this.kz), lon: wrapLon(this.lon0 + x / this.kx) };
  }
}

export function haversine(lat1, lon1, lat2, lon2) {
  const dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(a)));
}
