// Civilian life (from the Neo Soul City idea): a yearly tick of work, money and a secret-identity heat meter.
const JOBS = { courier: { pay: 24000, cost: 21000, hours: 'flexible' }, barista: { pay: 20000, cost: 19000, hours: 'fixed' }, nightwatch: { pay: 30000, cost: 24000, hours: 'night' }, journalist: { pay: 36000, cost: 29000, hours: 'flexible' }, none: { pay: 0, cost: 12000, hours: '—' } };
export const DEBT_CAP = 20000;
export const SHIFT = 120; // seconds at the workplace for one shift
/** What kind of building each job works in: a test on height (m) and footprint area (m²). */
export const WORKPLACE = { courier: (h, a) => a > 1200 && h < 20, barista: (h, a) => h < 16 && a > 80 && a < 1500, nightwatch: (h, a) => a > 2500 && h < 20, journalist: (h) => h > 40 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class LifeSim {
  /** life: state.life ({age, cash, job, home, identityHeat}) */
  constructor(life, rng = Math.random) { this.life = life; this.rng = rng; this.log = []; if (!(life.job in JOBS)) life.job = 'none'; life.identityHeat = clamp(life.identityHeat || 0, 0, 100); }
  jobs() { return Object.entries(JOBS).map(([id, j]) => ({ id, ...j })); }
  /** Spending is refused when it would push cash below the debt cap, so debt can never run away. */
  spend(amount) { if (!(amount >= 0) || this.life.cash - amount < -DEBT_CAP) return false; this.life.cash -= amount; return true; }
  setJob(id) { if (!(id in JOBS)) return false; this.life.job = id; this._note(`Took a job as ${id}.`); return true; }
  /** Rescues make you noticed. */
  noticed(n = 1) { this.life.identityHeat = clamp(this.life.identityHeat + n * 2, 0, 100); }
  /** Advance one year. Returns the log lines for that year. */
  year() {
    const L = this.life, j = JOBS[L.job], out = [];
    L.age++; L.cash += j.pay - j.cost;
    out.push(`Age ${L.age}: earned $${j.pay.toLocaleString()}, living costs $${j.cost.toLocaleString()}.`);
    if (L.identityHeat > 80 && L.job !== 'none' && j.hours === 'fixed') { L.job = 'none'; out.push('You kept vanishing mid-shift and lost your job.'); }
    if (this.rng() < 0.12) { const bill = Math.round(800 + this.rng() * 3200); L.cash -= bill; out.push(`A surprise bill cost you $${bill.toLocaleString()}.`); }
    if (L.cash < -DEBT_CAP) { L.cash = -Math.round(DEBT_CAP / 2); L.job = 'none'; out.push('Creditors took action: the debt was settled, your job and savings are gone.'); }
    L.identityHeat = clamp(L.identityHeat - 12, 0, 100);
    L.cash = Math.round(L.cash); for (const l of out) this._note(l);
    return out;
  }
  /** Workplace for the current job: { lat, lon, name }. Chosen by the game from real buildings near you. */
  setWork(w) { this.life.work = w && Number.isFinite(w.lat) && Number.isFinite(w.lon) ? { lat: w.lat, lon: w.lon, name: String(w.name || 'work'), r: Number.isFinite(w.r) ? w.r : 30 } : null; }
  /**
   * A shift in the world: SHIFT seconds at the workplace in civilian clothes earns a day's pay (a year is about 250 days).
   * Walking out part-way (to be the hero) counts as a missed shift; at a fixed-hours job three misses cost you the job.
   * Returns 'done' | 'missed' | 'fired' | null.
   */
  shiftTick(dt, atWork, civilian) {
    const L = this.life, j = JOBS[L.job]; if (!j || L.job === 'none') return null;
    L.shiftT = L.shiftT || 0;
    if (atWork && civilian) {
      L.shiftT += dt;
      if (L.shiftT >= SHIFT) { L.shiftT = 0; L.shifts = (L.shifts || 0) + 1; const pay = Math.round(j.pay / 250); L.cash += pay; this._note(`Worked a shift as ${L.job}: +$${pay}.`); return 'done'; }
      return null;
    }
    if (L.shiftT > SHIFT * 0.2) { // walked out mid-shift
      L.shiftT = 0; L.missed = (L.missed || 0) + 1; this.noticed(2);
      if (j.hours === 'fixed' && L.missed >= 3) { L.missed = 0; L.job = 'none'; L.work = null; this._note('You kept vanishing mid-shift and lost your job.'); return 'fired'; }
      this._note('Left in the middle of a shift.'); return 'missed';
    }
    L.shiftT = 0; return null;
  }
  /** Changing identity where people can see: how much it raises suspicion. */
  seenChanging(witnesses) { if (witnesses > 0) this.life.identityHeat = clamp(this.life.identityHeat + Math.min(15, 4 + witnesses), 0, 100); }
  _note(s) { this.log.push(s); if (this.log.length > 40) this.log.shift(); }
}
