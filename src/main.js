import { until as till, slice, frameBegins, frameEnds } from './core/allowance.js';
import './core/fast-math.js';
import { Screen, reversedDepth } from './core/depth.js';
import { CityShade } from './world/shade.js';
import {prepareCoreCache} from './offline/install.js';
import {PerfReport} from './core/perf-report.js';
import {inNycLaunch} from './data/nyc-launch.js';
import {ChicagoRiverwalk,riverwalkFloor} from './world/chicago-riverwalk.js';
import {DuSableDetail,dusableWalkAt} from './world/dusable-detail.js';
import {chicagoRiverLevel} from './world/chicago-water.js';
import {CHICAGO_RUN,rescueDeckAt} from './sim/chicago-run.js';
import {StreetKit} from './world/street-kit.js';
import {HighwaySigns} from './world/highway-signs.js';
import { TownLife } from './game/townlife.js';
import { SeaCities } from './world/sea-cities.js';
import { Japan } from './world/japan.js';
import { Suburbs } from './world/suburbs.js'; import { carves, deckFloor } from './world/bridge-deck.js'; import { BridgeBreak } from './world/bridge-break.js'; import { halfWidth, chainBridges } from './world/citygeo.js';
import { NYLots } from './data/ny-lots.js'; import { Forest } from './world/forest.js';
import { Blasts } from './fx/blast.js'; import { Online } from './net/online.js'; import { GroundShade } from './world/ground-shade.js'; import { Grass } from './world/grass.js';
import { OceanLife } from './world/ocean-life.js';
import {miamiCauseway} from './world/miami-causeways.js';
import { Bathymetry,loadBathymetry } from './data/bathymetry.js';
import { CoastalResponse } from './sim/coastal.js';
import { CoastalView } from './world/coastal-view.js';
import { WaterResponse } from './sim/water-response.js';
import { mappedColumn } from './world/water-column.js';
import { ease01 } from './world/dive-transition.js';
import { UnderwaterWorld } from './world/underwater.js';
import { MarineView } from './world/marine.js';
import { ShoreLife } from './world/shore-life.js';
import { WaterShelf } from './world/water-shelf.js';
import { WaterSurface, TIDE } from './world/water.js';
import { nearPlace } from './sim/news.js';
import { SeaWall } from './world/sea-wall.js';
import { legacyWater } from './data/water-types.js';
import {regionAt,WORLD_HUBS} from './data/world-regions.js';
import { ShippingView } from './world/shipping.js';
import { Aviation } from './world/aviation.js';
import {AirportTerminals} from './world/airport-terminals.js';
import { Wildlife } from './world/wildlife.js';
// Meridian — entry point. Composes the world; every system is a module that plugs into Game.
import * as THREE from 'three';
import { Frame } from './core/geo.js';
import { GameClock } from './core/clock.js';
import { loadFromStorage, saveToStorage, clearSaveStorage } from './core/save.js';
import { loadPacks } from './data/loader.js';
import { HeightField } from './world/heightfield.js';
import { Trains } from './world/trains.js';
import { Waterfalls } from './world/waterfalls.js';
import { Tunnels } from './world/tunnels.js';
import { Metro } from './world/metro.js';
import { Parking } from './world/parking.js';
import { Transit } from './world/transit.js';
import { StreetSound } from './ui/street-sound.js';
import { LampLight } from './world/lamplight.js';
import { FacadeKit } from './world/facade-kit.js';
import { NYFront } from './world/ny-front.js';
import { Sidewalks } from './world/sidewalks.js';
import { Scans } from './world/scans.js';
import { PlaceLabels } from './ui/placelabels.js';
import { Terrain, NIGHT } from './world/terrain.js';
import { DrapeClient } from './world/drapeclient.js';
import { FarCity } from './world/farcity.js';
import { Breakables, BREAK_YARD } from './world/breakables.js';
import { CAR_MODELS } from './world/cars.js';
import { Debris } from './world/debris.js';
import { Vehicle,SPECS } from './sim/vehicle.js';
import { sweepCar,carImpact } from './sim/car-contact.js';
import { CarInterior } from './world/carinterior.js';
import { Sky } from './world/sky.js';
import { City, FAR, NEAR } from './world/city.js';
import { FloodView } from './world/floodview.js';
import { XrayView } from './world/xrayview.js';
import { FortressView } from './world/fortressview.js';
import { InteriorMode } from './world/interior.js';
import { ArmorColumn } from './world/armor.js';
import { Ruins } from './world/ruins.js'; import { GroundBreak } from './world/ground-break.js'; import { breakPanes } from './world/city.js'; import { bytesFromBase64 } from './data/pack.js'; import { DetailOffer } from './ui/detail-offer.js'; import { SandMap } from './world/sand.js'; import { inAerialCoverage } from './data/drape.js'; import { orthoAt } from './data/ortho-sources.js'; import { wallsAt } from './data/walls.js'; import { noteWater, forgetWater } from './data/aquatic-habitats.js'; import { placeId, wallColour } from './world/citygeo.js'; import { NearPhoto } from './world/near-photo.js';
import { Rocks } from './world/rocks.js';
import { Undergrowth } from './world/undergrowth.js';
import { ElevationStream } from './world/elevation.js';
import { Renderer, QUALITY } from './world/quality.js';
import {ascentLoad} from './core/ascent-load.js';
import {StabilityBudget, STABILITY_LEVELS, PHONE_LEVELS, phonePixelRatio, stabilityPixelRatio} from './core/stability.js';
import { Governor, StartupGraphics } from './core/governor.js';
import { Bolts } from './fx/bolts.js';
import { Arcs } from './sim/arcs.js';
import { Plot } from './sim/plot.js';
import { Market } from './world/market.js';
import { SpeedTest } from './core/speed-test.js';
import { Voice } from './game/voice.js';
import { loadRates } from './data/currency.js';
import { LOCAL } from './data/localmap.js';
import { WorldStream, mergeRoads, mergeRoadsSteps } from './world/stream.js';
import { BakedTiles } from './data/bakedtiles.js';
import { TileClient } from './data/tileclient.js';
import { loadPopulationDensity, pedestrianWeight, pedestrianNeighborhoodLimit } from './data/crowd-population.js';
import { LiveCrowds, censusDensity } from './data/live-crowds.js';
import { CrowdBudget } from './data/crowd-budget.js';
import nationalCensus from './data/local/census-national.json' with {type:'json'};
import localCensus from './data/local/census-starters.json' with {type:'json'};
import { TrafficCounts } from './data/trafficcounts.js';
import { GBTraffic } from './data/gb-traffic.js';
import { estimateTraffic, neighborhoodVehicleLimit } from './data/world-traffic.js';
import { BuildingIndex } from './sim/buildings.js';
import { haversine } from './core/geo.js';
import { InputMap } from './core/input.js';
import { makeFlightState, stepFlight, TIERS } from './hero/flight.js';
import { Avatar, refineBody } from './hero/avatar.js';
import { ChaseCamera } from './hero/chasecam.js';
import { Cine } from './hero/cine.js';
import { Flags } from './world/cloth.js';
import { LAMP } from './world/lamplight.js';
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
import { Director, INCIDENT_TYPES } from './sim/incidents.js';
import { Heroics } from './game/heroics.js';
import { makeIncidentAdapter } from './sim/incident-adapter.js';
import { Reputation, districtLL } from './sim/reputation.js';
import { IncidentMarkers } from './world/markers.js';
import { Weather } from './sim/weather.js';
import {nearbyWeatherReading} from './sim/surface-weather.js';
import { RainView, SnowView } from './world/rain.js';
import { Clouds } from './world/clouds.js';
import { LiveWeather } from './sim/liveweather.js';
import { SEASON } from './world/season.js';
import { CrisisBoard } from './sim/crises.js';
import { LifeSim } from './sim/life.js';
import { Fortress } from './sim/fortress.js';
import { WORKPLACE } from './sim/life.js';
import { GameAudio } from './ui/audio.js';
import { UI } from './ui/ui.js';
import { FrameGuard, errorText } from './core/guard.js';
import { TOUCH, LOW_POWER, LIGHT, PC_FAST, RECOVERY_LIGHT } from './core/device.js';
import { CrashWatch } from './core/crashwatch.js';
import { Space } from './space/space.js';
import { Landmarks } from './world/landmarks.js';
import { Secrets } from './sim/secrets.js';
import { SeaState, flowVector , moonTide, seaLevel } from './sim/seastate.js';
import { Nav } from './sim/nav.js';
import { Training } from './sim/training.js';
import { TouchControls } from './ui/touch.js';
import { mapWaterAt } from './world/water-raster.js';
import { Kits } from './hero/kits.js';
import { Creator } from './ui/creator.js';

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
    this.status = {};this.perfReport=new PerfReport();
  }

  async init(onProgress = () => {}) {
    const { state, notice } = loadFromStorage(this._storage());
    this.state = state; this.notice = notice;
    // The hosted launcher decodes the map while the engine downloads.
    // Standalone files keep their inline sources.
    const startSurvey=globalThis.__MERIDIAN_SURVEY_START__;
    // Optional oceans and census surveys do not compete with the initial
    // engine download or first rendered frame. A saved dive still waits.
    const deferSurvey=!!startSurvey&&state.hero.alt>=0;
    const survey=deferSurvey?new Promise(resolve=>{this._startSurvey=()=>{this._startSurvey=null;resolve(startSurvey());};}):
      startSurvey?startSurvey():globalThis.__MERIDIAN_SURVEY_REQUEST__??Promise.resolve(null);
    const bathymetry = survey.then(d=>loadBathymetry(d?.depth??globalThis.__MERIDIAN_DEPTH__??[])).catch(err=>{console.warn('Survey depths unavailable',err);return new Bathymetry()});
    const population = survey.then(d=>loadPopulationDensity(d?.population??globalThis.__MERIDIAN_POPULATION__)).catch((err) => { console.warn('Population data unavailable', err); return null; });
    this.packs = await loadPacks(undefined, onProgress,{prefetchNyc:haversine(state.hero.lat,state.hero.lon,40.758,-73.9855)<120000||state.world.destroyed?.some(k=>typeof k!=='string'),launchNyc:inNycLaunch(state.hero.lat,state.hero.lon)&&!state.world.destroyed?.some(k=>typeof k!=='string')});
    const fullSurvey=Promise.all([population,bathymetry]);
    // If a slow connection has not delivered optional datasets, an above-
    // ground player need not wait on them. Saved underwater sessions retain
    // their surveyed depth before the first simulation frame.
    const initial=deferSurvey?null:globalThis.__MERIDIAN_HOSTED__&&state.hero.alt>=0
      ?await Promise.race([fullSurvey,new Promise(r=>setTimeout(()=>r(null),180))])
      :await fullSurvey;
    this.populationDensity=initial?.[0]??null;
    this.hf = new HeightField(this.packs.world, this.packs.nyc);
    this.hf.bathymetry=initial?.[1]??new Bathymetry();
    if(!initial)fullSurvey.then(([pop,depth])=>{
      this.populationDensity=pop;this.hf.bathymetry=depth;if(this.elev)this.elev.density=pop;
      if(this._trafficAt)this._trafficAt.n=-1;
      this.terrain?.refreshAll?.();
    });
    this.elev = new ElevationStream({ onTile: (B) => { this.terrain?.invalidate(B); this.stream?.reseat(B); this.farCity?.reground(); } }); this.elev.density = this.populationDensity; // real ground anywhere, when online
    this.hf.stream = this.elev;
    this.clock = new GameClock();
    this.nycOrigin = this.packs.nyc?.header.origin ?? { lat: 40.758, lon: -73.9855 };
    this.frame = this._anchorFrame(state.hero.lat, state.hero.lon);

    onProgress('Starting renderer…');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: (TOUCH || !LOW_POWER) && !reversedDepth(), logarithmicDepthBuffer: !reversedDepth(), reversedDepthBuffer: reversedDepth(), powerPreference: 'high-performance' });
    this.screen = this.renderer.screen = new Screen(this.renderer, LOW_POWER && !TOUCH ? 0 : 4);
    this.renderer.setPixelRatio(1);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 1, 1, 6e6);
    this.sky = new Sky(this.scene);
    this.water = new WaterSurface(this.sky, LOW_POWER);
    this.waterShelf=new WaterShelf(this.scene,this.water,LOW_POWER);
    this.shoreLife=new ShoreLife(this.scene,LOW_POWER);
    this.waterAction = new WaterResponse(); this.water.response=this.waterAction;
    this.underwater=new UnderwaterWorld(this.scene,this.sky,this.frame,LOW_POWER);
    if (!Number.isInteger(state.flags.quality)) state.flags.quality = LOW_POWER ? 0 : 1; // phones start on Low, computers on Medium
    // Desktop starts in fast graphics mode when automatic performance is
    // enabled. The preferred quality is kept in the save and restored only
    // once rendering has headroom. An explicit manual choice always wins.
    const fastStart=!LOW_POWER&&state.flags.autoRes!==false&&state.flags.quality>0;
    this.startGraphics=fastStart?new StartupGraphics(state.flags.quality):null;
    this.gfx = new Renderer(this.renderer, this.scene, this.camera, this.sky, (PC_FAST||fastStart)?0:state.flags.quality);
    if(PC_FAST||fastStart)this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,1)*.72);
    this.gfx.waterTransition=this.underwater.transition;
    this.terrain = new Terrain(this.scene, this.hf, this.frame, this.water);
    this.terrain.drape = new DrapeClient();if(PC_FAST)this.terrain.previewDrape=new DrapeClient(); // paints the real map (roads, towns, land use, water) onto the ground at every distance
    this.terrain.drape.aerial = state.flags.aerial !== false; // US aerial photos underneath, unless switched off in Options
    onProgress('Preparing the map…');
    const groundAt = (x, z) => this.terrain.groundAt(x, z);
    groundAt.geo=(x,z)=>{const {lat,lon}=this.frame.toLL(x,z);return {lon,route:miamiCauseway(lat,lon)};};
    this.buildings = new BuildingIndex();
    this.city = new City(this.scene, this.buildings, groundAt, this.sky.uniforms.uNight, this.water); this.city.onVisibleCell=(rec,first)=>{this.farCity?.nearChanged();if(first)this.suburbs?.changed(rec.b);};this.city.standIns=(b)=>this.suburbs?.pending(b);this.city.onHiddenCell=(rec)=>{this.farCity?.nearChanged();this.suburbs?.changed(rec.b);}; /* stand-ins leave when the real block is drawn, and return when it goes */this.city.frame = this.frame; // local materials use geographic positions
    this.dusable=new DuSableDetail(this.scene,this.sky.uniforms.uNight);
    this.riverwalk=new ChicagoRiverwalk(this.scene);
    this.streetKit=new StreetKit(this.scene,this.sky.uniforms.uNight,{lowPower:LOW_POWER});
    this.highwaySigns=new HighwaySigns(this.scene,this.sky.uniforms.uNight,{low:LOW_POWER});
    this.city.legacyWater = (x, z) => { const {lat,lon} = this.frame.toLL(x,z); return legacyWater(lat,lon,groundAt(x,z)); };
    this.city.hasAerial=(x,z)=>this.terrain.hasAerial(x,z);
    const origin = () => ({ lat: this.frame.lat0, lon: this.frame.lon0 });
    this.city.roofJob = async (x0, z0, S, far) => (await this.terrain.drape.paint({ origin: origin(), x0, z0, S, px: far ? 512 : LOW_POWER ? 1024 : 2048, zoom: 14, photoOnly: true, fast: PC_FAST })).bitmap;
    this.nearPhoto = new NearPhoto((job) => this.terrain.drape.paint({ origin: origin(), zoom: 14, ...job }), (x, z) => { if (!this.city.aerialAt(x, z)) return null; const ll = this.frame.toLL(x, z); return orthoAt(ll.lat, ll.lon) ? 'open' : 'us'; }, { px: LOW_POWER ? 1024 : 2048, low: LOW_POWER });
    this.city.aerialAt = (x, z) => { const d = this.terrain.drape; if (!d?.aerial || d.aerialState === 'fail') return false; const ll = this.frame.toLL(x, z); return !!orthoAt(ll.lat, ll.lon) || inAerialCoverage({ north: ll.lat, south: ll.lat, west: ll.lon, east: ll.lon }); };
    this.baked = this.packs.nyc ? new BakedTiles(this.packs.nyc) : null; // New York works offline and inside the Claude artifact
    this.net = new TileClient(LOW_POWER ? 1 : 2);    // every other place streams from OpenFreeMap when online
    this.net.overture = state.flags.overture !== false; // plus Overture's extra buildings and heights, unless switched off
    // destruction is saved by location; old saves stored baked New York ids, which map across
    const dKeys = (Array.isArray(state.world.destroyed) ? state.world.destroyed : []).map((d) => (typeof d === 'string' ? d : this.baked ? this.baked.keyOfId(d) : d)).filter((d) => d != null);
    state.world.destroyed = [...new Set(dKeys)];
    this.destroyed = new Set(state.world.destroyed);
    this.input = new InputMap(window, this.canvas);
    const p0 = this.heroLocal(), h0 = state.hero;
    this.fs = makeFlightState(p0.x, p0.y, p0.z, h0.yaw || 0);
    this.fs.mode = h0.mode === 'ground' ? 'ground' : 'fly'; this.fs.tier = Math.min(TIERS.length - 1, Math.max(0, h0.tier | 0));
    this.aim = { yaw: this.fs.yaw, pitch: -0.12 };
    this.avatar = new Avatar(this.scene, (x, z) => this.terrain.groundAt(x, z)); this.avatar.buildings = this.buildings;
    this.chase = new ChaseCamera(this.camera); this.cine = new Cine(this);
    const self = this;
    this.env = {
      under:()=>!!this.tunnels?.inside,
      coastalAt:(x,z)=>this.tunnels?.inside?null:this.coastal?.at(x,z),
      roadWet:()=>this.weather?.wet??0,
      roadSurface:(x,z)=>{const ll=this.frame.toLL(x,z);return this.weather?.surfaceAt(ll.lat,ll.lon);},
      windAt:(x,y,z)=>{
        const a=this.weather?.wind;if(!a)return {x:0,z:0};
        const t=this.clock.t*.57, gust=1+.14*Math.sin(t+x*.010+z*.008)+.075*Math.sin(t*1.9-z*.028);
        const exposure=.72+.28*Math.min(1,Math.max(0,y)/38);
        return {x:a.x*gust*exposure,z:a.z*gust*exposure};
      },
      oceanBed: (x,z) => { const ll = this.frame.toLL(x,z);return this.hf.oceanBed(ll.lat,ll.lon) },
      drawnAt:(x,z)=>this.terrain.scenerySurfaceAt(x,z), seaPaintAt:(x,z)=>this.terrain.seaPaintAt(x,z),
      waterColumn:(x,z)=>{
        if(this.tunnels?.inside)return null; // dry inside a tunnel, whatever is overhead
        const ll=this.frame.toLL(x,z);
        const survey=this.hf.bathymetry.fresh(ll.lat,ll.lon);
        // Inland mapped water is drawn on the triangulated near terrain.
        // Match that exact surface in physics and the close-detail water mesh;
        // sampling the finer analytic DEM instead exposed land through ponds.
        const drawnGround=(x,z)=>this.terrain.surfaceAt(x,z);
        const lookup=()=>mappedColumn(this.stream?.tileAt(ll.lat,ll.lon)??[],x,z,drawnGround,this.city.legacyWater);
        const riverMap=survey?.type==='river'?lookup():null;
        const tidalChannel=survey?.id==='columbia-lower'&&riverMap?.type==='sea'; // the map codes this tidal reach as ocean
        if(survey&&(survey.type!=='river'||riverMap?.type==='river'||tidalChannel)){
          // Depth is referenced to the dataset. Keep its water surface aligned
          // to the game map; it is not a live lake stage or tide.
          const surface=groundAt(x,z)+.19;
          return {type:survey.type,surface,bed:surface-survey.depth,
            source:survey.label,flow:riverMap?.flow};
        }
        const ocean=this.hf.oceanColumn(ll.lat,ll.lon);
        if(ocean){const t=ocean.type==='sea'?TIDE.value:0;return !t?ocean:ocean.bed>t-.05?null:{...ocean,surface:t};} // the tide; a bed it has left is dry ground
        const mapped=riverMap??lookup();
        const nominalRiver=mapped?.type==='river'?chicagoRiverLevel(ll.lat,ll.lon):null;
        if(nominalRiver!=null)return {...mapped,surface:nominalRiver,bed:nominalRiver-(mapped.surface-mapped.bed)};
        return mapped;
      },
      waterDrift: () => { const c=this.seaState?.now?.current,q=c?flowVector(c.v,c.to):[0,0]; return [(this.weather?.wind.x*.048||0)+q[0],(this.weather?.wind.z*.048||0)+q[1]]; }, // the wind, and the real current where the sea has one
      groundAt: (x, z) => this.tunnels?.floorAt(x, z) ?? this.tunnels?.cutAt(x, z) ?? this._shoreGround(x, z), heroDeckAt:(...p)=>this.tunnels?.inside?null:rescueDeckAt(this._bridgeSite,...p)??dusableWalkAt(this.dusable?.layout,...p)??riverwalkFloor(this.riverwalk?.rows,...p)??this._deck(...p), roadDeckAt: (...p) => this.tunnels?.inside ? null : this.traffic?.deckAt(...p), buildings: this.buildings, get buildingsActive() { return !self.tunnels?.inside; },
      wallResist: (i) => wallResistance(this.buildings.top[i] - this.buildings.base[i], footprintArea(this.buildings, i)),
      holeAt: (x, y, z) => this.city.holeAt(x, y, z), // a hole you already made: fly back through it freely
    };
    this.city.riverSurfaceAt=(x,z)=>{const ll=this.frame.toLL(x,z);return chicagoRiverLevel(ll.lat,ll.lon);};
    this.city.bridgeBedAt=(x,z)=>this.env.waterColumn(x,z)?.bed;
    this.coastal=new CoastalResponse(groundAt,(x,z)=>this.env.oceanBed(x,z)!=null,LOW_POWER?41:51);
    this.coastalView=new CoastalView(this.scene,this.sky.uniforms.uNight);
    this.wildlife = new Wildlife(this.scene, this.frame, {
      groundAt, isLand: (lat,lon) => this.hf.isLand(lat,lon),
      clear: (x,y,z) => this.buildings.containsAt(x,y,z) < 0,
      cap: LOW_POWER ? 3 : 5,
    });
    this.aviation = new Aviation(this.scene, this.frame);
    this.shipping = new ShippingView(this.scene, this.frame, this.water);
    this.marine = new MarineView(this.scene,this.frame,(lat,lon)=>this.hf.isLand(lat,lon),LOW_POWER);
    this.impacts = []; // hero impact events from this frame
    this.bus = createBus();
    this.fx = new Particles(this.scene); this.blasts = new Blasts(this.scene, this.fx, { low: LOW_POWER, groundAt: (x, z) => this.terrain.surfaceAt?.(x, z) ?? this.terrain.groundAt(x, z) }); this.fx.onBoom = (p, n, s) => { this.blasts.fire(p, n, s); this.online?.boom(p, n, s); }; this.fx.uniforms.uMaxPx.value = LOW_POWER ? 240 : 520; this.gfx.shocks = this.blasts.shocks; this.ny = new NYLots(this); this.groundShade = new GroundShade(this); this.cityShade = new CityShade(this); this.grass = new Grass(this, { low: LOW_POWER, light: LIGHT && TOUCH }); this.bolts = new Bolts(this.scene); this.beam = new Beam(this.scene);
    this.physics = new Physics(this.env, (e) => this.powers.onImpact(e));
    const keyOf = (i) => { const k = this.stream.keyOf(i)??this.airportTerminals?.keyOf(i)??this.japan?.keyOf(i); if (k) this.destroyed.add(k); return k; };
    const fallen = makeCollapseHandler({ state, index: this.buildings, city: this.city, physics: this.physics, fx: this.fx, bus: this.bus, keyOf, blameless: () => !!this.online?.quiet, debris: () => this.debris, onUnsupported: (j, info) => this.damage.collapse(j, [info.x, this.buildings.bot[j], info.z], info.push) }); this.damage = new DamageModel(this.buildings, (info) => { if (!this.bridges?.broke(info)) fallen(info); });
    this.debris = new Debris({ scene: this.scene, index: this.buildings, groundAt, damage: this.damage, physics: this.physics, fx: this.fx, bus: this.bus, peds: () => this.traffic?.peds || [] }); this.debris.wallRgb = (i, h) => { const I = this.buildings, ll = this.frame.toLL((I.bb[4 * i] + I.bb[4 * i + 2]) / 2, (I.bb[4 * i + 1] + I.bb[4 * i + 3]) / 2); const id = placeId(I, i, this.frame); return wallColour(I, i, id, h, I.architecture?.get(i), null, id, wallsAt(ll.lat, ll.lon)); }; // rubble matches the wall it came from
    this.pits = new GroundBreak(this.scene, { groundAt, low: LOW_POWER, fx: this.fx, wet: (x, z) => groundAt(x, z) < 0.3 || !!this.env.waterColumn?.(x, z) || !!this.tunnels?.cutAt?.(x, z) });
    this.ruins = this.debris.ruins = new Ruins({ modelOf: (i) => this.landmarks?.modelOf(i) ?? null, scene: this.scene, city: this.city, index: this.buildings, groundAt: (x, z) => groundAt(x, z) - this.pits.dent(x, z), damage: this.damage, physics: this.physics, fx: this.fx, bus: this.bus, low: LOW_POWER, water: (x, z) => this.env.waterColumn?.(x, z) ?? null, dents: () => this.pits.version, dent: (p, R) => this.pits.hit(p[0], p[2], R), crush: (b) => this.debris._crushBodies(b), glass: (p, r) => { breakPanes(p, r); this._shards(p, r); }, boom: (p, E) => this.bus.emit('ruin:land', { pos: p, energy: E }) });
    { const hurt = this.damage.damage.bind(this.damage); this.damage.damage = (i, amount, pt = null, o = null) => { const r = hurt(i, amount, pt, o); if (pt && amount >= 45 && !this.ruins._busy && this.buildings.alive[i] && !this.bridges?.owns(i)) this.ruins.tunnel(i, pt, Math.max(1, Math.min(6, Math.cbrt(amount) * 0.42)), o?.push ?? [0, 0, 0]); return r; }; } // whatever hits a building hard leaves its mark in it, whoever did it
    this.bus.on('hero:impact', (e) => { const p = e.point; if (p && e.energy >= 600 && e.kind !== 'ground' && p[1] - groundAt(p[0], p[2]) < 7) this.pits.hit(p[0], p[2], 2.6); }); // a fist into the street
    this.env.looseRay = (o, d, r) => this.ruins.ray(o, d, r); this.env.sear = (o, d, hit, dt, r) => this.ruins.beam(o, d, hit && hit.kind === 'building' && this.bridges?.owns(hit.id) ? { ...hit, kind: 'bridge' } : hit, dt, r);
    this.debris.world.env.windAt=this.env.windAt;this.debris.world.env.coastalAt=this.env.coastalAt;
    this._liftHooks = { brace: (fs) => this.bridges?.brace(fs) ?? false, weld: (eye, dir, n) => this.bridges?.weld(eye, dir, n) ?? null, // the grab power reaches for a building when no car or person is in reach
      lift: (eye, dir) => {
        const hit = this.buildings.raycast(eye[0], eye[1], eye[2], eye[0] + dir[0] * 160, eye[1] + dir[1] * 160, eye[2] + dir[2] * 160, this.fs.phasing);
        if (!hit) return null;
        if (this.bridges?.owns(hit.i)) { this.ui?.toast('That bridge is anchored to the ground. Break it first.', 3); return null; }
        const i = hit.i, h = this.buildings.top[i] - this.buildings.bot[i], mass = footprintArea(this.buildings, i) * h * 250, limit = Debris.liftLimit(Math.min(100, this.state.hero.energy)) * (this.heroics?.growth.mul('strength') ?? 1) * (this.powers?.kit?.strength ?? 1);
        const t = (kg) => (kg >= 1e6 ? `${Math.round(kg / 1e6).toLocaleString()},000 tonnes` : `${Math.round(kg / 1000).toLocaleString()} tonnes`);
        if (mass > limit) { this.ui?.toast(`Too heavy: about ${t(mass)}. You can lift ${t(limit)} right now.`, 3); return null; }
        const piece = this.debris.lift(i);
        if (!piece) { this.ui?.toast('Couldn’t safely lift that building. Try another one.', 3); return null; }
        this.buildings.kill(i); this.city.hide(i); this.city._dropInterior(i);
        const key = this.stream.keyOf(i)??this.japan?.keyOf(i), d = this.state.world.destroyed || (this.state.world.destroyed = []); if (key != null && !d.includes(key)) d.push(key);
        this.fx.emit('dust', [piece.box.p[0], this.buildings.bot[i] + 2, piece.box.p[2]], 50, [0, 4, 0], Math.max(10, piece.box.r * 0.6));
        this.ui?.toast(`Lifted a ${t(mass)} building. Q to throw it.`, 3);
        this.bus.emit('collateral', { by: 'hero', pos: piece.box.p, weight: Math.min(6, 1 + mass / 5e7) });
        return piece;
      },
      carry: (target, dt) => this.debris.carry(target, dt), throw: (vel) => this.debris.throwHeld(vel), drop: () => this.debris.drop(),
    };
    this.stream = new WorldStream({
      frame: this.frame, index: this.buildings, city: this.city, groundAt, elev: this.elev, baked: this.baked, net: this.net, destroyed: this.destroyed, radius: FAR + 600,maxInflight:PC_FAST?3:4,
      detailTileLimit:LIGHT?1250:LOW_POWER?2600:7000,detailResidentLimit:LIGHT?3600:LOW_POWER?9000:42000,
      onDropped: (r) => { if (r.blk) this.damage.forget(r.blk.start, r.blk.n); for(const q of [r.extra,r.est])if(q)this.damage.forget(q.blk.start,q.blk.n); this.farCity?.nearChanged();this.suburbs?.changed(r.b);this.japan?.changed(); },
      onLoaded: (r) => { this.farCity?.nearChanged();this.suburbs?.changed(r.b);this.japan?.changed(); if (r.tile.arrays.r_flag?.includes(1)) for (const d of carves(chainBridges(r.tile.arrays), this.frame, this.hf)) this.hf.addCarve(...d); this._coastTile(r); },
      onRoadDetail: () => { if(this._trafficAt)this._trafficAt.n=-1; },
      bakedBox: this.packs.nycLater ? { minLat: 40.65, maxLat: 40.88, minLon: -74.05, maxLon: -73.88 } : null, // hold New York tiles until its pack arrives, so keys stay consistent
    });
    // the street map decides where the sea is (world/water-raster.js), so low coasts are not drawn under water
    if(PC_FAST)this.terrain.localMap=(x0,z0,S)=>this.stream.near(x0+S/2,z0+S/2,S/2).filter(r=>r.b.x0<x0+S&&r.b.x1>x0&&r.b.z0<z0+S&&r.b.z1>z0);
    this.hf.mapWater = (lat, lon) => { const recs = this.stream.tileAt(lat, lon); if (!recs.length) return null; const p = this.frame.toLocal(lat, lon); return mapWaterAt(recs, p.x, p.z); };
    // low-detail skyline beyond the detailed city (scenery only), hidden tile by tile as the detailed city arrives
    this.farCity = new FarCity({ scene: this.scene, client: this.terrain.drape, frame: this.frame, groundAt, nearReady: (key) => !!this.city.recs.get(key)?.cell?.bMesh });
    if(this.packs.launchLater)this.packs.launchLater.then(launch=>{
      if(!launch||this.packs.nyc)return;
      this.hf.nh=launch.header;this.hf.ne=launch.elev;
      const b=launch.header.bbox;this.terrain.invalidate({north:b.maxLat,south:b.minLat,west:b.minLon,east:b.maxLon});
      this.stream.installLaunch(launch.tile);
    }).catch(()=>{});
    if(this.packs.nycLater)this._requestNyc();
    this.powers = new Powers({ state, buildings: this.buildings, damage: this.damage, physics: this.physics, fx: this.fx, beam: this.beam, bus: this.bus, groundAt: this.env.groundAt, env: this.env });
    this.powers.hooks = this._liftHooks;
    this._trafficRng = mulberry32((state.seed ^ 0x51ed) >>> 0);
    this.liveCrowds = new LiveCrowds({seed:localCensus.rows,storage:this._storage()});
    this.crowdBudget = new CrowdBudget({mobile:TOUCH,light:LIGHT,performance:PC_FAST});
    this._crowdV=-1; this._gbV=-1; this.gbTraffic=new GBTraffic({storage:this._storage()}); this.counts = new TrafficCounts(); this._countsT = 0; this._countsV = -1; // real daily traffic (FHWA HPMS) for the streets around you, when online
    this.traffic = this._newTraffic(mergeRoads([], () => null));
    this.crowd = new CrowdView(this.scene, this.traffic, this.physics, this.bus, this.fx); this.crowd.env = this.env;
    this.breakables=new Breakables(this,LOW_POWER);
    this.crowd.breakables=this.breakables;
    this.env.castFoliage=(o,d,r)=>this.breakables.cast(o,d,r);
    this.env.heatFoliage=(p,q,x,z)=>this.breakables.hitPlant(p,q,x,z);
    this.bus.on('building:collapsed',e=>this.breakables.queue([e.x,e.base+1,e.z],Math.min(46,15+e.h*.35),Math.min(28,10+e.h*.23)));
    setTimeout(() => this.ruins.start(async () => { const b = globalThis.__MERIDIAN_RAPIER__; if (b) return bytesFromBase64(b); const r = await fetch(new URL('phys/rapier.bin', globalThis.__MERIDIAN_BASE__ ?? document.baseURI)); if (!r.ok) throw Error('physics ' + r.status); return new Uint8Array(await r.arrayBuffer()); }).then(() => this._rehearse()), navigator.webdriver ? 0 : 2500); // the physics engine comes in quietly after the picture
    this.gfx.envTargets.push(this.crowd.carMat,this.crowd.trimMat, this.debris.glassMat); if (this.gfx.level === 0) for (const m of this.gfx.envTargets) { m.userData.metal = m.metalness; m.metalness = Math.min(0.12, m.metalness); } this.gfx.envT = 5; // let the first view render before baking reflections
    this._trafficAt = { x: 1e12, z: 1e12, n: -1, t: -1e9 };
    this.rng = mulberry32((state.seed ^ 0xa17c) >>> 0);
    this.rep = new Reputation(state.rep); this.news = [];
    this.director = new Director({ state, bus: this.bus, rng: this.rng, adapter: makeIncidentAdapter(this), toLocal: (lat, lon) => this.frame.toLocal(lat, lon), toLL: (x, z) => this.frame.toLL(x, z) });
    this.director.nextSpawn = 25; // let the player look around before the first emergency
    this.floodView = new FloodView(this.scene, { groundAt, night: this.sky.uniforms.uNight }); // water for burst mains and storm surges
    this.xrayView = new XrayView(this.scene, this.buildings); // the people inside, seen through walls
    this.markers = new IncidentMarkers(this.scene, this.director);
    this.weather = new Weather(this.rng,'clear',state.world.weatherSurface); this.rain = new RainView(this.scene); this._grey = new THREE.Color();
    this.snowView = new SnowView(this.scene); this.clouds = new Clouds(this.scene, this.rng);
    this.liveWeather = new LiveWeather(); this.weather.useLive = !state.flags?.simWeather; this._white = new THREE.Color(0.86, 0.88, 0.9);
    this.crises = new CrisisBoard(state.world, this.rng, this.packs.world.header.countries, this.rep);
    this.life = new LifeSim(state.life, this.rng); this.fortress = new Fortress(state.fortress);
    if (state.life.civilian) this.avatar.setCivilian(true);
    this.bus.on('incident:start', ({ incident: i }) => { if (i.type === 'storm') this.weather.force('storm', 200); }); // a storm surge brings the storm
    this.bus.on('incident:end', ({ incident: i }) => { if (i.saved > 0) { this.fortress.gather(i.saved); this.life.noticed(Math.ceil(i.saved / 4)); } this.fortress.record({ type: i.type, place: i.place, saved: i.saved, lost: i.lost, at: Date.now() }); });
    this.fortressView = new FortressView(this.scene); // the base itself, once founded
    this.interior = new InteriorMode(this.scene, this.buildings); // walk inside buildings, storey by storey
    this.armor = new ArmorColumn({ scene: this.scene, physics: this.physics, buildings: this.buildings, damage: this.damage, fx: this.fx, bus: this.bus, groundAt }); // runaway armor columns
    this.areaNet = new TileClient(1); this.suburbs = new Suburbs(this, this.areaNet, { low: LOW_POWER, light: LIGHT }); this.forest = new Forest(this, { low: LOW_POWER, light: LIGHT }); this.undergrowth = new Undergrowth(this, { low: LOW_POWER, light: LIGHT }); this.rocks = new Rocks(this, { low: LOW_POWER, light: LIGHT }); // the land between the cities
    Object.assign(this.stream, { detailReach: LIGHT ? 325 : LOW_POWER ? 1100 : 2600, detailParallel: LOW_POWER ? 1 : 2, onDetail: (r) => { this.suburbs.changed(r.b); this.japan.changed(); } });
    this.seaWall = new SeaWall(this);
    this.japan = new Japan(this, this.areaNet, { low: LOW_POWER, light: LIGHT && TOUCH }); // Japan's surveyed building shapes
    this.ocean = new OceanLife(this.scene, { low: LOW_POWER, light: LIGHT }); this.ocean.reset(this.frame); this.ocean.drawn = (x, z) => (this.terrain.group.visible ? this.terrain.surfaceAt(x, z) : NaN);
    this.seaCities = new SeaCities(this, { low: LOW_POWER }); // Atlantis, and the ocean hero's own city
    this.voice = new Voice(this); this.speedTest = new SpeedTest(this); this.town = new TownLife(this); // shops, signs, traffic lights, people and their days
    this.audio = new GameAudio(this); this.streetSound = new StreetSound(this.audio); this.audio.restoreCatalog?.();
    const pushNews = (text) => { this.news.unshift({ t: this.clock.t, text }); if (this.news.length > 8) this.news.length = 8; };
    this.bus.on('incident:start', ({ incident: i }) => pushNews(i.type==='bridge' ? 'CHICAGO DISPATCH: Four people stranded on DuSable Bridge.' : i.tier && i.tier !== 3 && i.tier !== 4 ? `${i.tier <= 2 ? 'POLICE BLOTTER' : 'BREAKING'}: ${(INCIDENT_TYPES[i.type]?.label || 'trouble').toLowerCase()} ${nearPlace(i.place)}` : `BREAKING: ${i.type === 'armored' ? 'armored truck on the run' : i.type === 'villain' ? 'machine rampaging' : i.type === 'hostage' ? 'hostage situation' : i.type === 'storm' ? 'storm surge' : i.type === 'flood' ? 'water main burst' : i.type === 'crash' ? 'multi-car pileup' : i.type === 'collapse' ? 'building failing' : 'tower on fire'} ${nearPlace(i.place)}`));
    this.bus.on('incident:end', ({ headline }) => pushNews(headline));
    this.bus.on('bridge:saved', (e) => { this.rep.record({ kind: 'rescue', district: dist(e.pos[0], e.pos[2]), weight: Math.min(12, 3 + e.metres / 60), t: this.clock.t }); pushNews(`${e.name || 'Bridge'} held up by hand and welded back. Everyone walked off.`); this.heroics?.growth.add('strength', 60); });
    this.bus.on('train:derailed', (e) => { pushNews(`A ${e.name} has come off the rails with ${e.aboard} aboard. The line is closed while crews clear it.`); this.traffic.panic(e.pos, 160); });
    this.bus.on('bridge:broken', (e) => pushNews(`${e.name || 'A bridge'} is down: ${e.metres} metres lost. Crews are on their way.`)); this.bus.on('bridge:repaired', (e) => pushNews(`${e.name || 'Bridge'} reopens after repairs.`));
    this.bus.on('incident:rep', (e) => this.rep.record({ ...e, t: this.clock.t }));
    const dist = (x, z) => { const ll = this.frame.toLL(x, z); return districtLL(ll.lat, ll.lon); };
    this.districtAt = dist;
    this.bus.on('collateral', (e) => { if (e.by !== 'incident' && e.pos) this.rep.record({ kind: 'collateral', district: dist(e.pos[0], e.pos[2]), weight: Math.max(0.5, e.civilians || 0), t: this.clock.t }); });
    this.bus.on('building:collapsed', (i) => {
      this.traffic.panic([i.x, 0, i.z], 240);
      if (!this.online?.quiet && !this.director.ownsBuilding(i.id)) this.rep.record({ kind: 'collateral', district: dist(i.x, i.z), weight: Math.min(6, Math.max(1, i.h / 18)), t: this.clock.t });
    });
    this.bus.on('hero:impact', (e) => this.traffic.panic(e.point, 100));
    this.bus.on('power:throw', ({ body }) => this.traffic.panic([body.x, 0, body.z], 70));
    this.bus.on('power:grab', ({ body }) => { const c = body.data?.agent?.car; if (c) this.ui?.toast(`Grabbed a ${carName(c.model)}`, 2.5); });
    this.clock.scale = state.flags?.fastDay ? 30 : 1; // the clock always starts at the real current time; the save keeps only the speed choice
    this._saveT = 0;
    addEventListener('visibilitychange', () => { if (document.hidden) this.save(); });
    addEventListener('pagehide', () => this.save());
    this.heroics = new Heroics(this); this.systems.push(this.heroics); // the crime ladder, villains, wellbeing, restraint, solar power, story
    this.online = new Online(this); this.systems.push(this.online); { const av = this.avatar, act = av.act.bind(av); av.act = (n) => { act(n); this.online.act(n); }; } // other players' heroes (net/online.js)
    this.space = new Space(this); // past the atmosphere: the real solar system (space/)
    this.streetKit.painted = false; this.lampLight = new LampLight(this); this.facadeKit = new FacadeKit(this, { low: LOW_POWER }); this.flags3 = new Flags(this, LOW_POWER ? { n: 2, R: 110 } : {}); this._filmHooks(); this.scans = new Scans(this.renderer); this.sidewalks = new Sidewalks(this, { low: LOW_POWER }); this.nyFront = new NYFront(this, { low: LOW_POWER }); this.trains = new Trains(this, { low: LOW_POWER }); this.tunnels = new Tunnels(this, { low: LOW_POWER }); this.metro = new Metro(this, { low: LOW_POWER }); this.parking = new Parking(this, { low: LOW_POWER }); this.transit = new Transit(this, { low: LOW_POWER }); this.bus.on('train:saved', (e) => { this.rep.record({ kind: 'rescue', district: dist(e.pos[0], e.pos[2]), weight: 7, t: this.clock.t }); pushNews('Runaway train stopped by hand. Nobody hurt.'); this.heroics?.growth.add('strength', 70); }); this.bus.on('train:lost', () => { this.rep.record({ kind: 'miss', district: dist(this.fs.x, this.fs.z), weight: 3, t: this.clock.t }); pushNews('A runaway train has derailed outside the station.'); });
    this.bridges = new BridgeBreak(this); this.landmarks = new Landmarks(this); this.waterfalls = new Waterfalls(this); this.airportTerminals=new AirportTerminals(this); // famous landmarks you can break (world/landmarks.js)
    this.training = new Training(this); // each hero's guided first outing (sim/training.js)
    this.plot = new Plot(this); this.market = new Market(this, { low: LOW_POWER }); if (!LOCAL && !navigator.webdriver) setTimeout(() => loadRates(), 15000); // today's exchange rates, once the map is in
    this.arcs = new Arcs(this); // story missions across real cities, one per villain (sim/arcs.js)
    this.nav = new Nav(this); // fly to any real place along the great circle (sim/nav.js)
    this.seaState = new SeaState(); // real wave height and direction (sim/seastate.js)
    this.secrets = new Secrets(this); // hidden places with a piece of the story (sim/secrets.js)
    this.ui = new UI(this);
    if (TOUCH) this.touch = new TouchControls(this);
    this.kits = new Kits(this); this.kits.apply(this.state.character); // the hero type you created (hero/archetypes.js)
    this.creator = new Creator(this);
    this.input.setBinds(this.state.flags.keys || {}); document.body.classList.toggle('mbig', !!this.state.flags.bigText); // your keys and text size
    { const st = document.createElement('style'); st.textContent = 'body.mbig #mhud{font-size:125%}body.mbig #mhud .box{font-size:115%}body.mbig .mov{font-size:17px}'; document.head.append(st); }
    this.crashWatch = new CrashWatch(this); // notices if the last session closed without warning, and switches on lighter mode
    if (this.notice) setTimeout(() => this.ui?.toast(this.notice, 9), 500);
    { const n = this.crashWatch.notice(); if (n) setTimeout(() => this.ui?.toast(n, 9), 2500); }
    { const q = new URLSearchParams(location.search); if (q.has('creator') || (!this.state.character.created && !navigator.webdriver && !q.has('nocreator'))) this.creator.show(); } // first start: make your hero (skipped by automated tests)
    const stabilityOpt=new URLSearchParams(location.search).get('stability');
    const stableEnabled=stabilityOpt==='1'||stabilityOpt!=='0'&&!navigator.webdriver;
    this.stability=new StabilityBudget({phone:TOUCH,enabled:stableEnabled,low:stableEnabled&&LOW_POWER,recovery:stableEnabled&&RECOVERY_LIGHT});
    if(stableEnabled)this._applyStability();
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
    if(dNyc<120000&&!this.packs.nyc)this._requestNyc();
  }
  /** Switch to a new local frame and carry the hero across. Everything stored in old-frame coordinates is dropped. */
  _applyFrame(next) {
    const h = this.state.hero, p = next.toLocal(h.lat, h.lon);
    this.frame = next; this.nearPhoto?.clear(); this.sandMap?.clear(); forgetWater(); this.fs.x = p.x; this.fs.z = p.z;
    this.elev.cancelPending();
    this.terrain.setFrame(next); this.waterAction?.reset();this.coastal?.reset();this.coastalView?.reset();this.weather?.cancelFront();this.underwater?.reset(next);this.waterShelf?.reset();this.shoreLife?.reset();this.breakables?.reset(); this.wildlife?.reset(next); this.city.frame = next; this.aviation?.reset(next); this.shipping?.reset(next); this.marine?.reset(next);
    this.streetKit?.reset();this.highwaySigns?.reset();this.town?.reset(this.frame);this.suburbs?.reset(this.frame);this.japan?.reset();this.seaWall?.reset();this.seaCities?.reset();this.bridges?.reset();this.waterfalls?.reset();this.trains?.reset();this.tunnels?.reset();this.metro?.reset();this.parking?.reset();this.transit?.reset();this.market?.reset();this.lampLight?.reset();this.facadeKit?.reset();this.forest?.reset();this.rocks?.reset();this.undergrowth?.reset();this.ocean?.reset(this.frame);this.dusable?.reset();this.riverwalk?.reset();this.landmarks?.reset();this.airportTerminals?.reset();
    this.stream.reset(next); this.farCity.reset(next); this.debris.clear(); this.ruins?.clear(); this.pits?.clear(); if (this.driving) { this.driving = null; this.avatar.root && (this.avatar.root.visible = true); } this.interior?.leave(); this.buildings.clear(); this.city.clear(); this.damage.clear(); this.fs.phasing = -1; // tiles reload in the new frame
    this._trafficAt.n = -1; this._trafficAt.x = 1e12; this._trafficAt.t=-Infinity;
    this.avatar.reset(); this.blasts?.reset(); this.online?.reframe(); this.cityShade?.reset?.(); this.flags3?.reset(); if (this.cine) this.cine.shot = null; this.grass?.reset(); this.sidewalks?.reset(); this.nyFront?.reset(); this.chase.reset();
    this._chicagoRun=null;this._bridgeSite=null;
    this.director.reset(); // incident actors live in the old frame's coordinates, so they end here
    this.powers.held=null;this.powers.heldBuilding=null;
    this.physics.bodies.length = 0; this.fx.age.fill(1e9); // bodies and particles live in the old frame's coordinates
    this.traffic.cars.length = 0; this.traffic.peds.length = 0;
    if(PC_FAST){this._roadJob=null;this._trafficDataJob=null;this.traffic=this._newTraffic(mergeRoads([],()=>null));this.crowd.traffic=this.traffic;}
  }
  /** Fast travel: put the hero above (lat, lon) and load the ground there. */
  teleport(lat, lon, alt = 700) {
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return false;
    // Fast travel is an explicit player choice. Never continue a prior
    // autopilot from the new city or keep tracking a discarded local incident.
    this.nav?.stopAuto?.(); this.nav?.clear?.('travel');
    if (this.ui) this.ui.trackedRescue = null;
    const h = this.state.hero, ground = Math.max(0, this.hf.heightAt(lat, lon)); // alt is above the ground: Denver is 1.6 km up
    h.lat = lat; h.lon = lon; h.alt = ground + alt;
    this.fs.y = h.alt; this.fs.depth=0; this.fs.vx = this.fs.vy = this.fs.vz = 0; this.fs.mode = 'fly';
    this._applyFrame(this._anchorFrame(lat, lon));
    if(this._nearNyc())this._requestNyc();
    if(this.ui){this.ui.placeT=0;this.ui._wxT=0;}
    this.elev.update(lat, lon); this.terrain.prime(this.fs.x, this.fs.z); // fill detail within the normal per-frame budget
    this.save(); return true;
  }
  startChicagoRun() {
    if(this.state.life.civilian||this.kits?.a?.move&&this.kits.a.move!=='fly')return false;
    const r=CHICAGO_RUN;
    this.teleport(...r.start,r.startAlt);
    this._chicagoRun={wait:18,again:0};
    this.fs.tier=0;this.fs.yaw=this.aim.yaw=this.state.hero.yaw=1.17;this.aim.pitch=-.10;
    this.ui?.toast('Chicago Dispatch · Loading the river crossing…',4);
    return true;
  }
  _tickChicagoRun(dt){
    const r=this._chicagoRun;
    if(!r)return false;
    if(r.id!=null){
      const call=this.director.active().find(i=>i.id===r.id);
      if(call&&(call.status==='open'||(call.after??0)<7))return true;
      this._chicagoRun=null;
      return false;
    }
    r.again-=dt;r.wait-=dt;
    if(r.again>0)return true;
    r.again=.5;
    const p=CHICAGO_RUN.target;
    const call=this.director.spawn('bridge',...p);
    if(call){
      r.id=call.id;this._bridgeSite=this.director.siteOf(call.id);
      this.ui.trackedRescue=call.id;
      this.ui.toast('Dispatch: four people stranded on DuSable Bridge. Follow the river east.',6);
    }else if(r.wait<=0){
      this._chicagoRun=null;
      this.ui.toast('Couldn’t load the Chicago bridge. Reopen Rescue Dispatch to retry.',5);
    }
    return !!this._chicagoRun;
  }
  startBreakYard() {
    this.teleport(BREAK_YARD.lat,BREAK_YARD.lon,5.4);
    const f=this.fs;
    this.fs.y=this.env.groundAt(f.x,f.z)+5.4;
    this.fs.yaw=this.aim.yaw=this.state.hero.yaw=0;this.aim.pitch=-.22;
    this.clock.lon=this.state.hero.lon;this.clock.setLocalHour(13);
    this.breakables.seedYard(f.x,f.z);
    for(const [i,dx,dz,model] of [[1,-3.4,-13.2,'sedan'],[2,7.7,-14.5,'pickup'],[3,-4.8,-22.4,'suv']]){
      const x=f.x+dx,z=f.z+dz,y=this.env.groundAt(x,z)+.75;
      this.traffic.cars.push({id:-i,x,y,z,hx:0,hz:-1,kind:'car',speed:0,occupants:0,deadT:0,yard:true,base:0,target:0,stopT:1e9,v:0,detached:false,car:{model:CAR_MODELS.find(q=>q.id===model),paint:[0xd65c36,0x2c7eb6,0xe6b353][i-1]}});
    }
  }
  /** Anchor the local frame exactly on the New York pack when near it so baked city coordinates line up. */
  _anchorFrame(lat, lon) {
    return haversine(lat, lon, this.nycOrigin.lat, this.nycOrigin.lon) < 120000 ? new Frame(this.nycOrigin.lat, this.nycOrigin.lon) : new Frame(lat, lon);
  }

  /** 0..1: how much of a downtown this is, from the heights of the buildings around you. */
  _downtown(x, z) {
    const n = performance.now(); if (this._tallAt && n - this._tallAt < 2000) return this._tall; this._tallAt = n;
    const I = this.buildings, h = []; I.queryRadius(x, z, 130, (i) => { if (I.alive[i]) h.push(I.top[i] - I.base[i]); });
    h.sort((a, b) => b - a); const m = h.slice(0, Math.max(6, h.length >> 1)).reduce((a, b) => a + b, 0) / Math.max(6, h.length >> 1);
    return this._tall = Math.max(0, Math.min(1, (m - 26) / 16));
  }
  _resolution(scale=this._resScale??.72){
    this._resScale=scale;
    const ratio=TOUCH?phonePixelRatio(innerWidth,innerHeight,devicePixelRatio,scale,this.stability?.tier??0):stabilityPixelRatio(innerWidth,innerHeight,devicePixelRatio,this.gfx.q.ratio,scale,this.stability?.tier??0);
    if(Math.abs(this.renderer.getPixelRatio()-ratio)>.005){this.renderer.setPixelRatio(ratio);this.gfx.resize();}
  }
  _applyStability(){
    const tier=this.stability.tier,q=(TOUCH?PHONE_LEVELS:STABILITY_LEVELS)[tier];
    this.scans?.ease(tier);
    this.city.stabilityTier=tier;this.city.nearRadius=tier?Math.min(NEAR,q.near):NEAR;this.city.farRadius=tier?Math.min(FAR,q.far):FAR;
    this.terrain.stabilityTier=tier;this.farCity.stabilityTier=tier;this.farCity.deferNew=tier>=2;
    this.stream.radius=tier?Math.min(FAR+600,q.stream):FAR+600;this.stream.retentionMargin=q.margin;this.stream.maxInflight=tier?q.inflight:PC_FAST?3:4;this.stream.deferDetail=tier>=2;
    this.city.meshWorker.maxPending=tier?1:2;
    this.crowd.modelBuildBudget=tier?1:Infinity;
    this.crowd.nearCap=Math.min(this.crowd.nearCapOriginal??=this.crowd.nearCap,tier>=2?12:tier===1?22:Infinity);
    this.crowd.wheelDetailCap=Math.min(this.crowd.wheelCapOriginal??=this.crowd.wheelDetailCap,tier>=2?4:tier===1?8:Infinity);
    this.town.far.setBudget?.(TOUCH?(tier>=2?500:1000):tier>=2?90:tier===1?220:Infinity);
    this.town.people.max=Math.min(this.town.peopleMax??=this.town.people.max,tier>=2?300:tier===1?550:Infinity);
    this.town.stabilityTier=tier;this.japan.stabilityTier=tier;this.debris.stabilityTier=tier;
    this.crowdBudget.setStability(tier);this.traffic.maxPeds=this.crowdBudget.target;this.traffic.maxCars=this.crowdBudget.carTarget;this.traffic.cand.t=-1e9;
    if(tier&&this.gfx.level>0){this.startGraphics=null;this.gfx.set(0);}
    this._resolution(TOUCH?1:tier>=2?.45:tier===1?.64:1);
  }
  performanceStatus(){
    const r=this.perfReport.snapshot(),info=this.renderer.info;
    if(this.gpuLabel===undefined){try{const gl=this.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');this.gpuLabel=String(gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL??gl.RENDERER));}catch{this.gpuLabel='Unavailable';}}
    const software=/swiftshader|llvmpipe|software raster/i.test(this.gpuLabel);
    return {...r,stability:STABILITY_LEVELS[this.stability?.tier??0].name,contextLost:!!this._contextLost,gpuGeometries:info.memory.geometries,gpuTextures:info.memory.textures,buildingSlots:this.buildings.count,buildingCapacity:this.buildings.cap,residentTiles:[...this.stream.recs.values()].filter(r=>r.state==='ready').length,debrisBatches:this.debris.batches.length,frameErrors:this.guard?.total??0,gpu:this.gpuLabel,softwareRenderer:software,preset:PC_FAST?'Performance':'Full detail',quality:this.gfx.level,resolution:this.renderer.getPixelRatio(),triangles:info.render.triangles,drawCalls:info.render.calls,terrain:this.terrain.chunks.size,cityCells:this.city.stats.cells,cars:this.traffic.cars.length,pedestrians:this.traffic.peds.length,viewport:[innerWidth,innerHeight]};
  }
  _storage() { try { return globalThis.localStorage ?? { getItem() { return null; }, setItem() { throw 0; } }; } catch { return { getItem() { return null; }, setItem() { throw 0; } }; } }

  _resize() {
    const w = innerWidth, h = innerHeight;
    if(this.stability?.enabled)this._resolution();
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.gfx?.resize();
  }

  _requestNyc(){
    if(this.packs.nyc||this._nycRequested||!this.packs.startNyc)return;
    this._nycRequested=true;
    const request=this.packs.nycLater??=this.packs.startNyc();
    this.stream.bakedBox={minLat:40.65,maxLat:40.88,minLon:-74.05,maxLon:-73.88};
    request.then(nyc=>this._nycArrived(nyc)).catch(()=>{this.stream.bakedBox=null;});
    setTimeout(()=>{this.stream.bakedBox=null;},8000);
  }

  /** Web build: the baked New York pack finished downloading in the background. */
  _nycArrived(nyc) {
    this.packs.nyc = nyc; this.hf.nh = nyc.header; this.hf.ne = nyc.arrays.elev;
    this.baked = new BakedTiles(nyc);
    const b = nyc.header.bbox; this.terrain.invalidate({ north: b.maxLat, south: b.minLat, west: b.minLon, east: b.maxLon });
    const d = this.state.world.destroyed.map((k) => (typeof k === 'string' ? k : this.baked.keyOfId(k))).filter(Boolean);
    this.state.world.destroyed = [...new Set(d)]; for (const k of d) this.destroyed.add(k);
    this.stream.installBaked(this.baked);
  }

  _nearCivicHub() {
    const {lat,lon}=this.state.hero;
    return WORLD_HUBS.some(h=>haversine(lat,lon,h.lat,h.lon)<16000);
  }

  _newTraffic({ arrays, roadY,roadNames,roadGuide,roadJunctions },deferBuild=false) {
    return new Traffic(arrays, { services: {police: LOW_POWER ? 1 : 2, relief: this._nearCivicHub() ? 1 : 0},
      locateProfile:(x,z)=>{const p=this.frame.toLL(x,z);return regionAt(p.lat,p.lon);}, roadY, roadNames,roadGuide,roadJunctions, groundAt: this.env.groundAt, surfaceAt:(x,z)=>this.tunnels?.cutAt(x,z)??this.terrain.surfaceAt(x,z), pedSurfaceAt:(x,z)=>this.tunnels?.cutAt(x,z)??this.terrain.scenerySurfaceAt(x,z), coastalAt:this.env.coastalAt,roadSurface:this.env.roadSurface,
      pedClear: (x, y, z) => this.buildings.containsAt(x, y + .8, z) < 0,
      deferBuild,maxCars: this.crowdBudget.carTarget, maxPeds: this.crowdBudget.target, spawnBurst:PC_FAST?2:6, rng: this._trafficRng });
  }
  /** A tile arrived on or near a coast: redraw the ground there with the map's own shoreline, and re-seat its buildings. */
  /** The bridge deck under someone, unless that stretch has fallen. */
  _deck(x, z, from, to) { const y = deckFloor(this.city.recs.values(), halfWidth, x, z, from, to); return y !== null && this.bridges?.broken(x, z, y) ? null : y; }
  _coastTile(r) {
    const L = r.b?.ll; if (!L || !this.terrain) return;
    const wet = (r.tile?.arrays?.w_poly?.length ?? 0) > 1;
    const low = [[L.north, L.west], [L.north, L.east], [L.south, L.west], [L.south, L.east], [(L.north + L.south) / 2, (L.west + L.east) / 2]].some(([a, b]) => this.hf._outside(a, b) < 1);
    if (wet || low) { this.terrain.invalidate(L); this.stream.reseat(L); }
  }

  /** Cars and people run on the roads of the tiles around the hero; rebuild that network as the hero moves or tiles arrive. */
  *_prepareTraffic(near){
    const merged=yield* mergeRoadsSteps(near,r=>this.city.recs.get(r.key)?.roadY);
    const next=this._newTraffic(merged,true);
    yield* next.buildJob;next.buildJob=null;return next;
  }
  _trafficRegion() {
    const fs=this.fs,a=this._trafficAt;
    if(this._roadJob){
      const j=this._roadJob;
      if(j.frame!==this.frame||Math.hypot(fs.x-j.x,fs.z-j.z)>1600||j.snapshot.some(r=>this.stream.recs.get(r.key)?.tile?.arrays.r_v!==r.tile.arrays.r_v)){this._roadJob=null;a.n=-1;}
      else{
        const until=till(j.sameFrame?3:10,1);
        do{const r=j.gen.next();if(r.done){this._roadJob=null;this._installTraffic(r.value,j.moved,j.sameFrame);return;}}while(performance.now()<until);
        return;
      }
    }
    const near=this.stream.near(fs.x,fs.z,PC_FAST?950:1600);
    const moved=Math.hypot(fs.x-a.x,fs.z-a.z)>(PC_FAST?900:1400),grew=near.length!==a.n;
    const busy=this.traffic.cars.some(c=>c.incident);
    if(!(moved||grew)||(busy&&!moved)||performance.now()-a.t<(PC_FAST?2600:1500))return;
    const sameFrame=a.frame===this.frame;
    Object.assign(a,{x:fs.x,z:fs.z,n:near.length,t:performance.now(),frame:this.frame});
    { // the new network is joined up a little each frame, on every device: in one go it froze the game for a moment at every new district
      const snapshot=near.map(r=>({key:r.key,tile:{...r.tile,arrays:{...r.tile.arrays}},b:r.b}));
      this._roadJob={frame:this.frame,x:fs.x,z:fs.z,moved,sameFrame,snapshot,gen:this._prepareTraffic(snapshot)};
    }
  }
  _installTraffic(next,moved,sameFrame){
    const fs=this.fs;
    const previous = this.traffic;
    this.traffic=next;this.traffic.maxCars=this.crowdBudget.carTarget;this.traffic.maxPeds=this.crowdBudget.target;
    if (!moved&&sameFrame)this.traffic.carryPedestrians(previous);
    const carried=sameFrame?this.traffic.carryCars(previous,fs):null;
    for(const c of previous.cars){
      if(carried?.has(c))continue;
      if(!c.gone&&(c.yard||c.detached)&&Math.hypot(c.x-fs.x,c.z-fs.z)<185)this.traffic.cars.push(c);
      else if(c.body){if(this.powers.held===c.body)this.powers.held=null;this.physics.remove(c.body);}
    }
    this.crowd.traffic = this.traffic; this.crowd.env = this.env; this._applyData(this.traffic);
  }
  /** Real vehicle counts and pedestrian weights from resident density, mapped foot access and building floor area. */
  _applyData(T){
    const gen=this._applyDataSteps(T);
    this._trafficDataJob={T,frame:this.frame,gen};
  }
  _advanceTrafficData(){
    const j=this._trafficDataJob;if(!j)return;
    if(j.T!==this.traffic||j.frame!==this.frame){this._trafficDataJob=null;return;}
    const until=till(3);
    do{if(j.gen.next().done){this._trafficDataJob=null;break;}}while(performance.now()<until);
  }
  *_applyDataSteps(T) {
    const nv=T.rv.length/2,D=Object.create(T);Object.assign(D,{flow:new Float32Array(nv),trucks:new Float32Array(nv),busShare:new Float32Array(nv),speedLimit:new Float32Array(nv),measured:new Uint8Array(nv),dataInfo:null});
    const I = this.buildings, cache = new Map(), walk = new Float32Array(T.rv.length / 2);
    const floorArea = (x, z) => {
      const k = `${Math.floor(x / 64)},${Math.floor(z / 64)}`;
      if (cache.has(k)) return cache.get(k);
      let area = 0;
      I.queryRadius(x, z, 90, (i) => { area += footprintArea(I, i) * Math.max(1, (I.top[i] - I.base[i]) / 3.4); });
      cache.set(k, area); return area;
    };
    const frame = this.frame, densityCache = new Map();
    const densityAt = (x, z) => {
      const bx = Math.floor(x / 128), bz = Math.floor(z / 128), key = bx * 65537 + bz;
      if (!densityCache.has(key)) {
        const ll = frame.toLL((bx + .5) * 128, (bz + .5) * 128);
        const local=this.liveCrowds.lookup(ll.lat,ll.lon);
        const base=this.populationDensity?.(ll.lat,ll.lon);
        const national=local?null:nationalCensus.regions[regionAt(ll.lat,ll.lon).id];
        densityCache.set(key,censusDensity(base,local,national));
      }
      return densityCache.get(key);
    };
    let processed=0;
    for (let p = 0; p < T.cls.length; p++) {
      const access = T.foot[p];
      for (let v = T.vs[p]; v + 1 < T.vs[p + 1]; v++) {
        if(processed++%12===0)yield;
        const x = (T.rv[2 * v] + T.rv[2 * v + 2]) / 2, z = (T.rv[2 * v + 1] + T.rv[2 * v + 3]) / 2;
        const density=densityAt(x,z),c=T.cls[p];
        if(access)walk[v]=pedestrianWeight(access,floorArea(x,z),density);
        const model=estimateTraffic(c,{density,lanes:T.lanes?.[p],surface:T.surface?.[p],oneway:!!T.dir?.[p],form:T.form?.[p]});
        D.flow[v]=model.aadt;D.trucks[v]=model.trucks;D.speedLimit[v]=model.speed;
        if(c<=2)D.busShare[v]=.014;

      }
    }
    const region=regionAt(this.frame.lat0,this.frame.lon0).id;
    yield;
    if(region===840&&this.counts.stats.segments>0)yield* this.counts.applySteps(D,this.frame);
    else if(region===826)yield* this.gbTraffic.applySteps(D,this.frame);
    Object.assign(T,{flow:D.flow,trucks:D.trucks,busShare:D.busShare,speedLimit:D.speedLimit,measured:D.measured,dataInfo:D.dataInfo,walk});
    T.carAreaLimit=(x,z,arterial)=>{
      const d=[densityAt(x,z),densityAt(x+360,z),densityAt(x-360,z),densityAt(x,z+360),densityAt(x,z-360)].filter(Number.isFinite);
      return neighborhoodVehicleLimit(d.length?d.reduce((a,b)=>a+b,0)/d.length:undefined,arterial);
    };
    // Density around the player limits the total, not just each individual segment.
    // Average nearby cells instead of using one empty park or station pixel as the city budget.
    T.pedAreaLimit=(x,z)=>{
      const d=[densityAt(x,z),densityAt(x+360,z),densityAt(x-360,z),densityAt(x,z+360),densityAt(x,z-360)].filter(Number.isFinite);
      return pedestrianNeighborhoodLimit(d.length?d.reduce((a,b)=>a+b,0)/d.length:undefined,floorArea(x,z));
    };
    T.cand.t = -1e9; // rebuild the weighted paths after replacing the data

  }

  /** Name of the place under (x,z): streamed place names, else the nearest world city. */
  placeName(x, z) {
    const p = this.stream.placeNear(x, z); if (p) return p.name;
    const w = this.stream.wildNear?.(x, z); if (w?.peak) return w.peak.name; if (w?.park) return w.park.name;
    const ll = this.frame.toLL(x, z); let best = null, bd = Infinity;
    for (const c of this.packs.world.header.cities) { const d = (c.lat - ll.lat) ** 2 + ((c.lon - ll.lon) * Math.cos((ll.lat * Math.PI) / 180)) ** 2; if (d < bd) { bd = d; best = c; } }
    return best && bd < 1.5 ? `near ${best.name}` : 'open country';
  }

  /** The floor of the open world: the ground, or where the sea is now, whichever the tide has left on top. */
  _shoreGround(x, z) {
    const y = this.terrain.groundAt(x, z) - (this.pits?.list.length ? this.pits.dent(x, z) : 0), t = TIDE.value; if (!t || y > Math.max(0, t)) return y; const wall = this.seaWall?.topAt(x, z); if (wall != null) return wall; const ll = this.frame.toLL(x, z), c = this.hf.oceanColumn(ll.lat, ll.lon); return c?.type === 'sea' ? Math.max(c.bed, t) : y;
  }
  heroLocal() { const h = this.state.hero; const p = this.frame.toLocal(h.lat, h.lon); return { x: p.x, y: h.alt, z: p.z }; }

  /** One simulation + render step. dt in real seconds (clamped). */
  step(dtRaw) {
    let dt = Math.min(Math.max(Number.isFinite(dtRaw) ? dtRaw : 0, 0), 0.1);
    const inp = this.input.snapshot(dt);
    if (this.photo?.active) { this.photo.step(dt, inp); return; } // photo mode: the world holds still while you frame the shot
    if (this.heroics?.hitStop > 0) { this.heroics.hitStop -= dt; dt *= 0.15; } // a big hit lands with a beat of slow motion
    this.crashWatch?.update(dt); this.landmarks?.update(dt); this.airportTerminals?.update(dt); this.bridges?.update(dt); this.trains?.update(dt); this.waterfalls?.update(dt); this.tunnels?.update(dt); this.metro?.update(dt); this.parking?.update(dt); this.transit?.update(dt); this.market?.update(dt); this.secrets?.update(dt); this.training?.update(dt); this.arcs?.update(dt); this.plot?.update(dt);
    if (this.creator?.open) { for (const k in inp) inp[k] = typeof inp[k] === 'number' ? 0 : typeof inp[k] === 'boolean' ? false : inp[k]; Object.assign(this.fs, { vx: 0, vy: 0, vz: 0 }); } // the character creator: the world keeps loading, the hero holds still
    const slowF = this.kits ? this.kits.slowFactor(inp) : 1; dt *= slowF; // the speedster's bullet time: the world slows, the hero doesn't
    if(this.marine?.active){
      if(inp.menu || inp.map){this.ui.closeDive();if(inp.map)this.ui.setOpen('map');return}
      else{this.marine.stepDive(dt,this.renderer,!this.skipRender);return}
    }
    if (this.ui) this.ui.update(dt, inp); this.touch?.update(); // menu and map toggles live here; the world stands still while one is open
    if (this.paused) { if (!this.skipRender) this.gfx.render(this.sky.uniforms.uNight.value); return; }
    this.clock.lon = this.state.hero.lon; this.clock.lat = this.state.hero.lat; this.clock.advance(dt);
    this.waterAction.advance(dt);
    this.coastal.advance(dt,this.weather.wind);this.coastalView.update(this.coastal);
    if (inp.civilian) this.toggleCivilian();
    if (this.state.life.civilian) { inp.toggleFly = false; if (this.fs.mode === 'fly') this.fs.mode = 'ground'; } // civilians walk
    { // a shift at work: be there, in civilian clothes
      const w = this.state.life.work, here = w ? this.frame.toLocal(w.lat, w.lon) : null, at = !!here && Math.hypot(this.fs.x - here.x, this.fs.z - here.z) < (w.r || 30) + 25; // in or right by the building
      const r = this.life.shiftTick(dt, at, !!this.state.life.civilian);
      if (r === 'done') this.ui?.toast(`Shift done: +$${Math.round((this.life.jobs().find((j) => j.id === this.state.life.job)?.pay || 0) / 250)}`, 3);
      if (r === 'missed') this.ui?.toast('You walked out mid-shift. Miss three and a fixed-hours job lets you go.', 4);
      if (r === 'fired') this.ui?.toast('Fired for vanishing mid-shift.', 4);
    }
    if (inp.interact && this.fs.depth > 0.5 && !this.space?.active && this.seaCities.use()) inp.interact = false; // a lamp, or someone, under the sea
    this.metro.doze = !!inp.boost; if (inp.interact && !this.interior.active && !this.driving && !this.armor.driving && !this.space?.active && this.metro.use()) inp.interact = false; // the stairs down to the underground, its trains, and back up
    if (inp.interact && !this.interior.active && !this.driving && !this.armor.driving && !this.fs.depth && !this.space?.active && this.trains?.use()) inp.interact = false; // E beside a standing train gets on it, and off it
    if (inp.interact && !this.interior.active && !this.driving) { // E: out of a commandeered vehicle, or into one whose crew bailed
      if (this.armor.driving) { const u = this.armor.driving; this.armor.driving = null; this.fs.x = u.x + Math.cos(u.yaw) * 5; this.fs.z = u.z + Math.sin(u.yaw) * 5; this.fs.y = this.terrain.groundAt(this.fs.x, this.fs.z) + 1; this.fs.mode = 'ground'; if (this.avatar.root) this.avatar.root.visible = true; this.ui?.toast('Out of the vehicle', 1.5); inp.interact = false; }
      else { const u = this.armor.takeable(this.fs.x, this.fs.z); if (u) { this.armor.driving = u; u.speed = 0; if (this.avatar.root) this.avatar.root.visible = false; this.ui?.toast('Commandeered. W/S drive, A/D turn, mouse aims the gun, left mouse fires. E to get out.', 5); inp.interact = false; } }
    }
    if (inp.interact && !this.interior.active && !this.driving && !this.armor.driving && !this.fs.depth && this.town.talk()) inp.interact = false; // E beside someone: a word with them
    if (!this.interior.active && !this.driving && !this.armor.driving && !this.fs.depth && this._tryEnterBuilding(inp)) inp.interact = false; // E at a wall steps inside
    if (this.armor.driving) this._driveArmor(dt, inp);
    else if (this.interior.active) this._walkInside(dt, inp);
    else { if (inp.interact && !this.fs.depth) this._toggleCar(); if (this.driving) this._driveCar(dt, inp); else if (this.space?.active) { this.space.drive(dt, inp); this.kits?.update(dt, inp); this.director.nextSpawn += dt; } else { this.nav?.update(dt, inp); if (this.nav?.auto) this.aim.idle = 0; this._drive(dt / slowF, inp); this.kits?.update(dt / slowF, inp); if (this.space?.shouldEnter(this.fs)) this.space.enter(); } }
    const fs = this.fs, hero = this.state.hero;
    this.powers.update(dt, fs, this.aim, this.armor.driving || this.interior.active || this.state.life.civilian ? { ...inp, fire1: false, fire2: false, grab: false, xray: false, hearing: false } : inp); // in a vehicle the mouse fires its gun; a civilian has no powers
    const moving=this.physics.bodies.filter(b=>!b.pinned&&!b.asleep&&(b.kind==='car'||b.kind==='debris')&&Math.hypot(b.vx,b.vy,b.vz)>7).map(b=>[b,{x:b.x,y:b.y,z:b.z}]);
    this.physics.step(dt);
    for(const [b,prior] of moving){
      const p=this.breakables.contact(prior,b,[b.vx,b.vy,b.vz],dt,true);
      if(p){b.x=prior.x;b.z=prior.z;b.vx*=-.24;b.vz*=-.24;}
    }
    this._trafficRegion();
    if ((this._countsT -= dt) <= 0) {
      this._countsT = 2;
      const country=regionAt(hero.lat,hero.lon).id;
      if (this.net?.ok&&country===840) this.counts.want(hero.lat, hero.lon);
      if(country===826&&navigator.onLine!==false)this.gbTraffic.want(hero.lat,hero.lon);
      // Don't query every city passed during supersonic flight, or block on public data.
      if(this.traffic.pedGrid.size && Math.hypot(fs.vx,fs.vz)<35)
        this.liveCrowds.want(hero.lat,hero.lon,!!globalThis.__MERIDIAN_HOSTED__ && navigator.onLine!==false);
    }
    if (this.counts.version !== this._countsV || this.liveCrowds.version !== this._crowdV || this.gbTraffic.version!==this._gbV) {
      this._countsV = this.counts.version;this._crowdV=this.liveCrowds.version;this._gbV=this.gbTraffic.version;this._applyData(this.traffic);
    }
    this._advanceTrafficData();
    if(this.crowdBudget.update(dtRaw)){this.traffic.maxPeds=this.crowdBudget.target;this.traffic.maxCars=this.crowdBudget.carTarget;this.traffic.cand.t=-1e9;}
    this.traffic.hour = this.clock.civilHour; this.traffic.update(dt, fs); this.crowd.night=this.sky.uniforms.uNight.value;this.crowd.region=this.town?.region?.id??0;{const c=this.camera,d=c.getWorldDirection(this._cd??=new THREE.Vector3()),l=Math.hypot(d.x,d.z)||1;this.crowd.view=d.y<-.8?null:{x:c.position.x,z:c.position.z,dx:d.x/l,dz:d.z/l};}this.crowd.update(dt, fs);
    this.town.update(dt);
    this.breakables.update(dt,fs,hero.lat,this.weather.wind,this.clock.winter(hero.lat));
    this.wildlife.update(dt, hero); this.aviation.update(dt, hero, this.clock.sunElevation(hero.lat)); this.aviation.trackCamera(dt, hero, fs, this.aim, inp);
    const quietDispatch=this._tickChicagoRun(dt);
    this.director.update(dt, fs, inp,{quiet:quietDispatch}); this.rep.tick(dt); this.crises.tick(dt);
    for (const c of this.crises.missionTick(dt, this.state.hero.lat, this.state.hero.lon, this.state.hero.alt ?? this.fs.y)) { this.ui?.toast(`Done in ${c.a}. ${c.resolved ? 'The crisis is defused.' : `Tension there is down to ${Math.round(c.tension)}.`}`, 5); this.news?.unshift?.({ t: this.clock.t, text: `${c.a} / ${c.b}: the hero stepped in` }); }
    { // the fortress: bonuses always; at home, energy refills fast and the companion comes out to meet you
      const b = this.fortress.bonuses(); this.powers.regenMul = b.regen * (this.seaCities?.sim.regen(fs.depth > 0.6) ?? 1); this.powers.costMul = b.cost;
      const at = this.fortressView.update(dt, this.state.fortress, fs, this.frame, (x, z) => this.terrain.groundAt(x, z), this.sky.uniforms.uNight.value);
      this.atFortress = at.near;
      if (at.near) this.state.hero.energy = Math.min(100, this.state.hero.energy + 30 * dt);
      if (at.home && !this._wasHome) { this._wasHome = true; if (!this._greetAt || Date.now() - this._greetAt > 600000) { this._greetAt = Date.now(); this.fortress.interact('talk'); this.ui?.toast(`Home. Your companion is ${this.state.fortress.companion.mood} to see you.`, 4); } }
      if (!at.home) this._wasHome = false;
    }
    for (const e of this.armor.update(dt, this.fs, inp, this.aim)) { // shells shove the hero about and cost a little energy
      if (e.kind === 'hero-hit') { this.fs.vx += e.dir.x * 28; this.fs.vy += e.dir.y * 28 + 6; this.fs.vz += e.dir.z * 28; this.state.hero.energy = Math.max(0, this.state.hero.energy - 12); if (!this._shellToast) { this._shellToast = true; this.ui?.toast('Shells can\'t hurt you, but they knock you around and drain energy.', 4); } }
    }
    this.floodView.update(dt, this.director.active().filter((i) => (i.type === 'flood' || i.type === 'storm' || i.type === 'v_undertow') && !this.director.rt.get(i.id)?.coastal).map((i) => ({ incident: i.type === 'v_undertow' ? { ...i, type: 'storm' } : i, site: this.director.rt.get(i.id)?.site }))); // Undertow brings his own surge
    for (const s of this.systems) s.update(dt, this);
    const diveWater=fs.depth>0||this.diveEyes?this.env.waterColumn(fs.x,fs.z):null;
    const diveHeight=diveWater?fs.y-diveWater.surface:Infinity;
    if(inp.camera){
      if(this.driving){this.cockpit=!this.cockpit;this.ui?.toast(this.cockpit?"Driver's seat":'Chase view',1.5);}
      else if((fs.depth>.075||this.diveEyes&&diveHeight<5)&&!this.armor?.driving){this.diveEyes=!this.diveEyes;this.ui?.toast(this.diveEyes?'Diver view':'Underwater chase view',1.2);}
      else{this.chase.far=!this.chase.far;this.ui?.toast(this.chase.far?'Camera: far':'Camera: near',1.2);}
    }
    this.tunnels?.after(); this.chase.update(dt, fs, this.aim, this.env); this.tunnels?.camera(this.camera.position); this.heroics?.afterCamera(); if (this.creator?.open) this.creator.step(dt); if (inp.cine) this.cine.toggle(); this.cine.update(dt);
    const diveCamMix=this.diveEyes&&diveWater&&!this.driving&&!this.armor?.driving&&!this.interior.active
      ?1-ease01((diveHeight-.75)/4.25):0;
    const diver=diveCamMix>.6;
    if(diveCamMix>.002){
      const {pitch,yaw}=this.aim, w=diveWater;
      const eye=Math.max(w.bed+.07,fs.y+(diveHeight<0?Math.min(.27,-diveHeight*.37):.22));
      const p=this.camera.position;
      p.set(p.x+(fs.x-p.x)*diveCamMix,p.y+(eye-p.y)*diveCamMix,p.z+(fs.z-p.z)*diveCamMix);
      if(diver)this.camera.lookAt(p.x+Math.sin(yaw)*Math.cos(pitch),p.y+Math.sin(pitch),p.z-Math.cos(yaw)*Math.cos(pitch));
    }
    const inCar = this.driving && this.cockpit; if(inCar)this.carInterior ||= new CarInterior(this.scene); if(this.carInterior)this.carInterior.group.visible = !!inCar; if (this.driving) this.driving.agent.hidden = !!inCar; // from the driver's seat, the interior replaces the car's outside
    if (inCar) { const v = this.driving.veh, w = this.driving.agent.car?.model?.w || 1.85, side=this.driving.agent.driverSide??-1, e = this.carInterior.eye(v,w,side,this.driving.agent.car?.model); this.carInterior.update(v,w,this.driving.agent.car?.paint,side,this.driving.agent.car?.model); this.camera.position.set(...e.p); this.camera.lookAt(...e.look); if (this.camera.near !== 0.05) { this._near0 ??= this.camera.near; this.camera.near = 0.05; this.camera.updateProjectionMatrix(); } /* the dash is closer than a metre */ if (Math.abs(this.camera.fov - 72) > 0.05) { this.camera.fov = 72; this.camera.updateProjectionMatrix(); } }
    if (this.armor.driving) { // behind the commandeered vehicle, looking where the gun points
      const u = this.armor.driving, a = this.aim, fx = Math.sin(a.yaw), fz = -Math.cos(a.yaw);
      this.camera.position.set(u.x - fx * 15, u.y + 6.5, u.z - fz * 15); this.camera.lookAt(u.x + fx * 25, u.y + 2 + Math.sin(a.pitch) * 20, u.z + fz * 25);
    }
    if (this.interior.active) { // first person inside a building
      const [ex, ey, ez] = this.interior.eye(), a = this.aim; this.camera.position.set(ex, ey, ez);
      this.camera.lookAt(ex + Math.sin(a.yaw) * Math.cos(a.pitch), ey + Math.sin(a.pitch), ez - Math.cos(a.yaw) * Math.cos(a.pitch));
      if (this.camera.near !== 0.05) { this._near0 ??= this.camera.near; this.camera.near = 0.05; this.camera.updateProjectionMatrix(); }
      if (this.avatar.root) this.avatar.root.visible = false; this._hidHero = true;
    } else if (this._hidHero && !this.driving) { if (this.avatar.root) this.avatar.root.visible = true; this._hidHero = false; }
    if((diver||fs.depth>.075)&&!inCar&&!this.interior.active&&this.camera.near!==.075){
      this._near0??=this.camera.near;this.camera.near=.075;this.camera.updateProjectionMatrix();
    }
    if (!diver && fs.depth<=.075 && !inCar && !this.interior.active && !this.metro?.active && this._near0 != null && this.camera.near !== this._near0) { this.camera.near = this._near0; this.camera.updateProjectionMatrix(); }
    if(this.avatar.root){
      if(diver){this._diveHidHero=true;this.avatar.setVisible(false);}
      else if(this._diveHidHero){
        this._diveHidHero=false;
        if(!this.interior.active&&!this.driving&&!this.armor?.driving)this.avatar.setVisible(true);
      }
    }
    fs.wetColumn=fs.depth>.06?diveWater:null;
    fs.wind = [this.weather.wind.x, this.weather.wind.z]; this.avatar.update(dt, fs); refineBody(2); // the cape feels the real wind
    const aerialHeight=fs.y-this.env.groundAt(fs.x,fs.z);
    this.ascentLoad=ascentLoad(this.ascentLoad,aerialHeight,fs.vy||0,this.stream.inflight>0||this.terrain.queue.length>8||this.city.stats.cells<this.city.recs.size);
    this.city.tooHigh=aerialHeight>(this.city.tooHigh?13000:17000);this.stream.ascentLoad=this.city.ascentLoad=this.terrain.ascentLoad=this.farCity.ascentLoad=this.ascentLoad;
    this.fx.setViewport(this.renderer.domElement.height, this.camera.fov); this.fx.uniforms.uSunV.value.copy(this.sky.sunDir).transformDirection(this.camera.matrixWorldInverse); this.fx.uniforms.uLight.value = 1 - 0.78 * this.sky.uniforms.uNight.value; this.fx.update(dt); this.blasts.update(dt, this.sky.uniforms.uNight.value); this.ny.update(dt, fs.x, fs.z); this.scans.ease(this.stability?.tier ?? 0); if (!this.scans.failed && !this.scans.busy && this.stability?.tier !== 2 && !this.ascentLoad) this.scans.load(this.gfx.level === 2 ? 1024 : 512); this.sidewalks.update(dt, fs.x, fs.z, fs.y - this.terrain.groundAt(fs.x, fs.z)); this.groundShade.update(dt); this.cityShade.update(dt, fs.x, fs.y, fs.z, Math.hypot(fs.vx, fs.vy, fs.vz)); if (!this.skipRender || this.drawGrass) this.grass.update(dt, fs.x, fs.y, fs.z, Math.hypot(fs.vx, fs.vz)); this.gfx.speed = this.space?.active ? 0 : Math.hypot(fs.vx, fs.vy, fs.vz); this.bolts.update(dt);
    this.city.xray.value.set(fs.x, fs.y, fs.z, this.powers.xray ? 70 : 0);
    if (this.powers.xray) { // people still in danger inside emergency buildings show red
      const trapped = new Map();
      for (const i of this.director.active()) { const b = this.director.rt.get(i.id)?.buildingId; if (i.status === 'open' && b != null) trapped.set(b, Math.max(0, i.civilians - i.saved - i.lost)); }
      this.xrayView.update(dt, true, fs, this.clock.hour, trapped); this.powers.xraySeen = this.xrayView.seen;
    } else this.xrayView.update(dt, false, fs, this.clock.hour);
    this._saveT += dt; if (this._saveT > 20) { this._saveT = 0; this.save(); }
    this.elev.update(hero.lat, hero.lon);
    this.stream.update(hero.lat, hero.lon, fs.x, fs.z, Math.hypot(fs.vx || 0, fs.vy || 0, fs.vz || 0));
    // Larger upload/build slices only while the view actually needs them.
    // A 5 ms slice at 5 fps is just 25 ms of work per second: keep world
    // loading moving without throwing full unbounded work onto one frame.
    const firstGround=this.terrain.queue.some(q=>q.k===0)||this.terrain.chunks.size<12;
    const sparse=this.city.recs.size>1&&this.city.stats.cells<Math.min(3,this.city.recs.size)||firstGround;
    const slowView=dtRaw>=.075;this._thin=sparse;
    if(PC_FAST||this.stability?.tier)this.terrain.timeSlice=this.stability?.tier>=2?(firstGround?5:2):this.stability?.tier===1?(sparse?6:3):sparse?(slowView?12:8):5;
    const terrainBudget=this.terrain.budget;
    if(!this._firstTerrain){this._firstTerrain=true;this.terrain.budget=Math.min(1,terrainBudget);}
    if ((this._waterT = (this._waterT ?? 0) - dt) <= 0) { this._waterT = .25; noteWater(this.terrain.waterTone(fs.x, fs.z)); }
    (this.sandMap ??= new SandMap()).update(dt, fs.x, fs.z, (x, z, m) => this.stream.near(x, z, m), this._downtown(fs.x, fs.z));
    this.nearPhoto.update(dt, fs.x, fs.z, fs.y - Math.max(0, this.env.groundAt(fs.x, fs.z)), Math.hypot(fs.vx, fs.vy || 0, fs.vz));
    try{this.terrain.update(fs.x, fs.z, fs.y - Math.max(0, this.env.groundAt(fs.x, fs.z)), Math.hypot(fs.vx, fs.vz));}
    finally{this.terrain.budget=terrainBudget;}
    this.debris.update(dt, fs); this._tearThrough(fs); this.ruins.update(dt, fs);
    if ((this._hazT = (this._hazT || 0) - dt) <= 0) { this._hazT = 0.6; const T = this.traffic, h = this.pits.list.map((c) => ({ x: c.x, z: c.z, r: c.R, y: c.y })); if (T) { for (const c of this.ruins.chunks) if (!c.fixed && c.vol > 2 && h.length < 90 && Math.hypot(c.wc[0] - fs.x, c.wc[2] - fs.z) < 260) h.push({ x: c.wc[0], z: c.wc[2], r: Math.min(9, c.r * 0.7), y: c.wc[1] }); T.hazards = h; } } // drivers see craters and rubble
    { const sp = Math.hypot(fs.vx || 0, fs.vy || 0, fs.vz || 0); if (sp > 90 && !this.driving && !fs.depth) this._flyby(fs, sp); }
    NIGHT.value = this.sky.uniforms.uNight.value;
    (this.placeLabels ??= new PlaceLabels(this, LOW_POWER)).update(dt);
    this.farCity.update(hero.lat, hero.lon, fs.x, fs.z, Math.hypot(fs.vx || 0, fs.vy || 0, fs.vz || 0), this.sky.uniforms.uNight.value);
    { const sp = Math.hypot(fs.vx || 0, fs.vy || 0, fs.vz || 0), alt = this.camera.position.y; this.suburbs.update(dt, hero, fs, sp, alt); this.forest.update(dt, this.camera.position, sp); this.undergrowth.update(dt, this.camera.position, sp); this.rocks.update(dt, this.camera.position, fs, sp); this.japan.update(dt); this.seaWall.update(TIDE.value); this.seaCities.update(dt); }
    // Before the first shell is visible, spend a bounded extra slice
    // on its geometry instead of making the player wait through dozens of
    // frames. Return to the normal smooth streaming budget immediately.
    const firstCity=this.city.stats.cells===0&&this.city.recs.size>0;
    const cityBudget=this.stability?.tier>=2?(firstCity?5:2):this.stability?.tier===1?(firstCity?7:sparse?5:3):PC_FAST?(firstCity?9:sparse?(slowView?9:6):3):firstCity?(LOW_POWER?10:24):(LOW_POWER?4:6); this.city.update(fs.x,fs.z,this.ascentLoad?Math.min(3,cityBudget):cityBudget+(this._spare??0)); this.city.tickInteriors(fs.x, fs.y, fs.z); this.city.tickCollapses(dt, this.fx);
    const elev = this.clock.sunElevation(hero.lat);
    this.sky.update(this.camera.position, this.clock.hour, elev, hero.lat, hero.alt);
    this.markers.update(this.camera.position, performance.now() * 0.001);
    this._weather(dt);
    if (!navigator.webdriver || this._seaTest) this.seaState.update(dt, hero.lat, hero.lon); this.water.sea = this.seaState.now; { const T = this.seaState.now?.tide ?? moonTide(this.clock.day0 + this.clock.t * 1000, hero.lon), to = this._tideTest ?? (navigator.webdriver ? 0 : seaLevel(T.level)); this.tide = T; TIDE.value = this._tideAt !== this.frame ? to : TIDE.value + Math.max(-dt * 0.5, Math.min(dt * 0.5, to - TIDE.value)); this._tideAt = this.frame; } // real sea state (not fetched during automated tests)
    this.water.update(dt, this.weather, hero);
    {const d=1-this.sky.uniforms.uNight.value;this.sky.hemi.color.setRGB(.60+.10*d,.68+.05*d,.84-.07*d);this.sky.hemi.groundColor.setRGB(.15+.17*d,.125+.145*d,.09+.11*d);} // a camera set for daylight sees shade as nearly neutral, warmed by light bounced off sunlit brick and paving
    this.underwater.update(dt,this.camera,hero,fs,this.water,this.env,this.waterAction,
      {xray:this.powers.xray,wet:this.weather.wet,night:this.sky.uniforms.uNight.value,month:new Date(this.clock.utcMs).getUTCMonth()+1});
    this.ocean.update(dt,{cam:this.camera.position,hero,fs,env:this.env,under:this.underwater.active&&this.underwater.column?.type==='sea',night:this.sky.uniforms.uNight.value,above:Math.max(0,this.camera.position.y),fx:this.fx,range:this.underwater.range??30});
    if(this.underwater.active){for(const n of this.ocean.nearby)if(!this.underwater.nearby.includes(n))this.underwater.nearby.push(n);
      const tell=this.ocean.wreckName||this.ocean.vent;if(tell&&tell!==this._seaTold){this._seaTold=tell;this.ui?.toast(this.ocean.wreckName?`The wreck of ${tell}, at its real resting place.`:`${tell}: hot springs on the sea floor.`,6);}}
    this.dusable.update(dt,hero,this.frame,this.traffic);
    this.riverwalk.update(dt,hero,this.frame,this.traffic,(x,z)=>Math.max(this.env.groundAt(x,z),this.terrain.surfaceAt(x,z)));
    this.facadeKit.update(dt);this.flags3.update(dt);this.nyFront.update(dt);this.lampLight.update(dt,this.sky.uniforms.uNight.value,this.weather.wet);
    this.streetKit.update(dt,this.camera.position,this.city,{
      ground:(x,z)=>this.terrain.surfaceAt(x,z),underwater:this.underwater.active,
      lamps:(x,z,r)=>this.lampLight.near(x,z,r),towardRoad:(x,z)=>this.traffic.towardRoad(x,z),
      water:(x,z)=>!!this.env.waterColumn(x,z),
      open:(x,y,z,r)=>[[0,0],[r,0],[-r,0],[0,r],[0,-r]].every(([dx,dz])=>this.buildings.containsAt(x+dx,y+.7,z+dz)<0),
    });
    this.highwaySigns.update(dt,this.traffic,this.camera.position,{
      ground:(x,z)=>this.terrain.surfaceAt(x,z),water:(x,z)=>!!this.env.waterColumn(x,z),
      hidden:this.underwater.active||this.interior.active,
      open:(x,y,z,r)=>[[0,0],[r,0],[-r,0],[0,r],[0,-r]].every(([dx,dz])=>this.buildings.containsAt(x+dx,y+.35,z+dz)<0),
    });
    this.waterShelf.update(dt,this.camera.position,fs,hero,this.env);
    this.shoreLife.update(dt,this.camera.position,hero,this.env,this.weather,this.clock.winter(hero.lat));
    this.underwater.vegetation.visible=!(this.shoreLife.root.visible&&this.shoreLife.mode==="reef"&&this.shoreLife.stats.total>0);
    if(this.underwater.active&&this.waterShelf.has(this.camera.position.x,this.camera.position.z))this.underwater.ceiling.visible=false;
    this.terrain.group.visible=!(this.underwater.active&&(this.underwater.column.type!=='sea'||this.underwater.column.estimated));
    if (this.underwater.transition.blend>.45) {
      this.clouds.mesh.visible=false;this.rain.mesh.visible=false;this.snowView.mesh.visible=false;
    }
    this.shipping.update(dt, hero); this.marine.updateSurface(dt,hero,this.water);
    this.tunnels?.light(); this.audio.update(dt); this.streetSound.update(dt);
    if ((this._litT = (this._litT ?? 0) - dt) <= 0) { this._litT = 0.4; const s = this.sky.sunDir; this.gfx.lit = s.y > 0.02 && !this.under && !this.buildings.raycast(fs.x, fs.y + 1.6, fs.z, fs.x + s.x * 420, fs.y + 1.6 + s.y * 420, fs.z + s.z * 420) ? 1 : 0; }
    this.gfx.high = this.gfx.sky.sunDir.y > 0.05 ? fs.y - this.terrain.groundAt(fs.x, fs.z) : 0; this.gfx.update(dt, fs.x, fs.y, fs.z);
    if (!this.skipRender) { if (this.space?.active) this.space.render(); else this.gfx.render(this.sky.uniforms.uNight.value); } // tests simulate many frames without drawing them
  }

  /** What the picture passes need to know about the world: where the lamps and headlights are, how damp the air is, where water lies. */
  _filmHooks() {
    const G = this.gfx, WARM = [0.66, 0.43, 0.2], WHITE = [0.52, 0.55, 0.56], air = { lamps: [], heads: LAMP.beam.value, headY: LAMP.beamY.value }; let when = -1; G.look = this.state.flags.look ?? 'natural';
    G.airlightOf = (cam, night) => { if (this.space?.active || this.underwater?.active || this.interior?.active) return null; const p = cam.position; air.floor = this.terrain.groundAt(p.x, p.z); air.k = Math.max(0, 1 - Math.max(0, p.y - air.floor - 150) / 900); if (air.k <= 0) return null;
      if (night > 0.2 && Math.abs(performance.now() - when) > 120) { when = performance.now(); const d = cam.getWorldDirection(this._fv ??= p.clone()); air.lamps = this.lampLight.near(p.x + d.x * 24, p.z + d.z * 24, 75).map((l) => [l, Math.hypot(l[0] - p.x - d.x * 14, l[1] - p.z - d.z * 14)]).sort((a, b) => a[1] - b[1]).slice(0, 12).map(([l, q]) => [l[0], (l[2] ?? this.terrain.surfaceAt(l[0], l[1])) + 5.6, l[1], Math.abs(Math.sin(l[0] * 0.7 + l[1] * 1.3)) > 0.35 ? WARM : WHITE, 1 - Math.min(1, Math.max(0, q - 45) / 22)]); } else if (night <= 0.2) air.lamps = []; return air; };
    G.waterLevel = (x, z) => this.env.waterColumn(x, z)?.surface ?? null; G.planarHide = [this.sky.dome, this.clouds.mesh, this.rain.mesh, this.snowView.mesh, this.waterShelf?.world, this.facadeKit.root, this.streetKit?.root, this.grass?.mesh].filter(Boolean);
  }

  _weather(dt) {
    const w = this.weather, hero = this.state.hero, fs = this.fs;
    const ll=this.frame.toLL(fs.x,fs.z);
    if (this.net?.ok && w.useLive) this.liveWeather.want(ll.lat,ll.lon);
    w.live = nearbyWeatherReading(ll.lat,ll.lon,this.liveWeather.at)?this.liveWeather.reading:null; w.coldSim = this.clock.winter(ll.lat, true);
    ll.elev = Math.max(0, this.terrain.groundAt(fs.x, fs.z) || 0); ll.day = this.clock.dayOfYear; ll.hour = this.clock.civilHour ?? 12;
    w.update(dt,fs,ll); const wet = w.wet;
    const cam = this.camera.position;
    this.sky.setAtmosphere(w,cam,this.terrain.groundAt(cam.x,cam.z));
    const land = Math.max(0, this.terrain.groundAt(fs.x, fs.z) || 0); // weather hangs over the ground, not over the sea
    this.rain.update(dt, cam, wet, w.wind, land); this.snowView.update(dt, cam, w.snow, w.wind, land);
    this.clouds.update(dt, { x: fs.x, y: cam.y, z: fs.z, vx: fs.vx, vy: fs.vy, vz: fs.vz }, w, this.sky, this.scene, land);
    // season on every surface: browning by date and latitude, snow from the weather (falling snow builds up, melts above freezing)
    this.clock.season = this.state.flags.season; SEASON.uWinter.value = this.clock.winter(hero.lat); SEASON.uSnow.value = /summer|autumn/.test(this.clock.season ?? '') ? 0 : Math.max(w.surfaceAt(ll.lat,ll.lon).visualCover, w.surfaceAt(ll.lat,ll.lon).snow); SEASON.uSnowAt.value = ll.elev; SEASON.uSnowLine.value = /summer|autumn/.test(this.clock.season ?? '') || !(w.snowFrom < 9000) ? 1e5 : w.snowFrom;
    // overcast skies dim the sun; rain, snow and storms grey the sky; fog and being inside a cloud close the view in
    const day = 1 - this.sky.uniforms.uNight.value, v = 0.15 + 0.85 * day;
    const k = Math.min(0.8, Math.max(wet * 0.8, w.snow * 0.7, (w.cloud - 0.5) * 1.1, 0)) * Math.max(0, 1 - cam.y / 15000), grey = this._grey.setRGB(0.5 * v, 0.53 * v, 0.58 * v);
    if (k > 0) { this.sky.uniforms.uZenith.value.lerp(grey, k); this.sky.uniforms.uHorizon.value.lerp(grey, k); this.scene.fog.color.lerp(grey, k); }
    this.scene.fog.density *= 1 + 2.5 * wet + 3 * w.snow + 40 * w.fog * Math.max(0, 1 - (cam.y - land) / 600);
    const ins = this.clouds.inside;
    if (ins > 0.01) { this.scene.fog.color.lerp(this._white.setRGB(0.86 * v + 0.05, 0.88 * v + 0.05, 0.9 * v + 0.06), ins); this.scene.fog.density = this.scene.fog.density * (1 - ins) + ins / 120; }
    this.sky.sun.intensity = this.sky.sun.intensity * (1 - 0.6 * Math.max(wet, w.snow * 0.8, Math.max(0, w.cloud - 0.4) * 1.1)) + w.flash * 4;
    this.gfx.wet = (this.gfx.wet ?? 0) + (wet - (this.gfx.wet ?? 0)) * Math.min(1, (this._dt ?? 0.016) * (wet > (this.gfx.wet ?? 0) ? 0.05 : 0.008)); this.gfx.air = this.fs.y > 60000 ? 0 : 1; this.gfx.rain = wet; this.gfx.fogThick = w.fog ?? 0; this.gfx.grey = Math.max(0, Math.min(1, (w.cloud - 0.55) * 2.2)); this.gfx.clear = Math.max(0, 1 - Math.max(0, w.cloud - 0.35) * 1.5); this.gfx.under = !!this.underwater?.active; // streets fill with rain slowly and dry slower
    this.sky.hemi.intensity = this.sky.hemi.intensity * (1 - 0.2 * wet) + w.flash * 2.2 + (1 - day) * (this.town?.glow ?? 0) * 0.85 * Math.max(0, 1 - this.fs.y / 900); // a busy street at night is lit by its own windows and signs
  }

  /** Turn an input snapshot into hero motion and mirror the result into the save state. */
  /** Flying past fast and low: the wake knocks people over (a jet at that speed would). */
  _flyby(fs, sp) {
    const r = Math.min(25, 4 + sp / 40);
    for (const p of this.traffic.peds) { if (p.rag) continue; const dx = p.x - fs.x, dz = p.z - fs.z, dy = (p.y || 0) - fs.y; if (dx * dx + dz * dz + dy * dy > r * r) continue; const d = Math.hypot(dx, dz) || 1, f = Math.min(18, sp / 25); this.bus.emit('ped:struck', { agent: p, vel: [(dx / d) * f + fs.vx * 0.05, f * 0.4, (dz / d) * f + fs.vz * 0.05] }); }
  }

  /** People within r metres are thrown outward, harder the closer they are. */
  _shockwave(pt, r, strength) {
    if (strength > 9) { breakPanes([pt[0], pt[1] + 4, pt[2]], Math.min(70, r * 0.9)); this._shards([pt[0], pt[1] + 6, pt[2]], r * 0.6); }
    this.breakables.queue(pt,r,strength*1.8);this.undergrowth?.clear(pt[0],pt[2],r*.55);
    for (const p of this.traffic.peds) { const dx = p.x - pt[0], dz = p.z - pt[2], d = Math.hypot(dx, dz); if (d > r || p.rag) continue; const f = strength * (1 - d / r); this.bus.emit('ped:struck', { agent: p, vel: [(dx / (d || 1)) * f, f * 0.5, (dz / (d || 1)) * f] }); }
  }

  /** Flying on inside a building: the tunnel goes with you, wall after wall. */
  _tearThrough(fs) {
    const i = fs.phasing, sp = Math.hypot(fs.vx, fs.vy || 0, fs.vz); if (!(i >= 0) || fs.ghost || sp < 45 || !this.ruins.homes.has(i) || !this.buildings.alive[i]) { this._bore = null; return; }
    const r = 2 + Math.min(2.6, sp / 200), b = this._bore; if (b && b.i === i && Math.hypot(fs.x - b.x, fs.y - b.y, fs.z - b.z) < r * 1.3) return; const n = b && b.i === i ? Math.min(4, Math.ceil(Math.hypot(fs.x - b.x, fs.y - b.y, fs.z - b.z) / (r * 1.5))) : 1;
    for (let k = 1; k <= n && this.buildings.alive[i]; k++) { const t = b && b.i === i ? k / n : 1, p = b && b.i === i ? [b.x + (fs.x - b.x) * t, b.y + (fs.y - b.y) * t, b.z + (fs.z - b.z) * t] : [fs.x, fs.y, fs.z]; this.ruins.tunnel(i, p, r, [fs.vx, fs.vy, fs.vz]); this.city.addHole(p, r); } this._bore = { i, x: fs.x, y: fs.y, z: fs.z };
  }
  /** The shaders of broken buildings and broken ground are prepared while nothing is happening, so the first blow does not stop the picture. */
  async _rehearse() {
    this.ruins.extra = [this.pits.mat]; const G = this.ruins.rehearse(); if (!G) return; try { await this.renderer.compileAsync(G, this.camera, this.scene); } catch { /* it is only a head start */ }
    this.scene.add(G); setTimeout(() => { this.scene.remove(G); G.children[0]?.geometry.dispose(); }, 4000);
  }
  /** Glass raining off the walls near a blow. */
  _shards(p, r) { const D = this.debris, I = this.buildings, n = LOW_POWER ? 16 : 46; let k = 0; I.queryRadius(p[0], p[2], r, (i) => { if (k > n || !I.alive[i] || I.top[i] < p[1] - r) return; const b = I.bb, x = Math.max(b[4 * i], Math.min(b[4 * i + 2], p[0])), z = Math.max(b[4 * i + 1], Math.min(b[4 * i + 3], p[2])); for (let q = 0; q < 6 && D.shards.length < 760; q++, k++) { const y = Math.max(I.bot[i] + 2, Math.min(I.top[i], p[1] + (Math.random() - 0.5) * r)); D.shards.push({ p: [x + (Math.random() - 0.5) * 3, y, z + (Math.random() - 0.5) * 3], v: [(p[0] - x) * 0.1 + (Math.random() - 0.5) * 7, Math.random() * 3, (p[2] - z) * 0.1 + (Math.random() - 0.5) * 7], r: [Math.random() * 6, Math.random() * 6, 0], w: [(Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12], t: 0 }); } }); }
  /** E: get into the nearest car (any car: traffic, parked, the one you just threw), or get out of the one you are driving. */
  _toggleCar() {
    const fs = this.fs;
    if (this.driving) {
      const { agent: a, veh: v } = this.driving; a.speed = 0; a.hidden = false; a.driven=false; this.driving = null; fs.driving = 0;
      const [hx, hz] = v.heading; const side=a.driverSide??-1; fs.x = v.x - hz * 2.6 * side; fs.z = v.z + hx * 2.6 * side; fs.y = v.y + 1; fs.vx = fs.vy = fs.vz = 0; fs.mode = 'walk';
      this.avatar.root && (this.avatar.root.visible = true); this.ui?.toast('Out of the car', 1.5); return;
    }
    for (const i of this.director.active()) { const zone = this.director.rescueAt(i, fs); if (zone?.atAltitude && i.status === 'open' && zone.distance < 60) return; } // at an emergency, E is for rescuing
    let best = null, bd = 9;
    for (const a of this.traffic.cars) { if (a.dead || a.gone) continue; const d = Math.hypot(a.x - fs.x, a.z - fs.z, (a.y || 0) - fs.y); if (d < bd) { bd = d; best = a; } }
    if (!best) { this.ui?.toast('No car close enough. Stand next to one and press E.', 2); return; }
    const a = best; a.detached = true;a.driven=true; a.speed = 0; if (a.body) { this.physics.remove(a.body); a.body = null; }
    this.crowd.assignCar(a);
    const model = a.armored ? 'armored' : a.car?.model?.id || 'sedan', yaw = Math.atan2(a.hx || 0, -(a.hz ?? -1));
    const deck=this.traffic.deckAt(a.x,a.z,a.y-.75,Math.sin(yaw),-Math.cos(yaw));
    this.driving = { agent: a, veh: new Vehicle(model, a.x, deck??this.env.groundAt(a.x, a.z), a.z, yaw) };
    this.aim.yaw = yaw; this.avatar.root && (this.avatar.root.visible = false);
    this.traffic.panic([a.x, 0, a.z], 25);
    this.ui?.toast(`Driving a ${a.car ? carName(a.car.model) : 'car'}. W/S or arrows to drive, A/D or arrows to steer, B brakes, E to get out.`, 4);
  }

  _driveCar(dt, inp) {
    const fs = this.fs, { agent: a, veh: v } = this.driving;
    const prior={x:v.x,y:v.y+1,z:v.z};
    const startCar={x:v.x,y:v.y,z:v.z,yaw:v.yaw};
    this.tunnels?.before();
    const evs = v.update(dt, { throttle: inp.throttle, steer: inp.strafe || inp.turn, brake: inp.brake, boost: inp.boost }, this.env);
    for (const e of evs) { // crashes: the building takes the car's real crash energy
      this.damage.damage(e.id, e.energy / 1.5e5, e.point, { fire: false, push: [v.heading[0] * e.speed, 0, v.heading[1] * e.speed] });
      if (e.speed > 6) { this.bus.emit('vehicle:contact',{speed:e.speed});this.fx.emit('spark', e.point, 10, [0, 3, 0], 2); this.fx.emit('dust', e.point, 6, [0, 2, 0], 3); this.ui?.toast(e.speed > 25 ? 'Crash!' : 'Bump', 1); }
      this.bus.emit('collateral', { by: 'hero', pos: e.point, weight: Math.min(3, e.speed / 15) });
    }
    const [dx,dz]=v.heading;
    const tree=!this.tunnels?.inside&&this.breakables.contact(prior,{x:v.x,y:v.y+1,z:v.z},[dx*v.v,0,dz*v.v],dt,true);
    if(tree){v.hp=Math.max(0,v.hp-Math.abs(v.v)*2.8);v.x=prior.x;v.z=prior.z;v.v*=-.22;}
    this._carContact(startCar,v,a,dt);
    if (v.hp <= 0 && !a.dead) { a.x=v.x;a.y=v.y+.75;a.z=v.z;a.speed=Math.abs(v.v);this.crowd.destroy(a,'crash');this._toggleCar();return; }
    // people in the way are thrown (they go limp; see ragdolls)
    const [hx, hz] = v.heading;
    if (Math.abs(v.v) > 4) for (const p of this.traffic.peds) { if (p.dead || Math.abs(p.y - v.y) > 3) continue; const dx = p.x - v.x, dz = p.z - v.z; if (dx * dx + dz * dz < 6) this.bus.emit('ped:struck', { agent: p, vel: [hx * v.v * 0.9, Math.abs(v.v) * 0.35, hz * v.v * 0.9] }); }
    a.x = v.x; a.y = v.y + 0.75; a.z = v.z; a.hx = hx; a.hz = hz;a.speed=Math.abs(v.v);a.visualSteer=v.steer;a.visualBank=v.roll??0;a.drivePitch=v.pitch??0;a.braking=!!inp.brake||v.v>0&&inp.throttle<0;
    // the hero rides inside: the camera follows the car
    fs.x = v.x; fs.z = v.z; fs.y = v.y + 1.2; fs.driving = Math.max(4.5, a.car?.model?.L || 4.6) / 2.3; fs.vx = hx * v.v; fs.vz = hz * v.v; fs.vy = 0; fs.mode = 'walk'; fs.grounded = true;
    const k = 1 - Math.exp(-4 * dt); this.aim.yaw += Math.atan2(Math.sin(v.yaw - this.aim.yaw), Math.cos(v.yaw - this.aim.yaw)) * k; fs.yaw = this.aim.yaw;
    this.aim.pitch += (-0.18 - this.aim.pitch) * k;
    this.impacts = [];
  }

  /** Ordinary road collision, separate from superhero shockwave physics. */
  _carContact(from,v,a,dt){
    const own=a.car?.model;if(!own)return;
    let best=null;const to={x:v.x,y:v.y,z:v.z,yaw:v.yaw};
    for(const o of this.traffic.cars){
      if(o===a||o.dead||o.gone||o.hidden||Math.abs((o.y??0)-.75-v.y)>1.7||Math.hypot(o.x-v.x,o.z-v.z)>16)continue;
      this.crowd.assignCar(o);
      const model=o.car.model,yaw=Math.atan2(o.hx||0,-(o.hz??-1));
      const hit=sweepCar(from,to,own,{x:o.x,y:o.y-.75,z:o.z,yaw},model);
      if(hit&&(!best||hit.t<best.hit.t))best={o,model,hit};
    }
    if(!best)return;
    const {o,model,hit}=best,[nx,nz]=hit.normal,[fx,fz]=v.heading;
    const va=[fx*v.v-fz*v.vLat,fz*v.v+fx*v.vLat];
    const vb=o.body&&!o.body.pinned?[o.body.vx,o.body.vz]:[(o.hx||0)*(o.speed??0),(o.hz??0)*(o.speed??0)];
    const response=carImpact(va,vb,v.spec.mass,SPECS[model.id]?.mass??1500,hit.normal);
    // Correct the swept contact position without snapping across the other car.
    if(hit.t===0){
      v.x=from.x+nx*Math.min(1.1,hit.depth+.025);v.z=from.z+nz*Math.min(1.1,hit.depth+.025);
    }else{
      v.x=from.x+(to.x-from.x)*hit.safeT+nx*.035;v.z=from.z+(to.z-from.z)*hit.safeT+nz*.035;
    }
    if(response.closing<=.05)return;
    v.v=response.a[0]*fx+response.a[1]*fz;v.vLat=-response.a[0]*fz+response.a[1]*fx;
    const damage=Math.min(65,response.energy/7800);v.hp=Math.max(0,v.hp-damage);
    if(damage>7)a.scuffed=true;
    // Mild bumps stop traffic briefly; only a hard collision releases the real
    // existing physics body, preserving grounded motion and attached parts.
    if(response.closing>3.2){
      const body=this.crowd.ensureBody(o);
      if(body){
        body.pinned=false;body.asleep=false;body.sleepT=0;body.vx=response.b[0];body.vz=response.b[1];body.vy=0;
        o.detached=true;o.speed=Math.hypot(body.vx,body.vz);
        body.hp=Math.max(1,body.hp-damage);
      }else o.stopT=Math.max(o.stopT??0,1.4);
      o.integrity=Math.max(0,(o.integrity??100)-damage);
      if(o.integrity<70)o.scuffed=true;
      if(o.integrity===0&&!o.dead)this.crowd.destroy(o,'crash');
    }else o.stopT=Math.max(o.stopT??0,.8);
    if(response.closing>5&&this._lastCarHit!==o.id){
      this._lastCarHit=o.id;this.bus.emit('vehicle:contact',{speed:response.closing});this.fx.emit('spark',[v.x,v.y+.65,v.z],8,[0,2,0],1.3);
      this.ui?.toast(response.closing>18?'Collision':'Bump',1);
    }
  }

  /** People still in danger in building i (an open fire, collapse or hostage emergency there). */
  _trappedIn(i) { for (const inc of this.director.active()) if (inc.status === 'open' && this.director.rt.get(inc.id)?.buildingId === i) return { inc, left: Math.max(0, inc.civilians - inc.saved - inc.lost) }; return null; }

  /** Open an inferred public concourse directly from Airport Watch. */
  enterAirportTerminal(a) {
    if(!a?.ops||!this.airportTerminals)return false;
    const place=a.frame.toLL(...a.ops.door);
    this.teleport(place.lat,place.lon,2);
    this.aviation.watchTarget=null;this.aviation.previewMode=null;
    this.airportTerminals.timer=0;this.airportTerminals.update(.01);
    const entry=this.airportTerminals.entry(a.id);
    if(!entry){this.ui?.toast('No intact mapped concourse at '+a.id,4);return false;}
    const {i,p,info}=entry,T=this._trappedIn(i);
    if(!this.interior.enter(i,p[0],this.buildings.base[i]+1,p[1],T?.left??0,info))return false;
    const fs=this.fs,[x,y,z]=this.interior.eye(),ll=this.frame.toLL(x,z);
    fs.x=x;fs.z=z;fs.y=y-.62;fs.vx=fs.vy=fs.vz=0;fs.mode='ground';fs.phasing=i;fs.grounded=true;
    this.aim.pitch=0;this.aim.yaw=0;fs.yaw=0;Object.assign(this.state.hero,{lat:ll.lat,lon:ll.lon,alt:fs.y,yaw:0});
    this.ui?.toast(a.id+' · Public concourse (inferred) · move to walk, interact to exit',6);
    return true;
  }

  /** On foot: E facing a wall within reach, or standing inside a building you broke into, steps you inside. */
  _tryEnterBuilding(inp) {
    const fs = this.fs; if (fs.mode === 'fly') return false;
    let i = -1;
    if (fs.phasing >= 0 && this.buildings.valid[fs.phasing] && this.buildings.inside(fs.phasing, fs.x, fs.y, fs.z)) i = fs.phasing;
    else if (inp.interact) {
      const fx = Math.sin(this.aim.yaw), fz = -Math.cos(this.aim.yaw), hit = this.buildings.raycast(fs.x, fs.y, fs.z, fs.x + fx * 3, fs.y, fs.z + fz * 3);
      if (hit && hit.i >= 0) i = hit.i;
    }
    if (i < 0 || !this.buildings.alive[i]) return false;
    const T = this._trappedIn(i), use = this.airportTerminals?.infoOf(i)??this.town?.useOf(i, fs.x, fs.z)??null;
    if (!this.interior.enter(i, fs.x + Math.sin(this.aim.yaw) * 1.5, fs.y, fs.z - Math.cos(this.aim.yaw) * 1.5, T?.left || 0, use,this.town?.interiorContext(i,use))) return false;
    fs.vx = fs.vy = fs.vz = 0; fs.phasing = i; this.aim.pitch = 0;
    this.ui?.toast(T ? `Inside. ${T.left} people trapped here: find them (X-ray helps), hold E to carry them out.` : use?.room==='airport' ? use.airport+' · Public concourse (inferred) · interact to exit' : use ? `${use.name} · ${use.kind}, ${use.open ? `open ${use.hours}` : 'closed (they let you in)'}. “${use.line}” ${use.about}` : 'Inside. WASD to walk, mouse to look, stairs at the end of the corridor.', 6);
    return true;
  }

  /** Change between the hero and civilian clothes. Only on the ground; people nearby who see it raise suspicion. */
  toggleCivilian() {
    const L = this.state.life, fs = this.fs;
    if (!L.civilian && (fs.mode === 'fly' && !fs.grounded)) { this.ui?.toast('Land first to change.', 2); return false; }
    let seen = 0; for (const p of this.traffic.peds) if (Math.hypot(p.x - fs.x, p.z - fs.z) < 45) seen++;
    if (this.interior.active) seen = 0; // indoors, out of sight
    L.civilian = !L.civilian; this.avatar.setCivilian(L.civilian); this.life.seenChanging(seen);
    this.ui?.toast(L.civilian ? `Civilian clothes.${seen ? ` ${seen} people may have seen you change.` : ''} K to change back.` : `Suited up.${seen ? ` ${seen} people may have seen.` : ''}`, 3.5);
    return true;
  }
  /** Pick a real building near you that suits the job, as the workplace. */
  findWork(job) {
    const test = WORKPLACE[job]; if (!test) { this.life.setWork(null); return null; }
    const fs = this.fs, B = this.buildings; let best = -1, bd = Infinity;
    B.queryRadius(fs.x, fs.z, 2500, (i) => { const k = 4 * i, a = (B.bb[k + 2] - B.bb[k]) * (B.bb[k + 3] - B.bb[k + 1]) * 0.7, h = B.top[i] - B.base[i]; if (!test(h, a)) return; const d = Math.hypot((B.bb[k] + B.bb[k + 2]) / 2 - fs.x, (B.bb[k + 1] + B.bb[k + 3]) / 2 - fs.z); if (d < bd) { bd = d; best = i; } });
    if (best < 0) { this.life.setWork(null); return null; }
    const k = 4 * best, x = (B.bb[k] + B.bb[k + 2]) / 2, z = (B.bb[k + 1] + B.bb[k + 3]) / 2, ll = this.frame.toLL(x, z);
    this.life.setWork({ lat: ll.lat, lon: ll.lon, name: this.placeName(x, z), r: Math.hypot(B.bb[k + 2] - B.bb[k], B.bb[k + 3] - B.bb[k + 1]) / 2 }); return this.state.life.work;
  }

  /** Mouse and turn-key look, shared by walking inside and driving armor. */
  _look(dt, inp, turnKeys = true) {
    const a = this.aim, F = this.state.flags, sens = 0.0022 * (Number.isFinite(F.sens) ? F.sens : 1), inv = F.invertY ? -1 : 1;
    a.turnV = a.turnV || 0; a.turnV += (((turnKeys ? inp.turn : 0) || 0) * 2.1 - a.turnV) * (1 - Math.exp(-(inp.turn ? 7 : 12) * dt));
    a.yaw += inp.lookX * sens + a.turnV * dt * (Number.isFinite(F.turn) ? F.turn : 1); a.pitch = Math.max(-1.3, Math.min(1.3, a.pitch - inp.lookY * sens * inv));
  }
  _driveArmor(dt, inp) {
    this._look(dt, inp, false);
    const u = this.armor.driving, fs = this.fs; fs.x = u.x; fs.z = u.z; fs.y = u.y + 3; fs.vx = Math.sin(u.yaw) * u.speed; fs.vz = -Math.cos(u.yaw) * u.speed; fs.vy = 0; fs.mode = 'ground';
  }
  _walkInside(dt, inp) {
    const a = this.aim; this._look(dt, inp);
    const I = this.interior, T = this._trappedIn(I.building);
    const airport=I.shop?.airport,airportFlights=airport?this.aviation.sim.sample().filter(p=>p.from===airport||p.to===airport):[];
    const ev = I.step(dt, inp, a, { night: this.sky.uniforms.uNight.value, burning: T?.inc.type === 'fire',airportFlights });
    const fs = this.fs, [x, y, z] = I.eye(); fs.x = x; fs.z = z; fs.y = y - 0.62; fs.vx = fs.vy = fs.vz = 0; fs.mode = 'ground'; fs.yaw = a.yaw; fs.phasing = I.building;
    for (const e of ev) {
      if(e.kind==='occupant')this.town?.chatInterior(e.seed,e.activity);
      if (e.kind === 'rescue' && T) { this.director.rescueOne(T.inc.id); this.ui?.toast(`Carried out. ${Math.max(0, T.left - 1)} still inside.`, 3); }
      if (e.kind === 'exit') {
        let o=this._outsideOf(I.building,fs.x,fs.z);
        if(airport&&Math.hypot(o[0]-fs.x,o[1]-fs.z)<.1){
          // From a wide hall, stand outside the nearest perimeter instead of
          // leaving the interior mode while still embedded in the building.
          const ring=I.L.ring;let best=null;
          for(let k=0;k<ring.length;k++){
           const p=ring[k],q=ring[(k+1)%ring.length],dx=q[0]-p[0],dz=q[1]-p[1],len=Math.hypot(dx,dz);if(len<.1)continue;
           const t=Math.max(0,Math.min(1,((fs.x-p[0])*dx+(fs.z-p[1])*dz)/(len*len)));
           const x=p[0]+t*dx,z=p[1]+t*dz,d=Math.hypot(x-fs.x,z-fs.z);
           for(const sign of [-1,1]){const qx=x+sign*dz/len*3,qz=z-sign*dx/len*3;if(this.buildings.containsAt(qx,this.terrain.groundAt(qx,qz)+1,qz)<0&&(!best||d<best.d))best={x:qx,z:qz,d};}
          }
          if(best)o=[best.x,best.z];
        }
        if(airport&&Math.hypot(o[0]-fs.x,o[1]-fs.z)<.1){this.ui?.toast('Move nearer the exterior wall to leave.',3);continue;}
        I.leave();fs.phasing=-1;fs.x=o[0];fs.z=o[1];fs.y=this.terrain.groundAt(fs.x,fs.z)+1;
      }
      if (e.kind === 'buy') this.ui?.toast(this.market.sell(I.shop, e.item) ?? 'Nothing to buy here.', 3);
      if (e.kind === 'browse') { const it = I.shop.items[e.item]; this.ui?.toast(`${it.name} · ${it.tag ?? '$' + it.price.toFixed(2)}${it.left === 0 ? ' · sold out' : it.low ? ` · only ${it.left} left` : ''}`, 2); }
      if (e.kind === 'fly') { I.leave(); fs.mode = 'fly'; const fx = Math.sin(a.yaw), fz = -Math.cos(a.yaw); fs.vx = fx * 30; fs.vz = fz * 30; fs.vy = 4; fs.phasing = I.building; } // through the window: the normal breach code makes the hole
    }
  }
  /** A point just outside building i, nearest (x, z). */
  _outsideOf(i, x, z) {
    for (let r = 1; r < 60; r += 1) for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (this.buildings.containsAt(px, this.terrain.groundAt(px, pz) + 1, pz) < 0) return [px, pz]; }
    return [x, z];
  }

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
    const x0 = fs.x, z0 = fs.z, y0=fs.y;
    this.tunnels?.before();
    this.impacts = stepFlight(fs, {
      aimYaw: this.aim.yaw, aimPitch: fs.mode === 'fly' ? flyPitch : 0,
      throttle: inp.throttle, strafe: inp.strafe, lift: inp.lift, brake: inp.brake, boost: inp.boost, run: inp.run, jump: inp.jump, toggleFly: inp.toggleFly,
    }, dt, this.env);
    const p=!this.tunnels?.inside&&this.breakables.contact({x:x0,y:y0,z:z0},fs,[fs.vx,fs.vy,fs.vz],dt);
    if(p){fs.x=x0;fs.z=z0;fs.vx*=-.13;fs.vz*=-.13;}
    for (const e of this.impacts) { // impacts: energy-based (sim/impact.js). Breaking through leaves a hole; only big hits bring a building down
      if (e.kind === 'water-enter' || e.kind === 'water-exit') {
        this.bus.emit('water:surface',e);
        const pulse=e.water&&e.water!=='sea'?null:this.waterAction.impact(e);
        this.fx.emit('spray',e.point,pulse?.big?64:16,[0,pulse?.big?17:6,0],pulse?.big?13:3);
        if(e.kind==='water-enter')this.fx.emit('bubble',[e.point[0],e.point[1]-.28,e.point[2]],12,[fs.vx*.055,-Math.min(4,e.speed*.065),fs.vz*.055],.68);
        if(pulse?.big){
          const built = this.coastal.start(pulse.x,pulse.z,pulse.amp*.76);
          this.ui.toast(built?'Ocean shockwave · coastal surge spreading':'Ocean shockwave',2.8);
        }
      } else if (e.kind==='seabed' && e.speed>8) {
        this.fx.emit('dust',e.point,9,[0,1,0],2);
      } else if (e.kind === 'breach') {
        this.town?.noteInteriorIncident(e.id);
        const dmg = impactDamage(e.speed, e.absorbed), s = Math.min(1, e.speed / 400);
        const own = this.bridges?.owns(e.id); let solid = false; this.ruins._busy = true; try { this.damage.damage(e.id, dmg * (this.ruins.ready && !own ? 0.3 : 1), e.point, { fire: false, push: [fs.vx, fs.vy, fs.vz] }); } finally { this.ruins._busy = false; }
        if (!own && this.buildings.alive[e.id]) solid = this.ruins.tunnel(e.id, e.point, 2.2 + s * 2.6, [fs.vx, fs.vy, fs.vz]);
        if (!own) { this.city.addHole(e.point, 2.4 + s * 3.5); if (!solid) this.city.showInterior(e.id); }
        this.fx.emit('dust', e.point, 18 + s * 40, [0, 2, 0], 4 + s * 10); this.fx.emit('spark', e.point, 8, [0, 4, 0], 3);
        for (let k = 0; k < 2 + Math.round(s * 5); k++) this.physics.add({ pos: [e.point[0], e.point[1], e.point[2]], vel: [(fs.vx * 0.4) + (Math.random() - 0.5) * 12, Math.random() * 5, (fs.vz * 0.4) + (Math.random() - 0.5) * 12], radius: 0.5 + Math.random() * 0.6, mass: 120, kind: 'debris' });
        this.bus.emit('hero:impact', e);
      } else if (e.kind === 'building' && e.speed > SCRAPE_SPEED) {
        this.damage.damage(e.id, impactDamage(e.speed, 0), e.point, { fire: false, push: [fs.vx, fs.vy, fs.vz] });
        this.fx.emit('dust', e.point, 10, [0, 3, 0], 3); this.fx.emit('spark', e.point, 6, [0, 5, 0], 2);
        this.bus.emit('hero:impact', e);
      } else if (e.kind === 'ground' && e.speed > 150) {
        this.pits.hit(e.point[0], e.point[2], Math.min(15, 1.4 + e.speed / 42));
        this.fx.emit('dust', e.point, 40, [0, 8, 0], 14);
        this._shockwave(e.point, Math.min(60, e.speed / 8), Math.min(25, e.speed / 20)); // the landing knocks people off their feet
        this.bus.emit('hero:impact', e);
      }
    }
    const last=this.waterAction.lastWake;
    this.waterAction.skim({x:x0,y:y0,z:z0},fs,fs.hSpeed,(x,z)=>this.env.oceanBed(x,z)!=null);
    if(last!==this.waterAction.lastWake)this.fx.emit('spray',[fs.x,0,fs.z],5,[0,3,0],Math.min(9,2+fs.hSpeed*.02));
    if(fs.depth>1.5 && fs.speed>7 && this.waterAction.time>=(this._nextBubble??0)) {
      this._nextBubble=this.waterAction.time+.105;
      this.fx.emit('bubble',[fs.x,fs.y,fs.z],5,[-fs.vx*.037,1,-fs.vz*.037],1.8);
    }
    const ll = this.frame.toLL(fs.x, fs.z);
    hero.lat = ll.lat; hero.lon = ll.lon; hero.alt = fs.y; hero.yaw = fs.yaw; hero.mode = fs.mode; hero.tier = fs.tier;
    this.state.stats.distance += Math.hypot(fs.x - x0, fs.z - z0);
    this._reanchor();
  }

  /** Extra milliseconds for building the world while the device keeps up easily: it creeps up as long as frames come on time with room left, and drops at the first late one. */
  _spareMs(ms) {
    const cpu = this._cpuMs ?? 99, on = !(this.stability?.tier >= 1) && ms < 17.8 && cpu < 12.5; this._spare = on ? Math.min(8, (this._spare ?? 0) + 0.15) : Math.max(0, (this._spare ?? 0) - (ms > 24 ? 4 : 1)); return this._spare;
  }

  run() {
    // The next frame is scheduled before this one runs, so a throw can never end the loop silently. FrameGuard decides when to give up.
    this.guard = new FrameGuard({
      maxStreak: 20,
      onSoft: (e, gd) => { console.error(e); if (gd.total <= 3 || gd.total % 50 === 0) banner(`Something went wrong in the game (${errorText(e)}). It is still running.`, { ms: 8000 }); },
      onFatal: (e) => {
        cancelAnimationFrame(this._raf);this.crashWatch?.fail('repeated-frame-errors');try{this.save();}catch{}
        banner(`The game stopped after repeated errors (${errorText(e)}). Your last autosave is kept. Reload to continue.`, { reload: true });
      },
    });
    const loop = (t) => {
      this._raf = requestAnimationFrame(loop);
      const dt = (t - this._last) / 1000; this._last = t;
      if(this._contextLost||document.hidden)return;
      const cpu0 = performance.now(); { const v = Math.hypot(this.fs.vx || 0, this.fs.vy || 0, this.fs.vz || 0), slow = v < 12; frameBegins((this._thin ? (slow ? 22 : 9) : slow ? 8 : 6) + this._spareMs(dt * 1000)); } /* standing in an empty place, fill it fast; on the move, keep the picture moving */ this.guard.run(() => this.step(dt)); frameEnds(); if (this.speedTest.on) this.guard.run(() => this.speedTest.frame(dt, performance.now() - cpu0));
      this._cpuMs = performance.now() - cpu0;
      if(!document.hidden)(this.detailOffer??=new DetailOffer(this)).frame(dt*1000);
      if(!document.hidden&&this.renderer.info.render.frame>0)this.perfReport.frame(dt*1000,this.city.stats.cells>0,!this.paused&&!this.creator?.open);
      this._startSurvey?.();
      this.governor?.frame(dt * 1000);
      if(this.stability?.frame(dt*1000,!this.paused&&!this.creator?.open&&!this._contextLost,this.terrain.queue.length<8&&!this.stream.inflight)){this._applyStability();}
      if(this.startGraphics){
        if(this.stability?.tier||this.state.flags.autoRes===false||this.gfx.level!==0||this.state.flags.quality!==this.startGraphics.target){this.startGraphics=null;}
        else if(this.startGraphics.frame(dt*1000,this.terrain.queue.length<12)){
          const q=this.startGraphics.target;this.startGraphics=null;this.gfx.set(q);this.governor?.reset();
        }
      }
    };
    { // steady frame rate: lower the resolution a step when frames run long (not in automated tests, which run slowly on purpose)
      const auto = (!navigator.webdriver||this.stability?.enabled) && (PC_FAST||this.state.flags.autoRes !== false);
      this.governor = new Governor((k) => { if(this.stability?.enabled)this._resolution(k);else{this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.gfx.q.ratio) * k);this.gfx.resize();} }, { target: LOW_POWER ? 33.4 : 16.7, floor: PC_FAST?.5:LOW_POWER ? 0.7 : 0, window:PC_FAST?16:45,preferSpeed:PC_FAST });
      this.governor.enabled = auto;
      if(PC_FAST||this.startGraphics){this.governor.step=2;this.governor.hold=1200;}
      if(this.stability?.enabled)this._resolution(TOUCH?1:this.stability.tier>=2?.45:this.stability.tier===1?.64:PC_FAST?.72:1);
      if (!navigator.webdriver) this.renderer.debug.checkShaderErrors = false; // reading shader logs stalls parallel compiling
      // build the solar system and compile its shaders while nothing is happening, so leaving Earth doesn't freeze
      if (!PC_FAST && !navigator.webdriver && window.requestIdleCallback) setTimeout(() => window.requestIdleCallback((idle) => {
        // Don't warm a second 3D world while the current one is struggling.
        if (document.hidden || this._contextLost || this.stability?.tier || this.terrain.queue.length>8 || idle.timeRemaining()<12 || Governor.p90(this.governor.buf)>28) return;
        try { this.space._build(); this.renderer.compileAsync?.(this.space.scene, this.space.cam).catch(() => {}); } catch { /* built on entry instead */ }
      }), 20000);
    }
    this._raf = requestAnimationFrame(loop);
    if(PC_FAST&&globalThis.__MERIDIAN_HOSTED__&&!navigator.webdriver){
      const warm=()=>{
        // Don't compete with the world while the player is loading or flying
        // through large new areas. Cache only the versioned launch assets.
        if(this._contextLost||this.stability?.tier>=2||!this.paused&&(this.terrain.queue.length>12||this._roadJob||this._trafficDataJob)){setTimeout(warm,15000);return;}
        const save=()=>prepareCoreCache().catch(()=>{});
        if(window.requestIdleCallback)window.requestIdleCallback(save,{timeout:10000});else save();
      };setTimeout(warm,20000);
    }
    // Things the frame loop can't see: lost graphics context and errors thrown from UI event handlers.
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();this._contextLost=true;this.scans?.ease(2);this.crashWatch?.fail('webgl-context-lost');let saved=false;try{saved=this.save();}catch{}
      banner('Graphics reset detected. Simulation paused. '+(saved?'Progress saved. ':'Last autosave kept. ')+'Waiting for recovery, or reload in recovery mode.',{reload:true});
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this._contextLost=false;this._last=performance.now();this.terrain.contextRestored();if(this.stability){this.stability.enabled=true;this.stability.tier=2;this._applyStability();}
      document.getElementById('mbanner')?.remove();
      this.crashWatch?.recover('webgl-context-lost');
      this.ui?.toast('Graphics recovered. Recovery mode is active.',5);
    });
    addEventListener('error', (e) => { if (!this.guard.fatal) banner(`Something went wrong (${errorText(e.error || e.message)}).`, { ms: 8000 }); });
  }

  // Import/reset is a storage transaction, then reload. Never let pagehide,
  // a context loss or a final autosave write the outgoing game over that transaction.
  save() {
    if (this._reloadingSave) return false;
    this.state.t = this.clock.t;
    if(this.weather?.surface)this.state.world.weatherSurface=this.weather.surface.snapshot();
    const ok = saveToStorage(this.state, this._storage());
    this.lastSaveFailed = !ok;
    return ok;
  }
  replaceSavedState(state) {
    if (this._reloadingSave || !saveToStorage(state, this._storage())) return false;
    this._reloadingSave = true;
    this.paused = true;
    return true;
  }
  resetSavedState() {
    if (this._reloadingSave || !clearSaveStorage(this._storage())) return false;
    this._reloadingSave = true;
    this.paused = true;
    return true;
  }
}

export async function boot() {
  document.getElementById('mboot')?.remove();
  const loading = panel('<h2 style="margin:0 0 8px">Meridian</h2><div id="mload">Loading…</div>');
  const setMsg = (m) => { const el = document.getElementById('mload'); if (el) el.textContent = m; };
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
    CrashWatch.setLight(true);loading.remove();
    if(/WebGL/i.test(String(e?.message))){document.getElementById('game')?.remove();panel('<h2>Meridian needs WebGL</h2><p>Try Chrome, Edge or Firefox with hardware acceleration turned on.</p>');return null;}
    panel(`<h2 style="margin:0 0 8px">Meridian couldn't start</h2><p>${String(e && e.message || e).replace(/</g, '&lt;')}</p>`);
    return null;
  }
}

if (typeof document !== 'undefined' && !globalThis.__MERIDIAN_NO_AUTOBOOT__) {
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', boot); else boot();
}
