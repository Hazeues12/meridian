// One game clock for the whole world (World Sovereign lesson: connect systems through one clock).
// The clock holds real UTC time. Everything local comes from where the hero is: the sun uses true solar time at the hero's
// longitude, the date gives the season, and the HUD shows the local clock time of the time zone there (data/timezones.js). By default it starts at the real current time and runs in real time.
import { zoneAt, zoneHours } from '../data/timezones.js';
const rad = (d) => (d * Math.PI) / 180;
export const TIME_SCALE = 30; // the "fast day" option: 1 real second = 30 game seconds
const DAY = 86400;

export class GameClock {
  /** t0: seconds since this clock's day 0 (UTC midnight); utcDay0: that midnight as epoch ms (default: today, real time). */
  constructor(t0, utcDay0) {
    const now = Date.now();
    this.day0 = utcDay0 ?? Math.floor(now / 864e5) * 864e5;
    this.t = t0 ?? (now - this.day0) / 1000;
    this.lon = 0; this.lat = 0; // set each frame from the hero
    this.scale = 1;      // 1 = real time, TIME_SCALE = fast day
  }
  advance(realDt) { this.t += realDt * this.scale; }
  /** Jump to real now (used on start and when the player picks real time). */
  syncNow() { this.t = (Date.now() - this.day0) / 1000; }
  get utcMs() { return this.day0 + this.t * 1000; }
  get utcHour() { return (((this.t / 3600) % 24) + 24) % 24; }
  /** True local solar hour at the hero: what the sun does. */
  get hour() { return (((this.utcHour + this.lon / 15) % 24) + 24) % 24; }
  /** The hour on the wall there: what shops, offices, trains and people go by. */
  get civilHour() { const o = this.local(this.lat, this.lon).offset; return (((this.utcHour + o) % 24) + 24) % 24; }
  get day() { return Math.floor(this.t / DAY); }
  get dayOfYear() { const d = new Date(this.utcMs), s = Date.UTC(d.getUTCFullYear(), 0, 1); return Math.floor((this.utcMs - s) / 864e5) + 1; }
  /** Set the local solar hour at the hero, keeping the date (tests and the "time" cheat). */
  setLocalHour(h) { this.t = this.day * DAY + ((((h - this.lon / 15) % 24) + 24) % 24) * 3600; }

  /** Solar elevation in radians at the given latitude (true solar time at the hero). */
  sunElevation(latDeg) {
    const dec = rad(-23.44) * Math.cos(((2 * Math.PI) / 365) * (this.dayOfYear + 10));
    const H = rad((this.hour - 12) * 15);
    const lat = rad(latDeg);
    return Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H));
  }

  /** Season at a latitude: 0 = height of summer, 1 = depth of winter (tropics stay near 0). */
  winter(latDeg, real = false) {
    const north = Math.cos(((2 * Math.PI) / 365) * (this.dayOfYear + 10)); // +1 at the December solstice
    const w = 0.5 + 0.5 * (latDeg >= 0 ? north : -north);
    const band = Math.min(1, Math.max(0, (Math.abs(latDeg) - 20) / 20)); // no real winter in the tropics
    const own = real ? undefined : { summer: 0, autumn: 0.44, winter: 1 }[this.season]; // the player's own choice in Options, trees and ground only
    return (own ?? w) * band;
  }

  /** Local clock time where the hero is: { hours, minutes, label } using the time zone and daylight saving. */
  local(latDeg, lonDeg) {
    const off = zoneOffset(latDeg, lonDeg, this.utcMs);
    const t = new Date(this.utcMs + off.hours * 3600e3);
    return { hours: t.getUTCHours(), minutes: t.getUTCMinutes(), zone: off.name, offset: off.hours };
  }
}

// Time zone by place. Rough boxes for the US and Canada (the zones people know), otherwise the standard 15-degree zones.
const US = [ // [west lon edge, name, standard offset]
  [-180, 'HST', -10], [-141, 'AKST', -9], [-125, 'PST', -8], [-114.5, 'MST', -7], [-102, 'CST', -6], [-86.5, 'EST', -5], [-67, 'AST', -4],
];
function usDST(ms) { // second Sunday of March 2:00 to first Sunday of November 2:00, local; close enough at the hour level
  const d = new Date(ms), y = d.getUTCFullYear();
  const nthSunday = (m, n) => { const first = new Date(Date.UTC(y, m, 1)).getUTCDay(); return Date.UTC(y, m, 1 + ((7 - first) % 7) + 7 * (n - 1), 8); };
  return ms >= nthSunday(2, 2) && ms < nthSunday(10, 1);
}
function euDST(ms) { // last Sunday of March to last Sunday of October, 01:00 UTC
  const y = new Date(ms).getUTCFullYear();
  const lastSunday = (m) => { const end = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, end.getUTCDate() - end.getUTCDay(), 1); };
  return ms >= lastSunday(2) && ms < lastSunday(9);
}
let last = null; // asked every frame for the same spot
export function zoneOffset(lat, lon, ms) {
  const k = Math.round(lat * 50) * 1e6 + Math.round(lon * 50), t = Math.floor(ms / 6e4); if (last?.k === k && last.t === t) return last.v; const v = findOffset(lat, lon, ms); last = { k, t, v }; return v;
}
function findOffset(lat, lon, ms) {
  if (lat > 18 && lat < 72 && lon > -170 && lon < -52 && !zoneAt(lat, lon)) { // North America
    let z = US[0]; for (const e of US) if (lon >= e[0]) z = e;
    if (lat < 23 && lon < -150) return { name: 'HST', hours: -10 }; // Hawaii: no daylight saving
    if (z[1] === 'MST' && lat < 37 && lat > 31 && lon < -109) return { name: 'MST', hours: -7 }; // Arizona
    const dst = usDST(ms);
    return { name: dst ? z[1].replace('ST', 'DT') : z[1], hours: z[2] + (dst ? 1 : 0) };
  }
  let zone = null; try { zone = zoneAt(lat, lon); if (zone) { const hours = zoneHours(zone, ms), m = Math.round(Math.abs(hours % 1) * 60); return { name: `UTC${hours < 0 ? '−' : '+'}${Math.floor(Math.abs(hours))}${m ? ':' + String(m).padStart(2, '0') : ''}`, hours }; } } catch { /* a zone this browser does not know */ }
  const base = Math.round(lon / 15);
  if (lat > 35 && lat < 71 && lon > -11 && lon < 40) { const std = lon < 7.5 && lon > -11 && lat > 49 && lon < 2 ? 0 : 1; const dst = euDST(ms); return { name: dst ? 'summer time' : 'standard time', hours: std + (dst ? 1 : 0) }; }
  return { name: `UTC${base >= 0 ? '+' : ''}${base}`, hours: base };
}
