import { haversine, wrapLon, Frame } from '../core/geo.js';
import { SHIPPING_ROUTES } from '../data/shipping-routes.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ease=x=>x*x*(3-2*x);
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,wrapLon(a[1]+wrapLon(b[1]-a[1])*t)];
const dist=(a,b)=>haversine(...a,...b);
const HOLD=26;
function smooth(points){
 const out=[points[0]];
 for(let i=1;i<points.length-1;i++){
  const a=points[i-1],b=points[i],c=points[i+1];
  const d=Math.min(130,dist(a,b)*.24,dist(b,c)*.24);
  const before=mix(b,a,d/dist(a,b)),after=mix(b,c,d/dist(b,c));
  for(let j=0;j<=8;j++){const t=j/8;out.push(mix(mix(before,b,t),mix(b,after,t),t));}
 }
 return [...out,points.at(-1)];
}
export function makeLeg(route, direction){
 const points=smooth(direction?[...route.points].reverse():route.points);
 const steps=[{p:points[0],m:0,t:0}];
 const total=points.slice(1).reduce((n,p,i)=>n+dist(points[i],p),0);
 const harborZone=Math.min(6500,total*.33),blendZone=Math.min(5000,total*.13);
 const speed=m=>{
  const end=Math.min(m,total-m);
  // Low-speed port handling with gentle acceleration/deceleration. Actual speeds in metres/second.
  return Math.min(route.harbor+(route.cruise-route.harbor)*ease(clamp((end-harborZone)/blendZone,0,1)),
    Math.sqrt(0.24*Math.max(0,end)+.25));
 };
 for(let i=1;i<points.length;i++){
  const a=points[i-1], b=points[i], size=dist(a,b);
  const n=Math.max(1,Math.ceil(size/1800)), base=steps.at(-1).m;
  // Extra resolution near casts-off and berthing; ocean legs don't need small render steps.
  let f=0;
  for(let j=1;j<=n;j++){
   const next=j/n;
   while(f<next-1e-9){
    const last=steps.at(-1), edge=Math.min(last.m,total-last.m);
    const u=Math.min(next,f+(edge<6500||total-(base+next*size)<6500?25/size:Infinity));
    const m=base+u*size, ds=m-last.m;
    steps.push({p:mix(a,b,u),m,t:last.t+ds/Math.max(.5,(speed(last.m)+speed(m))/2)});
    f=u;
   }
  }
 }
 return {steps,total,time:steps.at(-1).t,speed};
}
function interp(steps,value,key){
 let lo=0, hi=steps.length-1;
 while(hi-lo>1){const k=(lo+hi)>>1;if(steps[k][key]>value)hi=k;else lo=k;}
 const a=steps[lo],b=steps[hi], f=clamp((value-a[key])/(b[key]-a[key]||1),0,1);
 return {p:mix(a.p,b.p,f),m:a.m+(b.m-a.m)*f,t:a.t+(b.t-a.t)*f};
}
export class Shipping {
 constructor(routes=SHIPPING_ROUTES){
  this.routes=routes.map(r=>({...r,legs:[makeLeg(r,0),makeLeg(r,1)]}));
  this.clock=this.routes.map((_,i)=>i===0?5:25);
 }
 tick(dt){
  if(!(dt>0&&Number.isFinite(dt)))return;
  for(let i=0;i<this.clock.length;i++){
   const r=this.routes[i], span=2*HOLD+r.legs[0].time+r.legs[1].time;
   this.clock[i]=(this.clock[i]+dt)%span;
  }
 }
 sample(){
  return this.routes.map((r,i)=>{
   const offset=HOLD+r.legs[0].time, rev=+(this.clock[i]>=offset);
   const leg=r.legs[rev], t=this.clock[i]-rev*offset-HOLD;
   const {p,m}=interp(leg.steps,clamp(t,0,leg.time),'t'), remain=leg.total-m;
   const f=new Frame(...p), ahead=interp(leg.steps,Math.min(leg.total,m+42),'m').p, astern=interp(leg.steps,Math.max(0,m-42),'m').p;
   const a=f.toLocal(...ahead),b=f.toLocal(...astern);
   const heading=Math.atan2(a.x-b.x,b.z-a.z);
   // The opposite leg starts while docked. Ease the heading, rather than snapping during the turnaround.
   const rot=t<0?Math.PI*(1-ease(clamp((t+HOLD-4)/(HOLD-6),0,1))):0;
   return {id:r.id,name:r.name,kind:r.kind,lat:p[0],lon:p[1],length:r.length,beam:r.beam,heading:heading+rot,
    speed:t<0?0:leg.speed(m),phase:t<0?'Berthed':m<Math.min(1400,leg.total*.21)?'Departing':remain<Math.min(1700,leg.total*.23)?'Approaching berth':Math.min(m,remain)<Math.min(10000,leg.total*.45)?'Harbor transit':'At sea',
    from:r.ports[rev],to:r.ports[1-rev]};
  });
 }
 preview(id,port,phase='berth',waterAt=null){
  const i=this.routes.findIndex(r=>r.id===id);
  if(i<0)return null;
  const r=this.routes[i],from=r.ports.indexOf(port);
  if(from<0)return null;
  const reverse=phase==='arrival'?1-from:from, leg=r.legs[reverse], offset=reverse*(HOLD+r.legs[0].time);
  const target=phase==='arrival'?leg.total-Math.min(260,leg.total*.12):0;
  this.clock[i]=offset+(phase==='arrival'?HOLD+interp(leg.steps,target,'m').t:phase==='departure'?HOLD+.5:4);
  const ship=this.sample()[i], f=new Frame(ship.lat,ship.lon);
  const d=ship.length*1.06+37;
  const camera=(angle,m=d)=>f.toLL(-Math.sin(angle)*m,Math.cos(angle)*m);
  let yaw=ship.heading+.88,best=-1;
  if(waterAt)for(const k of [.88,-.88,1.32,-1.32,1.90,-1.90,2.38,-2.38,.06,3.14]){
    const a=ship.heading+k;
    let score=0;
    for(const [m,w] of [[d,4],[d+19,2],[d*.60,2],[d*.30,2],[d*.11,2]]){
     const p=camera(a,m);if(waterAt(p.lat,p.lon))score+=w;
    }
    if(score>best){yaw=a;best=score;}
  }
  return {...camera(yaw),yaw,pitch:ship.kind==='ferry'?-.27:-.18,alt:ship.kind==='container'?45:ship.kind==='ferry'?23:34,overWater:best>=10};
 }
}
