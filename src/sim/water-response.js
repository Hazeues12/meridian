// Bounded, game-scale disturbances. Speeds and wave magnitudes are tuned for play, not hazard forecasting.
export const MAX_WATER_PULSES = 5;
export const WATER_PULSE_SECONDS = 17;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function responsePulse(event,time) {
 const s=Math.max(0,event.speed??0), vy=Math.max(0,event.down??0);
 if(event.kind!=='water-enter'||s<12||vy<4)return null;
 // Ease from ordinary splash to super-powered impact; no limitless energy or coastal flood simulation.
 const amp=clamp(Math.sqrt(s*vy)/100,.08,7);
 return {x:event.point[0],z:event.point[2],t:time,amp,big:amp>=2.5};
}
export function pulseHeight(p,x,z,time) {
 const age=time-p.t;
 if(age<0||age>WATER_PULSE_SECONDS)return 0;
 const d=Math.hypot(x-p.x,z-p.z), crest=d-(7+age*(24+5*p.amp)), width=4+p.amp*3;
 const q=crest/width;
 return p.amp*Math.exp(-age*.16-q*q)*Math.cos(q*2.7);
}
export class WaterResponse {
 constructor(){this.time=0;this.pulses=[];this.wakes=[];this.lastWake=-1;this.status=''}
 reset(){this.pulses.length=0;this.wakes.length=0;this.lastWake=-1;this.status=''}
 advance(dt){this.time+=dt;this.pulses=this.pulses.filter(p=>this.time-p.t<WATER_PULSE_SECONDS);this.wakes=this.wakes.filter(w=>this.time-w.t<2.25)}
 impact(e) {
  const p=responsePulse(e,this.time);
  if(!p)return;
  this.pulses.push(p);if(this.pulses.length>MAX_WATER_PULSES)this.pulses.shift();
  return p;
 }
 skim(from,to,speed,seaAt) {
  if(speed<42||Math.abs(to.y) > 3.4||this.time-this.lastWake<.07)return;
  const delta=Math.hypot(to.x-from.x,to.z-from.z);
  if(delta<.1||!seaAt(to.x,to.z)||!seaAt((from.x+to.x)*.5,(from.z+to.z)*.5))return;
  const length=clamp(delta*1.24,4,135);
  const dx=(to.x-from.x)/delta,dz=(to.z-from.z)/delta;
  this.wakes.push({x:to.x,z:to.z,dx,dz,length,t:this.time,width:clamp(speed*.036,2,14)});
  if(this.wakes.length>16)this.wakes.shift();
  this.lastWake=this.time;
 }
 height(x,z){let y=0;for(const p of this.pulses)y+=pulseHeight(p,x,z,this.time);return y;}
}
