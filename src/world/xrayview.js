// X-ray vision shows the people inside buildings near the hero, drawn through the walls as glowing figures.
// Occupancy follows the time of day: offices fill in working hours, homes in the evening and at night.
// People trapped in an emergency (fire, collapse, hostages) show in warm red, so the hero can see where to go.
import * as THREE from 'three';

const MAX = 700, R = 70, STOREY = 3.3;
const hash = (n) => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

/** How full a building is at this hour (people per 100 m² of floor). Tall buildings are offices, short ones homes. */
export function occupancy(height, hour) {
  const office = height > 20, day = hour >= 8.5 && hour < 18, evening = hour >= 18 || hour < 7;
  return office ? (day ? 4 : hour >= 7 && hour < 20 ? 1.5 : 0.25) : evening ? 3 : day ? 1.2 : 2;
}

export class XrayView {
  constructor(scene, buildings) {
    this.buildings = buildings; this.t = 0; this.refresh = 0; this.people = [];
    const body = new THREE.CapsuleGeometry(0.24, 1.15, 3, 8); body.translate(0, 0.82, 0);
    const head = new THREE.SphereGeometry(0.17, 10, 8); head.translate(0, 1.72, 0);
    const geo = mergeGeos(body, head);
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(geo, this.mat, MAX); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    scene.add(this.mesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(1.5, 1.5, 1.5); /* a little larger than life, so they read from across a block */ this.p = new THREE.Vector3(); this.c = new THREE.Color();
  }

  /** Fill buildings near (x, z) with people. trapped: Map of building id → number of people in danger there. */
  _populate(x, y, z, hour, trapped) {
    const B = this.buildings, out = [];
    B.queryRadius(x, z, R, (i) => {
      const bb = B.bb, k = 4 * i, w = bb[k + 2] - bb[k], d = bb[k + 3] - bb[k + 1], h = B.top[i] - B.base[i];
      if (w < 3 || d < 3 || h < 2.5) return;
      const floors = Math.max(1, Math.floor(h / STOREY)), area = w * d * 0.7;
      const danger = trapped.get(i) || 0;
      let n = Math.round((area * floors * occupancy(h, hour)) / 100 * (0.6 + 0.8 * hash(i * 7 + 1)));
      n = Math.min(n, 60) + danger;
      for (let j = 0; j < n && out.length < MAX; j++) {
        const s = i * 131 + j * 17;
        for (let tries = 0; tries < 4; tries++) { // a spot inside the footprint, on a real floor
          const px = bb[k] + 1 + (w - 2) * hash(s + tries * 3), pz = bb[k + 1] + 1 + (d - 2) * hash(s + tries * 3 + 1);
          if (!B._pip(i, px, pz)) continue;
          const fl = danger && j >= n - danger ? Math.floor(floors * (0.5 + 0.5 * hash(s + 9))) : Math.floor(floors * hash(s + 2));
          const py = B.base[i] + Math.min(fl, floors - 1) * STOREY + 0.1;
          if (Math.hypot(px - x, py - y, pz - z) > R) break;
          out.push({ x: px, y: py, z: pz, b: i, danger: danger > 0 && j >= n - danger, phase: hash(s + 5) * 6.28, walk: hash(s + 6) < 0.3, yaw: hash(s + 7) * 6.28 });
          break;
        }
      }
    });
    this.people = out;
  }

  update(dt, on, hero, hour, trapped = new Map()) {
    this.t += dt;
    if (!on) { this.mesh.count = 0; this.mesh.visible = false; this.refresh = 0; return; }
    this.mesh.visible = true;
    this.refresh -= dt;
    if (this.refresh <= 0 || this.people.length === 0) { this._populate(hero.x, hero.y, hero.z, hour, trapped); this.refresh = 0.5; }
    let n = 0;
    for (const p of this.people) {
      const sway = p.walk ? Math.sin(this.t * 0.6 + p.phase) * 1.5 : 0, wave = p.danger ? Math.sin(this.t * 6 + p.phase) * 0.15 : 0;
      this.p.set(p.x + Math.cos(p.yaw) * sway, p.y + Math.abs(wave), p.z + Math.sin(p.yaw) * sway);
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, p.yaw);
      const dist = Math.hypot(p.x - hero.x, p.y - hero.y, p.z - hero.z), fade = 1 - Math.max(0, (dist - R * 0.7) / (R * 0.3));
      this.m.compose(this.p, this.q, this.s); this.mesh.setMatrixAt(n, this.m);
      if (p.danger) this.c.setRGB(1, 0.18, 0.12); else this.c.setRGB(0.15, 0.55, 1); this.c.multiplyScalar(0.55 + 0.45 * fade);
      this.mesh.setColorAt(n, this.c); n++;
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
  }

  /** People X-ray can see right now: { total, danger }. */
  get seen() { let d = 0; for (const p of this.people) if (p.danger) d++; return { total: this.people.length, danger: d }; }
}

function mergeGeos(a, b) {
  const pa = a.toNonIndexed().attributes.position, pb = b.toNonIndexed().attributes.position;
  const g = new THREE.BufferGeometry(), arr = new Float32Array(pa.array.length + pb.array.length); arr.set(pa.array, 0); arr.set(pb.array, pa.array.length);
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3)); return g;
}
