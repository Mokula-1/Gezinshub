// Gezinshub: kleine service worker zodat de hub als echte app installeert (zonder Chrome-icoontje).
// Hij bewaart niets: alles komt altijd vers van het net. Zonder internet toont hij een korte melding.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hartjesheuvel</title>' +
    '<body style="margin:0;padding:24px;font:16px/1.5 system-ui,sans-serif;background:#FFF4F7;color:#3A1F2B">' +
    '<h1 style="color:#C7286A">Geen internet</h1><p>Hartjesheuvel heeft internet nodig. Probeer het zo opnieuw.</p></body>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});

// Meldingen: tonen wat api/push.js stuurt. Tik je erop, dan opent de hub op de plek waar de melding over gaat.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = {}; }
  const url = typeof d.url === 'string' && d.url.startsWith('/') ? d.url : '/';
  e.waitUntil(self.registration.showNotification(String(d.titel || 'Hartjesheuvel'), {
    body: String(d.tekst || ''), icon: '/icons/hh-melding-192.png', badge: '/icons/hh-melding-badge-96.png', data: { url }, tag: d.tag || undefined, renotify: !!d.tag
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    const w = ws.find(c => c.url.startsWith(self.location.origin));
    if (w) { w.postMessage({ go: url }); return w.focus(); }
    return self.clients.openWindow(url);
  }));
});

// De browser vernieuwt soms het abonnement (of het verloopt). Maak meteen een nieuw met dezelfde sleutel;
// bij het volgende openen zet de app het in push_subs (pushState), zodat meldingen blijven komen.
self.addEventListener('pushsubscriptionchange', e => {
  const key = e.oldSubscription && e.oldSubscription.options && e.oldSubscription.options.applicationServerKey;
  if (!key) return;
  e.waitUntil(self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }).catch(() => {}));
});
