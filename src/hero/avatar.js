// The hero's body: a cel-shaded original character built from primitives, plus a verlet-simulated cape.
// Local model frame: origin at the hero's centre (feet at y = -1.0), front faces -z, up is +y.
import * as THREE from 'three';
import { HERO } from '../config/hero.js';

function toonGradient() {
  const t = new THREE.DataTexture(new Uint8Array([70, 150, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}

function star4(r, inner) {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? inner : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
  s.closePath();
  return new THREE.ShapeGeometry(s);
}

export class Avatar {
  /** scene: THREE.Scene. groundAt(x,z) keeps the cape off the street. */
  constructor(scene, groundAt) {
    this.groundAt = groundAt;
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ'; // yaw, then pitch
    this.bank = new THREE.Group(); this.root.add(this.bank);        // roll about the body axis
    this.gradient = toonGradient();
    this.mats = new Map(); // costume colour → its materials, so the hero can change into civilian clothes
    const toon = (c) => { const m = new THREE.MeshToonMaterial({ color: c, gradientMap: this.gradient }); if (!this.mats.has(c)) this.mats.set(c, []); this.mats.get(c).push(m); return m; };
    this.outlineMat = new THREE.MeshBasicMaterial({ color: 0x07090f, side: THREE.BackSide });
    const part = (geo, color, x, y, z, parent = this.bank, outline = 1.07) => {
      const m = new THREE.Mesh(geo, toon(color)); m.position.set(x, y, z); parent.add(m);
      if (outline) { const o = new THREE.Mesh(geo, this.outlineMat); o.scale.setScalar(outline); m.add(o); }
      return m;
    };
    const cap = (r, len) => new THREE.CapsuleGeometry(r, len, 4, 12);
    const blob = (r, sx, sy, sz) => { const g = new THREE.SphereGeometry(r, 18, 14); g.scale(sx, sy, sz); return g; };
    // heroic proportions, about 1.9 m: broad chest and shoulders, narrow waist, real neck, jaw and hair
    part(blob(1, 0.2, 0.15, 0.15), HERO.suit, 0, -0.05, 0);                          // pelvis
    part(cap(0.165, 0.18), HERO.suit, 0, 0.14, 0).scale.set(1.05, 1, 0.92);           // waist
    part(blob(1, 0.31, 0.22, 0.19), HERO.suit, 0, 0.42, 0.01);                        // chest
    for (const sx of [-1, 1]) part(blob(0.11, 1, 0.9, 1), HERO.suit, sx * 0.31, 0.53, 0.01); // shoulders
    part(new THREE.TorusGeometry(0.19, 0.035, 6, 20), HERO.accent, 0, 0.0, 0).rotation.x = Math.PI / 2; // belt
    part(new THREE.CylinderGeometry(0.068, 0.078, 0.14, 12), HERO.skin, 0, 0.66, 0.0, this.bank, 0); // neck
    part(blob(0.125, 1, 1.15, 1.08), HERO.skin, 0, 0.82, -0.005);                     // head
    part(blob(0.1, 1, 0.55, 0.95), HERO.skin, 0, 0.735, -0.025, this.bank, 0);        // jaw
    const hair = part(blob(0.133, 1, 0.9, 1.1), HERO.hair, 0, 0.865, 0.02, this.bank, 0); hair.scale.y = 0.75;
    const fringe = part(blob(0.05, 1.4, 0.7, 1), HERO.hair, 0.02, 0.93, -0.09, this.bank, 0);        // front of the hair
    this.hairParts = [hair, fringe]; this._parts = { part, blob, cap, toon };
    const emblem = new THREE.Mesh(star4(0.12, 0.042), new THREE.MeshBasicMaterial({ color: HERO.accent, side: THREE.DoubleSide }));
    emblem.position.set(0, 0.44, -0.2); emblem.rotation.y = Math.PI; this.bank.add(emblem); this.emblem = emblem;
    const mkArm = (sx) => { // shoulder pivot -> upper arm -> elbow pivot -> forearm and glove
      const piv = new THREE.Group(); piv.position.set(sx * 0.34, 0.53, 0.01); this.bank.add(piv);
      part(cap(0.078, 0.22), HERO.suit, 0, -0.16, 0, piv);
      const elbow = new THREE.Group(); elbow.position.set(0, -0.32, 0); piv.add(elbow);
      part(cap(0.066, 0.2), HERO.suit, 0, -0.14, 0, elbow);
      part(blob(0.072, 1, 1.15, 0.95), HERO.boots, 0, -0.3, 0, elbow);              // glove
      piv.userData.elbow = elbow; return piv;
    };
    const mkLeg = (sx) => { // hip pivot -> thigh -> knee pivot -> shin and boot
      const piv = new THREE.Group(); piv.position.set(sx * 0.11, -0.08, 0); this.bank.add(piv);
      part(cap(0.1, 0.28), HERO.suit, 0, -0.2, 0, piv);
      const knee = new THREE.Group(); knee.position.set(0, -0.42, 0); piv.add(knee);
      part(cap(0.078, 0.24), HERO.suit, 0, -0.16, 0, knee);
      part(new THREE.CylinderGeometry(0.088, 0.1, 0.24, 12), HERO.boots, 0, -0.33, 0, knee);
      const foot = part(blob(0.08, 1, 0.55, 1.7), HERO.boots, 0, -0.46, -0.06, knee); foot.rotation.x = 0.05;
      piv.userData.knee = knee; return piv;
    };
    this.armL = mkArm(-1); this.armR = mkArm(1); this.legL = mkLeg(-1); this.legR = mkLeg(1);
    this.root.traverse((o) => { if (o.isMesh && o.material !== this.outlineMat) o.castShadow = true; });
    scene.add(this.root);
    this._fly = 0; this._phase = 0; this._swim=0;this._kick=0;this._swimPitch=0;
    this._initCape(scene);
  }

  // ---- cape: cloth. ROWS x COLS particles (about 0.6 kg in all), top row pinned behind the shoulders, flaring toward the hem.
  // Structural, shear and bending links; aerodynamic drag on each patch from the hero's motion plus the real wind
  // (force grows with airspeed squared along the cloth normal, which is what makes it billow and flap); collides with the body.
  // Real cloth hardly stretches: after each solve no link may exceed 110% of its length (enforced from the shoulders down).
  _initCape(scene) {
    const ROWS = 14, COLS = 9, N = ROWS * COLS;
    this.cape = { ROWS, COLS, seg: 0.1, top: 0.52, hem: 1.02, p: new Float32Array(N * 3), q: new Float32Array(N * 3), n: new Float32Array(N * 3), ready: false, acc: 0, links: [] };
    const C = this.cape, rowW = (r) => C.top + (C.hem - C.top) * (r / (ROWS - 1)), id = (r, c) => r * COLS + c;
    const restBetween = (r1, c1, r2, c2) => { const x1 = (c1 / (COLS - 1) - 0.5) * rowW(r1), x2 = (c2 / (COLS - 1) - 0.5) * rowW(r2); return Math.hypot(x2 - x1, (r2 - r1) * C.seg); };
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (c < COLS - 1) C.links.push([id(r, c), id(r, c + 1), restBetween(r, c, r, c + 1), 1]);
      if (r < ROWS - 1) C.links.push([id(r, c), id(r + 1, c), restBetween(r, c, r + 1, c), 1]);
      if (r < ROWS - 1 && c < COLS - 1) { C.links.push([id(r, c), id(r + 1, c + 1), restBetween(r, c, r + 1, c + 1), 0.6]); C.links.push([id(r, c + 1), id(r + 1, c), restBetween(r, c + 1, r + 1, c), 0.6]); }
      if (c < COLS - 2) C.links.push([id(r, c), id(r, c + 2), restBetween(r, c, r, c + 2), 0.05]); // soft across: the edges fall over the sides instead of lying like a board
      if (r < ROWS - 2) C.links.push([id(r, c), id(r + 2, c), restBetween(r, c, r + 2, c), 0.12]);
    }
    C.area = (((C.top + C.hem) / 2) * (ROWS - 1) * C.seg) / N; C.mass = 1.4 / N; // m2 and kg per particle: heavy wool, ~1.4 kg
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const idx = [];
    for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS - 1; c++) { const a = id(r, c), b = a + 1, d = a + COLS, e = d + 1; idx.push(a, d, b, b, d, e); }
    geo.setIndex(idx);
    const base = new THREE.Color(HERO.cape), trim = new THREE.Color(HERO.capeTrim), col = geo.attributes.color;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const t = r >= ROWS - 2 ? trim : base; const k = 1 - (r / ROWS) * 0.18; col.setXYZ(id(r, c), t.r * k, t.g * k, t.b * k); }
    // smooth cloth shading (not the body's cel bands), so folds and the curve over the back read as fabric
    this.capeMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }));
    this.capeMesh.frustumCulled = false; this.capeMesh.castShadow = true;
    scene.add(this.capeMesh);
  }

  /** Forget the cape's history (teleports, frame re-anchors). */
  reset() { this.cape.ready = false;this._swim=0;this._kick=0;this._swimPitch=0; }

  /** body: world-space collision spheres [[x,y,z,r], ...]; wind: real wind [x,z] m/s. */
  _stepCape(dt, s, anchorL, anchorR, body, wind) {
    const C = this.cape, { ROWS, COLS, seg, p, q } = C, N = ROWS * COLS;
    if (!C.ready) { // hang straight down from the shoulders, behind the body
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const t = c / (COLS - 1), i = (r * COLS + c) * 3;
        p[i] = anchorL[0] + (anchorR[0] - anchorL[0]) * t; p[i + 1] = anchorL[1] - r * seg; p[i + 2] = anchorL[2] + (anchorR[2] - anchorL[2]) * t;
        q[i] = p[i]; q[i + 1] = p[i + 1]; q[i + 2] = p[i + 2];
      }
      C.ready = true; C.acc = 0; C.prev = null;
    }
    const H=1/90, wet=this._swim??0, RHO=1.2+wet*3.5, CD=1.2,m=C.mass,A=C.area;
    // carry the cloth with the body (simulate in the hero's moving frame): shift every particle by the anchors' motion
    const mx = (anchorL[0] + anchorR[0]) / 2, my = (anchorL[1] + anchorR[1]) / 2, mz = (anchorL[2] + anchorR[2]) / 2;
    if (C.prev) { const dx = mx - C.prev[0], dy = my - C.prev[1], dz = mz - C.prev[2]; if (Math.hypot(dx, dy, dz) < 500) for (let i = 0; i < N * 3; i += 3) { p[i] += dx; p[i + 1] += dy; p[i + 2] += dz; q[i] += dx; q[i + 1] += dy; q[i + 2] += dz; } }
    C.prev = [mx, my, mz];
    C.acc = Math.min(C.acc + dt, 4 * H);
    // air the cloth feels: the real wind minus the hero's own motion, capped (past ~90 m/s it is just a streaming flag either way)
    const pin = (c) => { const t = c / (COLS - 1), i = c * 3; p[i] = q[i] = anchorL[0] + (anchorR[0] - anchorL[0]) * t; p[i + 1] = q[i + 1] = anchorL[1] + (anchorR[1] - anchorL[1]) * t; p[i + 2] = q[i + 2] = anchorL[2] + (anchorR[2] - anchorL[2]) * t; };
    const nrm = this.capeMesh.geometry.attributes.normal?.array;
    while (C.acc >= H) {
      C.acc -= H;
      const t = performance.now() * 0.001;
      for (let k = COLS; k < N; k++) {
        const i = k * 3, r = (k / COLS) | 0;
        // particle velocity (m/s) and air relative to it
        const vx = (p[i] - q[i]) / H, vy = (p[i + 1] - q[i + 1]) / H, vz = (p[i + 2] - q[i + 2]) / H;
        let rx = (wind?.[0] || 0)*(1-wet*.86) - s.vx - vx, ry = -s.vy - vy, rz = (wind?.[1] || 0)*(1-wet*.86) - s.vz - vz; // the real wind, minus the hero's speed, minus this patch's own motion
        const limit=90-70*wet,rl0 = Math.hypot(rx, ry, rz); if (rl0 > limit) { const c = limit / rl0; rx *= c; ry *= c; rz *= c; } // past ~90 m/s it just streams
        // pressure on the cloth: along its normal, 1/2 rho Cd A (v.n)|v.n|; a little skin friction along it
        let fx = 0, fy = 0, fz = 0;
        if (nrm) { const nx = nrm[i], ny = nrm[i + 1], nz = nrm[i + 2], vn = rx * nx + ry * ny + rz * nz, f = 0.5 * RHO * CD * A * vn * Math.abs(vn); fx = nx * f; fy = ny * f; fz = nz * f; }
        const rl = Math.hypot(rx, ry, rz), skin = 0.5 * RHO * 0.05 * A * rl; fx += rx * skin; fy += ry * skin; fz += rz * skin;
        // vortex shedding: the flapping a real cape does, faster and stronger with speed, larger toward the hem
        const fl = Math.min(1, rl / 25) * (r / ROWS)*(1-.73*wet), w = 6 + Math.min(rl, 60) * (0.35-.24*wet), fx2 = Math.sin(t * w + r * 0.7 + (k % COLS) * 0.45) * fl * 0.9;
        const ox = vx * H * (.992-.087*wet), oy = vy * H * (.992-.087*wet), oz = vz * H * (.992-.087*wet);
        q[i] = p[i]; q[i + 1] = p[i + 1]; q[i + 2] = p[i + 2];
        p[i] += ox + (fx / m) * H * H; p[i + 1] += oy + (fy / m - 9.81 + wet*8.8) * H * H + fx2 * H * H * 9.81 * 0.5; p[i + 2] += oz + (fz / m) * H * H;
      }
      for (let it = 0; it < 4; it++) {
        for (let c = 0; c < COLS; c++) pin(c);
        for (const [a, b, len, stiff] of C.links) {
          const ia = a * 3, ib = b * 3; let dx = p[ib] - p[ia], dy = p[ib + 1] - p[ia + 1], dz = p[ib + 2] - p[ia + 2];
          const d = Math.hypot(dx, dy, dz) || 1e-6, k = ((d - len) / d) * stiff * 0.5; dx *= k; dy *= k; dz *= k;
          const wa = a < COLS ? 0 : 1, wb = b < COLS ? 0 : 1, sw = wa + wb || 1;
          p[ia] += (dx * wa * 2) / sw; p[ia + 1] += (dy * wa * 2) / sw; p[ia + 2] += (dz * wa * 2) / sw; p[ib] -= (dx * wb * 2) / sw; p[ib + 1] -= (dy * wb * 2) / sw; p[ib + 2] -= (dz * wb * 2) / sw;
        }
        for (let k = COLS; k < N; k++) { // the body: the cape slides over back, hips and legs instead of through them
          const i = k * 3;
          for (const [bx, by, bz, br] of body) { const dx = p[i] - bx, dy = p[i + 1] - by, dz = p[i + 2] - bz, d = Math.hypot(dx, dy, dz); if (d < br && d > 1e-6) { const f = br / d; p[i] = bx + dx * f; p[i + 1] = by + dy * f; p[i + 2] = bz + dz * f; } }
        }
      }
      for (let c = 0; c < COLS; c++) pin(c);
      for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) { // strain limit, top down: move the lower particle (and its history, so no energy is added)
        const a = ((r - 1) * COLS + c) * 3, b = (r * COLS + c) * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.hypot(dx, dy, dz), mx2 = seg * 1.1;
        if (d > mx2) { const f = mx2 / d, nx = p[a] + dx * f, ny = p[a + 1] + dy * f, nz = p[a + 2] + dz * f; q[b] += nx - p[b]; q[b + 1] += ny - p[b + 1]; q[b + 2] += nz - p[b + 2]; p[b] = nx; p[b + 1] = ny; p[b + 2] = nz; }
      }
    }
    const pos = this.capeMesh.geometry.attributes.position.array, bs = this.buildings;
    for (let k = 0; k < N; k++) {
      const i=k*3,gy=(s.wetColumn&&wet>.12?s.wetColumn.bed:this.groundAt(p[i],p[i+2]))+.03;
      if (bs && k >= COLS && bs.containsAt(p[i], p[i + 1], p[i + 2]) >= 0) { p[i] = q[i]; p[i + 1] = q[i + 1]; p[i + 2] = q[i + 2]; } // walls and roofs push the cloth back out
      if (p[i + 1] < gy) { p[i + 1] = gy; q[i] += (p[i] - q[i]) * 0.5; q[i + 1] = gy; q[i + 2] += (p[i + 2] - q[i + 2]) * 0.5; } // drags on the ground with friction
      pos[i] = p[i]; pos[i + 1] = p[i + 1]; pos[i + 2] = p[i + 2];
    }
    this.capeMesh.geometry.attributes.position.needsUpdate = true;
    this.capeMesh.geometry.computeVertexNormals();
  }

  /** s: flight state {x,y,z,vx,vy,vz,yaw,pitch,roll,mode,grounded,hSpeed}. */
  /** Civilian clothes: jacket and jeans instead of the suit, no emblem, no cape. */
  setCivilian(on) {
    if (this.civilian === on) return; this.civilian = on;
    const L = this.look || {}, swap = (from, now, to) => { for (const m of this.mats.get(from) || []) m.color.setHex(on ? to : now); };
    swap(HERO.suit, L.suit ?? HERO.suit, 0x3b4656); swap(HERO.boots, L.boots ?? HERO.boots, 0x6b4a33); swap(HERO.accent, L.accent ?? HERO.accent, 0xe8e2d6);
    if (this.emblem) this.emblem.visible = !on; if (this.capeMesh) this.capeMesh.visible = !on && L.cape !== false;
  }

  /** The created character's colours, size and cape (hero/archetypes.js). Materials are found by the default colour they were built with. */
  setLook(ch, a) {
    const c = ch.colors, dark = (v) => { const k = new THREE.Color(v).multiplyScalar(0.45); return k.getHex(); };
    this.look = { suit: c.suit, accent: c.accent, boots: dark(c.suit), cape: ch.cape };
    const set = (from, to) => { for (const m of this.mats.get(from) || []) m.color.setHex(to); };
    set(HERO.suit, c.suit); set(HERO.accent, c.accent); set(HERO.boots, this.look.boots); set(HERO.skin, ch.skin ?? HERO.skin); set(HERO.hair, ch.hair ?? HERO.hair);
    const w = { slim: 0.88, athletic: 1, heavy: 1.16 }[ch.build] || 1; this.bank.scale.set(w, 1, w * (ch.build === 'heavy' ? 1.08 : 1)); // body build
    if (this.emblem) this.emblem.material.color.setHex(c.accent);
    if (this.capeMesh) { // the cape's vertex colours are the default cream; tint by the ratio so shading and trim survive
      this.capeMesh.visible = ch.cape && !this.civilian;
      const base = new THREE.Color(HERO.cape), want = new THREE.Color(c.cape);
      this.capeMesh.material.color.setRGB(want.r / Math.max(0.05, base.r), want.g / Math.max(0.05, base.g), want.b / Math.max(0.05, base.b));
    }
    this.kitScale = (a?.scale || 1) * (ch.height || 1);
    this._lookColors = c; this._gear(a?.style, c);
  }

  /** Costume pieces that make a hero type read at a glance: armour plates, ice crystals, storm spikes, orbiting gravity stones. */
  _gear(style, c) {
    if (this.gear) { this.bank.remove(this.gear); this.gear.traverse((o) => { o.geometry?.dispose?.(); }); this.gear = null; } this.orbs = null; this.aura = null; this.wings = null; this.tail = null; this.smoke = false;
    for (const h of this.hairParts || []) h.visible = style !== 'armored';
    if (!this._parts || !['armored', 'skater', 'storm', 'gravity', 'ki', 'beast', 'phantom', 'vigilante', 'sylvan', 'shade', 'sonic', 'shrinker'].includes(style)) return;
    const G = this.gear = new THREE.Group(); this.bank.add(G);
    const toon = (col) => new THREE.MeshToonMaterial({ color: col, gradientMap: this.gradient }), glow = (col) => new THREE.MeshBasicMaterial({ color: col });
    const add = (geo, mat, x, y, z, outline = 1.06) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; G.add(m); if (outline) { const o = new THREE.Mesh(geo, this.outlineMat); o.scale.setScalar(outline); m.add(o); } return m; };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    if (style === 'armored') { // a full suit: helmet with a lit visor slit, chest plate, big shoulder plates, gauntlets
      const plate = toon(c.suit), trim = toon(c.trim ?? 0x2a2f36);
      add(new THREE.SphereGeometry(0.15, 18, 14), plate, 0, 0.83, -0.005).scale.set(1, 1.12, 1.1);
      add(box(0.2, 0.035, 0.05), glow(c.accent), 0, 0.84, -0.145, 0); // visor slit
      add(box(0.5, 0.34, 0.12), plate, 0, 0.43, -0.13).rotation.x = 0.05;
      for (const sx of [-1, 1]) { add(box(0.2, 0.09, 0.26), trim, sx * 0.34, 0.6, 0.01).rotation.z = sx * -0.25; add(box(0.03, 0.12, 0.03), glow(c.accent), sx * 0.12, 0.45, -0.2, 0); }
      add(box(0.36, 0.08, 0.26), trim, 0, 0.02, 0); // armoured belt
    } else if (style === 'skater') { // a crown of ice crystals and frost at the shoulders
      const ice = new THREE.MeshToonMaterial({ color: 0xd6f4ff, gradientMap: this.gradient, emissive: 0x3a7fa8, emissiveIntensity: 0.4 });
      for (let k = -2; k <= 2; k++) add(new THREE.ConeGeometry(0.025, 0.12 + (2 - Math.abs(k)) * 0.04, 5), ice, k * 0.05, 0.98 + (2 - Math.abs(k)) * 0.015, -0.07 + Math.abs(k) * 0.02, 0).rotation.z = -k * 0.25;
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) add(new THREE.ConeGeometry(0.03, 0.14, 5), ice, sx * (0.3 + k * 0.04), 0.62 + k * 0.03, 0.02, 0).rotation.z = sx * (-0.6 - k * 0.3);
    } else if (style === 'storm') { // hair standing on end with static, a bolt on each forearm
      const hair = toon(0xf2f6ff);
      for (let k = 0; k < 7; k++) { const an = (k / 7) * Math.PI * 2; add(new THREE.ConeGeometry(0.035, 0.16, 5), hair, Math.cos(an) * 0.07, 0.95, Math.sin(an) * 0.07, 0).rotation.set(Math.sin(an) * 0.6, 0, -Math.cos(an) * 0.6); }
      for (const [arm, sx] of [[this.armL, -1], [this.armR, 1]]) { const m = new THREE.Mesh(box(0.025, 0.16, 0.03), glow(c.accent)); m.position.set(sx * 0.07, -0.12, 0); m.rotation.z = 0.5; arm.userData.elbow.add(m); G.userData.extra = (G.userData.extra || []).concat([m]); }
    } else if (style === 'ki') { // a fighter's sash and wristbands, and an aura that flickers around the body
      const band = toon(c.trim ?? 0x1e2a5a); add(new THREE.TorusGeometry(0.17, 0.035, 8, 20), band, 0, 0.12, 0).rotation.x = Math.PI / 2;
      for (const arm of [this.armL, this.armR]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 10), band); m.position.y = -0.25; arm.userData.elbow.add(m); }
      this.aura = new THREE.Mesh(new THREE.SphereGeometry(0.7, 18, 14), new THREE.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false })); this.aura.scale.set(0.8, 1.3, 0.8); this.aura.position.y = 0.4; G.add(this.aura);
    } else if (style === 'beast') { // ears and a tail; the hawk gets wings, the bear a heavy hide
      const fur = toon(c.suit), form = this.form || 'cheetah';
      for (const sx of [-1, 1]) add(new THREE.ConeGeometry(0.045, 0.1, 6), fur, sx * 0.08, 0.97, 0, 0).rotation.z = -sx * 0.3;
      const tail = add(new THREE.CylinderGeometry(0.03, 0.012, form === 'bear' ? 0.15 : 0.55, 8), fur, 0, 0.05, 0.2); tail.rotation.x = form === 'hawk' ? 0.4 : 1.1; this.tail = tail;
      if (form === 'hawk') for (const sx of [-1, 1]) { const w = add(new THREE.BoxGeometry(0.7, 0.02, 0.3), toon(c.accent), sx * 0.45, 0.55, 0.06); w.rotation.z = sx * 0.15; (this.wings ||= []).push(w); }
      if (form === 'bear') add(new THREE.SphereGeometry(0.33, 14, 10), fur, 0, 0.45, 0.02).scale.set(1, 1.1, 0.8);
    } else if (style === 'phantom') { // a hood and a trailing hem that fades into nothing
      const cloth = toon(c.suit); add(new THREE.SphereGeometry(0.155, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), cloth, 0, 0.86, 0.02).scale.set(1, 1.15, 1.15);
      const hem = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 16, 1, true), new THREE.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })); hem.position.y = -0.15; hem.rotation.x = Math.PI; G.add(hem);
    } else if (style === 'vigilante') { // a cowl with short ears, a utility belt, gauntlet fins
      const dark = toon(c.suit), gold = toon(c.accent); add(new THREE.SphereGeometry(0.15, 16, 12), dark, 0, 0.84, 0.01).scale.set(1, 1.1, 1.08);
      for (const sx of [-1, 1]) add(new THREE.ConeGeometry(0.025, 0.09, 4), dark, sx * 0.07, 0.98, 0.02, 0);
      add(new THREE.TorusGeometry(0.17, 0.03, 6, 18), gold, 0, 0.08, 0).rotation.x = Math.PI / 2;
      for (let k = 0; k < 5; k++) { const an = -1.2 + k * 0.6; add(box(0.05, 0.06, 0.04), gold, Math.sin(an) * 0.18, 0.08, -Math.cos(an) * 0.18, 0); }
    } else if (style === 'sylvan') { // a crown of leaves, leaves at the shoulders
      const leaf = toon(c.accent);
      for (let k = 0; k < 8; k++) { const an = (k / 8) * Math.PI * 2; const m = add(new THREE.ConeGeometry(0.03, 0.1, 4), leaf, Math.cos(an) * 0.13, 0.94, Math.sin(an) * 0.13, 0); m.rotation.set(Math.sin(an) * 0.5, 0, -Math.cos(an) * 0.5); }
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) add(new THREE.SphereGeometry(0.06, 6, 4), leaf, sx * (0.28 + k * 0.03), 0.62 - k * 0.02, (k - 1) * 0.06, 0).scale.set(1.4, 0.4, 1);
    } else if (style === 'shade') { // a mask of black smoke with two violet eyes
      add(new THREE.SphereGeometry(0.15, 16, 12), toon(0x050308), 0, 0.85, 0.005).scale.set(1, 1.1, 1.1);
      for (const sx of [-1, 1]) add(new THREE.SphereGeometry(0.02, 8, 6), new THREE.MeshBasicMaterial({ color: c.accent }), sx * 0.05, 0.86, -0.145, 0);
      this.smoke = true;
    } else if (style === 'sonic') { // headphones and a ring speaker on the chest
      const dark = toon(c.trim ?? 0xe8f0ef); for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 14), dark, sx * 0.14, 0.86, 0, 0).rotation.z = Math.PI / 2;
      add(new THREE.TorusGeometry(0.15, 0.015, 6, 20, Math.PI), dark, 0, 0.9, 0, 0);
      add(new THREE.TorusGeometry(0.07, 0.015, 8, 20), new THREE.MeshBasicMaterial({ color: c.accent }), 0, 0.45, -0.17, 0);
    } else if (style === 'shrinker') { // a helmet with two antennae and big lenses
      const shell = toon(c.suit); add(new THREE.SphereGeometry(0.15, 16, 12), shell, 0, 0.85, 0).scale.set(1, 1.05, 1.08);
      for (const sx of [-1, 1]) { add(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ color: c.accent }), sx * 0.055, 0.86, -0.13, 0); const an = add(new THREE.CylinderGeometry(0.006, 0.006, 0.18, 4), toon(c.trim ?? 0x2a2a30), sx * 0.06, 1.03, 0, 0); an.rotation.z = -sx * 0.4; }
    } else if (style === 'gravity') { // three dark stones circling the body: the gravity it carries
      this.orbs = []; const stone = new THREE.MeshToonMaterial({ color: 0x1a1024, gradientMap: this.gradient, emissive: c.accent, emissiveIntensity: 0.35 });
      for (let k = 0; k < 3; k++) { const m = add(new THREE.IcosahedronGeometry(0.07, 0), stone, 0, 0.4, 0); this.orbs.push(m); }
    }
  }

  update(dt, s) {
    if (this.aura) { const k = 0.14 + Math.sin(performance.now() / 70) * 0.04 + (s?.mode === 'fly' ? 0.08 : 0); this.aura.material.opacity = k; this.aura.scale.set(0.8 + Math.random() * 0.04, 1.3 + Math.random() * 0.06, 0.8); }
    if (this.wings) { const f = Math.sin(performance.now() / 120) * 0.5; this.wings[0].rotation.z = 0.15 + f; this.wings[1].rotation.z = -0.15 - f; }
    if (this._ghostWas !== !!this.ghost) { this._ghostWas = !!this.ghost; this.root.traverse((o) => { if (o.material && o.material.blending !== THREE.AdditiveBlending) { o.material.transparent = this.ghost || o.material.userData?.wasT; o.material.opacity = this.ghost ? 0.35 : 1; o.material.needsUpdate = true; } }); } // phased: half there
    if (this.orbs) { const t = (this._orbT = (this._orbT || 0) + dt); this.orbs.forEach((m, k) => { const an = t * 1.6 + k * 2.094; m.position.set(Math.cos(an) * 0.55, 0.35 + Math.sin(t * 2 + k) * 0.25, Math.sin(an) * 0.55); m.rotation.set(t * 2, t * 3, 0); }); }
    const flying = s.mode === 'fly' && !(s.grounded && s.hSpeed < 3);
    this._fly += ((flying ? 1 : 0) - this._fly) * (1 - Math.exp(-9 * dt));
    this._phase += dt * (s.hSpeed > 0.5 && !flying ? 1.2 + s.hSpeed * 0.28 : 0.5);
    const f = this._fly;
    this.root.position.set(s.x, s.y, s.z);
    if (this.kitScale && this.root.scale.x !== this.kitScale) this.root.scale.setScalar(this.kitScale);
    this.root.rotation.y = -s.yaw;
    // hovering (barely moving) the hero stands upright in the air; flying, they lie along the flight direction
    // Keep an upright silhouette on a vertical ascent or while hovering.
    // Only forward movement (or a dive) should pitch the body into flight.
    const sp3 = Math.hypot(s.hSpeed || 0, Math.min(0,s.vy || 0)*.65), want0 = 1 - Math.max(0, Math.min(1, (sp3 - 3) / 11));
    const want = this.style === 'mystic' || this.style === 'psychic' ? 1 : want0; // levitators stay upright whatever their speed
    this._hover = (this._hover ?? 0) + (want - (this._hover ?? 0)) * (1 - Math.exp(-4 * dt));
    this.root.rotation.x = -(Math.PI / 2 - s.pitch) * f * (1 - this._hover * 0.98);
    this.bank.rotation.y = -s.roll * f * 0.9;
    // pose. Flying fast: both arms out ahead. Flying slowly: one fist forward, the other arm along the body. Walking: counter-swing with bent elbows and knees.
    const swing = Math.sin(this._phase * 3.2) * Math.min(1, s.hSpeed / 8) * (1 - f);
    const both = Math.min(1, Math.max(0, (Math.hypot(s.vx, s.vy, s.vz) - 40) / 60)); // 0 at 40 m/s, 1 at 100 m/s
    const fa = f * (1 - this._hover * 0.96); // hovering: arms rest by the sides instead of reaching ahead
    const rx = Math.PI * 0.97 * fa, lx = Math.PI * 0.97 * fa * both + 0.25 * fa * (1 - both);
    this.armR.rotation.x = rx - swing * 0.9; this.armL.rotation.x = lx + swing * 0.9;
    this.armL.rotation.z = 0.08 * (1 - f) + 0.08 * f; this.armR.rotation.z = -0.08 * (1 - f) - 0.08 * f;
    this.armL.userData.elbow.rotation.x = 0.35 * (1 - f) + Math.max(0, swing) * 0.5 + 0.3 * fa * (1 - both);
    this.armR.userData.elbow.rotation.x = 0.35 * (1 - f) + Math.max(0, -swing) * 0.5;
    this.legL.rotation.x = -swing * 0.8 + 0.18 * fa; this.legR.rotation.x = swing * 0.8 + 0.06 * fa;
    this.legL.userData.knee.rotation.x = -(Math.max(0, swing) * 0.9 + 0.25 * fa); this.legR.userData.knee.rotation.x = -(Math.max(0, -swing) * 0.9 + 0.1 * fa);
    const swimTarget=s.wetColumn?Math.min(1,(s.depth+.04)*2.5):0;
    this._swim+=(swimTarget-this._swim)*(1-Math.exp(-dt*(swimTarget>this._swim?9:5.5)));
    const w=this._swim;
    if(w>.003){
      const speed=Math.hypot(s.vx,s.vy,s.vz), thrust=Math.min(1,speed/17);
      this._kick+=dt*(3.2+5.9*thrust);
      const cross=Math.sin(this._kick), lean=Math.max(-1.2,Math.min(1.2,Math.atan2(s.vy,s.hSpeed+1.9)));
      this._swimPitch+=(lean-this._swimPitch)*(1-Math.exp(-dt*6.6));
      // Long glide ahead, slight torso roll, alternating soft knees and a slower scull when hovering.
      const pitch=-1.28+this._swimPitch*.91+.064*Math.sin(this._kick*2);
      this.root.rotation.x+=(pitch-this.root.rotation.x)*w;
      this.bank.rotation.z=w*.083*cross*thrust;
      const left=1.2+1.55*thrust+.17*Math.sin(this._kick*.54);
      const right=1.2+1.55*thrust+.17*Math.sin(this._kick*.54+.94);
      this.armL.rotation.x+=(left-this.armL.rotation.x)*w;
      this.armR.rotation.x+=(right-this.armR.rotation.x)*w;
      this.armL.rotation.z+=(.26-.17*thrust-this.armL.rotation.z)*w;
      this.armR.rotation.z+=(-.26+.17*thrust-this.armR.rotation.z)*w;
      this.armL.userData.elbow.rotation.x+=(.40-.18*thrust-this.armL.userData.elbow.rotation.x)*w;
      this.armR.userData.elbow.rotation.x+=(.40-.18*thrust-this.armR.userData.elbow.rotation.x)*w;
      const amp=.11+.22*thrust;
      this.legL.rotation.x+=(.04+amp*cross-this.legL.rotation.x)*w;
      this.legR.rotation.x+=(.04-amp*cross-this.legR.rotation.x)*w;
      this.legL.userData.knee.rotation.x+=(-.16-Math.max(0,-cross)*amp-this.legL.userData.knee.rotation.x)*w;
      this.legR.userData.knee.rotation.x+=(-.16-Math.max(0,cross)*amp-this.legR.userData.knee.rotation.x)*w;
    }else this.bank.rotation.z=0;
    if (w < 0.5) this._stylePose(dt, s, f);
    this.root.updateMatrixWorld(true);
    const a = new THREE.Vector3(-0.26, 0.55, 0.19), b = new THREE.Vector3(0.26, 0.55, 0.19); // cape pins just behind the shoulders
    this.bank.localToWorld(a); this.bank.localToWorld(b);
    // collision spheres in the body frame: upper back, lower back, hips, thighs, shins (local y up the body, +z behind)
    const body = (this._bodyS ||= [[0, 0.42, 0, 0.2], [0, 0.18, 0, 0.19], [0, -0.05, 0, 0.19], [-0.11, -0.3, 0, 0.12], [0.11, -0.3, 0, 0.12], [-0.11, -0.58, 0, 0.11], [0.11, -0.58, 0, 0.11], [-0.11, -0.82, 0, 0.1], [0.11, -0.82, 0, 0.1]]).map(([x, y, z, r]) => { const v = new THREE.Vector3(x, y, z); this.bank.localToWorld(v); return [v.x, v.y, v.z, r]; });
    this._stepCape(dt, s, [a.x, a.y, a.z], [b.x, b.y, b.z], body, s.wind);
  }

  /** A short action pose: punch, smash, clap, cast, shoot, push, hold, spin. */
  act(name) { this._act = { name, t: name === 'hold' || name === 'spin' ? 0.12 : 0.3 }; this.onAct?.(name); }

  /** Each hero type stands, runs and uses its powers in its own way (hero/archetypes.js style). */
  _stylePose(dt, s, f) {
    const st = this.style, A = this._act; if (A) { A.t -= dt; if (A.t <= 0) this._act = null; }
    const L = this.legL, R = this.legR, aL = this.armL, aR = this.armR, t = (this._clk = (this._clk || 0) + dt);
    const ground = f < 0.5, run = Math.min(1, (s.hSpeed || 0) / 12);
    if (st === 'runner' && ground && run > 0.3) { // sprinter: deep forward lean, high knees, arms driving
      const ph = this._phase * 3.2; this.root.rotation.x = -0.45 * run;
      aL.rotation.x = Math.sin(ph) * 1.4; aR.rotation.x = -Math.sin(ph) * 1.4; aL.userData.elbow.rotation.x = aR.userData.elbow.rotation.x = 1.5;
      L.rotation.x = -Math.sin(ph) * 1.2 - 0.3; R.rotation.x = Math.sin(ph) * 1.2 - 0.3; L.userData.knee.rotation.x = -1.3 - Math.max(0, Math.sin(ph)); R.userData.knee.rotation.x = -1.3 - Math.max(0, -Math.sin(ph));
    } else if (st === 'giant' && ground) { // heavy, wide, hunched, fists low
      this.root.rotation.x = -0.18; aL.rotation.z = 0.45; aR.rotation.z = -0.45; aL.userData.elbow.rotation.x += 0.4; aR.userData.elbow.rotation.x += 0.4;
      L.rotation.z = -0.12; R.rotation.z = 0.12; L.userData.knee.rotation.x -= 0.25; R.userData.knee.rotation.x -= 0.25;
    } else if (st === 'crawler') { // low and springy; on a wall, all fours
      if (s.climbing) { this.root.rotation.x = -1.35; aL.rotation.x = 2.6 + Math.sin(t * 9) * 0.4; aR.rotation.x = 2.6 - Math.sin(t * 9) * 0.4; L.rotation.x = 0.6; R.rotation.x = 0.6; L.userData.knee.rotation.x = -1.6; R.userData.knee.rotation.x = -1.6; }
      else if (ground) { L.userData.knee.rotation.x -= 0.5; R.userData.knee.rotation.x -= 0.5; L.rotation.x -= 0.35; R.rotation.x -= 0.35; this.root.rotation.x = -0.25; }
      else if (s.swinging) { aR.rotation.x = 3.0; aR.userData.elbow.rotation.x = 0.1; L.userData.knee.rotation.x = -1.1; R.userData.knee.rotation.x = -0.4; }
    } else if (st === 'mystic' && !ground) { // floating cross-legged, palms open
      L.rotation.x = -1.4; R.rotation.x = -1.4; L.rotation.z = -0.6; R.rotation.z = 0.6; L.userData.knee.rotation.x = -2.2; R.userData.knee.rotation.x = -2.2;
      aL.rotation.x = 0.5; aR.rotation.x = 0.5; aL.rotation.z = 0.7; aR.rotation.z = -0.7; aL.userData.elbow.rotation.x = aR.userData.elbow.rotation.x = 0.9;
      this.root.rotation.x = -0.12 * Math.min(1, (s.hSpeed || 0) / 30); this.root.position.y += Math.sin(t * 1.6) * 0.12;
    } else if (st === 'psychic' && !ground) { // upright, one hand at the temple, the other reaching out
      aL.rotation.x = 2.4; aL.rotation.z = 0.5; aL.userData.elbow.rotation.x = 2.2; aR.rotation.x = 1.4; aR.userData.elbow.rotation.x = 0.2;
      L.rotation.x = 0.1; R.rotation.x = -0.15; L.userData.knee.rotation.x = -0.2; R.userData.knee.rotation.x = -0.5; this.root.position.y += Math.sin(t * 2.2) * 0.08;
    } else if (st === 'flame' && !ground && (s.hSpeed || 0) > 20) { // a fireball in flight: tucked, arms back
      aL.rotation.x = -0.6; aR.rotation.x = -0.6; aL.rotation.z = 0.3; aR.rotation.z = -0.3; L.userData.knee.rotation.x = -0.8; R.userData.knee.rotation.x = -0.5;
    } else if (st === 'swimmer' && ground) { // broad, rolling stance
      aL.rotation.z = 0.25; aR.rotation.z = -0.25; this.bank.rotation.z = Math.sin(this._phase * 1.6) * 0.06 * run;
    } else if (st === 'armored') { // a suit: square shoulders; in flight, palms down and back like thrusters
      if (!ground) { aL.rotation.x = -0.35; aR.rotation.x = -0.35; aL.rotation.z = 0.35; aR.rotation.z = -0.35; aL.userData.elbow.rotation.x = aR.userData.elbow.rotation.x = 0.05; L.rotation.x = 0.08; R.rotation.x = 0.02; L.userData.knee.rotation.x = -0.1; R.userData.knee.rotation.x = -0.15; }
      else { aL.rotation.z = 0.18; aR.rotation.z = -0.18; this.root.rotation.x *= 0.5; } // heavy, upright walk
    } else if (st === 'gravity' && !ground) { // falling in any direction: limbs spread, as if floating in water
      aL.rotation.z = 1.0 + Math.sin(t * 1.3) * 0.1; aR.rotation.z = -1.0 - Math.sin(t * 1.3) * 0.1; aL.rotation.x = aR.rotation.x = 0.3; L.rotation.z = -0.25; R.rotation.z = 0.25; L.userData.knee.rotation.x = R.userData.knee.rotation.x = -0.35; this.root.position.y += Math.sin(t * 1.1) * 0.15;
    } else if (st === 'skater' && ground && run > 0.3) { // long skating strides: deep side-to-side push, arms swinging across
      const ph = this._phase * 1.4; this.root.rotation.x = -0.4 * run; this.bank.rotation.z = Math.sin(ph) * 0.18 * run;
      L.rotation.z = -Math.max(0, Math.sin(ph)) * 0.6; R.rotation.z = Math.max(0, -Math.sin(ph)) * 0.6; L.userData.knee.rotation.x = R.userData.knee.rotation.x = -0.7;
      aL.rotation.x = Math.sin(ph) * 0.9; aR.rotation.x = -Math.sin(ph) * 0.9; aL.rotation.z = 0.3; aR.rotation.z = -0.3;
    } else if (st === 'storm') { // crouched and twitching with static
      if (ground) { L.userData.knee.rotation.x -= 0.3; R.userData.knee.rotation.x -= 0.3; aL.rotation.z = 0.5; aR.rotation.z = -0.5; aL.userData.elbow.rotation.x = aR.userData.elbow.rotation.x = 0.6 + Math.sin(t * 31) * 0.05; }
      else { aL.rotation.x = aR.rotation.x = 2.8; aL.rotation.z = 0.3; aR.rotation.z = -0.3; } // arms up in the air, reaching for the clouds
    } else if (st === 'ki') { // flying fist-first, legs together; on the ground a fighting stance
      if (!ground) { aR.rotation.x = 2.9; aL.rotation.x = 0.4; aL.rotation.z = 0.25; L.rotation.x = R.rotation.x = 0.15; L.userData.knee.rotation.x = -0.25; R.userData.knee.rotation.x = -0.05; }
      else if (run < 0.3) { aL.rotation.x = -1.2; aR.rotation.x = -0.9; aL.userData.elbow.rotation.x = aR.userData.elbow.rotation.x = -1.6; L.rotation.z = -0.25; R.rotation.z = 0.25; L.userData.knee.rotation.x = R.userData.knee.rotation.x = -0.35; }
    } else if (st === 'beast') { // the cheetah runs low, the bear hunches, the hawk spreads its arms like wings
      const f = this.form || 'cheetah';
      if (f === 'hawk' && !ground) { aL.rotation.z = 1.4; aR.rotation.z = -1.4; this.root.rotation.x = -1.1; L.rotation.x = R.rotation.x = 0.3; }
      else if (f === 'cheetah' && ground && run > 0.3) { this.root.rotation.x = -0.9 * run; aL.rotation.x = Math.sin(this._phase * 2) * 1.2 - 0.6; aR.rotation.x = -Math.sin(this._phase * 2) * 1.2 - 0.6; }
      else if (f === 'bear') { this.root.rotation.x = -0.35; aL.rotation.z = 0.5; aR.rotation.z = -0.5; aL.userData.elbow.rotation.x = aR.userData.elbow.rotation.x = -0.8; }
    } else if (st === 'phantom' && !ground) { // drifting, arms loose, feet trailing
      aL.rotation.z = 0.5; aR.rotation.z = -0.5; aL.rotation.x = aR.rotation.x = 0.2 + Math.sin(t * 1.5) * 0.1; L.rotation.x = R.rotation.x = 0.4; L.userData.knee.rotation.x = R.userData.knee.rotation.x = -0.5; this.root.position.y += Math.sin(t * 1.2) * 0.08;
    } else if (st === 'vigilante' && !ground) { // gliding: arms out holding the cape wide
      aL.rotation.z = 1.35; aR.rotation.z = -1.35; aL.rotation.x = aR.rotation.x = 0.25; this.root.rotation.x = -0.6; L.rotation.x = R.rotation.x = 0.2;
    } else if (st === 'sylvan' && !ground) { aL.rotation.x = aR.rotation.x = 2.4; aL.rotation.z = 0.3; aR.rotation.z = -0.3; L.userData.knee.rotation.x = R.userData.knee.rotation.x = -0.6; // climbing the vine hand over hand
    } else if (st === 'shade' && ground && run > 0.3) { this.root.rotation.x = -0.55 * run; aL.rotation.x = aR.rotation.x = 1.0; aL.rotation.z = 0.6; aR.rotation.z = -0.6; // a low, arms-back sprint
    } else if (st === 'sonic' && !ground) { aL.rotation.z = 1.0; aR.rotation.z = -1.0; L.userData.knee.rotation.x = R.userData.knee.rotation.x = -1.2; // tucked in the air after a boom
    } else if (st === 'blinker' && ground) { // crouched, ready to vanish
      L.userData.knee.rotation.x -= 0.35; R.userData.knee.rotation.x -= 0.35; aL.rotation.x = 0.6; aR.rotation.x = 0.9; aL.userData.elbow.rotation.x = aR.userData.elbow.rotation.x = 1.2;
    }
    if (A) { // action poses on top
      const k = Math.min(1, A.t / 0.15);
      if (A.name === 'punch') { const side = (this._punchSide = !this._punchSide) ? aR : aL; side.rotation.x = 1.6; side.userData.elbow.rotation.x = 0; }
      else if (A.name === 'smash') { aL.rotation.x = aR.rotation.x = 3.0 * k - 0.4 * (1 - k); aL.userData.elbow.rotation.x = aR.userData.elbow.rotation.x = 0.3; this.root.rotation.x = -0.4 * (1 - k); }
      else if (A.name === 'clap') { aL.rotation.x = aR.rotation.x = 1.5; aL.rotation.z = -0.1 + 0.9 * k; aR.rotation.z = 0.1 - 0.9 * k; }
      else if (A.name === 'cast' || A.name === 'shoot' || A.name === 'hold') { aR.rotation.x = 1.55; aR.userData.elbow.rotation.x = 0; if (A.name !== 'shoot') { aL.rotation.x = 1.5; aL.userData.elbow.rotation.x = 0.1; } }
      else if (A.name === 'push') { aL.rotation.x = aR.rotation.x = 1.55; aL.userData.elbow.rotation.x = aR.userData.elbow.rotation.x = 0; aL.rotation.z = 0.15; aR.rotation.z = -0.15; }
      else if (A.name === 'spin') { aL.rotation.z = 1.3; aR.rotation.z = -1.3; }
    }
  }

  setVisible(v) { this.root.visible = v; this.capeMesh.visible = v && !this.civilian; }
}
