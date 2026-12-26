// Other players' heroes in your sky. Off until you switch it on (Menu, Online). Strangers appear with a codename and can only wave; friends share a room code.
// Positions go out five times a second near someone and every two seconds when you are alone, and are smoothed here from a short delay.
import { behind } from '../core/depth.js';
import * as THREE from 'three';
import { disposeMeshRoots } from '../core/dispose-meshes.js';
import { Avatar } from '../hero/avatar.js'; import { ARCHETYPE, ensureCharacter } from '../hero/archetypes.js'; import { Beam } from '../fx/beams.js'; import { TOUCH, LOW_POWER } from '../core/device.js'; import { LOCAL } from '../data/localmap.js'; import { CURV } from '../world/terrain.js';
const local = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).get('world'); // a test server, on this machine only
export const SERVER = local && /^ws:\/\/127\.0\.0\.1:\d+\//.test(local) ? local : 'wss://meridian-world.earland12.workers.dev/play';
export const EMOTES = ['Wave', 'Follow me', 'Need help!', 'Nice save!', 'Race?', 'Thank you', 'Over here', 'Good game'];
const WHY = { today: 'The shared world has used up its free time for today. It opens again at midnight UTC.', full: 'The shared world is full right now. Try again soon.', room: 'That room is full.', off: 'Could not reach the shared world.', timeout: 'The shared world did not answer in time.' }, DELAY = 0.28;
export const JOIN_TIMEOUT_MS = 12000;
const F = { fly: 1, ground: 2, climb: 4, swing: 8, wet: 16, beam: 32, shadow: 64 };
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
/** Where a hero was at time t, from the last few reports: between two of them, or carried on for a moment past the newest. */
export function between(list, t) {
  if (!list.length) return null; let b = list.findIndex((q) => q.t >= t); if (b === 0) return list[0]; if (b < 0) { const l = list.at(-1), k = Math.min(0.5, t - l.t); return { ...l, x: l.x + l.vx * k, y: l.y + l.vy * k, z: l.z + l.vz * k }; }
  const p = list[b - 1], q = list[b], k = (t - p.t) / Math.max(1e-3, q.t - p.t), m = (n) => p[n] + (q[n] - p[n]) * k; if (Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) > 4000) return q; // a jump across the map is a jump
  return { ...q, x: m('x'), y: m('y'), z: m('z'), agl: m('agl'), vx: m('vx'), vy: m('vy'), vz: m('vz'), pitch: m('pitch'), roll: m('roll'), yaw: turn(p.yaw, q.yaw, k) };
}
export class Online {
  constructor(g, { url = SERVER, Socket = globalThis.WebSocket } = {}) {
    this.g = g; this.url = url; this.Socket = Socket; this.state = 'off'; this.people = new Map(); this.near = 0; this.t = 0; this.clock = 0; this.sent = 0; this.tries = 0; this.max = TOUCH || LOW_POWER ? 6 : 14; this.v = new THREE.Vector3();
    g.bus.on('building:collapsed', (e) => { if (this.room && !this.quiet && e.id >= 0 && this.state === 'on') { const q = g.frame.toLL(e.x, e.z); this._send(['k', q.lat, q.lon]); } });
    if (typeof document !== 'undefined') this._dom(); if (g.state.flags.online && !LOCAL && !globalThis.navigator?.webdriver) { this.want = true; this.bootJoin = setTimeout(() => { this.bootJoin = null; if (this.want && g.state.flags.online) this.start(g.state.flags.onlineRoom || ''); }, 6000); }
  }
  _dom() {
    const d = this.el = document.createElement('div'); d.id = 'monline'; d.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:46;overflow:hidden;font:600 13px system-ui,sans-serif;color:#fff;text-shadow:0 0 3px #000,0 1px 4px #000'; document.body.append(d);
    const bar = this.bar = document.createElement('div'); bar.style.cssText = 'position:absolute;left:50%;top:calc(env(safe-area-inset-top) + 58px);transform:translateX(-50%);display:none;gap:6px;flex-wrap:wrap;justify-content:center;max-width:min(520px,74vw);pointer-events:auto'; d.append(bar);
    const btn = (t, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.style.cssText = 'background:#0d1830cc;color:#e6eefc;border:1px solid #4a659c;border-radius:16px;padding:7px 13px;font:600 13px system-ui,sans-serif;cursor:pointer'; b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('click', f); return b; };
    this.hi = btn('Heroes nearby', () => { this.openBar = !this.openBar; this._bar(); }); bar.append(this.hi); this.says = EMOTES.map((t, i) => { const b = btn(t, () => { this.emote(i); this.openBar = false; this._bar(); }); bar.append(b); return b; }); this._bar();
  }
  _bar() { const on = this.state === 'on' && this.people.size && this._close > 0 && !this.g.ui?.open && this.g.ui?.hudOn !== false; this.bar.style.display = on ? 'flex' : 'none'; if (!on) this.openBar = false; const t = this._close === 1 ? '1 hero nearby' : `${this._close} heroes nearby`; if (this.hi.textContent !== t) this.hi.textContent = t; for (const b of this.says) b.style.display = this.openBar ? '' : 'none'; }
  _look() { const c = ensureCharacter(this.g.state.character); return { archetype: c.archetype, colors: c.colors, cape: c.cape, skin: c.skin, hair: c.hair, body: c.body, hairCut: c.hairCut, build: c.build, height: c.height }; }
  _notify() { this.onChange?.(); }
  _cancelTimers() {
    for (const name of ['bootJoin', 'again', 'joinTimer']) { clearTimeout(this[name]); this[name] = null; }
  }
  _clearSession() {
    this._cancelTimers(); const w = this.ws; this.ws = null;
    try { w?.close(1000); } catch { /* already gone */ }
    for (const id of [...this.people.keys()]) this._gone(id);
    this.state = 'off'; this.said = null; this.near = 0; this._close = 0; this.roster = null; this.id = null; this.name = null;
    if (this.bar) this._bar();
  }
  start(room = '', retry = false) {
    this._clearSession(); if (!retry) this.tries = 0;
    this.room = String(room).toUpperCase(); this.want = true; this.why = ''; const F = this.g.state.flags; F.online = true; F.onlineRoom = this.room;
    if (LOCAL) { this.state = 'off'; this.want = false; this.why = 'The copy inside the Claude app cannot go online. Open the web version to play together.'; this._notify(); return; }
    this.state = 'joining'; let ws; try { ws = this.ws = new this.Socket(this.url); } catch { this._down('off'); return; }
    this.joinTimer = setTimeout(() => { if (ws === this.ws && this.state === 'joining') this._down('timeout'); }, JOIN_TIMEOUT_MS);
    ws.onopen = () => { if (ws === this.ws) this._send(['h', { room: this.room, name: this.room ? ensureCharacter(this.g.state.character).name : '', look: this._look() }], true); };
    ws.onmessage = (e) => { if (ws === this.ws) try { this._hear(JSON.parse(e.data)); } catch (err) { console.warn('online', err); } };
    ws.onclose = (e) => { if (ws === this.ws) this._down(this.said ?? (WHY[e.reason] ? e.reason : 'off')); };
    ws.onerror = () => { if (ws === this.ws) this._down(this.said ?? 'off'); };
    this._notify();
  }
  stop(keep = false) {
    if (!keep) { this.want = false; this.g.state.flags.online = false; this.tries = 0; }
    this._clearSession(); this.why = ''; this._notify();
  }
  _down(why) {
    this._clearSession(); this.why = WHY[why] ?? WHY.off;
    if (this.want && why !== 'today') { this.tries++; this.again = setTimeout(() => { this.again = null; if (this.want) this.start(this.room, true); }, Math.min(60000, 3000 * 2 ** Math.min(5, this.tries))); }
    this._notify();
  }
  _send(m, first) { const w = this.ws; if (w && w.readyState === 1 && (first || this.state === 'on')) w.send(JSON.stringify(m)); }
  _hear(m) {
    const [k, id] = m, p = this.people.get(id);
    if (k === 'w') { clearTimeout(this.joinTimer); this.joinTimer = null; this.state = 'on'; this.id = id; this.name = m[2]; this.tries = 0; this.why = ''; this.t = 0; this.g.ui?.toast?.(this.room ? `Room ${this.room}: you are in` : `Shared world: you are ${this.name}`, 4); this._notify(); }
    else if (k === 'x') this.said = id; else if (k === 'n') this.near = id; else if (k === 'l') this._gone(id); else if (k === 'f') { if (p) { this._undress(p); p.at = []; } } else if (k === 'r') { this.roster = id; this.onRoster?.(); this._notify(); }
    else if (k === 'j') { const c = ensureCharacter({ ...m[3], name: m[2] }); if (p) { p.look = c; this._undress(p); } else this.people.set(id, { id, name: m[2], look: c, at: [], say: '', sayT: 0 }); }
    else if (k === 's' && p) { const s = m.slice(2), q = this.g.frame.toLocal(s[0], s[1]); p.at.push({ t: this.clock, lat: s[0], lon: s[1], x: q.x, y: s[2], z: q.z, agl: s[3], vx: s[4], vy: s[5], vz: s[6], yaw: s[7], pitch: s[8], roll: s[9], f: s[10] }); if (p.at.length > 8) p.at.shift(); }
    else if (k === 'a' && p) p.av?.act(m[2]); else if (k === 'e' && p) { p.say = EMOTES[m[2]] ?? ''; p.sayT = 4; if (p.av) p.av.motion?.play({ 0: 'cheer', 3: 'clap', 5: 'clap', 7: 'cheer' }[m[2]] ?? 'spell', { upper: true, rate: 1.2 }); }
    else if (k === 'b') { const q = this.g.frame.toLocal(m[2], m[3]); this.quiet = true; this.g.fx.emit('boom', [q.x, m[4], q.z], m[5], [0, 4, 0], m[6]); this.quiet = false; }
    else if (k === 'k' && this.room) this._fall(m[2], m[3]);
  }
  /** A friend brought a building down: it falls here too, but not on your record. */
  _fall(lat, lon) { const g = this.g, q = g.frame.toLocal(lat, lon), I = g.buildings; if (Math.hypot(q.x - g.fs.x, q.z - g.fs.z) > 2500) return; let hit = -1; I.queryRadius(q.x, q.z, 12, (i) => { if (I.alive[i] && hit < 0 && I.containsAt(q.x, (I.bot[i] + I.top[i]) / 2, q.z) === i) hit = i; }); if (hit < 0) return; this.quiet = true; try { g.damage.collapse(hit, [q.x, I.bot[hit] + 4, q.z]); } finally { this.quiet = false; } }
  emote(i) { this._send(['e', i]); this.g.avatar?.motion?.play({ 0: 'cheer', 3: 'clap', 5: 'clap', 7: 'cheer' }[i] ?? 'spell', { upper: true, rate: 1.2 }); this.mine = { t: 3, i }; }
  boom(p, n, spread) { if (this.state !== 'on' || this.quiet || !this._close || this.clock - (this._bt ?? -9) < 0.25 || Math.hypot(p[0] - this.g.fs.x, p[2] - this.g.fs.z) > 1500) return; this._bt = this.clock; const q = this.g.frame.toLL(p[0], p[2]); this._send(['b', q.lat, q.lon, +p[1].toFixed(1), Math.min(60, n), Math.min(400, spread)]); }
  act(name) { if (this._close && this.clock - (this._actT ?? -9) > 0.2) { this._actT = this.clock; this._send(['a', name]); } }
  lookChanged() { this._send(['l', this._look()]); }
  reframe() { for (const p of this.people.values()) for (const q of p.at) { const o = this.g.frame.toLocal(q.lat, q.lon); q.x = o.x; q.z = o.z; } }
  _gone(id) { const p = this.people.get(id); if (!p) return; this._undress(p); this.people.delete(id); }
  _undress(p) { if (p.av) { p.av.dispose(); p.av = null; } if (p.beam) { disposeMeshRoots([p.beam.mesh]); p.beam = null; } p.tag?.remove(); p.tag = null; }
  update(dt) {
    const g = this.g, f = g.fs; this.clock += dt; if (this.state !== 'on') return; const away = g.space?.active || g.interior?.active;
    if ((this.t -= dt) <= 0 && !document.hidden) {
      this.t = this.near > 0 ? 0.2 : 2; const q = g.frame.toLL(f.x, f.z), b = g.powers?.beam?.mesh?.visible, fl = (f.mode === 'fly' ? F.fly : 0) | (f.grounded ? F.ground : 0) | (f.climbing ? F.climb : 0) | (f.swinging ? F.swing : 0) | (f.wetColumn ? F.wet : 0) | (b ? F.beam : 0), r = (v, d = 2) => +(+v || 0).toFixed(d);
      const y = away ? 9e5 : f.y; this._send(['s', r(q.lat, 7), r(q.lon, 7), r(y), r(y - (g.terrain.surfaceAt?.(f.x, f.z) ?? 0)), r(f.vx, 1), r(f.vy, 1), r(f.vz, 1), r(f.yaw), r(f.pitch), r(f.roll), fl]);
    }
    const at = this.clock - (this.near > 0 ? DELAY : 0.1), cam = g.camera.position, list = []; for (const p of this.people.values()) { p.s = between(p.at, at); p.d = p.s && !away && this.clock - p.at.at(-1).t < 6 ? Math.hypot(p.s.x - cam.x, p.s.y - cam.y, p.s.z - cam.z) : 1e9; if (p.d < 6000) list.push(p); } list.sort((a, b) => a.d - b.d); this._close = list.length;
    for (const p of this.people.values()) { const i = list.indexOf(p); if (i < 0 || i >= this.max) { if (p.av || p.tag) this._undress(p); continue; } this._draw(p, dt); }
    if ((this.barT = (this.barT ?? 0) - dt) <= 0) { this.barT = 0.4; this._bar(); }
  }
  _draw(p, dt) {
    const g = this.g, s = p.s, a = ARCHETYPE[p.look.archetype] ?? ARCHETYPE.paragon, T = g.terrain;
    if (p.d < 900) { if (!p.av) { p.av = new Avatar(g.scene, (x, z) => T.groundAt(x, z)); p.av.buildings = g.buildings; p.av.style = a.style; p.av.setLook(p.look, a); p.beam = new Beam(g.scene, a.beam?.color ?? 0xff3a1a); } }
    else if (p.av && p.d > 1100) this._undress(p);
    const y = s.agl < 40 && s.agl > -2 ? (T.surfaceAt?.(s.x, s.z) ?? s.y - s.agl) + s.agl : s.y; p.y = y; // near the ground, stand on the ground as drawn here
    if (p.av) {
      const h = Math.hypot(s.vx, s.vz), F2 = s.f, wet = !!(F2 & F.wet); p.av.setVisible(true); p.av.update(Math.min(0.05, dt), { x: s.x, y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, hSpeed: h, speed: Math.hypot(h, s.vy), yaw: s.yaw, pitch: s.pitch, roll: s.roll, mode: F2 & F.fly ? 'fly' : 'ground', grounded: !!(F2 & F.ground), climbing: !!(F2 & F.climb), swinging: !!(F2 & F.swing), wetColumn: wet || null, depth: wet ? 1 : 0, wind: [g.weather?.wind?.x ?? 0, g.weather?.wind?.z ?? 0], phasing: -1 });
      const on = !!(F2 & F.beam), cp = Math.cos(s.pitch), e = [s.x, y + 0.8, s.z]; p.beam.set(e, [e[0] + Math.sin(s.yaw) * cp * 90, e[1] + Math.sin(s.pitch) * 90, e[2] - Math.cos(s.yaw) * cp * 90], on);
    }
    if (!p.tag) { p.tag = document.createElement('div'); p.tag.style.cssText = 'position:absolute;left:0;top:0;white-space:nowrap;text-align:center;padding:2px 7px;border-radius:9px;background:#0a142a99'; this.el.append(p.tag); }
    if (p.sayT > 0) p.sayT -= dt; const hide = g.ui?.open || g.ui?.hudOn === false, far = p.d > 500 ? ` ${p.d > 1000 ? (p.d / 1000).toFixed(1) + ' km' : Math.round(p.d) + ' m'}` : '', text = p.sayT > 0 ? `${p.name}: ${p.say}` : p.name + far; if (p.tag.textContent !== text) p.tag.textContent = text;
    const c = g.camera, dx = s.x - c.position.x, dz = s.z - c.position.z, v = this.v.set(s.x, y + 1.6 + p.d * 0.012 - (dx * dx + dz * dz) * CURV, s.z).project(c), seen = !hide && !behind(c, v) && Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1.02; p.tag.style.transform = seen ? `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-100%)` : 'translate(-999px,0)';
  }
}
