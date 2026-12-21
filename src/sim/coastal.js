// A bounded gameplay runoff model on terrain cells, not a coastal-hazard solver.
// Each wet face moves water toward a lower free surface, never across a closed
// ridge. Interior flux is equal-and-opposite. Sea cells are the open reservoir.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const EIGHTH=.18;
export const SURGE_DEMO={lat:40.685,lon:-74.026,alt:115,yaw:0};

export class CoastGrid {
 constructor(cx,cz,{groundAt,isSea,n=51,cell=18}){
  this.n=n;this.cell=cell;this.size=n*n;
  this.x0=cx-cell*(n-1)/2;this.z0=cz-cell*(n-1)/2;
  this.floor=new Float32Array(this.size);
  this.depth=new Float32Array(this.size);
  this.dx=new Float32Array(this.size);this.dz=new Float32Array(this.size);
  this.sea=new Uint8Array(this.size);
  this.next=new Float32Array(this.size);
  this.edges=[];
  this.seaCount=0;this.landCount=0;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const k=j*n+i,x=this.x0+i*cell,z=this.z0+j*cell,s=isSea(x,z);
   this.sea[k]=s?1:0;this.floor[k]=s?0:Math.max(-2,groundAt(x,z));
   if(s)this.seaCount++;else this.landCount++;
  }
  // The intervening terrain catches a levee/ridge even if it passes between centres.
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const a=j*n+i, x=this.x0+i*cell,z=this.z0+j*cell;
   const edge=(b,sx,sz)=>{
    if(this.sea[a]&&this.sea[b])return;
    const mx=x+sx*cell/2,mz=z+sz*cell/2;
    const bed=isSea(mx,mz)?0:groundAt(mx,mz);
    this.edges.push([a,b,Math.max(this.floor[a],this.floor[b],bed),sx,sz]);
   };
   if(i+1<n)edge(a+1,1,0);
   if(j+1<n)edge(a+n,0,1);
  }
  this.wet=0;this.max=0;this.volume=0;
 }
 index(x,z){
  const a=Math.round((x-this.x0)/this.cell),b=Math.round((z-this.z0)/this.cell);
  return a<0||b<0||a>=this.n||b>=this.n ? -1 : b*this.n+a;
 }
 at(x,z){
  const k=this.index(x,z);
  if(k<0||this.sea[k]||this.depth[k]<.045)return null;
  return {depth:this.depth[k],level:this.floor[k]+this.depth[k],vx:this.dx[k],vz:this.dz[k]};
 }
 step(dt,reservoir=null,drain=0){
  const d=this.depth, floor=this.floor, n=this.n;
  // Use null to close the grid (also used for conservation tests).
  if(reservoir)for(let k=0;k<d.length;k++)if(this.sea[k])d[k]=Math.max(0,reservoir(this.x0+(k%n)*this.cell,this.z0+Math.floor(k/n)*this.cell));
  this.next.set(d);
  for(let k=0;k<d.length;k++){this.dx[k]*=.70;this.dz[k]*=.70;}
  for(const [a,b,sill,sx,sz] of this.edges){
   const ha=floor[a]+d[a],hb=floor[b]+d[b],diff=ha-hb;
   const up=diff>0?a:b, down=diff>0?b:a;
   const open=Math.min(Math.abs(diff),Math.max(ha,hb)-sill);
   if(open<.008||d[up]<.008)continue;
   const amount=Math.min(d[up]*EIGHTH,dt*.85*open*Math.min(1,Math.sqrt(d[up])));
   this.next[up]-=amount;this.next[down]+=amount;
   const flow=clamp(amount/(dt*Math.max(.16,d[up]))*.87,0,2.8)*(diff>0?1:-1);
   this.dx[a]+=sx*flow;this.dx[b]+=sx*flow;this.dz[a]+=sz*flow;this.dz[b]+=sz*flow;
  }
  let wet=0,max=0,volume=0;
  for(let k=0;k<d.length;k++){
   d[k]=Math.max(0,this.next[k]-(this.sea[k]?0:drain*dt));
   this.dx[k]=clamp(this.dx[k],-4,4);this.dz[k]=clamp(this.dz[k],-4,4);
   if(!this.sea[k]){
    if(d[k]>.045)wet++;
    max=Math.max(max,d[k]);volume+=d[k]*this.cell*this.cell;
   }
  }
  this.wet=wet;this.max=max;this.volume=volume;
 }
}

export class CoastalResponse {
 constructor(groundAt,isSea,n=51){Object.assign(this,{groundAt,isSea,n});this.reset();}
 reset(){this.grid=null;this.event=null;this.time=0;this.acc=0;this.revision=0;}
 start(x,z,amp,label='Impact surge'){
  if(!Number.isFinite(x+z+amp)||amp<=0)return false;
  if(this.event?.hold)return false; // an emergency's surge owns the coast until it is over
  if(this.grid&&this.event&&this.time-this.event.t<1.2)return false;
  const grid=new CoastGrid(x,z,this);
  if(grid.seaCount<8||grid.landCount<8)return false;
  this.grid=grid;this.event={x,z,amp:clamp(amp,1,6),label,t:this.time};this.acc=0;this.revision++;
  return true;
 }
 /** Keep the current surge at full strength (an emergency or a villain is driving it). */
 hold(amp){const e=this.event;if(!e)return false;e.hold=true;if(Number.isFinite(amp))e.amp=clamp(amp,.6,6);return true;}
 /** Let it go: the water recedes and drains over the next minute or so. */
 release(){const e=this.event;if(e?.hold){e.hold=false;e.t=this.time-16;}}
 advance(dt,wind){
  this.time+=dt;
  const grid=this.grid,e=this.event;
  if(!grid||!e)return;
  this.acc+=dt;
  if(e.hold)e.t=Math.max(e.t,this.time-16); // held: stay at the peak
  const age=this.time-e.t;
  if(age>108){this.grid=null;this.event=null;this.revision++;return}
  const factor=clamp(age/4,0,1)*(1-clamp((age-16)/15,0,1));
  const wx=clamp(wind?.x??0,-25,25),wz=clamp(wind?.z??0,-25,25);
  while(this.acc>=.18){
   this.acc-=.18;
   grid.step(.18,(x,z)=>{
    const radius=Math.hypot(x-e.x,z-e.z);
    const windSet=(wx*(x-e.x)+wz*(z-e.z))*.000042;
    return e.amp*factor*(.89+.11*Math.sin(age*.92-radius*.018))*Math.max(0,1-radius/880)+factor*windSet;
   },age>22?.021:0);
   this.revision++;
  }
 }
 at(x,z){return this.grid?.at(x,z)??null}
}
