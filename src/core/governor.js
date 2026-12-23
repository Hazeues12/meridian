// Keeps the frame rate steady: watches how long frames really take and lowers the rendering resolution a step when the
// game falls behind (phones heat up and slow down after a few minutes, so it keeps watching), then raises it again
// after a few seconds of headroom. Resolution is the cheapest thing to change: no shaders recompile, nothing reloads.
export const STEPS = [1, 0.85, 0.72, 0.6, 0.5];

export class Governor {
  /** target: frame budget in ms (16.7 for 60 fps, 33 for 30). apply(scale) sets the resolution scale. */
  constructor(apply, { target = 16.7, window = 45, floor = 0, preferSpeed=false } = {}) { this.was = 0; this.lean = 0; this.max = Math.max(0, STEPS.filter((k) => k >= floor).length - 1); this.apply = apply; this.target = target; this.n = window; this.buf = []; this.step = 0; this.calm = 0; this.hold = 0; this.enabled = true;this.preferSpeed=preferSpeed; }
  /** The frame time at the 90th percentile of the recent window. Pure helper. */
  static p90(buf) { const s = buf.slice().sort((a, b) => a - b); return s[Math.floor(s.length * 0.9)] ?? 0; }
  /** Feed one frame's real duration (ms). Returns the scale if it changed. */
  frame(ms) {
    if (!this.enabled || !(ms > 0) || ms > 1000) return null; // ignore hitches from tab switches and loading
    this.buf.push(ms); if (this.buf.length > this.n) this.buf.shift(); if (this.buf.length < this.n) return null;
    if (this.hold > 0) { this.hold -= ms; return null; } // let a change settle before judging again
    const p = Governor.p90(this.buf);
    if (this.lean > 0) this.lean -= ms;
    // did the last step down buy anything? If not, the processor is the limit, not the pixels: give the sharpness back and leave it alone a while
    if (!this.preferSpeed && this.was && p > this.target * 1.25) { const useless = p > this.was * 0.95; this.was = 0; if (useless && this.step > 0) { this.step--; this.lean = 25000; return this._set(); } }
    if (p > this.target * 1.25 && this.step < this.max && !(this.lean > 0)) { this.was = p; this.step++; this.calm = 0; return this._set(); }
    if (p < this.target * 0.8) { this.calm += ms; if (this.calm > 5000 && this.step > 0) { this.step--; this.calm = 0; return this._set(); } } else this.calm = 0;
    return null;
  }
  _set() { this.buf.length = 0; this.hold = 1000; const s = STEPS[this.step]; this.apply(s); return s; }
  reset() { this.step = 0; this.was = this.lean = 0; this.buf.length = 0; this.calm = 0; this.apply(1); }
}

// Desktop cold launch uses a light renderer first. Only promote to the saved
// quality once the world is filling in and the recent frames have headroom.
export class StartupGraphics {
  constructor(target){this.target=target;this.good=0;this.done=false;}
  frame(ms,ready){
    if(this.done)return false;
    if(!ready||!(ms>0&&ms<24)){this.good=0;return false;}
    this.good+=ms;
    if(this.good<2200)return false;
    this.done=true;return true;
  }
}
