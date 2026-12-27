/* ATLAS service worker
   HTMLは「ネットワーク優先」（常に最新を取得、オフライン時のみキャッシュ）、
   アイコン等の静的アセットは「キャッシュ優先」。更新したら CACHE のバージョンを上げる。 */
const CACHE = 'atlas-v101';
const ASSETS = [
  './',
  './index.html',
  './keiryo-calc.js',
  './coach-core.js?v=100',
  './insights.js?v=100',
  './coach-ui.js?v=100',
  './coach-stats.js?v=100',
  './coach.css?v=100',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("atlas-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const isHTML = req.mode === 'navigate' || url.pathname === '/' || url.pathname.endsWith('/') || url.pathname.endsWith('index.html');

  if (isHTML) {
    // ネットワーク優先：常に最新のHTMLを表示。失敗時のみキャッシュにフォールバック
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put('./index.html', copy));
        return res;
      }).catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
    );
    return;
  }

  // 静的アセット：キャッシュ優先（高速＆オフライン対応）
  e.respondWith(
    caches.match(req).then(cached => cached || fetch(req).then(res => {
      if (url.origin === location.origin) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => cached))
  );
});
