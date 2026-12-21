// WeedsJS geometry, placement from Meridian's mapped water and bathymetry.
// Root positions are stable world coordinates; wind/current only bend the tops.
import * as THREE from 'three';
import pack from '../vendor/weeds/mesh-pack.json' with {type:'json'};
import {waterColumn} from './water-column.js';
import {haversine} from '../core/geo.js';
import {localDiveFauna} from '../data/aquatic-habitats.js';

export const SHORE_LIFE_SITES=[
 {id:'marsh',name:'Reed beds · St. Clair Flats',lat:42.55,lon:-82.650,alt:4.4,yaw:-.7,pitch:-.44},
 {id:'reef-garden',name:'Reef garden · Great Barrier Reef',lat:-17.027,lon:146.204,alt:4.2,yaw:.25,pitch:-.55},
];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const rand=(x,z,s)=>{const f=Math.sin(x*127.1+z*311.7+s*27.1)*43758.545312;return f-Math.floor(f);};
const modes={
 marsh:{cattail:46,sedge:53,reeds:34,pondweed:44},
 reef:{seaAnemone:36,tableCoral:52,seaFeather:63},
};
const isWater=w=>!!w&&w.surface-w.bed>.045;
export function shoreLifeZone(lat,lon){
 if(haversine(lat,lon,42.550,-82.650)<21500)return 'marsh';
 return localDiveFauna(lat,lon,'sea')?.id==='reef'?'reef':null;
}
export function bedGrowth(mode,w){
 if(!isWater(w))return null;
 const d=w.surface-w.bed;
 if(mode==='marsh'&&['river','lake','pond'].includes(w.type)){
  if(d<1.12)return 'cattail';
  if(d<1.95&&w.type!=='river')return 'pondweed';
 }
 if(mode==='reef'&&w.type==='sea'&&d>=2.2&&d<=26)return 'tableCoral';
 return null;
}

const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export function botanicalGeometry(id){
 const p=pack.meshes[id]; if(!p)throw new RangeError('Unknown WeedsJS form');
 const g=new THREE.BufferGeometry();
 const pos=bytes(p.position), index=bytes(p.index);
 const posReader=new DataView(pos.buffer), idxReader=new DataView(index.buffer);
 const xyz=Float32Array.from({length:p.vertices*3},(_,i)=>posReader.getInt16(i*2,true)/4096);
 const idx=Uint16Array.from({length:index.length/2},(_,i)=>idxReader.getUint16(i*2,true));
 g.setAttribute('position',new THREE.BufferAttribute(xyz,3));
 g.setAttribute('normal',new THREE.BufferAttribute(Float32Array.from(new Int8Array(bytes(p.normals).buffer),x=>x/127),3));
 g.setAttribute('color',new THREE.BufferAttribute(bytes(p.color),3,true));
 g.setIndex(new THREE.BufferAttribute(idx,1));g.computeBoundingSphere();return g;
}

export class ShoreLife {
 constructor(scene,lowPower){
  this.scene=scene;this.lowPower=lowPower;this.root=new THREE.Group();this.root.visible=false;scene.add(this.root);
  this.pool=new Map();this.tint=new THREE.Color();this.dummy=new THREE.Object3D();
  this.clock={value:0};this.wind={value:new THREE.Vector2()};
  this.waterMotion={value:new THREE.Vector2()};this.stats={total:0,types:{}};
  this.reset();
 }
 reset(){this.root.visible=false;this.mode=null;this.key='';this.stats={total:0,types:{}};}
 _mesh(id,count){
  if(this.pool.has(id))return this.pool.get(id);
  const info=pack.meshes[id], waterborne=['pondweed','seaFeather','seaAnemone','tableCoral'].includes(id);
  const g=botanicalGeometry(id);
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:waterborne?.78:.94});
  mat.customProgramCacheKey=()=>`WeedsJS:${info.flex}:${waterborne}:${info.height}`;
  mat.onBeforeCompile=shader=>{
   shader.uniforms.uLifeTime=this.clock;shader.uniforms.uLifeWind=waterborne?this.waterMotion:this.wind;
   shader.vertexShader=shader.vertexShader.replace('#include <common>',
    '#include <common>\nuniform float uLifeTime;uniform vec2 uLifeWind;');
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec2 worldRoot=instanceMatrix[3].xz;
    float tip=clamp(transformed.y/${info.height.toFixed(6)},0.,1.);
    float a=dot(worldRoot,vec2(.18,.27))-uLifeTime*${waterborne?'1.8':'3.8'};
    vec2 shove=uLifeWind*(.66+.34*sin(a)+.17*cos(2.3*a+.9));
    transformed.xz+=shove*(tip*tip)*${(info.flex*info.height).toFixed(6)};
   `);
  };
  const m=new THREE.InstancedMesh(g,mat,Math.ceil(count*(this.lowPower?.64:1)));
  m.count=0;m.frustumCulled=false;this.root.add(m);this.pool.set(id,m);return m;
 }
 _sprout(ids,id,x,z,y,scaleV,scaleH,seed,season){
  const m=ids[id];if(!m||m.count>=m.instanceMatrix.count)return;
  const v=this.dummy;
  v.position.set(x,y,z);v.rotation.set(seed*.085,seed*6.283,0);v.scale.set(scaleH,scaleV,scaleH);v.updateMatrix();
  m.setMatrixAt(m.count,v.matrix);
  const reeds=id==='reeds'||id==='cattail'||id==='sedge';
  if(reeds)this.tint.setRGB(.87+season*.20,.92-season*.37,.79-season*.34);
  else this.tint.setRGB(.88+seed*.14,.90+seed*.10,.88+seed*.13);
  m.setColorAt(m.count++,this.tint);
 }
 _plant(mode,cx,cz,env,season){
  const ids={};
  for(const [name,count] of Object.entries(modes[mode])){
   ids[name]=this._mesh(name,count);ids[name].count=0;
  }
  const scale=mode==='reef'?2.55:2.15, count=this.lowPower?17:22;
  for(let j=-count;j<=count;j++)for(let i=-count;i<=count;i++){
   const sx=cx+i*scale,sz=cz+j*scale,s=rand(sx,sz,2);
   const x=sx+(rand(sx,sz,19)-.5)*scale*.80,z=sz+(rand(sx,sz,34)-.5)*scale*.80;
   const w=waterColumn(env,x,z);
   if(mode==='reef'){
    if(bedGrowth(mode,w)!=='tableCoral'||s<.69)continue;
    const colony=rand(Math.floor(x/8),Math.floor(z/8),9);
    if(colony<.38)continue;
    const f=rand(x,z,9),id=f>.77?'seaAnemone':f>.37?'tableCoral':'seaFeather';
    const size=.75+s*1.65+colony*.92;
    this._sprout(ids,id,x,z,w.bed+.03,size,size,s,0);
   }else{
    const c=bedGrowth(mode,w);
    if(c&&s>.63){
     const f=rand(Math.floor(x/8),Math.floor(z/8),13);
     if(f<.46)continue;
     if(c==='pondweed'){
      if(s>.85)this._sprout(ids,'pondweed',x,z,w.surface+.054,.92+s*.42,1+s*.80,s,season);
     }else{
      const id=f>.80?'reeds':f>.61?'cattail':'sedge';
      const d=w.surface-w.bed, natural=ids[id].geometry.boundingSphere.radius;
      if(d>.83&&id==='sedge')continue;
      const grow=(id==='sedge'?1.28:.86)+s*.52;
      this._sprout(ids,id,x,z,w.bed-.035,grow,Math.min(1.4,natural+.53),s,season);
     }
    }else if(!w&&s>.87){
     const neighboring=[[-4,0],[4,0],[0,-4],[0,4]].find(([dx,dz])=>{
      const q=waterColumn(env,x+dx,z+dz);
      return q&&q.type!=='sea'&&Math.abs(q.surface-env.groundAt(x,z))<.88;
     });
     if(neighboring)this._sprout(ids,'sedge',x,z,env.groundAt(x,z),.84+s*.52,1.02,s,season);
    }
   }
  }
  let total=0;const types={};
  for(const [name,m] of Object.entries(ids)){
   m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;
   m.visible=m.count>0;total+=m.count;if(m.count)types[name]=m.count;
  }
  this.stats={total,types};
 }
 update(dt,cam,hero,env,weather,season=0){
  this.clock.value+=dt;
  const mode=shoreLifeZone(hero.lat,hero.lon);
  const w=mode?waterColumn(env,cam.x,cam.z):null;
  const roof=w?.surface??env.groundAt(cam.x,cam.z);
  if(!mode||Math.abs(cam.y-roof)>49){if(this.mode)this.reset();return;}
  if(mode!==this.mode){for(const m of this.pool.values())m.visible=false;this.mode=mode;this.key='';}
  this.root.visible=true;
  const wx=weather?.wind.x??0,wz=weather?.wind.z??0;
  const z=Math.hypot(wx,wz)||1, strength=clamp(z*.047,0,.93);
  this.wind.value.set(wx/z*strength,wz/z*strength);
  const [cx,cz]=w?.flow??[.60+wx*.018,.34+wz*.018];
  this.waterMotion.value.set(cx*.42,cz*.42);
  const stride=19,x=Math.round(cam.x/stride)*stride,y=Math.round(cam.z/stride)*stride,key=`${mode}:${x}:${y}:${Math.round(season*6)}`;
  if(key!==this.key||this.clock.value>(this.after??0)){
   this.key=key;this.after=this.clock.value+.9;this._plant(mode,x,y,env,season);
  }
 }
}
