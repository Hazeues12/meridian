// Puts the chosen hero type (hero/archetypes.js) into play. Movement numbers go to the flight state (fs.kit), the
// two beam/cone powers are recoloured and retuned through powers.kit, and the moves that are not a beam or a cone
// (blink, portal, swing, wall climb, bullet time, rescue snatch, water weakness) run here each frame.
import { ARCHETYPE, ensureCharacter, padFor, hasSenses } from './archetypes.js';
import { Abilities, aimTarget, bind, targetsNear, strike } from './abilities.js';
import { SkillBook, TREES } from './skills.js';
import { JumpScars, rememberPlace, jumpCost } from '../world/jumpscar.js';
import { findPlaces } from '../data/place-search.js';

const MACH = 343;
// speedster top speed per speed tier (the same 1–5 keys as flight): jog, highway, race car, past sound, Mach 3
export const RUN_SPEEDS = [12, 45, 120, 2 * MACH, 3 * MACH];

/** Movement settings for fs.kit, from an archetype. Pure, for tests. */
export function movementFor(a, S = () => 1) {
  const k = { flyMul: a.flyMul || 1, swimMul: a.swimMul || 1, flyCap: a.flyCap ? a.flyCap * S('move') : undefined, moveMul: a.flyCap ? 1 : S('move') };
  if (a.move !== 'fly') k.noFly = true;
  if (a.move === 'run') { const sp = a.runSpeeds || RUN_SPEEDS; k.runSpeed = (tier) => sp[Math.max(0, Math.min(4, tier | 0))] * (a.runSpeeds ? S('move') : 1); k.waterRun = true; } // the Rime skates on fresh ice, so water holds her too
  if (a.jump) k.jump = a.jump * S('jump');
  if (a.leapFwd) k.leapFwd = a.leapFwd * S('jump');
  if (a.superJump) k.superJump = a.superJump * S('special');
  const R = a.rescue || {};
  k.rescue = { range: (R.range || 45) * S('rescueRange'), secs: (R.secs || 1.4) * S('rescueSecs'), alt: R.alt || 16, batch: (R.batch || 1) + S('rescueBatchAdd'), verb: R.verb, water: R.water };
  return k;
}

/** Where a blink or portal lands: along the aim, stopped short of whatever is in the way, never below ground. Pure. */
export function blinkTarget(eye, dir, range, hitDist, groundAt) {
  const d = Math.max(4, Math.min(range, hitDist != null ? hitDist - 3 : range));
  const x = eye[0] + dir[0] * d, z = eye[2] + dir[2] * d;
  const g = groundAt ? groundAt(x, z) : 0;
  return { x, y: Math.max(eye[1] + dir[1] * d, (Number.isFinite(g) ? g : 0) + 1.2), z, d };
}

/** One rope-swing step: keeps the hero on a line of length L from the anchor and lets gravity swing them. Pure. */
export function swingStep(s, anchor, L, dt) {
  const dx = s.x - anchor[0], dy = s.y - anchor[1], dz = s.z - anchor[2], r = Math.hypot(dx, dy, dz) || 1;
  if (r < L) return false;
  const nx = dx / r, ny = dy / r, nz = dz / r, out = s.vx * nx + s.vy * ny + s.vz * nz;
  if (out > 0) { s.vx -= out * nx; s.vy -= out * ny; s.vz -= out * nz; } // the line pulls; it never pushes
  s.x = anchor[0] + nx * L; s.y = anchor[1] + ny * L; s.z = anchor[2] + nz * L;
  return true;
}

export class Kits {
  constructor(game) { this.g = game; this.scars = new JumpScars(game); this.skills = new SkillBook(game.state); this._xpHooks(); this.abilities = new Abilities(game); this.a = ARCHETYPE.paragon; this._shift = false; this._fire = false; this.swing = null; this.slow = false; }

  /** Applies a saved character: movement, powers, look. */
  apply(c) {
    const g = this.g, ch = ensureCharacter(c), a = ARCHETYPE[ch.archetype];
    this.a = a; this.char = ch; g.state.character = ch; this._resetForms();
    if (a.forms) this.a = { ...a, ...a.forms.cheetah }; // the shapeshifter starts as a cheetah
    this.refresh();
    if (a.move !== 'fly' && g.fs.mode === 'fly' && !g.fs.depth) g.fs.mode = 'ground';
    this.abilities.reset(); if (g.avatar) { g.avatar.style = a.style; g.avatar.onAct = (n) => g.audio?.sfx?.(({ velocity: { punch: 'punch', spin: 'whirl' }, tidecaller: { push: 'wave' }, weaver: { shoot: 'web' }, colossus: { smash: 'smash', clap: 'clap' }, arcanist: { cast: 'cast' }, blink: { punch: 'blink' }, kinetic: { push: 'push', hold: 'hold' }, pyre: { shoot: 'fireball', hold: 'absorb' }, bastion: { shoot: 'pulse', cast: 'missile' }, fulcrum: { cast: 'grav', hold: 'hold' }, rime: { shoot: 'ice', push: 'frost' }, arclight: { cast: 'zap', push: 'emp' }, kaida: { shoot: 'pulse', cast: 'zap' }, wildform: { punch: 'punch', push: 'smash' }, veil: { punch: 'blink', push: 'cast' }, nightjar: { punch: 'punch', push: 'frost' }, verdant: { shoot: 'web', cast: 'web' }, umbra: { cast: 'grav', push: 'grav' }, echo: { push: 'emp', cast: 'clap' }, minim: { shoot: 'pulse', hold: 'smash' } })[a.id]?.[n]); } if (g.chase) g.chase.scale = a.scale || 1;
    this.abilities.reset(); if (g.avatar) g.avatar.style = a.style; if (g.chase) g.chase.scale = a.scale || 1;
    if (g.beam?.mesh) g.beam.mesh.material.color.setHex(a.beam.color);
    g.avatar?.setLook?.(ch, a); g.online?.lookChanged();
    g.ui?.setKit?.(a);
    g.touch?.setKit?.(a, padFor(a), hasSenses(a));
    return ch;
  }

  /** A learned skill's combined effect for the current hero type (hero/skills.js). */
  skill(key) { const v = this.skills.effect(this.a.id, key); return key === 'rescueSecs' && this._echoT > 0 ? v * 0.5 : v; } // echolocation: you hear exactly where people are

  /** Re-applies the hero type and every learned skill to movement, powers, grab and rescue. */
  refresh() {
    const g = this.g, a = this.a, S = (k) => this.skill(k);
    if (g.fs) g.fs.kit = movementFor(a, S);
    if (g.powers) g.powers.kit = {
      beam: a.beam, cone: a.cone, grabRange: (a.grab?.range || 60) * S('grabRange'), throwMul: (a.grab?.throw || 1) * S('throw'), strength: (a.strength || 1) * S('lift'),
      noPrimary: a.id !== 'paragon' && a.id !== 'tidecaller', noSecondary: a.id !== 'paragon', noSenses: !hasSenses(a), ownRegen: a.id !== 'paragon', // only the Paragon uses the heat/freeze machinery; the Tidecaller keeps the beam for his water jet
      p1: S('p1'), p1Range: S('p1Range'), p1Cost: S('p1Cost'), p2: S('p2'), p2Cost: S('p2Cost'), energyAdd: S('energyAdd'),
    };
  }

  /** Learn a skill for the current hero type. */
  learn(id) { const ok = this.skills.learn(this.a.id, id); if (ok) { this.refresh(); this.g.save?.(); } return ok; }

  /** Experience from deeds, shared by every hero type's own book (only the hero you are playing learns). */
  _xpHooks() {
    const b = this.g.bus; if (!b) return;
    const give = (n, why) => { const up = this.skills.gain(this.a.id, n); if (up) { this.g.ui?.toast?.(`${this.char?.name || this.a.name} reached level ${this.skills.of(this.a.id).level}: a new skill point to spend (Menu → Skills)`, 5); this.g.bus.emit('hero:levelup', { level: this.skills.of(this.a.id).level }); } };
    b.on('incident:rescued', () => { give(12); this.skills.use(this.a.id, 2, 2); });
    b.on('incident:end', ({ incident: i }) => { if (i && i.saved > 0) give(20 * (i.tier || 2)); });
    b.on('hero:bind', () => give(8));
    b.on('fire:extinguished', () => give(5));
    b.on('body:hit', (e) => { if (e.body?.kind === 'threat' && e.hp <= 0 && !e.body._xp) { e.body._xp = 1; give(15); } });
  }

  /** Each hero type's energy comes from its own source (the Paragon's is sunlight, in powers.js). */
  _regen(dt, inp) {
    const g = this.g, fs = g.fs, a = this.a, h = g.state.hero, P = g.powers; if (a.id === 'paragon' || !P) return;
    const cap = (P.maxEnergy ?? 100) + (P.kit?.energyAdd || 0), mul = (P.regenMul ?? 1) * this.skill('regen'), sp = Math.hypot(fs.vx, fs.vy, fs.vz);
    const still = sp < 2, wet = fs.depth > 0.3, nearWater = wet || (g.env?.groundAt?.(fs.x, fs.z) ?? 1) < 0.5;
    let r = 0;
    if (a.id === 'velocity') r = fs.hSpeed > 20 ? 4 + fs.hSpeed * 0.02 : still ? -0.3 : 1.5;
    else if (a.id === 'tidecaller') r = wet ? 14 : nearWater ? 4 : (this._dryT = (this._dryT || 0) + dt) > 120 ? -0.2 : 1;
    else if (a.id === 'weaver') r = 4;
    else if (a.id === 'colossus') { r = this._calmT > 8 ? -1 : 0; this._calmT = (this._calmT || 0) + dt; }
    else if (a.id === 'arcanist') r = still && fs.mode === 'fly' ? 12 : 3;
    else if (a.id === 'blink') r = fs.grounded ? 9 : 2;
    else if (a.id === 'kinetic') r = still ? 10 : sp > 40 ? 1 : 4;
    else if (a.id === 'pyre') r = 1.5 + 4 * (P.solarMul ?? 0.5);
    else if (a.id === 'bastion') r = fs.grounded && still ? 14 : 1.5 * (P.solarMul ?? 0.5) - (fs.mode === 'fly' && sp > 250 ? 1 : 0); // docks to recharge; a solar skin trickles
    else if (a.id === 'fulcrum') r = fs.grounded ? 8 : still ? 3 : 1;
    else if (a.id === 'rime') { const w = g.weather, cold = (w?.temp ?? 15) < 5 || (w?.snow || 0) > 0.2, hot = (w?.temp ?? 15) > 30; r = nearWater || (w?.wet || 0) > 0.3 || cold ? 10 : (g.sky?.uniforms?.uNight?.value || 0) > 0.5 ? 6 : hot ? 0.5 : 3; }
    else if (a.id === 'kaida') r = fs.grounded && still ? 12 : still ? 4 : 1.5;
    else if (a.id === 'wildform') { let city = 0; g.buildings?.queryRadius?.(fs.x, fs.z, 120, () => { city++; }); r = city < 10 ? 8 : 3; }
    else if (a.id === 'veil') r = fs.ghost ? -6 : still ? 9 : 3;
    else if (a.id === 'nightjar') r = still && fs.grounded && fs.y - (g.env?.groundAt?.(fs.x, fs.z) ?? 0) > 8 ? 12 : 2;
    else if (a.id === 'verdant') r = 1.5 + 6 * (P.solarMul ?? 0.5);
    else if (a.id === 'umbra') r = (g.sky?.uniforms?.uNight?.value || 0) > 0.5 ? 10 : 2.5;
    else if (a.id === 'echo') { let city = 0; g.buildings?.queryRadius?.(fs.x, fs.z, 120, () => { city++; }); r = city > 25 ? 10 : 3; }
    else if (a.id === 'minim') r = this._tiny ? 9 : this._giant ? -10 : 5;
    else if (a.id === 'arclight') { const w = g.weather, storm = (w?.wet || 0) > 0.3 || /thunder|storm/i.test(w?.kind || ''); let city = 0; g.buildings?.queryRadius?.(fs.x, fs.z, 120, () => { city++; }); r = storm ? 12 : city > 25 ? 4 : 2; }
    if (wet) this._dryT = 0;
    if (r > 0) r *= mul;
    if (r > 0 ? h.energy < cap : h.energy > 0) h.energy = Math.max(0, Math.min(Math.max(cap, h.energy), h.energy + r * dt));
  }
  /** Colossus: rage grows from violence and hard landings. */
  rage(n) { if (this.a.id !== 'colossus') return; const P = this.g.powers, h = this.g.state.hero; h.energy = Math.min((P?.maxEnergy ?? 100) + (P?.kit?.energyAdd || 0), h.energy + n); this._calmT = 0; }

  /** Bullet time for the speedster while Shift is held (the world runs at 30 %, the hero at full speed). */
  slowFactor(inp) { this.slow = this.a.id === 'velocity' && !!inp.boost && !this.g.state.life.civilian && this.g.state.hero.energy > 1; return this.slow ? Math.max(0.08, 0.3 / this.skill('special')) : 1; }

  /** Per frame, after movement. inp is this frame's input. */
  update(dt, inp) {
    const g = this.g, fs = g.fs, a = this.a; if (!fs || g.state.life.civilian || g.driving || g.armor?.driving || g.interior?.active) { this._shift = !!inp.boost; this._fire = !!inp.fire1; return; }
    const shiftEdge = !!inp.boost && !this._shift, fireEdge = !!inp.fire1 && !this._fire, fire2Edge = !!inp.fire2 && !this._fire2;
    this._shift = !!inp.boost; this._fire = !!inp.fire1; this._fire2 = !!inp.fire2;
    const aim = g.aim, cp = Math.cos(aim.pitch), dir = [Math.sin(aim.yaw) * cp, Math.sin(aim.pitch), -Math.cos(aim.yaw) * cp], eye = [fs.x, fs.y + 0.55, fs.z];
    const ground = (x, z) => g.env?.groundAt?.(x, z) ?? 0;
    const spend = (n) => { const h = g.state.hero; if (h.energy < n) { g.ui?.toast?.('Not enough energy', 1.2); return false; } h.energy -= n; return true; };
    const level = Math.abs(dir[1]) < 0.15 ? (() => { const hl = Math.hypot(dir[0], dir[2]) || 1; return [dir[0] / hl, 0, dir[2] / hl]; })() : dir; // teleports go level unless you clearly aim up or down
    const jump = (range, cost, kind, dir = level) => {
      if (!spend(cost)) return;
      let hit = g.powers?.castRay?.(eye, dir, range); if (hit && (hit.kind === 'foliage' || hit.kind === 'body')) hit = null; // you blink past trees and people, not through walls
      const t = blinkTarget(eye, dir, range, hit ? Math.hypot(hit.point[0] - eye[0], hit.point[1] - eye[1], hit.point[2] - eye[2]) : null, ground);
      const from = [fs.x, fs.y, fs.z], big = a.id === 'blink' ? Math.min(2, 0.6 + t.d / 1500) : 0;
      if (big) this.scars.open(from, dir, big); else g.fx?.emit(kind, from, 30, [0, 2, 0], 3); g.audio?.sfx?.('blink'); // the Blink tears the air where it was
      fs.x = t.x; fs.y = t.y; fs.z = t.z; fs.vx *= 0.2; fs.vy = 0; fs.vz *= 0.2;
      if (big) this.scars.arrive([fs.x, fs.y, fs.z], big); else g.fx?.emit(kind, [fs.x, fs.y, fs.z], 30, [0, 2, 0], 3);
      g.bus?.emit('hero:blink', { d: t.d, kind: a.id });
    };
    if (a.id === 'blink') {
      if (fireEdge && !(g.state.hero.energy >= 5 && this.abilities.blinkStrike(eye, dir) && (g.state.hero.energy -= 5, true))) jump(a.beam.range * this.skill('p1Range'), 4 * this.skill('p1Cost'), 'magic');
      // long jump: tap for 3 km straight ahead; hold to pick anywhere on Earth you have been (or seen on the map)
      if (shiftEdge) this._shiftT = 0; if (inp.boost && this._shiftT != null) { this._shiftT += dt; if (this._shiftT > 0.35) { this._shiftT = null; this.openJumps(); } }
      if (!inp.boost && this._shiftT != null) { this._shiftT = null; jump(3000 * this.skill('special'), 18, 'magic'); }
      if (fire2Edge) this.snatch();
    }
    if (a.id === 'arcanist' && shiftEdge) jump(2000 * this.skill('special'), 20, 'magic');
    if (a.id === 'weaver') this._weave(dt, inp, eye, dir);
    if (a.id === 'arclight' && shiftEdge) this.boltDash(eye, level, spend);
    if (a.id === 'rime') this._skate(dt, inp, shiftEdge);
    if (a.id === 'fulcrum') this._crush(dt, shiftEdge, spend);
    if (a.id === 'kaida' && shiftEdge) jump(60 * this.skill('special'), 5 * this.skill('p1Cost'), 'magic'); // instant step
    if (a.id === 'wildform' && shiftEdge) this.changeForm();
    if (a.id === 'veil') { if (shiftEdge) this.phase(!fs.ghost); if (fs.ghost && g.state.hero.energy <= 0) this.phase(false); if (fs.ghost && Math.random() < dt * 10) g.fx?.emit('magic', [fs.x, fs.y, fs.z], 1, [0, 0.5, 0], 0.8); }
    if (a.id === 'nightjar') this._gadgets(dt, inp, eye, dir, shiftEdge, spend);
    if (a.id === 'verdant') this._vine(dt, inp, shiftEdge);
    if (a.id === 'umbra' && shiftEdge) { const night = (g.sky?.uniforms?.uNight?.value || 0) > 0.5; jump(250 * this.skill('special'), (night ? 6 : 12) * this.skill('p1Cost'), 'grav'); }
    if (a.id === 'echo' && shiftEdge && fs.grounded !== false && spend(8)) { // a sonic boom off the ground throws you up and forward
      fs.vy = 38 * this.skill('special'); fs.vx += dir[0] * 30; fs.vz += dir[2] * 30; fs.grounded = false; g._shockwave?.([fs.x, fs.y, fs.z], 18, 8); g.fx?.emit('dust', [fs.x, fs.y - 1, fs.z], 20, [0, 2, 0], 6); this.abilities.fields.push({ kind: 'ring', p: [fs.x, fs.y - 1, fs.z], r: 0, R: 20, left: 0.5, fx: 'sonic' }); g.audio?.sfx?.('clap'); g.bus?.emit('hero:boom', {});
    }
    if (a.id === 'minim') this._size(dt, inp, shiftEdge);
    if (this._echoT > 0) { this._echoT -= dt; if (this._echoT <= 0) this.refresh(); }
    if (a.id === 'bastion' && fs.mode === 'fly' && Math.random() < dt * 40) { const sp = Math.hypot(fs.vx, fs.vy, fs.vz); g.fx?.emit('thrust', [fs.x, fs.y - 1.1, fs.z], 1, [-fs.vx * 0.05, -6 - sp * 0.02, -fs.vz * 0.05], 0.5 + Math.min(1.5, sp / 200)); } // boot and palm thrusters
    if (a.id === 'pyre') { // water puts the flame out: energy drains while wet, and rain slowly wears it
      const h = g.state.hero; if (fs.depth > 0.3) h.energy = Math.max(0, h.energy - 25 * dt / this.skill('special'));
      else if ((g.weather?.wet || 0) > 0.3) h.energy = Math.max(0, h.energy - 2 * dt);
      if (fs.mode === 'fly' && Math.random() < dt * 30) g.fx?.emit('fire', [fs.x, fs.y - 0.5, fs.z], 1, [-fs.vx * 0.1, 1, -fs.vz * 0.1], 0.6);
    }
    if (a.id === 'colossus' && fs.grounded && this._air && this._airVy < -25) { // a giant's landing shakes the block
      g._shockwave?.([fs.x, fs.y, fs.z], Math.min(80, -this._airVy), Math.min(30, -this._airVy / 3));
      g.fx?.emit('dust', [fs.x, fs.y, fs.z], 40, [0, 6, 0], 12); this.rage(Math.min(15, -this._airVy / 6));
    }
    this._air = !fs.grounded && fs.mode !== 'fly'; this._airVy = fs.vy;
    this.abilities.update(dt, inp, a);
    this._regen(dt, inp); this._rememberHere(dt);
    if (this.slow) g.state.hero.energy = Math.max(0, g.state.hero.energy - 4 * dt); // bullet time burns momentum
    // mastery: using a power is how you learn it (hero/skills.js)
    if (inp.fire1 && !this._f1u) this.skills.use(a.id, 0); if (inp.fire2 && !this._f2u) this.skills.use(a.id, 1); this._f1u = !!inp.fire1; this._f2u = !!inp.fire2;
    this._km = (this._km || 0) + Math.hypot(fs.vx, fs.vz) * dt; if (this._km > 1000) { this._km -= 1000; this.skills.use(a.id, 2); }
    const held = g.powers?.held; // how a hero holds things: a web line, a glow of the mind
    if (held && a.grab?.line && Math.random() < dt * 40) { const t = Math.random(); g.fx?.emit('web', [fs.x + (held.x - fs.x) * t, fs.y + (held.y - fs.y) * t, fs.z + (held.z - fs.z) * t], 1, [0, 0, 0], 0.2); }
    if (held && a.grab?.float && Math.random() < dt * 30) g.fx?.emit('magic', [held.x, held.y, held.z], 1, [0, 1, 0], 1.5);
    if (a.id === 'velocity' && fs.grounded && fs.hSpeed > 40 && Math.random() < dt * 20) g.fx?.emit('spark', [fs.x, fs.y - 0.6, fs.z], 2, [-fs.vx * 0.05, 2, -fs.vz * 0.05], 1);
  }

  /** Every few seconds: a place you stop in is remembered, so the Blink can jump back to it from anywhere. */
  _rememberHere(dt) {
    const g = this.g, fs = g.fs; this.scars.update(dt); this._remT = (this._remT || 0) + dt; if (this._remT < 3) return; this._remT = 0;
    if (g.space?.active || fs.hSpeed > 40 || fs.y > (g.env?.groundAt?.(fs.x, fs.z) ?? 0) + 400) { this._stay = 0; return; }
    this._stay = (this._stay || 0) + 3; if (this._stay < 6) return;
    const name = g.ui?.place, ll = g.frame?.toLL(fs.x, fs.z); if (name && ll) rememberPlace(g.state.jumpPlaces ||= [], name, ll.lat, ll.lon);
  }

  /** The Blink's jump list: places you have been first (cheap), then a search of every place on the map (dearer). */
  openJumps() {
    const g = this.g, fs = g.fs, here = g.frame.toLL(fs.x, fs.z), places = g.state.jumpPlaces || [];
    if (!this.jp) { this.jp = document.createElement('div'); this.jp.dataset.ui = '1'; this.jp.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(460px,94vw);max-height:80vh;overflow:auto;background:rgba(6,10,20,.95);border:1px solid #1f6a64;border-radius:14px;padding:14px 16px;z-index:86;color:#e6fffb;font:14px/1.4 system-ui,sans-serif'; document.body.append(this.jp); }
    const km = (p) => { const R = 6371, D = Math.PI / 180, a = Math.sin(((p.lat - here.lat) * D) / 2) ** 2 + Math.cos(here.lat * D) * Math.cos(p.lat * D) * Math.sin(((p.lon - here.lon) * D) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(a)); };
    const row = (p, known) => { const d = km(p), c = Math.round(jumpCost(d, known) * this.skill('p1Cost')); return `<button data-lat="${p.lat}" data-lon="${p.lon}" data-name="${(p.name + (p.country ? ', ' + p.country : '')).replace(/"/g, '')}" data-known="${known ? 1 : 0}" style="display:block;width:100%;text-align:left;font:inherit;color:inherit;background:rgba(41,224,200,${known ? 0.1 : 0.04});border:1px solid rgba(41,224,200,.25);border-radius:9px;padding:8px 10px;margin-top:6px"><b>${p.name}</b>${p.country ? `<span style="opacity:.7">, ${p.country}</span>` : ''}<span style="float:right;opacity:.75">${Math.round(d).toLocaleString('en-US')} km · ${c}</span></button>`; };
    const draw = (q = '') => {
      const found = q.trim().length > 1 ? findPlaces(q, 8) : [];
      this.jp.innerHTML = `<b style="font-size:16px">Jump anywhere</b><div style="opacity:.7;font-size:12.5px;margin:2px 0 8px">Places you have been cost little stamina. Anywhere else on the map costs more. You have ${Math.round(g.state.hero.energy)}.</div>
        <input id="mjq" placeholder="Search any town or city…" value="${q.replace(/"/g, '')}" style="width:100%;box-sizing:border-box;padding:9px 11px;border-radius:9px;border:1px solid #2a5;background:#0b1722;color:#fff;font:inherit;font-size:16px">
        ${found.map((p) => row(p, false)).join('')}${places.length ? `<div style="margin-top:10px;opacity:.75;font-size:12px">PLACES YOU HAVE BEEN</div>${places.slice(0, 20).map((p) => row(p, true)).join('')}` : '<div style="margin-top:10px;opacity:.6;font-size:12.5px">Stop somewhere for a few seconds and it is remembered here.</div>'}
        <div style="text-align:right;margin-top:10px"><button data-close style="font:inherit;background:#13222c;color:#e6fffb;border:1px solid #2b5;border-radius:8px;padding:6px 12px">Cancel</button></div>`;
      const inp2 = this.jp.querySelector('#mjq'); inp2.oninput = () => { const v = inp2.value, pos = inp2.selectionStart; draw(v); const n = this.jp.querySelector('#mjq'); n.focus(); n.setSelectionRange(pos, pos); };
      this.jp.querySelectorAll('[data-lat]').forEach((b) => b.onclick = () => { this.jp.style.display = 'none'; this.globalJump(+b.dataset.lat, +b.dataset.lon, b.dataset.name, b.dataset.known === '1'); });
      this.jp.querySelector('[data-close]').onclick = () => { this.jp.style.display = 'none'; };
    };
    draw(); this.jp.style.display = 'block'; setTimeout(() => this.jp.querySelector('#mjq')?.focus({ preventScroll: true }), 30);
  }

  /** Teleport to any point on Earth: a scar where you were, a burst of air where you land. */
  globalJump(lat, lon, name, known) {
    const g = this.g, fs = g.fs, here = g.frame.toLL(fs.x, fs.z), D = Math.PI / 180, R = 6371;
    const km = 2 * R * Math.asin(Math.sqrt(Math.sin(((lat - here.lat) * D) / 2) ** 2 + Math.cos(here.lat * D) * Math.cos(lat * D) * Math.sin(((lon - here.lon) * D) / 2) ** 2));
    const cost = jumpCost(km, known) * this.skill('p1Cost'), h = g.state.hero;
    if (h.energy < cost) { g.ui?.toast?.(`Not enough stamina for a ${Math.round(km).toLocaleString('en-US')} km jump (needs ${Math.round(cost)})`, 3); return false; }
    h.energy -= cost; const cp = Math.cos(g.aim.pitch); this.scars.open([fs.x, fs.y, fs.z], [Math.sin(g.aim.yaw) * cp, 0, -Math.cos(g.aim.yaw) * cp], 2);
    const wasWet = fs.depth > 0.2;
    g.teleport(lat, lon, 1.5); fs.vx = fs.vy = fs.vz = 0; fs.mode = 'ground';
    setTimeout(() => { this.scars.arrive([fs.x, fs.y, fs.z], 1.8); if (wasWet) g.fx?.emit('spray', [fs.x, fs.y, fs.z], 40, [0, 2, 0], 3); }, 60); // water you jumped out of comes with you
    this.skills.use(this.a.id, 0, 2); g.ui?.toast?.(`Jumped ${Math.round(km).toLocaleString('en-US')} km to ${name}`, 4); g.bus?.emit('hero:jump', { km, name });
    return true;
  }

  /** Weaver: climb walls you walk into; hold Shift in the air to swing from the nearest roof edge ahead. */
  _weave(dt, inp, eye, dir) {
    const g = this.g, fs = g.fs;
    if (fs.mode !== 'fly' && inp.throttle > 0) {
      const ahead = g.powers?.castRay?.(eye, [dir[0], 0, dir[2]].map((v, i) => (i === 1 ? 0 : v / (Math.hypot(dir[0], dir[2]) || 1))), 1.6);
      if (ahead && ahead.kind === 'building') { fs.vy = Math.max(fs.vy, 7); fs.climbing = true; } else fs.climbing = false;
    } else fs.climbing = false;
    if (inp.boost && !fs.grounded && fs.mode !== 'fly') {
      if (!this.swing) {
        const h = Math.hypot(dir[0], dir[2]) || 1, fx = dir[0] / h, fz = dir[2] / h; let hit = null;
        for (const el of [0.8, 0.55, 1.1, 0.35]) for (const side of [0, 0.5, -0.5, 1, -1]) { // up and ahead first, then fanning out: the nearest wall to hang a line from
          if (hit) break; const c = Math.cos(el), dx = (fx - fz * side), dz = (fz + fx * side), m = Math.hypot(dx, dz);
          const r = g.powers?.castRay?.(eye, [dx / m * c, Math.sin(el), dz / m * c], 180 * this.skill('special')); if (r && r.kind === 'building' && r.point[1] > fs.y + 5) hit = r;
        }
        if (hit) { this.swing = { anchor: hit.point, L: Math.hypot(hit.point[0] - fs.x, hit.point[1] - fs.y, hit.point[2] - fs.z) * 0.92 }; g.bus?.emit('hero:swing', {}); }
      }
      if (this.swing) {
        swingStep(fs, this.swing.anchor, this.swing.L, dt); fs.swinging = true;
        if (Math.random() < dt * 40) g.fx?.emit('web', this.swing.anchor, 1, [0, 0, 0], 0.2);
      }
    } else if (this.swing) { fs.vy += 6; this.swing = null; fs.swinging = false; } // letting go flings you up and on
  }

  _resetForms() { const fs = this.g.fs; if (fs) { fs.ghost = false; fs.stealth = false; } if (this.g.avatar) { this.g.avatar.ghost = false; this.g.avatar.form = 'cheetah'; } this._tiny = false; this._giant = false; this._form = 'cheetah'; this._echoT = 0; this._vineUp = false; this._zip = null; }
  /** Wildform: cheetah → hawk → bear → cheetah. Each form is its own way of moving, its own size and strength. */
  changeForm() {
    const g = this.g, base = ARCHETYPE.wildform, order = ['cheetah', 'hawk', 'bear'], next = order[(order.indexOf(this._form) + 1) % 3];
    if (!g.state.hero.energy || g.state.hero.energy < 4) { g.ui?.toast?.('Not enough energy', 1.2); return; } g.state.hero.energy -= 4;
    this._form = next; this.a = { ...base, ...base.forms[next] }; this.refresh();
    const fs = g.fs; if (next === 'hawk') { fs.mode = 'fly'; fs.vy = Math.max(fs.vy, 6); } else if (fs.mode === 'fly') fs.mode = 'ground';
    if (g.avatar) { g.avatar.kitScale = (this.a.scale || 1) * (this.char?.height || 1); g.avatar.form = next; g.avatar._gear('beast', g.avatar._lookColors || this.a.colors); } if (g.chase) g.chase.scale = this.a.scale || 1;
    g.fx?.emit('leaf', [fs.x, fs.y, fs.z], 30, [0, 2, 0], 1.5); g.fx?.emit('dust', [fs.x, fs.y - 0.5, fs.z], 10, [0, 1, 0], 1.5); g.audio?.sfx?.('cast'); g.ui?.toast?.(`Wildform: ${next}`, 1.5); g.bus?.emit('hero:form', { form: next });
  }
  /** Veil: intangible or solid. Phased, walls and floors do not stop you and you can float. */
  phase(on) {
    const g = this.g, fs = g.fs, base = ARCHETYPE.veil;
    if (on && g.state.hero.energy < 5) { g.ui?.toast?.('Not enough focus', 1.2); return; }
    fs.ghost = on; this.a = on ? { ...base, move: 'fly', flyMul: 0.25, flyCap: 30 } : base; this.refresh();
    if (on) fs.mode = 'fly'; else if (fs.mode === 'fly') fs.mode = 'ground';
    if (g.avatar) g.avatar.ghost = on; g.audio?.sfx?.('blink'); if (on) g.bus?.emit('hero:phase', {});
  }
  /** Nightjar: hold Space in the air to glide on the cape; Shift fires the grapple and zips you to where it hits. */
  _gadgets(dt, inp, eye, dir, shiftEdge, spend) {
    const g = this.g, fs = g.fs;
    if (!fs.grounded && (inp.lift > 0 || inp.jump) && fs.vy < 0 && !this._zip) { fs.vy = Math.max(fs.vy, -4); const sp = Math.hypot(fs.vx, fs.vz); if (sp < 25) { fs.vx += dir[0] * 20 * dt; fs.vz += dir[2] * 20 * dt; } this._gliding = true; } else this._gliding = false;
    if (shiftEdge) {
      const hit = g.powers?.castRay?.(eye, dir, 150 * this.skill('special'));
      if (hit && hit.kind !== 'body' && spend(3)) { this._zip = { p: hit.point.map((v, k) => v - dir[k] * 1.5), t: 0 }; g.audio?.sfx?.('web'); g.bus?.emit('hero:grapple', {}); }
      else if (!hit) g.ui?.toast?.('Nothing to hook onto', 1.2);
    }
    if (this._zip) { // reel in along the line
      const z = this._zip, dx = z.p[0] - fs.x, dy = z.p[1] - fs.y, dz = z.p[2] - fs.z, d = Math.hypot(dx, dy, dz); z.t += dt;
      if (d < 2.5 || z.t > 5) { this._zip = null; fs.vx *= 0.3; fs.vy = 12; fs.vz *= 0.3; } // vault up off the end of the line, onto a ledge or roof
      else { const v = Math.min(50, d * 4); fs.vx = dx / d * v; fs.vy = dy / d * v; fs.vz = dz / d * v; fs.grounded = false; fs.mode = 'ground'; g.bolts?.add?.([fs.x, fs.y + 0.5, fs.z], z.p, { jag: 0.05, life: 0.04, color: [0.25, 0.25, 0.28], fork: false }); }
    }
  }
  /** Verdant: hold Shift and a vine grows under you, carrying you up; let go and you drift down on leaves. */
  _vine(dt, inp, shiftEdge) {
    const g = this.g, fs = g.fs, h = g.state.hero;
    if (inp.boost && h.energy > 0 && fs.y - (g.env?.groundAt?.(fs.x, fs.z) ?? 0) < 60 * this.skill('special')) {
      h.energy -= 5 * dt; fs.vy = 15; fs.vx *= 0.9; fs.vz *= 0.9; fs.grounded = false; this._vineUp = true;
      if (!this._vineBase) { this._vineBase = [fs.x, g.env?.groundAt?.(fs.x, fs.z) ?? fs.y, fs.z]; g.bus?.emit('hero:vine', {}); }
      if (Math.random() < dt * 30) g.fx?.emit('leaf', [fs.x + (Math.random() - 0.5), fs.y - 1.5 - Math.random() * 4, fs.z + (Math.random() - 0.5)], 1, [0, 0.5, 0], 0.4);
      g.bolts?.add?.(this._vineBase, [fs.x, fs.y - 1, fs.z], { jag: 1.2, life: 0.05, color: [0.18, 0.5, 0.15], fork: false });
    } else { if (this._vineUp && !fs.grounded) { fs.vy = Math.max(fs.vy, -5); if (Math.random() < dt * 10) g.fx?.emit('leaf', [fs.x, fs.y, fs.z], 1, [0, -1, 0], 0.5); } if (fs.grounded) { this._vineUp = false; this._vineBase = null; } }
  }
  /** Minim: Shift shrinks to the size of a bee and back; hold right mouse to grow into a giant whose steps shake the ground. */
  _size(dt, inp, shiftEdge) {
    const g = this.g, fs = g.fs, h = g.state.hero, base = ARCHETYPE.minim;
    if (shiftEdge && !this._giant) { this._tiny = !this._tiny; fs.stealth = this._tiny; this.a = this._tiny ? { ...base, jump: 3, leapFwd: 2, scale: 0.12 } : base; this.refresh(); g.fx?.emit('magic', [fs.x, fs.y, fs.z], 20, [0, 1, 0], 1); g.audio?.sfx?.('blink'); if (this._tiny) g.bus?.emit('hero:shrink', {}); }
    const want = inp.fire2 && h.energy > 2 && !this._tiny;
    if (want && !this._giant) { this._giant = true; this._stompT = 0.6; this.a = { ...base, jump: 30, leapFwd: 30, scale: 5 * this.skill('p2') }; this.refresh(); g.bus?.emit('hero:grow', {}); }
    if (!want && this._giant) { this._giant = false; this.a = base; this.refresh(); }
    if (this._giant) { h.energy -= 10 * this.skill('p2Cost') * dt; this._stompT -= dt;
      if (this._stompT <= 0 && fs.grounded !== false) { this._stompT = 0.7; const c = [fs.x, fs.y - 1, fs.z], R = 14 * this.skill('p2'); g._shockwave?.(c, R, 10); g.fx?.emit('dust', c, 20, [0, 3, 0], 8); if (g.heroics) g.heroics.shake = Math.max(g.heroics.shake, 0.5); for (const t of targetsNear(g, c, R)) { if (t.kind === 'suspect') bind(g, t); else strike(g, t, 60 * this.skill('p2'), [t.x - c[0], 0.5, t.z - c[2]].map((v) => v / Math.max(1, t.d)), { push: 16 }); } g.audio?.sfx?.('smash'); }
    }
    const k = (this.a.scale || 1) * (this.char?.height || 1); if (g.avatar) g.avatar.kitScale += (k - g.avatar.kitScale) * Math.min(1, dt * 6); if (g.chase) g.chase.scale = Math.max(0.6, this.a.scale || 1);
  }

  /** Arclight: becomes a bolt of lightning along the aim, up to 400 m, stopping short of walls; keeps some speed. */
  boltDash(eye, dir, spend) {
    const g = this.g, fs = g.fs; if (!spend(8 * this.skill('p1Cost'))) return false;
    let hit = g.powers?.castRay?.(eye, dir, 400 * this.skill('special')); if (hit && (hit.kind === 'foliage' || hit.kind === 'body')) hit = null;
    const t = blinkTarget(eye, dir, 400 * this.skill('special'), hit ? Math.hypot(hit.point[0] - eye[0], hit.point[1] - eye[1], hit.point[2] - eye[2]) : null, (x, z) => g.env?.groundAt?.(x, z) ?? 0);
    const from = [fs.x, fs.y, fs.z]; // a jagged streak from where you were to where you are
    g.bolts?.add(from, [t.x, t.y, t.z], { life: 0.4 }); g.bolts?.add(from, [t.x, t.y, t.z], { life: 0.3 });
    fs.x = t.x; fs.y = t.y; fs.z = t.z; fs.vx = dir[0] * 40; fs.vy = Math.max(0, dir[1] * 40); fs.vz = dir[2] * 40;
    g.fx?.emit('zap', [fs.x, fs.y, fs.z], 12, [0, 3, 0], 0.5); g.audio?.sfx?.('zap'); if (g.weather) g.weather.flash = Math.max(g.weather.flash || 0, 0.25); // the sky lights up for a blink
    for (const u of targetsNear(g, [fs.x, fs.y, fs.z], 8)) strike(g, u, 40 * this.skill('p1'), dir, { energy: true, push: 10 }); // arriving as lightning hurts whatever you land beside
    g.bus?.emit('hero:blink', { d: t.d, kind: 'arclight' }); return true;
  }

  /** Rime: lays ice where she skates (and freezes water under her); Shift while moving launches off a ramp, then glides. */
  _skate(dt, inp, shiftEdge) {
    const g = this.g, fs = g.fs, h = g.state.hero;
    if (fs.grounded && fs.hSpeed > 4 && Math.random() < dt * 30) g.fx?.emit('frost', [fs.x - fs.vx * 0.05, fs.y - 1.15, fs.z - fs.vz * 0.05], 1, [0, 0.2, 0], 0.22);
    if (fs.depth > 0 || (g.env?.groundAt?.(fs.x, fs.z) ?? 1) < 0.2) { if (fs.hSpeed > 6 && Math.random() < dt * 25) g.fx?.emit('frost', [fs.x, 0.1, fs.z], 2, [0, 0, 0], 0.5); }
    if (shiftEdge && fs.grounded && fs.hSpeed > 15 && h.energy >= 6) { // a ramp of ice grows under you and throws you up
      h.energy -= 6; fs.vy = Math.min(45, 8 + fs.hSpeed * 0.45) * this.skill('special'); fs.grounded = false; this._glide = true;
      for (let k = 0; k < 10; k++) g.fx?.emit('frost', [fs.x - fs.vx * 0.03 * k, fs.y - 1 + k * 0.4, fs.z - fs.vz * 0.03 * k], 2, [0, 1, 0], 0.5);
      g.audio?.sfx?.('frost'); g.bus?.emit('hero:ramp', { speed: fs.hSpeed });
    }
    if (this._glide && inp.boost && !fs.grounded) { fs.vy = Math.max(fs.vy, -5); if (Math.random() < dt * 20) g.fx?.emit('frost', [fs.x, fs.y - 1, fs.z], 1, [0, -2, 0], 0.3); } // glide on a trail of frost
    if (fs.grounded) this._glide = false;
  }

  /** Fulcrum: Shift in the air turns gravity up a hundredfold for a moment: you crush down, and the landing is a shockwave. */
  _crush(dt, shiftEdge, spend) {
    const g = this.g, fs = g.fs;
    if (shiftEdge && !fs.grounded && !this._slam && fs.y - (g.env?.groundAt?.(fs.x, fs.z) ?? 0) > 15 && spend(12)) { this._slam = true; fs.mode = 'ground'; g.bus?.emit('hero:slam', { h: fs.y }); }
    if (this._slam) {
      const agl = fs.y - (g.env?.groundAt?.(fs.x, fs.z) ?? 0) - 1.2;
      fs.vy = Math.min(fs.vy, -120); fs.vx *= 0.96; fs.vz *= 0.96; if (Math.random() < dt * 40) g.fx?.emit('grav', [fs.x, fs.y, fs.z], 1, [0, 10, 0], 1.5);
      if (fs.grounded || agl < 1.5) {
        this._slam = false; fs.vy = 0; fs.grounded = true; const c = [fs.x, fs.y, fs.z], R = 45 * this.skill('special');
        g._shockwave?.(c, R, 25); g.fx?.emit('dust', c, 50, [0, 6, 0], 14); g.fx?.emit('grav', c, 40, [0, 4, 0], 6); if (g.heroics) g.heroics.shake = Math.max(g.heroics.shake, 1);
        for (const t of targetsNear(g, c, R)) { const ox = t.x - c[0], oz = t.z - c[2], d = Math.hypot(ox, oz) || 1; if (t.kind === 'suspect') bind(g, t); else strike(g, t, 90 * (1 - d / R), [ox / d, 0.5, oz / d], { push: 25 }); }
        g.bus?.emit('hero:impact', { point: c, energy: 600 }); g.audio?.sfx?.('smash');
      }
    }
  }

  /** Blink: grabs the nearest person in an open incident and drops them somewhere safe. */
  snatch() {
    const g = this.g, d = g.director, fs = g.fs, cp = Math.cos(g.aim.pitch), dir = [Math.sin(g.aim.yaw) * cp, Math.sin(g.aim.pitch), -Math.cos(g.aim.yaw) * cp];
    // aimed at a threat or a thief: jump THEM instead. A drone is dropped from 150 m up; a thief lands in a police cell (caught, unhurt).
    const t = aimTarget(g, [fs.x, fs.y + 0.5, fs.z], dir, 300 * this.skill('p2'), 0.97);
    if (t && g.state.hero.energy >= 10) {
      g.state.hero.energy -= 10 * this.skill('p2Cost'); this.scars.open([t.x, t.y, t.z], dir, 1.2);
      if (t.kind === 'suspect') { bind(g, t); t.ref.x += 1e5; t.ref.hidden = true; g.ui?.toast?.('Jumped the thief straight into a police cell', 2.5); } // gone from the street: caught
      else if (t.kind === 'car') { bind(g, t); g.ui?.toast?.('Jumped the stolen car into the police pound', 2.5); }
      else { const r = t.ref; r.y += 150; r.vx = r.vy = r.vz = 0; r.pinned = false; r.asleep = false; r.thrown = true; r.hp -= 60; this.scars.arrive([r.x, r.y, r.z], 1); g.bus?.emit('body:hit', { body: r, by: 'impact', hp: r.hp }); g.ui?.toast?.('Jumped it 150 m up: let gravity finish the job', 2.5); }
      return true;
    }
    if (!d) return false;
    let best = null, bd = 400 * this.skill('p2');
    for (const i of d.active()) {
      if (i.status !== 'open' || i.saved + i.lost >= i.civilians) continue;
      const s = d.rt.get(i.id)?.site; if (!s) continue;
      const dist = Math.hypot(s.x - g.fs.x, s.z - g.fs.z); if (dist < bd) { bd = dist; best = i; }
    }
    if (!best || !g.state.hero.energy || g.state.hero.energy < 6) { g.ui?.toast?.(`No one in danger within ${Math.round(400 * this.skill('p2'))} m`, 1.5); return false; }
    g.state.hero.energy -= 6 * this.skill('p2Cost'); const n = 1 + this.skill('rescueBatchAdd'); for (let k = 0; k < n; k++) d.rescueOne(best.id); g.fx?.emit('magic', [g.fs.x, g.fs.y, g.fs.z], 25, [0, 2, 0], 2);
    g.ui?.toast?.('Snatched to safety', 1.5); return true;
  }
}
