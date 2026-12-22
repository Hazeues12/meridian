// A local street map from the same resident geometries as gameplay.
// No invented roads, external requests, or underground surface collision.
import {canDriveClass} from '../data/road-rules.js';
const kinds={1:'Highway / major route',2:'Primary road',3:'Secondary road',4:'Tertiary road',5:'Local street',6:'Service road / driveway / parking lane',7:'Rural track',8:'Rail',9:'Walking / cycling path',10:'Pier'};
const status={1:'Mapped tunnel (not yet driveable underground)',2:'Under construction',3:'Dedicated transitway / raceway',4:'Indoor passage'};
export function atlasLines(recs,x,z,radius){
 const out=[];
 for(const rec of recs){
  const t=rec.tile,a=t?.arrays;if(!a)continue;
  for(const hidden of [false,true]){
   const pre=hidden?'u':'r',v=a[pre+'_v'],vs=a[pre+'_vstart'],cls=a[pre+'_class'];
   if(!v||!vs||!cls)continue;
   for(let p=0;p<cls.length;p++){
    if(cls[p]===8||cls[p]===10)continue;
    const start=vs[p],end=vs[p+1];if(end-start<2)continue;
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for(let i=start;i<end;i++){minX=Math.min(minX,v[i*2]);maxX=Math.max(maxX,v[i*2]);minZ=Math.min(minZ,v[i*2+1]);maxZ=Math.max(maxZ,v[i*2+1]);}
    if(minX>x+radius||maxX<x-radius||minZ>z+radius||maxZ<z-radius)continue;
    const reason=hidden?a.u_kind[p]:0,restricted=!hidden&&canDriveClass(cls[p])&&a.r_drive?.[p]===0;
    out.push({v,start,end,cls:cls[p],reason,restricted,name:(hidden?t.hiddenRoadNames:t.roadNames)?.[p]||'',baked:!!t.baked&&!rec.roadDetail});
   }
  }
 }
 return out;
}
export function atlasSummary(lines){
 return {surface:lines.filter(l=>!l.reason).length,service:lines.filter(l=>!l.reason&&l.cls===6).length,
  restricted:lines.filter(l=>l.restricted).length,mapOnly:lines.filter(l=>l.reason).length,tunnels:lines.filter(l=>l.reason===1).length,baked:lines.some(l=>l.baked)};
}
export function nearestAtlasRoad(lines,x,z,max){
 let best=null,distance=max;
 for(const l of lines)for(let i=l.start;i<l.end-1;i++){
  const ax=l.v[i*2],az=l.v[i*2+1],dx=l.v[i*2+2]-ax,dz=l.v[i*2+3]-az,L=dx*dx+dz*dz;
  if(!L)continue;
  const u=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/L)),d=Math.hypot(x-ax-u*dx,z-az-u*dz);
  if(d<distance){distance=d;best=l;}
 }
 return best;
}
export function atlasDescription(l){return l?[(l.name||'Unnamed mapped way'),(l.reason===3?'Special-use mapped road':kinds[l.cls]||'Mapped road'),status[l.reason]||(l.restricted?'Vehicle access restricted':'')].filter(Boolean).join(' · '):'No mapped road at that point.';}
export function drawRoadAtlas(canvas,lines,x,z,radius){
 const ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height,scale=Math.min(W,H)/(radius*2);
 const X=v=>W/2+(v-x)*scale,Z=v=>H/2+(v-z)*scale;
 ctx.fillStyle='#0b1726';ctx.fillRect(0,0,W,H);
 ctx.strokeStyle='#203149';ctx.lineWidth=1;ctx.beginPath();for(let i=-2;i<=2;i++){ctx.moveTo(X(x+i*radius/2),0);ctx.lineTo(X(x+i*radius/2),H);ctx.moveTo(0,Z(z+i*radius/2));ctx.lineTo(W,Z(z+i*radius/2));}ctx.stroke();
 const style=l=>l.reason?'mapOnly':l.restricted?'restricted':l.cls<=2?'highway':l.cls<=4?'arterial':l.cls===6?'service':l.cls>=7?'path':'local';
 const styles={path:['#53b58f',1],service:['#a292da',1.2],local:['#9fb2c7',1.6],arterial:['#c8d8ed',2],highway:['#eac47a',2.8],restricted:['#d38368',1.5],mapOnly:['#ff9a58',1.5]};
 for(const [kind,[color,width]] of Object.entries(styles)){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(kind==='mapOnly'?[5,5]:[]);ctx.beginPath();
  for(const l of lines){if(style(l)!==kind)continue;for(let i=l.start;i<l.end;i++){const px=X(l.v[i*2]),py=Z(l.v[i*2+1]);if(i===l.start)ctx.moveTo(px,py);else ctx.lineTo(px,py);}}ctx.stroke();
 }
 ctx.setLineDash([]);ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(W/2,H/2,5,0,Math.PI*2);ctx.fill();ctx.font='bold 13px system-ui';ctx.fillText('N ↑',14,19);
 ctx.fillText(Math.round(radius*2/100)/10+' km view',14,H-12);
 return scale;
}
