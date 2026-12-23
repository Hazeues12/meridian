// Filled by build.mjs. Precache one complete, versioned release.
const RELEASE = __OFFLINE_RELEASE__;
const FILES = __OFFLINE_FILES__;
const CORE = __OFFLINE_CORE__;
const CORE_ONLY=!!self.location&&new URL(self.location.href).searchParams.has('core');
const SCOPE = new URL(self.registration.scope);
const PREFIX = 'meridian-shell-' + SCOPE.pathname + ':';
const CACHE = PREFIX + RELEASE+(CORE_ONLY?':core':'');
const url = name => new URL(name,SCOPE).href;
const files = new Set(FILES.map(url));

// Limit parallel downloads on phone connections. An interrupted install must
// never promote a partial release, and repairing an active release keeps its good files.
const BATCH=8;
let repairTask;
async function present(cache){
 const missing=[];
 for(const href of files) { const r=await cache.match(href); if(!r?.ok)missing.push(href); }
 return missing;
}
async function fill(cache,missing,core=false){
 for(let i=0;i<missing.length;i+=BATCH)await cache.addAll(missing.slice(i,i+BATCH).map(href=>new Request(href,{cache:core&&href!==url('index.html')?'force-cache':'reload'})));
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  try { await fill(cache,CORE_ONLY?CORE.map(url):[...files],CORE_ONLY); }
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
    if(response.ok) { try{await cache.put(key,response.clone());}catch{/* Storage unavailable: play online anyway. */} }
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
        repairTask??=(async()=>{try{await fill(cache,await present(cache));}finally{repairTask=null;}})();
        await repairTask.catch(()=>{});
      }
      missing=(await present(cache)).length;
    }catch{/* Do not claim readiness when storage fails. */}
    event.ports[0].postMessage({ready:missing===0,files:files.size,missing,release:RELEASE,core:CORE_ONLY});
  })());
});
