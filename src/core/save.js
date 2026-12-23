// One save schema. Every system reads and writes this object (Mason Library: "build the save file first").
export const SAVE_KEY = 'meridian.save.v1';
export const SAVE_BACKUP_KEY = 'meridian.save.previous.v1';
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
    econ: {}, // shops: what you bought, own or broke (sim/economy.js)
    plot: {}, // the main story (sim/plot.js)
    met: {}, // people you have talked to: [game day, times] (sim/citizens.js)
    sea: {}, // the cities under the sea (sim/sea-city.js)
    landmarks: {}, // destroyed landmark parts and when (world/landmarks.js)
    jumpPlaces: [], // places the hero has stopped in, for the Blink's long jumps (world/jumpscar.js)
    character: { archetype: 'paragon', name: 'Paragon', colors: { suit: 0x1a2f6e, accent: 0xf0c24b, cape: 0xf2ecda, trim: 0xc9962c }, cape: true, created: false, skin: 0xd8a47c, hair: 0x2b1d14, build: 'athletic', height: 1 }, // hero/archetypes.js
  };
}

const record = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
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
  if (!s.rep || !Array.isArray(s.rep.rumors) || !Array.isArray(s.rep.memory) || !record(s.rep.districts) || !fin(s.rep.trust)) e.push('rep malformed');
  if (!s.incidents || !Array.isArray(s.incidents.active) || !Array.isArray(s.incidents.history) || !fin(s.incidents.seq)) e.push('incidents malformed');
  if (!s.world || !Array.isArray(s.world.crises) || !fin(s.world.tension)) e.push('world malformed');
  else if (s.world.destroyed !== undefined && !Array.isArray(s.world.destroyed)) e.push('world.destroyed malformed');
  if (!s.life || !fin(s.life.cash) || !fin(s.life.age)) e.push('life malformed');
  if (!s.fortress || !s.fortress.companion) e.push('fortress malformed');
  if (!s.stats || !fin(s.stats.saved)) e.push('stats malformed');
  if (!record(s.flags)) e.push('flags malformed');
  if (!record(s.character) || !record(s.character.colors) || typeof s.character.archetype !== 'string' || typeof s.character.name !== 'string') e.push('character malformed');
  return e;
}

// Repair known template fields, retaining other systems' fields for forward compatibility.
function mergeInto(tpl, raw) {
  if (Array.isArray(tpl)) return Array.isArray(raw) ? raw : tpl;
  if (tpl && typeof tpl === 'object') {
    // Preserve fields owned by newer systems (skills, story, settings), while
    // repairing known fields. Do not merge prototypes or array indices into records.
    const out = record(raw) ? { ...raw } : {};
    for (const k of ['__proto__', 'constructor', 'prototype']) delete out[k];
    for (const k of Object.keys(tpl)) out[k] = record(raw) && Object.hasOwn(raw, k) ? mergeInto(tpl[k], raw[k]) : tpl[k];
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

function readRecord(storage, key) {
  try {
    const text = storage.getItem(key);
    if (text == null) return { text: null, raw: null, valid: false };
    try {
      const raw = JSON.parse(text);
      return { text, raw, valid: validate(raw).length === 0 };
    } catch { return { text, raw: null, valid: false }; }
  } catch { return { text: null, raw: null, valid: false, blocked: true }; }
}

// A rolling last-known-good snapshot. A corrupt primary must never overwrite it.
// A quota-limited browser can still save the primary if the optional backup is too large.
export function saveToStorage(state, storage) {
  try {
    const text = JSON.stringify(state);
    if (validate(JSON.parse(text)).length) return false;
    const previous = readRecord(storage, SAVE_KEY);
    if (previous.valid && previous.text !== text) {
      try { storage.setItem(SAVE_BACKUP_KEY, previous.text); } catch { /* primary remains writable if backup exceeds quota */ }
    }
    storage.setItem(SAVE_KEY, text);
    return storage.getItem(SAVE_KEY) === text;
  } catch { return false; }
}

export function loadFromStorage(storage) {
  const current = readRecord(storage, SAVE_KEY);
  if (current.valid) return { state: current.raw, notice: null };
  const backup = readRecord(storage, SAVE_BACKUP_KEY);
  if (backup.valid) return { state: backup.raw, notice: 'Recovered your previous save snapshot. Your latest progress may have been lost.' };
  if (current.blocked) return { state: defaultState(), notice: 'Browser storage is unavailable. Export a save file to keep your progress.' };
  if (current.text == null) return { state: defaultState(), notice: null };
  return current.raw !== null ? migrate(current.raw) : { state: defaultState(), notice: 'Save data was unreadable — started a new game.' };
}

export function clearSaveStorage(storage) {
  try {
    storage.removeItem(SAVE_BACKUP_KEY);
    storage.removeItem(SAVE_KEY);
    return storage.getItem(SAVE_KEY) == null && storage.getItem(SAVE_BACKUP_KEY) == null;
  } catch { return false; }
}

export function hasPreviousSave(storage) { return readRecord(storage, SAVE_BACKUP_KEY).valid; }

export function previousSave(storage) {
  const backup = readRecord(storage, SAVE_BACKUP_KEY);
  return backup.valid ? backup.raw : null;
}

/** A save as a short text code you can paste on another device (gzip + base64 where the browser can compress). */
export async function exportCode(state) {
  const json = JSON.stringify(state), bytes = new TextEncoder().encode(json);
  let out = bytes, tag = 'M1';
  if (typeof CompressionStream === 'function') { out = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); tag = 'M1Z'; }
  let s = ''; for (let i = 0; i < out.length; i += 0x8000) s += String.fromCharCode(...out.subarray(i, i + 0x8000));
  return `${tag}:${btoa(s)}`;
}
/** Reads a save code back into a validated state, or throws with a plain reason. */
export async function importCode(code) {
  const m = /^(M1Z?):([A-Za-z0-9+/=\s]+)$/.exec(String(code).trim()); if (!m) throw new Error('That is not a Meridian save code.');
  const bin = atob(m[2].replace(/\s+/g, '')), bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const raw = m[1] === 'M1Z' ? new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : bytes;
  const r = migrate(JSON.parse(new TextDecoder().decode(raw))); if (/damaged|unreadable/.test(r.notice || '')) throw new Error('The save code is damaged.'); return r.state;
}
