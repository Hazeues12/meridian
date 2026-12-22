// Each hero type's own two powers. Only the Paragon uses the shared heat beam and freeze breath (hero/powers.js);
// everyone else fights, rescues and moves in a way no other hero does:
//   Velocity   punches by lightning-dashing to a target; whirlwind is a vortex around the runner that strips fires
//   Tidecaller water jet (a beam that douses and knocks down); the wave is a travelling wall of water
//   Weaver     web shot and web net are projectiles that bind; nothing is hurt
//   Colossus   smash is a melee blow that wrecks what's in front; thunderclap is a 360° shockwave
//   Arcanist   bolts home on the nearest threat; the ward is a dome that keeps fire out and holds falling things
//   Blink      blinking onto a threat strikes it; snatch teleports a victim out (hero/kits.js)
//   Kinetic    force push throws everything in a cone; hold is a stasis bubble where you aim
//   Pyre       fireballs that burst; absorb draws fires into the body and feeds its energy
//   Bastion    a held pulse cannon (stuns thieves); micro-missiles home on up to four targets at once
//   Fulcrum    a gravity well that drags threats in and crushes them; a lift field that floats everything up
//   Rime       ice shards freeze what they hit in place; a frost wave kills fires and freezes everything in front
//   Arclight   chain lightning jumps from target to target; an electromagnetic pulse drops drones and kills stolen cars
// Targets: threat bodies (drones, villains, debris) in physics, fleeing suspects and stolen cars in traffic.

const hyp = Math.hypot;

/** The thing best lined up with the aim, within range: { kind:'threat'|'suspect'|'car', ref, x, y, z, d }. Pure apart from reads. */
export function aimTarget(g, eye, dir, range, cosMin = 0.9) {
  let best = null, bs = cosMin;
  const consider = (kind, ref, x, y, z) => {
    const ox = x - eye[0], oy = y - eye[1], oz = z - eye[2], d = hyp(ox, oy, oz); if (d > range || d < 0.5) return;
    const c = (ox * dir[0] + oy * dir[1] + oz * dir[2]) / d; if (c > bs) { bs = c; best = { kind, ref, x, y, z, d }; }
  };
  for (const b of g.physics?.bodies || []) if (b.kind === 'threat' && b.hp > 0 && !b.dead) consider('threat', b, b.x, b.y, b.z);
  for (const a of g.traffic?.peds || []) if (a.suspect && !a.bound && !a.rag) consider('suspect', a, a.x, (a.y || 0) + 1, a.z);
  for (const a of g.traffic?.cars || []) if (a.stolen && !a.bound && !a.dead) consider('car', a, a.x, (a.y || 0) + 1, a.z);
  return best;
}

/** Everything within r of p, nearest first. */
export function targetsNear(g, p, r) {
  const out = [], add = (kind, ref, x, y, z) => { const d = hyp(x - p[0], y - p[1], z - p[2]); if (d <= r) out.push({ kind, ref, x, y, z, d }); };
  for (const b of g.physics?.bodies || []) if ((b.kind === 'threat' && b.hp > 0 && !b.dead) || b.kind === 'debris') add(b.kind === 'debris' ? 'debris' : 'threat', b, b.x, b.y, b.z);
  for (const a of g.traffic?.peds || []) if (a.suspect && !a.bound && !a.rag) add('suspect', a, a.x, (a.y || 0) + 1, a.z);
  for (const a of g.traffic?.cars || []) if (a.stolen && !a.bound && !a.dead) add('car', a, a.x, (a.y || 0) + 1, a.z);
  return out.sort((a, b) => a.d - b.d);
}

/** Holds a target without harm: a suspect is caught clean, a stolen car stops, a drone hangs still. */
export function bind(g, t, secs = 10) {
  const r = t.ref;
  if (t.kind === 'suspect') { r.bound = true; r.frozenT = 1e9; r.speed = 0; r.target = 0; r.detached = true; }
  else if (t.kind === 'car') { r.bound = true; r.stopT = 1e9; r.speed = 0; r.target = 0; }
  else { r.frozen = Math.max(r.frozen || 0, secs); r.vx *= 0.1; r.vy *= 0.1; r.vz *= 0.1; g.bus?.emit('body:frozen', { body: r }); }
  g.bus?.emit('hero:bind', { kind: t.kind });
}

/** A blow: hurts threats (energy blows are weakened against heat-proof villains), knocks suspects down, stops cars. */
export function strike(g, t, dmg, dir, { energy = false, push = 12 } = {}) {
  const r = t.ref;
  if (t.kind === 'threat' || t.kind === 'debris') {
    if (t.kind === 'threat') { const d = energy && r.data?.heatImmune ? dmg * 0.2 : dmg; r.hp -= d; g.bus?.emit('body:hit', { body: r, by: energy ? 'heat' : 'impact', hp: r.hp }); }
    r.asleep = false; r.pinned = false; r.vx += dir[0] * push; r.vy += dir[1] * push + push * 0.3; r.vz += dir[2] * push;
  } else if (t.kind === 'suspect') { g.bus?.emit('ped:struck', { agent: r, vel: [dir[0] * Math.min(push, 6), 2.5, dir[2] * Math.min(push, 6)] }); }
  else if (t.kind === 'car') { r.bound = true; r.stopT = 1e9; r.speed = 0; r.target = 0; }
}

/** Puts out burning buildings whose centre is within r of p (optionally only in a cone). Returns how many. */
export function douse(g, p, r, dir = null, cosMin = -1) {
  const B = g.buildings, D = g.damage; if (!B || !D) return 0; let n = 0;
  for (const i of [...D.burning]) {
    const cx = (B.bb[4 * i] + B.bb[4 * i + 2]) / 2, cz = (B.bb[4 * i + 1] + B.bb[4 * i + 3]) / 2, ty = B.top[i];
    const ox = cx - p[0], oy = Math.min(0, ty - p[1]), oz = cz - p[2], d = hyp(ox, oy, oz);
    if (d > r || (dir && (ox * dir[0] + oz * dir[2]) / Math.max(1e-6, hyp(ox, oz)) < cosMin)) continue;
    D.burning.delete(i); D.hp.set(i, Math.max(D.hpOf(i), D.maxHp(i) * 0.55)); g.bus?.emit('fire:extinguished', { id: i }); n++;
    g.fx?.emit('smoke', [cx, ty, cz], 10, [0, 6, 0], 6);
  }
  return n;
}

/** Damages buildings around p (a giant's blow, a fireball): the damage model handles cracks, fire and collapse. */
export function batter(g, p, r, amount) {
  const B = g.buildings; if (!B?.queryRadius) return 0; let n = 0;
  B.queryRadius(p[0], p[2], r, (i) => { if (!B.alive[i] || B.top[i] < p[1] - r) return; g.damage?.damage(i, amount, p); n++; });
  return n;
}

export class Abilities {
  constructor(game) { this.g = game; this.shots = []; this.fields = []; this.cd = 0; this.cd2 = 0; this.whirl = 0; this.prev = {}; }

  reset() { this.shots.length = 0; this.fields.length = 0; this.cd = this.cd2 = 0; this.whirl = 0; }

  _spend(n, which) { n *= which ? this.S(which + 'Cost') : 1; const h = this.g.state.hero; if (h.energy < n) { if (!this._warnT) { this.g.ui?.toast?.('Not enough energy: rest, or soak up some sun', 1.5); this._warnT = 2; } return false; } h.energy -= n; return true; }

  _shoot(kind, eye, dir, speed, range, onHit, trail) { this.shots.push({ kind, p: [...eye], v: dir.map((d) => d * speed), left: range / speed, onHit, trail }); }

  /** Per frame. a = the archetype; inp = this frame's input; aim gives yaw/pitch. */
  /** A learned skill's effect (hero/skills.js), 1 when none. */
  S(k) { return this.g.kits?.skill?.(k) ?? 1; }

  update(dt, inp, a) {
    const g = this.g, fs = g.fs, P = (k) => !!inp[k] && !this.prev[k];
    this._warnT = Math.max(0, (this._warnT || 0) - dt); this.cd = Math.max(0, this.cd - dt); this.cd2 = Math.max(0, this.cd2 - dt);
    const cp = Math.cos(g.aim.pitch), dir = [Math.sin(g.aim.yaw) * cp, Math.sin(g.aim.pitch), -Math.cos(g.aim.yaw) * cp], eye = [fs.x, fs.y + 0.55 * (a.scale || 1), fs.z];
    const busy = g.state.life.civilian || g.driving || g.interior?.active || g.creator?.open || g.space?.active;
    if (!busy) {
      const fn = this[a.id]; if (fn) fn.call(this, dt, inp, dir, eye, P, a);
    }
    this.prev = { fire1: !!inp.fire1, fire2: !!inp.fire2 };
    this._stepShots(dt); this._stepFields(dt);
  }

  // ---------- Velocity: lightning-dash punches, whirlwind vortex, wall running ----------
  velocity(dt, inp, dir, eye) {
    const g = this.g, fs = g.fs;
    if (inp.fire1 && this.cd <= 0) {
      const t = aimTarget(g, eye, dir, 45 * this.S('p1Range'), 0.82);
      if (t && this._spend(1.5, 'p1')) {
        if (t.d > 3) { // cross the gap faster than the eye can follow, leaving a streak
          const k = (t.d - 2) / t.d, from = [fs.x, fs.y, fs.z];
          fs.x += (t.x - fs.x) * k; fs.z += (t.z - fs.z) * k; fs.y = Math.max(fs.y, t.y - 1);
          for (let s = 0; s < 1; s += 0.08) g.fx?.emit('spark', [from[0] + (fs.x - from[0]) * s, from[1] + (fs.y - from[1]) * s, from[2] + (fs.z - from[2]) * s], 1, [0, 0, 0], 0.4);
        }
        if (t.kind === 'suspect') bind(g, t); else strike(g, t, 35 * this.S('p1'), dir, { push: 8 }); // a hundred light hits: a thief is disarmed before they fall, a drone is knocked apart
        g.avatar?.act?.('punch'); g.fx?.emit('spark', [t.x, t.y, t.z], 6, [0, 2, 0], 1.2); this.cd = 0.12 * this.S('p1Cd');
      } else if (!t) {
        const hit = g.powers?.castRay?.(eye, dir, 4);
        if (hit?.kind === 'building' && this._spend(0.5)) { g.damage?.damage(hit.id, 25, hit.point); g.fx?.emit('dust', hit.point, 4, [0, 2, 0], 1); g.avatar?.act?.('punch'); }
        this.cd = 0.12;
      }
    }
    if (inp.fire2 && this._spend(7 * dt, 'p2')) { // whirlwind: run circles so fast the air spins: fires starve, smoke clears, light things lift
      this.whirl += dt * 14; const R = 35 * this.S('p2'), c = [fs.x, fs.y, fs.z];
      douse(g, c, R);
      for (const t of targetsNear(g, c, R)) if (t.kind === 'debris' || t.kind === 'threat') { const r = t.ref, ox = r.x - c[0], oz = r.z - c[2], d = hyp(ox, oz) || 1; r.asleep = false; r.pinned = false; r.vx += (-oz / d * 18 - ox / d * 4) * dt * 3; r.vz += (ox / d * 18 - oz / d * 4) * dt * 3; r.vy += 9 * dt; }
      for (let k = 0; k < 3; k++) { const an = this.whirl + k * 2.1; g.fx?.emit('dust', [c[0] + Math.cos(an) * R * 0.5, c[1] - 0.5 + k, c[2] + Math.sin(an) * R * 0.5], 1, [-Math.sin(an) * 20, 3, Math.cos(an) * 20], 2); }
      fs.yaw += dt * 25; g.avatar?.act?.('spin');
    }
    // wall running: fast into a wall, the speed carries you straight up it
    if (fs.mode !== 'fly' && fs.hSpeed > 35 && inp.throttle > 0) {
      const h = hyp(dir[0], dir[2]) || 1, hit = g.powers?.castRay?.([fs.x, fs.y, fs.z], [dir[0] / h, 0, dir[2] / h], 3 + fs.hSpeed * dt * 2);
      if (hit?.kind === 'building') { fs.vy = Math.max(fs.vy, fs.hSpeed * 0.7); fs.wallRun = 0.3; g.fx?.emit('spark', [fs.x, fs.y - 0.8, fs.z], 1, [0, -3, 0], 0.5); }
    }
  }

  // ---------- Tidecaller: water jet is his beam (powers.js); the wave is his own ----------
  tidecaller(dt, inp, dir, eye, P) {
    const g = this.g, fs = g.fs;
    if (P('fire2') && this.cd2 <= 0 && this._spend(15, 'p2')) {
      const h = hyp(dir[0], dir[2]) || 1, d = [dir[0] / h, 0, dir[2] / h], k = this.S('p2');
      this.fields.push({ kind: 'wave', p: [fs.x + d[0] * 6, fs.y, fs.z + d[2] * 6], d, left: 3.2 * Math.sqrt(k), size: k, hit: new Set() });
      g.avatar?.act?.('push'); this.cd2 = 1.2 * this.S('p2Cd');
    }
  }

  // ---------- Weaver: webs that bind ----------
  weaver(dt, inp, dir, eye, P) {
    const g = this.g;
    if (inp.fire1 && this.cd <= 0) {
      if (!this._spend(1, 'p1')) return; this.cd = 0.3 * this.S('p1Cd'); g.avatar?.act?.('shoot');
      this._shoot('web', eye, dir, 150, 140 * this.S('p1Range'), (t, p) => { if (t) bind(g, t, 12 * this.S('p1')); g.fx?.emit('web', p, 10, [0, 0, 0], 1); }, 'web');
    }
    if (P('fire2') && this.cd2 <= 0 && this._spend(8, 'p2')) {
      this.cd2 = 1 * this.S('p2Cd'); g.avatar?.act?.('shoot');
      this._shoot('net', eye, dir, 90, 60, (t, p) => this._net(p), 'web');
    }
  }
  _net(p) { // a net opens where it lands: falling people and debris are caught, anyone fleeing inside is wrapped up
    const g = this.g, R = 12 * this.S('p2'); g.fx?.emit('web', p, 40, [0, 0, 0], R / 2);
    for (const t of targetsNear(g, p, R)) bind(g, t, 15);
    for (const a of g.traffic?.peds || []) if (a.rag && hyp(a.x - p[0], (a.y || 0) - p[1], a.z - p[2]) < 12 && a.rag.vy) a.rag.vy = Math.max(a.rag.vy, -1);
    this.fields.push({ kind: 'net', p: [...p], left: 6 });
  }

  // ---------- Colossus: smash and thunderclap ----------
  colossus(dt, inp, dir, eye, P) {
    const g = this.g, fs = g.fs, s = 2.1;
    if (P('fire1') && this.cd <= 0 && this._spend(3, 'p1')) {
      this.cd = 0.55 * this.S('p1Cd'); g.avatar?.act?.('smash'); const rr = this.S('p1Range');
      const c = [fs.x + dir[0] * 6 * rr, fs.y + dir[1] * 6 * rr, fs.z + dir[2] * 6 * rr];
      batter(g, c, 9 * rr, 900 * this.S('p1'));
      for (const t of targetsNear(g, c, 12 * rr)) strike(g, t, 220 * this.S('p1'), dir, { push: 45 });
      g.kits?.rage?.(6);
      g.fx?.emit('dust', c, 30, [dir[0] * 10, 6, dir[2] * 10], 8 * s / 2); if (g.heroics) g.heroics.shake = Math.max(g.heroics.shake, 0.6);
      g.bus?.emit('hero:impact', { point: c, energy: 900 });
    }
    if (P('fire2') && this.cd2 <= 0 && this._spend(20, 'p2')) { // two hands together: a ring of pressure that blows fires out and knocks everything flat
      this.cd2 = 2 * this.S('p2Cd'); g.avatar?.act?.('clap');
      const c = [fs.x, fs.y, fs.z], R = 70 * this.S('p2'); douse(g, c, R);
      for (const t of targetsNear(g, c, R)) { const ox = t.x - c[0], oy = t.y - c[1], oz = t.z - c[2], d = hyp(ox, oy, oz) || 1; strike(g, t, 70 * (1 - d / R), [ox / d, Math.max(0.2, oy / d), oz / d], { push: 30 * (1 - d / R) + 5 }); }
      this.fields.push({ kind: 'ring', p: c, r: 0, R, left: 0.8 }); if (g.heroics) g.heroics.shake = Math.max(g.heroics.shake, 1); g.bus?.emit('hero:impact', { point: c, energy: 400 });
    }
  }

  // ---------- Arcanist: homing bolts, the ward ----------
  arcanist(dt, inp, dir, eye, P) {
    const g = this.g, fs = g.fs;
    if (inp.fire1 && this.cd <= 0 && this._spend(3, 'p1')) {
      this.cd = 0.4 * this.S('p1Cd'); g.avatar?.act?.('cast'); const pw = this.S('p1');
      const lock = aimTarget(g, eye, dir, 400 * this.S('p1Range'), 0.6);
      const s = { kind: 'bolt', p: [...eye], v: dir.map((d) => d * 110), left: 5, lock, trail: 'magic' };
      s.onHit = (t, p) => { if (t?.kind === 'suspect') bind(g, t); else if (t) strike(g, t, 120 * pw, s.v.map((v) => v / 110), { energy: true, push: 10 }); else { const h = g.powers?.castRay?.(p, s.v.map((v) => v / 110), 3); if (h?.kind === 'building') g.damage?.damage(h.id, 60, p); } g.fx?.emit('magic', p, 20, [0, 2, 0], 3); };
      this.shots.push(s);
    }
    if (P('fire2') && this.cd2 <= 0 && this._spend(18, 'p2')) {
      this.cd2 = 3 * this.S('p2Cd'); g.avatar?.act?.('cast'); const k = this.S('p2');
      this.fields.push({ kind: 'ward', p: [fs.x, fs.y, fs.z], R: 30 * k, left: 10 * k });
    }
  }

  // ---------- Blink: a blink onto a threat is a strike (the move itself is in kits.js) ----------
  blink(dt, inp, dir, eye) {}
  /** Called by kits.js before an aimed blink: if a threat is lined up, blink to it and hit it. Returns true if it struck. */
  blinkStrike(eye, dir) {
    const g = this.g, fs = g.fs, t = aimTarget(g, eye, dir, 300 * this.S('p1Range'), 0.985); if (!t) return false;
    const d = hyp(t.x - fs.x, t.z - fs.z) || 1;
    g.fx?.emit('magic', [fs.x, fs.y, fs.z], 25, [0, 2, 0], 2);
    fs.x = t.x - (t.x - fs.x) / d * 1.8; fs.z = t.z - (t.z - fs.z) / d * 1.8; fs.y = Math.max(t.y - 0.5, (g.env?.groundAt?.(fs.x, fs.z) ?? 0) + 1.2); fs.vx = fs.vy = fs.vz = 0;
    if (t.kind === 'suspect') bind(g, t); else strike(g, t, 150 * this.S('p1'), dir, { push: 14 });
    g.fx?.emit('magic', [t.x, t.y, t.z], 25, [0, 2, 0], 2); g.avatar?.act?.('punch'); return true;
  }

  // ---------- Kinetic: force push, stasis bubble ----------
  kinetic(dt, inp, dir, eye, P) {
    const g = this.g;
    if (P('fire1') && this.cd <= 0 && this._spend(6, 'p1')) {
      this.cd = 0.45 * this.S('p1Cd'); g.avatar?.act?.('push'); const reach = 80 * this.S('p1Range'), pw = this.S('p1');
      for (const t of targetsNear(g, eye, reach)) {
        const ox = t.x - eye[0], oy = t.y - eye[1], oz = t.z - eye[2], d = hyp(ox, oy, oz) || 1;
        if ((ox * dir[0] + oy * dir[1] + oz * dir[2]) / d < 0.82) continue;
        strike(g, t, 30 * pw, dir, { push: 40 * pw * (1 - d / (reach * 1.25)) });
      }
      for (const b of g.physics?.bodies || []) { if (b === g.powers?.held || b.kind === 'threat' || b.kind === 'debris') continue; const ox = b.x - eye[0], oy = b.y - eye[1], oz = b.z - eye[2], d = hyp(ox, oy, oz) || 1; if (d < 80 && (ox * dir[0] + oy * dir[1] + oz * dir[2]) / d > 0.82) { b.asleep = false; b.pinned = false; b.vx += dir[0] * 25; b.vy += dir[1] * 25 + 5; b.vz += dir[2] * 25; } }
      for (let k = 0; k < 14; k++) g.fx?.emit('magic', [eye[0] + dir[0] * k * 5, eye[1] + dir[1] * k * 5, eye[2] + dir[2] * k * 5], 1, [dir[0] * 30, dir[1] * 30, dir[2] * 30], 1 + k * 0.3);
    }
    if (inp.fire2 && this._spend(9 * dt, 'p2')) { // hold: everything inside the bubble stops where it is
      const lock = aimTarget(g, eye, dir, 120, 0.95), h = !lock && g.powers?.castRay?.(eye, dir, 120); // the bubble settles on whatever you are looking at
      const c = lock ? [lock.x, lock.y, lock.z] : h ? h.point : [eye[0] + dir[0] * 60, eye[1] + dir[1] * 60, eye[2] + dir[2] * 60];
      let f = this.fields.find((x) => x.kind === 'stasis'); if (!f) { f = { kind: 'stasis', p: c, R: 18 * this.S('p2'), left: 0.2 }; this.fields.push(f); }
      f.p = c; f.left = 0.2; f.held = (f.held || 0) + dt; g.avatar?.act?.('hold');
    }
  }

  // ---------- Pyre: fireballs, absorb ----------
  pyre(dt, inp, dir, eye, P) {
    const g = this.g, fs = g.fs;
    if (inp.fire1 && this.cd <= 0 && this._spend(2.5, 'p1')) {
      this.cd = 0.25 * this.S('p1Cd'); g.avatar?.act?.('shoot'); const pw = this.S('p1'), br = 8 * this.S('p1Range');
      this._shoot('fireball', eye, dir, 120, 500, (t, p) => {
        g.fx?.emit('fire', p, 25, [0, 4, 0], br * 0.6); g.fx?.emit('smoke', p, 6, [0, 3, 0], 4);
        for (const u of targetsNear(g, p, br)) strike(g, u, (u.ref === t?.ref ? 90 : 40) * pw, dir, { energy: true, push: 8 });
        batter(g, p, 4, 120);
      }, 'fire');
    }
    if (inp.fire2) { // draw nearby fires into the body: they go out, and the flame grows stronger
      const before = g.state.hero.energy, n = douse(g, [fs.x, fs.y, fs.z], 70 * this.S('p2'), [dir[0], 0, dir[2]], 0.5);
      g.state.hero.energy = Math.min(g.powers?.cap ?? 100, before + n * 15 * this.S('regen'));
      for (let k = 0; k < 3; k++) { const r = 10 + Math.random() * 40; g.fx?.emit('fire', [fs.x + dir[0] * r, fs.y + dir[1] * r, fs.z + dir[2] * r], 1, [-dir[0] * r, -dir[1] * r, -dir[2] * r], 1); }
      g.avatar?.act?.('hold');
    }
  }

  // ---------- Bastion: pulse cannon, micro-missiles ----------
  bastion(dt, inp, dir, eye, P) {
    const g = this.g;
    if (inp.fire1 && this.cd <= 0 && this._spend(1.2, 'p1')) { // hold: a pulse every 0.15 s from the palm
      this.cd = 0.15 * this.S('p1Cd'); g.avatar?.act?.('shoot'); const pw = this.S('p1');
      this._shoot('pulse', eye, dir, 420, 700 * this.S('p1Range'), (t, p) => { if (t?.kind === 'suspect') bind(g, t); else if (t) strike(g, t, 45 * pw, dir, { energy: true, push: 6 }); else batter(g, p, 2, 40); g.fx?.emit('thrust', p, 6, [0, 2, 0], 1.2); }, 'thrust');
    }
    if (P('fire2') && this.cd2 <= 0 && this._spend(14, 'p2')) { // a rack of missiles, each locked on its own target
      this.cd2 = 2 * this.S('p2Cd'); g.avatar?.act?.('cast'); const n = 4 + Math.round((this.S('p2') - 1) * 4), pw = this.S('p2');
      const locks = targetsNear(g, eye, 600).filter((t) => t.kind !== 'debris' && ((t.x - eye[0]) * dir[0] + (t.y - eye[1]) * dir[1] + (t.z - eye[2]) * dir[2]) / Math.max(1, t.d) > 0.6).slice(0, n);
      for (let k = 0; k < n; k++) {
        const lock = locks.length ? locks[k % locks.length] : null, spread = [(Math.random() - 0.5) * 0.5, 0.35 + Math.random() * 0.3, (Math.random() - 0.5) * 0.5];
        const v = [dir[0] + spread[0], dir[1] + spread[1], dir[2] + spread[2]].map((x) => x * 80);
        const sh = { kind: 'missile', p: [eye[0], eye[1] + 0.6, eye[2]], v, left: 6, lock, trail: 'trail' };
        sh.onHit = (t, p) => { g.fx?.emit('boom', p, 1, [0, 0, 0], 5); g.fx?.emit('fire', p, 8, [0, 3, 0], 3); for (const u of targetsNear(g, p, 6)) if (u.kind === 'suspect') bind(g, u); else strike(g, u, (u.ref === t?.ref ? 110 : 40) * pw, sh.v.map((x) => x / 80), { energy: true, push: 14 }); g.audio?.sfx?.('punch'); };
        this.shots.push(sh);
      }
    }
  }

  // ---------- Fulcrum: gravity well, lift field ----------
  fulcrum(dt, inp, dir, eye, P) {
    const g = this.g;
    if (P('fire1') && this.cd <= 0 && this._spend(10, 'p1')) {
      this.cd = 1.2 * this.S('p1Cd'); g.avatar?.act?.('cast');
      const lock = aimTarget(g, eye, dir, 160 * this.S('p1Range'), 0.95), h = !lock && g.powers?.castRay?.(eye, dir, 160 * this.S('p1Range'));
      const c = lock ? [lock.x, lock.y, lock.z] : h ? h.point.map((v, k) => v - dir[k] * 2) : eye.map((v, k) => v + dir[k] * 120);
      this.fields.push({ kind: 'well', p: c, R: 30 * this.S('p1'), left: 4, pw: this.S('p1') });
    }
    if (inp.fire2 && this._spend(8 * dt, 'p2')) { // hold: gravity turns over inside the field, gently
      const lock = aimTarget(g, eye, dir, 150, 0.95), h = !lock && g.powers?.castRay?.(eye, dir, 150);
      const c = lock ? [lock.x, lock.y, lock.z] : h ? h.point : eye.map((v, k) => v + dir[k] * 60);
      let f = this.fields.find((x) => x.kind === 'lift'); if (!f) { f = { kind: 'lift', p: c, R: 22 * this.S('p2'), left: 0.2 }; this.fields.push(f); }
      f.p = c; f.left = 0.2; f.held = (f.held || 0) + dt; g.avatar?.act?.('hold');
    }
  }

  // ---------- Rime: ice shards, frost wave ----------
  rime(dt, inp, dir, eye, P) {
    const g = this.g, fs = g.fs;
    if (inp.fire1 && this.cd <= 0 && this._spend(1.5, 'p1')) {
      this.cd = 0.25 * this.S('p1Cd'); g.avatar?.act?.('shoot'); const pw = this.S('p1');
      this._shoot('shard', eye, dir, 160, 160 * this.S('p1Range'), (t, p) => { if (t) { bind(g, t, 6 * pw); if (t.kind === 'threat') strike(g, t, 40 * pw, dir, { push: 2 }); } g.fx?.emit('frost', p, 10, [0, 1, 0], 0.7); }, 'frost');
    }
    if (P('fire2') && this.cd2 <= 0 && this._spend(12, 'p2')) { // breath of frost in a cone: fires die, everything in it freezes where it stands
      this.cd2 = 1.5 * this.S('p2Cd'); g.avatar?.act?.('push'); const R = 60 * this.S('p2');
      douse(g, [fs.x, fs.y, fs.z], R, [dir[0], 0, dir[2]], 0.6);
      for (const t of targetsNear(g, eye, R)) { const ox = t.x - eye[0], oy = t.y - eye[1], oz = t.z - eye[2], d = hyp(ox, oy, oz) || 1; if ((ox * dir[0] + oy * dir[1] + oz * dir[2]) / d > 0.6) bind(g, t, 8 * this.S('p2')); }
      for (let k = 0; k < 30; k++) { const r = Math.random() * R, sp = 0.5; g.fx?.emit('frost', [eye[0] + dir[0] * r + (Math.random() - 0.5) * r * sp, eye[1] + dir[1] * r, eye[2] + dir[2] * r + (Math.random() - 0.5) * r * sp], 1, [dir[0] * 10, 0.5, dir[2] * 10], 0.6 + r * 0.015); }
    }
  }

  // ---------- Arclight: chain lightning, pulse ----------
  arclight(dt, inp, dir, eye, P) {
    const g = this.g, fs = g.fs;
    if (inp.fire1 && this.cd <= 0) {
      const first = aimTarget(g, eye, dir, 250 * this.S('p1Range'), 0.9);
      if (first && this._spend(4, 'p1')) {
        this.cd = 0.35 * this.S('p1Cd'); g.avatar?.act?.('cast'); const pw = this.S('p1'), hit = new Set([first.ref]); let from = eye, cur = first, dmg = 60 * pw;
        for (let jump = 0; cur && jump < 4 + Math.round((this.S('p1') - 1) * 3); jump++) { // the bolt leaps on to the nearest thing it has not hit yet
          this._arc(from, [cur.x, cur.y, cur.z]);
          if (cur.kind === 'suspect') bind(g, cur); else strike(g, cur, dmg, dir, { energy: true, push: 5 });
          from = [cur.x, cur.y, cur.z]; dmg *= 0.6;
          cur = targetsNear(g, from, 40).find((t) => !hit.has(t.ref) && t.kind !== 'debris'); if (cur) hit.add(cur.ref);
        }
      } else if (!first && this._spend(1)) { const h = g.powers?.castRay?.(eye, dir, 120); const to = h ? h.point : eye.map((v, k) => v + dir[k] * 120); this._arc(eye, to); if (h?.kind === 'building') g.damage?.damage(h.id, 20, h.point); this.cd = 0.35; g.avatar?.act?.('cast'); }
    }
    if (P('fire2') && this.cd2 <= 0 && this._spend(20, 'p2')) { // electromagnetic pulse: anything with a circuit stops
      this.cd2 = 4 * this.S('p2Cd'); g.avatar?.act?.('push'); const c = [fs.x, fs.y, fs.z], R = 60 * this.S('p2');
      for (const t of targetsNear(g, c, R)) { if (t.kind === 'threat') { const r = t.ref; r.frozen = 0; r.pinned = false; r.asleep = false; r.powerless = 6; r.hp -= 30; g.bus?.emit('body:hit', { body: r, by: 'impact', hp: r.hp }); } else if (t.kind === 'car') bind(g, t); else if (t.kind === 'suspect') bind(g, t); }
      this.fields.push({ kind: 'ring', p: c, r: 0, R, left: 0.6, fx: 'zap' }); for (let k = 0; k < 10; k++) { const an = k * 0.628; this.g.bolts?.add(c, [c[0] + Math.cos(an) * R * 0.8, c[1] + (Math.random() - 0.3) * 6, c[2] + Math.sin(an) * R * 0.8], { life: 0.35 }); }
    }
  }
  // ---------- Kaida: spirit shots, a charged spirit wave ----------
  kaida(dt, inp, dir, eye, P) {
    const g = this.g;
    if (inp.fire1 && this.cd <= 0 && this._spend(1, 'p1')) { this.cd = 0.12 * this.S('p1Cd'); g.avatar?.act?.('shoot'); const pw = this.S('p1'), side = (this._alt = !this._alt) ? 0.35 : -0.35;
      const from = [eye[0] + Math.cos(g.aim.yaw) * side, eye[1], eye[2] + Math.sin(g.aim.yaw) * side];
      this._shoot('spirit', from, dir, 220, 300 * this.S('p1Range'), (t, p) => { if (t?.kind === 'suspect') bind(g, t); else if (t) strike(g, t, 28 * pw, dir, { energy: true, push: 5 }); else batter(g, p, 1.5, 30); g.fx?.emit('spark', p, 6, [0, 2, 0], 0.8); }, 'spark'); }
    if (inp.fire2) { this._charge = Math.min(2.5, (this._charge || 0) + dt); g.avatar?.act?.('hold'); if (Math.random() < dt * 40) { const an = Math.random() * 6.28; g.fx?.emit('spark', [eye[0] + Math.cos(an) * 1.5, eye[1] + Math.sin(an) * 1.5, eye[2]], 1, [-Math.cos(an) * 3, -Math.sin(an) * 3, 0], 0.4); } }
    else if (this._charge > 0.25) { // let go: a wave of spirit energy through everything in a line
      const c = this._charge; this._charge = 0; const cost = 10 + c * 10; if (!this._spend(cost, 'p2')) return;
      g.avatar?.act?.('cast'); const R = 300 * this.S('p2Range'), w = 3 + c * 3, pw = this.S('p2') * (0.6 + c * 0.6);
      if (Math.abs(dir[1]) < 0.15) { const hl = Math.hypot(dir[0], dir[2]) || 1; dir = [dir[0] / hl, 0, dir[2] / hl]; } // fired level unless you clearly aim up or down
      for (const t of targetsNear(g, eye, R)) { const ox = t.x - eye[0], oy = t.y - eye[1], oz = t.z - eye[2], along = ox * dir[0] + oy * dir[1] + oz * dir[2]; if (along < 0) continue; const off = Math.hypot(ox - dir[0] * along, oy - dir[1] * along, oz - dir[2] * along); if (off < w) { if (t.kind === 'suspect') bind(g, t); else strike(g, t, 160 * pw, dir, { energy: true, push: 30 }); } }
      const h = g.powers?.castRay?.(eye, dir, R); if (h?.kind === 'building') g.damage?.damage(h.id, 400 * pw, h.point);
      for (let k = 0; k < 3; k++) g.bolts?.add(eye, eye.map((v, j) => v + dir[j] * (h ? Math.hypot(h.point[0] - eye[0], h.point[1] - eye[1], h.point[2] - eye[2]) : R)), { jag: w * 0.4, life: 0.35, color: [1, 0.85, 0.4], fork: false });
      for (let k = 0; k < 40; k++) { const d = Math.random() * R * 0.6; g.fx?.emit('spark', eye.map((v, j) => v + dir[j] * d), 1, [0, 1, 0], w * 0.5); }
      if (g.heroics) g.heroics.shake = Math.max(g.heroics.shake, 0.3 + c * 0.2); g.audio?.sfx?.('zap'); g.bus?.emit('hero:wave', { charge: c });
    } else this._charge = 0;
  }

  // ---------- Wildform: claws, roar ----------
  wildform(dt, inp, dir, eye, P) {
    const g = this.g, form = g.kits._form || 'cheetah';
    if (P('fire1') && this.cd <= 0 && this._spend(2, 'p1')) { this.cd = (form === 'bear' ? 0.6 : 0.3) * this.S('p1Cd'); g.avatar?.act?.('punch');
      const reach = (form === 'bear' ? 7 : 5) * (form === 'hawk' ? 1.5 : 1), dmg = { cheetah: 50, hawk: 40, bear: 110 }[form] * this.S('p1');
      if (form === 'cheetah') { g.fs.vx += dir[0] * 25; g.fs.vz += dir[2] * 25; } // a pounce
      for (const t of targetsNear(g, eye, reach + 3)) { const ox = t.x - eye[0], oz = t.z - eye[2], d = Math.hypot(ox, oz) || 1; if ((ox * dir[0] + oz * dir[2]) / d < 0.3) continue; if (t.kind === 'suspect') bind(g, t); else strike(g, t, dmg, dir, { push: form === 'bear' ? 20 : 8 }); }
      const h = g.powers?.castRay?.(eye, dir, reach); if (h?.kind === 'building' && form === 'bear') g.damage?.damage(h.id, 200 * this.S('p1'), h.point);
    }
    if (P('fire2') && this.cd2 <= 0 && this._spend(12, 'p2')) { this.cd2 = 3 * this.S('p2Cd'); g.avatar?.act?.('push'); const R = 30 * this.S('p2');
      for (const t of targetsNear(g, eye, R)) { if (t.kind === 'suspect') bind(g, t); else if (t.kind === 'threat') { t.ref.frozen = Math.max(t.ref.frozen || 0, 2); strike(g, t, 15, [t.x - eye[0], 0.3, t.z - eye[2]].map((v) => v / Math.max(1, t.d)), { push: 18 }); } }
      this.fields.push({ kind: 'ring', p: [eye[0], eye[1] - 1, eye[2]], r: 0, R, left: 0.6 }); if (g.heroics) g.heroics.shake = Math.max(g.heroics.shake, 0.3); g.bus?.emit('hero:roar', {});
    }
  }

  // ---------- Veil: phase strike, sleep touch ----------
  veil(dt, inp, dir, eye, P) {
    const g = this.g;
    if (P('fire1') && this.cd <= 0 && this._spend(3, 'p1')) { this.cd = 0.5 * this.S('p1Cd'); g.avatar?.act?.('punch'); // a hand straight through the casing
      const t = aimTarget(g, eye, dir, 8 * this.S('p1Range'), 0.8);
      if (t) { if (t.kind === 'suspect') bind(g, t); else if (t.kind === 'car') { bind(g, t); g.fx?.emit('spark', [t.x, t.y + 1, t.z], 20, [0, 3, 0], 1.5); } else strike(g, t, 130 * this.S('p1'), dir, { push: 2 }); g.fx?.emit('magic', [t.x, t.y, t.z], 15, [0, 1, 0], 1); }
    }
    if (P('fire2') && this.cd2 <= 0 && this._spend(10, 'p2')) { this.cd2 = 2 * this.S('p2Cd'); g.avatar?.act?.('push'); const R = 15 * this.S('p2'); let n = 0;
      for (const t of targetsNear(g, eye, R)) if (t.kind === 'suspect') { bind(g, t, 20); n++; }
      for (let k = 0; k < 20; k++) { const an = Math.random() * 6.28, r = Math.random() * R; g.fx?.emit('magic', [eye[0] + Math.cos(an) * r, eye[1] - 0.5, eye[2] + Math.sin(an) * r], 1, [0, 0.4, 0], 0.6); }
      if (n) g.ui?.toast?.(`${n} asleep`, 1.5);
    }
  }

  // ---------- Nightjar: strikes, smoke bombs ----------
  nightjar(dt, inp, dir, eye, P) {
    const g = this.g;
    if (P('fire1') && this.cd <= 0) { this.cd = 0.28 * this.S('p1Cd'); this._combo = ((this._combo || 0) + 1) % 4; g.avatar?.act?.('punch');
      for (const t of targetsNear(g, eye, 5)) { const ox = t.x - eye[0], oz = t.z - eye[2], d = Math.hypot(ox, oz) || 1; if ((ox * dir[0] + oz * dir[2]) / d < 0.4) continue; if (t.kind === 'suspect') bind(g, t); else strike(g, t, (this._combo === 3 ? 60 : 30) * this.S('p1'), dir, { push: this._combo === 3 ? 14 : 5 }); }
    }
    if (P('fire2') && this.cd2 <= 0 && this._spend(15, 'p2')) { this.cd2 = 2.5 * this.S('p2Cd'); g.avatar?.act?.('push');
      const h = g.powers?.castRay?.(eye, dir, 40), c = h ? h.point : eye.map((v, k) => v + dir[k] * 25), R = 18 * this.S('p2');
      g.fx?.emit('smoke', c, 40, [0, 1.5, 0], R * 0.7);
      for (const t of targetsNear(g, c, R)) { if (t.kind === 'suspect') bind(g, t); else if (t.kind === 'threat') t.ref.frozen = Math.max(t.ref.frozen || 0, 4); }
      g.bus?.emit('hero:smoke', {});
    }
  }

  // ---------- Verdant: thorn volley, roots ----------
  verdant(dt, inp, dir, eye, P) {
    const g = this.g;
    if (P('fire1') && this.cd <= 0 && this._spend(3, 'p1')) { this.cd = 0.45 * this.S('p1Cd'); g.avatar?.act?.('shoot'); const pw = this.S('p1');
      for (const sp of [-0.06, 0, 0.06]) { const d = [dir[0] * Math.cos(sp) - dir[2] * Math.sin(sp), dir[1], dir[0] * Math.sin(sp) + dir[2] * Math.cos(sp)];
        this._shoot('thorn', eye, d, 140, 120 * this.S('p1Range'), (t, p) => { if (t?.kind === 'suspect' || t?.kind === 'car') bind(g, t); else if (t) strike(g, t, 30 * pw, d, { push: 3 }); g.fx?.emit('leaf', p, 6, [0, 1, 0], 0.6); }, 'leaf'); }
    }
    if (P('fire2') && this.cd2 <= 0 && this._spend(14, 'p2')) { this.cd2 = 2 * this.S('p2Cd'); g.avatar?.act?.('cast');
      const h = g.powers?.castRay?.(eye, dir, 120), c = h ? h.point : eye.map((v, k) => v + dir[k] * 40), R = 14 * this.S('p2');
      for (const t of targetsNear(g, c, R + 4)) { if (t.kind === 'threat') { t.ref.frozen = Math.max(t.ref.frozen || 0, 5); t.ref.vy = -5; } else bind(g, t, 12); }
      for (let k = 0; k < 14; k++) { const an = Math.random() * 6.28, r = Math.random() * R, gy = g.env?.groundAt?.(c[0] + Math.cos(an) * r, c[2] + Math.sin(an) * r) ?? c[1], base = [c[0] + Math.cos(an) * r, gy, c[2] + Math.sin(an) * r]; g.bolts?.add(base, [base[0] + (Math.random() - 0.5) * 2, gy + 3 + Math.random() * 5, base[2] + (Math.random() - 0.5) * 2], { jag: 0.8, life: 1.5, color: [0.25, 0.55, 0.15], fork: false }); g.fx?.emit('leaf', base, 2, [0, 3, 0], 1); }
      g.fx?.emit('dust', c, 20, [0, 2, 0], R * 0.5); g.bus?.emit('hero:roots', {});
    }
  }

  // ---------- Umbra: shadow tendrils, darkness ----------
  umbra(dt, inp, dir, eye, P) {
    const g = this.g;
    if (P('fire1') && this.cd <= 0 && this._spend(4, 'p1')) { this.cd = 0.6 * this.S('p1Cd'); g.avatar?.act?.('cast');
      const t = aimTarget(g, eye, dir, 40 * this.S('p1Range'), 0.9);
      if (t) { g.bolts?.add(eye, [t.x, t.y, t.z], { jag: 1.5, life: 0.5, color: [0.25, 0.12, 0.45], fork: true }); if (t.kind === 'suspect') bind(g, t); else if (t.kind === 'threat') { const r = t.ref; r.pinned = false; r.asleep = false; r.vx = (eye[0] - t.x) * 1.5; r.vy = (eye[1] - t.y) * 1.5 + 4; r.vz = (eye[2] - t.z) * 1.5; strike(g, t, 50 * this.S('p1'), dir, { push: 0 }); } else bind(g, t); }
    }
    if (P('fire2') && this.cd2 <= 0 && this._spend(18, 'p2')) { this.cd2 = 5 * this.S('p2Cd'); g.avatar?.act?.('push'); const c = [g.fs.x, g.fs.y, g.fs.z], R = 25 * this.S('p2');
      for (const t of targetsNear(g, c, R)) { if (t.kind === 'threat') t.ref.frozen = Math.max(t.ref.frozen || 0, 6); else if (t.kind === 'suspect') bind(g, t); }
      this.fields.push({ kind: 'dark', p: c, R, left: 6 }); g.bus?.emit('hero:dark', {});
    }
  }

  // ---------- Echo: sonic blast, echolocation ----------
  echo(dt, inp, dir, eye, P) {
    const g = this.g;
    if (P('fire1') && this.cd <= 0 && this._spend(5, 'p1')) { this.cd = 0.6 * this.S('p1Cd'); g.avatar?.act?.('push'); const R = 50 * this.S('p1Range'), pw = this.S('p1');
      for (const t of targetsNear(g, eye, R)) { const ox = t.x - eye[0], oy = t.y - eye[1], oz = t.z - eye[2], d = Math.hypot(ox, oy, oz) || 1; if ((ox * dir[0] + oy * dir[1] + oz * dir[2]) / d < 0.75) continue; if (t.kind === 'suspect') bind(g, t); else strike(g, t, 40 * pw * (1 - d / (R * 1.2)), [ox / d, oy / d + 0.2, oz / d], { push: 22 }); }
      const h = g.powers?.castRay?.(eye, dir, R); if (h?.kind === 'building') { g.damage?.damage(h.id, 120 * pw, h.point); g.fx?.emit('spark', h.point, 20, [dir[0] * 4, 1, dir[2] * 4], 4); }
      for (let k = 1; k <= 5; k++) this.fields.push({ kind: 'ring', p: eye.map((v, j) => v + dir[j] * k * R / 6), r: 0, R: 2 + k * 1.5, left: 0.25 + k * 0.05, fx: 'sonic' });
    }
    if (P('fire2') && this.cd2 <= 0 && this._spend(12, 'p2')) { this.cd2 = 6 * this.S('p2Cd'); g.avatar?.act?.('cast'); const c = [g.fs.x, g.fs.y, g.fs.z]; let n = 0;
      for (const inc of g.director?.active?.() || []) { const s = inc.site || inc.pos; if (!s) continue; const sx = s.x ?? s[0], sz = s.z ?? s[2], d = Math.hypot(sx - c[0], sz - c[2]); if (d > 400 * this.S('p2')) continue; const left = Math.max(0, (inc.civilians || 0) - (inc.saved || 0) - (inc.lost || 0)); n += left; for (let k = 0; k < 12; k++) g.fx?.emit('sonic', [sx, (s.y ?? s[1] ?? c[1]) + k * 3, sz], 1, [0, 1, 0], 2); }
      g.kits._echoT = 10; g.kits.refresh(); this.fields.push({ kind: 'ring', p: c, r: 0, R: 120, left: 1.2, fx: 'sonic' });
      g.ui?.toast?.(n ? `You hear ${n} ${n === 1 ? 'person' : 'people'} trapped nearby. Rescues are faster for 10 s.` : 'Nobody trapped within earshot.', 3); g.bus?.emit('hero:echo', { n });
    }
  }

  // ---------- Minim: sting darts (the growing is in the kit) ----------
  minim(dt, inp, dir, eye, P) {
    const g = this.g;
    if (P('fire1') && this.cd <= 0 && this._spend(1.5, 'p1')) { this.cd = 0.3 * this.S('p1Cd'); g.avatar?.act?.('shoot'); const pw = this.S('p1') * (g.kits._tiny ? 2 : 1);
      this._shoot('sting', eye, dir, 180, 120 * this.S('p1Range'), (t, p) => { if (t?.kind === 'suspect') bind(g, t); else if (t) strike(g, t, 25 * pw, dir, { energy: true, push: 3 }); g.fx?.emit('spark', p, 5, [0, 1, 0], 0.4); }, 'spark'); }
  }

  /** A jagged lightning streak between two points. */
  _arc(a, b) { this.g.bolts?.add(a, b); this.g.fx?.emit('zap', b, 6, [0, 2, 0], 0.4); } // a jagged line of lightning, sparks where it lands

  // ---------- shared machinery: projectiles and lasting fields ----------
  _stepShots(dt) {
    const g = this.g;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      if (s.lock) { // homing: steer toward the locked target
        const r = s.lock.ref, tx = r.x, ty = (r.y || 0) + (s.lock.kind === 'threat' ? 0 : 1), tz = r.z, sp = hyp(...s.v), ox = tx - s.p[0], oy = ty - s.p[1], oz = tz - s.p[2], d = hyp(ox, oy, oz) || 1;
        const k = Math.min(1, dt * 6); s.v = [s.v[0] + (ox / d * sp - s.v[0]) * k, s.v[1] + (oy / d * sp - s.v[1]) * k, s.v[2] + (oz / d * sp - s.v[2]) * k];
      }
      const step = hyp(...s.v) * dt, d = s.v.map((v) => v * dt / Math.max(step, 1e-6));
      let t = null, best = step + 1.5;
      for (const u of targetsNear(g, s.p, step + 3)) { if (u.kind === 'debris') continue; const ox = u.x - s.p[0], oy = u.y - s.p[1], oz = u.z - s.p[2], along = ox * d[0] + oy * d[1] + oz * d[2]; if (along < -1 || along > step + 1) continue; const off = hyp(ox - d[0] * along, oy - d[1] * along, oz - d[2] * along); if (off < (u.kind === 'car' ? 2.5 : 1.8) && along < best) { best = along; t = u; } }
      const wall = !t && g.powers?.castRay?.(s.p, d, step);
      if (t || (wall && wall.kind !== 'foliage' && wall.kind !== 'body') || (s.left -= dt) <= 0) {
        const p = t ? [t.x, t.y, t.z] : wall ? wall.point : s.p;
        s.onHit?.(t, p); this.shots.splice(i, 1); continue;
      }
      s.p = [s.p[0] + s.v[0] * dt, s.p[1] + s.v[1] * dt, s.p[2] + s.v[2] * dt];
      g.fx?.emit(s.trail || 'spark', s.p, 1, [0, 0, 0], s.kind === 'fireball' ? 1.6 : 0.5);
    }
  }

  _stepFields(dt) {
    const g = this.g;
    for (let i = this.fields.length - 1; i >= 0; i--) {
      const f = this.fields[i]; f.left -= dt;
      if (f.kind === 'wave') { // the wall of water rolls forward, putting out fires and sweeping threats away
        const sp = 45; f.p[0] += f.d[0] * sp * dt; f.p[2] += f.d[2] * sp * dt; f.p[1] = (g.env?.groundAt?.(f.p[0], f.p[2]) ?? f.p[1]) + 1;
        const sz = f.size || 1; douse(g, f.p, 18 * sz);
        for (const t of targetsNear(g, f.p, 14 * sz)) if (!f.hit.has(t.ref)) { f.hit.add(t.ref); if (t.kind === 'suspect') bind(g, t); else strike(g, t, 50, [f.d[0], 0.3, f.d[2]], { push: 25 }); }
        for (let k = -3; k <= 3; k++) g.fx?.emit('spray', [f.p[0] - f.d[2] * k * 4, f.p[1] + 1, f.p[2] + f.d[0] * k * 4], 1, [f.d[0] * 20, 7, f.d[2] * 20], 2.5);
      } else if (f.kind === 'ward') { // inside the dome: no fire, falling things float, threats are pushed out
        douse(g, f.p, f.R);
        for (const t of targetsNear(g, f.p, f.R)) { const r = t.ref; if (t.kind === 'threat') { const ox = r.x - f.p[0], oz = r.z - f.p[2], d = hyp(ox, oz) || 1; r.vx += ox / d * 30 * dt; r.vz += oz / d * 30 * dt; } else if (t.kind === 'debris' && r.vy < -2) r.vy = -2; }
        if (Math.random() < dt * 20) { const an = Math.random() * 6.28; g.fx?.emit('magic', [f.p[0] + Math.cos(an) * f.R, f.p[1] + Math.random() * 10, f.p[2] + Math.sin(an) * f.R], 1, [0, 1, 0], 1.5); }
      } else if (f.kind === 'stasis') {
        for (const t of targetsNear(g, f.p, f.R)) { if (t.kind === 'suspect' && f.held > 0.8) bind(g, t); else if (t.kind !== 'suspect' && t.kind !== 'car') { const r = t.ref; r.vx = r.vy = r.vz = 0; r.frozen = Math.max(r.frozen || 0, 0.3); } else if (t.kind === 'car') bind(g, t); }
        for (const b of g.physics?.bodies || []) if (b !== g.powers?.held && hyp(b.x - f.p[0], b.y - f.p[1], b.z - f.p[2]) < f.R) { b.vx *= 0.5; b.vy = Math.max(b.vy * 0.5, -0.5); b.vz *= 0.5; }
        if (Math.random() < dt * 30) { const an = Math.random() * 6.28, el = Math.random() * 3.14 - 1.57; g.fx?.emit('magic', [f.p[0] + Math.cos(an) * Math.cos(el) * f.R, f.p[1] + Math.sin(el) * f.R, f.p[2] + Math.sin(an) * Math.cos(el) * f.R], 1, [0, 0, 0], 1.2); }
      } else if (f.kind === 'well') { // a point of crushing gravity: everything nearby falls into it
        for (const t of targetsNear(g, f.p, f.R)) {
          const r = t.ref, ox = f.p[0] - t.x, oy = f.p[1] - t.y, oz = f.p[2] - t.z, d = hyp(ox, oy, oz) || 1;
          if (t.kind === 'suspect' || t.kind === 'car') { if (d < f.R * 0.6) bind(g, t); continue; }
          r.asleep = false; r.pinned = false; const pull = 60 * dt * (1 - d / (f.R * 1.2)); r.vx += ox / d * pull * 3; r.vy += oy / d * pull * 3; r.vz += oz / d * pull * 3;
          if (t.kind === 'threat' && d < 6) { r.hp -= 70 * (f.pw || 1) * dt; g.bus?.emit('body:hit', { body: r, by: 'impact', hp: r.hp }); }
        }
        for (let k = 0; k < 4; k++) { const an = Math.random() * 6.28, rr = f.R * (0.3 + Math.random() * 0.7); g.fx?.emit('grav', [f.p[0] + Math.cos(an) * rr, f.p[1] + (Math.random() - 0.5) * rr * 0.6, f.p[2] + Math.sin(an) * rr], 1, [-Math.cos(an) * rr * 1.5, 0, -Math.sin(an) * rr * 1.5], 1.2); }
      } else if (f.kind === 'lift') { // gravity turned over: things drift up, falling people are caught, thieves float off their feet
        for (const t of targetsNear(g, f.p, f.R)) { const r = t.ref; if (t.kind === 'suspect') { if (f.held > 0.8) bind(g, t); } else if (t.kind !== 'car') { r.asleep = false; r.pinned = false; r.vy = Math.max(r.vy, 3); r.vx *= 0.95; r.vz *= 0.95; } }
        for (const b of g.physics?.bodies || []) if (b !== g.powers?.held && hyp(b.x - f.p[0], b.y - f.p[1], b.z - f.p[2]) < f.R) { b.asleep = false; b.vy = Math.max(b.vy, 2.5); }
        for (const a of g.traffic?.peds || []) if (a.rag && hyp(a.x - f.p[0], (a.y || 0) - f.p[1], a.z - f.p[2]) < f.R && a.rag.vy) a.rag.vy = Math.max(a.rag.vy, 0.5);
        if (Math.random() < dt * 30) { const an = Math.random() * 6.28, rr = Math.random() * f.R; g.fx?.emit('grav', [f.p[0] + Math.cos(an) * rr, f.p[1] - f.R * 0.3, f.p[2] + Math.sin(an) * rr], 1, [0, 6, 0], 1); }
      } else if (f.kind === 'dark') { // a dome of night: drifting black motes, everything inside stays blind
        for (const t of targetsNear(g, f.p, f.R)) if (t.kind === 'threat') t.ref.frozen = Math.max(t.ref.frozen || 0, 0.3);
        for (let k = 0; k < 3; k++) { const an = Math.random() * 6.28, el = Math.random() * 1.5, r = f.R * (0.8 + Math.random() * 0.2); g.fx?.emit('grav', [f.p[0] + Math.cos(an) * Math.cos(el) * r, f.p[1] + Math.sin(el) * r, f.p[2] + Math.sin(an) * Math.cos(el) * r], 1, [0, 0, 0], 1.5); }
      } else if (f.kind === 'ring') {
        f.r += (f.R / 0.8) * dt; for (let k = 0; k < 10; k++) { const an = Math.random() * 6.28; g.fx?.emit(f.fx || 'dust', [f.p[0] + Math.cos(an) * f.r, f.p[1] - 0.5, f.p[2] + Math.sin(an) * f.r], 1, [Math.cos(an) * 12, 2, Math.sin(an) * 12], 3); }
      }
      if (f.left <= 0) this.fields.splice(i, 1);
    }
  }
}
