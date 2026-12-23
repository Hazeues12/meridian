import * as THREE from 'three';
import { localDiveFauna,waterPalette,AQUATIC_NAMES } from '../data/aquatic-habitats.js';
import { DiveTransition } from './dive-transition.js';
import { oceanSwell, TIDE,SURFACE_SWELL_GLSL } from './water.js';
import { waterColumn,immersed } from './water-column.js';
import { diveOptics } from './dive-optics.js';
import { aquaticAssets,makeAquaticRig,poseAquatic } from './aquatic-models.js';

export const FLIGHT_DIVE_SITES=[
 {id:'mariana',name:'Mariana Trench · deep water',lat:11.32,lon:142.20},
 {id:'atlantic',name:'Atlantic: offshore practice',lat:40.35,lon:-73.72},
 {id:'pacific',name:'Pacific: deep water',lat:34.13,lon:-120.72},
 {id:'reef-garden',name:'Reef garden · shallow dive',lat:-17.027,lon:146.204},
 {id:'reef',name:'Great Barrier Reef: coastal dive',lat:-16.844,lon:146.235},
 {id:'coral-sea',name:'Red Sea reef, Ras Mohammed',lat:27.722,lon:34.262},
 {id:'kelp',name:'Monterey kelp forest',lat:36.634,lon:-121.945},
 {id:'titanic',name:'RMS Titanic · 3,800 m',lat:41.7325,lon:-49.9469},
 {id:'thistlegorm',name:'SS Thistlegorm wreck',lat:27.814,lon:33.921},
 {id:'tag',name:'TAG hot springs, Mid-Atlantic Ridge',lat:26.137,lon:-44.826},
 {id:'southern',name:'Southern Ocean, krill and whales',lat:-64.6,lon:-62.4},
 {id:'cocos',name:'Cocos Island, hammerhead schools',lat:5.555,lon:-87.09},
];

export class UnderwaterWorld {
 constructor(scene,sky,frame,lowPower){
  this.scene=scene;this.sky=sky;this.frame=frame;this.lowPower=lowPower;this.active=false;this.t=0;
  this.group=new THREE.Group();scene.add(this.group);
  this.group.visible=false;this.fog=new THREE.Color();this.airFog=new THREE.Color();
  this.fillAbove=new THREE.Color(0xc4d6ee);this.fillBelow=new THREE.Color(0x8bc9cd);
  this.groundAbove=new THREE.Color(0x6b6253);this.groundBelow=new THREE.Color(0x64604b);
  this.transition=new DiveTransition();this.transition.tint=new THREE.Color(0x72bbc1);
  this.fogK=.02;
  const mat=new THREE.ShaderMaterial({
   uniforms:{uT:{value:0},uSunlight:{value:1},uTint:{value:new THREE.Color(0x80e5e8)},uRough:{value:.25},
    uOcean:{value:1},uSky:sky.uniforms.uZenith,uHorizon:sky.uniforms.uHorizon,uSun:sky.uniforms.uSun,uOpacity:{value:1}},
   transparent:true,depthWrite:false,side:THREE.DoubleSide,
   vertexShader:`
    varying vec2 uv0; varying vec3 spot; uniform float uT,uRough,uOcean;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    ${SURFACE_SWELL_GLSL}
    void main(){
     uv0=uv;spot=(modelMatrix*vec4(position,1.)).xyz;
     vec2 p=spot.xz;
     float g=surfaceSwell(p,uT,uRough);
     float r=sin(dot(p,vec2(.77,.61))*1.14-uT*1.87)*.029;
     spot.y+=mix(r,g,uOcean);
     gl_Position=projectionMatrix*viewMatrix*vec4(spot,1.);
     #include <logdepthbuf_vertex>
    }`,
   fragmentShader:`varying vec2 uv0; varying vec3 spot;uniform float uT,uSunlight,uOpacity,uOcean,uRough;
    uniform vec3 uTint,uSky,uHorizon,uSun;
    #include <common>
    #include <logdepthbuf_pars_fragment>
    ${SURFACE_SWELL_GLSL}
    void main(){
     #include <logdepthbuf_fragment>
     vec2 p=spot.xz;float dis=length(spot-cameraPosition);
     float clip=1.-smoothstep(.27,.49,length(uv0-.5));
     float rip=.08/(1.+dis*.055);
     vec2 ripple=vec2(sin(p.x*1.32+p.y*.9-uT*2.1),cos(p.y*1.73-p.x*.71+uT*1.45))*rip;
     float g=surfaceSwell(p,uT,uRough);
     vec2 slope=vec2(surfaceSwell(p+vec2(.12,0.),uT,uRough)-g,surfaceSwell(p+vec2(0.,.12),uT,uRough)-g)/.12;
     vec3 n=normalize(vec3(-ripple.x-slope.x*uOcean,1.,-ripple.y-slope.y*uOcean));
     vec3 V=normalize(spot-cameraPosition);
     vec3 above=refract(V,-n,1.333);
     float window=smoothstep(.56,.74,dot(V,n));
     float sheen=pow(max(0.,dot(normalize(above+vec3(0.,.001,0.)),uSun)),28.)*uSunlight;
     float pattern=sin(dot(p,vec2(1.46,1.17))+sin(dot(p,vec2(.38,1.28))-uT*1.7)*1.78+uT*1.2);
     float choppy=cos(dot(p,vec2(.98,-1.25))+cos(dot(p,vec2(.52,.68))+uT*1.4)*1.56-uT*.54);
     float veins=pow(clamp(.5+.36*pattern+.19*choppy,0.,1.),8.);
     vec3 sky=mix(uHorizon,uSky,smoothstep(0.,.82,above.y));
     vec3 col=mix(uTint*(.26+.31*uSunlight),sky,window*.76*uSunlight);
     col+=vec3(.77,.88,.77)*(sheen*.9+veins*.10*uSunlight);
     gl_FragColor=vec4(col,(.36+window*.36+veins*.13)*clip*uOpacity);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`});
  this.ceiling=new THREE.Mesh(new THREE.PlaneGeometry(156,156,34,34),mat);this.ceiling.rotation.x=-Math.PI/2;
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
     float grit=.61+.20*sin(p.x*2.6+cos(p.y*1.8))+.12*cos(p.y*4.2+p.x*.65);
     float ripples=.5+.5*sin(dot(p,vec2(.7,1.4))+sin(dot(p,vec2(.3,-.25)))*1.9);
     grit+=pow(ripples,4.)*.16;
     float a=sin(p.x*.88+sin(p.y*.67-uT*.75)+uT*.84);
     float b=sin(p.y*.95+cos(p.x*.61+uT*.5)-uT*.68);
     float glints=pow(max(0.,a*b),5.)*exp(-max(0.,uSurface-spot.y)*.18)*uSun;
     float dist=length(cameraPosition-spot), lamp=uSensor*(1.-smoothstep(1.,uRange,dist));
     float contour=1.-smoothstep(.025,.115,abs(fract(spot.y*1.2+.5)-.5));
     float ring=1.-smoothstep(.12,.65,abs(length(cameraPosition.xz-p)-fract(uT*.53)*uRange));
     contour=max(contour,ring*.52);
     vec3 bed=uBed*(.14+.52*uSun+grit*.46+glints*1.2)+lamp*(vec3(.045,.13,.13)+contour*vec3(.025,.11,.085));
     float fog=1.-exp(-pow(dist*uFogK,2.));
     gl_FragColor=vec4(bed,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
     gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(uFog,1.)).rgb,fog*(1.-lamp*.65));
    }`
  }));
  this.floorProps=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.92}),lowPower?28:50);
  const frond=new THREE.ConeGeometry(1,2,6,4);
  this.plantT={value:0};this.plantCurrent={value:new THREE.Vector2(.7,.27)};
  const green=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.90});
  green.onBeforeCompile=shader=>{
   shader.uniforms.uPlantT=this.plantT;shader.uniforms.uPlantCurrent=this.plantCurrent;
   shader.vertexShader=shader.vertexShader.replace('#include <common>',
    '#include <common>\nuniform float uPlantT; uniform vec2 uPlantCurrent;');
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float t=clamp((position.y+1.)*.5,0.,1.);
    vec3 root=instanceMatrix[3].xyz;
    float beat=dot(root.xz,vec2(.91,.47));
    float sway=(.28+.23*sin(uPlantT*1.85-beat)+.07*sin(uPlantT*3.8+beat*.56))*t*t;
    transformed.xz+=uPlantCurrent*sway*2.4;
   `);
  };
  this.vegetation=new THREE.InstancedMesh(frond,green,lowPower?38:86);
  for(const m of [this.floorProps,this.vegetation]){m.count=0;m.frustumCulled=false;this.group.add(m);}
  this.tmp=new THREE.Object3D();this.paint=new THREE.Color();
  this.bottom.frustumCulled=false;this.group.add(this.bottom);this.lastBottom='';
 }
 reset(frame){
  this.frame=frame;this.group.visible=false;this.active=false;this.zone='';this.lastBottom='';this.propsKey='';
  this.nearby=[];this.transition.reset();this._site(null);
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
    this.agents.push({rig,id,phase:i*.55+this.agents.length*.23,index:i,panic:0});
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
  const wave=w?.type==='sea'?(oceanSwell(cam.x,cam.z,water.time,water.roughness).height-TIDE.value)*.80:0;
  const d=w?w.surface+wave-cam.y:0;
  this.transition.step(dt,{signedDepth:w?d:null,force:fs.vy});
  const blend=this.transition.blend;
  this.active=immersed(w,cam.y,.055);this.column=this.active?w:null;this.group.visible=this.active;
  this.sky.dome.visible=true;
  this.scene.background=null;
  water.playerResponse(power,this.active);
  this.nearby=[];
  this.airFog.copy(this.scene.fog.color);
  const airK=this.scene.fog.density;
  this.sky.uniforms.uWaterBlend.value=blend;
  if(!this.active){
   this.sensor=false;this.lamp.intensity=0;
   if(blend>0){this.scene.fog.color.lerp(this.fog,blend);this.scene.fog.density=airK+(this.fogK-airK)*blend*.68;}
   return;
  }
  const depth=Math.max(0,d),palette=waterPalette(hero.lat,hero.lon,w.type);
  const habitat=localDiveFauna(hero.lat,hero.lon,w.type);
  const optics=diveOptics(w.type,habitat?.id??palette.id,depth,night,wet,fs.hSpeed/90,xray);
  this.sensor=optics.sensor;this.range=optics.sensor?optics.reach:optics.range;
  water.uniforms?.uDiveLight.value.set(optics.sun,+optics.sensor,optics.reach);
  this._detail(env,cam,w,habitat);
  this.plantT.value=this.t;this.plantCurrent.value.set(...(w.flow??[.73,.36]));
  this.fog.setHex(palette.deep).multiplyScalar(.065+.76*optics.sun);
  if(w.type==='river'||w.type==='pond')this.fog.setHex(habitat?.mist??0x526354).multiplyScalar(.16+.67*optics.sun);
  if(optics.sensor)this.fog.lerp(this.lamp.color,.045);
  if(w.type==='sea')this.fog.multiplyScalar(1-.88*Math.min(1,Math.max(0,(depth-140)/420))); // past the last of the daylight
  this.transition.tint.copy(this.fog).lerp(this.lamp.color,.22);
  this.sky.uniforms.uWaterFog.value.copy(this.fog);
  this.fogK=.80/this.range;
  this.scene.fog.color.copy(this.airFog).lerp(this.fog,blend);
  this.scene.fog.density=airK+(this.fogK-airK)*blend;
  this.sky.hemi.color.copy(this.fillAbove).lerp(this.fillBelow,blend);
  this.sky.hemi.groundColor.copy(this.groundAbove).lerp(this.groundBelow,blend);
  this.sky.hemi.intensity+=(.12+optics.sun*.98+(optics.sensor?.23:0)-this.sky.hemi.intensity)*blend;
  this.sky.sun.intensity*=1+(optics.sun-1)*blend;
  this.lamp.position.copy(cam);this.lamp.position.y-=.13;
  this.lamp.intensity=optics.sensor?32*blend:0;this.lamp.distance=optics.reach;
  this.ceiling.visible=depth<this.range*2;
  this.ceiling.position.set(cam.x,w.surface+.03,cam.z);
  this.ceiling.scale.setScalar(w.type==='sea'?1:w.type==='river'?.48:.72);
  const s=this.ceiling.material.uniforms;
  s.uT.value=water.time;s.uRough.value=water.roughness;s.uSunlight.value=optics.sun;
  s.uTint.value.setHex(palette.tint);s.uOcean.value=+(w.type==='sea');s.uOpacity.value=.45+.55*blend;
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
   a.panic+=(+(near)-a.panic)*(1-Math.exp(-dt*(near?6:2.1)));
   if(a.panic>.02&&delta<16){
    const k=(16-delta)*.30*a.panic,qx=x+(x-fs.x)/Math.max(.01,delta)*k,qz=z+(z-fs.z)/Math.max(.01,delta)*k;
    const other=waterColumn(env,qx,qz);if(other?.type===w.type){x=qx;z=qz;}
   }
   const c=waterColumn(env,x,z);
   const root=a.rig.root,isSea=w.type==='sea';
   const wanted=a.id==='eel'?(c?.bed??w.bed)+.38:
    (c?.surface??w.surface)-(isSea?(a.id==='turtle'?3.7:6.4)+Math.sin(phase*1.7)*1.7:1.28+Math.sin(phase)*.46);
   const y=Math.min((c?.surface??w.surface)-.2,Math.max((c?.bed??w.bed)+.22,wanted));
   root.visible=c?.type===w.type&&c.surface-y>.15&&Math.abs(y-cam.y)<this.range*1.4;
   if(!root.visible)continue;
   const heading=Math.atan2(-Math.sin(phase),Math.cos(phase));
   const flees=Math.atan2(x-fs.x,z-fs.z),turn=Math.atan2(Math.sin(flees-heading),Math.cos(flees-heading));
   root.position.set(x,y,z);root.rotation.y=heading+turn*a.panic*.63;
   root.rotation.z=.12*Math.cos(phase*1.14)-turn*a.panic*.055;
   a.stroke=(a.stroke??this.t)+dt*(1+.5*a.panic);
   poseAquatic(a.rig,a.stroke,a.phase);
   if(Math.hypot(x-cam.x,y-cam.y,z-cam.z)<this.range&&this.nearby.indexOf(AQUATIC_NAMES[a.id])<0)this.nearby.push(AQUATIC_NAMES[a.id]);
  }
 }
}
