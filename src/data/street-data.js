// Real street furniture near the hero: traffic signals, street trees, lamps, hydrants and statues, each at its mapped position.
// Packed ahead of time for the middle of 87 cities (tools/bake-street.mjs) from Overture Maps, © OpenStreetMap contributors.
// Elsewhere the game works out likely spots itself (sim/signals.js, world/street-kit.js).
import GROUPS from './local/street-tiles.json' with { type: 'json' };
import { tileLL } from './tiledecode.js';
import { lon2tx, lat2ty } from '../core/tiles.js';
const Z = 13, have = new Set(GROUPS);
export const STREET_KINDS = ['signals', 'trees', 'lamps', 'hydrants', 'statues'];

/** One group file -> Map 'x-y' -> { signals: Uint16Array of (x, y) pairs, ... } */
export function readStreetGroup(u16) {
  const out = new Map(); for (let k = 0; k < u16[0]; k++) {
    const h = 1 + k * 5; let o = u16[h + 2] * 65536 + u16[h + 3]; const n = u16.subarray(o, o + 5), t = {}; o += 6;
    STREET_KINDS.forEach((name, i) => { t[name] = u16.subarray(o, o + n[i] * 2); o += n[i] * 2; }); out.set(`${u16[h]}-${u16[h + 1]}`, t);
  }
  return out;
}

export class StreetData {
  constructor(base = 'street/') { this.base = base; this.groups = new Map(); this.version = 0; this.tiles = new Map(); }
  reset(frame) { this.frame = frame; this.tiles.clear(); this.version++; }
  async _load(g) {
    this.groups.set(g, null);
    try {
      const inline = globalThis.__MERIDIAN_STREET__?.[g]; let bytes;
      if (inline) { const s = atob(inline); bytes = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i); }
      else { const r = await fetch(`${this.base}${g}.bin`); if (!r.ok) throw Error(r.status); bytes = new Uint8Array(await r.arrayBuffer()); }
      this.groups.set(g, readStreetGroup(new Uint16Array(bytes.buffer))); this.version++;
      if (this.groups.size > 6) this.groups.delete(this.groups.keys().next().value);
    } catch { this.retry = Date.now() + 60000; this.groups.delete(g); this.failed = g; }
  }
  /** Points of one tile in local metres: { signals: [[x, z], ...], ... } or null when this place is not in the pack (or still loading). */
  _tile(x, y) {
    const key = `${x}-${y}`, done = this.tiles.get(key); if (done) return done;
    const g = `${x >> 4}-${y >> 4}`; if (!have.has(g)) return null;
    const G = this.groups.get(g); if (G === undefined) { if (this.failed !== g || Date.now() > this.retry) this._load(g); return null; }
    const raw = G?.get(key); if (!raw) return null;
    const t = {}; for (const n of STREET_KINDS) { const a = raw[n], out = []; for (let i = 0; i < a.length; i += 2) { const q = this.frame.toLocal(...tileLL(x, y, Z, a[i] / 65536, a[i + 1] / 65536)); out.push([q.x, q.z]); } t[n] = out; }
    if (this.tiles.size > 24) this.tiles.delete(this.tiles.keys().next().value); this.tiles.set(key, t); return t;
  }
  /** Loaded tiles around (x, z): [{ signals, trees, ... }]. */
  around(x, z, r) {
    if (!this.frame) return []; const a = this.frame.toLL(x - r, z - r), b = this.frame.toLL(x + r, z + r), out = [];
    const [w, e, n, s] = [Math.min(a.lon, b.lon), Math.max(a.lon, b.lon), Math.max(a.lat, b.lat), Math.min(a.lat, b.lat)];
    for (let i = lon2tx(w, Z); i <= lon2tx(e, Z); i++) for (let j = lat2ty(n, Z); j <= lat2ty(s, Z); j++) { const t = this._tile(i, j); if (t) out.push(t); }
    return out;
  }
  near(kind, x, z, r) { const out = []; for (const t of this.around(x, z, r)) for (const p of t[kind]) if (Math.abs(p[0] - x) < r && Math.abs(p[1] - z) < r && Math.hypot(p[0] - x, p[1] - z) < r) out.push(p); return out; }
}
