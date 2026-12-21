// Speed you can feel: a vapour cone and a sonic boom when you cross Mach 1, a wake of spray or dust when you skim
// low and fast, and streaks at the edge of the screen at very high speed (off with Reduce motion).
import * as THREE from 'three';

export const MACH1 = 343;
/** Speed of sound falls with altitude up to ~11 km (temperature), then holds. */
export const machAt = (alt) => (alt < 11000 ? MACH1 - (MACH1 - 295) * Math.max(0, alt) / 11000 : 295);

export class SpeedFx {
  constructor(scene, fx) {
    this.fx = fx; this.was = 0; this.coneT = 0; this.mach = 0;
    const geo = new THREE.ConeGeometry(1.9, 4, 32, 1, true); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, 0.9);
    // the condensation is a thin collar at the shock: brightest at the cone's rim, clear toward its tip
    let alphaMap = null;
    if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = 4; c.height = 64; const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(0.18, '#888'); gr.addColorStop(0.5, '#111'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, 4, 64); alphaMap = new THREE.CanvasTexture(c); }
    this.cone = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xf4f8ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, alphaMap }));
    this.cone.visible = false; scene.add(this.cone);
    if (typeof document !== 'undefined') {
      this.overlay = document.createElement('div');
      this.overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2;opacity:0;transition:opacity .2s;background:repeating-conic-gradient(from 0deg at 50% 50%,rgba(255,255,255,.0) 0deg 5deg,rgba(220,235,255,.10) 5.4deg 6deg);-webkit-mask:radial-gradient(circle at 50% 50%,transparent 38%,#000 75%);mask:radial-gradient(circle at 50% 50%,transparent 38%,#000 75%)';
      document.body.append(this.overlay);
    }
    this.reduceMotion = false;
  }
  /** Returns 'boom' on the frame you go supersonic (the game decides what that breaks). */
  update(dt, fs, agl, water) {
    const sp = Math.hypot(fs.vx || 0, fs.vy || 0, fs.vz || 0), m = sp / machAt(fs.y), out = [];
    this.mach = m;
    if (this.was < 1 && m >= 1 && fs.y < 60000) { out.push('boom'); this.coneT = 0.9; }
    this.was = m;
    // the cone also hangs around while you hover right at the sound barrier
    if (m > 0.93 && m < 1.07 && fs.y < 15000) this.coneT = Math.max(this.coneT, 0.25);
    this.coneT -= dt;
    const c = this.cone; c.visible = this.coneT > 0;
    if (c.visible && sp > 1) {
      c.position.set(fs.x, fs.y + 0.3, fs.z); c.lookAt(fs.x - fs.vx, fs.y + 0.3 - fs.vy, fs.z - fs.vz);
      c.material.opacity = Math.min(0.55, this.coneT) * 0.75; c.scale.setScalar(1 + (0.9 - this.coneT) * 0.8);
    }
    // wake: low and fast, the air you push tears up whatever is under you
    if (agl < 30 && sp > 60 && !(fs.depth > 0.2)) {
      const n = Math.min(6, Math.ceil(sp / 80)), g = fs.y - agl;
      for (let k = 0; k < n; k++) {
        const back = Math.random() * 14, x = fs.x - (fs.vx / sp) * back, z = fs.z - (fs.vz / sp) * back, spread = Math.min(12, sp / 30);
        if (water) this.fx.emit('spray', [x, g + 0.3, z], 2, [(Math.random() - 0.5) * spread, 6 + sp / 30, (Math.random() - 0.5) * spread], 1.5);
        else this.fx.emit('dust', [x, g + 0.5, z], 1, [(Math.random() - 0.5) * spread, 3, (Math.random() - 0.5) * spread], 2.5);
      }
    }
    if (this.overlay) this.overlay.style.opacity = this.reduceMotion ? 0 : String(Math.max(0, Math.min(0.9, (sp - 380) / 1500)));
    return out;
  }
}
