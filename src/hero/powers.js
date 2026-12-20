// Hero powers: heat vision, freeze breath, grab/throw, super-hearing, x-ray. Pure logic over injected services
// (buildings index, damage model, physics, fx, bus) so it is unit-testable without WebGL.
import { forwardOf } from './flight.js';

const COST = { heat: 16, freeze: 11, hold: 2, xray: 2.2, hearing: 1.2 };
const REGEN = 7, REGEN_GROUND = 5;
const HEAT_DPS_BUILDING = 320, HEAT_DPS_BODY = 220;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Powers {
  constructor({ state, buildings, damage, physics, fx, beam, bus, groundAt, env }) {
    Object.assign(this, { state, buildings, damage, physics, fx, beam, bus, groundAt, env });
    this.heat = { on: false }; this.freeze = { on: false };
    this.held = null; this.hearing = false; this.xray = false; this.exhausted = false;
    this.lastHit = null; this._fireT = 0; this._freezeT = 0;
  }
  get energy() { return this.state.hero.energy; }
  _spend(amount) { const h = this.state.hero; if (h.energy < amount) { h.energy = Math.max(0, h.energy); return false; } h.energy = Math.max(0, h.energy - amount); return true; }

  /** Nearest thing along the ray: a building, a physics body or the ground. */
  castRay(o, d, range) {
    let best = null;
    const bs = this.env.buildingsActive ? this.buildings : null;
    if (bs) { const h = bs.raycast(o[0], o[1], o[2], o[0] + d[0] * range, o[1] + d[1] * range, o[2] + d[2] * range); if (h) best = { kind: 'building', t: Math.hypot(h.x - o[0], h.y - o[1], h.z - o[2]), point: [h.x, h.y, h.z], id: h.i, normal: [h.nx, h.ny, h.nz] }; }
    for (const b of this.physics.bodies) {
      if (b === this.held) continue;
      const ox = b.x - o[0], oy = b.y - o[1], oz = b.z - o[2], tc = ox * d[0] + oy * d[1] + oz * d[2];
      if (tc < 0 || tc > range) continue;
      const d2 = ox * ox + oy * oy + oz * oz - tc * tc;
      if (d2 > b.r * b.r) continue;
      const t = tc - Math.sqrt(b.r * b.r - d2);
      if (!best || t < best.t) best = { kind: 'body', t, point: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], body: b };
    }
    if (d[1] < 0) { // ground: march, then bisect
      let t0 = 0, hit = -1; const step = Math.max(3, range / 200);
      for (let t = step; t <= range; t += step) { if (o[1] + d[1] * t < this.groundAt(o[0] + d[0] * t, o[2] + d[2] * t)) { hit = t; break; } t0 = t; }
      if (hit > 0) {
        let a = t0, b = hit;
        for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (o[1] + d[1] * m < this.groundAt(o[0] + d[0] * m, o[2] + d[2] * m)) b = m; else a = m; }
        if (!best || b < best.t) best = { kind: 'ground', t: b, point: [o[0] + d[0] * b, o[1] + d[1] * b, o[2] + d[2] * b] };
      }
    }
    return best;
  }

  update(dt, fs, aim, inp) {
    const hero = this.state.hero;
    hero.energy = clamp(Number.isFinite(hero.energy) ? hero.energy : 100, 0, 100);
    const eye = [fs.x, fs.y + 0.55, fs.z], dir = forwardOf(aim.yaw, clamp(aim.pitch, -1.5, 1.5));
    if (this.exhausted && hero.energy > 15) this.exhausted = false;
    let using = false;

    // heat vision
    const wantHeat = !!inp.fire1 && !this.held && !this.exhausted;
    this.heat.on = wantHeat && this._spend(COST.heat * dt);
    if (wantHeat && !this.heat.on) this.exhausted = true;
    if (this.heat.on) {
      using = true;
      const hit = this.castRay(eye, dir, 900), end = hit ? hit.point : [eye[0] + dir[0] * 900, eye[1] + dir[1] * 900, eye[2] + dir[2] * 900];
      this.lastHit = hit; this.beam?.set([eye[0] + dir[0] * 0.6, eye[1] - 0.05, eye[2] + dir[2] * 0.6], end, true);
      if (hit) {
        this.fx.emit('spark', hit.point, 3, [0, 4, 0], 1);
        if (hit.kind === 'building') {
          const r = this.damage.damage(hit.id, HEAT_DPS_BUILDING * dt, hit.point);
          if (r === 'burning') this.bus.emit('building:burning', { id: hit.id });
          this.fx.emit('smoke', hit.point, 1, [0, 3, 0], 1);
        } else if (hit.kind === 'body') {
          hit.body.hp -= HEAT_DPS_BODY * dt; this.bus.emit('body:hit', { body: hit.body, by: 'heat', hp: hit.body.hp });
          this.fx.emit('fire', hit.point, 2, [0, 3, 0], 0.8);
        } else this.fx.emit('smoke', hit.point, 1, [0, 3, 0], 1);
      }
    } else this.beam?.set([0, 0, 0], [0, 1, 0], false);

    // freeze breath: cone in front of the hero
    const wantFreeze = !!inp.fire2 && !this.exhausted;
    this.freeze.on = wantFreeze && this._spend(COST.freeze * dt);
    if (wantFreeze && !this.freeze.on) this.exhausted = true;
    if (this.freeze.on) {
      using = true; this._freezeT += dt;
      const o = [eye[0] + dir[0] * 1.2, eye[1] - 0.2, eye[2] + dir[2] * 1.2];
      this.fx.emit('ice', o, 4, [dir[0] * 40, dir[1] * 40, dir[2] * 40], 0.6);
      this._freezeCone(eye, dir, 90, 0.42);
      this.bus.emit('power:freeze', { pos: eye, dir, range: 90, cos: 0.42, dt });
    }

    // grab / throw (Q toggles)
    if (inp.grab) { if (this.held) this.throwHeld(dir, fs); else this.grab(eye, dir); }
    if (this.held) {
      using = true; if (!this._spend(COST.hold * dt)) this.throwHeld(dir, fs, 0.2);
      const b = this.held;
      if (b) { b.x += (eye[0] + dir[0] * (b.r + 4) - b.x) * Math.min(1, dt * 14); b.y += (eye[1] + dir[1] * (b.r + 4) - b.y) * Math.min(1, dt * 14); b.z += (eye[2] + dir[2] * (b.r + 4) - b.z) * Math.min(1, dt * 14); b.vx = fs.vx; b.vy = fs.vy; b.vz = fs.vz; }
    }

    if (inp.hearing) this.hearing = !this.hearing && hero.energy > 1;
    if (inp.xray) this.xray = !this.xray && hero.energy > 1;
    if (this.hearing) { using = true; if (!this._spend(COST.hearing * dt)) this.hearing = false; }
    if (this.xray) { using = true; if (!this._spend(COST.xray * dt)) this.xray = false; }

    if (!using) hero.energy = Math.min(100, hero.energy + (REGEN + (fs.grounded ? REGEN_GROUND : 0)) * dt);
    this._burn(dt, fs);
  }

  _freezeCone(eye, d, range, cosMin) {
    for (const b of this.physics.bodies) {
      if (b === this.held) continue;
      const ox = b.x - eye[0], oy = b.y - eye[1], oz = b.z - eye[2], dist = Math.hypot(ox, oy, oz);
      if (dist > range || dist < 1e-6 || (ox * d[0] + oy * d[1] + oz * d[2]) / dist < cosMin) continue;
      b.frozen = 8; b.vx *= 0.2; b.vy *= 0.2; b.vz *= 0.2; this.bus.emit('body:frozen', { body: b });
    }
    for (const i of [...this.damage.burning]) {
      const bb = this.buildings.bb, cx = (bb[4 * i] + bb[4 * i + 2]) / 2, cz = (bb[4 * i + 1] + bb[4 * i + 3]) / 2, ty = this.buildings.top[i];
      const ox = cx - eye[0], oy = ty - eye[1], oz = cz - eye[2], dist = Math.hypot(ox, oy, oz);
      if (dist > range || (ox * d[0] + oy * d[1] + oz * d[2]) / Math.max(dist, 1e-6) < cosMin) continue;
      this.damage.burning.delete(i); this.damage.hp.set(i, Math.max(this.damage.hpOf(i), this.damage.maxHp(i) * 0.55));
      this.fx.emit('ice', [cx, ty, cz], 12, [0, 6, 0], 6); this.bus.emit('fire:extinguished', { id: i });
    }
  }

  /** Burning buildings glow and smoulder; unattended fires eventually bring the building down. */
  _burn(dt, fs) {
    this._fireT += dt; if (this._fireT < 0.12) return; const step = this._fireT; this._fireT = 0;
    let shown = 0; const bb = this.buildings.bb;
    for (const i of [...this.damage.burning]) {
      const max = this.damage.maxHp(i), r = this.damage.damage(i, max * 0.005 * step, null); // ~100 s from "burning" to collapse
      if (r === 'collapsed' || r === 'gone') continue;
      const cx = (bb[4 * i] + bb[4 * i + 2]) / 2, cz = (bb[4 * i + 1] + bb[4 * i + 3]) / 2, ty = this.buildings.top[i];
      if (shown < 24 && Math.hypot(cx - fs.x, cz - fs.z) < 1800) { shown++; this.fx.emit('fire', [cx, ty - 2, cz], 2, [0, 5, 0], Math.min(14, (bb[4 * i + 2] - bb[4 * i]) * 0.5)); this.fx.emit('smoke', [cx, ty, cz], 1, [3, 8, 0], 8); }
    }
  }

  grab(eye, dir) {
    let best = null, bestScore = 0.7;
    for (const b of this.physics.bodies) {
      if (b.kind === 'debris') continue;
      const ox = b.x - eye[0], oy = b.y - eye[1], oz = b.z - eye[2], dist = Math.hypot(ox, oy, oz);
      if (dist > 60 || dist < 1e-6) continue;
      const cos = (ox * dir[0] + oy * dir[1] + oz * dir[2]) / dist;
      if (cos > bestScore) { bestScore = cos; best = b; }
    }
    if (!best) return null;
    this.held = best; best.pinned = true; best.asleep = false; best.frozen = 0; this.bus.emit('power:grab', { body: best });
    return best;
  }
  throwHeld(dir, fs, scale = 1) {
    const b = this.held; if (!b) return;
    this.held = null; b.pinned = false; b.asleep = false;
    const sp = (50 + Math.min(Math.hypot(fs.vx || 0, fs.vy || 0, fs.vz || 0) * 0.6, 160)) * scale;
    b.vx = dir[0] * sp; b.vy = dir[1] * sp; b.vz = dir[2] * sp; b.thrown = true;
    this.bus.emit('power:throw', { body: b, speed: sp });
  }

  /** Physics impact -> damage and effects. Wire as Physics' onImpact callback. */
  onImpact(e) {
    if (e.energy < 400) return;
    if (e.kind === 'building') {
      const r = this.damage.damage(e.id, e.energy * 0.05, e.point);
      this.fx.emit('dust', e.point, 6, [0, 2, 0], 2); this.fx.emit('spark', e.point, 8, [0, 4, 0], 2);
      if (r === 'burning') this.bus.emit('building:burning', { id: e.id });
      if (e.body.thrown) { e.body.hp -= 60; this.bus.emit('body:hit', { body: e.body, by: 'impact', hp: e.body.hp }); }
    } else if (e.kind === 'body') {
      for (const b of [e.body, e.other]) { b.hp -= e.energy * 0.01; this.bus.emit('body:hit', { body: b, by: 'collision', hp: b.hp }); }
      this.fx.emit('spark', e.point, 6, [0, 3, 0], 1.5);
    }
  }
}

/** The callback DamageModel calls when a building falls: hides it, throws debris, records it in the save. */
export function makeCollapseHandler({ state, index, city, physics, fx, bus, rng = Math.random, keyOf = null }) {
  return (info) => {
    index.kill(info.id); if (city?.collapse) city.collapse(info.id); else city?.hide?.(info.id); // the building comes down, then leaves rubble
    const d = state.world.destroyed || (state.world.destroyed = []);
    const key = keyOf ? keyOf(info.id) : info.id; // streamed buildings are saved by location, since slot ids change as tiles load
    if (key != null && d.length < 5000 && !d.includes(key)) d.push(key);
    state.stats.destroyed++;
    const n = Math.min(26, Math.max(6, Math.round(info.h / 6)));
    for (let k = 0; k < n; k++) physics?.add({ pos: [info.x + (rng() - 0.5) * 10, info.top - rng() * Math.min(info.h, 40), info.z + (rng() - 0.5) * 10], vel: [(rng() - 0.5) * 24, rng() * 8, (rng() - 0.5) * 24], radius: 0.8 + rng() * 1.4, mass: 4, kind: 'debris', bounce: 0.25 });
    const c = [info.x, info.base + Math.min(info.h * 0.5, 30), info.z];
    fx.emit('boom', c, 8, [0, 4, 0], 12); fx.emit('dust', [info.x, info.base + 6, info.z], 60, [0, 6, 0], Math.max(12, Math.sqrt(info.area)));
    fx.emit('smoke', [info.x, info.base + 15, info.z], 30, [0, 10, 0], 16);
    bus.emit('building:collapsed', info);
  };
}
