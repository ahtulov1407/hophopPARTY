const CACHE='hophopPARTY-R02.1-1'
const PATHS=['./','./index.html','./style.css?v=2.1','./js/app.js?v=2.1','./js/content.js','./js/audio.js','./js/storage.js','./js/engine.js?v=2.1',...['words','forfeits','quiz_exact','quiz_estimation','rap_words'].flatMap(k=>['./data/'+k+'.json','./data/r02/'+k+'.json'])]
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(PATHS))))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('hophopPARTY-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
 e.respondWith(caches.open(CACHE).then(async c=>await c.match(e.request)||fetch(e.request)))
})
