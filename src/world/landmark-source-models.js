// Original low-poly regional landmark models, based on inspected local photos
// and precisely mapped OSM source footprints. No photos/textures are copied.
// See docs/world-photo-audit.md for sources and remaining approximation.
import refs from '../data/local/landmark-source-footprints.json' with {type:'json'};
const sub=(s,id)=>s.rows[id];
const band=(fp,y0,y1,pattern,c,step,width=2.8)=>({t:'facade',fp,y0,y1,pattern,c,step,width});
const P=(fp,y0,y1,c,decor=[])=>({s:'poly',x:0,z:0,fp,y0,y1,c,decor,nightScale:.13});
const cylinder=(x,z,r,y0,y1,c,r2=r)=>({s:'cyl',x,z,r,r2,y0,y1,c});
const dome=(x,z,r,y0,y1,c)=>({s:'dome',x,z,r,y0,y1,c});
const scale=(fp,center,k)=>fp.map(([x,z])=>[center[0]+(x-center[0])*k,center[1]+(z-center[1])*k]);
export function sourceLandmarks(){
 const {kicc,colpatria,salvo}=refs;
 const body=sub(kicc,1234149282),cap=sub(kicc,13962709122),amphi=sub(kicc,1234149302);
 const kParts=[];
 for(let i=0;i<4;i++){const lo=i*25.75,hi=(i+1)*25.75;kParts.push(P(body.ring,lo,hi,0xa27453,[band(body.ring,lo,hi,'horizontal',0x37414a,3.68)]));}
 kParts.push(P(cap.ring,103,105,0xe0c8a6));
 // The adjacent conical amphitheatre roof is a separately mapped part.
 kParts.push({...cylinder(amphi.c[0],amphi.c[1],17,10,25,0xb0825b,.4),externalSupport:true});
 const cb=sub(colpatria,7673527392),ct=sub(colpatria,11752486942),cParts=[];
 for(let i=0;i<4;i++){const lo=i*48,hi=(i+1)*48;cParts.push(P(cb.ring,lo,hi,0xc6cbd0,[band(cb.ring,lo,hi,'vertical',0x354758,3.84,4.4)]));}
 cParts.push(P(ct.ring,192,196,0xd5d6cf));
 const sb=sub(salvo,160994320),st=sub(salvo,4632970402),sc=sub(salvo,4632970412),stone=0xd0c1a8;
 const trim=(r,y,k=1.07,h=.65)=>({t:'polyTrim',fp:scale(r.ring,r.c,k),y,h,c:0xcfc1a9});
 const turrets=st.ring.flatMap(([x,z])=>{const px=st.c[0]+(x-st.c[0])*.72,pz=st.c[1]+(z-st.c[1])*.72;return [{t:'cyl',x:px,z:pz,y:77.2,r:1.45,h:4.4,c:0xbbae94},{t:'sph',x:px,z:pz,y:79.1,r:1.45,theta:Math.PI/2,c:0xc6b79b}];});
 const sParts=[P(sb.ring,0,37,stone,[band(sb.ring,0,37,'grid',0x444346,3.7,2.7),trim(sb,35,1.018,1.0)]),
   P(st.ring,37,60,stone,[band(st.ring,37,60,'grid',0x4d4b48,3.8,2.2),trim(st,40,1.07),trim(st,58.8,1.08)]),
   P(st.ring,60,80,stone,[band(st.ring,60,80,'grid',0x4d4b48,3.4,2.2),trim(st,74.5,1.13),trim(st,79.1,1.10),...turrets]),
   P(sc.ring,80,90,0xbbae98,[band(sc.ring,80,90,'grid',0x635a51,3.3,2.0),trim(sc,84.6,1.14),trim(sc,89.5,1.1)]),
   P(scale(sc.ring,sc.c,.70),90,93,0xc0b49b),dome(sc.c[0],sc.c[1],3.2,93,95,0xa5a18c)];
 return [
  {id:'nairobi-kicc',name:'Kenyatta International Convention Centre',country:'Kenya',lat:kicc.lat,lon:kicc.lon,sourceIds:[1234149282,13962709122,1234149302],parts:kParts},
  {id:'bogota-colpatria',name:'Torre Colpatria',country:'Colombia',lat:colpatria.lat,lon:colpatria.lon,sourceIds:[7673527392,5388367620,11752486942],parts:cParts},
  {id:'montevideo-salvo',name:'Palacio Salvo',country:'Uruguay',lat:salvo.lat,lon:salvo.lon,sourceIds:[160994320,4632970402,4632970412],parts:sParts},
 ];
}
