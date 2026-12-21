// Restraint: being the strongest person alive means using as little force as the job needs.
// Catches, holds and arrivals are graded by how hard you hit; the running "care" score shows in the Status tab
// and feeds reputation and district wellbeing.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);

export const SAFE_CATCH = 18, ROUGH_CATCH = 45; // metres per second of closing speed
/** Grade the moment of contact with a person: below 18 m/s nobody is hurt, up to 45 they are, beyond that it kills. */
export const catchGrade = (rel) => (fin(rel, 0) < SAFE_CATCH ? 'clean' : rel < ROUGH_CATCH ? 'rough' : 'lethal');
/** Catching someone who is falling: relative speed after the catch decides it (a hard stop is a hard landing). */
export const fallGrade = (rel) => (fin(rel, 0) < 12 ? 'clean' : rel < 30 ? 'rough' : 'lethal');

const EFFECT = { clean: 3, gentle: 1, rough: -6, lethal: -25, boom: -4, excessive: -8 };
export const RESTRAINT_TEXT = {
  clean: 'Clean catch. Nobody hurt.', gentle: 'Gentle.', rough: 'Too fast: they were hurt. Slow down before contact.',
  lethal: 'You hit them far too hard. Brake before you reach people.', boom: 'Your sonic boom broke windows over people. Stay below Mach 1 at low altitude.',
  excessive: 'More force than the job needed.',
};
export const careWord = (c) => (c >= 85 ? 'Exemplary' : c >= 65 ? 'Careful' : c >= 45 ? 'Heavy-handed' : c >= 25 ? 'Reckless' : 'Dangerous');

export class Restraint {
  constructor(st) {
    this.s = st && typeof st === 'object' ? st : {};
    this.s.care = clamp(fin(this.s.care, 75), 0, 100);
    for (const k of Object.keys(EFFECT)) this.s[k] = fin(this.s[k]);
  }
  get care() { return this.s.care; }
  record(kind) {
    if (!(kind in EFFECT)) return this.s.care;
    this.s[kind]++; this.s.care = clamp(this.s.care + EFFECT[kind], 0, 100);
    return this.s.care;
  }
  word() { return careWord(this.s.care); }
}
