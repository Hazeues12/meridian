import {photoDistrictsForTile} from '../src/data/district-materials.js';
import * as THREE from 'three';
import { City } from '../src/world/city.js';
import { BuildingIndex } from '../src/sim/buildings.js';
import { decodeTile } from '../src/data/tiledecode.js';
import { tileBounds,llToPixel } from '../src/core/tiles.js';
import { Frame } from '../src/core/geo.js';
import { buildBuildings,buildRibbons,buildFlatPolys,roadYFor } from '../src/world/citygeo.js';
import { biomeColor,NEAR_SURFACE_STEP } from '../src/world/terrain.js';
import { regionAt } from '../src/data/world-regions.js';
const scene=new THREE.Scene();scene.background=new THREE.Color(0x9abedb);scene.fog=new THREE.Fog(0x9abedb,700,2500);
const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true,logarithmicDepthBuffer:true});renderer.setSize(420,280,false);renderer.setPixelRatio(1);document.body.appendChild(renderer.domElement);
const camera=new THREE.PerspectiveCamera(60,1.5,1,3500);scene.add(new THREE.HemisphereLight(0xe6edf8,0x9e9584,2.2));
const sun=new THREE.DirectionalLight(0xffeed6,1.7);sun.position.set(-200,500,-150);scene.add(sun);
const idx=new BuildingIndex(),city=new City(scene,idx,()=>0,{value:0}),group=new THREE.Group();scene.add(group);
function clear(){while(group.children.length){const m=group.children[0];group.remove(m);m.geometry.dispose();if(m.userData.own)m.material.dispose();}}
function mesh(data,mat,indexed){if(!data.pos.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(data.pos,3));g.setAttribute('color',new THREE.BufferAttribute(data.col,3,true));if(data.roadPaint)g.setAttribute('aRoadPaint',new THREE.BufferAttribute(data.roadPaint,4));if(data.bh)g.setAttribute('aBH',new THREE.BufferAttribute(data.bh,3));if(indexed)g.setIndex(new THREE.BufferAttribute(data.idx,1));const m=new THREE.Mesh(g,mat);group.add(m);return m;}
async function bytes(k){const r=await fetch('/tile/'+k);if(!r.ok)throw Error('unavailable '+k);return r.arrayBuffer();}
window.renderAnchor=async(row)=>{
 clear();const [x,y]=row.tile;const [ex,ey]=[x>>2,y>>2],frame=new Frame(row.lat,row.lon);
 const [buf,elev]=await Promise.all([bytes('vector-14-'+x+'-'+y+'.pbf'),bytes('terrain-12-'+ex+'-'+ey+'.png')]);
 const bmp=await createImageBitmap(new Blob([elev],{type:'image/png'}));const can=new OffscreenCanvas(bmp.width,bmp.height),ctx=can.getContext('2d');ctx.drawImage(bmp,0,0);const data=ctx.getImageData(0,0,bmp.width,bmp.height).data;bmp.close();
 const h=(X,Z)=>{const ll=frame.toLL(X,Z),p=llToPixel(ll.lat,ll.lon,12),xx=Math.max(0,Math.min(255,p.px-256*ex)),yy=Math.max(0,Math.min(255,p.py-256*ey)),a=Math.floor(xx),b=Math.floor(yy),c=Math.min(a+1,255),d=Math.min(b+1,255),u=xx-a,v=yy-b;const z=(i,j)=>{const k=(j*256+i)*4;return data[k]*256+data[k+1]+data[k+2]/256-32768;};return Math.max(0,(1-v)*(z(a,b)*(1-u)+z(c,b)*u)+v*(z(a,d)*(1-u)+z(c,d)*u));};
 const tile=decodeTile(buf,x,y,14,{lat:row.lat,lon:row.lon}),a=tile.arrays,block=idx.addBlock(a,h);
 try{
 const b=tileBounds(x,y,14),p=frame.toLocal(b.north,b.west),q=frame.toLocal(b.south,b.east);
 const half=360,box={x0:Math.max(p.x,-half),x1:Math.min(q.x,half),z0:Math.max(p.z,-half),z1:Math.min(q.z,half)};
 if(box.x1-box.x0<10||box.z1-box.z0<10)throw Error('tile edge');
 const cx=(box.x0+box.x1)/2,cz=(box.z0+box.z1)/2,gY=h(cx,cz),step=NEAR_SURFACE_STEP;
 const ground=new THREE.PlaneGeometry(720,720,29,29).rotateX(-Math.PI/2),P=ground.attributes.position,colors=new Float32Array(P.count*3),c=new THREE.Color();
 for(let i=0;i<P.count;i++){const X=P.getX(i),Z=P.getZ(i),Y=h(X,Z);P.setY(i,Y);biomeColor(c,row.lat,row.lon,Y,1,0);colors.set([c.r,c.g,c.b],3*i);}
 ground.computeVertexNormals();ground.setAttribute('color',new THREE.BufferAttribute(colors,3));const gm=new THREE.Mesh(ground,new THREE.MeshLambertMaterial({vertexColors:true}));gm.userData.own=true;group.add(gm);
 const ids=[];for(let i=block.start;i<block.start+block.n;i++){const k=i*4;if(idx.bb[k]<=box.x1&&idx.bb[k+2]>=box.x0&&idx.bb[k+1]<=box.z1&&idx.bb[k+3]>=box.z0)ids.push(i);}
 const districts=row.architecture?photoDistrictsForTile(frame,box):[];
 const bd=buildBuildings(idx,ids,{cx:0,cz:0,frame,districts});const actual=mesh(bd,city.matB,true);
 const segs=[];let named=0,closest=null;
 for(let j=0;j<a.r_class.length;j++)for(let i=a.r_vstart[j];i+1<a.r_vstart[j+1];i++){
 const X=a.r_v[2*i],Z=a.r_v[2*i+1],Y=a.r_v[2*i+2],W=a.r_v[2*i+3];if(Math.max(X,Y)<box.x0||Math.min(X,Y)>box.x1||Math.max(Z,W)<box.z0||Math.min(Z,W)>box.z1)continue;
 segs.push(i);if(tile.roadNames[j])named++;const vx=Y-X,vz=W-Z,D=Math.hypot(vx,vz),xx=(X+Y)/2,zz=(Z+W)/2,n=Math.hypot(xx,zz);
 if(D>12&&a.r_class[j]<=5&&!a.r_flag[j]&&(!closest||n<closest.n)&&Math.abs(xx)<half-30&&Math.abs(zz)<half-30&&idx.containsAt(xx,h(xx,zz)+3,zz)<0)closest={x:xx,z:zz,n,dx:vx/D,dz:vz/D,name:tile.roadNames[j]??''};
 }
 const rg=buildRibbons(a,segs,{cx:0,cz:0,countryId:regionAt(row.lat,row.lon).id,groundAt:h,roadY:roadYFor(a,h),detail:0,surfaceStep:step,bounds:box});mesh(rg,city.matRoad,true);mesh(rg.deck,city.matF,true);
 for(const k of ['p','w']){const count=a[k+'_cls'].length;if(!count)continue;const g=buildFlatPolys(a,k,Array.from({length:count},(_,i)=>i),{cx:0,cz:0,...box,groundAt:h,lift:k==='p'?.016:.19,flat:false,surfaceStep:step,maxEdge:55});mesh(g,city.matF,false);}
 const camY=Math.max(gY+180,h(250,250)+155);camera.position.set(cx+300,camY,cz+310);camera.lookAt(cx,gY,cz);renderer.render(scene,camera);
 const overview=renderer.domElement.toDataURL().split(',')[1];let street=null;
 if(closest){camera.position.set(closest.x,h(closest.x,closest.z)+3.8,closest.z);camera.lookAt(closest.x+closest.dx*40,h(closest.x,closest.z)+3,closest.z+closest.dz*40);renderer.render(scene,camera);street=renderer.domElement.toDataURL().split(',')[1];}
 let courtyardAfter=null,courtyardBefore=null;
 if(row.courtyard){
  camera.position.set(row.courtyard.x+70,h(row.courtyard.x,row.courtyard.z)+100,row.courtyard.z+80);
  camera.lookAt(row.courtyard.x,h(row.courtyard.x,row.courtyard.z),row.courtyard.z);
  renderer.render(scene,camera);courtyardAfter=renderer.domElement.toDataURL().split(',')[1];
  const saved=idx.courtyards;idx.courtyards=new Map();
  actual.visible=false;try{mesh(buildBuildings(idx,ids,{cx:0,cz:0,frame}),city.matB,true);renderer.render(scene,camera);courtyardBefore=renderer.domElement.toDataURL().split(',')[1];}
  finally{idx.courtyards=saved;actual.visible=true;}
 }
 let architectureAfter=null,architectureBefore=null;
 if(row.architecture){
  const target=row.architectureFocus??{x:cx,z:cz};const Y=h(target.x,target.z);
  camera.position.set(target.x+90,Y+115,target.z+105);camera.lookAt(target.x,Y+10,target.z);
  renderer.render(scene,camera);architectureAfter=renderer.domElement.toDataURL().split(',')[1];
  const sa=idx.architecture,sp=idx.roofPlans;idx.architecture=new Map();idx.roofPlans=new Map();
  actual.visible=false;try{mesh(buildBuildings(idx,ids,{cx:0,cz:0,frame}),city.matB,true);renderer.render(scene,camera);architectureBefore=renderer.domElement.toDataURL().split(',')[1];}
  finally{idx.architecture=sa;idx.roofPlans=sp;actual.visible=true;}
 }
 return {overview,street,courtyardAfter,courtyardBefore,architectureAfter,architectureBefore,roads:segs.length,named,buildings:ids.length,road:closest?.name??'',height:gY,draws:renderer.info.render.calls,lost:renderer.getContext().isContextLost(),tileStats:tile.stats};
 }finally{idx.removeBlock(block);}
};
