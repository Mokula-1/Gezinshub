// Hartjesheuvel: service worker. Zo installeert de hub als echte app (zonder Chrome-icoontje) en opent hij ook zonder internet.
// Met internet komt alles vers van het net (de app is dus altijd de nieuwste versie); lukt dat niet binnen 4 seconden,
// dan toont hij de laatst bewaarde versie. De gegevens zelf bewaart de app in localStorage (gezinshub-cache).
const CACHE = 'hh-app-1';
const SUPA = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';
const VAST = ['/', '/config.js', '/manifest.webmanifest', '/icons/hh2-badge.png', '/icons/hh2-logo.png', '/icons/hh2-64.png', '/icons/hh2-192.png', SUPA];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => Promise.allSettled(VAST.map(u => c.add(new Request(u, { cache: 'reload' }))))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('hh-app-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

const GEEN_NET = () => new Response(
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hartjesheuvel</title>' +
  '<body style="margin:0;padding:24px;font:16px/1.5 system-ui,sans-serif;background:#FFF4F7;color:#3A1F2B">' +
  '<h1 style="color:#C7286A">Geen internet</h1><p>Open Hartjesheuvel één keer met internet, daarna werkt hij ook zonder.</p></body>',
  { headers: { 'Content-Type': 'text/html; charset=utf-8' } });

// Eerst het net; bewaar wat binnenkomt. Geen net (of trager dan 4 s) en wel een bewaarde versie: die tonen.
function netEerst(req, sleutel) {
  const net = fetch(req).then(r => {
    if (r && r.ok) { const k = r.clone(); caches.open(CACHE).then(c => c.put(sleutel || req, k)).catch(() => {}); }
    return r;
  });
  const oud = () => caches.match(sleutel || req, { ignoreSearch: true });
  return new Promise(klaar => {
    let gedaan = false;
    const geef = r => { if (!gedaan && r) { gedaan = true; klaar(r); } };
    const t = setTimeout(() => oud().then(geef), 4000);
    net.then(r => { clearTimeout(t); geef(r); }).catch(() => { clearTimeout(t); oud().then(r => geef(r || (req.mode === 'navigate' ? GEEN_NET() : Response.error()))); });
  });
}
// Vaste bestanden met een versie in het adres (Supabase, lettertypes): eerst de bewaarde.
function bewaardEerst(req) {
  return caches.match(req).then(r => r || fetch(req).then(n => {
    if (n && (n.ok || n.type === 'opaque')) { const k = n.clone(); caches.open(CACHE).then(c => c.put(req, k)).catch(() => {}); }
    return n;
  }));
}
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (r.mode === 'navigate') { if (u.origin === self.location.origin && !u.pathname.startsWith('/api/')) e.respondWith(netEerst(r, '/')); return; }
  if (u.origin === self.location.origin) {
    if (/^\/(config\.js|manifest\.webmanifest|icons\/)/.test(u.pathname)) e.respondWith(netEerst(r));
    return;
  }
  if (r.url === SUPA || u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') e.respondWith(bewaardEerst(r));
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
