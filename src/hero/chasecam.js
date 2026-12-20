// Third-person camera: orbits the hero along the player's aim, widens FOV with speed, never ends up inside terrain or a building.
import { forwardOf } from './flight.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.off = [0, 3, 10];   // smoothed offset from the hero (world axes) — smoothing the offset, not the position, keeps it rigid at Mach speeds
    this.fov = 68; this.dist = 9; this.hit = false; this.ready = false;
  }
  reset() { this.ready = false; }

  /** hero: flight state; aim: {yaw,pitch}; env: {groundAt, buildings, buildingsActive}. */
  update(dt, hero, aim, env) {
    const sp = Math.hypot(hero.vx, hero.vy, hero.vz);
    const fly = hero.mode === 'fly';
    const wantDist = (fly ? 8.5 : 5.5) + clamp(sp, 0, 400) * 0.012;
    const f = forwardOf(aim.yaw, clamp(aim.pitch, -1.35, 1.35));
    const rx = Math.cos(aim.yaw), rz = Math.sin(aim.yaw);
    const shoulder = fly ? 0.9 : 0.7, lift = (fly ? 1.6 : 1.5) + (fly ? 0 : 0.4);
    const want = [-f[0] * wantDist + rx * shoulder, -f[1] * wantDist + lift, -f[2] * wantDist + rz * shoulder];
    if (!this.ready) { this.off = want; this.ready = true; }
    const k = 1 - Math.exp(-(fly ? 14 : 18) * dt);
    for (let i = 0; i < 3; i++) this.off[i] += (want[i] - this.off[i]) * k;
    const hx = hero.x, hy = hero.y + 0.4, hz = hero.z;
    let cx = hx + this.off[0], cy = hy + this.off[1], cz = hz + this.off[2];
    // building collision: pull the camera in along the hero->camera ray
    this.hit = false;
    if (env.buildingsActive && env.buildings) {
      const hit = env.buildings.raycast(hx, hy, hz, cx, cy, cz);
      if (hit) {
        const dx = cx - hx, dy = cy - hy, dz = cz - hz, len = Math.hypot(dx, dy, dz) || 1;
        const t = clamp((Math.hypot(hit.x - hx, hit.y - hy, hit.z - hz) - 0.7) / len, 0.12, 1);
        cx = hx + dx * t; cy = hy + dy * t; cz = hz + dz * t; this.hit = true;
      }
      const top = env.buildings.topAt(cx, cz);
      if (top > -Infinity && env.buildings.containsAt(cx, cy, cz) >= 0) cy = top + 1.2; // camera ended up inside a volume: sit on its roof
    }
    cy = Math.max(cy, env.groundAt(cx, cz) + 1.2);
    this.camera.position.set(cx, cy, cz);
    // look slightly ahead of the hero so they sit low-centre in frame
    this.camera.lookAt(hx + f[0] * 7, hy + f[1] * 7 + 0.9, hz + f[2] * 7);
    const wantFov = 68 + 44 * (1 - Math.exp(-sp / 260));
    this.fov += (wantFov - this.fov) * (1 - Math.exp(-5 * dt));
    if (Math.abs(this.camera.fov - this.fov) > 0.05) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
  }
}
