// What a teleport leaves behind: a "jump scar", a trembling hole in the air where the hero was a moment ago.
// It drags loose things and dust towards it for a few seconds, then closes with a soft thump. At the far end the
// arrival pushes air out: dust, papers and anything loose are thrown back, people nearby stagger.
import * as THREE from 'three';

const CORE = (() => { // a ragged, bright-edged disc of torn air
  if (typeof document === 'undefined') return null;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.42, 'rgba(200,230,255,0.05)'); gr.addColorStop(0.6, 'rgba(220,240,255,0.85)'); gr.addColorStop(0.68, 'rgba(120,170,255,0.35)'); gr.addColorStop(1, 'rgba(80,120,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'destination-out'; // tear the rim unevenly
  for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283, r = S * (0.28 + Math.random() * 0.2); g.beginPath(); g.arc(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, 6 + Math.random() * 14, 0, 6.283); g.fill(); }
  return new THREE.CanvasTexture(c);
})();

export class JumpScars {
  constructor(game) { this.g = game; this.list = []; this.root = new THREE.Group(); game.scene?.add(this.root); }

  /** A scar where the hero left from (p), facing the way they went (dir). */
  open(p, dir = [0, 0, -1], strength = 1) {
    const mat = new THREE.SpriteMaterial({ map: CORE, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.95 });
    const s = new THREE.Sprite(mat); s.position.set(p[0], p[1], p[2]); s.scale.setScalar(3.2 * strength); this.root.add(s);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4 * strength, 0.05, 6, 40), new THREE.MeshBasicMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.position.copy(s.position); ring.lookAt(p[0] + dir[0], p[1] + dir[1], p[2] + dir[2]); this.root.add(ring);
    this.list.push({ s, ring, p: [...p], t: 0, life: 3.5 + strength, k: strength });
    this.g.fx?.emit('spark', p, 30, [0, 0, 0], 2.5 * strength); this.g.fx?.emit('dust', p, 20, [0, 1, 0], 3 * strength);
    this.g.heroics && (this.g.heroics.shake = Math.max(this.g.heroics.shake, 0.35 * strength));
    this.g.audio?.boom?.(10, 0.25 * strength);
  }

  /** The push of air where the hero arrives. */
  arrive(p, strength = 1) {
    const g = this.g; g.fx?.emit('dust', p, 50, [0, 3, 0], 6 * strength); g.fx?.emit('spark', p, 20, [0, 1, 0], 2 * strength);
    if (g.fs?.depth > 0.2 || g.env?.waterColumn?.(p[0], p[2])) g.fx?.emit('spray', p, 40, [0, 6, 0], 5 * strength);
    for (const b of g.physics?.bodies || []) { const ox = b.x - p[0], oy = b.y - p[1], oz = b.z - p[2], d = Math.hypot(ox, oy, oz); if (d > 1 && d < 14 * strength && b.kind !== 'threat') { b.asleep = false; b.pinned = false; const k = (14 * strength - d) * 1.2 / d; b.vx += ox * k; b.vy += 2 + oy * k; b.vz += oz * k; } }
    for (const a of g.traffic?.peds || []) { if (a.rag) continue; const d = Math.hypot(a.x - p[0], a.z - p[2]); if (d < 6 * strength) { a.panicT = Math.max(a.panicT || 0, 3); a.stopT = Math.max(a.stopT || 0, 0.8); } }
    g.heroics && (g.heroics.shake = Math.max(g.heroics.shake, 0.3 * strength)); g.audio?.boom?.(4, 0.35 * strength);
    g.bus?.emit('hero:arrive', { p });
  }

  update(dt) {
    const g = this.g;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const j = this.list[i]; j.t += dt; const u = j.t / j.life, wob = 1 + Math.sin(j.t * 37) * 0.08 + Math.sin(j.t * 13) * 0.06;
      j.s.scale.setScalar(3.2 * j.k * wob * (1 - u * u)); j.s.material.opacity = 0.95 * (1 - u) * (0.75 + 0.25 * Math.sin(j.t * 60));
      j.s.material.rotation += dt * 2.5; j.ring.scale.setScalar(1 + u * 0.6); j.ring.material.opacity = 0.7 * (1 - u);
      // the scar drags things in for a moment: dust spirals, loose debris slides towards it
      if (u < 0.7) {
        if (Math.random() < dt * 40) { const a = Math.random() * 6.283, r = 3 + Math.random() * 5; g.fx?.emit('dust', [j.p[0] + Math.cos(a) * r, j.p[1] - 0.5 + Math.random() * 2, j.p[2] + Math.sin(a) * r], 1, [-Math.cos(a) * r * 1.5, 0.3, -Math.sin(a) * r * 1.5], 0.8); }
        for (const b of g.physics?.bodies || []) { if (b.kind === 'threat' || b === g.powers?.held) continue; const ox = j.p[0] - b.x, oy = j.p[1] - b.y, oz = j.p[2] - b.z, d = Math.hypot(ox, oy, oz); if (d > 0.8 && d < 12) { b.asleep = false; const k = (12 - d) * 0.6 * dt / d * j.k; b.vx += ox * k; b.vy += oy * k; b.vz += oz * k; } }
      }
      if (j.t >= j.life) { this.root.remove(j.s, j.ring); j.s.material.dispose(); j.ring.geometry.dispose(); j.ring.material.dispose(); this.list.splice(i, 1); g.fx?.emit('spark', j.p, 8, [0, 0, 0], 0.6); }
    }
  }
}

/** Places the Blink has been: a jump home costs little, a jump to somewhere only seen on a map costs more. Pure apart from the list. */
export function rememberPlace(list, name, lat, lon, now = Date.now()) {
  if (!name) return list;
  const near = list.find((p) => Math.hypot(p.lat - lat, (p.lon - lon) * Math.cos((lat * Math.PI) / 180)) < 0.05);
  if (near) { near.t = now; near.n = (near.n || 0) + 1; return list; }
  list.push({ name, lat: +lat.toFixed(4), lon: +lon.toFixed(4), t: now, n: 1 });
  list.sort((a, b) => b.t - a.t); if (list.length > 60) list.length = 60; return list;
}
export const jumpCost = (km, known) => Math.round((known ? 14 : 30) + Math.min(30, Math.log10(1 + km) * 6));
