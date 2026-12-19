// sw.js — opens SalePilot from the device, with or without a network.
//
// Every build gets its own cache holding the page and the files that build was
// made of. The page is always answered from that cache, so opening the app never
// waits for the network; a new build downloads behind it and takes over on the
// next open. The API is never touched here: no shop data passes through or is
// kept by this file.

// Filled in by the build (see swPrecache in vite.config.ts).
const BUILD = /*__BUILD__*/'dev';
const PRECACHE = /*__PRECACHE__*/[];

const BUILD_PREFIX = 'sp-build-';
const BUILD_CACHE = BUILD_PREFIX + BUILD;
const IMAGE_CACHE = 'sp-images-v1';
// Built files the precache leaves out (see vite.config.ts), kept once used.
const EXTRA_CACHE = 'sp-extra-v1';
const PAGE = '/index.html';

const isHtml = (response) => (response.headers.get('content-type') || '').includes('text/html');

/** Fetch one file of this build into its cache. Throws when it is not that file. */
async function store(cache, path) {
  // Already here: an install cut off by a bad connection carries on from there.
  if (path !== PAGE && await cache.match(path)) return;
  if (path.startsWith('/assets/')) {
    // The name changes with the content, so an older build's copy is the same file.
    const existing = await caches.match(path);
    if (existing && !isHtml(existing)) return cache.put(path, existing);
  }
  const response = await fetch(path, { cache: path.startsWith('/assets/') ? 'default' : 'no-cache' });
  if (!response.ok || (path !== PAGE && isHtml(response))) throw new Error(`Not in this build: ${path}`);
  if (path === PAGE) {
    // A deploy may land between this file and the page. A page from another
    // build would ask for files this cache does not have.
    const html = await response.clone().text();
    if (!PRECACHE.some(p => p.endsWith('.js') && html.includes(p))) throw new Error('Page is from another build');
  }
  await cache.put(path, response);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    if (PRECACHE.length) {
      const cache = await caches.open(BUILD_CACHE);
      const queue = [...PRECACHE];
      // Most of these are small, so the round trips cost more than the bytes: enough
      // at a time to finish within a short first visit, not so many as to starve it.
      await Promise.all(Array.from({ length: 8 }, async () => {
        while (queue.length) await store(cache, queue.shift());
      }));
      // Last: while the page is missing, this build is not complete.
      await store(cache, PAGE);
    }
    // Safe while an older page is open: its files stay (see activate).
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.disable(); } catch (_) { }
    }
    const names = await caches.keys();
    // This build and the one before it, for tabs still running that one.
    const previous = names.filter(n => n.startsWith(BUILD_PREFIX) && n !== BUILD_CACHE).pop();
    const keep = new Set([BUILD_CACHE, previous, IMAGE_CACHE, EXTRA_CACHE]);
    await Promise.all(names.map(name => keep.has(name) ? undefined : caches.delete(name)));
    await self.clients.claim();
  })());
});

// Background Sync: when the platform regains connectivity it fires this even if
// the tab is backgrounded. The queue + auth token live in the page, so the SW
// just nudges every open client to flush its offline queue.
async function notifyClientsToSync() {
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of clients) {
    client.postMessage({ type: 'flush-sync' });
  }
}

self.addEventListener('sync', (event) => {
  if (event.tag === 'salepilot-sync-mutations') {
    event.waitUntil(notifyClientsToSync());
  }
});

// Keep a runtime cache from growing without bound.
async function trimCache(cache, maxEntries) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - maxEntries; i++) await cache.delete(keys[i]);
}

/** Cache first; what is fetched is kept for next time. */
async function fromCache(request, cacheName, maxEntries, usable) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (usable(response)) {
    const copy = response.clone();
    caches.open(cacheName)
      .then(async (cache) => { await cache.put(request, copy); await trimCache(cache, maxEntries); })
      .catch(() => { /* storage full: still served */ });
  }
  return response;
}

async function openPage(request) {
  const cache = await caches.open(BUILD_CACHE);
  return (await cache.match(PAGE)) || fetch(request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Local development: always the network, so a rebuilt module is never stale.
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return;
  // The API's answers are private to a user and never belong in a shared cache.
  if (url.pathname.startsWith('/api/')) return;

  const sameOrigin = url.origin === self.location.origin;

  if (request.mode === 'navigate') {
    // A real file opened in a tab (a sample CSV, say) is not a page of the app.
    if (sameOrigin && (url.pathname === PAGE || !/\.[a-z0-9]+$/i.test(url.pathname)) && !url.pathname.startsWith('/.well-known/')) {
      event.respondWith(openPage(request));
    }
    return;
  }

  // Built files are named after their content, so a saved copy is never stale.
  if (sameOrigin && url.pathname.startsWith('/assets/')) {
    event.respondWith(fromCache(request, EXTRA_CACHE, 60, r => r.ok && !isHtml(r)));
    return;
  }

  if (request.destination === 'image') {
    event.respondWith(
      fromCache(request, IMAGE_CACHE, 200, r => (r.ok && !isHtml(r)) || r.type === 'opaque')
        .catch(() => new Response('', { status: 404 })));
    return;
  }

  // Other files of ours (manifest, sample files): fresh when possible.
  if (sameOrigin && url.pathname !== '/sw.js') {
    event.respondWith(fetch(request).catch(async () => (await caches.match(request)) || Response.error()));
  }
  // Anything else is another site's business and goes straight to the network.
});

// --- Push Notification Handlers ---

self.addEventListener('push', (event) => {
  if (!event.data) return;

  try {
    const rawData = event.data.json();

    // Handle FCM format (nested notification object) or direct format
    const notification = rawData.notification || rawData;
    const data = rawData.data || rawData;

    const title = notification.title || 'SalePilot Notification';
    const options = {
      body: notification.body || notification.message || 'New update available',
      icon: notification.icon || notification.imageUrl || '/images/salepilot.png',
      badge: '/vite.svg',
      data: {
        ...data,
        url: data.url || notification.url || '/'
      },
      vibrate: [100, 50, 100],
      actions: notification.actions || []
    };

    event.waitUntil(
      self.registration.showNotification(title, options)
    );
  } catch (error) {
    console.error('Error handling push event:', error);

    // Fallback if not JSON
    const text = event.data.text();
    event.waitUntil(
      self.registration.showNotification('SalePilot', {
        body: text,
        icon: '/images/salepilot.png'
      })
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const urlToOpen = event.notification.data?.url || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        // If a window is already open at this URL, focus it
        for (let client of windowClients) {
          if (client.url === urlToOpen && 'focus' in client) {
            return client.focus();
          }
        }
        // Otherwise open a new window
        if (self.clients.openWindow) {
          return self.clients.openWindow(urlToOpen);
        }
      })
  );
});
