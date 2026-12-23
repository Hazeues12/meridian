// Rendering quality. Low keeps phones fast; Medium adds sun shadows near the hero, filmic tone mapping and sky reflections;
// High adds sharper, farther shadows, full-resolution rendering and bloom so lit windows glow at night.
import { WaterLens } from './water-lens.js';
import { TOUCH } from '../core/device.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export const QUALITY = [
  { name: 'Low', shadows: 0, ratio: TOUCH ? 1.4 : 1, bloom: false },
  { name: 'Medium', shadows: 1024, shadowR: 260, ratio: 1.25, bloom: false },
  { name: 'High', shadows: 2048, shadowR: 420, ratio: 2, bloom: true },
];

export class Renderer {
  constructor(renderer, scene, camera, sky, level) {
    Object.assign(this, { renderer, scene, camera, sky });
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.45;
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
    this.envT = 5; this.env = null;
    this.set(level);
  }

  set(level) {
    const q = QUALITY[level] ?? QUALITY[1], r = this.renderer;
    this.level = level; this.q = q;
    if(level===0&&this.env){
      for(const m of this.envTargets){m.envMap=null;m.needsUpdate=true;}
      this.env.dispose();this.env=null;this.envT=5;this.pmrem.dispose();this.pmrem=new THREE.PMREMGenerator(r);
    }
    r.setPixelRatio(Math.min(devicePixelRatio || 1, q.ratio));
    const shadows = q.shadows > 0;
    if (r.shadowMap.enabled !== shadows) { r.shadowMap.enabled = shadows; r.shadowMap.type = THREE.PCFShadowMap; this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); }); }
    const sun = this.sky.sun; sun.castShadow = shadows;
    if(!shadows){sun.shadow.map?.dispose();sun.shadow.map=null;sun.shadow.mapPass?.dispose();sun.shadow.mapPass=null;}
    if(!q.bloom&&this.composer){for(const pass of this.composer.passes)pass.dispose?.();this.composer.dispose();this.composer=null;this.bloom=null;}
    if (shadows) {
      sun.shadow.mapSize.set(q.shadows, q.shadows); sun.shadow.map?.dispose(); sun.shadow.map = null;
      const c = sun.shadow.camera; c.left = c.bottom = -q.shadowR; c.right = c.top = q.shadowR; c.near = 10; c.far = 6000; c.updateProjectionMatrix();
      sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
    }
    if (q.bloom && !this.composer) {
      this.composer = new EffectComposer(r);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.35, 0.92); this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
      this.resize();
    }
  }

  resize() { const w = innerWidth, h = innerHeight; this.composer?.setSize(w, h); this.composer?.setPixelRatio(this.renderer.getPixelRatio()); }

  /** Shadows follow the hero; reflections follow the sky (refreshed every few seconds). */
  update(dt, hx, hy, hz) {
    const sun = this.sky.sun;
    if (sun.castShadow) {
      const R = this.q.shadowR, snap = (v) => Math.round(v / (R / 64)) * (R / 64); // snap to texel-ish steps so shadows don't shimmer
      const x = snap(hx), z = snap(hz);
      sun.target.position.set(x, hy, z); sun.position.set(x + this.sky.sunDir.x * 3000, hy + this.sky.sunDir.y * 3000, z + this.sky.sunDir.z * 3000);
      sun.target.updateMatrixWorld();
    }
    this.envT += dt;
    if (this.level>0&&this.envT > 8) {
      this.envT = 0; const u = this.sky.uniforms;
      this.envMat.uniforms.top.value.copy(u.uZenith.value); this.envMat.uniforms.hor.value.copy(u.uHorizon.value);
      const old = this.env; this.env = this.pmrem.fromScene(this.envScene, 0, 1, 100); for (const m of this.envTargets) { m.envMap = this.env.texture; m.needsUpdate = !old; } old?.dispose();
    }
  }

  render(night) {
    // Zero-instance leaf batches must not trigger shader/program setup.
    // Restore visibility immediately so game state and later spawns are untouched.
    const empty=this.emptyBatches??=[];empty.length=0;
    this.scene.traverseVisible(o=>{if(o.isInstancedMesh&&o.count===0&&!o.children.length){empty.push(o);o.visible=false;}});
    try{
    if (this.q.bloom && this.composer && night > 0.25) { this.bloom.strength = 0.1 + 0.3 * night; this.composer.render(); } else this.renderer.render(this.scene, this.camera);
    this.waterLens.render(this.renderer,this.camera,this.waterTransition);
    }finally{for(const o of empty)o.visible=true;empty.length=0;}
  }
}
