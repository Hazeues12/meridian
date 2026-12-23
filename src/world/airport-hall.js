// Original public-concourse layout, bounded to the entered part of the actual
// mapped footprint. No real floor plan or restricted-area layout is modeled.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function airportEntryPoint(I,i,near){
 const b=I.bb.subarray(i*4,i*4+4),center=near??[(b[0]+b[2])/2,(b[1]+b[3])/2];
 const clear=(x,z,r)=>[[0,0],[r,0],[-r,0],[0,r],[0,-r]].every(([dx,dz])=>I._pip(i,x+dx,z+dz));
 let best=null;
 for(const margin of [2,1,.5]){
  const tryPoint=(x,z)=>{if(!clear(x,z,margin))return;const d=Math.hypot(x-center[0],z-center[1]);if(!best||d<best.d)best={x,z,d};};
  tryPoint(center[0],center[1]);
  for(let dx=-30;dx<=30;dx+=2)for(let dz=-30;dz<=30;dz+=2)tryPoint(center[0]+dx,center[1]+dz);
  if(best)return [best.x,best.z];
  const step=Math.max(2,Math.hypot(b[2]-b[0],b[3]-b[1])/75);
  for(let x=b[0]+step*.5;x<b[2];x+=step)for(let z=b[1]+step*.5;z<b[3];z+=step)tryPoint(x,z);
  if(best)return [best.x,best.z];
 }return null;
}
const FURNITURE={
 airport_checkin:[2.4,1.2],airport_seating:[2.3,.8],airport_info:[1.5,1.2],airport_baggage:[3.6,1.8],
 airport_kiosk:[1.25,1.1],airport_board:[1.8,.55],airport_planter:[.7,.7],
};
export function airportHallLayout({I,i,pts,toW,toL,inside,ang,a0,a1,b0,b1,near}){
 const point=airportEntryPoint(I,i,near);if(!point)return null;
 const [eu,ev]=toL(...point),furn=[],people=[],rooms=[],paths=[],obstacles=[];
 const clear=(u,v,ru,rv)=>[[0,0],[ru,0],[-ru,0],[0,rv],[0,-rv],[ru,rv],[-ru,rv],[ru,-rv],[-ru,-rv]].every(([du,dv])=>inside(u+du,v+dv));
 const occupied=(u,v,ru,rv)=>obstacles.some(o=>Math.abs(o.u-u)<o.ru+ru+.8&&Math.abs(o.v-v)<o.rv+rv+.8);
 const add=(kind,u,v)=>{
  const [ru,rv]=FURNITURE[kind];
  // A public circulation aisle stays clear around the entrance; avoid placing
  // furniture in holes, across exterior walls, or on top of other fixtures.
  if(Math.abs(v-ev)<3.4||Math.hypot(u-eu,v-ev)<5||!clear(u,v,ru+.4,rv+.4)||occupied(u,v,ru,rv))return false;
  furn.push({kind,at:toW(u,v),rot:ang,tone:((furn.length*13)%29)/29});obstacles.push({u,v,ru,rv});return true;
 };
 const loU=Math.max(a0,eu-40),hiU=Math.min(a1,eu+65),loV=Math.max(b0,ev-36),hiV=Math.min(b1,ev+36);
 // Find the best available position for each landmark type first, within
 // the entered area, rather than filling a huge terminal with thousands of props.
 const desired=[['airport_checkin',eu+8,ev+9],['airport_checkin',eu+16,ev+9],['airport_board',eu+15,ev-7],['airport_seating',eu+24,ev-9],['airport_baggage',eu-13,ev-10],['airport_info',eu-6,ev+6],['airport_kiosk',eu+1,ev-7]];
 const slots=[];for(let u=loU+1;u<=hiU-1;u+=3)for(let v=loV+1;v<=hiV-1;v+=3)slots.push([u,v]);
 for(const [kind,x,z] of desired){
  const ranked=slots.slice().sort((a,b)=>Math.hypot(a[0]-x,a[1]-z)-Math.hypot(b[0]-x,b[1]-z));
  for(const [u,v] of ranked){if(add(kind,u,v))break;}
 }
 for(let u=loU+4;u<hiU-3&&furn.length<60;u+=8){
  for(let v=loV+3;v<hiV-3&&furn.length<60;v+=5){
   add(u>eu+12?'airport_seating':u<eu-12?'airport_planter':'airport_kiosk',u,v);
  }
 }
 // Walkers use short checked paths inside the public concourse and avoid
 // fixtures; the animated route is a local ambient simulation.
 const walkable=(u,v)=>clear(u,v,.45,.45)&&obstacles.every(o=>Math.abs(u-o.u)>=o.ru+.48||Math.abs(v-o.v)>=o.rv+.48);
 for(let u=loU+1;u<hiU-1&&paths.length<30;u+=5){
  for(const dv of [-1.5,1.5,-5,5]){if(paths.length>=30)break;
   const v=ev+dv;if(!walkable(u,v))continue;
   const end=Math.min(hiU-1,u+9+((paths.length*5)%7));
   if(end-u<2||!Array.from({length:12},(_,k)=>walkable(u+(end-u)*k/11,v)).every(Boolean))continue;
   paths.push({a:toW(u,v),b:toW(end,v),speed:.95+(paths.length%5)*.14,offset:(paths.length*.61)%1,shirt:(paths.length*.173)%1,bag:paths.length%3!==0});
  }
 }
 // Irregular terminal wings need shorter diagonal routes, too. Sample near
 // the entrance first and validate the whole segment at sub-meter intervals.
 const starts=[[eu,ev],...slots].sort((a,b)=>Math.hypot(a[0]-eu,a[1]-ev)-Math.hypot(b[0]-eu,b[1]-ev));
 for(const [u,v] of starts){
  if(paths.length>=12)break;
  if(!walkable(u,v)||paths.some(p=>Math.hypot(p.a[0]-toW(u,v)[0],p.a[1]-toW(u,v)[1])<1.8))continue;
  let found=false;
  for(const len of [7,4,2]){if(found)break;
   for(let k=0;k<8;k++){
    const du=Math.cos(k*Math.PI/4)*len,dv=Math.sin(k*Math.PI/4)*len;
    if(!Array.from({length:Math.ceil(len/.4)+1},(_,j)=>walkable(u+du*j/Math.ceil(len/.4),v+dv*j/Math.ceil(len/.4))).every(Boolean))continue;
    paths.push({a:toW(u,v),b:toW(u+du,v+dv),speed:.95+(paths.length%5)*.14,offset:(paths.length*.61)%1,shirt:(paths.length*.173)%1,bag:paths.length%3!==0});found=true;break;
   }
  }
 }
 for(let u=loU+2;u<hiU-1;u+=11)for(let v=loV+2;v<hiV-1;v+=11)if(inside(u,v))rooms.push({u0:u-2,u1:u+2,v0:v-2,v1:v+2});
 if(!rooms.length)rooms.push({u0:eu-1,u1:eu+1,v0:ev-1,v1:ev+1});
 const walls=[];
 for(const o of obstacles){
  const p=[toW(o.u-o.ru,o.v-o.rv),toW(o.u+o.ru,o.v-o.rv),toW(o.u+o.ru,o.v+o.rv),toW(o.u-o.ru,o.v+o.rv)];
  for(let k=0;k<4;k++)walls.push([...p[k],...p[(k+1)%4]]);
 }
 const h=I.top[i]-I.base[i];
 // One walkable, high-ceiling public hall; room allocation is inferred.
 return {i,storey:0,floorY:I.base[i],top:I.top[i],storeys:1,ceiling:clamp(h-.18,2.8,6.4),ring:pts,walls:[],obstacleWalls:walls,rooms:rooms.slice(0,90),stair:{u0:Infinity,u1:-Infinity,v0:Infinity,v1:-Infinity},toW,toL,inside,office:true,room:'airport',counter:null,people,furn,paths,ang,entry:point,holes:(I.courtyards?.get(i)??[]).map(r=>Array.from({length:r.length/2},(_,j)=>[r[j*2],r[j*2+1]]))};
}
