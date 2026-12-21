// District wellbeing: the city is the hero's health bar, but it never ends the game. Every real ~1 km neighbourhood
// has a 0..100 score. Disasters, losses and the hero's own damage lower it; rescues, catches and patrols raise it,
// and it drifts back toward normal on its own. A hurting district shows it: more street crime, angrier news.
export const BASE = 70, CAP = 400;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);
const neighbours = (id) => { const [a, b] = String(id).split(',').map(Number); return Number.isFinite(a) && Number.isFinite(b) ? [`${a + 1},${b}`, `${a - 1},${b}`, `${a},${b + 1}`, `${a},${b - 1}`] : []; };

export const WORDS = [[85, 'Thriving'], [65, 'Calm'], [45, 'Uneasy'], [25, 'Hurting'], [-1, 'Broken']];
export const wordOf = (w) => WORDS.find(([t]) => w >= t)[1];

export class Wellbeing {
  /** st: state.heroics.wellbeing (mutated in place) */
  constructor(st) {
    this.s = st && typeof st === 'object' ? st : {};
    if (!this.s.d || typeof this.s.d !== 'object') this.s.d = {};
    this.s.clock = fin(this.s.clock);
  }
  get(id) { const e = this.s.d[id]; return e ? e.w : BASE; }
  word(id) { return wordOf(this.get(id)); }
  _e(id) {
    let e = this.s.d[id];
    if (!e) {
      e = this.s.d[id] = { w: BASE, t: this.s.clock };
      const keys = Object.keys(this.s.d);
      if (keys.length > CAP) { keys.sort((a, b) => this.s.d[a].t - this.s.d[b].t); for (const k of keys.slice(0, keys.length - CAP)) delete this.s.d[k]; }
    }
    return e;
  }
  /** Change a district's score; spread > 0 passes part of it to the four neighbours (a big disaster is felt next door). */
  apply(id, delta, spread = 0) {
    if (!id || !Number.isFinite(delta) || delta === 0) return this.get(id);
    const e = this._e(id); e.w = clamp(e.w + delta, 0, 100); e.t = this.s.clock;
    if (spread > 0) for (const n of neighbours(id)) { const f = this._e(n); f.w = clamp(f.w + delta * spread, 0, 100); f.t = this.s.clock; }
    return e.w;
  }
  /** An emergency ended. tier 1..6 scales how much the neighbourhood felt it. */
  incidentEnded({ district, saved = 0, lost = 0, outcome, tier = 3 }) {
    const scale = [0, 0.4, 0.7, 1, 1.5, 2.5, 4][clamp(tier | 0, 1, 6)];
    let d = saved * 0.6 - lost * (tier <= 2 ? 0.8 : 2.2); // at the small end, "lost" means hurt, not killed
    if (outcome === 'success' && !saved && !lost) d += 1.5; // stopped before anyone was hurt
    if (outcome === 'flee' && tier >= 3) d -= 3;
    if (outcome === 'failed') d -= 2;
    return this.apply(district, d * scale, tier >= 4 ? 0.4 : 0);
  }
  collateral(id, weight = 1) { return this.apply(id, -1.2 * clamp(fin(weight, 1), 0, 20)); }
  /** Every second: settle toward normal; flying low over a district reassures people. */
  tick(dt, heroDistrict = null, patrolling = false) {
    dt = clamp(fin(dt), 0, 5); this.s.clock += dt;
    const k = 1 - Math.exp(-dt / 1800);
    for (const e of Object.values(this.s.d)) e.w += (BASE - e.w) * k;
    if (patrolling && heroDistrict) { const e = this._e(heroDistrict); if (e.w < 90) { e.w = Math.min(90, e.w + 0.03 * dt); e.t = this.s.clock; } }
  }
  /** The few worst-off districts (for the Threats panel and the world map). */
  worst(n = 5) { return Object.entries(this.s.d).filter(([, e]) => e.w < BASE - 5).sort((a, b) => a[1].w - b[1].w).slice(0, n).map(([id, e]) => ({ id, w: e.w, word: wordOf(e.w) })); }
}
