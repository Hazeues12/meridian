import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,writeFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {placeBuckets} from '../src/data/expanded-places.js';

const urls=['cities500.zip','countryInfo.txt','admin1CodesASCII.txt'];
const feed='https://download.geonames.org/export/dump/';
const split=s=>s.split(/\r?\n/).filter(l=>l&&!l.startsWith('#')).map(l=>l.split('\t'));
const clean=v=>v?.trim()??'';
export function constructGazetteer(cities,countries,regions) {
 const C=new Map(split(countries).map(a=>[a[0],a[4]])),R=new Map(split(regions).map(a=>[a[0],a[1]]));
 const buckets=new Map(),seen=new Set();
 for(const a of split(cities)){
  const [id,name,ascii,,lat,lon,fc,code,iso,,admin]=a;
  if(fc!=='P'||!/^PPL(?:A[2-5]?|C|G|L|X)?$/.test(code)||!C.has(iso)||!name||seen.has(id))continue;
  const p=[+id,clean(name),ascii===name?'':clean(ascii),clean(R.get(iso+'.'+admin)),clean(C.get(iso)),+lat,+lon,+a[14]||0];
  if(!Number.isFinite(p[5])||!Number.isFinite(p[6])||Math.abs(p[5])>90||Math.abs(p[6])>180)continue;
  const keys=placeBuckets(p[1],p[2]);if(!keys.length)continue;
  seen.add(id);
  for(const k of keys){const b=buckets.get(k);if(b)b.push(p);else buckets.set(k,[p]);}
 }
 return {buckets,count:seen.size};
}

export function bakeExpandedPlaces(output,local=process.env.MERIDIAN_GEONAMES_DIR) {
 const scratch=mkdtempSync(join(tmpdir(),'meridian-geonames-'));
 const ready=output+'.new';rmSync(ready,{force:true,recursive:true});
 try{
  const source=local||scratch;
  if(!local)for(const name of urls)
   execFileSync('curl',['--fail','--silent','--show-error','--location','--max-time','27','--retry','1',feed+name,'-o',join(source,name)],{timeout:46000});
  const zip=join(source,urls[0]);if(statSync(zip).size>35*1024*1024)throw Error('Unexpected gazetteer size');
  const cities=execFileSync('unzip',['-p',zip,'cities500.txt'],{encoding:'utf8',maxBuffer:85*1024*1024,timeout:18000});
  const {buckets,count}=constructGazetteer(cities,readFileSync(join(source,urls[1]),'utf8'),readFileSync(join(source,urls[2]),'utf8'));
  if(count<100000)throw Error('GeoNames extract appears incomplete');
  mkdirSync(ready,{recursive:true});
  let max=0;
  for(const [key,rows] of buckets){
   const json=JSON.stringify(rows);max=Math.max(max,Buffer.byteLength(json));
   writeFileSync(join(ready,key+'.json'),json);
  }
  if(max>1700000)throw Error('A place-name bucket grew beyond the network budget');
  writeFileSync(join(ready,'manifest.json'),JSON.stringify({count,keys:[...buckets.keys()].sort(),source:'GeoNames cities500, CC BY 4.0',url:'https://www.geonames.org/export/'}));
  rmSync(output,{force:true,recursive:true});renameSync(ready,output);
  console.log(`GeoNames: ${count} active populated places in ${buckets.size} buckets; largest ${max} bytes.`);
 }finally{rmSync(ready,{force:true,recursive:true});rmSync(scratch,{force:true,recursive:true});}
}
