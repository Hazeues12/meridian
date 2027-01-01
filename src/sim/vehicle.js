// Driving: a bicycle-model car on the real ground. Real-world numbers per model (mass, 0-100 km/h, top speed, wheelbase),
// grip-limited steering that understeers at speed and skids when you ask too much, rolling resistance and air drag,
// brakes and reverse. Crashing into a building stops the car and hands the impact energy to the damage model.
// Pure (no THREE). Units: metres, seconds, kilograms.
import {frozenGrip} from './surface-weather.js';
const G = 9.81;

// mass kg, time to 100 km/h s, top m/s, wheelbase m, grip (lateral g)
export const SPECS = {
  sedan: { mass: 1500, t100: 8.5, top: 58, wb: 2.8, grip: 0.9 },
  suv: { mass: 2100, t100: 8, top: 55, wb: 2.9, grip: 0.82 },
  pickup: { mass: 2300, t100: 8.5, top: 50, wb: 3.6, grip: 0.8 },
  van: { mass: 2400, t100: 12, top: 44, wb: 3.3, grip: 0.75 },
  taxi: { mass: 1700, t100: 9, top: 52, wb: 2.9, grip: 0.85 },
  truck: { mass: 9000, t100: 22, top: 33, wb: 5.2, grip: 0.65 },
  bus: { mass: 13000, t100: 25, top: 28, wb: 6.2, grip: 0.6 },
  armored: { mass: 7500, t100: 18, top: 36, wb: 4, grip: 0.7 },
  hatch:{mass:1120,t100:10.6,top:47,wb:2.39,grip:.86},
  cityvan:{mass:910,t100:15.5,top:37,wb:2.11,grip:.71},
  coupe:{mass:1350,t100:5.7,top:66,wb:2.72,grip:1.0},
  wagon:{mass:1620,t100:9.1,top:55,wb:2.90,grip:.84},
  minibus:{mass:2720,t100:16,top:39,wb:3.25,grip:.69},
  patrol:{mass:2120,t100:8,top:55,wb:2.9,grip:.82},
  relief:{mass:9000,t100:22,top:33,wb:5.2,grip:.65},
};

export class Vehicle {
  constructor(modelId, x, y, z, yaw) {
    const s = SPECS[modelId] || SPECS.sedan;
    this.spec = s; this.model = modelId;
    this.x = x; this.y = y; this.z = z; this.yaw = yaw; // yaw 0 faces north (-z), increasing turns right (same as the hero)
    this.v = 0; this.vLat = 0; this.steer = 0; this.hp = 100; this.skid = 0;this.pitch=0;this.roll=0;
    this.accel = 27.8 / s.t100; // average from 0-100 km/h
  }
  get heading() { return [Math.sin(this.yaw), -Math.cos(this.yaw)]; }
  get speed() { return Math.hypot(this.v, this.vLat); }

  /** ctrl: { throttle -1..1, steer -1..1 (right +), brake bool, boost bool }; env: { groundAt, buildings }. Returns impact events. */
  update(dt, ctrl, env) {
    dt = Math.max(0,Math.min(Number.isFinite(dt)?dt:0,0.05));
    const s = this.spec, out = [],priorX=this.x,priorZ=this.z,priorY=this.y,priorV=this.v;
    const flood=this.y-env.groundAt(this.x,this.z)<1.7?env.coastalAt?.(this.x,this.z):null;
    const observedWet=env.roadWet?.()??0,wet=Math.max(0,Math.min(1,Number.isFinite(observedWet)?observedWet:0));
    const frozen=env.under?.()?1:frozenGrip(env.roadSurface?.(this.x,this.z));
    const traction=Math.max(.12,Math.max(.23,1-.34*wet-.47*Math.min(1,flood?.depth??0))*frozen);
    const wind=env.windAt?.(this.x,this.y,this.z), [fx,fz]=this.heading;
    const against=this.v-(wind?(wind.x??0)*fx+(wind.z??0)*fz:0);
    // steering: fast wheel, less lock at speed
    const lock = 0.6 / (1 + Math.abs(this.v) / 14);
    this.steer += ((ctrl.steer || 0) * lock - this.steer) * Math.min(1, dt * 8);
    // engine and brakes
    const th = ctrl.throttle || 0, top = s.top * (ctrl.boost ? 1.25 : 1);
    this.engineLoad=ctrl.brake?0:Math.abs(th);
    if (ctrl.brake) this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), 9 * traction * dt);
    else if (th > 0) this.v += (this.v < 0 ? 9 : this.accel * (ctrl.boost ? 1.6 : 1) * Math.max(0, 1 - this.v / top)) * th * dt * frozen;
    else if (th < 0) this.v += (this.v > 0.5 ? -9 : -this.accel * 0.6 * (this.v > -8 ? 1 : 0)) * -th * dt * frozen;
    // rolling resistance and air drag (Cd*A ~ 0.75 m2 cars, ~6 m2 trucks and buses)
    const cda = s.mass > 5000 ? 6 : 0.75, drag = 0.015 * G;
    this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), drag * dt);
    this.v -= (.5*1.2*cda*against*Math.abs(against)/s.mass)*dt;
    if(flood)this.v*=Math.exp(-dt*Math.min(6,1.8*flood.depth+.12*flood.depth*Math.abs(this.v)));
    // turning: bicycle model, limited by tyre grip (lateral acceleration v^2/R <= grip*g); past that the car slides
    const wantRate = (this.v / s.wb) * Math.tan(this.steer), latA = Math.abs(wantRate * this.v), maxA = s.grip * G * traction;
    const rate = latA > maxA ? (wantRate * maxA) / latA : wantRate;
    this.skid = latA > maxA ? Math.min(1, (latA - maxA) / maxA) : Math.max(0, this.skid - dt * 2);
    this.vLat += (latA > maxA ? Math.sign(wantRate) * (latA - maxA) * 0.25 : 0) * dt;
    this.vLat *= Math.exp(-dt * 6 * frozen);
    this.yaw += rate * dt;
    // move, then check buildings along the way
    const current=flood?Math.min(.53,flood.depth*.30):0;
    const [hx, hz] = this.heading, dx = (hx * this.v - hz * this.vLat+(flood?.vx??0)*current) * dt, dz = (hz * this.v + hx * this.vLat+(flood?.vz??0)*current) * dt;
    const bs = env.buildingsActive === false ? null : env.buildings, y0 = this.y + 0.8, reach=Math.max(1.6,s.wb*.82);
    const hit = bs && (dx || dz) ? bs.raycast(this.x, y0, this.z, this.x + dx + Math.sign(dx) * reach * Math.abs(hx), y0, this.z + dz + Math.sign(dz) * reach * Math.abs(hz)) : null;
    if (hit) {
      const sp = this.speed, normalSpeed=Math.max(0,-(dx*hit.nx+dz*hit.nz)/Math.max(dt,.0001)), E = 0.5 * s.mass * normalSpeed * normalSpeed;
      out.push({ kind: 'building', id: hit.i, energy: E, speed: sp, point: [hit.x, hit.y, hit.z], normal: [hit.nx, hit.ny, hit.nz] });
      this.hp -= Math.min(100, normalSpeed * normalSpeed * 0.08);
      this.v = -this.v * 0.15; this.vLat *= 0.3; // crumple and bounce back a little
    } else { this.x += dx; this.z += dz; }
    const g = env.roadDeckAt?.(this.x,this.z,this.y,hx,hz)??env.groundAt(this.x,this.z);
    this.y += (g - this.y) * Math.min(1, dt * 20);
    const distance=Math.hypot(this.x-priorX,this.z-priorZ),grade=distance>.035?Math.atan2(this.y-priorY,distance):0;
    const accel=dt>0?(this.v-priorV)/dt:0;
    const pitch=Math.max(-.24,Math.min(.24,grade+accel*.008)),roll=Math.max(-.15,Math.min(.15,rate*this.v*.012));
    this.pitch+=(pitch-this.pitch)*Math.min(1,dt*6);
    this.roll+=(roll-this.roll)*Math.min(1,dt*5);
    return out;
  }
}
