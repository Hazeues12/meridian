// Desktops start in Performance mode. When one clearly has power to spare, the game offers the full picture once; it never switches by itself.
import { PC_FAST, RECOVERY_LIGHT, setPcDetail } from '../core/device.js';
/** True once frames have stayed quick, at full sharpness, for `need` ms of play. A slow frame costs ten times what it took, so a stutter or two does not matter but a struggle does. */
export class Headroom {
  constructor(need = 60000, limit = 18.5) { this.need = need; this.limit = limit; this.good = 0; this.done = false; }
  frame(ms, sharp) { if (this.done || !(ms > 0) || ms > 1000) return false; this.good = sharp && ms <= this.limit ? this.good + ms : Math.max(0, this.good - ms * 10); if (this.good < this.need) return false; this.done = true; return true; }
}
const KEY = 'meridian.detailOffer', asked = () => { try { return localStorage.getItem(KEY); } catch { return 'no'; } };
/** A browser drawing without the graphics chip is the commonest reason a strong computer crawls. Say so at once, in words that fix it. */
export function softwareCard(g) {
  if (typeof document === 'undefined' || typeof navigator !== 'undefined' && navigator.webdriver) return false; let s = false; try { s = !!g.performanceStatus?.().softwareRenderer; } catch { /* the browser hides it */ } if (!s) return false;
  const c = document.createElement('div'); c.id = 'software-card'; c.setAttribute('role', 'alert'); c.style.cssText = 'position:fixed;left:50%;top:90px;transform:translateX(-50%);z-index:70;width:min(420px,88vw);padding:16px 18px;border-radius:12px;background:#3a1717;color:#fff;font:15px/1.5 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.5)';
  c.append('Your browser is not using your graphics chip, so the game will be very slow. In Chrome or Edge open Settings, System, turn on "Use graphics acceleration when available", then restart the browser.'); const b = document.createElement('button'); b.textContent = 'OK'; b.style.cssText = 'display:block;margin-top:10px;padding:8px 18px;border-radius:8px;border:1px solid #fff8;background:transparent;color:#fff;cursor:pointer'; b.onclick = () => c.remove(); c.append(b); document.body.append(c); return true;
}
export class DetailOffer {
  constructor(game) { this.g = game; this.on = PC_FAST && !RECOVERY_LIGHT && !asked() && !(typeof navigator !== 'undefined' && navigator.webdriver); this.room = new Headroom(); }
  frame(ms) { const g = this.g; if (!this.told && (this.age = (this.age ?? 0) + ms) > 4000) { this.told = true; if (softwareCard(g)) this.on = false; } if (!this.on || g.paused || g.creator?.open || g.ui?.open) return; if (this.room.frame(ms, (g.governor?.step ?? 0) === 0 && !g.stability?.tier)) { this.on = false; this.show(); } }
  show() {
    if (typeof document === 'undefined') return; const c = document.createElement('div'); c.id = 'detail-offer'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-label', 'Full detail');
    c.style.cssText = 'position:fixed;right:18px;top:120px;z-index:60;width:min(300px,80vw);padding:14px 16px;border-radius:12px;background:rgba(10,16,28,.92);color:#eef4ff;font:14px/1.45 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.4)';
    const t = document.createElement('div'); t.textContent = 'Your computer has power to spare. Full detail adds reflections, sunbeams, soft shadows and a longer view. The game reloads where you are, and you can switch back in Options.'; const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:8px;margin-top:10px';
    const b = (s, f, main) => { const e = document.createElement('button'); e.textContent = s; e.style.cssText = `flex:1;padding:8px;border-radius:8px;border:1px solid #5b7bb0;cursor:pointer;color:#fff;background:${main ? '#2b62c4' : 'transparent'}`; e.onclick = () => { try { localStorage.setItem(KEY, 'no'); } catch {} c.remove(); f(); }; r.append(e); };
    b('Not now', () => {}); b('Turn it on', () => this.accept(), true); c.append(t, r); document.body.append(c); if (document.pointerLockElement) this.g.ui?.toast('Press Esc to use the mouse on the Full detail offer', 6);
  }
  accept() { const g = this.g; if (!setPcDetail(false)) return g.ui?.toast('Could not save the setting', 4); g.state.flags.quality = Math.max(1, g.state.flags.quality ?? 1); g.save(); const u = new URL(location.href); u.searchParams.delete('perf'); location.replace(u.href); }
}
