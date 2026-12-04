"use client";

import { useEffect } from "react";

/**
 * Installs public/sw.js so the app opens without signal (production only:
 * in development it would serve stale code over hot reloading). Once it's
 * running, it's told which files this page loaded and asked to save the
 * main screens, so they're ready offline.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        const urls = performance
          .getEntriesByType("resource")
          .map((e) => e.name)
          .filter((u) => u.startsWith(location.origin + "/_next/static/"));
        reg.active?.postMessage({ type: "save-assets", urls });
        // Only worth saving the main screens once signed in.
        if (!location.pathname.startsWith("/login")) reg.active?.postMessage({ type: "save-app-pages" });
      })
      .catch(() => {
        // Offline support is a bonus; the app works without it.
      });
  }, []);
  return null;
}
