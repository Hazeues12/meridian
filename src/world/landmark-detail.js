// The look of each landmark beyond its blocks: curved iron legs, clock faces, crowns, onion domes, arcades, sails.
// Detail is attached to the part it belongs to (part.decor), so it falls with that part. Parts whose block shape
// would look wrong are drawn only through their detail (part.hide); their collision stays the block.
const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const add = (L, k, ...d) => { const p = L.parts[k]; if (p) (p.decor ||= []).push(...d); };
const hide = (L, ...ks) => ks.forEach((k) => { if (L.parts[k]) L.parts[k].hide = true; });

function lattice(L, H = 330) { // curving legs that meet under the first platform, arches between them, a tapering mast
  const k = H / 330, c = L.parts[0].c, c2 = L.parts[4].c;
  hide(L, 0, 1, 2, 3, 5, 6, 7, 8, 10, 11, 12);
  corners.forEach(([sx, sz], i) => {
    add(L, i, { t: 'beam', a: [sx * 66 * k, 0, sz * 66 * k], b: [sx * 47 * k, 30 * k, sz * 47 * k], w: 26 * k, w2: 21 * k, c, lat: 1 }, { t: 'beam', a: [sx * 47 * k, 30 * k, sz * 47 * k], b: [sx * 37 * k, 57 * k, sz * 37 * k], w: 21 * k, w2: 17 * k, c, lat: 1 });
    add(L, 5 + i, { t: 'beam', a: [sx * 36 * k, 63 * k, sz * 36 * k], b: [sx * 20 * k, 115 * k, sz * 20 * k], w: 15 * k, w2: 10 * k, c, lat: 1 });
  });
  for (const [ax, az, ry] of [[0, 45, 0], [0, -45, 0], [45, 0, Math.PI / 2], [-45, 0, Math.PI / 2]]) add(L, 4, { t: 'torus', x: ax * k, z: az * k, y: 22 * k, R: 33 * k, r: 1.4 * k, arc: Math.PI, ry, c: c2 });
  add(L, 10, { t: 'cyl', y: 159.5 * k, r: 17 * k, r2: 9.5 * k, h: 81 * k, seg: 4, ry: Math.PI / 4, c, lat: 1, open: 1, w: 20 * k, h2: 81 * k });
  add(L, 11, { t: 'cyl', y: 238 * k, r: 9.5 * k, r2: 4.5 * k, h: 76 * k, seg: 4, ry: Math.PI / 4, c: c2, lat: 1, open: 1, w: 12 * k });
  add(L, 12, { t: 'cyl', y: 288 * k, r: 4.5 * k, r2: 2.5 * k, h: 24 * k, seg: 4, ry: Math.PI / 4, c, lat: 1, open: 1 }, { t: 'box', y: 279 * k, w: 12 * k, h: 3 * k, d: 12 * k, c: c2 });
  add(L, 13, { t: 'sph', y: 300 * k, r: 1.6 * k, c: 0xffe0a0, emis: 0xffe0a0 });
}

export function addDetail(LANDMARKS) {
  const L = (id) => LANDMARKS.find((l) => l.id === id) || { parts: [] };
  lattice(L('eiffel')); lattice(L('tokyo-tower'), 333);
  { // Statue of Liberty: the copper figure (sculpted by tools/sculpt-liberty.py), facing the harbour mouth; a granite pedestal with its loggias, on the star of Fort Wood
    const S = L('liberty'), g = 0x6fa892, st = 0xb9ad96, dk = 0x6e6656; hide(S, 3, 4, 5, 6);
    if (S.parts.length) {
      add(S, 3, { t: 'liberty', k: 0, y: 47, ry: -2.449, c: g }); add(S, 6, { t: 'liberty', k: 1, y: 47, ry: -2.449, c: 0xe8b848, emis: 0xffa830 });
      add(S, 0, { t: 'polyTrim', fp: S.parts[0].fp.map(([x, z]) => [x * 1.012, z * 1.012]), y: 7.7, h: 0.6, c: 0xaaa498 });
      for (let k = 0; k < 4; k++) add(S, 1, { t: 'box', y: 9.2 + k * 3, w: 34.5 - k * 2.6, h: 2.4, d: 34.5 - k * 2.6, c: 0xada28c }); S.parts[1].hide = true;
      add(S, 2, { t: 'box', y: 21.4, w: 21.4, h: 2.8, d: 21.4, c: st }, { t: 'box', y: 33.2, w: 19.8, h: 1, d: 19.8, c: st }, { t: 'box', y: 44.4, w: 20.6, h: 1.2, d: 20.6, c: st }, { t: 'box', y: 46.4, w: 18.2, h: 1.4, d: 18.2, c: st }, { t: 'box', y: 45.5, w: 21.6, h: 0.7, d: 21.6, c: st });
      for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const at = (u, y, w, h, d, c, out) => ({ t: 'box', x: nx * out + nz * u, y, z: nz * out + nx * u, w: nx ? d : w, h, d: nx ? w : d, c }); add(S, 2, at(0, 38.7, 10.4, 8.2, 0.16, dk, 9.5)); for (let k = 0; k < 4; k++) add(S, 2, at(-4.5 + k * 3, 38.7, 0.9, 8.2, 0.5, st, 9.6)); add(S, 2, at(0, 28.4, 2.6, 5.2, 0.16, dk, 9.5)); for (const u of [-7.6, 7.6]) add(S, 2, at(u, 34, 2.4, 20, 0.5, st, 9.6)); for (let k = 0; k < 10; k++) add(S, 2, at(-8.1 + k * 1.8, 31.7, 1.05, 1.05, 0.3, 0xa39880, 9.6)); }
    }
  }
  { // Christ the Redeemer: a robe in folds, wide sleeves, open hands, the head bowed a little; soapstone, 30 m on an 8 m pedestal
    const R = L('redeemer'), w = 0xc4c2b8, d = 0xaeaca2; hide(R, 1, 2, 3);
    add(R, 0, { t: 'box', y: 7.6, w: 9, h: 0.9, d: 9, c: 0x9a958c }, { t: 'box', y: 0.6, w: 9.4, h: 1.2, d: 9.4, c: 0x7c776f });
    add(R, 1, { t: 'lathe', y: 8, seg: 28, pts: [[0, 0], [3.05, 0], [2.95, 1.2], [2.55, 5], [2.3, 9], [2.25, 12], [2.45, 15], [2.7, 17.4], [2.55, 19], [1.7, 20.3], [1, 20.9], [0.85, 21.6], [0, 21.7]], c: w });
    for (let q = 0; q < 13; q++) { const a = (q / 13) * 6.28318 + 0.2, r0 = 2.98, r1 = 2.28; add(R, 1, { t: 'beam', a: [Math.cos(a) * r0, 8.1, Math.sin(a) * r0], b: [Math.cos(a + 0.12) * r1, 20, Math.sin(a + 0.12) * r1], w: 0.5, w2: 0.22, c: q % 2 ? d : w }); }
    add(R, 1, { t: 'beam', a: [-1.9, 27, 1.5], b: [1.7, 17, 1.9], w: 1.1, w2: 1.5, c: d }, { t: 'beam', a: [2, 16.6, 1.4], b: [-1.8, 15.6, 1.5], w: 0.7, c: d });
    for (const e of [-1, 1]) add(R, 2, { t: 'beam', a: [e * 0.6, 26.3, 0], b: [e * 7.5, 26.2, 0], w: 3, w2: 2.3, c: w }, { t: 'beam', a: [e * 7.5, 26.2, 0], b: [e * 12.6, 26, 0], w: 2.3, w2: 1.5, c: w }, { t: 'beam', a: [e * 3.2, 23.6, 0], b: [e * 12, 25.2, 0], w: 1.5, w2: 1.1, c: d }, { t: 'beam', a: [e * 2.4, 21.4, 0], b: [e * 8, 24.6, 0], w: 1.3, w2: 0.9, c: d }, { t: 'sph', x: e * 13.5, y: 26, z: 0.15, r: 0.85, sy: 0.45, c: w }, { t: 'beam', a: [e * 13.4, 26, 0.2], b: [e * 15, 25.85, 0.25], w: 0.62, w2: 0.35, c: w }, { t: 'beam', a: [e * 13.3, 26.1, 0.4], b: [e * 13.9, 26.5, 1], w: 0.3, c: w });
    add(R, 3, { t: 'cyl', y: 29.7, r: 0.95, r2: 0.8, h: 1.4, c: w }, { t: 'sph', y: 31.9, z: 0.3, r: 1.3, sy: 1.34, c: w }, { t: 'sph', y: 32.3, z: -0.1, r: 1.48, sy: 1.18, c: d }, { t: 'sph', y: 30.6, z: 0.85, r: 0.75, sy: 1.2, c: d }, { t: 'sph', y: 30.4, z: -0.75, r: 1.15, sy: 1.25, c: d }, { t: 'box', y: 31.8, z: 1.62, w: 0.26, h: 0.8, d: 0.4, c: w });
  }
  { // Big Ben: four lit clock faces, corner pinnacles, vertical stone ribs, gilded spire tip
    const B = L('big-ben');
    for (const [x, z, ry] of [[0, 7.1, 0], [0, -7.1, Math.PI], [7.1, 0, Math.PI / 2], [-7.1, 0, -Math.PI / 2]]) add(B, 1, { t: 'cyl', x, y: 61.5, z, r: 3.5, h: 0.3, rx: Math.PI / 2, ry, c: 0xf6f0dc, emis: 0xfff0c0 });
    for (const [sx, sz] of corners) add(B, 2, { t: 'cyl', x: sx * 5.6, y: 81, z: sz * 5.6, r: 0.8, r2: 0.1, h: 6, c: 0xc8b07a });
    for (let i = -1; i <= 1; i++) for (const [x, z] of [[i * 3.5, 6.1], [i * 3.5, -6.1], [6.1, i * 3.5], [-6.1, i * 3.5]]) add(B, 0, { t: 'box', x, y: 27.5, z, w: 0.6, h: 55, d: 0.6, c: 0xb89f6c });
    add(B, 3, { t: 'sph', y: 96.6, r: 0.7, c: 0xd6b24a });
  }
  { const G = L('giza'); add(G, 0, { t: 'cyl', y: 137.5, r: 4, r2: 0.2, h: 3, seg: 4, ry: Math.PI / 4, c: 0xe8dcc0 }); }
  { // Burj Khalifa: the Y-shaped plan, three wings stepping back as it rises
    const B = L('burj'); for (let k = 0; k < 5; k++) { const p = B.parts[k]; for (let w = 0; w < 3; w++) { const a = (w / 3) * 2 * Math.PI + 0.5, r = p.r * 0.85; add(B, k, { t: 'box', x: Math.cos(a) * r, y: (p.y0 + p.y1) / 2 - (w * 8), z: Math.sin(a) * r, w: p.r * 1.3, h: p.y1 - p.y0 - w * 16, d: p.r * 0.75, ry: -a, c: 0xaab8c2, metal: 1 }); } }
  }
  { const C = L('cn-tower'); add(C, 1, { t: 'cyl', y: 342, r: 22.5, h: 4, c: 0x404850, glass: 1 }, { t: 'cyl', y: 352, r: 22.5, h: 4, c: 0x404850, glass: 1 }); add(C, 3, { t: 'sph', y: 553, r: 1, c: 0xff3030, emis: 0xff2020 }); }
  { // Space Needle: three pairs of legs, the halo, the saucer's glass band
    const N = L('space-needle'); hide(N, 0);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 2 * Math.PI; for (const da of [-0.2, 0.2]) add(N, 0, { t: 'beam', a: [Math.cos(a + da) * 18, 0, Math.sin(a + da) * 18], b: [Math.cos(a) * 4.5, 150, Math.sin(a) * 4.5], w: 1.6, c: 0xe8e8e8 }); }
    add(N, 0, { t: 'torus', y: 60, R: 10, r: 0.6, rx: Math.PI / 2, c: 0xe8e8e8 }, { t: 'cyl', y: 140, r: 3.5, h: 20, c: 0xd8d8d8 }); add(N, 1, { t: 'cyl', y: 155, r: 20.3, h: 4, c: 0x50606c, glass: 1 }); add(N, 2, { t: 'sph', y: 184, r: 0.8, c: 0xffffff, emis: 0xffffff });
  }
  { const W = L('washington'); add(W, 2, { t: 'sph', y: 169, r: 0.4, c: 0xd0d0d0 }); }
  { // the Capitol: windowed wings, the east and west colonnades, 36 columns round the drum, a ribbed iron dome, the statue on top
    const C = L('capitol'), w = 0xf6f2ea, rect = (x, hw, hd) => [[x - hw, -hd], [x + hw, -hd], [x + hw, hd], [x - hw, hd]];
    for (const [k, x, hw, hd, top] of [[0, 0, 54, 37, 24], [1, -80, 23, 41, 21], [2, 80, 23, 41, 21]]) {
      add(C, k, { t: 'facade', fp: rect(x, hw, hd), y0: 2.5, y1: top, step: 7.2, width: 4.6, c: 0x4b5258 }, { t: 'box', x, y: top + 1.2, w: hw * 2 + 1.6, h: 1, d: hd * 2 + 1.6, c: w }, { t: 'box', x, y: 2.1, w: hw * 2 + 1, h: 0.7, d: hd * 2 + 1, c: w });
      for (const e of [-1, 1]) { const half = k ? 17 : 24; for (let c = -half; c <= half; c += k ? 3.4 : 3.7) add(C, k, { t: 'cyl', x: x + c, y: 14, z: e * (hd + 4), r: 0.62, h: 17, seg: 10, c: w }); add(C, k, { t: 'box', x, y: 23.6, z: e * (hd + 2.4), w: half * 2 + 3, h: 2.4, d: 5.4, c: w }, { t: 'box', x, y: 2.7, z: e * (hd + 3.5), w: half * 2 + 4, h: 5.4, d: 8, c: 0xe2ddd2 }, { t: 'cyl', x, y: 26.6, z: e * (hd + 2.4), r: half * 0.62, r2: 0.1, h: 3.6, seg: 4, sy: 1, ry: Math.PI / 4, c: w });
        for (let q = 0; q < 6; q++) add(C, k, { t: 'box', x, y: 5 - q * 0.85, z: e * (hd + 8 + q * 1.1), w: half * 1.7, h: 0.85, d: 1.3, c: 0xd8d3c8 }); } }
    for (let q = 0; q < 36; q++) { const a = q / 36 * 6.28318; add(C, 4, { t: 'cyl', x: Math.cos(a) * 19, y: 43.5, z: Math.sin(a) * 19, r: 0.5, h: 13, seg: 8, c: w }); } add(C, 4, { t: 'cyl', y: 51, r: 19.9, h: 1.6, c: w });
    for (let q = 0; q < 24; q++) { const a = (q + 0.5) / 24 * 6.28318; add(C, 5, { t: 'box', x: Math.cos(a) * 14.5, y: 56, z: Math.sin(a) * 14.5, w: 0.3, h: 4.6, d: 1.7, ry: -a, c: 0x3d444a }); }
    for (let q = 0; q < 24; q++) { const a = q / 24 * 6.28318; for (let h = 0; h < 4; h++) { const t0 = h / 4 * 1.38, t1 = (h + 1) / 4 * 1.38, P = (t) => [Math.cos(a) * 14.6 * Math.cos(t), 60 + 16.2 * Math.sin(t), Math.sin(a) * 14.6 * Math.cos(t)]; add(C, 6, { t: 'beam', a: P(t0), b: P(t1), w: 0.6, c: 0xffffff }); } }
    for (let q = 0; q < 12; q++) { const a = q / 12 * 6.28318; add(C, 7, { t: 'cyl', x: Math.cos(a) * 3.8, y: 79.5, z: Math.sin(a) * 3.8, r: 0.25, h: 6, seg: 6, c: w }); } add(C, 7, { t: 'sph', y: 82.6, r: 3.6, theta: Math.PI / 2, sy: 0.5, c: w });
  }
  { // Gateway Arch: one smooth stainless curve (the real shape is a weighted catenary)
    const A = L('gateway-arch'); hide(A, ...A.parts.map((_, i) => i)); const pts = []; for (let i = 0; i <= 24; i++) { const x = -96 + i * 8; pts.push([x, 192 - 192 * Math.pow(Math.abs(x) / 96, 1.9)]); }
    for (let i = 0; i < 24; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], mid = (x0 + x1) / 2, w = 16 - 11 * (1 - Math.abs(mid) / 96), k = Math.abs(mid) > 72 ? (mid < 0 ? 0 : 4) : Math.abs(mid) > 50 ? (mid < 0 ? 1 : 5) : Math.abs(mid) > 30 ? (mid < 0 ? 2 : 6) : Math.abs(mid) > 12 ? (mid < 0 ? 3 : 7) : 8; add(A, k, { t: 'beam', a: [x0, y0, 0], b: [x1, y1, 0], w, w2: 16 - 11 * (1 - Math.abs(x1) / 96), c: 0xc8ccd0, metal: 1 }); }
  }
  { const A = L('arc-triomphe'); add(A, 2, { t: 'box', y: 47, w: 47, h: 2, d: 24, c: 0xc8b894 }, { t: 'box', y: 33, w: 46, h: 1.4, d: 23, c: 0xc8b894 }); }
  { // Colosseum: arches all around the outer wall, three rows where it still stands
    const C = L('colosseum'), dark = 0x3c342a, trim = 0xd8c9a8; C.parts.forEach((p, k) => { if (p.s !== 'box' || p.w > 14.6 && p.d > 20) return; const t = Math.atan2(p.z / 75, p.x / 91), L2 = Math.hypot(Math.cos(t) / 91, Math.sin(t) / 75) || 1, nx = Math.cos(t) / 91 / L2, nz = Math.sin(t) / 75 / L2, ry = -(p.rot || 0), lo = p.y0 < 1;
      for (const o of [-0.25, 0.25]) { const x = p.x - nz * o * p.w, z = p.z + nx * o * p.w; // two arched bays to a block: eighty round the whole ring, three storeys of arches and an attic with small windows
        if (lo) for (const y of [0.4, 10.8, 20.8]) add(C, k, { t: 'box', x: x + nx * 3.75, y: y + 3, z: z + nz * 3.75, w: p.w * 0.29, h: 6, d: 0.9, ry, c: dark }, { t: 'cyl', x: x + nx * 3.75, y: y + 6, z: z + nz * 3.75, r: p.w * 0.145, h: 0.9, seg: 14, rx: Math.PI / 2, rz: Math.atan2(nx, nz) * -1, c: dark });
        else add(C, k, { t: 'box', x: x + nx * 3.75, y: 39, z: z + nz * 3.75, w: 1.5, h: 2, d: 0.9, ry, c: dark });
        const px = p.x - nz * (o + 0.25) * p.w, pz = p.z + nx * (o + 0.25) * p.w; add(C, k, { t: 'cyl', x: px + nx * 4.1, y: (p.y0 + p.y1) / 2, z: pz + nz * 4.1, r: 0.55, h: p.y1 - p.y0, seg: 8, c: trim }); }
      for (const y of lo ? [9.6, 19.8, 29.8] : [47.4]) add(C, k, { t: 'box', x: p.x + nx * 4.1, y, z: p.z + nz * 4.1, w: p.w * 1.03, h: 0.9, d: 1.5, ry, c: trim }); });
  }
  { const P = L('pisa'); P.parts.forEach((p, k) => { if (k > 0 && k < 7) add(P, k, { t: 'torus', x: p.x, z: p.z, y: p.y1, R: 7.9, r: 0.5, rx: Math.PI / 2, c: 0xe4e0d4 }); }); add(P, 7, { t: 'cyl', x: 0, z: 3.5, y: 57, r: 4, h: 2, c: 0xd8d4c8 }); }
  { // Taj Mahal: arched iwans on each face, four small domed kiosks, the pointed onion profile of the dome
    const T = L('taj'); hide(T, 3);
    add(T, 3, { t: 'lathe', y: 45, pts: [[0, 0], [15, 0], [17.5, 6], [17.2, 14], [13, 22], [6, 26.5], [1.2, 28], [0, 28.2]], c: 0xf6f2ea });
    for (const [x, z, ry] of [[0, 28.6, 0], [0, -28.6, 0], [28.6, 0, Math.PI / 2], [-28.6, 0, Math.PI / 2]]) add(T, 1, { t: 'box', x, y: 20, z, w: 17, h: 24, d: 0.8, ry, c: 0xcfc8bc });
    for (const [sx, sz] of corners) add(T, 1, { t: 'cyl', x: sx * 21, y: 37.5, z: sz * 21, r: 3, h: 5, c: 0xf2eee6 }, { t: 'sph', x: sx * 21, y: 40, z: sz * 21, r: 3, theta: Math.PI / 2, c: 0xf6f2ea });
    for (const k of [5, 6, 7, 8]) { const p = T.parts[k]; if (p) add(T, k, { t: 'sph', x: p.x, y: 48.5, z: p.z, r: 3, theta: Math.PI / 2, c: 0xf6f2ea }); }
  }
  { const S = L('st-peters'); for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * Math.PI; add(S, 2, { t: 'box', x: -34 + Math.cos(a) * 16, y: 99, z: Math.sin(a) * 16, w: 1, h: 30, d: 1, ry: -a, rz: 0, c: 0xc8c8b8 }); } }
  { const S = L('st-peters'), w = 0xe2d8c0; add(S, 0, { t: 'facade', fp: [[-95, -56], [95, -56], [95, 56], [-95, 56]], y0: 3, y1: 44, step: 13, width: 7.5, c: 0x6a6252 }, { t: 'box', y: 45.5, w: 192, h: 2, d: 114, c: w }); for (let q = -5; q <= 5; q++) add(S, 0, { t: 'cyl', x: 96.5, y: 17, z: q * 10.4, r: 1.4, h: 28, c: w }, { t: 'box', x: 96, y: 49, z: q * 10.4, w: 1.4, h: 5.4, d: 1.4, c: w }); add(S, 0, { t: 'box', x: 97, y: 33, w: 4, h: 4.4, d: 114, c: w });
    for (let q = 0; q < 16; q++) { const a = (q + 0.5) / 16 * 6.28318; for (const o of [-0.06, 0.06]) add(S, 1, { t: 'cyl', x: -34 + Math.cos(a + o) * 25.4, y: 58, z: Math.sin(a + o) * 25.4, r: 0.9, h: 18, seg: 10, c: w }); } add(S, 1, { t: 'cyl', x: -34, y: 68.6, r: 26.4, h: 2.4, c: w }); for (const z of [-30, 30]) add(S, 0, { t: 'cyl', x: 4, y: 50, z, r: 9, h: 10, c: w }, { t: 'sph', x: 4, y: 55, z, r: 8.6, theta: Math.PI / 2, c: 0x8f9aa0 }); add(S, 3, { t: 'sph', x: -34, y: 136, r: 1.3, c: 0xc8a040 }); }
  { // St Basil's: true onion domes, each striped in its own colour
    const S = L("st-basils"); S.parts.forEach((p, k) => { if (p.s !== 'dome') return; hide(S, k); add(S, k, { t: 'lathe', x: p.x, z: p.z, y: p.y0, pts: [[0, 0], [3.6, 0], [5.4, 2.6], [5.2, 5.4], [3.2, 8.2], [1, 10.4], [0.3, 11.6], [0, 12]], c: p.c, seg: 16 }, { t: 'cyl', x: p.x, z: p.z, y: p.y0 + 13.2, r: 0.12, h: 2.4, c: 0xd8b048 }); });
    add(S, 1, { t: 'sph', y: 47.5, r: 1.2, c: 0xd8b048 });
  }
  { // Sydney Opera House: shells as tilted sails, not domes
    const O = L('opera-house'); O.parts.forEach((p, k) => { if (p.s !== 'dome') return; hide(O, k); const h = p.y1 - p.y0; add(O, k, { t: 'sph', x: p.x, z: p.z + p.r * 0.3, y: p.y0, r: p.r, phi: Math.PI, theta: Math.PI / 2, sy: h / p.r, ry: Math.PI / 2, rx: -0.35, c: 0xf4f2ea }); });
  }
  { // Petronas Towers: the eight-pointed star plan (two squares turned 45°), steel and glass
    const P = L('petronas'); P.parts.forEach((p, k) => { if (p.s !== 'cyl' || p.r2 < 1) return; hide(P, k); for (const ry of [0, Math.PI / 4]) add(P, k, { t: 'box', x: p.x, y: (p.y0 + p.y1) / 2, w: p.r * 1.45, h: p.y1 - p.y0, d: p.r * 1.45, ry, c: 0xb8c2cc, metal: 1 }); });
    add(P, 0, { t: 'box', y: 172, w: 30, h: 5, d: 5, c: 0x8a949c, metal: 1 }); // the skybridge
  }
  for (const id of ['golden-gate-n', 'golden-gate-s']) { const G = L(id); for (const y of [70, 140, 200, 224]) add(G, 0, { t: 'box', x: 14, y, w: 18, h: y > 220 ? 6 : 5, d: 6, c: 0xc0362c }); }
  { const T = L('tower-bridge'); add(T, 0, { t: 'box', y: 44, z: 0, w: 4, h: 3, d: 100, c: 0x5a6a80 }); for (const z of [-60, 60]) for (const [sx, sz] of corners) add(T, z < 0 ? 1 : 3, { t: 'cyl', x: sx * 8.5, y: 60, z: z + sz * 8.5, r: 1.2, r2: 0.2, h: 10, c: 0x5a6a70 }); }
  { // Angkor Wat: towers shaped like lotus buds
    const A = L('angkor'); A.parts.forEach((p, k) => { if (p.s !== 'cyl' || p.r2 > 1) return; hide(A, k); const h = p.y1 - p.y0, r = p.r; add(A, k, { t: 'lathe', x: p.x, z: p.z, y: p.y0, pts: [[0, 0], [r, 0], [r * 1.05, h * 0.25], [r * 0.9, h * 0.55], [r * 0.5, h * 0.82], [r * 0.12, h * 0.97], [0, h]], seg: 8, c: p.c }); });
  }
  { const C = L('chichen-itza'); for (const [x, z, ry] of [[0, 25, 0], [0, -25, 0], [25, 0, Math.PI / 2], [-25, 0, Math.PI / 2]]) add(C, 0, { t: 'box', x: x * 0.55, y: 12, z: z * 0.55, w: 9, h: 3, d: 28, rx: 0.78, ry, c: 0xa89a7c }); }
  { const M = L('moai'); M.parts.forEach((p, k) => { if (k === 0) return; add(M, k, { t: 'box', x: p.x, y: 10.6, z: p.z - 0.2, w: 2.9, h: 3, d: 2.4, c: 0x7a6e62 }, { t: 'box', x: p.x, y: 9.8, z: p.z - 1.3, w: 0.7, h: 2.2, d: 0.6, c: 0x6e6256 }); if (k % 3 === 1) add(M, k, { t: 'cyl', x: p.x, y: 12.8, z: p.z, r: 1.3, h: 1.6, c: 0x9c4a34 }); }); }
  { const S = L('sagrada'); for (const k of [2, 3, 4, 5, 6, 7, 8, 9]) { const p = S.parts[k]; if (p) add(S, k, { t: 'sph', x: p.x, z: p.z, y: p.y1, r: 1.6, c: 0xd84a30 }); } add(S, 1, { t: 'box', y: 176, w: 1.5, h: 14, d: 1.5, c: 0xf0f0f0, emis: 0xffffff }, { t: 'box', y: 178, w: 9, h: 1.5, d: 1.5, c: 0xf0f0f0, emis: 0xffffff }); }
}
