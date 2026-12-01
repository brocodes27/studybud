/// <reference lib="webworker" />

import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { clientsClaim } from 'workbox-core';
import { registerRoute, setCatchHandler } from 'workbox-routing';
import { NetworkFirst, NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';

declare const self: ServiceWorkerGlobalScope;

self.skipWaiting();
clientsClaim();

cleanupOutdatedCaches();

// Fetch the current app shell on navigation; retain a shell for offline use.
registerRoute(
  ({ request, url }) => request.mode === 'navigate' && url.origin === self.location.origin && !url.pathname.startsWith('/api/'),
  new NetworkFirst({
    cacheName: 'app-pages',
    networkTimeoutSeconds: 4,
    fetchOptions: { cache: 'no-store' },
    plugins: [
      new CacheableResponsePlugin({ statuses: [200] }),
      new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 7 }),
    ],
  }),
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
  event.waitUntil(caches.delete('api-cache'));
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
setCatchHandler(async ({ request }) => {
  if (request.mode === 'navigate') {
    return (await matchPrecache('/index.html')) ?? new Response('Curve is offline. Reconnect and reload to continue.', { status: 503 });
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
