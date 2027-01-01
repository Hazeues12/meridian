// The hero's body, sculpted from distance fields: muscles, hands, a face and hair as smooth closed surfaces instead of separate lumps.
// Everything is in metres; front is -z, up is +y. sculpt(name) gives { pos, nor, idx } ready for a BufferGeometry. No three.js here, so it can be tested alone.
const { hypot, min, max, abs, sqrt, sin } = Math;
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { const X = x - cx, Y = y - cy, Z = z - cz, a = hypot(X / rx, Y / ry, Z / rz), b = hypot(X / (rx * rx), Y / (ry * ry), Z / (rz * rz)); return b < 1e-9 ? -min(rx, ry, rz) : (a * (a - 1)) / b; };
const cap = (x, y, z, ax, ay, az, bx, by, bz, r, r2 = r) => { const X = x - ax, Y = y - ay, Z = z - az, U = bx - ax, V = by - ay, W = bz - az, h = max(0, min(1, (X * U + Y * V + Z * W) / (U * U + V * V + W * W))); return hypot(X - U * h, Y - V * h, Z - W * h) - (r + (r2 - r) * h); };

export function torso(X, y, z) {
  const x = abs(X);
  let d = ell(x, y, z, 0, 0.37, 0.005, 0.235, 0.27, 0.15);                       // rib cage
  d = smin(d, ell(x, y, z, 0, 0.12, 0.0, 0.16, 0.2, 0.112), 0.09);               // waist
  d = smin(d, ell(x, y, z, 0, -0.035, 0.005, 0.185, 0.12, 0.128), 0.08);         // pelvis
  d = smin(d, ell(x, y, z, 0.085, -0.1, 0.055, 0.092, 0.095, 0.088), 0.03);      // glutes
  d = smin(d, ell(x, y, z, 0.17, 0.33, 0.055, 0.095, 0.19, 0.08), 0.05);         // lats
  d = smin(d, cap(x, y, z, 0.12, 0.5, 0.02, 0.275, 0.527, 0.012, 0.09, 0.078), 0.05); // shoulder girdle
  d = smin(d, cap(x, y, z, 0.03, 0.66, 0.03, 0.23, 0.565, 0.03, 0.045, 0.045), 0.05); // trapezius
  d = smin(d, ell(x, y, z, 0.106, 0.432, -0.078, 0.128, 0.082, 0.062), 0.034);    // pectorals
  for (let i = 0; i < 3; i++) d = smin(d, ell(x, y, z, 0.043, 0.262 - i * 0.078, -0.107 + i * 0.006, 0.044, 0.039, 0.028), 0.011); // abdominals
  d = smin(d, ell(x, y, z, 0.135, 0.14, -0.045, 0.04, 0.13, 0.06), 0.03);        // obliques
  d = smax(d, -cap(x, y, z, 0, 0.1, 0.165, 0, 0.5, 0.192, 0.028), 0.05);         // furrow of the spine
  d = smin(d, cap(x, y, z, 0, 0.55, 0.02, 0, 0.74, 0.004, 0.068, 0.062), 0.05);  // neck
  d = smin(d, cap(x, y, z, 0.012, 0.6, -0.045, 0.055, 0.73, 0.0, 0.012), 0.03);  // neck tendons
  const b = abs(y - 0.005) - 0.026; if (b < 0.02) d = smin(d, max(d - 0.013, b), 0.006); // belt
  const u = hypot(x, y - 0.005) - 0.036; return min(d, max(max(u, d - 0.021), -z - 0.3)); // buckle (front and back)
}
/** The second body: narrower shoulders and waist, wider hips. */
export function torsoB(X, y, z) {
  const x = abs(X);
  let d = ell(x, y, z, 0, 0.38, 0.008, 0.185, 0.25, 0.122);
  d = smin(d, ell(x, y, z, 0, 0.15, 0.004, 0.128, 0.18, 0.098), 0.08);
  d = smin(d, ell(x, y, z, 0, -0.045, 0.008, 0.19, 0.125, 0.125), 0.09);
  d = smin(d, ell(x, y, z, 0.085, -0.1, 0.055, 0.092, 0.095, 0.09), 0.03);
  d = smin(d, ell(x, y, z, 0.125, 0.33, 0.05, 0.072, 0.17, 0.066), 0.05);
  d = smin(d, cap(x, y, z, 0.1, 0.512, 0.018, 0.245, 0.527, 0.012, 0.074, 0.062), 0.05);
  d = smin(d, cap(x, y, z, 0.03, 0.655, 0.028, 0.2, 0.565, 0.026, 0.036, 0.034), 0.05);
  d = smin(d, ell(x, y, z, 0.076, 0.402, -0.088, 0.086, 0.08, 0.07), 0.035);
  for (let i = 0; i < 3; i++) d = smin(d, ell(x, y, z, 0.034, 0.25 - i * 0.075, -0.086 + i * 0.002, 0.036, 0.038, 0.022), 0.014);
  d = smax(d, -cap(x, y, z, 0, 0.1, 0.143, 0, 0.5, 0.16, 0.024), 0.05);
  d = smin(d, cap(x, y, z, 0, 0.55, 0.018, 0, 0.74, 0.004, 0.056, 0.05), 0.045);
  const b = abs(y - 0.005) - 0.022; if (b < 0.02) d = smin(d, max(d - 0.012, b), 0.006);
  const u = hypot(x, y - 0.005) - 0.032; return min(d, max(max(u, d - 0.019), -z - 0.3));
}
/** Upper arm, forearm and gloved hand from the shoulder pivot; sx −1 left, +1 right. */
export function arm(X, y, z, sx = 1) {
  const x = X * sx; // outward is +x
  let d = ell(x, y, z, -0.012, -0.03, 0, 0.08, 0.118, 0.086);                    // deltoid
  d = smin(d, ell(x, y, z, 0, -0.17, -0.026, 0.056, 0.105, 0.052), 0.03);        // biceps
  d = smin(d, ell(x, y, z, 0.004, -0.17, 0.026, 0.056, 0.125, 0.05), 0.03);      // triceps
  d = smin(d, ell(x, y, z, 0, -0.32, 0.004, 0.044, 0.06, 0.046), 0.05);          // elbow
  d = smin(d, ell(x, y, z, 0.006, -0.395, -0.004, 0.054, 0.1, 0.05), 0.04);      // forearm
  d = smin(d, cap(x, y, z, 0, -0.4, 0, 0, -0.57, 0, 0.042, 0.03), 0.03);
  if (y < -0.44) { d = smin(d, max(d - 0.007, y + 0.478), 0.006); }              // glove, thicker than the sleeve
  d = smin(d, ell(x, y, z, 0, -0.615, -0.002, 0.024, 0.05, 0.044), 0.022);       // palm
  for (let i = 0; i < 4; i++) { const fz = -0.034 + i * 0.0215, l = [0.92, 1, 0.96, 0.82][i]; // fingers, loosely curled into the palm
    let f = cap(x, y, z, 0.004, -0.648, fz, -0.004, -0.648 - 0.04 * l, fz, 0.0122, 0.0112); f = min(f, cap(x, y, z, -0.004, -0.648 - 0.04 * l, fz, -0.034, -0.655 - 0.036 * l, fz, 0.0112, 0.0098)); d = smin(d, f, 0.006); }
  let t = cap(x, y, z, -0.006, -0.592, -0.036, -0.016, -0.632, -0.062, 0.0145, 0.0125); t = min(t, cap(x, y, z, -0.016, -0.632, -0.062, -0.028, -0.664, -0.052, 0.0125, 0.0105)); return smin(d, t, 0.012); // thumb
}
/** Thigh, shin and boot from the hip pivot. */
export function leg(X, y, z, sx = 1) {
  const x = X * sx;
  let d = ell(x, y, z, 0, -0.03, 0.004, 0.098, 0.11, 0.105);                     // hip
  d = smin(d, ell(x, y, z, 0.004, -0.18, -0.002, 0.09, 0.23, 0.094), 0.05);      // thigh
  d = smin(d, ell(x, y, z, 0.026, -0.22, -0.042, 0.052, 0.17, 0.052), 0.02);     // outer quadriceps
  d = smin(d, ell(x, y, z, -0.026, -0.27, -0.038, 0.044, 0.115, 0.05), 0.02);    // inner quadriceps
  d = smin(d, ell(x, y, z, 0, -0.22, 0.045, 0.06, 0.17, 0.045), 0.03);           // hamstrings
  d = smin(d, ell(x, y, z, 0, -0.42, -0.012, 0.052, 0.065, 0.056), 0.05);        // knee
  d = smin(d, ell(x, y, z, 0.016, -0.54, 0.03, 0.042, 0.115, 0.048), 0.03);      // calf, outer
  d = smin(d, ell(x, y, z, -0.018, -0.555, 0.028, 0.04, 0.115, 0.046), 0.02);    // calf, inner
  d = smin(d, cap(x, y, z, 0, -0.45, -0.008, 0, -0.84, 0.014, 0.046, 0.036), 0.03);
  d = smin(d, ell(x, y, z, 0, -0.875, 0.035, 0.041, 0.045, 0.047), 0.03);        // heel
  d = smin(d, cap(x, y, z, 0, -0.862, 0.01, 0.006, -0.9, -0.125, 0.04, 0.03), 0.03); // instep and toes
  d = smin(d, ell(x, y, z, 0.006, -0.9, -0.11, 0.046, 0.032, 0.06), 0.03);
  if (y < -0.57) d = smin(d, max(d - 0.009, y + 0.612 + z * 0.12), 0.007);       // boot
  if (y < -0.86) d = min(d, max(d - 0.006, y + 0.9));                            // sole
  return max(d, -y - 0.92);
}
// The head is modelled at life size around the eyes and set 15% larger (heroic, and it reads from the chase camera).
export const HEAD = { y: 0.835, z: -0.004, k: 1.15 };
const skull = (x, y, z) => ell(x, y, z, 0, 0.03, 0.015, 0.077, 0.09, 0.097);
export function face(X, y, z, b = 0) { // b 1: softer jaw and brow, slimmer neck
  const x = abs(X);
  let d = skull(x, y, z);
  d = smin(d, ell(x, y, z, 0, -0.036, -0.018, 0.063, 0.082, 0.069), 0.03);
  d = smin(d, cap(x, y, z, 0.05 - b * 0.007, -0.05, 0.008, 0.02 - b * 0.006, -0.103 + b * 0.004, -0.058, 0.018 - b * 0.003, 0.016 - b * 0.002), 0.03); // jaw
  d = smin(d, ell(x, y, z, 0.007, -0.107, -0.069, 0.017, 0.014, 0.015), 0.016);  // chin
  d = smin(d, ell(x, y, z, 0.044, -0.02, -0.057, 0.02, 0.014, 0.022), 0.024);    // cheekbones
  d = smin(d, cap(x, y, z, 0.008, 0.0185, -0.0825, 0.044, 0.0205, -0.066, 0.0085 - b * 0.003, 0.007 - b * 0.002), 0.014); // brow
  d = smax(d, -ell(x, y, z, 0.031, 0.0, -0.0945, 0.0195, 0.0088, 0.02), 0.007);  // eye sockets
  d = min(d, hypot(x - 0.0305, y, z + 0.0675) - 0.0128);                         // eyes
  d = smin(d, cap(x, y, z, 0, 0.012, -0.08, 0, -0.03 + b * 0.002, -0.1 + b * 0.003, 0.0065 - b * 0.001, 0.0095 - b * 0.0022), 0.009); // nose
  d = smin(d, ell(x, y, z, 0.0095, -0.034, -0.09, 0.008, 0.0065, 0.01), 0.006);
  d = smin(d, ell(x, y, z, 0.006, -0.0635, -0.0835, 0.017, 0.0052, 0.0085), 0.006); // lips
  d = smin(d, ell(x, y, z, 0, -0.0745, -0.081, 0.017, 0.006, 0.0095), 0.006);
  d = smax(d, -cap(x, y, z, 0, -0.0692, -0.095, 0.021, -0.0685, -0.086, 0.0022), 0.004);
  const e = ell(x, y, z + (y + 0.005) * 0.25, 0.079, -0.006, 0.014, 0.0085, 0.031, 0.019); // ears
  d = smin(d, smax(e, -ell(x, y, z, 0.09, -0.004, 0.01, 0.008, 0.019, 0.01), 0.004), 0.006);
  return smin(d, cap(x, y, z, 0, -0.06, 0.02, 0, -0.16, 0.015, 0.057 - b * 0.011, 0.056 - b * 0.011), 0.02); // top of the neck
}
export function hair(x, y, z) {
  const a = abs(x), strand = 0.0016 * sin(x * 330 + z * 60 + y * 25) + 0.0022 * sin(x * 140 - z * 45);
  let d = skull(a, y, z) - 0.0105 - strand;
  d = smin(d, ell(x, y, z, 0.008, 0.102, -0.052, 0.056, 0.024, 0.044) - strand, 0.03); // swept-up front
  d = smin(d, ell(x, y, z, 0, 0.09, 0.02, 0.066, 0.036, 0.075) - strand, 0.03);
  const line = z < -0.03 ? 0.066 - a * 0.25 + (z + 0.03) * 0.1 : z < 0.035 ? 0.066 - a * 0.25 - ((z + 0.03) / 0.065) * (0.036 + a * 0.35) : -0.012 - a * 0.1 - (z - 0.035) * 0.75; // hairline: forehead, over the ear, nape
  d = smax(d, line - y, 0.008);
  return smin(d, ell(a, y, z, 0.0665, 0.022, -0.012, 0.0105, 0.036, 0.016), 0.012); // sideburns
}
/** Close-cropped. */
export function crop(x, y, z) {
  const a = abs(x), s = 0.0009 * sin(x * 500 + z * 210) * sin(z * 460 - y * 180);
  let d = min(skull(a, y, z) - 0.0052 - s, 9); const line = z < -0.03 ? 0.062 - a * 0.22 : z < 0.035 ? 0.062 - a * 0.22 - ((z + 0.03) / 0.065) * (0.034 + a * 0.35) : -0.012 - a * 0.1 - (z - 0.035) * 0.75;
  d = smax(d, line - y, 0.006); return smin(d, ell(a, y, z, 0.0665, 0.022, -0.012, 0.0095, 0.03, 0.015), 0.012);
}
/** Down past the collar, swept off the forehead. */
export function long(x, y, z) {
  const a = abs(x), strand = 0.0022 * sin(x * 260 + z * 40 + y * 30) + 0.002 * sin(x * 110 - z * 60 + y * 40);
  let d = skull(a, y, z) - 0.013 - strand; d = smin(d, ell(x, y, z, 0.012, 0.1, -0.048, 0.058, 0.022, 0.044) - strand, 0.03);
  const line = z < -0.02 ? 0.066 - a * 0.42 : z < 0.02 ? 0.066 - a * 0.42 - ((z + 0.02) / 0.04) * 0.09 : -0.2; d = smax(d, line - y, 0.01);
  const fall = smin(cap(a, y, z, 0.03, 0.03, 0.07, 0.036, -0.15, 0.072, 0.046, 0.028), cap(a, y, z, 0.075, 0.03, 0.02, 0.07, -0.13, 0.045, 0.018, 0.015), 0.035) - strand * 1.4; return smin(d, fall, 0.025);
}
/** Standing on end. */
export function spiky(x, y, z) {
  let d = hair(x, y, z) + 0.003; const S = [[0, 0.1, -0.06, 0.006, 0.166, -0.09], [0.035, 0.1, -0.045, 0.06, 0.158, -0.07], [-0.035, 0.1, -0.045, -0.055, 0.162, -0.066], [0.012, 0.115, 0, 0.012, 0.187, 0.004], [0.045, 0.1, 0.01, 0.082, 0.152, 0.02], [-0.045, 0.1, 0.01, -0.082, 0.154, 0.016], [0.0, 0.1, 0.055, -0.006, 0.165, 0.092], [0.045, 0.075, 0.065, 0.072, 0.118, 0.115], [-0.045, 0.075, 0.065, -0.07, 0.12, 0.112], [0, 0.04, 0.095, 0, 0.062, 0.15]];
  for (const [ax, ay, az, bx, by, bz] of S) d = smin(d, cap(x, y, z, ax, ay, az, bx, by, bz, 0.03, 0.002), 0.012); return d;
}

/** Surface nets over a box: one vertex a cell the surface passes through, normals from the field itself. Skips empty blocks. */
export function mesh(f, lo, hi, h) { const it = meshSteps(f, lo, hi, h); let r; do r = it.next(); while (!r.done); return r.value; }
/** The same in small steps, for doing it between frames. */
export function* meshSteps(f, lo, hi, h) {
  const B = 4, n = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / h / B) * B), [nx, ny, nz] = n, sx = nx + 1, sy = ny + 1, F = new Float32Array(sx * sy * (nz + 1)).fill(2);
  const at = (i, j, k) => i + sx * (j + sy * k), R = h * B * 0.87 + h * 2;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) { yield; for (let i = 0; i < nx; i += B) {
    const c = f(lo[0] + (i + B / 2) * h, lo[1] + (j + B / 2) * h, lo[2] + (k + B / 2) * h), far = abs(c) > R * 1.7;
    for (let w = 0; w <= B; w++) for (let v = 0; v <= B; v++) for (let u = 0; u <= B; u++) { const q = at(i + u, j + v, k + w); if (far) { if (F[q] === 2) F[q] = c < 0 ? -1 : 1; } else if (abs(F[q]) >= 1) F[q] = f(lo[0] + (i + u) * h, lo[1] + (j + v) * h, lo[2] + (k + w) * h); }
  } }
  const pos = [], nor = [], idx = [], cell = new Int32Array(sx * sy * (nz + 1)).fill(-1), E = [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1]];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) { if (!(j & 7)) yield; for (let i = 0; i < nx; i++) {
    let X = 0, Y = 0, Z = 0, m = 0;
    for (const [a, b, c, d, e, g] of E) { const p = F[at(i + a, j + b, k + c)], q = F[at(i + d, j + e, k + g)]; if (p < 0 === q < 0) continue; const t = p / (p - q); X += a + (d - a) * t; Y += b + (e - b) * t; Z += c + (g - c) * t; m++; }
    if (!m) continue;
    let x = lo[0] + (i + X / m) * h, y = lo[1] + (j + Y / m) * h, z = lo[2] + (k + Z / m) * h; const e = h * 0.35, c0 = f(x, y, z), gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = hypot(gx, gy, gz) || 1, d = max(-h * 0.5, min(h * 0.5, c0)) * 0.9; x -= (gx / l) * d; y -= (gy / l) * d; z -= (gz / l) * d; // onto the surface
    cell[at(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(gx / l, gy / l, gz / l);
  } }
  const quad = (a, b, c, d, flip) => { if (min(a, b, c, d) < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) {
    const v = F[at(i, j, k)] < 0;
    if (v !== F[at(i + 1, j, k)] < 0) quad(cell[at(i, j - 1, k - 1)], cell[at(i, j, k - 1)], cell[at(i, j, k)], cell[at(i, j - 1, k)], !v);
    if (v !== F[at(i, j + 1, k)] < 0) quad(cell[at(i - 1, j, k - 1)], cell[at(i - 1, j, k)], cell[at(i, j, k)], cell[at(i, j, k - 1)], !v);
    if (v !== F[at(i, j, k + 1)] < 0) quad(cell[at(i - 1, j - 1, k)], cell[at(i, j - 1, k)], cell[at(i, j, k)], cell[at(i - 1, j, k)], !v);
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint16Array(idx) };
}
const BOX = {
  torso: [torso, [-0.42, -0.24, -0.24], [0.42, 0.83, 0.24], 0.0135],
  arm: [arm, [-0.12, -0.74, -0.125], [0.125, 0.12, 0.125], 0.0085],
  leg: [leg, [-0.12, -0.94, -0.2], [0.125, 0.1, 0.13], 0.0115],
  face: [face, [-0.1, -0.24, -0.125], [0.1, 0.13, 0.125], 0.0047],
  torsoB: [torsoB, [-0.36, -0.24, -0.22], [0.36, 0.83, 0.24], 0.0135],
  faceB: [(x, y, z) => face(x, y, z, 1), [-0.1, -0.24, -0.125], [0.1, 0.13, 0.125], 0.0047],
  hair: [hair, [-0.105, -0.07, -0.125], [0.105, 0.15, 0.14], 0.0058],
  crop: [crop, [-0.1, -0.08, -0.115], [0.1, 0.14, 0.135], 0.0056],
  long: [long, [-0.12, -0.21, -0.125], [0.12, 0.15, 0.15], 0.0066],
  spiky: [spiky, [-0.12, -0.07, -0.13], [0.12, 0.21, 0.175], 0.0064],
};
const made = new Map();
/** Whether a shape is ready, and the steps that make it (the last one keeps it). */
export const sculpted = (name, detail = 1) => made.has(name + detail);
export function* sculptSteps(name, detail = 1) { const [f, lo, hi, h] = BOX[name]; const s = yield* meshSteps(f, lo, hi, h / detail); made.set(name + detail, s); return s; }
/** detail 1 full, below 1 coarser (phones). Shapes are made once and shared. */
export function sculpt(name, detail = 1) { const key = name + detail; if (!made.has(key)) { const [f, lo, hi, h] = BOX[name]; made.set(key, mesh(f, lo, hi, h / detail)); } return made.get(key); }
