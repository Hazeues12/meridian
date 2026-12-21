import * as THREE from 'three';
import { localDiveFauna,waterPalette,AQUATIC_NAMES } from '../data/aquatic-habitats.js';
import { waterColumn,immersed } from './water-column.js';
import { diveOptics } from './dive-optics.js';
import { aquaticAssets,makeAquaticRig,poseAquatic } from './aquatic-models.js';

export const FLIGHT_DIVE_SITES=[
 {id:'mariana',name:'Mariana Trench · deep water',lat:11.32,lon:142.20},
 {id:'atlantic',name:'Atlantic: offshore practice',lat:40.35,lon:-73.72},
 {id:'pacific',name:'Pacific: deep water',lat:34.13,lon:-120.72},
 {id:'reef',name:'Great Barrier Reef: coastal dive',lat:-16.844,lon:146.235},
];

export class UnderwaterWorld {
 constructor(scene,sky,frame,lowPower){
  this.scene=scene;this.sky=sky;this.frame=frame;this.lowPower=lowPower;this.active=false;this.t=0;
  this.group=new THREE.Group();scene.add(this.group);
  this.group.visible=false;this.fog=new THREE.Color();
  const mat=new THREE.ShaderMaterial({
   uniforms:{uT:{value:0},uSun:{value:1},uTint:{value:new THREE.Color(0x80e5e8)}},
   transparent:true,depthWrite:false,side:THREE.DoubleSide,
   vertexShader:`
    varying vec2 uv0; varying vec2 worldXZ;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main(){uv0=uv;worldXZ=(modelMatrix*vec4(position,1.)).xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      #include <logdepthbuf_vertex>
    }`,
   fragmentShader:`varying vec2 uv0; varying vec2 worldXZ;uniform float uT,uSun;uniform vec3 uTint;
    #include <common>
    #include <logdepthbuf_pars_fragment>
    void main(){
    #include <logdepthbuf_fragment>
    vec2 p=worldXZ;float f=length(uv0-.5);
    float v=(sin(p.x*1.23+p.y*.64+sin(p.y*.88-uT*1.7)+uT*2.1)*.5+.5)
           *(sin(p.y*1.84-p.x*.96+cos(p.x*.56+uT*1.13)-uT*.76)*.5+.5);
    float glint=pow(v,6.)*.20;
    gl_FragColor=vec4(uTint*(.36+.64*uSun+glint),(.24+.32*uSun+glint)*(1.-smoothstep(.19,.47,f)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
  this.ceiling=new THREE.Mesh(new THREE.PlaneGeometry(240,240),mat);this.ceiling.rotation.x=-Math.PI/2;
  this.group.add(this.ceiling);
  this.fishGroup=new THREE.Group();this.group.add(this.fishGroup);
  this.agents=[];this.site=null;this.zone='';this.nearby=[];
  this.lamp=new THREE.PointLight(0x9ee8e2,0,28,1.55);this.group.add(this.lamp);
  const positions=new Float32Array((lowPower?95:190)*3);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
  this.silt=new THREE.Points(geo,new THREE.PointsMaterial({color:0x9fc9bc,size:.075,transparent:true,opacity:.4,depthWrite:false}));
  this.silt.frustumCulled=false;this.group.add(this.silt);
  const ground=new THREE.BufferGeometry();
  this.n=lowPower?18:24;this.spacing=3;
  ground.setAttribute('position',new THREE.BufferAttribute(new Float32Array(this.n*this.n*18),3));
  this.bottom=new THREE.Mesh(ground,new THREE.ShaderMaterial({
   uniforms:{uT:{value:0},uDepth:{value:0},uFog:{value:this.fog},uFogK:{value:.05},
    uBed:{value:new THREE.Color()},uSun:{value:1},uSensor:{value:0},uSurface:{value:0},uRange:{value:10}},
   vertexShader:`varying vec3 spot;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main(){spot=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(spot,1.);
    #include <logdepthbuf_vertex>
    }`,
   fragmentShader:`varying vec3 spot;uniform float uT,uDepth,uFogK,uSun,uSensor,uSurface,uRange;
    uniform vec3 uFog,uBed;
    #include <common>
    #include <logdepthbuf_pars_fragment>
    void main(){
     #include <logdepthbuf_fragment>
     vec2 p=spot.xz;
     float grit=.77+.14*sin(p.x*2.6+cos(p.y*1.8))+.09*cos(p.y*4.2+p.x*.65);
     float a=sin(p.x*.88+sin(p.y*.67-uT*.75)+uT*.84);
     float b=sin(p.y*.95+cos(p.x*.61+uT*.5)-uT*.68);
     float glints=pow(max(0.,a*b),5.)*exp(-max(0.,uSurface-spot.y)*.18)*uSun;
     float dist=length(cameraPosition-spot), lamp=uSensor*(1.-smoothstep(1.,uRange,dist));
     float contour=1.-smoothstep(.025,.115,abs(fract(spot.y*1.2+.5)-.5));
     float ring=1.-smoothstep(.12,.65,abs(length(cameraPosition.xz-p)-fract(uT*.53)*uRange));
     contour=max(contour,ring*.52);
     vec3 bed=uBed*(.27+.62*uSun+grit*.35+glints*.85)+lamp*(vec3(.045,.13,.13)+contour*vec3(.025,.11,.085));
     float fog=1.-exp(-pow(dist*uFogK,2.));
     gl_FragColor=vec4(mix(bed,uFog,fog*(1.-lamp*.65)),1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`
  }));
  this.floorProps=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.92}),lowPower?28:50);
  this.vegetation=new THREE.InstancedMesh(new THREE.ConeGeometry(1,2,5),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.90}),lowPower?34:78);
  for(const m of [this.floorProps,this.vegetation]){m.count=0;m.frustumCulled=false;this.group.add(m);}
  this.tmp=new THREE.Object3D();this.paint=new THREE.Color();
  this.bottom.frustumCulled=false;this.group.add(this.bottom);this.lastBottom='';
 }
 reset(frame){
  this.frame=frame;this.group.visible=false;this.active=false;this.zone='';this.lastBottom='';this.propsKey='';
  this.nearby=[];this._site(null);
 }
 _site(site) {
  for(const a of this.agents)this.fishGroup.remove(a.rig.root);
  this.agents.length=0;this.site=site;
  if(!site)return;
  this.assets??=aquaticAssets();
  for(const id of site.animal){
   const count=id==='humpback'||id==='eel'||id==='boto'?1:
    ['turtle','seal','penguin','dusky'].includes(id)?(this.lowPower?1:2):(this.lowPower?4:7);
   for(let i=0;i<count;i++){
    const rig=makeAquaticRig(id,this.assets);this.fishGroup.add(rig.root);
    this.agents.push({rig,id,phase:i*.55+this.agents.length*.23,index:i});
   }
  }
 }
 _bed(env,cam,w) {
  const x=Math.round(cam.x/6)*6,z=Math.round(cam.z/6)*6,n=this.n,spacing=this.spacing;
  const key=`${x}:${z}:${w.type}:${Math.round(w.surface*2)}`;
  if(this.lastBottom===key&&this.t<this.nextBottom)return;
  this.lastBottom=key;this.nextBottom=this.t+.75;
  const a=this.bottom.geometry.attributes.position;
  const grid=[];
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
   const xx=x+(i-n/2)*spacing,zz=z+(j-n/2)*spacing,c=waterColumn(env,xx,zz);
   grid.push(c&&c.type===w.type&&Math.abs(c.surface-w.surface)<4?[xx,c.bed+.025,zz]:null);
  }
  let k=0;
  const tri=(a0,b,c)=>{if(a0&&b&&c){a.setXYZ(k++,...a0);a.setXYZ(k++,...b);a.setXYZ(k++,...c);}};
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const v=j*(n+1)+i;
   tri(grid[v],grid[v+n+1],grid[v+1]);tri(grid[v+1],grid[v+n+1],grid[v+n+2]);
  }
  this.bottom.geometry.setDrawRange(0,k);a.needsUpdate=true;
 }
 _detail(env,cam,w,habitat) {
  const x=Math.round(cam.x/12)*12,z=Math.round(cam.z/12)*12,key=x+':'+z+':'+w.type+':'+habitat?.id;
  if(this.propsKey===key&&this.t<this.nextProps)return;
  this.propsKey=key;this.nextProps=this.t+.9;
  const reef=habitat?.id==='reef'||habitat?.id==='kerama';
  const kelp=habitat?.id==='cape'||habitat?.id==='peniche';
  const hash=(x,z)=>{const f=Math.sin(x*12.9898+z*78.233)*43758.5453;return f-Math.floor(f);};
  let stones=0,plants=0;
  for(let j=-5;j<=5;j++)for(let i=-5;i<=5;i++){
   const xx=x+i*4,zz=z+j*4,r=hash(xx,zz), px=xx+1.8*(r-.5),pz=zz+2*(hash(zz,xx)-.5);
   const w0=waterColumn(env,px,pz);
   if(!w0||w0.type!==w.type||Math.abs(w0.bed-cam.y)>34)continue;
   const t=this.tmp, depth=w0.surface-w0.bed;
   if(stones<this.floorProps.instanceMatrix.count&&r>.64){
    const size=.22+r*.64;
    t.position.set(px,w0.bed+.13,pz);t.rotation.set(r,.8+r*3,r*.6);t.scale.set(size*1.55,size*.48,size);t.updateMatrix();
    this.paint.setHex(r>.82?0x857860:0x585c52);
    this.floorProps.setMatrixAt(stones,t.matrix);this.floorProps.setColorAt(stones++,this.paint);
   }
   if((w.type!=='sea'||reef||kelp)&&plants<this.vegetation.instanceMatrix.count&&depth>.35&&depth<30&&r<.21){
    for(let b=0;b<3&&plants<this.vegetation.instanceMatrix.count;b++){
     const h=Math.min(depth*.31,(reef?.19:kelp?.52:.28)+r*1.6);
     t.position.set(px+b*.22,w0.bed+h*.60,pz+b*.11);t.rotation.set(.14+b*.30,r*12,.21-b*.18);
     t.scale.set(reef?.12:.064,h,reef?.12:.047);t.updateMatrix();
     this.paint.setHex(reef?(b%2?0xa77755:0xa28368):kelp?0x586442:0x63734b);
     this.vegetation.setMatrixAt(plants,t.matrix);this.vegetation.setColorAt(plants++,this.paint);
    }
   }
  }
  for(const [m,n] of [[this.floorProps,stones],[this.vegetation,plants]]){
   m.count=n;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;
  }
 }
 update(dt,camera,hero,fs,water,env,power,{xray=false,wet=0,night=0,month=0}={}) {
  const cam=camera.position??camera;
  this.t+=dt;
  const w=waterColumn(env,cam.x,cam.z);
  this.active=immersed(w,cam.y,.055);this.column=this.active?w:null;this.group.visible=this.active;
  this.sky.dome.visible=!this.active;
  this.scene.background=this.active?this.fog:null;
  water.playerResponse(power,this.active);
  this.nearby=[];
  if(!this.active){this.sensor=false;return;}
  const d=w.surface-cam.y,palette=waterPalette(hero.lat,hero.lon,w.type);
  const habitat=localDiveFauna(hero.lat,hero.lon,w.type);
  const optics=diveOptics(w.type,habitat?.id??palette.id,d,night,wet,fs.hSpeed/90,xray);
  this.sensor=optics.sensor;this.range=optics.sensor?optics.reach:optics.range;
  water.uniforms?.uDiveLight.value.set(optics.sun,+optics.sensor,optics.reach);
  this._detail(env,cam,w,habitat);
  this.fog.setHex(palette.deep).multiplyScalar(.15+.90*optics.sun);
  if(w.type==='river'||w.type==='pond')this.fog.setHex(habitat?.mist??0x526354).multiplyScalar(.21+.79*optics.sun);
  if(optics.sensor)this.fog.lerp(this.lamp.color,.055);
  this.scene.fog.color.copy(this.fog);
  this.scene.fog.density=.78/this.range;
  this.sky.hemi.color.setHex(0x91d6d5);this.sky.hemi.groundColor.setHex(0x62614d);
  this.sky.hemi.intensity=(.12+optics.sun*1.15+(optics.sensor?.25:0));
  this.sky.sun.intensity*=optics.sun;
  this.lamp.position.copy(cam);this.lamp.position.y-=.13;
  this.lamp.intensity=optics.sensor?36:0;this.lamp.distance=optics.reach;
  this.ceiling.visible=d<this.range*2;
  this.ceiling.position.set(cam.x,w.surface+.016,cam.z);
  const s=this.ceiling.material.uniforms;s.uT.value=this.t;s.uSun.value=optics.sun;s.uTint.value.setHex(palette.tint).lerp(this.lamp.color,.36);
  this.bottom.visible=w.type!=='sea'||w.estimated;
  if(this.bottom.visible){
   this._bed(env,cam,w);
   const u=this.bottom.material.uniforms;
   u.uT.value=this.t;u.uDepth.value=d;u.uFogK.value=this.scene.fog.density;u.uSun.value=optics.sun;
   u.uSurface.value=w.surface;u.uSensor.value=optics.sensor?1:0;u.uRange.value=this.range;
   u.uBed.value.setHex(habitat?.bed??(w.type==='lake'?0x7d8463:w.type==='sea'?0xa39b73:0x8a7658));
  }
  const p=this.silt.geometry.attributes.position,envelope=Math.min(22,this.range*1.15),float=w.flow??[.24,.1];
  this.silt.material.opacity=optics.sensor?.55:w.type==='sea'?.20:.39;
  this.silt.material.size=w.type==='sea'?.067:.095;
  for(let i=0;i<p.count;i++){
   const f=(a)=>a-Math.floor(a);
   const x=cam.x+(f(i*.618+this.t*float[0]*.018)-.5)*envelope*2;
   const z=cam.z+(f(i*.731+this.t*float[1]*.018)-.5)*envelope*2;
   const y=Math.min(w.surface-.09,cam.y+3.7)-f(i*.329-this.t*.018)*7.4;
   p.setXYZ(i,x,Math.max(w.bed+.04,y),z);
  }
  p.needsUpdate=true;
  const site=d<90&&habitat?.animal?.length?habitat:null;
  if(this.site!==site){this._site(site);this.zone='';}
  if(!site)return;
  // Schools live in local cells and are clipped by shore, depth and salinity.
  const cell=w.type==='sea'?34:12,zx=Math.round(fs.x/cell),zz=Math.round(fs.z/cell),zone=zx+':'+zz;
  if(zone!==this.zone){this.zone=zone;this.anchor=[zx*cell,zz*cell];}
  this.fishGroup.visible=true;
  const geometry=this.anchor;
  for(const a of this.agents){
   const season=month;
   if(a.id==='humpback'&&![12,1,2,3].includes(season)){a.rig.root.visible=false;continue;}
   const phase=this.t*(a.id==='eel'?.51:.27)+a.phase,win=w.type==='sea'?13:4.3;
   let x=geometry[0]+Math.cos(phase)*win+a.index*.65,z=geometry[1]+Math.sin(phase)*win*.85+a.index*.49;
   const delta=Math.hypot(fs.x-x,fs.z-z),near=delta<12&&fs.hSpeed>15;
   if(near){
    const k=(12-delta)*.33,qx=x+(x-fs.x)/Math.max(.01,delta)*k,qz=z+(z-fs.z)/Math.max(.01,delta)*k;
    const other=waterColumn(env,qx,qz);if(other?.type===w.type){x=qx;z=qz;}
   }
   const c=waterColumn(env,x,z);
   const root=a.rig.root,isSea=w.type==='sea';
   const wanted=a.id==='eel'?(c?.bed??w.bed)+.38:
    (c?.surface??w.surface)-(isSea?(a.id==='turtle'?3.7:6.4)+Math.sin(phase*1.7)*1.7:1.28+Math.sin(phase)*.46);
   const y=Math.min((c?.surface??w.surface)-.2,Math.max((c?.bed??w.bed)+.22,wanted));
   root.visible=c?.type===w.type&&c.surface-y>.15&&Math.abs(y-cam.y)<this.range*1.4;
   if(!root.visible)continue;
   root.position.set(x,y,z);root.rotation.y=Math.atan2(-Math.sin(phase),Math.cos(phase));
   poseAquatic(a.rig,this.t*(near?1.5:1),a.phase);
   if(Math.hypot(x-cam.x,y-cam.y,z-cam.z)<this.range&&this.nearby.indexOf(AQUATIC_NAMES[a.id])<0)this.nearby.push(AQUATIC_NAMES[a.id]);
  }
 }
}
