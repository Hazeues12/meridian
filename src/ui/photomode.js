// Photo mode (P): the world freezes, the HUD hides, and a free camera lets you frame a shot anywhere.
// Arrows/WASD move, mouse or right stick looks, Space/C up and down, Shift faster. Time of day and field of view sliders;
// "Save picture" downloads a PNG. P or Esc goes back to the game exactly as you left it.
import { LOOKS, easeGrade } from '../world/film.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let _dl; // the Claude app's file saving, when the game runs inside it (null elsewhere: a plain download is used)
const savePlace = () => (_dl ??= (async () => { try { return (await window.claude?.use?.('downloads')) || null; } catch { return null; } })());

export class PhotoMode {
  constructor(game) {
    this.g = game; this.active = false;
    const d = this.panel = document.createElement('div'); d.dataset.ui = '1';
    d.style.cssText = 'position:fixed;right:14px;bottom:14px;z-index:30;display:none;background:rgba(12,18,32,.86);color:#e6eefc;border:1px solid #33456b;border-radius:12px;padding:12px 14px;font:13px/1.45 system-ui,sans-serif;width:250px';
    d.innerHTML = '<b>Photo mode</b><div style="opacity:.8;font-size:12px;margin:2px 0 8px">Move: arrows / WASD · Up/down: Space / C · Look: mouse · Faster: Shift</div>'
      + '<label>Time of day <span data-v="hour"></span><input data-k="hour" type="range" min="0" max="23.9" step="0.1" style="width:100%"></label>'
      + '<label>Field of view <span data-v="fov"></span><input data-k="fov" type="range" min="20" max="100" step="1" style="width:100%"></label>'
      + '<label>Lens blur <span data-v="blur"></span><input data-k="blur" type="range" min="0" max="1" step="0.05" value="0" style="width:100%"></label>'
      + `<label>Look <select data-k="look" style="width:100%;margin-top:4px;background:#1f2d4d;color:#e6eefc;border:1px solid #3c5387;border-radius:8px;padding:5px">${Object.entries(LOOKS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>`
      + '<div style="display:flex;gap:8px;margin-top:8px"><button data-a="cine">Film camera (O)</button></div>'
      + '<div style="display:flex;gap:8px;margin-top:8px"><button data-a="save">Save picture</button><button data-a="exit">Back (P)</button></div>';
    for (const b of d.querySelectorAll('button')) b.style.cssText = 'flex:1;background:#1f2d4d;color:#e6eefc;border:1px solid #3c5387;border-radius:8px;padding:6px;cursor:pointer';
    document.body.append(d);
    this.inputs = Object.fromEntries([...d.querySelectorAll('input')].map((i) => [i.dataset.k, i]));
    this.inputs.hour.oninput = () => { this.g.clock.setLocalHour(+this.inputs.hour.value); this._labels(); };
    this.inputs.fov.oninput = () => { this.fov = +this.inputs.fov.value; this._labels(); };
    this.blur = 0; this.inputs.blur.oninput = () => { this.blur = +this.inputs.blur.value; this._labels(); }; this.sel = d.querySelector('select'); this.sel.onchange = () => { this.g.gfx.look = this.g.state.flags.look = this.sel.value; }; d.querySelector('[data-a=cine]').onclick = () => { this.toggle(false); this.g.cine?.toggle(true); };
    d.querySelector('[data-a=save]').onclick = () => this.save();
    d.querySelector('[data-a=exit]').onclick = () => this.toggle(false);
  }
  _labels() { const h = +this.inputs.hour.value; this.panel.querySelector('[data-v=hour]').textContent = `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`; this.panel.querySelector('[data-v=fov]').textContent = `${this.fov}°`; this.panel.querySelector('[data-v=blur]').textContent = this.g.gfx.level ? `${Math.round(this.blur * 100)}%` : 'needs Medium or High'; }
  toggle(on = !this.active) {
    const g = this.g; if (on === this.active) return;
    this.active = on; this.panel.style.display = on ? 'block' : 'none';
    if (on) {
      if (g.cine?.active) g.cine.toggle(false); this.sel.value = g.gfx.look ?? 'natural';
      const c = g.camera; this.saved = { t: g.clock.t, fov: c.fov, hud: g.ui?.hudOn !== false };
      this.pos = c.position.clone(); const dir = c.getWorldDirection(c.position.clone().set(0, 0, 0));
      this.yaw = Math.atan2(dir.x, -dir.z); this.pitch = Math.asin(clamp(dir.y, -1, 1)); this.fov = Math.round(c.fov);
      this.inputs.hour.value = g.clock.hour.toFixed(1); this.inputs.fov.value = this.fov; this._labels();
      g.ui?.setHud(false); g.ui?.toast('Photo mode. P to return.', 2);
    } else {
      g.gfx.dof = null; g.clock.t = this.saved.t; g.camera.fov = this.saved.fov; g.camera.updateProjectionMatrix(); if (this.saved.hud) g.ui?.setHud(true);
    }
  }
  step(dt, inp) {
    const g = this.g;
    if (inp.photo || inp.menu) { this.toggle(false); return; }
    this.yaw += (inp.lookX || 0) * 0.0025; this.pitch = clamp(this.pitch - (inp.lookY || 0) * 0.0025, -1.5, 1.5);
    this.yaw -= (inp.turn || 0) * dt * 1.5;
    const sp = (inp.boost ? 160 : 20) * dt, f = [Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)], r = [Math.cos(this.yaw), 0, Math.sin(this.yaw)];
    const th = inp.throttle || 0, st = inp.strafe || 0, li = inp.lift || 0;
    this.pos.x += (f[0] * th + r[0] * st) * sp; this.pos.y += (f[1] * th + li) * sp; this.pos.z += (f[2] * th + r[2] * st) * sp;
    this.pos.y = Math.max(this.pos.y, g.env.groundAt(this.pos.x, this.pos.z) + 0.5);
    const c = g.camera; c.position.copy(this.pos); c.lookAt(this.pos.x + f[0], this.pos.y + f[1], this.pos.z + f[2]);
    if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); }
    if (this.blur > 0) { const F = g.fs, d = Math.hypot(F.x - this.pos.x, F.y - this.pos.y, F.z - this.pos.z), front = (F.x - this.pos.x) * f[0] + (F.y - this.pos.y) * f[1] + (F.z - this.pos.z) * f[2] > d * 0.6; g.gfx.dof = { at: front ? d : 12, open: 0.4 + this.blur, max: 0.006 + 0.026 * this.blur }; } else g.gfx.dof = null; easeGrade(dt, { elev: g.sky.sunDir.y, wet: g.gfx.rain, grey: g.gfx.grey, look: g.gfx.look });
    const h = g.state.hero; g.sky.update(c.position, g.clock.hour, g.clock.sunElevation(h.lat), h.lat, h.alt);
    if (!g.skipRender) g.gfx.render(g.sky.uniforms.uNight.value);
  }
  save() {
    const g = this.g; g.gfx.render(g.sky.uniforms.uNight.value); // draw and read back in the same task, so the picture is there
    const name = `meridian-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
    g.renderer.domElement.toBlob(async (b) => {
      if (!b) { g.ui?.toast('Could not save the picture in this browser.', 3); return; }
      const dl = await savePlace(); // inside the Claude app, saving goes through the app (it asks you first)
      if (dl) { try { await dl.save({ filename: name, data: b }); g.ui?.toast('Picture saved', 2); } catch (e) { if (e?.code === 'declined') return; if (e?.code === 'host_unavailable') g.ui?.toast('This app cannot save files: open the game in a browser to save pictures.', 4); else g.ui?.toast('Could not save the picture here.', 3); } return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); g.ui?.toast('Picture saved to your downloads', 2.5);
    }, 'image/png');
  }
}
