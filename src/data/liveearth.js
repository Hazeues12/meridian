// Live Earth (opt-in): real public feeds turn into missions where those events are happening.
// USGS earthquakes (worldwide), US National Weather Service warnings, and NASA EONET's wildfires, volcanoes and tropical storms (worldwide). All are free, need no key and allow browsers.
// Wording stays neutral: these are real events that may be hurting real people today.
export const QUAKE_URL = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson';
export const NWS_URL = 'https://api.weather.gov/alerts/active?status=actual&message_type=alert&event=Tornado%20Warning,Flash%20Flood%20Warning,Hurricane%20Warning,Storm%20Surge%20Warning';
export const EONET_URL = 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=14&category=wildfires,severeStorms,volcanoes';
export const MIN_MAG = 5.0, POLL_MS = 10 * 60e3, ENGAGE_KM = 25;

const fin = (v) => Number.isFinite(v);
export const KIND_OF_EVENT = { 'Tornado Warning': 'tornado', 'Flash Flood Warning': 'flashflood', 'Hurricane Warning': 'hurricane', 'Storm Surge Warning': 'surge' };
/** Which emergencies a real event becomes when the hero gets there. */
export const WAVE_OF = { quake: ['collapse', 'collapse', 'falling', 'fire'], tornado: ['storm', 'collapse', 'crash'], flashflood: ['flood', 'flood', 'crash'], hurricane: ['storm', 'storm', 'flood'], surge: ['storm', 'flood'], wildfire: ['fire', 'fire', 'crash'], cyclone: ['storm', 'storm', 'flood'], volcano: ['fire', 'collapse', 'falling'] };

export function parseQuakes(json, now = Date.now()) {
  const out = [];
  for (const f of json?.features || []) {
    const p = f?.properties || {}, c = f?.geometry?.coordinates;
    if (!Array.isArray(c) || !fin(c[0]) || !fin(c[1]) || !fin(p.mag) || p.mag < MIN_MAG) continue;
    if (fin(p.time) && now - p.time > 48 * 3600e3) continue;
    out.push({ id: `usgs:${f.id}`, kind: 'quake', lat: c[1], lon: c[0], title: `M${p.mag.toFixed(1)} earthquake`, place: p.place || 'unknown location', source: 'USGS', url: p.url || null, time: p.time });
  }
  return out;
}

/** Centre of a GeoJSON polygon's outer ring (good enough to put a mission there). */
export function centroid(geom) {
  const ring = geom?.type === 'Polygon' ? geom.coordinates?.[0] : geom?.type === 'MultiPolygon' ? geom.coordinates?.[0]?.[0] : null;
  if (!Array.isArray(ring) || !ring.length) return null;
  let x = 0, y = 0, n = 0; for (const p of ring) if (fin(p?.[0]) && fin(p?.[1])) { x += p[0]; y += p[1]; n++; }
  return n ? { lat: y / n, lon: x / n } : null;
}

export function parseAlerts(json) {
  const out = [];
  for (const f of json?.features || []) {
    const p = f?.properties || {}, kind = KIND_OF_EVENT[p.event], c = centroid(f?.geometry);
    if (!kind || !c) continue; // zone-only alerts carry no shape; skip them rather than guess
    out.push({ id: `nws:${f.id || p.id}`, kind, lat: c.lat, lon: c.lon, title: p.event, place: (p.areaDesc || '').split(';')[0] || 'United States', source: 'NWS', url: null, time: Date.parse(p.sent) || null });
  }
  return out;
}

const EONET_KIND = { wildfires: 'wildfire', severeStorms: 'cyclone', volcanoes: 'volcano' };
/** NASA EONET: where each open event was last seen. Planned burns are left out: nobody needs rescuing from those. */
export function parseEonet(json, now = Date.now()) {
  const out = [];
  for (const e of json?.events || []) {
    const kind = EONET_KIND[e?.categories?.[0]?.id], G = Array.isArray(e?.geometry) ? e.geometry : [], g = G[G.length - 1]; if (!kind || !g || /prescribed|\bRX\b/i.test(e.title || '')) continue;
    let c = g.type === 'Point' ? g.coordinates : null; if (!c) { const m = centroid(g); c = m && [m.lon, m.lat]; } if (!c || !fin(c[0]) || !fin(c[1])) continue;
    const t = Date.parse(g.date); if (fin(t) && now - t > 14 * 864e5) continue;
    const [name, ...rest] = String(e.title || kind).split(','); out.push({ id: `eonet:${e.id}`, kind, lat: c[1], lon: c[0], title: name.trim(), place: rest.join(',').trim() || (kind === 'cyclone' ? 'at sea' : 'location on the map'), source: 'NASA EONET', url: null, time: fin(t) ? t : null });
  }
  return out.slice(0, 60);
}

export class LiveEarth {
  constructor(st, fetchFn = (typeof fetch === 'function' ? fetch.bind(globalThis) : null)) {
    this.s = st && typeof st === 'object' ? st : {};
    if (!Array.isArray(this.s.done)) this.s.done = [];
    this.events = []; this.fetch = fetchFn; this.lastPoll = -1e12; this.error = null; this.busy = false;
  }
  get on() { return !!this.s.on; }
  set on(v) { this.s.on = !!v; if (v) this.lastPoll = -1e12; }
  async poll(now = Date.now()) {
    if (!this.on || this.busy || !this.fetch || now - this.lastPoll < POLL_MS) return false;
    this.busy = true; this.lastPoll = now;
    const get = async (url, parse) => { try { const r = await this.fetch(url, url === EONET_URL ? {} : { headers: { Accept: 'application/geo+json' } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return parse(await r.json()); } catch (e) { this.error = String(e?.message || e); return []; } };
    const [q, a, n] = await Promise.all([get(QUAKE_URL, (j) => parseQuakes(j, now)), get(NWS_URL, parseAlerts), get(EONET_URL, (j) => parseEonet(j, now))]);
    this.events = [...q, ...a, ...n].filter((e) => !this.s.done.includes(e.id)); this.busy = false;
    return true;
  }
  /** Mark an event handled so it never spawns twice. */
  done(id) { if (!this.s.done.includes(id)) { this.s.done.push(id); if (this.s.done.length > 200) this.s.done.shift(); } this.events = this.events.filter((e) => e.id !== id); }
}
