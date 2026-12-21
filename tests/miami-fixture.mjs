import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {deflateSync} from 'node:zlib';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {lon2tx,lat2ty} from '../src/core/tiles.js';
const run=promisify(execFile);
const dir=process.env.MIAMI_CACHE??'/tmp/mer-miami-fixture';
mkdirSync(dir,{recursive:true});
export async function miamiFixture(){
 const B=[25.806,25.742,-80.226,-80.135],jobs=[],out={};
 for(const [k,z] of [['vector',14],['terrain',12]])
  for(let x=lon2tx(B[2],z);x<=lon2tx(B[3],z);x++)
   for(let y=lat2ty(B[0],z);y<=lat2ty(B[1],z);y++)jobs.push({k,z,x,y});
 await Promise.all(Array.from({length:10},async()=>{for(let j;(j=jobs.pop());){
  const {k,z,x,y}=j,key=k+'/'+z+'/'+x+'/'+y;
  const f=dir+'/'+key.replaceAll('/','-');
  let raw;
  try{raw=readFileSync(f);}catch{
   const url=k==='vector'?'https://tiles.openfreemap.org/planet/20261214_190122_pt/'+z+'/'+x+'/'+y+'.pbf':'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+z+'/'+x+'/'+y+'.png';
   ({stdout:raw}=await run('curl',['-fsSL','--retry','2','--max-time','20',url],{encoding:'buffer',maxBuffer:5e6}));
   writeFileSync(f,raw);
  }
  out[key]=deflateSync(raw).toString('base64');
 }}));
 return out;
}
