import { Wildlife } from './world/wildlife.js';
// Meridian — entry point. Composes the world; every system is a module that plugs into Game.
import * as THREE from 'three';
import { Frame } from './core/geo.js';
import { GameClock } from './core/clock.js';
import { loadFromStorage, saveToStorage } from './core/save.js';
import { loadPacks } from './data/loader.js';
import { HeightField } from './world/heightfield.js';
import { Terrain } from './world/terrain.js';
import { DrapeClient } from './world/drapeclient.js';
import { FarCity } from './world/farcity.js';
import { Sky } from './world/sky.js';
import { City, FAR } from './world/city.js';
import { ElevationStream } from './world/elevation.js';
import { Renderer, QUALITY } from './world/quality.js';
import { WorldStream, mergeRoads } from './world/stream.js';
import { BakedTiles } from './data/bakedtiles.js';
import { TileClient } from './data/tileclient.js';
import { TrafficCounts } from './data/trafficcounts.js';
import { BuildingIndex } from './sim/buildings.js';
import { haversine } from './core/geo.js';
import { InputMap } from './core/input.js';
import { makeFlightState, stepFlight, TIERS } from './hero/flight.js';
import { Avatar } from './hero/avatar.js';
import { ChaseCamera } from './hero/chasecam.js';
import { createBus } from './core/bus.js';
import { Physics } from './sim/physics.js';
import { DamageModel, footprintArea } from './sim/damage.js';
import { wallResistance, impactDamage, SCRAPE_SPEED } from './sim/impact.js';
import { Powers, makeCollapseHandler } from './hero/powers.js';
import { Particles } from './fx/particles.js';
import { Beam } from './fx/beams.js';
import { Traffic } from './sim/traffic.js';
import { CrowdView } from './world/crowdview.js';
import { carName } from './world/cars.js';
import { mulberry32 } from './core/rng.js';
import { Director } from './sim/incidents.js';
import { makeIncidentAdapter } from './sim/incident-adapter.js';
import { Reputation, districtLL } from './sim/reputation.js';
import { IncidentMarkers } from './world/markers.js';
import { Weather } from './sim/weather.js';
import { RainView } from './world/rain.js';
import { CrisisBoard } from './sim/crises.js';
import { LifeSim } from './sim/life.js';
import { Fortress } from './sim/fortress.js';
import { GameAudio } from './ui/audio.js';
import { UI } from './ui/ui.js';
import { FrameGuard, errorText } from './core/guard.js';
import { TOUCH, LOW_POWER } from './core/device.js';
import { TouchControls } from './ui/touch.js';

function webglOk() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

function panel(html) {
  const d = document.createElement('div');
  d.id = 'mpanel';
  d.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#0b1220;color:#dbe6f5;font:16px/1.5 system-ui,sans-serif;text-align:center;padding:24px;z-index:9999';
  d.innerHTML = `<div style="max-width:560px">${html}</div>`;
  document.body.appendChild(d);
  return d;
}

// A small bar for problems that don't need to block the screen. Replaces any previous one so repeated errors don't stack.
function banner(text, { reload = false, ms = 0 } = {}) {
  document.getElementById('mbanner')?.remove();
  const d = document.createElement('div');
  d.id = 'mbanner';
  d.style.cssText = 'position:fixed;left:50%;top:10px;transform:translateX(-50%);max-width:min(640px,92vw);background:#3a1620;color:#ffd9de;border:1px solid #a54;border-radius:10px;padding:10px 14px;font:14px/1.4 system-ui,sans-serif;z-index:9998;display:flex;gap:12px;align-items:center';
  const t = document.createElement('span'); t.textContent = text; d.append(t);
  const b = document.createElement('button'); b.textContent = reload ? 'Reload' : 'Dismiss'; b.style.cssText = 'flex:none;cursor:pointer';
  b.onclick = () => (reload ? location.reload() : d.remove()); d.append(b);
  document.body.appendChild(d);
  if (ms) setTimeout(() => d.remove(), ms);
  return d;
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.notice = null;
    this.systems = []; // {name, update(dt, game)}
    this.status = {};
  }

  async init(onProgress = () => {}) {
    const { state, notice } = loadFromStorage(this._storage());
    this.state = state; this.notice = notice;
    this.packs = await loadPacks(undefined, onProgress);
    this.hf = new HeightField(this.packs.world, this.packs.nyc);
    this.elev = new ElevationStream({ onTile: (B) => { this.terrain?.invalidate(B); this.stream?.reseat(B); this.farCity?.reground(); } }); // real ground anywhere, when online
    this.hf.stream = this.elev;
    this.clock = new GameClock();
    this.nycOrigin = this.packs.nyc?.header.origin ?? { lat: 40.758, lon: -73.9855 };
    this.frame = this._anchorFrame(state.hero.lat, state.hero.lon);

    onProgress('Starting renderer…');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !LOW_POWER, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 1, 1, 6e6);
    this.sky = new Sky(this.scene);
    if (!Number.isInteger(state.flags.quality)) state.flags.quality = LOW_POWER ? 0 : 1; // phones start on Low, computers on Medium
    this.gfx = new Renderer(this.renderer, this.scene, this.camera, this.sky, state.flags.quality);
    this.terrain = new Terrain(this.scene, this.hf, this.frame);
    this.terrain.drape = new DrapeClient(); // paints the real map (roads, towns, land use, water) onto the ground at every distance
    onProgress('Preparing the map…');
    const groundAt = (x, z) => this.terrain.groundAt(x, z);
    this.buildings = new BuildingIndex();
    this.city = new City(this.scene, this.buildings, groundAt, this.sky.uniforms.uNight);
    this.baked = this.packs.nyc ? new BakedTiles(this.packs.nyc) : null; // New York works offline and inside the Claude artifact
    this.net = new TileClient(LOW_POWER ? 1 : 2);    // every other place streams from OpenFreeMap when online
    // destruction is saved by location; old saves stored baked New York ids, which map across
    const dKeys = (Array.isArray(state.world.destroyed) ? state.world.destroyed : []).map((d) => (typeof d === 'string' ? d : this.baked ? this.baked.keyOfId(d) : d)).filter((d) => d != null);
    state.world.destroyed = [...new Set(dKeys)];
    this.destroyed = new Set(state.world.destroyed);
    this.input = new InputMap(window, this.canvas);
    const p0 = this.heroLocal(), h0 = state.hero;
    this.fs = makeFlightState(p0.x, p0.y, p0.z, h0.yaw || 0);
    this.fs.mode = h0.mode === 'ground' ? 'ground' : 'fly'; this.fs.tier = Math.min(TIERS.length - 1, Math.max(0, h0.tier | 0));
    this.aim = { yaw: this.fs.yaw, pitch: -0.12 };
    this.avatar = new Avatar(this.scene, (x, z) => this.terrain.groundAt(x, z));
    this.chase = new ChaseCamera(this.camera);
    this.env = {
      groundAt: (x, z) => this.terrain.groundAt(x, z), buildings: this.buildings, buildingsActive: true,
      wallResist: (i) => wallResistance(this.buildings.top[i] - this.buildings.base[i], footprintArea(this.buildings, i)),
      holeAt: (x, y, z) => this.city.holeAt(x, y, z), // a hole you already made: fly back through it freely
    };
    this.wildlife = new Wildlife(this.scene, this.frame, {
      groundAt, isLand: (lat,lon) => this.hf.isLand(lat,lon),
      clear: (x,y,z) => this.buildings.containsAt(x,y,z) < 0,
      cap: LOW_POWER ? 3 : 5,
    });
    this.impacts = []; // hero impact events from this frame
    this.bus = createBus();
    this.fx = new Particles(this.scene); this.beam = new Beam(this.scene);
    this.physics = new Physics(this.env, (e) => this.powers.onImpact(e));
    const keyOf = (i) => { const k = this.stream.keyOf(i); if (k) this.destroyed.add(k); return k; };
    this.damage = new DamageModel(this.buildings, makeCollapseHandler({ state, index: this.buildings, city: this.city, physics: this.physics, fx: this.fx, bus: this.bus, keyOf }));
    this.stream = new WorldStream({
      frame: this.frame, index: this.buildings, city: this.city, groundAt, elev: this.elev, baked: this.baked, net: this.net, destroyed: this.destroyed, radius: FAR + 600,
      onDropped: (r) => { if (r.blk) this.damage.forget(r.blk.start, r.blk.n); this.farCity?.nearChanged(); },
      onLoaded: () => this.farCity?.nearChanged(),
      bakedBox: this.packs.nycLater ? { minLat: 40.65, maxLat: 40.88, minLon: -74.05, maxLon: -73.88 } : null, // hold New York tiles until its pack arrives, so keys stay consistent
    });
    // low-detail skyline beyond the detailed city (scenery only), hidden tile by tile as the detailed city arrives
    this.farCity = new FarCity({ scene: this.scene, client: this.terrain.drape, frame: this.frame, groundAt, nearReady: (key) => this.stream.recs.get(key)?.state === 'ready' });
    if (this.packs.nycLater) this.packs.nycLater.then((nyc) => this._nycArrived(nyc)).catch(() => { this.stream.bakedBox = null; }); // no pack: stream New York like anywhere else
    if (this.packs.nycLater) setTimeout(() => { this.stream.bakedBox = null; }, 8000); // slow connection: don't leave New York empty, stream it meanwhile
    this.powers = new Powers({ state, buildings: this.buildings, damage: this.damage, physics: this.physics, fx: this.fx, beam: this.beam, bus: this.bus, groundAt: this.env.groundAt, env: this.env });
    this._trafficRng = mulberry32((state.seed ^ 0x51ed) >>> 0);
    this.counts = new TrafficCounts(); this._countsT = 0; this._countsV = -1; // real daily traffic (FHWA HPMS) for the streets around you, when online
    this.traffic = this._newTraffic(mergeRoads([], () => null));
    this.crowd = new CrowdView(this.scene, this.traffic, this.physics, this.bus, this.fx);
    this.gfx.envTargets.push(this.crowd.carMat); this.gfx.envT = 1e9; // car paint reflects the sky
    this._trafficAt = { x: 1e12, z: 1e12, n: -1, t: -1e9 };
    this.rng = mulberry32((state.seed ^ 0xa17c) >>> 0);
    this.rep = new Reputation(state.rep); this.news = [];
    this.director = new Director({ state, bus: this.bus, rng: this.rng, adapter: makeIncidentAdapter(this), toLocal: (lat, lon) => this.frame.toLocal(lat, lon), toLL: (x, z) => this.frame.toLL(x, z) });
    this.director.nextSpawn = 25; // let the player look around before the first emergency
    this.markers = new IncidentMarkers(this.scene, this.director);
    this.weather = new Weather(this.rng); this.rain = new RainView(this.scene); this._grey = new THREE.Color();
    this.crises = new CrisisBoard(state.world, this.rng, this.packs.world.header.countries, this.rep);
    this.life = new LifeSim(state.life, this.rng); this.fortress = new Fortress(state.fortress);
    this.bus.on('incident:start', ({ incident: i }) => { if (i.type === 'storm') this.weather.force('storm', 200); }); // a storm surge brings the storm
    this.bus.on('incident:end', ({ incident: i }) => { if (i.saved > 0) { this.fortress.gather(i.saved); this.life.noticed(Math.ceil(i.saved / 4)); } });
    this.audio = new GameAudio(this);
    const pushNews = (text) => { this.news.unshift({ t: this.clock.t, text }); if (this.news.length > 8) this.news.length = 8; };
    this.bus.on('incident:start', ({ incident: i }) => pushNews(`BREAKING: ${i.type === 'armored' ? 'armored truck on the run' : i.type === 'villain' ? 'machine rampaging' : i.type === 'hostage' ? 'hostage situation' : i.type === 'storm' ? 'storm surge' : i.type === 'flood' ? 'water main burst' : i.type === 'crash' ? 'multi-car pileup' : i.type === 'collapse' ? 'building failing' : 'tower on fire'} near ${i.place}`));
    this.bus.on('incident:end', ({ headline }) => pushNews(headline));
    this.bus.on('incident:rep', (e) => this.rep.record({ ...e, t: this.clock.t }));
    const dist = (x, z) => { const ll = this.frame.toLL(x, z); return districtLL(ll.lat, ll.lon); };
    this.districtAt = dist;
    this.bus.on('collateral', (e) => { if (e.by !== 'incident' && e.pos) this.rep.record({ kind: 'collateral', district: dist(e.pos[0], e.pos[2]), weight: Math.max(0.5, e.civilians || 0), t: this.clock.t }); });
    this.bus.on('building:collapsed', (i) => {
      this.traffic.panic([i.x, 0, i.z], 240);
      if (!this.director.ownsBuilding(i.id)) this.rep.record({ kind: 'collateral', district: dist(i.x, i.z), weight: Math.min(6, Math.max(1, i.h / 18)), t: this.clock.t });
    });
    this.bus.on('hero:impact', (e) => this.traffic.panic(e.point, 100));
    this.bus.on('power:throw', ({ body }) => this.traffic.panic([body.x, 0, body.z], 70));
    this.bus.on('power:grab', ({ body }) => { const c = body.data?.agent?.car; if (c) this.ui?.toast(`Grabbed a ${carName(c.model)}`, 2.5); });
    this.clock.t = Number.isFinite(state.t) ? state.t : this.clock.t;
    this._saveT = 0;
    addEventListener('visibilitychange', () => { if (document.hidden) this.save(); });
    addEventListener('pagehide', () => this.save());
    this.ui = new UI(this);
    if (TOUCH) this.touch = new TouchControls(this);
    this._resize();
    addEventListener('resize', () => this._resize());
    this._last = performance.now();
    return this;
  }

  _nearNyc() { const h = this.state.hero; return haversine(h.lat, h.lon, this.nycOrigin.lat, this.nycOrigin.lon) < 120000; }
  _anchoredNyc() { return this.frame.lat0 === this.nycOrigin.lat && this.frame.lon0 === this.nycOrigin.lon; }

  /** Keep the flat local frame valid: NYC-anchored near the city (so baked coordinates line up), hero-anchored elsewhere. */
  _reanchor() {
    const h = this.state.hero;
    const dNyc = haversine(h.lat, h.lon, this.nycOrigin.lat, this.nycOrigin.lon);
    const nyc = this._anchoredNyc();
    const far = Math.max(Math.abs(this.fs.x), Math.abs(this.fs.z)) > 120000;
    let next = null;
    if (nyc && dNyc > 150000) next = new Frame(h.lat, h.lon);
    else if (!nyc && dNyc < 100000) next = new Frame(this.nycOrigin.lat, this.nycOrigin.lon);
    else if (!nyc && far) next = new Frame(h.lat, h.lon);
    if (next) this._applyFrame(next);
  }
  /** Switch to a new local frame and carry the hero across. Everything stored in old-frame coordinates is dropped. */
  _applyFrame(next) {
    const h = this.state.hero, p = next.toLocal(h.lat, h.lon);
    this.frame = next; this.fs.x = p.x; this.fs.z = p.z;
    this.terrain.setFrame(next); this.wildlife?.reset(next);
    this.stream.reset(next); this.farCity.reset(next); this.buildings.clear(); this.city.clear(); this.damage.clear(); this.fs.phasing = -1; // tiles reload in the new frame
    this._trafficAt.n = -1; this._trafficAt.x = 1e12;
    this.avatar.reset(); this.chase.reset();
    this.director.reset(); // incident actors live in the old frame's coordinates, so they end here
    this.physics.bodies.length = 0; this.fx.age.fill(1e9); // bodies and particles live in the old frame's coordinates
    this.traffic.cars.length = 0; this.traffic.peds.length = 0;
  }
  /** Fast travel: put the hero above (lat, lon) and load the ground there. */
  teleport(lat, lon, alt = 700) {
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return false;
    const h = this.state.hero, ground = Math.max(0, this.hf.heightAt(lat, lon)); // alt is above the ground: Denver is 1.6 km up
    h.lat = lat; h.lon = lon; h.alt = ground + alt;
    this.fs.y = h.alt; this.fs.vx = this.fs.vy = this.fs.vz = 0; this.fs.mode = 'fly';
    this._applyFrame(this._anchorFrame(lat, lon));
    this.elev.update(lat, lon); this.terrain.flush(this.fs.x, this.fs.z); // the city fills in over the next seconds as tiles arrive
    this.save(); return true;
  }
  /** Anchor the local frame exactly on the New York pack when near it so baked city coordinates line up. */
  _anchorFrame(lat, lon) {
    return haversine(lat, lon, this.nycOrigin.lat, this.nycOrigin.lon) < 120000 ? new Frame(this.nycOrigin.lat, this.nycOrigin.lon) : new Frame(lat, lon);
  }

  _storage() { try { return globalThis.localStorage ?? { getItem() { return null; }, setItem() { throw 0; } }; } catch { return { getItem() { return null; }, setItem() { throw 0; } }; } }

  _resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.gfx?.resize();
  }

  /** Web build: the baked New York pack finished downloading in the background. */
  _nycArrived(nyc) {
    this.packs.nyc = nyc; this.hf.nh = nyc.header; this.hf.ne = nyc.arrays.elev;
    this.baked = this.stream.baked = new BakedTiles(nyc); this.stream.bakedBox = null;
    const b = nyc.header.bbox; this.terrain.invalidate({ north: b.maxLat, south: b.minLat, west: b.minLon, east: b.maxLon });
    const d = this.state.world.destroyed.map((k) => (typeof k === 'string' ? k : this.baked.keyOfId(k))).filter(Boolean);
    this.state.world.destroyed = [...new Set(d)]; for (const k of d) this.destroyed.add(k);
  }

  _newTraffic({ arrays, roadY }) {
    return new Traffic(arrays, { roadY, groundAt: this.env.groundAt, maxCars: LOW_POWER ? 90 : 220, maxPeds: LOW_POWER ? 120 : 360, rng: this._trafficRng });
  }
  /** Cars and people run on the roads of the tiles around the hero; rebuild that network as the hero moves or tiles arrive. */
  _trafficRegion() {
    const fs = this.fs, a = this._trafficAt, near = this.stream.near(fs.x, fs.z, 1600);
    const moved = Math.hypot(fs.x - a.x, fs.z - a.z) > 1400, grew = near.length !== a.n;
    const busy = this.traffic.cars.some((c) => c.incident); // keep a crash or chase alive until it ends
    if (!(moved || grew) || (busy && !moved) || performance.now() - a.t < 1500) return;
    Object.assign(a, { x: fs.x, z: fs.z, n: near.length, t: performance.now() });
    this.traffic = this._newTraffic(mergeRoads(near, (r) => this.city.recs.get(r.key)?.roadY));
    this.crowd.traffic = this.traffic; this._applyData(this.traffic);
  }
  /** Real data onto a traffic network: daily counts per street (where loaded) and how busy the sidewalks are from real building floor area. */
  _applyData(T) {
    if (this.counts.stats.segments > 0) this.counts.apply(T, this.frame);
    // pedestrians per metre of street, from the floor area of buildings within ~90 m (offices and apartments fill sidewalks; houses barely do)
    const I = this.buildings, cache = new Map(), nV = T.rv.length / 2, walk = new Float32Array(nV);
    const floorArea = (x, z) => { const k = `${Math.floor(x / 64)},${Math.floor(z / 64)}`; let a = cache.get(k); if (a !== undefined) return a; a = 0; I.queryRadius(x, z, 90, (i) => { a += footprintArea(I, i) * Math.max(1, (I.top[i] - I.base[i]) / 3.4); }); cache.set(k, a); return a; };
    for (let v = 0; v + 1 < nV; v++) { const x = (T.rv[2 * v] + T.rv[2 * v + 2]) / 2, z = (T.rv[2 * v + 1] + T.rv[2 * v + 3]) / 2; walk[v] = Math.min(0.25, 0.002 + floorArea(x, z) / 2e6); }
    T.walk = walk;
  }

  /** Name of the place under (x,z): streamed place names, else the nearest world city. */
  placeName(x, z) {
    const p = this.stream.placeNear(x, z); if (p) return p.name;
    const ll = this.frame.toLL(x, z); let best = null, bd = Infinity;
    for (const c of this.packs.world.header.cities) { const d = (c.lat - ll.lat) ** 2 + ((c.lon - ll.lon) * Math.cos((ll.lat * Math.PI) / 180)) ** 2; if (d < bd) { bd = d; best = c; } }
    return best && bd < 1.5 ? `near ${best.name}` : 'open country';
  }

  heroLocal() { const h = this.state.hero; const p = this.frame.toLocal(h.lat, h.lon); return { x: p.x, y: h.alt, z: p.z }; }

  /** One simulation + render step. dt in real seconds (clamped). */
  step(dtRaw) {
    const dt = Math.min(Math.max(Number.isFinite(dtRaw) ? dtRaw : 0, 0), 0.1);
    const inp = this.input.snapshot(dt);
    if (this.ui) this.ui.update(dt, inp); this.touch?.update(); // menu and map toggles live here; the world stands still while one is open
    if (this.paused) { if (!this.skipRender) this.gfx.render(this.sky.uniforms.uNight.value); return; }
    this.clock.advance(dt);
    this._drive(dt, inp);
    const fs = this.fs, hero = this.state.hero;
    this.powers.update(dt, fs, this.aim, inp);
    this.physics.step(dt);
    this._trafficRegion();
    if ((this._countsT -= dt) <= 0) { this._countsT = 2; if (this.net?.ok) this.counts.want(hero.lat, hero.lon); }
    if (this.counts.version !== this._countsV) { this._countsV = this.counts.version; this._applyData(this.traffic); }
    this.traffic.hour = this.clock.hour; this.traffic.update(dt, fs); this.crowd.update(dt, fs);
    this.wildlife.update(dt, hero);
    this.director.update(dt, fs, inp); this.rep.tick(dt); this.crises.tick(dt);
    for (const s of this.systems) s.update(dt, this);
    this.chase.update(dt, fs, this.aim, this.env);
    this.avatar.update(dt, fs);
    this.fx.setViewport(this.renderer.domElement.height, this.camera.fov); this.fx.update(dt);
    this.city.xray.value.set(fs.x, fs.y, fs.z, this.powers.xray ? 70 : 0);
    this._saveT += dt; if (this._saveT > 20) { this._saveT = 0; this.save(); }
    this.elev.update(hero.lat, hero.lon);
    this.stream.update(hero.lat, hero.lon, fs.x, fs.z, Math.hypot(fs.vx || 0, fs.vy || 0, fs.vz || 0));
    this.terrain.update(fs.x, fs.z);
    this.farCity.update(hero.lat, hero.lon, fs.x, fs.z, Math.hypot(fs.vx || 0, fs.vy || 0, fs.vz || 0), this.sky.uniforms.uNight.value);
    this.city.update(fs.x, fs.z, LOW_POWER ? 4 : 6); this.city.tickInteriors(fs.x, fs.y, fs.z); this.city.tickCollapses(dt, this.fx);
    const elev = this.clock.sunElevation(hero.lat);
    this.sky.update(this.camera.position, this.clock.hour, elev, hero.lat, hero.alt);
    this.markers.update(this.camera.position, performance.now() * 0.001);
    this._weather(dt);
    this.audio.update(dt);
    this.gfx.update(dt, fs.x, fs.y, fs.z);
    if (!this.skipRender) this.gfx.render(this.sky.uniforms.uNight.value); // tests simulate many frames without drawing them
  }

  _weather(dt) {
    const w = this.weather; w.update(dt); const wet = w.wet; this.rain.update(dt, this.camera.position, wet);
    if (wet < 0.001 && w.flash <= 0) return;
    const day = 1 - this.sky.uniforms.uNight.value, k = Math.min(0.75, wet * 0.8), v = 0.15 + 0.85 * day, grey = this._grey.setRGB(0.42 * v, 0.45 * v, 0.5 * v);
    this.sky.uniforms.uZenith.value.lerp(grey, k); this.sky.uniforms.uHorizon.value.lerp(grey, k); this.scene.fog.color.lerp(grey, k);
    this.scene.fog.density *= 1 + 2.5 * wet; this.sky.sun.intensity = this.sky.sun.intensity * (1 - 0.6 * wet) + w.flash * 4; this.sky.hemi.intensity = this.sky.hemi.intensity * (1 - 0.2 * wet) + w.flash * 2.2;
  }

  /** Turn an input snapshot into hero motion and mirror the result into the save state. */
  _drive(dt, inp) {
    const fs = this.fs, hero = this.state.hero;
    // keys turn with a little wind-up so taps are precise and holds swing round smoothly
    const a = this.aim; a.turnV = a.turnV || 0; a.idle = (a.idle || 0) + dt;
    a.turnV += ((inp.turn || 0) * 2.1 - a.turnV) * (1 - Math.exp(-(inp.turn ? 7 : 12) * dt));
    // mouse and touch look: moving up looks up (it was inverted before). Settings live in the save: sensitivity, invert, turn speed.
    const F = this.state.flags, sens = 0.0022 * (Number.isFinite(F.sens) ? F.sens : 1), inv = F.invertY ? -1 : 1;
    a.yaw += inp.lookX * sens + a.turnV * dt * (Number.isFinite(F.turn) ? F.turn : 1);
    a.pitch = Math.max(-1.4, Math.min(1.4, a.pitch - inp.lookY * sens * inv));
    if (inp.mouseMoved || inp.turn) a.idle = 0;
    // keyboard and touch players never fight the camera: after a moment without mouse input it eases back to a level view
    if (a.idle > 1.2 && !inp.mouseMoved) a.pitch += (-0.12 - a.pitch) * (1 - Math.exp(-1.5 * dt));
    const flyPitch = Math.abs(a.pitch) < 0.22 ? 0 : (a.pitch - Math.sign(a.pitch) * 0.22) * 1.25; // a slight camera tilt no longer makes you sink
    if (inp.tier >= 0) fs.tier = inp.tier;
    if (inp.tierDelta) fs.tier = Math.max(0, Math.min(TIERS.length - 1, fs.tier + inp.tierDelta));
    const x0 = fs.x, z0 = fs.z;
    this.impacts = stepFlight(fs, {
      aimYaw: this.aim.yaw, aimPitch: fs.mode === 'fly' ? flyPitch : 0,
      throttle: inp.throttle, strafe: inp.strafe, lift: inp.lift, brake: inp.brake, boost: inp.boost, run: inp.run, jump: inp.jump, toggleFly: inp.toggleFly,
    }, dt, this.env);
    for (const e of this.impacts) { // impacts: energy-based (sim/impact.js). Breaking through leaves a hole; only big hits bring a building down
      if (e.kind === 'breach') {
        const dmg = impactDamage(e.speed, e.absorbed), s = Math.min(1, e.speed / 400);
        this.damage.damage(e.id, dmg, e.point, { fire: false });
        this.city.addHole(e.point, 2.4 + s * 3.5); this.city.showInterior(e.id);
        this.fx.emit('dust', e.point, 18 + s * 40, [0, 2, 0], 4 + s * 10); this.fx.emit('spark', e.point, 8, [0, 4, 0], 3);
        for (let k = 0; k < 2 + Math.round(s * 5); k++) this.physics.add({ pos: [e.point[0], e.point[1], e.point[2]], vel: [(fs.vx * 0.4) + (Math.random() - 0.5) * 12, Math.random() * 5, (fs.vz * 0.4) + (Math.random() - 0.5) * 12], radius: 0.5 + Math.random() * 0.6, mass: 120, kind: 'debris' });
        this.bus.emit('hero:impact', e);
      } else if (e.kind === 'building' && e.speed > SCRAPE_SPEED) {
        this.damage.damage(e.id, impactDamage(e.speed, 0), e.point, { fire: false });
        this.fx.emit('dust', e.point, 10, [0, 3, 0], 3); this.fx.emit('spark', e.point, 6, [0, 5, 0], 2);
        this.bus.emit('hero:impact', e);
      } else if (e.kind === 'ground' && e.speed > 150) {
        this.fx.emit('boom', e.point, 4, [0, 4, 0], 6); this.fx.emit('dust', e.point, 40, [0, 8, 0], 14);
        this.bus.emit('hero:impact', e);
      }
    }
    const ll = this.frame.toLL(fs.x, fs.z);
    hero.lat = ll.lat; hero.lon = ll.lon; hero.alt = fs.y; hero.yaw = fs.yaw; hero.mode = fs.mode; hero.tier = fs.tier;
    this.state.stats.distance += Math.hypot(fs.x - x0, fs.z - z0);
    this._reanchor();
  }

  run() {
    // The next frame is scheduled before this one runs, so a throw can never end the loop silently. FrameGuard decides when to give up.
    this.guard = new FrameGuard({
      maxStreak: 20,
      onSoft: (e, gd) => { console.error(e); if (gd.total <= 3 || gd.total % 50 === 0) banner(`Something went wrong in the game (${errorText(e)}). It is still running.`, { ms: 8000 }); },
      onFatal: (e) => {
        cancelAnimationFrame(this._raf);
        banner(`The game stopped after repeated errors (${errorText(e)}). Your last autosave is kept. Reload to continue.`, { reload: true });
      },
    });
    const loop = (t) => {
      this._raf = requestAnimationFrame(loop);
      const dt = (t - this._last) / 1000; this._last = t;
      this.guard.run(() => this.step(dt));
    };
    this._raf = requestAnimationFrame(loop);
    // Things the frame loop can't see: lost graphics context and errors thrown from UI event handlers.
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); banner('The graphics context was lost (the GPU reset or the tab was suspended). Waiting for it to come back…'); });
    this.canvas.addEventListener('webglcontextrestored', () => document.getElementById('mbanner')?.remove());
    addEventListener('error', (e) => { if (!this.guard.fatal) banner(`Something went wrong (${errorText(e.error || e.message)}).`, { ms: 8000 }); });
  }

  save() { this.state.t = this.clock.t; return saveToStorage(this.state, this._storage()); }
}

export async function boot() {
  const loading = panel('<h2 style="margin:0 0 8px">Meridian</h2><div id="mload">Loading…</div>');
  const setMsg = (m) => { const el = document.getElementById('mload'); if (el) el.textContent = m; };
  if (!webglOk()) {
    loading.remove();
    panel('<h2 style="margin:0 0 8px">Meridian needs WebGL</h2><p>This browser or device can\'t create a WebGL context, so the 3D world can\'t be drawn. Try Chrome, Edge or Firefox with hardware acceleration turned on.</p>');
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.id = 'game'; canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block';
    document.body.appendChild(canvas);
    const game = await new Game(canvas).init(setMsg);
    window.__meridian = game;
    loading.remove();
    game.run();
    return game;
  } catch (e) {
    console.error(e);
    loading.remove();
    panel(`<h2 style="margin:0 0 8px">Meridian couldn't start</h2><p>${String(e && e.message || e).replace(/</g, '&lt;')}</p>`);
    return null;
  }
}

if (typeof document !== 'undefined' && !globalThis.__MERIDIAN_NO_AUTOBOOT__) {
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', boot); else boot();
}
