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
      this.wind = loop('lowpass', 300); this.beamN = loop('highpass', 2500); this.iceN = loop('bandpass', 4200, 2); this.rainN = loop('highpass', 1500);
      const hum = ctx.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = 52; const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 160; this.humG = ctx.createGain(); this.humG.gain.value = 0; hum.connect(hf); hf.connect(this.humG); this.humG.connect(this.master); hum.start(); this.hum = hum;
      this.radio = ctx.createGain(); this.radio.gain.value = 0.55; this.radio.connect(this.master);
      this._applyStation();
    } catch (e) { this.failed = true; this.ctx = null; }
  }

  update(dt) {
    const c = this.ctx; if (!c || this.failed) return; const g = this.g, t = c.currentTime, fs = g.fs, sp = Math.hypot(fs.vx || 0, fs.vy || 0, fs.vz || 0), k = 0.08;
    const air = fs.mode === 'fly' ? 1 : 0.25;
    this.wind.gn.gain.setTargetAtTime(Math.min(0.5, sp / 900) * air, t, k); this.wind.f.frequency.setTargetAtTime(200 + Math.min(2600, sp * 3), t, k);
    this.humG.gain.setTargetAtTime(fs.mode === 'fly' ? 0.03 + Math.min(0.06, sp / 6000) : 0, t, k); this.hum.frequency.setTargetAtTime(48 + Math.min(70, sp / 25), t, k);
    this.beamN.gn.gain.setTargetAtTime(g.powers.heat.on ? 0.1 : 0, t, 0.03); this.iceN.gn.gain.setTargetAtTime(g.powers.freeze.on ? 0.13 : 0, t, 0.03);
    this.rainN.gn.gain.setTargetAtTime(g.weather.wet * 0.05 * Math.max(0, Math.min(1, 1 - (fs.y - 1200) / 1500)), t, 0.4);
    for (const _ of g.weather.fired) this.boom(900 + Math.random() * 1500, 1.1);
    if (this.station >= 1 && this.station <= 3) this._sequence();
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
  siren() { if (!this.ctx) return; const t = this.ctx.currentTime; for (let i = 0; i < 4; i++) this._tone(i % 2 ? 660 : 880, t + i * 0.22, 0.2, 'square', 0.05, this.master, 2400); }
  chime(ok) { if (!this.ctx) return; const t = this.ctx.currentTime, n = ok ? [72, 76, 79, 84] : [67, 63, 60, 55]; n.forEach((m, i) => this._tone(midi(m), t + i * 0.13, 0.5, 'triangle', 0.09, this.master)); }

  cycle() { this.setStation((this.station + 1) % (this.userUrl ? 5 : 4)); }
  setStation(n) {
    this.station = Math.max(0, Math.min(4, n | 0)); if (this.station === 4 && !this.userUrl) this.station = 0;
    this.g.state.flags.radio = this.station; this.stationName = STATIONS[this.station]; this.stationShown = 3.5; this._applyStation();
  }
  _applyStation() {
    if (!this.ctx) return;
    if (this.userEl) { if (this.station === 4) this.userEl.play().catch(() => {}); else this.userEl.pause(); }
    this.nextT = this.ctx.currentTime + 0.1; this.step = 0;
  }
  /** Let the player play their own track (a File from an <input type=file>). It stays on this device and is not saved. */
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
