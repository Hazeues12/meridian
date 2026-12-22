import puppeteer from 'puppeteer-core';
import {createServer} from 'node:http';
import fs from 'node:fs';import {readFile} from 'node:fs/promises';
import {lon2tx,lat2ty,wrapTileX} from '../src/core/tiles.js';
const all=process.env.MERIDIAN_AUDIT_ANCHORS?JSON.parse(fs.readFileSync(process.env.MERIDIAN_AUDIT_ANCHORS)):
 JSON.parse(fs.readFileSync('src/data/world-arrival-anchors.json')).map((r,i)=>({id:String(i).padStart(3,'0'),entry:r.name.split(' / ')[0],sample:r.name.split(' / ').slice(1).join(' / '),lat:r.lat,lon:r.lon}));
const shots=process.env.MERIDIAN_AUDIT_SHOTS??'/tmp/world-render-shots',tileDir=process.env.MERIDIAN_WORLD_TILE_CACHE??'/tmp/world-audit-tiles',bundle=process.env.MERIDIAN_AUDIT_BUNDLE??'/tmp/world-visual-harness.js';fs.mkdirSync(shots,{recursive:true});
for(const r of all)r.tile=[wrapTileX(lon2tx(r.lon,14),14),lat2ty(r.lat,14)];
const server=createServer(async(req,res)=>{const url=new URL(req.url,'http://localhost').pathname;try{
 if(url==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><body style="margin:0"><script type="module" src="/harness.js"></script>');}
 else if(url==='/harness.js'){res.setHeader('Content-Type','text/javascript');res.end(await readFile(bundle));}
 else if(/^\/tile\/(?:vector-14-\d+-\d+\.pbf|terrain-12-\d+-\d+\.png)$/.test(url)){res.end(await readFile(tileDir+'/'+url.slice(6)));}
 else{res.statusCode=404;res.end();}
}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await puppeteer.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[];let complete=0;
try{
 const p=await browser.newPage();await p.setViewport({width:420,height:280,isMobile:true,hasTouch:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(/Shader Error|VALIDATE_STATUS|WebGLProgram/i.test(m.text()))errors.push(m.text().slice(0,250));});
 await p.goto('http://127.0.0.1:'+server.address().port+'/?touch=1');await p.waitForFunction('window.renderAnchor',{timeout:40000});
 const queue=all.filter(r=>!fs.existsSync(shots+'/'+r.id+'.json')),started=Date.now();
 const ready=r=>Math.abs(r.lat)<=85.05&&fs.existsSync(tileDir+'/vector-14-'+r.tile.join('-')+'.pbf')&&fs.existsSync(tileDir+'/terrain-12-'+(r.tile[0]>>2)+'-'+(r.tile[1]>>2)+'.png');
 while(queue.length){
 let i=queue.findIndex(ready);
 if(i<0){if(Date.now()-started>720000||process.argv.includes('--available-only'))break;await new Promise(r=>setTimeout(r,2000));continue;}
 const row=queue.splice(i,1)[0];
 try{const r=await p.evaluate(r=>window.renderAnchor(r),row);
 for(const tag of ['overview','street','courtyardAfter','courtyardBefore','architectureAfter','architectureBefore'])if(r[tag]){fs.writeFileSync(shots+'/'+row.id+'-'+tag+'.png',Buffer.from(r[tag],'base64'));delete r[tag];}
 fs.writeFileSync(shots+'/'+row.id+'.json',JSON.stringify({...row,...r,status:'rendered'}));complete++;if(complete%10===0||complete===1)console.log(complete,row.entry,r.roads,r.buildings);
 }catch(e){fs.writeFileSync(shots+'/'+row.id+'.json',JSON.stringify({...row,status:'render-error',error:e.message.slice(0,300)}));console.log('ERROR',row.entry,e.message.slice(0,150));}
 if(errors.length){console.log('Browser errors',errors.slice(0,5));break;}
 }
 console.log('Rendered',complete,'remaining',queue.length,'errors',errors.length);
}finally{await browser.close();server.close();}
