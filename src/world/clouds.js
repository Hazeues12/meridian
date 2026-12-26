// Clouds: clusters of soft billboard puffs at a real cloud base around the hero, as many as the cloud cover says, drifting
// with the wind (real wind when live). Puffs have a little physics: fly through one and it is shoved aside and drifts back,
// and the view fills with mist while you are inside. Lit by the sun (bright tops, grey bases), dark and low in storms.
import * as THREE from 'three';
import { rawColour } from './raw-colour.js';
import { LOW_POWER } from '../core/device.js';
import PUFFS from '../data/local/puffs.js';

const CLUSTERS = 110, PER = LOW_POWER ? 10 : 16, FIELD = 26000; // clusters wrap around the hero within +-FIELD metres

function puffTexture() {
  const t = new THREE.Texture(); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  if (typeof Image !== 'undefined') { const im = new Image(); im.onload = () => { t.image = im; t.needsUpdate = true; }; im.src = PUFFS; } return t;
}

export class Clouds {
  constructor(scene, rng = Math.random) {
    const n = CLUSTERS * PER; this.n = n; this.rng = rng;
    this.home = new Float32Array(n * 3);  // puff offset inside its cluster
    this.push = new Float32Array(n * 3);  // displacement from the hero flying through (decays back)
    this.pv = new Float32Array(n * 3);    // its velocity
    this.cl = new Float32Array(CLUSTERS * 3); // cluster centres (x, z, size)
    for (let c = 0; c < CLUSTERS; c++) { this.cl[c * 3] = (rng() - 0.5) * 2 * FIELD; this.cl[c * 3 + 1] = (rng() - 0.5) * 2 * FIELD; this.cl[c * 3 + 2] = 0.42 + rng() ** 2 * 1.75; } // many small ones, a few great heaps
    this.fat = new Float32Array(n); // a cumulus: wide and low at the rim, piled up in the middle, all on one flat base
    for (let i = 0; i < n; i++) { const k = i % PER, a = k * 2.4 + rng() * 0.9, r = Math.sqrt((k + 0.4) / PER) * (0.85 + rng() * 0.3), s = (1.12 - 0.40 * r) * (0.85 + rng() * 0.35), long = 1.25; this.fat[i] = s; this.home[i * 3] = Math.cos(a) * r * 400 * long; this.home[i * 3 + 1] = 200 * s + Math.max(0, 1 - r * 1.25) * rng() * 330; this.home[i * 3 + 2] = Math.sin(a) * r * 330; }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.aC = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aS = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); // size, alpha, which puff
    this.order = Uint16Array.from({ length: n }, (_, i) => i); this.far = new Float32Array(n); this.sortT = 0;
    geo.setAttribute('aC', this.aC); geo.setAttribute('aS', this.aS); geo.instanceCount = n;
    this.u = { map: { value: puffTexture() }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uShade: { value: new THREE.Color(0.7, 0.72, 0.78) }, uFogCol: { value: new THREE.Color() }, uFogD: { value: 1 / 30000 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uBase: { value: 1600 } };
    this.mat = rawColour(new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec3 aC; attribute vec3 aS; varying vec2 vUv; varying float vA; varying float vHigh; varying float vD; varying vec3 vSun; varying vec2 vRot; varying float vFlip; varying vec2 vCell; varying float vBack; varying float vFoot; varying vec2 vM; uniform vec3 uSunDir; uniform float uBase;
        void main() {
          float id = aS.z, an = (fract(id * 0.618) - 0.5) * 0.7, cs = cos(an), sn = sin(an); vec2 q = position.xy; vFlip = mod(id, 2.0) < 1.0 ? 1.0 : -1.0; vec2 r = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs); r.x *= vFlip; vUv = r + 0.5; vRot = vec2(cs, sn); vCell = vec2(mod(floor(id * 0.5), 2.0), mod(floor(id * 0.25), 2.0)); vA = aS.y;
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
          vec3 wp = aC + (right * position.x + up * position.y) * aS.x;
          vFoot = wp.y - uBase; vM = r * aS.x + id * 173.0; vHigh = clamp((wp.y - uBase) / 620.0, 0.0, 1.0); vSun = vec3(dot(right, uSunDir), dot(up, uSunDir), dot(back, uSunDir)); vBack = pow(clamp(dot(normalize(aC - cameraPosition), uSunDir), 0.0, 1.0), 6.0); // looking toward the sun: thin edges glow
          vec4 mv = viewMatrix * vec4(wp, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        uniform sampler2D map; uniform vec3 uSunCol; uniform vec3 uShade; uniform vec3 uFogCol; uniform float uFogD;
        varying vec2 vUv; varying float vA; varying float vHigh; varying float vD; varying vec3 vSun; varying vec2 vRot; varying float vFlip; varying vec2 vCell; varying float vBack; varying float vFoot; varying vec2 vM;
        float cH(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract(p.x * p.y * 7.31); }
        float cN(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(cH(i), cH(i + vec2(1, 0)), f.x), mix(cH(i + vec2(0, 1)), cH(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          #include <logdepthbuf_fragment>
          if (vUv.x < 0.004 || vUv.y < 0.004 || vUv.x > 0.996 || vUv.y > 0.996) discard; vec4 t = texture2D(map, (vUv + vCell) * 0.5); if (t.a < 0.01) discard;
          float wide = max(fwidth(vM.x), fwidth(vM.y)), curl = cN(vM / 95.0) * 0.5 + cN(vM / 41.0 + 7.0) * 0.28 + mix(0.5, cN(vM / 17.0 + 19.0), smoothstep(22.0, 7.0, wide)) * 0.22; // the torn edge: three sizes of curl
          float foot = smoothstep(-30.0, 55.0, vFoot + (curl - 0.5) * 110.0); // the air lets go of its water at one height, so the underside is level
          t.a = smoothstep(0.16, 0.62, t.a * 1.18 - (1.0 - t.a) * curl * 0.95 - (0.5 - curl) * 0.22) * foot; if (t.a < 0.01) discard;
          vec2 n = t.rg * 2.0 - 1.0; n.x *= vFlip; n = vec2(n.x * vRot.x + n.y * vRot.y, -n.x * vRot.y + n.y * vRot.x); vec3 N = vec3(n, sqrt(max(0.05, 1.0 - dot(n, n))));
          float sun = clamp(dot(normalize(N), vSun) * 0.55 + 0.5, 0.0, 1.0), lit = smoothstep(0.12, 0.95, sun + (curl - 0.5) * 0.42) * (0.3 + 0.7 * t.b); lit = mix(lit * 0.42, 0.1 + lit * 1.02, smoothstep(0.02, 0.6, vHigh + (t.b - 0.5) * 0.25)); // billows lit by the sun, a grey flat base
          lit += vBack * (1.0 - t.a) * 0.28 + vBack * (0.28 + 0.3 * vHigh); vec3 col = mix(uShade, uSunCol, clamp(lit, 0.0, 1.25)); 
          float f = 1.0 - exp(-pow(vD * uFogD, 2.0));
          float near = smoothstep(4.0, 60.0, vD); // fade out right at the camera instead of filling the screen
          gl_FragColor = vec4(mix(col, uFogCol, f * 0.8), t.a * vA * near);
          if (gl_FragColor.a < 0.004) discard;
        }`,
    }));
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
    // overcast deck: a layer of noise-shaped cloud that closes in as cover rises past ~60%, grey from below, white from above
    this.du = { uCover: { value: 0 }, uOff: { value: new THREE.Vector2() }, uTop: { value: new THREE.Color(1, 1, 1) }, uBot: { value: new THREE.Color(0.6, 0.62, 0.66) }, uBelow: { value: 1 }, uFogCol: this.u.uFogCol, uFogD: this.u.uFogD };
    this.deck = new THREE.Mesh(new THREE.PlaneGeometry(2 * FIELD * 1.4, 2 * FIELD * 1.4).rotateX(-Math.PI / 2), rawColour(new THREE.ShaderMaterial({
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
    })));
    this.deck.frustumCulled = false; this.deck.renderOrder = 4; scene.add(this.deck); this.off = new THREE.Vector2();
    this.inside = 0; this.base = 1600; this.cover = 0;
  }

  /** hero: {x,y,z,vx,vy,vz}; w: Weather; sky: Sky (for colours); dt seconds. */
  update(dt, hero, w, sky, scene, land = 0) {
    dt = Math.min(dt, 0.1);
    const cover = w.cloud, storm = w.kind === 'storm' ? 1 : 0;
    this.cover = cover;
    const base = Math.min(land, 5200) * 0.9 + 1600 - 700 * Math.max(storm, w.wet * 0.6, w.snow * 0.6) + (w.kind === 'fog' ? -1300 : 0); // rain and snow clouds sit lower
    this.base += (Math.max(250 + Math.min(land, 5200), base) - this.base) * (1 - Math.exp(-dt / 10));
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
    let inside = 0; const deckOn = Math.max(0, (cover - 0.55) / 0.45), soft = hero.y < this.base + 250 ? 1 - 0.88 * Math.min(1, deckOn * 1.25) : 1; // under a closed sky the heaps melt into the grey
    if ((this.sortT -= dt) <= 0) { this.sortT = 0.3; const D = this.far; this.order.sort((a, b) => D[b] - D[a]); } // far puffs first, so near ones cover them
    for (let j = 0; j < this.n; j++) {
      const i = this.order[j], c = (i / PER) | 0, sz = this.cl[c * 3 + 2], o = i * 3;
      const vis = c < shown ? 1 : 0;
      // puff physics: pushed by the hero's bow wave, spring back to its place in the cluster
      const px = this.cl[c * 3] + H[o] * sz + P[o], py = this.base + H[o + 1] * sz * (1 + storm * 2.5) + P[o + 1], pz = this.cl[c * 3 + 1] + H[o + 2] * sz + P[o + 2];
      const dx = px - hero.x, dy = py - hero.y, dz = pz - hero.z, d = Math.hypot(dx, dy, dz), R = 275 * sz * this.fat[i] * (1 + cover * 0.6);
      if (vis && d < R * 1.6 && hs > 5) { const f = (1 - d / (R * 1.6)) * Math.min(hs, 400) * 2.2 * dt / Math.max(d, 1); V[o] += dx * f; V[o + 1] += dy * f; V[o + 2] += dz * f; }
      for (let k = 0; k < 3; k++) { V[o + k] += (-P[o + k] * 0.08 - V[o + k] * 0.6) * dt; P[o + k] += V[o + k] * dt; }
      if (vis && d < R * 0.55) inside = Math.max(inside, 1 - d / (R * 0.55));
      this.far[i] = d; const w = j * 3; C[w] = px; C[w + 1] = py; C[w + 2] = pz;
      S[w] = R * 2.35; S[w + 1] = vis * soft; S[w + 2] = i;
    }
    this.aC.needsUpdate = true; this.aS.needsUpdate = true;
    this.inside += (inside - this.inside) * (1 - Math.exp(-dt / 0.25));
    // colours: sunlit white by day, warm at dusk, dark grey in storms, dim blue-grey at night
    const night = sky.uniforms.uNight.value, dark = Math.max(storm * 0.6, w.wet * 0.35, cover > 0.85 ? (cover - 0.85) * 2 : 0);
    this.u.uSunCol.value.setRGB(1, 1, 1).lerp(sky.sun.color, 0.25).multiplyScalar((1 - night * 0.88) * (1 - dark * 0.6)).addScalar(0.03); // white, a little warm at dusk
    this.u.uShade.value.setRGB(0.55, 0.60, 0.68).multiplyScalar((1 - night * 0.85) * (1 - dark * 0.55)).addScalar(0.02);
    const sy = sky.sunDir.y, glow = Math.max(0, Math.min(1, (sy + 0.13) / 0.11)) * Math.max(0, Math.min(1, (0.17 - sy) / 0.14)) * (1 - dark); // low sun, and just after it sets, reddens them from the side and below
    if (glow > 0) { const low = Math.max(0, Math.min(1, (0.12 - sy) / 0.2)); (this._warm ??= new THREE.Color()).setRGB(1.15, 0.72 - 0.3 * low, 0.5 - 0.22 * low); this.u.uSunCol.value.lerp(this._warm, glow * 0.85); this._warm.setRGB(0.4, 0.33, 0.42).multiplyScalar(1 - 0.55 * low); this.u.uShade.value.lerp(this._warm, glow * 0.7); }
    this.u.uSunDir.value.copy(sky.sunDir); this.u.uFogCol.value.copy(scene.fog.color); this.u.uFogD.value = scene.fog.density;
    this.u.uBase.value = this.base; this.mesh.visible = shown > 0;
    const deckCover = Math.min(1, Math.max(0, (cover - 0.55) / 0.45) + storm * 0.3);
    this.deck.visible = deckCover > 0.01; this.du.uCover.value = deckCover;
    this.off.x -= wx * dt; this.off.y -= wz * dt; this.du.uOff.value.copy(this.off); // the pattern moves with the wind
    const deckY = this.base + 250; this.deck.position.set(hero.x, deckY, hero.z);
    this.du.uBelow.value = hero.y < deckY ? 1 : 0;
    this.mesh.renderOrder = hero.y < deckY ? 5 : 3; // from above, the deck hides the puffs beneath it
    this.du.uTop.value.copy(this.u.uSunCol.value); this.du.uBot.value.copy(this.u.uShade.value);
    if (Math.abs(hero.y - deckY) < 120 && deckCover > 0.5) this.inside = Math.max(this.inside, (1 - Math.abs(hero.y - deckY) / 120) * deckCover);
  }
}
