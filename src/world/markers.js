// Light beacons over live incidents so the player can find them from the sky.
import * as THREE from 'three';

export const COLORS = { open: 0xff5a3c, success: 0x4cd98a, failed: 0x8a8f99, expired: 0x8a8f99 };

export class IncidentMarkers {
  constructor(scene, director, size = 4) {
    this.director = director; this.pool = [];
    const geo = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true);
    for (let i = 0; i < size; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide }));
      m.visible = false; m.frustumCulled = false; scene.add(m); this.pool.push(m);
    }
  }
  /** cam: THREE.Vector3 (world camera position, same frame as the sites). */
  update(cam, time) {
    const act = this.director.active();
    for (let k = 0; k < this.pool.length; k++) {
      const m = this.pool[k], inc = act[k], s = inc && this.director.guideTo(inc);
      if (!inc || !s) { m.visible = false; continue; }
      const d = Math.hypot(cam.x - s.x, cam.z - s.z), r = Math.min(23, Math.max(1.5, d * 0.003)), h = Math.min(410, 108 + d * 0.052);
      m.visible = true; m.material.color.setHex(COLORS[inc.status] ?? COLORS.open);
      m.material.opacity = (inc.status === 'open' ? 0.31 : 0.17) + 0.045 * Math.sin(time * 3 + k);
      m.scale.set(r, h, r); m.position.set(s.x, (s.gy ?? s.y ?? 0) + h / 2, s.z);
    }
  }
  setVisible(v) { for (const m of this.pool) if (!v) m.visible = false; }
}
