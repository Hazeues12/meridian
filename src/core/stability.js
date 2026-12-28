// Runtime load governor. Keep physics, player input, real map data and saves;
// shed optional distant presentation first. Tier changes have hysteresis.
export const STABILITY_LEVELS=[
 {name:'Full',scale:1,pixels:2300000,near:2200,far:7000,stream:7600,margin:2500,inflight:4},
 {name:'Balanced',scale:.64,pixels:1000000,near:700,far:2500,stream:2600,margin:900,inflight:2},
 {name:'Recovery',scale:.45,pixels:520000,near:350,far:1850,stream:1950,margin:500,inflight:1}
];
/** Phones: the picture is never cut to blocks. A phone's graphics chip is quick and its screen small; what runs out is the processor, so distance goes first. */
export const PHONE_LEVELS=[
 {...STABILITY_LEVELS[0],scale:1,pixels:1500000},
 {...STABILITY_LEVELS[1],scale:.86,pixels:1100000,near:800,far:3000,stream:3100},
 {...STABILITY_LEVELS[2],scale:.7,pixels:800000,near:480,far:2100,stream:2250}
];
export const PHONE_RATIO=1.75,PHONE_LEAST=1.1; // pixels drawn for each css pixel: wanted, and the least ever
export class StabilityBudget{
 constructor({enabled=true,low=false,recovery=false,phone=false}={}){this.phone=phone;this.age=0;this.enabled=enabled;this.floor=low?1:0;this.tier=recovery?2:this.floor;this.bad=0;this.good=0;this.frames=0;this.severe=0;}
 frame(ms,active=true,settled=false){
  if(this.phone)return this._phone(ms,active);
  if(!this.enabled||!active||!Number.isFinite(ms)||ms<=0){this.bad=this.good=this.frames=0;return false;}
  const sample=Math.min(ms,400);
  if(ms>70){this.bad+=sample;this.frames++;this.good=0;}
  else{this.bad=Math.max(0,this.bad-sample*2);if(!this.bad)this.frames=0;this.good=settled&&ms<29?this.good+sample:0;}
  if(this.tier<2&&this.bad>=1800&&this.frames>=5){this.tier++;this.bad=this.good=this.frames=0;return true;}
  if(this.tier>this.floor&&this.good>=12000){this.tier--;this.bad=this.good=this.frames=0;return true;}
  return false;
 }
}
StabilityBudget.prototype._phone=function(ms,active){
 // A phone judges itself on recent play: the first half minute is all loading, and one busy moment must not cost the rest of the evening.
 if(!this.enabled||!active||!Number.isFinite(ms)||ms<=0){this.severe=0;return false;}
 const sample=Math.min(ms,400);this.age+=sample;
 // A repeated multi-second freeze isn't ordinary loading stutter. Bypass
 // the initial grace period only after three severe stalls, then recover normally.
 if(ms>=750)this.severe++;else if(ms<70)this.severe=Math.max(0,this.severe-1);
 if(this.tier<2&&this.severe>=3){this.tier++;this.bad=this.good=this.frames=this.severe=0;return true;}
 if(ms>70){this.bad+=sample;this.frames++;this.good=Math.max(0,this.good-sample*3);}
 else{this.bad=Math.max(0,this.bad-sample*2);if(!this.bad)this.frames=0;if(ms<38)this.good+=sample;}
 if(this.tier<2&&this.age>30000&&this.bad>=3000&&this.frames>=8){this.tier++;this.bad=this.good=this.frames=0;return true;}
 if(this.tier>this.floor&&this.good>=9000){this.tier--;this.bad=this.good=this.frames=0;return true;}
 return false;
};
export function phonePixelRatio(width,height,dpr,governorScale,tier){
 const q=PHONE_LEVELS[tier]??PHONE_LEVELS[0],base=Math.min(dpr||1,PHONE_RATIO),least=Math.min(dpr||1,PHONE_LEAST);
 return Math.max(least,Math.min(base*Math.min(governorScale,q.scale),Math.sqrt(q.pixels/Math.max(1,width*height))));
}
export function stabilityPixelRatio(width,height,dpr,qualityRatio,governorScale,tier){
 const q=STABILITY_LEVELS[tier]??STABILITY_LEVELS[0],base=Math.min(dpr||1,qualityRatio||1);
 return Math.min(base*governorScale,base*q.scale,Math.sqrt(q.pixels/Math.max(1,width*height)));
}
