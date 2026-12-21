// World-ending events, drawn: the asteroid (a lumpy rock that glows as it hits the air) and Eclipse's sunshade
// (a vast dark disc with five glowing anchor nodes). Positions come from sim/catastrophe.js in lat/lon/altitude.
import * as THREE from 'three';
import { localOf } from './globe.js';

export class SkyEvents {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.kind = null; this.t = 0;
  }
  _rock() {
    const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), n = 1 + 0.18 * Math.sin(v.x * 3.1 + v.y * 1.7) * Math.cos(v.z * 2.3) + 0.08 * Math.sin(v.y * 9); v.multiplyScalar(n); p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); return g;
  }
  _setup(kind) {
    this.group.clear(); this.kind = kind; this.parts = [];
    if (kind === 'asteroid') {
      const rock = new THREE.Mesh(this._rock(), new THREE.MeshStandardMaterial({ color: 0x5b534b, roughness: 0.95, emissive: 0xff5a1a, emissiveIntensity: 0 }));
      const glow = new THREE.Mesh(new THREE.SphereGeometry(1.25, 24, 16), new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      const tail = new THREE.Mesh(new THREE.ConeGeometry(1, 6, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb070, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      tail.geometry.translate(0, 3, 0);
      this.group.add(rock, glow, tail); this.parts = { rock, glow, tail };
    } else if (kind === 'sunshade') {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ color: 0x07060c, roughness: 0.4, metalness: 0.8, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
      disc.rotation.x = -Math.PI / 2; this.group.add(disc);
      const nodes = []; for (let i = 0; i < 5; i++) { const n = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xc28bff })); const l = new THREE.PointLight(0xc28bff, 0, 4000, 2); n.add(l); this.group.add(n); nodes.push(n); }
      this.parts = { disc, nodes };
    }
  }
  /** objects: from Catastrophe.objects(); frame: the game's local frame. */
  update(dt, frame, objects, active) {
    this.t += dt;
    if (!active) { if (this.kind) { this.group.clear(); this.kind = null; } return; }
    if (this.kind !== active.kind) this._setup(active.kind);
    const at = (o) => localOf(frame.lat0, frame.lon0, o.lat, o.lon, o.alt);
    if (active.kind === 'asteroid') {
      const o = objects[0], p = at(o), { rock, glow, tail } = this.parts, s = o.r;
      rock.position.set(...p); rock.scale.setScalar(s); rock.rotation.set(this.t * 0.05, this.t * 0.08, 0);
      const heat = Math.max(0, Math.min(1, (150000 - o.alt) / 120000)); // the atmosphere lights it up on the way in
      rock.material.emissiveIntensity = heat * 0.8; glow.position.copy(rock.position); glow.scale.setScalar(s * (1.1 + heat * 0.6)); glow.material.opacity = heat * 0.5;
      tail.position.copy(rock.position); tail.scale.set(s * 0.9, s * (1 + heat * 4), s * 0.9); tail.material.opacity = heat * 0.45;
      tail.lookAt(rock.position.x, rock.position.y + 1, rock.position.z); tail.rotateX(Math.PI / 2);
    } else {
      const shade = objects.find((q) => q.kind === 'shade'), { disc, nodes } = this.parts;
      disc.position.set(...at(shade)); disc.scale.setScalar(shade.r);
      for (const o of objects) { if (o.kind !== 'node') continue; const n = nodes[o.i]; n.visible = !o.dead; n.position.set(...at(o)); n.scale.setScalar(o.r * (1 + 0.15 * Math.sin(this.t * 4 + o.i))); n.rotation.y = this.t; n.children[0].intensity = o.dead ? 0 : 8e6; }
    }
  }
}
