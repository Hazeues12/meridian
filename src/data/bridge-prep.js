// Gets a tile's bridges ready to be modelled: finds what each one crosses (road, rail, water), cuts a ramp out of the road at each end of an
// overpass so it can climb to its deck, and splits long straight pieces so a deck can curve. Pure and quick; runs in the tile worker.
//
// road: { cls, flag, dir, walk, layer, form, lanes, surface, names, vstart, v } as growing plain arrays (tiledecode.js). Returns a new one with
//   bank  1 on a ramp (it also has flag 1, so everything that knows decks knows ramps)
//   cross [x, z, clearance needed in metres, polyline] for every crossing
const KEYS = ['cls', 'flag', 'dir', 'walk', 'drive', 'kind', 'layer', 'form', 'lanes', 'surface', 'rail', 'names', 'guide'];
const CELL = 64;
/** Metres a raised road comes down per metre: rail gently, main roads at 6%, side streets quicker. */
export const fall = (c) => (c === 8 ? 0.028 : c <= 4 ? 0.062 : 0.095);
/** Metres of air a bridge needs over something: rail most, then main roads, then paths and yards. */
export const clearanceOver = (c) => (c === 8 ? 6.4 : c <= 2 ? 5.4 : c <= 5 ? 5 : c <= 7 ? 4.2 : 2.9);

export function prepBridges(road, { water = null, line = null } = {}) {
  const { cls, flag, vstart: vs, v } = road, P = cls.length, cross = [];
  if (!flag.includes(1)) return { ...road, bank: new Array(P).fill(0), cross };
  const q = (k) => Math.round(v[2 * k] * 2) + ',' + Math.round(v[2 * k + 1] * 2);
  // bridge segments in a grid
  const grid = new Map(), cellsOf = (a, b, f) => { const x0 = Math.floor(Math.min(v[2 * a], v[2 * b]) / CELL), x1 = Math.floor(Math.max(v[2 * a], v[2 * b]) / CELL), z0 = Math.floor(Math.min(v[2 * a + 1], v[2 * b + 1]) / CELL), z1 = Math.floor(Math.max(v[2 * a + 1], v[2 * b + 1]) / CELL); if ((x1 - x0) * (z1 - z0) > 4000) return; for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) f(x + ',' + z); };
  for (let p = 0; p < P; p++) if (flag[p] === 1) for (let k = vs[p]; k + 1 < vs[p + 1]; k++) cellsOf(k, k + 1, (c) => { const l = grid.get(c); if (l) l.push(p, k); else grid.set(c, [p, k]); });
  const lay = (p) => road.layer?.[p] ?? (flag[p] ? 1 : 0), seen = new Set();
  const hit = (ax, az, bx, bz, k) => { // where segment a-b crosses bridge segment k, away from both its own ends
    const cx = v[2 * k], cz = v[2 * k + 1], ux = bx - ax, uz = bz - az, wx = v[2 * k + 2] - cx, wz = v[2 * k + 3] - cz, D = ux * wz - uz * wx; if (Math.abs(D) < 1e-6) return null;
    const t = ((cx - ax) * wz - (cz - az) * wx) / D, u = ((cx - ax) * uz - (cz - az) * ux) / D; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [ax + ux * t, az + uz * t] : null; };
  // Vertically stacked mapped decks can be collinear in plan view:
  // the usual intersection determinant is zero. Find their shared
  // interval only for explicitly distinct elevated levels.
  const stackedHit=(ax,az,bx,bz,k)=>{
    const cx=v[2*k],cz=v[2*k+1],ex=v[2*k+2],ez=v[2*k+3],dx=bx-ax,dz=bz-az,L=Math.hypot(dx,dz);
    if(L<.1)return null;const ux=dx/L,uz=dz/L;
    if(Math.abs((cx-ax)*uz-(cz-az)*ux)>.18||Math.abs((ex-ax)*uz-(ez-az)*ux)>.18)return null;
    const t=(cx-ax)*ux+(cz-az)*uz,u=(ex-ax)*ux+(ez-az)*uz,lo=Math.max(0,Math.min(t,u)),hi=Math.min(L,Math.max(t,u));
    if(hi-lo<1)return null;const mid=(lo+hi)*.5;return[ax+ux*mid,az+uz*mid];
  };
  for (let p = 0; p < P; p++) for (let k = vs[p]; k + 1 < vs[p + 1]; k++) cellsOf(k, k + 1, (c) => {
    const l = grid.get(c); if (!l) return;
    for (let i = 0; i < l.length; i += 2) { const b = l[i], s = l[i + 1]; if (b === p) continue; const up = lay(b) - lay(p); if (up <= 0 && flag[p]) continue; const id = b * 65536 + p; if (seen.has(id)) continue;
      const separated=flag[p]===1&&up>0;
      const h = hit(v[2*k],v[2*k+1],v[2*k+2],v[2*k+3],s)||(separated?stackedHit(v[2*k],v[2*k+1],v[2*k+2],v[2*k+3],s):null); if(!h)continue; // meeting at an end is a junction, not a crossing
      let near = false; for (const e of [vs[b], vs[b + 1] - 1]) for (const f of [vs[p], vs[p + 1] - 1]) if (q(e) === q(f)) near = true; for (const e of [vs[b], vs[b + 1] - 1]) if (Math.hypot(v[2 * e] - h[0], v[2 * e + 1] - h[1]) < 1.6) near = true; if (near&&!separated) continue;
      seen.add(id); cross.push([h[0], h[1], clearanceOver(cls[p]) + (flag[p] ? Math.max(1, Math.min(4, lay(p))) * 6 : 0), b]); }
  });
  // water: a stream or canal line, or the middle of a mapped water area
  if (line) for (let i = 0; i + 3 < line.length; i += 4) { const x0 = Math.floor(Math.min(line[i], line[i + 2]) / CELL), x1 = Math.floor(Math.max(line[i], line[i + 2]) / CELL), z0 = Math.floor(Math.min(line[i + 1], line[i + 3]) / CELL), z1 = Math.floor(Math.max(line[i + 1], line[i + 3]) / CELL); if ((x1 - x0) * (z1 - z0) > 400) continue;
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const l = grid.get(x + ',' + z); if (l) for (let j = 0; j < l.length; j += 2) { const id = 'w' + l[j]; if (seen.has(id)) continue; const h = hit(line[i], line[i + 1], line[i + 2], line[i + 3], l[j + 1]); if (h) { seen.add(id); cross.push([h[0], h[1], 0.2, l[j]]); } } } }

  // How far the ground has to rise at each end, and out along every road that meets there: a street next to an overpass climbs to it too.
  const need = new Map(); for (const [x, z, n, b] of cross) if (n > 2) (need.get(b) ?? need.set(b, []).get(b)).push([x, z, n]);
  const field = new Map(); // point -> metres it may be raised
  for (const rail of [false, true]) {
    const heap = []; for (const [b, l] of need) { if (cls[b] === 9 || (cls[b] === 8) !== rail) continue; const n = Math.max(...l.map((c) => c[2])); for (const e of [vs[b], vs[b + 1] - 1]) heap.push([n + 1, q(e)]); } if (!heap.length) continue;
    const adj = new Map(); for (let p = 0; p < P; p++) { if (flag[p] === 1 || (cls[p] === 8) !== rail || (cls[p] === 9 && !rail && (road.surface?.[p] === 2))) continue; for (let k = vs[p]; k + 1 < vs[p + 1]; k++) { const a = q(k), b = q(k + 1), d = Math.hypot(v[2 * k + 2] - v[2 * k], v[2 * k + 3] - v[2 * k + 1]) * fall(cls[p]); (adj.get(a) ?? adj.set(a, []).get(a)).push(b, d); (adj.get(b) ?? adj.set(b, []).get(b)).push(a, d); } }
    while (heap.length) { let m = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] > heap[m][0]) m = i; const [h, k] = heap[m]; heap[m] = heap.at(-1); heap.pop(); if ((field.get(k) ?? 0) >= h) continue; field.set(k, h); const l = adj.get(k); if (l) for (let i = 0; i < l.length; i += 2) if (h - l[i + 1] > 0.05 && (field.get(l[i]) ?? 0) < h - l[i + 1]) heap.push([h - l[i + 1], l[i]]); }
  }
  const out = { vstart: [0], v: [], bank: [], cross }; for (const k of KEYS) if (road[k]) out[k] = [];
  const back = new Map();
  const put = (p, pts, fl, bank) => { if (pts.length < 2) return -1; for (const k of KEYS) if (road[k]) out[k].push(k === 'flag' ? fl : road[k][p]); out.bank.push(bank);
    let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); const step = !fl ? Infinity : bank ? 11 : L < 420 ? Math.min(13, Math.max(2, L / 5)) : 26;
    pts.forEach((a, i) => { if (i) { const o = pts[i - 1], n = Math.ceil(Math.hypot(a[0] - o[0], a[1] - o[1]) / step - 1e-6); for (let j = 1; j < n; j++) out.v.push(o[0] + (a[0] - o[0]) * j / n, o[1] + (a[1] - o[1]) * j / n); } out.v.push(a[0], a[1]); });
    out.vstart.push(out.v.length / 2); return out.cls.length - 1; };
  for (let p = 0; p < P; p++) {
    const pt = (k) => [v[2 * k], v[2 * k + 1]];
    if (flag[p] === 1 || !field.size) { const pts = []; for (let k = vs[p]; k < vs[p + 1]; k++) pts.push(pt(k)); back.set(p, put(p, pts, flag[p], 0)); continue; }
    let cur = [pt(vs[p])], bank = null; const F = fall(cls[p]), skip = cls[p] === 9 && road.surface?.[p] === 2, to = (x, b) => { if (bank === null) bank = b; if (b !== bank) { put(p, cur, bank ? 1 : 0, bank); cur = [cur.at(-1)]; bank = b; } cur.push(x); };
    for (let k = vs[p]; k + 1 < vs[p + 1]; k++) { const a = pt(k), b = pt(k + 1), d = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const ra = skip ? 0 : (field.get(q(k)) ?? 0) / F, rb = skip ? 0 : (field.get(q(k + 1)) ?? 0) / F; if (ra + rb <= 0.5 || d < 0.05) { to(b, 0); continue; }
      if (ra + rb >= d - 4) { to(b, 1); continue; } if (ra > 1) to(at(ra / d), 1); to(at(1 - (rb > 1 ? rb : 0) / d), 0); if (rb > 1) to(b, 1); }
    put(p, cur, bank ? 1 : 0, bank ?? 0);
  }
  out.cross = cross.map(([x, z, n, b]) => [x, z, n, back.get(b)]); return out;
}

/** The same, for a tile that already has typed arrays (the built-in New York). */
export function prepArrays(a, names) {
  const g = (k) => (a[k] ? Array.from(a[k]) : undefined);
  const r = prepBridges({ cls: g('r_class'), flag: g('r_flag'), dir: g('r_dir'), walk: g('r_walk'), drive: g('r_drive'), layer: g('r_layer'), form: g('r_form'), lanes: g('r_lanes'), surface: g('r_surface'), names, vstart: g('r_vstart'), v: g('r_v') }, { line: a.w_line });
  return { arrays: { ...a, ...bridgeArrays(r), r_class: Uint8Array.from(r.cls), r_flag: Uint8Array.from(r.flag), r_vstart: Uint32Array.from(r.vstart), r_v: Float32Array.from(r.v), ...(r.dir && { r_dir: Int8Array.from(r.dir) }), ...(r.walk && { r_walk: Uint8Array.from(r.walk) }), ...(r.drive && { r_drive: Uint8Array.from(r.drive) }), ...(r.layer && { r_layer: Int8Array.from(r.layer) }), ...(r.form && { r_form: Uint8Array.from(r.form) }), ...(r.lanes && { r_lanes: Uint8Array.from(r.lanes) }), ...(r.surface && { r_surface: Uint8Array.from(r.surface) }) }, names: r.names };
}
export const bridgeArrays = (r) => ({ r_bank: Uint8Array.from(r.bank), x_at: Float32Array.from(r.cross.flatMap((c) => c)) });
