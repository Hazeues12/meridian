export const saturate=x=>Math.max(0,Math.min(1,x));
export const ease01=x=>{const t=saturate(x);return t*t*(3-2*t);};
const approach=(from,to,rate,dt)=>from+(to-from)*(1-Math.exp(-rate*dt));

// Maintain optical memory on the view, not on physics or the player's HUD.
// Enter after the wave has crossed the camera; drain briefly on resurfacing.
export class DiveTransition {
 constructor(){this.reset();}
 reset(){this.blend=0;this.film=0;this.splash=0;this.wet=false;this.seeded=false;this.age=0;this.line=0;}
 step(dt,{signedDepth=null,force=0}={}){
  dt=Math.max(0,Math.min(.1,dt));
  this.age+=dt;
  const d=Number.isFinite(signedDepth)?signedDepth:-1000;
  const target=ease01((d+.19)/.56);
  const wet=d>(this.wet?-.045:.065);
  if(!this.seeded){
   this.seeded=true;this.blend=target;this.wet=wet;
  }else if(wet!==this.wet){
   this.splash=Math.max(this.splash,.42+Math.min(.58,Math.abs(force)/19));
   if(!wet)this.film=Math.max(this.film,.80);
   this.wet=wet;
  }
  this.line=ease01(1-Math.abs(d)/.73);
  this.blend=approach(this.blend,target,wet?14:9,dt);
  this.splash*=Math.exp(-dt*3.8);
  this.film*=Math.exp(-dt*1.65);
  if(this.blend<.002)this.blend=0;
  if(this.splash<.003)this.splash=0;
  if(this.film<.004)this.film=0;
  return this;
 }
}
