// Cars that are only looked at: parked along the kerb, in car parks, or passing in a tunnel. The same bodies as the traffic's distant cars,
// a few draw calls for hundreds. Walk up to a parked one and world/parking.js swaps in a full car you can drive, lift or wreck.
import * as THREE from 'three';
import { CAR_MODELS, buildCarGeometry, carMaterials } from './cars.js';
export const LITE = ['sedan', 'suv', 'hatch', 'van', 'pickup', 'wagon', 'cityvan', 'taxi'];
const cache = new Map(), geoOf = (id) => { let g = cache.get(id); if (!g) cache.set(id, (g = buildCarGeometry(CAR_MODELS.find((m) => m.id === id)))); return g; };
export class LiteCars {
  constructor(scene, { cap = 120, models = LITE, name = 'Parked cars', shadow = false } = {}) {
    this.root = new THREE.Group(); this.root.name = name; scene.add(this.root); this.cap = cap; this.o = new THREE.Object3D(); this.c = new THREE.Color(); this.m = {}; const { shell, trim } = carMaterials();
    for (const id of models) { const g = geoOf(id), M = (geo, mat) => { const i = new THREE.InstancedMesh(geo, mat, cap); i.count = 0; i.frustumCulled = false; i.castShadow = shadow; i.receiveShadow = true; this.root.add(i); return i; }; this.m[id] = { L: CAR_MODELS.find((m) => m.id === id).L, shell: M(g.shellFar, shell), trim: M(g.trimFar, trim), wheels: M(g.wheels, trim), n: 0 }; }
  }
  begin() { for (const k in this.m) this.m[k].n = 0; }
  /** y: road surface; yaw: 0 faces north. */
  put(id, x, y, z, yaw, paint, pitch = 0) { const m = this.m[id]; if (!m || m.n >= this.cap) return false; const O = this.o; O.position.set(x, y, z); O.rotation.set(pitch, -yaw, 0, 'YXZ'); O.updateMatrix(); m.shell.setMatrixAt(m.n, O.matrix); m.trim.setMatrixAt(m.n, O.matrix); m.wheels.setMatrixAt(m.n, O.matrix); m.shell.setColorAt(m.n, this.c.setHex(paint)); m.n++; return true; }
  end() { for (const k in this.m) { const m = this.m[k]; for (const i of [m.shell, m.trim, m.wheels]) { i.count = m.n; i.instanceMatrix.needsUpdate = true; } if (m.shell.instanceColor) m.shell.instanceColor.needsUpdate = true; } }
}
