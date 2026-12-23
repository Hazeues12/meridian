// Two cities under the sea. Atlantis stands on a real seamount west of Gibraltar and is found by exploring; the ocean hero can found a second city on any
// seabed and build it up part by part. Rules only: world/sea-cities.js draws them.
/** Ampère Seamount, Atlantic Ocean, some 400 km west of Morocco: its top is a real shallow plateau about 60 m down, long tied to the legend. The map's depth grid is too coarse to show it. */
export const ATLANTIS = { name: 'Atlantis', lat: 35.05, lon: -12.9, depth: 74, flat: 620, foot: 5200 };
/** Bed height over the seamount, or null away from it. base: the bed the depth grid gives. */
export function seamount(lat, lon, base) { const d = Math.hypot((lat - ATLANTIS.lat) * 111320, (lon - ATLANTIS.lon) * 111320 * Math.cos(ATLANTIS.lat * Math.PI / 180)); if (d > ATLANTIS.foot) return null; const u = Math.max(0, (d - ATLANTIS.flat) / (ATLANTIS.foot - ATLANTIS.flat)), k = u * u * (3 - 2 * u); return Math.max(base, -ATLANTIS.depth + (base + ATLANTIS.depth) * k); }
const L = (name, gives, cost, val) => ({ name, gives, cost, val });
export const SEA_PARTS = {
  hall: L('Tide Hall', 'Where the city is run. Your powers recover faster in the water', [0, 80, 160], [1, 2, 3]),
  homes: L('Shell homes', 'Room for more people', [30, 60, 110], [120, 320, 760]),
  farm: L('Kelp farms', 'Food for more people', [35, 70, 120], [150, 380, 850]),
  market: L('Pearl market', 'The city earns more for you', [50, 100, 170], [1.5, 2, 3]),
  garden: L('Coral gardens', 'Happier people, more fish', [30, 60, 100], [0.12, 0.2, 0.3]),
  lights: L('Lantern towers', 'Light to live by', [25, 50, 90], [0.1, 0.17, 0.25]),
  guard: L('Reef guard', 'Keeps danger out, so more people come', [45, 90, 150], [0.1, 0.17, 0.25]),
  harbour: L('Whale harbour', 'Travellers arrive sooner', [60, 110, 180], [1.6, 2.3, 3.2]),
};
const lv = (c, id) => Math.max(0, Math.min(3, c.parts?.[id] | 0));
const val = (c, id, none) => (lv(c, id) ? SEA_PARTS[id].val[lv(c, id) - 1] : none);
export class SeaCity {
  /** s: state.sea; F: sim/fortress.js, whose resources pay for things. */
  constructor(s, F) { this.s = s; this.F = F; s.lamps = Array.isArray(s.lamps) ? s.lamps.slice(0, 4) : []; if (s.city && !(Number.isFinite(s.city.lat) && Number.isFinite(s.city.lon))) s.city = null; this.bank = 0; }
  get city() { return this.s.city; }
  /** Can a city stand here? Returns '' or the reason not. */
  why(col, swimmer) { if (!swimmer) return 'Only an ocean hero can raise a city from the seabed.'; if (this.city) return 'Your people already have a city.'; if (!col || col.type !== 'sea') return 'Dive to the seabed of the sea first.'; const d = col.surface - col.bed; if (d < 22) return 'Too shallow: ships would hit the roofs. Find at least 22 m of water.'; if (d > 900) return 'Too deep for people to live. Find less than 900 m of water.'; return ''; }
  found(lat, lon, name = '') { if (this.city) return false; this.s.city = { name: String(name || 'Tidehome').slice(0, 24), lat, lon, parts: { hall: 1 }, pop: 24, at: Date.now() }; return true; }
  rename(n) { n = String(n || '').trim().slice(0, 24); if (n && this.city) this.city.name = n; }
  cost(id) { const p = SEA_PARTS[id], n = lv(this.city, id); return p && n < 3 ? p.cost[n] : null; }
  build(id) { const c = this.city, cost = c && this.cost(id); if (!c || cost == null) return { ok: false, reason: 'fully built' }; if (id !== 'hall' && lv(c, id) >= lv(c, 'hall') + 1) return { ok: false, reason: 'raise the Tide Hall first' }; if (this.F.f.resources < cost) return { ok: false, reason: `need ${cost - this.F.f.resources} more resources` }; this.F.f.resources -= cost; c.parts[id] = lv(c, id) + 1; return { ok: true }; }
  mood() { const c = this.city; return !c ? 0 : Math.min(1, 0.45 + val(c, 'garden', 0) + val(c, 'lights', 0) + val(c, 'guard', 0) * 0.6); }
  room() { const c = this.city; return !c ? 0 : Math.round(Math.min(val(c, 'homes', 40), val(c, 'farm', 60)) * (0.5 + 0.5 * this.mood()) * (1 + val(c, 'guard', 0))); }
  /** Resources a minute. */
  income() { const c = this.city; return !c ? 0 : (c.pop / 260) * val(c, 'market', 1) * this.mood(); }
  /** Time passes; away counts a quarter, for eight hours at most. Returns whole resources earned. */
  advance(dt) { const c = this.city; if (!c) return 0; c.pop += (this.room() - c.pop) * Math.min(1, (dt / 420) * val(c, 'harbour', 1)); this.bank += (this.income() * dt) / 60; const n = Math.floor(this.bank); this.bank -= n; this.F.f.resources += n; c.at = Date.now(); return n; }
  welcome(now = Date.now()) { const c = this.city; if (!c) return 0; const s = Math.min(8 * 3600, Math.max(0, (now - (c.at || now)) / 1000)); return s > 120 ? this.advance(s / 4) : 0; }
  /** Atlantis: its four ring lamps went dark. Returns { lit, done } after lighting one. */
  light(k) { if (k < 0 || k > 3 || this.s.lamps.includes(k)) return null; this.s.lamps.push(k); const done = this.s.lamps.length === 4; if (done && !this.s.thanked) { this.s.thanked = true; this.F.f.resources += 150; } return { lit: this.s.lamps.length, done }; }
  /** What living with the sea gives: faster recovery under water. */
  regen(under) { return !under ? 1 : (this.s.thanked ? 1.3 : 1) * (this.city ? 1 + 0.15 * lv(this.city, 'hall') : 1); }
}
const SAY = { dark: ['The four ring lamps went out the night the grey ships passed over. Nobody can wake them.', 'You came down from the light. We thought surface people only sank.', 'Swim close to a lamp and it may know you. It does not know us any more.', 'We keep to the inner ring now. The outer streets are too dark for the little ones.'], lit: ['You can see the far wall again. My mother cried.', 'They are teaching the children a song about you. It is not a good song, but it is long.', 'The mantas came back the morning after the last lamp woke.', 'Stay. There is always room at the table and nobody here gets rained on.'], own: ['I came from a flooded village. Here the water is on our side.', 'The kelp is up past my shoulders this week.', 'We voted to name a street after you. It is a short street.', 'Is it true that on land you have to carry the water around in bottles?', 'My shop opens when the lanterns do.'] };
/** What a citizen says. */
export const seaTalk = (which, lamps, k) => { const l = which === 'atlantis' ? (lamps >= 4 ? SAY.lit : SAY.dark) : SAY.own; return l[Math.abs(k | 0) % l.length]; };
