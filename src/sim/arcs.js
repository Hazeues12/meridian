// Story missions: one arc per villain, played across a real city. Meet a contact at a real landmark, track down the
// traces the villain left around it, then stop them. Each step is guided by the arrow (sim/nav.js) and a gold beacon;
// each gives experience; finishing an arc gives a skill point. Progress is kept in state.arcs.
import * as THREE from 'three';
import { VILLAIN } from '../data/villains.js';

const C = (name, role) => ({ name, role });
export const ARCS = [ // lat/lon of real public places in each villain's home city
  { villain: 'undertow', title: 'Rising Water', contact: C('Dr. Lena Ortiz', 'a coastal engineer'), place: 'Bayfront Park, Miami', lat: 25.7753, lon: -80.1863, traces: 'pressure valves he forced open' },
  { villain: 'gridlock', title: 'Red Light', contact: C('Marcus Bell', 'a city traffic controller'), place: 'Centennial Olympic Park, Atlanta', lat: 33.7604, lon: -84.3933, traces: 'signal boxes he rewired' },
  { villain: 'lodestar', title: 'Heavy Weather', contact: C('Priya Nair', 'a structural engineer'), place: 'Millennium Park, Chicago', lat: 41.8826, lon: -87.6226, traces: 'buildings she has already loosened' },
  { villain: 'eclipse', title: 'Dark Hours', contact: C('Sam Okafor', 'a solar farm technician'), place: 'Seattle Center, by the Space Needle', lat: 47.6205, lon: -122.3493, traces: 'places where the light went out' },
  { villain: 'swarm', title: 'Scrap Heap', contact: C('Ines Kowalski', 'a robotics professor'), place: 'Hart Plaza, Detroit', lat: 42.3281, lon: -83.0441, traces: 'nests where the swarm is building' },
  { villain: 'stormbringer', title: 'Wall Cloud', contact: C('Grace Running Water', 'a storm chaser'), place: 'Myriad Botanical Gardens, Oklahoma City', lat: 35.4651, lon: -97.517, traces: 'weather stations he hijacked' },
  { villain: 'mire', title: 'Low Ground', contact: C('Antoine Babin', 'a levee inspector'), place: 'Jackson Square, New Orleans', lat: 29.9574, lon: -90.0629, traces: 'sludge pools seeping up through the streets' },
  { villain: 'halcyon', title: 'Falling Star', contact: C('Dr. Mei Chen', 'a satellite operator'), place: 'Discovery Green, Houston', lat: 29.7535, lon: -95.3593, traces: 'ground stations it has taken over' },
  { villain: 'basalt', title: 'Fault Line', contact: C('Ruth Abernathy', 'a volcano scientist'), place: 'Pioneer Courthouse Square, Portland', lat: 45.5189, lon: -122.6793, traces: 'vents where the ground is too hot to touch' },
  { villain: 'vesper', title: 'Nightfall', contact: C('Father Tomás Reyes', 'a night-shift hospital chaplain'), place: 'Boston Common', lat: 42.355, lon: -71.0656, traces: 'cold dark doorways she has opened' },
];
export const ARC = Object.fromEntries(ARCS.map((a) => [a.villain, a]));
const STEP_XP = 60, CLUES = 3, CLUE_R = 40, MEET_R = 250;

/** The clue spots around an arc's landmark: fixed per arc, 250–650 m out. Pure. */
export function clueSpots(arc) {
  let h = 7; for (const ch of arc.villain) h = (h * 31 + ch.charCodeAt(0)) % 100003;
  const out = []; for (let k = 0; k < CLUES; k++) { h = (h * 16807) % 2147483647; const a = (h / 2147483647) * 6.283 + k * 2.09, r = 250 + ((h >> 8) % 400); out.push({ lat: arc.lat + (r * Math.cos(a)) / 111320, lon: arc.lon + (r * Math.sin(a)) / (111320 * Math.cos(arc.lat * Math.PI / 180)) }); }
  return out;
}
/** What the player does now, as text. Pure. */
export function stepText(arc, st) {
  const V = VILLAIN[arc.villain];
  if (st.step === 0) return `Meet ${arc.contact.name}, ${arc.contact.role}, at ${arc.place}`;
  if (st.step === 1) return `Find the ${arc.traces} (${st.found.length} of ${CLUES})`;
  return `${V.name} is in the open: stop them in ${V.city}`;
}
export const kmBetween = (a, b, c, d) => { const R = 6371, D = Math.PI / 180, x = Math.sin(((c - a) * D) / 2) ** 2 + Math.cos(a * D) * Math.cos(c * D) * Math.sin(((d - b) * D) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };

export class Arcs {
  constructor(game) {
    this.g = game; const s = (game.state.arcs ||= {}); s.done ||= []; this.s = s;
    this.beacon = null;
    // A saved final step must be able to resume even before an alert exists.
    this._retry = s.step === 2 && s.id && game.heroics?.villains?.alert?.id !== s.id ? 0 : null;
    game.bus?.on?.('incident:end', ({ incident: i, outcome }) => { const a = this.active(); if (a && this.s.step === 2 && i?.type === `v_${a.villain}`) { if (outcome === 'success' || i.hazard <= 0) this._finish(true); else this._finish(false); } });
  }
  active() { return this.s.id ? ARC[this.s.id] : null; }
  list() { return ARCS.map((a) => ({ ...a, done: this.s.done.includes(a.villain), active: this.s.id === a.villain, locked: this.g.heroics?.villains?.s?.roster?.[a.villain]?.status === 'vault' })); }
  start(id) {
    const a = ARC[id]; if (!a) return false;
    this._retry = null; Object.assign(this.s, { id, step: 0, found: [] }); this._guide();
    this.g.ui?.toast?.(`Mission: ${a.title}. ${a.contact.name} has asked for you in ${VILLAIN[id].city}.`, 5); this.g.save?.(); return true;
  }
  abandon() { this.s.id = null; this._retry = null; this.g.nav?.clear?.('story'); this._beaconOff(); this.g.save?.(); }
  /** The objective box shows this when nothing more urgent is on. */
  current() { const a = this.active(); if (!a) return null; return { title: `Mission · ${a.title} (${this.s.step + 1}/3)`, text: this.s.step === 2 && this.g.heroics?.villains?.alert && this.g.heroics.villains.alert.id !== a.villain ? 'Another villain alert is active. Resolve it first; this mission will resume.' : stepText(a, this.s), n: this.s.found?.length || 0, need: this.s.step === 1 ? CLUES : 1 }; }
  _target() {
    const a = this.active(); if (!a) return null;
    if (this.s.step === 0) return { name: a.place, lat: a.lat, lon: a.lon, r: MEET_R };
    if (this.s.step === 1) { const spots = clueSpots(a), here = this._here(); let best = null, bd = Infinity; spots.forEach((p, k) => { if (this.s.found.includes(k)) return; const d = kmBetween(here.lat, here.lon, p.lat, p.lon); if (d < bd) { bd = d; best = { ...p, k, name: `a trace (${this.s.found.length + 1} of ${CLUES})`, r: CLUE_R }; } }); return best; }
    return null;
  }
  _here() { const fs = this.g.fs; return this.g.frame.toLL(fs.x, fs.z); }
  guidanceTarget() {
    const a = this.active(); if (!a) return null;
    if (this.s.step !== 2) return this._target();
    const V = VILLAIN[a.villain], al = this.g.heroics?.villains?.alert;
    const loc = al?.id === a.villain ? al : V;
    return { name: V.name + ' · ' + V.city, lat: loc.lat, lon: loc.lon };
  }
  _guide(explicit = true) {
    const nav = this.g.nav, t = this.guidanceTarget();
    // Advancing a mission cannot steal a destination or rescue the player chose.
    if (!t || !nav || !explicit && (nav.to?.source === 'travel' || this.g.ui?.trackedRescue != null)) return false;
    return nav.set(t.name, t.lat, t.lon, false, 'story');
  }
  _xp(n = STEP_XP) { const k = this.g.kits; if (!k) return; const up = k.skills.gain(k.a.id, n); if (up) this.g.ui?.toast?.(`Level up: a new skill point (Menu → Skills)`, 4); }
  update(dt) {
    const a = this.active(); if (!a || this.g.space?.active) { this._beaconOff(); return; }
    if (this.g.paused) return;
    if (this.s.step === 2 && this._retry != null) {
      this._retry -= dt; if (this._retry <= 0) { this._retry = null; this._confront(a); }
    }
    const t = this._target(), fs = this.g.fs;
    if (t) {
      const here = this._here(), km = kmBetween(here.lat, here.lon, t.lat, t.lon), agl = fs.y - (this.g.env?.groundAt?.(fs.x, fs.z) ?? 0);
      this._beaconAt(t, km);
      if (km * 1000 < t.r && agl < 120) {
        if (this.s.step === 0) { this.s.step = 1; this._xp(); this.g.ui?.toast?.(`${a.contact.name}: "${VILLAIN[a.villain].name} has been here. Find the ${a.traces} before they strike."`, 6); this.g.audio?.sfx?.('cast'); this._guide(false); }
        else if (this.s.step === 1) {
          this.s.found.push(t.k); this._xp(30); this.g.fx?.emit('magic', [fs.x, fs.y, fs.z], 30, [0, 3, 0], 3); this.g.audio?.sfx?.('ward');
          if (this.s.found.length >= CLUES) { this.s.step = 2; this._xp(); this._beaconOff(); this._confront(a); this._guide(false); } else { this.g.ui?.toast?.(`Trace ${this.s.found.length} of ${CLUES} found`, 2.5); this._guide(false); }
        }
        this.g.save?.();
      }
    } else this._beaconOff();
  }
  _confront(a) {
    const H = this.g.heroics, V = VILLAIN[a.villain];
    if (!H?.villains) return;
    const st = H.villains.s.roster[a.villain]?.status;
    if (st && st !== 'free') { this.g.ui?.toast?.(`${V.name} is already locked away. Mission complete.`, 4); this._finish(true); return; }
    if (H.villains.alert && H.villains.alert.id !== a.villain) { this.g.ui?.toast?.(`Another villain is already loose. Deal with them, then ${V.name} will show.`, 5); this._retry = 30; return; }
    if (!H.villains.alert) H.startVillain(a.villain);
    this.g.ui?.toast?.(`The traces lead to ${V.name}. They are attacking now!`, 5);
  }
  _finish(won) {
    const a = this.active(); if (!a) return;
    if (won) { if (!this.s.done.includes(a.villain)) this.s.done.push(a.villain); const k = this.g.kits; if (k) { k.skills.of(k.a.id).points++; this._xp(120); } this.g.ui?.toast?.(`Mission complete: ${a.title}. ${a.contact.name} thanks you. (+1 skill point)`, 6); this.g.bus?.emit('arc:done', { id: a.villain }); }
    else this.g.ui?.toast?.(`${VILLAIN[a.villain].name} got away. You can try the mission again from the Missions list.`, 6);
    this.s.id = null; this._retry = null; this.g.nav?.clear?.('story'); this._beaconOff(); this.g.save?.();
  }
  _beaconAt(t, km) {
    const g = this.g; if (!this.beacon) { this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd25a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); this.beacon.frustumCulled = false; g.scene.add(this.beacon); }
    if (km > 30) { this.beacon.visible = false; return; }
    const p = g.frame.toLocal(t.lat, t.lon), gy = g.env?.groundAt?.(p.x, p.z) ?? 0, d = km * 1000, r = Math.min(30, Math.max(3, d * 0.004)), h = Math.min(500, 120 + d * 0.06);
    this.beacon.visible = true; this.beacon.scale.set(r, h, r); this.beacon.position.set(p.x, gy + h / 2, p.z); this.beacon.material.opacity = 0.3 + 0.08 * Math.sin(performance.now() / 300);
  }
  _beaconOff() { if (this.beacon) this.beacon.visible = false; }
}
