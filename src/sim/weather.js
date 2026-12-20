// Weather state machine: clear / rain / storm. Pure; the rain streaks are drawn by world/rain.js.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TARGET = { clear: 0, rain: 0.6, storm: 1 };
const NEXT = { clear: [['clear', 0.62], ['rain', 0.38]], rain: [['clear', 0.5], ['rain', 0.2], ['storm', 0.3]], storm: [['rain', 0.7], ['clear', 0.3]] };

export class Weather {
  constructor(rng = Math.random, kind = 'clear') {
    this.rng = rng; this.kind = kind; this.wet = TARGET[kind]; this.flash = 0; this.forced = 0; this.thunder = []; this.fired = [];
    this.hold = 150 + rng() * 250;
  }
  /** Force a kind for a while (a storm-surge emergency calls this). */
  force(kind, seconds) { if (!(kind in TARGET)) return; this.kind = kind; this.forced = Math.max(0, seconds); this.hold = Math.max(this.hold, seconds); }
  update(dtRaw) {
    const dt = clamp(Number.isFinite(dtRaw) ? dtRaw : 0, 0, 1);
    this.fired.length = 0;
    this.forced = Math.max(0, this.forced - dt); this.hold -= dt;
    if (this.hold <= 0 && this.forced <= 0) {
      let r = this.rng(); for (const [k, p] of NEXT[this.kind]) { r -= p; if (r <= 0) { this.kind = k; break; } }
      this.hold = 150 + this.rng() * 270;
    }
    this.wet = clamp(this.wet + (TARGET[this.kind] - this.wet) * (1 - Math.exp(-dt / 20)), 0, 1);
    this.flash = Math.max(0, this.flash - dt * 4);
    if (this.kind === 'storm' && this.wet > 0.5 && this.rng() < dt * 0.2) { this.flash = 1; this.thunder.push(0.4 + this.rng() * 3); }
    for (let i = this.thunder.length - 1; i >= 0; i--) { this.thunder[i] -= dt; if (this.thunder[i] <= 0) { this.thunder.splice(i, 1); this.fired.push({ kind: 'thunder' }); } }
  }
}
