// Runtime load governor. Keep physics, player input, real map data and saves;
// shed optional distant presentation first. Tier changes have hysteresis.
export const STABILITY_LEVELS=[
 {name:'Full',scale:1,pixels:2300000,near:2200,far:7000,stream:7600,margin:2500,inflight:4},
 {name:'Balanced',scale:.64,pixels:1000000,near:700,far:2500,stream:2600,margin:900,inflight:2},
 {name:'Recovery',scale:.45,pixels:520000,near:350,far:1850,stream:1950,margin:500,inflight:1}
];
export class StabilityBudget{
 constructor({enabled=true,low=false,recovery=false}={}){this.enabled=enabled;this.floor=low?1:0;this.tier=recovery?2:this.floor;this.bad=0;this.good=0;this.frames=0;}
 frame(ms,active=true,settled=false){
  if(!this.enabled||!active||!Number.isFinite(ms)||ms<=0){this.bad=this.good=this.frames=0;return false;}
  const sample=Math.min(ms,400);
  if(ms>70){this.bad+=sample;this.frames++;this.good=0;}
  else{this.bad=Math.max(0,this.bad-sample*2);if(!this.bad)this.frames=0;this.good=settled&&ms<29?this.good+sample:0;}
  if(this.tier<2&&this.bad>=1800&&this.frames>=5){this.tier++;this.bad=this.good=this.frames=0;return true;}
  if(this.tier>this.floor&&this.good>=12000){this.tier--;this.bad=this.good=this.frames=0;return true;}
  return false;
 }
}
export function stabilityPixelRatio(width,height,dpr,qualityRatio,governorScale,tier){
 const q=STABILITY_LEVELS[tier]??STABILITY_LEVELS[0],base=Math.min(dpr||1,qualityRatio||1);
 return Math.min(base*governorScale,base*q.scale,Math.sqrt(q.pixels/Math.max(1,width*height)));
}
