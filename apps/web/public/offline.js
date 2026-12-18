// The app shell contains no account data. Supabase requests and signed files bypass this cache.
const name = "homelog-static-v1";
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("message", (event) => {
  if (event.data?.type !== "preload") return;
  const files = event.data.files.filter((url) =>
    url.startsWith(self.location.origin + "/_next/static/"),
  );
  event.waitUntil(
    caches
      .open(name)
      .then((cache) => cache.addAll(["/homes", ...new Set(files)])),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (url.origin !== self.location.origin || request.method !== "GET") return;
  if (request.mode === "navigate" && /^\/homes(\/|$)/.test(url.pathname)) {
    event.respondWith(
      fetch(request).catch(() =>
        caches.open(name).then((c) => c.match("/homes")),
      ),
    );
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches
        .open(name)
        .then(async (c) => (await c.match(request)) || fetch(request)),
    );
  }
});
