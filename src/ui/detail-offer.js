// Desktops start in Performance mode. When one clearly has power to spare, the game offers the full picture once; it never switches by itself.
import { PC_FAST, RECOVERY_LIGHT, setPcDetail } from '../core/device.js';
/** True once frames have stayed quick, at full sharpness, for `need` ms of play. A slow frame costs ten times what it took, so a stutter or two does not matter but a struggle does. */
export class Headroom {
  constructor(need = 60000, limit = 18.5) { this.need = need; this.limit = limit; this.good = 0; this.done = false; }
  frame(ms, sharp) { if (this.done || !(ms > 0) || ms > 1000) return false; this.good = sharp && ms <= this.limit ? this.good + ms : Math.max(0, this.good - ms * 10); if (this.good < this.need) return false; this.done = true; return true; }
}
const KEY = 'meridian.detailOffer', asked = () => { try { return localStorage.getItem(KEY); } catch { return 'no'; } };
export class DetailOffer {
  constructor(game) { this.g = game; this.on = PC_FAST && !RECOVERY_LIGHT && !asked() && !(typeof navigator !== 'undefined' && navigator.webdriver); this.room = new Headroom(); }
  frame(ms) { const g = this.g; if (!this.on || g.paused || g.creator?.open || g.ui?.open) return; if (this.room.frame(ms, (g.governor?.step ?? 0) === 0 && !g.stability?.tier)) { this.on = false; this.show(); } }
  show() {
    if (typeof document === 'undefined') return; const c = document.createElement('div'); c.id = 'detail-offer'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-label', 'Full detail');
    c.style.cssText = 'position:fixed;right:18px;top:120px;z-index:60;width:min(300px,80vw);padding:14px 16px;border-radius:12px;background:rgba(10,16,28,.92);color:#eef4ff;font:14px/1.45 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.4)';
    const t = document.createElement('div'); t.textContent = 'Your computer has power to spare. Full detail adds reflections, sunbeams, soft shadows and a longer view. The game reloads where you are, and you can switch back in Options.'; const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:8px;margin-top:10px';
    const b = (s, f, main) => { const e = document.createElement('button'); e.textContent = s; e.style.cssText = `flex:1;padding:8px;border-radius:8px;border:1px solid #5b7bb0;cursor:pointer;color:#fff;background:${main ? '#2b62c4' : 'transparent'}`; e.onclick = () => { try { localStorage.setItem(KEY, 'no'); } catch {} c.remove(); f(); }; r.append(e); };
    b('Not now', () => {}); b('Turn it on', () => this.accept(), true); c.append(t, r); document.body.append(c); if (document.pointerLockElement) this.g.ui?.toast('Press Esc to use the mouse on the Full detail offer', 6);
  }
  accept() { const g = this.g; if (!setPcDetail(false)) return g.ui?.toast('Could not save the setting', 4); g.state.flags.quality = Math.max(1, g.state.flags.quality ?? 1); g.save(); const u = new URL(location.href); u.searchParams.delete('perf'); location.replace(u.href); }
}
