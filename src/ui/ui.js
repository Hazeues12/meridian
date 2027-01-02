import { fallsNear } from '../world/waterfalls.js';
import {labelOfPublicPlace,publicPlaceMatches,createPublicPlaceSearch} from '../data/public-places.js';
import { MAP_CREDITS } from '../space/maps.js';
import { OBIS_CREDIT } from '../world/ocean-life.js';
import {AdminLabelIndex,formatAdminName,sameAdminCountry} from '../data/admin-labels.js';
import {roadSpeed,placeLabel} from '../data/road-local.js';
import { CHICAGO_RUN } from '../sim/chicago-run.js';
import { SURGE_DEMO } from '../sim/coastal.js';
import { INLAND_DIVE_SITES } from '../world/water-column.js';
import { FLIGHT_DIVE_SITES } from '../world/underwater.js';
import { AQUATIC_HABITATS, AQUATIC_NAMES } from '../data/aquatic-habitats.js';
import {SHORE_LIFE_SITES} from '../world/shore-life.js';
import { WATER_WATCH } from '../data/water-types.js';
import { POP_CREDIT, POP_SOURCE } from '../data/crowd-population.js';
import { GB_SOURCE } from '../data/gb-traffic.js';
import { WORLDPOP_SOURCE, WORLDPOP_CREDIT } from '../data/live-crowds.js';
import { SHIPPING_ROUTES } from '../data/shipping-routes.js';
import { AIRPORTS, CIRCUITS } from '../sim/aviation.js';
import {AIRPORT_DIRECTORY_COUNT,AIRPORT_COUNTRY_COUNT,searchAirports} from '../data/airport-directory.js';
import {terminalPreview,terminalRecords} from '../world/airport-terminals.js';
import { WORLD_HUBS,regionAt } from '../data/world-regions.js';
import { WILDLIFE_SITES } from '../data/wildlife-sites.js';
import japanArrivals from '../data/japan-arrivals.json' with {type:'json'};
import offlineCities from '../data/offline-cities.json';
import {worldReferenceAudit,worldReferenceSummary,worldReferenceFor,worldReferenceSearch,referenceURL} from '../data/world-reference.js';
import {atlasLines,atlasSummary,atlasDescription,drawRoadAtlas,nearestAtlasRoad} from './road-atlas.js';
import { HeroicsUI } from './heroics-ui.js';
import { PhotoMode } from './photomode.js';
import ruralCorridors from '../data/rural-corridors.json';
import { PLACE_COUNT, findPlaces, parseMapCoordinates, indexedPlaceNear } from '../data/place-search.js';
import {createExpandedSearch,mergeExpandedPlaces} from '../data/expanded-places.js';
import { saveCurrentArea, savedAreaStatus, clearSavedAreas } from '../offline/area.js';
import { canPrepareOffline, offlineStatus, prepareOffline } from '../offline/install.js';
import hydro from '../data/world-hydro.json';
// All on-screen UI: HUD, objective + compass arrow, minimap, news feed, menu (status, world crises, firing range, life, fortress, controls, options, about) and the world map.
import { weatherName } from '../sim/liveweather.js';
import { STATUS, STATUS_ORDER } from '../config/status.js';
import { STATIONS } from './audio.js';
import { TIERS } from '../hero/flight.js';
import { INCIDENT_TYPES } from '../sim/incidents.js';
import { districtLL } from '../sim/reputation.js';
import { FIELD, MISSION_KM, MISSION_SECONDS } from '../sim/crises.js';
import { SHELLS, VEHICLES, makeVehicle, fire, status as vstatus, penetration } from '../sim/military.js';
import { PARTS } from '../sim/fortress.js';
import { SEA_PARTS } from '../sim/sea-city.js';
import { DEBT_CAP } from '../sim/life.js';
import { TOUCH,PC_FAST,setPcDetail } from '../core/device.js';
import { haversine } from '../core/geo.js';
import { US_STATES } from '../config/states.js';
import { QUALITY } from '../world/quality.js';
import { LOOKS } from '../world/film.js';
import { mappedHarborWater } from '../world/heightfield.js';
import { kitWords, MOVE_WORD, hasSenses } from '../hero/archetypes.js';
import { CrashWatch } from '../core/crashwatch.js';
import { REMAPPABLE, keyName } from '../core/input.js';
import { exportCode, importCode, hasPreviousSave, previousSave } from '../core/save.js';
import { spaceSpeedWords, distWords } from '../space/space.js';
import { LIVE, lateWords } from '../sim/bus-live.js';
import { surveyCredits } from '../data/survey-sources.js';
import { nearPlace } from '../sim/news.js';
import { timeWords } from '../sim/nav.js';
import { LOCAL } from '../data/localmap.js';
import { orthoAt, ORTHO_CREDITS } from '../data/ortho-sources.js';
import { BODIES as SPACE_BODIES } from '../space/ephemeris.js';

/** Incident goals are written for keyboard and mouse; on a touch screen, name the on-screen buttons instead. */
export function touchGoal(t,type) {
  if(type==='joyride')return 'Match the car’s speed. Hold Rescue beside it. Heat hurts the driver.';
  if(type==='brawl')return 'Land slowly nearby. Hold Rescue to send people home.';
  return t.replace(/\(right mouse\)/g, '(Freeze button)').replace(/\(left mouse/g, '(Heat button').replace(/throw cars at it with Q/g, 'throw cars at it with Grab / throw')
    .replace(/[Hh]old E/g, (m) => (m[0] === 'H' ? 'Hold Rescue' : 'hold Rescue')).replace(/keep holding E/g, 'keep holding Rescue');
}

const CSS = `
#marine-observer{position:fixed;inset:0;z-index:75;display:none;pointer-events:none;color:#e4fff6;font:14px/1.4 system-ui,sans-serif}
#marine-observer .marine-card{position:absolute;top:max(14px,env(safe-area-inset-top));left:14px;right:14px;max-width:520px;background:#10262de6;border:1px solid #5fa39a7d;border-radius:16px;padding:14px 16px;text-shadow:0 1px 3px #0009;pointer-events:auto}
#marine-observer small{color:#a9d7cf}#marine-observer h2{margin:3px 0;font-size:20px}#marine-observer p{margin:6px 0 9px}
#marine-observer a{color:#9cddd4}#marine-observer button{color:#ecfffa;background:#214e56;border:1px solid #568e92;border-radius:8px;padding:7px 12px;margin:5px 7px 0 0;cursor:pointer;touch-action:manipulation}
#marine-observer .marine-tip{position:absolute;bottom:max(18px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);white-space:nowrap;background:#10262de6;border-radius:18px;padding:7px 13px}
body.meridian-dive #mhud{display:none}body.meridian-dive #game{touch-action:none}

/* Leave menus and searchable text selectable. Gameplay gestures must not
   summon the native iOS selection or link callout over the canvas. */
#game,#mhud,#mtouch,#mtouch *{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
body>.mcap{position:fixed;left:50%;bottom:calc(19% + env(safe-area-inset-bottom));transform:translateX(-50%);max-width:min(560px,84vw);padding:6px 12px;border-radius:10px;background:rgba(6,10,20,.62);color:#fff;font:15px/1.35 system-ui,sans-serif;text-align:center;pointer-events:none;z-index:52;opacity:0;transition:opacity .35s}.mcap b{color:#f0c24b;font-weight:600}@media (pointer:coarse) and (orientation:portrait){body>.mcap{bottom:calc(27% + env(safe-area-inset-bottom));width:max-content}}@media (pointer:coarse) and (orientation:landscape){body>.mcap{bottom:92px;max-width:40vw;font-size:14px}}
#mhud{position:fixed;inset:0;pointer-events:none;font:13px/1.35 system-ui,sans-serif;color:#f2f6ff;text-shadow:0 1px 3px #000c;z-index:50;transition:opacity .3s}
#mhud.off>*:not(.toast):not(.attr){display:none!important}
#mhud .box{position:absolute;background:rgba(8,13,24,.5);border-radius:12px;padding:8px 12px;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
#mhud .bar{height:4px;background:rgba(255,255,255,.15);border-radius:3px;overflow:hidden;margin:5px 0 2px}
#mhud .bar>i{display:block;height:100%;width:0;transition:width .15s}
#mhud .place{top:16px;left:18px;transition:opacity .8s}#mhud .place b{display:block;font-size:22px;font-weight:700;letter-spacing:.2px}#mhud .place span{font-size:13px;opacity:.8}
#mhud .speedo{left:178px;bottom:18px;min-width:150px;padding:8px 12px}#mhud .speedo b{font-size:20px;font-weight:700}#mhud .speedo .sub{font-size:12px;opacity:.75}
#mhud .speedo .location-line,#mhud .speedo .road-name{opacity:.95;overflow-wrap:anywhere;max-width:260px}
#mhud .speedo .road-name{font-weight:680}
#mhud .rep{font-size:12px;margin-top:3px;transition:opacity .6s}
#mhud .top{top:14px;left:50%;transform:translateX(-50%);width:min(420px,60vw);padding:8px 14px;border-left:3px solid #ff5a3c}
#mhud .mm{bottom:14px;left:14px;padding:3px;border-radius:50%;opacity:.92}#mhud canvas{display:block;border-radius:50%;width:150px;height:150px}
#mhud .hint{bottom:18px;left:50%;transform:translateX(-50%);max-width:min(640px,60vw);text-align:center;transition:opacity .8s;font-size:12px}
#mhud .chips{bottom:18px;right:16px;display:flex;gap:6px;background:none;padding:0;backdrop-filter:none}#mhud .chip{padding:3px 9px;border-radius:9px;background:rgba(8,13,24,.6);font-size:11px;font-weight:700;letter-spacing:.4px}
#mhud .cross{position:absolute;left:50%;top:50%;width:12px;height:12px;margin:-6px 0 0 -6px;border:2px solid rgba(255,255,255,.6);border-radius:50%}
#mhud .toast{top:112px;left:50%;transform:translateX(-50%);max-width:min(560px,80vw);text-align:center;font-size:14px;font-weight:600;transition:opacity .5s}
#mhud .arrow{display:inline-block;width:18px;text-align:center;font-size:15px;color:#ff7a5c}
#mhud .attr{position:absolute;right:6px;bottom:3px;font-size:10px;opacity:.6}
#mhud.touch .place{top:10px;left:12px}#mhud.touch .place b{font-size:16px}#mhud.touch .speedo{left:12px;top:58px;bottom:auto;min-width:0}#mhud.touch .speedo b{font-size:15px}
#mhud.touch .top{left:auto;right:10px;transform:none;width:min(260px,46vw);font-size:12px}#mhud.touch .mm,#mhud.touch .chips{display:none}
#mhud.touch .toast{top:auto;bottom:170px;font-size:13px}#mhud.touch .hint{bottom:auto;top:50%;margin-top:44px}#mhud.touch .attr{bottom:auto;top:3px;right:50%;transform:translateX(50%)}
@media (max-width:1240px){#mhud:not(.touch) .hint{bottom:auto;top:150px}#mhud:not(.touch) .attr{left:470px;text-align:right}}
@media (orientation:landscape){#mhud.touch .attr{left:auto;right:max(8px,env(safe-area-inset-right));transform:none;max-width:30vw;text-align:right;font-size:8px;line-height:1.15}}
@media (orientation:landscape){
#mhud.touch .speedo{max-width:236px;padding:6px 10px}#mhud.touch .speedo .x{display:none}#mhud.touch .speedo .sub{font-size:11px}
#mhud.touch .place{position:absolute;top:58px;left:50%;transform:translateX(-50%);text-align:center;white-space:nowrap}
#mhud.touch .hint{top:auto;margin:0;bottom:max(10px,env(safe-area-inset-bottom));max-width:min(360px,40vw);font-size:11px;padding:5px 10px}
#mhud.touch .toast{top:auto;bottom:64px;max-width:min(360px,40vw);font-size:12px;padding:5px 10px}
}
@media (orientation:portrait){
#mhud.touch .attr{top:max(2px,env(safe-area-inset-top));left:8px;right:8px;transform:none;text-align:center;font-size:7.5px;line-height:1.1;opacity:.55}
#mhud.touch .speedo{top:calc(max(2px,env(safe-area-inset-top)) + 62px);left:8px;width:calc(50% - 26px);padding:6px 9px}
#mhud.touch .speedo .x{display:none}#mhud.touch .speedo .sub{font-size:11px}
#mhud.touch .top{top:calc(max(2px,env(safe-area-inset-top)) + 62px);right:8px;width:calc(50% - 30px);padding:6px 9px;font-size:11px}
#mhud.touch .speedo,#mhud.touch .top{pointer-events:auto;touch-action:manipulation;cursor:pointer}
#mhud.touch .small{backdrop-filter:none;-webkit-backdrop-filter:none;background:rgba(8,13,24,.34)}
#mhud.touch .speedo.small{width:auto;max-width:calc(50% - 26px)}#mhud.touch .speedo.small .sub{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#mhud.touch .speedo.small>.sub:not(:nth-child(2)):not(.location-line),#mhud.touch .speedo.small .rep{display:none}
#mhud.touch .top.small .goal{display:none}#mhud.touch .top.small>div:first-child>div{font-size:12px!important;line-height:1.2}
#mhud.touch .top .goal{display:block;line-height:1.25;overflow-wrap:break-word}
#mhud.touch .place{position:absolute;top:33%;left:50%;transform:translateX(-50%);text-align:center;white-space:nowrap}
#mhud.touch .toast{top:auto;bottom:calc(67% + 8px);width:max-content;max-width:min(86vw,330px);padding:5px 9px;font-size:11px;background:rgba(8,13,24,.7)}
#mhud.touch .hint{top:calc(33% + 58px);margin-top:0;max-width:86vw;font-size:11px;padding:5px 10px}
}
.mov{position:fixed;inset:0;background:rgba(5,9,18,.97);z-index:80;display:none;color:#dfe8f8;font:14px/1.45 system-ui,sans-serif;overflow:auto}
.mov .in{max-width:900px;margin:24px auto;padding:0 18px}.mov h2{margin:4px 0 10px}.mov h3{margin:14px 0 6px;font-size:15px;color:#9fc0ff}
.mov button,.mov select,.mov input,.mov textarea{font:inherit;background:#1a2640;color:#e8f0ff;border:1px solid #38507f;border-radius:7px;padding:5px 10px;cursor:pointer}
.mov button:hover{background:#243659}.mov button:disabled{opacity:.4;cursor:default}.mov .tabs{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}.mov .tabs .on{background:#38507f}
.mov .row{display:flex;gap:10px;align-items:baseline;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.07)}.mov .row b{min-width:240px}
.mov .tag{font-size:11px;font-weight:700;padding:1px 7px;border-radius:8px;min-width:58px;text-align:center}.tag.live{background:#1f6b46}.tag.partial{background:#8a6a12}.tag.stub{background:#6b2a2a}
.mov a{color:#9fc0ff}.mov .card{background:#101a2e;border:1px solid #2b3f66;border-radius:9px;padding:10px 12px;margin:8px 0}.mov .muted{color:#8da0c4}
.mov .states{display:grid;grid-template-columns:repeat(auto-fill,minmax(46px,1fr));gap:5px}.mov .states button{padding:8px 0}
.map-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:7px 0}
/* Full-screen menus have their own scroll area, including safe areas on phones. */
.mov .in{box-sizing:border-box;max-width:900px;margin:0 auto;padding:max(18px,env(safe-area-inset-top)) max(18px,env(safe-area-inset-right)) max(24px,env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left))}
.mov :focus-visible{outline:3px solid #ffd77a;outline-offset:2px}
.mov .row{flex-wrap:wrap;overflow-wrap:anywhere}.mov .row b{max-width:100%}
.mov button,.mov input,.mov select,.mov textarea{max-width:100%;box-sizing:border-box}
.mov .table-scroll{max-width:100%;overflow-x:auto}
.mov .tabs button{white-space:normal}.mov .tabs .on{border-color:#9fc0ff}
.mov button.on{background:#38507f;border-color:#9fc0ff;color:#fff}
@media(max-width:600px),(pointer:coarse){
.mov .in{padding-left:max(12px,env(safe-area-inset-left));padding-right:max(12px,env(safe-area-inset-right))}
.mov .row b{min-width:0!important}.mov .row{gap:5px 10px}
.mov button,.mov select,.mov input[type=search]{min-height:44px;font-size:16px}
.mov input[type=checkbox]{width:22px;height:22px;vertical-align:middle}
.mov input[type=range]{min-height:36px}
.mov input[type=search]{width:100%;margin-bottom:6px}
.mov textarea{font-size:16px!important}
body.mbig .mov button,body.mbig .mov select,body.mbig .mov input[type=search]{font-size:18px}
}
.mov canvas{max-width:100%;border:1px solid #38507f;border-radius:8px;cursor:crosshair}.mov pre{white-space:pre-wrap;margin:6px 0}
`;

function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (['checked','disabled','hidden','selected','multiple','required'].includes(k)) e.toggleAttribute(k, !!v); else e.setAttribute(k, v); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}
const fmtTime = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
const STREAM_CREDITS = 'Beach waves after Cozywater by Ohad Barzilay (MIT) · © OpenStreetMap contributors · Building heights: World Settlement Footprint 3D © DLR (CC BY 4.0), resampled · GeoNames (CC BY 4.0) · Toitū Te Whenua Land Information New Zealand (CC BY 4.0) · Overture Maps Foundation · OpenFreeMap · OpenMapTiles · AWS Terrain Tiles · Faroe coast: Copernicus GLO-30 · Photos: USDA, USGS · Sentinel-2 cloudless - s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017) · Weather: Open-Meteo, NWS, MET Norway · Fires, storms and volcanoes: NASA EONET · Rates By Exchange Rate API (exchangerate-api.com)';
const CONTROLS = [['Arrow keys', 'Up / Down: forward and back · Left / Right: turn'], ['W A S D', 'Forward, back, and slide sideways'], ['Mouse', 'Look and steer (click the game to capture the mouse). Without the mouse the camera settles behind you'], ['Space / C', 'Up / down (jump on foot)'], ['Shift', 'Boost one speed tier'], ['R / G or wheel', 'Speed tier up / down (1-5 sets it)'], ['F', 'Fly / walk'], ['B', 'Brake'], ['Left mouse', 'Heat vision'], ['Right mouse', 'Freeze breath (puts out fires)'], ['Q', 'Grab a car, machine or a whole building (if you are strong enough), press again to throw'], ['E', 'Facing a wall on foot: walk inside the building. Otherwise get into the nearest car and drive it (W/S, A/D or arrows, B brakes); E again to get out'], ['Inside a building', 'Walk with WASD, look with the mouse; Space / C on the stairs change floor; hold E by trapped people to carry them out; F flies out through a window'], ['E (hold)', 'At an emergency: rescue people / brace a failing building'], ['X', 'X-ray: see through nearby walls and the people inside (trapped people show red)'], ['V', 'Super-hearing: hear far-off emergencies from their direction (cries, sirens, fire); turn until they are in front of you'], ['K', 'Change between the hero and civilian clothes (on the ground)'], ['M', 'World map and fast travel'], ['T', 'Radio station'], ['N', 'Mute'], ['U', 'Hide or show the HUD'], ['Z', 'Camera: near / far. In a car: driver\'s seat / chase view'], ['P', 'Photo mode: free camera, time of day, save a picture'], ['J', 'Phone: messages, decisions, your secret'], ['Controller', 'Left stick fly · right stick look · RT heat · LT freeze · A up · B down · LB boost · RB grab/throw · X interact (hold to rescue) · Y fly/walk · D-pad speed · L3 x-ray · R3 hearing · Start menu · Back map'], ['Tab / Esc', 'Open menu · Esc closes it; Tab moves between controls'], ['H', 'This help'], ['Tab → Options', 'Invert look, look speed, turn speed']];

export class UI {
  constructor(game) {
    this.g = game; this.open = null; this.tab = 'dispatch'; this.t = 0; this.toastT = 0; this.hintT = TOUCH ? 9 : 30; this.mmT = 0; this.placeT = 0; this.place = ''; this._roadName=''; this.adminLabels=new AdminLabelIndex(window.__MERIDIAN_HOSTED__?(window.__MERIDIAN_BASE__??document.baseURI):null); this.range = { shell: 'medium', veh: 'medium', zone: 'front', slope: 30, v: null, log: [] }; this.lifeLog = [];
    document.head.append(h('style', {}, CSS));
    this._hud(); this._menu(); this._mapUi(); this._marineUi();
    this.ext = new HeroicsUI(this, h); game.photo = new PhotoMode(game); // threats, phone, powers, alerts; photo mode (P)
    const b = game.bus;
    b.on('incident:end', ({ headline }) => this.toast(headline, 6));
    b.on('incident:start', ({ incident: i }) => this.toast(`${INCIDENT_TYPES[i.type].label} ${nearPlace(i.place)}`, 4));
    addEventListener('keydown', (e) => { if (e.code === 'KeyN' && !e.repeat && !e.target.closest?.('[data-ui],input,textarea,select,button,[contenteditable]')) game.audio?.setMuted(!game.audio.muted); if (game.audio) game.audio.unlock(); });
    addEventListener('pointerdown', () => game.audio?.unlock());
  }


  /** The chosen hero type: its own hint line and words for every mission, alert and control (hero/archetypes.js). */
  setKit(a) {
    this.kit = a; this._chipKey = null;
    const fly = a.move === 'fly';
    this.hintEl.textContent = TOUCH
      ? `${a.name}: left stick to ${fly ? 'fly' : 'move'} · drag to look · ${fly ? 'Up / Down to climb' : 'Jump to leap'} · ${a.labels.primary} and ${a.labels.secondary} are your powers`
      : `${a.name} · ${a.controls} · Tab menu · H all controls`;
    this.hintT = TOUCH ? 9 : 30; this.hintEl.style.opacity = 1;
  }
  words(t) { const w = kitWords(t, this.kit, TOUCH); return TOUCH && w ? touchGoal(w) : w; }

  /** What the hero says, under the picture like a film caption. */
  caption(who, text, secs = 3) { const e = this.capEl ??= (() => { const d = h('div', { class: 'mcap', 'aria-live': 'polite' }); document.body.append(d); return d; })(); e.replaceChildren(h('b', {}, who), ' ' + text); e.style.opacity = 1; clearTimeout(this.capT); this.capT = setTimeout(() => { e.style.opacity = 0; }, secs * 1000); }
  toast(text, secs = 4) { text = this.words(text);
    if (TOUCH && innerHeight > innerWidth) { let y = innerHeight * 0.3; for (const e of [this.speedo, this.objEl]) if (e?.offsetHeight) y = Math.max(y, e.offsetTop + e.offsetHeight + 8); this.toastEl.style.top = Math.min(y, innerHeight * 0.55) + 'px'; this.toastEl.style.bottom = 'auto'; } else this.toastEl.style.top = this.toastEl.style.bottom = ''; // under the cards, never over them
    this.toastEl.textContent = text; this.toastEl.style.opacity = 1; this.toastT = secs; }

  _hud() {
    const R = this.hud = h('div', { id: 'mhud', class: TOUCH ? 'touch' : '' }); document.body.append(R);
    const bar = (color) => { const i = h('i', { style: `background:${color}` }); return { wrap: h('div', { class: 'bar' }, i), i }; };
    // place name: appears when you arrive somewhere new, then fades (the world is the show, not the HUD)
    this.placeB = h('b'); this.placeS = h('span'); this.placeEl = h('div', { class: 'place', style: 'opacity:0' }, this.placeB, this.placeS);
    // speed, height and energy in one small corner panel; trust and fear only show up when they change
    this.speedB = h('b'); this.speedS = h('div', { class: 'sub' }); this.wxLine = h('div', { class: 'sub' }); this.eBar = bar('#46d6ff'); this.eLabel = h('div', { class: 'sub', style: 'font-size:11px;opacity:.8;margin-top:2px' }); this.repEl = h('div', { class: 'rep', style: 'opacity:0' });
    this.detailS=h('div',{class:'sub',hidden:true,style:'color:#a8d0e4'});
    this.roadS=h('div',{class:'sub road-name',style:'color:#dcecff',hidden:true});
    this.areaS=h('div',{class:'sub location-line',style:'color:#dcecff',hidden:true});
    this.wildlifeS = h('div', { class: 'sub x', style: 'color:#d7ebbe' });
    this.aviationS = h('div', { role:'status', class:'sub x', style:'color:#c3eaff' });
    this.shipS=h('div',{role:'status',class:'sub x',style:'color:#a7e9dc'});
    this.civicS=h('div',{role:'status',class:'sub x',style:'color:#d4d7e8'});
    this.regionS=h('div',{class:'sub x',style:'color:#d6e3ff'});
    this.speedo = h('div', { class: 'box speedo' }, this.speedB, this.speedS, this.roadS, this.areaS, this.detailS, this.wxLine, this.eLabel, this.eBar.wrap, this.repEl, this.wildlifeS, this.aviationS, this.shipS, this.civicS, this.regionS);
    // the emergency card only exists while there is an emergency
    this.objTitle = h('div', { style: 'font-weight:700;font-size:14px' }); this.objGoal = h('div', { class: 'goal', style: 'opacity:.85;font-size:12px' }); this.objMeta = h('div', { style: 'font-size:12px;margin-top:2px' }); this.objBar = bar('#ff5a3c'); this.arrow = h('span', { class: 'arrow' }, '▲');
    this.objEl = h('div', { class: 'box top', style: 'display:none' }, h('div', { style: 'display:flex;gap:8px;align-items:center' }, this.arrow, this.objTitle), this.objGoal, this.objBar.wrap, this.objMeta);
    this.mm = h('canvas', { width: 168, height: 168 }); this.mmOff = document.createElement('canvas'); this.mmOff.width = this.mmOff.height = 42;
    this.hintEl = h('div', { class: 'box hint' }, TOUCH ? 'Left stick to fly · drag to look · Up / Down to climb · turn the phone sideways' : 'Arrows fly and turn · Space up · C down · Shift boost · mouse to look (click first) · U hides the HUD · Tab menu · H all controls');
    this.toastEl = h('div', { class: 'box toast', role:'status', style: 'opacity:0' }); this.chips = h('div', { class: 'box chips' }); this.cross = h('div', { class: 'cross', style: 'display:none' }); this.radioEl = h('div', { class: 'box', style: 'bottom:64px;right:16px;opacity:0;transition:opacity .4s' });
    if (TOUCH) for (const e of [this.speedo, this.objEl]) { e.classList.add('small'); e.setAttribute('role', 'button'); e.setAttribute('aria-label', 'Show or hide details'); e.addEventListener('click', () => { e.classList.toggle('small'); if (e === this.objEl) this.goalT = 0; }); } // phones: two slim cards, tap for the rest
    R.append(this.placeEl, this.speedo, this.objEl, h('div', { class: 'box mm' }, this.mm), this.hintEl, this.toastEl, this.chips, this.cross, this.radioEl);
    R.append(this.attrEl = h('div', { class: 'attr' }, TOUCH ? '© OpenStreetMap · Sentinel-2 cloudless by EOX · Overture · NASA · WorldPop · all credits: Menu' : STREAM_CREDITS)); this.attrEl.prepend(this.attrPhoto = h('span', {})); // required credit for the streamed map data (the full list is always in the menu)
    this.placeShowT = 0; this._repSeen = null; this.repShowT = 0;
    this.setHud(this.g.state.flags.hud !== false);
  }
  /** Show or hide the HUD (U key, or Options). Toasts and the map credit stay. */
  setHud(on) { this.hudOn = on; this.hud.classList.toggle('off', !on); this.g.state.flags.hud = on; }


  _overlay(title) {
    const o = h('div', { class:'mov', 'data-ui':'1', role:'dialog', 'aria-modal':'true', 'aria-label':title, tabindex:'-1' });
    const inn = h('div', { class:'in' }); o.append(inn); document.body.append(o);
    o.addEventListener('keydown', e => {
      if (this.g.input.onRebind) return; // let the explicit key-capture flow finish
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.setOpen(null); return; }
      if (e.key === 'Tab') {
        const controls = [...o.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], summary, [tabindex="0"]')].filter(el => el.getClientRects().length && !el.closest('[inert]'));
        const first=controls[0],last=controls.at(-1);
        if (!first || !controls.includes(document.activeElement) || (e.shiftKey && document.activeElement===first) || (!e.shiftKey && document.activeElement===last)) {
          e.preventDefault(); (e.shiftKey ? last : first)?.focus();
        }
      }
      e.stopPropagation(); // keyboard navigation inside a menu must never activate the hero
    });
    return {o,inn};
  }

  _menu() {
    const { o, inn } = this._overlay('Meridian menu'); this.menuO = o; this.menuIn = inn;
  }
  _mapUi() {
    const { o, inn } = this._overlay('World map'); this.mapO = o; this.mapIn = inn;
  }

  _marineUi() {
    this.marineOverlay=h('div',{id:'marine-observer','data-ui':'1'});
    document.body.append(this.marineOverlay);
    let drag=null;
    const canvas=this.g.canvas;
    // During normal play leave the canvas handling to InputMap.
    canvas.addEventListener('pointerdown',(e)=>{
      if(!this.g.marine?.active)return;
      drag={id:e.pointerId,x:e.clientX};
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove',(e)=>{if(this.g.marine?.active&&drag?.id===e.pointerId){
      this.g.marine.orbit(e.clientX-drag.x);drag.x=e.clientX;
    }});
    const release=(e)=>{
      if(canvas.hasPointerCapture?.(e.pointerId))canvas.releasePointerCapture(e.pointerId);
      drag=null;
    };
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,release);
  }
  dive(site) {
    const g=this.g;
    g.teleport(site.lat,site.lon,29);
    this.setOpen('dive');
    g.marine.enter(site);
    this.g.canvas.dataset.ui='1';
    document.body.classList.add('meridian-dive');
    const map=()=>{this.closeDive();this.setOpen('map')};
    const diveAction=(fn)=>{
      const act=()=>{if(g.marine.active)fn()};
      return {onclick:act,onpointerup:(e)=>{if(e.pointerType==='touch'){e.preventDefault();act()}}};
    };
    this.marineOverlay.replaceChildren(
      h('div',{class:'marine-card'}, h('small',{},'MARINE HABITATS · '+site.region),
        h('h2',{},site.name),h('div',{},site.biome),
        h('p',{},site.animal.map(id=>AQUATIC_NAMES[id]).join(' · ')),
        h('small',{},site.note,' ',h('a',{href:site.source,target:'_blank',rel:'noopener noreferrer'},'Habitat reference')),
        h('div',{},h('button',{id:'surface-from-dive',...diveAction(()=>this.closeDive())},'Surface'),
          h('button',{...diveAction(map)},'World map'))),
      h('div',{class:'marine-tip'},'Drag to look around · Simulated habitat'));
    this.marineOverlay.style.display='block';this.g.touch?.update();
  }
  closeDive() {
    this.g.marine.leave();
    this.marineOverlay.style.display='none';
    delete this.g.canvas.dataset.ui;
    document.body.classList.remove('meridian-dive');
    this.g.input.mouse.buttons=0;
    this.setOpen(null);this.g.touch?.update();
  }

  setOpen(which) {
    if (which === this.open) which = null;
    const previous = this.open;
    this.open = which; this.menuO.style.display = which === 'menu' || which === 'help' ? 'block' : 'none'; this.mapO.style.display = which === 'map' ? 'block' : 'none';
    if (previous !== which) {
      this.g.input.onRebind = null;
      this.g.input.clearTransient();
      this.g.touch?.releaseAll();
    }
    if (which) { try { document.exitPointerLock?.(); } catch { /* optional */ } }
    if (which === 'menu') this.renderMenu(); if (which === 'help') { this.tab = 'controls'; this.renderMenu(); } if (which === 'map') this.renderMap();
    this.g.paused = !!which;
    this.g.touch?.update();
    const panel = which === 'map' ? this.mapO : which === 'menu' || which === 'help' ? this.menuO : null;
    if (panel) { panel.scrollTop=0; panel.querySelector('button')?.focus({preventScroll:true}); }
    else if (!which && previous && previous !== 'dive') { this.g.canvas.tabIndex=-1; this.g.canvas.focus({preventScroll:true}); }
  }

  // ---------- per-frame ----------
  update(dt, inp) {
    const g = this.g; this.t += dt;
    if (inp.menu) this.setOpen('menu'); if (inp.map) { if (this.g.space?.active) this.g.space.togglePanel(); else this.setOpen('map'); } if (inp.help) this.setOpen('help');
    if (inp.phone) { this.tab = 'phone'; this.setOpen('menu'); }
    if (inp.photo && !this.open && g.photo) { g.photo.toggle(true); return; }
    if (inp.hud) { this.setHud(!this.hudOn); this.toast(this.hudOn ? 'HUD on' : 'HUD hidden (press U to bring it back)', 2.5); }
    if (inp.radio && g.audio) { g.audio.unlock(); g.audio.cycle(); }
    if (this.open) return;
    const fs = g.fs, hero = g.state.hero, p = g.powers, rep = g.rep, dist = districtLL(hero.lat, hero.lon), sp = Math.hypot(fs.vx || 0, fs.vy || 0, fs.vz || 0);
    this.speedB.textContent = roadSpeed(sp,this._roadCountry,!!g.driving);
    this.speedS.textContent = `${g.driving ? `Driving · ${g.driving.agent.car ? `${g.driving.agent.car.model.brand} ${g.driving.agent.car.model.model}` : 'car'}${g.driving.veh.skid > 0.3 ? ' · skidding' : ''}` : fs.depth > 1 && this.kit && this.kit.id !== 'paragon' ? 'Swimming' : fs.mode === 'fly' ? (this.kit && this.kit.id !== 'paragon' ? `${MOVE_WORD[this.kit.id]} · ${TIERS[fs.tier].name}` : TIERS[fs.tier].name) : this.kit?.id === 'velocity' && fs.hSpeed > 15 ? 'Running' : 'On foot'} · ${Math.round(Math.max(0, fs.y - g.env.groundAt(fs.x, fs.z)))} m up`;
    const flood=g.coastal?.at(fs.x,fs.z);
    { const n = g.transit?.nextUp?.rows?.[0]; if (n && fs.grounded && !g.driving && !g.metro?.active) this.speedS.textContent += ` · ${n.tram ? 'Tram' : 'Bus'} ${n.route} to ${n.to}: ${n.wait < 45 ? 'due' : Math.round(n.wait / 60) + ' min'}${n.live && lateWords(n) ? ', ' + lateWords(n) : ''}`; }
    if(flood&&fs.y<flood.level+2 && fs.depth<=.5)this.speedS.textContent+=` · Floodwater ${flood.depth.toFixed(1)} m`;
    { const inSpace = !!this.g.space?.active; const mmBox = this.mm.parentElement; if (mmBox && (mmBox.style.visibility === 'hidden') !== inSpace) mmBox.style.visibility = inSpace ? 'hidden' : ''; if (inSpace) this.objEl.style.display = 'none'; } // the street map and Earth emergencies mean nothing out here
    const SPc = this.g.space; if (SPc?.active && SPc.near) { // in space: speed against light, and the nearest world
      const kms = Math.hypot(...SPc.vel), nb = SPACE_BODIES[SPc.near.id], txt = spaceSpeedWords(kms);
      if (this.speedB.textContent !== txt) this.speedB.textContent = txt;
      this.speedS.textContent = `${SPc.grounded ? `Standing on ${nb.name} · gravity ${nb.g} m/s²` : `${nb.name} ${distWords(SPc.near.d - nb.r)}`} · speed tier ${this.g.fs.tier + 1} · M solar system`;
    }

    this.speedS.title='';
    if(fs.depth>.075){
      const dive=this.g.underwater,depth=fs.depth<10?fs.depth.toFixed(1):Math.round(fs.depth);
      const scan=dive.sensor?` · Sensor ~${Math.round(dive.range)} m`:'';
      this.speedS.textContent=`${depth} m underwater${scan} · ${TOUCH?'Up':'Space'} to surface`;
      if(dive.column?.estimated)this.speedS.textContent+=' · Estimated bed';
      else if(dive.column?.source?.startsWith('NOAA'))this.speedS.textContent+=` · NOAA bed ~${Math.round(dive.column.surface-dive.column.bed).toLocaleString()} m`;
      this.speedS.title=dive.column?.source??(dive.column?.estimated?'Gameplay estimate; depth data unavailable.':'');
      if(this.g.ocean?.zone)this.speedS.textContent+=` · ${this.g.ocean.zone}`;
      if(dive.nearby?.length)this.speedS.textContent+=` · ${dive.nearby.join(', ')}`;
    }
    const animalLabel = g.wildlife?.nearby ?? '';
    if (animalLabel !== this._animalLabel) {
      this._animalLabel = animalLabel;
      this.wildlifeS.textContent = animalLabel ? 'Wildlife nearby: ' + animalLabel : '';
    }
    if ((this._wxT = (this._wxT || 0) - dt) <= 0) { // local time and weather where you are
      this._wxT = 1; const lt = g.clock.local(hero.lat, hero.lon), w = g.weather, h12 = lt.hours % 12 || 12;
      const deg = Math.round((Math.atan2(w.wind.x, -w.wind.z) * 180) / Math.PI + 540) % 360, from = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
      this.wxLine.textContent = `${h12}:${String(lt.minutes).padStart(2, '0')} ${lt.hours < 12 ? 'AM' : 'PM'} ${lt.zone} · ${weatherName(w.kind)} · ${Math.round(w.temp)}°C · wind ${Math.round(w.windSpeed)} m/s from ${from}${w.source === 'simulated' ? ' (simulated)' : ''}${this.g.seaState?.now && (this.g.fs.depth > 0.1 || this.g.env?.waterColumn?.(this.g.fs.x, this.g.fs.z) || (this.g.env?.groundAt?.(this.g.fs.x, this.g.fs.z) ?? 1) < 1) ? ' · ' + this.g.seaState.words() : ''}`;
    }
    const airLabel=g.aviation?.nearby??'';
    if(airLabel!==this._airLabel){this._airLabel=airLabel;this.aviationS.textContent=airLabel;}
    const shipLabel=g.shipping?.nearby??'';
    if(shipLabel!==this._shipLabel){this._shipLabel=shipLabel;this.shipS.textContent=shipLabel;}
    if((this._civicTimer=(this._civicTimer??0)-dt)<=0){
      this._civicTimer=.45;
      const counts={police:0,relief:0};
      if(g.fs.y-(g.terrain?.groundAt(g.fs.x,g.fs.z)??0)<170)
        for(const a of g.traffic?.cars??[])if(a.service&&!a.dead&&!a.detached&&Math.hypot(a.x-g.fs.x,a.z-g.fs.z)<420)counts[a.service]++;
      const civic=[counts.police?counts.police+' police patrol'+(counts.police===1?'':'s'):'',counts.relief?'Guard relief truck':''].filter(Boolean).join(' · ');
      if(civic!==this._civicLabel){this._civicLabel=civic;this.civicS.textContent=civic;}
    }
    this.eBar.i.style.width = `${Math.min(100, hero.energy)}%`; this.eBar.i.style.background = p.exhausted ? '#7a8799' : hero.energy > 100 ? '#ffd54a' : '#46d6ff'; // gold: overcharged from orbit
    const capE = p.cap ?? 100, RS = this.kit?.resource, full = hero.energy >= capE - 0.5 && !p.heat.on && !p.freeze.on;
    this.eBar.i.style.width = `${Math.min(100, (hero.energy / Math.max(1, capE)) * 100)}%`; if (RS && this.kit.id !== 'paragon' && !p.exhausted) this.eBar.i.style.background = '#' + RS.color.toString(16).padStart(6, '0');
    this.eBar.wrap.style.visibility = full ? 'hidden' : 'visible'; // full energy is not news
    const lbl = full ? '' : `${RS?.name || 'Energy'} ${Math.round(hero.energy)}/${Math.round(capE)}`; if (this.eLabel.textContent !== lbl) this.eLabel.textContent = lbl;
    const tr = Math.round(rep.trust(dist)), fe = Math.round(rep.fear(dist)), key = `${dist}|${tr}|${fe}`;
    if (this._repSeen !== null && key !== this._repSeen && this._repSeen.split('|')[0] === dist) this.repShowT = 6;
    this._repSeen = key; this.repShowT -= dt;
    this.repEl.textContent = `Trust ${tr > 0 ? '+' : ''}${tr} · Fear ${fe}`; this.repEl.style.opacity = this.repShowT > 0 ? 1 : 0; this.repEl.hidden = TOUCH && this.repShowT <= 0;
    this.placeT -= dt;
    if (this.placeT <= 0) {
      this.placeT = 1; { const q = this.g.state.hero, s = this.g.space?.active || LOCAL ? null : orthoAt(q.lat, q.lon), t = s ? `Photo: ${s.credit} · ` : ''; if (this.attrPhoto.textContent !== t) this.attrPhoto.textContent = t; } // whose aerial photo is on the ground here
      const cov=g.stream.coverageAt(hero.lat,hero.lon),mode=cov.mode;
      const localDetail=mode==='loading'?'Loading local map…':mode==='overview'?'Overview · no local map tile':cov.estimated&&cov.roads?'Main roads real · side streets and houses estimated':'';
      this.detailS.hidden=!localDetail;
      if(this.detailS.textContent!==localDetail)this.detailS.textContent=localDetail;
      const driving=!!(g.driving||g.armor?.driving),above=fs.y-g.env.groundAt(fs.x,fs.z);
      const yaw=g.driving?.veh.yaw??fs.yaw;
      const street=g._trafficAt?.frame===g.frame&&!g.space?.active&&!g.interior?.active&&!(fs.depth>.45)
        ?g.traffic?.roadContext(fs.x,fs.z,fs.y,{hx:driving?Math.sin(yaw):fs.vx,hz:driving?-Math.cos(yaw):fs.vz,
          driving,above:driving||fs.mode!=='fly'?0:above,prior:this._roadName}):null;
      this._roadName=street?.name??'';
      const streetLabel=street?.name?(street.near?'Near ':'')+street.name:street&&!street.near?'Unnamed mapped road':'';
      this.roadS.hidden=!streetLabel;this.roadS.textContent=streetLabel;
      const profile=regionAt(hero.lat,hero.lon);this._roadCountry=profile.id;
      const admin=!g.space?.active&&profile.id?this.adminLabels.at(hero.lat,hero.lon,profile.country,profile.sourceName):null;
      const name=this._placeName(profile,admin);
      this.areaS.hidden=!!g.space?.active||!name;this.areaS.textContent=name;
      const line=profile.side&&profile.style!=='polar'&&above<300?(profile.side===-1?'Left-hand traffic':'Right-hand traffic'):'';
      if(line!==this.regionS.textContent)this.regionS.textContent=line;
      if (name !== this.place) { this.place = name; const [a, ...b] = name.split(', '); this.placeB.textContent = a; this.placeS.textContent = b.join(', '); this.placeShowT = 4.5; }
    }
    this.placeShowT -= dt; this.placeEl.style.opacity = this.placeShowT > 0 ? 1 : 0;
    this._objective(); this._chips(inp); this.ext.update(dt); if (!TOUCH) this._minimap(dt);
    this.hintT -= dt; this.hintEl.style.opacity = this.hintT > 0 ? 1 : 0;
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) this.toastEl.style.opacity = 0; }
    const a = g.audio; if (a && a.stationShown > 0) { a.stationShown -= dt; this.radioEl.textContent = `♪ ${a.stationName}`; this.radioEl.style.opacity = a.stationShown > 0 ? 1 : 0; }
    this.cross.style.display = p.heat.on || p.freeze.on || p.held ? 'block' : 'none';
  }


  _mapDetail(){
    const g=this.g,h=g.state.hero,r=g.stream.coverageAt(h.lat,h.lon);
    if(r.mode==='mapped')return `Current tile: ${r.roads} mapped surface sections${r.mapOnly?' · '+r.mapOnly+' map-only roads':''}${r.roadSource?' · '+r.roadSource:''} · ${r.buildings} mapped building footprints${r.supplement ? ` · ${r.supplement} from Overture` : ''}${r.localFootprints ? ` · ${r.localFootprints} from LINZ` : ''}.`;
    if(r.mode==='open')return 'Current tile: mapped water or open land; no roads or buildings in this tile.';
    if(r.mode==='loading')return 'Current tile: requesting local map detail. The global overview is already available.';
    return 'Current tile: global overview only. Local detail is unavailable here right now.';
  }

  _placeName(profile={},admin=null) {
    const g=this.g,ll=g.state.hero;
    if(g.space?.active)return '';
    const district=g.stream?.placeNear(g.fs.x,g.fs.z);
    const settlement=g.stream?.placeNear(g.fs.x,g.fs.z,true);
    const labels=[],falls=fallsNear(ll.lat,ll.lon);if(falls)labels.push(falls);
    let mark=null,md=230;for(const r of g.landmarks?.live?.values()??[]){const d=Math.hypot(r.x-g.fs.x,r.z-g.fs.z);if(d<md){md=d;mark=r.L.name;}}if(mark)labels.push(mark);
    const reach={city:12000,town:3000,village:1100,hamlet:500},nearby=p=>(Math.hypot(p.x-g.fs.x,p.z-g.fs.z)>(reach[p.cls]??1500)?'Near ':'')+placeLabel(p); // a city is its whole area, not the dot on the map
    if(!settlement||/hamlet|village/.test(settlement.cls)){const w=g.stream?.wildNear?.(g.fs.x,g.fs.z);if(w?.peak)labels.push((w.distance>350?'Near ':'')+w.peak.name);if(w?.park&&(!district||/national/.test(w.park.cls)||/National Park/.test(w.park.name)))labels.push(w.park.name);}
    if(district && district!==settlement)labels.push(nearby(district));
    if(settlement)labels.push(nearby(settlement));
    const indexed=profile.id&&!settlement?(indexedPlaceNear(ll.lat,ll.lon,profile.country)??
      (profile.sourceName!==profile.country?indexedPlaceNear(ll.lat,ll.lon,profile.sourceName):null)):null;
    if(indexed)labels.push((indexed.distance>420?'Near ':'')+indexed.name);
    if(!settlement&&!indexed&&profile.id){
      let city=null,range=20000;
      for(const c of g.packs.world.header.cities){
        if(!sameAdminCountry(c.country,profile.country)&&!sameAdminCountry(c.country,profile.sourceName)&&!sameAdminCountry(c.country,admin?.country))continue;
        if(Math.abs(c.lat-ll.lat)>.23)continue;
        const d=haversine(ll.lat,ll.lon,c.lat,c.lon);
        if(d<range){city=c.name;range=d;}
      }
      if(city)labels.push((district&&range<14000?'':'Near ')+city); // in one of its districts is in the city
    }
    if(admin?.name){
      const formatted=formatAdminName(admin),qualified=formatted!==admin.name;
      if(!qualified)for(const l of [admin.name,'Near '+admin.name])if(labels.includes(l))labels.splice(labels.indexOf(l),1);
      labels.push(formatted);
      if(admin.nation)labels.push(admin.nation);
    }
    if(profile.id)labels.push(profile.country);
    if(!labels.length&&!g.space?.active){
      for(const r of SHIPPING_ROUTES){
        const i=[r.points[0],r.points.at(-1)].findIndex(end=>haversine(ll.lat,ll.lon,...end)<2600);
        if(i>=0){labels.push('Near '+r.ports[i]);break;}
      }
    }
    if(!labels.length)labels.push(`${ll.lat.toFixed(3)}, ${ll.lon.toFixed(3)}`);
    return [...new Set(labels.filter(Boolean))].join(', ');
  }

  _objective() {
    if (TOUCH) { const t = this.objEl.style.display === 'none' ? '' : this.objTitle.textContent; if (t !== this._goalOf) { this._goalOf = t; if (t) { this.goalT = 7; this.objEl.classList.remove('small'); } } else if (this.goalT > 0 && (this.goalT -= 1 / 60) <= 0) this.objEl.classList.add('small'); } // a new call explains itself, then steps aside
    const g = this.g, fs = g.fs, hear = g.powers.hearing, reach = hear ? 40000 : 4000;
    this.objBar.wrap.style.visibility = 'hidden';
    this.arrow.style.visibility = 'hidden';
    if (g.space?.active) { this.objEl.style.display = 'none'; return; }
    // Automatic alerts can set trackedRescue while an unrelated player route is
    // underway. The explicit Map choice remains authoritative until Dispatch is chosen.
    if (g.nav?.to?.source === 'travel') this.trackedRescue = null;
    let explicit = null, nearest = null, bd = Infinity, trackedOpen = false;
    for (const i of g.director.active()) {
      if (i.status !== 'open') continue;
      if (i.id === this.trackedRescue) trackedOpen = true;
      const s = g.director.guideTo(i);
      if (!s) continue;
      const d = Math.hypot(s.x - fs.x, s.z - fs.z);
      if (i.id === this.trackedRescue) explicit = { i, s, d };
      if (d < bd && d < reach) { bd = d; nearest = { i, s, d }; }
    }
    if (!trackedOpen) this.trackedRescue = null;
    let best = explicit;
    const nav = !best ? g.nav?.info() : null;
    const run = !best ? g.market?.status() : null;
    if (run && nav?.source === 'travel') { this.objEl.style.display = 'block'; this.objTitle.textContent = run.title; this.objGoal.textContent = run.text; this.objMeta.textContent = `${Math.round(nav.km * 1000)} m ${nav.word}`; this.arrow.style.visibility = 'visible'; this.arrow.style.transform = `rotate(${nav.brg - g.aim.yaw}rad)`; return; }
    const arc = !best && nav?.source !== 'travel' ? g.arcs?.current() ?? g.plot?.current() : null;
    const navText = n => `${n.km < 10 ? n.km.toFixed(1) : Math.round(n.km).toLocaleString('en-US')} km ${n.word}${n.speed >= 5 ? ' · about ' + timeWords(n.eta) : ' · start moving for ETA'}`;
    const point = n => { this.arrow.style.visibility = 'visible'; this.arrow.style.transform = `rotate(${n.brg - g.aim.yaw}rad)`; };
    if (arc) {
      this.objEl.style.display = 'block'; this.objTitle.textContent = arc.title;
      this.objGoal.textContent = TOUCH ? touchGoal(this.words(arc.text)) : this.words(arc.text);
      if (nav?.source === 'story') { point(nav); this.objMeta.textContent = navText(nav); }
      else this.objMeta.textContent = 'Menu → Missions → Show me the way';
      return;
    }
    if (nav) {
      this.objEl.style.display = 'block'; point(nav);
      this.objTitle.textContent = `To ${nav.name}${g.nav.auto ? ' · autopilot' : ''}`;
      this.objGoal.textContent = navText(nav);
      this.objMeta.textContent = g.nav.auto ? 'Steer to take over' : 'World map → Cancel route';
      return;
    }
    best ||= nearest;
    const tr = !best ? g.training?.current() : null;
    if (tr) { this.objEl.style.display = 'block'; this.objTitle.textContent = tr.title; this.objGoal.textContent = TOUCH ? touchGoal(this.words(tr.text)) : tr.text; this.objMeta.textContent = tr.need > 1 ? `${tr.need >= 100 ? Math.round(tr.n) + ' / ' + tr.need + ' m' : tr.n + ' / ' + tr.need}` : ''; return; }
    this.objEl.style.display = best && !this.g.space?.active ? 'block' : 'none';
    if (!best) return;
    const { i, s, d } = best, T = INCIDENT_TYPES[i.type], brg = Math.atan2(s.x - fs.x, -(s.z - fs.z));
    this.arrow.style.visibility = 'visible'; this.arrow.style.transform = `rotate(${brg - g.aim.yaw}rad)`;
    const rescue = g.director.rescueAt(i, fs);
    const interact = TOUCH ? 'Rescue' : 'E';
    const near = rescue?.canRescue || rescue?.distance < 45;
    let goal = TOUCH ? touchGoal(kitWords(T.goal, this.kit, true),i.type) : this.words(T.goal);
    if(i.type==='bridge'){
      if(!near)goal='Follow the river east to the orange beacon.';
      else if(!rescue.atAltitude)goal=rescue.height>0?'Descend to the bridge deck.':'Climb to the bridge deck.';
      else if(rescue.distance>=13)goal='Move closer to the stranded vehicles.';
      else if(!rescue.steady)goal='Slow down to steady the stranded vehicles.';
      else if(i.hazard>0)goal=`Hold ${interact} to secure the vehicles.`;
      else goal=`Keep holding ${interact} to evacuate the four people.`;
    } else if (near && rescue?.remaining) {
      if (!rescue.atAltitude) goal = rescue.height > 0 ? 'Descend to street level to reach the rescue zone.' : 'Climb to the rescue zone.';
      else if (rescue.canBrace) goal = `Hold ${interact} to brace the structure.`;
      else if (rescue.canRescue) goal = `Hold ${interact} to ${rescue.verb || 'evacuate people'}${rescue.batch > 1 ? ` (${rescue.batch} at a time)` : ''}.`;
    } else if (rescue?.remaining === 0 && i.civilians && i.hazard > 0 && T.weak === 'freeze') {
      goal = TOUCH ? 'Everyone is out. Use Freeze to finish containing the hazard.' : 'Everyone is out. Use freeze breath (right mouse) to finish containing the hazard.';
    }
    this.objTitle.textContent = `${T.label}${T.status === 'partial' ? ' (partial)' : ''} · ${i.place}`;
    this.objGoal.textContent = goal;
    this.objBar.wrap.style.visibility = 'visible'; this.objBar.i.style.width = `${Math.max(0, i.hazard)}%`;
    this.objMeta.textContent = `${d > 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'} · ${fmtTime(i.timer)} left${i.civilians ? ` · ${i.saved}/${i.civilians} saved` : ''}${rescue?.progress ? ` · Rescue ${Math.floor(rescue.progress * 100)}%` : ''}`;
  }



  _chips(inp) {
    const p = this.g.powers, w = this.g.weather, on = [];
    const KL = this.kit?.labels; if (p.heat.on) on.push((KL?.primary || 'Heat').toUpperCase()); if (p.freeze.on) on.push((KL?.secondary || 'Freeze').toUpperCase()); if (this.g.kits?.slow) on.push('BULLET TIME'); if (this.g.kits?.swing) on.push('SWINGING'); if (p.held) on.push('HOLDING'); if (p.xray) on.push(p.xraySeen ? `X-RAY · ${p.xraySeen.total} people${p.xraySeen.danger ? ` · ${p.xraySeen.danger} trapped` : ''}` : 'X-RAY'); if (p.hearing) on.push('HEARING'); if (this.g.interior?.active) on.push(this.g.interior.label); const MS = this.g.crises?.mission(); if (MS) on.push(`MISSION · ${MS.a} · ${MS.missionKm != null ? (MS.missionKm < MISSION_KM ? `in the area ${Math.round(100 * (MS.missionT || 0) / MISSION_SECONDS)}%` : `${Math.round(MS.missionKm)} km`) : 'fly there'}`); const LF = this.g.state.life; if (LF.civilian) on.push(`CIVILIAN${LF.shiftT ? ` · shift ${Math.round(LF.shiftT / 1.2)}%` : ''}`); const av = this.g.armor?.driving; if (av) on.push(`ARMOR · ${av.state} · gun ${av.reload <= 0 ? 'ready' : 'loading'}`); if (p.exhausted) on.push('EXHAUSTED');
    if (w.wet > 0.15 || w.snow > 0.15 || w.kind === 'fog') on.push(w.kind === 'storm' ? 'STORM' : w.snow > w.wet ? 'SNOW' : w.kind === 'fog' ? 'FOG' : 'RAIN'); if (this.g.audio?.muted) on.push('MUTED');
    const key = on.join(); if (key === this._chipKey) return; this._chipKey = key; this.chips.replaceChildren(...on.map((t) => h('span', { class: 'chip' }, t))); this.chips.style.display = on.length ? 'flex' : 'none';
  }

  _minimap(dt) {
    const g = this.g, fs = g.fs, R = 2500, ctx = this.mm.getContext('2d'), S = 168, C = S / 2;
    this.mmT -= dt;
    if (this.mmT <= 0) {
      this.mmT = 0.7; const oc = this.mmOff.getContext('2d'), im = oc.createImageData(42, 42);
      for (let iz = 0; iz < 42; iz++) for (let ix = 0; ix < 42; ix++) {
        const ll = g.frame.toLL(fs.x + ((ix + 0.5) / 42 - 0.5) * 2 * R, fs.z + ((iz + 0.5) / 42 - 0.5) * 2 * R), land = g.hf.isLand(ll.lat, ll.lon), o = 4 * (iz * 42 + ix);
        im.data[o] = land ? 64 : 22; im.data[o + 1] = land ? 86 : 52; im.data[o + 2] = land ? 70 : 88; im.data[o + 3] = 255;
      }
      oc.putImageData(im, 0, 0);
      // real map: the same painted images the ground uses, coarse level first, then the detailed one on top
      const mc = (this.mmMap ||= Object.assign(document.createElement('canvas'), { width: 256, height: 256 })).getContext('2d'), sc = 256 / (2 * R);
      mc.imageSmoothingEnabled = true; mc.drawImage(this.mmOff, 0, 0, 256, 256);
      let any = false;
      for (const k of [1, 0]) for (const d of g.terrain.drapeImages?.(k) || []) {
        const dx = (d.x0 - (fs.x - R)) * sc, dz = (d.z0 - (fs.z - R)) * sc, w = d.S * sc;
        if (dx > 256 || dz > 256 || dx + w < 0 || dz + w < 0) continue;
        mc.drawImage(d.bitmap, dx, dz, w, w); any = true;
      }
      this.mmReal = any;
    }
    ctx.clearRect(0, 0, S, S); ctx.save(); ctx.beginPath(); ctx.arc(C, C, C, 0, 7); ctx.clip(); ctx.translate(C, C); ctx.rotate(-g.aim.yaw);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(this.mmReal ? this.mmMap : this.mmOff, -C, -C, S, S);
    const reach = g.powers.hearing ? 40000 : R;
    for (const i of g.director.active()) {
      const s = g.director.siteOf(i.id); if (!s) continue; let x = ((s.x - fs.x) / (2 * R)) * S, y = ((s.z - fs.z) / (2 * R)) * S; const d = Math.hypot(x, y);
      if (Math.hypot(s.x - fs.x, s.z - fs.z) > reach) continue; if (d > C - 6) { x *= (C - 6) / d; y *= (C - 6) / d; }
      ctx.fillStyle = i.status === 'open' ? '#ff5a3c' : i.status === 'success' ? '#4cd98a' : '#888'; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 7); ctx.fill();
    }
    ctx.restore(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(C, C - 7); ctx.lineTo(C + 5, C + 6); ctx.lineTo(C - 5, C + 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd77a'; ctx.font = '700 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText('N', C - Math.sin(g.aim.yaw) * (C - 10), C - Math.cos(g.aim.yaw) * (C - 10) + 4);
  }

  // ---------- menu ----------
  renderMenu() {
    const prior = this.menuIn.contains(document.activeElement) ? document.activeElement : null, priorTab=prior?.dataset.menuTab;
    const g = this.g, tabs = [['dispatch', 'Rescue Dispatch'], ['status', 'Status'], ['world', 'World'], ['range', 'Range'], ['life', 'Life'], ['fortress', 'Fortress'], ['sea', 'Under the sea'], ...this.ext.tabs(), ['controls', 'Controls'], ['options', 'Options'], ['about', 'About']];
    const body = h('div'), put = body.append.bind(body); body.append = (...k) => put(...k.flat(9).filter((x) => x != null && x !== false)); // a list or an empty item is fine anywhere
    const draw = { dispatch: () => this._tDispatch(body), status: () => this._tStatus(body), world: () => this._tWorld(body), range: () => this._tRange(body), life: () => this._tLife(body), fortress: () => this._tFortress(body), sea: () => this._tSea(body), controls: () => this._tControls(body), options: () => this._tOptions(body), about: () => this._tAbout(body) };
    if (!this.ext.draw(this.tab, body)) (draw[this.tab] || draw.status)();
    if (this.tab === 'options') this.ext.options(body);
    this.menuIn.replaceChildren(h('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, h('h2', {}, 'Meridian'), h('button', { onclick: () => this.setOpen(null) }, TOUCH ? 'Resume' : 'Resume (Esc)')),
      h('div', { class: 'tabs' }, tabs.map(([id, label]) => h('button', { class: id === this.tab ? 'on' : '', 'data-menu-tab':id, 'aria-pressed':String(id===this.tab), onclick: () => { this.tab = id; this.renderMenu(); } }, label))), body);
    // Rendering a tab replaces its controls. Keep focus within the new menu rather than dropping it onto the world.
    if(prior) {
      const replacement = priorTab ? [...this.menuIn.querySelectorAll('[data-menu-tab]')].find(el=>el.dataset.menuTab===priorTab) :
        [...this.menuIn.querySelectorAll('button,input,select,textarea')].find(el=>el.tagName===prior.tagName && el.textContent===prior.textContent && el.type===prior.type && (el.tagName==='BUTTON' || el.getAttribute('aria-label')===prior.getAttribute('aria-label') && el.getAttribute('placeholder')===prior.getAttribute('placeholder')));
      (replacement || this.menuIn.querySelector('[aria-pressed="true"]') || this.menuIn.querySelector('button'))?.focus({preventScroll:true});
    }
  }
  _again() { this.renderMenu(); }

  _tDispatch(b) {
    const g = this.g;
    const open = g.director.active().filter((i) => i.status === 'open');
    const track = (i) => { g.nav?.clear(); this.trackedRescue = i.id; g.save(); this.setOpen(null); this.toast('Follow the orange beacon', 3); };
    b.append(h('h3', {}, 'Rescue Dispatch'),
      h('p', { class: 'muted' }, 'Pick up a rescue call, follow its orange beacon, and get down to street level to help. Tracking a call switches off your previous route.'),
      open.some(i => i.id === this.trackedRescue) ? h('button', { onclick: () => { this.trackedRescue = null; this._again(); } }, 'Use nearby alerts instead') : '');
    for (const i of open) {
      const r = g.director.rescueAt(i, g.fs);
      b.append(h('div', { class: 'card' }, h('b', {}, `${INCIDENT_TYPES[i.type].label} · ${i.place}`),
        h('div', { class: 'muted' }, `${Math.round(r.distance)} m away · ${fmtTime(i.timer)} left${i.civilians ? ` · ${i.saved}/${i.civilians} saved` : ''}`),
        h('button', { 'data-track-call': i.id, onclick: () => track(i) }, this.trackedRescue === i.id ? 'Resume tracking' : 'Track call')));
    }
    const chicagoNote=h('p',{class:'muted',role:'status'},'Fly the Chicago River and rescue four people on the Michigan Avenue bridge.');
    b.append(h('div',{class:'card'},h('b',{},CHICAGO_RUN.title),chicagoNote,
      h('button',{id:'chicago-rescue',onclick:()=>{
        if(g.startChicagoRun())this.setOpen(null);
        else chicagoNote.textContent='Start this flight route as a flying hero, not in civilian mode.';
      }},'Start Chicago River Rescue')));
    b.append(h('button', { id: 'request-rescue', onclick: () => {
      const call = g.director.dispatchRescue(g.fs);
      if (call) track(call);
      else {
        result.textContent = open.length >= 3 ? 'Dispatch is busy. Pick an active call above.' : 'No suitable roads or buildings nearby. Resume to let the map load, or try from a city.';
      }
    } }, 'Request nearby rescue'));
    const result = h('p', { role: 'status', class: 'muted' });
    b.append(result, h('p', { class: 'muted' }, `Total people saved: ${g.state.stats.saved}`));
  }

  _tStatus(b) {
    const g = this.g, s = g.state;
    const perf=g.performanceStatus?.();
    if(perf)b.append(h('h3',{},'Performance on this device'),h('div',{},perf.samples?perf.fps.toFixed(1)+' FPS recently · 90th-percentile frame '+perf.p90FrameMs.toFixed(0)+' ms':'Playing a few seconds will collect frame readings.'),
      h('div',{class:'muted'},perf.preset+' · '+(perf.stability??'Standard')+' · '+Math.round(perf.resolution*100)+'% pixel ratio · '+perf.drawCalls+' draw calls'),
      h('div',{class:'muted'},'Graphics device: '+perf.gpu),
      perf.softwareRenderer?h('div',{class:'muted'},'This browser is using CPU-based graphics. Turn on hardware/graphics acceleration in Chrome or Edge settings, then restart the browser.'):null,
      h('button',{onclick:()=>{const report=JSON.stringify(g.performanceStatus(),null,2);navigator.clipboard?.writeText(report).then(()=>this.toast('Performance report copied',3),()=>this.toast(report.slice(0,300),8));}},'Copy performance report'));
    b.append(h('p', { class: 'muted' }, 'What is playable now and what is reduced or missing. “Live” works; “partial” is a smaller version; “stub” is not connected.'));
    for (const st of [...STATUS].sort((a, c) => STATUS_ORDER[a.status] - STATUS_ORDER[c.status])) b.append(h('div', { class: 'row' }, h('span', { class: `tag ${st.status}` }, st.status), h('b', {}, st.name), h('span', { class: 'muted' }, st.note)));
    const census=g.liveCrowds?.lookup(s.hero.lat,s.hero.lon);
    const di = g.traffic.dataInfo, pct = di ? Math.round((100 * di.matched) / Math.max(1, di.total)) : 0;
    b.append(h('h3', {}, 'Traffic and crowds here'),
      h('div', { class: 'muted' }, di?.source==='GB DfT' ? `Official Great Britain DfT 2025 AADF matched ${di.matched} nearby numbered-road segments (${di.counted} counted, others DfT estimates). Unmatched roads use census and map estimates.` : di?.matched ? `US FHWA HPMS ${di.years.join(', ')}: ${di.matched} nearby segments match official annual vehicle counts. Other streets use census and map estimates.` : 'Global traffic estimate uses local census density, road class, mapped lanes, surface and game hour. Not real-time road sensors.'),
      h('div', {}, `${g.traffic.cars.length} vehicles nearby · ${g.traffic.carTarget} expected at this hour · ${g.traffic.maxCars} device limit`),
      h('a',{href:GB_SOURCE,target:'_blank',rel:'noopener noreferrer'},'UK Department for Transport, Annual Average Daily Flow 2025 (OGL v3.0)'),
      h('div', {}, `${g.traffic.peds.length} pedestrians nearby · ${g.traffic.pedTarget} expected at this hour · ${g.traffic.maxPeds} device limit`),
      h('div', { class: 'muted' }, census ? `WorldPop ${census.year} local resident estimate: ${Math.round(census.density).toLocaleString()} people/km² (${census.source==='bundled'?'bundled census-based estimate':'saved online census-based estimate'}). Mapped paths and game hour shape simulated pedestrians; not measured live footfall.` : g.populationDensity ? 'Global 2020 census-derived density with 2020–2026 national trends where available, mapped paths and estimated daily rhythm. Not measured live footfall.' : 'Population data unavailable here; crowds use mapped walking paths and nearby floor space.'),
      h('a', { href: WORLDPOP_SOURCE, target: '_blank', rel: 'noopener noreferrer' }, WORLDPOP_CREDIT),
      h('a', { href: POP_SOURCE, target: '_blank', rel: 'noopener noreferrer' }, POP_CREDIT),
      h('span', { class: 'muted' }, ' · ', h('a', { href: 'https://creativecommons.org/licenses/by/4.0/', target: '_blank', rel: 'noopener noreferrer' }, 'License')));
    if (g.news.length) b.append(h('h3', {}, 'Latest news'), ...g.news.slice(0, 6).map((n) => h('div', { class: 'muted' }, n.text)));
    b.append(h('h3', {}, 'Your game so far'), h('div', {}, `Saved ${s.stats.saved} people · ${s.stats.incidentsDone} emergencies handled · ${s.stats.destroyed} buildings lost · ${(s.stats.distance / 1000).toFixed(1)} km flown · game time ${Math.floor(g.clock.hour)}:${String(Math.floor((g.clock.hour % 1) * 60)).padStart(2, '0')}`));
  }

  _tWorld(b) {
    const g = this.g, w = g.state.world, c = g.crises;
    b.append(h('h3', {}, 'World tension'), h('div', { class: 'bar', style: 'height:10px;background:#223;border-radius:5px;overflow:hidden' }, h('i', { style: `display:block;height:100%;width:${w.tension}%;background:linear-gradient(90deg,#4c8,#fc4,#f54)` })),
      h('div', { class: 'muted' }, `Tension ${Math.round(w.tension)} / 100. Higher tension means emergencies come more often. Wars so far: ${w.flags.wars | 0} · crises defused: ${w.flags.defused | 0}. These are fictional scenarios between real countries, not predictions or comments on real events.`));
    const act = c.active(); if (!act.length) b.append(h('p', { class: 'muted' }, 'No active crisis right now. They appear every few minutes.'), h('button', { onclick: () => { c.spawn(); this._again(); } }, 'Start one now'));
    for (const k of act) b.append(h('div', { class: 'card' }, h('b', {}, CRISIS_TITLE(c, k)), h('div', {}, c.text(k)), h('div', { class: 'muted' }, `Tension ${Math.round(k.tension)}. Left alone it keeps rising.`), h('div', { style: 'margin-top:6px;display:flex;gap:6px;flex-wrap:wrap' }, c.options(k).map((o) => FIELD.has(o.id) ? h('button', { class: k.mission === o.id ? 'on' : '', onclick: () => { c.startMission(k.id, o.id); this.toast(`Fly to ${k.a}: it is marked on the map (M). Stay in the area ${MISSION_SECONDS} seconds to do it.`, 5); this._again(); } }, k.mission === o.id ? `On it: ${o.label} (${k.missionKm != null ? `${Math.round(k.missionKm)} km away` : 'fly there'})` : `Go: ${o.label}`) : h('button', { onclick: () => { c.choose(k.id, o.id); g.news.unshift({ t: g.clock.t, text: `${k.a} / ${k.b}: ${o.label.toLowerCase()}` }); this._again(); } }, o.label))), h('div', { class: 'muted' }, 'Options marked Go are done in person: fly there and they count for more.')));
    const done = w.crises.filter((x) => x.resolved).slice(-5).reverse(); if (done.length) b.append(h('h3', {}, 'Recently closed'), done.map((x) => h('div', { class: 'muted' }, `${x.a} / ${x.b}: ${x.outcome === 'war' ? 'it became a war' : 'defused'}`)));
  }

  _tRange(b) {
    const r = this.range; if (!r.v) r.v = makeVehicle(r.veh);
    const sel = (key, opts, onch) => h('select', { onchange: (e) => { r[key] = e.target.value; if (onch) onch(); this._again(); } }, Object.entries(opts).map(([k, v]) => h('option', { value: k, ...(r[key] === k ? { selected: 'selected' } : {}) }, v.name || v)));
    const veh = VEHICLES[r.veh], pen = penetration(SHELLS[r.shell].pen, veh.armor[r.zone], r.slope);
    b.append(h('p', { class: 'muted' }, 'Armor and damage model from the vehicle-warfare design. Generic vehicles and shells: this is the maths, not a battle in the world yet.'),
      h('div', { style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:center' }, 'Shell', sel('shell', SHELLS), 'Target', sel('veh', VEHICLES, () => { r.v = makeVehicle(r.veh); r.log = []; }), 'Hits its', sel('zone', { front: 'front', side: 'side', rear: 'rear', top: 'top' }),
        'Slope', h('input', { type: 'range', min: 0, max: 85, value: r.slope, oninput: (e) => { r.slope = +e.target.value; }, onchange: () => this._again() }), `${r.slope}°`),
      h('div', { class: 'card' }, `Plate ${veh.armor[r.zone]} mm at ${r.slope}° acts like ${pen.effective.toFixed(0)} mm. Shell penetration ${SHELLS[r.shell].pen} mm → ${pen.ricochet ? 'will ricochet' : pen.penetrates ? 'will penetrate' : 'will bounce'}.`),
      h('div', { style: 'display:flex;gap:8px' }, h('button', { onclick: () => { const o = fire(r.v, r.shell, r.zone, r.slope, g_rng(this.g)); r.log.unshift(o.result === 'penetrated' ? `Penetrated: ${o.part} hit for ${o.damage}. Vehicle: ${o.status}.` : `${o.result}.`); this._again(); } }, 'Fire'), h('button', { onclick: () => { r.v = makeVehicle(r.veh); r.log = []; this._again(); } }, 'Repair target')),
      h('div', { class: 'card' }, `${veh.name}: ${vstatus(r.v)} · hull ${Math.round(r.v.hp.hull)} · engine ${Math.round(r.v.hp.engine)} · turret ${Math.round(r.v.hp.turret)} · crew ${r.v.crew}/${veh.crew}`), h('pre', {}, r.log.slice(0, 8).join('\n')));
  }

  /** Money you can make and own in the streets around you (world/market.js). */
  _tMoney(b) {
    const g = this.g, M = g.market; if (!M) return; const L = g.state.life, own = Object.entries(M.econ.s.owned), due = own.length ? M.owed() : 0, here = M.here(), run = M.run;
    b.append(h('h3', {}, 'Money'), h('div', { class: 'card' }, h('b', {}, `$${Math.round(L.cash).toLocaleString()}`), h('div', { class: 'muted' }, `Prices around you are shown in local money; your card pays in dollars at a fixed rate. Courier runs done: ${M.econ.s.runs}.`)));
    if (run) b.append(h('div', { class: 'card' }, h('b', {}, `Courier run to ${run.b.name}`), h('div', { class: 'muted' }, M.status().text), h('button', { onclick: () => { M.drop(); this._again(); } }, 'Give it up')));
    else { const offers = M.offers(); b.append(h('div', { class: 'muted', style: 'margin:8px 0 2px' }, offers.length ? 'Courier runs near you. On foot, by car or by air:' : 'No courier runs here right now. Try a street with open shops.')); for (const o of offers) b.append(h('div', { class: 'card' }, h('b', {}, `${o.a.name} to ${o.b.name}`), h('div', { class: 'muted' }, `${Math.round(o.m)} m · ${Math.floor(o.time / 60)}:${String(o.time % 60).padStart(2, '0')} · pays ${o.tag}${o.rushed ? ' · urgent' : ''}`), h('button', { onclick: () => { M.take(o); this.setOpen(null); } }, 'Take it'))); }
    if (here && M.canInvest(here)) { const q = M.econ.stake(here, M.country), n = M.econ.s.owned[M.key(here)]?.n ?? 0; b.append(h('div', { class: 'card' }, h('b', {}, here.name), h('div', { class: 'muted' }, `Buy a tenth of this shop for $${q.price.toLocaleString()}. It earns about $${q.hour.toFixed(2)} for every hour it is open, less when the shelves are empty.${n ? ` You own ${n * 10}%.` : ''}`), h('button', { onclick: () => { this.toast(M.invest(here), 4); this._again(); } }, 'Buy a share'))); }
    else if (!here && !own.length) b.append(h('div', { class: 'muted' }, 'Stand at a shop and open this page to buy a share of it.'));
    if (own.length) { b.append(h('div', { style: 'margin-top:8px' }, h('b', {}, 'Your shops '), due > 0 ? h('button', { onclick: () => { this.toast(`Your shops paid you $${M.collect().toLocaleString()}.`, 4); this._again(); } }, `Collect $${due.toLocaleString()}`) : h('span', { class: 'muted' }, 'nothing to collect yet'))); for (const [k, o] of own) b.append(h('div', { class: 'row' }, h('span', {}, `${o.name} · ${o.n * 10}%`), h('button', { onclick: () => { this.toast(`Sold for $${M.sellShare(k).toLocaleString()}.`, 3); this._again(); } }, 'Sell'))); }
  }
  _tLife(b) {
    this._tMoney(b); const g = this.g, L = g.state.life, life = g.life;
    const W = L.work, SH = 120;
    b.append(h('h3', {}, 'Secret identity'),
      h('p', { class: 'muted' }, 'Change into civilian clothes (K, or the button) to live the ordinary side. Civilians walk and have no powers. Changing where people can see you raises suspicion. Work shifts at your real workplace: two minutes there in civilian clothes pays a day\'s wages. Walk out mid-shift to answer an emergency and it counts as missed; three misses and a fixed-hours job lets you go.'),
      h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin:6px 0' },
        h('button', { onclick: () => { g.toggleCivilian(); this._again(); } }, L.civilian ? 'Suit up' : 'Change into civilian clothes'),
        W ? h('button', { onclick: () => { g.teleport(W.lat, W.lon, 40); this.setOpen(null); this.toast(`At work: ${W.name}`, 2.5); } }, `Go to work (${W.name})`) : (L.job !== 'none' ? h('button', { onclick: () => { const w = g.findWork(L.job); this.toast(w ? `Your workplace: ${w.name}` : 'No suitable building nearby.', 3); this._again(); } }, 'Find a workplace near here') : null)),
      h('div', { class: 'muted' }, `Shifts worked ${L.shifts | 0} · missed ${L.missed | 0}${L.shiftT ? ` · this shift ${Math.round((100 * L.shiftT) / SH)}%` : ''}`));
    b.append(h('p', { class: 'muted' }, 'The ordinary-person side. Each year costs money; rescues make you noticed, and being noticed too much can cost you a job with fixed hours.'),
      h('div', { class: 'card' }, `Age ${L.age} · cash $${Math.round(L.cash).toLocaleString()} (debt limit $${DEBT_CAP.toLocaleString()}) · job ${L.job} · identity heat ${Math.round(L.identityHeat)}/100`),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center' }, 'Job', h('select', { onchange: (e) => { life.setJob(e.target.value); const w = g.findWork(e.target.value); this.toast(w ? `Your workplace: ${w.name}` : 'No suitable building nearby: try again in a city.', 3); this._again(); } }, life.jobs().map((j) => h('option', { value: j.id, ...(L.job === j.id ? { selected: 'selected' } : {}) }, `${j.id} ($${j.pay.toLocaleString()}/yr)`))), h('button', { onclick: () => { this.lifeLog.unshift(...life.year().reverse()); this.lifeLog.length = Math.min(this.lifeLog.length, 12); this._again(); } }, 'Live a year')), h('pre', {}, this.lifeLog.join('\n')));
  }

  _tFortress(b) {
    const g = this.g, F = g.state.fortress, f = g.fortress;
    const fs = g.fs, gy = g.terrain.groundAt(fs.x, fs.z); let crowded = false; g.buildings.queryRadius(fs.x, fs.z, 70, () => { crowded = true; });
    const fit = gy > 0.5 && !crowded, here = g.frame.toLL(fs.x, fs.z);
    b.append(h('p', { class: 'muted' }, 'Resources come from rescues. Found the fortress on open land anywhere on Earth: landing on it refills your energy fast, your companion lives there, and every part you build stands around the spire and gives a lasting bonus.'),
      h('div', { class: 'card' }, `Resources ${F.resources} · built: ${F.parts.map((p) => PARTS[p]?.name).join(', ') || 'nothing'}${F.site ? ` · stands at ${F.site.lat.toFixed(3)}, ${F.site.lon.toFixed(3)}` : ' · not founded yet'}`),
      h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin:6px 0' },
        h('button', { ...(fit ? {} : { disabled: 'disabled' }), onclick: () => { if (f.found(here.lat, here.lon, fit)) { this.toast(F.site ? 'The fortress rises here.' : 'Founded.', 3); this._again(); } } }, F.site ? 'Move the fortress here' : 'Found the fortress here'),
        F.site ? h('button', { onclick: () => { g.teleport(F.site.lat, F.site.lon, 160); this.toast('Home.', 2); this.setOpen(null); } }, 'Fly home') : null),
      fit ? null : h('div', { class: 'muted' }, gy <= 0.5 ? 'Not here: this is water or below sea level.' : 'Not here: too close to buildings. Find open land at least 70 m from any building.'));
    for (const [id, p] of Object.entries(PARTS)) { const built = F.parts.includes(id); b.append(h('div', { class: 'row' }, h('b', {}, p.name), h('span', { class: 'muted' }, `${p.cost} resources · ${p.gives}`), h('button', { ...(built ? { disabled: 'disabled' } : {}), onclick: () => { const r = f.build(id); this.toast(r.ok ? `${p.name} built` : `Can't build: ${r.reason}`, 3); this._again(); } }, built ? 'Built' : 'Build'))); }
    b.append(h('h3', {}, 'Companion'), h('div', { class: 'card' }, `Bond ${Math.round(F.companion.bond)}/100 · mood ${F.companion.mood}`), h('div', { style: 'display:flex;gap:6px' }, ['talk', 'train', 'gift'].map((k) => h('button', { onclick: () => { if (!f.interact(k)) this.toast('Not enough resources for a gift', 2.5); this._again(); } }, k === 'gift' ? 'Give a gift (5)' : k[0].toUpperCase() + k.slice(1)))));
  }

  _tSea(b) {
    const g = this.g, C = g.seaCities, S = C.sim, s = S.s, c = S.city, F = g.state.fortress, swim = g.kits?.a?.style === 'swimmer', go = (id) => h('button', { onclick: () => { if (C.visit(id)) { this.setOpen(null); } } }, 'Dive there');
    b.append(h('h3', {}, 'Atlantis'), h('div', { class: 'card' }, s.found ? `Found, on the Ampère Seamount west of Gibraltar. Ring lamps lit: ${s.lamps.length} of 4${s.thanked ? '. The sea heals you faster.' : '. Swim up to a dark lamp to wake it.'}` : 'Sailors talk of lights under the Atlantic, some 400 km west of the Strait of Gibraltar, near 35° north, 13° west. A drowned mountain comes close to the surface there.'), h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;margin:6px 0' }, s.found ? go('atlantis') : h('button', { onclick: () => { g.teleport(35.0, -12.93, 400); this.setOpen(null); this.toast('Somewhere below. Dive, and look for light.', 5); } }, 'Search those waters')), h('h3', {}, 'Your own city'));
    if (!c) { const f = g.fs, why = S.why(g.env.waterColumn(f.x, f.z), swim), name = h('input', { type: 'text', maxlength: 24, value: 'Tidehome', 'aria-label': 'City name' }); b.append(h('p', { class: 'muted' }, 'The ocean hero can raise a city on any seabed on Earth between 22 and 900 m down. People come to live there, and it earns resources for you.'), h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap' }, name, h('button', { ...(why ? { disabled: 'disabled' } : {}), onclick: () => { const no = C.found(name.value); this.toast(no || `${S.city.name} is founded.`, 4); this._again(); } }, 'Found it here')), why ? h('div', { class: 'muted' }, why) : null); return; }
    const name = h('input', { type: 'text', maxlength: 24, value: c.name, 'aria-label': 'City name', onchange: (e) => { S.rename(e.target.value); g.save(); } }); b.append(h('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;align-items:center' }, name, go('own')), h('div', { class: 'card' }, `${Math.round(c.pop).toLocaleString()} people, room for ${S.room().toLocaleString()} · mood ${Math.round(S.mood() * 100)}% · earns ${S.income().toFixed(1)} resources a minute · you have ${F.resources}`));
    for (const [id, p] of Object.entries(SEA_PARTS)) { const n = c.parts[id] | 0, cost = S.cost(id); b.append(h('div', { class: 'row' }, h('b', {}, `${p.name}${n ? ` ${n}/3` : ''}`), h('span', { class: 'muted' }, `${cost == null ? 'finished' : cost + ' resources'} · ${p.gives}`), h('button', { ...(cost == null ? { disabled: 'disabled' } : {}), onclick: () => { const r = C.build(id); this.toast(r.ok ? `${p.name} built` : `Can't build: ${r.reason}`, 3); this._again(); } }, cost == null ? 'Done' : n ? 'Grow' : 'Build'))); }
  }

  _tControls(b) {
    const g=this.g,a=this.kit, training=g.training?.current();
    b.append(h('h3',{}, 'Learn your hero'), h('p',{},training ? this.words(training.title+': '+training.text) : 'Practice movement, powers and rescues at your own pace.'),
      h('button',{onclick:()=>{if(training) g.training.skip(); else g.training?.restart();g.save();this.renderMenu();}},training?'Skip training':'Replay hero training'));
    if(a)b.append(h('h3',{},a.name+': '+a.kind));
    if(TOUCH) {
      b.append(h('p',{},'Use the left stick to move. Drag the open game area to look around. Hold controls to keep moving, and tap Menu or Map any time.'),
        h('h3',{},'Your on-screen buttons'));
      for(const item of g.touch?.buttons || []) {
        const action=item.kind==='hold'||item.kind==='bit'?'Press and hold; release to stop':item.kind==='toggle'?'Tap to toggle on or off':'Tap once';
        b.append(h('div',{class:'row'},h('b',{style:'min-width:150px'},item.el.textContent),h('span',{},action)));
      }
      b.append(h('h3',{},'Keyboard and controller (optional)'));
    } else if(a) b.append(h('p',{},a.controls),h('h3',{},'Everything else'));
    b.append(CONTROLS.filter(([k,v])=>!a||a.id==='paragon'||!/heat|freeze|x-ray|hearing|^F$|Fly/i.test(k+' '+v)).map(([k,v])=>h('div',{class:'row'},h('b',{style:'min-width:150px'},k),h('span',{},v))));
  }

  _tOptions(b) {
    const g = this.g, a = g.audio;
    const F = g.state.flags, row = (...k) => h('div', { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:4px 0' }, ...k);
    const slider = (key, min, max, step, label) => { const v = h('span', { class: 'muted' }, `${(F[key] ?? 1).toFixed(2)}×`); return row(label, h('input', { type: 'range', 'aria-label':label, min, max, step, value: F[key] ?? 1, oninput: (e) => { F[key] = +e.target.value; v.textContent = `${F[key].toFixed(2)}×`; } }), v); };
    const ch = g.state.character, keysOpen=!!this.menuIn.querySelector('#external-keys[open]');
    b.append(h('h3',{},'Display'),row(h('label',{},h('input',{type:'checkbox',id:'larger-text',checked:!!F.bigText,onchange:e=>{F.bigText=e.target.checked;document.body.classList.toggle('mbig',F.bigText);g.save();}}),' Larger text')), row(h('label',{},h('input',{type:'checkbox',checked:!F.heroQuiet,onchange:e=>{F.heroQuiet=!e.target.checked;g.save();if(!F.heroQuiet)g.voice?.say('hello',Date.now()+1e6-1e6);}}),' Hero speaks out loud (captions always show)')), h('h3', {}, 'Speed on this device'), h('div', { class: 'card', id: 'speedtest' }, g.speedTest?.text ?? F.speed ?? 'Flies a 25 second loop and tells you how smoothly it ran.'), h('button', { onclick: () => { this.setOpen(null); g.speedTest.start(); } }, 'Run the speed test'), h('button', { onclick: (e) => { navigator.clipboard?.writeText(g.speedTest.text ?? F.speed ?? 'No speed test yet').then(() => { e.target.textContent = 'Copied'; }).catch(() => {}); } }, 'Copy result'));
    { // keys: click a key, then press the new one (swaps with whatever had it)
      const F = g.state.flags; F.keys ||= {}; const cur = (def) => F.keys[def] || def;
      const grid = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:4px 10px' });
      for (const [def, label] of REMAPPABLE) grid.append(h('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, h('span', {}, label), h('button', { style: 'min-width:64px', onclick: (e) => { e.target.textContent = 'Press…'; g.input.onRebind = (code) => {
        if (code === 'Escape' || code === 'Tab') { this.renderMenu(); return; }
        const other = REMAPPABLE.map(([d]) => d).find((d) => cur(d) === code && d !== def); if (other) F.keys[other] = cur(def); // swap
        F.keys[def] = code; g.input.setBinds(F.keys); g.save(); this.renderMenu(); }; } }, keyName(cur(def)))));
      const keys=h('div',{},h('h3',{},'Keys'),grid,row(h('button',{onclick:()=>{F.keys={};g.input.setBinds({});g.save();this.renderMenu();}},'Reset keys')));
      b.append(TOUCH?h('details',{id:'external-keys',...(keysOpen?{open:''}:{})},h('summary',{},'External keyboard bindings'),keys):keys);
    }
    { // carry progress to another device: a save code to copy here and paste there
      const box = h('textarea', { rows: 2, 'aria-label':'Save code', placeholder: 'Paste a save code from another device', style: 'width:100%;box-sizing:border-box;font:12px monospace;margin-top:4px' });
      const load = (st) => {
        if (!g.replaceSavedState(st)) throw new Error('Could not load this save in this browser. Current game kept.');
        this.toast('Save loaded: restarting', 2); setTimeout(() => location.reload(), 800);
      };
      const filePicker = h('input', { type:'file', accept:'.txt,text/plain', hidden:true, onchange:async(e)=>{const f=e.target.files?.[0];if(!f)return;try{const st=await importCode(await f.text());load(st);}catch(err){this.toast(err.message,4);}finally{e.target.value='';}}});
      b.append(h('h3', {}, 'Play on another device'), h('p', { class: 'muted', style: 'margin:2px 0 6px' }, 'Your progress is kept in this browser. To continue on another phone or computer, copy your save code here and paste it there.'),
        row(h('button', { onclick: async () => { try { g.save(); const code = await exportCode(g.state); box.value = code;
            try { if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable'); await navigator.clipboard.writeText(code); this.toast('Save code copied', 3); }
            catch { box.focus(); box.select(); this.toast('Select the code in the box and copy it', 4); }
          } catch { this.toast('Could not export the save code', 4); } } }, 'Copy save code'),
          h('button', { onclick: async () => { try { const st = await importCode(box.value); load(st); } catch (e) { this.toast(e.message, 4); } } }, 'Load pasted code')), box,
        row(h('button', { onclick: async () => { g.save(); const code = await exportCode(g.state), name = 'meridian-save.txt'; // as a file: easier to send to yourself than a long code
          let dl = null; try { dl = (await window.claude?.use?.('downloads')) || null; } catch { dl = null; }
          if (dl) { try { await dl.save({ filename: name, data: code }); this.toast('Save file ready', 2); } catch (e) { if (e?.code !== 'declined') this.toast('Could not save a file here: use Copy save code instead', 4); } return; }
          const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' })); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); this.toast('Save file downloaded', 2.5);
        } }, 'Save to a file'),
          h('button',{type:'button',onclick:()=>filePicker.click()},'Load a save file'),filePicker));
    }
    const stored = g._storage();
    b.append(h('h3', {}, 'Save recovery'),
      h('p', { class: 'muted' }, g.lastSaveFailed ? 'Last save failed. Export a code or file before closing this page.' : hasPreviousSave(stored) ? 'A previous local save is available, in case your latest save is damaged.' : 'A previous save will be kept after the next successful change.'),
      hasPreviousSave(stored) ? h('button', { onclick: (e) => {
        if (e.target.dataset.confirm !== 'yes') { e.target.dataset.confirm = 'yes'; e.target.textContent = 'Confirm restore previous save'; return; }
        const st = previousSave(stored);
        if (!st || !g.replaceSavedState(st)) return this.toast('Could not restore the previous save. Current game kept.', 4);
        this.toast('Previous save restored: restarting', 2); setTimeout(() => location.reload(), 800);
      } }, 'Restore previous save') : null);
    const crashes = CrashWatch.log(), lightOn = (() => { try { return localStorage.getItem('meridian.light') === '1'; } catch { return false; } })();
    b.append(h('p',{class:'muted'},'Faroe elevation produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. ', h('a',{href:'https://registry.opendata.aws/copernicus-dem/',target:'_blank',rel:'noopener noreferrer'},'Source and license')));
    b.append(h('h3', {}, 'Memory'), row(h('span', {}, lightOn ? 'Lighter mode is on: a smaller area loads around you.' : 'Lighter mode is off.'), h('button', { onclick: () => { CrashWatch.setLight(!lightOn); this.toast('Restart the game for this to take effect', 4); this.renderMenu(); } }, lightOn ? 'Turn off' : 'Turn on')));
    const recovered=crashes.filter(c=>c?.recovered).length,unexpected=crashes.length-recovered;
    if (crashes.length) b.append(row(h('span', { class: 'muted' }, `${unexpected} unexpected close${unexpected!==1?'s':''}; ${recovered} recovered graphics reset${recovered!==1?'s':''} recorded on this device.`), h('button', { onclick: () => { const t = JSON.stringify(crashes); navigator.clipboard?.writeText(t).then(() => this.toast('Copied: paste it to your developer', 3), () => this.toast(t.slice(0, 300), 10)); } }, 'Copy crash notes')));
    if(!TOUCH)b.append(h('h3',{},'PC performance'),h('div',{class:'muted'},PC_FAST?'Performance mode is active. Recovery automatically reduces distant visuals and background work if the device struggles. Nearby mapped streets and gameplay remain available.':'Full-detail PC mode is active: larger rendering range and more detail. Use Performance if the game stutters.'),
      row(...[[true,'Performance (recommended)'],[false,'Full detail']].map(([fast,label])=>h('button',{class:fast===PC_FAST?'on':'',onclick:()=>{if(fast===PC_FAST)return;if(!setPcDetail(fast))return this.toast('Could not save the setting',4);g.save();const url=new URL(location.href);url.searchParams.delete('perf');location.replace(url.href);}},label))));
    b.append(h('h3', {}, 'Your hero'), row(h('b', {}, ch?.name || 'Paragon'), h('button', { onclick: () => { this.setOpen?.(null); g.creator?.show(); } }, 'Change hero type, name or colours')));
    b.append(h('h3', {}, 'Controls'),
      row(h('button', { class: F.invertY ? 'on' : '', onclick: () => { F.invertY = !F.invertY; this._again(); } }, F.invertY ? 'Invert vertical look: on' : 'Invert vertical look: off'), h('span', { class: 'muted' }, 'Off: moving the mouse up looks up.')),
      slider('sens', 0.3, 2.5, 0.05, 'Mouse / touch look speed'), slider('turn', 0.4, 2, 0.05, 'Arrow-key turn speed'),
      h('h3', {}, 'Graphics'), row(...QUALITY.map((q, k) => h('button', { class: g.gfx.level === k ? 'on' : '', ...(PC_FAST&&k>0?{disabled:true,title:'Switch to Full detail first'}:{}), onclick: () => { F.quality = k; g.startGraphics=null; g.gfx.set(k); g.governor?.reset(); this._again(); } }, q.name)), h('span', { class: 'muted' }, PC_FAST?'Performance keeps Low graphics to reduce GPU load. Switch to Full detail to enable Medium or High.':g.startGraphics?'Fast desktop startup: Low graphics until the map and frame rate settle. Choose a quality above to override.':'Low for phones and slower PCs · Medium adds sun shadows and reflections · High adds sharper shadows and glowing windows at night.')),
      row(...[['grass', ' Grass'], ['cityShade', ' Building shadows (phones and fast mode)']].map(([k, t]) => h('label', {}, h('input', { type: 'checkbox', checked: F[k] !== false, onchange: (e) => { F[k] = e.target.checked; } }), t))),
      row(h('span', {}, 'Season '), ...[['Real', ''], ['Summer', 'summer'], ['Autumn', 'autumn'], ['Winter', 'winter']].map(([t, k]) => h('button', { class: (F.season || '') === k ? 'on' : '', onclick: () => { F.season = k; g.clock.season = k; this._again(); } }, t)), h('span', { class: 'muted' }, 'Real follows the date where you are. The others change trees and ground, not the weather.')),
      row(h('span', {}, 'Colour look'), ...Object.entries(LOOKS).map(([k, v]) => h('button', { class: (F.look ?? 'natural') === k ? 'on' : '', onclick: () => { F.look = g.gfx.look = k; g.save(); this._again(); } }, v))), row(h('button', { onclick: () => { this.setOpen?.(null); g.cine.toggle(true); } }, 'Start the film camera (O)')),
      row(h('label', {}, h('input', { type: 'checkbox', checked: PC_FAST||F.autoRes !== false, ...(PC_FAST?{disabled:true}:{}), onchange: (e) => { F.autoRes = e.target.checked; if (g.governor) { g.governor.enabled = F.autoRes; if (!F.autoRes) {g.startGraphics=null;g.gfx.set(PC_FAST?0:F.quality??1);g.governor.reset();} } } }), ' Steady frame rate (lowers the resolution a little when the game falls behind)'), h('span', { class: 'muted' }, g.governor && g.governor.step ? `now at ${Math.round(100 * [1, 0.85, 0.72, 0.6, 0.5][g.governor.step])}% resolution` : '')),
      h('h3', {}, 'Meridian maps'),
      h('div', { class:'muted' }, 'The world and 3D city use open map data.'),
      h('h3', {}, 'Buildings'),
      row(h('button', { class: g.net?.overture ? 'on' : '', onclick: () => { F.overture = !g.net.overture; g.net.overture = F.overture; this.toast('Applies to areas as they load. Fly somewhere new, or reload, to see it.', 5); this._again(); } }, g.net?.overture ? 'Extra buildings and heights: on' : 'Extra buildings and heights: off'),
        h('span', { class: 'muted' }, "Overture Maps can fill nearby gaps after the base map loads. Unknown heights and most exteriors remain estimates.")),
      h('h3', {}, 'Ground'),
      row(h('button', { class: F.placeNames !== false ? 'on' : '', onclick: () => { F.placeNames = F.placeNames === false; this._again(); } }, F.placeNames !== false ? 'Place names from the air: on' : 'Place names from the air: off'),
        h('span', { class: 'muted' }, 'Names of cities, towns and villages over the map when you fly high.')),
      row(h('button', { class: g.terrain?.drape?.aerial ? 'on' : '', onclick: () => { F.aerial = !(g.terrain.drape.aerial); g.terrain.drape.aerial = F.aerial; g.terrain.repaintDrapes(); this._again(); } }, g.terrain?.drape?.aerial ? 'Photo ground: on' : 'Photo ground: off'),
        h('span', { class: 'muted' }, { ok: 'Showing real aerial photos.', partial: 'Some photos still loading.', fail: "Photos aren't reachable from here (offline, or blocked inside the Claude app). Using the painted map.", none: 'Real aerial photos of the US ground and rooftops (public domain, USDA NAIP via USGS, about 2 m detail). Outside the US the painted map is used.' }[g.terrain?.drape?.aerialState || 'none'])),
      h('h3', {}, 'Time and weather'),
      row(h('button', { class: g.clock.scale === 1 ? 'on' : '', onclick: () => { F.fastDay = false; g.clock.scale = 1; g.clock.syncNow(); this._again(); } }, 'Real time'),
        h('button', { class: g.clock.scale !== 1 ? 'on' : '', onclick: () => { F.fastDay = true; g.clock.scale = 30; this._again(); } }, 'Fast day (30×)'), h('span', { class: 'muted' }, 'Real time follows the actual date and local time wherever you are, so the sun and seasons match the real place.')),
      row(h('button', { class: g.weather.useLive ? 'on' : '', onclick: () => { F.simWeather = false; g.weather.useLive = true; this._again(); } }, 'Live weather'),
        h('button', { class: !g.weather.useLive ? 'on' : '', onclick: () => { F.simWeather = true; g.weather.useLive = false; this._again(); } }, 'Simulated weather'),
        h('span', { class: 'muted' }, g.weather.live ? `Live now: ${weatherName(g.weather.live.kind)}, ${Math.round(g.weather.live.temp)}°C, from ${g.weather.live.source}.` : 'Live weather needs the internet; until it loads the weather is simulated.')),
      row(h('button',{id:'weather-storm-front',onclick:()=>{
        const f=g.fs,w=g.weather.wind,dir=Math.hypot(w.x,w.z)>1?Math.atan2(w.x,-w.z)*180/Math.PI:217;
        g.weather.startFront(f.x,f.z,dir);this.setOpen(null);this.toast('Storm front · 30 seconds · lightning flashes',4);
      }},'Try a storm front'),h('span',{class:'muted'},'AllWeatherJS demonstration. Weather returns to its previous mode afterward. Contains lightning flashes.')),
      h('h3', {}, 'Screen'), row(h('button', { class: this.hudOn ? 'on' : '', onclick: () => { this.setHud(!this.hudOn); this._again(); } }, this.hudOn ? 'HUD: shown' : 'HUD: hidden'), h('span', { class: 'muted' }, 'U toggles it while playing.')));
    b.append(h('h3', {}, 'Sound'), h('div', { style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap' }, h('button', { onclick: () => { a.unlock(); a.setMuted(!a.muted); this._again(); } }, a.muted ? 'Unmute' : 'Mute'), 'Volume', h('input', { type: 'range', min: 0, max: 100, value: Math.round(a.vol * 100), oninput: (e) => a.setVolume(e.target.value / 100) })),
      h('h3', {}, 'Radio'), h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center' }, STATIONS.map((n, i) => (i === 4 && !a.userUrl && !a.playlist?.length ? null : h('button', { class: a.station === i ? 'on' : '', onclick: () => { a.unlock(); a.setStation(i); this._again(); } }, n)))),
      h('div', { style: 'margin-top:8px' }, 'Your catalog (pick all your tracks at once, kept in this browser): ', h('input', { type: 'file', accept: 'audio/*', 'aria-label': 'Choose music files', multiple: 'multiple', onchange: async (e) => { a.unlock(); const n = await a.loadCatalog(e.target.files); this.toast(n ? `${n} tracks on your station` : 'No audio files in that pick', 3); this._again(); } })),
      a.playlist?.length ? h('div', { style: 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px' }, h('span', { class: 'muted' }, `Now: ${a.trackName} (${a.track + 1} of ${a.playlist.length})`), h('button', { onclick: () => { a.nextTrack(-1); this._again(); } }, 'Previous'), h('button', { onclick: () => { a.nextTrack(1); this._again(); } }, 'Next'), h('button', { onclick: async () => { await a.clearCatalog(); this._again(); } }, 'Forget my catalog')) : null, h('div', { class: 'muted' }, 'Your file plays from this device only. It is not uploaded or saved.'),
      h('h3', {}, 'Save'), h('div', { style: 'display:flex;gap:8px;align-items:center' }, h('button', { onclick: () => { this.toast(g.save() ? 'Saved' : 'Could not save in this browser', 2.5); } }, 'Save now'),
        h('button', { onclick: (e) => { if (e.target.dataset.confirm !== 'yes') { e.target.dataset.confirm = 'yes'; e.target.textContent = 'Click again to erase both local saves'; return; }
          if (!g.resetSavedState()) return this.toast('Could not reset this browser’s save', 4); location.reload(); } }, 'Reset save')));
  }

  _tAbout(b) {
    const g = this.g;
    b.append(h('p', {}, 'Meridian is a browser game: 21 original heroes on the real Earth, with real streets, buildings, weather, trains and time everywhere on the map.'),
      h('h3', {}, 'Data and credits'), h('div', { class: 'muted' }, `World: ${g.packs.world.header.sources}`), h('div', { class: 'muted' }, MAP_CREDITS), h('div', { class: 'muted' }, ORTHO_CREDITS), h('div', { class: 'muted' }, 'Climate averages: NASA Langley POWER project; GPCP precipitation, NOAA PSL. Ice sheets: ETOPO 2022, NOAA NCEI. Waterfall and dam outlines: © OpenStreetMap contributors.'), h('div', { class: 'muted' }, 'Rock shapes: GeoloJS © 2026 Max Liebscher (MIT). Road openings cut with polygon-clipping © Mike Fogel (MIT). Street props: Poly Haven models by Gonçalo Felício, GurJas Studios, Benny Weimer, James Ray Cock, Rahul Chaudhary and Amal Kumar (CC0).'), h('div', { class: 'muted' }, 'Falling and breaking buildings: laws of matter from the author’s own game “Seeker’s Codex: Necromancer”, moved by the Rapier physics engine (rapier.rs, Dimforge, Apache License 2.0).'), h('div', { class: 'muted' }, 'People in the street: Microsoft Rocketbox avatars and movement, copyright (c) 2020 Microsoft, MIT License.'), h('div', { class: 'muted' }, 'Brick, stone, plaster, asphalt, roof, grass and rock surfaces: photo scans by Poly Haven (polyhaven.com), CC0.'), h('div', { class: 'muted' }, 'New York fronts and street trees: NYC Open Data. Lot types, ages and floors from PLUTO (Department of City Planning), front materials from the Landmarks Preservation Commission building database, trees from the 2015 Street Tree Census (NYC Parks). Not endorsed by the City of New York.'), h('div', { class: 'muted' }, `Underground timetables, simplified for the game and not endorsed by the operators: ${[...new Set((g.metro?.net.systems ?? []).map((s) => `${s.name}: ${s.by} (${s.lic})`))].join(' · ')}. Bus and tram timetables: ${[...new Set((g.transit?.credits ?? []).map((c) => `${c[0]}: ${c[2]} (${c[3]})`))].join(' · ')}. Found through the Mobility Database. Running now: ${LIVE.map((l) => l.by).join(' · ')}.`), h('div', { class: 'muted' }, `Building shapes elsewhere: ${surveyCredits().join(' · ')}. Simplified by the game.`), h('div', { class: 'muted' }, 'Building shapes in Japan: Project PLATEAU, Ministry of Land, Infrastructure, Transport and Tourism, Japan, CC BY 4.0, simplified · Mesh decoding: Draco, Google, Apache License 2.0'), h('div', { class: 'muted' }, 'Drawing: three.js (MIT) · Trees grown with EZ-Tree, © 2024 Daniel Greenheck (MIT) · Body movement: Mesh2Motion clips (CC0) · Explosions follow the recipe in Three.js Game Skills, Majid Manzarpour (MIT)'), h('div', { class: 'muted' }, STREAM_CREDITS), h('div', { class: 'muted' }, 'Ground from space: Sentinel-2 cloudless 2016 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0 · City lights: NASA Earth Observatory, Suomi NPP VIIRS Black Marble · People per square kilometre: WorldPop 2020, CC BY 4.0'), h('div', { class: 'muted' }, OBIS_CREDIT + ' · Buildings between cities: Overture Maps Foundation, OpenStreetMap contributors, Microsoft, Google Open Buildings and others (ODbL) · Land cover: © ESA WorldCover project 2020, contains modified Copernicus Sentinel data (CC BY 4.0), through Overture Maps · Prices, jobs and ages: World Bank Open Data (CC BY 4.0) · Traffic lights, street trees, lamps and statues: Overture Maps Foundation, OpenStreetMap contributors (ODbL) · Shop names are parodies made from OpenStreetMap points; no brand is affiliated with this game'), h('div', { class: 'muted' }, `New York: ${[].concat(g.packs.nyc?.header.sources || []).join('; ')}`), h('div', { class: 'muted' }, 'Global rivers and lakes: Natural Earth (public domain).'), h('div', { class: 'muted' }, 'Rendering: three.js (MIT). Storm front and atmospheric scattering: AllWeatherJS by Max Liebscher and contributors (MIT). Shore plants and reef-life meshes: selected forms baked from WeedsJS (MIT). Water optics, shoaling and swash: WateryJS (MIT).'),
      h('h3', {}, 'Honest notes'), h('div', {}, 'The hero is original. Superman, his symbol and Metropolis belong to DC, so this game does not use them. Edit src/config/hero.js to change the look.'), h('div', {}, 'Crises are fictional scenarios between real countries. Vehicles and shells are generic. Nothing here is a prediction or a statement about real events.'));
  }

  _localRoadMap(){
    const g=this.g,canvas=h('canvas',{width:600,height:600,id:'local-road-atlas','aria-label':'Local mapped streets, service roads, paths and tunnels',style:'width:min(100%,440px);height:auto;display:block;touch-action:manipulation'});
    const report=h('p',{class:'muted',id:'local-road-report',role:'status'}),selected=h('p',{class:'muted',id:'local-road-selected',role:'status'},'Tap a line to inspect its mapped name or type.');
    const panel=h('details',{},h('summary',{},'Local road atlas'),h('p',{class:'muted'},'Gold: highways · light: streets · lavender: service roads · green: trails · orange: restricted or dashed map-only roads. Only resident map tiles are shown; underground roads stay off the surface traffic graph.'));
    let radius=2000,lines=[],scale=1;
    const draw=()=>{const {x,z}=g.fs;lines=atlasLines(g.stream.near(x,z,radius),x,z,radius);scale=drawRoadAtlas(canvas,lines,x,z,radius);
      const a=atlasSummary(lines);report.textContent=lines.length?`${a.surface} visible surface sections · ${a.service} service · ${a.restricted} restricted · ${a.mapOnly} map-only (${a.tunnels} tunnels)${a.baked?' · includes older baked New York roads':''}`: 'No nearby detailed road data loaded. Resume and allow local map data to stream.';};
    panel.append(h('div',{class:'map-actions'},...[500,2000,5000].map(r=>h('button',{onclick:()=>{radius=r;draw();}},(r*2/1000)+' km map'))),canvas,report,selected);
    panel.addEventListener('toggle',()=>{if(panel.open)draw();});
    canvas.addEventListener('click',e=>{const b=canvas.getBoundingClientRect(),px=(e.clientX-b.left)*canvas.width/b.width,pz=(e.clientY-b.top)*canvas.height/b.height;selected.textContent=atlasDescription(nearestAtlasRoad(lines,g.fs.x+(px-canvas.width/2)/scale,g.fs.z+(pz-canvas.height/2)/scale,16/scale));});
    return panel;
  }

  _worldReferencePanel(visit){
    const g=this.g,S=worldReferenceSummary,here=worldReferenceFor(regionAt(g.state.hero.lat,g.state.hero.lon).id);
    const panel=h('details',{id:'world-reference-audit'},h('summary',{},'World reference audit'),
      h('p',{class:'muted'},`Dec. 22 sample · ${S.renders}/${S.total} country and territory scenes rendered · ${S.photos} source photo candidates · ${S.reviewed} photos inspected. One location per territory, not a survey of every street or building.`));
    const filter=h('input',{type:'search',id:'reference-query','aria-label':'Search world reference audit',placeholder:'Country or town',style:'width:100%;box-sizing:border-box;min-height:44px'});
    const select=h('select',{id:'reference-destination','aria-label':'Reference location',style:'width:100%;box-sizing:border-box;min-height:44px'});
    const body=h('div',{class:'card',id:'reference-detail','aria-live':'polite'});
    let current=here??worldReferenceAudit.rows[0];
    const link=(url,label,kind)=>{const u=referenceURL(url,kind);return u?h('a',{href:u,target:'_blank',rel:'noopener noreferrer'},label):null;};
    const render=()=>{
      const q=current;if(!q){body.replaceChildren(h('p',{class:'muted'},'No matching audit location.'));return;}
      const photo=q.photo,thumb=photo&&referenceURL(photo.thumbnail,'thumb');
      const label=q.sample==='Unnamed interior sample'?q.country+' · unnamed interior point':q.sample+', '+q.country;
      const nodes=[h('b',{},label),h('p',{class:'muted'},`Sampled map tile: ${q.roads} mapped road polylines · ${q.buildings} building footprints. Local geometry render: ${q.nearRoadSections} road sections · ${q.nearBuildings} footprints. ${q.corrected?'Arrival point corrected.':''}`),
       h('button',{id:'visit-reference',onclick:()=>visit(q.lat,q.lon,label)},'Visit sampled location')];
      if(photo){
        nodes.push(h('p',{},photo.title),h('p',{class:'muted'},photo.scope+' · '+(photo.reviewed?'Reference visually inspected.':'Candidate not visually inspected.')+' '+photo.license+(photo.artist?' · '+photo.artist:'')));
        const src=link(photo.url,'Photo source and attribution','file'),lic=link(photo.licenseUrl,'License','license');
        nodes.push(h('div',{class:'map-actions'},src,lic));
        if(thumb){
          const holder=h('div',{id:'reference-photo-holder'});
          const btn=h('button',{type:'button',id:'show-reference-photo',onclick:()=>{
            btn.disabled=true;const image=h('img',{src:thumb,alt:'Online photo reference for '+photo.title,referrerpolicy:'no-referrer',style:'display:block;width:100%;max-height:270px;object-fit:contain;margin-top:6px',onerror:()=>{holder.replaceChildren(h('p',{class:'muted'},'Photo unavailable now. Source link remains available.'));}});
            holder.replaceChildren(image);
          }},'Show reference photo');
          nodes.push(btn,holder);
        }
      }else nodes.push(h('p',{class:'muted'},'No suitable licensed photo verified for this sample yet.'));
      if(q.article)nodes.push(h('div',{class:'muted'},'Additional reference ('+q.article.scope+'): ',link(q.article.url,q.article.title,'article')));
      body.replaceChildren(...nodes);
    };
    const populate=()=>{
      const rows=worldReferenceSearch(filter.value,241);
      select.replaceChildren(...rows.map(q=>h('option',{value:q.id,selected:q.id===current?.id},q.country+' · '+q.sample)));
      current=rows.find(q=>q.id===current?.id)??rows[0]??null;
      if(current)select.value=String(current.id);render();
    };
    filter.addEventListener('input',populate);
    select.addEventListener('change',()=>{current=worldReferenceFor(+select.value);render();});
    panel.append(filter,select,body);
    panel.addEventListener('toggle',()=>{if(panel.open&&!panel.dataset.loaded){panel.dataset.loaded='1';populate();}});
    return panel;
  }

  // ---------- world map ----------
  renderMap() {
    const g = this.g, W = 960, H = 480, cv = h('canvas', { width: W, height: H }), c = cv.getContext('2d');
    if (!this._mapImg) { // bake the land/elevation picture once
      const im = c.createImageData(W, H), wh = g.packs.world.header, land = g.packs.world.arrays.land, elev = g.packs.world.arrays.elev, lg = wh.land, eg = wh.grid;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const lat = 90 - ((y + 0.5) / H) * 180, lon = -180 + ((x + 0.5) / W) * 360, o = 4 * (y * W + x);
        const isLand = land[Math.min(lg.h - 1, Math.floor((90 - lat) / lg.d)) * lg.w + Math.min(lg.w - 1, Math.floor((lon + 180) / lg.d))] === 1;
        const e = elev[Math.min(eg.h - 1, Math.floor((90 - lat) / eg.d)) * eg.w + Math.min(eg.w - 1, Math.floor((lon + 180) / eg.d))];
        if (isLand) { const k = Math.max(0, Math.min(1, e / 4200)), a = Math.min(1, k * 2), b2 = Math.max(0, k * 2 - 1); im.data[o] = 66 + a * 84 + b2 * 90; im.data[o + 1] = 110 + a * 22 + b2 * 100; im.data[o + 2] = 70 + a * 24 + b2 * 140; } else { const k = Math.max(0, Math.min(1, -e / 5000)); im.data[o] = 28 - k * 14; im.data[o + 1] = 64 - k * 26; im.data[o + 2] = 110 - k * 40; }
        im.data[o + 3] = 255;
      }
      c.putImageData(im,0,0);
      const trace=(line)=>{
        c.beginPath();
        let last;
        for(const [lon,lat] of line){
          const x=(lon+180)/360*W,y=(90-lat)/180*H;
          if(last===undefined || Math.abs(x-last)>W/2) c.moveTo(x,y); else c.lineTo(x,y);
          last=x;
        }
      };
      c.strokeStyle='#4b92b7'; c.lineWidth=.75;
      for(const line of hydro.rivers) { trace(line); c.stroke(); }
      c.fillStyle='#376e92';
      for(const ring of hydro.lakes) { trace(ring); c.fill(); }
      this._mapImg = c.getImageData(0,0,W,H);
    }
    const cities = g.packs.world.header.cities, draw = () => {
      c.putImageData(this._mapImg, 0, 0);
      for (const ct of cities) { const x = ((ct.lon + 180) / 360) * W, y = ((90 - ct.lat) / 180) * H; c.fillStyle = ct.pop > 5e6 ? '#ffd77a' : 'rgba(255,255,255,.6)'; c.fillRect(x - 1, y - 1, ct.pop > 5e6 ? 3 : 2, ct.pop > 5e6 ? 3 : 2); }
      const P = (lat, lon) => [((lon + 180) / 360) * W, ((90 - lat) / 180) * H];
      for (const k of g.crises.active()) { // crises: a ring on the country, a line to the other side, the tension as colour
        const [x, y] = P(k.lat, k.lon), other = g.crises.countries.find((q) => q.name === k.b), col = k.tension > 70 ? '#ff4040' : k.tension > 45 ? '#ffb340' : '#ffe27a';
        if (other) { const [x2, y2] = P(other.lat, other.lon); c.strokeStyle = col; c.globalAlpha = 0.6; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
        c.strokeStyle = col; c.lineWidth = k.mission ? 3 : 2; c.beginPath(); c.arc(x, y, k.mission ? 10 : 7, 0, 7); c.stroke();
        c.fillStyle = col; c.font = '11px system-ui'; c.fillText(`${k.a} / ${k.b}${k.mission ? ' · your mission' : ''}`, x + 10, y - 8);
      }
      const F = g.state.fortress.site; if (F) { const [x, y] = P(F.lat, F.lon); c.fillStyle = '#7fd8ff'; c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x + 5, y + 5); c.lineTo(x - 5, y + 5); c.fill(); c.fillText('Fortress', x + 7, y + 4); }
      for (const q of g.seaCities?.places() ?? []) if (q.known) { const [x, y] = P(q.lat, q.lon); c.fillStyle = '#5fe0c8'; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); c.fillText(q.name, x + 7, y + 4); }
      const Wk = g.state.life.work; if (Wk) { const [x, y] = P(Wk.lat, Wk.lon); c.fillStyle = '#8dffb0'; c.fillRect(x - 3, y - 3, 6, 6); c.fillText('Work', x + 6, y + 4); }
      if (g.nav?.to) {
        const [x,y] = P(g.nav.to.lat,g.nav.to.lon);
        c.strokeStyle='#ffd25a';c.lineWidth=2;c.beginPath();c.arc(x,y,7,0,Math.PI*2);c.stroke();
        c.fillStyle='#ffd25a';c.font='11px system-ui';c.fillText('Route', x+9, y-7);
      }
      this.ext.drawMap(c, P); // villain alerts, world-ending targets, live events
      const hx = ((g.state.hero.lon + 180) / 360) * W, hy = ((90 - g.state.hero.lat) / 180) * H; c.strokeStyle = '#ff5a3c'; c.lineWidth = 2; c.beginPath(); c.arc(hx, hy, 6, 0, 7); c.stroke();
    };
    draw(); // the baked picture, then cities, crises, the fortress, work and you on top
    const setRoute = (name,lat,lon,auto) => { if (g.nav?.set(name,lat,lon,auto)) { g.save(); this.setOpen(null); } };
    const routeInfo = g.nav?.info();
    const routeCard = routeInfo ? h('div',{class:'card',id:'active-route'},
      h('b',{},g.nav.auto?'Autopilot destination':'Tracked destination'),
      h('div',{},routeInfo.name),
      h('p',{class:'muted'},`${routeInfo.km.toFixed(1)} km ${routeInfo.word} · ${routeInfo.source==='story'?'Story mission':'Travel route'}`),
      g.nav.auto ? h('button',{id:'manual-route',onclick:()=>{g.nav.stopAuto();this.renderMap();}},'Switch to manual') : null,
      h('button',{id:'cancel-route',onclick:()=>{g.nav.clear();g.save();this.renderMap();}},'Cancel route')) : null;
    const go = (lat, lon, name) => { g.teleport(lat, lon, 700); this.toast(`Arrived: ${name}`, 3); this.setOpen(null); };
    const visitSpot = ({lat,lon,label}) => {
      g.teleport(lat,lon,45);
      g.fs.yaw=g.aim.yaw=g.state.hero.yaw=0;g.aim.pitch=-.34;
      this.toast(`Arrived: ${label}`,3);this.setOpen(null);
    };
    const watch = (site) => {
      // Set the arrival just south of the sighting, facing the habitat.
      g.teleport(site.lat - .00036, site.lon, site.species === 'gull' ? 27 : 16);
      g.fs.yaw = g.aim.yaw = g.state.hero.yaw = 0;
      g.aim.pitch = site.species === 'gull' ? -.10 : -.31;
      this.toast('Wildlife watch: ' + site.label, 4); this.setOpen(null);
    };
    const airWatch=(a,mode)=>{
      const p=g.aviation.preview(a.id,mode);if(!p)return;
      g.teleport(p.lat,p.lon,p.alt);
      g.fs.yaw=g.aim.yaw=g.state.hero.yaw=p.yaw;g.aim.pitch=p.viewPitch??-.19;
      this.toast('Airport watch: '+p.label+' · move or look to release',4);this.setOpen(null);
    };
    const insideTerminal=a=>{this.setOpen(null);g.enterAirportTerminal(a);};
    const terminalWatch=a=>{
      const p=terminalPreview(a);if(!p)return;
      g.aviation.watchTarget=null;g.aviation.previewMode=null;g.teleport(p.lat,p.lon,p.alt);
      g.fs.yaw=g.aim.yaw=g.state.hero.yaw=p.yaw;g.aim.pitch=p.pitch;
      this.toast(p.label+' · mapped outline, inferred appearance',4);this.setOpen(null);
    };
    const board = g.aviation.sim.sample();
    const airportSearch=h('input',{type:'search',placeholder:'Airport, city or IATA code', 'aria-label':'Search world airports', style:'width:100%;box-sizing:border-box;margin:5px 0'});
    const airportResults=h('div',{role:'status',id:'airport-directory-results'});
    const renderAirports=()=>{
      const query=airportSearch.value.trim();
      const results=searchAirports(query,12);
      if(query.length<2){airportResults.replaceChildren();return;}
      if(!results.length){airportResults.replaceChildren(h('p',{class:'muted'},'No matching scheduled civilian airports.'));return;}
      airportResults.replaceChildren(...results.map(r=>{
        const air=AIRPORTS.find(a=>a.id===r.code);
        return h('div',{style:'margin:6px 0;padding:7px;border-bottom:1px solid #526079'},
          h('b',{},r.code+' · '+r.name),
          h('div',{class:'muted'},[r.city,r.countryName].filter(Boolean).join(' · ')+(air?' · Animated airport':' · Location only')),
          h('button',{onclick:()=>go(r.lat,r.lon,r.name),'aria-label':r.code+' visit airport'},'Visit'),
          air?h('button',{style:'margin-left:6px',onclick:()=>airWatch(air,'boarding'),'aria-label':r.code+' watch airport'},'Watch boarding'):null,
          air&&terminalRecords(air.id).length?h('button',{style:'margin-left:6px',onclick:()=>terminalWatch(air),'aria-label':r.code+' view terminal'},'View terminal'):null,
          air&&terminalRecords(air.id).length?h('button',{style:'margin-left:6px',onclick:()=>insideTerminal(air),'aria-label':r.code+' inside terminal'},'Inside'):null);
      }));
    };
    airportSearch.addEventListener('input',renderAirports);
    const airportPanel = h('div',{style:'margin:8px 0'},
      h('p',{class:'muted'},'Real airport pairs, with simulated jets, boarding, taxi and flight. Terminal views use real gate-adjacent building outlines with inferred finishes. Not live traffic.'),
      h('details',{style:'margin:8px 0'},h('summary',{},'Find '+AIRPORT_DIRECTORY_COUNT.toLocaleString('en-US')+' civilian airports worldwide'),
        h('p',{class:'muted'},AIRPORT_COUNTRY_COUNT+' country/territory codes · Open OurAirports data. Location-only airports use the world map; animated operations are available for the featured airports below.'),airportSearch,airportResults),
      ...CIRCUITS.map(c=>h('details',{style:'margin:7px 0',...(c.region==='United States'?{open:''}:{})},
        h('summary',{},c.region+' · '+c.ports.join(' ↔ ')),
        ...board.filter(p=>c.ports.includes(p.from)).map(p=>h('div',{class:'muted'},p.id+' '+p.from+' → '+p.to+' · '+p.phase+' · '+p.passengers+' aboard')),
        ...c.airports.map(a=>h('div',{style:'margin:7px 0'},h('b',{},a.id+' · '+a.name+' '),
          ...[['boarding','Boarding'],['cabin','Cabin'],['takeoff','Takeoff'],['arrival','Arrival']].map(([mode,label])=>h('button',{
            style:'margin:2px','aria-label':a.id+' '+label,onclick:()=>airWatch(a,mode)},label)),
          terminalRecords(a.id).length?h('button',{style:'margin:2px','aria-label':a.id+' Terminal',onclick:()=>terminalWatch(a)},'Terminal'):null,
          terminalRecords(a.id).length?h('button',{style:'margin:2px','aria-label':a.id+' Inside',onclick:()=>insideTerminal(a)},'Inside'):null)))));
    const shipWatch=(route,port,phase)=>{
      const p=g.shipping.sim.preview(route.id,port,phase,mappedHarborWater);
      if(!p)return;
      g.teleport(p.lat,p.lon,p.alt); g.fs.yaw=g.aim.yaw=g.state.hero.yaw=p.yaw;g.aim.pitch=p.pitch;
      this.toast(port+' · '+route.name,4);this.setOpen(null);
    };
    const shipPanel=h('div',{style:'margin:8px 0'},
      h('p',{class:'muted'},'Real cargo and passenger port pairs. Routes, berths, and schedules are simulated, not live ship tracking.'),
      ...SHIPPING_ROUTES.map(r=>h('details',{style:'margin:7px 0',...(!r.region?{open:''}:{})},
        h('summary',{},r.name+' · '+r.ports.join(' ↔ ')),
        ...r.ports.map(port=>h('div',{},h('span',{class:'muted'},port+' '),
          ...[['berth','At berth'],['departure','Departure'],['arrival','Arrival']].map(([phase,label])=>h('button',{
            style:'margin:2px','aria-label':r.name+' '+port+' '+label,onclick:()=>shipWatch(r,port,phase)},label)))))));
    const civicWatch=h=>{
      g.teleport(h.lat,h.lon,48);g.fs.yaw=g.aim.yaw=g.state.hero.yaw=0;g.aim.pitch=-.45;
      this.toast(h.name+' · Fictional patrol and relief vehicles',4);this.setOpen(null);
    };
    const areas=[...new Set(WORLD_HUBS.map(h=>h.area))];
    const regionalPanel=h('div',{},h('p',{class:'muted'},'Visit a region at street level. Traffic uses local driving sides, fictional fleets and mapped streets. These hubs also spawn unarmed relief trucks.'),
      ...areas.map(area=>h('details',{style:'margin:6px 0'},h('summary',{},area),
        ...WORLD_HUBS.filter(h=>h.area===area).map(hub=>h('button',{style:'margin:2px',onclick:()=>civicWatch(hub)},hub.name)))));
    cv.addEventListener('click', (e) => {
      const r = cv.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H, lon = (x / W) * 360 - 180, lat = 90 - (y / H) * 180;
      let best = null, bd = 6 * 6; for (const ct of cities) { const cx = ((ct.lon + 180) / 360) * W, cy = ((90 - ct.lat) / 180) * H, q = (cx - x) ** 2 + (cy - y) ** 2; if (q < bd) { bd = q; best = ct; } }
      if (best) go(best.lat, best.lon, `${best.name}, ${best.country}`); else go(lat, lon, `${lat.toFixed(1)}, ${lon.toFixed(1)}`);
    });
    const pointList=h('div',{class:'map-actions','aria-label':'Mapped destinations'}),list = h('div'), mapStatus = h('div', { class: 'muted', role: 'status' });
    this._expandedPlaces??=createExpandedSearch({base:window.__MERIDIAN_HOSTED__?(window.__MERIDIAN_BASE__??document.baseURI):null});
    let queryClock=0,searchTimer;
    const renderMatches=matches=>list.replaceChildren(...matches.map(ct=>{
      const label=[...new Set([ct.name,ct.region,ct.country].filter(Boolean))].join(', ');
      const town=h('span',{},h('button',{style:'margin:3px',onclick:()=>go(ct.lat,ct.lon,label)},label),h('button',{style:'margin:3px',title:'Fly there yourself, with an arrow showing the way',onclick:()=>setRoute(label,ct.lat,ct.lon,false)},'Fly there'),h('button',{style:'margin:3px',onclick:()=>setRoute(label,ct.lat,ct.lon,true)},'Autopilot'));
      if(!ct.spot)return town;
      return h('div',{},town,h('button',{style:'margin:3px',onclick:()=>visitSpot(ct.spot)},'Reviewed spot: '+ct.spot.label));
    }));
    const nearby=()=>g.stream.publicPlacesNear?.(g.fs.x,g.fs.z,1600,60)??[];
    const visitLandmark=L=>{const H=Math.max(...L.parts.map(p=>p.y1)),distance=Math.max(120,H*1.65);g.teleport(L.lat-distance/111320,L.lon,Math.max(90,H*1.1+45));g.fs.yaw=g.aim.yaw=g.state.hero.yaw=0;g.aim.pitch=-.46;this.toast(L.name+', '+L.country,3);this.setOpen(null);};
    this._publicPlaceSearch??=createPublicPlaceSearch(window.__MERIDIAN_HOSTED__?(window.__MERIDIAN_BASE__??document.baseURI):null);
    const visitPublic=p=>{
      if(g.stream?.tileAt(p.lat,p.lon).length){
        const q=g.frame.toLocal(p.lat,p.lon),ground=g.env.groundAt(q.x,q.z),roof=g.buildings.topAt(q.x,q.z);
        const alt=Math.min(700,Math.max(45,Number.isFinite(roof)?roof-ground+20:45));
        g.teleport(p.lat,p.lon,alt);this.toast('Arrived: '+labelOfPublicPlace(p),3);this.setOpen(null);
      }else go(p.lat,p.lon,labelOfPublicPlace(p));
    };
    const renderPoints=(raw,hosted=[])=>{
      const near=raw?nearby().filter(p=>publicPlaceMatches(raw,p)).slice(0,6):nearby().slice(0,5);
      const keys=new Set(near.map(p=>p.name+'|'+p.lat.toFixed(4)+'|'+p.lon.toFixed(4)));
      const points=[...near,...hosted.filter(p=>!keys.has(p.name+'|'+p.lat.toFixed(4)+'|'+p.lon.toFixed(4)))].slice(0,8);
      const landmarks=raw.trim().length>=2?g.landmarks?.all().filter(L=>publicPlaceMatches(raw,{name:L.name,nativeName:L.country,kind:'Landmark'})).slice(0,8)??[]:[];
      const rows=[...landmarks.map(L=>h('button',{type:'button','data-landmark':L.id,onclick:()=>visitLandmark(L)},L.name+' · '+L.country)),
       ...points.map(p=>h('button',{type:'button','data-public-place':p.kind,onclick:()=>visitPublic(p)},labelOfPublicPlace(p)+' · '+p.kind+(Number.isFinite(p.d)?' · '+Math.round(p.d)+'m':' · mapped')))];
      pointList.replaceChildren(...(rows.length?[h('div',{class:'muted'},raw?'Mapped destinations':'Public places nearby'),...rows]:[]));
      return rows.length;
    };
    const fill = q => {
      const gen=++queryClock;clearTimeout(searchTimer);
      const raw=q.trim(),coords=parseMapCoordinates(raw);
      const pointCount=coords?0:renderPoints(raw);if(coords)pointList.replaceChildren();
      if(coords){
        const label=`${coords.lat}, ${coords.lon}`;
        mapStatus.textContent='Coordinate match';
        list.replaceChildren(h('div',{class:'map-actions'},h('button',{onclick:()=>go(coords.lat,coords.lon,label)},`Travel to ${label}`),h('button',{onclick:()=>setRoute(label,coords.lat,coords.lon,false)},'Fly there'),h('button',{onclick:()=>setRoute(label,coords.lat,coords.lon,true)},'Autopilot')));
        return;
      }
      const local=raw?findPlaces(raw):cities.filter(ct=>ct.pop>8e6).sort((a,b)=>b.pop-a.pop).slice(0,12);
      renderMatches(local);
      mapStatus.textContent=raw ? local.length||pointCount ? '' : 'No matching place in the offline index. Try a nearby town or enter latitude, longitude.'
        : `Search ${PLACE_COUNT.toLocaleString()} named places offline, or type a town online for more results. Map detail varies by location.`;
      if(!window.__MERIDIAN_HOSTED__||navigator.onLine===false||raw.length<3||raw.length>120)return;
      if(!local.length&&!pointCount)mapStatus.textContent='Searching more towns…';
      searchTimer=setTimeout(async()=>{
        const [found,publicMatches]=await Promise.all([this._expandedPlaces(raw),this._publicPlaceSearch(raw)]);
        if(gen!==queryClock||!list.isConnected)return;
        const matches=mergeExpandedPlaces(local,found?.places??[],raw),mappedCount=renderPoints(raw,publicMatches);
        if(found?.places?.length)renderMatches(matches);
        if(matches.length||mappedCount)mapStatus.textContent=found?.places?.length?'More place names from GeoNames. Street and building coverage may vary.':'';
        else mapStatus.textContent=found?'No matching place. Try the name with its region, or enter latitude, longitude.'
          :'Extended search unavailable. Try a nearby town or enter latitude, longitude.';
      },220);
    };
    const inp = h('input', {
      type: 'search', placeholder: 'Town, region or coordinates', 'aria-label': 'Find a place or coordinates',
      style: 'width:280px;max-width:100%', oninput: e => fill(e.target.value),
      onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); if(list.children.length===1)list.querySelector('button')?.click();else if(!list.children.length&&pointList.querySelectorAll('button').length===1)pointList.querySelector('button')?.click(); } },
    });
    fill('');
    const offline=h('div',{class:'muted',role:'status'});
    if(canPrepareOffline()){
      const download=h('button',{onclick:async()=>{
        download.disabled=true;
        offline.textContent='Verifying the game, starter maps, street details and planet textures… Keep this tab open.';
        try { const r=await prepareOffline(); offline.textContent='Ready offline on this device · '+r.files+' game and map files verified. Other places may need internet.'; download.textContent='Offline pack ready'; }
        catch { offline.textContent='Offline download wasn’t verified. Check storage and your connection, then try again.'; download.disabled=false; }
      }},'Download for offline play');
      const status=h('div',{class:'muted'}, 'Download the game, global overview, starter city/rural packs, bundled street details and planet textures. This is not a complete offline Earth map.');
      const saved=h('div',{class:'muted',role:'status'});
      const counter=h('div',{class:'muted',role:'status'});
      const refreshCount=()=>savedAreaStatus(document.baseURI).then(r=>{if(r)counter.textContent=r.tiles+' / '+r.limit+' pinned map tiles · '+r.buildings+' supplemental building tiles. Browser storage may be cleared by the device.';}).catch(()=>{counter.textContent='Saved area storage unavailable on this device.';});
      const area=h('button',{onclick:async()=>{
        area.disabled=true; saved.textContent='Downloading map detail around your current location…';
        const {lat,lon}=g.state.hero;
        try { const r=await saveCurrentArea(lat,lon,document.baseURI);
          saved.textContent=r.missing?`Saved ${r.tiles-r.missing} of ${r.tiles} tiles. Some map detail isn’t available offline.`:`Area ready: ${r.tiles} detail and overview tiles saved on this device.`;
          if(r.buildingTiles)saved.textContent+=` Extra buildings saved for ${r.buildingTiles} loaded map tiles.`;
        } catch(e) { saved.textContent=e?.message || 'Could not save this area'; }
        finally {area.disabled=false;void refreshCount();}
      }},'Save current area');
      const clear=h('button',{onclick:async()=>{
        if(clear.dataset.confirm!=='yes'){clear.dataset.confirm='yes';clear.textContent='Confirm clear saved map areas';return;}
        clear.disabled=true;
        try{await clearSavedAreas(document.baseURI);saved.textContent='Pinned map areas cleared. Game progress and offline starter pack kept.';}
        catch(e){saved.textContent=e.message||'Could not clear saved maps';}
        finally{clear.disabled=false;delete clear.dataset.confirm;clear.textContent='Clear saved areas';void refreshCount();}
      }},'Clear saved areas');
      this._offlineRow=h('div',{style:'margin:8px 0'},download,area,clear,status,offline,saved,counter);
      void refreshCount();
      offlineStatus().then(s=>{if(s?.ready){download.textContent='Offline pack ready';download.disabled=true;offline.textContent='Offline game pack ready · '+s.files+' files verified. Other locations may need internet.';}else if(s?.missing&&!s.core){download.textContent='Repair offline pack';offline.textContent=s.missing+' game files missing. Reconnect and repair before playing offline.';}}).catch(()=>{});
    } else this._offlineRow=h('div',{class:'muted'},'Standalone build: global overview and bundled city and rural map detail are already in this file.');
    this.mapIn.replaceChildren(h('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, h('h2', {}, 'World map'), h('button', { onclick: () => this.setOpen(null) }, TOUCH ? 'Close' : 'Close (Esc)')),
      h('div',{class:'muted'},this._mapDetail()), ...(routeCard?[routeCard]:[]),
      h('div', { class: 'muted' }, 'Tap anywhere to travel. Detailed buildings, roads and elevation stream where mapped; recently visited tiles may be kept on this device. The global overview is built in.'),
      this._offlineRow,this._localRoadMap(),this._worldReferencePanel((lat,lon,label)=>visitSpot({lat,lon,label})),
      h('h3', {}, 'Find a place'), h('div', {style:'margin:8px 0'},inp,h('button',{style:'margin-left:8px',onclick:()=>go(40.758,-73.9855,'Times Square, New York')},'Home: New York')),mapStatus,list,pointList,cv,
      h('h3', {}, 'Built-in city maps'),
      h('p', {class:'muted'}, 'Real roads, buildings and elevation around these city centers. Included with the offline download. Detail beyond the bundled area may need internet.'),
      h('div', {class:'map-actions'}, ...offlineCities.map(c=>h('button',{type:'button',onclick:()=>go(c.lat,c.lon,c.name)},c.name))),
      ...(window.__MERIDIAN_HOSTED__?[h('details',{},h('summary',{},'Japan map arrivals'),
       h('p',{class:'muted'},'Dedicated starter tiles at eight city and town centers. Nearby regions still stream.'),
       h('div',{class:'map-actions'},...japanArrivals.map(c=>h('button',{type:'button',onclick:()=>go(c.lat,c.lon,c.name)},c.name))))]:[]),
      h('h3', {}, 'Destruction Lab'),
      h('div',{class:'muted'},'A fictional test yard. Watch a blast knock around empty cars, snap saplings and strip bushes. No civilians or missions are part of the test.'),
      h('button',{type:'button',id:'break-yard',onclick:()=>{g.startBreakYard();this.setOpen(null);this.toast('Destruction Lab · Test pulse in 2 seconds',3);}},'Run destruction test'),
      h('h3', {}, 'Water Watch'),
      h('div', { class: 'muted' }, 'Compare a flowing river, a wind-rippled lake and ocean swell from low altitude.'),
      h('div', { class: 'map-actions' }, [...WATER_WATCH,...SHORE_LIFE_SITES].map(site => h('button', {
        type: 'button', 'data-water-watch': site.id, onclick: () => {
          g.teleport(site.lat, site.lon, site.alt);
          g.fs.yaw = g.aim.yaw = g.state.hero.yaw = site.yaw;
          g.aim.pitch = site.pitch??-.41;
          g.save();
          this.toast(site.name, 3); this.setOpen(null);
        }
      }, site.name))),
      h('h3', {}, 'Underwater Flight'),
      h('div', {class:'muted'},'Depths use ocean models or local survey grids where available. The dive readout marks estimated beds.'),
      h('div', {class:'muted'}, TOUCH?'Hold Down to dive and Up to surface. Tap Camera for first-person. The sensor helps in murky or dark water.':'Hold C to dive and Space to surface. The sensor helps automatically in murky or dark water. Press Z for first-person or X to keep the sensor on.'),
      h('div',{class:'map-actions'},[...FLIGHT_DIVE_SITES,...INLAND_DIVE_SITES].map(site=>h('button',{type:'button','data-ocean-flight':site.id,onclick:()=>{
        g.teleport(site.lat,site.lon,18);g.aim.pitch=-.17;g.fs.tier=1;this.toast('Underwater Flight · '+site.name,3);this.setOpen(null);
      }},site.name))),
      h('h3', {}, 'Coastal Physics'),
      h('div', {class:'muted'},'See a game-scale harbor surge move through low ground. The drill ends on its own or when you travel away.'),
      h('button',{type:'button',id:'harbor-surge-drill',onclick:()=>{
        const d=SURGE_DEMO;g.teleport(d.lat,d.lon,d.alt);
        g.fs.yaw=g.aim.yaw=g.state.hero.yaw=d.yaw;g.aim.pitch=-.67;
        const start=()=>{
          if(haversine(g.state.hero.lat,g.state.hero.lon,d.lat,d.lon)>350)return;
          if(g.coastal.start(g.fs.x,g.fs.z,5,'Coastal drill'))this.toast('Coastal drill · Watch the shoreline',4);
          else this.toast('Shoreline unavailable here',4);
        };
        if(g.packs.nyc||!g.packs.nycLater)start();
        else{this.toast('Loading the harbor shoreline',4);g.packs.nycLater.then(start).catch(start);}
        this.setOpen(null);
      }},'Start harbor surge drill'),
      h('h3', {}, 'Marine Habitats'),
      h('div', { class: 'muted' }, 'Dive into eight habitat studies based on real regions. Watch original Three.js wildlife without leaving the game.'),
      h('div', { class: 'map-actions' }, AQUATIC_HABITATS.map(site => h('button', {
        type:'button', 'data-dive':site.id, onclick:()=>this.dive(site)
      }, site.name + ' · ' + site.region))),
      h('h3', {}, 'Explore regions'), regionalPanel,
      h('h3', {}, 'Rural routes'),
      h('div', { class: 'muted' }, 'Jump to a mapped highway approach. The bundled road detail covers the approach into town, not the whole region.'),
      h('div', {}, ruralCorridors.map(({ name, highway }) => h('button', { style: 'margin:3px', onclick: () => go(...highway, name + ' highway approach') }, name))),
      h('details',{style:'margin:8px 0'},h('summary',{},'U.S. state shortcuts'),h('div', { class: 'states' }, US_STATES.map(([st, name, lat, lon]) => h('button', { title: name, onclick: () => go(lat, lon, `${name}, ${st}`) }, st)))),
      h('h3', {}, 'Airport watch'), airportPanel,
      h('h3', {}, 'Shipping watch'), shipPanel,
      h('h3', {}, 'Wildlife watch'), h('div', { class: 'muted' }, 'Visit animated animals in seven regional habitats.'),
      h('div', {}, WILDLIFE_SITES.map(site => h('button', { style:'margin:3px', title:site.name, onclick:()=>watch(site) }, site.label + ' · ' + site.name))));
  }
}

const CRISIS_TITLE = (board, k) => (board.constructor.TEMPLATE_TITLES?.[k.template]) || ({ border: 'Border standoff', blockade: 'Shipping blockade', quake: 'Earthquake relief', spy: 'Spy scandal', dam: 'Dam dispute' }[k.template] || 'Crisis');
const g_rng = (game) => game.rng || Math.random;
