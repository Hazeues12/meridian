// Shared metre/second forces for game objects; coefficients are bounded game presets.
export const GRAVITY=9.81;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

/** Stable integrated quadratic drag toward the moving fluid; never overshoots it, even at warp speed. */
export function relativeDrag(vx,vy,vz,fx,fy,fz,k,dt){
 const x=vx-fx,y=vy-fy,z=vz-fz;
 const a=1/(1+Math.max(0,k)*Math.max(0,dt)*Math.hypot(x,y,z));
 return [fx+x*a,fy+y*a,fz+z*a];
}

export function environmentalVelocity(v,{x,y,z,r,m,kind},env,dt){
 const wind=env.windAt?.(x,y,z), f=env.coastalAt?.(x,z);
 let next=[v[0],v[1]-GRAVITY*dt,v[2]];
 const mass=Math.max(kind==='car'?1150:3,m);
 if(wind){
  const area=Math.PI*r*r, k=Math.min(.095,.5*1.2*.78*area/mass);
  next=relativeDrag(...next,wind.x??0,0,wind.z??0,k,dt);
 }
 if(f&&f.level>y-r){
  const immersion=clamp((f.level-y+r)/Math.max(.12,2*r),0,1);
  const lift=kind==='car'?1.16:kind==='plank'?2.05:.43;
  next[1]+=GRAVITY*lift*immersion*dt;
  next=relativeDrag(...next,f.vx,0,f.vz,(kind==='car'?.65:.33)*immersion,dt);
 }
 return next;
}
