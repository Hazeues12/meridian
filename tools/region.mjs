// Shared constants for the baked New York region.
export const NYC = {
  lat0: 40.758,
  lon0: -73.9855,
  bbox: { minLat: 40.65, maxLat: 40.88, minLon: -74.05, maxLon: -73.88 },
};

export function lon2tx(lon, z) { return Math.floor(((lon + 180) / 360) * 2 ** z); }
export function lat2ty(lat, z) {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
}
export function tileLon(x, z) { return (x / 2 ** z) * 360 - 180; }
export function tileLat(y, z) {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** z;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}
export function tileRange(bbox, z, margin = 0) {
  const x0 = lon2tx(bbox.minLon - margin, z), x1 = lon2tx(bbox.maxLon + margin, z);
  const y0 = lat2ty(bbox.maxLat + margin, z), y1 = lat2ty(bbox.minLat - margin, z);
  return { x0, x1, y0, y1 };
}
