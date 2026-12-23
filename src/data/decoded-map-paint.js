// Fast terrain texture from the same loaded map geometry used by the game.
// Empty areas stay transparent (no invented buildings or land-cover).
import {roadHalfWidth} from './world-traffic.js';
const PARK=['#628050','#779052','#496e42','#c4ad76'];
const WATER='#497e96';
export function paintDecodedMap(ctx,records,{x0,z0,S,px}){
 const k=px/S;ctx.clearRect(0,0,px,px);ctx.save();ctx.scale(k,k);ctx.translate(-x0,-z0);
 const drawPolys=(a,prefix,color)=>{
  const poly=a[prefix+'_poly'],ring=a[prefix+'_ring'],v=a[prefix+'_v'],cls=a[prefix+'_cls'];
  if(!poly||!ring||!v)return;
  for(let p=0;p<poly.length-1;p++){
   ctx.beginPath();
   for(let r=poly[p];r<poly[p+1];r++){
    for(let q=ring[r];q<ring[r+1];q++)q===ring[r]?ctx.moveTo(v[2*q],v[2*q+1]):ctx.lineTo(v[2*q],v[2*q+1]);
    ctx.closePath();
   }
   ctx.fillStyle=typeof color==='function'?color(cls?.[p]??0):color;ctx.fill('evenodd');
  }
 };
 for(const a of records)drawPolys(a,'p',c=>PARK[c]??PARK[0]);
 for(const a of records)drawPolys(a,'w',WATER);
 ctx.lineCap='round';ctx.lineJoin='round';
 for(const a of records){const vs=a.r_vstart,v=a.r_v,cls=a.r_class;if(!vs||!v||!cls)continue;
  for(let p=0;p<cls.length;p++){
   if(a.r_flag?.[p]===1||a.r_flag?.[p]===2||a.r_form?.[p]===3||cls[p]===8)continue; // elevated/tunnel/rail geometry has its own layer
   const width=roadHalfWidth(cls[p],a.r_lanes?.[p],a.r_form?.[p],!!a.r_dir?.[p])*2;
   ctx.strokeStyle=cls[p]>=6?'#857b69':'#696970';
   ctx.lineWidth=Math.max(width,S/px*.7);
   ctx.beginPath();for(let q=vs[p];q<vs[p+1];q++)q===vs[p]?ctx.moveTo(v[2*q],v[2*q+1]):ctx.lineTo(v[2*q],v[2*q+1]);ctx.stroke();
  }
 }
 ctx.restore();return records.length;
}
// Only transfer/snapshot fields the fast paint uses, not all game features.
export function decodedPaintRecords(recs){
 const keys=['p_poly','p_ring','p_v','p_cls','w_poly','w_ring','w_v','w_cls','r_vstart','r_v','r_class','r_flag','r_form','r_lanes','r_dir'];
 return recs.map(r=>Object.fromEntries(keys.flatMap(k=>r.tile?.arrays?.[k]?[[k,r.tile.arrays[k]]]:[])));
}
