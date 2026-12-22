// Voronoi fracture of a box into convex fragments, the way games shatter objects at the moment of impact.
// Seeds are scattered with more of them near the impact point, so pieces are small where it was hit and larger away from it
// (debris from real walls follows a power law: many small pieces, few large ones). Each cell is the box clipped by the
// bisector planes between its seed and every other seed. Faces remember whether they are the original outside of the box
// (wall, with windows) or a new broken surface (raw concrete). Pure maths: tests run it directly.

/** Clip a convex polyhedron (faces: [{v:[[x,y,z],...], outer}]) by the half-space n.x <= d. Returns new faces (or []). */
export function clipConvex(faces, n, d) {
  const out = [], cut = [];
  const side = (p) => p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - d;
  for (const f of faces) {
    const v = f.v, res = [];
    for (let i = 0; i < v.length; i++) {
      const a = v[i], b = v[(i + 1) % v.length], sa = side(a), sb = side(b);
      if (sa <= 0) res.push(a);
      if ((sa <= 0) !== (sb <= 0)) { const t = sa / (sa - sb), p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; res.push(p); cut.push(p); }
    }
    if (res.length >= 3) out.push({ v: res, outer: f.outer, axis: f.axis });
  }
  if (cut.length >= 3) { // the new face on the cutting plane: order the cut points around their centre
    const c = cut.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((x) => x / cut.length);
    const u = Math.abs(n[0]) < 0.9 ? norm(cross(n, [1, 0, 0])) : norm(cross(n, [0, 1, 0])), w = cross(n, u);
    const uniq = []; for (const p of cut) if (!uniq.some((q) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + Math.abs(q[2] - p[2]) < 1e-6)) uniq.push(p);
    uniq.sort((p, q) => Math.atan2(dot(sub(p, c), w), dot(sub(p, c), u)) - Math.atan2(dot(sub(q, c), w), dot(sub(q, c), u)));
    if (uniq.length >= 3) { // wind it outward (along +n, away from the kept side)
      const nn = cross(sub(uniq[1], uniq[0]), sub(uniq[2], uniq[0]));
      out.push({ v: dot(nn, n) < 0 ? uniq.reverse() : uniq, outer: false });
    }
  }
  return out;
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };

/** The six faces of a box with half sizes h (outward winding), all "outer". */
export function boxFaces(h) {
  const [a, b, c] = h;
  return [
    { v: [[a, -b, -c], [a, b, -c], [a, b, c], [a, -b, c]], outer: true, axis: 0 }, { v: [[-a, -b, c], [-a, b, c], [-a, b, -c], [-a, -b, -c]], outer: true, axis: 0 },
    { v: [[-a, b, -c], [-a, b, c], [a, b, c], [a, b, -c]], outer: true, axis: 1 }, { v: [[-a, -b, c], [-a, -b, -c], [a, -b, -c], [a, -b, c]], outer: true, axis: 1 },
    { v: [[-a, -b, c], [a, -b, c], [a, b, c], [-a, b, c]], outer: true, axis: 2 }, { v: [[a, -b, -c], [-a, -b, -c], [-a, b, -c], [a, b, -c]], outer: true, axis: 2 },
  ];
}

/**
 * Shatter a box (half sizes h, box-local coordinates) into n convex cells.
 * hit: impact point in box-local coordinates (or null). rng: () => [0,1).
 * Returns [{ faces, centre:[x,y,z] (box-local), half:[hx,hy,hz] (its bounding box), volume }].
 */
export function voronoiCells(h, n, hit, rng = Math.random) {
  const seeds = []; let misses = 0;
  for (let tries = 0; seeds.length < n && tries < n * 20; tries++) {
    // A corner hit can clamp every nearby sample to the same point. After
    // a few misses, sample the whole piece instead of retrying that corner.
    const near = hit && seeds.length < Math.ceil(n * 0.55) && misses < 6;
    const s = near ? [0, 1, 2].map((k) => Math.max(-h[k] * 0.95, Math.min(h[k] * 0.95, hit[k] + (rng() - 0.5) * h[k] * 0.8))) : [0, 1, 2].map((k) => (rng() * 2 - 1) * h[k] * 0.95);
    if (seeds.some((q) => Math.hypot(q[0] - s[0], q[1] - s[1], q[2] - s[2]) < 0.05)) { misses++; continue; }
    seeds.push(s);
  }
  // The requested count is a budget, not a guarantee for narrow fragments.
  // With no cut possible, keep the existing rubble instead of replacing it.
  if (seeds.length < 2) return [];
  const cells = [];
  for (let i = 0; i < seeds.length; i++) {
    let faces = boxFaces(h);
    for (let j = 0; j < seeds.length && faces.length; j++) {
      if (i === j) continue;
      const a = seeds[i], b = seeds[j], nn = norm(sub(b, a)), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      faces = clipConvex(faces, nn, dot(nn, mid));
    }
    if (faces.length < 4) continue;
    const vs = faces.flatMap((f) => f.v), lo = [0, 1, 2].map((k) => Math.min(...vs.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...vs.map((p) => p[k])));
    const centre = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2), half = [0, 1, 2].map((k) => Math.max(0.05, (hi[k] - lo[k]) / 2));
    cells.push({ faces, centre, half, volume: polyVolume(faces) });
  }
  return cells;
}

/** Volume of a closed convex polyhedron (divergence theorem over fan triangles). */
export function polyVolume(faces) {
  let v = 0;
  for (const f of faces) for (let i = 1; i + 1 < f.v.length; i++) v += dot(f.v[0], cross(f.v[i], f.v[i + 1])) / 6;
  return Math.abs(v);
}

/** Fragment count for a blow: energy per kilogram over the material's toughness, power-law-ish, capped. */
export function fragmentCount(energyJ, massKg, toughness) {
  const r = energyJ / Math.max(1, massKg) / toughness;
  return Math.max(0, Math.min(14, Math.round(3 + 3 * Math.log2(Math.max(1, r)))));
}
