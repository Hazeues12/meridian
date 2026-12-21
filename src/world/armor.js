// Runaway armor column: generic armored vehicles (no real-world models) that drive the streets, turn their turrets on the
// hero and fire. Damage uses the Forge of War armor model (sim/military.js): which plate a hit lands on (front, side, rear,
// top) and at what angle decides whether it gets through, and what breaks inside (hull, engine, turret, crew).
// Heat vision is a steady stream of hits; flying into one at speed is a heavy one. A vehicle whose crew bails out can be
// taken over (E): drive with W/S and A/D, aim the gun with the mouse, fire with left mouse.
import * as THREE from 'three';
import { makeVehicle, fire, status, VEHICLES } from '../sim/military.js';

export const HEAT_SHELL = { name: 'Heat vision', pen: 125, dmg: 26 };   // burns through light armor head-on, medium from the side
const RAM_SHELL = { name: 'Impact', pen: 210, dmg: 90 };
const GUN = { name: 'Main gun', pen: 150, dmg: 85 };
const SIZE = { light: [6.2, 2.1, 3.1], medium: [7.2, 2.4, 3.5], heavy: [8.2, 2.7, 3.8] };
const PAINT = [0x5b6347, 0x6d6a5a, 0x4f5559];

/** Which plate a hit from direction (dx, dy, dz) (from the vehicle toward the attacker) lands on, and its slope in degrees. */
export function zoneOf(hullYaw, dx, dy, dz) {
  const h = Math.hypot(dx, dz) || 1e-6, elev = Math.atan2(dy, h) * 180 / Math.PI;
  if (elev > 50) return { zone: 'top', slope: Math.max(0, 90 - elev) };
  const fx = Math.sin(hullYaw), fz = -Math.cos(hullYaw), c = (dx * fx + dz * fz) / h, ang = Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI;
  if (ang < 40) return { zone: 'front', slope: Math.min(80, 55 + ang * 0.4) };       // the glacis is sloped back: shots bite poorly
  if (ang > 140) return { zone: 'rear', slope: 10 + (180 - ang) * 0.6 };
  return { zone: 'side', slope: Math.abs(90 - ang) * 0.8 };
}

export class ArmorColumn {
  constructor({ scene, physics, buildings, damage, fx, bus, groundAt }) {
    Object.assign(this, { scene, physics, buildings, damage, fx, bus, groundAt });
    this.units = []; this.shells = []; this.driving = null;
    this.tracerGeo = new THREE.CylinderGeometry(0.12, 0.12, 8, 6); this.tracerGeo.rotateX(Math.PI / 2);
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
    bus.on('body:hit', (e) => { const u = e.body?.data?.armor; if (!u || e.by !== 'heat') return; const now = performance.now(); u.heat = (u.heat || 0) + Math.min(0.1, (now - (u.heatAt || now - 16)) / 1000); u.heatAt = now; }); // beam time on the hull
  }

  _mesh(kind, k) {
    const [L, H, W] = SIZE[kind], g = new THREE.Group(), paint = new THREE.MeshStandardMaterial({ color: PAINT[k % 3], roughness: 0.8, metalness: 0.25 }), dark = new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: 0.9 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(W, H * 0.55, L * 0.8), paint); hull.position.y = H * 0.55; g.add(hull);
    const glacis = new THREE.Mesh(new THREE.BoxGeometry(W, H * 0.4, L * 0.28), paint); glacis.position.set(0, H * 0.62, -L * 0.42); glacis.rotation.x = -0.9; g.add(glacis);
    for (const s of [-1, 1]) { const tr = new THREE.Mesh(new THREE.BoxGeometry(W * 0.24, H * 0.42, L), dark); tr.position.set(s * W * 0.42, H * 0.24, 0); g.add(tr);
      for (let w = 0; w < 5; w++) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.17, H * 0.17, W * 0.26, 12), dark); wh.rotation.z = Math.PI / 2; wh.position.set(s * W * 0.42, H * 0.2, -L * 0.4 + (w * L * 0.8) / 4); g.add(wh); } }
    const turret = new THREE.Group(); turret.position.set(0, H * 0.85, L * 0.05);
    const tb = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.32, W * 0.38, H * 0.38, 8), paint); turret.add(tb);
    const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, L * 0.75, 10), dark); gun.rotation.x = Math.PI / 2; gun.position.set(0, 0.05, -L * 0.45); turret.add(gun);
    g.add(turret); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.scene.add(g); return { g, turret };
  }

  /** Start a column of n vehicles around (x, z). Returns the units. */
  spawn(x, z, n = 3, rng = Math.random, incident = null) {
    const kinds = ['light', 'medium', 'heavy', 'medium'], out = [];
    for (let k = 0; k < n; k++) {
      const kind = kinds[k % kinds.length], px = x + (k - (n - 1) / 2) * 14, pz = z + (rng() - 0.5) * 8, gy = this.groundAt(px, pz);
      const m = this._mesh(kind, k), body = this.physics.add({ pos: [px, gy + 2, pz], radius: SIZE[kind][0] * 0.42, mass: 40000, kind: 'threat', hp: 1e9, data: { incident } });
      const u = { kind, v: makeVehicle(kind), x: px, z: pz, y: gy, yaw: rng() * 6.28, tYaw: 0, speed: 0, reload: 2 + rng() * 3, ...m, body, state: 'operational', heat: 0, burnT: 0, ramT: 0, incident, turnT: 0 };
      if (body) { body.pinned = true; body.data.armor = u; }
      out.push(u); this.units.push(u);
    }
    return out;
  }
  remove(u) { this.scene.remove(u.g); if (u.body) this.physics.remove(u.body); this.units = this.units.filter((q) => q !== u); if (this.driving === u) this.driving = null; }
  clear(incident) { for (const u of [...this.units]) if (incident == null || u.incident === incident) this.remove(u); }

  _hit(u, shell, fromX, fromY, fromZ) {
    const { zone, slope } = zoneOf(u.yaw, fromX - u.x, fromY - (u.y + 1.5), fromZ - u.z), r = fire(u.v, shell, zone, slope);
    const was = u.state; u.state = status(u.v); u.lastHit = `${zone}: ${r.result}`;
    const p = [u.x, u.y + 2, u.z];
    if (r.result === 'ricochet' || r.result === 'bounced') this.fx.emit('spark', p, 6, [0, 3, 0], 2);
    else this.fx.emit('spark', p, 14, [0, 5, 0], 3);
    if (u.state !== was) this.bus.emit('armor:status', { unit: u, state: u.state, was });
    if (u.state === 'destroyed' && was !== 'destroyed') { this.fx.emit('boom', p, 8, [0, 5, 0], 10); u.turret.position.y += 1.5; u.turret.rotation.z = 0.6; }
    if (u.state === 'knocked out' && was !== 'knocked out') this.fx.emit('smoke', p, 6, [0, 3, 0], 3);
    return r;
  }

  /** Shells in flight. from: the firing unit (or null for the hero's commandeered gun). */
  _shoot(u, dir) {
    const p = new THREE.Vector3(u.x + dir[0] * 5, u.y + 2.3, u.z + dir[2] * 5), m = new THREE.Mesh(this.tracerGeo, this.tracerMat);
    m.position.copy(p); m.lookAt(p.x + dir[0], p.y + dir[1], p.z + dir[2]); this.scene.add(m);
    this.shells.push({ p, v: new THREE.Vector3(dir[0] * 420, dir[1] * 420, dir[2] * 420), m, t: 0, from: u });
    this.fx.emit('smoke', [p.x, p.y, p.z], 4, [dir[0] * 4, 1, dir[2] * 4], 2); this.fx.emit('spark', [p.x, p.y, p.z], 5, [0, 1, 0], 1);
    this.bus.emit('armor:fire', { unit: u });
  }

  update(dt, hero, inp, aim) {
    const ev = [];
    for (const u of this.units) {
      u.y = this.groundAt(u.x, u.z);
      const alive = u.state !== 'destroyed', crewed = alive && u.state !== 'knocked out';
      // heat vision builds up into hits, about four a second while the beam stays on it
      if (u.heat > 0.25 && alive) { u.heat -= 0.25; this._hit(u, HEAT_SHELL, hero.x, hero.y, hero.z); }
      // flying into it at speed
      u.ramT -= dt; const d = Math.hypot(hero.x - u.x, hero.y - (u.y + 1.5), hero.z - u.z), sp = Math.hypot(hero.vx || 0, hero.vy || 0, hero.vz || 0);
      if (alive && d < SIZE[u.kind][0] * 0.6 && sp > 45 && u.ramT <= 0 && this.driving !== u) { u.ramT = 1; this._hit(u, RAM_SHELL, hero.x - (hero.vx || 0), hero.y - (hero.vy || 0), hero.z - (hero.vz || 0)); ev.push({ kind: 'ram', unit: u }); }
      if (this.driving === u) continue;
      // drive: toward the hero along the streets, turning away from buildings
      if (crewed && u.state !== 'immobilized') {
        const want = Math.atan2(hero.x - u.x, -(hero.z - u.z)), far = Math.hypot(hero.x - u.x, hero.z - u.z);
        u.turnT -= dt;
        const ahead = (a, dist) => { const nx = u.x + Math.sin(a) * dist, nz = u.z - Math.cos(a) * dist; return this.buildings.containsAt(nx, this.groundAt(nx, nz) + 1.5, nz) < 0; };
        if (u.turnT <= 0) { u.turnT = 1.2; let best = null; for (const off of [0, 0.5, -0.5, 1.1, -1.1, 1.6, -1.6, Math.PI]) { const a = want + off; if (ahead(a, 12) && ahead(a, 25)) { best = a; break; } } u.goal = best ?? u.yaw + Math.PI / 2; }
        const dy = Math.atan2(Math.sin(u.goal - u.yaw), Math.cos(u.goal - u.yaw)); u.yaw += Math.max(-0.7 * dt, Math.min(0.7 * dt, dy));
        const target = far > 140 ? 11 : far > 60 ? 5 : 0; u.speed += (target - u.speed) * Math.min(1, dt * 0.8);
        const nx = u.x + Math.sin(u.yaw) * u.speed * dt, nz = u.z - Math.cos(u.yaw) * u.speed * dt;
        if (this.buildings.containsAt(nx, this.groundAt(nx, nz) + 1.5, nz) < 0) { u.x = nx; u.z = nz; } else { u.speed = 0; u.turnT = 0; }
      } else u.speed = 0;
      // turret: track and fire when the gun works and there is a clear line
      if (crewed && u.state !== 'gun disabled') {
        const tw = Math.atan2(hero.x - u.x, -(hero.z - u.z)) - u.yaw, dt2 = Math.atan2(Math.sin(tw - u.tYaw), Math.cos(tw - u.tYaw));
        u.tYaw += Math.max(-0.9 * dt, Math.min(0.9 * dt, dt2));
        u.reload -= dt;
        const dist = Math.hypot(hero.x - u.x, hero.y - u.y, hero.z - u.z);
        if (u.reload <= 0 && Math.abs(dt2) < 0.08 && dist < 700) {
          const clear = !this.buildings.raycast(u.x, u.y + 2.3, u.z, hero.x, hero.y, hero.z);
          if (clear) { u.reload = 4 + Math.random() * 2.5; const lead = dist / 420, tx = hero.x + (hero.vx || 0) * lead, ty = hero.y + (hero.vy || 0) * lead, tz = hero.z + (hero.vz || 0) * lead, L = Math.hypot(tx - u.x, ty - u.y - 2.3, tz - u.z); this._shoot(u, [(tx - u.x) / L, (ty - u.y - 2.3) / L, (tz - u.z) / L]); }
          else u.reload = 0.6;
        }
      }
      if (u.state === 'destroyed' && Math.random() < dt * 6) this.fx.emit('fire', [u.x, u.y + 2.5, u.z], 1, [0, 4, 0], 1.5);
      u.g.position.set(u.x, u.y, u.z); u.g.rotation.y = -u.yaw; u.turret.rotation.y = -u.tYaw;
      if (u.body) { u.body.x = u.x; u.body.y = u.y + 1.8; u.body.z = u.z; }
    }
    // the commandeered vehicle
    if (this.driving) {
      const u = this.driving, thr = inp.throttle || 0, turn = inp.strafe || inp.turn || 0;
      u.yaw += turn * 0.8 * dt; u.speed += (thr * 13 - u.speed) * Math.min(1, dt * 1.2);
      const nx = u.x + Math.sin(u.yaw) * u.speed * dt, nz = u.z - Math.cos(u.yaw) * u.speed * dt;
      if (this.buildings.containsAt(nx, this.groundAt(nx, nz) + 1.5, nz) < 0) { u.x = nx; u.z = nz; } else { const i = this.buildings.containsAt(nx, this.groundAt(nx, nz) + 1.5, nz); if (Math.abs(u.speed) > 6) this.damage.damage(i, 400 * dt * Math.abs(u.speed), [nx, u.y + 1, nz]); u.speed *= 0.3; }
      u.tYaw = aim.yaw - u.yaw; u.reload -= dt;
      if (inp.fire1 && u.reload <= 0) { u.reload = 2.2; const p = Math.max(-0.2, Math.min(0.35, aim.pitch)); this._shoot(u, [Math.sin(aim.yaw) * Math.cos(p), Math.sin(p), -Math.cos(aim.yaw) * Math.cos(p)]); }
      u.g.position.set(u.x, u.y, u.z); u.g.rotation.y = -u.yaw; u.turret.rotation.y = -u.tYaw;
      if (u.body) { u.body.x = u.x; u.body.y = u.y + 1.8; u.body.z = u.z; }
    }
    // shells
    for (const s of [...this.shells]) {
      s.t += dt; const a = s.p.clone(); s.v.y -= 9.81 * dt; s.p.addScaledVector(s.v, dt); s.m.position.copy(s.p); s.m.lookAt(s.p.clone().add(s.v));
      let done = s.t > 3, at = null;
      const hit = this.buildings.raycast(a.x, a.y, a.z, s.p.x, s.p.y, s.p.z);
      if (hit) { this.damage.damage(hit.i, 900, [hit.x, hit.y, hit.z]); at = [hit.x, hit.y, hit.z]; done = true; }
      if (!done && s.p.y < this.groundAt(s.p.x, s.p.z)) { at = [s.p.x, s.p.y, s.p.z]; done = true; }
      // shells hit the hero (who shrugs most of it off) and other vehicles
      if (!done && s.from !== null && this.driving !== s.from) { const hd = this._segDist(a, s.p, hero); if (hd < 2.2) { at = [hero.x, hero.y, hero.z]; done = true; ev.push({ kind: 'hero-hit', dir: s.v.clone().normalize() }); } }
      if (!done) for (const u of this.units) { if (u === s.from || u.state === 'destroyed') continue; if (this._segDist(a, s.p, { x: u.x, y: u.y + 1.5, z: u.z }) < SIZE[u.kind][2] * 0.6) { this._hit(u, GUN, a.x, a.y, a.z); at = [s.p.x, s.p.y, s.p.z]; done = true; break; } }
      if (done) { if (at) { this.fx.emit('boom', at, 3, [0, 4, 0], 4); this.fx.emit('dust', at, 10, [0, 4, 0], 5); this.bus.emit('hero:impact', { point: at, speed: 0 }); } this.scene.remove(s.m); this.shells = this.shells.filter((q) => q !== s); }
    }
    return ev;
  }
  _segDist(a, b, p) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L2 = dx * dx + dy * dy + dz * dz || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / L2)); return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y, a.z + dz * t - p.z); }

  /** A vehicle near (x, z) the hero can take over: crew gone, still mobile. */
  takeable(x, z) { for (const u of this.units) if (u.state === 'knocked out' && u.v.hp.engine > 0 && Math.hypot(u.x - x, u.z - z) < 9) return u; return null; }
  /** 0..100: how much fight the column (of one incident) has left. */
  threat(incident) { const us = this.units.filter((u) => u.incident === incident); if (!us.length) return 0; return (100 * us.filter((u) => u.state === 'operational' || u.state === 'immobilized').length) / us.length; } // a unit that can still fire is still a threat
  get unitCount() { return this.units.length; }
  static kinds() { return Object.keys(VEHICLES); }
}
