import {createStormFront} from '../vendor/allweather/storm-front.js';
import {SurfaceWeather} from './surface-weather.js';
// Weather state: what the sky and ground are doing right now. Driven by a live reading (sim/liveweather.js) when there is one,
// otherwise by a simple state machine (clear / cloudy / rain / storm, and snow when it is freezing). Every value eases toward
// its target so changes roll in rather than snap. Pure; drawn by world/rain.js, world/clouds.js and the sky.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SIM = { clear: { cloud: 0.15, rain: 0 }, cloudy: { cloud: 0.55, rain: 0 }, rain: { cloud: 0.9, rain: 0.6 }, storm: { cloud: 1, rain: 1 } };
import { tempNow, snowLying, snowLine, skyOdds, waterIce } from './climate.js';
const NEXT = { clear: [['clear', 0.5], ['cloudy', 0.5]], cloudy: [['clear', 0.4], ['cloudy', 0.2], ['rain', 0.4]], rain: [['cloudy', 0.5], ['rain', 0.2], ['storm', 0.3]], storm: [['rain', 0.7], ['cloudy', 0.3]] };

export class Weather {
  constructor(rng = Math.random, kind = 'clear', savedSurface=null) {
    this.rng = rng; this.simKind = kind; this.kind = kind; this.flash = 0; this.forced = 0; this.thunder = []; this.fired = [];
    this.hold = 150 + rng() * 250;
    this.wet = SIM[kind]?.rain ?? 0; this.snow = 0; this.cloud = SIM[kind]?.cloud ?? 0.15; this.fog = 0; this.cover = 0;
    this.wind = { x: 2, z: 0 }; this.windSpeed = 2; this.temp = 15;
    this.live = null;        // latest live reading, or null
    this.useLive = true;     // the player can switch to simulated weather
    this.coldSim = 0; this.surface = new SurfaceWeather(savedSurface);        // seasonal cold (0..1) for simulated weather: rain turns to snow
  }
  /** Force a kind for a while (a storm-surge emergency calls this). */
  force(kind, seconds) { if (!(kind in SIM)) return; this.simKind = kind; this.forced = Math.max(0, seconds); this.hold = Math.max(this.hold, seconds); }
  startFront(x,z,direction=217) {
    this.front=createStormFront({origin:{x,z},direction,duration:30,seed:Math.floor(this.rng()*0x7fffffff)});
    this.frontElapsed=0;this.frontEvent=-1;this.passage={};
  }
  cancelFront(){this.front=null;this.passage=null;}
  get source() { return this.front?'weather demo': this.live && this.useLive && this.forced <= 0 ? this.live.source : 'simulated'; }

  /** What is usual here now, worked out again as the hero moves; true when he has just come from far away, or the first live reading for here is in. */
  _climate(at, live) {
    const c = this.usual, km = c ? Math.hypot(at.lat - c.lat, (((at.lon - c.lon + 540) % 360) - 180) * Math.cos((at.lat * Math.PI) / 180)) * 111 : Infinity;
    if (!c || km > 4 || Math.abs(at.elev - c.elev) > 60 || Math.abs(at.hour - c.hour) > 0.2) {
      const far = km > 60; this.usual = { lat: at.lat, lon: at.lon, elev: at.elev, hour: at.hour, temp: tempNow(at.lat, at.lon, at.elev, at.day, at.hour), cover: snowLying(at.lat, at.lon, at.elev, at.day), line: snowLine(at.lat, at.lon, at.day), odds: skyOdds(at.lat, at.lon, at.day), ice: waterIce(at.lat, at.lon, at.elev, at.day) };
      if (far) { this._arrived = true; this._heard = false; if (this.forced <= 0) this._sky(); }
    }
    if (live && !this._heard) { this._heard = true; this._arrived = true; }
    const q = this._arrived; this._arrived = false; return q;
  }
  /** The next simulated sky, as often wet or dry as it really is here in this month. */
  _sky() { const o = this.usual.odds, r = this.rng(); this.simKind = r < o.wet * o.thunder ? 'storm' : r < o.wet ? 'rain' : r < o.wet + o.cloudy * (1 - o.wet) ? 'cloudy' : 'clear'; }

  surfaceAt(lat,lon){return this.surface.at(lat,lon);}
  update(dtRaw,point,location=null) {
    const dt = clamp(Number.isFinite(dtRaw) ? dtRaw : 0, 0, 1);
    this.fired.length = 0;
    this.forced = Math.max(0, this.forced - dt); this.hold -= dt;
    if (this.hold <= 0 && this.forced <= 0) {
      if (this.usual) this._sky(); else { let r = this.rng(); for (const [k, p] of NEXT[this.simKind]) { r -= p; if (r <= 0) { this.simKind = k; break; } } }
      this.hold = 150 + this.rng() * 270;
    }
    let T;
    const L = this.useLive && this.forced <= 0 ? this.live : null, arrived = location?.day >= 0 && this._climate(location, L), U = location?.day >= 0 ? this.usual : null;
    if (L) {
      const v = L.windSpeed, b = (((L.windFrom ?? 0) + 180) * Math.PI) / 180; // blowing toward (meteorological "from" + 180)
      T = { kind: L.kind, rain: L.rain, snow: L.snow, cloud: L.cloud, fog: L.fog, wx: Math.sin(b) * v, wz: -Math.cos(b) * v, temp: L.temp ?? this.temp,
        cover: L.snowDepth == null && U ? U.cover : Math.min(1, (L.snowDepth || 0) / 0.08) };
    } else {
      const s = SIM[this.simKind], cold = U ? U.temp < 1 : this.coldSim > 0.75; // freezing season: precipitation falls as snow
      const ang = (this._windAng ??= this.rng() * Math.PI * 2), v = this.simKind === 'storm' ? 14 : this.simKind === 'rain' ? 7 : 3.5;
      T = { kind: cold && s.rain ? 'snow' : this.simKind, rain: cold ? 0 : s.rain, snow: cold ? s.rain : 0, cloud: s.cloud, fog: 0, wx: Math.cos(ang) * v, wz: Math.sin(ang) * v,
        temp: U ? U.temp : cold ? -3 : 15, cover: U ? U.cover : cold ? clamp((this.coldSim - 0.75) * 4, 0, 1) * 0.7 : 0 };
    }
    let p;
    if(this.front){
      this.frontElapsed+=dt;
      p=this.front.sample(this.frontElapsed,point?.x??this.front.origin.x,point?.z??this.front.origin.z,this.passage);
      if(p.event>this.frontEvent){
        const e=this.front.events[p.event];
        this.thunder.push(.18+Math.hypot((point?.x??0)-e.x,(point?.z??0)-e.z,e.y)/343);
        this.frontEvent=p.event;
      }
      if(this.frontElapsed>=this.front.duration){this.cancelFront();p=null;}
    }
    if(p){
      const f=p.weight, mix=(a,b)=>a+(b-a)*f;
      T={...T,rain:mix(T.rain,p.rain),snow:T.snow*(1-f),cloud:mix(T.cloud,p.clouds),fog:mix(T.fog,p.fog),
        wx:mix(T.wx,p.windX/.45),wz:mix(T.wz,p.windZ/.45),
        kind:p.rain>.48?'storm':p.rain>.09?'rain':p.clouds>.64?'cloudy':T.kind};
    }
    // Provider faults must not poison the weather or persistent road cells.
    for(const field of ['rain','snow','cloud','fog','cover'])T[field]=clamp(Number.isFinite(T[field])?T[field]:0,0,1);
    T.temp=Number.isFinite(T.temp)?T.temp:(Number.isFinite(this.temp)?this.temp:15);
    T.wx=Number.isFinite(T.wx)?T.wx:this.wind.x;T.wz=Number.isFinite(T.wz)?T.wz:this.wind.z;
    if(location)this.surface.advance(dt,location.lat,location.lon,{...T,observedSnow:(L&&Number.isFinite(L.snowDepth)?L.snowDepth/.08:U?U.cover:0)*(U?.35:1),arrived});
    this.kind = T.kind;
    // the snow line on the mountains around: the usual one, moved to agree with what lies at the hero's feet
    this.snowFrom = U ? (T.cover >= 0.5 ? Math.min(U.line, location.elev) : U.line < location.elev + 250 ? location.elev + 250 : U.line) : Infinity;
    if (arrived && !p) { this.wet = T.rain; this.snow = T.snow; this.cloud = T.cloud; this.fog = T.fog; this.cover = T.cover; this.wind.x = T.wx; this.wind.z = T.wz; } // another part of the world: its weather is there already, it does not blow in from home
    const k = 1 - Math.exp(-dt / (p?1.55:20)), kf = 1 - Math.exp(-dt / (p?.weight>0?.72:6));
    this.wet = clamp(this.wet + (T.rain - this.wet) * k, 0, 1);
    this.snow = clamp(this.snow + (T.snow - this.snow) * k, 0, 1);
    this.cloud = clamp(this.cloud + (T.cloud - this.cloud) * k, 0, 1);
    this.fog = clamp(this.fog + (T.fog - this.fog) * k, 0, 1);
    this.cover = clamp(this.cover + (T.cover - this.cover) * (1 - Math.exp(-dt / 60)), 0, 1);
    this.wind.x += (T.wx - this.wind.x) * kf; this.wind.z += (T.wz - this.wind.z) * kf; this.windSpeed = Math.hypot(this.wind.x, this.wind.z);
    this.temp = T.temp;
    this.flash = Math.max(0, this.flash - dt * 4);
    if(p)this.flash=Math.min(.68,Math.max(p.returnStroke*.59,p.afterglow*.21));
    if (!p && this.kind === 'storm' && this.cloud > 0.6 && this.rng() < dt * 0.2) { this.flash = 1; this.thunder.push(0.4 + this.rng() * 3); }
    for (let i = this.thunder.length - 1; i >= 0; i--) { this.thunder[i] -= dt; if (this.thunder[i] <= 0) { this.thunder.splice(i, 1); this.fired.push({ kind: 'thunder' }); } }
  }
}
