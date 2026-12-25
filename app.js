'use strict';
const APP_VERSION = 'v19'; // <<< MỖI LẦN SỬA CODE: đổi số ở 3 chỗ: đây, CACHE trong sw.js, ?v= trong index.html
/* =====================================================
   Mẹ Chivas - Quản lý sản phẩm & hóa đơn (PWA, chạy offline)
   1) Tiện ích   2) Cơ sở dữ liệu   3) Cửa sổ, chia sẻ file   4) Sản phẩm
   5) Bán hàng, nhập hàng   6) Hóa đơn   7) Thống kê   8) Cài đặt, sao lưu
   9) Tự lưu lên mạng   10) Khởi động

   QUAN TRỌNG: dữ liệu nằm trong IndexedDB 'mechivas-db' (bản 1) trên từng máy.
   KHÔNG đổi tên, không đổi cấu trúc 3 kho products / invoices / meta, nếu không máy đang dùng sẽ mất dữ liệu.
   Trường mới (stock, big, pid, paid...) đều không bắt buộc nên dữ liệu cũ vẫn đọc được.
   ===================================================== */

/* ---------- 1. Tiện ích ---------- */
const $ = s => document.querySelector(s);
const fmt = n => Number(n || 0).toLocaleString('en-US');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
const pad = n => String(n).padStart(2, '0');
const fday = d => { const t = new Date(d); return `${pad(t.getDate())}/${pad(t.getMonth() + 1)}/${t.getFullYear()}`; };
const fdate = d => { const t = new Date(d); return `${fday(d)} ${pad(t.getHours())}:${pad(t.getMinutes())}`; };
const isNum = v => v !== undefined && v !== null && v !== '' && !isNaN(v);
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isMobile = isIOS || /Android/.test(navigator.userAgent);
const isStandalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

/* Bộ icon nét mảnh, khung 24x24. Thanh dưới: mục đang mở được tô đặc (xem #tabs .on trong style.css) */
const GEAR = 'M12 3C12.39 3 12.86 2.78 13.17 3.12S13.6 4.67 13.86 5.05S14.45 5.27 14.74 5.39S15.14 5.85 15.6 5.77S16.99 4.92 17.45 4.89S18.09 5.36 18.36 5.64S19.13 6.09 19.11 6.55S18.31 7.95 18.23 8.4S18.49 8.97 18.61 9.26S18.57 9.88 18.95 10.14S20.54 10.52 20.88 10.83S21 11.61 21 12S21.22 12.86 20.88 13.17S19.33 13.6 18.95 13.86S18.73 14.45 18.61 14.74S18.15 15.14 18.23 15.6S19.08 16.99 19.11 17.45S18.64 18.09 18.36 18.36S17.91 19.13 17.45 19.11S16.05 18.31 15.6 18.23S15.03 18.49 14.74 18.61S14.12 18.57 13.86 18.95S13.48 20.54 13.17 20.88S12.39 21 12 21S11.14 21.22 10.83 20.88S10.4 19.33 10.14 18.95S9.55 18.73 9.26 18.61S8.86 18.15 8.4 18.23S7.01 19.08 6.55 19.11S5.91 18.64 5.64 18.36S4.87 17.91 4.89 17.45S5.69 16.05 5.77 15.6S5.51 15.03 5.39 14.74S5.43 14.12 5.05 13.86S3.46 13.48 3.12 13.17S3 12.39 3 12S2.78 11.14 3.12 10.83S4.67 10.4 5.05 10.14S5.27 9.55 5.39 9.26S5.85 8.86 5.77 8.4S4.92 7.01 4.89 6.55S5.36 5.91 5.64 5.64S6.09 4.87 6.55 4.89S7.95 5.69 8.4 5.77S8.97 5.51 9.26 5.39S9.88 5.43 10.14 5.05S10.52 3.46 10.83 3.12S11.61 3 12 3z';
const ICONS = {
  box: '<rect x="4" y="4" width="6.6" height="6.6" rx="2"/><rect x="13.4" y="4" width="6.6" height="6.6" rx="2"/><rect x="4" y="13.4" width="6.6" height="6.6" rx="2"/><circle cx="16.7" cy="16.7" r="3.3"/>',
  bill: '<path d="M6 19.9V6.2A2.7 2.7 0 0 1 8.7 3.5h6.6A2.7 2.7 0 0 1 18 6.2v13.7l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4z"/><path class="cut" d="M9.4 8.3h5.2M9.4 12h5.2"/>',
  chart: '<rect x="4" y="12.4" width="4" height="7.6" rx="1.6"/><rect x="10" y="8" width="4" height="12" rx="1.6"/><rect x="16" y="4" width="4" height="16" rx="1.6"/>',
  gear: `<path fill-rule="evenodd" d="${GEAR}M12 9.1a2.9 2.9 0 1 0 0 5.8 2.9 2.9 0 0 0 0-5.8z"/>`,
  plus: '<path d="M12 5.4v13.2M5.4 12h13.2"/>', minus: '<path d="M5.4 12h13.2"/>', x: '<path d="m6.6 6.6 10.8 10.8M17.4 6.6 6.6 17.4"/>',
  chev: '<path d="m9.4 6.2 5.8 5.8-5.8 5.8"/>', check: '<path d="m5.4 12.6 4.4 4.3 8.8-9.4"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.5 15.5 4.3 4.3"/>',
  camera: '<path d="M3.8 9.4a2.4 2.4 0 0 1 2.4-2.4h1c.6 0 1.1-.3 1.4-.8l.6-.9c.4-.5.9-.8 1.5-.8h2.6c.6 0 1.1.3 1.5.8l.6.9c.3.5.8.8 1.4.8h1a2.4 2.4 0 0 1 2.4 2.4v7.2a2.4 2.4 0 0 1-2.4 2.4H6.2a2.4 2.4 0 0 1-2.4-2.4z"/><circle cx="12" cy="12.8" r="3.3"/>',
  image: '<rect x="3.8" y="4.8" width="16.4" height="14.4" rx="3.2"/><circle cx="8.8" cy="9.7" r="1.4"/><path d="m4.2 16.9 3.9-3.7a1.7 1.7 0 0 1 2.3 0l2.2 2.1 1.5-1.4a1.7 1.7 0 0 1 2.3 0l3.5 3.3"/>',
  trash: '<path d="M4.8 7h14.4M9 7V5.6A1.6 1.6 0 0 1 10.6 4h2.8A1.6 1.6 0 0 1 15 5.6V7M6.6 7l.7 10.9A2.2 2.2 0 0 0 9.5 20h5a2.2 2.2 0 0 0 2.2-2.1L17.4 7M10.3 10.8v5.4M13.7 10.8v5.4"/>',
  share: '<path d="M12 14.6V3.9M8.4 7.3 12 3.7l3.6 3.6M8 10.3h-.6A2.4 2.4 0 0 0 5 12.7v5.1a2.4 2.4 0 0 0 2.4 2.4h9.2a2.4 2.4 0 0 0 2.4-2.4v-5.1a2.4 2.4 0 0 0-2.4-2.4H16"/>',
  down: '<path d="M12 4v10.4M8.2 10.8l3.8 3.8 3.8-3.8M4.6 15.4v2.2A2.4 2.4 0 0 0 7 20h10a2.4 2.4 0 0 0 2.4-2.4v-2.2"/>',
  up: '<path d="M12 14.8V4.4M8.2 8 12 4.2 15.8 8M4.6 15.4v2.2A2.4 2.4 0 0 0 7 20h10a2.4 2.4 0 0 0 2.4-2.4v-2.2"/>',
  file: '<path d="M13.6 3.8H8.2A2.4 2.4 0 0 0 5.8 6.2v11.6a2.4 2.4 0 0 0 2.4 2.4h7.6a2.4 2.4 0 0 0 2.4-2.4V8.4zM13.6 3.8v3a1.6 1.6 0 0 0 1.6 1.6h3M9.2 12.9h5.6M9.2 16.2h3.4"/>',
  table: '<rect x="3.8" y="4.8" width="16.4" height="14.4" rx="3"/><path d="M3.8 9.8h16.4M3.8 14.5h16.4M9.8 9.8v9.4"/>',
  pen: '<path d="m4.7 19.3.9-4L15.8 5.1a2.2 2.2 0 0 1 3.1 3.1L8.7 18.4zM13.9 7l3.1 3.1"/>',
  cloud: '<path d="M7.6 18.8a4.3 4.3 0 0 1-.6-8.6 5.4 5.4 0 0 1 10.4-1 4.8 4.8 0 0 1-.8 9.6zM12 16v-4.6M9.9 13.3l2.1-2.1 2.1 2.1"/>',
  copy: '<rect x="8.6" y="8.6" width="11.6" height="11.6" rx="2.8"/><path d="M15.4 8.6V6.4A2.6 2.6 0 0 0 12.8 3.8H6.4a2.6 2.6 0 0 0-2.6 2.6v6.4a2.6 2.6 0 0 0 2.6 2.6h2.2"/>',
  sync: '<path d="M19.5 10.4A7.7 7.7 0 0 0 5.8 7.5M4.5 13.6a7.7 7.7 0 0 0 13.7 2.9M5.6 3.9v3.7h3.7M18.4 20.1v-3.7h-3.7"/>'
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const vnd = n => `${fmt(n)}<i class="d">đ</i>`; // chữ đ nhỏ và nhạt hơn con số
const grow = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }; // ô chữ tự cao theo nội dung
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2400); }

/* Ô nhập tiền: tự thêm dấu phẩy; gõ tắt 120 được hiểu là 120,000 (không có hàng nào dưới 1,000 đ) */
function money(el) {
  const d = el.value.replace(/\D/g, ''); if (!d) return NaN;
  const v = +d.slice(0, 12); return v > 0 && v < 1000 ? v * 1000 : v;
}
const moneyIn = (v, attrs = '') => `<input data-money inputmode="numeric" enterkeyhint="done" autocomplete="off" value="${isNum(v) ? fmt(v) : ''}" ${attrs}>`;
document.addEventListener('input', e => {
  const el = e.target; if (!el.matches?.('[data-money]')) return;
  const right = el.value.slice(el.selectionEnd).replace(/\D/g, '').length, d = el.value.replace(/\D/g, '').slice(0, 12);
  el.value = d ? fmt(+d) : '';
  let i = el.value.length; for (let k = right; k > 0 && i > 0; i--) if (/\d/.test(el.value[i - 1])) k--;
  el.setSelectionRange(i, i);
}, true);
document.addEventListener('change', e => { if (e.target.matches?.('[data-money]')) { const v = money(e.target); e.target.value = isNaN(v) ? '' : fmt(v); } }, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches?.('input,textarea')) { e.preventDefault(); e.target.blur(); }
  if (e.key === 'Escape' && sheets.length) sheets[sheets.length - 1].close();
});

const loadScript = (src, name) => window[name] ? Promise.resolve() : new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = src; s.onload = res;
  s.onerror = () => { s.remove(); rej(new Error('Không tải được thư viện, hãy bật mạng rồi thử lại')); };
  document.head.appendChild(s);
});

/* ---------- 2. Cơ sở dữ liệu (IndexedDB) ---------- */
let db;
const openDB = () => new Promise((res, rej) => {
  const r = indexedDB.open('mechivas-db', 1);
  r.onupgradeneeded = () => {
    const d = r.result;
    d.createObjectStore('products', { keyPath: 'id' });
    d.createObjectStore('invoices', { keyPath: 'id' });
    d.createObjectStore('meta', { keyPath: 'key' });
  };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const STORES = ['products', 'invoices', 'meta'];
// Ghi nhiều kho trong MỘT lần: hoặc được hết, hoặc không đổi gì (tránh hỏng dữ liệu nếu máy tắt giữa chừng)
const write = fn => new Promise((res, rej) => {
  const t = db.transaction(STORES, 'readwrite');
  t.oncomplete = () => { res(); touch(); }; t.onabort = t.onerror = () => rej(t.error || new Error('Không ghi được dữ liệu'));
  fn(...STORES.map(s => t.objectStore(s)));
});
const read = (s, k) => new Promise((res, rej) => {
  const st = db.transaction(s).objectStore(s), r = k === undefined ? st.getAll() : st.get(k);
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const getMeta = async k => (await read('meta', k))?.value;
const setMeta = (key, value) => write((p, i, m) => m.put({ key, value }));

const DEFAULTS = {
  shopName: 'Mẹ Chivas shop', phone: '84971365980', counter: 0,
  qr: '', // để trống = dùng ảnh qr.png đi kèm app
  bankHolder: 'VU THI HIEN', bankAcc: '102869208889', bankName: 'VietinBank - CN VINH PHUC - HOI SO'
};
const newSale = () => ({ lines: [], customer: '', cphone: '', discount: 0, ship: 0, paid: false, edit: '' });
let settings = { ...DEFAULTS }, products = [], invoices = [], lastBackup = 0;
let sale = newSale(), stockIn = []; // đơn đang chọn dở / phiếu nhập đang chọn dở (tắt app vẫn còn)
const saveSettings = () => setMeta('settings', settings);
const saveDraft = () => setMeta('draft', { sale, stockIn }).catch(() => {});
async function loadAll() {
  products = (await read('products')).sort((a, b) => a.order - b.order);
  invoices = (await read('invoices')).sort((a, b) => b.date - a.date);
}
const prod = id => products.find(p => p.id === id);
const fail = e => { console.error(e); tell('Chưa lưu được', e?.name === 'QuotaExceededError' ? 'Bộ nhớ máy đã đầy. Hãy xóa bớt ảnh hoặc ứng dụng rồi thử lại.' : (e?.message || 'Có lỗi xảy ra, hãy thử lại.')); };

/* ---------- 3. Cửa sổ nổi, ảnh, chia sẻ file ---------- */
const sheets = [];
let guard = false, reloadLater = false;
function sheet({ title, body, foot = '', lock = false, alert = false, onclose }) {
  const el = document.createElement('div'), page = document.documentElement.classList, drag = !lock && !alert;
  el.className = 'modal' + (alert ? ' al' : '');
  el.innerHTML = `<section class="sheet${drag ? ' dr' : ''}" role="${alert ? 'alertdialog' : 'dialog'}" aria-modal="true" aria-label="${esc(title)}"><div class="sh"><b>${esc(title)}</b>${alert ? '' : `<button class="x" data-close aria-label="Đóng">${ic('x')}</button>`}</div><div class="sb">${body}</div>${foot ? `<div class="sf">${foot}</div>` : ''}</section>`;
  el.q = s => el.querySelector(s);
  el.close = () => {
    if (el.gone) return; el.gone = true;
    sheets.splice(sheets.indexOf(el), 1); page.toggle('lock', sheets.length > 0);
    el.classList.add('out'); setTimeout(() => el.remove(), 280);
    onclose?.();
    if (!sheets.length) { if (reloadLater) location.reload(); else if (syncWait) plan(400); }
  };
  // lock: cửa sổ đang nhập liệu thì chạm ra ngoài không bị đóng mất chữ đã gõ
  el.addEventListener('click', e => { if (e.target.closest('[data-close]') || (e.target === el && !lock)) el.close(); });
  if (drag) dragDown(el.q('.sheet'), el.q('.sh'), el.close);
  $('#modalRoot').appendChild(el); sheets.push(el); page.add('lock');
  if (!isIOS && !guard) { guard = true; history.pushState({ guard: 1 }, ''); } // nút Back của Android đóng cửa sổ thay vì thoát app
  return el;
}
// Vuốt phần tiêu đề xuống để đóng cửa sổ
function dragDown(box, bar, close) {
  let y = 0, dy = 0;
  bar.addEventListener('touchstart', e => { y = e.touches[0].clientY; dy = 0; box.style.transition = 'none'; }, { passive: true });
  bar.addEventListener('touchmove', e => { dy = Math.max(0, e.touches[0].clientY - y); box.style.transform = `translateY(${dy}px)`; }, { passive: true });
  const end = () => { box.style.transition = ''; if (dy > 90) close(); else box.style.transform = ''; };
  bar.addEventListener('touchend', end); bar.addEventListener('touchcancel', end);
}
addEventListener('popstate', () => {
  guard = false;
  if (sheets.length) { sheets[sheets.length - 1].close(); if (sheets.length) { guard = true; history.pushState({ guard: 1 }, ''); } }
});
const ask = (title, msg, ok = 'Đồng ý', bad = false) => new Promise(res => {
  let v = false;
  const m = sheet({ title, alert: true, body: `<p>${esc(msg)}</p>`, foot: `<button class="btn alt" data-close>Không</button><button class="btn${bad ? ' red' : ''}" data-ok>${esc(ok)}</button>`, onclose: () => res(v) });
  m.q('[data-ok]').onclick = () => { v = true; m.close(); };
});
const tell = (title, msg) => sheet({ title, alert: true, body: `<p>${esc(msg)}</p>`, foot: '<button class="btn" data-close>Đã hiểu</button>' });
const pickFile = (accept, camera) => new Promise(res => {
  const i = document.createElement('input');
  i.type = 'file'; i.accept = accept; if (camera) i.setAttribute('capture', 'environment');
  i.hidden = true; document.body.appendChild(i);
  i.onchange = () => { res(i.files[0]); i.remove(); }; i.oncancel = () => { res(); i.remove(); };
  i.click();
});
async function drawImg(file, sizes, type = 'image/jpeg') { // trả về ảnh đã thu nhỏ theo từng cỡ (dạng data URL)
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((res, rej) => { const x = new Image(); x.onload = () => res(x); x.onerror = () => rej(new Error('Không đọc được ảnh này, hãy chọn ảnh khác')); x.src = url; });
    return sizes.map(max => {
      const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
      if (type === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
      x.drawImage(im, 0, 0, c.width, c.height);
      return c.toDataURL(type, .84);
    });
  } finally { URL.revokeObjectURL(url); }
}
/* Bỏ viền đen quanh ảnh (ảnh chụp màn hình, ảnh có dải đen). Ảnh gốc KHÔNG bị sửa, chỉ lưu khung cần hiện vào p.fit:
   x, y, w, h là phần của ảnh (0 đến 1), r = rộng / cao. Đổi cách dò thì tăng FIT, app sẽ tự dò lại mọi ảnh */
const FIT = 1;
async function photoFit(src) {
  const im = await new Promise((res, rej) => { const x = new Image(); x.onload = () => res(x); x.onerror = () => rej(new Error('Không đọc được ảnh')); x.src = src; });
  const k = Math.min(1, 240 / Math.max(im.width, im.height)), W = Math.max(1, Math.round(im.width * k)), H = Math.max(1, Math.round(im.height * k));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data, dark = new Uint8Array(W * H);
  for (let i = 0; i < dark.length; i++) { const r = d[i * 4], e = d[i * 4 + 1], b = d[i * 4 + 2], hi = Math.max(r, e, b); dark[i] = hi < 48 && hi - Math.min(r, e, b) < 18 ? 1 : 0; }
  // Tìm đoạn có ảnh thật: bỏ các dòng đen ở hai đầu, bỏ luôn chữ giờ, nút bấm nằm lẻ trên nền đen
  const span = ([lo, hi], [p, q], at) => {
    const bs = []; let cur = null;
    for (let i = lo; i < hi; i++) {
      let n = 0; for (let j = p; j < q; j++) n += dark[at(i, j)];
      n /= q - p; if (n >= .9) { cur = null; continue; }
      if (!cur) bs.push(cur = { s: i, sum: 0 }); cur.e = i + 1; cur.sum += n;
    }
    if (!bs.length) return [lo, hi];
    const len = b => b.e - b.s, max = Math.max(...bs.map(len)), junk = b => len(b) < (hi - lo) * .08 && len(b) < max * .25 && b.sum / len(b) >= .45;
    while (junk(bs[0])) bs.shift(); while (junk(bs[bs.length - 1])) bs.pop();
    const s = bs[0].s, e = bs[bs.length - 1].e; return [s > lo ? s + 2 : s, e < hi ? e - 2 : e]; // lấn vào 1 chút để không còn vệt đen ở mép
  };
  const row = (i, j) => i * W + j, col = (i, j) => j * W + i;
  let y = span([0, H], [0, W], row), x = span([0, W], y, col); y = span(y, x, row);
  if (x[1] - x[0] < W * .2 || y[1] - y[0] < H * .15) { x = [0, W]; y = [0, H]; } // gần như cả ảnh đều tối: để nguyên
  return { v: FIT, r: im.width / im.height, x: x[0] / W, y: y[0] / H, w: (x[1] - x[0]) / W, h: (y[1] - y[0]) / H };
}
// Dò các ảnh chưa có khung (ảnh cũ, ảnh vừa khôi phục), mỗi ảnh chỉ 1 lần
async function fitPhotos() {
  const got = new Map();
  for (const p of products.filter(p => p.img && p.fit?.v !== FIT)) try { got.set(p.img, await photoFit(p.img)); } catch (e) { console.error(e); }
  const list = products.filter(p => got.has(p.img)); if (!list.length) return;
  list.forEach(p => { p.fit = got.get(p.img); });
  await write(s => list.forEach(p => s.put(p)));
  if (tab === 'products' && !document.activeElement?.matches('input,textarea')) drawList();
}
// Hỏi chụp hay chọn ảnh, xong gọi done(ảnh nhỏ cho danh sách, ảnh lớn để xem, khung cần hiện)
function choosePhoto(title, done) {
  const m = sheet({ title, body: `<div class="group">${[[1, 'camera', 'Chụp ảnh'], [0, 'image', 'Chọn ảnh có sẵn']].map(([k, i, s]) => `<button class="act" data-cam="${k}"><span class="tile">${ic(i)}</span><span class="nm"><b>${s}</b></span>${ic('chev')}</button>`).join('')}</div>` });
  m.addEventListener('click', async e => {
    const b = e.target.closest('[data-cam]'); if (!b) return;
    const f = await pickFile('image/*', b.dataset.cam === '1'); if (!f) return;
    try { const [img, big] = await drawImg(f, [360, 1000]), fit = await photoFit(img); m.close(); await done(img, big, fit); } catch (err) { fail(err); }
  });
}

function download(file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
// Điện thoại: mở bảng chia sẻ (Zalo, Lưu vào Tệp, In...). Máy tính: tải về. Trả về false nếu người dùng bấm hủy.
async function deliver(files, share = isIOS) {
  if (share && navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); return true; } catch (e) {
      if (e.name === 'AbortError') return false;
      if (e.name === 'NotAllowedError') return new Promise(res => { // tạo file hơi lâu nên máy đòi chạm lại một lần
        let v = false;
        const m = sheet({ title: 'File đã sẵn sàng', body: `<p>${files.map(f => esc(f.name)).join(', ')}</p>`, foot: `<button class="btn" data-go>${ic('share')}Gửi hoặc lưu</button>`, onclose: () => res(v) });
        m.q('[data-go]').onclick = async () => { try { await navigator.share({ files }); v = true; } catch (x) { if (x.name !== 'AbortError') { files.forEach(download); v = true; } } m.close(); };
      });
    }
  }
  files.forEach(download);
  toast(files.length > 1 ? `Đã tải ${files.length} file` : 'Đã tải: ' + files[0].name);
  return true;
}

/* ---------- 4. Sản phẩm ---------- */
let tab = 'products', mode = 'sell', q = '';
const TABS = [['products', 'box', 'Sản phẩm'], ['bills', 'bill', 'Hóa đơn'], ['stats', 'chart', 'Thống kê'], ['settings', 'gear', 'Cài đặt']];
const backupDue = () => !sync?.tk && (invoices.length || products.some(p => p.img)) && Date.now() - lastBackup > 60 * 864e5;
const pos = {}; // chỗ đang cuộn của từng mục, để quay lại đúng chỗ cũ
function setTab(t, top) {
  if (t === tab && !top) return scrollTo({ top: 0, behavior: 'smooth' }); // chạm lại mục đang mở: về đầu trang
  pos[tab] = scrollY; tab = t; render(); scrollTo(0, top ? 0 : pos[t] || 0);
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) $('#view').animate?.([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.32,.72,0,1)' });
}
// Cuộn xuống thì phủ một lớp mờ dần ở mép trên
const cap = () => { const s = tab === 'products' && $('.seg'); document.body.classList.toggle('stuck', scrollY > (s ? s.offsetTop + s.offsetHeight : 6)); };
function render() {
  flushPrices();
  const i = TABS.findIndex(t => t[0] === tab);
  $('#tabs').style.setProperty('--i', i); document.body.dataset.tab = tab;
  document.querySelectorAll('#tabs button').forEach(b => { const on = b.dataset.t === tab; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  $('#title').textContent = TABS[i][2]; $('#shop').textContent = settings.shopName;
  $('#topAct').hidden = tab !== 'products';
  $('#view').onclick = null;
  ({ products: vProducts, bills: vBills, stats: vStats, settings: vSettings })[tab]();
  drawBar(); cap();
}
const drawDot = () => $('#tabs [data-t=settings]').classList.toggle('dot', !!(backupDue() || syncStuck()));
function drawBar() {
  drawDot();
  const b = $('#selbar'); let html = '';
  if (tab === 'products' && mode === 'sell' && sale.lines.length) {
    const n = sale.lines.reduce((s, l) => s + l.qty, 0), code = sale.edit && invoices.find(v => v.id === sale.edit)?.code;
    html = `<span><small>${code ? 'Đang sửa ' + esc(code) : n + ' sản phẩm'}</small><b>${vnd(saleSum().total)}</b></span><i>${code ? 'Xem lại' : 'Tạo hóa đơn'}</i>`;
  }
  if (tab === 'products' && mode === 'in' && stockIn.length)
    html = `<span><small>${stockIn.length} mặt hàng</small><b>${stockIn.reduce((s, l) => s + l.qty, 0)} sản phẩm</b></span><i>Nhập hàng</i>`;
  b.hidden = !html; document.body.classList.toggle('bar', !!html); if (html) b.innerHTML = html;
}

const filtered = () => { const k = norm(q.trim()); return k ? products.filter(p => norm(p.name).includes(k)) : products; };
const stockTxt = p => !isNum(p.stock) ? '' : p.stock > 0 ? `Còn ${fmt(p.stock)}` : '<span class="out">Hết hàng</span>';
const css = o => `style="${Object.entries(o).map(([k, v]) => `${k}:${+(v * 100).toFixed(2)}%`).join(';')}"`;
// Phóng phần sản phẩm ra kín khung vuông, lấy giữa
function photo(p, src = p.img) {
  if (!src) return ic('image');
  const f = p.fit, m = f && Math.min(f.w * f.r, f.h);
  return `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" ${f ? 'class="fit" ' + css({ width: f.r / m, height: 1 / m, left: .5 - (f.x + f.w / 2) * f.r / m, top: .5 - (f.y + f.h / 2) / m }) : ''}>`;
}
// Xem ảnh lớn: hiện trọn sản phẩm, không có viền đen
function bigPhoto(p) {
  const f = p.fit, src = esc(p.big || p.img); if (!f) return `<img class="show" src="${src}" alt="${esc(p.name)}">`;
  const k = f.w * f.r / f.h;
  return `<div class="show crop" style="aspect-ratio:${k.toFixed(4)};width:min(100%,${(58 * k).toFixed(2)}vh)"><img class="fit" src="${src}" alt="${esc(p.name)}" ${css({ width: 1 / f.w, height: 1 / f.h, left: -f.x / f.w, top: -f.y / f.h })}></div>`;
}
const gainTxt = p => isNum(p.cost) ? `Lãi <span class="${p.price < p.cost ? 'neg' : 'pos'}">${vnd(p.price - p.cost)}</span>` : 'Chưa có giá nhập';
const stepper = n => `<div class="st"><button data-a="dec" aria-label="Bớt">${ic('minus')}</button><b>${n}</b><button data-a="inc" aria-label="Thêm">${ic('plus')}</button></div>`;
function rowHTML(p) {
  const id = `data-id="${esc(p.id)}"`, n = (mode === 'in' ? stockIn : sale.lines).filter(l => l.pid === p.id).reduce((s, l) => s + l.qty, 0);
  if (mode === 'price') return `<div class="row price" ${id}><div class="ln"><button data-a="edit">${esc(p.name)}</button><span class="g">${gainTxt(p)}</span></div>
    <div class="two"><label class="pf"><span>Nhập</span>${moneyIn(p.cost, 'data-k="cost"')}</label><label class="pf"><span>Bán</span>${moneyIn(p.price, 'data-k="price"')}</label></div></div>`;
  const sub = [mode === 'sell' ? `<em>${vnd(p.price)}</em>` : isNum(p.cost) ? `Nhập <em>${vnd(p.cost)}</em>` : 'Chưa có giá nhập', stockTxt(p)];
  return `<div class="row${n ? ' on' : ''}" ${id}><button class="ph" data-a="photo" aria-label="Ảnh ${esc(p.name)}">${photo(p)}</button>
    <button class="nm t" data-a="edit"><b>${esc(p.name)}</b><small>${sub.filter(Boolean).join(' · ')}</small></button>
    ${n ? stepper(n) : `<button class="plus" data-a="inc" aria-label="Chọn ${esc(p.name)}">${ic('plus')}</button>`}</div>`;
}
const MODES = [['sell', 'Bán hàng'], ['in', 'Nhập hàng'], ['price', 'Sửa giá']];
function vProducts() {
  $('#view').innerHTML = `
    <div class="seg" role="group" aria-label="Việc cần làm" style="--n:3"><span class="th"></span>${MODES.map(([k, t]) => `<button data-m="${k}">${t}</button>`).join('')}</div>
    <div class="find">${ic('search')}<input id="q" type="search" enterkeyhint="search" autocomplete="off" aria-label="Tìm sản phẩm" value="${esc(q)}"><button id="qx" aria-label="Xóa chữ tìm"${q ? '' : ' hidden'}>${ic('x')}</button></div>
    <div class="panel" id="list"></div>`;
  const seg = $('.seg'), mark = () => { seg.style.setProperty('--i', MODES.findIndex(m => m[0] === mode)); seg.querySelectorAll('button').forEach(b => { const on = b.dataset.m === mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); };
  mark();
  seg.onclick = e => { const b = e.target.closest('[data-m]'); if (b && b.dataset.m !== mode) { flushPrices(); mode = b.dataset.m; mark(); drawList(); drawBar(); } };
  $('#q').oninput = e => { q = e.target.value; $('#qx').hidden = !q; flushPrices(); drawList(); };
  $('#qx').onclick = () => { q = ''; vProducts(); $('#q').focus(); };
  $('#list').onclick = onRow;
  $('#list').oninput = onPrice;
  $('#list').addEventListener('change', e => { // xóa trống giá bán thì trả lại giá cũ
    const p = prod(e.target.closest('.row')?.dataset.id); if (p && e.target.dataset.k === 'price' && isNaN(money(e.target))) e.target.value = fmt(p.price);
  });
  drawList();
}
function drawList() {
  const rows = filtered();
  $('#q').placeholder = `Tìm trong ${products.length} sản phẩm`;
  $('#list').innerHTML = rows.map(rowHTML).join('') || `<div class="empty">${ic(products.length ? 'search' : 'box')}<b>${products.length ? 'Không tìm thấy' : 'Chưa có sản phẩm'}</b>${products.length ? 'Thử gõ ngắn hơn, không cần dấu.' : 'Bấm Thêm ở góc trên để tạo sản phẩm đầu tiên.'}</div>`;
}
const rowOf = id => [...document.querySelectorAll('#list .row')].find(x => x.dataset.id === id);
function drawRow(id) { const r = rowOf(id), p = prod(id); if (r && p) r.outerHTML = rowHTML(p); }
const refreshList = () => { if (tab === 'products') { drawList(); drawBar(); } };
function onRow(e) {
  const b = e.target.closest('[data-a]'), id = e.target.closest('.row')?.dataset.id, p = id && prod(id);
  if (!b || !p) return;
  if (b.dataset.a === 'edit') return editProduct(p);
  if (b.dataset.a === 'photo') return p.img ? viewPhoto(p) : choosePhoto(p.name, (...a) => setPhoto(p, ...a));
  const d = b.dataset.a === 'inc' ? 1 : -1, list = mode === 'in' ? stockIn : sale.lines, l = list.find(x => x.pid === id);
  if (l) { l.qty += d; if (l.qty < 1) list.splice(list.indexOf(l), 1); }
  else if (d > 0) list.push(mode === 'in' ? { pid: id, qty: 1, cost: p.cost } : saleLine(p));
  const box = rowOf(id)?.querySelector('.st b'), n = list.reduce((s, x) => s + (x.pid === id ? x.qty : 0), 0);
  if (box && n) box.textContent = n; else drawRow(id);
  drawBar(); saveDraft();
}
async function setPhoto(p, img, big, fit) {
  const old = { img: p.img, big: p.big, fit: p.fit };
  p.img = img; if (big) p.big = big; else delete p.big; if (fit) p.fit = fit; else delete p.fit;
  try { await write(s => s.put(p)); drawRow(p.id); toast(img ? 'Đã lưu ảnh' : 'Đã xóa ảnh'); } catch (e) { Object.assign(p, old); fail(e); }
}
function viewPhoto(p) {
  const m = sheet({ title: p.name, body: bigPhoto(p), foot: `<button class="btn bad" data-del>Xóa ảnh</button><button class="btn" data-new>${ic('camera')}Đổi ảnh</button>` });
  m.q('[data-new]').onclick = () => { m.close(); choosePhoto(p.name, (...a) => setPhoto(p, ...a)); };
  m.q('[data-del]').onclick = async () => { if (await ask('Xóa ảnh?', p.name, 'Xóa ảnh', true)) { m.close(); setPhoto(p, ''); } };
}

/* Sửa giá ngay trên danh sách: gõ xong tự lưu */
const dirty = new Set(); let priceTimer;
function onPrice(e) {
  const p = prod(e.target.closest('.row')?.dataset.id), k = e.target.dataset.k; if (!p || !k) return;
  const v = money(e.target), old = p.price;
  if (k === 'price') { if (isNaN(v)) return; p.price = v; syncPrice(p, old); } else if (isNaN(v)) delete p.cost; else p.cost = v;
  e.target.closest('.row').querySelector('.g').innerHTML = gainTxt(p);
  dirty.add(p); clearTimeout(priceTimer); priceTimer = setTimeout(flushPrices, 700);
}
function flushPrices() {
  clearTimeout(priceTimer); if (!dirty.size) return;
  const list = [...dirty]; dirty.clear();
  write(s => list.forEach(p => s.put(p))).then(() => toast('Đã lưu giá'), fail); saveDraft();
}
// Đổi giá bán thì đơn đang chọn dở (nếu chưa sửa giá riêng) cũng đổi theo
const syncPrice = (p, old) => sale.lines.forEach(l => { if (l.pid === p.id && l.price === old && !sale.edit) l.price = p.price; });
const followProduct = (p, old) => { syncPrice(p, old); sale.lines.forEach(l => { if (l.pid === p.id && !sale.edit) { l.name = p.name; if (isNum(p.cost)) l.cost = p.cost; else delete l.cost; } }); };

function editProduct(old) {
  flushPrices();
  const p = old ? { ...old } : { id: uid(), name: '', price: '', img: '', order: 0 };
  const m = sheet({
    title: old ? 'Sửa sản phẩm' : 'Thêm sản phẩm', lock: true,
    body: `<button class="bigph" id="eImg"></button>
      <div class="group"><label class="fr"><span>Tên sản phẩm</span><textarea id="eName" rows="1" autocomplete="off" enterkeyhint="done">${esc(p.name)}</textarea></label>
      <label class="fr in"><span>Giá nhập</span>${moneyIn(p.cost, 'id="eCost" placeholder="Chưa có"')}</label>
      <label class="fr in"><span>Giá bán</span>${moneyIn(p.price, 'id="ePrice" placeholder="Bắt buộc"')}</label>
      <label class="fr in"><span>Số lượng đang có</span><input id="eStock" inputmode="numeric" enterkeyhint="done" autocomplete="off" placeholder="Không đếm" value="${isNum(p.stock) ? p.stock : ''}"></label></div>
      <p class="gain" id="eGain"></p>`,
    foot: `${old ? '<button class="btn bad" id="eDel">Xóa</button>' : ''}<button class="btn" id="eSave">Lưu</button>`
  });
  const showImg = () => m.q('#eImg').innerHTML = p.img ? photo(p, p.big || p.img) : `<span>${ic('camera')}Thêm ảnh</span>`;
  const gain = () => {
    const c = money(m.q('#eCost')), x = money(m.q('#ePrice')); grow(m.q('#eName'));
    m.q('#eGain').innerHTML = isNaN(c) || isNaN(x) ? 'Gõ tắt được: 120 là 120,000 đ' : `Lãi <span class="${x < c ? 'neg' : 'pos'}">${vnd(x - c)}</span> mỗi sản phẩm`;
  };
  showImg(); gain(); m.addEventListener('input', gain);
  m.q('#eImg').onclick = () => choosePhoto('Ảnh sản phẩm', (img, big, fit) => { Object.assign(p, { img, big, fit }); showImg(); });
  m.q('#eSave').onclick = async () => {
    p.name = m.q('#eName').value.replace(/\s*\n\s*/g, ' ').trim(); p.price = money(m.q('#ePrice'));
    const c = money(m.q('#eCost')), s = m.q('#eStock').value.replace(/\D/g, '');
    if (isNaN(c)) delete p.cost; else p.cost = c;
    if (s) p.stock = +s; else delete p.stock;
    if (!p.name) { toast('Hãy nhập tên sản phẩm'); return m.q('#eName').focus(); }
    if (isNaN(p.price)) { toast('Hãy nhập giá bán'); return m.q('#ePrice').focus(); }
    if (!old) p.order = Math.min(0, ...products.map(x => x.order)) - 1; // sản phẩm mới lên đầu
    try { await write(st => st.put(p)); } catch (e) { return fail(e); }
    const at = products.findIndex(x => x.id === p.id);
    if (at >= 0) { products[at] = p; followProduct(p, old.price); saveDraft(); } else products.unshift(p);
    m.close(); refreshList(); toast('Đã lưu'); fitPhotos().catch(console.error);
  };
  if (old) m.q('#eDel').onclick = async () => {
    if (!await ask('Xóa sản phẩm?', `"${old.name}" sẽ bị xóa khỏi danh sách. Hóa đơn cũ vẫn giữ nguyên.`, 'Xóa', true)) return;
    try { await write(st => st.delete(old.id)); } catch (e) { return fail(e); }
    products = products.filter(x => x.id !== old.id);
    stockIn = stockIn.filter(l => l.pid !== old.id); if (!sale.edit) sale.lines = sale.lines.filter(l => l.pid !== old.id);
    saveDraft(); m.close(); refreshList(); toast('Đã xóa');
  };
}

/* ---------- 5. Bán hàng, nhập hàng ---------- */
const saleLine = (p, qty = 1) => { const l = { pid: p.id, name: p.name, price: p.price, qty }; if (isNum(p.cost)) l.cost = p.cost; return l; };
const saleSum = () => { const goods = sale.lines.reduce((s, l) => s + l.qty * l.price, 0); return { goods, total: Math.max(0, goods - sale.discount) + sale.ship }; };
const qtyBox = n => `<div class="st"><button data-a="dec" aria-label="Bớt">${ic('minus')}</button><input data-qty inputmode="numeric" enterkeyhint="done" aria-label="Số lượng" value="${n}"><button data-a="inc" aria-label="Thêm">${ic('plus')}</button></div>`;
// Danh sách dòng hàng dùng chung cho đơn bán và phiếu nhập
function lineEditor(m, lines, key, onchange) {
  const box = m.q('.lines');
  const draw = () => box.innerHTML = lines.map((l, i) => { const p = prod(l.pid); return `<div class="row" data-i="${i}"><div class="ph">${photo(p || {})}</div><div class="nm"><b>${esc(l.name ?? p?.name)}</b><label class="pf">${moneyIn(l[key], `aria-label="${key === 'cost' ? 'Giá nhập' : 'Giá bán'}" placeholder="Giá nhập"`)}</label></div>${qtyBox(l.qty)}</div>`; }).join('');
  draw();
  box.onclick = e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const row = b.closest('.row'), l = lines[row.dataset.i]; l.qty += b.dataset.a === 'inc' ? 1 : -1;
    if (l.qty < 1) { lines.splice(row.dataset.i, 1); draw(); } else row.querySelector('[data-qty]').value = l.qty;
    onchange();
  };
  box.oninput = e => {
    const l = lines[e.target.closest('.row').dataset.i];
    if (e.target.matches('[data-qty]')) { const n = +e.target.value.replace(/\D/g, '').slice(0, 5); if (n > 0) l.qty = n; }
    else { const v = money(e.target); if (!isNaN(v)) l[key] = v; else if (key === 'cost') delete l.cost; else l.price = 0; }
    onchange();
  };
  box.addEventListener('change', e => { if (e.target.matches('[data-qty]')) e.target.value = lines[e.target.closest('.row').dataset.i].qty; });
}

function openSale() {
  const editing = sale.edit && invoices.find(v => v.id === sale.edit); if (!editing) sale.edit = '';
  const m = sheet({
    title: editing ? 'Sửa ' + editing.code : 'Đơn mới', onclose: refreshList,
    body: `<div class="group lines"></div>
      <div class="group"><label class="fr"><span>Tên khách</span><input id="sCus" list="cusList" autocomplete="off" placeholder="Không bắt buộc" enterkeyhint="done" value="${esc(sale.customer)}"></label>
      <label class="fr"><span>Số điện thoại</span><input id="sTel" inputmode="tel" autocomplete="off" placeholder="Không bắt buộc" enterkeyhint="done" value="${esc(sale.cphone)}"></label></div>
      <datalist id="cusList">${[...new Set(invoices.map(v => v.customer).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <div class="group"><label class="fr in"><span>Giảm giá</span>${moneyIn(sale.discount || '', 'id="sDis" placeholder="0"')}</label>
      <label class="fr in"><span>Phí giao hàng</span>${moneyIn(sale.ship || '', 'id="sShip" placeholder="0"')}</label>
      <button class="sw fr in" id="sPaid" role="switch" aria-checked="${!!sale.paid}"><span>Khách đã trả tiền</span><i></i></button></div>
      <div class="sum" id="sSum"></div>`,
    foot: `<div class="tot" id="sTot"></div><button class="btn bad" id="sClr">${editing ? 'Hủy sửa' : 'Bỏ đơn'}</button><button class="btn" id="sOk">${editing ? 'Lưu hóa đơn' : 'Tạo hóa đơn'}</button>`
  });
  const calc = () => {
    const s = saleSum(), n = sale.lines.reduce((a, l) => a + l.qty, 0);
    m.q('#sSum').innerHTML = (sale.discount || sale.ship ? `<div><span>Tiền hàng</span><span>${vnd(s.goods)}</span></div>` : '') + (sale.discount ? `<div><span>Giảm giá</span><span>−${vnd(sale.discount)}</span></div>` : '') + (sale.ship ? `<div><span>Phí giao hàng</span><span>${vnd(sale.ship)}</span></div>` : '');
    m.q('#sTot').innerHTML = `<span>${n} sản phẩm</span><b>${vnd(s.total)}</b>`;
    m.q('#sOk').disabled = !n; saveDraft();
  };
  lineEditor(m, sale.lines, 'price', () => { if (!sale.lines.length && !sale.edit) return m.close(); calc(); });
  calc();
  m.q('#sCus').oninput = e => {
    sale.customer = e.target.value;
    const v = invoices.find(x => x.cphone && x.customer === sale.customer.trim()); // khách quen: tự điền số
    if (v && !m.q('#sTel').value) m.q('#sTel').value = sale.cphone = v.cphone;
    saveDraft();
  };
  m.q('#sTel').oninput = e => { sale.cphone = e.target.value; saveDraft(); };
  m.q('#sDis').oninput = e => { sale.discount = money(e.target) || 0; calc(); };
  m.q('#sShip').oninput = e => { sale.ship = money(e.target) || 0; calc(); };
  m.q('#sPaid').onclick = e => { sale.paid = !sale.paid; e.currentTarget.setAttribute('aria-checked', sale.paid); saveDraft(); };
  m.q('#sClr').onclick = async () => {
    if (!await ask(editing ? 'Hủy sửa?' : 'Bỏ đơn này?', editing ? `${editing.code} giữ nguyên như cũ.` : 'Các sản phẩm đang chọn sẽ được bỏ hết.', editing ? 'Hủy sửa' : 'Bỏ đơn', true)) return;
    sale = newSale(); saveDraft(); m.close();
  };
  m.q('#sOk').onclick = async e => {
    const btn = e.currentTarget; btn.disabled = true;
    const goods = saleSum().goods;
    if (sale.discount > goods) { toast('Giảm giá đang lớn hơn tiền hàng'); btn.disabled = false; return; }
    try { const inv = await saveInvoice(editing); m.close(); setTab('bills', true); openInvoice(inv); } catch (err) { btn.disabled = false; fail(err); }
  };
}

/* Tồn kho: chỉ đụng tới sản phẩm có đếm số lượng. it.took = số đã trừ thật, để khi sửa/xóa hóa đơn trả lại đúng số đó */
function moveStock(giveBack, take) {
  const m = new Map(), get = id => { const p = prod(id); if (!p) return; if (!m.has(id)) m.set(id, { ...p }); return m.get(id); };
  giveBack.forEach(it => { const p = it.took && get(it.pid); if (p && isNum(p.stock)) p.stock += it.took; });
  take.forEach(it => { delete it.took; const p = get(it.pid); if (p && isNum(p.stock)) { it.took = Math.min(p.stock, it.qty); p.stock -= it.took; } });
  return [...m.values()];
}
const applyProducts = list => list.forEach(p => { const i = products.findIndex(x => x.id === p.id); if (i >= 0) products[i] = p; });

async function saveInvoice(old) {
  const items = sale.lines.map(l => ({ ...l })), next = { ...settings, counter: settings.counter + (old ? 0 : 1) };
  const inv = old ? { ...old } : { id: uid(), code: 'HD' + String(next.counter).padStart(4, '0'), date: Date.now(), shop: settings.shopName, phone: settings.phone };
  Object.assign(inv, { customer: sale.customer.trim(), cphone: sale.cphone.trim(), items, discount: sale.discount, ship: sale.ship, total: saleSum().total, paid: sale.paid });
  const moved = moveStock(old ? old.items : [], items), clean = newSale();
  await write((ps, is, ms) => { moved.forEach(p => ps.put(p)); is.put(inv); ms.put({ key: 'settings', value: next }); ms.put({ key: 'draft', value: { sale: clean, stockIn } }); });
  settings = next; sale = clean; applyProducts(moved);
  if (old) invoices[invoices.findIndex(v => v.id === old.id)] = inv; else invoices.unshift(inv);
  return inv;
}

function openStockIn() {
  const m = sheet({
    title: 'Nhập hàng', onclose: refreshList,
    body: `<div class="group lines"></div><p>Số lượng được cộng thêm vào kho. Giá nhập mới thay cho giá nhập cũ.</p>`,
    foot: `<div class="tot" id="iTot"></div><button class="btn bad" id="iClr">Bỏ hết</button><button class="btn" id="iOk">Lưu nhập hàng</button>`
  });
  const calc = () => { m.q('#iTot').innerHTML = `<span>${stockIn.reduce((a, l) => a + l.qty, 0)} sản phẩm</span><b>${vnd(stockIn.reduce((a, l) => a + l.qty * (l.cost || 0), 0))}</b>`; saveDraft(); };
  lineEditor(m, stockIn, 'cost', () => { if (!stockIn.length) return m.close(); calc(); }); calc();
  m.q('#iClr').onclick = () => { stockIn = []; saveDraft(); m.close(); };
  m.q('#iOk').onclick = async e => {
    e.currentTarget.disabled = true;
    const list = stockIn.filter(l => prod(l.pid)).map(l => { const p = { ...prod(l.pid) }; p.stock = (isNum(p.stock) ? p.stock : 0) + l.qty; if (isNum(l.cost)) p.cost = l.cost; return p; });
    try { await write((ps, is, ms) => { list.forEach(p => ps.put(p)); ms.put({ key: 'draft', value: { sale, stockIn: [] } }); }); } catch (err) { m.q('#iOk').disabled = false; return fail(err); }
    applyProducts(list); stockIn = []; m.close(); toast('Đã nhập hàng');
  };
}

/* ---------- 6. Hóa đơn ---------- */
let billFilter = 'all';
const payPill = v => v.paid === true ? '<span class="pill">Đã trả</span>' : v.paid === false ? '<span class="pill due">Chưa trả</span>' : ''; // hóa đơn cũ chưa ghi thì để trống
const DAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const dayBox = d => { const t = new Date(d); return `<span class="day"><b>${t.getDate()}</b><small>${DAYS[t.getDay()]}</small></span>`; };
const monthName = k => `Tháng ${+k.slice(5)}, ${k.slice(0, 4)}`;
const billRow = v => `<button class="li" data-id="${esc(v.id)}">${dayBox(v.date)}<span class="nm"><b>${esc(v.customer || v.code)}</b><small>${v.customer ? esc(v.code) + ' · ' : ''}${v.items.length} mặt hàng</small></span><span class="r"><b>${vnd(v.total)}</b>${payPill(v)}</span></button>`;
function vBills() {
  const due = invoices.filter(v => v.paid === false); if (!due.length) billFilter = 'all';
  const list = billFilter === 'due' ? due : invoices, months = new Map(), on = k => k === billFilter ? ' class="on"' : '';
  list.forEach(v => { const k = monthKey(v.date); months.has(k) ? months.get(k).push(v) : months.set(k, [v]); });
  $('#view').innerHTML = (due.length ? `<div class="seg" role="group" aria-label="Lọc hóa đơn" style="--n:2;--i:${billFilter === 'due' ? 1 : 0}"><span class="th"></span><button data-f="all"${on('all')}>Tất cả</button><button data-f="due"${on('due')}>Chưa trả · ${due.length}</button></div>` : '') +
    ([...months].map(([k, vs]) => `<h2 class="mh"><span>${monthName(k)}</span><span>${vnd(vs.reduce((s, v) => s + v.total, 0))}</span></h2><div class="panel">${vs.map(billRow).join('')}</div>`).join('') || `<div class="panel empty">${ic('bill')}<b>Chưa có hóa đơn</b>Vào Sản phẩm, bấm dấu cộng ở món khách mua rồi bấm Tạo hóa đơn.</div>`);
  $('#view').onclick = e => {
    const f = e.target.closest('[data-f]'); if (f) { billFilter = f.dataset.f; return vBills(); }
    const r = e.target.closest('.li'); if (r) openInvoice(invoices.find(x => x.id === r.dataset.id));
  };
}
// Chia hóa đơn thành các trang A5 giống mẫu: trang 1 có tiêu đề, trang cuối có tổng tiền + QR
// Mỗi dòng sản phẩm có chiều cao CỐ ĐỊNH (tên 1 dòng = 46px, tên 2 dòng = 64px) nên chia trang chính xác
function pagesHTML(inv) {
  const extra = (inv.discount ? 1 : 0) + (inv.ship ? 1 : 0);
  const BUDGET = 494, HEAD_H = 135, TOTAL_H = extra ? 225 + 18 * extra : 240; // chiều cao vùng nội dung / tiêu đề / tổng tiền + QR
  const rowH = (it, i) => (`${i + 1}. ${it.name}`.length > 44 ? 64 : 46);
  const pages = [[]]; let used = HEAD_H;
  inv.items.forEach((it, i) => {
    const h = rowH(it, i);
    if (used + h > BUDGET) { pages.push([]); used = 0; }
    pages[pages.length - 1].push({ it, i, h }); used += h;
  });
  if (used + TOTAL_H > BUDGET) pages.push([]); // không đủ chỗ cho tổng tiền → sang trang mới
  const n = pages.length, qty = inv.items.reduce((s, i) => s + i.qty, 0), goods = inv.items.reduce((s, i) => s + i.qty * i.price, 0);
  const who = [inv.customer, inv.cphone].filter(Boolean).map(esc).join(' - ');
  return pages.map((c, pi) => {
    const head = pi ? '' : `
      <div class="ih"><h2>${esc(inv.shop)}</h2><div>SĐT: ${esc(inv.phone)}</div><h3>HOÁ ĐƠN THANH TOÁN</h3>
      <div class="im"><span>Ngày: ${fdate(inv.date)}</span></div>
      ${who ? `<div class="im"><span>Khách: ${who}</span></div>` : ''}</div>`;
    const rows = c.map(({ it, i, h }) => `
      <div class="ir h${h === 64 ? 2 : 1}"><div class="n">${i + 1}. ${esc(it.name)}</div>
      <div class="p"><span>${fmt(it.price)}</span><span>x${it.qty}</span><span>${fmt(it.price * it.qty)} đ</span></div></div>`).join('');
    const foot = pi < n - 1 ? '' : `
      <div class="it"><div class="l"><span>Tổng tiền ${qty} sản phẩm</span><span>${fmt(extra ? goods : inv.total)} đ</span></div>
      ${inv.discount ? `<div class="l"><span>Giảm giá</span><span>-${fmt(inv.discount)} đ</span></div>` : ''}${inv.ship ? `<div class="l"><span>Phí giao hàng</span><span>${fmt(inv.ship)} đ</span></div>` : ''}
      <div class="tt"><span>Tổng tiền</span><span>${fmt(inv.total)} đ</span></div>
      <div class="qr"><img src="${esc(settings.qr || 'qr.png')}" alt=""><div class="bk"><small>Mã QR Thanh toán</small><b>${esc(settings.bankHolder)}</b><span>Tài khoản: ${esc(settings.bankAcc)}</span><span>${esc(settings.bankName)}</span></div></div>
      <div class="thx">Xin cảm ơn, hẹn gặp lại</div></div>`;
    return `<div class="ipage">${head}<div class="icols"><span>Sản phẩm</span><span>SL</span><span>T.TIỀN</span></div>${rows}${foot}
      <div class="if"><span>${esc(inv.shop)} — Hoá đơn thanh toán</span><span>Page ${pi + 1} of ${n}</span></div></div>`;
  });
}

// Chụp từng trang A5 thành ảnh (giữ đúng tiếng Việt có dấu), dùng chung cho gửi ảnh và PDF
async function shoot(inv) {
  await loadScript('lib/html2canvas.min.js', 'html2canvas');
  const box = document.createElement('div');
  box.style.cssText = 'position:absolute;left:-10000px;top:0'; box.innerHTML = pagesHTML(inv).join('');
  // Chép sẵn kiểu chữ và mã QR vào khung chụp, để lúc mất mạng ảnh hóa đơn vẫn đúng mẫu và đủ mã QR
  const qr = await toDataURL(settings.qr || 'qr.png').catch(() => ''); if (qr) box.querySelectorAll('.qr img').forEach(i => { i.src = qr; });
  const css = document.createElement('style'); css.textContent = [...document.styleSheets].flatMap(s => [...s.cssRules]).map(r => r.cssText).join('\n'); box.prepend(css);
  document.body.appendChild(box);
  try {
    const out = [], skip = new Set(document.querySelectorAll('link[rel=stylesheet],#main,#dock,#modalRoot,#toast,.amb,.cap,.band'));
    await Promise.all([...box.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
    for (const pg of box.querySelectorAll('.ipage')) {
      const c = await html2canvas(pg, { scale: 2.5, backgroundColor: '#fff', scrollX: 0, scrollY: 0, logging: false, ignoreElements: el => skip.has(el) }), im = pg.querySelector('.qr img');
      if (im && im.naturalWidth) { // tự vẽ lại mã QR, vì html2canvas đôi lúc bỏ sót ảnh ở lần chụp đầu
        const a = im.getBoundingClientRect(), b = pg.getBoundingClientRect(), g = c.getContext('2d'), k = Math.min(a.width / im.naturalWidth, a.height / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
        g.setTransform(2.5, 0, 0, 2.5, 0, 0); g.fillStyle = '#fff'; g.fillRect(a.left - b.left, a.top - b.top, a.width, a.height);
        g.drawImage(im, a.left - b.left + (a.width - w) / 2, a.top - b.top + (a.height - h) / 2, w, h); // không kéo méo khi ảnh QR không vuông
      }
      out.push(c);
    }
    return out;
  } finally { box.remove(); }
}
const toBlob = (c, type, k) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Không tạo được ảnh')), type, k));
const fileName = (inv, ext) => (inv.code + (inv.customer ? '-' + norm(inv.customer).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : '')) + ext;

function openInvoice(inv) {
  const m = sheet({
    title: `${inv.code} · ${fmt(inv.total)} đ`,
    body: `<div class="group"><button class="sw fr in" id="vPaid" role="switch"><span>Khách đã trả tiền</span><i></i></button></div><div id="pv"></div>`,
    foot: `<button class="btn full" id="vSend">${ic('share')}${isMobile ? 'Gửi ảnh hóa đơn' : 'Tải ảnh hóa đơn'}</button>
      <div class="acts"><button data-x="pdf">${ic('file')}PDF</button><button data-x="xls">${ic('table')}Excel</button><button data-x="edit">${ic('pen')}Sửa</button><button data-x="copy">${ic('copy')}Làm lại</button><button data-x="del" class="bad">${ic('trash')}Xóa</button></div>`
  });
  const pv = m.q('#pv'), s = Math.min(1, (pv.clientWidth || 340) / 420), paid = m.q('#vPaid');
  pv.innerHTML = pagesHTML(inv).map(h => `<div class="pw" style="width:${420 * s}px;height:${594 * s}px"><div style="transform:scale(${s});transform-origin:0 0;width:420px">${h}</div></div>`).join('');
  paid.setAttribute('aria-checked', inv.paid === true);
  paid.onclick = async () => {
    const was = inv.paid; inv.paid = was !== true;
    try { await write((p, i) => i.put(inv)); } catch (e) { inv.paid = was; return fail(e); }
    paid.setAttribute('aria-checked', inv.paid); if (tab === 'bills' || tab === 'stats') render();
  };
  // Tạo ảnh sẵn ngay khi mở để bấm Gửi là gửi được liền
  let shots; const canv = () => shots ??= shoot(inv).catch(e => { shots = null; throw e; });
  let jpgs; const images = () => jpgs ??= canv().then(cs => Promise.all(cs.map(async (c, i) => new File([await toBlob(c, 'image/jpeg', .92)], fileName(inv, cs.length > 1 ? `-${i + 1}.jpg` : '.jpg'), { type: 'image/jpeg' })))).catch(e => { jpgs = null; throw e; });
  setTimeout(() => images().catch(() => {}), 350);
  const run = async (b, fn) => { b.disabled = true; try { await fn(); } catch (e) { console.error(e); tell('Chưa tạo được file', e.message || 'Hãy thử lại.'); } b.disabled = false; };
  m.q('#vSend').onclick = e => run(e.currentTarget, async () => deliver(await images(), isMobile));
  m.q('.acts').onclick = async e => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    const x = b.dataset.x;
    if (x === 'pdf') run(b, async () => { toast('Đang tạo PDF…'); await deliver([await makePDF(inv, await canv())]); });
    if (x === 'xls') run(b, async () => { toast('Đang tạo Excel…'); await deliver([await makeXLSX(inv)]); });
    if (x === 'edit' || x === 'copy') {
      if (sale.lines.length && !await ask('Đang có đơn chọn dở', 'Bỏ đơn đang chọn dở để làm đơn này?', 'Bỏ đơn dở')) return;
      const again = x === 'copy';
      sale = { ...newSale(), customer: inv.customer || '', cphone: inv.cphone || '', edit: again ? '' : inv.id, discount: again ? 0 : inv.discount || 0, ship: again ? 0 : inv.ship || 0, paid: !again && inv.paid === true };
      sale.lines = inv.items.map(it => { // hóa đơn cũ chưa ghi mã sản phẩm nên tìm theo tên
        const p = prod(it.pid) || products.find(y => y.name === it.name && y.price === it.price) || products.find(y => y.name === it.name);
        if (again && p) return saleLine(p, it.qty);
        const l = { pid: p?.id, name: it.name, price: it.price, qty: it.qty }; if (isNum(it.cost)) l.cost = it.cost; return l;
      });
      saveDraft(); m.close(); mode = 'sell'; setTab('products', true); openSale();
    }
    if (x === 'del') {
      if (!await ask('Xóa hóa đơn?', `${inv.code}${inv.customer ? ' của ' + inv.customer : ''} sẽ bị xóa hẳn.${inv.items.some(i => i.took) ? ' Hàng được cộng lại vào kho.' : ''}`, 'Xóa', true)) return;
      const back = moveStock(inv.items, []);
      try { await write((ps, is) => { back.forEach(p => ps.put(p)); is.delete(inv.id); }); } catch (err) { return fail(err); }
      applyProducts(back); invoices = invoices.filter(v => v.id !== inv.id); if (sale.edit === inv.id) { sale = newSale(); saveDraft(); }
      m.close(); render(); toast('Đã xóa hóa đơn');
    }
  };
}

async function makePDF(inv, canvases) {
  await loadScript('lib/jspdf.umd.min.js', 'jspdf');
  const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: [148, 210] });
  canvases.forEach((c, i) => { if (i) pdf.addPage([148, 210]); pdf.addImage(c.toDataURL('image/jpeg', .92), 'JPEG', 0, 0, 148, 210); });
  return new File([pdf.output('blob')], fileName(inv, '.pdf'), { type: 'application/pdf' });
}

// Excel: file .xlsx đã định dạng sẵn (tiêu đề, cột, viền, số tiền, tổng, thông tin chuyển khoản + QR)
const toDataURL = async src => {
  if (src.startsWith('data:')) return src;
  const blob = await (await fetch(src)).blob();
  return new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
};
async function makeXLSX(inv) {
  await loadScript('lib/exceljs.min.js', 'ExcelJS');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Hóa đơn', { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  ws.columns = [{ width: 6 }, { width: 46 }, { width: 14 }, { width: 8 }, { width: 16 }];
  const thin = { style: 'thin', color: { argb: 'FF9AA5A8' } }, box = { top: thin, left: thin, bottom: thin, right: thin };
  const TEAL = 'FF0F6572', nf = '#,##0';
  const line = (text, o = {}) => { // một dòng gộp 5 cột
    const r = ws.addRow([text]); ws.mergeCells(r.number, 1, r.number, 5);
    r.getCell(1).font = { name: 'Arial', size: o.size || 11, bold: !!o.bold, italic: !!o.italic, color: { argb: o.color || 'FF000000' } };
    r.getCell(1).alignment = { horizontal: o.left ? 'left' : 'center', vertical: 'middle' };
    if (o.h) r.height = o.h; return r;
  };
  line(inv.shop, { size: 18, bold: true, color: TEAL, h: 28 });
  line('SĐT: ' + inv.phone);
  line('HOÁ ĐƠN THANH TOÁN', { size: 14, bold: true, h: 26 });
  line('Ngày: ' + fdate(inv.date), { left: true });
  const who = [inv.customer, inv.cphone].filter(Boolean).join(' - '); if (who) line('Khách: ' + who, { left: true });
  ws.addRow([]);
  const hr = ws.addRow(['STT', 'Sản phẩm', 'Đơn giá', 'SL', 'Thành tiền']); hr.height = 22;
  hr.eachCell(c => { c.font = { name: 'Arial', bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TEAL } }; c.alignment = { horizontal: 'center', vertical: 'middle' }; c.border = box; });
  const first = hr.number + 1;
  inv.items.forEach((it, i) => {
    const r = ws.addRow([i + 1, it.name, it.price, it.qty, { formula: `C${first + i}*D${first + i}`, result: it.price * it.qty }]);
    r.eachCell(c => { c.font = { name: 'Arial', size: 11 }; c.border = box; c.alignment = { vertical: 'middle', wrapText: true }; });
    r.getCell(1).alignment = r.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
    r.getCell(3).numFmt = r.getCell(5).numFmt = nf;
  });
  const last = first + inv.items.length - 1, qty = inv.items.reduce((s, i) => s + i.qty, 0), goods = inv.items.reduce((s, i) => s + i.qty * i.price, 0);
  const sumRow = (label, q, v, bold) => {
    const r = ws.addRow([label, '', '', q, v]); ws.mergeCells(r.number, 1, r.number, 3); r.height = bold ? 24 : 20;
    r.eachCell({ includeEmpty: true }, c => { c.font = { name: 'Arial', size: bold ? 12 : 11, bold }; c.border = box; c.alignment = { vertical: 'middle' }; if (bold) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF3D6' } }; });
    r.getCell(1).alignment = { horizontal: 'right', vertical: 'middle' }; r.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' }; r.getCell(5).numFmt = nf;
    return r.number;
  };
  const qf = { formula: `SUM(D${first}:D${last})`, result: qty }, gf = { formula: `SUM(E${first}:E${last})`, result: goods };
  if (inv.discount || inv.ship) {
    const a = sumRow('Tiền hàng', qf, gf, false); let b = a;
    if (inv.discount) b = sumRow('Giảm giá', '', -inv.discount, false);
    if (inv.ship) b = sumRow('Phí giao hàng', '', inv.ship, false);
    sumRow('TỔNG CỘNG', '', { formula: `SUM(E${a}:E${b})`, result: inv.total }, true);
  } else sumRow('TỔNG CỘNG', qf, gf, true);
  ws.addRow([]);
  line('Thông tin chuyển khoản', { bold: true, left: true });
  line('Chủ tài khoản: ' + settings.bankHolder, { left: true });
  line('Số tài khoản: ' + settings.bankAcc, { left: true });
  line('Ngân hàng: ' + settings.bankName, { left: true });
  const qrRow = ws.rowCount, dataUrl = await toDataURL(settings.qr || 'qr.png');
  const id = wb.addImage({ base64: dataUrl, extension: dataUrl.startsWith('data:image/png') ? 'png' : 'jpeg' });
  ws.addImage(id, { tl: { col: 1, row: qrRow + .3 }, ext: { width: 150, height: 150 } });
  for (let i = 0; i < 9; i++) ws.addRow([]);
  line('Xin cảm ơn, hẹn gặp lại', { italic: true });
  return new File([await wb.xlsx.writeBuffer()], fileName(inv, '.xlsx'), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/* ---------- 7. Thống kê ---------- */
let statMonth = 'all';
const monthKey = d => { const t = new Date(d); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}`; };
// Lãi của 1 hóa đơn: chỉ tính dòng có giá nhập, trừ tiền giảm giá, không tính phí giao hàng
function invStat(v) {
  let profit = -(v.discount || 0), qty = 0, unknown = 0;
  v.items.forEach(it => { qty += it.qty; if (isNum(it.cost)) profit += (it.price - it.cost) * it.qty; else unknown++; });
  return { profit, qty, unknown, rev: v.total - (v.ship || 0), none: unknown === v.items.length };
}
function vStats() {
  const months = [...new Set(invoices.map(v => monthKey(v.date)))]; if (!months.includes(statMonth)) statMonth = 'all';
  if (!invoices.length) { $('#view').innerHTML = `<div class="panel empty">${ic('chart')}<b>Chưa có số liệu</b>Tạo hóa đơn đầu tiên là có doanh thu và lãi ở đây.</div>`; return; }
  const list = invoices.filter(v => statMonth === 'all' || monthKey(v.date) === statMonth);
  let rev = 0, prof = 0, qty = 0, unk = 0, due = 0;
  list.forEach(v => { const s = invStat(v); rev += s.rev; if (!s.none) prof += s.profit; qty += s.qty; unk += s.unknown; if (v.paid === false) due += v.total; });
  $('#view').innerHTML = `
    <label class="pick"><select id="sm" aria-label="Khoảng thời gian"><option value="all">Tất cả thời gian</option>${months.map(k => `<option value="${k}"${k === statMonth ? ' selected' : ''}>${monthName(k)}</option>`).join('')}</select>${ic('chev')}</label>
    <div class="panel pad"><div class="hero"><small>Tiền lãi</small><b${prof < 0 ? ' class="neg"' : ''}>${vnd(prof)}</b></div>
      <div class="nums"><div><small>Doanh thu</small><b>${vnd(rev)}</b></div><div><small>Khách chưa trả</small><b>${vnd(due)}</b></div>
      <div><small>Hóa đơn</small><b>${list.length}</b></div><div><small>Sản phẩm đã bán</small><b>${fmt(qty)}</b></div></div></div>
    ${unk ? `<p class="note">Có ${unk} dòng hàng chưa ghi giá nhập nên chưa tính vào tiền lãi.</p>` : ''}
    <h2 class="mh"><span>Lãi từng hóa đơn</span></h2>
    <div class="panel">${list.map(v => {
      const s = invStat(v);
      return `<details><summary class="li">${dayBox(v.date)}<span class="nm"><b>${esc(v.customer || v.code)}</b><small>${statMonth === 'all' ? `Tháng ${new Date(v.date).getMonth() + 1} · ` : ''}${s.qty} sản phẩm</small></span><span class="r"><b class="${s.none ? '' : s.profit < 0 ? 'neg' : 'pos'}">${s.none ? '—' : vnd(s.profit)}</b><small>Thu ${fmt(s.rev)}</small></span></summary>
        <div class="sub">${v.items.map(it => { const k = isNum(it.cost); return `<div><span>${esc(it.name)}<small>Nhập ${k ? fmt(it.cost) : '?'} · Bán ${fmt(it.price)} · SL ${it.qty}</small></span><b>${k ? vnd((it.price - it.cost) * it.qty) : '—'}</b></div>`; }).join('')}${v.discount ? `<div><span>Giảm giá</span><b>−${vnd(v.discount)}</b></div>` : ''}</div></details>`;
    }).join('')}</div>`;
  $('#sm').onchange = e => { statMonth = e.target.value; vStats(); };
}

/* ---------- 8. Cài đặt, sao lưu ---------- */
// Giao diện nhớ trong localStorage của từng máy (hàm paint ở đầu index.html), không đụng tới dữ liệu và file sao lưu
const THEMES = [['sua', 'Trắng sữa'], ['trang', 'Sáng trắng'], ['toi', 'Tối']];
function setTheme(k) {
  paint(k); try { localStorage.setItem('mechivas-theme', k); } catch (e) { }
  document.querySelectorAll('[data-th]').forEach(b => b.setAttribute('aria-checked', b.dataset.th === k));
}
let installEvt;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (tab === 'settings') vSettings(); });
function vSettings() {
  const F = [['shopName', 'Tên cửa hàng'], ['phone', 'Số điện thoại', 'tel']], B = [['bankHolder', 'Chủ tài khoản'], ['bankAcc', 'Số tài khoản', 'numeric'], ['bankName', 'Ngân hàng, chi nhánh']];
  const field = ([k, t, im]) => `<label class="fr"><span>${t}</span><input data-set="${k}" autocomplete="off" enterkeyhint="done" ${im ? `inputmode="${im}"` : ''} value="${esc(settings[k])}"></label>`;
  const act = (id, i, t, sub) => `<button class="act" id="${id}"><span class="tile">${ic(i)}</span><span class="nm"><b>${t}</b><small id="${id}R">${sub}</small></span>${ic('chev')}</button>`;
  $('#view').innerHTML = `
    <p class="note ver">Phiên bản ${APP_VERSION}</p>
    ${isStandalone ? '' : `<div class="panel">${installEvt ? act('inst', 'down', 'Cài app vào điện thoại', 'Mở nhanh, dùng được khi mất mạng') : `<div class="pad"><b>Cài app vào điện thoại</b><p>${isIOS ? 'Mở trang này bằng <b>Safari</b>, bấm nút <b>Chia sẻ</b>, chọn <b>Thêm vào MH chính</b>.' : 'Mở trang này bằng <b>Chrome</b>, bấm dấu <b>ba chấm</b> ở góc trên, chọn <b>Thêm vào màn hình chính</b> hoặc <b>Cài đặt ứng dụng</b>.'}</p></div>`}</div>`}
    <h2 class="mh"><span>Giao diện</span></h2>
    <div class="panel tms" role="radiogroup" aria-label="Giao diện">${THEMES.map(([k, t]) => `<button class="tm" role="radio" data-th="${k}" aria-checked="${k === document.documentElement.dataset.theme}"><span class="mini" data-theme="${k}"><i></i><i></i><i></i></span><b>${ic('check')}${t}</b></button>`).join('')}</div>
    <h2 class="mh"><span>Dữ liệu</span></h2>
    <div class="panel">${CLOUD ? act('cl', 'cloud', 'Tự lưu lên mạng', esc(syncState())) : ''}${act('bk', 'down', 'Sao lưu ngay', lastBackup ? 'Lần gần nhất ' + fday(lastBackup) : 'Chưa sao lưu lần nào ở bản này')}${act('rs', 'up', 'Khôi phục từ file', 'Lấy lại dữ liệu đã sao lưu')}</div>
    <p class="note">${sync ? 'Sản phẩm, ảnh và hóa đơn tự lưu lên mạng mỗi khi có thay đổi.' : 'Sản phẩm, ảnh và hóa đơn chỉ nằm trên máy này.'}</p>
    <h2 class="mh"><span>Cửa hàng</span></h2>
    <div class="panel">${F.map(field).join('')}</div>
    <h2 class="mh"><span>Nhận chuyển khoản</span></h2>
    <div class="panel">${B.map(field).join('')}
      <div class="qrset"><img src="${esc(settings.qr || 'qr.png')}" alt="Mã QR nhận tiền"><div><button class="btn alt sm" id="qrPick">Đổi ảnh QR</button>${settings.qr ? '<button class="btn bad sm" id="qrDel">Dùng QR gốc</button>' : ''}</div></div></div>
    <h2 class="mh"><span>Ứng dụng</span></h2>
    <div class="panel">${act('chk', 'sync', 'Phiên bản ' + APP_VERSION, 'Chạm để kiểm tra bản mới')}</div>`;
  $('#view').querySelectorAll('[data-set]').forEach(i => i.onchange = async () => {
    const k = i.dataset.set; settings[k] = i.value.trim() || (k === 'shopName' ? DEFAULTS.shopName : ''); i.value = settings[k]; $('#shop').textContent = settings.shopName;
    try { await saveSettings(); toast('Đã lưu'); } catch (e) { fail(e); }
  });
  $('.tms').onclick = e => { const b = e.target.closest('[data-th]'); if (b) setTheme(b.dataset.th); };
  $('#qrPick').onclick = async () => { const f = await pickFile('image/*'); if (!f) return; try { [settings.qr] = await drawImg(f, [600], 'image/png'); await saveSettings(); vSettings(); toast('Đã đổi mã QR'); } catch (e) { fail(e); } };
  if (settings.qr) $('#qrDel').onclick = async () => { settings.qr = ''; await saveSettings(); vSettings(); };
  if ($('#inst')) $('#inst').onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; vSettings(); };
  $('#chk').onclick = checkUpdate; $('#bk').onclick = backup; if (CLOUD) $('#cl').onclick = openSync;
  $('#rs').onclick = async () => { const f = await pickFile('.json,application/json'); if (f) restore(f); };
}
async function backup() {
  const t = new Date(), d = { app: 'mechivas', version: 1, exported: t.toISOString(), settings, products, invoices, draft: { sale, stockIn }, theme: document.documentElement.dataset.theme };
  const f = new File([JSON.stringify(d)], `mechivas-backup-${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}.json`, { type: 'application/json' });
  if (!await deliver([f])) return;
  lastBackup = Date.now(); await setMeta('lastBackup', lastBackup); if (tab === 'settings') vSettings(); drawBar();
}
async function restore(file) {
  let d; try { d = JSON.parse(await file.text()); } catch { }
  const ok = d && Array.isArray(d.products) && Array.isArray(d.invoices) && [...d.products, ...d.invoices].every(x => x && x.id) && d.invoices.every(v => Array.isArray(v.items));
  if (!ok) return tell('Không dùng được file này', 'Đây không phải file sao lưu của Mẹ Chivas. Dữ liệu trên máy vẫn giữ nguyên.');
  const pics = d.products.filter(p => p.img).length;
  if (!await ask('Khôi phục dữ liệu?', `File ngày ${d.exported ? fdate(d.exported) : 'không rõ'}: ${d.products.length} sản phẩm (${pics} có ảnh), ${d.invoices.length} hóa đơn. Dữ liệu đang có trên máy (${products.length} sản phẩm, ${invoices.length} hóa đơn) sẽ được thay hết${sync ? ', các máy dùng chung mã gia đình cũng đổi theo' : ''}.`, 'Khôi phục', true)) return;
  const next = { ...DEFAULTS, ...d.settings }, at = Date.parse(d.exported) || 0, dr = d.draft || {}; // file cũ không có draft, theme
  const draft = { sale: Array.isArray(dr.sale?.lines) ? { ...newSale(), ...dr.sale } : newSale(), stockIn: Array.isArray(dr.stockIn) ? dr.stockIn : [] };
  busy = true; // đang thay toàn bộ dữ liệu, chưa nhận phần của máy khác
  try {
    await write((ps, is, ms) => { ps.clear(); is.clear(); d.products.forEach(p => ps.put(p)); d.invoices.forEach(v => is.put(v)); ms.put({ key: 'settings', value: next }); ms.put({ key: 'seeded', value: 1 }); ms.put({ key: 'draft', value: draft }); ms.put({ key: 'lastBackup', value: at }); });
    settings = next; lastBackup = at; await loadAll();
  } catch (e) { return fail(e); } finally { busy = false; }
  sale = draft.sale; stockIn = draft.stockIn.filter(l => prod(l.pid));
  if (THEMES.some(t => t[0] === d.theme)) setTheme(d.theme);
  await fillCosts(COST_UPDATE, true).catch(console.error); render(); toast('Đã khôi phục dữ liệu'); fitPhotos().catch(console.error);
}
// Điền giá nhập trong data.js, mỗi máy đúng 1 lần, chỉ món TRÙNG TÊN. Giá nhập cũ được giữ trong meta để còn lấy lại được.
// missing = true: vừa khôi phục file sao lưu cũ, chỉ điền món chưa có giá nhập
async function fillCosts({ id, costs }, missing) {
  if (!missing && (settings.filled?.[id] || await getMeta(id))) return 0; // settings.filled đi theo mọi máy: máy khác đã điền thì thôi, khỏi đè giá vừa sửa tay
  const key = s => String(s ?? '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  const map = new Map(costs.map(([n, c]) => [key(n), c])), old = products.filter(p => map.has(key(p.name)) && !(missing && isNum(p.cost)));
  const list = old.map(p => ({ ...p, cost: map.get(key(p.name)) }));
  const next = { ...settings, filled: { ...settings.filled, [id]: 1 } };
  await write((ps, is, ms) => { list.forEach(p => ps.put(p)); ms.put({ key: 'settings', value: next }); if (!missing) ms.put({ key: id, value: { at: Date.now(), old: old.map(p => [p.id, p.cost ?? null]) } }); });
  settings = next; applyProducts(list);
  if (!sale.edit) sale.lines.forEach(l => { const p = list.find(x => x.id === l.pid); if (p) l.cost = p.cost; });
  return list.length;
}
async function checkUpdate() {
  const r = $('#chkR'); r.textContent = 'Đang kiểm tra…';
  try {
    const res = await fetch('app.js?_=' + Date.now(), { cache: 'no-store' }), v = ((await res.text()).match(/APP_VERSION\s*=\s*'([^']+)'/) || [])[1];
    if (!res.ok || !v) throw 0;
    if (v === APP_VERSION) return void (r.textContent = `Đang dùng bản mới nhất (${v}).`);
    r.textContent = `Đang lên bản ${v}, app sẽ tự mở lại…`;
    await (await navigator.serviceWorker?.getRegistration())?.update();
  } catch { r.textContent = 'Chưa kiểm tra được, hãy bật mạng rồi thử lại.'; }
}

/* ---------- 9. Tự lưu lên mạng (đồng bộ bằng mã gia đình) ---------- */
// Máy vẫn dùng dữ liệu của chính nó nên mất mạng vẫn chạy. Có thay đổi thì gửi phần mới, rồi nhận phần của máy khác. Máy chủ: worker.js.
// Khóa của từng bản ghi: p:<mã sản phẩm>, v:<mã hóa đơn>, s (cài đặt). Đơn đang chọn dở và màu giao diện là của riêng từng máy, không gửi.
// Trong kho meta: 'sync' = { tk, code, id, rev, at, join }; 'b:<khóa>' = { r, d } hoặc { r, x: 1 } là bản cuối cùng máy này và máy chủ GIỐNG NHAU.
// So bản đó với dữ liệu đang có là biết máy này vừa thêm, sửa, xóa gì, nên các chỗ khác trong app không phải báo gì thêm.
const CLOUD = /\.workers\.dev$/.test(location.hostname) || ['127.0.0.1', 'localhost'].includes(location.hostname); // link GitHub cũ không có máy chủ
let sync = null, busy = false, syncing = false, syncAgain = false, syncWait = false, syncTxt = '', syncErr = '', syncTimer;
const base = new Map(), picIds = new Map(), pics = new Map(); // khóa -> bản giống nhau; ảnh -> mã ảnh; mã ảnh -> ảnh
const J = JSON.stringify, PICS = ['img', 'big', 'qr'], PIC = /^[0-9a-z]{1,8}-[0-9a-f]{16}$/;

// Ảnh được gửi riêng 1 lần theo mã, bản ghi chỉ mang mã ảnh, nên sửa giá không phải gửi lại ảnh
function picId(s) {
  if (typeof s !== 'string' || !s.startsWith('data:')) return s;
  let h = picIds.get(s); if (h) return h;
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  h = s.length.toString(36) + '-' + [a, b].map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  picIds.set(s, h); pics.set(h, s); return h;
}
const pack = o => { const r = {}; Object.keys(o).sort().forEach(k => { if (o[k] !== undefined) r[k] = PICS.includes(k) ? picId(o[k]) : o[k]; }); return r; };
const unpack = o => { const r = { ...o }; PICS.forEach(k => { if (PIC.test(r[k])) r[k] = pics.get(r[k]) || ''; }); return r; };
function localItems() {
  const m = new Map([['s', J(pack(settings))]]);
  products.forEach(p => m.set('p:' + p.id, J(pack(p)))); invoices.forEach(v => m.set('v:' + v.id, J(pack(v)))); return m;
}
function changes() {
  const out = [], now = localItems();
  for (const [k, d] of now) { const b = base.get(k); if (!b || b.x || b.d !== d) out.push({ k, r: b?.r || 0, d }); }
  for (const [k, b] of base) if (!b.x && !now.has(k)) out.push({ k, r: b.r, x: 1 });
  return out;
}
// Sản phẩm mẫu còn nguyên, chưa ai đụng tới: không bao giờ được đè lên sản phẩm đã sửa
const fresh = (id, d) => { const s = /^s\d+$/.test(id) && SEED_PRODUCTS[id.slice(1) - 1]; return !!s && d.name === s[0] && d.price === s[1] && !d.img && !isNum(d.stock); };

// Trộn khi hai bên cùng sửa một bản ghi: mỗi ô lấy bên có sửa. was = bản giống nhau lần cuối, không có (máy mới vào) thì ô trống nhường ô có dữ liệu, còn lại theo keep
const GROUPS = [['img', 'big'], ['items', 'discount', 'ship', 'total']]; // các ô phải đi cùng nhau
function merge(k, was, mine, theirs, keep) {
  const out = { ...theirs }, val = (o, x) => o[x] === '' || o[x] === undefined ? null : o[x], same = (a, b, ks) => J(ks.map(x => val(a, x))) === J(ks.map(x => val(b, x)));
  const none = (o, x) => val(o, x) === null || (k === 's' && o[x] === DEFAULTS[x]), solo = [...new Set([...Object.keys(mine), ...Object.keys(theirs)])].filter(x => x !== 'fit' && !GROUPS.flat().includes(x));
  for (const ks of [...GROUPS, ...solo.map(x => [x])]) {
    const x = ks[0]; let take;
    if (same(mine, theirs, ks)) continue;
    if (x === 'counter') take = (mine.counter || 0) > (theirs.counter || 0);
    else if (x === 'stock' && was && [was, mine, theirs].every(o => isNum(o.stock))) { out.stock = Math.max(0, theirs.stock + mine.stock - was.stock); continue; } // hai máy cùng bán: trừ cả hai
    else if (was) take = !same(mine, was, ks);
    else take = none(theirs, x) || (!none(mine, x) && keep);
    if (take) ks.forEach(y => { if (mine[y] === undefined) delete out[y]; else out[y] = mine[y]; });
  }
  const ph = GROUPS[0], f = !same(out, theirs, ph) ? mine.fit : theirs.fit || (same(mine, theirs, ph) ? mine.fit : undefined); // khung ảnh đi theo ảnh
  if (f) out.fit = f; else delete out.fit;
  return out;
}

async function call(path, o = {}) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 60000);
  try {
    let r, x;
    try {
      r = await fetch('/api/' + path, { method: o.method || (o.body ? 'POST' : 'GET'), signal: c.signal, cache: 'no-store', headers: { ...(sync?.tk && { authorization: 'Bearer ' + sync.tk }), ...(o.body && { 'content-type': o.text ? 'text/plain' : 'application/json' }) }, body: o.body && (o.text ? o.body : J(o.body)) });
      x = r.ok && o.raw ? await r.text() : await r.json().catch(() => ({}));
    } catch { throw Object.assign(new Error('Chưa có mạng'), { status: 0 }); }
    if (!r.ok) throw Object.assign(new Error(x.error || 'Máy chủ đang bận'), { status: r.status });
    return x;
  } finally { clearTimeout(t); }
}
const pool = async (list, n, fn) => { const l = [...list]; await Promise.all(Array.from({ length: n }, async () => { while (l.length) await fn(l.shift()); })); };
const keysOf = s => new Promise((res, rej) => { const r = db.transaction(s).objectStore(s).getAllKeys(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

// Chỉ thay dữ liệu đang hiện khi người dùng không mở cửa sổ và không đang gõ. Không thì đợi, đóng cửa sổ xong nhận tiếp
const idle = () => { const a = document.activeElement; return !busy && !sheets.length && !dirty.size && !(a?.matches('input,textarea') && a.id !== 'q'); };
const saveSync = () => write((p, i, m) => m.put({ key: 'sync', value: sync }));
async function loadSync() {
  const all = await read('meta'); base.clear(); sync = null;
  all.forEach(({ key, value }) => { if (key === 'sync') sync = value; else if (key.startsWith('b:')) base.set(key.slice(2), value); });
}
const swap = (o, n) => { Object.keys(o).forEach(k => delete o[k]); Object.assign(o, n); }; // giữ nguyên đối tượng, vì chỗ khác đang trỏ tới nó

// Tải ảnh còn thiếu của các bản ghi sắp nhận
async function fetchPics(items) {
  const need = new Set(), gone = new Set(), own = it => PICS.map(k => it.o[k]).filter(h => PIC.test(h) && !pics.has(h));
  items.forEach(it => { it.o = it.x ? {} : JSON.parse(it.d); own(it).forEach(h => need.add(h)); });
  await pool(need, 4, async h => {
    let s; try { s = await call('anh/' + h, { raw: true }); } catch (e) { if (e.status !== 404) throw e; gone.add(h); return; }
    if (picId(s) !== h) throw new Error('Ảnh tải về bị lỗi');
  });
  if (gone.size) items.forEach(it => { if (own(it).length) { PICS.forEach(k => { if (gone.has(it.o[k])) it.o[k] = ''; }); it.d = J(it.o); } });
}
// Nhận một nhóm bản ghi từ máy chủ. Trộn, ghi và đổi trên màn hình trong cùng một nhịp nên không chen ngang việc người dùng đang làm
async function take(items, rev) {
  const now = localItems(), put = { p: [], v: [] }, del = { p: new Set(), v: new Set() }, seen = []; let cfg = null;
  for (const { k, r, x, d, o: theirs } of items) {
    const b = base.get(k), t = k[0], id = k.slice(2), mine = now.has(k) ? JSON.parse(now.get(k)) : null, was = b && !b.x ? JSON.parse(b.d) : null;
    if (b && b.r >= r) continue;
    seen.push([k, x ? { r, x: 1 } : { r, d }]);
    if (x) { if (mine && t !== 's' && (was ? now.get(k) === b.d : sync.join && (!sync.join.keep || fresh(id, mine)))) del[t].add(id); continue; } // máy này vừa sửa thì giữ lại
    if (!mine) { if (was ? b.d !== d : !(sync.join?.blank && t === 'p' && fresh(id, theirs))) put[t].push(unpack(theirs)); continue; }
    const got = !was && t === 'p' && fresh(id, mine) ? theirs : !was && t === 'p' && fresh(id, theirs) ? mine : merge(k, was, mine, theirs, !sync.join || sync.join.keep);
    if (J(pack(got)) === now.get(k)) continue;
    if (t === 's') cfg = { ...DEFAULTS, ...unpack(got) }; else put[t].push(unpack(got));
  }
  // Hai máy cùng lập hóa đơn lúc mất mạng thì trùng số: máy gửi sau đổi sang số kế tiếp
  if (!sync.join && put.v.length) {
    const codes = new Set(put.v.map(v => v.code)), dup = invoices.filter(v => !base.has('v:' + v.id) && codes.has(v.code) && !put.v.some(n => n.id === v.id));
    if (dup.length) { cfg = { ...(cfg || settings) }; dup.reverse().forEach(v => { cfg.counter = Math.max(cfg.counter, ...[...invoices, ...put.v].map(y => +/^HD(\d+)$/.exec(y.code)?.[1] || 0)) + 1; v.code = 'HD' + String(cfg.counter).padStart(4, '0'); put.v.push({ ...v }); }); }
  }
  if (rev) sync.rev = rev;
  const saved = write((ps, is, ms) => {
    put.p.forEach(p => ps.put(p)); put.v.forEach(v => is.put(v)); del.p.forEach(id => ps.delete(id)); del.v.forEach(id => is.delete(id));
    if (cfg) ms.put({ key: 'settings', value: cfg }); seen.forEach(([k, v]) => ms.put({ key: 'b:' + k, value: v })); ms.put({ key: 'sync', value: sync });
  });
  seen.forEach(([k, v]) => base.set(k, v)); if (cfg) settings = cfg;
  put.p.forEach(n => { const o = prod(n.id); if (!o) return products.push(n); const old = o.price; swap(o, n); followProduct(o, old); });
  put.v.forEach(n => { const o = invoices.find(v => v.id === n.id); o ? swap(o, n) : invoices.push(n); });
  if (del.p.size) { products = products.filter(p => !del.p.has(p.id)); stockIn = stockIn.filter(l => !del.p.has(l.pid)); if (!sale.edit) sale.lines = sale.lines.filter(l => !del.p.has(l.pid)); }
  if (del.v.size) invoices = invoices.filter(v => !del.v.has(v.id));
  products.sort((a, b) => a.order - b.order); invoices.sort((a, b) => b.date - a.date);
  if (put.p.length || put.v.length || del.p.size || del.v.size || cfg) { saveDraft(); $('#shop').textContent = settings.shopName; tab === 'products' ? refreshList() : render(); }
  try { await saved; } catch (e) { await loadAll(); await loadSync(); throw e; } // máy đầy bộ nhớ: quay về đúng những gì đã lưu
}

// Máy vừa nhập mã: xem trước dữ liệu trên mạng. Hai bên khác nhau thật sự thì hỏi, không tự đoán
async function prepareJoin() {
  const all = []; let since = 0, res, n = 0;
  do { res = await call('dongbo', { body: { since } }); all.push(...res.items); since = res.items.at(-1)?.r ?? since; } while (res.more);
  const now = localItems();
  for (const { k, x, d } of all) {
    const m = now.get(k); if (!m || m === d) continue;
    const a = JSON.parse(m), b = x ? null : JSON.parse(d), id = k.slice(2), p = k[0] === 'p';
    if (p && (fresh(id, a) || (b && fresh(id, b)))) continue;
    if (x || J(pack(merge(k, null, a, b, true))) !== J(pack(merge(k, null, a, b, false)))) n++;
  }
  let keep = true;
  if (n) {
    keep = await new Promise(res => {
      let v = null;
      const m = sheet({ title: 'Hai bên khác nhau', alert: true, body: `<p>Có ${n} mục trên máy này khác với bản đã lưu trên mạng. Giữ theo bên nào? Những mục còn lại được gộp đủ cả hai bên.</p>`, foot: '<button class="btn alt" data-v="0">Theo bản trên mạng</button><button class="btn" data-v="1">Theo máy này</button>', onclose: () => res(v) });
      m.q('.sf').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { v = b.dataset.v === '1'; m.close(); } };
    });
    if (keep === null) { await leaveSync(); throw Object.assign(new Error('Chưa bật'), { stop: 1 }); }
  }
  sync.join = { keep, any: all.some(it => it.k[0] === 'p' && !it.x), blank: all.every(it => it.x || it.k === 's' || (it.k[0] === 'p' && fresh(it.k.slice(2), JSON.parse(it.d)))) };
  await saveSync();
}
async function leaveSync() {
  const ks = (await keysOf('meta')).filter(k => k === 'sync' || k.startsWith('b:')); sync = null; base.clear(); syncErr = syncTxt = '';
  await write((p, i, m) => ks.forEach(k => m.delete(k)));
}

async function pull() {
  let done = 0;
  for (;;) {
    const res = await call('dongbo', { body: { since: sync.rev } });
    if (sync.id && (res.id !== sync.id || res.rev < sync.rev)) { // máy chủ đã làm lại từ đầu: so lại toàn bộ như máy mới vào
      const { tk, code, at } = sync; await leaveSync(); sync = { tk, code, at, id: '', rev: 0, join: {} }; await saveSync(); return false;
    }
    sync.id = res.id;
    const last = res.items.at(-1)?.r, items = res.items.filter(it => !(base.get(it.k)?.r >= it.r));
    if (!items.length && last) { sync.rev = last; await saveSync(); }
    for (let i = 0; i < items.length; i += 8) {
      const part = items.slice(i, i + 8); await fetchPics(part);
      if (!idle()) { syncWait = true; return null; }
      await take(part, part.at(-1).r); done += part.length;
      if (items.length > 8 || res.more) note(`Đang tải về ${done}/${done + items.length - i - part.length}${res.more ? '+' : ''}`);
    }
    if (!res.more) return true;
  }
}
async function push() {
  let list = changes(), redo = false, bad = 0;
  if (list.some(c => c.x)) { // chỉ báo xóa khi trong kho của máy thật sự không còn
    const have = new Set([...(await keysOf('products')).map(k => 'p:' + k), ...(await keysOf('invoices')).map(k => 'v:' + k)]);
    list = list.filter(c => !c.x || !have.has(c.k));
  }
  for (let i = 0; i < list.length; i += 10) {
    let part = list.slice(i, i + 10);
    if (list.length > 10) note(`Đang gửi lên ${i}/${list.length}`);
    for (let turn = 0; turn < 2 && part.length; turn++) {
      const res = await call('dongbo', { body: { put: part } }), okd = part.filter(c => res.ok[c.k]), stuck = new Set([...res.clash.map(c => c.k), ...res.bad]);
      if (okd.length) { okd.forEach(c => base.set(c.k, c.x ? { r: res.ok[c.k], x: 1 } : { r: res.ok[c.k], d: c.d })); await write((p, v, m) => okd.forEach(c => m.put({ key: 'b:' + c.k, value: base.get(c.k) }))); }
      if (res.clash.length) { await fetchPics(res.clash); if (idle()) { await take(res.clash); redo = true; } else syncWait = true; }
      bad += res.bad.length; if (res.bad.length) console.error('Máy chủ không nhận', res.bad);
      part = part.filter(c => !res.ok[c.k] && !stuck.has(c.k));
      if (part.length && !turn) await pool(res.need.filter(h => pics.has(h)), 3, h => call('anh/' + h, { method: 'PUT', body: pics.get(h), text: true }));
    }
    bad += part.length;
  }
  if (bad) throw new Error(`Có ${bad} mục chưa lưu được`);
  return redo;
}
async function syncNow() {
  clearTimeout(syncTimer); if (!sync?.tk || !db) return;
  if (syncing) { syncAgain = true; return; }
  syncing = true; syncAgain = syncWait = false; const first = !!sync.join;
  try {
    for (let i = 0; i < 5; i++) {
      if (sync.join && !('keep' in sync.join)) await prepareJoin();
      for (const list of [products]) for (let j = 0; j < list.length; j++) { picId(list[j]?.img); picId(list[j]?.big); if (j % 12 === 11) await new Promise(r => setTimeout(r)); } // tính mã ảnh từng ít một cho khỏi giật
      const got = await pull(); if (got === false) continue;
      if (got === null && sync.join) break; // máy mới vào mà chưa nhận đủ thì chưa được gửi
      if (sync.join) {
        const drop = sync.join.any ? products.filter(p => !base.has('p:' + p.id) && fresh(p.id, p)) : []; // hàng mẫu mà nhà đã xóa
        sync.join = null; await write((p, v, m) => { drop.forEach(x => p.delete(x.id)); m.put({ key: 'sync', value: sync }); });
        if (drop.length) { products = products.filter(p => !drop.includes(p)); refreshList(); }
      }
      if (!await push()) break;
    }
    syncErr = '';
    if (!syncWait) { sync.at = Date.now(); await saveSync(); if (first) toast('Đã lưu hết lên mạng'); }
  } catch (e) {
    if (!e.stop) { syncErr = e.message; if (e.status !== 0) console.error(e); }
    if (e.status === 401 && sync) { sync.tk = ''; await saveSync().catch(console.error); }
  }
  syncing = false; note(''); drawDot();
  if (picIds.size > products.length * 3 + 60) { picIds.clear(); pics.clear(); }
  if (sync?.tk && !syncErr && idle()) { fitPhotos().catch(console.error); fillCosts(COST_UPDATE).then(n => { if (n) refreshList(); }, console.error); }
  if (syncAgain) plan(500);
}
function plan(ms) { clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, ms); }
// Gọi sau mỗi lần ghi dữ liệu: có gì mới thì gửi
let touchTimer;
function touch() { if (!sync?.tk) return; clearTimeout(touchTimer); touchTimer = setTimeout(() => { if (syncing) syncAgain = true; else if (sync?.tk && changes().length) syncNow(); }, 1000); }
const syncState = () => !sync ? 'Chưa bật. Chạm để nhập mã gia đình' : !sync.tk ? 'Cần nhập lại mã gia đình' : syncTxt || (syncErr ? (syncErr === 'Chưa có mạng' ? 'Chưa có mạng, có mạng sẽ tự lưu' : syncErr + ', sẽ tự thử lại') : sync.at ? 'Đã lưu ' + fdate(sync.at) : 'Đang kết nối…');
function note(s) { syncTxt = s; const e = $('#clR'); if (e) e.textContent = syncState(); }
const syncStuck = () => sync && (!sync.tk || (syncErr && Date.now() - (sync.at || 0) > 864e5)); // hơn 1 ngày chưa lưu được thì hiện chấm nhắc

const newCode = () => { const a = 'abcdefghjkmnpqrstuvwxyz', n = '23456789', g = s => [...crypto.getRandomValues(new Uint32Array(4))].map(x => s[x % s.length]).join(''); return `${g(a)}-${g(n)}-${g(a)}`; };
async function openSync() {
  if (sync?.tk) {
    const m = sheet({
      title: 'Tự lưu lên mạng',
      body: `<div class="group"><div class="fr in"><span>Mã gia đình</span><b class="code">${esc(sync.code)}</b></div></div><p>Sản phẩm, ảnh và hóa đơn tự lưu mỗi khi có thay đổi. Máy khác vào Cài đặt, nhập mã này là thấy cùng dữ liệu. Chỉ đưa mã cho người nhà.</p>`,
      foot: '<button class="btn bad" data-off>Tắt ở máy này</button><button class="btn" data-copy>Chép mã</button>'
    });
    m.q('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(sync.code); toast('Đã chép mã'); } catch { toast('Hãy tự ghi lại mã'); } };
    m.q('[data-off]').onclick = async () => {
      if (!await ask('Tắt tự lưu?', 'Dữ liệu trên máy này và trên mạng đều giữ nguyên. Từ lúc tắt, thay đổi ở máy này không được lưu lên mạng nữa.', 'Tắt', true)) return;
      if (syncing) return toast('Đang lưu dở, đợi một chút rồi bấm lại');
      try { await leaveSync(); } catch (e) { return fail(e); } m.close(); vSettings(); drawBar();
    };
    return;
  }
  let on; try { on = (await call('nha')).on; } catch { return tell('Chưa kết nối được', 'Hãy bật mạng rồi thử lại.'); }
  const m = sheet({
    title: on ? 'Nhập mã gia đình' : 'Đặt mã gia đình', lock: true,
    body: `<div class="group"><label class="fr"><span>Mã gia đình</span><input id="fCode" maxlength="40" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" value="${on ? '' : newCode()}"></label></div>
      <p>${on ? 'Nhập đúng mã đã đặt ở máy đầu tiên.' : 'Đây là mã app tạo sẵn. Có thể đổi mã khác, ít nhất 8 ký tự, có cả chữ và số. Hãy ghi lại, máy khác cần mã này. Ai có mã sẽ xem được sản phẩm và hóa đơn.'}</p>`,
    foot: `<button class="btn" id="fOk">${on ? 'Vào' : 'Bật tự lưu'}</button>`
  });
  m.q('#fOk').onclick = async e => {
    const b = e.currentTarget, code = m.q('#fCode').value.trim(); if (!code) return m.q('#fCode').focus();
    b.disabled = true;
    try {
      const { tk } = await call(on ? 'vao' : 'ma', { body: { code } });
      if (!sync) await leaveSync(); // dọn dấu cũ còn sót để không hiểu nhầm là máy này đã xóa hàng
      sync = sync ? { ...sync, tk, code } : { tk, code, id: '', rev: 0, at: 0, join: {} }; await saveSync();
    } catch (x) { b.disabled = false; return toast(x.message); }
    document.activeElement?.blur(); m.close(); vSettings(); syncNow();
  };
}

/* ---------- 10. Khởi động ---------- */
(async () => {
  // App cài từ bản v8 trở về trước: chữ giờ, pin của iPhone luôn màu trắng nên cần dải sẫm ở mép trên
  document.documentElement.classList.toggle('old', isIOS && navigator.standalone === true && !/[?&]v=/.test(location.search));
  if (isIOS && !isStandalone && !location.search) history.replaceState(null, '', '?v=' + APP_VERSION.slice(1)); // thêm vào MH chính từ đây thì icon mang dấu bản mới
  $('#tabs').innerHTML = '<span class="lens"></span>' + TABS.map(([k, i, t]) => `<button data-t="${k}">${ic(i)}${t}</button>`).join('');
  $('#tabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) setTab(b.dataset.t); };
  $('#topAct').innerHTML = ic('plus') + 'Thêm'; $('#topAct').onclick = () => editProduct();
  $('#selbar').onclick = () => mode === 'in' ? openStockIn() : openSale();
  addEventListener('scroll', cap, { passive: true });

  // Có bản mới: tự mở lại app, trừ khi đang mở cửa sổ hoặc đang gõ (khi đó đợi đóng cửa sổ)
  const sw = navigator.serviceWorker;
  if (sw) {
    let had = !!sw.controller; // lần cài đầu tiên thì chưa cần mở lại
    sw.addEventListener('controllerchange', () => { if (!had) { had = true; return; } flushPrices(); if (sheets.length || document.activeElement?.matches('input,textarea')) reloadLater = true; else location.reload(); });
    sw.register('sw.js').then(reg => { // tìm bản mới lúc mở app, lúc quay lại app, và mỗi phút khi app đang mở
      let last = 0; const look = () => { if (document.hidden) return; last = Date.now(); reg.update().catch(() => {}); };
      if (sw.controller) look();
      setTimeout(look, 2e4); setInterval(look, 6e4); addEventListener('online', look); // vừa đưa bản mới lên, máy chủ có lúc còn trả bản cũ nên phải tìm lại
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) return; if (reloadLater && !sheets.length) return location.reload();
        if (Date.now() - last > 1e4) look();
      });
    }, () => {});
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { flushPrices(); setTimeout(() => { if (sync?.tk && changes().length) syncNow(); }, 60); } else syncNow(); }); // rời app: gửi nốt; quay lại: nhận phần mới
  addEventListener('online', () => syncNow()); setInterval(() => { if (!document.hidden) syncNow(); }, 6e4);

  // Bàn phím hiện lên: ẩn thanh dưới, thu cửa sổ nổi vừa phần còn nhìn thấy
  const vv = window.visualViewport;
  let full = innerHeight;
  const fit = () => {
    full = Math.max(full, innerHeight);
    const open = full - vv.height > 140 && !!document.activeElement?.matches('input,textarea'); document.body.classList.toggle('typing', open);
    const r = $('#modalRoot').style; r.position = 'fixed'; r.inset = '0 0 auto'; r.height = open ? vv.height + 'px' : ''; r.top = open ? vv.offsetTop + 'px' : ''; r.zIndex = 50; r.transform = open ? 'translateZ(0)' : '';
    const f = open && document.activeElement, sb = f && f.closest('.sb'); // ô đang gõ luôn nằm trong phần nhìn thấy
    if (sb) { const a = f.getBoundingClientRect(), b = sb.getBoundingClientRect(); if (a.bottom > b.bottom - 14) sb.scrollTop += a.bottom - b.bottom + 14; else if (a.top < b.top + 34) sb.scrollTop -= b.top + 34 - a.top; }
  };
  if (vv && isMobile) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); addEventListener('orientationchange', () => { full = 0; }); }

  try {
    db = await openDB();
    navigator.storage?.persist?.(); // xin trình duyệt không tự xóa dữ liệu
    settings = { ...DEFAULTS, ...((await getMeta('settings')) || {}) };
    if (!(await getMeta('seeded'))) // lần đầu: nạp danh sách sản phẩm mẫu
      await write((ps, is, ms) => { SEED_PRODUCTS.forEach(([name, price], i) => ps.put({ id: 's' + (i + 1), name, price, img: '', order: i + 1 })); ms.put({ key: 'seeded', value: 1 }); });
    await loadAll();
    lastBackup = (await getMeta('lastBackup')) || 0;
    const d = await getMeta('draft'); if (d) { sale = { ...newSale(), ...d.sale }; stockIn = (d.stockIn || []).filter(l => prod(l.pid)); }
    if (CLOUD) await loadSync();
    const filled = sync ? 0 : await fillCosts(COST_UPDATE).catch(e => { console.error(e); return 0; }); // lỗi thì lần mở sau điền lại
    render(); if (filled) toast(`Đã điền giá nhập ${filled} sản phẩm`);
    fitPhotos().catch(console.error); // lỗi thì ảnh vẫn hiện như cũ, lần mở sau dò lại
    syncNow();
  } catch (e) {
    console.error(e);
    $('#view').innerHTML = '<div class="panel empty"><b>Chưa mở được dữ liệu</b>Dữ liệu vẫn nằm trên máy. Hãy đóng hẳn app rồi mở lại. Đừng xóa app.</div>';
  }
})();
