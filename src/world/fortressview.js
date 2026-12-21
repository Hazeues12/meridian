// The fortress as a place: a crystal spire on a stone platform wherever the player founds it, growing a building for each
// part they build, with the companion drone floating nearby. Landing on it recharges the hero; each part gives a lasting bonus.
import * as THREE from 'three';
import { PARTS } from '../sim/fortress.js';

const RING = 46; // where the parts stand around the spire
const SPOT = { gym: 0, archive: Math.PI / 2, lab: Math.PI, vault: (3 * Math.PI) / 2 };
const MOOD = { curious: 0x7fd4ff, content: 0x8dffb0, worried: 0xffb067, proud: 0xffe27a };

export class FortressView {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); this.group.name = 'fortress'; this.group.visible = false; scene.add(this.group);
    this.t = 0; this.parts = new Map(); this.local = null;
    const stone = new THREE.MeshStandardMaterial({ color: 0x8b9097, roughness: 0.85 });
    this.glow = new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x2fb8e8, emissiveIntensity: 0.6, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.92 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(62, 66, 4, 6), stone); base.position.y = 2; base.receiveShadow = true; this.group.add(base);
    const steps = new THREE.Mesh(new THREE.CylinderGeometry(24, 28, 3, 6), stone); steps.position.y = 5.5; this.group.add(steps);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(9, 70, 6), this.glow); spire.position.y = 42; spire.castShadow = true; this.group.add(spire);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, s = new THREE.Mesh(new THREE.ConeGeometry(3, 22 + (k % 3) * 8, 6), this.glow); s.position.set(Math.cos(a) * 12, 16 + (k % 3) * 4, Math.sin(a) * 12); s.rotation.z = Math.cos(a) * 0.25; s.rotation.x = -Math.sin(a) * 0.25; this.group.add(s); }
    this.spire = spire;
    this.light = new THREE.PointLight(0x7fd8ff, 0, 220, 1.6); this.light.position.y = 60; this.group.add(this.light);
    // the companion: a small drone with a ring, its light showing its mood
    this.drone = new THREE.Group();
    this.droneCore = new THREE.Mesh(new THREE.SphereGeometry(0.7, 20, 14), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x7fd4ff, emissiveIntensity: 1.2 }));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.12, 8, 28), new THREE.MeshStandardMaterial({ color: 0xcfd6dd, metalness: 0.8, roughness: 0.3 })); ring.rotation.x = Math.PI / 2;
    this.drone.add(this.droneCore, ring); this.drone.name = 'companion'; scene.add(this.drone); this.drone.visible = false;
    this.droneRing = ring; this.dronePos = new THREE.Vector3(); this.stone = stone;
  }

  _part(id) {
    const g = new THREE.Group(), s = this.stone, a = SPOT[id];
    if (id === 'gym') { // training hall: an open arena ring on pillars, with sparring blocks
      const ring = new THREE.Mesh(new THREE.TorusGeometry(11, 1.2, 8, 36), s); ring.rotation.x = Math.PI / 2; ring.position.y = 10; g.add(ring);
      for (let k = 0; k < 8; k++) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.4, 10, 1.4), s), b = (k / 8) * Math.PI * 2; p.position.set(Math.cos(b) * 11, 5, Math.sin(b) * 11); g.add(p); }
      for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.5, 2.5), new THREE.MeshStandardMaterial({ color: 0x6b6f75 })); c.position.set(k * 4 - 4, 1.25, 0); g.add(c); }
    } else if (id === 'archive') { // a glass dome over the record of every rescue
      const dome = new THREE.Mesh(new THREE.SphereGeometry(13, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9bc7ff, metalness: 0.3, roughness: 0.1, transparent: true, opacity: 0.55 }));
      g.add(dome); const core = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 8, 6), this.glow); core.position.y = 4; g.add(core);
    } else if (id === 'lab') { // a cluster of growing crystals
      for (let k = 0; k < 9; k++) { const b = (k / 9) * Math.PI * 2, r = k ? 5 + (k % 3) * 2 : 0, h = 10 + ((k * 7) % 5) * 4; const c = new THREE.Mesh(new THREE.ConeGeometry(1.6 + (k % 2), h, 6), this.glow); c.position.set(Math.cos(b) * r, h / 2, Math.sin(b) * r); c.rotation.z = (k % 3 - 1) * 0.2; g.add(c); }
    } else if (id === 'vault') { // an armored block with a gold door
      const box = new THREE.Mesh(new THREE.BoxGeometry(18, 12, 18), new THREE.MeshStandardMaterial({ color: 0x3c4148, metalness: 0.7, roughness: 0.4 })); box.position.y = 6; g.add(box);
      const door = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 0.8, 24), new THREE.MeshStandardMaterial({ color: 0xd9b45a, metalness: 0.9, roughness: 0.25 })); door.rotation.x = Math.PI / 2; door.position.set(0, 6, 9.2); g.add(door);
    }
    g.position.set(Math.cos(a) * RING, 4, Math.sin(a) * RING); g.lookAt(0, 4, 0); g.rotateY(Math.PI);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.group.add(g); return g;
  }

  /** state: state.fortress; hero: fs; frame / groundAt from the game; night 0..1. Returns where the hero stands relative to it. */
  update(dt, state, hero, frame, groundAt, night) {
    this.t += dt;
    const site = state.site;
    // no fortress yet, or a damaged save
    if (!site || !Number.isFinite(site.lat) || !Number.isFinite(site.lon)) { this.group.visible = false; this.drone.visible = false; this.local = null; return { near: false, dist: Infinity }; }
    const L = frame.toLocal(site.lat, site.lon), gy = groundAt(L.x, L.z);
    this.group.position.set(L.x, gy - 0.5, L.z); this.local = { x: L.x, y: gy + 4, z: L.z };
    const dist = Math.hypot(hero.x - L.x, hero.z - L.z), vdist = Math.hypot(dist, hero.y - (gy + 4));
    this.group.visible = dist < 40000;
    for (const id of state.parts || []) if (PARTS[id] && !this.parts.has(id)) this.parts.set(id, this._part(id));
    this.glow.emissiveIntensity = 0.45 + 0.9 * night + 0.15 * Math.sin(this.t * 1.3);
    this.light.intensity = night * 900;
    this.spire.rotation.y += dt * 0.05;
    // the companion: waits at the spire, comes out to float beside you when you are home
    const home = vdist < 220, c = state.companion || {};
    const target = home ? new THREE.Vector3(hero.x + 2.5, hero.y + 2.2, hero.z + 2.5) : new THREE.Vector3(L.x + 14, gy + 14, L.z);
    if (!this.drone.visible) this.dronePos.copy(target);
    this.dronePos.lerp(target, Math.min(1, dt * 2));
    this.drone.position.set(this.dronePos.x, this.dronePos.y + Math.sin(this.t * 2) * 0.3, this.dronePos.z);
    this.drone.visible = this.group.visible; this.droneRing.rotation.z += dt * 2;
    this.droneCore.material.emissive.setHex(MOOD[c.mood] || MOOD.curious);
    const companionDist = Math.hypot(hero.x - this.drone.position.x, hero.y - this.drone.position.y, hero.z - this.drone.position.z);
    return { near: vdist < 90, home, dist, companionDist };
  }
}
