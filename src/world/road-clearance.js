// Geometry diagnostics only: a mapped road and a footprint may legitimately
// overlap (bridge above a low roof, road under elevated building, tunnel).
// Compare actual deck heights against the normal collision index, not XY alone.
export function* roadClearanceSteps(arrays,roadY,index,{groundAt=()=>0,step=2,headroom=3.5,maxSamples=200000}={}){
 if(!Number.isFinite(step)||step<=0||!Number.isFinite(headroom)||headroom<=0||!Number.isFinite(maxSamples)||maxSamples<0)throw RangeError('invalid clearance sampling budget');
 const hits=[];let tested=0,exhausted=false;const a=arrays,rv=a.r_v,vs=a.r_vstart;
 for(let p=0;p<a.r_class.length;p++){
  if(a.r_class[p]>5&&a.r_class[p]!==6&&a.r_class[p]!==7||a.r_flag?.[p]!==1&&!(a.r_layer?.[p]>0))continue;
  for(let v=vs[p];v+1<vs[p+1];v++){
   const x=rv[2*v],z=rv[2*v+1],dx=rv[2*v+2]-x,dz=rv[2*v+3]-z,L=Math.hypot(dx,dz),n=Math.max(1,Math.ceil(L/step));let blocked=0;const buildings=new Set();
   for(let k=0;k<=n;k++){
    if(tested>=maxSamples){exhausted=true;return {hits,tested,exhausted};}tested++;if(tested%128===0)yield;
    const t=k/n,X=x+dx*t,Z=z+dz*t,Y=roadY[v]+(roadY[v+1]-roadY[v])*t;if(!Number.isFinite(Y)||Y-groundAt(X,Z)<1.5)continue;
    for(let h=.3;;h+=.8){const i=index.containsAt(X,Y+Math.min(h,headroom),Z);if(i>=0){blocked++;buildings.add(i);break;}if(h>=headroom)break;}
   }
   if(blocked>=2)hits.push({p,v,length:L,blocked,buildings:[...buildings]});
  }
 }
 return {hits,tested,exhausted};
}
export function roadClearance(...args){const it=roadClearanceSteps(...args);let r;do{r=it.next();}while(!r.done);return r.value;}
