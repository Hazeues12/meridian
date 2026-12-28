// Rendering quality. Low keeps phones fast; Medium adds sun shadows near the hero, filmic tone mapping and sky reflections;
// High adds sharper, farther shadows, full-resolution rendering and bloom so lit windows glow at night. Both finish the picture in world/post.js.
import { keepShaders, trimUploads } from '../core/gpu-thrift.js';
import { WaterLens } from './water-lens.js';
import { TOUCH } from '../core/device.js';
import * as THREE from 'three';
import { Post } from './post.js';
import { easeGrade, LightFinish } from './film.js';
import { RAW, RAW_EXPO, PRINT } from './raw-colour.js';
import { StreetMirror } from './mirror.js';
import { PlanarMirror } from './planar.js';
import './pbr.js';

// The film curve, printed a little richer: deeper shadows and truer colour than the flat default.
const curve = 'color = agxDefaultContrastApprox( color );'; if (!THREE.ShaderChunk.tonemapping_pars_fragment.includes(curve)) throw Error('three.js changed its film curve'); // a missed replacement once left the picture flat for weeks
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(curve, curve + ` color = pow(max(color, vec3(0.)), vec3(${PRINT[0].toFixed(3)})); { float l_ = dot(color, vec3(.2126, .7152, .0722)); color = l_ + ${PRINT[1].toFixed(3)} * (color - l_); }`);

// A surface seen exactly edge-on can come out as no number at all. One such pixel in the street picture (mirror.js) was smeared by its blur over
// everything that reflects it, and every car turned black. No material hands one on.
THREE.ShaderChunk.opaque_fragment += '\n{ float bad_ = dot(gl_FragColor.rgb, vec3(1.)); if (isnan(bad_) || isinf(bad_)) gl_FragColor.rgb = vec3(0.); }\n';

export const QUALITY = [
  { name: 'Low', shadows: 0, ratio: TOUCH ? 1.4 : 1, bloom: false },
  { name: 'Medium', shadows: 1024, shadowR: 260, ratio: 1.25, bloom: false },
  { name: 'High', shadows: 4096, shadowR: 420, ratio: 2, bloom: true },
];

export class Renderer {
  constructor(renderer, scene, camera, sky, level) {
    Object.assign(this, { renderer, scene, camera, sky });
    renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.85; // rolls bright colours off the way film does, so brick stays brick and sky does not turn to paint
    this.envTargets = []; // materials that should reflect the sky (car paint and glass); never scene.environment, which would wash out every building
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envScene = new THREE.Scene();
    this.envMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, gnd: { value: new THREE.Color(0x3d3a35) } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top, hor, gnd; varying vec3 d; void main(){ float y = normalize(d).y; gl_FragColor = vec4(y > 0.0 ? mix(hor, top, pow(y, 0.6)) : mix(hor, gnd, min(1.0, -y * 4.0)), 1.0); }' });
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), this.envMat));
    this.waterLens=new WaterLens();
    // Reflections are not necessary for the initial playable view. Defer
    // the first expensive GPU environment bake until the world has rendered.
    this.envT = 5; this.env = null; this.expo = 1.85;
    this.set(level);
  }

  set(level) {
    const q = QUALITY[level] ?? QUALITY[1], r = this.renderer;
    this.level = level; this.q = q;
    if(level===0&&this.env){
      for(const m of this.envTargets){m.envMap=null;m.needsUpdate=true;}
      this.env.dispose();this.env=null;this.envT=5;this.pmrem.dispose();this.pmrem=new THREE.PMREMGenerator(r);
    }
    for (const m of this.envTargets) { m.userData.metal ??= m.metalness; m.metalness = level ? m.userData.metal : Math.min(0.12, m.userData.metal); m.userData.coat?.(level > 0); } // metal with nothing to reflect turns black
    r.setPixelRatio(Math.min(devicePixelRatio || 1, q.ratio));
    const shadows = q.shadows > 0;
    if (r.shadowMap.enabled !== shadows) { r.shadowMap.enabled = shadows; r.shadowMap.type = THREE.PCFShadowMap; this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); }); }
    const sun = this.sky.sun; sun.castShadow = shadows;
    if(!shadows){sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapPass?.dispose();sun.shadow.mapPass=null;}
    if (this.post && (level === 0 || this.post.fine !== q.bloom)) { this.post.dispose(); this.post = null; }
    if (shadows) {
      sun.shadow.mapSize.set(q.shadows, q.shadows); sun.shadow.map?.dispose(); sun.shadow.map = null;
      const c = sun.shadow.camera; c.left = c.bottom = -q.shadowR; c.right = c.top = q.shadowR; c.near = 10; c.far = 6000; c.updateProjectionMatrix();
      sun.shadow.bias = -0.0009; sun.shadow.normalBias = 1.1; sun.shadow.intensity = 0.97; // the sky and the walls around light what the sun does not
    }
    if (level === 0 && this.mirror) { this.mirror.dispose(); this.mirror = null; } else if (level > 0 && !this.mirror) { this.mirror = new StreetMirror(r, this.scene); this.mirror.hide = this.mirrorHide ?? []; }
    if (level < 2 && this.planar) { this.planar.dispose(); this.planar = null; } else if (level === 2 && !this.planar) this.planar = new PlanarMirror(r, this.scene);
    if (level > 0 && !this.post) this.post = new Post(r, { fine: q.bloom });
  }

  resize() {} // the picture passes follow the canvas by themselves

  /** Shadows follow the hero; reflections follow the sky (refreshed every few seconds). */
  update(dt, hx, hy, hz) {
    const sun = this.sky.sun;
    if (sun.castShadow) {
      const R = this.q.shadowR, snap = (v) => Math.round(v / (R / 64)) * (R / 64); // snap to texel-ish steps so shadows don't shimmer
      const x = snap(hx), z = snap(hz);
      sun.target.position.set(x, hy, z); sun.position.set(x + this.sky.sunDir.x * 3000, hy + this.sky.sunDir.y * 3000, z + this.sky.sunDir.z * 3000);
      sun.target.updateMatrixWorld();
    }
    // The eye opens in the shade and closes in the sun: `lit` says whether the sun reaches the hero.
    this.expo += ((this.level > 0 ? 1.85 : 1.95) * (1 + 0.85 * (1 - (this.lit ?? 1)) * Math.max(0, Math.min(1, this.sky.sunDir.y * 6))) * (1 - 0.24 * Math.max(0, Math.min(1, ((this.high ?? 0) - 120) / 700)) /* a sunlit city seen from above is bright: the eye closes */) - this.expo) * Math.min(1, dt * 1.6); this.renderer.toneMappingExposure = RAW_EXPO.value = this.expo;
    easeGrade(dt, { elev: this.sky.sunDir.y, wet: this.rain ?? 0, grey: this.grey ?? 0, look: this.look ?? 'natural' });
    this.envT += dt;
    if (this.mirror && this.mirrorOn !== false) this.mirrorDue = [hx, hy + 1.6, hz];
    if (this.level>0&&this.envT > 8&&!this.mirror?.live) {
      this.envT = 0; const u = this.sky.uniforms;
      this.envMat.uniforms.top.value.copy(u.uZenith.value); this.envMat.uniforms.hor.value.copy(u.uHorizon.value);
      const old = this.env; this.env = this.pmrem.fromScene(this.envScene, 0, 1, 100); for (const m of this.envTargets) { m.envMap = this.env.texture; m.needsUpdate = !old; } old?.dispose();
    }
  }

  /** One side of the street picture, drawn before the frame. Car paint gets a blurred copy of the whole thing. */
  _mirror() {
    const p = this.mirrorDue; if (!this.mirror || !p) return; const now = performance.now(), dt = Math.min(1, (now - (this.mirrorT ?? now)) / 1000); this.mirrorT = now;
    if (this.mirror.side > 0 && (this.mirTick = (this.mirTick ?? 0) + 1) % 3) return; // the six sides are drawn with rests between, so a new picture never costs six slow frames in a row
    if (!this.mirror.step(dt, p[0], p[1], p[2], (this.speed ?? 0) > 90)) return;
    const old = this.env; this.env = this.pmrem.fromCubemap(this.mirror.texture); for (const m of this.envTargets) { m.envMap = this.env.texture; m.needsUpdate = !old; } old?.dispose();
  }

  /** What hangs in the air just now: a clean day shows faint beams, damp, dust, mist and rain show them plainly. */
  _airlight(night) {
    const a = this.airlightOf?.(this.camera, night); if (!a) return null; const low = 1 - Math.min(1, Math.max(0, this.sky.sunDir.y - 0.05) / 0.6); a.sun = this.sky.sun; a.thick = (0.0007 + 0.0011 * low + 0.0035 * (this.rain ?? 0) + 0.012 * (this.fogThick ?? 0) + 0.0012 * night) * (a.k ?? 1); a.beam = this.clear ?? 1; return a;
  }

  render(night) {
    this._mirror();
    // Zero-instance leaf batches must not trigger shader/program setup.
    // Restore visibility immediately so game state and later spawns are untouched.
    const empty=this.emptyBatches??=[];empty.length=0;
    this.scene.traverseVisible(o=>{if(!o.isInstancedMesh)return;if(o.count===0&&!o.children.length){empty.push(o);o.visible=false;}else trimUploads(o);});
    try{
    if (this.planar && this.waterLevel && (!this.under || (this.planar.k = 0))) { const raw = RAW.value; RAW.value = 1; try { this.planar.draw(this.camera, 1 / 60, this.waterLevel, this.planarHide ?? this.mirrorHide ?? [], this.speed ?? 0); } finally { RAW.value = raw; } }
    if (this.post) this.post.render(this.scene, this.camera, { sunDir: this.sky.sunDir, day: Math.max(0, Math.min(1, this.sky.sunDir.y * 5 + 0.25)), night, speed: this.speed ?? 0, air: this.air ?? 1, wet: this.wet ?? 0, haze: this.scene.fog?.color, clear: this.clear ?? 1, shocks: this.shocks, rain: this.rain ?? 0, dof: this.dof, airlight: this._airlight(night) }); else { if (this.renderer.screen?.on) (this.finish ??= new LightFinish(this.renderer, this.renderer.screen)).night = night; this.renderer.screen?.begin(); this.renderer.render(this.scene, this.camera); this.renderer.screen?.end(); }
    this.waterLens.render(this.renderer,this.camera,this.waterTransition);
    }finally{for(const o of empty)o.visible=true;empty.length=0;keepShaders(this.renderer);}
  }
}
