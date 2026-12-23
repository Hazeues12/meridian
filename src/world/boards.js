// Many different painted boards in one draw call: each board's artwork is one layer of a texture array, drawn once with the 2D canvas
// and uploaded on its own, so new signs never cost more than a few small uploads a frame.
import * as THREE from 'three';

export class BoardSet {
  /** W x H: pixels of one board. layers: how many different boards can be on show. */
  constructor(scene, { W, H, layers, cap = layers, night, name, screen = false, ticker = false, frontOnly = false }) {
    Object.assign(this, { W, H, layers, cap }); this.owner = new Array(layers).fill(null); this.of = new Map(); this.used = new Uint32Array(layers); this.tick = 0; this.queue = [];
    const c = this.canvas = document.createElement('canvas'); c.width = W; c.height = H; this.ctx = c.getContext('2d', { willReadFrequently: true });
    this.tex = new THREE.DataArrayTexture(new Uint8Array(W * H * 4 * layers), W, H, layers);
    Object.assign(this.tex, { format: THREE.RGBAFormat, colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
    const g = new THREE.BoxGeometry(1, 1, 1); this.attr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.attr.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aBoard', this.attr); // layer, turned (vertical text), lit, second layer
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uT: { value: 0 } }]); this.uniforms.uArt = { value: this.tex }; this.uniforms.uNight = night;
    this.mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, fog: true, defines: {...(screen ? { SCREEN: 1 } : ticker ? { TICKER: 1 } : {}),...(frontOnly?{FRONT_ONLY:1}:{})},
      vertexShader: `attribute vec4 aBoard; varying vec2 vU; varying vec4 vB; varying vec3 vN; varying float vFace;
        #include <common>
        #include <fog_pars_vertex>
        #include <logdepthbuf_pars_vertex>
        void main(){ vU = uv; vB = aBoard; vFace = abs(normal.z) > .5 ? 1. : 0.;
          #ifdef FRONT_ONLY
          vFace = normal.z > .5 ? 1. : 0.;
          #endif
           vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;
          #include <logdepthbuf_vertex>
          #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
            vFragDepth *= .993; // match existing facade depth bias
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
          #ifdef SCREEN // an advert playing: the lettering slides in, the product bounces, the background moves, then the next clip
            float clip = uT / 7. + vB.x * .37, k = floor(clip), s = fract(clip), first = mod(k, 2.), la = first < .5 ? vB.x : vB.w, id = la + floor(k / 2.) * 3.;
            vec3 h1 = .5 + .5 * cos(6.2832 * (fract(id * .381) + vec3(0., .33, .67))), h2 = .5 + .5 * cos(6.2832 * (fract(id * .381 + .28) + vec3(0., .33, .67)));
            float kind = mod(id, 5.); vec2 a2 = vec2(q.x * 2., q.y); float m;
            if (kind < 1.) m = .5 + .5 * sin(a2.x * 9. + a2.y * 5. - uT * 3.); // stripes on the move
            else if (kind < 2.) m = .5 + .5 * sin(length(a2 - vec2(1.6, .5)) * 22. - uT * 5.); // rings from the product
            else if (kind < 3.) { float an = atan(a2.y - .5, a2.x - 1.6); m = step(0., sin(an * 12. + uT * 1.6)); } // turning rays
            else if (kind < 4.) { vec2 c2 = fract(a2 * vec2(9., 9.) + vec2(0., uT * .9)) - .5; m = 1. - smoothstep(.12, .2, length(c2)); } // falling dots
            else m = step(fract(sin(floor(a2.x * 14.) * 12.99) * 437.5) * (.6 + .4 * sin(uT * 4. + floor(a2.x * 14.))), 1. - q.y); // level bars
            h1 *= h1; h2 *= h2; c = mix(h1 * .30, h2 * .50, m * .75) * (.75 + .25 * q.y);
            float in1 = 1. - pow(1. - clamp(s * 5., 0., 1.), 3.), pop = 1. + .10 * sin(uT * 3.2) + (1. - clamp(s * 4. - .6, 0., 1.)) * -.7;
            vec4 ink = q.x < .6 ? texture(uArt, vec3(clamp(q.x + (1. - in1) * .62, 0., .6), q.y, la)) : vec4(0.);
            vec2 ic = (q - vec2(.8, .48 + .03 * abs(sin(uT * 3.2)))) / max(pop, .05) + vec2(.8, .48); if (ic.x > .61 && ic.x < .99 && ic.y > .02 && ic.y < .98) ink = max(ink, texture(uArt, vec3(ic, la)));
            c = mix(c, ink.rgb, ink.a); c += vec3(1.) * smoothstep(.965, 1., s) * .8; // a flash between clips
            float px = fwidth(q.x) * 150.; vec2 led = fract(q * vec2(256., 128.)) - .5; c *= mix(1., 1.35 - 2.2 * dot(led, led) * 1.6, 1. - smoothstep(.15, .5, px)); // the lamps themselves, close up
            c *= mix(1.0, 1.25, uNight);
          #elif defined(TICKER)
            float run = fract(q.x * vB.z + uT * .035 + vB.x * .21); vec4 t4 = texture(uArt, vec3(run, q.y, vB.x)); vec2 led = fract(vec2(q.x * vB.z * 512., q.y * 24.)) - .5; float dots = mix(1., 1.4 - 3.2 * dot(led, led), 1. - smoothstep(.2, .6, fwidth(q.y) * 24.));
            c = vec3(.02, .02, .025) + t4.rgb * dots * mix(1.2, 2.1, uNight);
          #else
            c = texture(uArt, vec3(q, vB.x)).rgb; vec3 ink=c; float sun = .62 + .38 * clamp(vN.y * .4 + .6 + vN.x * .25, 0., 1.);
            c *= mix(sun, mix(.16, 1.25, vB.z), uNight);
            if(vB.w > 1.5 && vFace > .5) {
              float bright=smoothstep(.14,.63,max(ink.r,max(ink.g,ink.b)));
              c += ink*bright*vB.z*mix(.12, vB.w>2.5?.75:1.45,uNight);
            }
            if (vB.w > .5 && vB.w < 1.5 && vFace > .5) { // a string of bulbs running round the edge
              vec2 e = min(q, 1. - q) * vec2(4., 1.); float edge = min(e.x, e.y), way = e.x < e.y ? q.y : q.x * 4., on = step(.5, fract(way * 3.5 - uT * 1.4)), bulb = 1. - smoothstep(.16, .3, length(vec2(fract(way * 7.) - .5, (edge - .055) * 7.)));
              c = mix(c, vec3(1.5, 1.15, .45) * (.3 + 1.6 * on), bulb * step(edge, .12) * vB.z * (.35 + .65 * uNight)); }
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
  add(m, layer, turned = 0, lit = 1, second = 0) { if (this.n >= this.cap) return; this.mesh.setMatrixAt(this.n, m); this.attr.setXYZW(this.n++, layer, turned, lit, second); }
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
