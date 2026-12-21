// Growth by deeds: each power gets stronger from being used well, not from grinding a menu.
// Level 1..10; each level adds 6% to that power (heat damage, freeze strength and reach, lift limit, hearing range, top speed).
export const POWERS = {
  heat: { name: 'Heat vision', how: 'Seconds of beam on a target' },
  freeze: { name: 'Freeze breath', how: 'Seconds of freezing hazards, fires put out' },
  strength: { name: 'Strength', how: 'Weight lifted and thrown, buildings braced' },
  hearing: { name: 'Super-hearing', how: 'Emergencies found while listening' },
  flight: { name: 'Flight', how: 'Distance flown, people caught in the air' },
};
export const MAX_LEVEL = 10;
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);
/** XP needed to go from level n to n+1. */
export const xpFor = (n) => Math.round(60 * Math.pow(n, 1.6));

export class Growth {
  constructor(st) {
    this.s = st && typeof st === 'object' ? st : {};
    for (const k of Object.keys(POWERS)) { const p = this.s[k] && typeof this.s[k] === 'object' ? this.s[k] : (this.s[k] = {}); p.level = Math.min(MAX_LEVEL, Math.max(1, fin(p.level, 1) | 0)); p.xp = Math.max(0, fin(p.xp)); }
  }
  level(k) { return this.s[k]?.level ?? 1; }
  /** Multiplier for that power (1.00 at level 1, 1.54 at level 10). */
  mul(k) { return 1 + 0.06 * (this.level(k) - 1); }
  /** Add experience; returns the new level when it went up, else 0. */
  add(k, amount) {
    const p = this.s[k]; if (!p || !(amount > 0) || p.level >= MAX_LEVEL) return 0;
    p.xp += amount; let up = 0;
    while (p.level < MAX_LEVEL && p.xp >= xpFor(p.level)) { p.xp -= xpFor(p.level); p.level++; up = p.level; }
    if (p.level >= MAX_LEVEL) p.xp = 0;
    return up;
  }
  rows() { return Object.entries(POWERS).map(([k, P]) => ({ id: k, name: P.name, how: P.how, level: this.level(k), xp: this.s[k].xp, need: this.level(k) >= MAX_LEVEL ? 0 : xpFor(this.level(k)), bonus: Math.round((this.mul(k) - 1) * 100) })); }
}
