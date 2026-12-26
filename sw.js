/* Service worker: lưu sẵn toàn bộ file để app mở nhanh và chạy được khi mất mạng.
   MỖI LẦN SỬA CODE: đổi số ở 3 chỗ: CACHE ở đây, APP_VERSION trong app.js, ?v= trong index.html.
   Máy thấy số mới sẽ tải trọn bộ file mới rồi tự mở lại app. Không đụng tới dữ liệu đã lưu. */
const PREFIX = 'mechivas-';
const CACHE = PREFIX + 'v20';
const FILES = ['./', 'style.css', 'app.js', 'data.js', 'manifest.json', 'qr.png',
  'lib/html2canvas.min.js', 'lib/jspdf.umd.min.js', 'lib/exceljs.min.js',
  'icons/iphone-180.png', 'icons/iphone-192.png', 'icons/iphone-512.png', 'icons/iphone-512m.png'];

self.addEventListener('install', e => {
  // Tải đủ hết mới dùng bản mới; thiếu một file thì máy vẫn giữ bản cũ
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(FILES.map(f => c.add(new Request(f, { cache: 'reload' })))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // Chỉ dọn bản cũ của app này, không đụng tới app khác cùng địa chỉ github.io
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.searchParams.has('_') || u.pathname.startsWith('/api/')) return; // ?_=... và dữ liệu đồng bộ: luôn lấy từ mạng
  e.respondWith(caches.open(CACHE)
    // Mở trang thì luôn trả './': Cloudflare chuyển hướng index.html, trình duyệt không nhận bản lưu đã chuyển hướng
    .then(c => e.request.mode === 'navigate' ? c.match('./') : c.match(e.request, { ignoreSearch: true }))
    .then(r => r || fetch(e.request)));
});
