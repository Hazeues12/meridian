// Bus stops and the people who wait at them. Stops are the map's own where it names them; elsewhere likely spots on the bigger town streets.
// Bus numbers are the game's own, not a published route.
import { roadHalfWidth } from '../data/world-traffic.js';
const H = (n) => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
/** How many people are on the move, 0..1: two rush hours, a steady day, quiet nights. */
export const rush = (h) => Math.min(1, 0.06 + 0.38 * Math.exp(-(((h - 13.5) / 4.5) ** 2)) + 0.8 * Math.exp(-(((h - 8.2) / 1.1) ** 2)) + 0.8 * Math.exp(-(((h - 17.8) / 1.4) ** 2)));
const G = 128;
/** Is this point off every carriageway, with `gap` metres to spare? */
export function offRoad(T, x, z, gap = 0.9) {
  const { rv } = T; for (let gx = Math.floor((x - 90) / G); gx <= Math.floor((x + 90) / G); gx++) for (let gz = Math.floor((z - 90) / G); gz <= Math.floor((z + 90) / G); gz++) for (const v of T.grid.get(gx * 65537 + gz) ?? []) {
    const p = T.segPoly[v], c = T.cls[p]; if (c > 5 || T.flags?.[p]) continue; const ax = rv[2 * v], az = rv[2 * v + 1], dx = rv[2 * v + 2] - ax, dz = rv[2 * v + 3] - az, q = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / q)), r = roadHalfWidth(c, T.lanes?.[p] ?? 0, T.form?.[p] ?? 0, !!T.dir?.[p]) + gap; if ((x - ax - dx * u) ** 2 + (z - az - dz * u) ** 2 < r * r) return false;
  }
  return true;
}
function onRoad(T, x, z, R, side, want = null) { // nearest drivable town street, and the kerb the stop belongs to
  let best = null, bd = R; const { rv } = T; for (let gx = Math.floor((x - R) / G) - 1; gx <= Math.floor((x + R) / G) + 1; gx++) for (let gz = Math.floor((z - R) / G) - 1; gz <= Math.floor((z + R) / G) + 1; gz++) for (const v of T.grid.get(gx * 65537 + gz) ?? []) {
    const p = T.segPoly[v], c = T.cls[p]; if (c < 2 || c > 5 || T.form?.[p] || !T.foot[p] || T.flags?.[p]) continue; const ax = rv[2 * v], az = rv[2 * v + 1], dx = rv[2 * v + 2] - ax, dz = rv[2 * v + 3] - az, q = dx * dx + dz * dz; if (q < 100) continue;
    const u = Math.max(0.12, Math.min(0.88, ((x - ax) * dx + (z - az) * dz) / q)), px = ax + dx * u, pz = az + dz * u, d = Math.hypot(x - px, z - pz) + (c === 5 ? 4 : 0); if (d < bd) { bd = d; best = { v, u, p, c, px, pz, L: Math.sqrt(q), dx, dz }; }
  }
  if (!best) return null; const { v, u, p, c, px, pz, L, dx, dz } = best, ux = dx / L, uz = dz / L, lat = (x - px) * -uz + (z - pz) * ux, way = T.dir?.[p] || 0; let dir = want ?? (lat * side >= 0 ? 1 : -1); if (way) dir = way;
  const half = roadHalfWidth(c, T.lanes?.[p] ?? 0, 0, !!way), e = dir * side, hx = ux * dir, hz = uz * dir; return { v, u, dir, cls: c, hx, hz, half, x: px - uz * e * (half + 2.3), z: pz + ux * e * (half + 2.3), kx: px - uz * e * (half + 0.7), kz: pz + ux * e * (half + 0.7) };
}
/** mapped: [{name, x, z}]. Returns stops near the hero, nearest first. */
export function planStops(T, mapped, x, z, { R = 420, cap = 40, side = 1, urban = true, clear = () => true } = {}) {
  const out = [], add = (q, name, est) => { for (const k of [0, 9, -9, 18, -18, 27, -27]) { if (!q) return; const m = { ...q, x: q.x + q.hx * k, z: q.z + q.hz * k, kx: q.kx + q.hx * k, kz: q.kz + q.hz * k }; if ([0, -4.2].every((b) => offRoad(T, m.x + q.hx * b, m.z + q.hz * b) && clear(m.x + q.hx * b, m.z + q.hz * b))) { q = m; break; } if (k === -27) return; } // slide along the kerb until it stands clear of side streets and walls
    if ( out.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 30 && o.hx * q.hx + o.hz * q.hz > 0.3)) return; q.name = name; q.est = est; const s = (Math.round(q.x / 40) * 7919) ^ (Math.round(q.z / 40) * 104729); q.seed = s >>> 0; out.push(q); };
  for (const m of mapped) if (Math.hypot(m.x - x, m.z - z) < R) add(onRoad(T, m.x, m.z, 26, side), m.name || '', false);
  if (!out.length && !mapped.length && urban) for (let i = Math.floor((x - R) / 310); i <= Math.floor((x + R) / 310); i++) for (let k = Math.floor((z - R) / 310); k <= Math.floor((z + R) / 310); k++) { const s = (i * 7919) ^ (k * 104729), px = (i + 0.2 + 0.6 * H(s)) * 310, pz = (k + 0.2 + 0.6 * H(s + 1)) * 310; for (const w of [1, -1]) { const q = onRoad(T, px, pz, 110, side, w); if (q && q.cls <= 4) add(q, '', true); } }
  for (const q of out) q.d = Math.hypot(q.x - x, q.z - z); out.sort((a, b) => a.d - b.d); return out.slice(0, cap);
}
export const routeOf = (roadName, seed) => { let h = 7; for (const c of roadName || String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 1 + (h % 89); };
/** The speed a bus may do because of the stop ahead (Infinity: none). A bus that has pulled up gets its dwell; onStop(stop, bus) is told once. */
export function busLimit(stops, a, onStop) {
  let top = Infinity; for (const q of stops) { const dx = q.kx - a.x, dz = q.kz - a.z, on = dx * a.hx + dz * a.hz; if (on < -3 || on > 48 || q === a.served || q.hx * a.hx + q.hz * a.hz < 0.8 || Math.abs(dx * -a.hz + dz * a.hx) > 7.5) continue;
    if (on < 2.6 && a.speed < 1.4) { a.served = q; a.stopT = 7 + (a.id % 5); onStop?.(q, a); return 0; } top = Math.min(top, Math.max(0.9, Math.sqrt(2 * 1.25 * Math.max(0, on - 1)))); }
  return top;
}
