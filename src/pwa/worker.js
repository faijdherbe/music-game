// Service worker. The build fills in the version and the list of files, see plugin.ts.
const PREFIX = 'buzzer-'
const CACHE = PREFIX + '__VERSION__'
const FILES = __FILES__
const PAGE_TIMEOUT_MS = 4000

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    // Skip the browser cache, so files of two versions never mix.
    await cache.addAll(FILES.map(file => new Request(file, {cache: 'reload'})))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})

// Every file has one version, whatever headers the browser or server adds.
const cached = async request => (await caches.open(CACHE)).match(request, {ignoreVary: true})

// The newest page first: all devices in a room need the same version.
const page = async request => {
  try {
    const response = await fetch(request.url, {cache: 'no-cache', signal: AbortSignal.timeout(PAGE_TIMEOUT_MS)})
    if (response.ok) return response
  } catch {
    // Offline or too slow. Use the stored page.
  }
  return (await cached('./')) ?? Response.error()
}

self.addEventListener('fetch', event => {
  const {request} = event
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  if (request.mode === 'navigate') event.respondWith(page(request))
  else event.respondWith(cached(request).then(response => response ?? fetch(request)))
})
