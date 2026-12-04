/*
 * Trenches service worker: lets the installed app open without signal.
 *
 * - App code, fonts and icons: from the phone's copy when it has one (their
 *   URLs change whenever they change, so a saved copy is never stale).
 * - Pages: from the network when possible, saving a copy; offline, the last
 *   saved copy is shown. Logging from that copy goes into the offline outbox
 *   (src/lib/offline) and syncs later.
 * - Everything else (saving entries, sign-in, exports, API calls) always goes
 *   to the network and is never stored here.
 *
 * Saved pages hold the parent's data, so the login page deletes them (see
 * src/components/offline/clear-saved-pages.tsx). Bump VERSION to drop all
 * saved copies when this file's caching rules change.
 */
const VERSION = "v1";
const PAGES = `trenches-pages-${VERSION}`;
const ASSETS = `trenches-assets-${VERSION}`;

/** Main screens, saved in the background so they open offline even if not visited yet. */
const APP_PAGES = ["/", "/history", "/settings"];
/** Never saved: they're per-request or need a fresh server answer. */
const NETWORK_ONLY = ["/api/", "/auth/", "/login", "/signup", "/forgot-password", "/reset-password", "/sw.js"];

const isAsset = (path) =>
  path.startsWith("/_next/static/") ||
  path.startsWith("/icon") ||
  path.startsWith("/apple-icon") ||
  path === "/manifest.webmanifest";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = [PAGES, ASSETS];
      for (const name of await caches.keys()) {
        if (name.startsWith("trenches-") && !keep.includes(name)) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  const msg = event.data;
  if (msg?.type === "save-assets" && Array.isArray(msg.urls)) {
    event.waitUntil(saveAssets(msg.urls));
  } else if (msg?.type === "save-app-pages") {
    event.waitUntil(saveAppPages());
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (NETWORK_ONLY.some((p) => url.pathname === p || (p.endsWith("/") && url.pathname.startsWith(p)))) return;

  if (isAsset(url.pathname)) {
    event.respondWith(cacheFirst(request));
  } else if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request));
  }
  // Anything else (e.g. in-app navigation data) goes straight to the network.
  // If that fails, Next.js falls back to loading the page, which lands above.
});

async function cacheFirst(request) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  return res;
}

async function networkFirstPage(request) {
  const cache = await caches.open(PAGES);
  const key = pageKey(request.url);
  try {
    const res = await fetch(request);
    await remember(cache, key, res);
    return res;
  } catch {
    return (await cache.match(key)) ?? offlinePage();
  }
}

/** Save a signed-in page; a redirect to /login means signed out, so forget everything. */
async function remember(cache, key, res) {
  if (res.redirected && new URL(res.url).pathname === "/login") {
    await caches.delete(PAGES);
    return;
  }
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok || res.redirected || !type.includes("text/html")) return;
  const copy = res.clone();
  await cache.put(key, copy.clone());
  // Also keep the scripts and styles the page needs to work.
  const html = await copy.text();
  await saveAssets(html.match(/\/_next\/static\/[^"'\s<>)\\]+/g) ?? []);
}

/** History filters etc. share one saved copy per screen. */
function pageKey(href) {
  const url = new URL(href);
  return url.origin + url.pathname;
}

async function saveAppPages() {
  const cache = await caches.open(PAGES);
  await Promise.all(
    APP_PAGES.map(async (path) => {
      const key = self.location.origin + path;
      if (await cache.match(key)) return;
      try {
        await remember(cache, key, await fetch(path, { credentials: "same-origin" }));
      } catch {
        // Offline right now; it'll be saved on a later visit.
      }
    }),
  );
}

async function saveAssets(urls) {
  const cache = await caches.open(ASSETS);
  const unique = [...new Set(urls)].filter((u) => {
    try {
      const url = new URL(u, self.location.origin);
      return url.origin === self.location.origin && isAsset(url.pathname);
    } catch {
      return false;
    }
  });
  await Promise.all(
    unique.map(async (u) => {
      if (await cache.match(u)) return;
      try {
        const res = await fetch(u);
        if (res.ok) await cache.put(u, res);
      } catch {
        // Try again next time.
      }
    }),
  );
}

function offlinePage() {
  const html = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Offline · Trenches</title>
<style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center;color:#171717;background:#fff}
@media (prefers-color-scheme:dark){body{color:#ededed;background:#0a0a0a}}button{margin-top:16px;height:44px;padding:0 20px;border:0;border-radius:12px;background:#4f46e5;color:#fff;font-weight:600;font-size:16px}</style>
</head><body><main><h1>You're offline</h1><p>This page hasn't been saved on this phone yet.<br>Open Today once you have signal and it'll work offline after that.</p>
<button onclick="location.reload()">Try again</button></main></body></html>`;
  return new Response(html, { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
}
