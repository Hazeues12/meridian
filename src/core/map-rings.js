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
export function pointInRing(x,y,r){
 let hit=false;
 for(let i=0,j=r.length-1;i<r.length;j=i++){
  const [a,b]=r[i],[c,d]=r[j];
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
 }
 return hit;
}
export const polygonContains=(p,x,y)=>pointInRing(x,y,p[0])&&!p.slice(1).some(r=>pointInRing(x,y,r));
