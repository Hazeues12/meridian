// Clouds: clusters of soft billboard puffs at a real cloud base around the hero, as many as the cloud cover says, drifting
// with the wind (real wind when live). Puffs have a little physics: fly through one and it is shoved aside and drifts back,
// and the view fills with mist while you are inside. Lit by the sun (bright tops, grey bases), dark and low in storms.
import * as THREE from 'three';
import { LOW_POWER } from '../core/device.js';

const CLUSTERS = 110, PER = LOW_POWER ? 9 : 15, FIELD = 26000; // clusters wrap around the hero within +-FIELD metres

function puffTexture() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) { // overlapping soft blobs make a lumpy puff
    const r = S * (0.12 + rnd() * 0.2), x = S / 2 + (rnd() - 0.5) * S * 0.42, y = S / 2 + (rnd() - 0.5) * S * 0.32;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Clouds {
  constructor(scene, rng = Math.random) {
    const n = CLUSTERS * PER; this.n = n; this.rng = rng;
    this.home = new Float32Array(n * 3);  // puff offset inside its cluster
    this.push = new Float32Array(n * 3);  // displacement from the hero flying through (decays back)
    this.pv = new Float32Array(n * 3);    // its velocity
    this.cl = new Float32Array(CLUSTERS * 3); // cluster centres (x, z, size)
    for (let c = 0; c < CLUSTERS; c++) { this.cl[c * 3] = (rng() - 0.5) * 2 * FIELD; this.cl[c * 3 + 1] = (rng() - 0.5) * 2 * FIELD; this.cl[c * 3 + 2] = 0.6 + rng() * 0.9; }
    this.fat = new Float32Array(n); // a cumulus: wide and low at the rim, piled up in the middle, all on one flat base
    for (let i = 0; i < n; i++) { const k = i % PER, a = k * 2.4 + rng() * 0.9, r = Math.sqrt((k + 0.4) / PER) * (0.85 + rng() * 0.3), s = (1.05 - 0.62 * r) * (0.85 + rng() * 0.35), long = 1.25; this.fat[i] = s; this.home[i * 3] = Math.cos(a) * r * 520 * long; this.home[i * 3 + 1] = 200 * s + Math.max(0, 1 - r * 1.25) * rng() * 330; this.home[i * 3 + 2] = Math.sin(a) * r * 430; }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.aC = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aS = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage); // size, alpha
    geo.setAttribute('aC', this.aC); geo.setAttribute('aS', this.aS); geo.instanceCount = n;
    this.u = { map: { value: puffTexture() }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uShade: { value: new THREE.Color(0.7, 0.72, 0.78) }, uFogCol: { value: new THREE.Color() }, uFogD: { value: 1 / 30000 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uBase: { value: 1600 } };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec3 aC; attribute vec2 aS; varying vec2 vUv; varying float vA; varying float vLit; varying float vD; varying float vS; uniform vec3 uSunDir; uniform float uBase;
        void main() {
          float id = float(gl_InstanceID), an = id * 2.399, cs = cos(an), sn = sin(an); vec2 q = position.xy; vUv = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs) * 1.05 + 0.5; vA = aS.y; vS = fract(id * 0.618);
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 wp = aC + (right * position.x + up * position.y) * aS.x;
          float high = clamp((wp.y - uBase) / 620.0, 0.0, 1.0), side = dot(normalize(right * position.x + up * position.y + vec3(1e-4)), uSunDir) * 0.5 + 0.5; vLit = clamp(0.12 + 0.62 * smoothstep(0.0, 0.75, high) + 0.42 * side * (0.45 + 0.55 * high), 0.0, 1.0); // grey flat base, sunlit crown and sunward side
          vec4 mv = viewMatrix * vec4(wp, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        uniform sampler2D map; uniform vec3 uSunCol; uniform vec3 uShade; uniform vec3 uFogCol; uniform float uFogD;
        varying vec2 vUv; varying float vA; varying float vLit; varying float vD; varying float vS;
        void main() {
          #include <logdepthbuf_fragment>
          if (vUv.x < 0. || vUv.y < 0. || vUv.x > 1. || vUv.y > 1.) discard; vec4 t = texture2D(map, vUv); float wisp = texture2D(map, fract(vUv * 2.3 + vS)).a; t.a = smoothstep(0.1, 0.78, t.a - (1.0 - t.a) * (0.65 - wisp) * 0.75); // the edges break up into billows
          vec3 col = mix(uShade, uSunCol, clamp(vLit + (t.r * wisp - 0.55) * 0.16, 0.0, 1.0));
          float f = 1.0 - exp(-pow(vD * uFogD, 2.0));
          float near = smoothstep(4.0, 60.0, vD); // fade out right at the camera instead of filling the screen
          gl_FragColor = vec4(mix(col, uFogCol, f * 0.8), t.a * vA * near);
          if (gl_FragColor.a < 0.004) discard;
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
    // overcast deck: a layer of noise-shaped cloud that closes in as cover rises past ~60%, grey from below, white from above
    this.du = { uCover: { value: 0 }, uOff: { value: new THREE.Vector2() }, uTop: { value: new THREE.Color(1, 1, 1) }, uBot: { value: new THREE.Color(0.6, 0.62, 0.66) }, uBelow: { value: 1 }, uFogCol: this.u.uFogCol, uFogD: this.u.uFogD };
    this.deck = new THREE.Mesh(new THREE.PlaneGeometry(2 * FIELD * 1.4, 2 * FIELD * 1.4).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: this.du, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec2 vW; varying float vD;
        void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xz; vec4 mv = viewMatrix * wp; vD = -mv.z; gl_Position = projectionMatrix * mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        uniform float uCover; uniform vec2 uOff; uniform vec3 uTop; uniform vec3 uBot; uniform float uBelow; uniform vec3 uFogCol; uniform float uFogD;
        varying vec2 vW; varying float vD;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          #include <logdepthbuf_fragment>
          vec2 p = (vW + uOff) / 2600.0; float n = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { n += a * n2(p); p *= 2.1; a *= 0.5; }
          float dens = smoothstep(1.0 - uCover * 1.05, 1.15 - uCover * 0.9, n + 0.15);
          vec3 col = mix(uTop, uBot, uBelow) * (0.85 + 0.3 * n);
          float f = 1.0 - exp(-pow(vD * uFogD * 0.6, 2.0));
          gl_FragColor = vec4(mix(col, uFogCol, f * 0.7), dens * 0.96 * smoothstep(5.0, 80.0, vD));
          if (gl_FragColor.a < 0.004) discard;
        }`,
    }));
    this.deck.frustumCulled = false; this.deck.renderOrder = 4; scene.add(this.deck); this.off = new THREE.Vector2();
    this.inside = 0; this.base = 1600; this.cover = 0;
  }

  /** hero: {x,y,z,vx,vy,vz}; w: Weather; sky: Sky (for colours); dt seconds. */
  update(dt, hero, w, sky, scene) {
    dt = Math.min(dt, 0.1);
    const cover = w.cloud, storm = w.kind === 'storm' ? 1 : 0;
    this.cover = cover;
    const base = 1600 - 700 * Math.max(storm, w.wet * 0.6, w.snow * 0.6) + (w.kind === 'fog' ? -1300 : 0); // rain and snow clouds sit lower
    this.base += (Math.max(250, base) - this.base) * (1 - Math.exp(-dt / 10));
    // drift with the wind (clouds at height move faster than the 10 m wind), wrapping around the hero
    const wx = w.wind.x * 1.6, wz = w.wind.z * 1.6, F = FIELD;
    for (let c = 0; c < CLUSTERS; c++) {
      let x = this.cl[c * 3] + wx * dt, z = this.cl[c * 3 + 1] + wz * dt;
      if (x - hero.x > F) x -= 2 * F; else if (x - hero.x < -F) x += 2 * F;
      if (z - hero.z > F) z -= 2 * F; else if (z - hero.z < -F) z += 2 * F;
      this.cl[c * 3] = x; this.cl[c * 3 + 1] = z;
    }
    const C = this.aC.array, S = this.aS.array, P = this.push, V = this.pv, H = this.home, hs = Math.hypot(hero.vx || 0, hero.vy || 0, hero.vz || 0);
    const shown = Math.round(CLUSTERS * Math.min(1, cover * 1.15)); // more cover, more clusters
    let inside = 0;
    for (let i = 0; i < this.n; i++) {
      const c = (i / PER) | 0, sz = this.cl[c * 3 + 2], o = i * 3;
      const vis = c < shown ? 1 : 0;
      // puff physics: pushed by the hero's bow wave, spring back to its place in the cluster
      const px = this.cl[c * 3] + H[o] * sz + P[o], py = this.base + H[o + 1] * sz * (1 + storm * 2.5) + P[o + 1], pz = this.cl[c * 3 + 1] + H[o + 2] * sz + P[o + 2];
      const dx = px - hero.x, dy = py - hero.y, dz = pz - hero.z, d = Math.hypot(dx, dy, dz), R = 275 * sz * this.fat[i] * (1 + cover * 0.6);
      if (vis && d < R * 1.6 && hs > 5) { const f = (1 - d / (R * 1.6)) * Math.min(hs, 400) * 2.2 * dt / Math.max(d, 1); V[o] += dx * f; V[o + 1] += dy * f; V[o + 2] += dz * f; }
      for (let k = 0; k < 3; k++) { V[o + k] += (-P[o + k] * 0.08 - V[o + k] * 0.6) * dt; P[o + k] += V[o + k] * dt; }
      if (vis && d < R * 0.55) inside = Math.max(inside, 1 - d / (R * 0.55));
      C[o] = px; C[o + 1] = py; C[o + 2] = pz;
      S[i * 2] = R * 2; S[i * 2 + 1] = vis * (0.8 + 0.2 * cover);
    }
    this.aC.needsUpdate = true; this.aS.needsUpdate = true;
    this.inside += (inside - this.inside) * (1 - Math.exp(-dt / 0.25));
    // colours: sunlit white by day, warm at dusk, dark grey in storms, dim blue-grey at night
    const night = sky.uniforms.uNight.value, dark = Math.max(storm * 0.6, w.wet * 0.35, cover > 0.85 ? (cover - 0.85) * 2 : 0);
    this.u.uSunCol.value.setRGB(1, 1, 1).lerp(sky.sun.color, 0.25).multiplyScalar((1 - night * 0.88) * (1 - dark * 0.6)).addScalar(0.03); // white, a little warm at dusk
    this.u.uShade.value.setRGB(0.55, 0.58, 0.64).multiplyScalar((1 - night * 0.85) * (1 - dark * 0.55)).addScalar(0.02);
    this.u.uSunDir.value.copy(sky.sunDir); this.u.uFogCol.value.copy(scene.fog.color); this.u.uFogD.value = scene.fog.density;
    this.u.uBase.value = this.base; this.mesh.visible = shown > 0;
    const deckCover = Math.max(0, (cover - 0.55) / 0.45);
    this.deck.visible = deckCover > 0.01; this.du.uCover.value = deckCover;
    this.off.x -= wx * dt; this.off.y -= wz * dt; this.du.uOff.value.copy(this.off); // the pattern moves with the wind
    const deckY = this.base + 250; this.deck.position.set(hero.x, deckY, hero.z);
    this.du.uBelow.value = hero.y < deckY ? 1 : 0;
    this.mesh.renderOrder = hero.y < deckY ? 5 : 3; // from above, the deck hides the puffs beneath it
    this.du.uTop.value.copy(this.u.uSunCol.value); this.du.uBot.value.copy(this.u.uShade.value);
    if (Math.abs(hero.y - deckY) < 120 && deckCover > 0.5) this.inside = Math.max(this.inside, (1 - Math.abs(hero.y - deckY) / 120) * deckCover);
  }
}
