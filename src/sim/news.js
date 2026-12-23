// Authored headline templates (no real people or outlets). An optional AI flavour hook may replace the text; falling back is always safe.
const T = {
  rescue: [
    'Hero pulls {n} from {what} in {place}', 'Flying figure saves {n} as {what} rages in {place}',
    '"{n} people are alive because of that shape in the sky" — witnesses in {place}',
  ],
  partial: [
    '{n} rescued, {lost} lost at {what} in {place}: "it could have been worse"', 'Mixed night in {place}: {n} saved, {lost} lost at {what}',
  ],
  failed: [
    '{what} in {place} ends badly; city asks where its hero was', 'No help came in time at {what} in {place}: {lost} lost',
  ],
  collateral: [
    'Damage bill climbing in {place} after hero\'s rescue', 'Residents of {place} count the cost: "{n} buildings down"',
  ],
  flee: ['Hero seen leaving {place} while {what} burned on'],
  stopped: ['Hero stops {what} in {place} before anyone is hurt', '{what} in {place} is over in minutes: "it just dropped out of the sky"'],
  failedClean: ['{what} in {place} ends badly; city asks where its hero was', 'Nobody stopped {what} in {place}; it got clean away'],
};
const WHAT = { bridge: 'a disabled shuttle', snatch: 'a bag snatching', joyride: 'a stolen car', mugging: 'a mugging', carjack: 'a carjacking', brawl: 'a street fight', falling: 'a falling window cleaner', v_undertow: 'Undertow\'s flood', v_gridlock: 'Gridlock\'s attack', v_lodestar: 'Lodestar\'s rampage', v_eclipse: 'Eclipse\'s blackout', v_swarm: 'the Swarm', v_stormbringer: 'Stormbringer\'s storm', fire: 'a tower fire', crash: 'a highway pileup', collapse: 'a failing building', hostage: 'a hostage standoff', flood: 'a flooded street', storm: 'a storm surge', armored: 'an armored-truck chase', villain: 'a rampaging machine' };

export function makeHeadline(e, rng = Math.random, ai = null) {
  const noOne = !(e.saved > 0);
  const kind = e.outcome === 'success' && noOne ? 'stopped' : e.outcome === 'failed' && !(e.lost > 0) ? 'failedClean' : e.outcome === 'success' ? 'rescue' : e.outcome === 'partial' ? 'partial' : e.outcome === 'collateral' ? 'collateral' : e.outcome === 'flee' ? 'flee' : 'failed';
  const list = T[kind], tpl = list[Math.floor(rng() * list.length) % list.length];
  const minor = ['snatch', 'joyride', 'mugging', 'carjack', 'brawl'].includes(e.type); // people get hurt in a fight, not killed
  const text = (minor ? tpl.replace('{lost} lost', '{lost} hurt') : tpl).replace('{n}', String(e.saved ?? e.n ?? 0)).replace('{lost}', String(e.lost ?? 0)).replace('{what}', WHAT[e.type] || 'an emergency').replace('{place}', e.place || 'the city');
  if (ai) { try { const r = ai(text, e); if (typeof r === 'string' && r.length > 3 && r.length < 200) return r; } catch { /* fall back to the authored line */ } }
  return text;
}

/** 'near Ybor City', but never 'near near Portland'. */
export const nearPlace = (p) => (/^near /.test(p) ? p : p === 'open country' ? 'in open country' : `near ${p}`);
