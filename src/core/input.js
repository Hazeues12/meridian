// Keyboard / mouse / gamepad -> one snapshot per frame. Also drivable synthetically (tests, e2e).
// Arrow keys move: Up/Down forward and back, Left/Right turn (so the arrows alone fly the hero). WASD also works, with A/D sliding sideways.
const BINDS = {
  throttle: [['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']],
  strafe: [['KeyD'], ['KeyA']],
  turn: [['ArrowRight'], ['ArrowLeft']],
  lift: [['Space'], ['KeyC', 'ControlLeft']],
};

/** Actions you can move to another key (Options → Keys). Code is the default key. */
export const REMAPPABLE = [['KeyW', 'Forward'], ['KeyS', 'Back'], ['KeyA', 'Slide left'], ['KeyD', 'Slide right'], ['Space', 'Up / jump'], ['KeyC', 'Down'], ['ShiftLeft', 'Boost / hero special'], ['KeyF', 'Fly / walk'], ['KeyQ', 'Grab / throw'], ['KeyE', 'Rescue / car'], ['KeyB', 'Brake'], ['KeyX', 'X-ray'], ['KeyV', 'Super-hearing'], ['KeyR', 'Speed up'], ['KeyG', 'Speed down'], ['KeyM', 'Map'], ['KeyP', 'Photo mode'], ['KeyO', 'Film camera'], ['KeyT', 'Radio'], ['KeyZ', 'Camera distance'], ['KeyU', 'Hide HUD']];
/** Key names people recognise. Pure. */
export const keyName = (code) => (code || '').replace(/^Key/, '').replace(/^Digit/, '').replace('ShiftLeft', 'Shift').replace('ControlLeft', 'Ctrl').replace('Arrow', '');

export class InputMap {
  /** binds: { defaultCode: yourKey } — each change is a swap, so no action is ever left without a key. */
  setBinds(binds = {}) { this.clearTransient(); this.binds = { ...binds }; this.remap = {}; for (const [def, k] of Object.entries(this.binds)) if (k && k !== def) this.remap[k] = def; }
  constructor(target = typeof window !== 'undefined' ? window : null, canvas = null) {
    this.keys = new Set();
    this.edges = new Set();
    this.mouse = { dx: 0, dy: 0, wheel: 0, buttons: 0 };
    this.locked = false;
    this.canvas = canvas;
    this.pad = null;
    this.enabled = true;
    this.touch = { throttle: 0, strafe: 0 }; // set by the on-screen stick (src/ui/touch.js)
    if (!target) return;
    target.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (this.onRebind) { e.preventDefault(); const f = this.onRebind; this.onRebind = null; f(e.code); return; } // Options → Keys is waiting for a key
      const el = e.target;
      // Keep native text, slider, checkbox and button keys available. In a
      // focused menu control, Tab must navigate instead of opening the game.
      if (e.code !== 'Escape' && (el?.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el?.tagName || ''))) return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      const code = this.remap?.[e.code] ?? e.code; // your own key bindings, as swaps
      if (!this.keys.has(code)) this.edges.add(code);
      this.keys.add(code);
    });
    target.addEventListener('keyup', (e) => this.keys.delete(this.remap?.[e.code] ?? e.code));
    target.addEventListener('blur', () => this.clearTransient());
    target.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      // look while pointer-locked, or while the middle button is held (fallback when pointer lock is unavailable)
      if (this.locked || (this.mouse.buttons & 2)) { this.mouse.dx += e.movementX || 0; this.mouse.dy += e.movementY || 0; }
    });
    target.addEventListener('mousedown', (e) => {
      if (!this.enabled || e.target?.closest?.('[data-ui]')) return;
      this.mouse.buttons |= 1 << e.button;
      if (canvas && !this.locked && canvas.requestPointerLock && e.button === 0) { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* optional */ } }
    });
    target.addEventListener('mouseup', (e) => { this.mouse.buttons &= ~(1 << e.button); });
    target.addEventListener('wheel', (e) => { if (this.enabled && !e.target?.closest?.('[data-ui]')) this.mouse.wheel += Math.sign(e.deltaY); }, { passive: true });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    if (typeof document !== 'undefined') {
      document.addEventListener('pointerlockchange', () => {
        const wasLocked = this.locked;
        this.locked = document.pointerLockElement === canvas;
        if (wasLocked && !this.locked) { this.mouse.buttons = 0; this.mouse.dx = this.mouse.dy = 0; }
      });
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.clearTransient(); });
    }
  }

  clearTransient() {
    this.keys.clear(); this.edges.clear();
    this.mouse.dx = this.mouse.dy = this.mouse.wheel = this.mouse.buttons = 0;
    this.touch.throttle = this.touch.strafe = 0;
  }

  /** Test hook: hold these key codes until released. */
  hold(...codes) { for (const c of codes) { if (!this.keys.has(c)) this.edges.add(c); this.keys.add(c); } }
  release(...codes) { for (const c of codes) this.keys.delete(c); }
  tap(...codes) { for (const c of codes) this.edges.add(c); }
  look(dx, dy) { this.mouse.dx += dx; this.mouse.dy += dy; }

  _axis(pair) { const [pos, neg] = pair; return (pos.some((k) => this.keys.has(k)) ? 1 : 0) - (neg.some((k) => this.keys.has(k)) ? 1 : 0); }

  snapshot(dt = 1 / 60) {
    const k = this.keys, e = this.edges;
    let throttle = this._axis(BINDS.throttle) || this.touch.throttle, strafe = this._axis(BINDS.strafe) || this.touch.strafe, lift = this._axis(BINDS.lift);
    const turn = this._axis(BINDS.turn);
    let lookX = this.mouse.dx, lookY = this.mouse.dy;
    let fire1 = !!(this.mouse.buttons & 1), fire2 = !!(this.mouse.buttons & 4); // DOM button 0 = left, 2 = right
    let gp = null;
    // The Gamepad API may be blocked by a browser permission policy, and
    // small or non-standard controllers may expose fewer than four axes.
    try {
      if (typeof navigator !== 'undefined' && !globalThis.document?.hidden) gp = Array.from(navigator.getGamepads?.() || []).find(p => p?.connected) || null;
    } catch { /* no accessible controller; keyboard/touch still work */ }
    if (gp) {
      const dz = (v) => Number.isFinite(v) && Math.abs(v) >= 0.15 ? Math.max(-1, Math.min(1, v)) : 0;
      throttle = throttle || -dz(gp.axes[1]); strafe = strafe || dz(gp.axes[0]);
      const frameScale = Number.isFinite(dt) ? Math.min(.1, Math.max(0, dt)) * 60 : 1;
      lookX += dz(gp.axes[2]) * 22 * frameScale; lookY += dz(gp.axes[3]) * 22 * frameScale;
      fire1 = fire1 || (gp.buttons[7]?.value ?? 0) > 0.3; fire2 = fire2 || (gp.buttons[6]?.value ?? 0) > 0.3;
      lift = lift || (gp.buttons[0]?.pressed ? 1 : 0) - (gp.buttons[1]?.pressed ? 1 : 0);
    }
    const snap = {
      throttle, strafe, lift, turn, mouseMoved: lookX !== 0 || lookY !== 0,
      run: k.has('ShiftLeft') || k.has('ShiftRight'), boost: k.has('ShiftLeft') || k.has('ShiftRight'), brake: k.has('KeyB') || k.has('AltLeft'),
      jump: e.has('Space'), toggleFly: e.has('KeyF'),
      tierDelta: (e.has('KeyR') ? 1 : 0) - (e.has('KeyG') ? 1 : 0) + Math.sign(-this.mouse.wheel),
      lookX, lookY, fire1, fire2,
      grab: e.has('KeyQ'), grabHeld: k.has('KeyQ'), interact: e.has('KeyE'), interactHeld: k.has('KeyE'), xray: e.has('KeyX'), hearing: e.has('KeyV'), civilian: e.has('KeyK'),
      map: e.has('KeyM'), hud: e.has('KeyU'), photo: e.has('KeyP'), cine: e.has('KeyO'), phone: e.has('KeyJ'), menu: e.has('Tab') || e.has('Escape'), radio: e.has('KeyT'), help: e.has('KeyH'), camera: e.has('KeyZ'),
      tier: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].findIndex((c) => e.has(c)),
      any: e.size > 0 || this.mouse.buttons !== 0,
    };
    if (gp) { // full controller: A up, B down, LB boost, RB grab, X interact (hold to rescue), Y fly/walk, D-pad speed, Start menu, Back map, L3 x-ray, R3 hearing
      const key = gp.index + ':' + gp.id;
      if (this._gpKey !== key) { this._gpPrev = []; this._gpKey = key; }
      const on = (i) => !!gp.buttons[i]?.pressed, prev = this._gpPrev || (this._gpPrev = []), edge = (i) => on(i) && !prev[i];
      snap.jump = snap.jump || edge(0);
      snap.boost = snap.boost || on(4); snap.run = snap.run || on(4); snap.grab = snap.grab || edge(5); snap.grabHeld = snap.grabHeld || on(5);
      snap.interact = snap.interact || edge(2); snap.interactHeld = snap.interactHeld || on(2); snap.toggleFly = snap.toggleFly || edge(3);
      snap.tierDelta += (edge(12) ? 1 : 0) - (edge(13) ? 1 : 0); snap.menu = snap.menu || edge(9); snap.map = snap.map || edge(8);
      snap.xray = snap.xray || edge(10); snap.hearing = snap.hearing || edge(11); snap.camera = snap.camera || edge(14) || edge(15);
      for (let i = 0; i < gp.buttons.length; i++) prev[i] = on(i);
      snap.any = snap.any || !!(throttle || strafe || lift || snap.mouseMoved) || gp.buttons.some((b) => b.pressed); this.pad = gp;
    } else { this.pad = null; this._gpKey = null; this._gpPrev = []; }
    this.edges.clear(); this.mouse.dx = 0; this.mouse.dy = 0; this.mouse.wheel = 0;
    return snap;
  }
}
