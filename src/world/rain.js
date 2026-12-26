// Rain streaks in a box that follows the camera. Drawn only when the weather is wet and the camera is below the clouds.
import * as THREE from 'three';

export class RainView {
  constructor(scene, n = 1500) {
    this.n = n; this.W = 90; this.H = 60;
    this.off = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { this.off[3 * i] = (Math.random() - 0.5) * this.W; this.off[3 * i + 1] = Math.random() * this.H; this.off[3 * i + 2] = (Math.random() - 0.5) * this.W; }
    const geo = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 6);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.LineBasicMaterial({ color: 0xb5c9e6, transparent: true, opacity: 0, depthWrite: false });
    this.mesh = new THREE.LineSegments(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
    this.last = null;
  }
  update(dt, cam, wet, wind = { x: 0, z: 0 }, land = 0) {
    const alt = cam.y - land, fade = Math.max(0, Math.min(1, 1 - (alt - 1200) / 1500)), a = wet * fade;
    this.mesh.visible = a > 0.03; this.mat.opacity = 0.12 + 0.4 * a;
    if (!this.mesh.visible) { this.last = null; return; }
    const dx = this.last ? cam.x - this.last.x : 0, dy = this.last ? cam.y - this.last.y : 0, dz = this.last ? cam.z - this.last.z : 0;
    this.last = { x: cam.x, y: cam.y, z: cam.z };
    const W = this.W, H = this.H, o = this.off, p = this.pos, fall = 36 * dt, len = 1.3 + wet, sx = wind.x / 9, sz = wind.z / 9, step = Math.max(1, Math.floor(this.n * Math.min(1, 0.25 + a)));
    for (let i = 0; i < this.n; i++) {
      let x = o[3 * i] - dx + sx * fall, y = o[3 * i + 1] - fall - dy, z = o[3 * i + 2] - dz + sz * fall;
      x = ((x + W / 2) % W + W) % W - W / 2; z = ((z + W / 2) % W + W) % W - W / 2; y = ((y % H) + H) % H;
      o[3 * i] = x; o[3 * i + 1] = y; o[3 * i + 2] = z;
      const on = i < step, wx = cam.x + x, wy = cam.y - H / 2 + y, wz = cam.z + z;
      p[6 * i] = wx; p[6 * i + 1] = wy; p[6 * i + 2] = wz;
      p[6 * i + 3] = on ? wx - sx * len : wx; p[6 * i + 4] = on ? wy + len : wy; p[6 * i + 5] = on ? wz - sz * len : wz;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}

// Snow: flakes in a box that follows the camera, falling about 1 m/s, carried by the wind and fluttering.
export class SnowView {
  constructor(scene, n = 2600) {
    this.n = n; this.W = 120; this.H = 70;
    this.off = new Float32Array(n * 3); this.ph = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.off[3 * i] = (Math.random() - 0.5) * this.W; this.off[3 * i + 1] = Math.random() * this.H; this.off[3 * i + 2] = (Math.random() - 0.5) * this.W; this.ph[i] = Math.random() * 6.28; }
    const geo = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    this.mat = new THREE.PointsMaterial({ color: 0xf4f7fb, size: 0.09, map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false }); // round soft flakes
    this.mesh = new THREE.Points(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
    this.last = null; this.t = 0;
  }
  update(dt, cam, snow, wind = { x: 0, z: 0 }, land = 0) {
    const fade = Math.max(0, Math.min(1, 1 - (cam.y - land - 1500) / 1500)), a = snow * fade;
    this.mesh.visible = a > 0.03; this.mat.opacity = 0.35 + 0.6 * a;
    if (!this.mesh.visible) { this.last = null; return; }
    this.t += dt;
    const dx = this.last ? cam.x - this.last.x : 0, dy = this.last ? cam.y - this.last.y : 0, dz = this.last ? cam.z - this.last.z : 0;
    this.last = { x: cam.x, y: cam.y, z: cam.z };
    const W = this.W, H = this.H, o = this.off, p = this.pos, on = Math.floor(this.n * Math.min(1, 0.2 + a));
    for (let i = 0; i < this.n; i++) {
      const fl = Math.sin(this.t * 1.7 + this.ph[i]) * 0.6;
      let x = o[3 * i] - dx + (wind.x + fl) * dt, y = o[3 * i + 1] - 1.1 * dt - dy, z = o[3 * i + 2] - dz + (wind.z + Math.cos(this.t * 1.3 + this.ph[i]) * 0.6) * dt;
      x = ((x + W / 2) % W + W) % W - W / 2; z = ((z + W / 2) % W + W) % W - W / 2; y = ((y % H) + H) % H;
      o[3 * i] = x; o[3 * i + 1] = y; o[3 * i + 2] = z;
      p[3 * i] = cam.x + x; p[3 * i + 1] = i < on ? cam.y - H / 2 + y : -1e6; p[3 * i + 2] = cam.z + z;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}
