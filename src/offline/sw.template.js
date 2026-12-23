// Filled by build.mjs. Precache one complete, versioned release.
const RELEASE = __OFFLINE_RELEASE__;
const FILES = __OFFLINE_FILES__;
const CORE = __OFFLINE_CORE__;
// SHA-256 of each deployed file, including stable-name map and texture files.
const HASHES = __OFFLINE_HASHES__;
const CORE_ONLY=!!self.location&&new URL(self.location.href).searchParams.has('core');
const SCOPE = new URL(self.registration.scope);
const PREFIX = 'meridian-shell-' + SCOPE.pathname + ':';
const CACHE = PREFIX + RELEASE+(CORE_ONLY?':core':'');
const url = name => new URL(name,SCOPE).href;
const files = new Set(FILES.map(url));
const hashes = new Map(Object.entries(HASHES).map(([name,hash])=>[url(name),hash]));

// Limit parallel downloads on phone connections. An interrupted install must
// never promote a partial release, and repairing an active release keeps its good files.
const BATCH=8;
let repairTask;
async function present(cache){
 const missing=[];
 for(const href of files) { const r=await cache.match(href); if(!r?.ok)missing.push(href); }
 return missing;
}
async function verified(href,response){
 if(!response?.ok||!hashes.has(href))return false;
 try{
  const bytes=await response.clone().arrayBuffer();
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  return Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')===hashes.get(href);
 }catch{return false;}
}
// Reuse exact bytes from an earlier installation, not merely identical URLs.
// This works even when upgrading from an older worker with no hash manifest.
// Never read unrelated world-area caches; those remain separately pinned.
async function previousCaches(){
 const keys=(await caches.keys()).filter(k=>k.startsWith(PREFIX)&&k!==CACHE);
 return Promise.all(keys.map(k=>caches.open(k)));
}
async function fill(cache,missing,sources=[]){
 for(let i=0;i<missing.length;i+=BATCH){
  // Wait for all writes in the batch to settle before deleting a failed
  // candidate. Otherwise concurrent puts could recreate a partial cache.
  const results=await Promise.allSettled(missing.slice(i,i+BATCH).map(async href=>{
   for(const old of sources){
    const response=await old.match(href);
    if(await verified(href,response)){await cache.put(href,response);return;}
   }
   const preferHttpCache=CORE_ONLY&&href!==url('index.html');
   let response=await fetch(new Request(href,{cache:preferHttpCache?'force-cache':'reload'}));
   let ok=await verified(href,response);
   if(!ok&&preferHttpCache){response=await fetch(new Request(href,{cache:'reload'}));ok=await verified(href,response);}
   if(!ok)throw Error('Offline file unavailable or changed during download');
   await cache.put(href,response);
  }));
  const failed=results.find(r=>r.status==='rejected');
  if(failed)throw failed.reason;
 }
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  try { await fill(cache,CORE_ONLY?CORE.map(url):[...files],await previousCaches()); }
  catch(error) { await caches.delete(CACHE); throw error; }
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await Promise.all((await caches.keys()).filter(k=>k.startsWith(PREFIX)&&k!==CACHE&&(!CORE_ONLY||k.endsWith(':core'))).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request, target=new URL(req.url);
  if(req.method!=='GET' || target.origin!==SCOPE.origin || req.headers.has('range')) return;
  const home=req.mode==='navigate' && [SCOPE.pathname,new URL('index.html',SCOPE).pathname].includes(target.pathname);
  if(!home && !files.has(target.href)) return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const key=home?url('index.html'):target.href;
    const stored=await cache.match(key);
    // An offline-installed copy used to intercept every online reload and
    // return its old HTML. Prefer a current network shell when connected.
    // Do not mix a newer HTML shell with the old complete offline pack.
    if(home&&self.navigator?.onLine!==false){
      try{const latest=await fetch(req,{cache:'no-cache',signal:AbortSignal.timeout(2500)});if(latest.ok)return latest;}catch{/* offline cached version below */}
    }
    if(stored?.ok)return stored;
    // A partially evicted shell can heal during normal online play.
    const response=await fetch(req);
    if(await verified(key,response)) { try{await cache.put(key,response.clone());}catch{/* Storage unavailable: play online anyway. */} }
    return response;
  })());
});
self.addEventListener('message',event=>{
  if(!['meridian-offline-status','meridian-offline-prepare'].includes(event.data)||!event.ports[0]) return;
  event.waitUntil((async()=>{
    let missing=files.size;
    try {
      const cache=await caches.open(CACHE);
      if(event.data==='meridian-offline-prepare'){
        repairTask??=(async()=>{try{await fill(cache,await present(cache),await previousCaches());}finally{repairTask=null;}})();
        await repairTask.catch(()=>{});
      }
      missing=(await present(cache)).length;
    }catch{/* Do not claim readiness when storage fails. */}
    event.ports[0].postMessage({ready:missing===0,files:files.size,missing,release:RELEASE,core:CORE_ONLY});
  })());
});
