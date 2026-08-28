// public/sw.js — minimal service worker, just enough to make the site installable as a PWA.
// Does NOT cache pages, so updates always show immediately.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => event.respondWith(fetch(event.request)));
