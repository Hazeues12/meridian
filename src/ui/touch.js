import { fitFlightViewport } from './viewport.js';
// On-screen controls for phones and tablets. They drive the same InputMap the keyboard does (hold/release/tap key codes,
// mouse button bits for the two beam powers, look deltas, and an analog stick), so the game itself does not know about touch.
const CSS = `
#mtouch{position:fixed;inset:0;z-index:60;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
#mtouch .look{position:absolute;inset:0}
#mtouch .stick{position:absolute;left:max(18px,env(safe-area-inset-left));bottom:max(18px,env(safe-area-inset-bottom));width:132px;height:132px;border-radius:50%;background:rgba(10,18,34,.35);border:2px solid rgba(170,200,255,.35)}
#mtouch .knob{position:absolute;left:50%;top:50%;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:50%;background:rgba(200,220,255,.55)}
#mtouch .pad{position:absolute;right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));display:grid;grid-template-columns:repeat(3,56px);gap:9px}
#mtouch .side{position:absolute;top:10px;left:max(172px,calc(env(safe-area-inset-left) + 172px));display:flex;gap:6px}
#mtouch .tiers{position:absolute;left:max(164px,calc(env(safe-area-inset-left) + 150px));bottom:max(22px,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:8px}
#mtouch b{display:flex;align-items:center;justify-content:center;text-align:center;width:56px;height:56px;border-radius:50%;background:rgba(10,18,34,.42);border:1.5px solid rgba(170,200,255,.32);color:#eaf1ff;font:600 11px/1.1 system-ui,sans-serif;text-shadow:0 1px 2px #000;box-sizing:border-box;transition:background .1s,transform .1s}
#mtouch b:active,#mtouch b.down{transform:scale(.94);background:rgba(120,160,230,.45)}
#mtouch b.move{border-color:rgba(255,255,255,.55)}#mtouch b.mode{border-radius:16px;height:44px;align-self:center;font-size:10.5px}
#mtouch .side b,#mtouch .tiers b{width:52px;height:34px;border-radius:10px;font-size:11px;background:rgba(10,18,34,.38)}
#mtouch b.on{background:rgba(240,194,75,.75);color:#111;text-shadow:none}
#mtouch b.heat,#mtouch b.pri{border-color:var(--pri,#ff7a5c);border-width:2px}#mtouch b.sec{border-color:var(--sec,#8fd3ff);border-width:2px}#mtouch b.ice{border-color:#8fd3ff;border-width:2px}
@media (orientation:portrait){#mtouch .side{top:calc(max(2px,env(safe-area-inset-top)) + 16px);left:8px;right:8px;flex-wrap:nowrap;justify-content:space-between}#mtouch .side b{width:auto;flex:1;max-width:60px;height:34px}#mtouch .tiers{left:18px;bottom:calc(max(18px,env(safe-area-inset-bottom)) + 148px);flex-direction:row;gap:6px}#mtouch .tiers b{width:48px}}
@media (max-width:760px) and (orientation:landscape){#mtouch .side{top:auto;bottom:max(10px,env(safe-area-inset-bottom));left:164px}#mtouch .tiers{bottom:60px}}
`;

// [label, kind, code, class]. kind: hold = key held while pressed, tap = one press, toggle = latched hold, bit = mouse button bit while pressed
// 3 × 3: climb on the inner column (nearest the thumb's rest), powers beside it, movement modes along the bottom
const PAD = [
  ['Up', 'hold', 'Space', 'move'], ['Heat', 'bit', 1, 'heat'], ['Freeze', 'bit', 4, 'ice'],
  ['Down', 'hold', 'KeyC', 'move'], ['Grab / throw', 'tap', 'KeyQ'], ['Rescue', 'hold', 'KeyE'],
  ['Fly / walk', 'tap', 'KeyF', 'mode'], ['Boost', 'toggle', 'ShiftLeft', 'mode'], ['Brake', 'hold', 'KeyB', 'mode'],
];
const SIDE = [['Menu', 'tap', 'Tab'], ['Map', 'tap', 'KeyM'], ['X-ray', 'tap', 'KeyX'], ['Hear', 'tap', 'KeyV'], ['Camera', 'tap', 'KeyZ'], ['Radio', 'tap', 'KeyT']];
const TIERS = [['Speed +', 'tap', 'KeyR'], ['Speed −', 'tap', 'KeyG'], ['Car', 'tap', 'KeyE']];

export class TouchControls {
  constructor(game, { lookScale = 1.6 } = {}) {
    this.g = game; this.input = game.input; this.lookScale = lookScale;
    this.input.touch = { throttle: 0, strafe: 0 };
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    const root = this.root = el('div', { id: 'mtouch', 'data-ui': '1' });
    const look = el('div', { class: 'look' });
    this.stick = el('div', { class: 'stick' }); this.knob = el('div', { class: 'knob' }); this.stick.append(this.knob);
    const pad = this.pad = el('div', { class: 'pad' }), side = this.side = el('div', { class: 'side' }), tiers = el('div', { class: 'tiers' });
    this.buttons = [];
    for (const [list, box] of [[PAD, pad], [SIDE, side], [TIERS, tiers]]) for (const spec of list) box.append(this._button(spec));
    root.append(look, this.stick, tiers, side, pad);
    document.body.append(root);
    fitFlightViewport([root,document.getElementById('mhud')]);
    this._look(look); this._stick();
    // a lost touch (call, notification, app switch) must not leave a key stuck down
    addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
  }

  /** Rebuild the power pad and the side buttons for the chosen hero type (hero/archetypes.js): its own names, colours and moves. */
  setKit(a, pad, senses) {
    this.releaseAll();
    const keep = this.buttons.filter((b) => !this.pad.contains(b.el) && !this.side.contains(b.el));
    this.buttons = keep; this._airportMode=undefined; this.pad.replaceChildren(); this.side.replaceChildren();
    for (const spec of pad) this.pad.append(this._button(spec));
    for (const spec of SIDE) if (senses || (spec[2] !== 'KeyX' && spec[2] !== 'KeyV')) this.side.append(this._button(spec));
    const hex = (n) => '#' + n.toString(16).padStart(6, '0');
    this.root.style.setProperty('--pri', hex(a.beam.color)); this.root.style.setProperty('--sec', { ice: '#8fd3ff', dust: '#d8c7a0', spray: '#5fc8ff', web: '#ffffff', magic: '#c29bff', fire: '#ff8a1f' }[a.cone] || '#8fd3ff');
  }

  /** Hide while a menu or the map is open (they have their own close buttons) and release everything held. */
  update() {
    const airport=!!this.g.interior?.active&&this.g.interior?.L?.room==='airport';
    if(airport!==this._airportMode){
      this._airportMode=airport;
      for(const b of this.buttons){
        const exit=b.code==='KeyE';
        b.el.textContent=airport&&exit?'Exit':airport&&b.code==='ShiftLeft'?'Run':airport&&b.code==='KeyF'?'Fly out':b.label;
        // Inside a public hall the disabled power buttons have no action;
        // leave the stick, look, exit, fly and run controls immediately usable.
        const unused=airport&&(b.kind==='bit'||['KeyQ','KeyR','KeyG','Space','KeyC','KeyB'].includes(b.code));
        b.el.style.visibility=unused?'hidden':'';
      }
    }
    const show = !this.g.ui?.open;
    if (show !== this._shown) { this._shown = show; this.root.style.display = show ? 'block' : 'none'; if (!show) this.releaseAll(); }
  }

  releaseAll() {
    const inp = this.input;
    for (const b of this.buttons) { if (b.kind === 'hold' || b.kind === 'toggle') inp.release(b.code); if (b.kind === 'bit') inp.mouse.buttons &= ~b.code; b.el.classList.remove('on'); b.on = false; }
    inp.touch.throttle = 0; inp.touch.strafe = 0; this.knob.style.transform = ''; this._stickId = null; this._looks = new Map();
  }

  _button([label, kind, code, cls]) {
    const b = { kind, code, label, on: false, el: el('b', cls ? { class: cls } : {}, label) };
    const inp = this.input;
    const down = (e) => {
      e.preventDefault(); try { b.el.setPointerCapture(e.pointerId); } catch { /* optional */ }
      if (kind === 'tap') { inp.tap(code); b.el.classList.add('on'); setTimeout(() => b.el.classList.remove('on'), 120); return; }
      if (kind === 'toggle') { b.on = !b.on; b.on ? inp.hold(code) : inp.release(code); b.el.classList.toggle('on', b.on); return; }
      if (kind === 'hold') inp.hold(code); else inp.mouse.buttons |= code;
      b.el.classList.add('on');
    };
    const up = (e) => {
      if (kind !== 'hold' && kind !== 'bit') return;
      e.preventDefault();
      if (kind === 'hold') inp.release(code); else inp.mouse.buttons &= ~code;
      b.el.classList.remove('on');
    };
    b.el.addEventListener('pointerdown', down);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.el.addEventListener(t, up);
    this.buttons.push(b);
    return b.el;
  }

  // drag anywhere that is not a control to look around; each finger is tracked on its own
  _look(zone) {
    this._looks = new Map();
    zone.addEventListener('pointerdown', (e) => { e.preventDefault(); try { zone.setPointerCapture(e.pointerId); } catch { /* optional */ } this._looks.set(e.pointerId, [e.clientX, e.clientY]); });
    zone.addEventListener('pointermove', (e) => {
      const p = this._looks.get(e.pointerId); if (!p) return;
      const inv = window.visualViewport?.scale || 1;
      this.input.look((e.clientX - p[0]) * this.lookScale * inv, (e.clientY - p[1]) * this.lookScale * inv); p[0] = e.clientX; p[1] = e.clientY;
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, (e) => this._looks.delete(e.pointerId));
  }

  // analog stick: up = forward, sideways = strafe, with a small dead zone
  _stick() {
    const s = this.stick, R = 52, t = this.input.touch;
    const set = (e) => {
      const r = s.getBoundingClientRect(), scale = s.offsetWidth / (r.width || 1);
      let dx = (e.clientX - (r.left + r.width / 2)) * scale, dy = (e.clientY - (r.top + r.height / 2)) * scale;
      const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
      this.knob.style.transform = `translate(${dx}px,${dy}px)`;
      const dz = (v) => (Math.abs(v) < 0.12 ? 0 : v);
      t.strafe = dz(dx / R); t.throttle = dz(-dy / R);
    };
    s.addEventListener('pointerdown', (e) => { e.preventDefault(); try { s.setPointerCapture(e.pointerId); } catch { /* optional */ } this._stickId = e.pointerId; set(e); });
    s.addEventListener('pointermove', (e) => { if (e.pointerId === this._stickId) set(e); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) s.addEventListener(ev, (e) => { if (e.pointerId !== this._stickId) return; this._stickId = null; t.strafe = 0; t.throttle = 0; this.knob.style.transform = ''; });
  }
}

function el(tag, attrs = {}, text) { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; }
