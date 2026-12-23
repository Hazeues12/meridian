// Vector tiles of the packed Earth: the real one where it was packed, otherwise the nearest overview zoomed in, with estimated streets and houses.
import { best, localDensity } from './localmap.js'; import { synthTile, fillHouses } from './synth-tile.js'; import { tileBounds } from '../core/tiles.js';
const inflate = async (u8) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
/** Bytes of z/x/y, or null for open sea and empty land. */
export async function localVector(z, x, y, base, opt = {}) {
  if (z < 7) return null; const t = await best('vector', z, x, y, base, 7); if (t?.z === z) { const b = await inflate(t.bytes); return z === 14 ? fillHouses(b, z, x, y, await localDensity(tileBounds(x, y, z), base).catch(() => () => 0)) : b; }
  const from = t && { ...t, bytes: await inflate(t.bytes) }; if (z < 12) return synthTile(from, z, x, y, null, { streets: false });
  const B = tileBounds(x, y, z), density = await localDensity(B, base).catch(() => () => 0); return synthTile(from, z, x, y, density, { houses: z >= 14, ...opt });
}
/** Is this tile real street-level map data (true) or an estimate? */
export async function realTile(x, y, base) { const t = await best('vector', 14, x, y, base, 14); return !!t; }
