// Geometry in metres, driven by the same mapped water column as collision.
// A small, bounded window renders the actual bed and wildlife through water;
// distant water stays with the ordinary terrain LOD.
import { PLANAR, PLANAR_GLSL } from './planar.js';
import { TOUCH } from '../core/device.js';
import {solveShoaling} from '../vendor/watery/shoaling.js';
import {swashGLSL} from '../vendor/watery/runup.js';
import {columnGLSL} from '../vendor/watery/column.js';
import * as THREE from 'three';
import { SURF_GLSL, SWASH_VERT, swashFrag, shoreDistance } from './surf.js';
import { waterColumn } from './water-column.js';
import { localDiveFauna, waterPalette } from '../data/aquatic-habitats.js';
import { aquaticAssets,makeAquaticRig,poseAquatic } from './aquatic-models.js';
import { SURFACE_SWELL_GLSL,RESPONSE_GLSL } from './water.js';

const TYPE={sea:1,river:2,lake:3,pond:4};
const fract=x=>x-Math.floor(x);
const hash=(x,z)=>fract(Math.sin(x*127.1+z*311.7)*43758.545312);
const rotate=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;

export function shelfCell(a,b,c,d){
 return a&&b&&c&&d&&a.type===b.type&&a.type===c.type&&a.type===d.type&&
  Math.max(a.surface,b.surface,c.surface,d.surface)-Math.min(a.surface,b.surface,c.surface,d.surface)<2.1;
}
const SHOAL_STEPS=96;
const gains=Float32Array.from({length:SHOAL_STEPS},(_,i)=>Math.min(1.63,Math.max(.86,solveShoaling((i+.5)*.25,.11).gain)));
export function shelfShoal(depth){
 return gains[Math.max(0,Math.min(gains.length-1,Math.floor(depth*4)))];
}
const FOG_GLSL=`
 uniform vec3 uFog;
 uniform float uFogK;
 vec3 waterFog(vec3 color,vec3 p) {
  float d=length(cameraPosition-p), amount=1.-exp(-pow(uFogK*d,2.));
  return mix(color,linearToOutputTexel(vec4(uFog,1.)).rgb,amount);
 }
`;
const NOISE=`
 float hash21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise2(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),mix(hash21(i+vec2(0,1)),hash21(i+1.),f.x),f.y);
 }
`;
const WAVES=`
 ${SURFACE_SWELL_GLSL}
 uniform float uWaterTime,uWaterRough;
 const vec2 basinWind=vec2(.46178,.886995);
 ${swashGLSL}
 ${SURF_GLSL}
 varying float vShore;
 uniform vec2 uWaterWind,uFlow;
 // Families of different wavelengths; the second group bends the first.
 float shelfWave(vec2 p,float d,float kind){
  float t=uWaterTime,r=uWaterRough;
  vec2 D=normalize(uWaterWind+vec2(.0003,.0002));
  vec2 C=vec2(-D.y,D.x);
  float a=dot(p,D),b=dot(p,C);
  float fold=sin(.33*a+.19*b-t*1.83+.68*sin(b*.127+t*.64));
  float chop=sin(.64*a-.43*b-t*2.59)+.28*sin(1.08*a+.7*b-t*3.3);
  float edge=smoothstep(.20,2.0,d);
  if(kind<1.5){
   float swell=surfaceSwell(p,t,r);
   float crest=pow(.5+.5*fold,3.)-.31;
   float lift=(.47+.74*r)*(fold*.29+crest*.47+chop*.075);
   return (swell+lift)*edge;
  }
  if(kind<2.5){
   vec2 flow=normalize(uFlow+vec2(.0002,.0001));
   float s=dot(p,flow),w=dot(p,vec2(-flow.y,flow.x));
   return (.031+.067*r)*(sin(.8*s+.58*w-t*2.03)+.27*cos(w*1.38-s*.49+t*1.31))*edge;
  }
  return (.044+.146*r)*(fold*.76+chop*.24)*edge*(kind>3.5?.2:.35);
 }
`;
const SURFACE_VERT=`
 attribute vec3 aBedType;attribute float aShore;
 varying vec3 q; varying vec3 k; varying float aEdge, vRim;
 uniform vec4 uShelfBox;
 #include <common>
 #include <logdepthbuf_pars_vertex>
 ${WAVES}
 ${RESPONSE_GLSL}
 void main(){
  k=aBedType; q=position; vShore=aShore;
  vec2 uv=(q.xz-uShelfBox.xy)*uShelfBox.z;
  vRim=clamp(min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)),0.,.5);aEdge=smoothstep(.11,.28,vRim);
  float w=(shelfWave(q.xz,k.x,k.y)*k.z+shoreWaves(q.xz,min(3.,k.x*1.7),uWaterTime,2.+uWaterRough*7.).z)*mix(.26,1.,aEdge);
  // A small urban pond is not a sea swell. Keep the reflecting
  // surface above its mapped terrain and keep small ripples in shading.
  q.y+=k.y>3.5?clamp(w*.28,-.035,.045):w;
  if(k.y<1.5)q.y+=surfHeight(q.xz,vShore,uWaterTime,uWaterRough)*aEdge;
  if(k.y<1.5)q.y+=(clamp(impactWaves(q.xz).x,-1.35,1.35)-.78*surfaceWake(q.xz).x)*smoothstep(.18,1.55,k.x);
  gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
  if(vRim<.2&&cameraPosition.y>q.y){ // over the ring the sea lies under this sheet: same spot on the screen, a little nearer
   float dc=length(cameraPosition-q);vec4 near_=projectionMatrix*viewMatrix*vec4(q+(cameraPosition-q)/max(.01,dc)*min(dc*.5,.5+dc*.03),1.);
   gl_Position=vec4(gl_Position.xy/gl_Position.w*near_.w,near_.zw);}
  #include <logdepthbuf_vertex>
 }
`;
const SURFACE_FRAG=`
 varying vec3 q;varying vec3 k;varying float aEdge, vRim;
 uniform vec3 uWaterSky,uWaterHorizon,uWaterSun,uTint,uDeep;
 uniform float uWaterNight,uWaterRain,uClarity;
 #include <common>
 #include <logdepthbuf_pars_fragment>
 ${WAVES}
 ${RESPONSE_GLSL}
 ${NOISE}
 ${FOG_GLSL}
 ${columnGLSL}
 ${TOUCH?'':PLANAR_GLSL}
 // Wind on a lake, river or canal: torn patches of small ripples, never crossed sine waves.
 float calmH(vec2 p,vec2 D,float t){vec2 s=vec2(dot(p,D),dot(p,vec2(-D.y,D.x))*.55);return noise2(s*.55+vec2(-t*.35,t*.06))*.6+noise2(s*1.45+vec2(-t*.7,3.7-t*.11)+s.yx*.3)*.27+noise2(s*3.6+vec2(-t*1.3,9.2))*.13;}
 void main(){
  #include <logdepthbuf_fragment>
  vec2 p=q.xz;float t=uWaterTime,r=uWaterRough;
  vec3 V=normalize(cameraPosition-q);
  float w=shelfWave(p,k.x,k.y);
  vec2 slopes=vec2(shelfWave(p+vec2(.15,0.),k.x,k.y)-w,shelfWave(p+vec2(0.,.15),k.x,k.y)-w)/.15;
  float lod=1.-smoothstep(.08,1.12,max(length(dFdx(p)),length(dFdy(p))));
  vec2 warp=vec2(sin(p.y*.61+p.x*.23-t*1.46),cos(p.x*.73-p.y*.19+t*1.05));
  // Ripples are small and irregular rather than the same tiled stripes.
  slopes+=vec2(sin(dot(p,vec2(2.75,.93))-t*3.4+warp.x*2.1),
    cos(dot(p,vec2(-1.31,3.18))+t*2.9+warp.y*2.2))*(.076+.111*r)*lod;
  if(k.y<1.5&&vShore<62.){vec2 g=vec2(dFdx(vShore),dFdy(vShore));vec3 px=dFdx(q),py=dFdy(q);float det=px.x*py.z-px.z*py.x;if(abs(det)>1e-7){vec2 G=vec2(g.x*py.z-g.y*px.z,g.y*px.x-g.x*py.x)/det;G/=max(.2,length(G));slopes+=G*(surfHeight(p,vShore+.35,t,r)-surfHeight(p,vShore-.35,t,r))/.7;}}
  slopes*=mix(1.,.5,smoothstep(6.,34.,length(cameraPosition-q))); // long crests seen from the air are faint, not zebra stripes
  float calm=step(1.5,k.y);
  if(calm>.5){vec2 D=normalize(uWaterWind+vec2(.0003,.0002));float h=calmH(p,D,t);
   slopes=vec2(calmH(p+vec2(.12,0.),D,t)-h,calmH(p+vec2(0.,.12),D,t)-h)*(.30+.55*r)*(1.-smoothstep(.5,4.,max(length(dFdx(p)),length(dFdy(p)))));}
  vec3 N=normalize(vec3(-slopes.x*k.z,1.,-slopes.y*k.z));
  bool above=V.y>0.;
  vec3 R=reflect(-V,N), halfV=normalize(uWaterSun+V);
  float fresnel=waterFresnel(dot(V,N));
  float sun=pow(max(0.,dot(N,halfV)),mix(128.,39.,r))*max(0.,uWaterSun.y)*(1.-uWaterNight)*mix(1.,.27,step(3.5,k.y));
  vec3 sky=mix(uWaterHorizon,uWaterSky,pow(max(0.,R.y),.51))*(1.-.41*uWaterRain);
  // Low angles mirror the far bank and its houses, not open sky.
  if(calm>.5)sky=mix(sky*.30+vec3(.022,.024,.018)*(1.-uWaterNight),sky,smoothstep(.05,.30,R.y+(noise2(p*.02)-.5)*.12));
  ${TOUCH?'':'if(above){vec4 pl_=planar(q,N);if(pl_.a>0.){sky=mix(sky,pl_.rgb,pl_.a);fresnel=max(fresnel,mix(fresnel,.022+.80*pow(1.-max(0.,dot(V,N)),4.2),pl_.a*.8));}} // the far bank and its houses, upside down'}
  float depth=max(.02,k.x),dis=length(cameraPosition-q);
  float shallow=exp(-depth*uClarity*.67);
  vec3 body=k.y<1.5?mix(vec3(.020,.125,.160),mix(mix(uTint,uDeep,.36),uTint,shallow*(.59+.19*noise2(p*.13-warp*.3))),.84):mix(uDeep,uTint,shallow*(.59+.19*noise2(p*.13-warp*.3)));
  body*=.23+.77*(1.-uWaterNight);
  vec3 col=mix(body,sky,fresnel*.87)+vec3(1.,.89,.64)*sun*.68;
  float bubbles=noise2(p*1.31+vec2(t*.32,-t*.19));
  float drift=noise2(p*.33+vec2(-t*.44,t*.18));
  float crest=smoothstep(.42,.83,w)*smoothstep(.43,.63,drift);
  float along=dot(p,normalize(uWaterWind+vec2(.001,.001)));
  float breakLine=1.-smoothstep(.09,.38,abs(sin(along*.23+noise2(p*.10)*1.2-t*1.24)));
  float broken=(1.-smoothstep(.35,2.05,depth))*breakLine*noise2(p*.72+t*.09)*.89;
  float bank=min(3.,depth*1.70);
  float pulse=shoreWaves(p,bank,t,2.+uWaterRough*7.).z;
  float wash=smoothstep(.005,.052,pulse)*(1.-smoothstep(.47,2.18,bank));
  float foam=(k.y<1.5?crest*.65+broken+wash*.39:broken*.29+wash*.12)*(.20+.8*bubbles)*aEdge*(1.-step(3.5,k.y)*.86);
  if(k.y<1.5)foam=max(foam*smoothstep(3.,14.,vShore),surfFoam(p,vShore,t,r)*1.15*aEdge);
  if(k.y<1.5)foam+=min(.85,surfaceWake(p).y*.92+impactWaves(p).y*.76);
  vec2 rainP=p*1.52,cell=floor(rainP),offset=vec2(hash21(cell+1.9),hash21(cell+34.1));
  float ra=fract(t*(1.3+offset.y*.82)+hash21(cell));
  float ring=length(fract(rainP)-(.19+offset*.62));
  float rain=(1.-smoothstep(.010,.032,abs(ring-ra*(.26+offset.x*.13))))*(1.-ra)*uWaterRain*lod;
  rain*=smoothstep(.29,.62,noise2(p*.53+t*.45));
  foam=clamp(foam+rain*.12,0.,.94);
  col=mix(col,vec3(.84,.92,.92)*(1.-.8*uWaterNight),foam);
  float alpha=clamp(.12+(1.-exp(-depth*uClarity*1.25))*.87+fresnel*.46+foam*.72,.14,1.);
  alpha=mix(.985,alpha,aEdge);
  if(!above){
   float aperture=smoothstep(.57,.77,dot(-V,N));
   vec3 refracted=refract(-V,-N,1.333);
   vec3 through=mix(uWaterHorizon,uWaterSky,clamp(refracted.y,0.,1.));
   col=mix(body*.58,through,aperture*.71*(1.-uWaterNight)) + vec3(.78,.93,.86)*(foam*.39+sun*.34);
   alpha=.48+.24*aperture+foam*.13;
  }
  gl_FragColor=vec4(col,alpha*smoothstep(0.,.10,vRim));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb=waterFog(gl_FragColor.rgb,q);
 }
`;
const BED_VERT=`
 attribute vec3 aBedType;varying vec3 q;varying vec3 k;
 #include <common>
 #include <logdepthbuf_pars_vertex>
 void main(){q=position;k=aBedType;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
 #include <logdepthbuf_vertex>
 }`;
const BED_FRAG=`
 varying vec3 q;varying vec3 k;
 uniform float uWaterTime,uWaterNight,uClarity;
 uniform vec3 uSand,uDeep,uTint;
 #include <common>
 #include <logdepthbuf_pars_fragment>
 ${NOISE}
 ${FOG_GLSL}
 ${columnGLSL}
 void main(){
  #include <logdepthbuf_fragment>
  vec2 p=q.xz;float t=uWaterTime,d=k.x;
  float grain=noise2(p*2.9);
  float gum=noise2(p*.33), pockets=noise2(p*.071);
  float dunes=sin(dot(p,vec2(1.36,.96))+sin(p.y*.22+p.x*.59)*1.49+gum*2.1);
  float shelf=(.64+.32*pockets+.16*grain+pow(.5+.5*dunes,5.)*.31);
  // A disordered, animated cell field instead of an obvious crisscross grid.
  vec2 warp=vec2(noise2(p*.62+vec2(t*.34,0.)),noise2(p*.58-vec2(0.,t*.39)));
  vec2 cellP=p*vec2(.49,.62)+warp*.62+vec2(t*.17,-t*.094);
  vec2 cell=floor(cellP), offset=fract(cellP)-.5;
  float first=9.,second=9.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
   vec2 g=vec2(float(i),float(j)), id=cell+g;
   vec2 seed=vec2(hash21(id),hash21(id+43.53));
   vec2 jitter=(seed-.5)*.89+vec2(sin(t*1.3+seed.y*6.),cos(t*1.13+seed.x*6.))*.18;
   vec2 v=g+jitter-offset;
   float d2=dot(v,v);second=min(second,max(first,d2));first=min(first,d2);
  }
  float flecks=exp(-max(0.,sqrt(second)-sqrt(first))*21.)*(.32+.68*gum);
  flecks*=1.-smoothstep(.18,.80,max(length(dFdx(p)),length(dFdy(p))));

  float clarity=exp(-d*uClarity);
  vec3 sand=uSand*shelf;
  // Compress the optical distance for the existing game palette and reference visibility,
  // but preserve preferential red attenuation and two-leg transport from WateryJS.
  float path=d*(.22+.31*uClarity);
  vec3 base=waterColumnLight(sand*(.31+.69*(1.-uWaterNight)),uDeep*.46,vec3(.22*uClarity),path,path*.72,path);
  base+=mix(vec3(.25,.66,.57),vec3(.87,.97,.73),clarity)*flecks*clarity*(1.-uWaterNight)*.40;
  gl_FragColor=vec4(base,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb=waterFog(gl_FragColor.rgb,q);
 }
`;

/** How fast the bottom is lost to sight: glass over a reef or off a Greek island, soup off New York, in the North Sea and the Yellow Sea. */
export function seaMurk(lat,lon){const n=Math.abs(lat),base=.12+.30*Math.min(1,Math.max(0,(n-26)/13));
 if(lat>30&&lat<45.5&&lon>0&&lon<36)return .15; // the Mediterranean
 if((lat>28&&lat<41&&lon>116&&lon<126)||(lat>50&&lat<58&&lon>-4&&lon<10)||(lat>26&&lat<31&&lon>-98&&lon<-83))return .5;
 return base;}
export class WaterShelf {
 constructor(scene,water,lowPower=false){
  Object.assign(this,{water,lowPower});
  this.scene=scene;this.world=new THREE.Group();scene.add(this.world);
  this.n=lowPower?38:54;this.step=lowPower?3.1:2.4;this.span=this.n*this.step;
  this.t=0;this.fish=[];this.fishOn=0;this.site=null;this.active=false;this.count=0;
  const n=this.n,N=(n+1)**2;
  this.mask=new THREE.DataTexture(new Uint8Array(n*n*4),n,n,THREE.RGBAFormat);
  this.mask.minFilter=THREE.NearestFilter;this.mask.magFilter=THREE.NearestFilter;
  water.uniforms.uShelfMask.value=this.mask;
  const u={...water.uniforms,uFlow:{value:new THREE.Vector2(.5,.4)},uFog:{value:scene.fog.color},uFogK:{value:.001},
   uClarity:{value:.20},uSand:{value:new THREE.Color(0xb8a381)},uTint:{value:new THREE.Color(0x3a969e)},uDeep:{value:new THREE.Color(0x164156)}};
  this.u=u;
  const geometry=()=>{
   const g=new THREE.BufferGeometry();
   g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(N*3),3));
   g.setAttribute('aBedType',new THREE.BufferAttribute(new Float32Array(N*3),3));
   g.setIndex(new THREE.BufferAttribute(new Uint16Array(n*n*6),1));g.setDrawRange(0,0);
   return g;
  };
  this.wet=new Float32Array(N);
  const mk=(vs,fs,alpha)=>new THREE.Mesh(geometry(),new THREE.ShaderMaterial({vertexShader:vs,fragmentShader:fs,uniforms:Object.assign(u,PLANAR),
   side:alpha?THREE.DoubleSide:THREE.FrontSide,depthWrite:!alpha,transparent:alpha}));
  this.surface=mk(SURFACE_VERT,SURFACE_FRAG,true);this.surface.renderOrder=3;this.surface.frustumCulled=false;
  this.swash=mk(SWASH_VERT,swashFrag('',FOG_GLSL),true);this.swash.material.side=THREE.FrontSide;this.swash.material.polygonOffset=true;this.swash.material.polygonOffsetFactor=-4;this.swash.renderOrder=4;this.swash.frustumCulled=false;this.world.add(this.swash);
  for(const m of [this.surface,this.swash])m.geometry.setAttribute('aShore',new THREE.BufferAttribute(new Float32Array(N),1));
  this.bed=mk(BED_VERT,BED_FRAG,false);this.bed.frustumCulled=false;
  for(const v of [this.bed,this.surface])this.world.add(v);
  this.fauna=new THREE.Group();this.world.add(this.fauna);
  const grit=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.95});
  this.pebbles=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),grit,lowPower?35:66);
  this.pebbles.count=0;this.pebbles.frustumCulled=false;this.world.add(this.pebbles);
  this.dummy=new THREE.Object3D();this.dye=new THREE.Color();
  this.reset();
 }
 reset(){
  this.active=false;this.world.visible=false;this.key='';this.count=0;
  this.water.uniforms.uShelfBox.value.w=0;this.fishOn=0;
 }
 has(x,z){
  if(!this.active)return false;
  const ix=Math.floor((x-this.x0)/this.step),iz=Math.floor((z-this.z0)/this.step);
  return ix>=0&&iz>=0&&ix<this.n&&iz<this.n&&!!this.mask.image.data[(iz*this.n+ix)*4];
 }
 /** The water around the camera, laid out again. The first time at once; after that a little each frame, and shown when whole. */
 _rebuild(env,cx,cz){
  if(!this.active){this.job=null;for(const _ of this._laying(env,cx,cz));return;}
  this.job??=this._laying(env,cx,cz);
 }
 _lay(ms=1.6){const end=performance.now()+ms;let r;do r=this.job.next();while(!r.done&&performance.now()<end);if(r.done)this.job=null;}
 *_laying(env,cx,cz){
  const n=this.n,N=n+1,x0=cx-this.span/2,z0=cz-this.span/2;
  const M=this.mask.image.data, g=this.surface.geometry,b=this.bed.geometry, pts=[];
  const P=g.attributes.position,B=b.attributes.position,A=g.attributes.aBedType,H=b.attributes.aBedType;
  let center=null,nearest=Infinity;
  for(let j=0;j<=n;j++){if(j%3===2)yield;for(let i=0;i<=n;i++){
   const x=x0+i*this.step,z=z0+j*this.step,w=waterColumn(env,x,z),k=j*N+i;
   const col=w&&w.surface-w.bed>.04?w:null;
   pts[k]=col;
   this.wet[k]=col&&col.type==='sea'?col.surface-col.bed:NaN;
   if(!col)continue;
   const dd=(x-cx)**2+(z-cz)**2;
   if(dd<nearest){nearest=dd;center=col;}
   const depth=col.surface-col.bed;
   P.setXYZ(k,x,col.surface+.047,z);B.setXYZ(k,x,col.bed+.052,z);
   const factor=shelfShoal(depth);A.setXYZ(k,depth,TYPE[col.type]??2,factor);H.setXYZ(k,depth,TYPE[col.type]??2,factor);
  }}
  yield* this._swash(env,x0,z0,pts);yield;
  this.x0=x0;this.z0=z0;
  const idx=g.index.array;let q=0;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const v=j*N+i,s=(j*n+i)*4,valid=shelfCell(pts[v],pts[v+1],pts[v+N],pts[v+N+1]);
   M[s]=valid?255:0;M[s+1]=0;M[s+2]=0;M[s+3]=255;
   if(!valid)continue;
   idx[q++]=v;idx[q++]=v+N;idx[q++]=v+1;idx[q++]=v+1;idx[q++]=v+N;idx[q++]=v+N+1;
  }
  b.index.array.set(idx);
  for(const geo of [g,b]){geo.setDrawRange(0,q);geo.index.needsUpdate=true;geo.attributes.position.needsUpdate=true;geo.attributes.aBedType.needsUpdate=true;}
  this.mask.needsUpdate=true;this.count=q/6;this.center=center;
  let stones=0;
  for(let j=2;j<n-1;j+=2)for(let i=2;i<n-1;i+=2){
   if(stones>=this.pebbles.instanceMatrix.count)continue;
   const col=pts[j*N+i];
   if(!col||col.surface-col.bed>8)continue;
   const x=x0+i*this.step,z=z0+j*this.step,r=hash(x,z);
   if(r<.67)continue;
   const s=.18+(r-.67)*2.7,v=this.dummy;
   v.position.set(x,col.bed+.055,z);v.rotation.set(r*.26,r*6.28,.38*r);
   v.scale.set(s*1.47,s*.48,s);v.updateMatrix();
   this.pebbles.setMatrixAt(stones,v.matrix);
   this.dye.setHex(r>.87?0x736854:0xa39573);
   this.pebbles.setColorAt(stones++,this.dye);
  }
  this.pebbles.count=stones;this.pebbles.instanceMatrix.needsUpdate=true;
  if(this.pebbles.instanceColor)this.pebbles.instanceColor.needsUpdate=true;
  this.active=q>0;
  this.water.uniforms.uShelfBox.value.set(x0,z0,1/this.span,this.active?1:0);
 }
 /** The strip of beach the waves run up: the ground itself, a hand's breadth higher, from a few metres in the water to 15 m up the sand. */
 *_swash(env,x0,z0,pts){
  const N=this.n+1,W=this.wet,G=this.swash.geometry,P=G.attributes.position,S=G.attributes.aShore,F=this.surface.geometry.attributes.aShore;let level=null;
  for(const c of pts)if(c?.type==='sea'){level=c.surface;break;}
  if(level===null){this.swash.visible=false;F.array.fill(64);F.needsUpdate=true;return;}
  const land=env.drawnAt??env.groundAt,y=new Float32Array(N*N);
  // The waterline is the one you see: the painted coast, with the corners of its 25 m triangles rounded off.
  const paint=new Float32Array(N*N),tmp=new Float32Array(N*N);let any=false;
  for(let j=0;j<N;j++){if(j%4===3)yield;for(let i=0;i<N;i++){const k=j*N+i,v=env.seaPaintAt?.(x0+i*this.step,z0+j*this.step);paint[k]=v??(pts[k]?1:0);if(paint[k]<.6)any=true;}}yield;
  if(any)for(let pass=0;pass<4;pass++){const H=pass%2===0;for(let j=0;j<N;j++)for(let i=0;i<N;i++){let a=0,n=0;for(let o=-3;o<=3;o++){const u=H?i+o:i,v=H?j:j+o;if(u<0||v<0||u>=N||v>=N)continue;a+=paint[v*N+u];n++;}tmp[j*N+i]=a/n;}paint.set(tmp);}
  yield;for(let j=0;j<N;j++){if(j%4===3)yield;for(let i=0;i<N;i++){const k=j*N+i,seen=land(x0+i*this.step,z0+j*this.step);W[k]=paint[k]-.58||-1e-4;y[k]=Math.max(level,seen);if(W[k]<0)pts[k]=null;}}
  yield;const d=shoreDistance(W,N,this.step);yield;let q=0;const I=G.index.array;
  for(let k=0;k<N*N;k++){P.setXYZ(k,x0+(k%N)*this.step,Math.max(level,y[k])+.12,z0+Math.floor(k/N)*this.step);S.array[k]=d[k];F.array[k]=W[k]>0?d[k]:.1;}
  for(let j=0;j<this.n;j++)for(let i=0;i<this.n;i++){const v=j*N+i,c=[v,v+1,v+N,v+N+1];if(!c.some((o)=>d[o]>-16&&d[o]<11)||c.some((o)=>y[o]-level>3.2))continue;I[q++]=v;I[q++]=v+N;I[q++]=v+1;I[q++]=v+1;I[q++]=v+N;I[q++]=v+N+1;} // no wash up a sea wall or a cliff
  G.setDrawRange(0,q);G.index.needsUpdate=P.needsUpdate=S.needsUpdate=F.needsUpdate=true;this.swash.visible=q>0;
 }
 _setFish(site,point){
  for(const f of this.fish)this.fauna.remove(f.rig.root);
  this.fish.length=0;this.site=site;
  if(!site)return;
  const candidates=site.animal.filter(x=>['perch','clownfish','sardine','mackerel','pacificSardine','eel','turtle'].includes(x));
  if(!candidates.length)return;
  this.assets??=aquaticAssets();
  for(let i=0;i<(this.lowPower?7:12);i++){
   const id=candidates[i%candidates.length];
   if(id==='turtle'&&i>1)continue;
   const rig=makeAquaticRig(id,this.assets);this.fauna.add(rig.root);
   this.fish.push({rig,id,phase:i*.56,ox:(hash(i,7)-.5)*3.8,oz:(hash(i,4)-.5)*4.3,yaw:0});
  }
 }
 update(dt,cam,fs,hero,env){
  this.t+=dt;
  const w=waterColumn(env,cam.x,cam.z),state=waterColumn(env,fs.x,fs.z),surf=w?.surface??state?.surface??cam.y;
  if(cam.y-surf>105||surf-cam.y>53||fs.hSpeed>265){this.world.visible=false;this.active=false;this.job=null;this.water.uniforms.uShelfBox.value.w=0;this.key='';return;}
  const stride=19,cx=Math.round(cam.x/stride)*stride,cz=Math.round(cam.z/stride)*stride,key=cx+':'+cz;
  if(key!==this.key||this.t>=(this.after??0)){
   this.key=key;this.after=this.t+((w||state)?0.56:1.1);
   let around=w??state;
   if(!around)for(const [dx,dz] of [[-53,0],[53,0],[0,-53],[0,53],[-32,-32],[32,-32],[-32,32],[32,32]]){
    around=waterColumn(env,cx+dx,cz+dz);if(around)break;
   }
   if(around&&Math.abs(cam.y-around.surface)<110)this._rebuild(env,cx,cz);
   else {this.active=false;this.job=null;this.water.uniforms.uShelfBox.value.w=0;}
  }
  if(this.job)this._lay();
  this.world.visible=this.active;
  if(!this.active){this.fishOn=0;return;}
  const col=w??state??this.center, type=col.type,palette=waterPalette(hero.lat,hero.lon,type),h=localDiveFauna(hero.lat,hero.lon,type);
  const u=this.u;
  u.uFogK.value=this.scene.fog.density;
  u.uTint.value.setHex(palette.tint);
  u.uDeep.value.setHex(palette.deep);
  const clarity=(type==='sea'?(h?.id==='reef'?.114:seaMurk(hero.lat,hero.lon)):type==='lake'?.25:.91)*(1+this.water.uniforms.uWaterRain.value*.37);
  u.uClarity.value=clarity;
  u.uSand.value.setHex(type==='sea'?0xc0aa7a:type==='lake'?0xc7ab76:0x827253);
  u.uFlow.value.set(...(col.flow??[.62,.36]));
  this.bed.visible=cam.y>col.surface-.04;
  // The school belongs to a location. It is not a camera-facing decal.
  if(this.site!==h){this._setFish(h);this.anchor=null;}
  this.fishOn=0;
  if(!this.fish.length||type==='river'||!state){this.fauna.visible=false;return;}
  this.fauna.visible=true;
  const depth=state.surface-state.bed;
  if(depth>.33&&depth<10&&(!this.anchor||Math.hypot(fs.x-this.anchor.x,fs.z-this.anchor.z)>25)){
   const a=fs.yaw;
   const positions=[6,9,12,3,0].map(d=>({x:fs.x+Math.sin(a)*d,z:fs.z-Math.cos(a)*d}));
   this.anchor=positions.find(p=>{const w=waterColumn(env,p.x,p.z);return w?.type===type&&w.surface-w.bed>.36&&w.surface-w.bed<9;})??null;
  }
  for(const f of this.fish){
   const root=f.rig.root;
   root.visible=false;
   if(!this.anchor)continue;
   const t=this.t*.79+f.phase, ax=this.anchor.x+Math.sin(t)*2.65+f.ox,az=this.anchor.z+Math.cos(t*.96)*2.20+f.oz;
   if(!this.has(ax,az))continue;
   const w=waterColumn(env,ax,az),d=w?w.surface-w.bed:0;
   if(!w||w.type!==type||d<.37||d>12)continue;
   const y=w.surface-Math.min(d*.61,.48+.22*Math.sin(t*1.4)+d*.11);
   root.position.set(ax,y,az);
   const yaw=Math.atan2(Math.cos(t)*2.65,-Math.sin(t*.96)*2.11);
   f.yaw=rotate(f.yaw,yaw,1-Math.exp(-dt*7.0));root.rotation.y=f.yaw;
   root.rotation.z=.077*Math.sin(t);
   poseAquatic(f.rig,this.t,f.phase);
   root.visible=true;this.fishOn++;
  }
 }
}
