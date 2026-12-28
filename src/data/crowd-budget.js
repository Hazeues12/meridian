// Keep the old phone budget as the fallback. Increase only with sustained frame headroom.
// Light/recovery mode never takes the higher-density budget.
export class CrowdBudget {
  constructor({mobile=false,light=false,performance=false}={}){
    this.mobile=mobile;
    this.base=light?(mobile?90:180):mobile?120:360;
    this.limit=light?this.base:mobile?180:560;
    this.carBase=light?70:mobile?90:220;this.carLimit=light?this.carBase:mobile?120:280;this.carTarget=this.carBase;
    this.performance=performance;
    if(performance){this.base=light?80:100;this.limit=180;this.carBase=45;this.carLimit=110;this.carTarget=this.carBase;}
    this.target=this.base;this.avg=1/30;this.elapsed=0;
  }
  setStability(tier){
    this.normal??={base:this.base,limit:this.limit,carBase:this.carBase,carLimit:this.carLimit};
    this.stabilityTier=tier;
    const n=this.normal;
    if(this.mobile&&tier){const two=tier>=2;this.base=Math.min(n.base,two?48:84);this.limit=Math.min(n.limit,two?80:150);this.carBase=Math.min(n.carBase,two?24:44);this.carLimit=Math.min(n.carLimit,two?36:72);this.target=Math.min(this.target,this.base);this.carTarget=Math.min(this.carTarget,this.carBase);return;}
    this.base=Math.min(n.base,tier>=2?22:tier===1?48:Infinity);
    this.limit=Math.min(n.limit,tier>=2?36:tier===1?85:Infinity);
    this.carBase=Math.min(n.carBase,tier>=2?12:tier===1?28:Infinity);
    this.carLimit=Math.min(n.carLimit,tier>=2?18:tier===1?48:Infinity);
    this.target=Math.min(this.target,this.limit);this.carTarget=Math.min(this.carTarget,this.carLimit);
    this.target=Math.min(this.target,this.base);this.carTarget=Math.min(this.carTarget,this.carBase);
  }
  update(dt){
    if(!Number.isFinite(dt)||dt<=0||dt>1)return false;
    dt=Math.min(dt,.15);
    this.avg+=(dt-this.avg)*Math.min(1,dt/2);
    this.elapsed+=dt;if(this.elapsed<(this.performance||this.stabilityTier?2:8))return false;
    this.elapsed=0;
    const old=this.target,oldCars=this.carTarget;
    if(this.avg>.045){this.target=Math.max(this.mobile&&this.stabilityTier?40:this.stabilityTier>=2?14:this.stabilityTier===1?24:this.performance?28:this.base,Math.floor(this.target*(this.performance?.75:.8)));this.carTarget=Math.max(this.mobile&&this.stabilityTier?18:this.stabilityTier>=2?8:this.stabilityTier===1?14:this.performance?20:this.carBase,Math.floor(this.carTarget*(this.performance?.75:.8)));}
    else if(this.avg<.034){this.target=Math.min(this.limit,this.target+(this.performance?12:(this.limit-this.base)/2));this.carTarget=Math.min(this.carLimit,this.carTarget+(this.performance?8:(this.carLimit-this.carBase)/2));}
    return old!==this.target||oldCars!==this.carTarget;
  }
}
