// Fictional incident on a real downtown route. No new map provider or assets.
export const CHICAGO_RUN={
 start:[41.88795,-87.62718], target:[41.88886,-87.62436], startAlt:70,
 title:'Chicago: River Rescue', place:'DuSable Bridge, Chicago',
};
const HALF={1:8,2:5.5,3:4.5,4:3.75,5:3};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function chicagoBridgeSite(t,x,z){
 if(!t.roadY)return null;
 let best=null;
 for(let p=0;p<t.cls.length;p++){
  if(t.flags?.[p]!==1||t.cls[p]!==3||t.form?.[p]===3)continue;
  const name=t.names?.[p]??'';
  if(name&&!/michigan|dus[ae]ble/i.test(name))continue;
  for(let v=t.vs[p];v+1<t.vs[p+1];v++){
   const ax=t.rv[2*v],az=t.rv[2*v+1],dx=t.rv[2*v+2]-ax,dz=t.rv[2*v+3]-az,len=Math.hypot(dx,dz);
   if(len<12||Math.abs(dz)<len*.82)continue;
   const u=clamp(((x-ax)*dx+(z-az)*dz)/(len*len),.22,.78);
   const bx=ax+dx*u,bz=az+dz*u,d=Math.hypot(x-bx,z-bz),y0=t.roadY[v],dy=t.roadY[v+1]-y0,deck=y0+dy*u;
   if(d>39||!Number.isFinite(deck)||best?.distance<=d)continue;
   best={x:bx,z:bz,y:deck+1.9,gy:deck,v,u,ax,az,dx,dz,len,y0,dy,half:HALF[t.cls[p]]-.32,dir:t.dir?.[p]||1,distance:d,
    access:{x:bx,z:bz,y:deck},place:CHICAGO_RUN.place};
  }
 }
 return best;
}

// No snap onto the bridge from below. Accept a standing foot or crossing
// the rendered deck from above; reject the bank and water under the span.
export function rescueDeckAt(site,x,z,fromY,toY){
 if(!site?.len)return null;
 const {ax,az,dx,dz,len,y0,dy,half}=site;
 const u=((x-ax)*dx+(z-az)*dz)/(len*len);
 if(u<0||u>1||Math.hypot(x-ax-dx*u,z-az-dz*u)>half)return null;
 const deck=y0+dy*u;
 return fromY>=deck+.66&&toY<=deck+1.075?deck:null;
}
