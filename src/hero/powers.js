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
  _spend(amount) { amount *= this.costMul ?? 1; const h = this.state.hero; if (h.energy < amount) { h.energy = Math.max(0, h.energy); return false; } h.energy = Math.max(0, h.energy - amount); return true; } // costMul: the fortress lab makes powers cheaper

  /** Nearest thing along the ray: a building, a physics body or the ground. */
  castRay(o, d, range) {
    let best = null;
    const bs = this.env.buildingsActive ? this.buildings : null;
    if (bs) { const h = bs.raycast(o[0], o[1], o[2], o[0] + d[0] * range, o[1] + d[1] * range, o[2] + d[2] * range); if (h) best = { kind: 'building', t: Math.hypot(h.x - o[0], h.y - o[1], h.z - o[2]), point: [h.x, h.y, h.z], id: h.i, normal: [h.nx, h.ny, h.nz] }; }
    const loose = this.env.looseRay?.(o, d, range); if (loose && (!best || loose.t < best.t)) best = loose;
    for (const b of this.physics.bodies) {
      if (b === this.held) continue;
      const ox = b.x - o[0], oy = b.y - o[1], oz = b.z - o[2], tc = ox * d[0] + oy * d[1] + oz * d[2];
      if (tc < 0 || tc > range) continue;
      const d2 = ox * ox + oy * oy + oz * oz - tc * tc;
      if (d2 > b.r * b.r) continue;
      const t = tc - Math.sqrt(b.r * b.r - d2);
      if (!best || t < best.t) best = { kind: 'body', t, point: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], body: b };
    }
    const plant=this.env.castFoliage?.(o,d,range);
    if(plant&&(!best||plant.t<best.t))best=plant;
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
    hero.energy = clamp(Number.isFinite(hero.energy) ? hero.energy : 100, 0, 150); // over 100 only from overcharging in orbit (game/heroics.js)
    const eye = [fs.x, fs.y + 0.55, fs.z], dir = forwardOf(aim.yaw, clamp(aim.pitch, -1.5, 1.5));
    if (this.exhausted && hero.energy > 15) this.exhausted = false;
    let using = false;

    // heat vision
    const K = this.kit || {}, B = K.beam || {}, range = (B.range || 900) * (K.p1Range ?? 1), dpsMul = (this.heatMul ?? 1) * (B.dps ?? 1) * (K.p1 ?? 1); // the hero type's beam (hero/archetypes.js), scaled by skills (hero/skills.js)
    const wantHeat = !!inp.fire1 && !K.noPrimary && !this.held && !this.exhausted;
    this.heat.on = wantHeat && this._spend(COST.heat * dt * (K.p1Cost ?? 1));
    if (wantHeat && !this.heat.on) this.exhausted = true;
    if (this.heat.on) {
      using = true;
      const seam = this.hooks?.weld?.(eye, dir, dt * Math.min(2.5, dpsMul)), hit = seam ? { kind: 'seam', point: seam } : this.castRay(eye, dir, range), end = hit ? hit.point : [eye[0] + dir[0] * range, eye[1] + dir[1] * range, eye[2] + dir[2] * range];
      if (!B.douse && !B.bind && !B.push && !seam) this.env.sear?.(eye, dir, hit, dt, range); // it cuts what it crosses (world/ruins.js)
      this.lastHit = hit; this.beam?.set([eye[0] + dir[0] * 0.6, eye[1] - 0.05, eye[2] + dir[2] * 0.6], end, true);
      if (hit) {
        this.fx.emit('spark', hit.point, 3, [0, 4, 0], 1);
        if (hit.kind === 'building' && B.douse) { // a water jet puts fires out instead of starting them
          if (this.damage.burning.has(hit.id)) { this.damage.burning.delete(hit.id); this.bus.emit('fire:extinguished', { id: hit.id }); }
          this.fx.emit('spray', hit.point, 4, [0, 5, 0], 2);
        } else if (hit.kind === 'building' && B.bind) { this.fx.emit('web', hit.point, 2, [0, 0, 0], 0.4);
        } else if (hit.kind === 'body' && (B.bind || B.douse || B.push)) { // webs bind, water knocks down, force pushes: no one gets hurt
          const b = hit.body; if (B.bind || B.douse) { b.frozen = 8; b.vx *= 0.2; b.vy *= 0.2; b.vz *= 0.2; this.bus.emit('body:frozen', { body: b }); }
          if (B.push || B.douse) { b.asleep = false; b.pinned = false; b.vx += dir[0] * 30 * dt * 20; b.vy += 4; b.vz += dir[2] * 30 * dt * 20; }
          this.fx.emit(B.bind ? 'web' : B.douse ? 'spray' : 'magic', hit.point, 2, [0, 1, 0], 0.6);
        } else if (hit.kind === 'building') {
          const r = this.damage.damage(hit.id, HEAT_DPS_BUILDING * dt * dpsMul, hit.point);
          if (r === 'burning') this.bus.emit('building:burning', { id: hit.id });
          this.fx.emit('smoke', hit.point, 1, [0, 3, 0], 1);
        } else if (hit.kind==='foliage') {
          this.env.heatFoliage?.(hit.plant,dt*1.7,dir[0],dir[2]);
        } else if (hit.kind === 'body') {
          if (hit.body.data?.heatImmune) this.fx.emit('smoke', hit.point, 2, [0, 2, 0], 1.2); else { hit.body.hp -= HEAT_DPS_BODY * dt * dpsMul; this.bus.emit('body:hit', { body: hit.body, by: 'heat', hp: hit.body.hp }); }
          this.fx.emit('fire', hit.point, 2, [0, 3, 0], 0.8);
        } else if (hit.kind !== 'seam') this.fx.emit('smoke', hit.point, 1, [0, 3, 0], 1);
      }
    } else this.beam?.set([0, 0, 0], [0, 1, 0], false);

    // freeze breath: cone in front of the hero
    const wantFreeze = !!inp.fire2 && !K.noSecondary && !this.exhausted; // other hero types have their own second power (hero/abilities.js)
    this.freeze.on = wantFreeze && this._spend(COST.freeze * dt * (this.kit?.p2Cost ?? 1));
    if (wantFreeze && !this.freeze.on) this.exhausted = true;
    if (this.freeze.on) {
      using = true; this._freezeT += dt;
      const o = [eye[0] + dir[0] * 1.2, eye[1] - 0.2, eye[2] + dir[2] * 1.2];
      this.fx.emit(K.cone || 'ice', o, 4, [dir[0] * 40, dir[1] * 40, dir[2] * 40], 0.6);
      const fr = 90 * Math.sqrt(this.freezeMul ?? 1) * (this.kit?.p2 ?? 1); // growth: freeze breath reaches further and works faster
      const out = this._freezeCone(eye, dir, fr, 0.42);
      if (K.cone === 'fire' && out) hero.energy = Math.min(this.maxEnergy ?? 100, hero.energy + 12 * out); // the living flame feeds on the fires it draws in
      this.bus.emit('power:freeze', { pos: eye, dir, range: fr, cos: 0.42, dt: dt * (this.freezeMul ?? 1) });
    }

    // grab / throw (Q toggles)
    if (inp.grab) { if (!this.held && !this.heldBuilding && this.hooks?.brace?.(fs)) { /* took hold of a falling bridge, or let it go */ } else if (this.heldBuilding) this._throwBuilding(dir, fs); else if (this.held) this.throwHeld(dir, fs); else if (!this.grab(eye, dir) && this.hooks?.lift) this.heldBuilding = this.hooks.lift(eye, dir); }
    if (this.heldBuilding) { // holding a whole building: costs energy by its weight; out of energy, it drops
      using = true; const m = this.heldBuilding.box.m;
      if (!this._spend(COST.hold * (1 + m / 2e7) * dt)) { this.hooks.drop(); this.heldBuilding = null; this.bus.emit('power:drop', {}); }
      else this.hooks.carry([eye[0] + dir[0] * (this.heldBuilding.box.r + 18), eye[1] + dir[1] * (this.heldBuilding.box.r + 18), eye[2] + dir[2] * (this.heldBuilding.box.r + 18)], dt);
    }
    if (this.held) {
      using = true; if (!this._spend(COST.hold * dt)) this.throwHeld(dir, fs, 0.2);
      const b = this.held;
      if (b) { b.x += (eye[0] + dir[0] * (b.r + 4) - b.x) * Math.min(1, dt * 14); b.y += (eye[1] + dir[1] * (b.r + 4) - b.y) * Math.min(1, dt * 14); b.z += (eye[2] + dir[2] * (b.r + 4) - b.z) * Math.min(1, dt * 14); b.vx = fs.vx; b.vy = fs.vy; b.vz = fs.vz; }
    }

    if (this.kit?.noSenses) { this.hearing = false; this.xray = false; }
    else if (inp.hearing) this.hearing = !this.hearing && hero.energy > 1;
    if (!this.kit?.noSenses && inp.xray) this.xray = !this.xray && hero.energy > 1;
    if (this.hearing) { using = true; if (!this._spend(COST.hearing * dt)) this.hearing = false; }
    if (this.xray) { using = true; if (!this._spend(COST.xray * dt)) this.xray = false; }

    const cap = (this.maxEnergy ?? 100) + (this.kit?.energyAdd || 0); this.cap = cap; // solarMul: sunlight where you are (sim/solar.js); regenMul: the training hall
    if (!using && !this.kit?.ownRegen && hero.energy < cap) hero.energy = Math.min(cap, hero.energy + (REGEN + (fs.grounded ? REGEN_GROUND : 0)) * (this.regenMul ?? 1) * (this.solarMul ?? 1) * dt);
    this._burn(dt, fs);
  }

  _freezeCone(eye, d, range, cosMin) {
    let out = 0;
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
      this.fx.emit('ice', [cx, ty, cz], 12, [0, 6, 0], 6); this.bus.emit('fire:extinguished', { id: i }); out++;
    }
    return out;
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
      if (dist > (this.kit?.grabRange || 60) || dist < 1e-6) continue;
      const cos = (ox * dir[0] + oy * dir[1] + oz * dir[2]) / dist;
      if (cos > bestScore) { bestScore = cos; best = b; }
    }
    if (!best) return null;
    best._grabD = Math.hypot(best.x - eye[0], best.y - eye[1], best.z - eye[2]); this.held = best; best.pinned = true; best.asleep = false; best.frozen = 0; this.bus.emit('power:grab', { body: best });
    return best;
  }
  _throwBuilding(dir, fs) {
    const m = this.heldBuilding.box.m, sp = 25 + 140 / (1 + m / 4e7); // heavier goes slower: a house flies, a tower lumbers
    this.hooks.throw([dir[0] * sp + (fs.vx || 0), dir[1] * sp + (fs.vy || 0), dir[2] * sp + (fs.vz || 0)]);
    this.bus.emit('power:throw', { body: { x: this.heldBuilding.box.p[0], z: this.heldBuilding.box.p[2] }, speed: sp, building: true });
    this.heldBuilding = null;
  }
  throwHeld(dir, fs, scale = 1) {
    const b = this.held; if (!b) return;
    this.held = null; b.pinned = false; b.asleep = false;
    const sp = (50 + Math.min(Math.hypot(fs.vx || 0, fs.vy || 0, fs.vz || 0) * 0.6, 160)) * scale * (this.kit?.throwMul ?? 1); // a speedster's or a giant's throw goes much further
    b.vx = dir[0] * sp; b.vy = dir[1] * sp; b.vz = dir[2] * sp; b.thrown = true;
    this.bus.emit('power:throw', { body: b, speed: sp });
  }

  /** Physics impact -> damage and effects. Wire as Physics' onImpact callback. */
  onImpact(e) {
    if (e.energy < 400 || e.body.kind === 'debris') return; // gravel does not wreck buildings
    if (e.kind === 'building') {
      const r = this.damage.damage(e.id, e.energy * 0.05, e.point);
      this.fx.emit('dust', e.point, 6, [0, 2, 0], 2); this.fx.emit('spark', e.point, 8, [0, 4, 0], 2);
      if (r === 'burning') this.bus.emit('building:burning', { id: e.id });
      if (e.body.thrown) { e.body.hp -= 60; this.bus.emit('body:hit', { body: e.body, by: 'impact', hp: e.body.hp }); }
    } else if(e.kind==='ground'&&e.body.kind==='car'&&e.speed>6){
      e.body.hp-=e.energy*.021;this.bus.emit('body:hit',{body:e.body,by:'impact',hp:e.body.hp});
    } else if (e.kind === 'body') {
      for (const b of [e.body, e.other]) { b.hp -= e.energy * 0.01; this.bus.emit('body:hit', { body: b, by: 'collision', hp: b.hp }); }
      this.fx.emit('spark', e.point, 6, [0, 3, 0], 1.5);
    }
  }
}

/** The callback DamageModel calls when a building falls: hides it, throws debris, records it in the save. */
export function makeCollapseHandler({ state, index, city, physics, fx, bus, rng = Math.random, keyOf = null, debris = null, onUnsupported = null, blameless = () => false }) {
  return (info) => {
    let unsupported = null;
    // the building breaks into storey blocks with real physics (world/debris.js); if it cannot be cut, the old crumple animation
    const blocks = debris ? debris().fracture(info.id, { point: info.point, push: info.push }) : 0;
    index.kill(info.id);
    if (blocks) { city?.hide?.(info.id); city?._dropInterior?.(info.id); } else if (city?.collapse) city.collapse(info.id); else city?.hide?.(info.id);
    const d = state.world.destroyed || (state.world.destroyed = []);
    const key = keyOf ? keyOf(info.id) : info.id; // streamed buildings are saved by location, since slot ids change as tiles load
    if (key != null && d.length < 5000 && !d.includes(key)) d.push(key);
    if (!blameless()) state.stats.destroyed++;
    const solid = !!debris?.()?.ruins?.ready, n = solid ? 0 : blocks ? 6 : Math.min(26, Math.max(6, Math.round(info.h / 6)));
    for (let k = 0; k < n; k++) physics?.add({ pos: [info.x + (rng() - 0.5) * 10, info.top - rng() * Math.min(info.h, 40), info.z + (rng() - 0.5) * 10], vel: [(rng() - 0.5) * 24, rng() * 8, (rng() - 0.5) * 24], radius: 0.8 + rng() * 1.4, mass: 4, kind: 'debris', bounce: 0.25 });
    const c = [info.x, info.base + Math.min(info.h * 0.5, 30), info.z];
    if (!debris?.()?.ruins?.ready) fx.emit('boom', c, 8, [0, 4, 0], 12); fx.emit('dust', [info.x, info.base + 6, info.z], 60, [0, 6, 0], Math.max(12, Math.sqrt(info.area)));
    if (!solid) fx.emit('smoke', [info.x, info.base + 15, info.z], 30, [0, 10, 0], 16);
    bus.emit('building:collapsed', info);
    // parts stacked on this one (setbacks, towers on podiums) lose their support and come down too
    const bb = index.bb || [], x0 = bb[4 * info.id], z0 = bb[4 * info.id + 1], x1 = bb[4 * info.id + 2], z1 = bb[4 * info.id + 3];
    if (index.bb) index.queryRadius?.(info.x, info.z, Math.hypot(x1 - x0, z1 - z0) / 2 + 5, (j) => {
      if (j === info.id || !index.alive[j] || Math.abs(index.bot[j] - info.top) > 2.5) return;
      const cx = (bb[4 * j] + bb[4 * j + 2]) / 2, cz = (bb[4 * j + 1] + bb[4 * j + 3]) / 2;
      if (cx > x0 && cx < x1 && cz > z0 && cz < z1) (unsupported || (unsupported = [])).push(j);
    });
    if (unsupported) setTimeout(() => { for (const j of unsupported) if (index.alive[j]) onUnsupported?.(j, info); }, 0);
  };
}
