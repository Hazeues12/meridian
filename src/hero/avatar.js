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
    const toon = (c) => new THREE.MeshToonMaterial({ color: c, gradientMap: this.gradient });
    this.outlineMat = new THREE.MeshBasicMaterial({ color: 0x07090f, side: THREE.BackSide });
    const part = (geo, color, x, y, z, parent = this.bank, outline = 1.07) => {
      const m = new THREE.Mesh(geo, toon(color)); m.position.set(x, y, z); parent.add(m);
      if (outline) { const o = new THREE.Mesh(geo, this.outlineMat); o.scale.setScalar(outline); m.add(o); }
      return m;
    };
    const cap = (r, len) => new THREE.CapsuleGeometry(r, len, 4, 10);
    part(cap(0.24, 0.42), HERO.suit, 0, 0.2, 0);                                   // torso
    part(new THREE.TorusGeometry(0.245, 0.04, 6, 18), HERO.accent, 0, -0.12, 0).rotation.x = Math.PI / 2; // belt
    part(new THREE.SphereGeometry(0.165, 14, 10), HERO.skin, 0, 0.7, 0);          // head
    const hair = part(new THREE.SphereGeometry(0.175, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), HERO.hair, 0, 0.71, 0.01, this.bank, 0); hair.rotation.x = -0.25;
    const emblem = new THREE.Mesh(star4(0.13, 0.045), new THREE.MeshBasicMaterial({ color: HERO.accent, side: THREE.DoubleSide }));
    emblem.position.set(0, 0.3, -0.246); emblem.rotation.y = Math.PI; this.bank.add(emblem);
    const mkArm = (sx) => {
      const piv = new THREE.Group(); piv.position.set(sx * 0.33, 0.4, 0); this.bank.add(piv);
      part(cap(0.085, 0.42), HERO.suit, 0, -0.27, 0, piv); part(new THREE.SphereGeometry(0.095, 10, 8), HERO.skin, 0, -0.56, 0, piv);
      return piv;
    };
    const mkLeg = (sx) => {
      const piv = new THREE.Group(); piv.position.set(sx * 0.12, -0.15, 0); this.bank.add(piv);
      part(cap(0.115, 0.5), HERO.suit, 0, -0.4, 0, piv); part(new THREE.CylinderGeometry(0.125, 0.14, 0.26, 10), HERO.boots, 0, -0.78, -0.02, piv);
      return piv;
    };
    this.armL = mkArm(-1); this.armR = mkArm(1); this.legL = mkLeg(-1); this.legR = mkLeg(1);
    scene.add(this.root);
    this._fly = 0; this._phase = 0;
    this._initCape(scene);
  }

  // ---- cape: ROWS x COLS verlet grid, top row pinned to the shoulders ----
  _initCape(scene) {
    const ROWS = 7, COLS = 5; this.cape = { ROWS, COLS, seg: 0.17, width: 0.5, p: new Float32Array(ROWS * COLS * 3), q: new Float32Array(ROWS * COLS * 3), ready: false };
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ROWS * COLS * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ROWS * COLS * 3), 3));
    const idx = [];
    for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS - 1; c++) { const a = r * COLS + c, b = a + 1, d = a + COLS, e = d + 1; idx.push(a, d, b, b, d, e); }
    geo.setIndex(idx);
    const base = new THREE.Color(HERO.cape), trim = new THREE.Color(HERO.capeTrim), col = geo.attributes.color;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const t = r >= ROWS - 2 ? trim : base; const k = 1 - (r / ROWS) * 0.18; col.setXYZ(r * COLS + c, t.r * k, t.g * k, t.b * k); }
    this.capeMesh = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: this.gradient, side: THREE.DoubleSide }));
    this.capeMesh.frustumCulled = false;
    scene.add(this.capeMesh);
  }

  /** Forget the cape's history (teleports, frame re-anchors). */
  reset() { this.cape.ready = false; }

  _stepCape(dt, s, anchorL, anchorR) {
    const { ROWS, COLS, seg, p, q } = this.cape;
    const w = this.cape.width;
    if (!this.cape.ready) { // hang straight down from the shoulders
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const t = c / (COLS - 1), i = (r * COLS + c) * 3;
        p[i] = anchorL[0] + (anchorR[0] - anchorL[0]) * t; p[i + 1] = anchorL[1] - r * seg; p[i + 2] = anchorL[2] + (anchorR[2] - anchorL[2]) * t + r * 0.02;
        q[i] = p[i]; q[i + 1] = p[i + 1]; q[i + 2] = p[i + 2];
      }
      this.cape.ready = true;
    }
    const h = Math.min(dt, 1 / 30), h2 = h * h;
    const sp = Math.hypot(s.vx, s.vy, s.vz);
    // acceleration field: gravity fades as the hero flies fast; relative wind streams the cloth backwards
    const g = -9 * (1 - Math.min(1, sp / 40) * 0.85);
    const inv = sp > 0.5 ? 1 / sp : 0, wind = Math.min(sp, 90) * 1.7;
    const ax = -s.vx * inv * wind, ay = g - s.vy * inv * wind * 0.8, az = -s.vz * inv * wind;
    const damp = 0.965;
    for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = (r * COLS + c) * 3, flutter = 1 + 0.35 * Math.sin(this._phase * 9 + r * 0.9 + c * 1.7) * Math.min(1, sp / 30);
      const vx = (p[i] - q[i]) * damp, vy = (p[i + 1] - q[i + 1]) * damp, vz = (p[i + 2] - q[i + 2]) * damp;
      q[i] = p[i]; q[i + 1] = p[i + 1]; q[i + 2] = p[i + 2];
      p[i] += vx + ax * h2 * flutter * (r / ROWS + 0.4); p[i + 1] += vy + ay * h2; p[i + 2] += vz + az * h2 * flutter * (r / ROWS + 0.4);
    }
    const pin = (c) => { const t = c / (COLS - 1), i = c * 3; p[i] = q[i] = anchorL[0] + (anchorR[0] - anchorL[0]) * t; p[i + 1] = q[i + 1] = anchorL[1] + (anchorR[1] - anchorL[1]) * t; p[i + 2] = q[i + 2] = anchorL[2] + (anchorR[2] - anchorL[2]) * t; };
    const rest = (a, b, len, wa, wb) => {
      const ia = a * 3, ib = b * 3; let dx = p[ib] - p[ia], dy = p[ib + 1] - p[ia + 1], dz = p[ib + 2] - p[ia + 2];
      const d = Math.hypot(dx, dy, dz) || 1e-6, k = (d - len) / d; dx *= k; dy *= k; dz *= k;
      p[ia] += dx * wa; p[ia + 1] += dy * wa; p[ia + 2] += dz * wa; p[ib] -= dx * wb; p[ib + 1] -= dy * wb; p[ib + 2] -= dz * wb;
    };
    const colLen = w / (COLS - 1);
    for (let it = 0; it < 4; it++) {
      for (let c = 0; c < COLS; c++) pin(c);
      for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS; c++) { const a = r * COLS + c, b = a + COLS; if (r === 0) rest(a, b, seg, 0, 1); else rest(a, b, seg, 0.5, 0.5); }
      for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS - 1; c++) { const a = r * COLS + c; rest(a, a + 1, colLen, 0.5, 0.5); }
    }
    for (let c = 0; c < COLS; c++) pin(c);
    const pos = this.capeMesh.geometry.attributes.position.array;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = (r * COLS + c) * 3, gy = this.groundAt(p[i], p[i + 2]) + 0.05;
      if (p[i + 1] < gy) { p[i + 1] = gy; q[i + 1] = gy; }
      pos[i] = p[i]; pos[i + 1] = p[i + 1]; pos[i + 2] = p[i + 2];
    }
    this.capeMesh.geometry.attributes.position.needsUpdate = true;
    this.capeMesh.geometry.computeVertexNormals();
  }

  /** s: flight state {x,y,z,vx,vy,vz,yaw,pitch,roll,mode,grounded,hSpeed}. */
  update(dt, s) {
    const flying = s.mode === 'fly' && !(s.grounded && s.hSpeed < 3);
    this._fly += ((flying ? 1 : 0) - this._fly) * (1 - Math.exp(-9 * dt));
    this._phase += dt * (s.hSpeed > 0.5 && !flying ? 1.2 + s.hSpeed * 0.28 : 0.5);
    const f = this._fly;
    this.root.position.set(s.x, s.y, s.z);
    this.root.rotation.y = -s.yaw;
    this.root.rotation.x = -(Math.PI / 2 - s.pitch) * f; // lie along the flight direction
    this.bank.rotation.y = -s.roll * f * 0.9;
    // pose: flying = both arms stretched forward (up in model space), legs together; walking = counter-swing
    const swing = Math.sin(this._phase * 3.2) * Math.min(1, s.hSpeed / 8) * (1 - f);
    this.armL.rotation.x = Math.PI * 0.97 * f + swing * 0.9; this.armR.rotation.x = Math.PI * 0.97 * f - swing * 0.9;
    this.armL.rotation.z = 0.06 * (1 - f) + 0.1 * f; this.armR.rotation.z = -0.06 * (1 - f) - 0.1 * f;
    this.legL.rotation.x = -swing * 0.8 + 0.16 * f; this.legR.rotation.x = swing * 0.8 + 0.1 * f;
    this.root.updateMatrixWorld(true);
    const a = new THREE.Vector3(-0.3 * 0.9, 0.46, 0.2), b = new THREE.Vector3(0.3 * 0.9, 0.46, 0.2);
    this.bank.localToWorld(a); this.bank.localToWorld(b);
    this._stepCape(dt, s, [a.x, a.y, a.z], [b.x, b.y, b.z]);
  }

  setVisible(v) { this.root.visible = v; this.capeMesh.visible = v; }
}
