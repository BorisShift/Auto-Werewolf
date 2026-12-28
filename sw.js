/* Service worker de Auto-Werewolf: permite instalar la app y abrirla rápido.
   - Archivos de la app (index, engine, i18n, íconos): primero la red, con un límite de 3 segundos; si no responde, la copia guardada.
     Así cada cambio que subas llega enseguida, pero con mala señal la app igual abre.
   - Librerías de Firebase, la del QR y fuentes (tienen la versión en la dirección y no cambian): primero la copia guardada.
   - Todo lo demás (la base de datos en tiempo real, App Check, reCAPTCHA) no se toca.
   Al cambiar la lista de archivos o la estrategia, subí el número de VERSION para que se renueve la caché. */
const VERSION='auto-werewolf-v23';
const SHELL=['./','./index.html','./styles.css','./app.js','./state.js','./ui.js','./guide.js','./bots.js','./host.js','./player.js','./view.js','./firebase.js','./audio.js','./speech.js','./summary.js','./engine.js','./i18n.js','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/apple-touch-icon.png'];
const CDN=/^https:\/\/(www\.gstatic\.com\/firebasejs\/|fonts\.googleapis\.com\/|fonts\.gstatic\.com\/|cdnjs\.cloudflare\.com\/ajax\/libs\/qrcode-generator\/)/;
/* Librería del QR de la mesa: se guarda al instalar, así el QR aparece aunque la mesa pierda la conexión.
   Si no se puede descargar en ese momento, la instalación sigue igual y se guarda la primera vez que se use. */
const QR='https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(VERSION).then(c=>c.addAll(SHELL).then(()=>c.add(QR).catch(()=>{}))));
});
self.addEventListener('message',e=>{
  if(e.data&&e.data.type==='SKIP_WAITING')self.skipWaiting();
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});

const timeout=(p,ms)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('timeout')),ms);p.then(v=>{clearTimeout(t);res(v)},e=>{clearTimeout(t);rej(e)})});

self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin===self.location.origin){
    e.respondWith((async()=>{
      const cache=await caches.open(VERSION);
      try{
        const res=await timeout(fetch(req),3000);
        if(res.ok)cache.put(req,res.clone());
        return res;
      }catch(err){
        /* Sin red: la copia guardada. Ignora ?sim / ?test al buscar, así la app abre igual. */
        return (await cache.match(req,{ignoreSearch:true}))||(req.mode==='navigate'?await cache.match('./index.html'):undefined)||Response.error();
      }
    })());
  }else if(CDN.test(req.url)){
    e.respondWith((async()=>{
      const cache=await caches.open(VERSION),hit=await cache.match(req);
      if(hit)return hit;
      const res=await fetch(req);
      if(res.ok||res.type==='opaque')cache.put(req,res.clone());
      return res;
    })());
  }
});
