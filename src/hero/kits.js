// Puts the chosen hero type (hero/archetypes.js) into play. Movement numbers go to the flight state (fs.kit), the
// two beam/cone powers are recoloured and retuned through powers.kit, and the moves that are not a beam or a cone
// (blink, portal, swing, wall climb, bullet time, rescue snatch, water weakness) run here each frame.
import { ARCHETYPE, ensureCharacter, padFor, hasSenses } from './archetypes.js';
import { Abilities } from './abilities.js';

const MACH = 343;
// speedster top speed per speed tier (the same 1–5 keys as flight): jog, highway, race car, past sound, Mach 3
export const RUN_SPEEDS = [12, 45, 120, 2 * MACH, 3 * MACH];

/** Movement settings for fs.kit, from an archetype. Pure, for tests. */
export function movementFor(a) {
  const k = { flyMul: a.flyMul || 1, swimMul: a.swimMul || 1, flyCap: a.flyCap };
  if (a.move !== 'fly') k.noFly = true;
  if (a.move === 'run') { k.runSpeed = (tier) => RUN_SPEEDS[Math.max(0, Math.min(4, tier | 0))]; k.waterRun = true; }
  if (a.jump) k.jump = a.jump;
  if (a.leapFwd) k.leapFwd = a.leapFwd;
  if (a.superJump) k.superJump = a.superJump;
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
  constructor(game) { this.g = game; this.abilities = new Abilities(game); this.a = ARCHETYPE.paragon; this._shift = false; this._fire = false; this.swing = null; this.slow = false; }

  /** Applies a saved character: movement, powers, look. */
  apply(c) {
    const g = this.g, ch = ensureCharacter(c), a = ARCHETYPE[ch.archetype];
    this.a = a; this.char = ch; g.state.character = ch;
    g.fs.kit = movementFor(a);
    if (a.move !== 'fly' && g.fs.mode === 'fly' && !g.fs.depth) g.fs.mode = 'ground';
    if (g.powers) g.powers.kit = { beam: a.beam, cone: a.cone, grabRange: a.grabRange, strength: a.strength || 1, noPrimary: a.id !== 'paragon' && a.id !== 'tidecaller', noSecondary: a.id !== 'paragon', noSenses: !hasSenses(a) }; // only the Paragon's powers use the heat/freeze machinery; the Tidecaller keeps the beam for his water jet
    this.abilities.reset(); if (g.avatar) g.avatar.style = a.style; if (g.chase) g.chase.scale = a.scale || 1;
    if (g.beam?.mesh) g.beam.mesh.material.color.setHex(a.beam.color);
    g.avatar?.setLook?.(ch, a);
    g.ui?.setKit?.(a);
    g.touch?.setKit?.(a, padFor(a), hasSenses(a));
    return ch;
  }

  /** Bullet time for the speedster while Shift is held (the world runs at 30 %, the hero at full speed). */
  slowFactor(inp) { this.slow = this.a.id === 'velocity' && !!inp.boost && !this.g.state.life.civilian; return this.slow ? 0.3 : 1; }

  /** Per frame, after movement. inp is this frame's input. */
  update(dt, inp) {
    const g = this.g, fs = g.fs, a = this.a; if (!fs || g.state.life.civilian || g.driving || g.armor?.driving || g.interior?.active) { this._shift = !!inp.boost; this._fire = !!inp.fire1; return; }
    const shiftEdge = !!inp.boost && !this._shift, fireEdge = !!inp.fire1 && !this._fire, fire2Edge = !!inp.fire2 && !this._fire2;
    this._shift = !!inp.boost; this._fire = !!inp.fire1; this._fire2 = !!inp.fire2;
    const aim = g.aim, cp = Math.cos(aim.pitch), dir = [Math.sin(aim.yaw) * cp, Math.sin(aim.pitch), -Math.cos(aim.yaw) * cp], eye = [fs.x, fs.y + 0.55, fs.z];
    const ground = (x, z) => g.env?.groundAt?.(x, z) ?? 0;
    const spend = (n) => { const h = g.state.hero; if (h.energy < n) { g.ui?.toast?.('Not enough energy', 1.2); return false; } h.energy -= n; return true; };
    const jump = (range, cost, kind) => {
      if (!spend(cost)) return;
      let hit = g.powers?.castRay?.(eye, dir, range); if (hit && (hit.kind === 'foliage' || hit.kind === 'body')) hit = null; // you blink past trees and people, not through walls
      const t = blinkTarget(eye, dir, range, hit ? Math.hypot(hit.point[0] - eye[0], hit.point[1] - eye[1], hit.point[2] - eye[2]) : null, ground);
      g.fx?.emit(kind, [fs.x, fs.y, fs.z], 30, [0, 2, 0], 3);
      fs.x = t.x; fs.y = t.y; fs.z = t.z; fs.vx *= 0.2; fs.vy = 0; fs.vz *= 0.2;
      g.fx?.emit(kind, [fs.x, fs.y, fs.z], 30, [0, 2, 0], 3);
      g.bus?.emit('hero:blink', { d: t.d, kind: a.id });
    };
    if (a.id === 'blink') {
      if (fireEdge && !(g.state.hero.energy >= 5 && this.abilities.blinkStrike(eye, dir) && (g.state.hero.energy -= 5, true))) jump(a.beam.range, 4, 'magic');
      if (shiftEdge) jump(3000, 18, 'magic');
      if (fire2Edge) this.snatch();
    }
    if (a.id === 'arcanist' && shiftEdge) jump(2000, 20, 'magic');
    if (a.id === 'weaver') this._weave(dt, inp, eye, dir);
    if (a.id === 'pyre') { // water puts the flame out: energy drains while wet, and rain slowly wears it
      const h = g.state.hero; if (fs.depth > 0.3) h.energy = Math.max(0, h.energy - 25 * dt);
      else if ((g.weather?.rain || 0) > 0.3) h.energy = Math.max(0, h.energy - 2 * dt);
      if (fs.mode === 'fly' && Math.random() < dt * 30) g.fx?.emit('fire', [fs.x, fs.y - 0.5, fs.z], 1, [-fs.vx * 0.1, 1, -fs.vz * 0.1], 0.6);
    }
    if (a.id === 'colossus' && fs.grounded && this._air && this._airVy < -25) { // a giant's landing shakes the block
      g._shockwave?.([fs.x, fs.y, fs.z], Math.min(80, -this._airVy), Math.min(30, -this._airVy / 3));
      g.fx?.emit('dust', [fs.x, fs.y, fs.z], 40, [0, 6, 0], 12);
    }
    this._air = !fs.grounded && fs.mode !== 'fly'; this._airVy = fs.vy;
    this.abilities.update(dt, inp, a);
    if (a.id === 'velocity' && fs.grounded && fs.hSpeed > 40 && Math.random() < dt * 20) g.fx?.emit('spark', [fs.x, fs.y - 0.6, fs.z], 2, [-fs.vx * 0.05, 2, -fs.vz * 0.05], 1);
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
          const r = g.powers?.castRay?.(eye, [dx / m * c, Math.sin(el), dz / m * c], 180); if (r && r.kind === 'building' && r.point[1] > fs.y + 5) hit = r;
        }
        if (hit) { this.swing = { anchor: hit.point, L: Math.hypot(hit.point[0] - fs.x, hit.point[1] - fs.y, hit.point[2] - fs.z) * 0.92 }; g.bus?.emit('hero:swing', {}); }
      }
      if (this.swing) {
        swingStep(fs, this.swing.anchor, this.swing.L, dt); fs.swinging = true;
        if (Math.random() < dt * 40) g.fx?.emit('web', this.swing.anchor, 1, [0, 0, 0], 0.2);
      }
    } else if (this.swing) { fs.vy += 6; this.swing = null; fs.swinging = false; } // letting go flings you up and on
  }

  /** Blink: grabs the nearest person in an open incident and drops them somewhere safe. */
  snatch() {
    const g = this.g, d = g.director; if (!d) return false;
    let best = null, bd = 400;
    for (const i of d.active()) {
      if (i.status !== 'open' || i.saved + i.lost >= i.civilians) continue;
      const s = d.rt.get(i.id)?.site; if (!s) continue;
      const dist = Math.hypot(s.x - g.fs.x, s.z - g.fs.z); if (dist < bd) { bd = dist; best = i; }
    }
    if (!best || !g.state.hero.energy || g.state.hero.energy < 6) { g.ui?.toast?.('No one in danger within 400 m', 1.5); return false; }
    g.state.hero.energy -= 6; d.rescueOne(best.id); g.fx?.emit('magic', [g.fs.x, g.fs.y, g.fs.z], 25, [0, 2, 0], 2);
    g.ui?.toast?.('Snatched to safety', 1.5); return true;
  }
}
