// Scanned street furniture (Poly Haven, CC0; tools/bake-props.mjs): one picture and one material for all, so a whole street of it costs a few draws.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PROP_INDEX, PROP_DATA } from '../data/street-props.js';
import { bytesFromBase64 } from '../data/pack.js';
let raw = null, mat = null; const buf = (s) => { const b = bytesFromBase64(s); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
/** The shape of one prop, standing on y = 0, in metres. */
export function propShape(id) {
  raw ??= { p: new Int16Array(buf(PROP_DATA.p)), n: new Int8Array(buf(PROP_DATA.n)), u: new Uint16Array(buf(PROP_DATA.u)), i: new Uint16Array(buf(PROP_DATA.i)) }; const [v, vn, i, n] = PROP_INDEX[id], g = new THREE.BufferGeometry(), f = (a, k, d, w) => { const o = new Float32Array(vn * w); for (let q = 0; q < o.length; q++) o[q] = a[v * w + q] / d; g.setAttribute(k, new THREE.BufferAttribute(o, w)); };
  f(raw.p, 'position', 8000, 3); f(raw.n, 'normal', 127, 3); f(raw.u, 'uv', 65535, 2); g.setIndex(new THREE.BufferAttribute(raw.i.slice(i, i + n), 1)); g.computeBoundingSphere(); return g;
}
/** A kerbside heap: four bags and a carton, waiting for collection. */
export function bagHeap() { const at = (id, x, z, r, s = 1, y = 0) => propShape(id).scale(s, s, s).rotateY(r).translate(x, y, z); return mergeGeometries([at('bag', -0.42, 0, 0.4, 1.15), at('bag', 0.12, 0.1, 2.2, 1.25), at('bag', 0.6, -0.04, 4.1, 1.05), at('bag', -0.1, -0.06, 5.3, 0.95, 0.42), at('carton', 1.06, 0.06, 0.5, 1.1)]); }
function picture(b64, srgb) {
  const t = new THREE.Texture(); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4;
  const img = new Image(); img.onload = () => { t.image = img; t.needsUpdate = true; }; img.src = 'data:image/webp;base64,' + b64; return t;
}
export function propMaterial(low = false) {
  if (mat) return mat; mat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.12, color: 0x9a9a9a }); if (typeof Image === 'undefined') return mat;
  const map = picture(PROP_DATA.map, true); map.image = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }); { const c = map.image.getContext('2d'); c.fillStyle = '#8a8a86'; c.fillRect(0, 0, 1, 1); } map.needsUpdate = true; mat.map = map; mat.color.set(0xffffff);
  if (!low) { const n = picture(PROP_DATA.bump, false); n.image = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }); const c = n.image.getContext('2d'); c.fillStyle = '#8080ff'; c.fillRect(0, 0, 1, 1); n.needsUpdate = true; mat.normalMap = n; } return mat;
}
