const CACHE_NAME = "zaki-pwa-v89";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./css/app.css",
  "./css/brand.css",
  "./js/config.js",
  "./js/brand.js",
  "./js/i18n.js",
  "./js/db.js",
  "./js/call.js",
  "./js/push.js",
  "./js/brand-ui.js",
  "./js/loup-garou.js",
  "./js/app.js",
  "./manifest.json",
  "./logo-renzer.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png",
  "./favicon-32.png",
  "./intro.webp",
  "./loading.webp",
  "./chess-card.png",
  "./loupgarou/loupgarou.jpg",
  "./loupgarou/araffemale.jpg",
  "./loupgarou/arafmale.jpg",
  "./loupgarou/hunterfemale.jpg",
  "./loupgarou/huntermale.jpg",
  "./loupgarou/salvafemale.jpg",
  "./loupgarou/salvamale.jpg",
  "./loupgarou/villagerfemale.jpg",
  "./loupgarou/villagermale.jpg",
  "./loupgarou/witcherfemale.jpg",
  "./loupgarou/witchermale.jpg",
  "./loupgarou/whitewolf.jpg",
  "./loupgarou/blackwolf.jpg",
  "./loupgarou/wolf.jpg",
  "./loupgarou/wolf-fallback.svg",
  "./loupgarou/avatars/01.png",
  "./loupgarou/avatars/02.png",
  "./loupgarou/avatars/03.png",
  "./loupgarou/avatars/04.png",
  "./loupgarou/avatars/05.png",
  "./loupgarou/avatars/06.png",
  "./loupgarou/avatars/07.png",
  "./loupgarou/avatars/08.png",
  "./loupgarou/avatars/09.png",
  "./loupgarou/avatars/10.png",
  "./loupgarou/avatars/11.png",
  "./loupgarou/avatars/12.png",
  "./loupgarou/avatars/13.png",
  "./loupgarou/avatars/14.png",
  "./loupgarou/avatars/15.png",
  "./loupgarou/avatars/16.png",
  "./loupgarou/avatars/17.png",
  "./loupgarou/avatars/18.png",
  "./css/chess.css",
  "./js/chess/engine.js",
  "./js/chess/sound.js",
  "./js/chess/pieces.js",
  "./js/chess/board.js",
  "./js/chess/online.js",
  "./js/chess/game.js",
  "./js/chess/setup.js",
  "./chess-pieces/boards/green.png",
  "./chess-pieces/boards/blue.png",
  "./chess-pieces/boards/brown.png",
  "./chess-pieces/pieces/normal/wk.png",
  "./chess-pieces/pieces/normal/wq.png",
  "./chess-pieces/pieces/normal/wb.png",
  "./chess-pieces/pieces/normal/wn.png",
  "./chess-pieces/pieces/normal/wr.png",
  "./chess-pieces/pieces/normal/wp.png",
  "./chess-pieces/pieces/normal/bk.png",
  "./chess-pieces/pieces/normal/bq.png",
  "./chess-pieces/pieces/normal/bb.png",
  "./chess-pieces/pieces/normal/bn.png",
  "./chess-pieces/pieces/normal/br.png",
  "./chess-pieces/pieces/normal/bp.png",
  "./chess-pieces/pieces/wood/wk.png",
  "./chess-pieces/pieces/wood/wq.png",
  "./chess-pieces/pieces/wood/wb.png",
  "./chess-pieces/pieces/wood/wn.png",
  "./chess-pieces/pieces/wood/wr.png",
  "./chess-pieces/pieces/wood/wp.png",
  "./chess-pieces/pieces/wood/bk.png",
  "./chess-pieces/pieces/wood/bq.png",
  "./chess-pieces/pieces/wood/bb.png",
  "./chess-pieces/pieces/wood/bn.png",
  "./chess-pieces/pieces/wood/br.png",
  "./chess-pieces/pieces/wood/bp.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow("./");
      return null;
    })
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);

  // لا نتدخل في طلبات Supabase أو أي نطاق خارجي
  if (url.origin !== self.location.origin) return;

  const isCodeAsset =
    event.request.mode === "navigate" ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".json");

  if (isCodeAsset) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(event.request, { ignoreSearch: true }))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cached) => {
      return cached || fetch(event.request).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
