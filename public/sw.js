const CACHE = 'verdant-public-3'
self.addEventListener('install', (e) =>
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/offline.html', '/leaf.svg']))),
)
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/'))
    return
  if (e.request.mode === 'navigate')
    e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')))
  else if (u.pathname.startsWith('/images/'))
    e.respondWith(
      caches.open(CACHE).then(async (c) => {
        const cached = await c.match(e.request)
        if (cached) return cached
        const r = await fetch(e.request)
        if (r.ok) await c.put(e.request, r.clone())
        return r
      }),
    )
})
