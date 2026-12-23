// Local-only gameplay diagnostics. Nothing is sent to a server.
export class PerfReport{
 constructor(clock=()=>performance.now()){this.clock=clock;this.frames=[];this.first=null;this.city=null;this.started=clock();}
 frame(ms,city,active=true){
  if(!Number.isFinite(ms)||ms<=0)return;
  if(this.first==null)this.first=this.clock();
  if(city&&this.city==null)this.city=this.clock();
  if(!active||ms>2000)return; // suspended tabs are not measured as gameplay
  this.frames.push(ms);if(this.frames.length>120)this.frames.shift();
 }
 snapshot(){
  const a=[...this.frames].sort((a,b)=>a-b),q=p=>a[Math.min(a.length-1,Math.floor(a.length*p))]??0;
  const avg=a.length?a.reduce((s,v)=>s+v,0)/a.length:0;
  return {firstFrameMs:this.first,cityMs:this.city,fps:avg?1000/avg:0,p90FrameMs:q(.9),samples:a.length};
 }
}
