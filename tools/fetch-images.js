#!/usr/bin/env node
/* ============================================================================
   부품 대표 사진 일괄 수집
   - ali_id가 있는 부품의 알리 상품 대표 이미지(product_main_image_url)를
     API로 조회해 img/<id>.<ext> 로 내려받고 parts.json의 image 필드에 기록한다.
   - 이미 로컬 사진(img/<id>.*)이나 image 필드가 있는 부품은 건너뛴다.
   - Node 18+ / tools/.env 의 ALI_* 키 사용. 실행: node tools/fetch-images.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const PARTS = path.join(ROOT, 'data', 'parts.json');
const IMG_DIR = path.join(ROOT, 'img');
const ENDPOINT = 'https://api-sg.aliexpress.com/sync';

(function loadDotEnv() {
  try {
    const envPath = path.join(__dirname, '.env');
    if (!fs.existsSync(envPath)) return;
    for (const raw of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq < 0) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (key && process.env[key] === undefined) process.env[key] = val;
    }
  } catch (e) {}
})();

const APP_KEY = process.env.ALI_APP_KEY;
const APP_SECRET = process.env.ALI_APP_SECRET;
const TRACKING_ID = process.env.ALI_TRACKING_ID;
if (!APP_KEY || !APP_SECRET || !TRACKING_ID) { console.error('✗ ALI_APP_KEY/SECRET/TRACKING_ID 필요 (tools/.env)'); process.exit(1); }

function sign(params, secret) {
  const keys = Object.keys(params).filter((k) => k !== 'sign' && params[k] != null).sort();
  const base = secret + keys.map((k) => k + params[k]).join('') + secret;
  return crypto.createHash('md5').update(base, 'utf8').digest('hex').toUpperCase();
}
async function call(method, business) {
  const params = { app_key: APP_KEY, method, format: 'json', sign_method: 'md5', v: '2.0', timestamp: String(Date.now()), ...business };
  params.sign = sign(params, APP_SECRET);
  const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) });
  const json = await res.json();
  if (json.error_response) { const e = json.error_response; throw new Error(`API 오류 ${e.code || ''}: ${e.msg || e.sub_msg || JSON.stringify(e)}`); }
  return json;
}
function pickResult(json) {
  const top = json[Object.keys(json).find((k) => k.endsWith('_response'))] || {};
  const rr = top.resp_result || top;
  if (rr.resp_code != null && rr.resp_code !== 200) throw new Error(`resp_code ${rr.resp_code}: ${rr.resp_msg || ''}`);
  return rr.result || {};
}
async function fetchDetails(ids) {
  const json = await call('aliexpress.affiliate.productdetail.get', {
    product_ids: ids.join(','), tracking_id: TRACKING_ID,
    target_currency: process.env.ALI_CURRENCY || 'KRW', target_language: process.env.ALI_LANG || 'ko',
    fields: 'product_id,product_main_image_url',
  });
  const list = ((pickResult(json).products || {}).product) || [];
  const map = {};
  for (const p of list) map[String(p.product_id)] = p.product_main_image_url || null;
  return map;
}

const IMG_EXTS = ['jpg', 'png', 'webp', 'gif'];
function extOf(buf) {
  if (buf[0] === 0xFF && buf[1] === 0xD8) return 'jpg';
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'png';
  if (buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return 'webp';
  if (buf.slice(0, 3).toString('latin1') === 'GIF') return 'gif';
  return 'jpg';
}
function localPhoto(id) { for (const e of IMG_EXTS) if (fs.existsSync(path.join(IMG_DIR, id + '.' + e))) return 'img/' + id + '.' + e; return null; }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chunk = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };
async function withRetry(fn, tries = 3) {
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (e) {
      const transient = /ApiCallLimit|frequency|exceeds|result is empty|405|429|ETIMEDOUT|ECONNRESET|fetch failed/i.test(String(e.message || ''));
      if (i >= tries - 1 || !transient) throw e;
      await sleep(1500 * Math.pow(2, i));
    }
  }
}

(async () => {
  const doc = JSON.parse(fs.readFileSync(PARTS, 'utf8'));
  if (!fs.existsSync(IMG_DIR)) fs.mkdirSync(IMG_DIR, { recursive: true });

  const targets = doc.parts.filter((p) => p.ali_id && /^\d{6,}$/.test(String(p.ali_id)) && !localPhoto(p.id) && !p.image);
  console.log(`사진 수집 대상 ${targets.length}개 (ali_id 보유 · 로컬 사진 없음)`);
  if (!targets.length) return;

  /* 1) 상세 API로 대표 이미지 URL을 40개씩 배치 조회 */
  const urlById = {};
  for (const batch of chunk(targets, 40)) {
    const ids = batch.map((p) => String(p.ali_id));
    try {
      const map = await withRetry(() => fetchDetails(ids));
      for (const p of batch) urlById[p.id] = map[String(p.ali_id)] || null;
      console.log(`  배치 ${ids.length}건 조회 → 이미지 URL ${Object.values(map).filter(Boolean).length}건`);
    } catch (e) { console.error('  배치 실패:', e.message); }
    await sleep(1000);
  }

  /* 2) 다운로드 → img/<id>.<ext> 저장 → parts.json image 기록 */
  let saved = 0, noUrl = 0, failed = 0;
  for (const p of targets) {
    const u = urlById[p.id];
    if (!u) { noUrl++; continue; }
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      if (!buf.length || buf.length > 8 * 1024 * 1024) throw new Error('크기 이상 ' + buf.length);
      const ext = extOf(buf);
      fs.writeFileSync(path.join(IMG_DIR, p.id + '.' + ext), buf);
      p.image = 'img/' + p.id + '.' + ext;
      saved++;
      console.log(`  ✓ ${p.id} → img/${p.id}.${ext} (${Math.round(buf.length / 1024)}KB)`);
    } catch (e) { failed++; console.error(`  ✗ ${p.id}: ${e.message}`); }
    await sleep(250); // CDN 예의상 간격
  }

  /* 수 분간의 다운로드 동안 다른 프로세스(register.js)가 저장했을 수 있다 —
     파일을 새로 읽어 이 실행이 정한 image 필드만 병합해 저장한다. */
  const fresh = JSON.parse(fs.readFileSync(PARTS, 'utf8'));
  const imgOf = new Map(targets.filter((p) => p.image).map((p) => [p.id, p.image]));
  for (const fp of fresh.parts) if (imgOf.has(fp.id) && !fp.image) fp.image = imgOf.get(fp.id);
  fs.writeFileSync(PARTS, JSON.stringify(fresh, null, 1), 'utf8');
  console.log(`\n저장 완료: 사진 ${saved}개 저장, URL 없음 ${noUrl}개, 다운로드 실패 ${failed}개 → parts.json image 기록`);
})().catch((e) => { console.error('✗', e.stack || e.message); process.exit(1); });
