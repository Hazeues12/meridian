// Finds which blocks of a published 3D city lie near a place, by walking its own directory: 3D Tiles (tileset.json, nested ones too) or an Esri scene layer (node pages or
// node documents). Runs in the tile worker and keeps what it has read.
import { grid } from './map-grids.js';
import { ecefToGeo } from './plateau-tile.js';
const DEG = 180 / Math.PI, RAD = Math.PI / 180;
const MUL = (a, b) => { const r = new Array(16); for (let c = 0; c < 4; c++) for (let w = 0; w < 4; w++) r[4 * c + w] = a[w] * b[4 * c] + a[4 + w] * b[4 * c + 1] + a[8 + w] * b[4 * c + 2] + a[12 + w] * b[4 * c + 3]; return r; }, on = (m, p) => (m ? [0, 1, 2].map((c) => m[c] * p[0] + m[4 + c] * p[1] + m[8 + c] * p[2] + m[12 + c]) : p);
/** Bounding volume -> [lat, lon, metres round it]. */
export function reach(v, m) {
  if (v.region) { const [w, s, e, n] = v.region, la = (s + n) / 2, lo = (w + e) / 2; return [la * DEG, lo * DEG, Math.hypot((n - s) * 6371000, (e - w) * 6371000 * Math.cos(la)) / 2]; }
  const b = v.box ?? null, c = on(m, b ? b.slice(0, 3) : v.sphere.slice(0, 3)), k = m ? Math.hypot(m[0], m[1], m[2]) : 1, r = b ? Math.hypot(...[0, 1, 2].map((i) => Math.abs(b[3 + i]) + Math.abs(b[6 + i]) + Math.abs(b[9 + i]))) : v.sphere[3], g = ecefToGeo(...c); return [g[0] * DEG, g[1] * DEG, r * k];
}
export const metres = (a, b, c, d) => Math.hypot((a - c) * 111320, (b - d) * 111320 * Math.cos(c * RAD));
export class SurveyTree {
  constructor(get = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw Error('directory ' + r.status); return r.json(); }) { this.get = get; this.docs = new Map(); }
  _doc(u, make) { let p = this.docs.get(u); if (p) { this.docs.delete(u); this.docs.set(u, p); return p; } p = this.get(u).then(make); p.catch(() => this.docs.delete(u)); this.docs.set(u, p); while (this.docs.size > 400) this.docs.delete(this.docs.keys().next().value); return p; }
  /** Blocks within R metres, nearest first: [{ key, u, d, m?, at?, g? }]. */
  async near(src, lat, lon, R, most = 900) { const out = src.type === 'i3s' ? await this._scene(src, lat, lon, R) : await this._tiles(src.url, null, 'REPLACE', lat, lon, R, 0); return out.sort((a, b) => a.d - b.d).slice(0, most); }
  async _tiles(url, m, refine, lat, lon, R, depth) {
    if (depth > 8) return []; const N = await this._doc(url, (j) => { const slim = (n) => { const c = n.content ?? n.contents?.[0], u = c && (c.uri ?? c.url); return { v: n.boundingVolume, m: n.transform, f: n.refine, u, c: (n.children ?? []).map(slim) }; }; return slim(j.root); }), out = [], more = [];
    const walk = (n, m, f) => { m = n.m ? (m ? MUL(m, n.m) : n.m) : m; n.r ??= n.v ? reach(n.v, n.v.region ? null : m) : [lat, lon, 0]; const d = metres(n.r[0], n.r[1], lat, lon) - n.r[2]; if (d > R) return; f = (n.f ?? f)?.toUpperCase?.() ?? f; if (n.u && (f === 'ADD' || !n.c.length)) { const u = new URL(n.u, url).href; if (/\.json(\?|$)/.test(n.u)) more.push(this._tiles(u, m, f, lat, lon, R, depth + 1)); else out.push({ key: u, u, d, m }); } for (const c of n.c) walk(c, m, f); };
    walk(N, m, refine); for (const l of await Promise.allSettled(more)) if (l.status === 'fulfilled') out.push(...l.value); return out;
  }
  async _scene(src, lat, lon, R) {
    const base = src.url, L = await this._doc(base + '?f=json', (j) => ({ g: j.spatialReference?.latestWkid ?? j.spatialReference?.wkid ?? 4326, pages: j.nodePages?.nodesPerPage ?? 0 })), G = grid(L.g); if (!G) throw Error('unknown map grid ' + L.g); const p0 = G.to(lat, lon), k = L.g === 3857 ? Math.cos(lat * RAD) : 1, away = (c) => (G.deg ? metres(c[1], c[0], lat, lon) : Math.hypot(c[0] - p0[0], c[1] - p0[1]) * k), out = [];
    if (L.pages) { const node = async (i) => (await this._doc(`${base}/nodepages/${Math.floor(i / L.pages)}?f=json`, (j) => j.nodes))[i % L.pages], walk = async (i) => { const n = await node(i), o = n.obb, d = o ? away(o.center) - Math.hypot(o.halfSize[0], o.halfSize[1], o.halfSize[2]) : 0; if (d > R) return; if (n.children?.length) { for (let c = 0; c < n.children.length; c += 12) await Promise.all(n.children.slice(c, c + 12).map(walk)); return; } const g = n.mesh?.geometry?.resource; if (g != null) out.push({ key: `${base}/${g}`, u: `${base}/nodes/${g}/geometries/${src.geo ?? 0}`, d, at: o.center, g: L.g }); }; await walk(0); return out; }
    const walk = async (id) => { const n = await this._doc(`${base}/nodes/${id}?f=json`, (j) => ({ mbs: j.mbs, c: (j.children ?? []).map((q) => [q.id, q.mbs]), g: (j.geometryData ?? []).length > 0 })); if (!n.c.length) { if (n.g) out.push({ key: `${base}/${id}`, u: `${base}/nodes/${id}/geometries/0`, d: away(n.mbs) - n.mbs[3], at: n.mbs, g: L.g }); return; } const l = n.c.filter(([, m]) => !m || away(m) - m[3] < R); for (let c = 0; c < l.length; c += 12) await Promise.all(l.slice(c, c + 12).map(([i]) => walk(i))); }; await walk('root'); return out;
  }
}
