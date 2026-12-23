const cacheName = 'easy-mind-map-v9.0.0';
const assets = [
  "./",
  "ar/",
  "fr/",
  "pwa.js",
  "manifest.webmanifest",
  "index.html",
  "app.js",
  "styles.css",
  "locales/ar.js",
  "locales/en.js",
  "locales/fr.js",
  "ar/index.html",
  "vendor/jspdf.js",
  "vendor/tailwind.js",
  "fr/index.html",
  "icons/icon-512.png",
  "icons/icon-180.png",
  "icons/icon-192.png"
];
self.addEventListener('install',event=>event.waitUntil(
 caches.open(cacheName).then(cache=>cache.addAll(assets.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'}))))
));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('easy-mind-map-')&&key!==cacheName)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||!url.href.startsWith(self.registration.scope)||req.headers.has('Authorization'))return;
 event.respondWith((async()=>{
 const cache=await caches.open(cacheName);
 return await cache.match(req,{ignoreSearch:true})||fetch(req)
 })())
});
