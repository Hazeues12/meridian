// Where cars stand still: along the kerb of town streets, and in the marked rows of mapped car parks. The streets and the parking aisles are mapped;
// which spaces are taken is an estimate from how many people live here, the country's habits and the hour. The same space holds the same car all day.
import { roadHalfWidth } from '../data/world-traffic.js';
const H = (n) => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const at = (x, z) => (Math.round(x * 2) * 73856093) ^ (Math.round(z * 2) * 19349663);
const KERB = { 392: 0.02, 702: 0.05, 344: 0.25 }; // Japan, Singapore, Hong Kong: hardly anyone may park on the street
/** Share of kerb spaces taken. Fullest at night, when everyone is home. */
export const kerbShare = (density, country, hour) => Math.min(0.92, Math.max(0.05, 0.12 + density / 9000)) * (KERB[country] ?? 1) * (hour > 9 && hour < 17 ? 0.8 : 1);
/** Share of car park spaces taken: busy in shopping and working hours. */
export const lotShare = (hour) => 0.12 + 0.6 * Math.exp(-(((hour - 13.5) / 4.6) ** 2));

/** Kerb spaces on the roads near (x, z): [{ x, z, hx, hz, seed, cls }]. T: the road network of sim/traffic.js. */
export function kerbSpaces(T, x, z, R, share, side = 1, cap = 400) {
  const out = [], { rv } = T, G = 128, pitch = 6.5;
  for (let gx = Math.floor((x - R) / G); gx <= Math.floor((x + R) / G); gx++) for (let gz = Math.floor((z - R) / G); gz <= Math.floor((z + R) / G); gz++) for (const v of T.grid.get(gx * 65537 + gz) ?? []) {
    const p = T.segPoly[v], c = T.cls[p]; if ((c !== 5 && c !== 4) || T.flags?.[p] || T.form?.[p] || T.surface?.[p] === 2 || !T.foot[p] || T.layer?.[p] > 0 || T.shut?.has(v)) continue;
    const ax = rv[2 * v], az = rv[2 * v + 1], bx = rv[2 * v + 2], bz = rv[2 * v + 3], L = Math.hypot(bx - ax, bz - az); if (L < 9) continue; const ux = (bx - ax) / L, uz = (bz - az) / L;
    const joint = (px, pz) => ((T.ends.get(T._key(px, pz))?.length ?? 0) > 2 ? 11 : 1.5), a = joint(ax, az) + 2.4, b = L - joint(bx, bz) - 2.4, half = roadHalfWidth(c, T.lanes?.[p] ?? 0, 0, !!T.dir?.[p]), way = T.dir?.[p] || 0;
    for (const e of [-1, 1]) for (let s = a; s <= b; s += pitch) {
      const lat = e * (half + 0.2), px = ax + ux * s - uz * lat, pz = az + uz * s + ux * lat, seed = at(px, pz), d = Math.hypot(px - x, pz - z); if (d > R || H(seed) > share) continue;
      const dir = way || (e * side > 0 ? 1 : -1); out.push({ x: px, z: pz, hx: ux * dir, hz: uz * dir, seed: seed >>> 0, cls: c, d }); // nose the way the traffic runs on that side
    }
  }
  out.sort((p, q) => p.d - q.d); return out.slice(0, cap);
}

/** Spaces either side of a parking aisle [{x, z}...]: { spaces, lines } where lines are painted strips [x0, z0, x1, z1]. */
export function lotSpaces(aisles, x, z, R, share, clear = () => true, cap = 400) {
  const spaces = [], lines = [], used = new Map(), key = (px, pz) => Math.floor(px / 3) + ',' + Math.floor(pz / 3);
  const free = (px, pz) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of used.get(Math.floor(px / 3) + i + ',' + (Math.floor(pz / 3) + j)) ?? []) if (Math.hypot(q[0] - px, q[1] - pz) < 2.55) return false; return true; };
  const near = (px, pz) => aisles.some((l) => l.some((q, i) => { if (!i) return false; const o = l[i - 1], dx = q.x - o.x, dz = q.z - o.z, n = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((px - o.x) * dx + (pz - o.z) * dz) / n)); return Math.hypot(px - o.x - dx * u, pz - o.z - dz * u) < 4.2; }));
  for (const l of aisles) for (let i = 1; i < l.length; i++) {
    const A = l[i - 1], B = l[i], L = Math.hypot(B.x - A.x, B.z - A.z); if (L < 7) continue; const ux = (B.x - A.x) / L, uz = (B.z - A.z) / L, n = Math.floor((L - 3) / 2.7); if (Math.hypot((A.x + B.x) / 2 - x, (A.z + B.z) / 2 - z) > R + L / 2) continue;
    for (const e of [-1, 1]) for (let k = 0; k < n; k++) {
      const s = 1.5 + (L - 3 - n * 2.7) / 2 + (k + 0.5) * 2.7, P = (t, d) => [A.x + ux * t - uz * e * d, A.z + uz * t + ux * e * d], [px, pz] = P(s, 5.4), d = Math.hypot(px - x, pz - z); if (d > R || spaces.length >= cap * 2 || !free(px, pz) || !clear(px, pz) || near(px, pz)) continue;
      const kk = key(px, pz); (used.get(kk) ?? used.set(kk, []).get(kk)).push([px, pz]); lines.push([...P(s - 1.35, 3), ...P(s - 1.35, 7.8)], [...P(s + 1.35, 3), ...P(s + 1.35, 7.8)]);
      const seed = at(px, pz) >>> 0; if (H(seed) > share) continue; const nose = H(seed + 3) < 0.75 ? 1 : -1; spaces.push({ x: px, z: pz, hx: -uz * e * nose, hz: ux * e * nose, seed, cls: 5, d, lot: true });
    }
  }
  spaces.sort((p, q) => p.d - q.d); return { spaces: spaces.slice(0, cap), lines };
}
