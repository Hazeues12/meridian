// Cuts an OpenMapTiles vector tile down to what the game draws and simulates, for the packed map of the Claude copy.
import { VectorTile } from '@mapbox/vector-tile'; import { PbfReader } from 'pbf';
import { businessRow } from '../src/data/businesses.js'; import { publicPlace } from '../src/data/public-places.js';
import { writeTile } from '../src/data/mvt-write.js';
const ROADS = /^(motorway|trunk|primary|secondary|tertiary|minor|rail|runway)$/, DROP = /^(name[:_](?!en$)|name_int|network|.*_ref$|wikidata|mtb|horse|bicycle|toll|expressway|admin|iso_a2|adm0|intermittent|ele|agg_stop|ref_length|route_)/;
function simplify(r, tol, ring) { // Douglas-Peucker in tile units
  if (r.length < 4 && !ring) return r; const keep = new Uint8Array(r.length); keep[0] = keep[r.length - 1] = 1; const st = [[0, r.length - 1]];
  if (ring) { let b = 0, k = 0; for (let i = 1; i < r.length; i++) { const d = (r[i].x - r[0].x) ** 2 + (r[i].y - r[0].y) ** 2; if (d > b) { b = d; k = i; } } if (!k) return null; keep[k] = 1; st.length = 0; st.push([0, k], [k, r.length - 1]); }
  while (st.length) { const [a, b] = st.pop(), A = r[a], B = r[b], dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1; let m = tol, k = 0; for (let i = a + 1; i < b; i++) { const d = dx || dy ? Math.abs((r[i].x - A.x) * dy - (r[i].y - A.y) * dx) / L : Math.hypot(r[i].x - A.x, r[i].y - A.y); if (d > m) { m = d; k = i; } } if (k) { keep[k] = 1; st.push([a, k], [k, b]); } }
  const o = r.filter((_, i) => keep[i]); return ring && o.length < 4 ? null : o;
}
export function slim(bytes, z) {
  const V = new VectorTile(new PbfReader(bytes)).layers, out = {}, full = z >= 14;
  const add = (l, f) => (out[l] ??= []).push(f);
  const props = (p) => { const o = {}; for (const k in p) if (!DROP.test(k) && p[k] !== '' && !(k === 'name:en' && p[k] === p.name) && !(k === 'name_en')) o[k] = p[k]; return o; };
  if (full) {
    for (const l of ['transportation', 'transportation_name', 'water', 'waterway', 'landcover', 'landuse', 'park', 'aeroway', 'building', 'place', 'poi']) { const L = V[l]; if (L) for (let i = 0; i < L.length; i++) { const f = L.feature(i); if (l === 'park' && f.type !== 3) continue; add(l, { id: l === 'building' ? f.id : 0, type: f.type, props: props(f.properties), geom: /^(landcover|landuse|park)$/.test(l) ? f.loadGeometry().map((r) => simplify(r, 10, true)).filter(Boolean) : f.loadGeometry() }); } }
    const useful = (f) => { const p = f.props; return f.type === 1 && (publicPlace(p) || businessRow(p) || /^(artwork|monument|memorial)$/.test(p.subclass)); };
    if (out.poi) out.poi = out.poi.filter(useful).sort((a, b) => (publicPlace(a.props) ? 0 : 1) - (publicPlace(b.props) ? 0 : 1) || (a.props.rank ?? 999) - (b.props.rank ?? 999)).slice(0, 420).map((f) => { const { layer, level, ...props } = f.props; return { ...f, props }; });
    return writeTile(out);
  }
  const group = (l, keyOf, tol, type) => { const L = V[l], G = new Map(); if (!L) return; for (let i = 0; i < L.length; i++) { const f = L.feature(i); if (f.type !== type) continue; const p = keyOf(f.properties); if (!p) continue; const k = JSON.stringify(p), g = G.get(k) ?? G.set(k, { type, props: p, geom: [] }).get(k); for (const r of f.loadGeometry()) { const s = simplify(r, type === 2 && /motorway|trunk/.test(p.class) ? tol * 0.45 : tol, type === 3); if (s) g.geom.push(s); } } for (const g of G.values()) add(l, g); };
  const tol = z >= 11 ? 4 : 7;
  group('transportation', (p) => (ROADS.test(p.class) ? { class: p.class, ...(z >= 11 && p.brunnel ? { brunnel: p.brunnel } : {}), ...(z >= 11 && p.ramp ? { ramp: 1 } : {}), ...(z >= 11 && p.oneway ? { oneway: p.oneway } : {}) } : null), tol, 2);
  group('water', (p) => (p.brunnel === 'tunnel' ? null : { class: p.class }), tol, 3);
  if (z >= 9) group('waterway', (p) => (p.class === 'river' || p.class === 'canal' ? { class: p.class } : null), tol * 1.5, 2);
  if (z >= 11) { group('landuse', (p) => (/residential|industrial|commercial|retail/.test(p.class) ? { class: p.class } : null), 6, 3); group('landcover', (p) => (p.class === 'wood' ? { class: 'wood' } : null), 8, 3); }
  const L = V.place; if (L) for (let i = 0; i < L.length; i++) { const f = L.feature(i), p = f.properties; if (/^(city|town|village|borough|suburb|hamlet)$/.test(p.class)) add('place', { type: 1, props: { class: p.class, name: p.name, ...(p['name:en'] && p['name:en'] !== p.name ? { 'name:en': p['name:en'] } : {}), rank: p.rank }, geom: f.loadGeometry() }); }
  return writeTile(out);
}
