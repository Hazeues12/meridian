// Space: fly past the top of the atmosphere into the solar system. Every planet and major moon is where it really is
// right now (space/ephemeris.js), at its real size, tilt and spin. You can land on rocky worlds (with their real
// gravity), skim the cloud tops of the giants, and come back down to any place on Earth.
//
// The hero stays in the main scene (a fixed spot; the world below is hidden) and the solar system is drawn first in
// its own scene, in kilometres, with the hero at the origin. Positions are kept in double precision and turned
// into small offsets every frame, so standing on Neptune is as steady as standing on the Moon.
import { behind } from '../core/depth.js';
import * as THREE from 'three';
import { BODIES, positions, jdOf, poleVec, gmst, geoToEci, eciToGeo, enuAt, AU, C_KMS, orbitPole, moonGeo } from './ephemeris.js';
import { bodyTexture, ringTexture, glowTexture, fbm } from './textures.js';
import { LOW_POWER } from '../core/device.js';
import { MapLoader, MAP_CREDITS } from './maps.js';
import placeRowsJson from '../data/world-places.json' with { type: 'json' };
const placeRows = () => placeRowsJson;

export const ENTER_KM = 1000, EXIT_KM = 800;
/** Cruising speeds in space by speed tier (km/s): orbital, interplanetary, a tenth of light, then faster than light. */
export const SPACE_TIERS = [8, 600, 0.1 * C_KMS, 10 * C_KMS, 1000 * C_KMS];
const ROCKY = new Set(['mercury', 'venus', 'earth', 'moon', 'mars', 'phobos', 'deimos', 'io', 'europa', 'ganymede', 'callisto', 'mimas', 'enceladus', 'tethys', 'dione', 'rhea', 'titan', 'iapetus', 'miranda', 'ariel', 'umbriel', 'titania', 'oberon', 'triton', 'pluto', 'charon']);
const V = (a, b, c) => new THREE.Vector3(a, b, c);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = len(a) || 1; return scale(a, 1 / l); };

/** Speed in words, honest about light speed. Pure. */
export function spaceSpeedWords(kms) {
  if (kms < 1) return `${Math.round(kms * 1000)} m/s`;
  if (kms < 0.05 * C_KMS) return `${Math.round(kms).toLocaleString('en-US')} km/s`;
  const c = kms / C_KMS; return c < 1 ? `${c.toFixed(2)} × light speed` : `${c < 10 ? c.toFixed(1) : Math.round(c).toLocaleString('en-US')} × light speed (impossible for real)`;
}
/** Distance in words: km, then astronomical units. Pure. */
export function distWords(km) { return km < 2e6 ? `${Math.round(km).toLocaleString('en-US')} km` : `${(km / AU).toFixed(km < 3 * AU ? 3 : 2)} AU`; }
/** Height of the ground above a body's mean radius at a direction (km): hills and craters on rocky worlds. Pure. */
export function surfaceHeight(id, d) { if (!ROCKY.has(id)) return 0; const R = BODIES[id].r, k = R / 3, amp = Math.min(6, R * 0.002); return (fbm(d[0] * k + 5, d[1] * k + 9, d[2] * k + 1, 4) - 0.5) * 2 * amp; }

export class Space {
  constructor(game) {
    this.g = game; this.active = false; this.pos = [0, 0, 0]; this.vel = [0, 0, 0]; this.q = new THREE.Quaternion(); this.target = null; this.grounded = null;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(70, 1, 0.0005, 2e10);
    this.sunLight = new THREE.DirectionalLight(0xfff4e6, 3.2); this.scene.add(this.sunLight, this.sunLight.target, new THREE.AmbientLight(0x404858, 0.06));
    this.meshes = {}; this._built = false; this.px = LOW_POWER ? 512 : 1024; this.maps = new MapLoader(LOW_POWER ? 1 : 2); MAPS = this.maps;
  }

  _build() {
    if (this._built) return; this._built = true;
    const S = this.scene, sphere = new THREE.SphereGeometry(1, 96, 48);
    this.stars = this._stars(); S.add(this.stars);
    for (const [id, b] of Object.entries(BODIES)) {
      let mat;
      if (id === 'sun') mat = new THREE.MeshBasicMaterial({ color: 0xfff2d8 });
      else if (id === 'earth') { mat = new THREE.MeshStandardMaterial({ map: this.g.heroics?.globe?._texture?.() || null, roughness: 0.85, metalness: 0, emissive: 0xffc27a, emissiveIntensity: 1.4 }); this._nightLights(mat); }
      else mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, color: 0xffffff });
      const m = new THREE.Mesh(sphere, mat); m.userData.id = id; m.frustumCulled = false; S.add(m); this.meshes[id] = m;
      if (b.rings) { // a flat ring in the planet's equator; uv.x runs from the inner to the outer edge
        const [r0, r1] = b.rings, g = new THREE.RingGeometry(r0 / b.r, r1 / b.r, 192, 1), uv = g.attributes.uv, p = g.attributes.position;
        for (let i = 0; i < uv.count; i++) { const r = Math.hypot(p.getX(i), p.getY(i)) * b.r; uv.setXY(i, (r - r0) / (r1 - r0), 0.5); }
        g.rotateX(-Math.PI / 2);
        const ring = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: ringTexture(id, b.rings), transparent: true, side: THREE.DoubleSide, roughness: 1, metalness: 0, depthWrite: false }));
        m.add(ring); if (id === 'saturn') this.maps.loader.load('tex/saturn-ring.png', (t) => { t.colorSpace = THREE.SRGBColorSpace; ring.material.map?.dispose(); ring.material.map = t; ring.material.needsUpdate = true; }); // the real ring strip (Solar System Scope)
      }
    }
    const glow = (id, rgb, k, op) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(rgb), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op })); s.userData.k = k; s.userData.of = id; S.add(s); (this.glows ||= []).push(s); };
    glow('sun', '255,236,190', 6, 1); glow('earth', '120,170,255', 2.25, 0.35); glow('venus', '255,236,190', 2.2, 0.25); glow('titan', '230,160,80', 2.4, 0.35); glow('mars', '230,160,130', 2.1, 0.12);
    this.labels = document.createElement('div'); this.labels.id = 'mspace'; this.labels.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40;font:12px system-ui,sans-serif;color:#dfe8ff;display:none';
    document.body.append(this.labels); this.tags = {};
    { const c = document.createElement('div'); c.style.cssText = 'position:absolute;left:6px;bottom:3px;max-width:70vw;font-size:9px;opacity:.55'; c.textContent = MAP_CREDITS; this.labels.append(c); } // data credits stay visible in space
    for (const [id, b] of Object.entries(BODIES)) { const t = document.createElement('div'); t.style.cssText = 'position:absolute;white-space:nowrap;text-shadow:0 0 4px #000;transform:translate(8px,-50%)'; this.labels.append(t); this.tags[id] = t; }
    this.patch = this._patchMesh(); S.add(this.patch);
    this._paintLater();
  }

  /** City lights on Earth's night side, painted from where people really live (the place index with populations). */
  _nightLights(mat) {
    const W = LOW_POWER ? 1024 : 2048, H = W / 2, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
    for (const p of placeRows()) { const pop = p[5] || 0; if (pop < 15000) continue; const x = ((p[4] + 180) / 360) * W, y = ((90 - p[3]) / 180) * H, r = Math.min(9, 0.6 + Math.log10(pop / 10000) * (W / 1024) * 1.4), a = Math.min(0.9, 0.12 + Math.log10(pop / 10000) * 0.18); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,214,150,${a})`); gr.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; mat.emissiveMap = t; this.maps.loader.load('tex/earth-night.jpg', (n) => { n.colorSpace = THREE.SRGBColorSpace; n.anisotropy = 4; t.dispose(); mat.emissiveMap = n; mat.emissive.setHex(0xffe2b8); mat.emissiveIntensity = 2.1; mat.needsUpdate = true; }); /* the real lights, photographed from orbit; the painted ones stand in until they arrive */ this.uSun = { value: new THREE.Vector3(1, 0, 0) };
    mat.onBeforeCompile = (sh) => { sh.uniforms.uSunView = this.uSun; sh.fragmentShader = 'uniform vec3 uSunView;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= smoothstep(0.08, -0.18, dot(normalize(vNormal), uSunView)); // lights only where it is night'); };
  }

  /** Planet maps take a moment each: paint them one per frame after entering, nearest first. */
  _paintLater() { this._toPaint = Object.keys(BODIES).filter((id) => id !== 'sun' && id !== 'earth'); }

  _stars() { // 9000 stars, denser and brighter along the Milky Way (the galactic plane, north pole at RA 192.86°, Dec +27.13°)
    const N = LOW_POWER ? 4500 : 9000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), gp = poleVec([192.86, 27.13]);
    let rnd = 1; const r = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < N; i++) {
      let d; do { const z = r() * 2 - 1, t = r() * 6.283, s = Math.sqrt(1 - z * z); d = [s * Math.cos(t), s * Math.sin(t), z]; } while (i % 3 === 0 && Math.abs(dot(d, gp)) > 0.25 * r());
      pos.set(scale(d, 1e8), i * 3); const b = Math.pow(r(), 6) * 0.9 + 0.12, tint = r(); col.set([b * (0.85 + 0.15 * tint), b * 0.92, b * (1.05 - 0.2 * tint)], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false })); p.frustumCulled = false; p.renderOrder = -10; return p;
  }

  _patchMesh() { // close-up ground under your feet on rocky worlds: 24 km across, bent to the curve, with real-scale hills
    const g = new THREE.PlaneGeometry(24, 24, LOW_POWER ? 96 : 160, LOW_POWER ? 96 : 160); g.rotateX(-Math.PI / 2);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 })); m.visible = false; m.frustumCulled = false; return m;
  }

  jd() { return jdOf(this.g.clock?.utcMs ?? Date.now()); }

  /** Should we leave the atmosphere? Called each frame while flying on Earth. */
  shouldEnter(fs) { return !this.active && !this.g.heroics?.cat?.active && fs.mode === 'fly' && fs.y > ENTER_KM * 1000 && fs.vy > 0 && this.g.kits?.a?.move === 'fly'; }

  /** Leave Earth: the hero's place and velocity become a position and velocity around the planet. */
  enter() {
    const g = this.g, fs = g.fs, jd = this.jd(), ll = g.frame.toLL(fs.x, fs.z), E = enuAt(ll.lat, ll.lon, jd);
    this._build(); this.active = true; this.grounded = null; this.target = null;
    this.pos = geoToEci(ll.lat, ll.lon, fs.y / 1000, jd);
    this.vel = [0, 1, 2].map((k) => (E.e[k] * fs.vx - E.n[k] * fs.vz + E.u[k] * fs.vy) / 1000);
    this.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(...E.e), V(...E.u), V(...E.n.map((v) => -v))).transpose()); // east → +x, up → +y, north → −z, as on the ground
    this._home = { x: fs.x, z: fs.z }; fs.tier = 0; this._ref = null; this.labels.style.display = ''; // start at orbital speed; tiers 2–5 open up the solar system this._paintLater();
    this._setLayers(true); g.ui?.toast?.('You have left the atmosphere. M opens the solar system map: every planet is where it really is today.', 6);
    g.bus?.emit('space:enter', {});
  }

  /** Come back down: the position above the Earth becomes a place to arrive at. */
  exit() {
    const g = this.g, jd = this.jd(), geo = eciToGeo(this.pos, jd), E = enuAt(geo.lat, geo.lon, jd);
    this.active = false; this.labels.style.display = 'none'; this.patch.visible = false; this._setLayers(false); this._closePanel();
    g.teleport(geo.lat, geo.lon, Math.max(EXIT_KM - 50, geo.h) * 1000);
    const fs = g.fs, ve = dot(this.vel, E.e) * 1000, vn = dot(this.vel, E.n) * 1000, vu = dot(this.vel, E.u) * 1000, k = Math.min(1, 9000 / (Math.hypot(ve, vn, vu) || 1));
    Object.assign(fs, { vx: ve * k, vz: -vn * k, vy: Math.min(vu * k, -50), mode: 'fly' });
    g.ui?.toast?.(`Back over Earth: ${Math.abs(geo.lat).toFixed(1)}°${geo.lat >= 0 ? 'N' : 'S'}, ${Math.abs(geo.lon).toFixed(1)}°${geo.lon >= 0 ? 'E' : 'W'}`, 4);
    g.bus?.emit('space:exit', {});
  }

  /** The hero and lights are drawn on layer 1 on top of the solar system; everything else on Earth is hidden. */
  _setLayers(on) {
    const g = this.g; if (!this._layered) { this._layered = true; g.avatar?.root?.traverse((o) => o.layers.enable(1)); g.avatar?.capeMesh?.layers.enable(1); g.scene.traverse((o) => { if (o.isLight) o.layers.enable(1); }); }
    if (on) g.camera.layers.set(1); else g.camera.layers.set(0);
  }

  /** Movement in space (replaces the flight step). Speeds in km/s; the view frame keeps "up" sensible near worlds. */
  drive(dt, inp) {
    const g = this.g, fs = g.fs, a = g.aim, jd = this.jd(), P = this.P = this._pos(jd);
    { // look around: mouse, touch drag, turn keys (no auto-levelling out here: there is no level)
      const F = g.state.flags || {}, sens = 0.0022 * (Number.isFinite(F.sens) ? F.sens : 1), inv = F.invertY ? -1 : 1;
      a.turnV = (a.turnV || 0) + ((inp.turn || 0) * 2.1 - (a.turnV || 0)) * (1 - Math.exp(-(inp.turn ? 7 : 12) * dt));
      a.yaw += (inp.lookX || 0) * sens + a.turnV * dt * (Number.isFinite(F.turn) ? F.turn : 1); a.pitch = Math.max(-1.5, Math.min(1.5, a.pitch - (inp.lookY || 0) * sens * inv));
    }
    if (this.target && !inp.mouseMoved && !inp.turn) this._steer(dt, P); // the map's "fly to" points you at it
    let near = this._nearest(P);
    // move with the world you are near: it carries you along its orbit (and its spin, when you stand on it)
    // The world of the last frame carries you first: ask which is nearest only after that, or a world that moved on would leave you behind in mid-jump.
    const ref = this._ref; if (ref && P[ref.id] && (ref.s < 60 || near.id === ref.id && near.s < 60)) {
      this.pos = add(this.pos, sub(P[ref.id], ref.p));
      if (ref.low) { const c = P[ref.id], rel = V(...sub(this.pos, c)), m0 = this._bodyMatrix(ref.id, ref.jd), m1 = this._bodyMatrix(ref.id, jd); rel.applyMatrix4(m0.invert()).applyMatrix4(m1); this.pos = add(c, [rel.x, rel.y, rel.z]); } // on the ground, or in a jump just over it, you turn with the world (or swing round with a locked moon)
      near = this._nearest(P);
    }
    this._ref = { id: near.id, p: P[near.id].slice(), s: near.s, jd, low: this.grounded === near.id || near.d < BODIES[near.id].r + 0.2 };
    const b = BODIES[near.id], up = unit(sub(this.pos, P[near.id])), r = near.d;
    // keep "up" pointing away from the nearest world when close, so its surface is the floor
    if (r < b.r * 4) { const vu = V(...up).applyQuaternion(this.q), want = new THREE.Quaternion().setFromUnitVectors(vu, V(0, 1, 0)); this.q.premultiply(new THREE.Quaternion().slerp(want, Math.min(1, dt * (r < b.r * 1.5 ? 4 : 1)))); }
    const qi = this.q.clone().invert(), toEci = (v) => { const w = V(...v).applyQuaternion(qi); return [w.x, w.y, w.z]; };
    const cp = Math.cos(a.pitch), fwd = toEci([Math.sin(a.yaw) * cp, Math.sin(a.pitch), -Math.cos(a.yaw) * cp]), upE = toEci([0, 1, 0]), right = toEci([Math.cos(a.yaw), 0, Math.sin(a.yaw)]);
    if (inp.tier >= 0) fs.tier = inp.tier; if (inp.tierDelta) fs.tier = Math.max(0, Math.min(SPACE_TIERS.length - 1, fs.tier + inp.tierDelta));
    const alt = r - b.r - (ROCKY.has(near.id) ? surfaceHeight(near.id, this._bodyDir(near.id, up, jd)) : 0), lowSlow = Math.max(0.0012, Math.min(1, alt / (b.r * 0.5))); // near a surface the top speed eases down so you can land
    let cap = SPACE_TIERS[Math.min(fs.tier, 4)] * (inp.boost ? 3 : 1) * (g.kits?.skill?.('move') ?? 1) * (ROCKY.has(near.id) || near.id === 'sun' ? lowSlow : Math.max(lowSlow, 0.02));
    cap = Math.min(cap, Math.max(0.003, alt * 2.5)); // near any world you can't go faster than it takes to reach it in under half a second: no overshooting into the ground
    const want = add(add(scale(fwd, (inp.throttle || 0) * cap), scale(right, (inp.strafe || 0) * cap * 0.5)), scale(upE, (inp.lift || 0) * cap * 0.6));
    const thrusting = (inp.throttle || 0) || (inp.strafe || 0) || (inp.lift || 0), k = 1 - Math.exp(-(thrusting ? 2.2 : inp.brake ? 4 : 0.05) * dt);
    this.vel = add(this.vel, scale(sub(want, this.vel), k));
    if (r < b.r * 6 && near.id !== 'sun') this.vel = add(this.vel, scale(up, -b.g / 1000 * Math.pow(b.r / r, 2) * dt)); // the world's real gravity
    if (ROCKY.has(near.id) && near.id !== 'earth') { const most = Math.max(0.02, alt * 4), v = len(this.vel); if (v > most) this.vel = scale(this.vel, most / v); } // speed bleeds off with height, or you would touch down at orbital speed and skid straight back into space
    const wasGround = this.grounded;
    if (inp.jump && wasGround) this.vel = add(this.vel, scale(up, Math.sqrt(2 * 9.81 * 2.5) / 1000)); // the same push as a 2.5 m jump on Earth: about 15 m on the Moon, 6.6 m on Mars
    this.pos = add(this.pos, scale(this.vel, dt));
    // the ground: rocky worlds stop you at their hills; giants and the Sun have no surface
    const d2 = unit(sub(this.pos, P[near.id])), r2 = len(sub(this.pos, P[near.id])), floor = b.r + surfaceHeight(near.id, this._bodyDir(near.id, d2, jd)) + 0.001;
    this.grounded = null;
    if (ROCKY.has(near.id) && near.id !== 'earth' && (r2 < floor || (wasGround && !inp.jump && r2 < floor + 0.0008 && dot(this.vel, d2) < 0.002))) { // stay on the ground over small bumps
      this.pos = add(P[near.id], scale(d2, floor)); const vr = dot(this.vel, d2); if (vr < 0) this.vel = sub(this.vel, scale(d2, vr));
      this.vel = scale(this.vel, Math.exp(-6 * dt)); this.grounded = near.id;
    } else if (!ROCKY.has(near.id) && r2 < b.r * (near.id === 'sun' ? 1.6 : 1)) {
      this.pos = add(P[near.id], scale(d2, b.r * (near.id === 'sun' ? 1.6 : 1))); const vr = dot(this.vel, d2); if (vr < 0) this.vel = sub(this.vel, scale(d2, vr * 1.5));
      if (!this._warnT) { g.ui?.toast?.(near.id === 'sun' ? 'Too close to the Sun: even you can only take so much.' : `${b.name} has no surface: below the cloud tops the pressure and heat keep rising. You are pushed back up.`, 4); this._warnT = 6; }
    }
    this._warnT = Math.max(0, (this._warnT || 0) - dt);
    // the hero's pose: standing on a world, flying otherwise
    const vv = V(...this.vel).applyQuaternion(this.q), sp = len(this.vel) * 1000;
    Object.assign(fs, { x: this._home.x, z: this._home.z, y: 5000, vx: Math.max(-300, Math.min(300, vv.x * 1000)), vy: Math.max(-300, Math.min(300, vv.y * 1000)), vz: Math.max(-300, Math.min(300, vv.z * 1000)), hSpeed: Math.min(300, Math.hypot(vv.x, vv.z) * 1000), speed: sp, depth: 0 });
    fs.mode = this.grounded && !thrusting ? 'ground' : 'fly'; fs.grounded = !!this.grounded; fs.yaw = a.yaw;
    if (this.grounded && inp.throttle) fs.mode = 'ground';
    // sunlight: the Paragon charges faster near the Sun and slower far out (inverse square)
    const dSun = len(sub(this.pos, P.sun)) / AU; if (g.powers) g.powers.solarMul = Math.min(25, 1 / (dSun * dSun));
    this.near = near;
    if (near.id === 'earth' && r - b.r < EXIT_KM && dot(this.vel, up) < 0) this.exit();
  }

  _bodyDir(id, d, jd) { // a direction from a body's centre in its own spinning frame, so hills stay put as it turns
    const M = this._bodyMatrix(id, jd); const m = M.elements; return [m[0] * d[0] + m[1] * d[1] + m[2] * d[2], m[4] * d[0] + m[5] * d[1] + m[6] * d[2], m[8] * d[0] + m[9] * d[1] + m[10] * d[2]];
  }
  /** Rotation from a body's local frame (texture: +x longitude 0, +y north, −z longitude 90°E) to equatorial space. */
  /** Every body's position at a date, worked out once per date. */
  _pos(jd) { if (this._Pjd !== jd) { this._Pc = positions(jd); this._Pjd = jd; } return this._Pc; }
  _bodyMatrix(id, jd) {
    const b = BODIES[id], d = jd - 2451545;
    if (b.parent) { // a moon keeps one face (longitude 0) towards its planet: spin axis = orbit normal
      const Pm = this._pos(jd), pole = orbitPole(id) || poleVec(BODIES[b.parent].pole), toP = sub(Pm[b.parent], Pm[id]);
      const X = unit(sub(toP, scale(pole, dot(toP, pole)))), Y = cross(pole, X);
      return new THREE.Matrix4().makeBasis(V(...X), V(...pole), V(...Y.map((v) => -v)));
    }
    if (id === 'moon') { // Earth's Moon: same rule, around the Earth
      const toE = scale(moonGeo(jd), -1), pole = poleVec(b.pole), X = unit(sub(toE, scale(pole, dot(toE, pole)))), Y = cross(pole, X);
      return new THREE.Matrix4().makeBasis(V(...X), V(...pole), V(...Y.map((v) => -v)));
    }
    const pole = poleVec(b.pole || [0, 90]);
    let node = cross([0, 0, 1], pole); if (len(node) < 1e-6) node = [1, 0, 0]; node = unit(node); // the ascending node of the body's equator on the celestial equator, where IAU W is measured from
    const W = id === 'earth' ? gmst(jd) : b.W ? ((b.W[0] + b.W[1] * d) % 360) * Math.PI / 180 : (d * 24 / (b.rot || 24)) * 2 * Math.PI, q2 = cross(pole, node);
    const X = add(scale(node, Math.cos(W)), scale(q2, Math.sin(W))), Y = cross(pole, X);
    return new THREE.Matrix4().makeBasis(V(...X), V(...pole), V(...Y.map((v) => -v)));
  }

  _nearest(P) { let best = { id: 'earth', d: Infinity, s: Infinity }; for (const id of Object.keys(BODIES)) { const d = len(sub(this.pos, P[id])), s = d / BODIES[id].r; if (s < best.s) best = { id, d, s }; } return best; }

  _steer(dt, P) {
    const t = P[this.target]; if (!t) return; const qd = V(...unit(sub(t, this.pos))).applyQuaternion(this.q), a = this.g.aim;
    const yaw = Math.atan2(qd.x, -qd.z), pitch = Math.asin(Math.max(-1, Math.min(1, qd.y))), k = Math.min(1, dt * 2.5);
    a.yaw += Math.atan2(Math.sin(yaw - a.yaw), Math.cos(yaw - a.yaw)) * k; a.pitch += (Math.max(-1.35, Math.min(1.35, pitch)) - a.pitch) * k;
    const d = len(sub(t, this.pos)), R = BODIES[this.target].r; if (d < R * 3) { this.target = null; this.g.ui?.toast?.(`Arriving at ${BODIES[this.closeTo || this._lastTarget]?.name || 'your destination'}`, 3); }
  }

  /** Per frame, after the chase camera: place every world around the hero and draw. */
  render() {
    const g = this.g, R = g.renderer, jd = this.jd(), P = this._pos(jd), cam = g.camera;
    this.cam.aspect = cam.aspect; this.cam.fov = cam.fov; this.cam.updateProjectionMatrix();
    const off = V().subVectors(cam.position, V(g.fs.x, g.fs.y, g.fs.z)).multiplyScalar(0.001); // the chase camera's offset, metres → km
    this.cam.position.copy(off); this.cam.quaternion.copy(cam.quaternion);
    const place = (id) => { const p = sub(P[id], this.pos); return V(...p).applyQuaternion(this.q); };
    for (const [id, m] of Object.entries(this.meshes)) {
      const b = BODIES[id], p = place(id); m.position.copy(p); m.scale.setScalar(b.r);
      m.quaternion.copy(this.q).multiply(new THREE.Quaternion().setFromRotationMatrix(this._bodyMatrix(id, jd)));
    }
    for (const s of this.glows) { const m = this.meshes[s.userData.of]; s.position.copy(m.position); s.scale.setScalar(BODIES[s.userData.of].r * s.userData.k); }
    const sunV = place('sun'); this.sunLight.position.copy(sunV.clone().normalize().multiplyScalar(1e6)); this.sunLight.target.position.set(0, 0, 0);
    this.cam.updateMatrixWorld(); if (this.uSun) this.uSun.value.copy(sunV).normalize().transformDirection(this.cam.matrixWorldInverse.copy(this.cam.matrixWorld).invert());
    this.stars.quaternion.copy(this.q); this.stars.position.copy(this.cam.position);
    if (this._toPaint?.length) { // one map per frame, nearest first
      this._toPaint.sort((a, b) => len(sub(P[a], this.pos)) - len(sub(P[b], this.pos)));
      const id = this._toPaint.shift(), m = this.meshes[id]; if (m && !m.material.map) this.maps.small(id, m, () => bodyTexture(id, this.px));
    }
    { // the world filling the view gets its sharp map
      let best = null, bs = 0; for (const [id, m] of Object.entries(this.meshes)) { if (id === 'sun' || id === 'earth') continue; const s = BODIES[id].r / Math.max(1e-6, m.position.length()); if (s > bs) { bs = s; best = id; } }
      if (best && bs > 0.12) this.maps.sharpen(best, this.meshes[best], (old) => this.maps.small(old, this.meshes[old], () => bodyTexture(old, this.px)));
    }
    this._updatePatch(jd, P);
    this._labels(P);
    // draw: the solar system first, then the hero on top (its own depth)
    const keep = R.autoClear; R.screen?.begin(); R.autoClear = true; R.render(this.scene, this.cam); R.autoClear = false; R.clearDepth();
    const sun = g.sky?.sun, sp = sun?.position.clone(); if (sun) sun.position.copy(sunV.normalize().multiplyScalar(5000)).add(V(g.fs.x, g.fs.y, g.fs.z));
    R.render(g.scene, cam); if (sun) sun.position.copy(sp); R.autoClear = keep; R.screen?.end();
  }

  _updatePatch(jd, P) {
    const id = this.near?.id, b = BODIES[id], m = this.patch;
    if (!id || !ROCKY.has(id) || id === 'earth' || this.near.d - b.r > 60) { m.visible = false; return; }
    const centre = P[id], d = unit(sub(this.pos, centre)), Mi = this._bodyMatrix(id, jd), pos = m.geometry.attributes.position, col = m.geometry.attributes.color;
    if (!m.userData.at || len(sub(d, m.userData.at)) * b.r > 4 || m.userData.id !== id) { // rebuild the ground around a new centre
      m.userData.at = d; m.userData.id = id;
      const ref = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], e = unit(cross(ref, d)), n = cross(d, e); m.userData.basis = { e, n, d };
      const base = this.meshes[id].material.map ? null : [128, 128, 128];
      for (let i = 0; i < pos.count; i++) {
        const gx = pos.getX(i), gz = pos.getZ(i), dir = unit(add(add(scale(d, b.r), scale(e, gx)), scale(n, -gz))), h = surfaceHeight(id, this._bodyDirM(Mi, dir));
        const pt = add(centre, scale(dir, b.r + h)), rel = sub(pt, add(centre, scale(d, b.r)));
        pos.setXYZ(i, dot(rel, e), dot(rel, d), -dot(rel, n));
        const ll = this._latLon(this._bodyDirM(Mi, dir)), c = colorAt(id, ll), shade = 0.8 + h * 0.06;
        col.setXYZ(i, (c[0] / 255) * shade, (c[1] / 255) * shade, (c[2] / 255) * shade);
      }
      pos.needsUpdate = true; col.needsUpdate = true; m.geometry.computeVertexNormals();
    }
    const B = m.userData.basis, anchor = add(centre, scale(B.d, b.r)), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(...B.e), V(...B.d), V(...B.n.map((v) => -v))));
    m.position.copy(V(...sub(anchor, this.pos)).applyQuaternion(this.q)); m.quaternion.copy(this.q).multiply(q); m.visible = true;
  }
  _bodyDirM(M, d) { const m = M.elements; return [m[0] * d[0] + m[1] * d[1] + m[2] * d[2], m[4] * d[0] + m[5] * d[1] + m[6] * d[2], m[8] * d[0] + m[9] * d[1] + m[10] * d[2]]; }
  _latLon(local) { return { lat: Math.asin(Math.max(-1, Math.min(1, local[1]))) * 180 / Math.PI, lon: Math.atan2(-local[2], local[0]) * 180 / Math.PI }; }

  _labels(P) {
    const W = innerWidth, H = innerHeight, v = new THREE.Vector3();
    for (const [id, t] of Object.entries(this.tags)) {
      const d = len(sub(P[id], this.pos)), b = BODIES[id]; v.copy(this.meshes[id].position).project(this.cam);
      const big = (b.r / d) * H > 60, hidden = behind(this.cam, v) || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1 || (b.parent && d > BODIES[b.parent].r * 400 && id !== 'moon') || big;
      if (hidden) { if (t.style.display !== 'none') t.style.display = 'none'; continue; }
      t.style.display = ''; t.style.left = `${((v.x + 1) / 2) * W}px`; t.style.top = `${((1 - v.y) / 2) * H}px`;
      const txt = `• ${b.name}  ${distWords(d - b.r)}${this.target === id ? '  ◂ destination' : ''}`; if (t.textContent !== txt) t.textContent = txt;
    }
  }

  /** The Arcanist and Blink can't fly to orbit fast: they open a way straight up. */
  portalUp() { const g = this.g, fs = g.fs, a = g.kits?.a; if (this.active || !a?.space?.can) return false; const cost = a.id === 'blink' ? 60 : a.id === 'arcanist' ? 45 : 0; if (g.state.hero.energy < cost) { g.ui?.toast?.(`That takes ${cost} ${a.resource.name.toLowerCase()}: you have ${Math.round(g.state.hero.energy)}`, 3); return false; } g.state.hero.energy -= cost; if (a.id === 'blink') g.kits?.scars?.open([fs.x, fs.y, fs.z], [0, 1, 0], 2); fs.y = (ENTER_KM + 20) * 1000; fs.vy = 50; fs.vx = fs.vz = 0; fs.mode = 'fly'; this.enter(); this.vel = [0, 0, 0]; }

  /** The solar system map: every world with its distance and the time to get there at your speed. */
  togglePanel() { if (this.panel?.style.display === 'block') return this._closePanel(); this._openPanel(); }
  _closePanel() { if (this.panel) this.panel.style.display = 'none'; }
  _openPanel() {
    const g = this.g, P = positions(this.jd()), kit = g.kits?.a, porter = kit && (kit.id === 'arcanist' || kit.id === 'blink');
    if (!this.panel) { this.panel = document.createElement('div'); this.panel.dataset.ui = '1'; this.panel.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,94vw);max-height:84vh;overflow:auto;background:rgba(6,10,22,.94);border:1px solid #2b3d66;border-radius:14px;padding:16px 18px;z-index:85;color:#e4ecff;font:14px/1.4 system-ui,sans-serif'; document.body.append(this.panel); }
    const sp = SPACE_TIERS[Math.min(g.fs.tier, 4)] * (g.kits?.skill?.('move') ?? 1), time = (s) => s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : s < 172800 ? `${(s / 3600).toFixed(1)} h` : `${Math.round(s / 86400)} days`;
    const rows = Object.entries(BODIES).filter(([id]) => id !== 'sun' || true).map(([id, b]) => ({ id, b, d: len(sub(P[id], this.pos)) - b.r })).sort((x, y) => x.d - y.d);
    this.panel.innerHTML = `<b style="font-size:17px">Solar system</b> <span style="opacity:.7">· real positions for ${new Date(this.g.clock?.utcMs ?? Date.now()).toUTCString().slice(0, 16)}</span><div style="opacity:.75;margin:4px 0 10px;font-size:12.5px">At your speed tier (${spaceSpeedWords(sp)}). Speed tiers 4 and 5 are faster than light, which nothing real can do; light itself takes ${time(len(sub(P.sun, this.pos)) / C_KMS)} to reach you from the Sun.</div>`
      + rows.map(({ id, b, d }) => `<div style="display:flex;align-items:center;gap:8px;padding:7px 0;border-top:1px solid #1d2a48"><div style="flex:1"><b>${b.name}</b><span style="opacity:.7"> · ${distWords(d)} · ${time(d / sp)}</span><div style="opacity:.6;font-size:12px">${b.r.toLocaleString('en-US')} km radius · gravity ${b.g} m/s²${ROCKY.has(id) ? ' · you can land' : id === 'sun' ? '' : ' · no surface'}</div></div>${id === 'sun' && false ? '' : `<button data-go="${id}" style="font:inherit;background:#1a2640;color:#e8f0ff;border:1px solid #38507f;border-radius:8px;padding:6px 10px">${porter ? (kit.id === 'arcanist' ? 'Portal there' : 'Blink there') : 'Fly to'}</button>`}</div>`).join('')
      + '<div style="margin-top:12px;text-align:right"><button data-close style="font:inherit;background:#1a2640;color:#e8f0ff;border:1px solid #38507f;border-radius:8px;padding:6px 12px">Close (M)</button></div>';
    this.panel.querySelectorAll('[data-go]').forEach((el) => el.onclick = () => { this.goTo(el.dataset.go, porter); this._closePanel(); });
    this.panel.querySelector('[data-close]').onclick = () => this._closePanel();
    this.panel.style.display = 'block';
  }

  /** Head for a world: fliers are pointed at it; the Arcanist and Blink arrive straight away, a few radii out. */
  goTo(id, porter = false) {
    const P = positions(this.jd()), b = BODIES[id]; this._lastTarget = id; this.closeTo = id;
    if (porter) { const d = unit(sub(this.pos, P[id])); this.pos = add(P[id], scale(d, b.r * 2.5 + 2)); this.vel = [0, 0, 0]; this._ref = null; this.target = null; this.g.fx?.emit('magic', [this.g.fs.x, this.g.fs.y, this.g.fs.z], 40, [0, 3, 0], 3); this.g.ui?.toast?.(`You step out beside ${b.name}.`, 3); }
    else { this.target = id; this.g.ui?.toast?.(`Heading for ${b.name}: hold forward. Speed tiers 1–5 (4 and 5 are faster than light).`, 4); }
  }
}

let MAPS = null;
const colorAt = (id, ll) => { try { return MAPS?.colorAt(id, ll.lat, ll.lon) || COL(id, ll.lat, ll.lon); } catch { return [128, 128, 128]; } };
import { colorOf as COL } from './textures.js';
