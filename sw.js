// Gezinshub: kleine service worker zodat de hub als echte app installeert (zonder Chrome-icoontje).
// Hij bewaart niets: alles komt altijd vers van het net. Zonder internet toont hij een korte melding.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gezinshub</title>' +
    '<body style="margin:0;padding:24px;font:16px/1.5 system-ui,sans-serif;background:#FFF4F7;color:#3A1F2B">' +
    '<h1 style="color:#C7286A">Geen internet</h1><p>De gezinshub heeft internet nodig. Probeer het zo opnieuw.</p></body>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
