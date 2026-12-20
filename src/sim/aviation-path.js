// Simulation geometry (airport-local metres, +x east and +z south).
export const distance=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
export const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
export const clamp=(t,a=0,b=1)=>Math.max(a,Math.min(b,t));
export function polyline(points){
 const p=points.filter((q,i)=>!i||distance(q,points[i-1])>.15),s=[0];
 for(let i=1;i<p.length;i++)s.push(s.at(-1)+distance(p[i-1],p[i]));
 if(p.length<2)throw Error('Flight path needs at least two distinct points');
 return {p,s,length:s.at(-1)};
}
export function atDist(line,d){
 const {p,s,length}=line;d=clamp(d,0,length);
 let i=1,j=s.length-1;
 while(i<j){const m=(i+j)>>1;if(s[m]<d)i=m+1;else j=m;}
 return lerp(p[i-1],p[i],(d-s[i-1])/(s[i]-s[i-1]));
}
export function rounded(points,radius=24){
 const out=[points[0]];
 for(let i=1;i+1<points.length;i++){
  const a=points[i-1],b=points[i],c=points[i+1],m=distance(a,b),n=distance(b,c);
  if(m<.15||n<.15)continue;
  const t=Math.min(radius,m*.35,n*.35),p=lerp(b,a,t/m),q=lerp(b,c,t/n);
  for(let k=0;k<=6;k++){const u=k/6;out.push(lerp(lerp(p,b,u),lerp(b,q,u),u));}
 }
 out.push(points.at(-1));return polyline(out);
}
