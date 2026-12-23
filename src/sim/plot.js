// Plays the main story (data/plot.js). One step at a time: the objective box and the arrow say where to go, the people in it talk as you get there,
// and the villain missions count towards it. You can leave it and come back. Progress is state.plot.
import * as THREE from 'three';
import { STEPS, CHAPTERS, FINALE, WHO } from '../data/plot.js';
import { kmBetween } from './arcs.js';
const fin = (v, d = 0) => (Number.isFinite(v) ? v : d);
export function ensurePlot(st) { const s = st && typeof st === 'object' ? st : {}; s.i = Math.max(0, Math.min(STEPS.length, fin(s.i) | 0)); if (!Array.isArray(s.found)) s.found = []; s.on = !!s.on; s.left = Number.isFinite(s.left) ? s.left : null; if (!s.picks || typeof s.picks !== 'object') s.picks = {}; return s; }
/** The marks of a 'find' step: the same places every time, spread round the middle. */
export function spotsOf(step, i) { let h = (i + 11) * 7919; const out = []; for (let k = 0; k < step.n; k++) { h = (h * 16807) % 2147483647; const a = (h / 2147483647) * 1.4 + (k * 6.283) / step.n, r = step.r * (0.45 + ((h >> 7) % 100) / 200); out.push({ lat: step.lat + (r * Math.cos(a)) / 111320, lon: step.lon + (r * Math.sin(a)) / (111320 * Math.cos((step.lat * Math.PI) / 180)) }); } return out; }

export class Plot {
  constructor(g) {
    this.g = g; this.s = ensurePlot((g.state.plot ??= {})); this.talk = []; this.talkT = 0; this.wait = 0; this.inc = null; this.offered = this.s.on || this.s.i > 0; this.stones = [];
    g.bus.on('incident:end', ({ incident: i, outcome }) => { if (!this.inc || i.id !== this.inc) return; this.inc = null; if (outcome === 'success' || i.hazard <= 0) this._done(); else { this.wait = 20; this._say([{ who: this.step?.kind === 'boss' ? 'edda' : 'rosa', text: this.step?.kind === 'boss' ? 'Come back when you are ready to hold still.' : 'It got away from us. Go back in when you can.' }]); } });
  }
  get step() { return STEPS[this.s.i] ?? null; }
  get finished() { return this.s.i >= STEPS.length; }
  get beaten() { return this.g.heroics?.villains?.s.defeated ?? 0; }
  begin() { this.s.on = true; this.offered = true; this.g.save?.(); this._guide(true); const st = this.step; this.g.ui?.toast?.(`${st.title}: ${this.text()}.`, 5); }
  pause() { this.s.on = false; this.g.nav?.clear?.('story'); this._hide(); this.g.save?.(); }
  text() { const st = this.step; if (!st) return ''; if (st.kind === 'find') return `${st.text} (${this.s.found.length} of ${st.n})`; if (st.kind === 'beat') return `${st.text} (${Math.min(this.beaten, st.n)} of ${st.n})`; if (st.kind === 'race' && this.s.left != null) return `${st.text}: ${Math.floor(this.s.left / 60)}:${String(Math.floor(this.s.left % 60)).padStart(2, '0')}`; if (st.kind === 'choice') return 'Answer on your phone (Menu → Phone)'; return st.text; }
  current() { const st = this.step; return this.s.on && st ? { title: `${st.title} (${st.chapter + 1}/${CHAPTERS.length})`, text: this.text(), story: true } : null; }
  _here() { return this.g.frame.toLL(this.g.fs.x, this.g.fs.z); }
  guidanceTarget() {
    const st = this.step; if (!this.s.on || !st || !Number.isFinite(st.lat)) return null; if (st.kind !== 'find') return { name: st.place, lat: st.lat, lon: st.lon };
    const h = this._here(); let best = null, bd = 1e9; spotsOf(st, this.s.i).forEach((p, k) => { if (this.s.found.includes(k)) return; const d = kmBetween(h.lat, h.lon, p.lat, p.lon); if (d < bd) { bd = d; best = { ...p, k, name: st.thing }; } }); return best;
  }
  _guide(mine = false) { const n = this.g.nav, t = this.guidanceTarget(); if (!n) return; if (!t) { n.clear?.('story'); return; } if (this.g.arcs?.active() || (!mine && (n.to?.source === 'travel' || this.g.ui?.trackedRescue != null))) return; n.set(t.name, t.lat, t.lon, false, 'story'); }
  _say(lines) { this.talk.push(...lines); const S = this.g.heroics?.story?.s; if (S) for (const l of lines) { S.inbox.unshift({ t: S.clock, from: 'plot', name: WHO[l.who], text: l.text, read: false }); if (S.inbox.length > 40) S.inbox.length = 40; } }
  _done() {
    const st = this.step; if (!st) return; this._say(st.say ?? []); this.s.i++; this.s.found = []; this.s.left = null; this.inc = null; this.wait = 3; const g = this.g, n = this.step; g.audio?.sfx?.('ward');
    const K = g.kits; if (K) K.skills.gain(K.a.id, 80); if (st.last && K) { K.skills.of(K.a.id).points++; g.ui?.toast?.(`Chapter complete: ${st.title}. (+1 skill point)`, 5); }
    if (n?.kind === 'choice') this._ask(); if (n?.kind === 'race') this.s.left = n.time; g.nav?.clear?.('story'); this._guide(); g.save?.();
  }
  _ask() { const st = this.step; this.g.heroics?.story?.offer({ id: `plot:${this.s.i}`, title: st.ask, text: st.text, options: st.options }); }
  /** An answer from the phone. */
  choose(id, option) {
    const st = this.step, S = this.g.heroics?.story?.s, k = S?.choices.findIndex((c) => c.id === id) ?? -1; if (k >= 0) S.choices.splice(k, 1); if (!st || st.kind !== 'choice' || id !== `plot:${this.s.i}`) return null; this.s.picks[CHAPTERS[st.chapter].id] = option; const out = st.result[option];
    if (option === 'forgive') S.mood.aria = Math.min(100, S.mood.aria + 40); if (option === 'refuse') S.mood.aria = Math.max(-100, S.mood.aria - 40);
    if (option === 'break') { for (const r of Object.values(this.g.heroics.villains.s.roster)) r.power = 0; S.mood.june = Math.min(100, S.mood.june + 20); } if (option === 'keep') S.mood.aria = Math.max(-100, S.mood.aria - (this.s.picks.sentinel === 'forgive' ? 60 : 10));
    this._done(); if (this.finished) this._ending(option); return out;
  }
  _ending(option) { this.s.on = false; const kind = this.s.picks.sentinel === 'forgive'; this._say(option === 'break' ? [{ who: 'rosa', text: 'I have the whole story and no villain in it. Just a woman who loved a place. I will print it that way.' }, kind ? { who: 'aria', text: 'Same time tomorrow? Somebody will be late for something.' } : { who: 'june', text: 'Tide came in. Come home for supper.' }] : [{ who: 'edda', text: 'Thank you. It will hold. I will sit with it a while.' }, { who: 'june', text: 'It is awful quiet out, love. Are you sure about this?' }]); this.g.bus.emit('plot:done', { ending: option }); }
  /** The stone left standing keeps the world-ending events away. */
  get calm() { return this.s.picks.after === 'keep'; }

  update(dt) {
    const g = this.g; if (this.talk.length || this.talkT > 0) { if ((this.talkT -= dt) <= 0) { const l = this.talk.shift(); if (l) { if (g.ui) g.ui.hintT = 0; this.talkT = 3.2 + l.text.length * 0.045; g.ui?.toast?.(`${WHO[l.who]}: “${l.text}”`, this.talkT); } else this.talkT = 0; } }
    if (!this.offered && (g.state.heroics?.ladder?.played ?? 0) > 240 && !g.training?.current?.()) { this.offered = true; this._say([{ who: 'rosa', text: 'This is Rosa Vance. Not about you, I promise. I found something in the ground. It is on your Missions list.' }]); }
    const st = this.step; if (!this.s.on || !st || g.space?.active || g.paused) { this._hide(); return; } if ((this.gt = (this.gt ?? 0) - dt) <= 0) { this.gt = 4; if (!g.nav?.to) this._guide(); }
    if (st.kind === 'choice') { if (!g.heroics?.story?.s.choices.some((c) => c.id === `plot:${this.s.i}`)) this._ask(); return; } if (st.kind === 'beat') { if (this.beaten >= st.n) this._done(); return; }
    if (this.s.left != null) { this.s.left -= dt; if (this.s.left <= 0) { this.s.left = null; this.s.i--; this._say([{ who: 'edda', text: 'Lit. The sea is very beautiful when it stops. Try again, if you like. I have time now.' }]); g.nav?.clear?.('story'); this._guide(); g.save?.(); return; } } else if (st.kind === 'race') this.s.left = st.time;
    const f = g.fs, t = this.guidanceTarget(), h = this._here(), m = kmBetween(h.lat, h.lon, t.lat, t.lon) * 1000, up = f.y - g.env.groundAt(f.x, f.z); if (st.kind === 'find') this._show(st, h); else this._hide(); if (this.wait > 0) { this.wait -= dt; return; }
    if (st.kind === 'find') { if (m < 22 && up < 40) { this.s.found.push(t.k); g.fx?.emit('magic', [f.x, f.y, f.z], 26, [0, 3, 0], 3); g.fx?.emit('dust', [f.x, f.y - 1, f.z], 14, [0, 3, 0], 3); g.audio?.sfx?.('push'); this.key = null; if (this.s.found.length >= st.n) this._done(); else { g.ui?.toast?.(`${st.thing[0].toUpperCase() + st.thing.slice(1)}: ${this.s.found.length} of ${st.n}`, 2.5); g.nav?.clear?.('story'); this._guide(); g.save?.(); } } }
    else if ((st.kind === 'go' || st.kind === 'race') && m < 260 && up < 130) this._done();
    else if ((st.kind === 'event' || st.kind === 'boss') && !this._open() && m < (st.kind === 'boss' ? 700 : 5000) && up < 1500) { const open = g.director.active().find((i) => i.plot === this.s.i && i.status === 'open'); if (open) { this.inc = open.id; return; } const inc = g.director.spawn(st.kind === 'boss' ? `v_${FINALE.id}` : st.type, h.lat, h.lon); if (inc) { inc.plot = this.s.i; this.inc = inc.id; if (g.ui) g.ui.trackedRescue = inc.id; if (st.kind === 'boss') g.heroics?.note?.(`${FINALE.name}. ${FINALE.tactic}`, 9); } else this.wait = 3; }
  }
  /** The marks themselves: small brass discs, or standing stones with a lit line down one side. */
  _show(st, h) {
    const g = this.g, key = this.s.i + ':' + this.s.found.join() + g.frame.lat0; if (this.key === key) { for (const m of this.stones) m.userData.line.material.color.setHSL(0.12, 0.8, 0.5 + 0.25 * Math.sin(performance.now() / 320)); return; } this._hide(); if (kmBetween(h.lat, h.lon, st.lat, st.lon) > 3) return; this.key = key;
    const flat = /mark|page/.test(st.thing) && !/stone/.test(st.thing), paper = /page/.test(st.thing); spotsOf(st, this.s.i).forEach((p, k) => { if (this.s.found.includes(k)) return; const q = g.frame.toLocal(p.lat, p.lon), G = new THREE.Group(), y = g.terrain.surfaceAt(q.x, q.z), body = new THREE.Mesh(flat ? (paper ? new THREE.BoxGeometry(0.7, 0.03, 0.9) : new THREE.CylinderGeometry(0.5, 0.5, 0.12, 20)) : new THREE.CylinderGeometry(0.45, 0.75, 3.4, 5), new THREE.MeshLambertMaterial({ color: paper ? 0xf0e8d0 : flat ? 0xb8893a : 0x3a3a40, flatShading: !flat })); body.position.y = flat ? 0.2 : 1.6; const line = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 26, 6), new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.55, depthWrite: false })); line.position.y = 13; G.add(body, line); G.userData.line = line; G.position.set(q.x, y, q.z); g.scene.add(G); this.stones.push(G); });
  }
  /** The story's own emergency, while it is still going on. Leaving the area ends it without a word, and it starts again when you come back. */
  _open() { if (this.inc && !this.g.director.active().some((i) => i.id === this.inc)) this.inc = null; return this.inc; }
  _hide() { if (!this.stones.length) { this.key = null; return; } for (const m of this.stones) { this.g.scene.remove(m); m.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); } this.stones = []; this.key = null; }
}
