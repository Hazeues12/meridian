// Rebuild selected assets from a WeedsJS checkout pinned to the revision below.
// Run: node tools/bake-weeds.mjs /path/to/WeedsJS (with its Three.js peer installed).
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const upstream='57807cb2974ddbe8e5281c88e56713352e596be2';
const source=resolve(process.argv[2]??'../WeedsJS');
const head=execFileSync('git',['-C',source,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(head!==upstream)throw new Error('Use the audited WeedsJS revision '+upstream);
const {getPlantData}=await import(pathToFileURL(resolve(source,'src/geometry.js')).href);
const encode=view=>Buffer.from(view.buffer,view.byteOffset,view.byteLength).toString('base64');
const specs=[
 ['cattail',.58],['sedge',.81],['reeds',.43],['pondweed',.16],
 ['seaAnemone',.35],['tableCoral',0],['seaFeather',.52],
];
const meshes={};
for(const [kind,flex] of specs){
 const p=getPlantData(kind,{lod:'mid',growth:1,maturity:.92,season:'summer',variant:0,seed:612});
 const a=p.attributes, num=a.position.length/3;
 if(!num||!p.index.length||num>65535)throw new Error('Invalid '+kind);
 const position=Int16Array.from(a.position,v=>Math.round(v*4096));
 const normals=Int8Array.from(a.normal,v=>Math.round(v*127));
 const color=Uint8Array.from(a.color,v=>Math.round(Math.min(1,Math.max(0,v))*255));
 const index=Uint16Array.from(p.index);
 meshes[kind]={flex,height:Math.max(.04,p.bounds.max[1]),vertices:num,
   position:encode(position),normals:encode(normals),color:encode(color),index:encode(index)};
 console.log(kind,num,index.length/3,meshes[kind].height);
}
writeFileSync('src/vendor/weeds/mesh-pack.json',JSON.stringify({upstream,meshes})+'\n');
