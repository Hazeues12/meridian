// Web Mercator tile math (slippy-map x/y/z), shared by the streaming loader, the elevation stream and the bakers.
export const lon2tx = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
export function lat2ty(lat, z) {
  const r = (Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
}
export const tileLon = (x, z) => (x / 2 ** z) * 360 - 180;
export function tileLat(y, z) {
  const n = Math.PI - (2 * Math.PI * y) / 2 ** z;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}
/** Fractional pixel position of (lat, lon) inside tile space at zoom z, for 256-px tiles. */
export function llToPixel(lat, lon, z) {
  const r = (Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180, n = 2 ** z;
  return { px: ((lon + 180) / 360) * n * 256, py: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n * 256 };
}
export const tileKey = (z, x, y) => `${z}/${x}/${y}`;
/** Bounds of a tile in degrees. */
export const tileBounds = (x, y, z) => ({ west: tileLon(x, z), east: tileLon(x + 1, z), north: tileLat(y, z), south: tileLat(y + 1, z) });
// Keep longitude rings continuous at the date line while addressing canonical tile IDs.
export function wrapTileX(x,z){const n=2**z;return ((x%n)+n)%n;}
export function unwrapNear(lon,near){return near+((((lon-near+180)%360)+360)%360)-180;}
