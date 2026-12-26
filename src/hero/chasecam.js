// Third-person camera: orbits the hero along the player's aim, widens FOV with speed, never ends up inside terrain or a building.
import { ease01 } from '../world/dive-transition.js';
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
  reset() { this.easeT = 0; this.ready = false; this.pull = 1; this.submersion=0; }

  /** hero: flight state; aim: {yaw,pitch}; env: {groundAt, buildings, buildingsActive}. */
  update(dt, hero, aim, env) {
    const sp = Math.hypot(hero.vx, hero.vy, hero.vz);
    const fly = hero.mode === 'fly';
    const car = hero.driving || 0; // a car (or bus) gets a camera behind and above it, scaled to its length
    const wantDist = (car ? 7 + car * 1.4 + clamp(sp, 0, 60) * 0.05 : (fly ? 9 : 5.5) + clamp(sp, 0, 300) * 0.01) * (this.far ? 2.2 : 1);
    const f = forwardOf(aim.yaw, clamp(aim.pitch, -1.35, 1.35));
    const rx = Math.cos(aim.yaw), rz = Math.sin(aim.yaw);
    const shoulder = car ? 0 : fly ? 0.6 : 0.5, lift = car ? 2.2 + car * 0.35 : fly ? 1.8 : 1.9;
    const sc = car ? 1 : this.scale || 1; // a giant hero gets a camera pulled back to match
    const want = [(-f[0] * wantDist + rx * shoulder) * sc, (-f[1] * wantDist + lift) * sc, (-f[2] * wantDist + rz * shoulder) * sc];
    if (!this.ready) { this.off = want.slice(); this.ready = true; this.pull = 1; }
    const k = 1 - Math.exp(-9 * dt); // a touch softer than before: steady, but no lag at speed because we smooth the offset
    for (let i = 0; i < 3; i++) this.off[i] += (want[i] - this.off[i]) * k;
    const hx = hero.x, hy = hero.y + 0.4, hz = hero.z;
    // building collision: find how much of the offset is clear, move in quickly, ease back out slowly (no snapping)
    if ((hero.phasing ?? -1) >= 0) { this.through = hero.phasing; this.throughT = 0.5; } else if ((this.throughT -= dt) <= 0) { if (this.through >= 0) this.easeT = 0.2; this.through = -1; }
    let clear = 1;
    this.hit = false;
    if (env.buildingsActive && env.buildings) {
      const hit = env.buildings.raycast(hx, hy, hz, hx + this.off[0] * 1.08, hy + this.off[1] * 1.08, hz + this.off[2] * 1.08, this.through); // ignore the building the hero broke into (and for a moment after, so we follow through the hole)
      if (hit) { clear = clamp(hit.t * 1.08 - 0.06, 0.15, 1); this.hit = true; }
    }
    this.pull += (clear - this.pull) * (1 - Math.exp(-(clear < this.pull ? 25 : 2.5) * dt));
    // Ease out after clearing a wall, but never ease through the wall itself.
    let safePull=Math.min(clear,this.pull);
    // The building just flown through counts as a wall again: come in over a few frames, not in one.
    if((this.easeT=(this.easeT??0)-dt)>0)safePull=Math.max(safePull,(this.lastPull??safePull)-75*dt/Math.max(1,Math.hypot(...this.off)));
    this.lastPull=safePull;
    let cx = hx + this.off[0] * safePull, cy = hy + this.off[1] * safePull + (1-safePull)*.8, cz = hz + this.off[2] * safePull;
    const w0=waterColumn(env,hx,hz);
    const d=w0?w0.surface-hero.y:-100;
    const byDepth=ease01((d+.12)/Math.max(.26,Math.min(.88,(w0?(w0.surface-w0.bed)*.55:1))));
    if(!w0||d<-3)this.submersion=0;
    else this.submersion=(this.submersion??0)+(byDepth-(this.submersion??0))*(1-Math.exp(-dt*16));
    const dive=this.submersion??0;
    let airY=Math.max(cy,env.groundAt(cx,cz)+1.2);
    if(w0&&d> -9&&d<2.5){ // while approaching, lower the boom toward the water instead of cutting down to it
      const lead=ease01((d+9)/9);
      airY+=(Math.min(airY,w0.surface+.62+Math.max(0,-d)*1.24)-airY)*lead;
    }
    if(dive>.001&&w0){
      const shallow=clamp(d/4,.31,1);
      let wx=hx+(cx-hx)*shallow,wz=hz+(cz-hz)*shallow,w=waterColumn(env,wx,wz);
      if(!w||Math.abs(w.surface-w0.surface)>1.5){wx=hx;wz=hz;w=w0;}
      const gap=w.surface-w.bed, top=w.surface-Math.min(.21,gap*.17);
      const wetY=clamp(Math.min(cy,hero.y+(gap<12?.38:2.4)),w.bed+Math.min(.76,gap*.30),top);
      cx+=(wx-cx)*dive;cz+=(wz-cz)*dive;cy=airY+(wetY-airY)*dive;
    }else cy=airY;
    this.camera.position.set(cx,cy,cz);
    this.camera.lookAt(hx+f[0]*6, hy+f[1]*6+.9-(1.4+f[1])*dive, hz+f[2]*6);
    const wantFov = 66 + (this.reduceMotion ? 6 : 20) * (1 - Math.exp(-sp / 350)); // a sense of speed without fish-eye (gentler with Reduce motion)
    this.fov += (wantFov - this.fov) * (1 - Math.exp(-3 * dt));
    if (Math.abs(this.camera.fov - this.fov) > 0.05) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
  }
}
