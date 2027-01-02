import {indoorCandidates,noteIndoorIncident,indoorConcern,indoorRoomMemory} from '../sim/indoor-citizens.js';
// The living town around the hero, in one place: shops and their signs, traffic lights, the people and their days, the packed crowd,
// statues and towers. Everything here is fed by the map tiles already loaded for the city, so it follows you anywhere on Earth.
import { StreetData } from '../data/street-data.js';
import { Signals } from '../sim/signals.js';
import { Citizens } from '../sim/citizens.js';
import { Signs } from '../world/signs.js';
import { SignalView } from '../world/signal-view.js';
import { CivicView } from '../world/civic-view.js';
import { FarCrowd } from '../world/crowd-far.js';
import { CATS, profile, economyOf } from '../data/businesses.js';
import { regionAt } from '../data/world-regions.js';
import { LED, ROOF_TONE, OLD_WORLD } from '../world/city.js';
import { until as till } from '../core/allowance.js';
import { LOW_POWER, LIGHT } from '../core/device.js';

// what low roofs are mostly made of: clay tile, metal sheet, dark tile, or gravel and felt
const TONES = { 'Latin America & Caribbean': [0.55, 0.27, 0.17, 0.72], Europe: [0.5, 0.25, 0.17, 0.5], Africa: [0.42, 0.33, 0.28, 0.6], Asia: [0.36, 0.34, 0.33, 0.55], 'North America': [0.27, 0.26, 0.26, 0.45], Oceania: [0.38, 0.27, 0.24, 0.55] };
const toneFor = (r) => (OLD_WORLD.value = /Europe/.test(r?.region ?? '') ? 1 : 0, ROOF_TONE.value.set(...(TONES[r?.region] ?? [0.43, 0.42, 0.4, 0])));
export class TownLife {
  constructor(g) {
    this.g = g; const o = { low: LOW_POWER, light: LIGHT }; this.street = new StreetData(); this.street.reset(g.frame);
    this.signals = new Signals({ real: (x, z, r) => this.street.near('signals', x, z, r), urban: (x, z) => g.stream.near(x, z, 0).some((r) => (r.blk.n + (r.extra?.blk.n ?? 0)) > 350) });
    this.signs = new Signs(g.scene, g.sky.uniforms.uNight, o); this.signalView = new SignalView(g.scene, o); this.civic = new CivicView(g.scene, o); this.far = new FarCrowd(g.scene, o); this.people = new Citizens({ max: LIGHT ? 800 : LOW_POWER ? 1800 : 4000 });
    this.region = regionAt(g.frame.lat0, g.frame.lon0); toneFor(this.region); this.seen = new Map(); this.t = 0; this.tidy = 0;
  }
  /** Shop fronts near a point, a step out from the wall, for the light they throw on the pavement (world/lamplight.js). */
  fronts(x, z, r) { const out = []; for (const [, s] of this.signs.near(this.g.stream, x, z, r)) if (s.at) out.push([s.at.x + s.at.nx * 2, s.at.z + s.at.nz * 2]); return out; }
  reset(frame) { this.street.reset(frame); this.signals.reset(); this.signs.reset(); this.civic.reset(); this.far.reset(); this.people.reset(); this.at = null; this.settling = null; this.region = regionAt(frame.lat0, frame.lon0); toneFor(this.region); }

  /** Who lives and works within walking distance. */
  /** Who lives and works around here, a little each frame. */
  *_settle(fs) {
    let step = 0; const g = this.g, B = g.buildings, recs = g.stream.near(fs.x, fs.z, 650); if (!recs.length) return; const homes = [], jobs = [], busy = new Set();
    for (const [, s] of this.signs.near(g.stream, fs.x, fs.z, 900)) { jobs.push({ ...s, buildingKey: s.at && g.stream.keyOf(s.at.i) }); if (['school', 'hospital', 'office', 'civic', 'worship', 'museum'].includes(s.cat) && s.at) busy.add(s.at.i); if (jobs.length > 900) break; if (++step % 40 === 0) yield; }
    for (const rec of recs) for (const r of [rec, rec.extra, rec.est]) for (let k = 0; k < (r?.blk?.n ?? 0); k++) { if (++step % 200 === 0) { yield; if (!r.blk) break; } const i = r.blk.start + k; if (!B.alive[i] || busy.has(i)) continue; const q = 4 * i, x = (B.bb[q] + B.bb[q + 2]) / 2, z = (B.bb[q + 1] + B.bb[q + 3]) / 2, d = Math.hypot(x - fs.x, z - fs.z); if (d > 650) continue;
      const area = (B.bb[q + 2] - B.bb[q]) * (B.bb[q + 3] - B.bb[q + 1]) * 0.7, h = B.top[i] - B.base[i]; if (area < 30 || h < 2.6) continue; if (area > 700 && h < 14) { if (jobs.length < 60) jobs.push({ x, z, cat: 'office', name: 'the works', buildingKey: r.tile.keys[k] }); continue; } homes.push({ d, x, z, i, key: r.tile.keys[k], area, floors: Math.max(1, Math.round(h / 3.4)) }); }
    homes.sort((a, b) => a.d - b.d); homes.length = Math.min(homes.length, 1500); const ll = g.frame.toLL(fs.x, fs.z);
    yield; this.people.hour = g.clock.civilHour; yield* this.people.settleSteps(homes, jobs, this.region.id, g.populationDensity?.(ll.lat, ll.lon) || 3000, g.transit?.places() ?? []); for (const a of g.traffic.peds) if (!a.keep) this.people.bind(a);
  }

  interiorKey(i){return this.g.stream.keyOf(i)??this.g.japan?.keyOf?.(i);}
  interiorContext(i,shop){
    const g=this.g,C=this.people,key=this.interiorKey(i);if(key==null||shop?.room==='airport')return null;
    if(!this.at||Math.hypot(g.fs.x-this.at.x,g.fs.z-this.at.z)>380)for(const _ of this._settle(g.fs));
    // Stable mapped ID is required; absent roster is an empty room, not invented identities.
    const matches=j=>j.buildingKey!=null?j.buildingKey===key:g.buildings._pip(i,j.x,j.z);
    const blocked=()=>new Set([...g.traffic.peds,...(g.transit?.wait??[]).map(q=>q.a).filter(Boolean)].map(a=>a.lookSeed??a.citizen?.s));
    return {key,memory:()=>indoorRoomMemory(g.state.world,key), release:()=>C.interiorClaims.clear(),
      roster:L=>{
        if(!g.buildings.alive[i]||this.interiorKey(i)!==key)return [];
        const excluded=blocked();for(const p of C.people)if(p.ped&&!excluded.has(p.s))C.release(p.ped);
        return indoorCandidates(C,key,L.storeys,g.clock.civilHour,excluded,matches,!!shop);
      },
      claim:rows=>{C.interiorClaims=new Set(rows.map(a=>a.seed));},
      concerned:()=>indoorConcern(g.state.world,key,g.clock.t/86400),
      now:()=>g.clock.t};
  }
  noteInteriorIncident(i){const key=this.interiorKey(i);noteIndoorIncident(this.g.state.world,key,this.g.clock.t/86400);}
  chatInterior(seed,activity){const g=this.g,p=this.people.bySeed.get(seed);if(!p||!this.people.interiorClaims.has(seed))return false;
    const w=this.people.chat(p,g.clock.civilHour,g.clock.t/86400,(g.state.met??={}));this.last=w;g.voice?.say('greet');
    g.ui?.toast(`${w.name}, ${w.age}, ${w.role} · ${activity}. “${w.line}”`,6);return true;}
  update(dt) {
    LED.value = (LED.value + dt) % 6283; const g = this.g, fs = g.fs, T = g.traffic, cam = g.camera.position, hidden = !!g.space?.active || g.underwater?.active || g.interior.active, ground = (x, z) => g.terrain.surfaceAt(x, z), above = Math.max(0, cam.y - ground(cam.x, cam.z)), fast = Math.hypot(fs.vx || 0, fs.vz || 0) > 260;
    if (hidden || fast) { this.glow = 0; this.signals.t += dt; for (const r of [this.signs.root, this.signalView.root, this.civic.root, this.far.mesh]) r.visible = false; return; }
    if (T.signals !== this.signals) { T.signals = this.signals; T.onPed = (a) => this.people.bind(a); }
    this.signals.update(dt, T, fs, this.street.version);
    this.signalView.toLocal = (a, o) => g.frame.toLocal(a, o);
    this.signalView.update(dt, this.signals, cam, { ground, region: this.region, above, city:g.city });
    this.signs.update(dt, cam, { stream: g.stream, B: g.buildings, hour: g.clock.civilHour, region: this.region.id, above, hidden, traffic: T, ground, frame: g.frame, city:g.city, news: g.news?.map?.((n) => n.text ?? n.headline ?? n.title ?? (typeof n === 'string' ? n : '')).filter(Boolean) });
    this.civic.update(dt, cam, { street: this.street, stream: g.stream, signs: this.signs, B: g.buildings, ground, above, hidden, country: this.region?.id });
    this.far.update(dt, T, fs, { ground: (x,z)=>g.terrain.scenerySurfaceAt(x,z), clear: T.pedClear, above, hidden });
    const a = this.at, n = g.stream.near(fs.x, fs.z, 650).reduce((q, r) => q + 1 + (r.extra ? 1 : 0) + (r.est ? 1 : 0), 0); if ((this.t -= dt) <= 0) { this.t = this.stabilityTier>=2?3:1.5; if (above < 400 && (!a || Math.hypot(fs.x - a.x, fs.z - a.z) > 380 || a.n !== n || a.stream !== this.street.frame)) { this.at = { x: fs.x, z: fs.z, n, stream: this.street.frame }; this.settling = this._settle({ x: fs.x, z: fs.z }); } }
    if (this.settling) { const end = till(1.5); do { if (this.settling.next().done) { this.settling = null; break; } } while (performance.now() < end); }
    this.people.sweep(g.clock.civilHour); const lit = Math.min(1, this.signs.stats.shops / (LOW_POWER ? 50 : 130)); this.glow = (this.glow ?? 0) + (lit - (this.glow ?? 0)) * Math.min(1, dt * 0.8); // shopfronts light the street
    if ((this.tidy -= dt) <= 0) { // walkers who have arrived go indoors; people whose walker is gone are free to go out again
      this.tidy = 0.6; for (let i = T.peds.length - 1; i >= 0; i--) { const p = T.peds[i]; if (!p.dest || p.keep || p.wait || p.rag || p.detached || p.talkT > 0) continue; if (Math.hypot(p.x - p.dest.x, p.z - p.dest.z) < 12) { if (g.transit?.join(p, p.dest)) continue; this.people.release(p); T.peds.splice(i, 1); this.arrived = (this.arrived || 0) + 1; } }
      const on = new Set(T.peds); for (const p of this.people.people) if (p.ped && !on.has(p.ped)) this.people.release(p.ped);
      this._front(fs, above);
    }
  }

  /** Standing at a shopfront: say what it is, once in a while. */
  _front(fs, above) {
    const g = this.g; this.here = null; if (fs.mode === 'fly' || g.driving || above > 25) return; const s = this.signs.front(fs.x, fs.z, fs.y, 5.5); if (!s) return; this.here = s; const now = performance.now(); if (now - (this.seen.get(s.name) ?? -1e9) < 90000 || (g.ui?.toastT ?? 0) > 0.5) return; this.seen.set(s.name, now); if (this.seen.size > 200) this.seen.clear();
    const p = this.info(s); g.ui?.toast(`${p.name} · ${p.kind} · ${p.repairs ? 'closed for repairs' : p.open ? 'open' : 'closed'}, ${p.hours}${p.items.length ? ` · ${p.items[0].name} ${p.items[0].left === 0 ? 'sold out' : p.items[0].tag}` : ''}`, 4);
  }
  info(s) { if (this.g.market) return this.g.market.info(s); return profile(s, this.region.id, this.g.clock.civilHour); }
  /** What building i is used for at the spot you walk in: a mapped business or public building, or null for homes and offices. */
  useOf(i, x, z) { const list = this.signs.shopsIn(this.g.stream, this.g.buildings, i, x, z), s = list[0]; if (!s) return null; if (Math.hypot(s.x - x, s.z - z) > 45 && !['hospital', 'school', 'museum', 'hotel', 'worship', 'library'].includes(s.cat)) return null; return { ...this.info(s), cat: s.cat, room: CATS[s.cat].room }; }
  economy() { return economyOf(this.region.id); }

  /** E next to someone in the street: a word with them. */
  talk() {
    const g = this.g, fs = g.fs; if (fs.mode === 'fly' || g.driving || g.interior.active) return false; let best = null, bd = 2.8;
    for (const a of g.traffic.peds) { if (a.dead || a.rag || a.keep || a.detached || a.panicT > 0) continue; const d = Math.hypot(a.x - fs.x, a.z - fs.z); if (d < bd && Math.abs(a.y - fs.y) < 3) { bd = d; best = a; } }
    if (!best) return false; for (const i of g.director.active()) { const zone = g.director.rescueAt(i, fs); if (zone?.atAltitude && i.status === 'open' && zone.distance < 60) return false; }
    const p = this.people.bind(best); best.talkT = 4;
    if (!p) { g.ui?.toast('Passerby · “Good to see you.”', 4); g.voice?.say('greet'); return true; } const w = this.people.chat(p, g.clock.civilHour, g.clock.t / 86400, (g.state.met ??= {})); this.last = w; g.voice?.say('greet');
    g.ui?.toast(`${w.name}, ${w.age}, ${w.role}. “${w.line}”${w.to ? ` Off to ${w.to}.` : ''}`, 6); return true;
  }
}
