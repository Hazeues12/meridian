// Source Overture buildings schema and Simple 3D Buildings (OSM).
// Zero values stay unknown; no local style is presented as a mapped attribute.
export const ROOF={FLAT:1,GABLED:2,HIPPED:3,PYRAMIDAL:4,SKILLION:5,MANSARD:6,GAMBREL:7,DOME:8,ROUND:9,OTHER:10,HALF_HIPPED:11,ONION:12,SPHERICAL:13,SALTBOX:14,SAWTOOTH:15,BUTTERFLY:16};
const shapes={flat:1,gabled:2,hipped:3,pyramidal:4,skillion:5,mansard:6,gambrel:7,dome:8,round:9,half_hipped:11,onion:12,spherical:13,saltbox:14,sawtooth:15,butterfly:16,cone:4,conical:4,tented:4,spire:4,lean_to:5,shed:5};
const facade={wood:1,timber_framing:1,plaster:2,stucco:2,stone:4,brick:5,glass:6,metal:7,concrete:8,cement_block:8};
const roof={roof_tiles:1,slate:2,metal:3,copper:4,concrete:5,glass:6,grass:7,gravel:8,tar_paper:8,wood:9,thatch:10,solar_panels:11,eternit:5,plastic:6};
const color=v=>typeof v==='string'&&/^#[\da-f]{6}$/i.test(v)?1+parseInt(v.slice(1),16):0;
export const roofColors={1:[156,93,66],2:[77,81,94],3:[142,149,154],4:[94,130,118],5:[165,164,154],6:[104,151,173],7:[103,139,83],8:[103,102,96],9:[116,88,66],10:[159,134,90],11:[48,69,92]};
export const facadeColors={1:[149,116,83],2:[210,198,176],4:[187,177,157],5:[159,101,79],6:[105,144,169],7:[145,152,158],8:[172,170,163]};
export function sourceColor(v){if(!v)return null;v--;return [(v>>16)&255,(v>>8)&255,v&255];}
// The imported OSM/Overture hex colors are sRGB; Three vertex colors are linear.
export function sourceLinearColor(v){const c=sourceColor(v);return c?.map(n=>{const x=n/255;return Math.round(255*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4));})??null;}
export function architectureOf(p){
 const d=Number(p.roof_direction??p['roof:direction']),rh=Number(p.roof_height??p['roof:height']);
 const row=[shapes[String(p.roof_shape??p['roof:shape']).replaceAll('-','_')]??0,Number.isFinite(rh)&&rh>0?Math.min(8000,Math.round(rh*10)):0,color(p.roof_color??p['roof:colour']),color(p.facade_color??p['building:colour']),roof[p.roof_material??p['roof:material']]??0,facade[p.facade_material??p['building:material']]??0,(p.roof_orientation??p['roof:orientation'])==='across'?2:(p.roof_orientation??p['roof:orientation'])==='along'?1:0,Number.isFinite(d)&&d>=0&&d<=360?1+Math.round(d):0];
 return row.some(Boolean)?row:null;
}
export const ARCH_WIDTH=9;
export function archRecords(a){const rows=new Map(),v=a.b_arch;for(let j=0;j+ARCH_WIDTH<= (v?.length??0);j+=ARCH_WIDTH)if(v[j]<a.b_n.length)rows.set(v[j],v.subarray(j+1,j+ARCH_WIDTH));return rows;}
export function boundsOf(r){let w=Infinity,e=-Infinity,s=Infinity,n=-Infinity,area=0;for(let i=0,j=r.length-1;i<r.length;j=i++){const [x,y]=r[i],q=r[j];w=Math.min(w,x);e=Math.max(e,x);s=Math.min(s,y);n=Math.max(n,y);area+=(q[0]-r[0][0])*(y-r[0][1])-(x-r[0][0])*(q[1]-r[0][1]);}return {w,e,s,n,area:Math.abs(area)/2};}
export function similarFootprint(a,b){
 const inter=Math.max(0,Math.min(a.e,b.e)-Math.max(a.w,b.w))*Math.max(0,Math.min(a.n,b.n)-Math.max(a.s,b.s));
 const union=(a.e-a.w)*(a.n-a.s)+(b.e-b.w)*(b.n-b.s)-inter;
 if(!(union>0&&a.area>0&&b.area>0))return 0;
 const ratio=Math.min(a.area,b.area)/Math.max(a.area,b.area);
 return ratio>=.84&&inter/union>=.82?Math.min(ratio,inter/union):0;
}
