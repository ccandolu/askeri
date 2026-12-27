const path = new URL(self.registration.scope).pathname,
  key = "gozcu-web:" + path + ":v2.0";
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(key)
      .then((c) =>
        c.addAll([
          "./",
          "index.html",
          "style.css",
          "app.js",
          "field.js",
          "field.css",
          "satellite.min.js",
          "proj4.js",
          "lucide.min.js",
          "leaflet.css",
          "leaflet.js",
          "icon.png",
          "manifest.json",
          "mgrs.min.js",
          "suncalc.js",
          ...Array.from(
            { length: 9 },
            (_, i) =>
              "dem/" +
              (1209 + (i % 3)) +
              "-" +
              (802 + Math.floor(i / 3)) +
              ".png",
          ),
        ]),
      ),
  );
self.onactivate = (e) => e.waitUntil(self.clients.claim());
self.onfetch = (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(key);
      const hit = await cache.match(e.request, {
        ignoreSearch: e.request.mode === "navigate",
      });
      if (hit) return hit;
      if (
        e.request.url.startsWith(
          "https://s3.amazonaws.com/elevation-tiles-prod/",
        )
      ) {
        const area = await caches.open("gozcu-regions:" + path);
        const tile = await area.match(e.request);
        if (tile) return tile;
      }
      return fetch(e.request);
    })(),
  );
};
