import {bakeSouthAfricaStarters} from './bake-south-africa-starters.mjs';
import {bakePublicPlaces} from './bake-public-places.mjs';
import {bakeWorldStarters} from './bake-world-starters.mjs';
import {bakeJapanStarters} from './bake-japan-starters.mjs';
import {compactRegionTopology} from './compact-region-topology.mjs';
import {bakeAdminLabels} from './bake-admin-labels.mjs';
import {bakeExpandedPlaces} from './bake-expanded-places.mjs';
import linzMurchison from '../src/data/local/linz-murchison.json' with {type:'json'};
// Bundles src/ with esbuild and inlines the baked packs: one file, runs from file://.
import { build } from 'esbuild';
import {readPack,writePack} from '../src/data/pack.js';
import {encodeLaunchWorld} from '../src/data/world-launch.js';
import {BakedTiles} from '../src/data/bakedtiles.js';
import {makeNycLaunch,NYC_LAUNCH} from '../src/data/nyc-launch.js';
import {tileBounds} from '../src/core/tiles.js';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

// npm run build          -> dist/meridian.html (one file, everything inlined, works offline and in the Claude artifact)
// npm run build -- --web -> dist/web/ (index.html + deflated packs beside it; New York loads in the background) for GitHub Pages
const WEB = process.argv.includes('--web');
const out = process.argv.filter((a) => !a.startsWith('--'))[2] || (WEB ? 'dist/web/index.html' : 'dist/meridian.html');
const mapSource = 'data/starter-map';
let mapManifest = JSON.parse(fs.readFileSync(mapSource + '/manifest.json', 'utf8'));
const roadKeys=mapManifest.roadOnlyEntries??[];
let launchMapKeys=[...mapManifest.entries,...roadKeys];
if(WEB){
 const dir=out.replace(/[^/]+$/,'');
 fs.mkdirSync(dir+'data',{recursive:true});
 fs.cpSync('public/app',dir+'app',{recursive:true});
 fs.cpSync(mapSource,dir+'data/starter-map',{recursive:true});
 mapManifest=await bakeJapanStarters(dir+'data/starter-map',mapManifest);
 launchMapKeys=[...mapManifest.entries,...roadKeys];
 mapManifest=await bakeSouthAfricaStarters(dir+'data/starter-map',mapManifest);
 if(process.env.MERIDIAN_SKIP_WORLD_STARTERS!=='1')mapManifest=await bakeWorldStarters(dir+'data/starter-map',mapManifest);
 fs.writeFileSync(dir+'data/starter-map/manifest.json',JSON.stringify(mapManifest,null,2)+'\n');
 bakePublicPlaces(dir+'data/starter-map',dir+'data/public-places-v1',mapManifest);
 // Every deployment audits the supplied z14 road features, including newly
 // staged world-arrival packs. Fail the build if a mapped road is dropped.
 const roadAudit=execFileSync(process.execPath,['tools/audit-road-coverage.mjs',dir+'data/starter-map/vector/14'],{encoding:'utf8',maxBuffer:16*1024*1024,timeout:120000});
 fs.writeFileSync(dir+'data/road-coverage-report.json',roadAudit);
 console.log('Road source audit:',JSON.stringify(JSON.parse(roadAudit).totals));
}
// planet and moon maps sit beside the page and load only in space
{ const tdir = out.replace(/[^/]+$/, '') + 'tex'; fs.mkdirSync(tdir, { recursive: true }); fs.cpSync('public/tex', tdir, { recursive: true }); fs.cpSync('public/heights', out.replace(/[^/]+$/, '') + 'heights', { recursive: true }); fs.cpSync('public/phys', out.replace(/[^/]+$/, '') + 'phys', { recursive: true }); fs.cpSync('public/people', out.replace(/[^/]+$/, '') + 'people', { recursive: true }); fs.cpSync('public/scan', out.replace(/[^/]+$/, '') + 'scan', { recursive: true }); fs.cpSync('public/street', out.replace(/[^/]+$/, '') + 'street', { recursive: true }); if (!process.argv.includes('--artifact')) { if (fs.existsSync('public/city')) fs.cpSync('public/city', out.replace(/[^/]+$/, '') + 'city', { recursive: true }); fs.cpSync('public/bus', out.replace(/[^/]+$/, '') + 'bus', { recursive: true }); fs.cpSync('public/plateau', out.replace(/[^/]+$/, '') + 'plateau', { recursive: true }); const lib = out.replace(/[^/]+$/, '') + 'lib/draco'; fs.mkdirSync(lib, { recursive: true }); for (const f of ['draco_wasm_wrapper.js', 'draco_decoder.wasm']) fs.copyFileSync('node_modules/three/examples/jsm/libs/draco/gltf/' + f, lib + '/' + f); } }
const mapDefine = { __LATE__: String(WEB || process.argv.includes('--artifact')), __LOCAL_MAP__: String(process.argv.includes('--artifact')), __STARTER_MAP_KEYS__: JSON.stringify(WEB ? Object.fromEntries([...mapManifest.entries,...roadKeys].map(k => [k, true])) : {}) };
// the tile worker is bundled on its own and handed to the game as a string, so it can start from a blob: URL inside one file
const w = await build({ entryPoints: ['src/data/tileworker.js'], bundle: true, format: 'iife', minify: true, write: false, target: 'es2022', legalComments: 'none', define: mapDefine });
const dw = await build({ entryPoints: ['src/data/drapeworker.js'], bundle: true, format: 'iife', minify: true, write: false, target: 'es2022', legalComments: 'none', define: mapDefine });
// The Claude copy has a size limit: its big tables travel deflated inside the page and are unpacked, whole, as it starts.
const packedTables = { name: 'packed-tables', setup(b) { b.onLoad({ filter: /src[\\/]data[\\/].*\.json$/ }, (q) => { const t = fs.readFileSync(q.path); if (t.length < 60000) return null; const z = zlib.deflateSync(JSON.stringify(JSON.parse(t.toString('utf8'))), { level: 9 }).toString('base64'); return { loader: 'js', resolveDir: join(process.cwd(), 'src'), contents: `import { unzlibSync, strFromU8 } from 'three/addons/libs/fflate.module.js'; export default JSON.parse(strFromU8(unzlibSync(Uint8Array.from(atob('${z}'), (c) => c.charCodeAt(0)))));` }; }); } };
// Shapes stored as text in the data modules (rocks, trees, plants, props): the same bytes, deflated where that helps.
const r = await build({ entryPoints: ['src/main.js'], bundle: true, plugins:[compactRegionTopology, ...(process.argv.includes('--artifact') ? [packedTables] : [])], format: 'iife', minify: true, write: false, target: 'es2022', legalComments: 'none', define: { ...mapDefine, __TILE_WORKER_SRC__: JSON.stringify(w.outputFiles[0].text), __DRAPE_WORKER_SRC__: JSON.stringify(dw.outputFiles[0].text) } });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const ARTIFACT = process.argv.includes('--artifact');
// what the first minute can do without, in files of its own (src/core/late.js)
if (WEB || ARTIFACT) { const dir = out.replace(/[^/]+$/, '') + 'late/'; fs.mkdirSync(dir, { recursive: true }); const R = await import('../src/data/rock-shapes.js'), U = await import('../src/data/undergrowth.js'); for (const [n, d] of [['rocks', { ROCK_INDEX: R.ROCK_INDEX, ROCK_DATA: R.ROCK_DATA }], ['undergrowth', { UNDER_INDEX: U.UNDER_INDEX, UNDER_DATA: U.UNDER_DATA }]]) fs.writeFileSync(dir + n + '.bin', zlib.deflateSync(JSON.stringify(d), { level: 9 })); }
const pack = (f) => zlib.deflateSync(fs.readFileSync(f), { level: 9 }).toString('base64');
const tileFile = k => k + (k.startsWith('terrain/') ? '.png' : '.pbf');
let data,hostedAssets=[],worldPath,nycLaunchPath;
if (WEB) {
  const dir = out.replace(/[^/]+$/, '');
  fs.mkdirSync(dir + 'data', { recursive: true });
  // Map assets and verified regional arrival tiles were staged above.
  if(process.env.MERIDIAN_SKIP_ADMIN!=='1') {
    try {bakeAdminLabels(dir+'data/admin-v1');}
    catch(e){if(process.env.MERIDIAN_ADMIN_GEOJSON)throw e;console.warn('Optional admin labels unavailable:',String(e.message).slice(0,200));}
  }
  // Hosted-only lookup. Never add this gazetteer to the launch/offline precache.
  if(process.env.MERIDIAN_SKIP_GEONAMES!=='1') {
    try {bakeExpandedPlaces(dir + 'data/places-v1');}
    catch(e){if(process.env.MERIDIAN_GEONAMES_DIR)throw e;console.warn('Optional GeoNames build unavailable:',String(e.message).slice(0,200));}
  }
  if(process.env.MERIDIAN_SKIP_GB_TRAFFIC!=='1'){
    const scratch=fs.mkdtempSync(join(tmpdir(),'meridian-gb-'));
    try{
      const archive=process.env.MERIDIAN_GB_TRAFFIC_ZIP||join(scratch,'aadf.zip');
      if(!process.env.MERIDIAN_GB_TRAFFIC_ZIP)execFileSync('curl',['-fsSL','--max-time','35','https://storage.googleapis.com/dft-statistics/road-traffic/downloads/data-gov-uk/dft_traffic_counts_aadf.zip','-o',archive],{timeout:42000});
      execFileSync('python3',['tools/bake-gb-traffic.py',archive,'--hosted',dir+'data/gb-flow'],{stdio:'inherit',timeout:18000});
    }catch(err){if(process.env.MERIDIAN_GB_TRAFFIC_ZIP)throw err;console.warn('Optional GB counts unavailable; bundled counts remain.',String(err.message).slice(0,160));}
    finally{fs.rmSync(scratch,{recursive:true,force:true});}
  }
  const world=encodeLaunchWorld(readPack(fs.readFileSync('data/world.pack')));
  const launchBytes=zlib.deflateSync(writePack(world.header,world.arrays),{level:9});
  worldPath='data/world-launch.'+createHash('sha256').update(launchBytes).digest('hex').slice(0,16)+'.pack.z';
  fs.writeFileSync(dir+worldPath,launchBytes);
  // Legacy cached HTML may still request the old pack name. Never serve
  // the new encoding to an old decoder that does not know it.
  fs.writeFileSync(dir+'data/world.pack.z',zlib.deflateSync(fs.readFileSync('data/world.pack'),{level:9}));
  const nycRaw=fs.readFileSync('data/nyc.pack'),nyc=readPack(nycRaw);
  fs.writeFileSync(dir+'data/nyc.pack.z',zlib.deflateSync(nycRaw,{level:9}));
  const launch=makeNycLaunch(nyc,new BakedTiles(nyc));
  const launchNycBytes=zlib.deflateSync(writePack(launch.header,launch.arrays),{level:9});
  nycLaunchPath='data/nyc-launch.'+createHash('sha256').update(launchNycBytes).digest('hex').slice(0,16)+'.pack.z';
  fs.writeFileSync(dir+nycLaunchPath,launchNycBytes);
} else {
  // Claude's smaller copy includes the four LINZ town tiles and matching
  // elevation; other large starter packs remain hosted/full-download only.
  const localSet=new Set(Object.keys(linzMurchison).flatMap(key=>{
    const [x,y]=key.split('/').map(Number);
    return ['vector/14/'+key,`terrain/12/${x>>2}/${y>>2}`,`terrain/9/${x>>5}/${y>>5}`];
  }));
  const inline=Object.fromEntries([...mapManifest.entries,...roadKeys]
    .filter(k=>!process.argv.includes('--artifact')||localSet.has(k))
    .map(k=>[k,pack(mapSource+'/'+tileFile(k))]));
  // the Claude copy keeps its two big packs as plain files beside the page: a quarter smaller than text inside it, and quicker to open
  let packs;
  if (ARTIFACT) { // as on the website: the world in its short form and the district the game opens in first, the rest of New York behind it
    const dir = out.replace(/[^/]+$/, '') + 'pack/'; fs.mkdirSync(dir, { recursive: true }); const z = (f, b) => fs.writeFileSync(dir + f, zlib.deflateSync(b, { level: 9 })), nycRaw = fs.readFileSync('data/nyc.pack'), nyc = readPack(nycRaw);
    const world = encodeLaunchWorld(readPack(fs.readFileSync('data/world.pack'))), launch = makeNycLaunch(nyc, new BakedTiles(nyc)); z('world.bin', writePack(world.header, world.arrays)); z('nyc.bin', nycRaw); z('nyc-launch.bin', writePack(launch.header, launch.arrays));
    packs = '{world:{url:"pack/world.bin",request:F("pack/world.bin")},nyc:{url:"pack/nyc.bin",lazy:true},nycLaunch:{url:"pack/nyc-launch.bin",timeout:20000,request:F("pack/nyc-launch.bin")}}'; }
  else packs = `{world:"${pack('data/world.pack')}",nyc:"${pack('data/nyc.pack')}"}`;
  data = `const F=(u)=>{const r=fetch(u,{priority:"high"});r.catch(()=>{});return r};window.__MERIDIAN_DATA__=${packs};window.__MERIDIAN_INLINE_MAP__=${JSON.stringify(inline)};`;
}
const depthDir='data/bathymetry';
const depthManifest=JSON.parse(fs.readFileSync(depthDir+'/manifest.json','utf8'));
const depthPacks=depthManifest.filter(g=>!process.argv.includes('--artifact')||!g.wrap).map(({files,sha256,...g})=>({...g,data:files.map(f=>fs.readFileSync(depthDir+'/'+f,'utf8').trim()).join('')}));
const population = fs.readFileSync('data/crowd-population.json', 'utf8').trim();
if(ARTIFACT){const dir=out.replace(/[^/]+$/,'');fs.writeFileSync(dir+'late/survey.bin',zlib.deflateSync(JSON.stringify({depth:depthPacks,population:JSON.parse(population)}),{level:9}));
  const cw=await build({entryPoints:['src/world/city-mesh-worker.js'],bundle:true,format:'iife',minify:true,write:false,target:'es2022',legalComments:'none'});fs.writeFileSync(dir+'late/citymesh.bin',zlib.deflateSync(cw.outputFiles[0].contents,{level:9}));
  data+=`{const Z=async(u)=>new Response((await (await fetch(u)).blob()).stream().pipeThrough(new DecompressionStream("deflate")));window.__MERIDIAN_SURVEY_START__=()=>Z("late/survey.bin").then(r=>r.json()).catch(()=>null);window.__MERIDIAN_CITY_WORKER_READY__=Z("late/citymesh.bin").then(r=>r.text()).then(t=>URL.createObjectURL(new Blob([t],{type:"text/javascript"})));window.__MERIDIAN_CITY_WORKER_READY__.catch(()=>{});}`;}
else if(!WEB){data+='window.__MERIDIAN_DEPTH__='+JSON.stringify(depthPacks)+';';data+='window.__MERIDIAN_POPULATION__='+population+';';}
else {
  const dir=out.replace(/[^/]+$/,'');
  const hash=s=>createHash('sha256').update(s).digest('hex').slice(0,16);
  const engine='engine.'+hash(js)+'.js',surveyText=JSON.stringify({depth:depthPacks,population:JSON.parse(population)}),survey='data/survey.'+hash(surveyText)+'.json';
  fs.writeFileSync(dir+engine,js);fs.writeFileSync(dir+survey,surveyText);
  const lw=await build({entryPoints:['src/data/launch-worker.js'],bundle:true,format:'iife',minify:true,write:false,target:'es2022',legalComments:'none'});
  const worker='launch.'+hash(lw.outputFiles[0].text)+'.js';
  const cw=await build({entryPoints:['src/world/city-mesh-worker.js'],bundle:true,format:'iife',minify:true,write:false,target:'es2022',legalComments:'none'});
  const cityWorker='citymesh.'+hash(cw.outputFiles[0].text)+'.js';
  fs.writeFileSync(dir+cityWorker,cw.outputFiles[0].contents);
  fs.writeFileSync(dir+worker,lw.outputFiles[0].contents);
  hostedAssets=[engine,survey,worker,nycLaunchPath,cityWorker];
  // Decode the global map in parallel with the engine. Optional surveys start
  // after the first above-ground game frame (or immediately for a saved dive).
  const launchBounds=tileBounds(NYC_LAUNCH.x,NYC_LAUNCH.y,NYC_LAUNCH.z);
  data=`window.__MERIDIAN_HOSTED__=true;window.__MERIDIAN_CITY_WORKER_URL__="${cityWorker}";
window.__MERIDIAN_DATA__={world:{url:"${worldPath}"},nyc:{url:"data/nyc.pack.z",lazy:true},nycLaunch:{url:"${nycLaunchPath}",timeout:10000}};
window.__MERIDIAN_WORLD_READY__=new Promise((resolve,reject)=>{let w,t;const done=(err,value)=>{clearTimeout(t);w?.terminate();err?reject(err):resolve(value)};try{w=new Worker("${worker}");w.onmessage=e=>done(e.data.error?Error(e.data.error):null,e.data.world);w.onerror=()=>done(Error("Launch worker unavailable"));t=setTimeout(()=>done(Error("Launch worker timed out")),20000);w.postMessage(new URL("${worldPath}",document.baseURI).href)}catch(e){done(e)}});window.__MERIDIAN_WORLD_READY__.catch(()=>{});
try{const saved=JSON.parse(localStorage.getItem('meridian.save.v1')||'null'),h=saved?.hero||{lat:40.758,lon:-73.9855},b=${JSON.stringify(launchBounds)};
if(h.lat>=b.south&&h.lat<=b.north&&h.lon>=b.west&&h.lon<b.east&&!saved?.world?.destroyed?.some(k=>typeof k!=='string')){
 const r=window.__MERIDIAN_DATA__.nycLaunch;r.request=window.__MERIDIAN_WORLD_READY__.catch(()=>null).then(()=>fetch(r.url,{priority:'high',signal:AbortSignal.timeout(10000)}));r.request.catch(()=>{});
}}catch{}
window.__MERIDIAN_SURVEY_START__=()=>fetch("${survey}",{priority:"low"}).then(r=>r.ok?r.json():null).catch(()=>null);`;
}
if (!WEB && !process.argv.includes('--artifact')) data += 'window.__MERIDIAN_RAPIER__="' + fs.readFileSync('public/phys/rapier.bin').toString('base64') + '";';
if (ARTIFACT) { const dir = out.replace(/[^/]+$/, '') + 'street/'; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir + 'ny', { recursive: true }); for (const f of fs.readdirSync('public/street').filter(f => /^(150|151)-(191|192|193)\.bin$/.test(f))) fs.copyFileSync('public/street/' + f, dir + f); const lon = x => x / 16384 * 360 - 180, lat = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 16384))) * 180 / Math.PI; for (const f of fs.readdirSync('public/street/ny').filter(f => { const [x, y] = f.slice(0, -4).split('-').map(Number), a = lat(y + .5), o = lon(x + .5); return a > 40.695 && a < 40.80 && o > -74.02 && o < -73.93; })) fs.copyFileSync('public/street/ny/' + f, dir + 'ny/' + f); }
else if (!WEB) { const near = fs.readdirSync('public/street').filter(f => /^(150|151)-(191|192|193)\.bin$/.test(f)); data += 'window.__MERIDIAN_STREET__=' + JSON.stringify(Object.fromEntries(near.map(f => [f.slice(0, -4), fs.readFileSync('public/street/' + f).toString('base64')]))) + ';';   if (fs.existsSync('public/street/ny')) { const lon = x => x / 16384 * 360 - 180, lat = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 16384))) * 180 / Math.PI, core = fs.readdirSync('public/street/ny').filter(f => { const [x, y] = f.slice(0, -4).split('-').map(Number), a = lat(y + .5), o = lon(x + .5); return a > 40.695 && a < 40.80 && o > -74.02 && o < -73.93; }); data += 'window.__MERIDIAN_NY__=' + JSON.stringify(Object.fromEntries(core.map(f => [f.slice(0, -4), fs.readFileSync('public/street/ny/' + f).toString('base64')]))) + ';'; console.log('inline New York lots:', core.length); } } // New York's street furniture works without a network
const notices=['allweather','weeds','watery'].map(id=>fs.readFileSync(`src/vendor/${id}/LICENSE`,'utf8')).join('\n');
const html = `<!doctype html><!-- Third-party notices
${notices}
--><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">${WEB?'<link rel="manifest" href="app/manifest.webmanifest"><link rel="apple-touch-icon" href="app/icon-180.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="theme-color" content="#0b1220">':''}<title>Meridian</title><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%230b1a3a'/%3E%3Cpath d='M16 4l3 9 9 3-9 3-3 9-3-9-9-3 9-3z' fill='%23f0c24b'/%3E%3C/svg%3E"><meta name="description" content="Fly an original superhero over the real Earth: real buildings, roads and terrain streamed from OpenStreetMap.">
<style>html,body{margin:0;height:100%;background:#0b1220;overflow:hidden;font-family:system-ui,sans-serif}</style></head><body>
${WEB?`<main id="mboot" role="status" style="position:fixed;inset:0;display:grid;place-content:center;text-align:center;color:#eceff8"><h1 style="letter-spacing:.14em;margin:0 0 12px">MERIDIAN</h1><div>Loading Earth…</div></main><script defer src="${hostedAssets[0]}"></script><script>${data}</script>`:`${ARTIFACT?'<main id="mboot" role="status" style="position:fixed;inset:0;display:grid;place-content:center;text-align:center;color:#eceff8"><h1 style="letter-spacing:.14em;margin:0 0 12px">MERIDIAN</h1><div>Loading Earth…</div></main>':''}<script>${data}</script><script>${js}</script>`}</body></html>`;
fs.mkdirSync(out.replace(/[^/]+$/, '') || '.', { recursive: true });
fs.writeFileSync(out, html);
if(WEB) {
  const dir = out.replace(/[^/]+$/, '');
  const files=['index.html',...hostedAssets,worldPath,'data/nyc.pack.z','late/rocks.bin','late/undergrowth.bin','data/starter-map/manifest.json',...launchMapKeys.map(k=>'data/starter-map/'+tileFile(k)),
    ...fs.readdirSync('public/street').filter(n=>n.endsWith('.bin')).sort().map(n=>'street/'+n),
    ...fs.readdirSync('public/tex').filter(n=>/\.(jpg|png)$/.test(n)).sort().map(n=>'tex/'+n)];
  const template=fs.readFileSync('src/offline/sw.template.js','utf8');
  const h=createHash('sha256').update(template);
  const hashes={};
  for(const name of files){const bytes=fs.readFileSync(dir+name);h.update(name).update(bytes);hashes[name]=createHash('sha256').update(bytes).digest('hex');}
  fs.writeFileSync(dir+'sw.js',template.replace('__OFFLINE_RELEASE__',JSON.stringify(h.digest('hex').slice(0,20))).replace('__OFFLINE_FILES__',JSON.stringify(files)).replace('__OFFLINE_CORE__',JSON.stringify(['index.html',...hostedAssets,worldPath])).replace('__OFFLINE_HASHES__',JSON.stringify(hashes)));
}
console.log(`${out}: ${(html.length / 1e6).toFixed(1)} MB (js ${(js.length / 1e3).toFixed(0)} KB)`);
