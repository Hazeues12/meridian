// Water for the burst-main and storm-surge emergencies. The water is a flat sheet at the site's ground level plus its depth,
// so it fills low ground and stops at rising ground on its own (the terrain hides it where land is higher).
// Freeze breath lowers the incident's hazard; the water freezes from the edge inward as it does, and stays as ice.
import * as THREE from 'three';
import { rawColour } from './raw-colour.js';
import { CURV } from './terrain.js';

const KIND = {
  flood: { R0: 14, R1: 85, grow: 0.9, depth: 0.7, color: [0.36, 0.33, 0.25], column: true },   // muddy street water, a geyser at the break
  storm: { R0: 120, R1: 320, grow: 2.5, depth: 2.2, color: [0.2, 0.29, 0.31], column: false }, // grey sea water pushed inland
};

const VERT = `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uTime, uWave; varying vec2 vUv; varying vec3 vW;
void main() {
  vUv = uv; vec3 p = position;
  vec4 w = modelMatrix * vec4(p, 1.0);
  float r = length(uv - 0.5) * 2.0;
  w.y += uWave * (sin(w.x * 0.21 + uTime * 1.7) * 0.5 + sin(w.z * 0.17 - uTime * 1.3) * 0.5 + sin((w.x + w.z) * 0.6 + uTime * 3.1) * 0.15) * (1.0 - r * r);
  vec2 d = w.xz - cameraPosition.xz; w.y -= dot(d, d) * ${CURV.toExponential(4)};
  vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
  #include <logdepthbuf_vertex>
}`;
const FRAG = `
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor; uniform float uIce, uAlpha, uTime, uNight; varying vec2 vUv; varying vec3 vW;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vUv - 0.5) * 2.0; if (r > 1.0) discard;
  vec3 n = normalize(vec3(dFdx(vW.y) * -6.0, 1.0, dFdy(vW.y) * -6.0));
  vec3 V = normalize(cameraPosition - vW), L = normalize(vec3(0.4, 0.8, 0.3));
  float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0), spec = pow(max(dot(reflect(-L, n), V), 0.0), 60.0);
  float foam = smoothstep(0.82, 1.0, r + 0.08 * sin(uTime * 2.0 + atan(vUv.y - 0.5, vUv.x - 0.5) * 9.0)); // churn at the moving edge
  vec3 water = mix(uColor, vec3(0.62, 0.7, 0.75), fres * 0.6) + spec * 0.8 + foam * 0.35;
  // ice freezes from the edge inward: cracked, bright, opaque
  float iced = step(1.0 - uIce, r) * step(0.001, uIce) + step(0.999, uIce);
  float crack = step(0.93, h(floor(vW.xz * 0.7))) * 0.25;
  vec3 ice = vec3(0.78, 0.88, 0.95) - crack + fres * 0.15 + spec * 0.5;
  vec3 c = mix(water, ice, iced) * mix(1.0, 0.35, uNight);
  float a = uAlpha * mix(0.82, 0.96, iced) * smoothstep(1.0, 0.9, r);
  gl_FragColor = vec4(c, a);
}`;

export class FloodView {
  constructor(scene, { groundAt, night }) {
    this.scene = scene; this.groundAt = groundAt; this.night = night; this.items = new Map(); this.time = 0;
    this.geo = new THREE.PlaneGeometry(2, 2, 64, 64); this.geo.rotateX(-Math.PI / 2); // a finely divided square, cut to a disc in the shader, so the waves have vertices to move
    this.colGeo = new THREE.CylinderGeometry(0.6, 1.6, 1, 16, 1, true);
  }

  _make(kind) {
    const K = KIND[kind];
    const mat = rawColour(new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, extensions: { derivatives: true },
      uniforms: { uTime: { value: 0 }, uWave: { value: kind === 'storm' ? 0.45 : 0.08 }, uColor: { value: new THREE.Color(...K.color) }, uIce: { value: 0 }, uAlpha: { value: 0 }, uNight: this.night } }));
    const mesh = new THREE.Mesh(this.geo, mat); mesh.renderOrder = 2; mesh.frustumCulled = false; mesh.name = `${kind}-water`;
    const g = new THREE.Group(); g.add(mesh);
    let column = null;
    if (K.column) { column = new THREE.Mesh(this.colGeo, new THREE.MeshBasicMaterial({ color: 0xd8e4ea, transparent: true, opacity: 0.7, depthWrite: false })); g.add(column); }
    this.scene.add(g);
    return { K, g, mesh, mat, column, r: K.R0, ice: 0, alpha: 0, fade: 1, age: 0 };
  }

  /** incidents: [{ incident, site }] for active flood and storm emergencies. */
  update(dt, incidents) {
    this.time += dt; const live = new Set();
    for (const { incident: i, site } of incidents) {
      if (!site || !KIND[i.type]) continue;
      live.add(i.id);
      let it = this.items.get(i.id); if (!it) { it = this._make(i.type); this.items.set(i.id, it); }
      it.age += dt;
      const flowing = i.status === 'open' && i.hazard > 0;
      if (flowing) it.r = Math.min(it.K.R1, it.r + it.K.grow * dt * (i.hazard / 100)); // spreads while it still flows
      const frozen = 1 - i.hazard / 100; it.ice += (frozen - it.ice) * Math.min(1, dt * 2);
      it.alpha = Math.min(1, it.alpha + dt * 0.5);
      if (i.status !== 'open') it.fade = Math.max(0, it.fade - dt / 20); // after the emergency the water drains away
      const gy = this.groundAt(site.x, site.z), depth = it.K.depth * (0.4 + 0.6 * Math.min(1, it.age / 40)) * (0.3 + 0.7 * it.fade);
      it.g.position.set(site.x, gy + depth, site.z);
      it.mesh.scale.set(it.r, 1, it.r);
      const u = it.mat.uniforms; u.uTime.value = this.time; u.uIce.value = it.ice > 0.98 ? 1 : it.ice; u.uAlpha.value = it.alpha * Math.min(1, it.fade * 3); u.uWave.value = (i.type === 'storm' ? 0.45 : 0.08) * (1 - it.ice);
      if (it.column) { // the geyser from the broken main: tall while it flows, gone once frozen
        const hgt = 2 + 14 * (i.hazard / 100) * (0.85 + 0.15 * Math.sin(this.time * 9));
        it.column.visible = flowing; it.column.scale.set(1, hgt, 1); it.column.position.y = hgt / 2 - depth;
      }
      it.state = { r: it.r, depth, ice: it.ice, level: gy + depth };
    }
    for (const [id, it] of this.items) if (!live.has(id)) { this.scene.remove(it.g); it.mat.dispose(); it.column?.material.dispose(); this.items.delete(id); }
  }

  /** Water level at a point, or null if dry: for wading people and floating cars. */
  levelAt(x, z) {
    for (const it of this.items.values()) { const p = it.g.position; if (it.ice < 0.98 && Math.hypot(x - p.x, z - p.z) < it.r * 0.95) return p.y; }
    return null;
  }
}
