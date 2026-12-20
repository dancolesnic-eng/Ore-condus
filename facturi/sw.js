const C='facturi-v11';
const F=['./','index.html','doc.js?v=11','logo.js?v=11','qrcode.js','jspdf.umd.min.js','manifest.json','icon-192.png','icon-512.png','fonts/corm-latin.woff2','fonts/corm-ext.woff2','fonts/inter-latin.woff2','fonts/inter-ext.woff2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('facturi-')&&x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
// Rețeaua întâi (ca să vină actualizările), cache-ul când nu e internet.
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{if(r.ok){const cl=r.clone();caches.open(C).then(c=>c.put(e.request,cl))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('index.html'))))});
