// Solar charge: the hero runs on sunlight. The real sun position (true solar time at the hero), live cloud cover and
// altitude decide how fast energy comes back. Above the clouds the sky is always clear; in orbit, in sunlight,
// the hero overcharges past 100 for a while.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);

export const CLOUD_TOP = 3000, SPACE = 100000, OVER_MAX = 150;

/** Daylight 0..1 from the sun's elevation (radians); twilight still gives a little. */
export const daylight = (elev) => clamp(Math.sin(fin(elev, 0)) * 1.6 + 0.12, 0, 1);

/** Recharge multiplier, 0.15 (night under thick cloud) up to 1.6 (orbit in full sun). shade: 0..1 from Eclipse's field or the sunshade. */
export function solarRate({ elev = 0.5, cloud = 0, alt = 0, shade = 0 } = {}) {
  let day = daylight(elev);
  const a = fin(alt, 0);
  if (a > 20000) day = Math.max(day, clamp(daylight(elev + Math.acos(6371e3 / (6371e3 + a))), 0, 1)); // high up, the sun is above the horizon longer
  const block = a > CLOUD_TOP ? 0 : clamp(fin(cloud, 0), 0, 1) * 0.65 * (1 - a / CLOUD_TOP);
  const boost = a > SPACE ? 1.6 : a > 20000 ? 1.25 : 1;
  return clamp((0.15 + 0.85 * day * (1 - block) * boost) * (1 - clamp(fin(shade, 0), 0, 1) * 0.95), 0.0075, 1.6);
}

/** Highest energy right now: over 100 only in space, in sunlight. */
export const energyCap = ({ elev = 0.5, alt = 0, shade = 0 } = {}) => (fin(alt, 0) > SPACE && daylight(elev) > 0.2 && shade < 0.5 ? OVER_MAX : 100);

export const solarWord = (r) => (r >= 1.3 ? 'Overcharging' : r >= 0.85 ? 'Full sun' : r >= 0.5 ? 'Hazy sun' : r >= 0.25 ? 'Low light' : 'Night');
