// One picture holds a shop window at one metre and a mountain at two hundred kilometres. A plain depth buffer cannot tell such distances apart.
// Writing a logarithm of the distance from every pixel can, but a card that is handed the depth by the shader must shade every hidden wall
// before it can throw it away. A floating-point buffer counted backwards is as fine and lets the card skip what is covered, which in a street is
// most of the work. Cards without it (EXT_clip_control) keep the logarithm.
import * as THREE from 'three';
let has = null;
/** Can this card count depth backwards? Asked once, on a throwaway canvas, because the real one must be made knowing the answer. */
export function reversedDepth() {
  if (has !== null) return has; has = false; if (typeof document === 'undefined') return has;
  try { if (new URLSearchParams(location.search).get('depth') !== 'log') { const c = document.createElement('canvas'); c.width = c.height = 1; const gl = c.getContext('webgl2'); has = !!gl?.getExtension('EXT_clip_control'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); } } catch { has = false; }
  return has;
}
/** After v.project(camera): is the point behind the camera? */
export const behind = (camera, v) => (camera.reversedDepth ? v.z < 0 : v.z > 1);
/** Shader line that draws something a hair nearer than it is: k = .99 counts one per cent of the distance off. */
export const nearerGLSL = (k) => `
#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
 vFragDepth *= ${k};
#endif
#ifdef USE_REVERSED_DEPTH_BUFFER
 gl_Position.z /= ${k};
#endif
`;
/** The screen's own depth is too coarse to count backwards in, so pictures drawn straight to it go through this one and are copied over as they are. */
export class Screen {
  constructor(renderer, samples) { Object.assign(this, { r: renderer, samples, size: new THREE.Vector2(), t: null }); }
  get on() { return !!this.r.capabilities?.reversedDepthBuffer; }
  begin() {
    if (!this.on) return; const { r, size } = this; r.getDrawingBufferSize(size); let t = this.t;
    if (!t) { const d = new THREE.DepthTexture(size.x, size.y, THREE.FloatType); d.minFilter = d.magFilter = THREE.NearestFilter; t = this.t = new THREE.WebGLRenderTarget(size.x, size.y, { samples: this.samples, depthTexture: d, resolveDepthBuffer: false, colorSpace: THREE.SRGBColorSpace }); if (this.samples) t.texture.internalFormat = 'RGBA8'; /* the smoothed copy and the picture must share a format, or the copy fails and the screen stays black */ t.isXRRenderTarget = true; /* tone and colour as on the screen itself */ }
    else if (t.width !== size.x || t.height !== size.y) t.setSize(size.x, size.y);
    r.setRenderTarget(t);
  }
  end() {
    if (!this.on || !this.t) return; const { r, size } = this, gl = r.getContext(), fb = r.properties.get(this.t); r.setRenderTarget(null); if (this.finish) return void this.finish(this.t.texture, size.x, size.y);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb.__webglFramebuffer); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.disable(gl.SCISSOR_TEST);
    gl.blitFramebuffer(0, 0, size.x, size.y, 0, 0, size.x, size.y, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  }
}
