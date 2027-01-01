// Traffic light posts for sim/signals.js: posts, arms, heads and lamps in four draw calls. North America hangs the lights over the far side
// of the junction, Japan lays them on their side, most other places put a post at the stop line.
import { cutGround } from './ground-cut.js';
import * as THREE from 'three';
import { until as till } from '../core/allowance.js';
import { crossingSteps, SCRAMBLES } from './crosswalks.js';
import { NEAR_SURFACE_STEP, applyCurvature } from './terrain.js';
const RED = [2.6, 0.12, 0.08], AMBER = [2.6, 1.25, 0.1], GREEN = [0.1, 2.2, 1.0], OFF = [0.05, 0.05, 0.05];
export class SignalView {
  constructor(scene, { low = false } = {}) {
    this.cap = low ? 90 : 260; this.root = new THREE.Group(); this.root.name = 'Traffic lights'; scene.add(this.root);
    const steel = new THREE.MeshLambertMaterial({ color: 0x4a5157 }), box = new THREE.BoxGeometry(1, 1, 1), M = (g, m, n, name) => { const i = new THREE.InstancedMesh(g, m, n); i.name = name; i.count = 0; i.frustumCulled = false; this.root.add(i); return i; };
    this.post = M(new THREE.CylinderGeometry(0.075, 0.11, 1, 7).translate(0, 0.5, 0), steel, this.cap, 'signal posts'); this.arm = M(box, steel, this.cap, 'signal arms');
    this.head = M(box, new THREE.MeshLambertMaterial({ color: 0xffffff }), this.cap, 'signal heads'); this.lamp = M(new THREE.CircleGeometry(0.115, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), this.cap * 3, 'signal lamps');
    this.crossings = new THREE.Mesh(new THREE.BufferGeometry(), cutGround(applyCurvature(new THREE.MeshLambertMaterial({color:0xd9dad4, emissive:0x242421, emissiveIntensity:.55, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2})))); this.crossings.name='Pedestrian crossing paint'; this.root.add(this.crossings); this.crossings.visible=false;
    this.crossingCount=0; this.o = new THREE.Object3D(); this.c = new THREE.Color(); this.rows = []; this.t = 0;
  }
  *_layout(sig, cam, ground, region) {
    const far = region?.style === 'north', flat = region?.id === 392, side = region?.side ?? 1, O = this.o, rows = []; let n = 0, na = 0;
    const list = [...sig.list].sort((a, b) => Math.hypot(a.x - cam.x, a.z - cam.z) - Math.hypot(b.x - cam.x, b.z - cam.z));
    const put = (mesh, k, x, y, z, yaw, sx, sy, sz, rz = 0) => { O.position.set(x, y, z); O.rotation.set(0, yaw, rz, 'YXZ'); O.scale.set(sx, sy, sz); O.updateMatrix(); mesh.setMatrixAt(k, O.matrix); };
    for (const j of list) for (const a of j.arms) { yield;
      if (!a.inbound || n >= this.cap) continue; const hx = -a.x, hz = -a.z, rx = -hz * side, rz = hx * side, s = far ? 1 : -1; // drivers travel along (hx, hz); r points at their kerb
      const px = j.x + hx * j.r * 0.82 * s + rx * (a.half + 1.1), pz = j.z + hz * j.r * 0.82 * s + rz * (a.half + 1.1), y = ground(px, pz), over = far || flat, H = over ? 6.1 : 3.5, reach = over ? Math.min(a.half + 0.4, 6) : 0.25;
      const yaw = Math.atan2(a.x, a.z), hxp = px - rx * reach, hzp = pz - rz * reach, hy = y + (over ? 5.45 : 2.9);
      put(this.post, n, px, y, pz, 0, 1, H, 1); if (over) put(this.arm, na++, (px + hxp) / 2, y + 5.95, (pz + hzp) / 2, yaw, reach, 0.1, 0.1);
      put(this.head, n, hxp, hy, hzp, yaw, flat ? 1.15 : 0.36, flat ? 0.38 : 1.08, 0.24); this.head.setColorAt(n, this.c.setHex(region?.style === 'north' ? 0xc79a1b : flat ? 0xb9bfc4 : 0x16191b));
      for (let k = 0; k < 3; k++) { const d = (1 - k) * 0.33, sx = flat ? -d * side : 0; put(this.lamp, n * 3 + k, hxp + a.x * 0.13 + Math.cos(yaw) * sx, hy + (flat ? 0 : d), hzp + a.z * 0.13 - Math.sin(yaw) * sx, yaw, 1, 1, 1); }
      rows.push({ j, g: sig.group(j, hx, hz) }); n++;
    }
    this.rows = rows; this.post.count = this.head.count = n; this.arm.count = na; this.lamp.count = n * 3; for (const m of [this.post, this.arm, this.head, this.lamp]) m.instanceMatrix.needsUpdate = true; if (this.head.instanceColor) this.head.instanceColor.needsUpdate = true;
    this._paint(sig);
  }
  *_paintCrossings(sig,cam,ground,region,city) {
    const list=[...sig.list].sort((a,b)=>Math.hypot(a.x-cam.x,a.z-cam.z)-Math.hypot(b.x-cam.x,b.z-cam.z));
    const cells=city?[...city.recs.values()].filter(r=>r.cell?.detail===0&&r.cell.roads).map(r=>r.b):null;
    const scr=[];if(this.toLocal)for(const [la,lo,r] of SCRAMBLES){const q=this.toLocal(la,lo);if(Math.hypot(q.x-cam.x,q.z-cam.z)>500)continue;let arm=null,bd=60;for(const j of sig.list)for(const a of j.arms){const d=Math.hypot(j.x-q.x,j.z-q.z);if(d<bd){bd=d;arm=a;}}scr.push([q.x,q.z,r,arm?Math.atan2(arm.z,arm.x):0]);}
    const paint=yield* crossingSteps(list,region,ground,NEAR_SURFACE_STEP,this.cap>100?100:36,(x,z)=>!cells||cells.some(b=>x>=b.x0&&x<=b.x1&&z>=b.z0&&z<=b.z1),scr);
    const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.BufferAttribute(paint.pos,3));yield;geom.computeVertexNormals();
    this.crossings.geometry.dispose();this.crossings.geometry=geom;this.crossings.visible=paint.count>0;this.crossingCount=paint.count;
  }
  _paint(sig) { this.rows.forEach((r, n) => { const s = sig.colours(r.j)[r.g]; [['red', RED], ['amber', AMBER], ['green', GREEN]].forEach(([name, c], k) => this.lamp.setColorAt(n * 3 + k, this.c.setRGB(...(s === name ? c : OFF)))); }); if (this.lamp.instanceColor) this.lamp.instanceColor.needsUpdate = true; }
  update(dt, sig, cam, { ground, region, above, city }) {
    this.root.visible = above < 260 && sig.list.length > 0; if (!this.root.visible) return;
    const C = { x: cam.x, z: cam.z };
    if (this.v !== sig.version) { const first = this.v === undefined || !this.rows.length; this.v = sig.version; this.job = this._layout(sig, C, ground, region); this.paint = null; this.readyVersion = -1; this.ct = 0; if (first) while (!this.job.next().done); }
    else if (!this.job && (this.t -= dt) <= 0) { this.t = 0.25; this._paint(sig); }
    this.ct = (this.ct ?? 0) - dt; const end = till(1.5), run = (it) => { do { if (it.next().done) return null; } while (performance.now() < end); return it; };
    if (this.job) { this.job = run(this.job); return; } // the old lights and stripes stay until the new ones are laid
    if (!this.paint && this.readyVersion !== (city?.renderVersion ?? 0) && this.ct <= 0) { this.ct = 0.25; this.readyVersion = city?.renderVersion ?? 0; this.paint = this._paintCrossings(sig, C, ground, region, city); }
    if (this.paint) this.paint = run(this.paint);
  }
}
