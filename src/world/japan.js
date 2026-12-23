// Japan's real building shapes. The survey's blocks (Project PLATEAU, data/plateau-tile.js) near the hero are fetched from its own server, matched to the buildings
// the map already has, and drawn in their place, so they break, burn and fall like any other building. Buildings the map lacks are added.
import index from '../data/local/plateau.json' with { type: 'json' };
import { LOCAL } from '../data/localmap.js';
import { decodeTile } from '../data/tiledecode.js';
import { pair, blockOf } from '../sim/exact.js';
const HOST = 'https://assets.cms.plateau.reearth.io/assets/', RAD = Math.PI / 180;
export class Japan {
  constructor(g, client, { low = false, light = false } = {}) { Object.assign(this, { g, client }); this.R = light ? 170 : low ? 300 : 620; this.many = low ? 3 : 6; this.lists = new Map(); this.blocks = new Map(); this.busy = 0; this.ver = 0; this.t = 0; this.stats = { blocks: 0, matched: 0, added: 0, failed: 0 }; this.on = true; }
  reset() { this._unadd(); this.blocks.clear(); this.job = null; this.ver++; this.stats.matched = this.stats.added = 0; this.near = false; }
  /** The map around the hero changed (a tile arrived, or finer footprints did): match again. */
  changed() { this.ver++; this.when = performance.now(); }
  areasAt(lat, lon, m) { const a = m / 111320, b = a / Math.cos(lat * RAD), out = []; index.A.forEach((q, i) => { const B = q[3]; if (lon > B[0] - b && lon < B[2] + b && lat > B[1] - a && lat < B[3] + a) out.push(i); }); return out; }
  _list(i) { let l = this.lists.get(i); if (!l) { l = { at: 0 }; this.lists.set(i, l); } if (!l.v && !l.wait && performance.now() > l.at) { l.wait = true; (this.fetchList ?? ((n) => fetch(new URL(`plateau/${n}.bin`, this.client.base)).then((r) => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); })))(i).then((b) => { l.v = new DataView(b); }).catch(() => { l.at = performance.now() + 60000; }).finally(() => { l.wait = false; }); } return l.v; }
  update(dt) {
    if (!LOCAL && !this.client.base && !this.fetchList) return; // opened as a loose file: there is nowhere to ask
    if (!this.on || (this.t -= dt) > 0) { if (this.job) this._work(); return; } this.t = 0.6; const g = this.g, f = g.fs, ll = g.frame.toLL(f.x, f.z); if (ll.lat < 24 || ll.lat > 46 || ll.lon < 122 || ll.lon > 146 || f.y > 2500 || g.space?.active) return; if (LOCAL) { this._packed(ll); return; } const L = this.areasAt(ll.lat, ll.lon, this.R); this.near = L.length > 0; if (!L.length) return;
    const cos = Math.cos(ll.lat * RAD), want = []; for (const i of L) { const v = this._list(i); if (!v) continue; const B = index.A[i][3], W = B[2] - B[0], H = B[3] - B[1]; for (let o = 0; o < v.byteLength; o += 16) { const u = (k) => v.getUint16(o + 2 * k, true) / 65535, dx = Math.max(B[0] + u(0) * W - ll.lon, 0, ll.lon - B[0] - u(2) * W) * 111320 * cos, dz = Math.max(B[1] + u(1) * H - ll.lat, 0, ll.lat - B[1] - u(3) * H) * 111320, d = Math.hypot(dx, dz); if (d < this.R) want.push([d, i, v.getUint16(o + 8, true), v.getUint32(o + 12, true)]); } }
    want.sort((a, b) => a[0] - b[0]); for (const [, i, p, n] of want) { if (this.busy >= this.many) break; const key = i + ':' + p + ':' + n, b = this.blocks.get(key); if (b && (b.v || b.wait || performance.now() < b.at)) continue; this._get(key, i, p, n); }
    if (this.blocks.size > (this.R > 500 ? 260 : 110)) for (const [k, b] of this.blocks) if (b.v?.[0] && Math.hypot((b.v[0].lat - ll.lat) * 111320, (b.v[0].lon - ll.lon) * 111320 * cos) > this.R * 2.2) { this.blocks.delete(k); if (this.blocks.size < (this.R > 500 ? 200 : 80)) break; } // the shapes stay with their buildings; only the spare copy goes
    this._go();
  }
  _go() {
    const g = this.g; if (!this.job && this.done !== this.ver && !g.stream.pending() && performance.now() - (this.when ?? 0) > (this.busy ? 3500 : 700)) this._start(); if (this.job) this._work();
  }
  /** The copy without a network carries the middles of a few cities (wm/japan.bin). */
  _packed(ll) {
    if (!this.packs) { if (this.asked > performance.now()) return; this.asked = performance.now() + 60000; this.client.area('plateau', 0, 0, 0, null, '').then((c) => { this.packs = c; }).catch(() => {}); return; }
    for (const [name, lat, lon, r] of this.packs) { if (this.blocks.has(name) || Math.hypot((lat - ll.lat) * 111320, (lon - ll.lon) * 91000) > r + 900) continue; const b = { wait: true, at: 0 }; this.blocks.set(name, b); this.client.area('plateau', 0, 0, 0, null, name).then((v) => { b.v = v; this.stats.blocks++; this.changed(); }).catch(() => { this.blocks.delete(name); }); } this.near = this.blocks.size > 0; if (this.near) this._go();
  }
  _get(key, i, p, n) {
    const b = { wait: true, at: 0 }, A = index.A[i], [dir, ext] = A[2][p].split('|'); this.blocks.set(key, b); this.busy++; this.client.area('plateau', 0, 0, 0, null, `${HOST}${A[1]}/${dir}${n}${ext}`).then((r) => { b.v = r; this.stats.blocks++; if (this.blocks.get(key) === b) this.changed(); }).catch(() => { b.at = performance.now() + 45000; this.stats.failed++; }).finally(() => { b.wait = false; this.busy = Math.max(0, this.busy - 1); });
  }
  _start() { this.done = this.ver; this.job = this._match(); }
  _work() { const t = performance.now(); while (performance.now() - t < 4) if (this.job.next().done) { this.job = null; break; } }
  flush() { this._start(); while (!this.job.next().done); this.job = null; }
  *_match() {
    const g = this.g, I = g.buildings, C = g.city, parts = []; this._unadd(); for (const [key, b] of this.blocks) if (b.v) b.v.forEach((q, k) => { let p = b.p?.[k]; if (!p || p.F !== g.frame) { const o = g.frame.toLocal(q.lat, q.lon); p = { x: o.x, z: o.z, h: q.h, tri: q.tri, g: q.g, use: q.use, floors: q.floors, key: 'jp' + key + '.' + k, F: g.frame }; (b.p ??= [])[k] = p; } parts.push(p); }); yield;
    const on = new Map(), extra = [], gone = new Set(), at = (x, z) => I.footprintsAt(x, z), area = (i) => I.areaOf(i), up = (i) => I.minh[i] > 2.5, cells = new Map(); // neighbours go together, so a footprint two blocks share is judged once
    for (const p of parts) { const k = Math.floor(p.x / 160) + ',' + Math.floor(p.z / 160), l = cells.get(k); if (l) l.push(p); else cells.set(k, [p]); } for (const l of cells.values()) { const r = pair(l, at, area, up); for (const [i, q] of r.on) { const o = on.get(i); if (o) o.push(...q); else on.set(i, q); } for (const i of r.gone) gone.add(i); extra.push(...r.extra); yield; }
    const dirty = new Set(), rec = (i) => C._recOf(i); for (const [i, q] of on) { gone.delete(i); if (!I.valid[i] || I.exact.get(i)?.parts.length === q.length) continue; I.setExact(i, q); const r = rec(i); if (r) dirty.add(r.key); }
    for (const i of gone) { if (!I.valid[i] || !I.alive[i]) continue; const r = rec(i); if (!r) continue; (r.quiet ??= new Set()).add(i); C.hide(i); } yield;
    if (extra.length) { const o = { lat: g.frame.lat0, lon: g.frame.lon0 }, tile = decodeTile(new Uint8Array(0), 14552, 6451, 14, o); Object.assign(tile.arrays, blockOf(extra)); tile.keys = extra.map((p) => p.key); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of extra) { x0 = Math.min(x0, p.x - 60); x1 = Math.max(x1, p.x + 60); z0 = Math.min(z0, p.z - 60); z1 = Math.max(z1, p.z + 60); }
      const blk = I.addBlock(tile.arrays, g.stream.groundAt), b = { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2 }; extra.forEach((p, k) => { I.setExact(blk.start + k, [p]); if (g.destroyed?.has(p.key)) I.kill(blk.start + k); }); C.addTile('jp', tile, blk, b); this.add = { blk, keys: tile.keys }; }
    for (const k of dirty) C.markDirty(k); this.stats.matched = on.size; this.stats.added = extra.length; this.stats.hidden = gone.size;
  }
  _unadd() { const a = this.add; if (!a) return; this.add = null; const g = this.g; g.damage?.forget(a.blk.start, a.blk.n); g.city.removeTile('jp'); g.buildings.removeBlock(a.blk); }
  keyOf(i) { const a = this.add; return a && i >= a.blk.start && i < a.blk.start + a.blk.n ? a.keys[i - a.blk.start] : null; }
}
