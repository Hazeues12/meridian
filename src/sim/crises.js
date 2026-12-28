// World crises: fictional tension events between real countries, resolved with option cards. Neutral by design: no real leaders, no claim about real events.
const TEMPLATES = [
  { id: 'border', title: 'Border standoff', text: '{a} has massed forces near its border with {b}.', options: [
    { id: 'present', label: 'Fly the border openly and be seen', d: { tension: -9, trust: 2, fear: 1 } },
    { id: 'stay', label: 'Stay out of it', d: { tension: 8, trust: -1, fear: 0 } },
    { id: 'disable', label: 'Quietly disable the staging vehicles', d: { tension: 3, trust: 0, fear: 6 } } ] },
  { id: 'blockade', title: 'Shipping blockade', text: '{a} and {b} are blocking each other\'s ships in a strait.', options: [
    { id: 'escort', label: 'Escort a cargo ship through', d: { tension: -7, trust: 3, fear: 0 } },
    { id: 'wait', label: 'Let diplomats handle it', d: { tension: 5, trust: 0, fear: 0 } } ] },
  { id: 'quake', title: 'Earthquake relief', text: 'A strong earthquake hit {a}; {b} offers aid but borders are closed.', options: [
    { id: 'dig', label: 'Dig survivors out yourself', d: { tension: -10, trust: 4, fear: -1 } },
    { id: 'airlift', label: 'Carry relief supplies across the border', d: { tension: -6, trust: 3, fear: 0 } },
    { id: 'skip', label: 'Skip it', d: { tension: 6, trust: -3, fear: 0 } } ] },
  { id: 'spy', title: 'Spy scandal', text: '{a} accuses {b} of running a spy ring; both recall their ambassadors.', options: [
    { id: 'leak', label: 'Expose what you find', d: { tension: 7, trust: 1, fear: 2 } },
    { id: 'quiet', label: 'Stay silent', d: { tension: 0, trust: 0, fear: 0 } } ] },
  { id: 'dam', title: 'Dam dispute', text: '{a} plans to fill a dam that {b} says will dry out its fields.', options: [
    { id: 'inspect', label: 'Inspect the dam and report openly', d: { tension: -6, trust: 2, fear: 0 } },
    { id: 'breach', label: 'Tear the dam down', d: { tension: 12, trust: -4, fear: 9 } } ] },
];
export const CRISIS_TEMPLATES = TEMPLATES;
/** Options you carry out in person: picking one sends you there (a field mission) instead of resolving it from the menu. */
export const FIELD = new Set(['present', 'disable', 'escort', 'dig', 'airlift', 'inspect', 'breach']);
export const MISSION_KM = 40, MISSION_SECONDS = 10, FIELD_BONUS = 1.5;
const km = (a, b, c, d) => { const r = Math.PI / 180, x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(x))); };
const MAX_ACTIVE = 3, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class CrisisBoard {
  /** world: state.world ({tension, crises, flags}); rep: Reputation (for trust/fear deltas); countries: [{name,lat,lon}] */
  constructor(world, rng, countries, rep = null) {
    this.world = world; this.rng = rng; this.countries = countries.filter((c) => c && c.name); this.rep = rep; this.nextT = 90;
    if (!Array.isArray(world.crises)) world.crises = [];
    // A persisted array can have corrupt entries while its enclosing save still validates.
    // Retain record-shaped crises, but never let null or primitive values abort game startup.
    world.crises = world.crises.filter((c) => c && typeof c === 'object' && !Array.isArray(c));
    if (!world.flags || typeof world.flags !== 'object' || Array.isArray(world.flags)) world.flags = {};
    if (!Number.isFinite(world.tension)) world.tension = 20;
    this.seq = world.crises.reduce((m, c) => Math.max(m, c.id | 0), 0) + 1;
  }
  active() { return this.world.crises.filter((c) => !c.resolved); }
  text(c) { const t = TEMPLATES.find((x) => x.id === c.template); return t ? t.text.replace('{a}', c.a).replace('{b}', c.b) : ''; }
  options(c) { return (TEMPLATES.find((x) => x.id === c.template) || { options: [] }).options; }
  spawn() {
    if (this.active().length >= MAX_ACTIVE || this.countries.length < 2) return null;
    const rng = this.rng, t = TEMPLATES[Math.floor(rng() * TEMPLATES.length)];
    const a = this.countries[Math.floor(rng() * this.countries.length)]; let b = a, g = 0;
    while (b === a && g++ < 20) b = this.countries[Math.floor(rng() * this.countries.length)];
    if (b === a) return null;
    const c = { id: this.seq++, template: t.id, a: a.name, b: b.name, lat: a.lat, lon: a.lon, tension: 30 + rng() * 25, age: 0, resolved: false, outcome: null };
    this.world.crises.push(c); this._cap(); this._sync(); return c;
  }
  _cap() { const r = this.world.crises.filter((c) => c.resolved); while (r.length > 12) { this.world.crises.splice(this.world.crises.indexOf(r.shift()), 1); } }
  _sync() { const act = this.active(); const avg = act.length ? act.reduce((s, c) => s + c.tension, 0) / act.length : 0; this.world.tension = clamp(10 + avg * 0.6 + act.length * 4, 0, 100); }
  /** dt in real seconds. Unresolved crises slowly escalate; one that reaches 100 turns into a war and is closed. */
  tick(dtRaw) {
    const dt = clamp(Number.isFinite(dtRaw) ? dtRaw : 0, 0, 5);
    this.nextT -= dt; if (this.nextT <= 0) { this.nextT = 240 + this.rng() * 240; this.spawn(); }
    for (const c of this.active()) { c.age += dt; c.tension = clamp(c.tension + dt * 0.035, 0, 100); if (c.tension >= 100) { c.resolved = true; c.outcome = 'war'; this.world.flags.wars = (this.world.flags.wars | 0) + 1; } }
    this._sync();
  }
  /** Head out to carry an option out in person. */
  startMission(id, optionId) { const c = this.world.crises.find((x) => x.id === id && !x.resolved); if (!c || !FIELD.has(optionId) || !this.options(c).some((o) => o.id === optionId)) return false; c.mission = optionId; c.missionT = 0; return true; }
  /** The mission the hero is on, if any. */
  mission() { return this.active().find((c) => c.mission) || null; }
  /** Count down while the hero is in the country (within MISSION_KM, below 3 km up). Returns the crises finished this tick. */
  missionTick(dt, lat, lon, alt) {
    const done = [];
    for (const c of this.active()) {
      if (!c.mission) continue;
      c.missionKm = km(lat, lon, c.lat, c.lon);
      if (c.missionKm < MISSION_KM && alt < 3000) { c.missionT = (c.missionT || 0) + dt; if (c.missionT >= MISSION_SECONDS) { const o = c.mission; c.mission = null; this.choose(c.id, o, FIELD_BONUS); done.push(c); } }
    }
    return done;
  }
  choose(id, optionId, mult = 1) {
    const c = this.world.crises.find((x) => x.id === id && !x.resolved); if (!c) return false;
    const o = this.options(c).find((x) => x.id === optionId); if (!o) return false;
    c.tension = clamp(c.tension + (o.d.tension || 0) * ((o.d.tension || 0) < 0 ? mult : 1), 0, 100); // going in person makes calming moves count for more
    if (this.rep) { if (o.d.trust) this.rep.rep.trust = clamp(this.rep.rep.trust + o.d.trust, -100, 100); if (o.d.fear) this.rep.rep.fear = clamp(this.rep.rep.fear + o.d.fear, -100, 100); }
    if (c.tension <= 12) { c.resolved = true; c.outcome = 'defused'; this.world.flags.defused = (this.world.flags.defused | 0) + 1; }
    this._sync(); return true;
  }
}
