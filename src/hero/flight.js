// Hero movement: speed-tiered flight and on-foot mode, with swept collision against real buildings and the analytic terrain.
// Pure logic (no THREE) so it is unit-tested. Local frame: x east, y up, z south. Yaw 0 faces north (-z).
// Fast enough, the hero punches through walls instead of bouncing (rules in sim/impact.js); env.wallResist(i) says how heavy a building is.
import { immersed, waterColumn } from '../world/water-column.js';
import { breach } from '../sim/impact.js';

export const TIERS = [
  { name: 'Cruise', cap: 45 }, { name: 'Fast', cap: 160 }, { name: 'Supersonic', cap: 420 }, { name: 'Hypersonic', cap: 1500 }, { name: 'Warp', cap: 12000 },
];
const R = 1.0;            // collision radius / feet offset (hero center is R above the floor)
import { GRAVITY, relativeDrag } from '../sim/environment-forces.js';
const STEP_M = 12;        // max travel per collision sub-step
const finite = (v, d = 0) => (Number.isFinite(v) ? v : d);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

export function forwardOf(yaw, pitch) { const cp = Math.cos(pitch); return [Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp]; }

export function makeFlightState(x, y, z, yaw = 0) {
  return { x, y, z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0, roll: 0, tier: 1, mode: 'fly', grounded: false, speed: 0, hSpeed: 0, phasing: -1 };
}

function popOut(s, env) {
  if (!env.buildingsActive || !env.buildings || s.phasing >= 0 || s.ghost) return; // inside a building we broke into (or phased through): that's allowed
  if (env.buildings.containsAt(s.x, s.y, s.z) >= 0) { // stacked parts: climb to the highest roof over this spot
    s.y = env.buildings.topAt(s.x, s.z) + R; s.vy = Math.max(s.vy, 0);
  }
}

function moveWithCollision(s, h, env, events, groundMode) {
  const x0 = s.x, y0 = s.y, z0 = s.z;
  let x1 = x0 + s.vx * h, y1 = y0 + s.vy * h, z1 = z0 + s.vz * h;
  if (env.buildingsActive && env.buildings && !s.ghost) { // a phased hero passes through walls without touching them
    const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    if (len > 1e-9) {
      const ux = (x1 - x0) / len, uy = (y1 - y0) / len, uz = (z1 - z0) / len;
      const reach = groundMode ? 0.5 : R;
      const hit = env.buildings.raycast(x0, y0, z0, x1 + ux * reach, y1 + uy * reach, z1 + uz * reach, groundMode ? -1 : s.phasing);
      const sp = Math.hypot(s.vx, s.vy, s.vz);
      const viaHole = hit && !groundMode && env.holeAt?.(hit.x, hit.y, hit.z);
      const b = hit && !groundMode && !viaHole && env.wallResist ? breach(sp, env.wallResist(hit.i)) : null;
      if (viaHole) { // back through a hole that is already there: no wall to hit
        s.phasing = hit.i; s.viaHole = true;
      } else if (hit && b?.through) { // straight through the wall: keep going, slower
        events.push({ kind: 'breach', id: hit.i, speed: sp, absorbed: b.absorbed, point: [hit.x, hit.y, hit.z], normal: [hit.nx, hit.ny, hit.nz] });
        const k = b.vAfter / sp; s.vx *= k; s.vy *= k; s.vz *= k;
        s.phasing = hit.i;
        x1 = x0 + s.vx * h; y1 = y0 + s.vy * h; z1 = z0 + s.vz * h;
      } else if (hit) {
        let nx = hit.nx, ny = hit.ny, nz = hit.nz;
        if (groundMode && ny > 0.5) { /* landing on a roof: the floor logic handles it */ } else {
          x1 = hit.x + nx * reach; y1 = hit.y + ny * reach; z1 = hit.z + nz * reach;
          if (groundMode) y1 = y0 + s.vy * h; // keep vertical motion; only block horizontally
          const vn = s.vx * nx + s.vy * ny + s.vz * nz;
          if (vn < 0) {
            events.push({ kind: 'building', id: hit.i, speed: -vn, point: [hit.x, hit.y, hit.z], normal: [nx, ny, nz] });
            const bounce = !groundMode && s.tier >= 2 ? 0.12 : 0;
            s.vx -= vn * nx * (1 + bounce); s.vy -= vn * ny * (1 + bounce); s.vz -= vn * nz * (1 + bounce);
            if (groundMode) s.vy = Math.max(s.vy, vn * 0 + s.vy);
          }
        }
      }
    }
  }
  s.x = x1; s.y = y1; s.z = z1;
  if (s.phasing >= 0 && env.buildings) {
    const i = s.phasing;
    if (!env.buildings.alive[i] || !env.buildings.inside(i, s.x, s.y, s.z)) { // out the other side (or the building fell)
      // where exactly did we cross the wall? bisect between the last inside point and here
      let ax = x0, ay = y0, az = z0, bx = s.x, by = s.y, bz = s.z;
      if (env.buildings.inside(i, ax, ay, az)) for (let k = 0; k < 10; k++) { const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2; if (env.buildings.inside(i, mx, my, mz)) { ax = mx; ay = my; az = mz; } else { bx = mx; by = my; bz = mz; } }
      const ex = (ax + bx) / 2, ey = (ay + by) / 2, ez = (az + bz) / 2;
      if (env.buildings.alive[i] && !env.holeAt?.(ex, ey, ez)) { // leaving through solid wall (not an existing hole) breaks a new one
        const sp = Math.hypot(s.vx, s.vy, s.vz), r = env.wallResist ? env.wallResist(i) : 0;
        const out = Math.sqrt(Math.max(sp * sp - 2 * r, (sp * 0.35) ** 2)); // the far wall never traps you
        events.push({ kind: 'breach', exit: true, id: i, speed: sp, absorbed: r, point: [ex, ey, ez], normal: [0, 0, 0] });
        if (sp > 0) { const k = out / sp; s.vx *= k; s.vy *= k; s.vz *= k; }
      }
      s.phasing = -1;
    } else { const d = Math.exp(-0.6 * h); s.vx *= d; s.vy *= d; s.vz *= d; } // floors and furniture slow you inside
  }
}

export function floorAt(s, env) {
  let f = env.groundAt(s.x, s.z);
  if (env.buildingsActive && env.buildings) {
    const top = env.buildings.topAt(s.x, s.z);
    if (top > -Infinity && top <= s.y - R + 1.2) f = Math.max(f, top);
  }
  return f;
}

/** Below-water integration is opt-in so land/vehicle simulation still sees the ordinary dry floor. */
function swimSubstep(s,h,env,events) {
  const old={x:s.x,y:s.y,z:s.z}, from=waterColumn(env,old.x,old.z);
  const below=immersed(from,old.y), speed=Math.hypot(s.vx,s.vy,s.vz),down=-s.vy;
  moveWithCollision(s,h,env,events,false);
  const deck=!below&&s.vy<=0?env.heroDeckAt?.(s.x,s.z,old.y,s.y):null;
  if(Number.isFinite(deck)){
    if(down>18)events.push({kind:'ground',speed:down,point:[s.x,deck,s.z],normal:[0,1,0]});
    s.y=deck+R;s.vy=0;s.grounded=true;return;
  }
  let to=from||s.y<old.y||s.y<2?waterColumn(env,s.x,s.z):null;
  if (!immersed(from,old.y,0)&&immersed(to,s.y,0)&&down>0) {
    const t=clamp((old.y-to.surface)/(old.y-s.y),0,1);
    const x=old.x+(s.x-old.x)*t,z=old.z+(s.z-old.z)*t;
    const cross=waterColumn(env,x,z);
    if(cross){
      events.push({kind:'water-enter',point:[x,cross.surface,z],speed,down,water:cross.type});
      const k=Math.min(.62,100/Math.max(1,speed));
      s.vx*=k;s.vy*=k;s.vz*=k;
      s.x=x+s.vx*h*(1-t);s.y=cross.surface+s.vy*h*(1-t);s.z=z+s.vz*h*(1-t);
      to=waterColumn(env,s.x,s.z);
    }
  }
  if(below&&!to&&s.y<from.surface){
    s.x=old.x;s.z=old.z;s.vx*=.16;s.vz*=.16;to=from;
  }
  const g=to?.bed??env.groundAt(s.x,s.z);
  const clearance=to?Math.min(R,(to.surface-to.bed)*.60):R;
  if(s.y<g+clearance){
    if(s.vy<0)events.push({kind:to?'seabed':'ground',speed:-s.vy,point:[s.x,g,s.z],normal:[0,1,0]});
    s.y=g+clearance;s.vy=Math.max(0,s.vy);s.vx*=.96;s.vz*=.96;s.grounded=true;
  }
  if(!immersed(to,s.y,0))popOut(s,env);
  if(below&&!immersed(to,s.y,0))events.push({kind:'water-exit',point:[s.x,from.surface,s.z],speed,water:from.type});
}

/** Advance the hero by dt. inp: {aimYaw, aimPitch, throttle, strafe, lift, brake, boost, run, jump(edge), toggleFly(edge)}. Returns impact events. */
export function stepFlight(s, inp, dtRaw, env) {
  const events = [];
  const dt = clamp(finite(dtRaw, 0), 0, 0.1);
  if (!(dt > 0)) return events;
  for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz']) if (!Number.isFinite(s[k])) s[k] = 0;
  const aimYaw = finite(inp.aimYaw, s.yaw), aimPitch = clamp(finite(inp.aimPitch, s.pitch), -1.5, 1.5);
  const thr = clamp(finite(inp.throttle, 0), -1, 1), str = clamp(finite(inp.strafe, 0), -1, 1), lift = clamp(finite(inp.lift, 0), -1, 1);

  const K = s.kit || {}; // the hero type (hero/archetypes.js): who can fly, how fast they run, jump and swim
  const column=waterColumn(env,s.x,s.z);
  const skimming = K.waterRun && s.mode !== 'fly' && column && s.hSpeed > 18 && s.y > column.surface - 1.2; // fast enough, a runner stays on top of the water
  const submerged=!skimming&&immersed(column,s.y);
  if (submerged) s.mode = 'fly';
  else if (K.noFly && s.mode === 'fly') s.mode = 'ground';
  if (inp.toggleFly && !submerged && !K.noFly) { s.mode = s.mode === 'fly' ? 'ground' : 'fly'; if (s.mode === 'fly') s.vy += 4; }

  if (s.mode === 'fly') {
    const kf = 1 - Math.exp(-10 * dt);
    const dy = wrap(aimYaw - s.yaw);
    s.yaw = wrap(s.yaw + dy * kf);
    s.pitch += (aimPitch - s.pitch) * kf;
    s.roll += (clamp(-dy * 1.6, -0.9, 0.9) - s.roll) * kf;
    const tier = Math.min(TIERS.length - 1, s.tier + (inp.boost ? 1 : 0));
    const thin = !submerged && tier >= 4 ? 1 + 4 * Math.max(0, Math.min(1, (s.y - 20000) / 60000)) : 1; // high above the weather, top speed climbs to 5× (about 60 km/s at 80 km up): New York to London in a couple of minutes
    const cap = thin * (K.moveMul || 1) * (submerged ? [16,29,51,81,115][tier] * (K.swimMul || 1) : (K.flyCap && s.y < 15000 ? Math.min(K.flyCap, TIERS[tier].cap) : TIERS[tier].cap * (K.flyMul || 1))) * (s.capMul > 0 ? s.capMul : 1); // capMul: flight growth and overcharge
    const f = forwardOf(aimYaw, aimPitch), rt = [Math.cos(aimYaw), 0, Math.sin(aimYaw)];
    let tx = f[0] * thr + rt[0] * str * 0.55, ty = f[1] * thr + lift * 0.55, tz = f[2] * thr + rt[2] * str * 0.55;
    const m = Math.hypot(tx, ty, tz);
    if (m > 1) { tx /= m; ty /= m; tz /= m; }
    tx *= cap; ty *= cap; tz *= cap;
    // A deliberate vertical descent eases into a landing on dry ground.
    // Forward dives, boost, and water entry keep their original physics.
    const dry=!column||s.y>column.surface+10&&env.groundAt(s.x,s.z)>column.surface+.5;
    if(lift<0&&!submerged&&!inp.boost&&Math.abs(thr)+Math.abs(str)<.12&&dry){
      const clearance=s.y-env.groundAt(s.x,s.z)-R;
      if(clearance<16&&clearance>=0)ty=Math.max(ty,-(2.2+clearance*.90));
    }
    if(submerged){ty+=.72;const drift=column.flow?column.flow.map(v=>v*.6):env.waterDrift?.(s.x,s.z)??[0,0];tx+=drift[0];tz+=drift[1];}
    const idle = thr === 0 && str === 0 && lift === 0;
    // reach cruising speeds in about a third of a second; the top tiers still wind up so warp doesn't feel like a teleport
    const k = (tier <= 2 ? 3.4 : 4.2 / (1 + tier * 0.9)) * (inp.brake ? 3 : 1) * (idle ? 1.6 : 1);
    const a = 1 - Math.exp(-k * (submerged ? 1.55 : 1) * dt);
    s.vx += (tx - s.vx) * a; s.vy += (ty - s.vy) * a; s.vz += (tz - s.vz) * a;
    const wind=env.windAt?.(s.x,s.y,s.z);
    if(wind&&!submerged)[s.vx,s.vy,s.vz]=relativeDrag(s.vx,s.vy,s.vz,wind.x,0,wind.z,.0019*Math.exp(-Math.max(0,s.y)/8500),dt); // air thins with height (scale height ~8.5 km): high up there is almost nothing to push against
    const sp = Math.hypot(s.vx, s.vy, s.vz);
    if (sp > cap * 1.02) { const c = (cap * 1.02) / sp; s.vx *= c; s.vy *= c; s.vz *= c; }
    const n = clamp(Math.ceil((Math.hypot(s.vx, s.vy, s.vz) * dt) / STEP_M), 1, 60), h = dt / n;
    s.grounded = false;
    for (let i = 0; i < n; i++) {
      swimSubstep(s,h,env,events);
    }
    if (s.grounded && !submerged && (s.y >= 0 || env.under?.()) && (idle||lift<0&&Math.abs(thr)+Math.abs(str)<.12)&&Math.hypot(s.vx,s.vy,s.vz)<8) s.mode='ground';
  } else {
    const kf = 1 - Math.exp(-12 * dt);
    const flood=env.coastalAt?.(s.x,s.z);
    const wade=flood&&flood.level>s.y-1?Math.max(.27,1-.47*flood.depth):1;
    const speed=(K.runSpeed ? K.runSpeed(s.tier, !!inp.run) : (inp.run?12:6.5))*wade*(K.moveMul || 1);
    const f = [Math.sin(aimYaw), -Math.cos(aimYaw)], rt = [Math.cos(aimYaw), Math.sin(aimYaw)];
    let wx = f[0] * thr + rt[0] * str, wz = f[1] * thr + rt[1] * str;
    const m = Math.hypot(wx, wz); if (m > 1) { wx /= m; wz /= m; }
    wx *= speed; wz *= speed;
    if(wade<1){wx+=flood.vx*(1-wade);wz+=flood.vz*(1-wade);}
    const a = 1 - Math.exp(-(s.grounded ? (K.runSpeed ? 4 + 10 / (1 + speed / 40) : 14) : K.leapFwd ? 0.25 : 3) * dt); // a leap keeps its momentum; a speedster winds up
    s.vx += (wx - s.vx) * a; s.vz += (wz - s.vz) * a;
    if (wx !== 0 || wz !== 0) s.yaw = wrap(s.yaw + wrap(Math.atan2(wx, -wz) - s.yaw) * kf);
    s.pitch += (0 - s.pitch) * kf; s.roll += (0 - s.roll) * kf;
    s.airT = s.grounded ? 0 : (s.airT || 0) + dt; // a jump pressed a moment after leaving the ground still counts
    if (inp.jump) {
      if (s.grounded || s.airT < 0.15) {
        const big = K.superJump && inp.run ? K.superJump : 1; // hold Shift: the kilometre bound
        s.vy = (K.jump || 9.5) * big; s.grounded = false;
        if (K.leapFwd) { s.vx += f[0] * K.leapFwd * big; s.vz += f[1] * K.leapFwd * big; }
      } else if (!K.noFly) { s.mode = 'fly'; }
    }
    s.vy -= GRAVITY * dt;
    const n = clamp(Math.ceil((Math.hypot(s.vx, s.vy, s.vz) * dt) / 2), 1, 40), h = dt / n;
    for (let i = 0; i < n; i++) {
      const wasY=s.y;
      moveWithCollision(s, h, env, events, true);
      const deck=s.vy<=0?env.heroDeckAt?.(s.x,s.z,wasY,s.y):null;
      const fl = Math.max(floorAt(s, env),Number.isFinite(deck)?deck:-Infinity);
      if (s.y - R <= fl) {
        if (s.vy < -18) events.push({ kind: 'ground', speed: -s.vy, point: [s.x, fl, s.z], normal: [0, 1, 0] });
        s.y = fl + R; if (s.vy < 0) s.vy = 0; s.grounded = true;
      } else if (skimming && s.y - R <= column.surface) { s.y = column.surface + R; if (s.vy < 0) s.vy = 0; s.grounded = true; }
      else s.grounded = false;
      popOut(s, env);
    }
  }
  s.speed = Math.hypot(s.vx, s.vy, s.vz);
  s.hSpeed = Math.hypot(s.vx, s.vz);
  const wet=waterColumn(env,s.x,s.z);
  s.depth=immersed(wet,s.y,0)?wet.surface-s.y:0;
  return events;
}
