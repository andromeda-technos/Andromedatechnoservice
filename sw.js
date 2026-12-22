/**
 * sw.js — Service worker panel (Stage 4, PWA).
 *
 * Tugasnya cuma satu: membuat "kerangka" panel (HTML, CSS, JS, ikon) tersimpan di HP,
 * supaya app terbuka instan dari ikon layar utama, termasuk saat sinyal hilang.
 *
 * Aturan penting:
 * - Panggilan ke Apps Script (data) TIDAK PERNAH disimpan di sini. Data selalu segar dari server;
 *   tampilan offline memakai salinan data terakhir yang sudah disimpan core.js (localStorage).
 * - VERSI diganti otomatis oleh `npm run build` (tools/build-sw.js) setiap ada file yang berubah.
 *   VERSI baru = HP mengunduh kerangka baru di belakang layar, lalu panel menawarkan "Muat ulang".
 * - Hanya mengatur halaman panel (didaftarkan dengan scope ./app.html). Landing, katalog, dan lacak
 *   untuk pelanggan tidak tersentuh.
 */
const VERSI = '1cdd4ba124';
const CACHE = 'andro-panel-' + VERSI;
const CACHE_FONT = 'andro-font-v1';
const KERANGKA = [
  './app.html',
  './app.webmanifest',
  './css/app.css',
  './js/config.js',
  './js/core.js',
  './js/app.js',
  './js/pwa.js',
  './js/panel-katalog.js',
  './js/panel-order.js',
  './js/panel-crm.js',
  './js/panel-wa.js',
  './js/panel-kupon.js',
  './js/panel-laporan.js',
  './js/panel-workspace.js',
  './js/panel-website.js',
  './js/panel-langganan.js',
  './js/dokumen.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  // cache: 'reload' → ambil langsung dari server, bukan dari cache HTTP browser yang mungkin basi
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(KERANGKA.map(u => new Request(u, { cache: 'reload' })))));
  // TIDAK langsung skipWaiting: versi baru menunggu sampai pengguna menekan "Muat ulang",
  // supaya form yang sedang diisi tidak hilang di tengah jalan.
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('andro-panel-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;                                  // POST ke Apps Script: lewat langsung
  const url = new URL(req.url);

  // Font Google: simpan setelah pertama diunduh (jarang berubah)
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(CACHE_FONT).then(c => c.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }))));
    return;
  }
  if (url.origin !== location.origin) return;                        // Apps Script, Drive, wa.me: tidak diurus

  // Halaman panel: kerangka tersimpan dulu (instan, juga saat offline). Versi baru datang lewat VERSI,
  // jadi HTML dan JS yang dipakai selalu dari versi yang sama.
  if (req.mode === 'navigate') {
    e.respondWith(caches.open(CACHE).then(c => c.match('./app.html').then(hit => hit || fetch(req))));
    return;
  }
  // File kerangka & vendor (jsPDF dimuat saat perlu): dari cache dulu, unduh bila belum ada
  e.respondWith(caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
    if (res.ok && /\/(js|css|icons)\//.test(url.pathname)) c.put(req, res.clone());
    return res;
  }))));
});
