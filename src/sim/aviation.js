import {Frame} from '../core/geo.js';
import airportData from '../data/airports.json' with {type:'json'};
import international from '../data/intl-airports.json' with {type:'json'};
import {AIR_CIRCUITS} from '../data/air-circuits.js';
import opsData from '../data/airport-ops.json' with {type:'json'};
import {atDist,clamp,distance,lerp,polyline,rounded} from './aviation-path.js';

export const JET={length:37.6,wingspan:35.8,mass:64000,gravity:9.81,thrust:180000,rollLoss:31500,rotate:74,landing:70,cruise:218,taxi:9,passengers:18};
export const AIRPORTS=[...airportData,...international].map(a=>({...a,ops:a.ops??opsData[a.id],frame:new Frame(a.lat,a.lon),runway:a.runways[a.active],fieldHeight:a.fieldHeight??(a.id==='JFK'?3.9624:6.096)}));
const smooth=u=>{u=clamp(u);return u*u*(3-2*u);};
const norm=(p,q)=>{const d=distance(p,q)||1;return [(q[0]-p[0])/d,(q[1]-p[1])/d];};
const extend=(p,u,d)=>[p[0]+u[0]*d,p[1]+u[1]*d];
const yawOf=([x,z])=>Math.atan2(x,z);
const angle=(a)=>Math.atan2(Math.sin(a),Math.cos(a));
const taxiPlan=(path,speed)=>{
 const dt=Math.min(3.5,path.length/speed/3), end=path.length/speed+dt;
 return {path,dt,end,speed};
};
function taxiAt(plan,t){
 const {dt,end,speed,path}=plan;t=clamp(t,0,end);
 return t<dt?[speed*t*t/(2*dt),speed*t/dt]:t>end-dt?[path.length-speed*(end-t)**2/(2*dt),speed*(end-t)/dt]:[speed*(t-dt/2),speed];
}
function project(airport,frame,p){const g=airport.frame.toLL(...p),q=frame.toLocal(g.lat,g.lon);return [q.x,q.z];}
function linePose(path,s){
 const p=atDist(path,s),a=atDist(path,s-4),b=atDist(path,s+4);
 return {p,yaw:yawOf(norm(a,b))};
}
function leg(from,to,index){
 const f=new Frame((from.lat+to.lat)/2,(from.lon+to.lon)/2), A=from.runway.a, B=to.runway.a;
 const fwd=norm(A,from.runway.b),tfwd=norm(B,to.runway.b);
 const acceleration=(JET.thrust-JET.rollLoss)/JET.mass,rotateDist=JET.rotate**2/(2*acceleration),touchDist=285, exit=to.ops.exit;
 const lift=project(from,f,extend(A,fwd,rotateDist)),startGuide=project(from,f,extend(A,fwd,9800));
 const aim=project(to,f,extend(B,tfwd,-11500)),touch=project(to,f,extend(B,tfwd,touchDist));
 const direct=norm(startGuide,aim), mid=extend(lerp(startGuide,aim,.5),[-direct[1],direct[0]],2400);
 const air=rounded([lift,startGuide,lerp(startGuide,mid,.40),mid,lerp(mid,aim,.60),aim,touch],11500);
 const runA=project(from,f,A),runB=project(to,f,B);
 const localFwd=norm(runA,lift),localArr=norm(runB,touch);
 const push=taxiPlan(polyline([from.ops.stand,from.ops.push]),3.2);
 const taxi=taxiPlan(rounded(from.ops.out,20),JET.taxi);
 const taxiIn=taxiPlan(rounded(to.ops.in,20),JET.taxi);
 const board=28, roll=2*rotateDist/JET.rotate;
 const accelT=104,decelT=110;
 const accelD=(JET.rotate+JET.cruise)*accelT/2,decelD=(JET.landing+JET.cruise)*decelT/2;
 const cruiseT=(air.length-accelD-decelD)/JET.cruise;
 const enroute=accelT+cruiseT+decelT, brake=2*(exit-touchDist)/(JET.landing+0);
 const t={push:board,taxi:board+push.end,takeoff:board+push.end+taxi.end};
 t.air=t.takeoff+roll;t.approach=t.air+enroute-65;t.land=t.air+enroute;t.arriveTaxi=t.land+brake;t.park=t.arriveTaxi+taxiIn.end;
 function airSpeed(time){
   if(time<accelT){const a=(JET.cruise-JET.rotate)/accelT;return [JET.rotate*time+a*time*time/2,JET.rotate+a*time];}
   if(time<accelT+cruiseT)return [accelD+JET.cruise*(time-accelT),JET.cruise];
   const q=clamp(time-accelT-cruiseT,0,decelT),a=(JET.landing-JET.cruise)/decelT;
   return [accelD+cruiseT*JET.cruise+JET.cruise*q+a*q*q/2,JET.cruise+a*q];
 }
 const ceiling=index===0?7900:8500;
 const altitude=(s)=>{
   const remain=air.length-s;
   // Nominal 3-degree glide in the close-in approach, easing into flare.
   const glide=remain<530? .052*remain*smooth(remain/530): .052*remain;
   const descent=remain<11500? glide : 598+(ceiling-598)*smooth((remain-11500)/52000);
   return Math.min(from.fieldHeight+(ceiling-from.fieldHeight)*smooth(s/63000),to.fieldHeight+descent);
 };
 function pose(time){
   let phase, geo, pitch=0, bank=0, speed=0, altitudeMSL, airport=null, gateProgress=0;
   const local=(a,p,yaw)=>{airport=a.id;altitudeMSL=a.fieldHeight;const q=a.frame.toLL(...p);geo={...q,yaw};};
   const airborne=(p,yaw,y)=>{const q=f.toLL(...p);geo={...q,yaw};altitudeMSL=y;};
   if(time<t.push){
     phase='Boarding';local(from,from.ops.stand,yawOf(norm(from.ops.push,from.ops.stand)));gateProgress=clamp(time/board);
   }else if(time<t.taxi){
     phase='Pushback';const [s,v]=taxiAt(push,time-t.push),q=linePose(push.path,s);
     local(from,q.p,angle(q.yaw+Math.PI));speed=v;gateProgress=1;
   }else if(time<t.takeoff){
     phase='Taxi out';const [s,v]=taxiAt(taxi,time-t.taxi),q=linePose(taxi.path,s);
     // Pushback leaves the aircraft nose-in; rotate into the mapped taxi path during the slow start.
     const nose=yawOf(norm(from.ops.push,from.ops.stand));
     let dir=nose+angle(q.yaw-nose)*smooth((time-t.taxi)/6);
     dir+=angle(yawOf(fwd)-dir)*smooth((time-t.takeoff+5)/5);
     local(from,q.p,dir);speed=v;gateProgress=1;
   }else if(time<t.air){
     phase='Takeoff roll';const q=time-t.takeoff,a=JET.rotate/roll;speed=a*q;
     local(from,extend(A,fwd,a*q*q/2),yawOf(fwd));pitch=.085*smooth((speed-61)/13);gateProgress=1;
   }else if(time<t.land){
     const [s,v]=airSpeed(time-t.air), q=linePose(air,s), y=altitude(s);
     const look=atDist(air,s+90),a=atDist(air,s-90),incoming=yawOf(norm(a,q.p)),outgoing=yawOf(norm(q.p,look));
     pitch=clamp(Math.atan2(altitude(Math.min(s+45,air.length))-altitude(Math.max(0,s-45)),90),-.16,.19);
     speed=v;bank=clamp(Math.atan(v*v*angle(outgoing-incoming)/(90*JET.gravity)),-.44,.44);
     phase=time>=t.approach?'On approach':s<63000?'Climbing':y>ceiling-380?'Cruising':'Descending';
     if(phase==='Climbing')pitch=Math.max(pitch,.085*(1-smooth(s/850)));
     airborne(q.p,q.yaw,y);gateProgress=1;
   }else if(time<t.arriveTaxi){
     phase='Landing roll';const q=time-t.land,a=JET.landing/brake;speed=JET.landing-a*q;
     local(to,extend(B,tfwd,touchDist+JET.landing*q-a*q*q/2),yawOf(tfwd));gateProgress=1;
   }else if(time<t.park){
     phase='Taxi in';const [s,v]=taxiAt(taxiIn,time-t.arriveTaxi),q=linePose(taxiIn.path,s);
     const start=yawOf(tfwd);local(to,q.p,start+angle(q.yaw-start)*smooth((time-t.arriveTaxi)/5));speed=v;gateProgress=1;
   }else{
     phase='Parked';local(to,to.ops.stand,yawOf(norm(to.ops.push,to.ops.stand)));gateProgress=1-clamp((time-t.park)/25);
   }
   return {...geo,altitudeMSL,airport,speed,pitch,bank,phase,gateProgress,passengers:Math.floor(JET.passengers*gateProgress+1e-6),from:from.id,to:to.id};
 }
 return {from,to,t,pose,airKm:air.length/1000};
}
export const CIRCUITS=AIR_CIRCUITS.map(c=>{
 const [a,b]=c.ports.map(id=>AIRPORTS.find(p=>p.id===id));
 if(!a?.ops||!b?.ops)throw Error('Missing baked operations for '+c.ports.join('–'));
 const legs=[leg(a,b,0),leg(b,a,1)];
 return {...c,airports:[a,b],legs,slot:Math.max(...legs.map(l=>l.t.park))+44};
});
export const LEGS=CIRCUITS[0].legs;
export const LEG_SLOT=CIRCUITS[0].slot;
export class AirTraffic{
 constructor(){this.time=0;this.offsets=CIRCUITS.map((_,i)=>i*510);}
 update(dt){this.time+=Math.max(0,Math.min(.1,dt));}
 sample(){
   return CIRCUITS.flatMap((c,k)=>{
    const now=this.time+this.offsets[k],slot=Math.floor(now/c.slot),t=now-slot*c.slot;
    return [0,1].map(i=>({id:c.code+(101+i),colors:c.colors,...c.legs[(slot+i+2)%2].pose(t)}));
   });
 }
 preview(id,mode){
   const idx=CIRCUITS.findIndex(c=>c.ports.includes(id));
   if(idx<0)return null;
   const c=CIRCUITS[idx],from=c.legs.find(l=>l.from.id===id),to=c.legs.find(l=>l.to.id===id);
   let t=1;
   if(mode==='arrival')t=to.t.land-17;
   else if(mode==='takeoff')t=from.t.takeoff+17;
   else if(mode==='cabin')t=from.t.push+1;
   this.offsets[idx]=t-this.time;
   const a=from.from,atGate=mode==='boarding'||mode==='cabin';
   // Place the spectator beside the actual aircraft, not an arbitrary runway
   // fraction. The previous camera could face away from an approaching jet.
   const flight=(mode==='arrival'?to:from).pose(t);
   const q=a.frame.toLocal(flight.lat,flight.lon);
   const f=[Math.sin(flight.yaw),Math.cos(flight.yaw)],left=[-f[1],f[0]];
   const side=atGate?30:112,back=atGate?8:24,lead=atGate?5:Math.min(45,flight.speed*.55);
   const x=q.x+left[0]*side-f[0]*back,z=q.z+left[1]*side-f[1]*back;
   const tx=q.x+f[0]*lead,tz=q.z+f[1]*lead;
   const alt=atGate?11:mode==='arrival'?Math.max(22,flight.altitudeMSL-a.fieldHeight+7):22;
   const viewPitch=Math.atan2(flight.altitudeMSL-a.fieldHeight+4-alt,Math.hypot(tx-x,tz-z));
   return {...a.frame.toLL(x,z),yaw:Math.atan2(tx-x,-(tz-z)),alt,viewPitch,heading:mode,label:a.id+' · '+mode};
 }
}
