// Road tunnels, worked out from the map's tunnel lines: how deep each one runs, where it comes up, and the open cut that leads down to
// its mouth. The map gives the route and the portals; depth and width are estimates (a gentle grade, and enough cover to clear the ground or the
// river bed above). No drawing and no scene here: world/tunnels.js draws it and lets you in.
import { joinTracks, along } from './rail.js';
export const TUBE = { H: 5.3, cover: 2.4, grade: 0.075, step: 8, wall: 0.35 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Half the width between the walls. */
export const boreHalf = (cls, oneway) => (cls <= 1 ? (oneway ? 5 : 8.5) : cls <= 3 ? (oneway ? 4.2 : 5.6) : oneway ? 3.4 : 4.6);

/** Points every few metres along a joined line. */
function even(l, step) { const n = Math.max(2, Math.ceil(l.L / step)), x = [], z = [], s = []; for (let i = 0; i <= n; i++) { const a = along(l, (l.L * i) / n); x.push(a[0]); z.push(a[2]); s.push((l.L * i) / n); } return { x, z, s }; }

/**
 * One tunnel. route: [{x, z}] between portals; cut0/cut1: points of the open cut outside each portal, nearest first, or null at a blocked end
 * (the rest of the tunnel is on a map tile that has not loaded). ground(x, z): the surface; bed(x, z): the river or sea bed, or null.
 * Returns null when it can't get under the ground, which is how the shortest underpasses come out.
 */
export function profile(...a) { const it = profileSteps(...a); for (;;) { const r = it.next(); if (r.done) return r.value; } }
export function* profileSteps(line, { cls, oneway = false, name = '', cut0 = null, cut1 = null, ground, bed = () => null }) {
  const E = even(line, TUBE.step), n = E.x.length, G = [], low = []; for (let i = 0; i < n; i++) { if (i % 6 === 5) yield; const g = ground(E.x[i], E.z[i]), b = bed(E.x[i], E.z[i]); G.push(g); low.push(b == null ? g : Math.min(b, g)); }
  const L = line.L, need = low.map((_, i) => { let m = Infinity; for (let k = Math.max(0, i - 6); k <= Math.min(n - 1, i + 6); k++) m = Math.min(m, low[k]); return m - TUBE.H - TUBE.cover; });
  const lenOf = (c) => { let s = 0; for (let i = 1; i < c.length; i++) s += Math.hypot(c[i].x - c[i - 1].x, c[i].z - c[i - 1].z); return s; }, dig = (c) => (c ? Math.min(TUBE.H + 0.9, lenOf(c) * 0.09) : 0), d0 = dig(cut0), d1 = dig(cut1);
  const y0 = cut0 ? G[0] - d0 : null, y1 = cut1 ? G[n - 1] - d1 : null, y = [];
  for (let i = 0; i < n; i++) {
    const s = E.s[i], down = Math.max(need[i], y0 === null ? -1e9 : y0 - TUBE.grade * s, y1 === null ? -1e9 : y1 - TUBE.grade * (L - s)); // under a river: down one ramp, along, and up the other
    const chord = y0 !== null && y1 !== null ? y0 + ((y1 - y0) * s) / L : y0 ?? y1 ?? 1e9; y.push(Math.min(chord, down)); // through a hill: straight across
  }
  for (let k = 0; k < 2; k++) for (let i = 1; i < n - 1; i++) y[i] = (y[i - 1] + 2 * y[i] + y[i + 1]) / 4;
  for (let i = 1; i < n; i++) y[i] = Math.max(y[i], y[i - 1] - 0.11 * (E.s[i] - E.s[i - 1])); for (let i = n - 2; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - 0.11 * (E.s[i + 1] - E.s[i]));
  let covered = 0; for (let i = 0; i < n; i++) if (G[i] - y[i] > TUBE.H + 0.25) covered++; if (covered < Math.max(2, n * 0.3)) return null;
  const X = [], Z = [], Y = [], GG = [], C = []; const add = (x, z, yy, g, c) => { X.push(x); Z.push(z); Y.push(yy); GG.push(g); C.push(c); };
  const open = (c, d, out) => { const T = lenOf(c); let s = 0; const r = []; for (let i = 0; i < c.length; i++) { if (i) s += Math.hypot(c[i].x - c[i - 1].x, c[i].z - c[i - 1].z); const g = ground(c[i].x, c[i].z); r.push([c[i].x, c[i].z, g - d * (1 - s / (T || 1)), g, 0]); } return out ? r : r.reverse(); };
  if (cut0) for (const q of open(cut0, d0, false)) if (Math.hypot(q[0] - E.x[0], q[1] - E.z[0]) > 0.5) add(...q);
  const from = X.length; for (let i = 0; i < n; i++) add(E.x[i], E.z[i], y[i], G[i], 1); const to = X.length - 1;
  if (cut1) for (const q of open(cut1, d1, true)) if (Math.hypot(q[0] - E.x[n - 1], q[1] - E.z[n - 1]) > 0.5) add(...q);
  const S = [0]; for (let i = 1; i < X.length; i++) S.push(S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]));
  const t = { cls, oneway, name, hw: boreHalf(cls, oneway), x: X, z: Z, y: Y, g: GG, s: S, L: S.at(-1), from, to, s0: S[from], s1: S[to], ends: [!!cut0, !!cut1] };
  t.box = [Math.min(...X) - 12, Math.min(...Z) - 12, Math.max(...X) + 12, Math.max(...Z) + 12]; return t;
}

/** Where a point is against a tunnel: { i, s, lat, y, g, ux, uz, open, under } or null outside its box. lat is to the right of the line. */
export function locate(t, x, z, near = null) {
  const b = t.box; if (near === null && (x < b[0] || x > b[2] || z < b[1] || z > b[3])) return null; let best = null, bd = Infinity;
  for (let i = 1; i < t.x.length; i++) {
    if (near !== null && (t.s[i] < near - 160 || t.s[i - 1] > near + 160)) continue;
    const dx = t.x[i] - t.x[i - 1], dz = t.z[i] - t.z[i - 1], q = dx * dx + dz * dz || 1, u = clamp(((x - t.x[i - 1]) * dx + (z - t.z[i - 1]) * dz) / q, 0, 1), px = t.x[i - 1] + dx * u, pz = t.z[i - 1] + dz * u, d = (x - px) ** 2 + (z - pz) ** 2;
    if (d < bd) { bd = d; best = [i, u, dx, dz, px, pz, Math.sqrt(q)]; }
  }
  if (!best) return null; const [i, u, dx, dz, px, pz, len] = best, ux = dx / len, uz = dz / len, s = t.s[i - 1] + len * u, rx = x - px, rz = z - pz;
  return { i, s, lat: rx * -uz + rz * ux, over: rx * ux + rz * uz, d: Math.sqrt(bd), px, pz, y: t.y[i - 1] + (t.y[i] - t.y[i - 1]) * u, g: t.g[i - 1] + (t.g[i] - t.g[i - 1]) * u, ux, uz, under: s >= t.s0 - 0.01 && s <= t.s1 + 0.01 };
}

/**
 * Follow the surface road outwards from a portal for the open cut, up to `far` metres, stopping before anything crosses it.
 * roads: [{ x, z, cls, flag }]; p: the portal; (dx, dz): the way out. Returns points, the portal first.
 */
export function approach(roads, p, dx, dz, far = 72) {
  const out = [{ x: p.x, z: p.z }], used = new Set(); let cx = p.x, cz = p.z, left = far;
  const D = Math.hypot(dx, dz) || 1; dx /= D; dz /= D;
  for (let guard = 0; guard < 6 && left > 1; guard++) {
    let best = null, bs = 0.8; for (const r of roads) { if (used.has(r) || r.flag || r.cls > 6) continue; const n = r.x.length - 1; for (const e of [0, 1]) { const a = e ? n : 0, b = e ? n - 1 : 1; if (Math.hypot(r.x[a] - cx, r.z[a] - cz) > 1.6) continue; const ex = r.x[b] - r.x[a], ez = r.z[b] - r.z[a], dot = (ex * dx + ez * dz) / (Math.hypot(ex, ez) || 1); if (dot > bs) { bs = dot; best = [r, e]; } } }
    if (!best) break; const [r, e] = best, n = r.x.length; used.add(r);
    for (let k = 1; k < n && left > 0; k++) {
      const i = e ? n - 1 - k : k, ax = cx, az = cz; let bx = r.x[i], bz = r.z[i], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue; if (L > left) { bx = ax + ((bx - ax) * left) / L; bz = az + ((bz - az) * left) / L; L = left; }
      let t = 1; for (const o of roads) { if (used.has(o) || o.flag || o.cls > 6) continue; for (let m = 1; m < o.x.length; m++) { const h = cross(ax, az, bx, bz, o.x[m - 1], o.z[m - 1], o.x[m], o.z[m]); if (h !== null && !(h * L < 1.5 && out.length === 1)) t = Math.min(t, h); } }
      const stop = t < 1, run = stop ? Math.max(0, t * L - 7) : L; for (let q = Math.min(6, run); q > 0.5; q = Math.min(q + 6, run)) { out.push({ x: ax + ((bx - ax) * q) / L, z: az + ((bz - az) * q) / L }); if (q >= run) break; }
      left -= run; if (stop) return out; cx = bx; cz = bz; dx = (bx - ax) / L; dz = (bz - az) / L;
    }
  }
  if (out.length < 2) out.push({ x: p.x + dx * 6, z: p.z + dz * 6 }); return out;
}
function cross(ax, az, bx, bz, cx, cz, dx, dz) { const rX = bx - ax, rZ = bz - az, sX = dx - cx, sZ = dz - cz, k = rX * sZ - rZ * sX; if (Math.abs(k) < 1e-6) return null; const t = ((cx - ax) * sZ - (cz - az) * sX) / k, u = ((cx - ax) * rZ - (cz - az) * rX) / k; return t >= 0 && t <= 1 && u >= -0.02 && u <= 1.02 ? t : null; }

/**
 * Every tunnel in the loaded map. tubes: [{ x, z, cls, dir, name }]; roads: surface roads [{ x, z, cls, flag }] around their ends.
 */
export function buildTunnels(...a) { const it = tunnelSteps(...a); for (;;) { const r = it.next(); if (r.done) return r.value; } }
export function* tunnelSteps(tubes, roads, { ground, bed, max = 24 } = {}) {
  const T = tubes.filter((t) => t.cls <= 5 && t.x.length > 1), lines = joinTracks(T.map((t) => ({ code: t.cls, x: t.x, z: t.z, y: t.x.map(() => 0) })), 40), out = [];
  const ends = new Map(), key = (x, z) => Math.round(x / 2) + ',' + Math.round(z / 2); for (const r of roads) if (r.cls <= 6) for (const i of [0, r.x.length - 1]) ends.set(key(r.x[i], r.z[i]), true);
  const meets = (x, z) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (ends.has(Math.round(x / 2) + i + ',' + (Math.round(z / 2) + j))) return true; return false; };
  for (const l of lines) { yield;
    if (out.length >= max) break; const n = l.x.length - 1; let way = 0, name = '', cls = l.kind; // which of the joined pieces is this, and which way does its traffic go
    for (const t of T) { const k = t.x.length >> 1, at = nearestS(l, t.x[k], t.z[k]); if (at.d > 0.5) continue; name ||= t.name || ''; if (t.dir) way ||= Math.sign(nearestS(l, t.x[k], t.z[k]).s - nearestS(l, t.x[k - 1], t.z[k - 1]).s) * t.dir; }
    const p0 = meets(l.x[0], l.z[0]), p1 = meets(l.x[n], l.z[n]); if (!p0 && !p1 && l.L < 150) continue;
    yield; const beside = (x, z) => roads.filter((r) => { const b = (r.box ??= [Math.min(...r.x), Math.min(...r.z), Math.max(...r.x), Math.max(...r.z)]); return x > b[0] - 90 && x < b[2] + 90 && z > b[1] - 90 && z < b[3] + 90; }); // an approach is 72 m long
    const t = yield* profileSteps(l, { cls, oneway: !!way, name, ground, bed, cut0: p0 ? approach(beside(l.x[0], l.z[0]), { x: l.x[0], z: l.z[0] }, l.x[0] - l.x[1], l.z[0] - l.z[1]) : null, cut1: p1 ? approach(beside(l.x[n], l.z[n]), { x: l.x[n], z: l.z[n] }, l.x[n] - l.x[n - 1], l.z[n] - l.z[n - 1]) : null });
    if (t) { t.way = way; t.id = out.length; out.push(t); }
  }
  return out;
}
function nearestS(l, x, z) { let bd = Infinity, s = 0; for (let i = 1; i < l.x.length; i++) { const dx = l.x[i] - l.x[i - 1], dz = l.z[i] - l.z[i - 1], q = dx * dx + dz * dz || 1, u = clamp(((x - l.x[i - 1]) * dx + (z - l.z[i - 1]) * dz) / q, 0, 1), d = Math.hypot(x - l.x[i - 1] - dx * u, z - l.z[i - 1] - dz * u); if (d < bd) { bd = d; s = l.s[i - 1] + Math.sqrt(q) * u; } } return { d: bd, s }; }

/**
 * Keep something inside the tube: r is its half-width, tall its height above y. Mutates o (x, y, z, vx, vy, vz) and returns
 * 'in', 'out' (it left by a mouth or over the top of the open cut) or 'end' (a wall where the loaded map stops).
 */
export function confine(t, o, r = 0.5, near = NaN) { // NaN: search the whole line
  const q = locate(t, o.x, o.z, near); if (!q) return { state: 'out' }; const past = (q.s <= 0.01 && q.over < -0.05) || (q.s >= t.L - 0.01 && q.over > 0.05), end = q.s < t.L / 2 ? 0 : 1; let state = 'in';
  if (past) { if (t.ends[end]) return { state: 'out', q }; o.x -= q.ux * q.over; o.z -= q.uz * q.over; const v = (o.vx ?? 0) * q.ux + (o.vz ?? 0) * q.uz; if ('vx' in o) { o.vx -= q.ux * v; o.vz -= q.uz * v; } state = 'end'; }
  if (!q.under && (q.g - q.y < 0.6 ? Math.abs(q.lat) > t.hw : o.y > q.g + 1)) return { state: 'out', q };
  const lim = Math.max(0.2, t.hw - r); if (Math.abs(q.lat) > lim) { const k = q.lat - Math.sign(q.lat) * lim; o.x += q.uz * k; o.z -= q.ux * k; if ('vx' in o) { const v = o.vx * -q.uz + o.vz * q.ux; if (v * q.lat > 0) { o.vx += q.uz * v; o.vz -= q.ux * v; } } q.lat = Math.sign(q.lat) * lim; q.wall = true; }
  if (q.under && o.y > q.y + TUBE.H - r - 0.15) { o.y = q.y + TUBE.H - r - 0.15; if (o.vy > 0) o.vy = 0; }
  return { state, q };
}

/** The holes to cut in the drawn ground: straight boxes [x, z, ux, uz, half length, half width] wherever the surface lies between floor and roof. */
export function groundCuts(t) {
  const out = []; let run = null; const flush = () => { if (run && run.b > run.a) { const ax = t.x[run.a], az = t.z[run.a], bx = t.x[run.b], bz = t.z[run.b], L = Math.hypot(bx - ax, bz - az) || 1; out.push([(ax + bx) / 2, (az + bz) / 2, (bx - ax) / L, (bz - az) / L, L / 2 + 0.05, t.hw + TUBE.wall * 0.6]); } run = null; };
  const cutAt = (i) => t.g[i] - t.y[i] > 0.06 && t.g[i] - t.y[i] < TUBE.H + 0.5 || (i === t.from && t.ends[0]) || (i === t.to && t.ends[1]);
  for (let i = 0; i < t.x.length; i++) {
    if (!cutAt(i) && !(i + 1 < t.x.length && cutAt(i + 1))) { if (run) { run.b = i; flush(); } continue; } if (!run) { run = { a: i, b: i }; continue; }
    const ax = t.x[run.a], az = t.z[run.a], bx = t.x[i], bz = t.z[i], L = Math.hypot(bx - ax, bz - az) || 1; let bend = 0; for (let k = run.a + 1; k < i; k++) bend = Math.max(bend, Math.abs(((t.x[k] - ax) * (bz - az) - (t.z[k] - az) * (bx - ax)) / L)); if (bend > 0.3) { const b = run.b; flush(); run = { a: b, b }; } run.b = i;
  }
  flush(); return out;
}
