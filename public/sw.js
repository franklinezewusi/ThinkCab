const CACHE_NAME = "thinkcab-v1";

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Always go to the network so live Supabase data is never stale
  if (event.request.method !== "GET") return;
  event.respondWith(fetch(event.request));
});