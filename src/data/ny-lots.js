// New York as the city records it (NYC Open Data): each lot's kind, age, floors, shops and front material, and every living street tree by species and trunk.
// Packed by tools/bake-ny.py, one small file per z14 tile, read as you come near.
import LIST from './local/ny-tiles.json' with { type: 'json' };
import { lon2tx, lat2ty } from '../core/tiles.js';
const Z = 14, HAVE = new Set(LIST), N = 2 ** Z, lonOf = (x) => x / N * 360 - 180, latOf = (y) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / N))) * 180 / Math.PI;
export const inNewYork = (lat, lon) => lat > 40.49 && lat < 40.92 && lon > -74.27 && lon < -73.69;
/** One file: { lots: [lat, lon, kind, shop, material, age, floors], trees: [lat, lon, species, trunk in cm] }, flat arrays. */
export function readNY(buf, tx, ty) {
  const v = new DataView(buf), nl = v.getUint16(0, true), nt = v.getUint16(2, true), lots = new Float64Array(nl * 2), info = new Uint8Array(nl * 5), trees = new Float64Array(nt * 2), kind = new Uint8Array(nt * 2); let o = 4; const at = () => [latOf(ty + v.getUint16(o + 2, true) / 65535), lonOf(tx + v.getUint16(o, true) / 65535)];
  for (let i = 0; i < nl; i++, o += 6) { lots.set(at(), i * 2); const a = v.getUint8(o + 4), b = v.getUint8(o + 5); info.set([a & 7, a >> 3 & 1, a >> 4, b & 7, b >> 3], i * 5); }
  for (let i = 0; i < nt; i++, o += 5) { trees.set(at(), i * 2); const a = v.getUint8(o + 4); kind.set([a & 15, (a >> 4) * 5 + 3], i * 2); } return { lots, info, trees, kind };
}
export class NYLots {
  constructor(g, base = 'street/ny/') { this.g = g; this.base = base; this.files = new Map(); this.t = 0; this.version = 0; }
  reset() { this.version++; }
  _file(x, y) {
    const k = `${x}-${y}`, f = this.files.get(k); if (f !== undefined) return f; if (!HAVE.has(k)) return null; this.files.set(k, null); if (this.files.size > 40) this.files.delete(this.files.keys().next().value);
    (async () => { const inline = globalThis.__MERIDIAN_NY__?.[k]; let buf; if (inline) buf = Uint8Array.from(atob(inline), (c) => c.charCodeAt(0)).buffer; else { const r = await fetch(`${this.base}${k}.bin`); if (!r.ok) throw Error(r.status); buf = await r.arrayBuffer(); } this.files.set(k, readNY(buf, x, y)); this.version++; })().catch(() => setTimeout(() => this.files.get(k) === null && this.files.delete(k), 30000)); return null;
  }
  /** Files over a box of the map; null while any of them is still on its way. */
  _over(b) { const F = this.g.frame, p = F.toLL(b.x0, b.z0), q = F.toLL(b.x1, b.z1), out = []; let wait = false; for (let x = lon2tx(Math.min(p.lon, q.lon), Z); x <= lon2tx(Math.max(p.lon, q.lon), Z); x++) for (let y = lat2ty(Math.max(p.lat, q.lat), Z); y <= lat2ty(Math.min(p.lat, q.lat), Z); y++) { const f = this._file(x, y); if (f) out.push(f); else if (HAVE.has(`${x}-${y}`)) wait = true; } return wait ? null : out; }
  /** Matching a block's lots to its houses takes tens of milliseconds in one go: a little each frame instead. */
  _run(ms) {
    const j = this.job; if (!j) return; if (j.rec.blk !== j.blk || j.frame !== this.g.frame) { this.job = null; return; }
    const end = performance.now() + ms; let r; do r = j.gen.next(); while (!r.done && performance.now() < end); if (r.done) { this.job = null; if (r.value) this.g.city.markWalls(j.rec.key); }
  }
  update(dt, x, z) {
    if (this.job) { this._run(1.5); return; }
    if ((this.t -= dt) > 0) return; this.t = 0.4; const g = this.g, ll = g.frame.toLL(x, z); if (!inNewYork(ll.lat, ll.lon)) return;
    let best = null, bd = 1500; for (const r of g.city.recs.values()) { if (!r.b || r.ny === r.blk || !r.blk) continue; const d = Math.hypot(Math.max(0, r.b.x0 - x, x - r.b.x1), Math.max(0, r.b.z0 - z, z - r.b.z1)); if (d < bd) { bd = d; best = r; } }
    if (!best) return; const files = this._over(best.b); if (!files) return; best.ny = best.blk; this.job = { rec: best, blk: best.blk, frame: g.frame, gen: this._assign(best, files) }; this._run(1.5);
  }
  *_assign(rec, files) {
    let tick = 0;
    const I = this.g.buildings, F = this.g.frame, b = rec.b, lo = rec.blk.start, hi = lo + rec.blk.n, late = []; let n = 0;
    const give = (i, d) => { I.fronts.set(i, d); n++; };
    for (const f of files) for (let k = 0; k < f.lots.length; k += 2) {
      if (++tick % 32 === 0) yield; const q = F.toLocal(f.lots[k], f.lots[k + 1]); if (q.x < b.x0 - 15 || q.x > b.x1 + 15 || q.z < b.z0 - 15 || q.z > b.z1 + 15) continue; const w = f.info.subarray(k / 2 * 5, k / 2 * 5 + 5), d = { kind: w[0], shop: w[1], mat: w[2], age: w[3], floors: w[4] }; let hit = -1, near = -1, nd = 9;
      I.queryRadius(q.x, q.z, 12, (i) => { if (i < lo || i >= hi || !I.valid[i]) return; if (I._pip(i, q.x, q.z)) { if (hit < 0 || I.top[i] - I.base[i] > I.top[hit] - I.base[hit]) hit = i; } else if (hit < 0) { const c = 4 * i, e = Math.hypot(Math.max(0, I.bb[c] - q.x, q.x - I.bb[c + 2]), Math.max(0, I.bb[c + 1] - q.z, q.z - I.bb[c + 3])); if (e < nd) { nd = e; near = i; } } });
      if (hit >= 0) give(hit, d); else if (near >= 0) late.push([near, d]);
    }
    for (const [i, d] of late) if (!I.fronts.has(i)) give(i, d);
    for (let i = lo; i < hi; i++) if (I.valid[i] && !I.fronts.has(i)) { if (++tick % 12 === 0) yield; const c = 4 * i, x = (I.bb[c] + I.bb[c + 2]) / 2, z = (I.bb[c + 1] + I.bb[c + 3]) / 2; let d = null, e = 45; I.queryRadius(x, z, 45, (j) => { const p = I.fronts.get(j); if (!p || p.guess) return; const a = 4 * j, r = Math.hypot((I.bb[a] + I.bb[a + 2]) / 2 - x, (I.bb[a + 1] + I.bb[a + 3]) / 2 - z); if (r < e) { e = r; d = p; } }); if (d) give(i, { ...d, mat: 0, floors: 0, guess: true }); } // a yard building or one without a lot point: like its neighbour
    return n;
  }
  /** Street trees within r metres: [x, z, species, trunk cm]. */
  treesNear(x, z, r) {
    const F = this.g.frame, ll = F.toLL(x, z); if (!inNewYork(ll.lat, ll.lon)) return null; const files = this._over({ x0: x - r, x1: x + r, z0: z - r, z1: z + r }); if (!files) return null; const out = [], dla = r / 111320, dlo = dla / Math.cos(ll.lat * Math.PI / 180);
    for (const f of files) for (let k = 0; k < f.trees.length; k += 2) { if (Math.abs(f.trees[k] - ll.lat) > dla || Math.abs(f.trees[k + 1] - ll.lon) > dlo) continue; const q = F.toLocal(f.trees[k], f.trees[k + 1]); if (Math.hypot(q.x - x, q.z - z) < r) out.push([q.x, q.z, f.kind[k], f.kind[k + 1]]); } return out;
  }
}
