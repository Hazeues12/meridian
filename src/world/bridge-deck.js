// How high every bridge deck runs. A small bridge over a creek stays level with its road; an overpass climbs just enough to clear what is under
// it; a great bridge stands at its real clearance. Works one map tile at a time, and both tiles agree where a bridge crosses their edge.
import DATA from '../data/local/bridges.json' with { type: 'json' };
import { chainBridges, bridgeProfile } from './citygeo.js';
import { fall } from '../data/bridge-prep.js';
import { seamAt,oppositeSeams } from '../data/road-detail.js';

/** Real bridges (Wikidata, CC0): position, kind, length, main span, height above water, clearance, name. */
export class KnownBridges {
  constructor(rows = DATA.rows) { this.rows = rows.map(([lat, lon, kind, len, span, h, cl, name], id) => fill({ id, lat, lon, kind, len, span, h, cl, name })); this.grid = new Map(); for (const r of this.rows) { const k = Math.floor(r.lat) + ',' + Math.floor(r.lon); (this.grid.get(k) ?? this.grid.set(k, []).get(k)).push(r); } }
  near(lat, lon, m) { const o = [], kx = 111320 * Math.cos(lat * Math.PI / 180), a = m / 111320, b = m / Math.max(1, kx); for (let i = Math.floor(lat - a); i <= Math.floor(lat + a); i++) for (let j = Math.floor(lon - b); j <= Math.floor(lon + b); j++) for (const r of this.grid.get(i + ',' + j) ?? []) { const d = Math.hypot((r.lat - lat) * 111320, (r.lon - lon) * kx); if (d <= m) o.push([d, r]); } return o.sort((x, y) => x[0] - y[0]).map((x) => x[1]); }
}
/** Fill in what a record leaves out with ordinary engineering proportions. */
export function fill(r) {
  const big = r.kind === 'suspension' || r.kind === 'cable', tall = big || r.kind === 'through' || r.kind === 'cantilever' || r.kind === 'arch';
  if (r.kind === 'arch' && !r.span && (/viaduct|aqueduct|old|roman/i.test(r.name) || r.len < 260)) r.span = r.len > 26 ? 15 : r.len || 12; // no span on record: an ordinary masonry arch
  if (r.len && r.span > r.len) r.len = r.span; if (!r.span) r.span = big ? Math.min(420, (r.len || 200) * 0.5) : tall ? Math.min(200, (r.len || 90) * 0.55) : Math.min(90, r.len || 40); if (!r.len) r.len = r.span * (big ? 1.9 : 1.3);
  r.real = r.cl > 0; if (r.cl > 300 || (r.cl > 90 && !big && r.kind !== 'arch')) r.cl = 0; if (!r.cl && !(r.kind === 'arch' && r.span < 46)) r.cl = big ? Math.max(4, Math.min(55, 6 + r.span * 0.075)) : tall ? Math.min(40, 4 + r.span * 0.07) : ['lift', 'bascule', 'swing'].includes(r.kind) ? Math.min(9, 2.5 + r.span * 0.05) : 0; return r;
}
/** Height a known bridge asks for at a distance from its middle: level across the main span, then down at 3.5%. */
export const knownLift = (r, d) => (r.cl + 3) - 0.035 * Math.max(0, d - r.span * 0.52);

/** The land level a bridge would run at where a tile edge cuts it: found from the ground alone, so both tiles get the same answer. */
export function rimLevel(ground, x, z, dx, dz) {
  const h0 = Math.max(0, ground(x, z)), side = (s) => { let top = -1e9, at = 0, wet = true, flat = 0, last = h0; for (let d = 30; d <= 2400; d += d < 600 ? 30 : 90) { const g = ground(x + dx * s * d, z + dz * s * d); if (g > 0.8) { if (wet && top < -1e8) { top = g; at = d; } wet = false; } if (!wet) { if (g > top) { top = g; at = d; } if (g < top - 3 && top > h0 + 3) break; flat = Math.abs(g - last) < 0.6 ? flat + 1 : 0; if (flat >= 4) break; } last = g; } return top < -1e8 ? [h0, 2400] : [top, at]; };
  const [a, da] = side(1), [b, db] = side(-1); const line = a + (b - a) * da / Math.max(1, da + db), W = da + db; return Math.max(h0, Math.min(line, Math.max(h0 + 2, line))) + (h0 < 0.5 || ground(x, z) < line - 2 ? Math.min(9, W * 0.012) : 0);
}

/** Deck height at every vertex of a chain. cross: [s, height the deck needs there]. open: [start, end] cut by a tile edge. */
export function deckProfile(chain, ground, { cross = [], open = [false, false], known = [], up = [0, 0], fix = [] } = {}) {
  const n = chain.ids.length, y = new Float32Array(n), L = Math.max(chain.len, 1), X = chain.xz, S = chain.s, g = (k) => Math.max(0, ground(X[2 * k], X[2 * k + 1])) + 0.22;
  const lift = (k) => { let m = -1e9; for (const r of known) m = Math.max(m, knownLift(r, Math.hypot(X[2 * k] - r.x, X[2 * k + 1] - r.z)) + (r.base ?? 0)); return m; };
  const end = (k, o) => { if (fix[k ? 1 : 0] != null) return Math.max(g(k), fix[k ? 1 : 0]); if (!open[k ? 1 : 0]) return g(k) + (up[k ? 1 : 0] || 0); const j = k ? k - 1 : 1, dx = X[2 * j] - X[2 * k], dz = X[2 * j + 1] - X[2 * k + 1], l = Math.hypot(dx, dz) || 1, f = dx > 0 || (dx === 0 && dz > 0) ? 1 : -1; return Math.max(g(k), rimLevel(ground, X[2 * k], X[2 * k + 1], f * dx / l, f * dz / l) + 0.22, lift(k)); };
  const rail = chain.cls === 8, GRADE = rail ? 0.03 : 0.062, over = chain.cls === 9 ? 0 : L > 160 ? Math.min(7, (L - 160) * 0.03) : 0; // a long viaduct stays up in the air
  const y0 = end(0), y1 = end(n - 1); if (n < 3) { y[0] = y0; y[n - 1] = y1; return y; }
  const want = new Float32Array(n); let steep = GRADE;
  for (let k = 0; k < n; k++) want[k] = Math.max(y0 + (y1 - y0) * S[k] / L, g(k) + over, known.length ? lift(k) : -1e9);
  for (const [s, h] of cross) { let j = 0; while (j < n - 1 && S[j] < s) j++; for (const k of [j - 1, j]) if (k > 0 && k < n - 1) want[k] = Math.max(want[k], h); const a = (h - y0) / Math.max(4, s), b = (h - y1) / Math.max(4, L - s), top = chain.cls === 9 ? 0.6 : 0.13; steep = Math.max(steep, Math.min(top, a), Math.min(top, b)); } // a footbridge has stairs
  // cap by how fast a road can climb from its ends, then let each high point fall away at the same grade
  for (let k = 0; k < n; k++) want[k] = Math.max(g(k), Math.min(want[k], y0 + steep * S[k], y1 + steep * (L - S[k])));
  for (let k = 1; k < n; k++) want[k] = Math.max(want[k], want[k - 1] - steep * (S[k] - S[k - 1])); for (let k = n - 2; k >= 0; k--) want[k] = Math.max(want[k], want[k + 1] - steep * (S[k + 1] - S[k]));
  want[0] = y0; want[n - 1] = y1; // round the corners
  const R = Math.min(60, L * 0.16); for (let k = 0; k < n; k++) { let a = 0, w = 0; const r = Math.min(R, S[k], L - S[k]); for (let j = k; j >= 0 && S[k] - S[j] <= r + 0.01; j--) { const f = 1 - (S[k] - S[j]) / (r + 1); a += want[j] * f; w += f; } for (let j = k + 1; j < n && S[j] - S[k] <= r + 0.01; j++) { const f = 1 - (S[j] - S[k]) / (r + 1); a += want[j] * f; w += f; } y[k] = Math.max(g(k), a / w); }
  return y;
}

/** Chains of one tile with everything known about them. ctx: { b: tile box, known: real bridges in local metres }. */
export function tileBridges(arrays, ground, ctx = {}) {
  const chains = chainBridges(arrays), P = arrays.r_class, vs = arrays.r_vstart, rv = arrays.r_v, q = (x,z) => arrays.r_layer?Math.round(x*10)+','+Math.round(z*10):Math.round(x*2)+','+Math.round(z*2), plain = new Map(), b = ctx.b;
  const grade=p=>arrays.r_layer?.[p]??0,mode=p=>P[p]===8?'rail':P[p]===9?'foot':'road';
  const point=(x,z,p)=>q(x,z)+':'+mode(p), joinKey=(x,z,p)=>point(x,z,p)+':'+grade(p);
  const groundJoin=(x,z,p)=> (plain.get(point(x,z,p))??[]).some(other=>!arrays.r_layer||Math.abs(grade(p)-grade(other))<=1);
  for (let p = 0; p < P.length; p++) if (arrays.r_flag[p] !== 1 || arrays.r_bank?.[p]) for (const v of [vs[p], vs[p + 1] - 1]) {const k=point(rv[2*v],rv[2*v+1],p);(plain.get(k)??plain.set(k,[]).get(k)).push(p);}
  const polyAt = new Int32Array(rv.length / 2); for (let p = 0; p < P.length; p++) polyAt.fill(p, vs[p], vs[p + 1]);
  const xs = new Map(), xa = arrays.x_at ?? []; for (let i = 0; i < xa.length; i += 4) (xs.get(xa[i + 3]) ?? xs.set(xa[i + 3], []).get(xa[i + 3])).push([xa[i], xa[i + 1], xa[i + 2]]);
  const joins = new Map(); for (let p = 0; p < P.length; p++) if (arrays.r_flag[p] === 1 && !arrays.r_bank?.[p]) for (let v = vs[p]; v < vs[p + 1]; v++) { const k = joinKey(rv[2 * v], rv[2 * v + 1],p); joins.set(k, (joins.get(k) ?? 0) + 1); }
  for (const c of chains) {
    const n = c.ids.length; c.polys = [...new Set(Array.from(c.ids, (v) => polyAt[v]))]; const main = c.polys; c.cls = P[main[0]]; c.poly = main[0];c.grade=grade(c.poly);c.mode=mode(c.poly);
    c.open = [0, n - 1].map((k) => { if (!b) return false; const x = c.xz[2 * k], z = c.xz[2 * k + 1], e = Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z); return e < (arrays.r_lanes ? 1.5 : 90) && !groundJoin(x,z,c.poly); });
    c.mid = [0, n - 1].map((k, e) => { const x=c.xz[2*k],z=c.xz[2*k+1],key=joinKey(x,z,c.poly); return !c.open[e] && !groundJoin(x,z,c.poly) && joins.get(key) > 1 ? key : null; }); // joins other bridges up in the air
    c.known = (ctx.known ?? []).filter((r) => { let m = 1e9; for (let k = 0; k < n; k++) m = Math.min(m, Math.hypot(c.xz[2 * k] - r.x, c.xz[2 * k + 1] - r.z));
      for (const e of [0, 1]) if (c.open[e]) { const k = e ? n - 1 : 0, j = e ? n - 2 : 1, ux = c.xz[2 * k] - c.xz[2 * j], uz = c.xz[2 * k + 1] - c.xz[2 * j + 1], l = Math.hypot(ux, uz) || 1, px = r.x - c.xz[2 * k], pz = r.z - c.xz[2 * k + 1], t = (px * ux + pz * uz) / l; if (t > 0 && t < r.len / 2 + r.reach) m = Math.min(m, Math.abs(px * uz - pz * ux) / l); } // it carries on into the next tile
      return m < r.reach && (c.len > r.len * 0.3 || c.open[0] || c.open[1] || c.mid[0] || c.mid[1]) && fits(r, c, arrays); });
    c.cross = []; for (const p of main) for (const [x, z, h] of xs.get(p) ?? []) { let bk = 0, bd = 1e18; for (let k = 0; k + 1 < n; k++) { const ax = c.xz[2 * k], az = c.xz[2 * k + 1], dx = c.xz[2 * k + 2] - ax, dz = c.xz[2 * k + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2; if (d < bd) { bd = d; bk = c.s[k] + t * (c.s[k + 1] - c.s[k]); } } c.cross.push([bk, Math.max(0, ground(x, z)) + h + 0.9, h, x, z]); }
}
  // ramps: how high each bridge needs its ends, then outward along the roads that were set aside for it
  const bank = arrays.r_bank, up = new Float32Array(rv.length / 2), room = (x, z) => (b ? 0.11 * Math.max(0, Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z)) : 99);
  if (bank?.includes(1)) { const node = new Map(), adj = new Map(), own = new Map(); for (let p = 0; p < P.length; p++) if (bank[p]) for (let v = vs[p]; v < vs[p + 1]; v++) { const k = q(rv[2 * v], rv[2 * v + 1]); (own.get(k) ?? own.set(k, []).get(k)).push(v); if (v + 1 < vs[p + 1]) { const n = q(rv[2 * v + 2], rv[2 * v + 3]), d = Math.hypot(rv[2 * v + 2] - rv[2 * v], rv[2 * v + 3] - rv[2 * v + 1]) * fall(P[p]); (adj.get(k) ?? adj.set(k, []).get(k)).push([n, d]); (adj.get(n) ?? adj.set(n, []).get(n)).push([k, d]); } }
    const heap = []; for (const c of chains) { if (c.cls === 9) continue; const n = c.ids.length, G = fall(c.cls); for (const e of [0, 1]) { const k = e ? n - 1 : 0, x = c.xz[2 * k], z = c.xz[2 * k + 1], key = q(x, z); if (c.open[e] || !own.has(key)) continue; let h = 0; const g0 = Math.max(0, ground(x, z)) + 0.22; for (const [s, y, w] of c.cross) if (w > 2) h = Math.max(h, y - G * (e ? c.len - s : s) - g0); h = Math.min(h, 7.5, room(x, z)); if (h > 0.05) heap.push([h, key]); } }
    while (heap.length) { let m = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] > heap[m][0]) m = i; const [h, k] = heap[m]; heap[m] = heap.at(-1); heap.pop(); if ((node.get(k) ?? 0) >= h) continue; node.set(k, h); for (const [n, d] of adj.get(k) ?? []) if (h - d > 0.02 && (node.get(n) ?? 0) < h - d) heap.push([h - d, n]); }
    for (const [k, h] of node) for (const v of own.get(k) ?? []) up[v] = Math.min(h, room(rv[2 * v], rv[2 * v + 1]));
    for (const c of chains) { const n = c.ids.length; c.up = [0, n - 1].map((k) => { const h = node.get(q(c.xz[2 * k], c.xz[2 * k + 1])); return h ? Math.min(h, room(c.xz[2 * k], c.xz[2 * k + 1])) : 0; }); } }
  chains.raise = up; joinDecks(chains, ground); for (const c of chains) solve(c, ground);
  return chains;
}
/** Heights of the points where bridges meet in mid-air: between the ends that do touch the ground, lifted like a viaduct, and high enough for every
 *  piece that meets there. All pieces then share the one height. */
function joinDecks(chains, ground) {
  const N = new Map(), base = (c, e) => { const k = e ? c.ids.length - 1 : 0; return Math.max(0, ground(c.xz[2 * k], c.xz[2 * k + 1])) + 0.22 + (c.up?.[e] ?? 0); };
  for (const c of chains) for (const e of [0, 1]) if (c.mid[e]) { const n = N.get(c.mid[e]) ?? N.set(c.mid[e], { y: base(c, e), d: 1e9, low: -1e9, ch: [] }).get(c.mid[e]); n.ch.push([c, e]); const k = e ? c.ids.length - 1 : 0; for (const r of c.known) n.low = Math.max(n.low, knownLift(r, Math.hypot(c.xz[2 * k] - r.x, c.xz[2 * k + 1] - r.z)) + (r.base ?? 0)); for (const [s, h, w] of c.cross) if (w > 2) n.low = Math.max(n.low, h - 0.062 * (e ? c.len - s : s)); }
  if (!N.size) return; for (let it = 0; it < 24; it++) for (const n of N.values()) { let s = 0, w = 0; for (const [c, e] of n.ch) { const o = 1 - e, m = c.mid[o] && N.get(c.mid[o]), L = Math.max(4, c.len); if (m === n) continue; s += (m ? m.y : base(c, o)) / L; w += 1 / L; n.d = Math.min(n.d, (m ? m.d : 0) + L); } if (w) n.y = s / w; }
  for (const n of N.values()) { const y = Math.max(n.y + Math.min(7, n.d * 0.045), n.low); for (const [c, e] of n.ch) (c.fix ??= [null, null])[e] = y; }
}

/** Footways and tracks beside a great bridge ride on it; a stub shorter than a few cars does not count. */
const fits = (r, c) => c.len >= 12;

/** Real bridges around a tile, moved into its frame. ll: {north, south, west, east}. */
export function knownFor(all, frame, b, ground) {
  if (!all || !frame) return []; const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, m = frame.toLL(cx, cz), R = Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2;
  return all.near(m.lat, m.lon, R + 3200).map((r) => { const p = frame.toLocal(r.lat, r.lon), g = ground(p.x, p.z); return { ...r, x: p.x, z: p.z, reach: Math.max(45, Math.min(260, r.len * 0.22)), base: Math.max(0, g) }; }).filter((r) => Math.hypot(r.x - cx, r.z - cz) < R + r.len / 2 + r.reach);
}

function solve(c, ground) {
  const n = c.ids.length, route = ground.geo?.(c.xz[0], c.xz[1])?.route;
  c.y = route && route === ground.geo?.(c.xz[2 * n - 2], c.xz[2 * n - 1])?.route ? bridgeProfile(c, ground) : deckProfile(c, ground, c); return c;
}

/** Decks for a tile that just arrived (or whose ground changed): { chains, roadY }. Bridges that carry on into loaded neighbours are solved as one,
 *  and a neighbour whose deck had to move is returned in `moved`. */
export function layDecks(rec, recs, ground, known) {
  const a = rec.tile.arrays, rv = a.r_v, nV = rv.length / 2, roadY = new Float32Array(nV); for (let v = 0; v < nV; v++) roadY[v] = Math.max(0, ground(rv[2 * v], rv[2 * v + 1])) + 0.22;
  const chains = tileBridges(a, ground, { b: rec.b, known }), moved = new Set(); rec.bridges = chains; rec.roadY = roadY; if (a.r_bank) for (let v = 0; v < nV; v++) roadY[v] += chains.raise[v]; for (const c of chains) { c.rec = rec; c.ids.forEach((v, k) => { roadY[v] = c.y[k]; }); }
  const next = (c, e) => { // the piece on the other side of the tile edge: [chain, does it start here]
    if (!c.open[e]) return null; const n = c.ids.length, k = e ? n - 1 : 0, x = c.xz[2 * k], z = c.xz[2 * k + 1], slop = c.rec.tile.arrays.r_lanes ? 1.2 : 0.3;
    const modern=!!c.rec.tile.arrays.r_layer;
    const outward=(a,end)=>{const n=a.ids.length,k=end?n-1:0,j=end?n-2:1,dx=a.xz[2*k]-a.xz[2*j],dz=a.xz[2*k+1]-a.xz[2*j+1],l=Math.hypot(dx,dz)||1;return [dx/l,dz/l];};
    const u=outward(c,e),cSeam=seamAt(x,z,c.rec.b,1.5);let best=null,score=Infinity;
    for(const r of recs){
      if(r===c.rec||r.due||!r.bridges||x<r.b.x0-99||x>r.b.x1+99||z<r.b.z0-99||z>r.b.z1+99)continue;
      for(const d of r.bridges)for(const f of [0,1]){
        if(!d.open[f]&&c.rec.tile.arrays.r_lanes)continue;
        const j=f?d.ids.length-1:0,X=d.xz[2*j],Z=d.xz[2*j+1],gap=Math.hypot(X-x,Z-z);
        if(d.cls!==c.cls||gap>=slop)continue;
        let dot=-1;
        if(modern||r.tile.arrays.r_layer){
          if(c.grade!==d.grade||c.mode!==d.mode||!oppositeSeams(cSeam,seamAt(X,Z,r.b,1.5)))continue;
          const v=outward(d,f);dot=u[0]*v[0]+u[1]*v[1];
          if(dot>-(gap>.12?.75:.35))continue;
        }
        const weight=gap+(dot+1)*.6;if(weight<score){score=weight;best=[d,f===0];}
      }
    }
    return best; };

  const done = new Set();
  for (const c of chains) { if (done.has(c) || !(c.open[0] || c.open[1])) continue; const list = [[c, true]], used = new Set([c]); // [chain, forwards]
    for (let i = 0; i < 9; i++) { const [d, f] = list.at(-1), q = next(d, f ? 1 : 0); if (!q || used.has(q[0])) break; used.add(q[0]); list.push(q); }
    for (let i = 0; i < 9; i++) { const [d, f] = list[0], q = next(d, f ? 0 : 1); if (!q || used.has(q[0])) break; used.add(q[0]); list.unshift([q[0], !q[1]]); }
    for (const [d] of list) done.add(d); if (list.length < 2) continue;
    const J = { ids: [], s: [], xz: [], cross: [], known: [], cls: c.cls, len: 0 }, at = []; for (const [d, f] of list) { const n = d.ids.length, o = J.len; for (let i = 0; i < n; i++) { const k = f ? i : n - 1 - i; J.ids.push(0); at.push([d, k]); J.s.push(o + (f ? d.s[k] : d.len - d.s[k])); J.xz.push(d.xz[2 * k], d.xz[2 * k + 1]); } for (const [t, ...r] of d.cross) J.cross.push([o + (f ? t : d.len - t), ...r]); for (const r of d.known) if (!J.known.some((q) => q.id === r.id)) J.known.push(r); J.len += d.len; }
    const A = list[0], B = list.at(-1); J.open = [A[0].open[A[1] ? 0 : 1], B[0].open[B[1] ? 1 : 0]]; J.up = [A[0].up?.[A[1] ? 0 : 1] ?? 0, B[0].up?.[B[1] ? 1 : 0] ?? 0]; J.fix = [A[0].fix?.[A[1] ? 0 : 1] ?? null, B[0].fix?.[B[1] ? 1 : 0] ?? null]; solve(J, ground);
    at.forEach(([d, k], i) => { if (d.rec !== rec && Math.abs(d.y[k] - J.y[i]) > 0.3) moved.add(d.rec); }); at.forEach(([d, k], i) => { if (d.rec === rec || moved.has(d.rec)) { d.y[k] = J.y[i]; d.rec.roadY[d.ids[k]] = J.y[i]; } });
    for (const [d] of list) d.whole = J.len; }
  for (const r of moved) r.roadY = r.roadY.slice(); return { chains, roadY, moved };
}

/** Where the elevation grid mistook a bridge for land: [lat, lon, radius, level] discs over mapped water, and the box they cover. */
export function carves(chains, frame, hf) {
  const out = []; if (!hf.mapWater) return out; for (const c of chains) { if (c.len < 45) continue; const n = c.ids.length; let last = -99; for (let k = 1; k + 1 < n; k++) { if (c.s[k] - last < 22) continue; last = c.s[k]; const x = c.xz[2 * k], z = c.xz[2 * k + 1], p = frame.toLL(x, z); if (!(hf.mapWater(p.lat, p.lon) > 0)) continue;
    const dx = c.xz[2 * k + 2] - c.xz[2 * k - 2], dz = c.xz[2 * k + 3] - c.xz[2 * k - 1], l = Math.hypot(dx, dz) || 1; let low = Infinity; for (const d of [-190, -130, -85, 85, 130, 190]) { const q = frame.toLL(x - dz / l * d, z + dx / l * d); if (hf.mapWater(q.lat, q.lon) > 0) low = Math.min(low, hf.heightAt(q.lat, q.lon)); }
    if (low < hf.heightAt(p.lat, p.lon) - 0.8 || low < 1e9 && c.len > 200) out.push([p.lat, p.lon, 75, low]); } }
  return out;
}

const CELL = 48;
/** Every deck and ramp of a tile as something to stand on: a grid of [ax, az, bx, bz, ya, yb, half width]. */
function floorGrid(rec, widthOf) {
  const a = rec.tile.arrays, g = new Map(), rv = a.r_v, y = rec.roadY; for (let p = 0; p < a.r_class.length; p++) { if (a.r_flag[p] !== 1) continue; const w = widthOf(a, p);
    for (let v = a.r_vstart[p]; v + 1 < a.r_vstart[p + 1]; v++) { const s = [rv[2 * v], rv[2 * v + 1], rv[2 * v + 2], rv[2 * v + 3], y[v], y[v + 1], w]; if(Math.hypot(s[2]-s[0],s[3]-s[1])<.045)continue; for (let i = Math.floor((Math.min(s[0], s[2]) - w) / CELL); i <= Math.floor((Math.max(s[0], s[2]) + w) / CELL); i++) for (let j = Math.floor((Math.min(s[1], s[3]) - w) / CELL); j <= Math.floor((Math.max(s[1], s[3]) + w) / CELL); j++) { const k = i * 65537 + j; (g.get(k) ?? g.set(k, []).get(k)).push(s); } } }
  return g;
}
/** The deck under someone coming down from fromY to toY (body centre, r above the feet), or null. Coming up from below passes through. */
export function deckFloor(recs, widthOf, x, z, fromY, toY, r = 1) {
  let best = null; for (const rec of recs) { const b = rec.b; if (x < b.x0 - 20 || x > b.x1 + 20 || z < b.z0 - 20 || z > b.z1 + 20 || !rec.roadY || !rec.tile.arrays.r_flag?.includes(1)) continue; if (rec.floorOf !== rec.roadY) { rec.floor = floorGrid(rec, widthOf); rec.floorOf = rec.roadY; }
    for (const [ax, az, bx, bz, ya, yb, w] of rec.floor.get(Math.floor(x / CELL) * 65537 + Math.floor(z / CELL)) ?? []) { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(ax + dx * t - x, az + dz * t - z) > w) continue; const y = ya + (yb - ya) * t; if (fromY - r > y - 0.7 && toY - r <= y + 0.12 && (best === null || y > best)) best = y; } }
  return best;
}
