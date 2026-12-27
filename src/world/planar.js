// Water that mirrors what really stands beside it. The world is drawn a second time as seen from below the water line, at a third of the size, and the
// water shader looks that picture up. High only: it is a second drawing of the scene, kept cheap by skipping shadows, people, sky and small things.
import * as THREE from 'three';
const none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); none.needsUpdate = true;
export const PLANAR = { uPla: { value: none }, uPlaM: { value: new THREE.Matrix4() }, uPlaY: { value: new THREE.Vector4(0, 0, 0, 0) } }; // y of the water, strength, being drawn now
export const PLANAR_GLSL = `uniform sampler2D uPla; uniform mat4 uPlaM; uniform vec4 uPlaY;
vec4 planar(vec3 p, vec3 N) { float w = uPlaY.y * (1. - smoothstep(.5, 1.6, abs(p.y - uPlaY.x))); if (w < .01) return vec4(0.); vec4 q = uPlaM * vec4(p.x, uPlaY.x, p.z, 1.); if (q.w < .01) return vec4(0.); vec2 s = q.xy / q.w; float far = 1. / (1. + q.w * .012); s += N.xz * vec2(.30, .50) * far;
  vec2 e = min(s, 1. - s); float in_ = smoothstep(-.02, .03, min(e.x, e.y)); vec4 c = texture2D(uPla, clamp(s, .002, .998)); c += texture2D(uPla, clamp(s + vec2(0., .006), .002, .998)) + texture2D(uPla, clamp(s - vec2(0., .006), .002, .998)); c /= 3.; return vec4(min(c.rgb / max(c.a, .02), vec3(5.)), c.a * w * in_); }
`;
/** The view from the other side of the plane y = h: where a mirrored eye would stand. Pure apart from `out`, for tests. */
export function mirrorView(camera, h, out) {
  const p = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), f = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld), u = new THREE.Vector3(0, 1, 0).transformDirection(camera.matrixWorld);
  out.position.set(p.x, 2 * h - p.y, p.z); out.up.set(-u.x, u.y, -u.z); out.lookAt(out.position.x + f.x, out.position.y - f.y, out.position.z + f.z); out.updateMatrixWorld(); out.projectionMatrix.copy(camera.projectionMatrix); out.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
  return out;
}
export class PlanarMirror {
  constructor(renderer, scene) { Object.assign(this, { r: renderer, scene, t: 0, on: false, h: 0, size: new THREE.Vector2(), k: 0, skip: 0 }); this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = true; this.target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, generateMipmaps: false }); }
  /** Which water is worth mirroring: the first found ahead of the eye. level(x, z) -> height or null. */
  _find(camera, level) {
    const p = camera.position, d = camera.getWorldDirection(new THREE.Vector3()), l = Math.hypot(d.x, d.z) || 1; let found = null;
    for (const r of [4, 14, 32, 65, 120, 220]) { for (const a of [0, 0.45, -0.45]) { const c = Math.cos(a), s = Math.sin(a), h = level(p.x + (d.x * c - d.z * s) / l * r, p.z + (d.z * c + d.x * s) / l * r); if (h != null) { found = h; break; } } if (found != null) break; }
    this.want = found != null && p.y - found > 0.25 && p.y - found < 260; if (this.want) this.h = found;
  }
  draw(camera, dt, level, hide, speed = 0) {
    if ((this.t -= dt) <= 0) { this.t = 0.35; this._find(camera, level); } const Y = PLANAR.uPlaY.value; this.k += ((this.want ? 1 : 0) - this.k) * Math.min(1, dt * 4); if (Math.abs(Y.x - this.h) > 0.6) this.k = Math.min(this.k, 0.2); Y.x = this.h; Y.y = this.k > 0.02 ? this.k : 0; if (!Y.y) return false;
    if (this.want && (this.skip = !this.skip) && speed < 60 && Y.y > 0.9) return true; // still enough: every other frame is plenty, and the old view's own matrix is used with it
    const r = this.r, { size } = this; r.getDrawingBufferSize(size); const w = Math.max(2, Math.round(size.x / 3)), h = Math.max(2, Math.round(size.y / 3)); if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);
    const c = mirrorView(camera, this.h, this.cam); c.reversedDepth !== camera.reversedDepth && (c._reversedDepth = camera.reversedDepth); c.fov = camera.fov; c.near = camera.near; c.far = camera.far; c.aspect = camera.aspect; c.projectionMatrix.copy(camera.projectionMatrix); c.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    PLANAR.uPlaM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const shown = hide.filter((o) => o?.visible), sh = r.shadowMap.autoUpdate, was = r.getRenderTarget(), info = r.info.autoReset, alpha = r.getClearAlpha(), col = r.getClearColor(new THREE.Color()); for (const o of shown) o.visible = false;
    r.info.autoReset = false; r.shadowMap.autoUpdate = false; Y.z = 1; PLANAR.uPla.value = none;
    try { r.setClearColor(0, 0); r.setRenderTarget(this.target); r.clear(); r.render(this.scene, c); } finally { r.setClearColor(col, alpha); r.setRenderTarget(was); r.shadowMap.autoUpdate = sh; r.info.autoReset = info; Y.z = 0; PLANAR.uPla.value = this.target.texture; for (const o of shown) o.visible = true; }
    return true;
  }
  dispose() { this.target.dispose(); PLANAR.uPla.value = none; PLANAR.uPlaY.value.set(0, 0, 0, 0); }
}
