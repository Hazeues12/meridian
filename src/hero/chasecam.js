// Third-person camera: orbits the hero along the player's aim, widens FOV with speed, never ends up inside terrain or a building.
import { waterColumn } from '../world/water-column.js';
import { forwardOf } from './flight.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.off = [0, 3, 10];   // smoothed offset from the hero (world axes): smoothing the offset, not the position, keeps it rigid at Mach speeds
    this.fov = 68; this.ready = false; this.hit = false;
    this.through = -1; this.throughT = 0;
    this.pull = 1;           // 0..1 share of the wanted distance the camera may use (shrinks when a building is in the way)
  }
  reset() { this.ready = false; this.pull = 1; }

  /** hero: flight state; aim: {yaw,pitch}; env: {groundAt, buildings, buildingsActive}. */
  update(dt, hero, aim, env) {
    const sp = Math.hypot(hero.vx, hero.vy, hero.vz);
    const fly = hero.mode === 'fly';
    const car = hero.driving || 0; // a car (or bus) gets a camera behind and above it, scaled to its length
    const wantDist = (car ? 7 + car * 1.4 + clamp(sp, 0, 60) * 0.05 : (fly ? 9 : 5.5) + clamp(sp, 0, 300) * 0.01) * (this.far ? 2.2 : 1);
    const f = forwardOf(aim.yaw, clamp(aim.pitch, -1.35, 1.35));
    const rx = Math.cos(aim.yaw), rz = Math.sin(aim.yaw);
    const shoulder = car ? 0 : fly ? 0.6 : 0.5, lift = car ? 2.2 + car * 0.35 : fly ? 1.8 : 1.9;
    const want = [-f[0] * wantDist + rx * shoulder, -f[1] * wantDist + lift, -f[2] * wantDist + rz * shoulder];
    if (!this.ready) { this.off = want.slice(); this.ready = true; this.pull = 1; }
    const k = 1 - Math.exp(-9 * dt); // a touch softer than before: steady, but no lag at speed because we smooth the offset
    for (let i = 0; i < 3; i++) this.off[i] += (want[i] - this.off[i]) * k;
    const hx = hero.x, hy = hero.y + 0.4, hz = hero.z;
    // building collision: find how much of the offset is clear, move in quickly, ease back out slowly (no snapping)
    if ((hero.phasing ?? -1) >= 0) { this.through = hero.phasing; this.throughT = 0.5; } else if ((this.throughT -= dt) <= 0) this.through = -1;
    let clear = 1;
    this.hit = false;
    if (env.buildingsActive && env.buildings) {
      const hit = env.buildings.raycast(hx, hy, hz, hx + this.off[0] * 1.08, hy + this.off[1] * 1.08, hz + this.off[2] * 1.08, this.through); // ignore the building the hero broke into (and for a moment after, so we follow through the hole)
      if (hit) { clear = clamp(hit.t * 1.08 - 0.06, 0.15, 1); this.hit = true; }
    }
    this.pull += (clear - this.pull) * (1 - Math.exp(-(clear < this.pull ? 25 : 2.5) * dt));
    let cx = hx + this.off[0] * this.pull, cy = hy + this.off[1] * this.pull + (1 - this.pull) * 0.8, cz = hz + this.off[2] * this.pull;
    if(hero.depth>.075){
      const here=waterColumn(env,hx,hz);
      if(here){
        const shallow=clamp(hero.depth/4,.30,1);
        cx=hx+(cx-hx)*shallow;cz=hz+(cz-hz)*shallow;
        let w=waterColumn(env,cx,cz);
        if(!w||Math.abs(w.surface-here.surface)>1.5){cx=hx;cz=hz;w=here;}
        const gap=w.surface-w.bed;
        cy=clamp(cy,w.bed+Math.min(.8,gap*.32),w.surface-Math.min(.24,gap*.19));
        if(gap<12)cy=clamp(Math.min(cy,hero.y+.38),w.bed+Math.min(.8,gap*.32),w.surface-Math.min(.24,gap*.19));
      }
    }else cy=Math.max(cy,env.groundAt(cx,cz)+1.2);
    this.camera.position.set(cx, cy, cz);
    // look a little ahead of the hero so they sit low-centre in frame
    this.camera.lookAt(hx+f[0]*6, hero.depth>.075?hero.y+f[1]*5-.10:hy+f[1]*6+.9, hz+f[2]*6);
    const wantFov = 66 + 20 * (1 - Math.exp(-sp / 350)); // a sense of speed without fish-eye
    this.fov += (wantFov - this.fov) * (1 - Math.exp(-3 * dt));
    if (Math.abs(this.camera.fov - this.fov) > 0.05) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
  }
}
