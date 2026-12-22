// Photo-backed art direction, not surveyed individual tree positions.
// Tokyo official tourism photograph: Marunouchi Naka-dori, paired with actual
// OSM road name and geometry. Add only on that mapped corridor, no global guess.
// https://www.gotokyo.org/en/destinations/central-tokyo/tokyo-station-and-marunouchi/
export function photoStreetTrees(tile,b,nearX,nearZ,radius){
 const a=tile.arrays,names=tile.roadNames??[],out=[];
 const match=n=>/丸の内仲通り|Marunouchi\s+Naka[- ]?dori/i.test(n??'');
 if(!names.some(match))return out;
 const roads=[];
 for(let p=0;p<a.r_class.length;p++)if(a.r_class[p]<=5&&!a.r_flag[p]&&!a.r_layer?.[p]){
  for(let i=a.r_vstart[p];i+1<a.r_vstart[p+1];i++){
   const x=a.r_v[2*i],z=a.r_v[2*i+1],dx=a.r_v[2*i+2]-x,dz=a.r_v[2*i+3]-z,L=Math.hypot(dx,dz);
   if(L<.25)continue;
   roads.push({p,i,x,z,dx,dz,L,match:match(names[p]),half:a.r_lanes?.[p]?Math.min(16,(a.r_lanes[p]*3.3+.7)*.5):({1:8,2:5.5,3:4.5,4:3.75,5:3}[a.r_class[p]]??3)});
  }
 }
 const distance=(x,z,r)=>{const t=Math.max(0,Math.min(1,((x-r.x)*r.dx+(z-r.z)*r.dz)/(r.L*r.L)));return Math.hypot(x-r.x-r.dx*t,z-r.z-r.dz*t)};
 for(const r of roads){
  if(!r.match||r.L<12||Math.hypot(r.x+r.dx*.5-nearX,r.z+r.dz*.5-nearZ)>radius+r.L*.5+15)continue;
  const hx=r.dx/r.L,hz=r.dz/r.L;
  for(let d=6;d<r.L-5;d+=13.5)for(const side of [-1,1]){
   const x=r.x+hx*d-hz*side*(r.half+2.1),z=r.z+hz*d+hx*side*(r.half+2.1);
   if(Math.hypot(x-nearX,z-nearZ)>radius||x<b.x0+1||x>b.x1-1||z<b.z0+1||z>b.z1-1)continue;
   if(roads.some(q=>!q.match&&distance(x,z,q)<q.half+1.0)||out.some(q=>Math.hypot(q.x-x,q.z-z)<6))continue;
   out.push({id:'photo-street-'+Math.round(x)+','+Math.round(z),x,z,h:7.4+(Math.round(d)%4)*.33,kind:'broadleaf'});
  }
 }
 return out;
}
