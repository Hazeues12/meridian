// Straight glowing beams (heat vision) drawn as stretched emissive cylinders; one per beam slot.
import * as THREE from 'three';

export class Beam {
  constructor(scene, color = 0xff3a1a, radius = 0.09) {
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 8, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false }));
    this.core = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.4, radius * 0.4, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff2c0, depthWrite: false }));
    this.mesh.add(this.core); this.mesh.visible = false; this.mesh.frustumCulled = false; scene.add(this.mesh);
    this._up = new THREE.Vector3(0, 1, 0); this._d = new THREE.Vector3();
  }
  set(a, b, on) {
    this.mesh.visible = !!on; if (!on) return;
    const d = this._d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length() || 1e-6;
    this.mesh.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    this.mesh.quaternion.setFromUnitVectors(this._up, d.multiplyScalar(1 / len));
    const w = 0.85 + 0.3 * Math.sin(performance.now() * 0.06); // flicker
    this.mesh.scale.set(w, len, w);
  }
}
