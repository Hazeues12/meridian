// The named villains, drawn from their physics bodies: a hovering figure in their colour with a glowing aura.
// Eclipse carries a dark field you can see from a distance; it drains your energy inside.
import * as THREE from 'three';

export class VillainView {
  constructor(scene) {
    this.scene = scene; this.items = new Map(); this.t = 0;
  }
  _make(b) {
    const col = new THREE.Color(b.data.color ?? 0xaa3333), g = new THREE.Group();
    const suit = new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, metalness: 0.35, emissive: col.clone().multiplyScalar(0.55) });
    const skin = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.6, emissive: col.clone().multiplyScalar(0.4) });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.9, 6, 12), suit); torso.position.y = 0.2;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12), skin); head.position.y = 1.05;
    const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.8, 4, 8), suit); legL.position.set(-0.17, -0.85, 0);
    const legR = legL.clone(); legR.position.x = 0.17;
    const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.7, 4, 8), suit); armL.position.set(-0.6, 0.25, 0); armL.rotation.z = 0.5;
    const armR = armL.clone(); armR.position.x = 0.6; armR.rotation.z = -0.5;
    const aura = new THREE.Mesh(new THREE.SphereGeometry(2.4, 24, 16), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
    const light = new THREE.PointLight(col, 40, 60, 2); light.position.set(0, 0.4, 2.5); // a step in front, so the figure is lit rather than silhouetted
    g.add(torso, head, legL, legR, armL, armR, aura, light);
    g.scale.setScalar(1.6);
    let field = null;
    if (b.data.villain === 'eclipse') { field = new THREE.Mesh(new THREE.SphereGeometry(250, 32, 20), new THREE.MeshBasicMaterial({ color: 0x0a0812, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })); this.scene.add(field); }
    this.scene.add(g);
    return { g, aura, armL, armR, field };
  }
  update(dt, bodies, hero) {
    this.t += dt; const seen = new Set();
    for (const b of bodies) {
      if (b.kind !== 'threat' || !b.data?.villain || b.hp <= 0) continue;
      seen.add(b); let it = this.items.get(b); if (!it) this.items.set(b, (it = this._make(b)));
      it.g.position.set(b.x, b.y, b.z); it.g.rotation.y = Math.atan2(hero.x - b.x, hero.z - b.z);
      it.aura.scale.setScalar(1 + Math.sin(this.t * 3) * 0.08); it.armL.rotation.x = Math.sin(this.t * 2) * 0.4; it.armR.rotation.x = -Math.sin(this.t * 2) * 0.4;
      if (it.field) it.field.position.set(b.x, b.y, b.z);
    }
    for (const [b, it] of this.items) if (!seen.has(b)) { this.scene.remove(it.g); if (it.field) this.scene.remove(it.field); it.g.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); this.items.delete(b); }
  }
}
