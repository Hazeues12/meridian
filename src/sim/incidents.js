// Incidents: emergencies that appear near the hero, need a specific power to contain, and resolve into reputation + news.
// The Director owns rules and bookkeeping; everything that touches the 3D world goes through an `adapter` (see Game._incidentAdapter), so the rules are unit-testable.
// Phases: recon (find it) -> intercept (do the thing) -> aftermath (tally). Every incident has a timer and always ends.
import { makeHeadline } from './news.js';
import { districtLL } from './reputation.js';
import { LEVEL, tierOfType } from './threats.js';
import { VILLAINS } from '../data/villains.js';
import { FINALE } from '../data/plot.js';

export const INCIDENT_TYPES = {
  bridge: { label:'River Rescue', timer:[210,210], civ:[4,4], weak:'brace', site:'chicagoBridge', status:'live', tier:3, goal:'Follow the river to DuSable Bridge. Slow down and descend to the deck.' },
  fire:     { label: 'Tower fire',          timer: [130, 180], civ: [4, 12], weak: 'freeze', site: 'building', status: 'live',    goal: 'Put the fire out with freeze breath (right mouse), then hold E near the tower to evacuate people.' },
  crash:    { label: 'Highway pileup',      timer: [120, 180], civ: [3, 8],  weak: 'freeze', site: 'road',     status: 'live',    goal: 'Freeze the burning wrecks (right mouse), then hold E beside them to pull people out.' },
  collapse: { label: 'Structural collapse', timer: [110, 160], civ: [5, 14], weak: 'brace',  site: 'building', status: 'live',    goal: 'Hold E next to the building to brace it, and keep holding E to carry people out.' },
  hostage:  { label: 'Hostage standoff',    timer: [140, 200], civ: [2, 6],  weak: 'heat',   site: 'building', status: 'live',    goal: 'Shoot down the drones circling the roof (left mouse), then hold E to free the hostages.' },
  flood:    { label: 'Burst water main',    timer: [130, 190], civ: [3, 9],  weak: 'freeze', site: 'road',     status: 'live',    goal: 'Freeze the geyser and the spreading water (right mouse) until it ices over, then hold E to rescue people.' },
  storm:    { label: 'Storm surge',         timer: [150, 220], civ: [6, 16], weak: 'freeze', site: 'land',     status: 'live',    goal: 'On the coast the real sea comes in over the streets. Freeze the water (right mouse) to force it back, then hold E to evacuate people from the flooded blocks.' },
  armored:  { label: 'Armored-truck chase', timer: [100, 160], civ: [0, 0],  weak: 'heat',   site: 'road',     status: 'live',    goal: 'Chase the armored truck and burn it out (left mouse) before it gets away.' },
  tanks:    { label: 'Runaway armor column', timer: [170, 240], civ: [2, 6], weak: 'heat', site: 'road', status: 'live', goal: 'Stop the armored vehicles: heat vision (left mouse) on their sides, rear or top gets through their armor; flying into them hits hard. Take over one whose crew bails out (E).' },
  // the crime ladder's small end: catch people without hurting them
  snatch:   { label: 'Bag snatcher',        timer: [70, 100],  civ: [1, 1],  weak: 'catch',  site: 'road',     status: 'live', threat: true, goal: 'A thief grabbed a bag and is running. Catch them by reaching them, but arrive slowly (under 18 m/s) or you will hurt them.' },
  joyride:  { label: 'Stolen car',          timer: [80, 120],  civ: [0, 0],  weak: 'stop',   site: 'road',     status: 'live', threat: true, goal: 'Stop the stolen car without wrecking it: fly alongside, match its speed and hold E to grab it. Heat vision stops it too, but hurts the driver.' },
  mugging:  { label: 'Mugging',             timer: [60, 90],   civ: [1, 1],  weak: 'catch',  site: 'road',     status: 'live', threat: true, goal: 'Someone is being mugged. Get there before the mugger hurts them; the mugger runs when you arrive. Catch them gently.' },
  carjack:  { label: 'Carjacking',          timer: [90, 130],  civ: [1, 1],  weak: 'stop',   site: 'road',     status: 'live', threat: true, goal: 'A car was taken at gunpoint. Catch it, match its speed and hold E alongside to stop it; the owner is waiting.' },
  brawl:    { label: 'Street fight',        timer: [90, 130],  civ: [4, 7],  weak: 'calm',   site: 'road',     status: 'live', threat: true, goal: 'A fight is breaking out. Land nearby slowly: just being there stops it. Then hold E to send people home. Arriving fast knocks them flying.' },
  falling:  { label: 'Worker falling',      timer: [60, 80],   civ: [1, 1],  weak: 'fall',   site: 'building', status: 'live', threat: true, goal: 'A window cleaner\'s rig is failing high on the tower. Get under them; when they fall, catch them while matching their speed (under 12 m/s), then land and set them down.' },
  villain:  { label: 'Rogue machine',       timer: [150, 210], civ: [3, 9],  weak: 'heat',   site: 'land',     status: 'live',    goal: 'Bring the rogue machine down (left mouse, or throw cars at it with Q), then hold E to evacuate.' },
};
for (const V of [...VILLAINS, FINALE]) INCIDENT_TYPES[`v_${V.id}`] = { label: `${V.name} attacks`, timer: [480, 600], civ: [6, 14], weak: V.weak === 'freeze' ? 'freeze' : 'heat', site: 'land', status: 'live', threat: true, villain: V.id, tier: 5, goal: V.tactic };
for (const [id, T] of Object.entries(INCIDENT_TYPES)) T.tier ??= tierOfType(id);
const TYPE_IDS = Object.keys(INCIDENT_TYPES).filter((id) => INCIDENT_TYPES[id].tier <= 4 && !['bridge', 'snatch', 'joyride', 'mugging', 'carjack', 'brawl', 'falling'].includes(id)); // the old random mix (no ladder)
const RESCUE_RANGE = 45, RESCUE_SECONDS = 1.4, FREEZE_RATE = 24, BRACE_RATE = 14, RESCUE_HAZARD = 45;

// Keep the on-screen instructions and the simulation on the same range rules.
export function rescueState(incident, site, hero, progress = 0) {
  const point = site.access ?? { x: site.x, z: site.z, y: site.gy ?? site.y ?? 0 };
  const distance = Math.hypot(hero.x - point.x, hero.z - point.z);
  const height = hero.y - point.y;
  const M = hero.kit?.rescue || {}; // each hero type saves people its own way (hero/archetypes.js): reach, height, speed
  const atAltitude = incident.type==='bridge' ? height>=.5&&height<=3.25 : Math.abs(height)<=(M.alt||16);
  const remaining = Math.max(0, incident.civilians - incident.saved - incident.lost);
  const steady = incident.type!=='bridge' || Math.hypot(hero.vx||0,hero.vy||0,hero.vz||0)<=8;
  const canBrace = steady && INCIDENT_TYPES[incident.type]?.weak === 'brace' && incident.hazard > 0 && distance < (incident.type==='bridge'?13:40) && atAltitude;
  const canRescue = steady && remaining > 0 && incident.hazard <= (incident.type==='bridge'?0:RESCUE_HAZARD) && distance < (incident.type==='bridge'?13:(M.range||RESCUE_RANGE)) && atAltitude;
  return { point, distance, height, atAltitude, steady, remaining, canBrace, canRescue, secs: M.secs || RESCUE_SECONDS, batch: M.batch || 1, verb: M.verb, progress: canRescue ? Math.min(1, progress / (M.secs || RESCUE_SECONDS)) : 0 };
}

export class Director {
  /** deps: { state, bus, rng, adapter, toLocal(lat,lon)->{x,z}, toLL(x,z)->{lat,lon} } */
  constructor({ state, bus, rng, adapter, toLocal, toLL }) {
    Object.assign(this, { state, bus, rng, adapter, toLocal, toLL });
    this.rt = new Map();           // id -> runtime (non-serialisable references)
    this.nextSpawn = 8;            // the first emergency comes quickly
    this.rescueAcc = 0; this.time = 0;
    this._restore();
    bus.on('power:freeze', (e) => this._onFreeze(e));
    bus.on('fire:extinguished', ({ id }) => { for (const i of this.active()) if (i.type === 'fire' && this.rt.get(i.id)?.buildingId === id) this._hazard(i, 100); });
  }
  _restore() { // the 3D side of old incidents is not saved: retire them honestly
    const s = this.state.incidents;
    for (const i of s.active.splice(0)) { i.status = 'expired'; i.phase = 'aftermath'; s.history.push(this._summary(i)); }
    while (s.history.length > 60) s.history.shift();
  }
  active() { return this.state.incidents.active; }
  _summary(i) { return { id: i.id, type: i.type, status: i.status, saved: i.saved, lost: i.lost, t: i.t }; }

  /** Spawn a specific incident at (lat, lon), snapped to the nearest suitable spot. Returns the incident, or null when there is no land near enough. */
  spawn(typeId, lat, lon, { dispatched = false, training = false, power = 0 } = {}) {
    const T = INCIDENT_TYPES[typeId]; if (!T) return null;
    const p = this.toLocal(lat, lon);
    let site = this.adapter.findSite(T.site, p.x, p.z, this.rng);
    if (!site || (dispatched && this.active().some((i) => {
      const other = this.siteOf(i.id);
      return other && i.status === 'open' && Math.hypot(site.x - other.x, site.z - other.z) < 100;
    }))) return null;
    const rng = this.rng, id = this.state.incidents.seq++;
    const ll = this.toLL(site.x, site.z);
    const civ = T.civ[0] + Math.floor(rng() * (T.civ[1] - T.civ[0] + 1));
    const inc = { id, type: typeId, dispatched, lat: ll.lat, lon: ll.lon, phase: 'recon', t: 0, timer: T.timer[0] + rng() * (T.timer[1] - T.timer[0]), civilians: civ, saved: 0, lost: 0, hazard: 100, status: 'open', district: districtLL(ll.lat, ll.lon), place: site.place ?? this.adapter.nameOf(site.x, site.z), tier: T.tier };
    if (training) inc.training = true; if (power) inc.power = power;
    const rt = { site, buildingId: site.id ?? null, rescueAcc: 0, objects: [] };
    this.rt.set(id, rt); this.state.incidents.active.push(inc);
    this.adapter.begin(inc, rt, T);
    this.bus.emit('incident:start', { incident: inc });
    return inc;
  }

  /** An on-demand rescue, not another duplicate incident or a remote teleport. */
  dispatchRescue(hero) {
    const existing = this.active().find((i) => i.dispatched && i.status === 'open');
    if (existing) return existing;
    if (this.active().filter((i) => i.status === 'open').length >= 3) return null;
    for (const distance of [350, 650, 1050]) {
      const a = (Number.isFinite(hero.yaw) ? hero.yaw : 0);
      for (const offset of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
        const ll = this.toLL(hero.x + Math.sin(a + offset) * distance, hero.z - Math.cos(a + offset) * distance);
        // A brace-and-evacuate call takes one control; use a roadway if no suitable building is loaded.
        for (const type of ['collapse', 'crash']) {
          const incident = this.spawn(type, ll.lat, ll.lon, { dispatched: true });
          if (incident) return incident;
        }
      }
    }
    return null;
  }

  rescueAt(incident, hero) {
    const rt = this.rt.get(incident.id);
    return rt ? rescueState(incident, rt.site, hero, rt.rescueAcc) : null;
  }

  _hazard(i, drop) { i.hazard = Math.max(0, i.hazard - drop); }

  _onFreeze({ pos, dir, range, cos, dt }) {
    for (const i of this.active()) {
      if (i.status !== 'open' || INCIDENT_TYPES[i.type].weak !== 'freeze') continue;
      const rt = this.rt.get(i.id), s = rt.site, ox = s.x - pos[0], oy = (s.y ?? 0) + 8 - pos[1], oz = s.z - pos[2], d = Math.hypot(ox, oy, oz);
      if (d > range || d < 1e-6 || (ox * dir[0] + oy * dir[1] + oz * dir[2]) / d < cos - 0.25) continue; // site is big, so the cone is forgiving
      this._hazard(i, FREEZE_RATE * (Number.isFinite(dt) ? dt : 1 / 60)); // emitted every frame while breathing
      if (i.type === 'fire' && rt.buildingId != null && this.adapter.isBurning(rt.buildingId) === false) this._hazard(i, 100);
    }
  }

  update(dtRaw, hero, input = {}, {quiet=false}={}) {
    const dt = Math.min(Math.max(Number.isFinite(dtRaw) ? dtRaw : 0, 0), 0.25); this.time += dt;
    const s = this.state, act = s.incidents.active;
    // spawning: the threat ladder decides what size of trouble comes next (see sim/threats.js)
    if (!quiet && this.ladder) { for (const e of this.ladder.tick(dt, this.ladderCtx?.() ?? {})) { if (e.tier <= 4) this.spawnTier(e.tier, hero, { wave: e.wave }); else this.onBigTier?.(e); } }
    else if (!quiet && (this.nextSpawn -= dt) <= 0) {
      const tension = s.world.tension ?? 20;
      this.nextSpawn = 90 - (tension / 100) * 55 + this.rng() * 30;
      if (act.length < 2 + (tension > 60 ? 1 : 0)) this._spawnNear(hero);
    }
    for (const i of [...act]) this._tick(i, dt, hero, input);
  }

  /** Open emergencies by tier (the ladder caps how many of each run at once). */
  openByTier() { const o = {}; for (const i of this.active()) if (i.status === 'open') { const t = INCIDENT_TYPES[i.type]?.tier ?? 3; o[t] = (o[t] || 0) + 1; } return o; }

  /** Start trouble of a given tier near the hero. A wave is several at once, spread across the area (triage). */
  spawnTier(tier, hero, { wave = false, training = false } = {}) {
    const ids = LEVEL[tier]?.types; if (!ids) return [];
    const rng = this.rng, out = [], n = wave ? 3 : 1, near = tier <= 2 ? [250, 900] : wave ? [900, 4500] : [700, 2000];
    for (let k = 0; k < n; k++) for (let tries = 0; tries < 8; tries++) {
      const a = rng() * Math.PI * 2, d = near[0] + rng() * (near[1] - near[0]);
      const x = hero.x + Math.cos(a) * d, z = hero.z + Math.sin(a) * d, ll = this.toLL(x, z);
      const pool = wave ? [...ids, ...LEVEL[3].types.filter((t) => t !== 'falling')] : ids;
      const typeId = this.adapter.pickType(x, z, pool, rng); if (!typeId) continue;
      const inc = this.spawn(typeId, ll.lat, ll.lon, { training }); if (inc) { if (wave) inc.wave = true; out.push(inc); break; }
    }
    if (wave && out.length > 1) this.bus.emit('incident:wave', { incidents: out });
    return out;
  }

  _spawnNear(hero) {
    const rng = this.rng;
    for (let tries = 0; tries < 6; tries++) {
      const a = rng() * Math.PI * 2, d = 700 + rng() * 1300;
      const x = hero.x + Math.cos(a) * d, z = hero.z + Math.sin(a) * d, ll = this.toLL(x, z);
      const typeId = this.adapter.pickType(x, z, TYPE_IDS, rng) || 'storm';
      if (this.spawn(typeId, ll.lat, ll.lon)) return true;
    }
    return false;
  }

  _tick(i, dt, hero, input) {
    const T = INCIDENT_TYPES[i.type], rt = this.rt.get(i.id), site = rt.site;
    i.t += dt;
    if (i.status !== 'open') { // aftermath lingers briefly, then leaves the active list
      i.after = (i.after || 0) + dt; if (i.after > 20) this._retire(i); return;
    }
    i.timer -= dt;
    const dist = Math.hypot(hero.x - site.x, hero.z - site.z);
    i.phase = dist > 400 && i.hazard > 0 ? 'recon' : 'intercept';
    this.adapter.tick(i, rt, dt, hero, input);        // type-specific behaviour (threat movement, burning, escapes)
    if (input.interactHeld && rescueState(i, site, hero).canBrace) this._hazard(i, BRACE_RATE * dt);
    if (T.weak === 'heat' || T.threat) i.hazard = Math.min(i.hazard, this.adapter.threatHazard(i, rt));
    // rescue: hold interact within range once the hazard is mostly contained
    const RS = rescueState(i, site, hero);
    if (input.interactHeld && RS.canRescue && (i.type!=='bridge' || i.hazard===0)) {
      rt.rescueAcc += dt;
      if (rt.rescueAcc >= RS.secs) { rt.rescueAcc = 0; const n = Math.min(RS.batch, RS.remaining); for (let k = 0; k < n; k++) { i.saved++; this.adapter.rescued(i, rt); this.bus.emit('incident:rescued', { incident: i, how: RS.verb }); } }
    } else rt.rescueAcc = 0;
    if (i.saved + i.lost >= i.civilians && i.hazard <= 0) return this._resolve(i, 'done', dist);
    if (this.adapter.failed(i, rt)) return this._resolve(i, 'failed', dist);
    if (i.timer <= 0) return this._resolve(i, 'timeout', dist);
  }

  _resolve(i, why, dist) {
    const T = INCIDENT_TYPES[i.type], rt = this.rt.get(i.id);
    const unresolved = i.civilians - i.saved - i.lost;
    if (why !== 'done') { // consequences of not containing it
      if (i.hazard > 0) this.adapter.consequence(i, rt, T);
      i.lost += Math.max(0, unresolved);
    }
    const ratio = i.civilians ? i.saved / i.civilians : (i.hazard <= 0 ? 1 : 0);
    const fled = why === 'timeout' && i.saved === 0 && dist > 1800;
    i.status = fled ? 'expired' : ratio >= 0.6 && (i.hazard <= 50 || ratio >= 0.9) ? 'success' : 'failed';
    const outcome = fled ? 'flee' : i.status === 'success' ? (i.saved === i.civilians ? 'success' : 'partial') : (i.saved > 0 ? 'partial' : 'failed');
    i.phase = 'aftermath'; i.after = 0;
    const weight = Math.max(1, i.saved);
    const stopped = i.civilians === 0 && i.status === 'success'; // a threat stopped with nobody to carry out still earns thanks
    // reputation is recorded by the Reputation owner via the bus (keeps this module free of rep internals)
    // small crimes count for little either way: nobody expects you at every bag snatching, so missing a far-off one costs nothing
    const tw = [1, 0.15, 0.35, 1, 1, 1.5, 2][INCIDENT_TYPES[i.type]?.tier ?? 3] ?? 1;
    if (i.training) { /* a fortress rehearsal: no reputation, no stats */ }
    else if (fled) { if (tw >= 1) this.bus.emit('incident:rep', { kind: 'flee', district: i.district, weight: 4 * tw }); }
    else {
      if (i.saved > 0 || stopped) this.bus.emit('incident:rep', { kind: 'rescue', district: i.district, weight: (stopped ? 2 : weight) * tw });
      if (i.lost > 0) this.bus.emit('incident:rep', { kind: 'miss', district: i.district, weight: i.lost * tw });
    }
    if (!i.training) { this.state.stats.saved += i.saved; if (!fled) this.state.stats.incidentsDone++; }
    const headline = i.type==='bridge'&&outcome==='success' ? 'River Rescue complete: all four people are safe. Crews are reopening DuSable Bridge.' : makeHeadline({ outcome, type: i.type, saved: i.saved, lost: i.lost, place: i.place }, this.rng);
    this.bus.emit('incident:end', { incident: i, outcome, headline });
    this.adapter.end(i, rt);
  }

  _retire(i) {
    const s = this.state.incidents, k = s.active.indexOf(i); if (k >= 0) s.active.splice(k, 1);
    s.history.push(this._summary(i)); while (s.history.length > 60) s.history.shift();
    this.rt.delete(i.id);
  }
  /** True when this building belongs to a live incident, so its fall is the incident's business (not generic collateral). */
  /** One person carried out by hand (from inside a building). */
  rescueOne(id) { const i = this.active().find((q) => q.id === id); if (!i || i.status !== 'open' || i.saved + i.lost >= i.civilians) return false; i.saved++; const rt = this.rt.get(i.id); this.adapter.rescued(i, rt); this.bus.emit('incident:rescued', { incident: i }); return true; }
  ownsBuilding(id) { for (const r of this.rt.values()) if (r.buildingId === id) return true; return false; }
  siteOf(id) { return this.rt.get(id)?.site ?? null; }
  guideTo(incident) {
    const site = this.siteOf(incident.id);
    if (!site?.access || (INCIDENT_TYPES[incident.type]?.weak !== 'brace' && incident.hazard > RESCUE_HAZARD)) return site;
    return { ...site.access, gy: site.access.y };
  }
  /** The local frame changed or the hero left the area: the 3D side of every incident is gone, so retire them without consequences. */
  reset() {
    for (const i of [...this.state.incidents.active]) { if (i.status === 'open') { i.status = 'expired'; i.phase = 'aftermath'; try { this.adapter.end(i, this.rt.get(i.id) || { objects: [] }); } catch { /* the world side is already gone */ } } this._retire(i); }
    this.nextSpawn = 20;
  }
  /** Player gave up: counts as fleeing. */
  abandon(id) { const i = this.active().find((x) => x.id === id); if (i && i.status === 'open') { i.timer = 0; this._resolve(i, 'timeout', 1e9); } }
}
