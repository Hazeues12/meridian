// Heroics: the layer that makes Meridian a game about being a hero rather than a sandbox.
// It owns the threat ladder (petty crime up to world-ending), district wellbeing, restraint, solar power and growth,
// the named villains, world-ending events, live Earth feeds and the story, and wires them into the running Game.
// Each piece is a pure module under sim/ (unit-tested); this file only connects them to the world and to each other.
import { CivicResponse, civicServiceCaps } from '../sim/civic-response.js';
import { ThreatLadder, LEVEL, ensureLadder } from '../sim/threats.js';
import { Wellbeing } from '../sim/wellbeing.js';
import { Restraint, RESTRAINT_TEXT } from '../sim/restraint.js';
import { Growth, POWERS } from '../sim/growth.js';
import { solarRate, energyCap, solarWord, daylight } from '../sim/solar.js';
import { VillainBoard } from '../sim/villains.js';
import { VILLAIN } from '../data/villains.js';
import { Catastrophe, KINDS, ecef, dist3 } from '../sim/catastrophe.js';
import { Story } from '../sim/story.js';
import { LiveEarth, WAVE_OF, ENGAGE_KM } from '../data/liveearth.js';
import { INCIDENT_TYPES } from '../sim/incidents.js';
import { districtLL } from '../sim/reputation.js';
import { haversine } from '../core/geo.js';
import { SpeedFx } from '../world/speedfx.js';
import { Globe } from '../world/globe.js';
import { SkyEvents } from '../world/skyevents.js';
import { VillainView } from '../world/villainview.js';
import { COLORS } from '../world/markers.js';

// targets for world-ending events: the biggest city near the hero, so it is always reachable in time
export const BIG_CITIES = [
  ['New York', 40.7128, -74.006], ['Los Angeles', 34.0522, -118.2437], ['Chicago', 41.8781, -87.6298], ['Houston', 29.7604, -95.3698], ['Miami', 25.7617, -80.1918], ['Seattle', 47.6062, -122.3321],
  ['Denver', 39.7392, -104.9903], ['Atlanta', 33.749, -84.388], ['Toronto', 43.6532, -79.3832], ['Mexico City', 19.4326, -99.1332], ['São Paulo', -23.5505, -46.6333], ['Buenos Aires', -34.6037, -58.3816],
  ['London', 51.5072, -0.1276], ['Paris', 48.8566, 2.3522], ['Cairo', 30.0444, 31.2357], ['Lagos', 6.5244, 3.3792], ['Nairobi', -1.2921, 36.8219], ['Moscow', 55.7558, 37.6173],
  ['Mumbai', 19.076, 72.8777], ['Tokyo', 35.6762, 139.6503], ['Shanghai', 31.2304, 121.4737], ['Jakarta', -6.2088, 106.8456], ['Sydney', -33.8688, 151.2093], ['Anchorage', 61.2181, -149.9003], ['Honolulu', 21.3069, -157.8583],
].map(([name, lat, lon]) => ({ name, lat, lon }));
/** The planet's colours from the world pack: deserts, forests, mountains, ice and deep sea (same data as the world map). */
function worldColor(game) {
  const W = game.packs?.world; if (!W?.arrays?.land) return null;
  const wh = W.header, land = W.arrays.land, elev = W.arrays.elev, lg = wh.land, eg = wh.grid;
  return (lat, lon) => {
    const isLand = land[Math.min(lg.h - 1, Math.floor((90 - lat) / lg.d)) * lg.w + Math.min(lg.w - 1, Math.floor((lon + 180) / lg.d))] === 1;
    const e = elev ? elev[Math.min(eg.h - 1, Math.floor((90 - lat) / eg.d)) * eg.w + Math.min(eg.w - 1, Math.floor((lon + 180) / eg.d))] : 0, A = Math.abs(lat);
    if (!isLand) { const deep = Math.max(0, Math.min(1, -e / 5000)); return A > 72 ? [210, 222, 232] : [22 - deep * 12, 62 - deep * 30, 112 - deep * 40]; }
    if (A > 64 || e > 4200) return [236, 240, 245];
    const dry = A > 15 && A < 33 ? 1 : A < 40 && A >= 33 ? 0.5 : 0, k = Math.max(0, Math.min(1, e / 3500));
    return [Math.round(62 + dry * 120 + k * 60), Math.round(96 + dry * 60 + k * 30), Math.round(56 + dry * 50 + k * 40)];
  };
}
const nearestCity = (lat, lon) => BIG_CITIES.reduce((b, c) => (haversine(lat, lon, c.lat, c.lon) < haversine(lat, lon, b.lat, b.lon) ? c : b));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Heroics {
  constructor(game) {
    this.g = game; const st = game.state, h = (st.heroics && typeof st.heroics === 'object') ? st.heroics : (st.heroics = {});
    for (const k of ['ladder', 'wellbeing', 'restraint', 'growth', 'villains', 'cat', 'story', 'live', 'opts']) if (!h[k] || typeof h[k] !== 'object') h[k] = {};
    this.s = h; this.civicResponse=new CivicResponse(h.civicResponse); h.civicResponse=this.civicResponse.s; ensureLadder(h.ladder);
    this.ladder = new ThreatLadder(h.ladder, game.rng); this.wellbeing = new Wellbeing(h.wellbeing); this.restraint = new Restraint(h.restraint);
    this.growth = new Growth(h.growth); this.villains = new VillainBoard(h.villains, game.rng); this.cat = new Catastrophe(h.cat);
    this.story = new Story(h.story, game.rng); this.live = new LiveEarth(h.live);
    this.opts = h.opts; this.toastT = 0; this.subtitle = ''; this.t = 0; this.actT = 0; this.escapeT = 600; this.shake = 0; this.hitStop = 0;
    const scene = game.scene;
    this.speedFx = new SpeedFx(scene, game.fx); this.globe = new Globe(scene, (lat, lon) => game.hf.isLand(lat, lon), worldColor(game)); this.skyEvents = new SkyEvents(scene); this.villainView = new VillainView(scene);
    this.applyOptions();
    // the Director now asks the ladder what comes next
    const D = game.director; D.ladder = this.ladder;
    D.ladderCtx = () => ({ act: this.story.act, now: Date.now(), open: { ...D.openByTier(), 5: this.villains.alert ? 1 : 0, 6: this.cat.active || this.g.plot?.calm ? 1 : 0 }, wellbeing: this.wellbeing.get(this.here()), tension: st.world.tension });
    D.onBigTier = (e) => (e.tier === 5 ? this.startVillain() : this.startCatastrophe());
    this._listen();
  }

  here() { const f = this.g.fs, ll = this.g.frame.toLL(f.x, f.z); return districtLL(ll.lat, ll.lon); }
  note(text, secs = 4) { this.g.ui?.toast(text, secs); }
  news(text) { this.g.news?.unshift({ t: this.g.clock.t, text }); if (this.g.news?.length > 8) this.g.news.length = 8; }
  text(kind, vars, opts) { const m = this.story.react(kind, vars, opts); if (m) { this.unread = (this.unread || 0) + 1; this.note(`📱 ${m.name}: ${m.text}`, 6); } return m; }
  rumble(strong, ms = 200) { if (this.opts.rumble === false) return; try { this.g.input?.pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(strong * 0.6, 0, 1) }); } catch { /* optional */ } }
  applyOptions() {
    const o = this.opts; this.speedFx.reduceMotion = !!o.reduceMotion; if (this.g.chase) this.g.chase.reduceMotion = !!o.reduceMotion;
    if (o.colorSafe) { COLORS.open = 0xff9f1c; COLORS.success = 0x3a86ff; } else { COLORS.open = 0xff5a3c; COLORS.success = 0x4cd98a; }
    this.live.on = !!o.liveEarth;
  }

  _listen() {
    const g = this.g, b = g.bus;
    b.on('restraint', ({ kind, pos }) => {
      this.restraint.record(kind);
      const ll = g.frame.toLL(pos[0], pos[2]), d = districtLL(ll.lat, ll.lon);
      if (kind === 'clean') { this.wellbeing.apply(d, 1.5); this.note(RESTRAINT_TEXT.clean, 2.5); this.growth.add('flight', 6); }
      else if (kind === 'rough' || kind === 'excessive') { this.wellbeing.apply(d, -2); g.rep.record({ kind: 'collateral', district: d, weight: 0.6, t: g.clock.t }); this.note(RESTRAINT_TEXT[kind], 4); }
      else if (kind === 'lethal') { this.wellbeing.apply(d, -10, 0.3); g.rep.record({ kind: 'kill', district: d, weight: 1, t: g.clock.t }); g.state.stats.kills++; this.note(RESTRAINT_TEXT.lethal, 5); this.text('lethal', {}, { force: true }); }
    });
    b.on('incident:start', ({ incident: i }) => { if (g.powers.hearing) i.heard = true; });
    b.on('incident:wave', ({ incidents }) => { this.note(`${incidents.length} emergencies at once. Listen (V) and choose; you can't be everywhere.`, 6); this.news(`BREAKING: ${incidents.length} emergencies across the area`); });
    b.on('incident:end', ({ incident: i, outcome }) => {
      const T = INCIDENT_TYPES[i.type] || {};
      if (T.villain) this._villainEnded(i, outcome);
      if (i.training) { this.note(`Rehearsal over: ${outcome === 'success' ? 'you did it' : 'not this time'}. Nothing out there changed.`, 4); return; }
      this.wellbeing.incidentEnded({ district: i.district, saved: i.saved, lost: i.lost, outcome, tier: T.tier || 3 });
      if (i.saved >= 8) this.text('rescueBig', { place: i.place, n: i.saved });
      else if (i.lost >= 5) this.text('lostBig', { place: i.place });
      if (i.heard && outcome !== 'flee') this.growth.add('hearing', 25 + 10 * (T.tier || 1));
      if (T.weak === 'brace' && i.saved) this.growth.add('strength', 20);
      if (this.wellbeing.get(i.district) < 25) this.text('districtBroken', { place: i.place });
      if (this.story.s && g.state.life.shiftT > 0) { this.story.suspect(1.5); }
    });
    b.on('collateral', (e) => { if (!e.pos) return; const ll = g.frame.toLL(e.pos[0], e.pos[2]), d = districtLL(ll.lat, ll.lon); if (e.by === 'hero') { this.wellbeing.collateral(d, Math.max(0.5, e.weight || e.civilians || 1)); const r=this.civicResponse.record({district:d,by:e.by,weight:Math.max(.5,e.weight||e.civilians||1),time:g.clock.utcMs,quiet:!!g.online?.quiet,training:!!e.training}); if(r&&r.level>r.from){this.news('CIVIC NOTICE: '+r.label+' · property damage under review'); this.note(r.label+' — repair obligations remain.',4);} } else if (e.villain) this.wellbeing.apply(d, -2.5 * (e.weight || 1), 0.3); });
    b.on('building:collapsed', (i) => { const ll = g.frame.toLL(i.x, i.z); this.wellbeing.apply(districtLL(ll.lat, ll.lon), -2); });
    b.on('hero:impact', (e) => { const sp = e.speed || 0; if (sp > 40 || e.boss) { this.hitStop = Math.min(0.09, 0.03 + sp / 4000); this.shake = Math.min(2.5, this.shake + sp / 220); this.rumble(Math.min(1, sp / 300), 180); } });
    b.on('building:collapsed', () => { this.shake = Math.min(2.5, this.shake + 0.6); this.rumble(0.5, 300); });
    // secret identity: being seen changing, walking off shifts
    const L = g.life, seen = L.seenChanging.bind(L), shift = L.shiftTick.bind(L);
    L.seenChanging = (n) => { const r = seen(n); if (n > 0) { this.story.suspect(4 + Math.min(10, n)); this.text('seenChanging', {}); } return r; };
    L.shiftTick = (...a) => { const r = shift(...a); if (r === 'missed' || r === 'fired') { this.story.suspect(6); this.text('missedShift', { place: g.ui?.place || 'town' }); } return r; };
  }

  // ---------- national threats ----------
  startVillain(id = null, training = false) {
    const a = this.villains.start(id, { training }); if (!a) return null;
    const V = VILLAIN[a.id];
    if (training) { a.engaged = true; a.lat = this.g.state.hero.lat; a.lon = this.g.state.hero.lon; this._spawnVillain(a); return a; }
    this.note(`NATIONAL ALERT: ${V.name} is attacking ${V.city}. Fly there (it's on the map, M). You have 30 minutes.`, 8);
    this.news(`NATIONAL ALERT: ${V.name} strikes ${V.city}`); this.g.audio?.siren?.();
    return a;
  }
  _spawnVillain(a) {
    const g = this.g, inc = g.director.spawn(`v_${a.id}`, a.lat, a.lon, { training: a.training, power: a.power });
    if (!inc) { a.engaged = false; return null; }
    g.ui && (g.ui.trackedRescue = inc.id); return inc;
  }
  _villainEnded(i, outcome) {
    const V = VILLAIN[INCIDENT_TYPES[i.type].villain], won = outcome === 'success' || i.hazard <= 0;
    if (V.story) return; // the main story decides what happens to her (sim/plot.js)
    const r = this.villains.finish(won ? 'defeated' : 'won');
    if (i.training) return;
    if (won) {
      this.text('villainDown', { villain: V.name, place: i.place }, { force: true });
      this.story.offer({ id: `jail:${V.id}`, villain: V.id, title: `What happens to ${V.name}?`, text: `${V.name} is beaten and in your hands. The authorities want them; their prisons have never held anyone like this. Your fortress vault would.`, options: [{ id: 'hand', label: 'Hand them to the authorities' }, { id: 'vault', label: 'Lock them in your fortress vault' }] });
      this.growth.add('strength', 120);
    } else if (r === 'won') { this.wellbeing.apply(districtLL(V.lat, V.lon), -30, 0.5); this.text('villainWon', { villain: V.name, place: V.city }, { force: true }); this.news(`${V.name} escapes after attack on ${V.city}`); }
  }
  /** Settle a pending choice from the Phone panel. */
  choose(id, option) {
    if (id.startsWith('plot:')) return this.g.plot?.choose(id, option) ?? null;
    if (id.startsWith('jail:')) {
      const v = id.slice(5), k = this.story.s.choices.findIndex((c) => c.id === id); if (k >= 0) this.story.s.choices.splice(k, 1);
      if (option === 'vault' && !this.g.state.fortress.parts?.includes('vault')) { this.story.offer({ id, villain: v, title: `What happens to ${VILLAIN[v].name}?`, text: 'You need a vault in your fortress first (Fortress tab). Until then:', options: [{ id: 'hand', label: 'Hand them to the authorities' }] }); return 'You have no vault yet. Build one in the Fortress tab.'; }
      this.villains.decide(v, option); this.text(option, { villain: VILLAIN[v].name }, { force: true });
      return option === 'vault' ? `${VILLAIN[v].name} is locked away for good.` : `${VILLAIN[v].name} goes to a federal facility. Let's hope it holds.`;
    }
    return this.story.choose(id, option, { care: this.restraint.care });
  }

  // ---------- world-ending ----------
  startCatastrophe(kind = null, training = false) {
    const h = this.g.state.hero, eclipseFree = this.villains.s.roster.eclipse?.status !== 'vault';
    kind ||= eclipseFree && this.g.rng() < 0.4 ? 'sunshade' : 'asteroid';
    const tgt = training ? { lat: h.lat, lon: h.lon, name: 'a target near you' } : nearestCity(h.lat, h.lon);
    const a = this.cat.start(kind, tgt, { training }); if (!a) return null;
    const K = KINDS[kind];
    this.note(`${training ? 'REHEARSAL — ' : ''}${K.name.toUpperCase()}: over ${tgt.name}. ${K.goal}`, 10);
    if (!training) { this.news(`EMERGENCY: ${K.name} over ${tgt.name}`); this.g.audio?.siren?.(); }
    return a;
  }
  _catTick(dt) {
    const g = this.g, f = g.fs, h = g.state.hero, a = this.cat.active;
    let pushing = false;
    if (a) {
      const n = this.cat.nearest({ lat: h.lat, lon: h.lon, alt: f.y });
      if (n && a.kind === 'asteroid' && n.d < 80) { // pushing = moving into it
        const me = ecef(h.lat, h.lon, f.y), it = ecef(n.lat, n.lon, n.alt), sp = Math.hypot(f.vx, f.vy, f.vz);
        pushing = sp > 5 && dist3(me, it) < n.r + 80 && (f.vy > 2 || sp > 20); // straight up into it, or hard at it
      }
      if (n && a.kind === 'sunshade' && n.d < 15) { const sp = Math.hypot(f.vx, f.vy, f.vz); this._ramT = (this._ramT || 0) - dt; if (sp > 150 && this._ramT <= 0) { this._ramT = 0.8; if (this.cat.hitNode(n.i, sp * 1.5)) this.note(`Anchor node ${a.nodes.filter((q) => q.hp <= 0).length} of 5 broken.`, 3); this.shake = 2; this.rumble(1, 300); g.fx.emit('spark', [f.x, f.y, f.z], 40, [0, 0, 0], 20); } }
    }
    const out = this.cat.tick(dt, { lat: h.lat, lon: h.lon, alt: f.y, pushing }, this.growth.mul('strength'));
    this.pushing = pushing && !!a;
    if (pushing && a) { this.growth.add('strength', dt * 4); this.shake = Math.max(this.shake, 0.8); }
    if (!out) return;
    const L = this.cat.last, K = KINDS[L.kind];
    this.note(out === 'saved' ? K.win : K.lose, 10);
    if (L.training) return;
    if (out === 'saved') { this.text('worldSaved', {}, { force: true }); this.news(`THE WORLD HOLDS: ${K.name} stopped over ${L.target.name}`); g.rep.record({ kind: 'rescue', district: districtLL(L.target.lat, L.target.lon), weight: 40, t: g.clock.t }); this.wellbeing.apply(this.here(), 15, 0.5); }
    else {
      this.text('worldLost', {}, { force: true }); this.news(`CATASTROPHE: ${K.name} over ${L.target.name}`); this.wellbeing.apply(districtLL(L.target.lat, L.target.lon), -70, 0.8);
      if (L.kind === 'asteroid') this._impact(L.target);
    }
  }
  _impact(t) { // the strike, if it lands where the world is loaded: everything within a few km comes down
    const g = this.g, p = g.frame.toLocal(t.lat, t.lon); if (Math.hypot(p.x - g.fs.x, p.z - g.fs.z) > 30000) return;
    const hits = []; g.buildings.queryRadius(p.x, p.z, 3000, (i) => { if (g.buildings.alive[i]) hits.push(i); });
    hits.sort(() => g.rng() - 0.5); for (const i of hits.slice(0, 80)) g.damage.collapse(i, null);
    g.fx.emit('boom', [p.x, g.env.groundAt(p.x, p.z) + 50, p.z], 60, [0, 40, 0], 400); g._shockwave?.([p.x, 0, p.z], 3000, 30); this.shake = 3;
  }

  // ---------- training ----------
  /** Rehearse any tier in the fortress training room: real mechanics, no consequences. */
  rehearse(tier) {
    const g = this.g; this.text('rehearse', {}, {});
    if (tier <= 4) { const r = g.director.spawnTier(tier, g.fs, { training: true, wave: tier === 4 }); if (!r.length) this.note('Nowhere suitable nearby for that one. Try it in a city.', 4); else this.note(`Rehearsal: ${r.map((i) => INCIDENT_TYPES[i.type].label).join(', ')}. No consequences.`, 5); return r.length > 0; }
    if (tier === 5) return !!this.startVillain(null, true);
    return !!this.startCatastrophe(null, true);
  }

  // ---------- each frame ----------
  update(dt, g) {
    this.t += dt; const f = g.fs, h = g.state.hero, P = g.powers, agl = f.y - g.env.groundAt(f.x, f.z), sp = Math.hypot(f.vx || 0, f.vy || 0, f.vz || 0);
    // solar power and overcharge
    const elev = g.clock.sunElevation(h.lat), shade = Math.max(this.cat.shade(), g.heroicsShade || 0);
    this.solar = solarRate({ elev, cloud: g.weather?.cloud ?? 0, alt: f.y, shade }); this.daylight = daylight(elev);
    P.solarMul = this.solar; P.maxEnergy = energyCap({ elev, alt: f.y, shade });
    if (h.energy > P.maxEnergy) h.energy = Math.max(P.maxEnergy, h.energy - 4 * dt); // overcharge fades once you come down
    // growth
    P.heatMul = this.growth.mul('heat'); P.freezeMul = this.growth.mul('freeze');
    f.capMul = this.growth.mul('flight') * (h.energy > 100 ? 1.3 : 1);
    const up = (k, x) => { const L = this.growth.add(k, x); if (L) this.note(`${POWERS[k].name} grew to level ${L} (+${Math.round((this.growth.mul(k) - 1) * 100)}%).`, 4); };
    if (P.heat.on && P.lastHit && P.lastHit.kind !== 'ground') up('heat', dt);
    if (P.freeze.on) up('freeze', dt * 0.8);
    if (P.held || P.heldBuilding) up('strength', dt * (P.heldBuilding ? 3 : 1));
    if (f.mode === 'fly' && sp > 5) up('flight', Math.min(sp, 2000) * dt / 1000 * 0.8);
    // the city
    this.wellbeing.tick(dt, this.here(), f.mode === 'fly' && agl < 150 && sp < 60 && agl > 2);
    this.story.tick(dt);
    // Reuse the existing fictional patrol/relief actors and traffic budget.
    // No new per-frame scans, assets, vehicles or tactical AI.
    if((this.civicAt=(this.civicAt??0)-dt)<=0) {
      this.civicAt=1;
      const T=g.traffic;
      if(T?.services){
        if(this.civicTraffic!==T){this.civicTraffic=T;this.civicBase={...T.services};}
        Object.assign(T.services,civicServiceCaps(this.civicBase,this.civicResponse.status(this.here()).level,T.maxCars));
      }
    }
    // speed: sonic booms break windows and knock people down if you go supersonic low over them
    for (const e of this.speedFx.update(dt, f, agl, (f.y - agl) < 1 && !g.hf.isLand(h.lat, h.lon))) if (e === 'boom') {
      g.audio?.boom?.(30, 1.6); this.shake = Math.max(this.shake, 1.2); this.rumble(0.8, 350);
      if (agl < 400) {
        const people = g.traffic?.near([f.x, 0, f.z], 250) || 0;
        g._shockwave?.([f.x, f.y - agl, f.z], 120, 7); g.fx.emit('dust', [f.x, f.y - agl + 1, f.z], 30, [0, 2, 0], 60);
        if (people > 0) { g.bus.emit('restraint', { kind: 'boom', pos: [f.x, f.y, f.z] }); g.bus.emit('collateral', { by: 'hero', pos: [f.x, f.y, f.z], weight: Math.min(4, 1 + people / 10) }); this.note(RESTRAINT_TEXT.boom, 4); this.text('boom', { place: g.ui?.place || 'town' }); }
      }
    }
    this.globe.update(g.frame, f.y);
    this.villainView.update(dt, g.physics.bodies, f);
    // national alert
    const al = this.villains.alert;
    if (al) {
      if (al.engaged && !g.director.active().some((i) => i.type === `v_${al.id}` && i.status === 'open')) al.engaged = false; // you left in the middle of it: they are still there when you come back
      const r = this.villains.tick(dt, haversine(h.lat, h.lon, al.lat, al.lon) / 1000);
      if (r === 'engage') { if (this._spawnVillain(al)) this.note(`${VILLAIN[al.id].name} is here. ${VILLAIN[al.id].tactic}`, 8); }
      else if (r === 'won') { const V = VILLAIN[al.id]; this.wellbeing.apply(districtLL(V.lat, V.lon), -30, 0.5); this.note(`You didn't reach ${V.city} in time. ${V.name} got away.`, 6); this.news(`${V.name} leaves ${V.city} in ruins`); this.text('villainWon', { villain: V.name, place: V.city }, { force: true }); }
    }
    if ((this.escapeT -= dt) <= 0) { this.escapeT = 600; const v = this.villains.maybeEscape(); if (v) { this.text('escaped', { villain: v.name }, { force: true }); this.news(`${v.name} breaks out of federal custody`); } }
    // world-ending
    this._catTick(dt); this.skyEvents.update(dt, g.frame, this.cat.objects(), this.cat.active);
    // live Earth: real events become missions when you get there
    if (this.live.on && g.net?.ok) this.live.poll().then((changed) => { if (changed && this.live.events.length) this.note(`Live Earth: ${this.live.events.length} real event${this.live.events.length > 1 ? 's' : ''} on the map (M).`, 5); });
    for (const e of [...this.live.events]) if (haversine(h.lat, h.lon, e.lat, e.lon) / 1000 < ENGAGE_KM) {
      this.live.done(e.id); let n = 0;
      for (const type of WAVE_OF[e.kind] || []) { const a = g.rng() * 6.28, d = 400 + g.rng() * 2500, ll = g.frame.toLL(f.x + Math.cos(a) * d, f.z + Math.sin(a) * d); if (g.director.spawn(type, ll.lat, ll.lon)) n++; }
      this.note(`${e.title}, ${e.place} (${e.source}). This is a real event; ${n} relief mission${n === 1 ? '' : 's'} nearby.`, 8);
    }
    // the story moves on
    if ((this.actT -= dt) <= 0) {
      this.actT = 5;
      const A = this.story.checkAct({ incidentsDone: g.state.stats.incidentsDone, played: this.ladder.s.played, villainsDefeated: this.villains.s.defeated });
      if (A === 2) { this.note('ACT 2: THE NATION. Named villains will now strike cities across the US.', 8); this.news('Strange new threats reported across the country'); }
      if (A === 3) { this.note('ACT 3: THE WORLD. Threats big enough to end everything are now possible (at most once a week).', 8); this.news('Scientists warn of "extinction-level" anomalies'); }
    }
    // feel: hit-stop and shake fade
    this.shake = Math.max(0, this.shake - dt * 2.5);
    // captions for what super-hearing picks up (accessibility)
    if (this.opts.captions && P.hearing) this.subtitle = this._caption(); else this.subtitle = '';
  }
  _caption() {
    const g = this.g, f = g.fs, best = [];
    for (const i of g.director.active()) { if (i.status !== 'open') continue; const s = g.director.siteOf(i.id); if (!s) continue; const d = Math.hypot(s.x - f.x, s.z - f.z); if (d > 40000) continue; best.push({ i, d, b: Math.atan2(s.x - f.x, -(s.z - f.z)) }); }
    best.sort((p, q) => p.d - q.d);
    const dirWord = (b) => { const rel = ((b - g.aim.yaw) * 180 / Math.PI + 540) % 360 - 180; return Math.abs(rel) < 25 ? 'ahead' : Math.abs(rel) > 155 ? 'behind you' : rel > 0 ? 'to your right' : 'to your left'; };
    const SOUND = { fire: 'crackling fire', crash: 'sirens and screams', collapse: 'groaning steel', hostage: 'drones and shouting', flood: 'rushing water', storm: 'surf and wind', armored: 'a revving engine', tanks: 'tank tracks and gunfire', villain: 'heavy machinery', snatch: '"Stop, thief!"', joyride: 'screeching tyres', mugging: 'a cry for help', carjack: 'shouting and a car speeding off', brawl: 'a fight', falling: 'someone screaming high above' };
    return best.slice(0, 2).map(({ i, d, b }) => `[${SOUND[i.type] || 'a villain\'s voice'}, ${d > 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'} ${dirWord(b)}]`).join('  ');
  }
  /** After the chase camera has placed itself: shake (unless Reduce motion). */
  afterCamera() { if (this.shake > 0.01 && !this.opts.reduceMotion) { const c = this.g.camera.position, k = this.shake * 0.35; c.x += (Math.random() - 0.5) * k; c.y += (Math.random() - 0.5) * k; c.z += (Math.random() - 0.5) * k; } }
  /** For the HUD. */
  status() {
    const d = this.here(), w = this.wellbeing.get(d);
    return { district: d, wellbeing: w, word: this.wellbeing.word(d), care: this.restraint.care, careWord: this.restraint.word(), solar: this.solar ?? 1, solarWord: solarWord(this.solar ?? 1), act: this.story.act, alert: this.villains.alert, cat: this.cat.active };
  }
  ladderRows() { return this.ladder.rows({ act: this.story.act, now: Date.now() }); }
  levelName(t) { return LEVEL[t]?.name; }
}
