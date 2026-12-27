// A film crew for the hero (O, or the button in photo mode). Six kinds of shot, cut together every few seconds, while you keep playing: low push, crane, orbit,
// tracking, fly-past on a long lens, and a wide of the city. A shot is only used if nothing stands between the lens and the hero, and it cuts if something gets there.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (t) => t * t * (3 - 2 * t);
/** Where the camera stands for a shot. h: hero {x,y,z,vx,vy,vz,yaw}; s: the shot; k: 0..1 through it. Returns [x, y, z, fov, look-up offset]. Pure, for tests. */
export function frameShot(s, h, k) {
  const e = ease(clamp(k, 0, 1)), sp = Math.hypot(h.vx, h.vy, h.vz), S = h.scale || 1, a = s.a + s.turn * k, big = 1 + Math.min(1.4, sp / 160);
  const ring = (r, y, b = a) => [h.x + Math.sin(b) * r * S * big, h.y + y * S, h.z - Math.cos(b) * r * S * big];
  if (s.kind === 'orbit') return [...ring(5.2, 0.5 + 1.1 * e), 46, 0.35];
  if (s.kind === 'push') return [...ring(7.5 - 3.8 * e, -0.75 + 0.35 * e, s.a), 40, 0.55];
  if (s.kind === 'crane') return [...ring(4.5 + 13 * e, -0.5 + 17 * e, s.a + 0.5 * e), 52 - 6 * e, 0.3];
  if (s.kind === 'track') return [...ring(6.4, 0.9, h.yaw + s.side * 1.45 + 0.35 * (e - 0.5)), 34, 0.2];
  if (s.kind === 'wide') return [...ring(34, 11 + 5 * e, h.yaw + Math.PI + s.side * (0.5 - 0.6 * e)), 58, 2];
  const d = Math.max(4, Math.hypot(h.x - s.px, h.y - s.py, h.z - s.pz)); return [s.px, s.py, s.pz, clamp(2 * Math.atan(3.4 * S * big / d) * 180 / Math.PI, 7, 62), 0.2]; // fly-past: the camera stands still and zooms to keep him in frame
}
export class Cine {
  constructor(game) { this.g = game; this.active = false; this.rng = () => Math.random(); this.last = ''; }
  toggle(on = !this.active) {
    if (on === this.active) return; const g = this.g; if (on && (g.space?.active || g.underwater?.active || g.interior?.active || g.driving && g.cockpit)) { g.ui?.toast('The film camera works outdoors.', 2); return; }
    this.active = on; this.shot = null; this._bars(on); if (on) { this.hud = g.ui?.hudOn !== false; g.ui?.setHud?.(false); if (g.state?.flags) g.state.flags.hud = this.hud; g.ui?.toast('Film camera. You still have control. O to end.', 3); } else { g.gfx.dof = null; if (this.hud) g.ui?.setHud?.(true); g.chase.reset?.(); }
  }
  _bars(on) { if (typeof document === 'undefined') return; if (!this.el) { this.el = [0, 1].map((i) => { const d = document.createElement('div'); d.style.cssText = `position:fixed;left:0;right:0;${i ? 'bottom' : 'top'}:0;height:0;background:#000;z-index:4;pointer-events:none;transition:height .5s`; document.body.append(d); return d; }); } if (!this.end) { const b = this.end = document.createElement('button'); b.dataset.ui = '1'; b.textContent = 'End film camera'; b.style.cssText = 'position:fixed;top:max(8px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:31;min-height:40px;padding:0 16px;border-radius:20px;border:1px solid #ffffff44;background:#0009;color:#fff;font:14px system-ui;opacity:.75'; b.onclick = () => this.toggle(false); document.body.append(b); } this.end.style.display = on ? 'block' : 'none'; for (const d of this.el) d.style.height = on ? 'max(0px, calc((100vh - 100vw / 2.2) / 2))' : '0'; }
  _hero() { const f = this.g.fs; return { x: f.x, y: f.y + 0.35, z: f.z, vx: f.vx, vy: f.vy, vz: f.vz, yaw: this.g.aim.yaw, scale: this.g.chase.scale || 1 }; }
  _clear(p, h) { const E = this.g.env, d = Math.hypot(p[0] - h.x, p[1] - h.y, p[2] - h.z); if (p[1] < E.groundAt(p[0], p[2]) + 0.25 && d > 6) return false; return !(E.buildingsActive && E.buildings?.raycast(h.x, h.y, h.z, h.x + (p[0] - h.x) * 1.04, h.y + (p[1] - h.y) * 1.04, h.z + (p[2] - h.z) * 1.04, -1)); }
  _pick(h) {
    const sp = Math.hypot(h.vx, h.vy, h.vz), kinds = sp > 25 ? ['flyby', 'track', 'orbit', 'flyby', 'wide'] : ['push', 'crane', 'orbit', 'wide', 'track'], r = this.rng;
    for (let n = 0; n < 14; n++) {
      const kind = kinds[Math.floor(r() * kinds.length)]; if (kind === this.last && n < 8) continue; const s = { kind, a: r() * 6.283, turn: (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5), side: r() < 0.5 ? -1 : 1, t: 0, len: kind === 'crane' || kind === 'wide' ? 8 : kind === 'flyby' ? 4.5 : 6 };
      if (kind === 'flyby') { const lead = 1.5 + r(), o = (9 + r() * 14) * s.side, l = Math.hypot(h.vx, h.vz) || 1; s.px = h.x + h.vx * lead - h.vz / l * o; s.pz = h.z + h.vz * lead + h.vx / l * o; s.py = Math.max(this.g.env.groundAt(s.px, s.pz) + 1.7, h.y + h.vy * lead - 2 - r() * 6); }
      if ([0, 0.5, 1].every((k) => this._clear(frameShot(s, h, k), h))) { this.last = kind; return s; }
    } return null;
  }
  update(dt) {
    if (!this.active) return; const g = this.g, h = this._hero(); if (g.space?.active || g.underwater?.active || g.interior?.active) return this.toggle(false);
    let s = this.shot; if (s) { s.t += dt; if (s.t > s.len || ((s.look = (s.look ?? 0) - dt) <= 0 && (s.look = 0.2, !this._clear(frameShot(s, h, s.t / s.len), h)) && (s.bad = (s.bad ?? 0) + 1) > 1)) s = null; }
    if (!s) { s = this.shot = this._pick(h); if (!s) { g.gfx.dof = null; return; } } // nowhere to stand: the ordinary camera carries on
    const [x, y0, z, fov, up] = frameShot(s, h, s.t / s.len), T = (g.time ?? 0) + s.a * 9 + s.t, y = Math.max(y0, g.env.groundAt(x, z) + 0.35), c = g.camera, d = Math.hypot(x - h.x, y - h.y, z - h.z), w = 0.0022 * d; // a hand holds this camera: slow drift, never a shake
    c.position.set(x, y, z); c.lookAt(h.x + Math.sin(T * 0.9) * w * 2, h.y + up * (h.scale || 1) + Math.sin(T * 1.3 + 2) * w * 1.6, h.z + Math.sin(T * 0.7 + 4) * w * 2); if (Math.abs(c.fov - fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); } c.updateMatrixWorld();
    g.gfx.dof = { at: d, open: s.kind === 'wide' ? 0.25 : 0.85, max: s.kind === 'wide' ? 0.004 : 0.013 };
  }
}
