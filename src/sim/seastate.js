// Real sea state: wave height, direction and period where the hero is, from the Open-Meteo Marine API (free, no key;
// https://open-meteo.com/en/docs/marine-weather-api, data from national weather services' wave models).
// It drives how rough the water is and which way the swell runs, so a storm in the North Atlantic looks like one
// and the Caribbean on a calm day looks calm. Offline, the sea falls back to the wind.

export const MARINE_URL = (lat, lon) => `https://marine-api.open-meteo.com/v1/marine?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,ocean_current_velocity,ocean_current_direction,sea_level_height_msl&hourly=sea_level_height_msl&forecast_hours=13&past_hours=1&timezone=GMT`;

/** Roughness for the water shader from a real significant wave height (m): 1 is a strong breeze sea, up to 3 for a storm. Pure. */
export const roughFromWaves = (hs) => Math.max(0, Math.min(3, hs / 2.2));
/** Unit (x east, z south) vector of the way waves travel, from the meteorological "coming from" direction. Pure. */
export function travelVector(fromDeg) { const b = ((fromDeg + 180) % 360) * Math.PI / 180; return { x: Math.sin(b), z: -Math.cos(b) }; }
/** Compass word for a "from" direction. Pure. */
export const compass = (deg) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((((deg % 360) + 360) % 360) / 45) % 8];

/** Where the tide is: level (m above mean sea level), which way it is going and how long until it turns. hours: one reading an hour, the first an hour ago. Pure. */
export function readTide(level, hours) {
  if (!Number.isFinite(level) || !Array.isArray(hours) || hours.length < 4) return null; const h = hours.filter(Number.isFinite); if (h.length < 4) return null; const up = h[2] >= h[0]; let turn = null; for (let i = 2; i < h.length; i++) if (up ? h[i] < h[i - 1] : h[i] > h[i - 1]) { turn = i - 2; break; }
  return { level, up, turn, range: Math.max(...h) - Math.min(...h) };
}
/** Where no reading is to be had: the twice-daily pull of the moon and sun, a typical 0.6 m either side. ms: the time. Pure. */
export function moonTide(ms, lon) { const h = ms / 3600000, L = (lon * Math.PI) / 90; const f = (t) => 0.44 * Math.cos((2 * Math.PI * t) / 12.4206 + L - 1.2) + 0.16 * Math.cos((2 * Math.PI * t) / 12 + L); return { level: f(h), up: f(h + 0.1) > f(h), est: true }; }
/** What the drawn sea may do: the map's shores do not hold a spring flood, so high water is held back. Pure. */
export const seaLevel = (level) => Math.max(-5, Math.min(8.5, level || 0));
/** East and south parts of a flow toward a bearing, m/s. Pure. */
export const flowVector = (v, toDeg) => { const b = (toDeg * Math.PI) / 180; return [Math.sin(b) * v, -Math.cos(b) * v]; };
export class SeaState {
  constructor(fetchJson = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return r.json(); }) { this.fetchJson = fetchJson; this.now = null; this.at = null; this.busy = false; this.t = 1e9; }
  /** Call every frame with the hero's place; it asks again every 15 minutes or after moving 40 km. */
  update(dt, lat, lon) {
    this.t += dt; if (this.busy) return;
    const moved = this.at ? Math.hypot(lat - this.at.lat, (lon - this.at.lon) * Math.cos(lat * Math.PI / 180)) * 111 : 1e9;
    if (this.t < 900 && moved < 40) return;
    this.t = 0; this.busy = true; const at = { lat, lon };
    this.fetchJson(MARINE_URL(lat, lon)).then((j) => {
      const c = j?.current; this.at = at;
      this.now = c && Number.isFinite(c.wave_height) ? { hs: c.wave_height, dir: c.wave_direction, period: c.wave_period, swell: c.swell_wave_height, swellDir: c.swell_wave_direction, current: Number.isFinite(c.ocean_current_velocity) ? { v: c.ocean_current_velocity / 3.6, to: c.ocean_current_direction } : null, tide: readTide(c.sea_level_height_msl, j.hourly?.sea_level_height_msl) } : null; // inland points come back empty
    }).catch(() => { this.at = at; this.now = null; }).finally(() => { this.busy = false; });
  }
  /** Words for the HUD, or '' when there is no sea data here. */
  words() { const s = this.now; if (!s) return ''; return `sea ${s.hs.toFixed(1)} m from ${compass(s.dir)}${s.period ? `, every ${Math.round(s.period)} s` : ''}${s.current?.v > 0.05 ? ` · current ${s.current.v.toFixed(1)} m/s to ${compass(s.current.to)}` : ''}${s.tide && s.tide.range > 0.15 ? ` · tide ${s.tide.up ? 'rising' : 'falling'}${s.tide.turn ? `, turns in ${s.tide.turn} h` : ''}` : ''}`; }
}
