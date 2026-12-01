/// <reference lib="webworker" />

import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { clientsClaim } from 'workbox-core';
import { registerRoute, setCatchHandler } from 'workbox-routing';
import { NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';

declare const self: ServiceWorkerGlobalScope;

self.skipWaiting();
clientsClaim();

cleanupOutdatedCaches();

// Use the precached shell as the only offline HTML fallback so its asset
// hashes match the worker's build.
registerRoute(
  ({ request, url }) => request.mode === 'navigate' && url.origin === self.location.origin && !url.pathname.startsWith('/api/'),
  new NetworkOnly(),
);

// Precache build assets injected by Workbox at build time.
precacheAndRoute(self.__WB_MANIFEST);

// Account responses contain private material and must never survive sign-out
// in a shared service-worker cache. Static assets remain available offline.
registerRoute(
  ({ url }) => url.hostname.endsWith('supabase.co') || url.pathname.startsWith('/api/'),
  new NetworkOnly(),
);
self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([caches.delete('api-cache'), caches.delete('app-pages')]));
});

// Videos: always network-only (avoid range/caching issues).
registerRoute(({ url }) => url.pathname.includes('/videos/'), new NetworkOnly());

// Other same-origin requests: SWR for speed.
registerRoute(
  ({ url }) => url.origin === self.location.origin,
  new StaleWhileRevalidate({
    cacheName: 'app-cache',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 }),
    ],
  })
);

// Offline fallback for navigations.
setCatchHandler(async ({ request, url }) => {
  if (request.mode === 'navigate' && url.origin === self.location.origin && !url.pathname.startsWith('/api/')) {
    try {
      const shell = await matchPrecache('/index.html');
      if (shell) return shell;
    } catch {
      // Cache Storage can be unavailable even when the worker is active.
    }
    return new Response('Curve is offline. Reconnect and reload to continue.', { status: 503 });
  }
  return Response.error();
});

// Push notifications
self.addEventListener('push', (event) => {
  let data: any = {};
  try {
    data = event.data?.json() ?? {};
  } catch {
    data = { title: 'Notification', body: event.data?.text?.() };
  }

  const title = data.title || 'Notification';
  const options: NotificationOptions = {
    body: data.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    data: { url: data.url || '/' },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  event.waitUntil(
    (async () => {
      try {
        const rawUrl = (event.notification as any)?.data?.url || '/';
        const url = new URL(rawUrl, self.location.origin);
        if (!url.searchParams.has('fullscreen')) url.searchParams.set('fullscreen', '1');

        const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of allClients) {
          if (client.url === url.toString()) return (client as WindowClient).focus();
        }

        return self.clients.openWindow(url.toString());
      } catch {
        return self.clients.openWindow('/?fullscreen=1');
      }
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = (event as ExtendableMessageEvent).data;
  if (!data || !data.type) return;

  if (data.type === 'SHOW_NOTIFICATION') {
    const payload = data.payload || {};
    const title = payload.title || 'Notification';
    const options: NotificationOptions & { actions?: Array<{ action: string; title: string; icon?: string }> } = {
      body: payload.body,
      icon: payload.icon || '/pwa-192x192.png',
      badge: payload.badge || '/pwa-192x192.png',
      tag: payload.tag,
      requireInteraction: payload.requireInteraction || false,
      actions: payload.actions || [],
      data: { url: payload.url || '/' },
    };
    (event as ExtendableMessageEvent).waitUntil(self.registration.showNotification(title, options));
  }
});
