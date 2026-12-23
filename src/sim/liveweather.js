// Live weather where the hero is. Open-Meteo (worldwide) first; in the US the National Weather Service's latest station
// observation, and everywhere the Norwegian Meteorological Institute's forecast for this hour, as backups. Returns one normalised reading, or null (offline, blocked inside the Claude app, rate-limited).
// Pure apart from fetch, so tests can pass a fake.

const OM = (lat, lon) => `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=temperature_2m,precipitation,rain,showers,snowfall,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code,snow_depth,visibility&wind_speed_unit=ms`;

/** Weather code (WMO) to our kind. */
export function kindOfCode(c) {
  if (c >= 95) return 'storm';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  if (c === 45 || c === 48) return 'fog';
  if (c === 3) return 'overcast';
  if (c === 1 || c === 2) return 'cloudy';
  return 'clear';
}
const NAME = { clear: 'Clear', cloudy: 'Partly cloudy', overcast: 'Overcast', fog: 'Fog', rain: 'Rain', snow: 'Snow', storm: 'Thunderstorm' };
export const weatherName = (k) => NAME[k] || k;

/** Open-Meteo "current" block to a reading. */
export function fromOpenMeteo(j) {
  const c = j.current; if (!c) return null;
  const kind = kindOfCode(c.weather_code ?? 0), rainMm = (c.rain || 0) + (c.showers || 0);
  return {
    kind, temp: c.temperature_2m, cloud: (c.cloud_cover ?? 0) / 100,
    rain: Math.min(1, rainMm / 6 + (kind === 'rain' || kind === 'storm' ? 0.25 : 0)), // ~6 mm/h is heavy rain
    snow: Math.min(1, (c.snowfall || 0) / 1.5 + (kind === 'snow' ? 0.25 : 0)),       // cm/h
    snowDepth: c.snow_depth ?? 0, windSpeed: c.wind_speed_10m ?? 0, windFrom: c.wind_direction_10m ?? 0, gust: c.wind_gusts_10m ?? 0,
    fog: kind === 'fog' ? 0.9 : Math.max(0, Math.min(1, 1 - (c.visibility ?? 30000) / 6000)), source: 'Open-Meteo',
  };
}

/** NWS station observation (properties) to a reading. */
export function fromNWS(p) {
  if (!p) return null;
  const v = (q) => (q && q.value != null ? q.value : null);
  const amt = { CLR: 0, SKC: 0, FEW: 0.2, SCT: 0.45, BKN: 0.75, OVC: 1, VV: 1 };
  const cloud = Math.max(0, ...(p.cloudLayers || []).map((l) => amt[l.amount] ?? 0));
  const text = (p.textDescription || '') + ' ' + (p.presentWeather || []).map((w) => w.weather || w.rawString || '').join(' ');
  const t = text.toLowerCase();
  const kind = /thunder/.test(t) ? 'storm' : /snow|flurr|sleet/.test(t) ? 'snow' : /rain|drizzle|shower/.test(t) ? 'rain' : /fog|mist|haze/.test(t) ? 'fog' : cloud > 0.9 ? 'overcast' : cloud > 0.3 ? 'cloudy' : 'clear';
  const heavy = /heavy/.test(t) ? 0.9 : /light/.test(t) ? 0.35 : 0.6, vis = v(p.visibility);
  return {
    kind, temp: v(p.temperature), cloud: kind === 'rain' || kind === 'snow' || kind === 'storm' ? Math.max(cloud, 0.85) : cloud,
    rain: kind === 'rain' || kind === 'storm' ? heavy : 0, snow: kind === 'snow' ? heavy : 0, snowDepth: (v(p.snowDepth) ?? 0) / 100,
    windSpeed: (v(p.windSpeed) ?? 0) / 3.6, windFrom: v(p.windDirection) ?? 0, gust: (v(p.windGust) ?? 0) / 3.6,
    fog: vis != null ? Math.max(0, Math.min(1, 1 - vis / 6000)) : kind === 'fog' ? 0.8 : 0, source: 'US National Weather Service',
  };
}

const MET = (lat, lon) => `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`; // two decimals, as they ask, so answers can be shared
/** MET Norway's forecast (this hour's entry) to a reading. */
export function fromMet(j, now = Date.now()) {
  const L = j?.properties?.timeseries; if (!Array.isArray(L) || !L.length) return null; let e = L[0]; for (const q of L) if (Date.parse(q.time) <= now) e = q; else break;
  const d = e.data?.instant?.details, n = e.data?.next_1_hours ?? e.data?.next_6_hours; if (!d || !Number.isFinite(d.air_temperature)) return null;
  const s = String(n?.summary?.symbol_code || ''), mm = (n?.details?.precipitation_amount || 0) / (e.data?.next_1_hours ? 1 : 6), cloud = (d.cloud_area_fraction ?? 0) / 100;
  const kind = /thunder/.test(s) ? 'storm' : /snow|sleet/.test(s) ? 'snow' : /rain/.test(s) ? 'rain' : /fog/.test(s) ? 'fog' : cloud > 0.9 ? 'overcast' : cloud > 0.25 ? 'cloudy' : 'clear';
  return { kind, temp: d.air_temperature, cloud, rain: kind === 'rain' || kind === 'storm' ? Math.min(1, mm / 6 + 0.25) : 0, snow: kind === 'snow' ? Math.min(1, mm / 2 + 0.25) : 0, snowDepth: null, windSpeed: d.wind_speed ?? 0, windFrom: d.wind_from_direction ?? 0, gust: d.wind_speed_of_gust ?? 0, fog: kind === 'fog' ? 0.9 : 0, source: 'MET Norway' };
}

export class LiveWeather {
  constructor(fetchJson = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return r.json(); }) {
    this.fetchJson = fetchJson; this.reading = null; this.at = null; this.busy = false; this.lastTry = -1e12; this.failed = 0;
  }
  /** Call often; fetches when the hero has moved ~40 km or 10 minutes have passed. */
  async want(lat, lon, now = Date.now()) {
    if (this.busy) return;
    const moved = !this.at || Math.hypot(lat - this.at.lat, (lon - this.at.lon) * Math.cos((lat * Math.PI) / 180)) > 0.35;
    const stale = !this.at || now - this.at.t > 600e3;
    if (!(moved || stale) || now - this.lastTry < (this.failed ? 120e3 : 15e3)) return;
    this.busy = true; this.lastTry = now;
    try {
      let r = null;
      if (now >= (this.omOff ?? 0)) try { r = fromOpenMeteo(await this.fetchJson(OM(lat, lon))); } catch (e) { r = null; if (String(e?.message).includes('429')) this.omOff = now + 3600e3; } // out of free requests: leave it alone for an hour
      if (!r && lat > 18 && lat < 72 && lon > -170 && lon < -60) try {
        const pt = await this.fetchJson(`https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`);
        const st = await this.fetchJson(pt.properties.observationStations);
        const id = st.features?.[0]?.properties?.stationIdentifier;
        if (id) r = fromNWS((await this.fetchJson(`https://api.weather.gov/stations/${id}/observations/latest`)).properties);
        if (r) r.station = id;
      } catch { r = null; }
      if (!r) r = fromMet(await this.fetchJson(MET(lat, lon)), now);
      if (!r) throw new Error('no weather');
      this.reading = r; this.at = { lat, lon, t: now }; this.failed = 0;
    } catch { this.failed++; } finally { this.busy = false; }
  }
}
