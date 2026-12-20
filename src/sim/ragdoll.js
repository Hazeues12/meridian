// Ragdolls: a struck person goes limp. Eleven particles (head, neck, pelvis, shoulders, hands, hips, feet) joined by
// bone-length constraints, integrated with Verlet (gravity 9.81, air drag), with ground friction and building contact.
// Pure (no THREE). Positions in metres; a standing person is ~1.72 m tall with feet at y = 0.
const G = 9.81;
export const J = { head: 0, neck: 1, pelvis: 2, shL: 3, shR: 4, handL: 5, handR: 6, hipL: 7, hipR: 8, footL: 9, footR: 10 };
// standing pose, person-local: x right, y up, z forward (-z faces the heading)
const POSE = [[0, 1.6, 0], [0, 1.45, 0], [0, 0.93, 0], [-0.23, 1.42, 0], [0.23, 1.42, 0], [-0.25, 0.82, 0], [0.25, 0.82, 0], [-0.09, 0.9, 0], [0.09, 0.9, 0], [-0.1, 0.05, 0], [0.1, 0.05, 0]];
const BONES = [[0, 1], [1, 2], [1, 3], [1, 4], [3, 4], [2, 7], [2, 8], [7, 8], [3, 7], [4, 8], [3, 8], [4, 7], [0, 2], [3, 5], [4, 6], [7, 9], [8, 10], [0, 3], [0, 4]];

export class Ragdoll {
  /** x,y,z feet position; hx,hz heading; scale body size; vel [x,y,z] m/s; spin rad/s about a horizontal axis. */
  constructor(x, y, z, hx, hz, scale, vel, rng = Math.random) {
    const rx = -hz, rz = hx; // right of the heading
    this.p = new Float32Array(33); this.o = new Float32Array(33);
    for (let i = 0; i < 11; i++) {
      const [lx, ly, lz] = POSE[i], s = scale;
      const px = x + (rx * lx + hx * -lz) * s, py = y + ly * s, pz = z + (rz * lx + hz * -lz) * s;
      this.p[3 * i] = px; this.p[3 * i + 1] = py; this.p[3 * i + 2] = pz;
      // previous position = position - v*dt, with the top moving faster than the feet (a blow topples a person)
      const k = 0.7 + 0.5 * (ly / 1.6), j = (rng() - 0.5) * 0.6, dt = 1 / 120;
      this.o[3 * i] = px - (vel[0] * k + j) * dt; this.o[3 * i + 1] = py - (vel[1] * (0.6 + 0.4 * k)) * dt; this.o[3 * i + 2] = pz - (vel[2] * k - j) * dt;
    }
    this.len = BONES.map(([a, b]) => Math.hypot(this.p[3 * a] - this.p[3 * b], this.p[3 * a + 1] - this.p[3 * b + 1], this.p[3 * a + 2] - this.p[3 * b + 2]));
    this.rest = 0; this.asleep = false; this.age = 0; this.maxImpact = 0;
  }

  /** env: { groundAt(x,z), buildings (containsAt) } */
  step(dt, env) {
    if (this.asleep) return;
    dt = Math.min(dt, 1 / 30); this.age += dt;
    const P = this.p, O = this.o, h = 1 / 120, n = Math.max(1, Math.min(4, Math.round(dt / h))); // fixed steps keep Verlet velocities consistent
    for (let s = 0; s < n; s++) {
      for (let i = 0; i < 11; i++) {
        const k = 3 * i, vx = (P[k] - O[k]) * 0.995, vy = (P[k + 1] - O[k + 1]) * 0.995, vz = (P[k + 2] - O[k + 2]) * 0.995;
        O[k] = P[k]; O[k + 1] = P[k + 1]; O[k + 2] = P[k + 2];
        P[k] += vx; P[k + 1] += vy - G * h * h; P[k + 2] += vz;
      }
      for (let it = 0; it < 6; it++) {
        for (let b = 0; b < BONES.length; b++) {
          const [a, c] = BONES[b], ka = 3 * a, kc = 3 * c, dx = P[kc] - P[ka], dy = P[kc + 1] - P[ka + 1], dz = P[kc + 2] - P[ka + 2], d = Math.hypot(dx, dy, dz) || 1e-6;
          const f = ((d - this.len[b]) / d) * 0.5; P[ka] += dx * f; P[ka + 1] += dy * f; P[ka + 2] += dz * f; P[kc] -= dx * f; P[kc + 1] -= dy * f; P[kc + 2] -= dz * f;
        }
        for (let i = 0; i < 11; i++) { // ground with friction, buildings as solid
          const k = 3 * i, g = env.groundAt(P[k], P[k + 2]) + 0.06;
          if (P[k + 1] < g) {
            const hit = (O[k + 1] - P[k + 1]) / h; if (hit > this.maxImpact) this.maxImpact = hit;
            P[k + 1] = g; O[k] += (P[k] - O[k]) * 0.35; O[k + 2] += (P[k + 2] - O[k + 2]) * 0.35; // friction: lose a third of the sliding each contact
          }
          if (env.buildings && env.buildings.containsAt(P[k], P[k + 1], P[k + 2]) >= 0) { const hit = Math.hypot(P[k] - O[k], P[k + 2] - O[k + 2]) / h; if (hit > this.maxImpact) this.maxImpact = hit; P[k] = O[k]; P[k + 2] = O[k + 2]; }
        }
      }
    }
    let ke = 0; for (let i = 0; i < 33; i++) { const d = P[i] - O[i]; ke += d * d; }
    if (ke / (dt * dt) < 0.05 && this.age > 1) { this.rest += dt; if (this.rest > 1.2) this.asleep = true; } else this.rest = 0;
  }
  pt(i) { return [this.p[3 * i], this.p[3 * i + 1], this.p[3 * i + 2]]; }
  centre() { return this.pt(J.pelvis); }
}
