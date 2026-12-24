'use strict';
const APP_VERSION = 'v8'; // <<< MỖI LẦN SỬA CODE: đổi số ở 3 chỗ: đây, CACHE trong sw.js, ?v= trong index.html
const APP_BUILD = '24/12/2026';
/* =====================================================
   Mẹ Chivas - Quản lý sản phẩm & hóa đơn (PWA, chạy offline)
   1) Tiện ích   2) Cơ sở dữ liệu   3) Cửa sổ, chia sẻ file   4) Sản phẩm
   5) Bán hàng, nhập hàng   6) Hóa đơn   7) Thống kê   8) Cài đặt, sao lưu   9) Khởi động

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

const ICONS = {
  box: '<path d="M12 3 4 7v10l8 4 8-4V7z"/><path d="m4 7 8 4 8-4M12 11v10"/>',
  bill: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9.5 8h5M9.5 12h5"/>',
  chart: '<path d="M5 20v-7M12 20V5M19 20v-10"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  image: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m5 18 5-5 3 3 3-3 4 4"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  share: '<path d="M12 15V4M8 7.5 12 4l4 3.5M7 11H5v9h14v-9h-2"/>',
  down: '<path d="M12 4v11M8 11.5l4 3.5 4-3.5M5 20h14"/>', up: '<path d="M12 16V5M8 8.5 12 5l4 3.5M5 20h14"/>',
  file: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/>',
  table: '<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M4 10h16M4 14.5h16M10 5v14"/>',
  pen: '<path d="m5 19 1-4L16 5l3 3L9 18z"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 9V4H4v11h5"/>',
  sync: '<path d="M19 8a8 8 0 0 0-14.5 2M5 16a8 8 0 0 0 14.5-2M19 4v4h-4M5 20v-4h4"/>'
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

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
  if (e.key === 'Enter' && e.target.matches?.('input')) e.target.blur();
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
  t.oncomplete = () => res(); t.onabort = t.onerror = () => rej(t.error || new Error('Không ghi được dữ liệu'));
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
function sheet({ title, body, foot = '', lock = false, onclose }) {
  const el = document.createElement('div');
  el.className = 'modal';
  el.innerHTML = `<section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sh"><b>${esc(title)}</b><button class="x" data-close aria-label="Đóng">${ic('x')}</button></div><div class="sb">${body}</div>${foot ? `<div class="sf">${foot}</div>` : ''}</section>`;
  el.q = s => el.querySelector(s);
  el.close = () => {
    if (el.gone) return; el.gone = true;
    sheets.splice(sheets.indexOf(el), 1); document.body.classList.toggle('deep', sheets.length > 0);
    el.classList.add('out'); setTimeout(() => el.remove(), 200);
    onclose?.();
    if (reloadLater && !sheets.length) location.reload();
  };
  // lock: cửa sổ đang nhập liệu thì chạm ra ngoài không bị đóng mất chữ đã gõ
  el.addEventListener('click', e => { if (e.target.closest('[data-close]') || (e.target === el && !lock)) el.close(); });
  $('#modalRoot').appendChild(el); sheets.push(el); document.body.classList.add('deep');
  if (!isIOS && !guard) { guard = true; history.pushState({ guard: 1 }, ''); } // nút Back của Android đóng cửa sổ thay vì thoát app
  return el;
}
addEventListener('popstate', () => {
  guard = false;
  if (sheets.length) { sheets[sheets.length - 1].close(); if (sheets.length) { guard = true; history.pushState({ guard: 1 }, ''); } }
});
const ask = (title, msg, ok = 'Đồng ý', bad = false) => new Promise(res => {
  let v = false;
  const m = sheet({ title, body: `<p style="margin:4px 0 12px">${esc(msg)}</p>`, foot: `<button class="btn alt" data-close>Không</button><button class="btn${bad ? ' bad' : ''}" data-ok>${esc(ok)}</button>`, onclose: () => res(v) });
  m.q('[data-ok]').onclick = () => { v = true; m.close(); };
});
const tell = (title, msg) => sheet({ title, body: `<p style="margin:4px 0 12px">${esc(msg)}</p>`, foot: '<button class="btn" data-close>Đã hiểu</button>' });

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
// Hỏi chụp hay chọn ảnh, xong gọi done(ảnh nhỏ cho danh sách, ảnh lớn để xem)
function choosePhoto(title, done) {
  const m = sheet({ title, body: `<button class="btn full" data-cam="1">${ic('camera')}Chụp ảnh</button><button class="btn alt full" data-cam="0">${ic('image')}Chọn ảnh có sẵn</button>` });
  m.addEventListener('click', async e => {
    const b = e.target.closest('[data-cam]'); if (!b) return;
    const f = await pickFile('image/*', b.dataset.cam === '1'); if (!f) return;
    try { const [img, big] = await drawImg(f, [360, 1000]); m.close(); await done(img, big); } catch (err) { fail(err); }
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
        const m = sheet({ title: 'File đã sẵn sàng', body: `<p class="hint">${files.map(f => esc(f.name)).join(', ')}</p>`, foot: `<button class="btn" data-go>${ic('share')}Gửi hoặc lưu</button>`, onclose: () => res(v) });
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
const backupDue = () => (invoices.length || products.some(p => p.img)) && Date.now() - lastBackup > 60 * 864e5;
function setTab(t) { tab = t; render(); $('#main').scrollTop = 0; }
function render() {
  flushPrices();
  document.querySelectorAll('#tabs button').forEach(b => { const on = b.dataset.t === tab; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  $('#title').textContent = TABS.find(t => t[0] === tab)[2];
  $('#topAct').hidden = tab !== 'products';
  $('#view').onclick = null;
  ({ products: vProducts, bills: vBills, stats: vStats, settings: vSettings })[tab]();
  drawBar();
}
function drawBar() {
  document.querySelector('#tabs [data-t=settings]').classList.toggle('dot', !!backupDue());
  const b = $('#selbar'); let html = '';
  if (tab === 'products' && mode === 'sell' && sale.lines.length) {
    const n = sale.lines.reduce((s, l) => s + l.qty, 0), code = sale.edit && invoices.find(v => v.id === sale.edit)?.code;
    html = `<span>${fmt(saleSum().total)} đ<small>${code ? 'Đang sửa ' + esc(code) : n + ' sản phẩm'}</small></span><i>${code ? 'Xem lại' : 'Tạo hóa đơn'}</i>`;
  }
  if (tab === 'products' && mode === 'in' && stockIn.length)
    html = `<span>${stockIn.reduce((s, l) => s + l.qty, 0)} sản phẩm<small>${stockIn.length} mặt hàng</small></span><i>Nhập hàng</i>`;
  b.hidden = !html; if (html) b.innerHTML = html;
}

const filtered = () => { const k = norm(q.trim()); return k ? products.filter(p => norm(p.name).includes(k)) : products; };
const stockTxt = p => !isNum(p.stock) ? '' : p.stock > 0 ? `Còn ${fmt(p.stock)}` : '<span class="out">Hết hàng</span>';
const photo = p => p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy" decoding="async">` : ic('camera');
const gainTxt = p => isNum(p.cost) ? `Lãi <span class="${p.price < p.cost ? 'neg' : 'pos'}">${fmt(p.price - p.cost)} đ</span>` : 'Chưa có giá nhập';
const stepper = (n, extra = '') => `<div class="st"><button data-a="dec" aria-label="Bớt">${ic('minus')}</button><b>${n}</b><button data-a="inc" aria-label="Thêm">${ic('plus')}</button>${extra}</div>`;
function rowHTML(p) {
  const n = (mode === 'in' ? stockIn : sale.lines).filter(l => l.pid === p.id).reduce((s, l) => s + l.qty, 0);
  const ph = `<button class="ph" data-a="photo" aria-label="Ảnh ${esc(p.name)}">${photo(p)}</button>`;
  if (mode === 'price') return `<div class="row price" data-id="${esc(p.id)}">${ph}<div class="nm"><button class="t" data-a="edit">${esc(p.name)}</button>
    <div class="pp"><label>Giá nhập${moneyIn(p.cost, 'data-k="cost"')}</label><label>Giá bán${moneyIn(p.price, 'data-k="price"')}</label></div><small class="g">${gainTxt(p)}</small></div></div>`;
  const st = stockTxt(p);
  const sub = mode === 'in' ? [isNum(p.cost) ? `Giá nhập ${fmt(p.cost)} đ` : 'Chưa có giá nhập', st] : [`<b>${fmt(p.price)} đ</b>`, st];
  return `<div class="row${n ? ' on' : ''}" data-id="${esc(p.id)}">${ph}<div class="nm"><button class="t" data-a="edit">${esc(p.name)}<small>${sub.filter(Boolean).join(' · ')}</small></button></div>
    ${n ? stepper(n) : `<button class="plus" data-a="inc" aria-label="Chọn ${esc(p.name)}">${ic('plus')}</button>`}</div>`;
}
function vProducts() {
  $('#view').innerHTML = `
    <div class="seg" role="group" aria-label="Việc cần làm">${[['sell', 'Bán hàng'], ['in', 'Nhập hàng'], ['price', 'Sửa giá']].map(([k, t]) => `<button data-m="${k}" class="${k === mode ? 'on' : ''}" aria-pressed="${k === mode}">${t}</button>`).join('')}</div>
    <div class="find">${ic('search')}<input id="q" type="search" enterkeyhint="search" autocomplete="off" aria-label="Tìm sản phẩm" value="${esc(q)}"><button id="qx" aria-label="Xóa chữ tìm"${q ? '' : ' hidden'}>${ic('x')}</button></div>
    <div class="panel" id="list"></div>`;
  $('.seg').onclick = e => { const b = e.target.closest('[data-m]'); if (b && b.dataset.m !== mode) { mode = b.dataset.m; render(); } };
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
  $('#list').innerHTML = rows.map(rowHTML).join('') || `<div class="empty"><b>${products.length ? 'Không tìm thấy' : 'Chưa có sản phẩm'}</b>${products.length ? 'Thử gõ ngắn hơn, không cần dấu.' : 'Bấm Thêm ở góc trên để tạo sản phẩm đầu tiên.'}</div>`;
}
function drawRow(id) { const r = [...document.querySelectorAll('#list .row')].find(x => x.dataset.id === id), p = prod(id); if (r && p) r.outerHTML = rowHTML(p); }
const refreshList = () => { if (tab === 'products') { drawList(); drawBar(); } };

function onRow(e) {
  const b = e.target.closest('[data-a]'), id = e.target.closest('.row')?.dataset.id, p = id && prod(id);
  if (!b || !p) return;
  if (b.dataset.a === 'edit') return editProduct(p);
  if (b.dataset.a === 'photo') return p.img ? viewPhoto(p) : choosePhoto(p.name, (img, big) => setPhoto(p, img, big));
  const d = b.dataset.a === 'inc' ? 1 : -1, list = mode === 'in' ? stockIn : sale.lines, l = list.find(x => x.pid === id);
  if (l) { l.qty += d; if (l.qty < 1) list.splice(list.indexOf(l), 1); }
  else if (d > 0) list.push(mode === 'in' ? { pid: id, qty: 1, cost: p.cost } : saleLine(p));
  drawRow(id); drawBar(); saveDraft();
}
async function setPhoto(p, img, big) {
  const old = { img: p.img, big: p.big };
  p.img = img; if (big) p.big = big; else delete p.big;
  try { await write(s => s.put(p)); drawRow(p.id); toast(img ? 'Đã lưu ảnh' : 'Đã xóa ảnh'); } catch (e) { Object.assign(p, old); fail(e); }
}
function viewPhoto(p) {
  const m = sheet({ title: p.name, body: `<img class="show" src="${esc(p.big || p.img)}" alt="${esc(p.name)}">`, foot: `<button class="btn bad" data-del>Xóa ảnh</button><button class="btn" data-new>${ic('camera')}Đổi ảnh</button>` });
  m.q('[data-new]').onclick = () => { m.close(); choosePhoto(p.name, (img, big) => setPhoto(p, img, big)); };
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

function editProduct(old) {
  flushPrices();
  const p = old ? { ...old } : { id: uid(), name: '', price: '', img: '', order: 0 };
  const m = sheet({
    title: old ? 'Sửa sản phẩm' : 'Thêm sản phẩm', lock: true,
    body: `<button class="bigph" id="eImg"></button>
      <label class="f">Tên sản phẩm<input id="eName" value="${esc(p.name)}" autocomplete="off" enterkeyhint="done"></label>
      <div class="two"><label class="f">Giá nhập (đ)${moneyIn(p.cost, 'id="eCost"')}</label><label class="f">Giá bán (đ)${moneyIn(p.price, 'id="ePrice"')}</label></div>
      <label class="f">Số lượng đang có<input id="eStock" class="n" inputmode="numeric" enterkeyhint="done" autocomplete="off" placeholder="Để trống nếu không cần đếm" value="${isNum(p.stock) ? p.stock : ''}"></label>
      <div class="gain" id="eGain"></div>`,
    foot: `${old ? '<button class="btn bad" id="eDel" style="flex:.5">Xóa</button>' : ''}<button class="btn" id="eSave">Lưu</button>`
  });
  const showImg = () => m.q('#eImg').innerHTML = p.img ? `<img src="${esc(p.img)}" alt="Ảnh sản phẩm">` : `<span>${ic('camera')}Thêm ảnh</span>`;
  const gain = () => {
    const c = money(m.q('#eCost')), x = money(m.q('#ePrice'));
    m.q('#eGain').innerHTML = isNaN(c) || isNaN(x) ? 'Gõ tắt được: 120 là 120,000 đ' : `Lãi <span class="${x < c ? 'neg' : 'pos'}">${fmt(x - c)} đ</span> mỗi sản phẩm`;
  };
  showImg(); gain(); m.addEventListener('input', gain);
  m.q('#eImg').onclick = () => choosePhoto('Ảnh sản phẩm', (img, big) => { p.img = img; p.big = big; showImg(); });
  m.q('#eSave').onclick = async () => {
    p.name = m.q('#eName').value.trim(); p.price = money(m.q('#ePrice'));
    const c = money(m.q('#eCost')), s = m.q('#eStock').value.replace(/\D/g, '');
    if (isNaN(c)) delete p.cost; else p.cost = c;
    if (s) p.stock = +s; else delete p.stock;
    if (!p.name) { toast('Hãy nhập tên sản phẩm'); return m.q('#eName').focus(); }
    if (isNaN(p.price)) { toast('Hãy nhập giá bán'); return m.q('#ePrice').focus(); }
    if (!old) p.order = Math.min(0, ...products.map(x => x.order)) - 1; // sản phẩm mới lên đầu
    try { await write(st => st.put(p)); } catch (e) { return fail(e); }
    if (old) { const was = old.price; products[products.indexOf(old)] = p; syncPrice(p, was); sale.lines.forEach(l => { if (l.pid === p.id && !sale.edit) { l.name = p.name; if (isNum(p.cost)) l.cost = p.cost; else delete l.cost; } }); saveDraft(); }
    else products.unshift(p);
    m.close(); refreshList(); toast('Đã lưu');
  };
  if (old) m.q('#eDel').onclick = async () => {
    if (!await ask('Xóa sản phẩm?', `"${old.name}" sẽ bị xóa khỏi danh sách. Hóa đơn cũ vẫn giữ nguyên.`, 'Xóa', true)) return;
    try { await write(st => st.delete(old.id)); } catch (e) { return fail(e); }
    products = products.filter(x => x !== old);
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
  const draw = () => box.innerHTML = lines.map((l, i) => { const p = prod(l.pid); return `<div class="row" data-i="${i}"><div class="ph">${p?.img ? photo(p) : ic('box')}</div><div class="nm">${esc(l.name ?? p?.name)}${moneyIn(l[key], `aria-label="${key === 'cost' ? 'Giá nhập' : 'Giá bán'}" placeholder="Giá nhập"`)}</div>${qtyBox(l.qty)}</div>`; }).join('');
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
    body: `<div class="lines"></div>
      <div class="two"><label class="f">Tên khách<input id="sCus" list="cusList" autocomplete="off" placeholder="Không bắt buộc" enterkeyhint="done" value="${esc(sale.customer)}"></label><label class="f">Số điện thoại<input id="sTel" inputmode="tel" autocomplete="off" placeholder="Không bắt buộc" enterkeyhint="done" value="${esc(sale.cphone)}"></label></div>
      <datalist id="cusList">${[...new Set(invoices.map(v => v.customer).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <div class="two"><label class="f">Giảm giá (đ)${moneyIn(sale.discount || '', 'id="sDis" placeholder="0"')}</label><label class="f">Phí giao hàng (đ)${moneyIn(sale.ship || '', 'id="sShip" placeholder="0"')}</label></div>
      <button class="sw" id="sPaid" role="switch" aria-checked="${!!sale.paid}">Khách đã trả tiền</button>
      <div class="sum" id="sSum"></div>`,
    foot: `<button class="btn bad" id="sClr" style="flex:.6">${editing ? 'Hủy sửa' : 'Bỏ đơn'}</button><button class="btn" id="sOk">${editing ? 'Lưu hóa đơn' : 'Tạo hóa đơn'}</button>`
  });
  const calc = () => {
    const s = saleSum(), n = sale.lines.reduce((a, l) => a + l.qty, 0);
    m.q('#sSum').innerHTML = (sale.discount || sale.ship ? `<div><span>Tiền hàng</span><span>${fmt(s.goods)} đ</span></div>` : '') + (sale.discount ? `<div><span>Giảm giá</span><span>−${fmt(sale.discount)} đ</span></div>` : '') + (sale.ship ? `<div><span>Phí giao hàng</span><span>${fmt(sale.ship)} đ</span></div>` : '') + `<div class="tt"><span>${n} sản phẩm</span><span>${fmt(s.total)} đ</span></div>`;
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
    try { const inv = await saveInvoice(editing); m.close(); setTab('bills'); openInvoice(inv); } catch (err) { btn.disabled = false; fail(err); }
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
    body: `<div class="lines"></div><div class="sum" id="iSum"></div><p class="hint">Số lượng được cộng thêm vào kho. Giá nhập mới thay cho giá nhập cũ.</p>`,
    foot: `<button class="btn bad" id="iClr" style="flex:.6">Bỏ hết</button><button class="btn" id="iOk">Lưu nhập hàng</button>`
  });
  const calc = () => { m.q('#iSum').innerHTML = `<div class="tt"><span>${stockIn.reduce((a, l) => a + l.qty, 0)} sản phẩm</span><span>${fmt(stockIn.reduce((a, l) => a + l.qty * (l.cost || 0), 0))} đ</span></div>`; saveDraft(); };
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
function vBills() {
  const due = invoices.filter(v => v.paid === false); if (!due.length) billFilter = 'all';
  const list = billFilter === 'due' ? due : invoices;
  $('#view').innerHTML = (due.length ? `<div class="seg" role="group" aria-label="Lọc hóa đơn"><button data-f="all" class="${billFilter === 'all' ? 'on' : ''}">Tất cả (${invoices.length})</button><button data-f="due" class="${billFilter === 'due' ? 'on' : ''}">Chưa trả (${due.length})</button></div>` : '') +
    `<div class="panel">${list.map(v => `<button class="li" data-id="${esc(v.id)}"><span class="nm"><b>${esc(v.customer || v.code)}</b><small>${v.customer ? esc(v.code) + ' · ' : ''}${fday(v.date)} · ${v.items.length} mặt hàng</small></span><span class="r"><b>${fmt(v.total)} đ</b>${payPill(v)}</span></button>`).join('') || '<div class="empty"><b>Chưa có hóa đơn</b>Vào Sản phẩm, bấm dấu cộng ở món khách mua rồi bấm Tạo hóa đơn.</div>'}</div>`;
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
  box.style.cssText = 'position:fixed;left:-10000px;top:0'; box.innerHTML = pagesHTML(inv).join('');
  document.body.appendChild(box);
  try {
    const out = [], skip = new Set(document.querySelectorAll('#main,.top,#tabs,#selbar,#modalRoot,.sky,#toast'));
    for (const pg of box.querySelectorAll('.ipage')) out.push(await html2canvas(pg, { scale: 2.5, backgroundColor: '#fff', logging: false, ignoreElements: el => skip.has(el) }));
    return out;
  } finally { box.remove(); }
}
const toBlob = (c, type, k) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Không tạo được ảnh')), type, k));
const fileName = (inv, ext) => (inv.code + (inv.customer ? '-' + norm(inv.customer).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : '')) + ext;

function openInvoice(inv) {
  const m = sheet({
    title: `${inv.code} · ${fmt(inv.total)} đ`,
    body: `<button class="sw" id="vPaid" role="switch" style="margin:0 0 12px">Khách đã trả tiền</button><div id="pv"></div>`,
    foot: `<button class="btn full" id="vSend" style="margin:0;flex:none">${ic('share')}${isMobile ? 'Gửi ảnh hóa đơn' : 'Tải ảnh hóa đơn'}</button>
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
      saveDraft(); m.close(); mode = 'sell'; setTab('products'); openSale();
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
  if (!invoices.length) { $('#view').innerHTML = '<div class="panel empty"><b>Chưa có số liệu</b>Tạo hóa đơn đầu tiên là có doanh thu và lãi ở đây.</div>'; return; }
  const list = invoices.filter(v => statMonth === 'all' || monthKey(v.date) === statMonth);
  let rev = 0, prof = 0, qty = 0, unk = 0, due = 0;
  list.forEach(v => { const s = invStat(v); rev += s.rev; if (!s.none) prof += s.profit; qty += s.qty; unk += s.unknown; if (v.paid === false) due += v.total; });
  $('#view').innerHTML = `
    <div class="panel pad"><select id="sm" aria-label="Khoảng thời gian" style="margin-bottom:16px"><option value="all">Tất cả thời gian</option>${months.map(k => `<option value="${k}"${k === statMonth ? ' selected' : ''}>Tháng ${k.slice(5)}/${k.slice(0, 4)}</option>`).join('')}</select>
      <div class="nums"><div class="big"><small>Tiền lãi</small><b class="${prof < 0 ? 'neg' : 'pos'}">${fmt(prof)} đ</b></div>
      <div><small>Doanh thu</small><b>${fmt(rev)} đ</b></div><div><small>Khách chưa trả</small><b>${fmt(due)} đ</b></div>
      <div><small>Hóa đơn</small><b>${list.length}</b></div><div><small>Sản phẩm đã bán</small><b>${fmt(qty)}</b></div></div>
      ${unk ? `<p class="hint">Có ${unk} dòng hàng chưa ghi giá nhập nên chưa tính vào tiền lãi.</p>` : ''}</div>
    <div class="panel">${list.map(v => {
      const s = invStat(v);
      return `<details><summary class="li"><span class="nm"><b>${esc(v.customer || v.code)}</b><small>${v.customer ? esc(v.code) + ' · ' : ''}${fday(v.date)} · ${s.qty} sản phẩm</small></span><span class="r"><b class="${s.profit < 0 ? 'neg' : 'pos'}">${s.none ? '—' : `Lãi ${fmt(s.profit)} đ`}</b><small>Doanh thu ${fmt(s.rev)} đ</small></span></summary>
        <div class="sub">${v.items.map(it => { const k = isNum(it.cost); return `<div><span>${esc(it.name)}<small>Nhập ${k ? fmt(it.cost) : '?'} · Bán ${fmt(it.price)} · SL ${it.qty}</small></span><b>${k ? fmt((it.price - it.cost) * it.qty) + ' đ' : '—'}</b></div>`; }).join('')}${v.discount ? `<div><span>Giảm giá</span><b>−${fmt(v.discount)} đ</b></div>` : ''}</div></details>`;
    }).join('')}</div>`;
  $('#sm').onchange = e => { statMonth = e.target.value; vStats(); };
}

/* ---------- 8. Cài đặt, sao lưu ---------- */
let installEvt;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (tab === 'settings') vSettings(); });
function vSettings() {
  const F = [['shopName', 'Tên cửa hàng'], ['phone', 'Số điện thoại', 'tel']], B = [['bankHolder', 'Chủ tài khoản'], ['bankAcc', 'Số tài khoản', 'numeric'], ['bankName', 'Ngân hàng, chi nhánh']];
  const field = ([k, t, im]) => `<label class="f">${t}<input data-set="${k}" autocomplete="off" enterkeyhint="done" ${im ? `inputmode="${im}"` : ''} value="${esc(settings[k])}"></label>`;
  $('#view').innerHTML = `
    ${isStandalone ? '' : `<div class="panel pad"><h2>Cài app vào điện thoại</h2>${installEvt ? `<button class="btn full" id="inst">${ic('down')}Cài app</button>` : `<p class="hint" style="margin:0">${isIOS ? 'Mở trang này bằng <b>Safari</b>, bấm nút <b>Chia sẻ</b>, chọn <b>Thêm vào MH chính</b>.' : 'Mở trang này bằng <b>Chrome</b>, bấm dấu <b>ba chấm</b> ở góc trên, chọn <b>Thêm vào màn hình chính</b> hoặc <b>Cài đặt ứng dụng</b>.'}</p>`}</div>`}
    <div class="panel pad"><h2>Sao lưu</h2><p class="hint" style="margin:0">Sản phẩm, ảnh và hóa đơn chỉ nằm trên máy này. ${lastBackup ? `Lần sao lưu gần nhất: <b>${fday(lastBackup)}</b>.` : '<b>Bạn chưa sao lưu lần nào ở bản này.</b>'}</p>
      <button class="btn full" id="bk">${ic('down')}Sao lưu ngay</button><button class="btn alt full" id="rs">${ic('up')}Khôi phục từ file</button></div>
    <div class="panel pad"><h2>Cửa hàng</h2>${F.map(field).join('')}</div>
    <div class="panel pad"><h2>Nhận chuyển khoản</h2>${B.map(field).join('')}
      <div class="qrset"><img class="qrprev" src="${esc(settings.qr || 'qr.png')}" alt="Mã QR nhận tiền"><div><button class="btn alt" id="qrPick">Đổi ảnh QR</button>${settings.qr ? '<button class="btn bad" id="qrDel">Dùng QR gốc</button>' : ''}</div></div></div>
    <div class="panel pad"><h2>Phiên bản ${APP_VERSION}</h2><p class="hint" style="margin:0" id="chkR">Cập nhật ${APP_BUILD}. App tự lên bản mới khi có mạng.</p><button class="btn alt full" id="chk">${ic('sync')}Kiểm tra bản mới</button></div>`;
  $('#view').querySelectorAll('[data-set]').forEach(i => i.onchange = async () => {
    const k = i.dataset.set; settings[k] = i.value.trim() || (k === 'shopName' ? DEFAULTS.shopName : ''); i.value = settings[k];
    try { await saveSettings(); toast('Đã lưu'); } catch (e) { fail(e); }
  });
  $('#qrPick').onclick = async () => { const f = await pickFile('image/*'); if (!f) return; try { [settings.qr] = await drawImg(f, [600], 'image/png'); await saveSettings(); vSettings(); toast('Đã đổi mã QR'); } catch (e) { fail(e); } };
  if (settings.qr) $('#qrDel').onclick = async () => { settings.qr = ''; await saveSettings(); vSettings(); };
  if ($('#inst')) $('#inst').onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; vSettings(); };
  $('#chk').onclick = checkUpdate; $('#bk').onclick = backup;
  $('#rs').onclick = async () => { const f = await pickFile('.json,application/json'); if (f) restore(f); };
}
async function backup() {
  const t = new Date(), d = { app: 'mechivas', version: 1, exported: t.toISOString(), settings, products, invoices };
  const f = new File([JSON.stringify(d)], `mechivas-backup-${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}.json`, { type: 'application/json' });
  if (!await deliver([f])) return;
  lastBackup = Date.now(); await setMeta('lastBackup', lastBackup); if (tab === 'settings') vSettings(); drawBar();
}
async function restore(file) {
  let d; try { d = JSON.parse(await file.text()); } catch { }
  const ok = d && Array.isArray(d.products) && Array.isArray(d.invoices) && [...d.products, ...d.invoices].every(x => x && x.id) && d.invoices.every(v => Array.isArray(v.items));
  if (!ok) return tell('Không dùng được file này', 'Đây không phải file sao lưu của Mẹ Chivas. Dữ liệu trên máy vẫn giữ nguyên.');
  const pics = d.products.filter(p => p.img).length;
  if (!await ask('Khôi phục dữ liệu?', `File ngày ${d.exported ? fdate(d.exported) : 'không rõ'}: ${d.products.length} sản phẩm (${pics} có ảnh), ${d.invoices.length} hóa đơn. Dữ liệu đang có trên máy (${products.length} sản phẩm, ${invoices.length} hóa đơn) sẽ được thay hết.`, 'Khôi phục', true)) return;
  const next = { ...DEFAULTS, ...d.settings };
  try {
    await write((ps, is, ms) => { ps.clear(); is.clear(); d.products.forEach(p => ps.put(p)); d.invoices.forEach(v => is.put(v)); ms.put({ key: 'settings', value: next }); ms.put({ key: 'seeded', value: 1 }); ms.delete('draft'); });
  } catch (e) { return fail(e); }
  settings = next; sale = newSale(); stockIn = []; await loadAll(); render(); toast('Đã khôi phục dữ liệu');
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

/* ---------- 9. Khởi động ---------- */
(async () => {
  $('#tabs').innerHTML = TABS.map(([k, i, t]) => `<button data-t="${k}">${ic(i)}${t}</button>`).join('');
  $('#tabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) setTab(b.dataset.t); };
  $('#topAct').innerHTML = ic('plus') + 'Thêm'; $('#topAct').onclick = () => editProduct();
  $('#selbar').onclick = () => mode === 'in' ? openStockIn() : openSale();

  // Có bản mới: tự mở lại app, trừ khi đang mở cửa sổ hoặc đang gõ (khi đó đợi đóng cửa sổ)
  const sw = navigator.serviceWorker;
  if (sw) {
    let had = !!sw.controller; // lần cài đầu tiên thì chưa cần mở lại
    sw.addEventListener('controllerchange', () => { if (!had) { had = true; return; } flushPrices(); if (sheets.length || document.activeElement?.matches('input')) reloadLater = true; else location.reload(); });
    sw.register('sw.js').then(reg => { let last = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 36e5) { last = Date.now(); reg.update().catch(() => {}); } }); }, () => {});
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushPrices(); });

  // Bàn phím hiện lên: ẩn thanh dưới, thu cửa sổ nổi vừa phần còn nhìn thấy
  const vv = window.visualViewport;
  let full = innerHeight;
  const fit = () => {
    full = Math.max(full, innerHeight);
    const open = full - vv.height > 140 && !!document.activeElement?.matches('input'); document.body.classList.toggle('typing', open);
    const r = $('#modalRoot').style; r.position = 'fixed'; r.inset = '0 0 auto'; r.height = open ? vv.height + 'px' : ''; r.top = open ? vv.offsetTop + 'px' : ''; r.zIndex = 50; r.transform = open ? 'translateZ(0)' : '';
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
    render();
  } catch (e) {
    console.error(e);
    $('#view').innerHTML = '<div class="panel empty"><b>Chưa mở được dữ liệu</b>Dữ liệu vẫn nằm trên máy. Hãy đóng hẳn app rồi mở lại. Đừng xóa app.</div>';
  }
})();
