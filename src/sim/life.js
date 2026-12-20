// Civilian life (from the Neo Soul City idea): a yearly tick of work, money and a secret-identity heat meter.
const JOBS = { courier: { pay: 24000, cost: 21000, hours: 'flexible' }, barista: { pay: 20000, cost: 19000, hours: 'fixed' }, nightwatch: { pay: 30000, cost: 24000, hours: 'night' }, journalist: { pay: 36000, cost: 29000, hours: 'flexible' }, none: { pay: 0, cost: 12000, hours: '—' } };
export const DEBT_CAP = 20000;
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
  _note(s) { this.log.push(s); if (this.log.length > 40) this.log.shift(); }
}
