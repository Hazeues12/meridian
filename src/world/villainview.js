// The named villains, drawn from their physics bodies: a hovering figure in their colour with a glowing aura.
// Eclipse carries a dark field you can see from a distance; it drains your energy inside.
import * as THREE from 'three';

export class VillainView {
  constructor(scene) {
    this.scene = scene; this.items = new Map(); this.t = 0;
  }
  _make(b) {
    const v = b.data.villain, mk = b.mk;
    if (mk === 'portal') { // a ring of dark light, standing on its edge
      const g = new THREE.Group(), m = new THREE.Mesh(new THREE.TorusGeometry(4, 0.5, 10, 32), new THREE.MeshBasicMaterial({ color: 0x8a4cff })), inner = new THREE.Mesh(new THREE.CircleGeometry(3.6, 32), new THREE.MeshBasicMaterial({ color: 0x07020d, side: THREE.DoubleSide }));
      g.add(m, inner, new THREE.PointLight(0x8a4cff, 30, 40, 2)); this.scene.add(g); return { g, spin: m };
    }
    if (mk === 'satellite') { // a dead satellite: a body and two solar wings, trailing fire
      const g = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 3), new THREE.MeshStandardMaterial({ color: 0xd8d2c0, metalness: 0.7, roughness: 0.35 })), wingMat = new THREE.MeshStandardMaterial({ color: 0x1a2c66, metalness: 0.4, roughness: 0.3, emissive: 0x0a1433 });
      for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(5, 0.1, 2), wingMat); w.position.x = sx * 3.6; g.add(w); }
      g.add(body); this.scene.add(g); return { g, tumble: true };
    }
    if (v === 'halcyon') { // a machine, not a person: a faceted core with one eye inside two turning rings
      const g = new THREE.Group(), shell = new THREE.MeshStandardMaterial({ color: 0xdfe8f0, metalness: 0.8, roughness: 0.25 });
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 1), shell), eye = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), new THREE.MeshBasicMaterial({ color: 0x5ff2ff })); eye.position.z = 1.35;
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.12, 8, 48), shell), r2 = r1.clone(); r2.rotation.x = Math.PI / 2;
      const aura = new THREE.Mesh(new THREE.SphereGeometry(3.2, 24, 16), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }));
      g.add(core, eye, r1, r2, aura, new THREE.PointLight(0x9fe8ff, 40, 60, 2)); g.scale.setScalar(1.4); this.scene.add(g); return { g, aura, rings: [r1, r2] };
    }
    if (v === 'basalt') { // a giant of black rock with lava glowing through the cracks
      const g = new THREE.Group(), rock = new THREE.MeshStandardMaterial({ color: 0x2b2320, roughness: 0.95, emissive: 0xff4a10, emissiveIntensity: 0.12, flatShading: true });
      const lump = (r, x, y, z) => { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rock); m.position.set(x, y, z); m.rotation.set(Math.random() * 3, Math.random() * 3, 0); g.add(m); return m; };
      lump(1, 0, 0.3, 0); lump(0.55, 0, 1.3, 0.1); lump(0.5, -0.8, 0.6, 0); lump(0.5, 0.8, 0.6, 0);
      const armL = lump(0.42, -1.1, -0.1, 0.1), armR = lump(0.42, 1.1, -0.1, 0.1); lump(0.45, -0.4, -0.9, 0); lump(0.45, 0.4, -0.9, 0);
      const aura = new THREE.Mesh(new THREE.SphereGeometry(2, 20, 14), new THREE.MeshBasicMaterial({ color: 0xff5a1a, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }));
      g.add(aura, new THREE.PointLight(0xff6a2a, 25, 70, 2)); g.scale.setScalar(5); this.scene.add(g); return { g, aura, armL, armR, rock };
    }
    if (v === 'mire') { // a heap of swamp: lumpy, dripping, low to the ground
      const g = new THREE.Group(), mud = new THREE.MeshStandardMaterial({ color: 0x4b5e2c, roughness: 0.35, metalness: 0.1, emissive: 0x1d2a0a });
      for (let k = 0; k < 9; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.6 + Math.random() * 0.6, 12, 10), mud); m.position.set((Math.random() - 0.5) * 1.8, Math.random() * 1.6 - 0.4, (Math.random() - 0.5) * 1.8); g.add(m); }
      const eyes = new THREE.MeshBasicMaterial({ color: 0xd8ff5a }); for (const sx of [-0.35, 0.35]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), eyes); e.position.set(sx, 1.15, 0.85); g.add(e); }
      const aura = new THREE.Mesh(new THREE.SphereGeometry(2.4, 20, 14), new THREE.MeshBasicMaterial({ color: 0x7a9a3a, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }));
      g.add(aura); g.scale.setScalar(2); this.scene.add(g); return { g, aura, blob: true };
    }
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
    if (v === 'vesper') { // a long dark cloak that flares out to the ground
      const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.4, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0x1a0d2a, roughness: 0.7, emissive: 0x2a1040, side: THREE.DoubleSide })); cloak.position.y = -0.4; g.add(cloak);
    }
    let field = null;
    if (b.data.villain === 'eclipse') { field = new THREE.Mesh(new THREE.SphereGeometry(250, 32, 20), new THREE.MeshBasicMaterial({ color: 0x0a0812, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })); this.scene.add(field); }
    this.scene.add(g);
    return { g, aura, armL, armR, field, mats: [suit, skin] };
  }
  update(dt, bodies, hero) {
    this.t += dt; const seen = new Set();
    for (const b of bodies) {
      if (b.kind !== 'threat' || !(b.data?.villain || b.mk === 'portal' || b.mk === 'satellite') || b.hp <= 0) continue;
      seen.add(b); let it = this.items.get(b); if (!it) this.items.set(b, (it = this._make(b)));
      it.g.position.set(b.x, b.y, b.z); if (!it.tumble) it.g.rotation.y = Math.atan2(hero.x - b.x, hero.z - b.z);
      if (it.spin) { it.spin.rotation.z += dt * 2; continue; }
      if (it.tumble) { it.g.rotation.x += dt * 0.7; it.g.rotation.z += dt * 0.4; continue; }
      if (it.rings) { it.rings[0].rotation.y += dt * 1.2; it.rings[1].rotation.z += dt * 0.8; }
      if (it.blob) it.g.scale.set(2 + Math.sin(this.t * 2.3) * 0.12, 2 - Math.sin(this.t * 2.3) * 0.1, 2 + Math.cos(this.t * 2.1) * 0.12);
      // a shield while its guards live, a bright flare during an opening, half there while flickering
      const shield = b.data.shielded, vuln = b.data.vuln, phased = b.data.phased;
      it.aura.material.opacity = vuln ? 0.45 + Math.sin(this.t * 20) * 0.15 : shield ? 0.32 : 0.14;
      it.aura.scale.setScalar((shield ? 1.35 : 1) + Math.sin(this.t * 3) * 0.08);
      if (it.mats) for (const m of it.mats) { m.transparent = !!phased; m.opacity = phased ? 0.25 : 1; }
      if (it.rock) it.rock.emissiveIntensity = vuln ? 1.2 : 0.12 + Math.sin(this.t * 1.7) * 0.05;
      if (it.armL) { it.armL.rotation.x = Math.sin(this.t * 2) * 0.4; it.armR.rotation.x = -Math.sin(this.t * 2) * 0.4; }
      if (it.field) it.field.position.set(b.x, b.y, b.z);
    }
    for (const [b, it] of this.items) if (!seen.has(b)) { this.scene.remove(it.g); if (it.field) this.scene.remove(it.field); it.g.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); this.items.delete(b); }
  }
}
