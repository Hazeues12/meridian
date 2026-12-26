// Natural Earth has some rings whose consecutive vertices jump over the
// date line. Treat those as short crossings, except a complete polar sweep.
export function continuousRing(ring){
 let previous=ring[0][0],shift=0,min=previous,max=previous;
 const result=ring.map(([lon,lat])=>{
  const step=lon+shift-previous;
  if(step>180)shift-=360;else if(step< -180)shift+=360;
  previous=lon+shift;min=Math.min(min,previous);max=Math.max(max,previous);
  return [previous,lat];
 });
 if(Math.abs(result[0][0]-previous)>180||max-min>=359.99)return ring;
 return result;
}
export function continuousPolygon([outer,...holes]){
 const shell=continuousRing(outer),anchor=shell[0][0];
 return [shell,...holes.map(r=>{
  const hole=continuousRing(r);
  const shift=360*Math.round((anchor-hole[0][0])/360);
  return shift?hole.map(([x,y])=>[x+shift,y]):hole;
 })];
}
// A country's outline has thousands of corners and this is asked thousands of times. Long rings are sorted once into bands of latitude, so that a
// question looks only at the few edges that cross its own band. The answer is exactly the same.
const banded=new WeakMap();
function bandsOf(r){
 let lo=Infinity,hi=-Infinity;for(const q of r){if(q[1]<lo)lo=q[1];if(q[1]>hi)hi=q[1];}
 const n=Math.min(2048,Math.max(8,r.length>>2)),k=n/((hi-lo)||1),bands=Array.from({length:n+1},()=>[]);
 for(let i=0,j=r.length-1;i<r.length;j=i++){
  const b=r[i][1],d=r[j][1];if(b===d)continue;
  for(let q=Math.floor((Math.min(b,d)-lo)*k),e=Math.floor((Math.max(b,d)-lo)*k);q<=e;q++)bands[q].push(r[i][0],b,r[j][0],d);
 }
 return {lo,hi,k,bands};
}
export function pointInRing(x,y,r){
 let hit=false;
 if(r.length>48){
  let q=banded.get(r);if(!q)banded.set(r,q=bandsOf(r));
  if(!(y>=q.lo&&y<=q.hi))return false;
  const e=q.bands[Math.floor((y-q.lo)*q.k)];
  for(let i=0;i<e.length;i+=4){const b=e[i+1],d=e[i+3];if((b>y)!==(d>y)&&x<(e[i+2]-e[i])*(y-b)/(d-b)+e[i])hit=!hit;}
  return hit;
 }
 for(let i=0,j=r.length-1;i<r.length;j=i++){
  const [a,b]=r[i],[c,d]=r[j];
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
 }
 return hit;
}
export function polygonContains(p,x,y){
 if(!pointInRing(x,y,p[0]))return false;
 for(let k=1;k<p.length;k++)if(pointInRing(x,y,p[k]))return false;
 return true;
}
