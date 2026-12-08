/* OliMoney — service worker
   Estratégia "rede primeiro": sempre tenta buscar a versão nova do site; se estiver sem internet,
   abre a última versão guardada. Dados do Supabase (outro domínio) nunca passam pelo cache. */
const CACHE = 'olimoney-v1';
self.addEventListener('install', e=>{ self.skipWaiting(); });
self.addEventListener('activate', e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch', e=>{
  const req = e.request;
  if(req.method!=='GET' || new URL(req.url).origin!==self.location.origin) return;
  e.respondWith(
    fetch(req).then(res=>{
      if(res.ok){ const copy = res.clone(); caches.open(CACHE).then(c=>c.put(req, copy)); }
      return res;
    }).catch(()=>caches.match(req))
  );
});
