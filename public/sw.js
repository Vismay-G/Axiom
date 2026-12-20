/* AXIOM Service Worker — Network-First HTML, Network-Only /api/*, Cache-First Static Assets */

const CACHE_VERSION = 'axiom-shell-v1';
const PRECACHE_URLS = [
  '/manifest.webmanifest',
  '/axiom.svg',
  '/axiom-32x32.png',
  '/axiom.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-512-maskable.png',
];

const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#111113" />
    <title>AXIOM — Offline</title>
    <style>
      :root {
        color-scheme: light dark;
      }
      body {
        margin: 0;
        min-height: 100vh;
        display: grid;
        place-items: center;
        padding: 24px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        background: #f2f4f7;
        color: #0f172a;
      }
      @media (prefers-color-scheme: dark) {
        body {
          background: #141416;
          color: #f4f4f5;
        }
        .card {
          background: #1d1d21 !important;
          border-color: #2a2a30 !important;
        }
        .muted {
          color: #a1a1aa !important;
        }
        button {
          background: #ffffff !important;
          color: #111113 !important;
        }
      }
      .card {
        width: 100%;
        max-width: 400px;
        background: #ffffff;
        border: 1px solid #e4e7ec;
        border-radius: 24px;
        padding: 28px 24px;
        text-align: center;
        box-shadow: 0 8px 30px rgba(15, 23, 42, 0.06);
      }
      .badge {
        display: inline-block;
        padding: 4px 10px;
        border-radius: 9999px;
        background: #111113;
        color: #ffffff;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.12em;
        margin-bottom: 14px;
      }
      h1 {
        margin: 0 0 8px;
        font-size: 20px;
        font-weight: 700;
      }
      .muted {
        margin: 0 0 20px;
        font-size: 14px;
        line-height: 1.5;
        color: #475569;
      }
      button {
        border: 0;
        border-radius: 9999px;
        background: #111113;
        color: #ffffff;
        padding: 10px 20px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
      }
    </style>
  </head>
  <body>
    <main class="card">
      <div class="badge">AXIOM</div>
      <h1>You're currently offline</h1>
      <p class="muted">
        Reconnect to Wi-Fi or mobile data to load live market quotes, AMFI NAVs, crypto prices, and valuation models.
      </p>
      <button type="button" onclick="window.location.reload()">Retry Connection</button>
    </main>
  </body>
</html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url))),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 1. Network-Only for live market, AMFI, crypto, export, and news APIs
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(fetch(request));
    return;
  }

  // 2. Network-First for HTML navigations with clean offline fallback
  if (
    request.mode === 'navigate' ||
    (request.headers.get('accept') || '').includes('text/html')
  ) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            void caches.open(CACHE_VERSION).then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(async () => {
          const cachedShell = await caches.match('/');
          if (cachedShell) return cachedShell;
          return new Response(OFFLINE_FALLBACK_HTML, {
            status: 503,
            statusText: 'Service Unavailable',
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
            },
          });
        }),
    );
    return;
  }

  // 3. Cache-First for Vite content-hashed immutable /assets/*
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            void caches
              .open(CACHE_VERSION)
              .then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
    return;
  }

  // 4. Stale-While-Revalidate for icons, manifest, and static files
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            void caches
              .open(CACHE_VERSION)
              .then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    }),
  );
});
