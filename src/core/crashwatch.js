// Notices when the game closed without warning (a phone browser killing the tab for memory looks exactly like this),
// keeps a short note of where and what was happening, and turns on lighter mode for the next start.
const KEY = 'meridian.session', LOG = 'meridian.crashes', LIGHT = 'meridian.light';
const get = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch { /* private mode: nothing to keep */ } };
const record = (note) => { const stored=get(LOG), log=Array.isArray(stored)?stored:[];log.push(note);put(LOG,log.slice(-5)); };

/** Reads the last session. Returns the crash note if it ended without closing cleanly, else null. Pure apart from storage. */
export function lastCrash(now = Date.now()) {
  const s = get(KEY); if (!s || s.clean || now - (s.t || 0) > 864e5 || (!s.failure && (s.alive || 0) < 10)) return null; // ignore very short visits
  return s;
}

export class CrashWatch {
  constructor(game) {
    this.g = game; this.t = 0; this.lastWrite=0; this.started = Date.now();
    this.crash = typeof localStorage !== 'undefined' ? lastCrash() : null;
    if (this.crash) { record(this.crash); put(LIGHT, '1'); }
    const clean = () => this._write(!this.failure);
    addEventListener('pagehide', clean); addEventListener('beforeunload', clean);
    document.addEventListener('visibilitychange', () => (document.hidden ? clean() : this._write(false)));
    this._write(false);
  }
  _write(clean) {
    const g = this.g, f = g.fs, ll = f && g.frame?.toLL ? g.frame.toLL(f.x, f.z) : null, m = performance?.memory;
    const note = { t: Date.now(), clean, alive: Math.round((Date.now() - this.started) / 1000), lat: ll?.lat?.toFixed(3), lon: ll?.lon?.toFixed(3), alt: f ? Math.round(f.y) : null, speed: f ? Math.round(Math.hypot(f.vx, f.vy, f.vz)) : null,
      hero: g.state?.character?.archetype, heapMB: m ? Math.round(m.usedJSHeapSize / 1e6) : null, tiles: g.stream?.recs?.size ?? null, failure:this.failure??null, gpuGeometries:g.renderer?.info?.memory?.geometries??null, gpuTextures:g.renderer?.info?.memory?.textures??null, light: !!get(LIGHT), ua: navigator.userAgent.slice(0, 140), w: innerWidth, h: innerHeight, dpr: devicePixelRatio };
    put(KEY,note);return note;
  }
  update() { const now=Date.now();if(now-this.lastWrite>=5000){this.lastWrite=now;this._write(false);} }
  fail(reason){this.failure=reason;put(LIGHT,'1');this._write(false);}
  /** A restored graphics context is not a crashed session. Keep its diagnostic, not a permanent failure marker. */
  recover(reason){
    if(!this.failure||this.failure!==reason)return false;
    record({...this._write(false),recovered:true});
    this.failure=null;this._write(document.hidden);return true;
  }
  /** Shown once, at start, after an unexpected close. */
  notice() {
    const c = this.crash; if (!c) return null;
    return `Meridian closed unexpectedly last time${c.lat ? ` near ${c.lat}, ${c.lon}` : ''}. Lighter mode is now on to use less memory (Menu → Options to change).`;
  }
  static log() { const log = get(LOG); return Array.isArray(log) ? log : []; }
  static setLight(on) { put(LIGHT, on ? '1' : '0'); }
  static light() { return get(LIGHT) === 1; }
}
