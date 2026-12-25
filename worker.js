// Máy chủ của app: giữ sản phẩm, ảnh, hóa đơn và cài đặt của nhà, khóa bằng mã gia đình.
// Máy chủ không tự trộn dữ liệu: máy nào gửi bản sửa dựa trên bản cũ thì bị trả lại bản mới nhất để máy đó tự trộn (hàm merge trong app.js).
import { DurableObject } from 'cloudflare:workers';

const HEAD = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' };
const send = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...HEAD, 'content-type': 'application/json' } });
const err = (error, status) => send({ error }, status);

export default {
  async fetch(req, env) {
    if (!new URL(req.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (+req.headers.get('content-length') > 9e6) return err('Dữ liệu quá lớn.', 413);
    return env.NHA.get(env.NHA.idFromName('nha')).fetch(req);
  }
};

const KEY = /^(s|[pv]:[^\s]{1,80})$/, PIC = /^[0-9a-z]{1,8}-[0-9a-f]{16}$/, IMG = /^data:image\/[a-z.+-]{2,20};base64,[A-Za-z0-9+/]+={0,2}$/;
const PART = 1e6, PAGE = 300; // một dòng trong kho tối đa 2 MB nên ảnh lớn được cắt khúc
const clean = c => String(c ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
const hex = a => [...new Uint8Array(a)].map(x => x.toString(16).padStart(2, '0')).join('');
const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
async function digest(code, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100000 }, k, 256));
}
// Chỉ nhận bản ghi đúng hình dạng, để một máy hỏng không làm hỏng máy khác. Trả về các mã ảnh bản ghi đang dùng, sai thì trả null
function picsIn(k, d) {
  if (typeof d !== 'string' || d.length > 1.5e6) return null;
  let o; try { o = JSON.parse(d); } catch { return null; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  if (k !== 's' && String(o.id) !== k.slice(2)) return null;
  if (k[0] === 'p' && typeof o.name !== 'string') return null;
  if (k[0] === 'v' && !(Array.isArray(o.items) && o.items.every(x => x && typeof x === 'object'))) return null;
  return [o.img, o.big, o.qr].filter(h => typeof h === 'string' && PIC.test(h));
}

export class Nha extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // item: k = khóa, r = số thứ tự lần sửa (tăng dần), x = 1 là đã xóa, d = nội dung. img: ảnh theo mã, không bao giờ sửa
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS item(k TEXT PRIMARY KEY, r INTEGER NOT NULL, x INTEGER NOT NULL, d TEXT);
      CREATE INDEX IF NOT EXISTS item_r ON item(r);
      CREATE TABLE IF NOT EXISTS img(h TEXT NOT NULL, i INTEGER NOT NULL, d TEXT NOT NULL, PRIMARY KEY(h, i));`);
  }
  q(s, ...a) { return this.ctx.storage.sql.exec(s, ...a).toArray(); }

  async fetch(req) {
    const kv = this.ctx.storage, p = new URL(req.url).pathname;
    // Quên mã: đổi DAT_LAI trong wrangler.jsonc rồi đăng lại. Mã bị xóa, dữ liệu giữ nguyên.
    const turn = this.env.DAT_LAI || '0';
    if (await kv.get('turn') !== turn) { await kv.delete(['code', 'tk', 'miss']); await kv.put('turn', turn); }
    if (p === '/api/nha' && req.method === 'GET') return send({ on: !!await kv.get('code') });
    if (p === '/api/ma' || p === '/api/vao') {
      if (req.method !== 'POST') return err('Không có.', 404);
      const b = await req.json().catch(() => null);
      return this.enter(req, p === '/api/ma', clean(b?.code));
    }
    const tk = await kv.get('tk');
    if (!tk || req.headers.get('authorization') !== 'Bearer ' + tk) return err('Cần nhập mã gia đình.', 401);
    if (p === '/api/dongbo' && req.method === 'POST') {
      const b = await req.json().catch(() => null);
      if (!b) return err('Sai dữ liệu.', 400);
      let id = await kv.get('id'); if (!id) await kv.put('id', id = rand(8));
      return send({ id, ...this.sync(b) });
    }
    const h = p.startsWith('/api/anh/') && p.slice(9);
    if (h && PIC.test(h) && req.method === 'GET') {
      const d = this.q('SELECT d FROM img WHERE h=? ORDER BY i', h).map(x => x.d).join('');
      return d ? new Response(d, { headers: { ...HEAD, 'content-type': 'text/plain' } }) : err('Không có ảnh này.', 404);
    }
    if (h && PIC.test(h) && req.method === 'PUT') {
      const d = await req.text();
      if (d.length > 8e6 || !IMG.test(d)) return err('Ảnh không đúng.', 400);
      for (let i = 0; i * PART < d.length; i++) this.ctx.storage.sql.exec('INSERT OR IGNORE INTO img(h,i,d) VALUES(?,?,?)', h, i, d.slice(i * PART, (i + 1) * PART));
      return send({ ok: 1 });
    }
    return err('Không có.', 404);
  }

  async enter(req, create, code) {
    const kv = this.ctx.storage, ip = req.headers.get('cf-connecting-ip') || '?', now = Date.now();
    if (create) {
      if (code.length < 8 || code.length > 40 || !/\d/.test(code) || !/\p{L}/u.test(code)) return err('Mã cần ít nhất 8 ký tự, có cả chữ và số.', 400);
      if (await kv.get('code')) return err('Nhà đã có mã rồi. Hãy nhập mã đó.', 409);
      const salt = rand(16), h = await digest(code, salt);
      if (await kv.get('code')) return err('Nhà đã có mã rồi. Hãy nhập mã đó.', 409);
      const tk = rand(32);
      await kv.put({ code: { salt, h }, tk });
      return send({ tk });
    }
    const own = await kv.get('code');
    if (!own) return err('Nhà chưa đặt mã.', 409);
    if (!code || code.length > 40) return err('Mã chưa đúng.', 403);
    const miss = (await kv.get('miss') || []).filter(x => now - x.t < 3600e3);
    if (miss.length >= 40 || miss.filter(x => x.ip === ip && now - x.t < 900e3).length >= 8) return err('Thử sai nhiều quá. Đợi 15 phút rồi nhập lại.', 429);
    // ghi lượt thử trước khi băm, để gửi dồn nhiều lượt cùng lúc cũng bị đếm đủ
    const go = { ip, t: now, k: rand(6) };
    await kv.put('miss', [...miss, go]);
    if (await digest(code, own.salt) !== own.h) return err('Mã chưa đúng.', 403);
    await kv.put('miss', (await kv.get('miss') || []).filter(x => x.k !== go.k));
    return send({ tk: await kv.get('tk') });
  }

  // Không có await ở đây: cả lượt được ghi trọn hoặc không ghi gì
  sync(b) {
    let rev = this.q('SELECT max(r) AS r FROM item')[0].r || 0;
    const ok = {}, clash = [], bad = [], need = new Set();
    for (const c of [].concat(b.put || []).slice(0, PAGE)) {
      if (typeof c?.k !== 'string') continue;
      const x = c.x ? 1 : 0, d = x ? null : c.d, pics = x ? [] : picsIn(c.k, d);
      if (!KEY.test(c.k) || !pics || (x && c.k === 's')) { bad.push(c.k); continue; }
      const cur = this.q('SELECT k,r,x,d FROM item WHERE k=?', c.k)[0];
      if (cur && cur.x === x && cur.d === d) { ok[c.k] = cur.r; continue; } // gửi lại vì lần trước rớt mạng
      if (cur && cur.r !== c.r) { clash.push(cur); continue; }
      const miss = pics.filter(h => !this.q('SELECT 1 FROM img WHERE h=? AND i=0', h).length);
      if (miss.length) { miss.forEach(h => need.add(h)); continue; } // ảnh phải lên trước, bản ghi lên sau
      this.ctx.storage.sql.exec('INSERT INTO item(k,r,x,d) VALUES(?,?,?,?) ON CONFLICT(k) DO UPDATE SET r=excluded.r, x=excluded.x, d=excluded.d', c.k, ++rev, x, d);
      ok[c.k] = rev;
    }
    const list = b.since === undefined ? [] : this.q('SELECT k,r,x,d FROM item WHERE r>? ORDER BY r LIMIT ' + (PAGE + 1), Math.max(0, +b.since || 0));
    return { rev, ok, clash, bad, need: [...need], items: list.slice(0, PAGE), more: list.length > PAGE };
  }
}
