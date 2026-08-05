#!/usr/bin/env node
/* ============================================================================
   FPVPICK 부품·오퍼 등록 도구 (로컬 서버)
   - 브라우저에서: 판매처 링크를 1·2·3등 순서로 등록/삭제, 새 부품 추가.
   - 알리 API로 제휴 딥링크·가격·제목을 받아온다. 제휴 안 되는 상품은 일반 링크로.
   실행:  node tools/register.js   →  http://localhost:4180
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const http = require('http');

const ROOT = path.resolve(__dirname, '..');
const PARTS = path.join(ROOT, 'data', 'parts.json');
const ENDPOINT = 'https://api-sg.aliexpress.com/sync';
const PORT = process.env.PORT || 4180;

(function loadEnv() {
  try {
    const p = path.join(__dirname, '.env');
    if (!fs.existsSync(p)) return;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const s = line.trim(); if (!s || s.startsWith('#')) continue;
      const i = s.indexOf('='); if (i < 0) continue;
      const k = s.slice(0, i).trim();
      if (process.env[k] === undefined) process.env[k] = s.slice(i + 1).trim().replace(/^["']|["']$/g, '');
    }
  } catch (e) {}
})();
const APP_KEY = process.env.ALI_APP_KEY, APP_SECRET = process.env.ALI_APP_SECRET, TRACKING_ID = process.env.ALI_TRACKING_ID;
if (!APP_KEY || !APP_SECRET || !TRACKING_ID) { console.error('✗ tools/.env 에 ALI_APP_KEY/SECRET/TRACKING_ID 가 필요합니다.'); process.exit(1); }
const CURRENCY = process.env.ALI_CURRENCY || 'KRW', LANG = process.env.ALI_LANG || 'ko';

function sign(params, secret) {
  const keys = Object.keys(params).filter((k) => k !== 'sign' && params[k] != null).sort();
  return crypto.createHash('md5').update(secret + keys.map((k) => k + params[k]).join('') + secret, 'utf8').digest('hex').toUpperCase();
}
async function call(method, business) {
  const params = { app_key: APP_KEY, method, format: 'json', sign_method: 'md5', v: '2.0', timestamp: String(Date.now()), ...business };
  params.sign = sign(params, APP_SECRET);
  const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) });
  const j = await res.json();
  if (j.error_response) { const e = j.error_response; throw new Error(`알리 API 오류: ${e.msg || e.sub_msg || e.code}`); }
  const top = j[Object.keys(j).find((k) => k.endsWith('_response'))] || {};
  const rr = top.resp_result || top;
  if (rr.resp_code != null && rr.resp_code !== 200) throw new Error(`알리 응답 ${rr.resp_code}: ${rr.resp_msg || ''}`);
  return rr.result || {};
}
async function fetchDetails(ids) {
  const result = await call('aliexpress.affiliate.productdetail.get', {
    product_ids: ids.join(','), tracking_id: TRACKING_ID, target_currency: CURRENCY, target_language: LANG,
    fields: 'target_sale_price,promotion_link,product_id,product_title,lastest_volume,evaluate_rate,product_main_image_url',
  });
  const list = ((result.products || {}).product) || [];
  const map = {};
  for (const p of list) map[String(p.product_id)] = p;
  return map;
}
const itemUrl = (id) => `https://www.aliexpress.com/item/${id}.html`;
function extractId(s) {
  s = String(s || '').trim();
  if (/^\d{10,}$/.test(s)) return s;
  const m = s.match(/(?:item|\/i)\/(\d{10,})(?:\.html|\/|\?|$)/) || s.match(/[?&](?:productId|product_id)=(\d{10,})/) || s.match(/\/(\d{13,})(?:\.html|\/|\?|$)/);
  return m ? m[1] : null;
}
async function resolveTarget(raw) {
  raw = String(raw || '').trim();
  if (!raw) return null;
  let id = extractId(raw);
  if (id) return { id, url: itemUrl(id) };
  if (!/^https?:\/\//i.test(raw)) return null;
  try {
    const r = await fetch(raw, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0' } });
    id = extractId(r.url);
    if (id) return { id, url: itemUrl(id) };
    const txt = await r.text();
    const m = txt.match(/item\/(\d{10,})\.html/) || txt.match(/"productId"\s*:\s*"?(\d{10,})/) || txt.match(/productId=(\d{10,})/);
    if (m) return { id: m[1], url: itemUrl(m[1]) };
    return { id: null, url: r.url || raw };
  } catch (e) { return { id: null, url: raw }; }
}
/* URL 목록(순서 유지)을 오퍼 배열로. 제휴 가능하면 딥링크, 아니면 일반 링크. */
async function offersFromUrls(urls, prevOffers = []) {
  const targets = [];
  for (const u of urls) { if (!u || !String(u).trim()) continue; const t = await resolveTarget(u); if (t && (t.id || t.url)) targets.push(t); }
  const ids = [...new Set(targets.filter((t) => t.id).map((t) => t.id))];
  let detail = {};
  if (ids.length) {
    /* 여기서 실패를 삼키면 안 된다 — detail이 비면 아래 분기가 전부 else로 떨어져
       기존에 등록된 제휴 딥링크가 price:0짜리 일반 링크로 덮어써진다.
       호출부(/api/save)가 저장을 중단하도록 그대로 올린다. */
    try { detail = await fetchDetails(ids); }
    catch (e) { throw new Error(`알리 상품 정보를 받지 못했습니다 (${e.message}). 기존 등록 내용을 지우지 않으려고 저장을 중단했습니다 — 잠시 후 다시 시도하세요.`); }
  }
  const clip = (s) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 90);
  const seen = new Set(); const offers = [];
  for (const t of targets) {
    const d = t.id ? detail[t.id] : null;
    let o;
    if (d && d.promotion_link) o = { id: String(d.product_id), link: d.promotion_link, price: Math.round(parseFloat(d.target_sale_price)) || 0, volume: parseInt(d.lastest_volume || 0, 10) || 0, rating: d.evaluate_rate || null, title: clip(d.product_title), affiliate: true, image: d.product_main_image_url || null };
    else {
      /* 호출은 성공했지만 이 ID만 응답에서 빠진 경우(상품 내림·제휴 부적격·부분 응답):
         기존에 저장돼 있던 같은 ID의 제휴 오퍼가 있으면 그것을 보존한다 —
         '저장'만 눌렀는데 딥링크가 일반 링크(price 0)로 조용히 강등되는 사고 방지. */
      const prev = t.id && prevOffers.find((x) => String(x.id) === String(t.id) && x.affiliate !== false);
      if (prev) { o = { ...prev }; }
      else o = { id: t.id || t.url, link: t.url, price: d ? Math.round(parseFloat(d.target_sale_price)) || 0 : 0, volume: 0, rating: (d && d.evaluate_rate) || null, title: d ? clip(d.product_title) : ('알리 상품' + (t.id ? ' ' + t.id : '')), affiliate: false, image: (d && d.product_main_image_url) || null };
    }
    const k = String(o.id); if (seen.has(k)) continue; seen.add(k); offers.push(o); // 입력 순서 유지(1등=첫째)
  }
  return offers;
}

const readParts = () => JSON.parse(fs.readFileSync(PARTS, 'utf8'));
const writeParts = (doc) => fs.writeFileSync(PARTS, JSON.stringify(doc, null, 1), 'utf8');
const searchQ = (p) => p.q || String(p.name || '').replace(/[가-힣]+/g, ' ').replace(/[()·]/g, ' ').replace(/\s+/g, ' ').trim();

/* ── 사진 ── img/<부품id>.<ext> 로 저장하고 part.image에 경로를 넣는다.
   알리는 WebP로 주는 경우가 많아, 실제 포맷을 감지해 올바른 확장자로 저장한다. */
const IMG_DIR = path.join(ROOT, 'img');
const IMG_EXTS = ['jpg', 'png', 'webp', 'gif'];
function extOf(buf) {
  if (buf[0] === 0xFF && buf[1] === 0xD8) return 'jpg';
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'png';
  if (buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return 'webp';
  if (buf.slice(0, 3).toString('latin1') === 'GIF') return 'gif';
  return 'jpg';
}
function localPhoto(id) { for (const e of IMG_EXTS) if (fs.existsSync(path.join(IMG_DIR, id + '.' + e))) return 'img/' + id + '.' + e; return null; }
async function fetchImage(u) {
  const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!r.ok) throw new Error('이미지 받기 실패(' + r.status + ')');
  return Buffer.from(await r.arrayBuffer());
}
function saveImage(id, buf) {
  if (!fs.existsSync(IMG_DIR)) fs.mkdirSync(IMG_DIR, { recursive: true });
  const ext = extOf(buf);
  for (const e of IMG_EXTS) { const f = path.join(IMG_DIR, id + '.' + e); if (e !== ext && fs.existsSync(f)) { try { fs.unlinkSync(f); } catch (_) {} } }
  fs.writeFileSync(path.join(IMG_DIR, id + '.' + ext), buf);
  return 'img/' + id + '.' + ext;
}
/* 오퍼 등록 시 알리 상품 사진을 자동으로 받아 저장(이미 사진 있으면 건너뜀) */
async function autoPhoto(p, imageUrl) {
  if (!imageUrl || localPhoto(p.id) || p.image) return;
  try { p.image = saveImage(p.id, await fetchImage(imageUrl)); } catch (e) {}
}

function applyPrimary(p) {
  const off = (p.offers && p.offers.aliexpress) || [];
  if (!off.length) { delete p.offers; delete p.ali_id; if (p.links) { delete p.links.aliexpress; if (!Object.keys(p.links).length) delete p.links; } return; }
  p.offers = { aliexpress: off };
  /* ali_id는 숫자 상품 ID만 — ID 추출 실패로 URL이 들어오면 이후 40건 배치 상세조회를 통째로 오염시킨다 */
  if (/^\d{6,}$/.test(String(off[0].id))) p.ali_id = off[0].id; else delete p.ali_id;
  p.links = p.links || {}; p.links.aliexpress = off[0].link;
  /* 표시 가격은 1순위 오퍼가 아니라 유효 오퍼 중 최저가 — 카드·랭킹·스티키 바가 이 값을 그대로 쓴다 */
  const minP = Math.min(...off.filter((o) => o.price > 0).map((o) => o.price));
  if (Number.isFinite(minP)) { p.price = p.price || {}; p.price.aliexpress = minP; }
  /* 라이브 오퍼가 있는데 유효가가 0건이면 옛 가격을 현재가처럼 남기지 않는다 (stale 가격 방지) */
  else if (p.price && p.price.aliexpress != null) { delete p.price.aliexpress; }
}
function partView(p) {
  const off = (p.offers && p.offers.aliexpress) || [];
  return {
    id: p.id, name: p.name, category: p.category, brand: p.brand,
    status: off.length ? 'offers' : 'fallback',
    coupang: (p.price && p.price.coupang) || null,
    search: 'https://www.aliexpress.com/wholesale?SearchText=' + encodeURIComponent(searchQ(p)),
    photo: (() => { const rel = localPhoto(p.id) || p.image || null; return rel ? (rel.startsWith('http') ? rel : ('/' + rel + '?t=' + Date.now())) : null; })(),
    hasPhoto: !!(localPhoto(p.id) || p.image),
    stores: {
      brand_store: { url: (p.links && p.links.brand_store) || '', price: (p.price && p.price.brand_store) || '' },
      coupang: { url: (p.links && p.links.coupang) || '', price: (p.price && p.price.coupang) || '' },
    },
    offers: off.map((o) => ({ id: o.id, title: o.title, price: o.price, affiliate: o.affiliate !== false, link: o.link, edit: /^\d{10,}$/.test(String(o.id)) ? itemUrl(o.id) : o.link })),
  };
}

function body(req) { return new Promise((r) => { let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => r(d)); }); }
function json(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); }

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(PAGE); }
    if (req.method === 'GET' && url.pathname.startsWith('/img/')) { // 사진 썸네일 서빙
      const f = path.join(IMG_DIR, path.basename(url.pathname));
      if (f.startsWith(IMG_DIR) && fs.existsSync(f)) {
        const ct = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' }[path.extname(f).slice(1).toLowerCase()] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': ct, 'Cache-Control': 'no-cache' }); return fs.createReadStream(f).pipe(res);
      }
      res.writeHead(404); return res.end();
    }
    if (req.method === 'GET' && url.pathname === '/api/parts') return json(res, 200, readParts().parts.map(partView));
    if (req.method === 'POST' && url.pathname === '/api/photo') { // {id, url?} 또는 {id, dataUrl?} → img/<id>.jpg
      const { id, url: imgUrl, dataUrl } = JSON.parse(await body(req));
      /* 다운로드(await)를 문서 읽기보다 먼저 — 읽기와 쓰기 사이 경합 창 제거 */
      let buf;
      if (dataUrl) { const m = String(dataUrl).match(/^data:[^;,]*;base64,(.+)$/); if (!m) return json(res, 400, { error: '이미지 파일이 아님' }); buf = Buffer.from(m[1], 'base64'); }
      else if (imgUrl) { try { buf = await fetchImage(imgUrl); } catch (e) { return json(res, 400, { error: e.message }); } }
      else return json(res, 400, { error: '사진 URL이나 파일이 필요합니다.' });
      const doc = readParts();
      const p = doc.parts.find((x) => x.id === id);
      if (!p) return json(res, 404, { error: '부품 없음' });
      if (!buf.length || buf.length > 8 * 1024 * 1024) return json(res, 400, { error: '이미지 크기 문제(0 또는 8MB 초과)' });
      p.image = saveImage(id, buf); // 감지된 포맷으로 저장 후 경로 기록
      writeParts(doc);
      return json(res, 200, { ok: true, part: partView(p) });
    }

    if (req.method === 'POST' && url.pathname === '/api/save') { // {id, urls:[1등,2등,3등,…]} 순서 유지로 교체
      const { id, urls } = JSON.parse(await body(req));
      const cur = readParts().parts.find((x) => x.id === id);
      if (!cur) return json(res, 404, { error: '부품 없음' });
      const clean = (urls || []).map((u) => String(u || '').trim()).filter(Boolean);
      const offers = await offersFromUrls(clean, (cur.offers && cur.offers.aliexpress) || []);
      if (clean.length && !offers.length) return json(res, 400, { error: '주소를 인식하지 못했습니다. 알리 상품 페이지 주소나 공유 링크를 붙여넣으세요.' });
      const primaryImage = offers[0] && offers[0].image;
      /* 사진 다운로드(await) 먼저 — 파일 쓰기와 doc 갱신 사이에 다른 요청이 끼어들 창을 없앤다 */
      const stub = { id, image: undefined };
      await autoPhoto(stub, primaryImage);
      /* 수 초짜리 알리 API await 동안 다른 요청이 저장했을 수 있으니, 쓰기 직전에 다시 읽어 이 부품만 갱신 */
      const doc = readParts();
      const p = doc.parts.find((x) => x.id === id);
      if (!p) return json(res, 404, { error: '부품 없음' });
      p.offers = offers.length ? { aliexpress: offers.map(({ image, ...o }) => o) } : undefined; // 사진 URL은 저장 안 함(파일로 받음)
      applyPrimary(p);
      if (stub.image && !p.image) p.image = stub.image;
      writeParts(doc);
      return json(res, 200, { ok: true, part: partView(p) });
    }
    if (req.method === 'POST' && url.pathname === '/api/remove') { // {id, offerId} 한 오퍼만 삭제
      const { id, offerId } = JSON.parse(await body(req));
      const doc = readParts();
      const p = doc.parts.find((x) => x.id === id);
      if (!p || !p.offers) return json(res, 404, { error: '없음' });
      p.offers.aliexpress = (p.offers.aliexpress || []).filter((o) => String(o.id) !== String(offerId));
      applyPrimary(p);
      writeParts(doc);
      return json(res, 200, { ok: true, part: partView(p) });
    }
    if (req.method === 'POST' && url.pathname === '/api/store') { // {id, store:'brand_store'|'coupang', url, price} 직접 링크
      const { id, store, url: u0, price } = JSON.parse(await body(req));
      if (!['brand_store', 'coupang'].includes(store)) return json(res, 400, { error: '스토어 오류' });
      const doc = readParts();
      const p = doc.parts.find((x) => x.id === id);
      if (!p) return json(res, 404, { error: '부품 없음' });
      const u = String(u0 || '').trim();
      const pr = (price === '' || price == null) ? null : Number(String(price).replace(/[^0-9.]/g, ''));
      if (u) { p.links = p.links || {}; p.links[store] = u; } else if (p.links) { delete p.links[store]; }
      if (pr != null && !isNaN(pr) && pr > 0) { p.price = p.price || {}; p.price[store] = pr; } else if (p.price) { delete p.price[store]; }
      if (p.links && !Object.keys(p.links).length) delete p.links;
      writeParts(doc);
      return json(res, 200, { ok: true, part: partView(p) });
    }
    if (req.method === 'POST' && url.pathname === '/api/clear') {
      const { id } = JSON.parse(await body(req));
      const doc = readParts();
      const p = doc.parts.find((x) => x.id === id);
      if (!p) return json(res, 404, { error: '없음' });
      p.offers = undefined; applyPrimary(p);
      writeParts(doc);
      return json(res, 200, { ok: true, part: partView(p) });
    }
    if (req.method === 'POST' && url.pathname === '/api/addpart') { // {part:{…}, urls:[…], coupang}
      const { part, urls, coupang } = JSON.parse(await body(req));
      const doc = readParts();
      const errs = [];
      if (!part || !part.id) errs.push('id 없음');
      else if (!/^[A-Za-z0-9._-]+$/.test(part.id)) errs.push('id는 영문·숫자·하이픈만');
      else if (doc.parts.some((x) => x.id === part.id)) errs.push('이미 있는 id: ' + part.id);
      if (!part || !part.category) errs.push('카테고리 없음');
      if (!part || !part.name) errs.push('이름 없음');
      if (!part || !part.brand) errs.push('브랜드 없음');
      if (!part || !(Number(part.weight_g) > 0)) errs.push('무게(g)는 0보다 큰 숫자');
      if (errs.length) return json(res, 400, { error: errs.join(', ') });
      /* 숫자 입력은 정제 후 유한값만 저장 — Number('45,000')=NaN이 검증을 통과해 null로 기록되는 사고 방지 */
      const num = (v) => { const n = Number(String(v).replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : null; };
      const np = { id: part.id, category: part.category, name: part.name, brand: part.brand, spec: part.spec || {}, weight_g: Number(part.weight_g), price: {} };
      if (part.rating != null && part.rating !== '') {
        const r = num(part.rating);
        /* 범위 검증 필수 — '4,5' 같은 입력이 45로 정제되면 stars() repeat가 음수가 돼 렌더 전체가 죽는다 */
        if (r == null || r < 0 || r > 5) return json(res, 400, { error: '평점은 0~5 사이 숫자여야 합니다 (소수점은 마침표: 4.5)' });
        np.rating = r;
      }
      if (part.rating_count != null && part.rating_count !== '') {
        const rc = num(part.rating_count);
        if (rc == null || rc < 0 || !Number.isInteger(rc)) return json(res, 400, { error: '평가 수는 0 이상 정수여야 합니다' });
        np.rating_count = rc;
      }
      for (const [k, v] of Object.entries(np.spec)) if (typeof v === 'number' && !Number.isFinite(v)) return json(res, 400, { error: `spec.${k}가 숫자가 아닙니다` });
      if (Array.isArray(part.tags) && part.tags.length) np.tags = part.tags;
      if (part.q) np.q = part.q;
      if (coupang != null && coupang !== '') {
        const cp = num(coupang);
        if (cp == null || cp <= 0) return json(res, 400, { error: '쿠팡 가격은 숫자만 입력하세요 (예: 45000)' });
        np.price.coupang = cp;
      }
      const offers = await offersFromUrls((urls || []).map((u) => String(u || '').trim()).filter(Boolean));
      const primaryImage = offers[0] && offers[0].image;
      if (offers.length) { np.offers = { aliexpress: offers.map(({ image, ...o }) => o) }; }
      applyPrimary(np);
      if (!Object.values(np.price).some((v) => typeof v === 'number' && Number.isFinite(v))) return json(res, 400, { error: '가격이 없습니다. 판매처 링크(알리 가격 자동) 또는 쿠팡 가격을 하나 이상 넣으세요.' });
      await autoPhoto(np, primaryImage);
      /* 알리 API·사진 다운로드 await 동안 다른 저장이 끝났을 수 있으니 쓰기 직전에 새로 읽는다 */
      const doc2 = readParts();
      if (doc2.parts.some((x) => x.id === np.id)) return json(res, 400, { error: '이미 있는 id: ' + np.id });
      doc2.parts.push(np);
      writeParts(doc2);
      return json(res, 200, { ok: true, part: partView(np) });
    }
    res.writeHead(404); res.end('not found');
  } catch (e) { json(res, 500, { error: e.message }); }
});
server.listen(PORT, () => {
  console.log(`\n  ✅ 등록 도구가 열렸습니다 →  http://localhost:${PORT}\n`);
  console.log('  브라우저로 위 주소를 열어 판매처 링크(1·2·3등)를 등록하거나 새 부품을 추가하세요.');
  console.log('  (data/parts.json 을 직접 수정합니다. Ctrl+C 로 종료)\n');
});

const PAGE = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>FPVPICK 등록</title><style>
*{box-sizing:border-box} body{font-family:system-ui,'Malgun Gothic',sans-serif;margin:0;background:#eff4f9;color:#12283f}
header{position:sticky;top:0;background:#fff;border-bottom:1px solid #e2e9f0;padding:12px 20px;z-index:5}
h1{font-size:18px;margin:0 0 8px}
.tools{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
input,button,select,textarea{font:inherit}
.q{flex:1;min-width:160px;padding:8px 12px;border:1px solid #cdd8e3;border-radius:8px}
.chip{padding:6px 12px;border:1px solid #cdd8e3;border-radius:20px;background:#fff;cursor:pointer;font-size:13px}
.chip.on{background:#0c84d6;color:#fff;border-color:#0c84d6}
main{padding:16px 20px;max-width:1000px;margin:0 auto}
.row{background:#fff;border:1px solid #e2e9f0;border-radius:12px;padding:14px;margin-bottom:12px}
.row.fallback{border-left:4px solid #e08a0a}.row.offers{border-left:4px solid #1a9d4b}
.rh{display:flex;justify-content:space-between;gap:10px;align-items:baseline;flex-wrap:wrap}
.nm{font-weight:800;font-size:15px}.cat{font-size:11px;color:#8397ac;text-transform:uppercase;letter-spacing:.5px}
.badge{font-size:11px;font-weight:700;padding:2px 8px;border-radius:20px}
.b-off{background:#e6f6ec;color:#157a3a}.b-fb{background:#fcf2df;color:#a9650a}
.photo{display:flex;gap:10px;align-items:center;margin:8px 0}
.noimg{width:52px;height:52px;border-radius:8px;border:1px dashed #cdd8e3;display:flex;align-items:center;justify-content:center;color:#8397ac;font-size:22px;flex-shrink:0}
.cur{margin:8px 0;padding:8px 10px;background:#f5f9fc;border:1px solid #e7eef5;border-radius:8px}
.cur .ct{font-size:11px;font-weight:700;color:#47607a;margin-bottom:4px}
.oitem{display:flex;align-items:center;gap:8px;padding:3px 0;font-size:12.5px}
.oitem .rk{font-weight:800;color:#0c84d6;min-width:34px}
.oitem .ot{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.oitem .op{font-weight:700;font-variant-numeric:tabular-nums}
.tag{font-size:10px;font-weight:700;padding:1px 6px;border-radius:10px}
.tag.aff{background:#e6f6ec;color:#157a3a}.tag.plain{background:#fcf2df;color:#a9650a}
.mini{font-size:11px;padding:3px 7px;border:1px solid #cdd8e3;border-radius:6px;background:#fff;cursor:pointer;text-decoration:none;color:#0a6cb4}
.slots{margin-top:8px}
.slot{display:flex;align-items:center;gap:8px;margin-bottom:6px}
.slot label{font-weight:800;color:#0c84d6;min-width:34px;font-size:13px}
.slot input{flex:1;min-width:0;padding:7px 10px;border:1px solid #cdd8e3;border-radius:8px}
.btn{padding:8px 14px;border:0;border-radius:8px;background:#0c84d6;color:#fff;font-weight:700;cursor:pointer}
.btn.g{background:#eef3f8;color:#47607a}.btn.sm{padding:6px 10px;font-size:13px}.btn:disabled{opacity:.5}
.slink{font-size:12px;color:#0a6cb4;text-decoration:none}.slink:hover{text-decoration:underline}
.msg{font-size:12.5px;margin-top:6px}.msg.ok{color:#157a3a}.msg.err{color:#c0271f}
.count{font-size:13px;color:#47607a;font-weight:400}
#newpart{background:#fff;border:1px solid #cdd8e3;border-radius:12px;padding:16px;margin-bottom:16px}
#newpart h2{font-size:15px;margin:0 0 10px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}
.fld{display:flex;flex-direction:column;gap:3px}
.fld label{font-size:12px;color:#47607a;font-weight:600}.fld .req{color:#c0271f}
.fld input,.fld select{padding:7px 9px;border:1px solid #cdd8e3;border-radius:8px}
.sub{font-size:12px;color:#8397ac;margin:12px 0 4px;font-weight:700}
</style></head><body>
<header>
  <h1>🛒 부품·판매처 등록 <span class="count" id="count"></span></h1>
  <div class="tools">
    <input class="q" id="q" placeholder="부품 이름·카테고리 검색…" oninput="render()">
    <span class="chip on" id="f-all" onclick="setFilter('all')">전체</span>
    <span class="chip" id="f-fallback" onclick="setFilter('fallback')">링크없음</span>
    <span class="chip" id="f-offers" onclick="setFilter('offers')">링크있음</span>
    <button class="btn" onclick="toggleNew()">➕ 새 부품 추가</button>
  </div>
</header>
<main>
  <div id="newpart" style="display:none"></div>
  <div id="list"></div>
</main>
<script>
const CATEGORIES={motor:'🌀 모터',fc:'🧠 FC',esc:'⚡ ESC',rx:'📡 수신기',radio:'🎮 조종기',frame:'🛠️ 프레임',vtx:'📹 VTX',battery:'🔋 배터리',prop:'🪶 프롭',goggles:'🥽 고글'};
const MOUNTS=['30.5x30.5','25.5x25.5','20x20','16x16','12x12','9x9','whoop'];
const SYSTEMS=['analog','dji','walksnail','hdzero'];
const SCHEMA={
 motor:{fields:['stator','kv','mount','cells_min','cells_max','prop_inch'],num:['kv','cells_min','cells_max','prop_inch'],enum:{mount:MOUNTS}},
 fc:{fields:['mcu','mount','uarts','cells_min','cells_max','integrated_esc','esc_current_a'],num:['uarts','cells_min','cells_max','esc_current_a'],bool:['integrated_esc'],enum:{mount:MOUNTS}},
 esc:{fields:['current_a','mount','cells_min','cells_max','firmware'],num:['current_a','cells_min','cells_max'],enum:{mount:MOUNTS,firmware:['BLHeli_S','BLHeli_32','AM32']}},
 rx:{fields:['protocol','telemetry'],bool:['telemetry']},
 radio:{fields:['protocols','module_bay','gimbal','channels'],arr:['protocols'],bool:['module_bay'],num:['channels']},
 frame:{fields:['size_inch','stack_mounts','motor_mount','style'],num:['size_inch'],arr:['stack_mounts'],enum:{motor_mount:MOUNTS,style:['freestyle','racing','longrange','cinewhoop','toothpick','micro']}},
 vtx:{fields:['system','power_mw_max','mount','cells_min','cells_max'],num:['power_mw_max','cells_min','cells_max'],enum:{system:SYSTEMS,mount:MOUNTS}},
 goggles:{fields:['system'],enum:{system:SYSTEMS}},
 battery:{fields:['cells','mah','connector'],num:['cells','mah'],enum:{connector:['XT60','XT30','BT2.0','A30','XT90']}},
 prop:{fields:['size_inch','blades'],num:['size_inch','blades']},
};
const KO={stator:'스테이터',kv:'KV',mount:'마운트',cells_min:'최소 셀',cells_max:'최대 셀',prop_inch:'권장 프롭(인치)',mcu:'MCU',uarts:'UART 개수',integrated_esc:'ESC 내장(AIO)',esc_current_a:'내장 ESC 정격(A)',current_a:'정격 전류(A)',firmware:'펌웨어',protocol:'프로토콜',telemetry:'텔레메트리',protocols:'지원 프로토콜(쉼표)',module_bay:'외장 모듈 베이',gimbal:'짐벌',channels:'채널 수',size_inch:'사이즈(인치)',stack_mounts:'스택 마운트(쉼표)',motor_mount:'모터 마운트',style:'용도',system:'영상 시스템',power_mw_max:'최대 출력(mW)',cells:'셀 수',mah:'용량(mAh)',connector:'커넥터',blades:'블레이드 수'};
let PARTS=[],filter='all';
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function won(n){return '₩'+Number(n||0).toLocaleString('ko-KR');}
async function load(){PARTS=await (await fetch('/api/parts')).json();render();}
function setFilter(f){filter=f;for(const el of document.querySelectorAll('header .chip'))el.classList.remove('on');document.getElementById('f-'+f).classList.add('on');render();}

function photoHtml(p){
  const thumb=p.photo
    ?'<img src="'+esc(p.photo)+'" style="width:52px;height:52px;object-fit:cover;border-radius:8px;border:1px solid #e2e9f0" onerror="this.outerHTML=\\'<div class=noimg>📷</div>\\'">'
    :'<div class="noimg">📷</div>';
  return '<div class="photo">'+thumb+
    '<div style="flex:1;min-width:0">'+
     '<div style="font-size:11px;font-weight:700;color:#47607a;margin-bottom:4px">사진 '+(p.hasPhoto?'<span style="color:#157a3a">✓ 있음</span>':'<span style="color:#8397ac">없음 — 링크 등록 시 알리 사진이 자동으로 들어가요</span>')+'</div>'+
     '<div style="display:flex;gap:6px;flex-wrap:wrap">'+
       '<input id="ph-'+esc(p.id)+'" placeholder="사진 URL 붙여넣기" style="flex:1;min-width:140px;padding:6px 9px;border:1px solid #cdd8e3;border-radius:8px">'+
       '<button class="btn sm" onclick="setPhotoUrl(\\''+esc(p.id)+'\\')">적용</button>'+
       '<label class="btn g sm" style="cursor:pointer;display:inline-block">파일 선택<input type="file" accept="image/*" style="display:none" onchange="uploadPhoto(\\''+esc(p.id)+'\\',this)"></label>'+
     '</div>'+
    '</div></div>';
}
function offersHtml(p){
  if(!p.offers.length) return '<div class="cur"><div class="ct">등록된 판매처 없음 — 아래에서 링크를 넣으세요</div></div>';
  return '<div class="cur"><div class="ct">현재 등록된 판매처 (누르면 순서=사이트 표시순)</div>'+p.offers.map((o,i)=>
    '<div class="oitem"><span class="rk">'+(i+1)+'등</span>'+
    '<span class="ot">'+esc(o.title)+'</span>'+
    '<span class="tag '+(o.affiliate?'aff':'plain')+'">'+(o.affiliate?'제휴':'일반')+'</span>'+
    '<span class="op">'+(o.price>0?won(o.price):'가격미상')+'</span>'+
    '<a class="mini" href="'+esc(o.link)+'" target="_blank">열기 ↗</a>'+
    '<button class="mini" onclick="removeOffer(\\''+esc(p.id)+'\\',\\''+esc(o.id)+'\\')">✕</button></div>').join('')+'</div>';
}
/* 슬롯 수는 최소 3개, 이미 등록된 오퍼가 더 많으면 그 수만큼 — 3칸 고정이면
   오퍼 4곳짜리 부품을 아무것도 안 고치고 저장만 해도 4등이 삭제된다. */
function slotCount(p){ return Math.max(3,(p.offers||[]).length); }
function slotsHtml(p){
  const v=i=>p.offers[i]?esc(p.offers[i].edit):'';
  return '<div class="slots">'+Array.from({length:slotCount(p)},(_,i)=>i).map(i=>
    '<div class="slot"><label>'+(i+1)+'등</label><input id="s-'+esc(p.id)+'-'+i+'" value="'+v(i)+'" placeholder="알리 상품 URL (비우면 그 순위 없음)"></div>').join('')+
    '<div style="display:flex;gap:8px;margin-top:4px">'+
    '<button class="btn sm" onclick="save(\\''+esc(p.id)+'\\')">💾 저장 (이 순서로)</button>'+
    (p.offers.length?'<button class="btn g sm" onclick="clearAll(\\''+esc(p.id)+'\\')">전체 삭제</button>':'')+
    '<a class="slink" style="align-self:center" href="'+esc(p.search)+'" target="_blank">🔎 알리에서 검색</a></div>'+
    '<div class="msg" id="msg-'+esc(p.id)+'"></div></div>';
}
function storeRow(id,store,label,cur){
  return '<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;flex-wrap:wrap">'+
    '<span style="min-width:96px;font-weight:700;font-size:12px;color:#0c84d6">'+label+'</span>'+
    '<input id="d-'+esc(id)+'-'+store+'-u" value="'+esc(cur.url||'')+'" placeholder="상품 페이지 URL" style="flex:1;min-width:160px;padding:6px 9px;border:1px solid #cdd8e3;border-radius:8px">'+
    '<input id="d-'+esc(id)+'-'+store+'-p" value="'+esc(cur.price||'')+'" placeholder="가격(원)" style="width:96px;padding:6px 9px;border:1px solid #cdd8e3;border-radius:8px">'+
    '<button class="btn sm" onclick="saveStore(\\''+esc(id)+'\\',\\''+store+'\\')">저장</button></div>';
}
function directHtml(p){
  const has=(p.stores.brand_store.url||p.stores.coupang.url);
  return '<details style="margin-top:8px"'+(has?' open':'')+'><summary style="cursor:pointer;font-size:12px;color:#47607a;font-weight:700">🏪 정품몰·쿠팡 직접 링크 (DJI 등 알리 말고 정품/쿠팡)</summary>'+
    '<div style="padding:8px 0 2px">'+
    storeRow(p.id,'brand_store',(p.brand||'브랜드')+' 정품몰',p.stores.brand_store)+
    storeRow(p.id,'coupang','쿠팡',p.stores.coupang)+
    '<div style="font-size:11px;color:#8397ac">URL·가격 넣고 저장. 비우고 저장하면 그 스토어 삭제. (제휴 API 없이 그대로 링크됨)</div>'+
    '<div class="msg" id="dmsg-'+esc(p.id)+'"></div></div></details>';
}
function render(){
  const q=(document.getElementById('q').value||'').toLowerCase();
  const items=PARTS.filter(p=>(filter==='all'||p.status===filter)&&(p.name+p.category+p.brand+p.id).toLowerCase().includes(q));
  document.getElementById('count').textContent='· 총 '+PARTS.length+' · 링크없음 '+PARTS.filter(p=>p.status==='fallback').length+'개';
  document.getElementById('list').innerHTML=items.map(p=>
    '<div class="row '+p.status+'" id="row-'+esc(p.id)+'">'+
    '<div class="rh"><span><span class="nm">'+esc(p.name)+'</span> <span class="cat">'+esc(p.category)+' · '+esc(p.brand)+'</span></span>'+
    '<span class="badge '+(p.status==='offers'?'b-off':'b-fb')+'">'+(p.status==='offers'?('판매처 '+p.offers.length+'곳'):'링크없음')+'</span></div>'+
    photoHtml(p)+offersHtml(p)+slotsHtml(p)+directHtml(p)+'</div>').join('')||'<p style="color:#8397ac">부품이 없습니다.</p>';
}
async function save(id){
  const cur=PARTS.find(x=>x.id===id);
  const urls=Array.from({length:cur?slotCount(cur):3},(_,i)=>i)
    .map(i=>{const el=document.getElementById('s-'+id+'-'+i);return el?el.value.trim():'';});
  const msg=document.getElementById('msg-'+id);msg.className='msg';msg.textContent='알리에서 상품 정보 받는 중…';
  try{
    const r=await (await fetch('/api/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,urls})})).json();
    if(r.error){msg.className='msg err';msg.textContent='실패: '+r.error;return;}
    const idx=PARTS.findIndex(p=>p.id===id);if(idx>=0)PARTS[idx]=r.part;
    msg.className='msg ok';msg.textContent='✅ 저장 완료 ('+r.part.offers.length+'곳)';
    setTimeout(render,1500);
  }catch(e){msg.className='msg err';msg.textContent='오류: '+e.message;}
}
async function removeOffer(id,offerId){
  const r=await (await fetch('/api/remove',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,offerId})})).json();
  const idx=PARTS.findIndex(p=>p.id===id);if(idx>=0&&r.part)PARTS[idx]=r.part;render();
}
async function clearAll(id){
  const r=await (await fetch('/api/clear',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})})).json();
  const idx=PARTS.findIndex(p=>p.id===id);if(idx>=0&&r.part)PARTS[idx]=r.part;render();
}
/* ── 정품몰·쿠팡 직접 링크 ── */
async function saveStore(id,store){
  const u=document.getElementById('d-'+id+'-'+store+'-u').value.trim();
  const pr=document.getElementById('d-'+id+'-'+store+'-p').value.trim();
  const msg=document.getElementById('dmsg-'+id);msg.className='msg';msg.textContent='저장 중…';
  try{
    const r=await (await fetch('/api/store',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,store,url:u,price:pr})})).json();
    if(r.error){msg.className='msg err';msg.textContent='실패: '+r.error;return;}
    const idx=PARTS.findIndex(p=>p.id===id);if(idx>=0)PARTS[idx]=r.part;
    msg.className='msg ok';msg.textContent='✅ 저장됨';setTimeout(render,1200);
  }catch(e){msg.className='msg err';msg.textContent='오류: '+e.message;}
}
/* ── 사진 ── */
function applyPhoto(id,r){if(r.error){alert('사진 실패: '+r.error);return;}const idx=PARTS.findIndex(p=>p.id===id);if(idx>=0)PARTS[idx]=r.part;render();}
async function setPhotoUrl(id){
  const u=document.getElementById('ph-'+id).value.trim();if(!u){alert('사진 URL을 붙여넣으세요');return;}
  const r=await (await fetch('/api/photo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,url:u})})).json();applyPhoto(id,r);
}
function uploadPhoto(id,input){
  const f=input.files[0];if(!f)return;
  const rd=new FileReader();
  rd.onload=async()=>{const r=await (await fetch('/api/photo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,dataUrl:rd.result})})).json();applyPhoto(id,r);};
  rd.readAsDataURL(f);
}
/* ── 새 부품 추가 ── */
let newOpen=false;
function toggleNew(){newOpen=!newOpen;const el=document.getElementById('newpart');el.style.display=newOpen?'block':'none';if(newOpen)renderNew();}
function slug(s){return String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,50);}
function renderNew(){
  const cat=document.getElementById('np-cat')?document.getElementById('np-cat').value:'motor';
  const sc=SCHEMA[cat];
  const specFlds=sc.fields.map(f=>{
    let inp;
    if((sc.enum||{})[f]) inp='<select id="np-s-'+f+'">'+sc.enum[f].map(v=>'<option>'+v+'</option>').join('')+'</select>';
    else if((sc.bool||[]).includes(f)) inp='<select id="np-s-'+f+'"><option value="false">아니오</option><option value="true">예</option></select>';
    else inp='<input id="np-s-'+f+'" placeholder="'+((sc.num||[]).includes(f)?'숫자':((sc.arr||[]).includes(f)?'쉼표로 여러 개':''))+'">';
    return '<div class="fld"><label>'+(KO[f]||f)+'</label>'+inp+'</div>';
  }).join('');
  document.getElementById('newpart').innerHTML=
    '<h2>➕ 새 부품 추가</h2>'+
    '<div class="grid">'+
     '<div class="fld"><label>카테고리 <span class="req">*</span></label><select id="np-cat" onchange="renderNew()">'+Object.keys(CATEGORIES).map(c=>'<option value="'+c+'"'+(c===cat?' selected':'')+'>'+CATEGORIES[c]+'</option>').join('')+'</select></div>'+
     '<div class="fld"><label>이름 <span class="req">*</span></label><input id="np-name" placeholder="예: iFlight XING2 2207 1855KV" oninput="autoId()"></div>'+
     '<div class="fld"><label>브랜드 <span class="req">*</span></label><input id="np-brand" placeholder="예: iFlight" oninput="autoId()"></div>'+
     '<div class="fld"><label>id (자동) <span class="req">*</span></label><input id="np-id" placeholder="영문-소문자-하이픈"></div>'+
     '<div class="fld"><label>무게(g) <span class="req">*</span></label><input id="np-weight" placeholder="숫자"></div>'+
     '<div class="fld"><label>평점(0~5)</label><input id="np-rating" placeholder="선택"></div>'+
     '<div class="fld"><label>리뷰 수</label><input id="np-rc" placeholder="선택"></div>'+
     '<div class="fld"><label>태그(쉼표)</label><input id="np-tags" placeholder="선택"></div>'+
    '</div>'+
    '<div class="sub">스펙 ('+CATEGORIES[cat]+')</div><div class="grid">'+specFlds+'</div>'+
    '<div class="sub">가격·판매처</div><div class="grid">'+
     '<div class="fld"><label>쿠팡 가격(원)</label><input id="np-coupang" placeholder="선택"></div>'+
     '<div class="fld" style="grid-column:1/-1"><label>알리 판매처 링크 1등</label><input id="np-u0" placeholder="알리 상품 URL (알리 가격·제휴링크 자동)"></div>'+
     '<div class="fld" style="grid-column:1/-1"><label>알리 판매처 링크 2등</label><input id="np-u1" placeholder="선택"></div>'+
     '<div class="fld" style="grid-column:1/-1"><label>알리 판매처 링크 3등</label><input id="np-u2" placeholder="선택"></div>'+
    '</div>'+
    '<div style="margin-top:12px;display:flex;gap:8px;align-items:center"><button class="btn" onclick="addPart()">부품 추가</button><span class="msg" id="np-msg"></span></div>';
}
function autoId(){const n=document.getElementById('np-name'),b=document.getElementById('np-brand'),id=document.getElementById('np-id');if(n&&id&&!id.dataset.touched)id.value=slug((b?b.value:'')+' '+n.value);}
function addPart(){
  const g=id=>{const e=document.getElementById(id);return e?e.value.trim():'';};
  const cat=g('np-cat'),sc=SCHEMA[cat];
  const spec={};
  for(const f of sc.fields){const v=g('np-s-'+f);if(v==='')continue;
    if((sc.num||[]).includes(f))spec[f]=Number(v);
    else if((sc.bool||[]).includes(f))spec[f]=(v==='true');
    else if((sc.arr||[]).includes(f))spec[f]=v.split(',').map(x=>x.trim()).filter(Boolean);
    else spec[f]=v;}
  const part={id:g('np-id'),category:cat,name:g('np-name'),brand:g('np-brand'),weight_g:g('np-weight'),spec,
    rating:g('np-rating'),rating_count:g('np-rc'),tags:g('np-tags')?g('np-tags').split(',').map(x=>x.trim()).filter(Boolean):[]};
  const urls=[g('np-u0'),g('np-u1'),g('np-u2')];
  const msg=document.getElementById('np-msg');msg.className='msg';msg.textContent='추가 중…';
  fetch('/api/addpart',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({part,urls,coupang:g('np-coupang')})})
   .then(r=>r.json()).then(r=>{if(r.error){msg.className='msg err';msg.textContent='실패: '+r.error;return;}
     msg.className='msg ok';msg.textContent='✅ "'+r.part.name+'" 추가됨';PARTS.push(r.part);render();
     for(const el of document.querySelectorAll('#newpart input'))el.value='';})
   .catch(e=>{msg.className='msg err';msg.textContent='오류: '+e.message;});
}
document.addEventListener('input',e=>{if(e.target.id==='np-id')e.target.dataset.touched='1';});
load();
</script></body></html>`;
