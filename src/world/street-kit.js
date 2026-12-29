// Original low-poly roadside objects. This decor uses the loaded road network
// for context; it is not a survey of individual lamp, rack or bench locations.
import * as THREE from 'three'; import {propShape,propMaterial,bagHeap} from './prop-kit.js';
import { rawColour } from './raw-colour.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const HALF={2:5.5,3:4.5,4:3.75,5:3};
const GRID=36;
const key=(x,z)=>Math.floor(x/GRID)+','+Math.floor(z/GRID);
const fract=x=>x-Math.floor(x);
const roll=(x,z,s=0)=>fract(Math.sin(x*.071+z*.113+s*21.018)*42757.182);
const dist=(x,z,r)=>{
 const t=Math.max(0,Math.min(1,((x-r.x)*r.dx+(z-r.z)*r.dz)/r.d));
 return Math.hypot(x-r.x-t*r.dx,z-r.z-t*r.dz);
};

export const STREET_TYPES=['lamp','bench','rack','bin','planter','cabinet','bags'];
const SCANNED=new Set(['bin','bags','cabinet']);
const RADIUS={lamp:.35,bench:1.02,rack:.72,bin:.38,planter:.55,cabinet:.52,bags:1.1};

/** Read actual road widths when present, infer a conservative sidewalk otherwise. */
export function streetPlan(rec,{limit=40,open=()=>true,water=()=>false,y=()=>0}={}){
 const {b,tile:{arrays:a,stats}}=rec;
 const grid=new Map(), roads=[], out=[];
 if(!b||!a.r_v?.length||stats?.buildings<25)return out; // do not furnish rural tracks or empty airfields
 for(let p=0;p<a.r_class.length;p++){
  const c=a.r_class[p], form=a.r_form?.[p]??0;
  if(c<1||c>7)continue;
  const width=a.r_lanes?.[p]&&c<6?Math.min(16,(a.r_lanes[p]*3.3+(form===1?2.4:.7))*.5):form===3?2.8:(HALF[c]??(c===1?8:2.3));
  for(let i=a.r_vstart[p];i<a.r_vstart[p+1]-1;i++){
   const x=a.r_v[2*i],z=a.r_v[2*i+1],dx=a.r_v[2*i+2]-x,dz=a.r_v[2*i+3]-z,L=Math.hypot(dx,dz);
   if(L<.15)continue;
   const r={x,z,dx,dz,L,d:L*L,width,c,p,eligible:c>=2&&c<=5&&!a.r_flag?.[p]&&!(a.r_layer?.[p])&&form!==3&&a.r_surface?.[p]!==2};
   roads.push(r);
   const n=Math.ceil(L/(GRID*.55));let before='';
   for(let j=0;j<=n;j++){
    const k=key(x+dx*j/n,z+dz*j/n);
    if(k===before)continue;before=k;
    const arr=grid.get(k);if(arr)arr.push(r);else grid.set(k,[r]);
   }
  }
 }
 const bounds=(x,z)=>x>b.x0+2&&x<b.x1-2&&z>b.z0+2&&z<b.z1-2;
 const count={};
 const near=(x,z)=>{
  const i=Math.floor(x/GRID),j=Math.floor(z/GRID),p=[];
  for(let k=i-1;k<=i+1;k++)for(let l=j-1;l<=j+1;l++)p.push(...(grid.get(k+','+l)??[]));
  return p;
 };
 const candidates=[];
 for(const r of roads){
  if(!r.eligible||r.L<20)continue;
  const hx=r.dx/r.L,hz=r.dz/r.L;
  const step=r.c<=3?40:56;
  // Geographic tile-relative seed; styles and locations remain stable as cells rebuild.
  const u=Math.round((r.x-b.x0)*4)/4,v=Math.round((r.z-b.z0)*4)/4;
  for(let d=10+roll(u,v,1)*16;d<r.L-9;d+=step){
   for(const side of [1,-1]){
    const s=d+(side<0?step*.42:0);
    if(s>r.L-8)continue;
    const nx=-hz*side,nz=hx*side,x=r.x+hx*s,z=r.z+hz*s;
    const style=roll(u+s,v,side)> .52?'warm':'neutral';
    candidates.push({type:'lamp',r,x,z,nx,nz,inset:.65,style});
    if(r.c<=4&&roll(u+s,v,side+3)>.3){
     const options=r.c<=3?['bench','rack','bin','planter','cabinet','bags']:['bench','rack','bin','planter','cabinet'];
     const type=options[Math.floor(roll(u,v,s)*options.length)];
     candidates.push({type,r,x:x+hx*6.3,z:z+hz*6.3,nx,nz,inset:1.36,style});
     if(r.c<=3)candidates.push({type:options[Math.floor(roll(v,s,u)*options.length)],r,x:x+hx*17,z:z+hz*17,nx,nz,inset:1.2,style});
    }
   }
  }
 }
 // Favor street cues over repetition. Distance culling is handled by the instancer.
 candidates.sort((a,b)=>roll(a.x-rec.b.x0,a.z-rec.b.z0,7)-roll(b.x-rec.b.x0,b.z-rec.b.z0,7));
 for(const o of candidates){
  if(out.length>=limit)break;
  const {r,nx,nz,type}=o,rad=RADIUS[type],off=r.width+o.inset;
  const x=o.x+nx*off,z=o.z+nz*off;
  if(!bounds(x,z)||water(x,z)||out.some(q=>Math.hypot(q.x-x,q.z-z)<3.2))continue;
  if(type==='lamp'&&(count.lamp??0)>=Math.ceil(limit*.62))continue;
  if(near(x,z).some(q=>q!==r&&dist(x,z,q)<q.width+rad+.1))continue;
  const ground=y(x,z);
  if(!Number.isFinite(ground)||!open(x,ground,z,rad)||Math.abs(y(x+nx*.65,z+nz*.65)-ground)>.49)continue;
  out.push({type,x,y:ground,z,yaw:Math.atan2(nx,nz),warm:o.style==='warm'});
  count[type]=(count[type]??0)+1;
 }
 return out;
}

function geometryKit(){
 const library={};
 const make=(name,recipe)=>{
  const parts=[];
  function add(g,x,y,z,col,rx=0,ry=0,rz=0){
   if(g.index){const old=g;g=g.toNonIndexed();old.dispose();}
   g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
   const c=new THREE.Color(col),n=g.attributes.position.count,a=new Float32Array(n*3);
   for(let i=0;i<n;i++)a.set([c.r,c.g,c.b],i*3);
   g.setAttribute('color',new THREE.BufferAttribute(a,3));g.deleteAttribute('uv');parts.push(g);
  }
  const box=(w,h,d,x,y,z,c,rx=0)=>add(new THREE.BoxGeometry(w,h,d),x,y,z,c,rx);
  const cyl=(a,b,h,x,y,z,c,rz=0,rx=0)=>add(new THREE.CylinderGeometry(a,b,h,8),x,y,z,c,rx,0,rz);
  const beam=(a,b,r,c)=>{
   const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),D=B.clone().sub(A),m=A.clone().add(B).multiplyScalar(.5);
   const g=new THREE.CylinderGeometry(r,r,D.length(),6);
   g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),D.normalize()));
   add(g,m.x,m.y,m.z,c);
  };
  recipe(box,cyl,beam,add);
  const g=mergeGeometries(parts);for(const p of parts)p.dispose();
  g.computeBoundingSphere();library[name]=g;
 };
 const dark=0x30383e, concrete=0x858789, steel=0x5c676e, zinc=0x909da3;
 make('lamp',(b,c,s)=>{
  c(.13,.20,.17,0,.085,0,concrete);c(.085,.11,1.15,0,.68,0,dark);
  c(.048,.083,4.82,0,3.06,0,steel);
  s([0,5.44,0],[0,5.68,-.27],.059,steel);
  s([0,5.68,-.27],[0,5.80,-.82],.047,steel);
  b(.30,.12,.54,0,5.79,-.97,dark);
 });
 make('lens',b=>b(.235,.046,.41,0,5.715,-.97,0xffd890));
 make('bench',(b,c)=>{
  for(const x of [-.68,.68]){
   b(.093,.42,.11,x,.21,-.12,dark);b(.10,.88,.10,x,.44,.20,dark,-.09);
   c(.032,.032,.38,x,.62,.005,dark,0,Math.PI/2);
  }
  for(const z of [-.16,-.04,.08,.2])b(1.69,.050,.093,0,.45,z,0x815333);
  for(const y of [.62,.76,.87])b(1.69,.083,.046,0,y,.24,0x976749,-.09);
 });
 make('rack',(b,c,s)=>{
   for(const x of [-.46,.44]){
    const r=.041; const points=[[x,0,-.29],[x,.65,-.29],[x,.79,-.16],[x,.79,.16],[x,.65,.29],[x,0,.29]];
    for(let k=1;k<points.length;k++)s(points[k-1],points[k],r,zinc);
   }
   b(1.25,.07,.08,0,.035,-.29,steel);b(1.25,.07,.08,0,.035,.29,steel);
 });
 library.bin=propShape('bin');library.bags=bagHeap(); // scanned (world/prop-kit.js)
 make('planter',(b,c,s,add)=>{
  c(.49,.38,.36,0,.18,0,0x918579);c(.507,.486,.074,0,.366,0,0xb8aa94);c(.45,.45,.025,0,.398,0,0x392e23);
  for(let k=0;k<9;k++){
   const t=k*2.39996,r=.15+(k%3)*.083;
   add(new THREE.IcosahedronGeometry(.215,0),Math.cos(t)*r,.54+k%3*.07,Math.sin(t)*r,k%2?0x476338:0x687e45);
  }
 });
 library.cabinet=propShape('cabinet');
 return library;
}

/** One instanced batch per model, with a hard mobile capacity and distance cut.
 * Never one draw call or one light source per prop. */
export class StreetKit{
 constructor(scene,night,{lowPower=false}={}){
  this.root=new THREE.Group();this.root.name='Street kit';scene.add(this.root);
  this.night=night;this.low=lowPower;this.radius=lowPower?265:420;this.limit=lowPower?110:200;this.cache=new WeakMap();
  this.models=null;this.batches={};this.stats={count:0,kinds:0,lit:false};this.last=null;this.t=0;this.rows=[];
 }
 _init(){
  this.models=geometryKit();
  const standard=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.86,metalness:.03});
  this.lens=new THREE.MeshBasicMaterial({color:0x716d55,vertexColors:true,toneMapped:false});
  for(const [type,geo] of Object.entries(this.models)){
   const m=new THREE.InstancedMesh(geo,type==='lens'?this.lens:SCANNED.has(type)?propMaterial(this.low):standard,this.limit);
   m.name='Street '+type;m.count=0;m.frustumCulled=false;m.receiveShadow=true;
   this.root.add(m);this.batches[type]=m;
  }
  this.item=new THREE.Object3D();this.tint=new THREE.Color();
  // Soft ground spill is batched with a single additive material. Real
  // shadow-casting lights everywhere would overwhelm a phone.
  const shape=new THREE.PlaneGeometry(1,1);shape.rotateX(-Math.PI/2);
  const spillMaterial=rawColour(new THREE.ShaderMaterial({
   transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
   uniforms:{uNight:this.night},
   vertexShader:`varying vec2 vTex;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main(){vTex=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    #include <logdepthbuf_vertex>
    }`,
   fragmentShader:`uniform float uNight;varying vec2 vTex;
    #include <common>
    #include <logdepthbuf_pars_fragment>
    void main(){
    #include <logdepthbuf_fragment>
    float r=length((vTex-.5)*2.);
    float light=pow(1.-smoothstep(.04,1.,r),1.65)*smoothstep(.43,.80,uNight)*.29;
    gl_FragColor=vec4(.92,.65,.28,light);
    }`,
  }));
  const spill=this.spill=new THREE.InstancedMesh(shape,spillMaterial,this.limit);
  spill.name='Street lamp pools';spill.count=0;spill.frustumCulled=false;spill.renderOrder=3;this.root.add(spill);
 }
 _light(){if(this.lens){const n=this.night?.value??0,t=THREE.MathUtils.smoothstep(n,.26,.74);this.lens.color.setRGB(.28+1.10*t,.28+.87*t,.25+.59*t);this.spill.visible=n>.43&&this.spill.count>0;}}
 reset(){this.cache=new WeakMap();this.last=null;this.t=0;this.rows=[];this.stats.count=this.stats.kinds=0;this.root.visible=false;}
 update(dt,camera,city,{ground,open,water,lamps,towardRoad,underwater=false}){
  const lit=(this.night?.value??0)>.40;
  const close=!underwater&&camera.y-ground(camera.x,camera.z)<120;
  if(!close){this.root.visible=false;this.stats.count=0;this.stats.kinds=0;this.last=null;return;}
  this.t-=dt;
  this._light();
  this.stats.lit=lit;
  if(this.t>0&&this.last&&Math.hypot(camera.x-this.last.x,camera.z-this.last.z)<38)return;
  this.t=.62;this.last={x:camera.x,z:camera.z};
  const choices=[];let planned=0;
  for(const rec of city.recs.values()){
   const b=rec.b;
   if(!b||camera.x<b.x0-this.radius||camera.x>b.x1+this.radius||camera.z<b.z0-this.radius||camera.z>b.z1+this.radius)continue;
   let cached=this.cache.get(rec);
   if((!cached||cached.roadY!==rec.roadY)&&planned){this.t=0;this.last=null;if(!cached)continue;} // one tile's street plan a frame
   else if(!cached||cached.roadY!==rec.roadY){planned++;
    const original=streetPlan(rec,{limit:this.low?220:300,open,water,y:ground});
    cached={roadY:rec.roadY,rows:original};this.cache.set(rec,cached);
   }
   for(const q of cached.rows){
    const d=Math.hypot(q.x-camera.x,q.z-camera.z);
    if(d>this.radius||q.type!=='lamp'&&d>this.radius*.67)continue;
    // A late detailed building, elevation or shoreline tile may now
    // occupy a previously free prop slot. Do not keep stale placements.
    const level=ground(q.x,q.z);
    if(!Number.isFinite(level)||water(q.x,q.z)||!open(q.x,level,q.z,RADIUS[q.type]??.25))continue;
    choices.push({...q,y:level,d});
   }
  }
  const mapped=lamps?.(camera.x,camera.z,this.radius)??[],validMapped=[];
  for(const [x,z] of mapped){const y=ground(x,z);
   if(!Number.isFinite(y)||water(x,z)||!open(x,y,z,.23)||validMapped.some(q=>Math.hypot(q.x-x,q.z-z)<1.6))continue;
   validMapped.push({type:'lamp',x,z,y,yaw:towardRoad(x,z),warm:true,d:Math.hypot(x-camera.x,z-camera.z)});
  }
  if(validMapped.length>=6){ // enough clear mapped lights to replace estimates
   for(let i=choices.length-1;i>=0;i--)if(choices[i].type==='lamp')choices.splice(i,1);
   choices.push(...validMapped);
  }else for(const q of validMapped){
   if(!choices.some(r=>r.type==='lamp'&&Math.hypot(r.x-q.x,r.z-q.z)<2))choices.push(q);
  }
  choices.sort((a,b)=>a.d-b.d);
  {const most=Math.ceil(this.limit*.5);let lamps=0;this.rows=choices.filter(q=>q.type!=='lamp'||lamps++<most).slice(0,this.limit);} // lamps leave room for the rest
  this.root.visible=this.rows.length>0;
  if(!this.rows.length){this.stats.count=this.stats.kinds=0;return;}
  if(!this.models){this._init();this._light();}
  for(const m of Object.values(this.batches))m.count=0;
  // Keep instances relative to a nearby snapped origin (no precision loss).
  const x0=Math.floor(camera.x/128)*128,z0=Math.floor(camera.z/128)*128;
  this.root.position.set(x0,0,z0);
  const lens=this.batches.lens,L=this.item,spill=this.spill;spill.count=0;
  for(const row of this.rows){
   L.position.set(row.x-x0,ground(row.x,row.z),row.z-z0);
   L.rotation.y=row.yaw;L.scale.setScalar(1);L.updateMatrix();
   const m=this.batches[row.type];m.setMatrixAt(m.count++,L.matrix);
   if(row.type==='lamp'){
    lens.setColorAt(lens.count,row.warm?this.tint.setRGB(1.00,.88,.75):this.tint.setRGB(.83,.95,1.12));
    lens.setMatrixAt(lens.count++,L.matrix);
    const x=row.x-Math.sin(row.yaw)*3,z=row.z-Math.cos(row.yaw)*3,level=ground(x,z);
    if(this.painted!==false&&Math.abs(level-row.y)<.55){ // painted pools only where lamplight.js does not light the ground itself
      L.position.set(x-x0,level+.17,z-z0);L.scale.set(12,1,10);L.updateMatrix();
      spill.setMatrixAt(spill.count++,L.matrix);
    }
   }
  }
  spill.instanceMatrix.needsUpdate=true;this._light();
  if(lens.instanceColor)lens.instanceColor.needsUpdate=true;
  for(const m of Object.values(this.batches)){m.instanceMatrix.needsUpdate=true;m.visible=m.count>0;}
  this.stats.count=this.rows.length;
  this.stats.kinds=Object.entries(this.batches).filter(([k,m])=>k!=='lens'&&m.count).length;
 }
}
