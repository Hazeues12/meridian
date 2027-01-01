import { until as till } from '../core/allowance.js';
import { groundDetail } from './ground-detail.js';
import {decodedPaintRecords} from '../data/decoded-map-paint.js';
import { LOCAL } from '../data/localmap.js';
import { PreciseCoast } from './precise-coast.js';
import { animateWater } from './water.js';
// Real terrain: nested LOD rings of chunk meshes sampled from the analytic HeightField.
import * as THREE from 'three';
import { LOW_POWER, LIGHT, PC_FAST } from '../core/device.js';
import { applySeason } from './season.js';
import { cutGround } from './ground-cut.js';
import { NEAR_DECL, nearUniforms } from './near-photo.js';
import { canopyAt } from '../data/canopy.js';

export const CURV = 1 / (2 * 6371008.8); // Earth curvature: drop = d^2 / 2R, applied in the shader
const CURV_GLSL = `#include <begin_vertex>
       { vec4 wp_ = modelMatrix * vec4(transformed, 1.0); vec2 d_ = wp_.xz - cameraPosition.xz; transformed.y -= dot(d_, d_) * ${CURV.toExponential(4)}; }`;

/** Adds Earth-curvature drop (relative to the camera) to a static-mesh material. */
export function applyCurvature(material) {
  material.onBeforeCompile = (shader) => {
    applySeason(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', CURV_GLSL);
  };
  material.customProgramCacheKey = () => 'curv';
  return material;
}

/** Terrain material with a painted real-map image over the vertex colours: where the map is transparent the terrain colour shows. */
export const NIGHT = { value: 0 }; // 0 day, 1 night: the ground's city lights (main.js keeps it in step with the sky)
export function drapeMaterial(tex, glow = null) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: tex });
  m.onBeforeCompile = (sh) => {
    applySeason(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', CURV_GLSL);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', 'vec4 tx_ = texture2D( map, vMapUv ); diffuseColor.rgb = mix( diffuseColor.rgb * vColor.rgb, tx_.rgb, tx_.a ); { vec4 nq_ = nearPhoto(vGd.xy); np_ = nq_.a; diffuseColor.rgb = mix( diffuseColor.rgb, nq_.rgb, np_ ); }')
      .replace('#include <color_fragment>', '');
    sh.fragmentShader = NEAR_DECL + sh.fragmentShader; nearUniforms(sh);
    if (glow) { sh.uniforms.uGlow = { value: glow }; sh.uniforms.uNightG = NIGHT; sh.fragmentShader = 'uniform sampler2D uGlow; uniform float uNightG;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += texture2D( uGlow, vMapUv ).rgb * uNightG * 1.15 * smoothstep( 110.0, 330.0, length( vViewPosition ) );'); }
  };
  m.customProgramCacheKey = () => (glow ? 'curv-drape-glow-near' : 'curv-drape-near');
  return groundDetail(cutGround(m));
}

// Map image per level: zoom of the vector tiles painted, and image size (smaller on phones). Level 1 shows every street.
export const DRAPE = [
  { zoom: 14, px: LOW_POWER ? 512 : PC_FAST ? 768 : 1024, glow: 256 }, // about 2 m a pixel (4 on phones): real aerial photos are sharp enough to show it
  { zoom: 12, px: LOW_POWER ? 512 : 1024, glow: LOW_POWER ? 512 : 1024 },
  { zoom: 10, px: LOW_POWER ? 384 : 768, glow: LOW_POWER ? 512 : 768 },
  { zoom: LOCAL ? 7 : 6, px: LOW_POWER ? 256 : 512, glow: LOW_POWER ? 384 : 512 },
];

const LEVELS = [
  { size: 2000, n: PC_FAST?64:LOW_POWER ? 80 : 160, radius: LIGHT ? 2200 : LOW_POWER ? 3000 : 3600, drop: 0 }, // phones: a quarter of the triangles close in
  { size: 16000, n: PC_FAST?40:64, radius: 30000, drop: 6 },
  { size: 128000, n: PC_FAST?32:64, radius: 260000, drop: 50 },
  { size: 1024000, n: PC_FAST?24:64, radius: 2200000, drop: 400 },
];

export const NEAR_SURFACE_STEP=LEVELS[0].size/LEVELS[0].n;

/** Cut coarse terrain only where there is continuous finer coverage.
 * Retain a single coarse-cell overlap at open edges to hide LOD height seams. */
export function terrainLODIndices(k,ix,iz,has,flat=null,keepBoundary=false){
 const {size:S,n}=LEVELS[k],N=n+1,indices=[];
 if(flat&&k===0)return mergedIndices(n,null,flat,keepBoundary);
 const cut=flat&&k?new Uint8Array(n*n):null;
 const fine=k>0?LEVELS[k-1].size:0,step=S/n;
 const covered=(x,z)=>has(k-1,Math.floor(x/fine),Math.floor(z/fine));
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  if(k>0){
   const x=ix*S+(i+.5)*step,z=iz*S+(j+.5)*step;
   if(covered(x,z)&&covered(x-step,z)&&covered(x+step,z)&&covered(x,z-step)&&covered(x,z+step)){if(cut)cut[j*n+i]=1;continue;}
  }
  if(cut)continue;
  const a=j*N+i,b=a+1,c=a+N,d=c+1;indices.push(a,c,b,b,c,d);
 }
 return cut?mergedIndices(n,cut,flat,keepBoundary):Uint32Array.from(indices);
}
/** How far a merged square may lie from the real ground, in metres, and how many cells wide it may get, for each ring. Close in, hardly at all: roads lie on it. */
// Further rings never come nearer than 3, 30 and 260 km, where a point of a phone's picture covers about 6, 60 and 570 m: well under half of that.
export const MERGE=LOW_POWER?[{tol:.08,most:8},{tol:2.8,most:8},{tol:24,most:4},{tol:110,most:2}]:[{tol:.03,most:8},{tol:1,most:8},{tol:9,most:4},{tol:60,most:2}];
/** Which squares of 2, 4 and 8 cells are so even that two triangles draw them as well: a bit for each size on the square's first cell. The sea's
 *  edge, and changes of ground colour, keep their points. */
export function* flatness(n,pos,tol,most,wet=null,bed=null,col=null){
 const N=n+1,F=new Uint8Array(n*n),Y=i=>pos[i*3+1];
 for(let s=2,bit=1;s<=most;s*=2,bit*=2)for(let j=0;j<n;j+=s){if(!(j&7))yield;for(let i=0;i<n;i+=s){
  if(s>2){const h=s/2,b=bit/2;if(!(F[j*n+i]&b&&F[j*n+i+h]&b&&F[(j+h)*n+i]&b&&F[(j+h)*n+i+h]&b))continue;}
  const q=j*N+i,a=Y(q),b=Y(q+s),c=Y(q+s*N),d=Y(q+s*N+s),w=wet?wet[q*3]+wet[q*3+1]*256+wet[q*3+2]*65536:0,b0=bed?bed[q]:0;let ok=true;
  for(let v=0;v<=s&&ok;v++)for(let u=0;u<=s;u++){const p=q+v*N+u,x=u/s,z=v/s,y=x+z<=1?a*(1-x-z)+b*x+c*z:d*(x+z-1)+c*(1-x)+b*(1-z);
   if(Math.abs(Y(p)-y)>tol||wet&&wet[p*3]+wet[p*3+1]*256+wet[p*3+2]*65536!==w||bed&&Math.abs(bed[p]-b0)>.5-b0*.04||col&&Math.abs(col[p*3]-col[q*3])+Math.abs(col[p*3+1]-col[q*3+1])>.16){ok=false;break;}}
  if(ok)F[j*n+i]|=bit;
 }}
 return F;
}
/** Triangles over a grid of n x n cells with the even squares merged. A merged square keeps the points its smaller neighbours use, so nothing gapes. */
export function mergedIndices(n,cut,F,keepBoundary=false){
 const N=n+1,size=new Uint8Array(n*n),out=[];
 const whole=(i,j,s)=>{if(!cut)return true;for(let v=0;v<s;v++)for(let u=0;u<s;u++)if(cut[(j+v)*n+i+u])return false;return true;};
 const lay=(i,j,s)=>{if(s>1&&!(F[j*n+i]&s/2&&whole(i,j,s))){const h=s/2;lay(i,j,h);lay(i+h,j,h);lay(i,j+h,h);lay(i+h,j+h,h);return;}if(s===1&&cut?.[j*n+i])return;for(let v=0;v<s;v++)size.fill(s,(j+v)*n+i,(j+v)*n+i+s);};
 for(let j=0;j<n;j+=8)for(let i=0;i<n;i+=8)lay(i,j,8);
 // Two independently merged tile interiors do not know which edge points
 // their neighbour retained. Keep the original shared perimeter vertices
 // rather than interpolating across omitted edge samples. This also matches
 // per-vertex Earth-curvature displacement along the whole same-level seam.
 const at=(i,j)=>i<0||j<0||i>=n||j>=n?(keepBoundary?1:255):size[j*n+i]||255;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const s=size[j*n+i];if(!s||i%s||j%s)continue;const a=j*N+i,b=a+s,c=a+s*N,d=c+s;if(s===1){out.push(a,c,b,b,c,d);continue;}
  const rim=[];const side=(p,step,near)=>{rim.push(p);let t=0;while(t<s){const k=near(t),w=Math.min(s-t,k);t+=w;if(t<s)rim.push(p+step*t);}};
  // round the square the way its triangles turn: down the left, along the bottom, up the right, back along the top
  side(a,N,t=>at(i-1,j+t));side(c,1,t=>at(i+t,j+s));side(d,-N,t=>at(i+s,j+s-1-t));side(b,-1,t=>at(i+s-1-t,j-1));
  if(rim.length===4){out.push(a,c,b,b,c,d);continue;}
  const m=a+(s/2)*N+s/2;for(let q=0;q<rim.length;q++)out.push(m,rim[q],rim[(q+1)%rim.length]);
 }
 return Uint32Array.from(out);
}

/** The first flight frames can leave most of the physical horizon uncovered
 * even while every fine terrain job is valid. This guard uses world-space
 * coarse ownership, not the camera or a new resolution. Existing coarser
 * parents count as coverage; it never queues an extra tile. */
export function horizonCoverKeys(want,chunks,hx,hz,above){
 if(![hx,hz,above].every(Number.isFinite)||above<200||above>1500)return null;
 const r=Math.min(100000,Math.sqrt(2*6371008.8*above)),S=LEVELS[2].size,P=LEVELS[3].size,out=new Set();
 for(const [key,w] of want){
  if(w.k!==2||chunks.has(key))continue;
  const dx=Math.max(w.ix*S-hx,0,hx-(w.ix+1)*S),dz=Math.max(w.iz*S-hz,0,hz-(w.iz+1)*S);
  if(dx*dx+dz*dz>r*r)continue;
  const parent=`3:${Math.floor(w.ix*S/P)}:${Math.floor(w.iz*S/P)}`;
  if(!chunks.has(parent))out.add(key);
 }
 return out.size?out:null;
}

// Stylised land tint from real geography: boxes of well-known arid / forest / ice regions (lat0,lat1,lon0,lon1).
const DESERTS = [[15, 31, -17, 36], [12, 32, 35, 60], [36, 46, 85, 120], [-31, -18, 118, 142], [26, 36, -118, -103], [-28, -17, 12, 26], [-28, -18, -71, -68], [24, 34, 60, 74]];
const inBox = (lat, lon, b) => lat >= b[0] && lat <= b[1] && lon >= b[2] && lon <= b[3];
const noise = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };

export function biomeColor(c, lat, lon, h, ny, nyBlend) {
  if (h <= 0) { // sea surface tinted by depth
    const d = Math.min(1, -h / 3500), sh = Math.min(1, -h / 80);
    c.setRGB(0.10 - 0.08 * d, 0.40 - 0.31 * d - 0.05 * sh, 0.55 - 0.40 * d - 0.04 * sh);
    return;
  }
  const alat = Math.abs(lat), n = noise(lat * 40, lon * 40);
  let r = 0.25, g = 0.33, b = 0.2; // temperate countryside (fields, woods and lawns the map does not detail)
  if (alat > 55) { r = 0.36; g = 0.42; b = 0.34; }
  for (const box of DESERTS) if (inBox(lat, lon, box)) { r = 0.70; g = 0.58; b = 0.38; break; }
  if (alat < 12) { r = 0.12; g = 0.34; b = 0.14; }
  const rock = Math.min(1, Math.max(0, (h - 1800) / 1800 + (1 - ny) * 1.4));
  r += (0.43 - r) * rock; g += (0.40 - g) * rock; b += (0.38 - b) * rock;
  const snow = alat > 72 ? 1 : Math.min(1, Math.max(0, (h - (4200 - alat * 40)) / 800));
  r += (0.95 - r) * snow; g += (0.96 - g) * snow; b += (0.98 - b) * snow;
  const v = 0.92 + n * 0.16; r *= v; g *= v; b *= v;
  if (nyBlend > 0) { // urban ground under the city
    r += (0.56 - r) * nyBlend; g += (0.56 - g) * nyBlend; b += (0.53 - b) * nyBlend;
  }
  c.setRGB(r, g, b);
}

export class Terrain {
  constructor(scene, hf, frame, water = null) {
    this.scene = scene; this.hf = hf; this.frame = frame;
    this.group = new THREE.Group(); scene.add(this.group);
    this.chunks = new Map();this.surfaceVersion=0;
    this.queue = [];
    this.water = water;
    this.coast = water ? new PreciseCoast(scene,water,applyCurvature) : null;
    this.coast?.setFrame(frame);
    this.material = this._withSea(groundDetail(cutGround(applyCurvature(new THREE.MeshLambertMaterial({ vertexColors: true })))));
    this._c = new THREE.Color();
    this.keepMergeBoundary = this.horizonCover = true; // neighbouring tiles share every point of their common edge; the far ground all round comes before the fine ground in front (both by Mason's other AI, measured on real tiles)
    this.budget = 2;this.tasks=new Map();this.revisions=new Map();this.timeSlice=typeof document!=='undefined'?(PC_FAST?5:9):Infinity;
    this.dirty = new Set(); // chunks whose ground got finer data since they were built
    this.drape = null;      // DrapeClient (set by the game when map tiles can be fetched)
    this.drapes = new Map(); // chunk key -> { tex, mat, bitmap } or { failedAt }
    this.drapeInflight = 0;this.previewJobs=new Map();this.previewKeys=new Map();
    this.stats = { drapes: 0, drapeFailed: 0 };
  }

  _withSea(mat) {
    if (!this.water) return mat;
    mat.userData.water = this.water;
    return animateWater(mat, true, LOW_POWER);
  }

  refreshAll(){for(const k of new Set([...this.chunks.keys(),...this.tasks.keys()]))this.dirty.add(k);this.tasks.clear();}

  /** New elevation arrived for a lat/lon box: rebuild the chunks it touches (the old mesh stays until the new one is ready). */
  invalidate(B) {
    const a = this.frame.toLocal(B.north, B.west), b = this.frame.toLocal(B.south, B.east);
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), z0 = Math.min(a.z, b.z), z1 = Math.max(a.z, b.z);
    for (const key of new Set([...this.chunks.keys(),...this.tasks.keys()])) {
      const [k, ix, iz] = key.split(':').map(Number), S = LEVELS[k].size;
      if (ix * S < x1 && (ix + 1) * S > x0 && iz * S < z1 && (iz + 1) * S > z0) {this.dirty.add(key);this.revisions.set(key,(this.revisions.get(key)??0)+1);}
    }
  }

  setFrame(frame) { this.frame = frame; this.clear();this.drapeInflight=0;this.drape?.recenter?.();this.previewDrape?.recenter?.();this.previewJobs.clear();this.previewKeys.clear(); this.coast?.setFrame(frame); }
  /** Paint every ground image again (after switching aerial photos on or off). The old image stays until the new one is ready. */
  /** Once a ground picture is on the graphics chip, the unpacked copy (a megabyte or four each, over a hundred on a phone) is let go. The minimap keeps a small one. */
  _letGo(d, key) {
    const big = (t, k) => { if (!t) return; t.onUpdate = () => { t.onUpdate = null; const b = d[k], now = this.drapes.get(key), all = now && now !== d && now[k] === b ? [d, now] : [d]; /* a repaint under way carries the same picture */ if (!b?.close) return; let small = null; if (k === 'bitmap') { const lv = +key[0], n = lv === 0 ? 96 : lv === 1 ? 256 : 0; if (n && typeof document !== 'undefined') { const c = Object.assign(document.createElement('canvas'), { width: n, height: n }); c.getContext('2d').drawImage(b, 0, 0, n, n); small = c; } } for (const o of all) { o[k] = small; o.sent = true; } if (small) this.tones = (this.tones ?? 0) + 1; b.close(); }; };
    big(d.tex, 'bitmap'); big(d.glow, 'glowBitmap');
  }
  /** The colour the picture of the ground has here, [r, g, b] 0 to 1 as displayed, softened over some metres. Null while no picture is ready. */
  toneAt(x, z) {
    for (const k of [0, 1]) { const S = LEVELS[k].size, ix = Math.floor(x / S), iz = Math.floor(z / S), d = this.drapes.get(`${k}:${ix}:${iz}`), c = d?.bitmap; if (!c?.getContext) continue; if (d.toneOf !== c) { const n = 48, t = Object.assign(document.createElement('canvas'), { width: n, height: n }).getContext('2d', { willReadFrequently: true }); t.drawImage(c, 0, 0, n, n); d.tone = t.getImageData(0, 0, n, n).data; d.toneOf = c; }
      const o = 4 * (Math.min(47, Math.floor((z / S - iz) * 48)) * 48 + Math.min(47, Math.floor((x / S - ix) * 48))); return [d.tone[o] / 255, d.tone[o + 1] / 255, d.tone[o + 2] / 255]; }
    return null;
  }
  /** After the graphics chip lost everything: pictures whose copy is gone must be painted again. */
  contextRestored() { for (const [key, d] of [...this.drapes]) if (d.sent) { this._dropDrape(key); const c = this.chunks.get(key); if (c) c.material = this.material; } }
  repaintDrapes() { for (const d of this.drapes.values()) if (!d.loading) d.retryAt = 1; }
  clear() {
    for (const m of this.chunks.values()) { this.group.remove(m); m.geometry.dispose(); }
    this.chunks.clear();this.tasks.clear();this.revisions.clear();this.surfaceVersion++; this.queue.length = 0; this.dirty.clear();this._lodChanged=true;
    for (const key of [...this.drapes.keys()]) this._dropDrape(key);
  }
  _dropDrape(key) {
    const d = this.drapes.get(key); if (!d) return;
    d.tex?.dispose(); d.glow?.dispose(); d.mat?.dispose(); d.bitmap?.close?.(); d.glowBitmap?.close?.();
    this.drapes.delete(key);
  }
  /** Tree canopy seen in the aerial photo at a spot, 0-1, or -1 where no sharp photo is loaded. */
  canopyAt(x, z) { const S = LEVELS[0].size, c = this.drapes.get(`0:${Math.floor(x / S)}:${Math.floor(z / S)}`)?.canopy; return c ? canopyAt(c, x, z) : -1; }
  /** Tree crowns seen in the aerial photos within r of a spot: [[x, z, size 0-1, distance]], nearest first. */
  crownsNear(x, z, r0, r1) {
    const S = LEVELS[0].size, out = []; for (let i = Math.floor((x - r1) / S); i <= Math.floor((x + r1) / S); i++) for (let j = Math.floor((z - r1) / S); j <= Math.floor((z + r1) / S); j++) { const c = this.drapes.get(`0:${i}:${j}`)?.canopy; if (!c?.crowns) continue; for (let k = 0; k < c.crowns.length; k += 3) { const px = c.x0 + c.crowns[k] * S, pz = c.z0 + c.crowns[k + 1] * S, d = Math.hypot(px - x, pz - z); if (d >= r0 && d < r1) out.push([px, pz, c.crowns[k + 2], d]); } }
    return out.sort((a, b) => a[3] - b[3]);
  }
  /** The water colours measured in the photo here, by kind, or null. */
  waterTone(x, z) { const S = LEVELS[0].size; return this.drapes.get(`0:${Math.floor(x / S)}:${Math.floor(z / S)}`)?.water ?? null; }
  hasAerial(x,z){
    const S=LEVELS[0].size,k=`0:${Math.floor(x/S)}:${Math.floor(z/S)}`;
    return this.drapes.get(k)?.aerial==='ok';
  }
  /** Settlements named on the ground images that are up: [{ name, cls, x, z }]. */
  placeNames() { const out = []; for (const d of this.drapes.values()) if (d.places) out.push(...d.places); return out; }
  /** Map images ready for a level, for the minimap: [{ bitmap, x0, z0, S }]. */
  drapeImages(k) {
    const out = [], S = LEVELS[k].size;
    for (const [key, d] of this.drapes) { if (!d.bitmap) continue; const [kk, ix, iz] = key.split(':').map(Number); if (kk === k) out.push({ bitmap: d.bitmap, x0: ix * S, z0: iz * S, S }); }
    return out;
  }
  _applyPreview(key,res,job=null){
    const d=this.drapes.get(key);
    if(!this.chunks.has(key)||job&&d!==job||!job&&(d?.bitmap||d?.sent)&&!d.previewLoaded){
      res.bitmap?.close?.();res.glow?.close?.();return;
    }
    const target=d??{};
    target.tex?.dispose();target.mat?.dispose();target.bitmap?.close?.();target.glow?.dispose();target.glowBitmap?.close?.();
    const tex=new THREE.Texture(res.bitmap);tex.flipY=false;tex.colorSpace=THREE.SRGBColorSpace;tex.needsUpdate=true;
    const mat=this._withSea(drapeMaterial(tex));
    Object.assign(target,{tex,mat,bitmap:res.bitmap,glow:null,glowBitmap:null,aerial:res.aerial??'none',previewLoaded:true,retryAt:1,sent:false});this._letGo(target,key);
    this.drapes.set(key,target);this.chunks.get(key).material=mat;
    this.stats.previews=(this.stats.previews??0)+1;
  }
  _requestLocalPreviews(want){
    if(!this.previewDrape?.ok||!this.localMap)return;
    const todo=[...want.values()].filter(w=>w.k===0).sort((a,b)=>a.d-b.d);
    for(const w of todo){
      if(this.previewJobs.size>=(this.stabilityTier>=2?1:2))break;
      const L=LEVELS[w.k],key=`${w.k}:${w.ix}:${w.iz}`,d=this.drapes.get(key);
      if(!this.chunks.has(key)||this.previewJobs.has(key)||(d?.bitmap||d?.sent)&&!d.previewLoaded||d?.aerial==='ok'||d?.vectorPreview)continue;
      const recs=this.localMap(w.ix*L.size,w.iz*L.size,L.size);
      if(!recs.length)continue;
      const stamp=recs.map(r=>r.key+':'+r.tile.arrays.r_v.length).sort().join('|');
      if(this.previewKeys.get(key)===stamp)continue;
      const token={frame:this.frame,stamp};this.previewKeys.set(key,stamp);this.previewJobs.set(key,token);
      this.previewDrape.paint({edge:true,kind:'decoded',x0:w.ix*L.size,z0:w.iz*L.size,S:L.size,px:DRAPE[0].px,records:decodedPaintRecords(recs)})
        .then(res=>{if(this.previewJobs.get(key)!==token||this.frame!==token.frame){res.bitmap?.close?.();return;}
          if(this.drapes.get(key)?.vectorPreview){res.bitmap?.close?.();return;}
          this._applyPreview(key,res);
        }).catch(()=>{if(this.previewJobs.get(key)===token)this.previewKeys.delete(key);})
        .finally(()=>{if(this.previewJobs.get(key)===token)this.previewJobs.delete(key);});
    }
  }
  _requestDrapes(want) {
    if(PC_FAST&&!this.ascentLoad)this._requestLocalPreviews(want);
    if (!this.drape?.ok) return;
    const todo = [];
    for (const w of want.values()) {
      const key = `${w.k}:${w.ix}:${w.iz}`, d = this.drapes.get(key);
      if (!this.chunks.has(key) || d?.loading || (d && (!d.retryAt || Date.now() < d.retryAt))) continue;
      todo.push({ key, ...w });
    }
    todo.sort((a, b) => a.k - b.k || a.d - b.d);
    for (const w of todo) {
      if (this.drapeInflight >= (this.ascentLoad||this.stabilityTier>=1?1:PC_FAST?2:LIGHT ? 1 : LOW_POWER ? 2 : 3)) break;
      const key = w.key, L = LEVELS[w.k], D = DRAPE[w.k];
      const previous=this.drapes.get(key);
      const job = { ...previous, loading: true },frame=this.frame;
      this.drapes.set(key, job); this.drapeInflight++;
      this.drape.paint({ edge: true, origin: { lat: this.frame.lat0, lon: this.frame.lon0 }, x0: w.ix * L.size, z0: w.iz * L.size, S: L.size, px: D.px, zoom: D.zoom, glow: D.glow, sea: w.k >= 2, streetMeshes:w.k===0,progressive:PC_FAST,fast:PC_FAST },PC_FAST?res=>{
          if(this.drapes.get(key)!==job||frame!==this.frame){res.bitmap?.close?.();return;}
          this._applyPreview(key,res,job);job.vectorPreview=true;
        }:null)
        .then((res) => {
          if (this.drapes.get(key)!==job || !this.chunks.has(key)) { res.bitmap.close?.(); res.glow?.close?.(); return; }
          const tex = new THREE.Texture(res.bitmap);
          tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true;
          let glow = null; if (res.glow) { glow = new THREE.Texture(res.glow); glow.flipY = false; glow.colorSpace = THREE.SRGBColorSpace; glow.anisotropy = 4; glow.needsUpdate = true; }
          const bare = drapeMaterial(tex, glow); if (glow && res.sea) bare.userData.seaMask = true; const mat = this._withSea(bare);
          this._dropDrape(key);
          this.drapes.set(key, { tex, glow, mat, bitmap: res.bitmap, glowBitmap: res.glow, places: res.places,aerial:res.aerial, water: res.water, canopy: res.canopy ? { ...res.canopy, x0: w.ix * L.size, z0: w.iz * L.size, S: L.size } : job.canopy, retryAt: res.partial ? Date.now()+45000 : 0 }); this._letGo(this.drapes.get(key), key); this.chunks.get(key).material = mat; this.stats.drapes++; if (res.canopy) this.canopyVersion = (this.canopyVersion ?? 0) + 1;
        })
        .catch(() => { if (this.drapes.get(key)===job && this.chunks.has(key)) { const {loading,...kept}=job;this.drapes.set(key,{...kept,retryAt:Date.now()+(PC_FAST?12000:45000)});this.stats.drapeFailed++; } })
        .finally(() => { if(this.frame===frame)this.drapeInflight--; });
    }
  }

  /** Analytic ground height in local coordinates (sea level is the floor). */
  groundAt(x, z) {
    const ll = this.frame.toLL(x, z);
    return Math.max(0, this.hf.heightAt(ll.lat, ll.lon));
  }

  /** Ground drawn beneath nearby scenery, including the same diagonal as _build. */
  _meshHeight(x,z,k){
    const S=LEVELS[k].size,n=LEVELS[k].n,N=n+1,ix=Math.floor(x/S),iz=Math.floor(z/S);
    const P=this.chunks.get(`${k}:${ix}:${iz}`)?.geometry.attributes.position.array;
    if(!P)return null;
    const u=(x-ix*S)*n/S,v=(z-iz*S)*n/S,i=Math.min(n-1,Math.max(0,Math.floor(u))),j=Math.min(n-1,Math.max(0,Math.floor(v))),a=u-i,b=v-j,q=j*N+i;
    const y=o=>P[o*3+1];
    return a+b<=1?y(q)*(1-a-b)+y(q+1)*a+y(q+N)*b:y(q+N+1)*(a+b-1)+y(q+N)*(1-a)+y(q+1)*(1-b);
  }
  surfaceAt(x,z){return this._meshHeight(x,z,0)??this.groundAt(x,z);}
  /** How much of the drawn picture is sea here, 0 to 1: the surveyed coast where there is one, else the terrain's own water paint. */
  seaPaintAt(x,z){
    const u=this.coast?.water.uniforms;
    if(u?.uCoastEnabled.value>.5){const read=(m,r)=>{const a=(x-r.x)*r.z,b=(z-r.y)*r.w,t=m.value?.image;if(!t||a<0||b<0||a>=1||b>=1)return null;const X=a*t.width-.5,Y=b*t.height-.5,i=Math.floor(X),j=Math.floor(Y),f=X-i,g=Y-j,P=(q,w)=>t.data[Math.min(t.height-1,Math.max(0,w))*t.width+Math.min(t.width-1,Math.max(0,q))]/255;return (P(i,j)*(1-f)+P(i+1,j)*f)*(1-g)+(P(i,j+1)*(1-f)+P(i+1,j+1)*f)*g;};
      const v=read(u.uCoastDetail,u.uCoastDetailRect.value)??read(u.uCoastMask,u.uCoastRect.value);if(v!=null)return v;}
    for(let k=0;k<LEVELS.length;k++){
      const S=LEVELS[k].size,n=LEVELS[k].n,N=n+1,ix=Math.floor(x/S),iz=Math.floor(z/S),A=this.chunks.get(`${k}:${ix}:${iz}`)?.geometry.attributes.aWater;if(!A)continue;
      const u2=(x-ix*S)*n/S,v=(z-iz*S)*n/S,i=Math.min(n-1,Math.max(0,Math.floor(u2))),j=Math.min(n-1,Math.max(0,Math.floor(v))),a=u2-i,b=v-j,q=j*N+i,y=(o)=>A.getX(o);
      return a+b<=1?y(q)*(1-a-b)+y(q+1)*a+y(q+N)*b:y(q+N+1)*(a+b-1)+y(q+N)*(1-a)+y(q+1)*(1-b);
    }
    return null;
  }
  /** Pure decoration follows the displayed LOD instead of floating above it.
   * Physical movement intentionally keeps the finer ground query. */
  scenerySurfaceAt(x,z){for(let k=0;k<LEVELS.length;k++){const y=this._meshHeight(x,z,k);if(y!=null)return y;}return this.groundAt(x,z);}

  _wanted(hx, hz) {
    const want = new Map(), lo = this.minLevel || 0; // high up, the finest rings are too small to see: start coarser
    LEVELS.forEach((L, k) => {
      if (k < lo) return;
      const ix0 = Math.floor((hx - L.radius) / L.size), ix1 = Math.floor((hx + L.radius) / L.size);
      const iz0 = Math.floor((hz - L.radius) / L.size), iz1 = Math.floor((hz + L.radius) / L.size);
      const inner = k > lo ? LEVELS[k - 1].radius : -1;
      for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        const cx = (ix + 0.5) * L.size, cz = (iz + 0.5) * L.size;
        const d = Math.hypot(cx - hx, cz - hz);
        if (d > L.radius + L.size * 0.71) continue;
        if (k > 0 && d + L.size * 0.71 < inner) continue; // completely inside the finer ring
        want.set(`${k}:${ix}:${iz}`, { k, ix, iz, d });
      }
    });
    return want;
  }

  update(hx, hz, above = 0, speed = 0) {
    this.coast?.update(hx,hz);
    this.minLevel = above > 60000 ? 2 : above > 6000 ? 1 : 0;
    const budget = speed > 900 ? 1 : this.budget; // fast travel builds one chunk a frame so the frame rate holds
    const want = this._wanted(hx, hz);
    for (const [key, m] of this.chunks) if (!want.has(key)) { this.group.remove(m); m.geometry.dispose(); this.chunks.delete(key);if(key.startsWith('0:')||key.startsWith('1:'))this.surfaceVersion++; this._lodChanged=true;this.dirty.delete(key);this.revisions?.delete(key);this.previewKeys.delete(key);this.previewJobs.delete(key); this._dropDrape(key); }
    this.queue = [...want.values()].filter((w) => !this.chunks.has(`${w.k}:${w.ix}:${w.iz}`)).sort((a, b) => a.k - b.k || a.d - b.d);
    let built = 0;
    // Missing and stale chunks share the same proximity priority. Otherwise
    // a long horizon queue can starve the ground under an already loaded road.
    this.tasks??=new Map();
    for(const key of this.tasks.keys())if(!want.has(key)){this.tasks.delete(key);this.revisions?.delete(key);}
    for(const key of this.dirty)if(!want.has(key))this.dirty.delete(key);
    const work=[...new Map([...this.queue,...[...this.dirty].map(key=>want.get(key)).filter(Boolean)].map(w=>[`${w.k}:${w.ix}:${w.iz}`,w])).values()];
    // Missing ground around the player and the handful of enclosing horizon
    // tiles must not wait behind repeated elevation refinements of old meshes.
    const horizon=this.horizonCover&&speed<=900?horizonCoverKeys(want,this.chunks,hx,hz,above):null;
    const priority=w=>{
      if(!PC_FAST&&!horizon)return 0;
      const k=`${w.k}:${w.ix}:${w.iz}`,missing=!this.chunks.has(k),L=LEVELS[w.k];
      const contains=w.ix===Math.floor(hx/L.size)&&w.iz===Math.floor(hz/L.size);
      if(horizon){
        if(missing&&contains)return -5;
        const dx=Math.max(w.ix*L.size-hx,0,hx-(w.ix+1)*L.size),dz=Math.max(w.iz*L.size-hz,0,hz-(w.iz+1)*L.size);
        // Retain mandatory nearby physical support and stale containing terrain.
        if(missing&&w.k===0&&dx*dx+dz*dz<=600*600)return -4;
        if(!missing&&w.k===0&&contains)return -3;
        if(missing&&horizon.has(k))return -1;
      }
      if(missing&&contains)return 0;
      if(missing&&w.k===0)return 1;
      if(!missing&&w.k===0&&contains)return 2;
      if(missing)return 3;
      return 4;
    };
    work.sort((a,b)=>priority(a)-priority(b)||a.k-b.k||a.d-b.d);
    const deadline=this.timeSlice?till(this.timeSlice,1.2):Infinity;
    for(const w of work){
      if(built>=budget)break;
      const key=`${w.k}:${w.ix}:${w.iz}`;
      // First frame has real ground. Subsequent terrain builds are sliced
      // across frames; retain the old mesh until its replacement is complete.
      if(!this.chunks.size||!Number.isFinite(deadline)){this._build(w.k,w.ix,w.iz);this.dirty.delete(key);this.tasks.delete(key);built++;continue;}
      let task=this.tasks.get(key);if(!task){task={gen:this._buildSteps(w.k,w.ix,w.iz),revision:this.revisions.get(key)??0};this.tasks.set(key,task);}
      let result;
      do{result=task.gen.next();}while(!result.done&&performance.now()<deadline);
      if(result.done){this.tasks.delete(key);if(task.revision===(this.revisions.get(key)??0)){this.dirty.delete(key);this.revisions.delete(key);}built++;}
      if(performance.now()>=deadline)break;
    }
    this.queue=this.queue.filter(w=>!this.chunks.has(`${w.k}:${w.ix}:${w.iz}`));
    this._clipLOD();this._requestDrapes(want);
    return this.queue.length; // chunks still pending
  }

  /** Fast travel paints a coarse horizon and only the four nearest detailed
   * chunks immediately. The normal frame budget refines the rest in place. */
  prime(hx,hz) {
    this.coast?.update(hx,hz);
    const want=[...this._wanted(hx,hz).values()].sort((a,b)=>PC_FAST?a.k-b.k||a.d-b.d:a.d-b.d);
    // Four floor quads around the destination and up to four covering each
    // coarse ring avoid holes when the destination lies on a chunk corner.
    const counts=new Uint8Array(LEVELS.length);
    const cap=PC_FAST?1:4;
    for(const w of want){
      if(counts[w.k]>=cap)continue;
      counts[w.k]++;
      if(!this.chunks.has(`${w.k}:${w.ix}:${w.iz}`))this._build(w.k,w.ix,w.iz);
    }
    this._clipLOD(1e9);this._requestDrapes(new Map(want.map(w=>[`${w.k}:${w.ix}:${w.iz}`,w])));
  }

  /** Synchronous full mesh build for test harnesses. */
  flush(hx, hz) { const save = this.budget,time=this.timeSlice;this.budget=1e9;this.timeSlice=Infinity;try{this.update(hx,hz);}finally{this.budget=save;this.timeSlice=time;} }

  /** Cut coarse ground away under finer ground. Where finer ground has gone the hole is closed at once; the rest may take a few frames (meanwhile the two lie on each other). */
  _clipLOD(ms=3){
    if(!this._lodChanged)return;this._lodChanged=false;
    const has=(k,x,z)=>this.chunks.has(`${k}:${x}:${z}`),todo=[],end=this.timeSlice===Infinity?Infinity:performance.now()+ms; // flush() asks for everything now
    for(const [key,m] of this.chunks){
      const [k,x,z]=key.split(':').map(Number);if(!k)continue;
      const ratio=LEVELS[k].size/LEVELS[k-1].size;
      // Only this tile's finer neighbors can affect its overlap mask.
      let signature='';
      for(let j=-1;j<=ratio;j++)for(let i=-1;i<=ratio;i++)signature+=has(k-1,x*ratio+i,z*ratio+j)?'1':'0';
      const previous=m.userData.lodSignature;if(previous===signature)continue;
      if(!m.userData.flat&&!signature.includes('1')&&!previous?.includes('1')){m.userData.lodSignature=signature;continue;}
      let lost=false;if(previous)for(let q=0;q<signature.length&&!lost;q++)lost=previous[q]==='1'&&signature[q]==='0';
      todo.push({m,k,x,z,signature,lost});
    }
    todo.sort((a,b)=>b.lost-a.lost||a.k-b.k);let n=0;
    for(const {m,k,x,z,signature,lost} of todo){
      if(!lost&&n&&performance.now()>end){this._lodChanged=true;break;}n++;
      m.userData.lodSignature=signature;
      const indices=terrainLODIndices(k,x,z,has,m.userData.flat,this.keepMergeBoundary);
      const index=m.geometry.index;index.array.set(indices);index.needsUpdate=true;m.geometry.setDrawRange(0,indices.length);
    }
  }

  _build(k,ix,iz){for(const _ of this._buildSteps(k,ix,iz)){};}
  *_buildSteps(k, ix, iz) {
    const L = LEVELS[k], n = L.n, S = L.size, N = n + 1;
    const cx = (ix + 0.5) * S, cz = (iz + 0.5) * S;
    const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2);
    const hs = new Float32Array(N * N), lat = new Float32Array(N * N), lon = new Float32Array(N * N), nyb = new Float32Array(N * N);
    for (let j = 0; j < N; j++) {if(j%4===0)yield;for (let i = 0; i < N; i++) {
      const x = cx - S / 2 + (i * S) / n, z = cz - S / 2 + (j * S) / n, q = j * N + i;
      const ll = this.frame.toLL(x, z);
      const h = this.hf.heightAt(ll.lat, ll.lon);
      hs[q] = h; lat[q] = ll.lat; lon[q] = ll.lon; nyb[q] = k < 2 ? this.hf.nycBlend(ll.lat, ll.lon) : 0;
      pos[q * 3] = x - cx; pos[q * 3 + 1] = (h > 0 ? h : 0) - L.drop; pos[q * 3 + 2] = z - cz;
      uv[q * 2] = i / n; uv[q * 2 + 1] = j / n; // map image rows run south (+z), unflipped
    }}
    yield;
    const idx = new (N * N < 65536 ? Uint16Array : Uint32Array)(n * n * 6);
    let t = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
      idx[t++] = a; idx[t++] = c; idx[t++] = b; idx[t++] = b; idx[t++] = c; idx[t++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    if (this.water) {
      const wet = new Uint8Array(N * N * 3);
      let ocean = 0;const bed = new Float32Array(N*N);
      for (let q=0;q<hs.length;q++) {
        if(q%512===0)yield;
        const depth=this.hf.oceanBed(lat[q],lon[q],hs[q]);
        if(depth==null){
          const inland=this.hf.bathymetry?.fresh(lat[q],lon[q],'lake');
          if(!inland){
            // Elevation alone cannot distinguish a low coastal plain from a
            // seabed. Tint classified land as land even when the coarse DEM
            // is below the water datum; leave height/collision untouched.
            if(hs[q]<=0 && this.hf.isLand(lat[q],lon[q]))hs[q]=.60;
            continue;
          }
          wet[q*3]=255;wet[q*3+2]=255;bed[q]=-inland.depth;
          wet[q*3+1]=k===0?34:0;
          continue;
        }
        wet[q * 3] = 255; bed[q] = depth;
        pos[q*3+1]=k===0?0:-.18*k;
        wet[q * 3 + 1] = k === 0 ? Math.round(255 * Math.min(1, Math.max(0, (-depth-9)/13))) : 0;
        ocean++;
      }
      g.userData.oceanVertices = ocean;
      g.setAttribute('aWater', new THREE.BufferAttribute(wet, 3, true));
      g.setAttribute('aBed', new THREE.BufferAttribute(bed,1));
    }
    yield;g.computeVertexNormals();
    const nrm = g.attributes.normal.array;
    { // the outer row of points only knows its own side: read the ground just past the edge, or the light changes in a line where two squares meet
      const step = S / n, at = (x, z) => { const ll = this.frame.toLL(x, z); return Math.max(0, this.hf.heightAt(ll.lat, ll.lon)); }, H = (i, j) => (i < 0 || j < 0 || i > n || j > n ? at(cx - S / 2 + i * step, cz - S / 2 + j * step) : Math.max(0, hs[j * N + i]));
      const edge = (i, j) => { const nx = H(i - 1, j) - H(i + 1, j), nz = H(i, j - 1) - H(i, j + 1), l = Math.hypot(nx, 2 * step, nz), q = (j * N + i) * 3; nrm[q] = nx / l; nrm[q + 1] = (2 * step) / l; nrm[q + 2] = nz / l; };
      for (let i = 0; i <= n; i++) { if (i % 24 === 0) yield; edge(i, 0); edge(i, n); if (i && i < n) { edge(0, i); edge(n, i); } }
    }
    for (let q = 0; q < N * N; q++) {
      if(q%1024===0)yield;
      biomeColor(this._c, lat[q], lon[q], hs[q], nrm[q * 3 + 1], nyb[q]);
      col[q * 3] = this._c.r; col[q * 3 + 1] = this._c.g; col[q * 3 + 2] = this._c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeBoundingSphere(); yield;
    const even = MERGE[k], flat = even.most > 1 ? yield* flatness(n, pos, even.tol, even.most, g.attributes.aWater?.array, g.attributes.aBed?.array, k ? col : null) : null;
    if (flat && k === 0) { const t = mergedIndices(n, null, flat,this.keepMergeBoundary); idx.set(t); g.setDrawRange(0, t.length); }
    const key = `${k}:${ix}:${iz}`, dr = this.drapes.get(key);
    const m = new THREE.Mesh(g, dr?.mat || this.material); // a rebuilt chunk keeps its map image
    m.position.set(cx, 0, cz); m.userData.flat = flat;
    m.frustumCulled = k < 2; m.receiveShadow = k === 0;
    m.matrixAutoUpdate = false; m.updateMatrix();
    this.group.add(m);
    const old = this.chunks.get(key);
    if (old) { this.group.remove(old); old.geometry.dispose(); }
    this.chunks.set(key, m);if(k<=1)this.surfaceVersion++;this._lodChanged=true;
  }
}
