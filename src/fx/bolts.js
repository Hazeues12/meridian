// Lightning as real jagged lines (particles read as soft dots). One LineSegments object, rebuilt each frame from the
// few bolts alive; each bolt flickers and fades in a fraction of a second, with a forked branch now and then.
import * as THREE from 'three';
const MAX = 3000; // line vertices

export class Bolts {
  constructor(scene) {
    this.list = []; const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3); this.col = new Float32Array(MAX * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
  /** A bolt from a to b: jag sets how far it wanders (m). */
  add(a, b, { jag = null, life = 0.22, color = [0.75, 0.88, 1], fork = true } = {}) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(4, Math.min(24, Math.round(L / 3))), J = jag ?? Math.min(6, L * 0.06), pts = [a];
    for (let k = 1; k < n; k++) { const t = k / n; pts.push([a[0] + (b[0] - a[0]) * t + (Math.random() - 0.5) * J, a[1] + (b[1] - a[1]) * t + (Math.random() - 0.5) * J, a[2] + (b[2] - a[2]) * t + (Math.random() - 0.5) * J]); }
    pts.push(b); this.list.push({ pts, life, t: life, color });
    if (fork && L > 12) { const k = 1 + Math.floor(Math.random() * (n - 2)), p = pts[k], e = [p[0] + (Math.random() - 0.5) * L * 0.3, p[1] - Math.random() * L * 0.15, p[2] + (Math.random() - 0.5) * L * 0.3]; this.add(p, e, { jag: J * 0.7, life: life * 0.7, color, fork: false }); }
  }
  update(dt) {
    let v = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i]; b.t -= dt; if (b.t <= 0) { this.list.splice(i, 1); continue; }
      const k = (b.t / b.life) * (0.6 + Math.random() * 0.4); // flicker as it fades
      for (let j = 0; j < b.pts.length - 1 && v < MAX - 2; j++) for (const p of [b.pts[j], b.pts[j + 1]]) { this.pos.set(p, v * 3); this.col.set([b.color[0] * k, b.color[1] * k, b.color[2] * k], v * 3); v++; }
    }
    const g = this.mesh.geometry; g.setDrawRange(0, v); g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; this.mesh.visible = v > 0;
  }
}
