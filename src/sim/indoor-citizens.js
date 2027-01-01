// Fictional resident representation only; no surveyed interior or real occupant records.
import {seedOf} from '../data/businesses.js';
const H=n=>{n=Math.imul(n^(n>>>16),0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);return ((n^(n>>>16))>>>0)/4294967296;};
const mod=(n,m)=>((n%m)+m)%m;
const distance=(x,z,[ax,az,bx,bz])=>{const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-ax-dx*t,z-az-dz*t);};
const margin=0.43;
export function indoorCandidates(C, key, storeys, hour, excluded=new Set(), matches=()=>false, shop=false){
 if(key==null||!Number.isFinite(hour)||!Number.isInteger(storeys)||storeys<1)return [];
 const rows=[];
 for(const p of C.people){
  if(p.ped||excluded.has(p.s))continue;
  const st=C.plan(p,hour).st, home=st==='home'&&p.home.key===key, job=(st==='work'||st==='school')&&p.job&&matches(p.job);
  if(!home&&!job)continue;
  const flat=home?(p.fl??C._flat(p)):null;
  const group=home?seedOf(String(key)+':flat:'+flat):p.s;
  const floor=job&&shop?0:mod(group,storeys);
  const activity=st==='school'?'studying':job?(H(p.s+Math.floor(hour))<.35?'walking at work':'working'):hour<6||hour>=22?'resting':hour<9||hour>=18&&hour<20?'at home / meal time':H(p.s+Math.floor(hour))<.45?'walking at home':'at home';
  rows.push({p,seed:p.s,floor,group,activity});
 }
 return rows.sort((a,b)=>a.seed-b.seed);
}
export function placeIndoor(L,rows,cap=24,remember=null){
 const placed=[], rooms=L.rooms;
 const valid=(u,v)=>{
  if(!L.inside(u,v)||!L.inside(u+margin,v)||!L.inside(u-margin,v)||!L.inside(u,v+margin)||!L.inside(u,v-margin))return false;
  const S=L.stair;if(u>S.u0-margin&&u<S.u1+margin&&v>S.v0-margin&&v<S.v1+margin)return false;
  const [x,z]=L.toW(u,v);
  if(L.walls.some(w=>distance(x,z,w)<margin))return false;
  // Conservative furniture radius for ordinary inferred rooms; narrow rooms may have no admissible seat.
  if(L.furn.some(f=>Math.hypot(x-f.at[0],z-f.at[1])<(f.kind==='sofa'?2.1:f.kind==='counter'?2.0:1.65)))return false;
  return !placed.some(a=>Math.hypot(x-a.x,z-a.z)<1.45);
 };
 for(const row of rows){
  if(placed.length>=cap)break;
  if(row.floor!==L.storey||!rooms.length)continue;
  const room=mod(row.group,rooms.length),r=rooms[room], spanU=r.u1-r.u0-2*margin,spanV=r.v1-r.v0-2*margin;
  if(spanU<=0||spanV<=0)continue;
  const old=remember?.[row.seed];
  for(let n=-1;n<48;n++){
   const useOld=n===-1&&Array.isArray(old)&&old.length===4&&old[0]===L.storey&&old[1]===room&&Number.isFinite(old[2])&&Number.isFinite(old[3]);
   if(n===-1&&!useOld)continue;
   const u=useOld?old[2]:r.u0+margin+H(row.seed+17*n+51)*spanU,v=useOld?old[3]:r.v0+margin+H(row.seed+17*n+19)*spanV;
   if(u<r.u0+margin||u>r.u1-margin||v<r.v0+margin||v>r.v1-margin||!valid(u,v))continue;
   // Repeatable short in-room walking route, both ends and intermediate points checked.
   let path=null;
   if(row.activity.startsWith('walking'))for(const axis of [[.28,0],[0,.28]]){
    if([-1,-.5,0,.5,1].every(t=>u+axis[0]*t>=r.u0+margin&&u+axis[0]*t<=r.u1-margin&&v+axis[1]*t>=r.v0+margin&&v+axis[1]*t<=r.v1-margin&&valid(u+axis[0]*t,v+axis[1]*t))){path=[L.toW(u-axis[0],v-axis[1]),L.toW(u+axis[0],v+axis[1])];break;}
   }
   const [x,z]=L.toW(u,v);placed.push({...row,room,x,z,y:L.floorY,yaw:H(row.seed+91)*Math.PI*2,path,activity:row.activity.startsWith('walking')&&!path?(row.activity.endsWith('work')?'working':'at home'):row.activity});
   if(remember){remember[row.seed]=[L.storey,room,u,v];const keys=Object.keys(remember);if(keys.length>128)delete remember[keys[0]];}
   break;
  }
 }
 return placed;
}
// A bounded visible aftermath flag for fictional buildings, stored in the existing save.
// No injury model or structural parameters; expire naturally with game time.
export function indoorRoomMemory(world,key){
 if(!world.fictionalInteriorRooms||typeof world.fictionalInteriorRooms!=='object'||Array.isArray(world.fictionalInteriorRooms))world.fictionalInteriorRooms={};
 const rooms=world.fictionalInteriorRooms,k='building:'+String(key);
 let row=Object.hasOwn(rooms,k)?rooms[k]:null;
 if(!row||typeof row!=='object'||Array.isArray(row))rooms[k]=row={};
 const keys=Object.keys(rooms);if(keys.length>128)for(const id of keys.filter(id=>id!==k).slice(0,keys.length-128))delete rooms[id];
 return row;
}
export function indoorPose(a,time,concern=false){
 if(!a.path||concern)return {x:a.x,z:a.z,yaw:a.yaw,phase:0,stride:0};
 const [p,q]=a.path, t=((time*.67+H(a.seed+99))%2+2)%2, f=t<1?t:2-t, dx=q[0]-p[0],dz=q[1]-p[1];
 return {x:p[0]+dx*f,z:p[1]+dz*f,yaw:Math.atan2(dx,dz)+(t<1?0:Math.PI),phase:time*5,stride:.55};
}
export function indoorContact(L,a,x,z){
 const ax=a.renderX??a.x,az=a.renderZ??a.z;
 if(Math.hypot(ax-x,az-z)>=1.65)return false;
 for(let t=.1;t<1;t+=.1){const px=x+(ax-x)*t,pz=z+(az-z)*t;if(!L.inside(...L.toL(px,pz))||L.walls.some(w=>distance(px,pz,w)<.15))return false;}
 return true;
}
export function noteIndoorIncident(world,key,day){
 if(key==null||!Number.isFinite(day))return;
 if(!world.fictionalIndoorIncidents||typeof world.fictionalIndoorIncidents!=='object'||Array.isArray(world.fictionalIndoorIncidents))world.fictionalIndoorIncidents={};
 const ledger=world.fictionalIndoorIncidents;
 ledger['building:'+String(key)] = day;
 for(const k of Object.keys(ledger))if(!Number.isFinite(ledger[k])||ledger[k]<day-2)delete ledger[k];
 const keys=Object.keys(ledger); if(keys.length>128)for(const k of keys.sort((a,b)=>ledger[a]-ledger[b]).slice(0,keys.length-128))delete ledger[k];
}
export function indoorConcern(world,key,day){
 const t=world?.fictionalIndoorIncidents?.['building:'+String(key)];return Number.isFinite(t)&&day>=t&&day-t<1/24;
}
// Same narrow body envelope for player movement and visible fictional actors.
export function indoorMoveClear(from,to,actors,radius=.55){
 return actors.every(a=>{const x=a.renderX??a.x,z=a.renderZ??a.z,d0=Math.hypot(from[0]-x,from[1]-z),d1=Math.hypot(to[0]-x,to[1]-z);return d1>=radius||d1>=d0-1e-8;});
}
