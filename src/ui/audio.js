// Procedural sound: wind, power hum and beams, impacts, thunder, three synth radio stations and a slot for the player's own music file.
// Everything is created lazily after the first user gesture (browsers refuse audio before that) and fails quietly if Web Audio is missing.
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
export const STATIONS = ['Off', 'Skyline FM (lo-fi)', 'Neon Overdrive (synthwave)', 'Quiet Orbit (ambient)', 'My music'];

export class GameAudio {
  constructor(game) {
    this.g = game; this.ctx = null; this.failed = false; this.station = Math.max(0, Math.min(4, game.state.flags.radio | 0)); this.vol = 0.8;
    this.userUrl = null; this.userEl = null; this.nextT = 0; this.step = 0; this.stationName = '';
    const bus = game.bus;
    bus.on('building:collapsed', (i) => this.boom(Math.hypot(i.x - game.fs.x, i.z - game.fs.z), 1));
    bus.on('hero:impact', (e) => { const p = e.point; if (p) this.boom(Math.hypot(p[0] - game.fs.x, p[2] - game.fs.z), 0.5); });
    bus.on('water:surface',e=>{
      if(!this.ctx||this.failed||this.muted)return;
      const t=this.ctx.currentTime, splash=Math.min(.26,.028+(e.speed??0)*.0024);
      this._noise(t,.27,splash,'bandpass',e.kind==='water-enter'?1250:1750,this.master);
      if(e.kind==='water-enter')this._noise(t+.035,.56,splash*.76,'lowpass',340,this.master);
    });
    bus.on('material:break',({kind,point})=>{
      const d=Math.hypot(point[0]-game.fs.x,point[1]-game.fs.y,point[2]-game.fs.z);
      if(kind==='blast'){this.boom(d,.64);return;}
      if(!this.ctx||this.failed||this.muted||d>90)return;
      const t=this.ctx.currentTime,a=1/(1+d*.055);
      this._noise(t,kind==='brush'?.29:.19,a*(kind==='brush'?.085:.19),'bandpass',kind==='wood'?710:kind==='metal'?2250:1700,this.master);
      if(kind==='wood')this._noise(t+.07,.24,a*.09,'lowpass',430,this.master);
    });
    bus.on('vehicle:contact',({speed})=>{
      if(!this.ctx||this.failed||this.muted||speed<1)return;
      const t=this.ctx.currentTime,a=Math.min(.28,.035+speed*.011);
      this._noise(t,.17,a,'bandpass',800+speed*52,this.master);
      if(speed>6)this._noise(t+.025,.26,a*.6,'lowpass',410,this.master);
    });
    bus.on('power:throw', () => this.boom(30, 0.18));
    bus.on('incident:start', () => this.siren());
    bus.on('incident:end', ({ incident }) => this.chime(incident.status === 'success'));
  }
  get muted() { return !!this.g.state.flags.mute; }
  setMuted(m) { this.g.state.flags.mute = !!m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.vol, this.ctx.currentTime, 0.05); if (this.userEl) this.userEl.muted = !!m; }
  setVolume(v) { this.vol = Math.max(0, Math.min(1, v)); if (this.master && !this.muted) this.master.gain.setTargetAtTime(this.vol, this.ctx.currentTime, 0.05); }

  /** Call from a user gesture (key press or click). */
  unlock() {
    if (this.ctx || this.failed) { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) { this.failed = true; return; }
      const ctx = this.ctx = new C(); this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : this.vol; this.master.connect(ctx.destination);
      const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      const loop = (type, freq, q = 0.7) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const gn = ctx.createGain(); gn.gain.value = 0; s.connect(f); f.connect(gn); gn.connect(this.master); s.start(); return { f, gn }; };
      this.wind = loop('lowpass', 300); this.beamN = loop('highpass', 2500); this.iceN = loop('bandpass', 4200, 2); this.rainN = loop('highpass', 1500); this.waterN=loop('lowpass',340);
      const hum = ctx.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 52; const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 160; this.humG = ctx.createGain(); this.humG.gain.value = 0; hum.connect(hf); hf.connect(this.humG); this.humG.connect(this.master); hum.start(); this.hum = hum;
      // One engine voice for the driven vehicle plus bounded road/skid beds. No
      // per-NPC audio nodes; this remains cheap on phones and works offline.
      this.carRoad=loop('bandpass',680,.55);this.carSkid=loop('bandpass',2150,1.6);
      const eg=this.engineG=ctx.createGain();eg.gain.value=0;
      const ef=this.engineFilter=ctx.createBiquadFilter();ef.type='lowpass';ef.frequency.value=380;ef.Q.value=.65;
      this.engineOsc=ctx.createOscillator();this.engineOsc.type='sawtooth';this.engineOsc.frequency.value=42;
      this.engineSub=ctx.createOscillator();this.engineSub.type='triangle';this.engineSub.frequency.value=21;
      const subGain=ctx.createGain();subGain.gain.value=.45;
      this.engineOsc.connect(ef);this.engineSub.connect(subGain);subGain.connect(ef);ef.connect(eg);eg.connect(this.master);
      this.engineOsc.start();this.engineSub.start();
      this.radio = ctx.createGain(); this.radio.gain.value = 0.55; this.radio.connect(this.master);
      this._applyStation();
    } catch (e) { this.failed = true; this.ctx = null; }
  }

  update(dt) {
    const c = this.ctx; if (!c || this.failed) return; const g = this.g, t = c.currentTime, fs = g.fs, sp = Math.hypot(fs.vx || 0, fs.vy || 0, fs.vz || 0), k = 0.08;
    const wet=g.underwater?.transition.blend??0, air=(fs.mode === 'fly' ? 1 : 0.25)*(1-.95*wet);
    this.waterN.gn.gain.setTargetAtTime(wet*(.10+Math.min(.17,sp*.005)),t,.10);
    this.waterN.f.frequency.setTargetAtTime(180+Math.min(610,sp*18),t,.14);
    this.wind.gn.gain.setTargetAtTime(Math.min(0.5, sp / 900) * air, t, k); this.wind.f.frequency.setTargetAtTime(200 + Math.min(2600, sp * 3), t, k);
    this.humG.gain.setTargetAtTime((fs.mode === 'fly' ? 0.03 + Math.min(0.06, sp / 6000) : 0)*(1-.74*wet), t, k); this.hum.frequency.setTargetAtTime(48 + Math.min(70, sp / 25), t, k);
    this.beamN.gn.gain.setTargetAtTime(g.powers.heat.on ? 0.1 : 0, t, 0.03); this.iceN.gn.gain.setTargetAtTime(g.powers.freeze.on ? 0.13 : 0, t, 0.03);
    const v=g.driving?.veh;
    if(this.engineG){
      const speed=Math.abs(v?.v??0),load=v?Math.min(1,Math.max(0,v.engineLoad??.2)):0,heavy=(v?.spec?.mass??0)>5000;
      const shifts=heavy?[0,4,8,13,19,26]:[0,7,14,24,36,49];
      let gear=0;while(gear<shifts.length-1&&speed>=shifts[gear+1])gear++;
      const lo=shifts[gear],hi=shifts[gear+1]??(lo+15),rpmFrac=Math.max(0,Math.min(1,(speed-lo)/(hi-lo)));
      const hz=(heavy?24:37)+(heavy?40:95)*rpmFrac+load*(heavy?8:20);
      this.engineOsc.frequency.setTargetAtTime(hz,t,.10);this.engineSub.frequency.setTargetAtTime(hz*.5,t,.10);
      this.engineFilter.frequency.setTargetAtTime(145+hz*3+load*170,t,.13);
      this.engineG.gain.setTargetAtTime(v?(.045+load*.055)*(1-.8*wet):0,t,.15);
      this.carRoad.gn.gain.setTargetAtTime(v?Math.min(.10,speed*.0024):0,t,.15);
      this.carRoad.f.frequency.setTargetAtTime(280+Math.min(1400,speed*29),t,.12);
      this.carSkid.gn.gain.setTargetAtTime(v?Math.min(.17,(v.skid??0)*.16):0,t,.08);
    }
    this.rainN.gn.gain.setTargetAtTime(g.weather.wet * 0.05*(1-.93*wet) * Math.max(0, Math.min(1, 1 - (fs.y - 1200) / 1500)), t, 0.4);
    for (const _ of g.weather.fired) this.boom(900 + Math.random() * 1500, 1.1);
    if (this.station >= 1 && this.station <= 3) this._sequence();
    this._hear(dt);
  }

  /**
   * Super-hearing: each emergency is heard from its real direction (panned by its bearing from where the camera looks,
   * muffled when behind), louder as you close in. Cries for help, fire crackle, sirens; trapped people's heartbeats up close.
   */
  _hear(dt) {
    const c = this.ctx, g = this.g, on = !!g.powers.hearing, t = c.currentTime;
    this.radio.gain.setTargetAtTime(on ? 0.12 : 0.55, t, 0.3); // the world gets quiet so you can listen
    if (!on) return;
    this._hearT = (this._hearT || 0) - dt; if (this._hearT > 0) return; this._hearT = 0.35;
    const cam = g.camera, fwd = cam.getWorldDirection(this._v || (this._v = cam.position.clone())), fs = g.fs;
    const yaw = Math.atan2(fwd.x, -fwd.z);
    const list = [];
    for (const i of g.director.active()) {
      const site = g.director.rt.get(i.id)?.site; if (!site || i.status !== 'open') continue;
      const dx = site.x - fs.x, dz = site.z - fs.z, d = Math.hypot(dx, dz, (site.y ?? 0) - fs.y);
      if (d > 40000) continue;
      const rel = Math.atan2(dx, -dz) - yaw, pan = Math.sin(rel), behind = Math.cos(rel) < 0;
      list.push({ i, d, pan, behind, gain: Math.min(0.5, 0.5 / (1 + d / 600)) });
    }
    list.sort((a, b) => a.d - b.d);
    for (const h of list.slice(0, 3)) {
      if (Math.random() > 0.55) continue; // not every beat: voices come and go
      const out = this._hearBus(h.pan, h.behind);
      const at = t + 0.02 + Math.random() * 0.2, gain = h.gain * (h.behind ? 0.6 : 1);
      if (h.i.civilians - h.i.saved - h.i.lost > 0) this._cry(at, gain, out);
      if (h.i.type === 'fire' || h.i.type === 'crash') this._noise(at, 0.25, gain * 0.5, 'highpass', 2500, out);
      if (h.i.type === 'crash' || h.i.type === 'armored' || h.i.type === 'hostage') this._wail(at, gain * 0.5, out);
      if (h.i.type === 'flood' || h.i.type === 'storm') this._noise(at, 0.8, gain * 0.6, 'bandpass', 700, out);
      if (h.i.type === 'snatch' || h.i.type === 'mugging' || h.i.type === 'falling' || h.i.type === 'brawl') this._noise(at, 0.3, gain * 0.35, 'bandpass', 1400, out);
      if (h.i.type === 'joyride' || h.i.type === 'carjack') this._noise(at, 0.5, gain * 0.4, 'highpass', 3200, out);
      if (h.i.type.startsWith('v_')) this._tone(110 + Math.random() * 40, at, 0.6, 'square', gain * 0.35, out, 900);
      if (h.i.type === 'villain') this._tone(70 + Math.random() * 20, at, 0.4, 'sawtooth', gain * 0.4, out, 400);
      if (h.d < 250) this._heartbeat(at, Math.min(0.35, 0.35 * (1 - h.d / 250)), out, 1.1 + (1 - h.i.hazard / 100) * 0.2);
    }
  }
  _hearBus(pan, behind) {
    const c = this.ctx, p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = behind ? 1400 : 9000; // behind you sounds duller
    f.connect(p); p.connect(this.master); setTimeout(() => { try { f.disconnect(); p.disconnect(); } catch { /* already gone */ } }, 4000);
    return f;
  }
  /** A voice calling out: a sawtooth with two vowel formants, pitch rising like "help!" */
  _cry(t, gain, dest) {
    const c = this.ctx, f0 = Math.random() < 0.5 ? 190 + Math.random() * 40 : 280 + Math.random() * 60, dur = 0.42 + Math.random() * 0.2;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.35, t + dur * 0.4); o.frequency.linearRampToValueAtTime(f0 * 1.1, t + dur);
    const mix = c.createGain(); mix.gain.value = 1;
    for (const [fr, q, a] of [[700, 6, 1], [1150, 8, 0.6], [2600, 10, 0.25]]) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.setValueAtTime(fr, t); b.frequency.linearRampToValueAtTime(fr * 0.75, t + dur); b.Q.value = q; const ga = c.createGain(); ga.gain.value = a; o.connect(b); b.connect(ga); ga.connect(mix); }
    this._env(mix, t, 0.04, Math.max(0.0002, gain), dur).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  _wail(t, gain, dest) {
    const c = this.ctx, o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(650, t); o.frequency.linearRampToValueAtTime(1000, t + 0.5); o.frequency.linearRampToValueAtTime(650, t + 1);
    this._env(o, t, 0.1, Math.max(0.0002, gain), 1.05).connect(dest); o.start(t); o.stop(t + 1.1);
  }
  _heartbeat(t, gain, dest, rate = 1.2) {
    for (const [dt2, a] of [[0, 1], [0.18 / rate, 0.7]]) { const c = this.ctx, o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(58, t + dt2); o.frequency.exponentialRampToValueAtTime(38, t + dt2 + 0.12); this._env(o, t + dt2, 0.008, Math.max(0.0002, gain * a), 0.16).connect(dest); o.start(t + dt2); o.stop(t + dt2 + 0.2); }
  }

  _env(node, t, a, peak, dur) { const gn = this.ctx.createGain(); gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(peak, t + a); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur); node.connect(gn); return gn; }
  _tone(freq, t, dur, type, peak, dest, lp = 0, a = 0.01) {
    const c = this.ctx, o = c.createOscillator(); o.type = type; o.frequency.value = freq; let n = o;
    if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); n = f; }
    this._env(n, t, a, peak, dur).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  _noise(t, dur, peak, type, freq, dest) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; s.connect(f);
    this._env(f, t, 0.004, peak, dur).connect(dest || this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  boom(dist, size = 1) {
    if (!this.ctx || this.failed || !(dist >= 0)) return; const t = this.ctx.currentTime + Math.min(2.5, dist / 700), a = size / (1 + dist / 180); if (a < 0.01) return;
    this._noise(t, 1.4 + size, Math.min(0.8, a), 'lowpass', 260 + 400 * size, this.master);
    const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.9); this._env(o, t, 0.01, Math.min(0.9, a), 1.2).connect(this.master); o.start(t); o.stop(t + 1.3);
  }
  /** Each hero's powers sound like that hero (synthesised, no recordings). */
  sfx(name) {
    if (!this.ctx || this.failed) return; const t = this.ctx.currentTime, M = this.master, now = performance.now();
    if (this._sfxT?.[name] && now - this._sfxT[name] < 70) return; (this._sfxT ||= {})[name] = now; // rapid fire stays a crackle, not a roar
    const sweep = (f0, f1, dur, type, peak, lp) => { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); let n = o; if (lp) { const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); n = f; } this._env(n, t, 0.005, peak, dur).connect(M); o.start(t); o.stop(t + dur + 0.05); };
    switch (name) {
      case 'punch': this._noise(t, 0.05, 0.25, 'highpass', 2500, M); sweep(900, 120, 0.06, 'square', 0.06, 3000); break; // a crack of lightning
      case 'whirl': this._noise(t, 0.35, 0.12, 'bandpass', 700, M); break;
      case 'splash': this._noise(t, 0.5, 0.22, 'lowpass', 1600, M); this._noise(t + 0.05, 0.3, 0.1, 'highpass', 3000, M); break;
      case 'wave': this._noise(t, 1.4, 0.3, 'lowpass', 500, M); sweep(120, 50, 1.2, 'sine', 0.2); break;
      case 'web': sweep(2400, 600, 0.09, 'sawtooth', 0.05, 5000); this._noise(t, 0.06, 0.1, 'highpass', 4000, M); break; // thwip
      case 'smash': this.boom(5, 0.6); sweep(70, 30, 0.5, 'sine', 0.5); break;
      case 'clap': this._noise(t, 0.12, 0.6, 'highpass', 900, M); this.boom(10, 1.2); break;
      case 'cast': [0, 4, 7, 12].forEach((s, i) => this._tone(523 * 2 ** (s / 12), t + i * 0.03, 0.35, 'sine', 0.04, M)); break; // a bright chord
      case 'ward': [0, 7, 12, 19].forEach((s, i) => this._tone(262 * 2 ** (s / 12), t + i * 0.08, 1.4, 'triangle', 0.05, M, 2000, 0.2)); break;
      case 'blink': sweep(1800, 90, 0.18, 'sine', 0.18); this._noise(t, 0.12, 0.15, 'lowpass', 900, M); break; // the pop of displaced air
      case 'push': sweep(160, 60, 0.4, 'sine', 0.35); this._noise(t, 0.3, 0.1, 'lowpass', 400, M); break;
      case 'hold': this._tone(55, t, 0.25, 'sine', 0.08, M); this._tone(82.5, t, 0.25, 'sine', 0.05, M); break;
      case 'fireball': this._noise(t, 0.45, 0.25, 'lowpass', 1200, M); sweep(300, 90, 0.4, 'sawtooth', 0.04, 900); break;
      case 'absorb': this._noise(t, 0.3, 0.12, 'bandpass', 500, M); break;
      case 'pulse': sweep(1400, 400, 0.08, 'square', 0.05, 4000); break; // a palm cannon's snap
      case 'missile': this._noise(t, 0.6, 0.18, 'bandpass', 1800, M); sweep(400, 1200, 0.5, 'sawtooth', 0.03, 3000); break;
      case 'grav': sweep(90, 30, 0.9, 'sine', 0.4); this._tone(45, t, 0.9, 'triangle', 0.1, M); break; // a deep falling hum
      case 'ice': this._noise(t, 0.15, 0.12, 'highpass', 5000, M); [0, 5, 9].forEach((s, i) => this._tone(1568 * 2 ** (s / 12), t + i * 0.02, 0.2, 'sine', 0.025, M)); break; // tinkle and crack
      case 'frost': this._noise(t, 0.7, 0.2, 'highpass', 2500, M); break;
      case 'zap': this._noise(t, 0.25, 0.35, 'highpass', 1800, M); sweep(3000, 200, 0.15, 'sawtooth', 0.08, 6000); this.boom(15, 0.4); break; // crack of lightning
      case 'emp': sweep(60, 2000, 0.3, 'square', 0.06, 3000); this._noise(t, 0.5, 0.15, 'bandpass', 900, M); break;
      case 'heat': this._noise(t, 0.08, 0.04, 'bandpass', 3500, M); break;
    }
  }
  siren() { if (!this.ctx) return; const t = this.ctx.currentTime; for (let i = 0; i < 4; i++) this._tone(i % 2 ? 660 : 880, t + i * 0.22, 0.2, 'square', 0.05, this.master, 2400); }
  chime(ok) { if (!this.ctx) return; const t = this.ctx.currentTime, n = ok ? [72, 76, 79, 84] : [67, 63, 60, 55]; n.forEach((m, i) => this._tone(midi(m), t + i * 0.13, 0.5, 'triangle', 0.09, this.master)); }

  cycle() { this.setStation((this.station + 1) % (this.userUrl || this.playlist?.length ? 5 : 4)); }
  setStation(n) {
    this.station = Math.max(0, Math.min(4, n | 0)); if (this.station === 4 && !this.userUrl) { if (this.playlist?.length && this.ctx) { this._playTrack(this.track || 0); return; } this.station = 0; } // a saved catalog starts on first use
    this.g.state.flags.radio = this.station; this.stationName = STATIONS[this.station]; this.stationShown = 3.5; this._applyStation();
  }
  _applyStation() {
    if (!this.ctx) return;
    if (this.userEl) { if (this.station === 4) this.userEl.play().catch(() => {}); else this.userEl.pause(); }
    this.nextT = this.ctx.currentTime + 0.1; this.step = 0;
  }
  /** Let the player play their own track (a File from an <input type=file>). It stays on this device and is not saved. */
  /**
   * Your catalog: load many tracks at once. They are kept in this browser (IndexedDB) so the station is there next time,
   * play in order on station 5, and move to the next track when one ends. Nothing is uploaded anywhere.
   */
  async loadCatalog(files, keep = true) {
    const list = [...files].filter((f) => /^audio\//.test(f.type) || /\.(mp3|m4a|aac|ogg|oga|wav|flac|opus)$/i.test(f.name));
    if (!list.length) return 0;
    this.playlist = list.map((f) => ({ name: f.name.replace(/\.[^.]+$/, ''), blob: f })); this.track = 0;
    if (keep) try { await catalogPut(this.playlist); } catch { /* private mode or full: plays this visit only */ }
    this._playTrack(0); return list.length;
  }
  /** Bring back a saved catalog (called once at startup). */
  async restoreCatalog() { try { const pl = await catalogGet(); if (pl?.length) { this.playlist = pl; this.track = 0; return pl.length; } } catch { /* none */ } return 0; }
  async clearCatalog() { this.playlist = null; try { await catalogPut([]); } catch { /* ignore */ } if (this.station === 4) this.setStation(0); this.userUrl = null; }
  nextTrack(d = 1) { if (this.playlist?.length) this._playTrack((this.track + d + this.playlist.length) % this.playlist.length); }
  get trackName() { return this.playlist?.[this.track]?.name || ''; }
  _playTrack(k) {
    if (!this.playlist?.length) return; this.track = k;
    if (!this.ctx) this.unlock(); if (!this.ctx) return;
    if (this.userUrl) URL.revokeObjectURL(this.userUrl);
    this.userUrl = URL.createObjectURL(this.playlist[k].blob);
    if (!this.userEl) { this.userEl = new Audio(); const src = this.ctx.createMediaElementSource(this.userEl); src.connect(this.radio); }
    this.userEl.loop = this.playlist.length === 1; this.userEl.onended = () => this.nextTrack(1);
    this.userEl.src = this.userUrl; this.userEl.muted = this.muted; this.stationName = this.playlist[k].name; this.setStation(4);
  }
  loadUserFile(file) {
    if (!file || !this.ctx) { this.unlock(); if (!this.ctx) return false; }
    if (this.userUrl) URL.revokeObjectURL(this.userUrl);
    this.userUrl = URL.createObjectURL(file);
    if (!this.userEl) { this.userEl = new Audio(); this.userEl.loop = true; const src = this.ctx.createMediaElementSource(this.userEl); src.connect(this.radio); }
    this.userEl.src = this.userUrl; this.userEl.muted = this.muted; this.setStation(4); return true;
  }

  _sequence() { // lookahead scheduler: schedules notes ~0.3 s ahead of the audio clock
    const c = this.ctx; if (this.nextT < c.currentTime - 0.5) this.nextT = c.currentTime + 0.05;
    while (this.nextT < c.currentTime + 0.3) { this._step(this.station, this.step++, this.nextT); this.nextT += this._dur(this.station); }
  }
  _dur(st) { return st === 1 ? 60 / 76 / 2 : st === 2 ? 60 / 108 / 4 : 2; }
  _step(st, i, t) {
    const R = this.radio;
    if (st === 1) { // lo-fi: slow jazzy chords, soft kick and hats
      const chords = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]], bar = Math.floor(i / 8) % 4, s = i % 8, ch = chords[bar];
      if (s === 0) ch.forEach((n) => this._tone(midi(n), t, 2.4, 'triangle', 0.07, R, 1300, 0.03));
      if (s === 0 || s === 5) this._tone(midi(ch[0] - 24), t, 0.7, 'sine', 0.18, R);
      if (s === 0 || s === 4) { const o = this.ctx.createOscillator(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.15); this._env(o, t, 0.005, 0.3, 0.2).connect(R); o.start(t); o.stop(t + 0.25); }
      if (s % 2 === 1) this._noise(t, 0.05, 0.05, 'highpass', 7000, R);
    } else if (st === 2) { // synthwave: pulsing bass and a 16th-note arpeggio
      const roots = [57, 53, 48, 55], bar = Math.floor(i / 16) % 4, s = i % 16, r = roots[bar], third = bar === 0 ? 3 : 4; // A minor, then F, C, G major
      this._tone(midi(r - 12), t, 0.2, 'sawtooth', 0.12, R, 700);
      this._tone(midi(r + 12 + [0, third, 7, 12, 7, third, 7, 12][s % 8]), t, 0.18, 'sawtooth', 0.045, R, 2200);
      if (s % 4 === 0) { const o = this.ctx.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12); this._env(o, t, 0.004, 0.35, 0.18).connect(R); o.start(t); o.stop(t + 0.22); }
      if (s === 4 || s === 12) this._noise(t, 0.16, 0.14, 'bandpass', 1800, R);
    } else { // ambient: slow pads and the odd bell
      const roots = [45, 41, 48, 43], r = roots[i % 4];
      [0, 7, 12, 16].forEach((n, k) => this._tone(midi(r + n) * (1 + k * 0.0015), t, 4.2, 'sine', 0.05, R, 900, 1.2));
      if (Math.random() < 0.5) this._tone(midi(r + 31 + Math.floor(Math.random() * 3) * 2), t + 0.8, 2, 'sine', 0.05, R);
    }
  }
}

// ---- catalog storage: one IndexedDB record holding the playlist (names and audio blobs) ----
function catalogDb() { return new Promise((res, rej) => { const r = indexedDB.open('meridian-music', 1); r.onupgradeneeded = () => r.result.createObjectStore('catalog'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function catalogPut(list) { const db = await catalogDb(); await new Promise((res, rej) => { const t = db.transaction('catalog', 'readwrite'); t.objectStore('catalog').put(list.map(({ name, blob }) => ({ name, blob })), 'tracks'); t.oncomplete = res; t.onerror = () => rej(t.error); }); db.close(); }
async function catalogGet() { const db = await catalogDb(); const v = await new Promise((res, rej) => { const t = db.transaction('catalog'), q = t.objectStore('catalog').get('tracks'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); db.close(); return v; }
