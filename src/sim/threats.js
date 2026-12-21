// The threat ladder: how often each size of trouble happens. Small crimes are common, disasters are rare,
// and a world-ending event can happen at most once a week of real time (and only late in the story).
// Pure logic: the Director asks it each frame which tiers to spawn; state is plain JSON in state.heroics.ladder.

export const DAY_MS = 86400e3;
export const WORLD_GAP_MS = 7 * DAY_MS;

// mean: average seconds of play between events of this tier; min: never sooner than this after the last one.
export const LEVELS = [
  { tier: 1, name: 'Petty crime', blurb: 'Bag snatchers and joyriders. Catch them without hurting them.', mean: 45, min: 15, maxOpen: 2, types: ['snatch', 'joyride'] },
  { tier: 2, name: 'Street crime', blurb: 'Muggings, carjackings and street fights.', mean: 150, min: 60, maxOpen: 2, types: ['mugging', 'carjack', 'brawl'] },
  { tier: 3, name: 'Major emergency', blurb: 'Fires, pileups, hostages, getaways, floods and falls.', mean: 300, min: 120, maxOpen: 2, types: ['fire', 'crash', 'hostage', 'armored', 'flood', 'falling'] },
  { tier: 4, name: 'City disaster', blurb: 'Collapses, storm surges, armor columns and rogue machines, sometimes several at once.', mean: 900, min: 420, maxOpen: 2, types: ['collapse', 'storm', 'tanks', 'villain'], wave: 0.35 },
  { tier: 5, name: 'National threat', blurb: 'A named villain attacks their home city somewhere in the US. Fly there.', mean: 2700, min: 3600, maxOpen: 1, act: 2 },
  { tier: 6, name: 'World-ending', blurb: 'An extinction-level event. At most once a week, and only in the last act.', mean: 10800, min: 5400, maxOpen: 1, act: 3, minReal: WORLD_GAP_MS },
];
export const LEVEL = Object.fromEntries(LEVELS.map((l) => [l.tier, l]));
export const tierOfType = (type) => LEVELS.find((l) => l.types?.includes(type))?.tier ?? 3;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fin = (v, d) => (Number.isFinite(v) ? v : d);

/** Unhappy districts see more street crime; content ones less. wellbeing 0..100. */
export const crimeMul = (wellbeing) => clamp(1 + (70 - fin(wellbeing, 70)) / 40, 0.6, 2);

export function ensureLadder(st) {
  const s = st && typeof st === 'object' ? st : {};
  if (!s.since || typeof s.since !== 'object') s.since = {};
  // small trouble can start almost at once; the big tiers count their gap from the start of play
  for (const l of LEVELS) s.since[l.tier] = fin(s.since[l.tier], l.tier <= 2 ? l.min : l.tier <= 4 ? l.min * 0.5 : 0);
  if (!s.count || typeof s.count !== 'object') s.count = {};
  for (const l of LEVELS) s.count[l.tier] = fin(s.count[l.tier], 0);
  s.lastWorld = fin(s.lastWorld, 0); // real time (ms) of the last world-ending event
  s.played = fin(s.played, 0);
  return s;
}

export class ThreatLadder {
  constructor(st, rng = Math.random) { this.s = ensureLadder(st); this.rng = rng; }

  /** Why a tier can or cannot happen right now. ctx: { act, now, open: {tier: n} } */
  eligible(tier, ctx = {}) {
    const L = LEVEL[tier], s = this.s, now = fin(ctx.now, Date.now());
    if (!L) return { ok: false, why: 'unknown' };
    if ((ctx.act ?? 1) < (L.act ?? 1)) return { ok: false, why: `unlocks in act ${L.act}` };
    if ((ctx.open?.[tier] ?? 0) >= L.maxOpen) return { ok: false, why: 'one is already happening' };
    if (s.since[tier] < L.min) return { ok: false, why: 'too soon', wait: L.min - s.since[tier] };
    if (L.minReal && now - s.lastWorld < L.minReal) return { ok: false, why: 'at most once a week', wait: (L.minReal - (now - s.lastWorld)) / 1000, real: true };
    return { ok: true };
  }

  /** Advance by dt seconds of play; returns the events to start: [{ tier, wave }]. ctx adds { wellbeing, tension }. */
  tick(dtRaw, ctx = {}) {
    const dt = clamp(fin(dtRaw, 0), 0, 600), s = this.s, out = [];
    s.played += dt;
    for (const L of LEVELS) s.since[L.tier] += dt;
    for (const L of LEVELS) {
      if (!this.eligible(L.tier, ctx).ok) continue;
      let mul = 1;
      if (L.tier <= 2) mul = crimeMul(ctx.wellbeing);
      else if (L.tier <= 4) mul = 0.7 + (clamp(fin(ctx.tension, 20), 0, 100) / 100) * 0.9;
      if (this.rng() < (dt / L.mean) * mul) out.push(this.fire(L.tier, ctx));
    }
    return out;
  }

  /** Record that a tier happened (also used when the story or a live feed forces one). */
  fire(tier, ctx = {}) {
    const L = LEVEL[tier], s = this.s;
    s.since[tier] = 0; s.count[tier] = (s.count[tier] || 0) + 1;
    if (L.minReal) s.lastWorld = fin(ctx.now, Date.now());
    return { tier, wave: !!(L.wave && this.rng() < L.wave) };
  }

  /** Rows for the Threats panel. */
  rows(ctx = {}) {
    return LEVELS.map((L) => {
      const e = this.eligible(L.tier, { ...ctx, open: {} });
      let next = 'any time now';
      if (!e.ok) next = e.why === 'too soon' ? `not for ${fmtWait(e.wait)} of play` : e.why === 'at most once a week' ? `not for ${fmtWait(e.wait)} (real time)` : e.why;
      return { tier: L.tier, name: L.name, blurb: L.blurb, count: this.s.count[L.tier], next, every: fmtWait(L.mean) };
    });
  }
}

export function fmtWait(s) {
  s = Math.max(0, s);
  if (s < 90) return `${Math.round(s)} s`;
  if (s < 5400) return `${Math.round(s / 60)} min`;
  if (s < 2 * 86400) return `${Math.round(s / 3600)} h`;
  return `${Math.round(s / 86400)} days`;
}
