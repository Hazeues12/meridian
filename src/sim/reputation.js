// Reputation with district memory and rumours. State lives in state.rep (plain JSON, so save/load is just JSON).
// districts: 1 km grid cells keyed "ix,iz" in the local NYC frame (or "lat,lon" degrees for places elsewhere).
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const MEMORY_CAP = 200, RUMOR_CAP = 24;
const DELTA = { rescue: [+1.0, -0.3], collateral: [-0.8, +0.6], kill: [-3.0, +3.0], flee: [-1.2, +0.2], miss: [-0.4, 0] }; // [trust, fear] per unit weight

export function districtOf(x, z) { return `${Math.floor(x / 1000)},${Math.floor(z / 1000)}`; }
/** A district anywhere on Earth: a 0.01-degree cell (about 1 km). Keys stay integer pairs, so neighbours() still works. */
export function districtLL(lat, lon) { return `${Math.floor(lat * 100)},${Math.floor(lon * 100)}`; }
const neighbours = (id) => { const [a, b] = id.split(',').map(Number); return [`${a + 1},${b}`, `${a - 1},${b}`, `${a},${b + 1}`, `${a},${b - 1}`]; };

export class Reputation {
  /** rep: the state.rep object (mutated in place). */
  constructor(rep) { this.rep = rep; this._clean(); }
  _clean() {
    const r = this.rep;
    if (!Number.isFinite(r.trust)) r.trust = 0; if (!Number.isFinite(r.fear)) r.fear = 0;
    if (!r.districts || typeof r.districts !== 'object') r.districts = {};
    if (!Array.isArray(r.rumors)) r.rumors = []; if (!Array.isArray(r.memory)) r.memory = [];
    if (r.memory.length > MEMORY_CAP) r.memory.splice(0, r.memory.length - MEMORY_CAP);
  }
  _d(id) { return this.rep.districts[id] || (this.rep.districts[id] = { trust: 0, fear: 0, n: 0 }); }

  /** e: { kind: 'rescue'|'collateral'|'kill'|'flee'|'miss', district, weight, t? } */
  record(e) {
    const k = DELTA[e.kind]; if (!k) return;
    const w = clamp(Number.isFinite(e.weight) ? e.weight : 1, 0, 50), id = e.district || 'world';
    const d = this._d(id);
    d.trust = clamp(d.trust + k[0] * w, -100, 100); d.fear = clamp(d.fear + k[1] * w, -100, 100); d.n++;
    this.rep.trust = clamp(this.rep.trust + k[0] * w * 0.35, -100, 100); this.rep.fear = clamp(this.rep.fear + k[1] * w * 0.35, -100, 100);
    this.rep.memory.push({ kind: e.kind, district: id, weight: w, t: e.t ?? 0 });
    if (this.rep.memory.length > MEMORY_CAP) this.rep.memory.shift();
    if (w >= 2) this._rumor(e, id, w);
  }
  _rumor(e, id, w) {
    const text = { rescue: 'people say you pulled folks out of the fire', collateral: 'folks are talking about the damage you left behind', kill: 'there is fear on the street after what happened', flee: 'word is you left when people needed you', miss: 'people noticed you were too late' }[e.kind];
    this.rep.rumors.push({ text, district: id, kind: e.kind, strength: clamp(w / 10, 0.2, 1) });
    if (this.rep.rumors.length > RUMOR_CAP) this.rep.rumors.sort((a, b) => b.strength - a.strength), this.rep.rumors.length = RUMOR_CAP;
  }
  /** Trust −100..100 for a district; falls back to the global value for places the hero has no history in. */
  trust(district) { if (district && this.rep.districts[district]) return this.rep.districts[district].trust; return this.rep.trust; }
  fear(district) { if (district && this.rep.districts[district]) return this.rep.districts[district].fear; return this.rep.fear; }

  /** Rumours leak into neighbouring districts (weaker) and fade. dt in game seconds. */
  tick(dt) {
    const rs = this.rep.rumors, add = [];
    for (const r of rs) {
      const spread = r.strength > 0.35 && Math.random() < dt * 0.02;
      if (spread) { const n = neighbours(r.district); add.push({ ...r, district: n[Math.floor(Math.random() * n.length)], strength: r.strength * 0.55 }); }
      r.strength -= dt * 0.0006;
    }
    this.rep.rumors = rs.concat(add).filter((r) => r.strength > 0.05).slice(0, RUMOR_CAP);
    // opinion drifts back toward neutral very slowly (people forget, a little)
    const k = 1 - Math.exp(-dt / 20000);
    this.rep.trust *= 1 - k; this.rep.fear *= 1 - k;
    for (const d of Object.values(this.rep.districts)) { d.trust *= 1 - k * 0.5; d.fear *= 1 - k; }
  }
  topRumor(district) {
    let best = null; for (const r of this.rep.rumors) if ((!district || r.district === district) && (!best || r.strength > best.strength)) best = r;
    return best ? best.text : null;
  }
}
