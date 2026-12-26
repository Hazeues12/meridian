// How tall a block really is: the mean building height satellites measured for it (World Settlement Footprint 3D, DLR, CC BY 4.0), for the many
// buildings nobody has tagged. One small file covers 1/128 of the world's width; a cell is about 300 m at the equator, 200 m in Europe.
import { LOCAL } from './localmap.js';
export const HZ = 7, HN = 1024; // cells across a file
const files = new Map(); let index = null;
/** Which cell of which file holds this point. */
export function cellOf(lat, lon) { const n = 2 ** HZ, x = (lon + 180) / 360 * n, y = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n, fx = Math.floor(x), fy = Math.floor(y); return { key: `${fx}-${fy}`, i: Math.floor((y - fy) * HN) * HN + Math.floor((x - fx) * HN) }; }
/** A cell byte is half metres. */
export const reader = (cells) => (lon, lat) => cells[cellOf(lat, lon).i] / 2;
export async function heightsFor(x, y, base) {
  if (LOCAL) return null; const k = 2 ** (14 - HZ), key = `${Math.floor(x / k)}-${Math.floor(y / k)}`;
  try {
    index ??= fetch(new URL('heights/index.json', base)).then((r) => { if (!r.ok) throw Error('heights ' + r.status); return r.json(); }).then((l) => new Set(l)); if (!(await index).has(key)) return null;
    if (!files.has(key)) { if (files.size > 5) files.delete(files.keys().next().value); files.set(key, fetch(new URL(`heights/${key}.bin`, base), { signal: AbortSignal.timeout(9000) }).then(async (r) => { if (!r.ok) throw Error('heights ' + r.status); return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); })); }
    return reader(await files.get(key));
  } catch { index = null; files.delete(key); return null; }
}
