const V = 'cq27-v9';
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'weather.js', 'data.js', 'sync.js', 'manifest.webmanifest', 'fonts/serif.woff2', 'img/icon-192.png', 'img/apple-touch-icon.png', ...'jfb hyd wujiang sanqiao liangjiang fly lzb eling zssl dlt huoguo jiuli xiannv cqk beicang huguang'.split(' ').flatMap(k => [`img/${k}.webp`, `img/t/${k}.webp`])];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cq27-') && k !== V && k !== 'cq27-voice2').map(k => caches.delete(k)))).then(() => self.clients.claim())));
const ranged = async (req, res) => {
  const r = req.headers.get('range'); if (!r || !res) return res;
  const buf = await res.arrayBuffer(), m = /bytes=(\d*)-(\d*)/.exec(r) || [];
  let s = m[1] ? +m[1] : Math.max(0, buf.byteLength - (+m[2] || 0)), e = m[1] && m[2] ? Math.min(+m[2], buf.byteLength - 1) : buf.byteLength - 1;
  if (s >= buf.byteLength) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${buf.byteLength}` } });
  return new Response(buf.slice(s, e + 1), { status: 206, headers: { 'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg', 'Content-Range': `bytes ${s}-${e}/${buf.byteLength}`, 'Content-Length': e - s + 1, 'Accept-Ranges': 'bytes' } });
};
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  if (/\/voice\//.test(u.pathname)) return e.respondWith((async () => {
    const c = await caches.open('cq27-voice2'); let hit = await c.match(u.href);
    if (!hit) { const n = await fetch(u.href); if (!n.ok) return n; await c.put(u.href, n.clone()); hit = n; }
    return ranged(e.request, hit);
  })());
  e.respondWith((async () => {
    const c = await caches.open(V), hit = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('index.html'));
    return hit || fetch(e.request);
  })());
});
