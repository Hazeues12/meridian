// What grows or stands on the ground, read off the packed satellite picture and the population grid (the live map uses ESA WorldCover instead).
import { best, localDensity } from './localmap.js'; import { COVER, COVER_N } from './suburb-tile.js'; import { tileBounds } from '../core/tiles.js';
/** Class of one pixel: dark green is trees, bright green fields, pale dry ground crops or bare, blue-black water. */
export function coverClass(r, g, b, d) {
  const l = (r * 2 + g * 5 + b) / 8, green = g - (r + b) / 2; if (d > 1400) return COVER.urban; if (l > 205 && Math.max(r, g, b) - Math.min(r, g, b) < 26) return COVER.snow; if (b > g + 4 && b > r + 10 && l < 70) return COVER.none;
  if (l < 62 && g >= r - 3 && g >= b) return COVER.forest; if (green > 6) return l < 74 ? COVER.shrub : COVER.grass; return l > 120 && r > b + 25 ? COVER.barren : COVER.crop;
}
export async function localCover(x, y, z, base) {
  const N = COVER_N, out = new Uint8Array(N * N), t = await best('sat', z, x, y, base), B = tileBounds(x, y, z), D = await localDensity(B, base).catch(() => () => 0); if (!t) return out;
  const bmp = await createImageBitmap(new Blob([t.bytes], { type: 'image/webp' })), k = 2 ** (z - t.z), w = 256 / k, c = new OffscreenCanvas(N, N), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, (x - t.x * k) * w, (y - t.y * k) * w, w, w, 0, 0, N, N); bmp.close?.(); const P = g.getImageData(0, 0, N, N).data;
  for (let j = 0; j < N; j++) { const lat = B.north + (B.south - B.north) * (j + 0.5) / N; for (let i = 0; i < N; i++) { const q = (j * N + i) * 4; out[j * N + i] = coverClass(P[q], P[q + 1], P[q + 2], D(lat, B.west + (B.east - B.west) * (i + 0.5) / N)); } } return out;
}
