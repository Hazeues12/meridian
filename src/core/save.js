// One save schema. Every system reads and writes this object (Mason Library: "build the save file first").
export const SAVE_KEY = 'meridian.save.v1';
export const NYC_START = { lat: 40.758, lon: -73.9855 };

export function defaultState() {
  return {
    v: 1,
    t: 10.5 * 3600,
    seed: 20261219,
    hero: { lat: NYC_START.lat, lon: NYC_START.lon, alt: 260, yaw: 0, mode: 'fly', energy: 100, hp: 100, tier: 1 },
    rep: { trust: 0, fear: 0, districts: {}, rumors: [], memory: [] },
    incidents: { active: [], history: [], seq: 1 },
    world: { tension: 20, crises: [], flags: {}, destroyed: [] },
    life: { age: 28, cash: 1200, job: 'courier', home: null, identityHeat: 0 },
    fortress: { built: false, resources: 0, parts: [], companion: { bond: 0, mood: 'curious' } },
    stats: { saved: 0, destroyed: 0, kills: 0, distance: 0, incidentsDone: 0 },
    flags: { tutorial: 0, mute: false, radio: 0 },
    secrets: {}, // discoveries: id → when found (sim/secrets.js)
    landmarks: {}, // destroyed landmark parts and when (world/landmarks.js)
    jumpPlaces: [], // places the hero has stopped in, for the Blink's long jumps (world/jumpscar.js)
    character: { archetype: 'paragon', name: 'Paragon', colors: { suit: 0x1a2f6e, accent: 0xf0c24b, cape: 0xf2ecda, trim: 0xc9962c }, cape: true, created: false }, // hero/archetypes.js
  };
}

const fin = (n) => typeof n === 'number' && Number.isFinite(n);
const inRange = (n, a, b) => fin(n) && n >= a && n <= b;

/** Returns a list of problems; empty means the state is safe to run. */
export function validate(s) {
  const e = [];
  if (!s || typeof s !== 'object') return ['state is not an object'];
  if (s.v !== 1) e.push('unsupported version ' + s.v);
  if (!fin(s.t)) e.push('t not finite');
  const h = s.hero;
  if (!h || typeof h !== 'object') e.push('hero missing');
  else {
    if (!inRange(h.lat, -90, 90)) e.push('hero.lat out of range');
    if (!inRange(h.lon, -180, 180)) e.push('hero.lon out of range');
    if (!fin(h.alt)) e.push('hero.alt not finite');
    if (!fin(h.yaw)) e.push('hero.yaw not finite');
    if (!inRange(h.energy, 0, 100)) e.push('hero.energy out of range');
    if (!inRange(h.hp, 0, 100)) e.push('hero.hp out of range');
    if (!['ground', 'hover', 'fly'].includes(h.mode)) e.push('hero.mode invalid');
  }
  if (!s.rep || !Array.isArray(s.rep.rumors) || !Array.isArray(s.rep.memory) || typeof s.rep.districts !== 'object' || !fin(s.rep.trust)) e.push('rep malformed');
  if (!s.incidents || !Array.isArray(s.incidents.active) || !Array.isArray(s.incidents.history) || !fin(s.incidents.seq)) e.push('incidents malformed');
  if (!s.world || !Array.isArray(s.world.crises) || !fin(s.world.tension)) e.push('world malformed');
  else if (s.world.destroyed !== undefined && !Array.isArray(s.world.destroyed)) e.push('world.destroyed malformed');
  if (!s.life || !fin(s.life.cash) || !fin(s.life.age)) e.push('life malformed');
  if (!s.fortress || !s.fortress.companion) e.push('fortress malformed');
  if (!s.stats || !fin(s.stats.saved)) e.push('stats malformed');
  if (!s.flags || typeof s.flags !== 'object') e.push('flags malformed');
  return e;
}

// Copy values from raw into a template, keeping the template's types. Unknown/mistyped keys are ignored.
function mergeInto(tpl, raw) {
  if (Array.isArray(tpl)) return Array.isArray(raw) ? raw : tpl;
  if (tpl && typeof tpl === 'object') {
    const out = {};
    for (const k of Object.keys(tpl)) out[k] = raw && typeof raw === 'object' && k in raw ? mergeInto(tpl[k], raw[k]) : tpl[k];
    if (raw && typeof raw === 'object' && Object.keys(tpl).length === 0) return { ...raw }; // open maps (districts, flags)
    return out;
  }
  if (typeof tpl === 'number') return fin(raw) ? raw : tpl;
  if (tpl === null) return raw ?? null;
  return typeof raw === typeof tpl ? raw : tpl;
}

export function migrate(raw) {
  const fresh = defaultState();
  if (raw === null || raw === undefined) return { state: fresh, notice: null };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { state: fresh, notice: 'Save data was unreadable — started a new game.' };
  if (raw.v === 1 && validate(raw).length === 0) return { state: raw, notice: null };
  const merged = mergeInto(fresh, raw);
  merged.v = 1;
  const wasOld = raw.v !== 1;
  if (validate(merged).length === 0) {
    return { state: merged, notice: wasOld ? 'Old save upgraded to the current format.' : 'Some save fields were invalid and were repaired.' };
  }
  return { state: fresh, notice: 'Save data was damaged — started a new game.' };
}

export function saveToStorage(state, storage) {
  try { storage.setItem(SAVE_KEY, JSON.stringify(state)); return true; } catch { return false; }
}

export function loadFromStorage(storage) {
  let text = null;
  try { text = storage.getItem(SAVE_KEY); } catch { /* storage blocked */ }
  if (text === null || text === undefined) return { state: defaultState(), notice: null };
  try { return migrate(JSON.parse(text)); } catch { return { state: defaultState(), notice: 'Save data was unreadable — started a new game.' }; }
}
