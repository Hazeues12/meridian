// National threats: a named villain attacks their home city. The alert appears on the map; the hero has 30 minutes
// of play to get there. Arriving starts the fight as an emergency; ignoring it lets the villain win (the city suffers).
// Beaten villains are either handed to the authorities (they may escape and come back stronger) or locked in the
// fortress vault for good: a choice, with people on both sides of it.
import { VILLAINS, VILLAIN } from '../data/villains.js';

export const ALERT_SECONDS = 1800, ENGAGE_KM = 12, ESCAPE_CHANCE = 0.5;
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);

export function ensureVillains(st) {
  const s = st && typeof st === 'object' ? st : {};
  if (!s.roster || typeof s.roster !== 'object') s.roster = {};
  for (const v of VILLAINS) { const r = s.roster[v.id] && typeof s.roster[v.id] === 'object' ? s.roster[v.id] : (s.roster[v.id] = {}); r.status = ['free', 'held', 'jailed', 'vault'].includes(r.status) ? r.status : 'free'; r.defeats = fin(r.defeats); r.wins = fin(r.wins); r.power = Math.max(0, fin(r.power)); }
  if (s.alert && !(VILLAIN[s.alert.id] && Number.isFinite(s.alert.t))) s.alert = null;
  s.defeated = fin(s.defeated);
  return s;
}

export class VillainBoard {
  constructor(st, rng = Math.random) { this.s = ensureVillains(st); this.rng = rng; }
  get alert() { return this.s.alert; }
  available() { return VILLAINS.filter((v) => this.s.roster[v.id].status === 'free'); }
  /** Start a national alert. Returns the alert, or null when every villain is locked up. */
  start(id = null, { training = false } = {}) {
    if (this.s.alert) return null;
    const pool = id ? [VILLAIN[id]].filter(Boolean) : this.available();
    if (!pool.length) return null;
    const v = pool[Math.floor(this.rng() * pool.length) % pool.length], r = this.s.roster[v.id];
    this.s.alert = { id: v.id, city: v.city, lat: v.lat, lon: v.lon, t: ALERT_SECONDS, engaged: false, power: r.power, training };
    return this.s.alert;
  }
  /** Each frame: returns 'engage' when the hero is close enough to start the fight, 'won' when time ran out. */
  tick(dt, distKm) {
    const a = this.s.alert; if (!a) return null;
    if (!a.engaged && fin(distKm, 1e9) <= ENGAGE_KM) { a.engaged = true; return 'engage'; }
    if (a.engaged) return null; // once you're there, the emergency's own timer runs
    a.t -= Math.max(0, fin(dt));
    if (a.t <= 0) return this.finish('won');
    return null;
  }
  /** The fight (or the wait) is over. 'defeated' leaves the villain waiting on your decision; 'won' lets them go stronger. */
  finish(outcome) {
    const a = this.s.alert; if (!a) return null; this.s.alert = null;
    const r = this.s.roster[a.id];
    if (a.training) return outcome;
    if (outcome === 'defeated') { r.defeats++; r.status = 'held'; this.s.defeated++; }
    else { r.wins++; r.power = Math.min(3, r.power + 1); }
    return outcome;
  }
  /** What to do with a beaten villain: 'hand' (to the authorities, may escape) or 'vault' (fortress, for good). */
  decide(id, how) {
    const r = this.s.roster[id]; if (!r || r.status !== 'held') return null;
    if (how === 'vault') { r.status = 'vault'; return 'vault'; }
    r.status = 'jailed'; return 'jailed';
  }
  /** Now and then a jailed villain breaks out. Call once in a while; returns the villain who escaped. */
  maybeEscape() {
    for (const v of VILLAINS) { const r = this.s.roster[v.id]; if (r.status === 'jailed' && this.rng() < ESCAPE_CHANCE * 0.05) { r.status = 'free'; r.power = Math.min(3, r.power + 1); return v; } }
    return null;
  }
  pending() { return VILLAINS.filter((v) => this.s.roster[v.id].status === 'held'); }
}
