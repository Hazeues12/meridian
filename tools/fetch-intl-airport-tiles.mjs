import fs from 'node:fs/promises';
import specs from './intl-airport-specs.json' with {type:'json'};
import {lon2tx,lat2ty} from '../src/core/tiles.js';
const dir=process.argv[2];if(!dir)throw Error('Pass output directory');
await fs.mkdir(dir,{recursive:true});
const chosen=process.argv.find(a=>a.startsWith('--ids='))?.slice(6).split(',');
const todo=[];
for(const a of specs.filter(a=>!chosen||chosen.includes(a.id))){
 const lat=a.runways.flatMap(r=>[r[2],r[4]]),lon=a.runways.flatMap(r=>[r[3],r[5]]);
 for(let x=lon2tx(Math.min(...lon)-.008,14);x<=lon2tx(Math.max(...lon)+.008,14);x++)
  for(let y=lat2ty(Math.max(...lat)+.008,14);y<=lat2ty(Math.min(...lat)-.008,14);y++)todo.push([a.id,x,y]);
}
const count=todo.length;
await Promise.all(Array.from({length:12},async()=>{
 for(let t;(t=todo.pop());){
  const [id,x,y]=t,path=dir+'/'+id+'-'+x+'-'+y+'.pbf';if(await fs.stat(path).catch(()=>null))continue;
  for(let tries=0;;tries++){
   try{const r=await fetch('https://tiles.openfreemap.org/planet/20261214_190122_pt/14/'+x+'/'+y+'.pbf',{signal:AbortSignal.timeout(20000)});
    if(!r.ok)throw Error(r.status+' '+path);
    await fs.writeFile(path,Buffer.from(await r.arrayBuffer()));break;
   }catch(e){if(tries===2)throw e;}
  }
 }
}));
console.log(count+' international airport tiles fetched');
