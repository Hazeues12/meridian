import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,rmSync,renameSync,writeFileSync} from 'node:fs';
const source='https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_1_states_provinces.geojson';
const round=n=>Math.round(n*1e4)/1e4;
const zone=10;
function compact(r,tol=.0024){
 if(r.length<5)return r.slice(0,-1).flatMap(p=>p.map(round));
 const p=r.slice(0,-1);
 let split=0,max=0;
 for(let i=1;i<p.length;i++){const d=(p[i][0]-p[0][0])**2+(p[i][1]-p[0][1])**2;if(d>max){max=d;split=i;}}
 const keep=new Set([0,split,p.length]);const all=[...p,p[0]],todo=[[0,split],[split,p.length]];
 while(todo.length){
  const [lo,hi]=todo.pop(),[x,y]=all[lo],[X,Y]=all[hi],dx=X-x,dy=Y-y,len=dx*dx+dy*dy;
  let best=tol*tol,at=-1;
  for(let i=lo+1;i<hi;i++){const [a,b]=all[i],t=len?Math.max(0,Math.min(1,((a-x)*dx+(b-y)*dy)/len)):0,d=(a-x-t*dx)**2+(b-y-t*dy)**2;if(d>best){best=d;at=i;}}
  if(at>=0){keep.add(at);todo.push([lo,at],[at,hi]);}
 }
 const out=p.filter((v,i)=>keep.has(i));
 return (out.length<3?p:out).flatMap(q=>q.map(round));
}
export function adminRows(features){
 const cells=new Map(),registered=new Set();
 for(const f of features){
  const p=f.properties,g=f.geometry;
  if(!g||!p.name||!p.admin||p.featurecla==='Admin-1 states provinces scale rank - disputed')continue;
  const polys=g.type==='MultiPolygon'?g.coordinates:g.type==='Polygon'?[g.coordinates]:[];
  for(const poly of polys){
   const rings=poly.map(r=>compact(r)).filter(r=>r.length>=6);
   if(!rings.length)continue;
   const v=rings[0],b=[Infinity,Infinity,-Infinity,-Infinity];
   for(let i=0;i<v.length;i+=2){b[0]=Math.min(b[0],v[i]);b[1]=Math.min(b[1],v[i+1]);b[2]=Math.max(b[2],v[i]);b[3]=Math.max(b[3],v[i+1]);}
   if(b[2]-b[0]>180)continue; // do not mislabel the world with an uncut dateline ring
   const nation=['ENG','WLS','SCT','NIR'].includes(p.gu_a3)?p.geonunit:'';
   const datum=[p.name_en||p.name,p.name_local||'',p.admin,p.type_en||'',b,rings,nation];
   for(let y=Math.max(0,Math.floor((b[1]+90)/zone));y<=Math.min(17,Math.floor((b[3]+90)/zone));y++)
    for(let x=Math.max(0,Math.floor((b[0]+180)/zone));x<=Math.min(35,Math.floor((b[2]+180)/zone));x++){
     const k=y+'-'+x;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(datum);
    }
   registered.add(p.adm1_code??p.admin+'/'+p.name);
  }
 }
 return {cells,count:registered.size};
}
export function bakeAdminLabels(out,local=process.env.MERIDIAN_ADMIN_GEOJSON){
 const raw=local?readFileSync(local,'utf8'):execFileSync('curl',['-fLsS','--max-time','30','--retry','1',source],{encoding:'utf8',timeout:65000,maxBuffer:64*1024*1024});
 const {cells,count}=adminRows(JSON.parse(raw).features);
 if(count<2000)throw Error('Natural Earth admin extract appears incomplete');
 const tmp=out+'.new';rmSync(tmp,{force:true,recursive:true});mkdirSync(tmp,{recursive:true});
 for(const [k,rows] of cells)writeFileSync(tmp+'/'+k+'.json',JSON.stringify(rows));
 writeFileSync(tmp+'/manifest.json',JSON.stringify({count,cells:cells.size,source}));
 rmSync(out,{force:true,recursive:true});renameSync(tmp,out);
 console.log(`Natural Earth: ${count} administrative regions in ${cells.size} cells`);
}
