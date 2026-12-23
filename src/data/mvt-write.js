// Writes Mapbox vector tiles. Used by the bake that packs the map for the Claude copy, and by the synthesiser that zooms coarse tiles in.
import { PbfWriter } from 'pbf';
const zz = (n) => (n << 1) ^ (n >> 31);
function commands(type, rings) {
  const o = []; let x = 0, y = 0;
  const pts = type === 1 ? [rings.flat()] : rings;
  for (const r of pts) {
    let n = r.length; if (type === 3 && n > 1 && r[0].x === r[n - 1].x && r[0].y === r[n - 1].y) n--;
    if (type === 1) { o.push((n << 3) | 1); for (const p of r) { o.push(zz(p.x - x), zz(p.y - y)); x = p.x; y = p.y; } continue; }
    if (n < (type === 3 ? 3 : 2)) continue;
    o.push(9, zz(r[0].x - x), zz(r[0].y - y)); x = r[0].x; y = r[0].y; o.push(((n - 1) << 3) | 2);
    for (let i = 1; i < n; i++) { o.push(zz(r[i].x - x), zz(r[i].y - y)); x = r[i].x; y = r[i].y; }
    if (type === 3) o.push(15);
  }
  return o;
}
/** layers: { name: [{ id?, type: 1|2|3, props, geom: [[{x,y}, ...], ...] }] } with integer coordinates. Empty layers are left out. Null when nothing is left. */
export function writeTile(layers, extent = 4096) {
  const w = new PbfWriter(); let any = false;
  for (const name in layers) {
    const F = layers[name].map((f) => ({ ...f, c: commands(f.type, f.geom) })).filter((f) => f.c.length); if (!F.length) continue; any = true;
    const keys = new Map(), vals = new Map(), at = (m, k) => { let i = m.get(k); if (i === undefined) m.set(k, (i = m.size)); return i; };
    const tags = F.map((f) => Object.entries(f.props).flatMap(([k, v]) => (v === undefined || v === null ? [] : [at(keys, k), at(vals, v)])));
    w.writeMessage(3, (_, p) => {
      p.writeVarintField(15, 2); p.writeStringField(1, name);
      F.forEach((f, i) => p.writeMessage(2, (__, q) => { if (f.id) q.writeVarintField(1, f.id); if (tags[i].length) q.writePackedVarint(2, tags[i]); q.writeVarintField(3, f.type); q.writePackedVarint(4, f.c); }, null));
      for (const k of keys.keys()) p.writeStringField(3, k);
      for (const v of vals.keys()) p.writeMessage(4, (__, q) => { if (typeof v === 'string') q.writeStringField(1, v); else if (typeof v === 'boolean') q.writeBooleanField(7, v); else if (Number.isInteger(v)) { if (v < 0) q.writeSVarintField(6, v); else q.writeVarintField(5, v); } else q.writeDoubleField(3, v); }, null);
      p.writeVarintField(5, extent);
    }, null);
  }
  return any ? w.finish() : null;
}
