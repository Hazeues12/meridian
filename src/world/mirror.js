// What the street around the hero looks like from where they stand, kept as a small six-sided picture. Windows, glass towers and car paint
// mirror this instead of a painted sky, so a shopfront shows the houses opposite and a tower shows the tower beside it.
// One side is drawn per frame, into a hidden copy that is swapped in when it is whole.
import * as THREE from 'three';
import { RAW } from './raw-colour.js';
const none = () => { const t = new THREE.CubeTexture(); t.isRenderTargetTexture = false; return t; };
export const MIRROR = { uMir: { value: none() }, uMirP: { value: new THREE.Vector4(0, 0, 0, 0) } }; // where it was taken; w: how much to trust it
export const mirrorUniforms = (sh) => Object.assign(sh.uniforms, MIRROR);
export const MIRROR_GLSL = `
uniform samplerCube uMir; uniform vec4 uMirP;
/** The street seen along R from p. The picture is wrapped on a 26 m ball, about a street's width, so reflections slide as they should. */
vec4 streetMirror(vec3 p, vec3 R, float blur) { vec3 L = p - uMirP.xyz; float d = length(L), w = uMirP.w * (1. - smoothstep(34., 120., d)); if (w < .004) return vec4(0.);
  float b = dot(L, R), c = dot(L, L) - 676., h = b * b - c; vec3 q = d < 26. ? L + R * (-b + sqrt(max(0., h))) : L * .25 + R * 26.; return vec4(min(textureLod(uMir, vec3(-q.x, q.yz), blur).rgb, vec3(6.)), w); }
`;
export class StreetMirror {
  constructor(renderer, scene, size = 256) {
    Object.assign(this, { r: renderer, scene, side: -1, age: 1e9, hide: [] }); this.at = new THREE.Vector3(1e9, 0, 0);
    this.t = [0, 1].map(() => new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })); this.k = 0;
    this.cam = new THREE.CubeCamera(0.4, 2600, this.t[0]); this.cam.coordinateSystem = renderer.coordinateSystem; this.cam.updateCoordinateSystem();
  }
  /** Draws at most one side. Returns true when a new whole picture has just been put in place. */
  step(dt, x, y, z, busy) {
    this.age += dt; const moved = Math.hypot(x - this.at.x, y - this.at.y, z - this.at.z);
    if (this.side < 0) { if (busy || !(this.age > 45 || (moved > 16 && this.age > 2.5) || moved > 400)) { MIRROR.uMirP.value.w = this.live && moved < 400 ? 1 : 0; return false; } this.side = 0; this.next = new THREE.Vector3(x, y, z); }
    const r = this.r, T = this.t[1 - this.k], cam = this.cam.children[this.side], shadow = r.shadowMap.autoUpdate, was = r.getRenderTarget(), raw = RAW.value, info = r.info.autoReset, shown = this.hide.filter((o) => o?.visible), last = this.side === 5;
    this.cam.position.copy(this.next); this.cam.updateMatrixWorld(true); for (const o of shown) o.visible = false;
    r.info.autoReset = false; r.shadowMap.autoUpdate = false; RAW.value = 1; T.texture.generateMipmaps = last;
    try { r.setRenderTarget(T, this.side); r.clear(); r.render(this.scene, cam); } finally { r.setRenderTarget(was); r.shadowMap.autoUpdate = shadow; r.info.autoReset = info; RAW.value = raw; for (const o of shown) o.visible = true; }
    if (!last) { this.side++; return false; }
    this.side = -1; this.age = 0; this.k = 1 - this.k; this.at.copy(this.next); this.live = true; MIRROR.uMir.value = T.texture; MIRROR.uMirP.value.set(this.at.x, this.at.y, this.at.z, 1); return true;
  }
  get texture() { return this.t[this.k].texture; }
  dispose() { MIRROR.uMir.value = none(); MIRROR.uMirP.value.w = 0; for (const t of this.t) t.dispose(); }
}
