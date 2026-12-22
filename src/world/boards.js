// Many different painted boards in one draw call: each board's artwork is one layer of a texture array, drawn once with the 2D canvas
// and uploaded on its own, so new signs never cost more than a few small uploads a frame.
import * as THREE from 'three';

export class BoardSet {
  /** W x H: pixels of one board. layers: how many different boards can be on show. */
  constructor(scene, { W, H, layers, cap = layers, night, name, screen = false }) {
    Object.assign(this, { W, H, layers, cap }); this.owner = new Array(layers).fill(null); this.of = new Map(); this.used = new Uint32Array(layers); this.tick = 0; this.queue = [];
    const c = this.canvas = document.createElement('canvas'); c.width = W; c.height = H; this.ctx = c.getContext('2d', { willReadFrequently: true });
    this.tex = new THREE.DataArrayTexture(new Uint8Array(W * H * 4 * layers), W, H, layers);
    Object.assign(this.tex, { format: THREE.RGBAFormat, colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
    const g = new THREE.BoxGeometry(1, 1, 1); this.attr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.attr.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aBoard', this.attr); // layer, turned (vertical text), lit, second layer
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 } }]); this.uniforms.uArt = { value: this.tex }; this.uniforms.uNight = night;
    this.mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, fog: true, defines: screen ? { SCREEN: 1 } : {},
      vertexShader: `attribute vec4 aBoard; varying vec2 vU; varying vec4 vB; varying vec3 vN; varying float vFace;
        #include <common>
        #include <fog_pars_vertex>
        #include <logdepthbuf_pars_vertex>
        void main(){ vU = uv; vB = aBoard; vFace = abs(normal.z) > .5 ? 1. : 0.; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
          #include <logdepthbuf_vertex>
          #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
            vFragDepth *= .993; // stay in front of the wall it hangs on (see the building material)
          #endif
          #include <fog_vertex>
        }`,
      fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray uArt; uniform float uNight, uT; varying vec2 vU; varying vec4 vB; varying vec3 vN; varying float vFace;
        #include <common>
        #include <fog_pars_fragment>
        #include <logdepthbuf_pars_fragment>
        void main(){
          #include <logdepthbuf_fragment>
          vec2 q = vB.y > .5 ? vec2(1. - vU.y, vU.x) : vec2(vU.x, vU.y); // the canvas is stored bottom row first
          vec3 c;
          #ifdef SCREEN
            float cyc = uT / 9. + vB.x * .37, wipe = smoothstep(.93, 1., fract(cyc)), first = mod(floor(cyc), 2.);
            float la = first < .5 ? vB.x : vB.w, lb = first < .5 ? vB.w : vB.x;
            c = texture(uArt, vec3(q, q.x < wipe ? lb : la)).rgb;
            float px = fwidth(q.x) * 120.; c *= 1. - .18 * (1. - smoothstep(.2, .6, px)) * step(.5, fract(q.y * 72.)); // the rows of lamps, close up
            c *= mix(1.05, 1.75, uNight);
          #else
            c = texture(uArt, vec3(q, vB.x)).rgb; float sun = .62 + .38 * clamp(vN.y * .4 + .6 + vN.x * .25, 0., 1.);
            c *= mix(sun, mix(.16, 1.25, vB.z), uNight);
          #endif
          if (vFace < .5) c = vec3(.07, .075, .08) * mix(1., .4, uNight);
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }` });
    this.mesh = new THREE.InstancedMesh(g, this.mat, cap); this.mesh.name = name; this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(this.mesh);
  }
  begin() { this.n = 0; this.tick++; }
  /** The layer holding this artwork, or -1 while it is still to be painted. */
  layer(id, paint) {
    const l = this.of.get(id); if (l !== undefined) { this.used[l] = this.tick; return l; }
    if (!this.queue.some((q) => q.id === id)) this.queue.push({ id, paint, tick: this.tick }); return -1;
  }
  add(m, layer, turned = 0, lit = 1, second = layer) { if (this.n >= this.cap) return; this.mesh.setMatrixAt(this.n, m); this.attr.setXYZW(this.n++, layer, turned, lit, second); }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.attr.needsUpdate = true; }
  /** Paint a few waiting boards. Returns how many were done. */
  paint(max) {
    let done = 0; const { W, H, ctx } = this;
    while (this.queue.length && done < max) {
      const q = this.queue.shift(); if (this.of.has(q.id) || q.tick < this.tick - 3) continue;
      let l = -1, old = Infinity; for (let i = 0; i < this.layers; i++) { if (this.owner[i] === null) { l = i; break; } if (this.used[i] < old) { old = this.used[i]; l = i; } }
      if (this.owner[l] !== null && old >= this.tick) break; // everything on show is in use
      if (this.owner[l] !== null) this.of.delete(this.owner[l]);
      ctx.setTransform(1, 0, 0, 1, 0, 0); q.paint(ctx, W, H); const d = ctx.getImageData(0, 0, W, H).data, D = this.tex.image.data, row = W * 4;
      for (let y = 0; y < H; y++) D.set(d.subarray((H - 1 - y) * row, (H - y) * row), l * W * H * 4 + y * row);
      this.owner[l] = q.id; this.of.set(q.id, l); this.used[l] = this.tick; this.tex.addLayerUpdate(l); done++;
    }
    if (done) this.tex.needsUpdate = true; return done;
  }
  reset() { this.queue.length = 0; this.mesh.count = 0; }
}
