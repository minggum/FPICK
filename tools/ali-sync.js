#!/usr/bin/env node
/* ============================================================================
   AliExpress 어필리에이트 자동 동기화
   - data/parts.json에서 "ali_id"(알리 상품 ID)가 있는 부품을 찾아
     알리 API로 최신 가격·제휴링크(선택: 이미지)를 채워 넣는다.
   - 서명·시크릿은 서버(=이 스크립트)에서만 처리한다. 브라우저에선 절대 호출 불가.
   - Node 18+ (내장 fetch·crypto 사용, 외부 의존성 없음).

   실행:
     ALI_APP_KEY=... ALI_APP_SECRET=... ALI_TRACKING_ID=... node tools/ali-sync.js
   옵션:
     --dry       파일을 쓰지 않고 무엇이 바뀌는지만 출력
     --resolve   ali_id 없는 부품을 "부품명(q)"으로 자동 검색해 상품 ID를 찾아 채운다
                 (한 번 찾으면 ali_id로 저장돼 다음부터는 빠른 상세조회 경로를 탐 — admin에서 검토·수정 가능)
     --images    상품 이미지 URL도 image 필드에 기록(기본은 가격·링크만)
     --currency KRW   대상 통화(기본 KRW)
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const PARTS = path.join(ROOT, 'data', 'parts.json');
const ENDPOINT = 'https://api-sg.aliexpress.com/sync';

/* tools/.env 자동 로드 (외부 패키지 없이) — 파일에 KEY=VALUE로 적어두면 읽어온다.
   이미 셸 환경변수로 준 값이 있으면 그걸 우선한다. .env 는 .gitignore에 등록돼 커밋되지 않는다. */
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
      let val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, ''); // 감싼 따옴표 제거
      if (key && process.env[key] === undefined) process.env[key] = val;
    }
  } catch (e) { /* .env 읽기 실패는 무시 — 셸 환경변수로도 동작 */ }
})();

const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const RESOLVE = args.includes('--resolve');
const WITH_IMAGES = args.includes('--images');
const _oi = args.indexOf('--only'); // --only id1,id2 → 그 부품만 (재)검색
const ONLY = (_oi >= 0 && args[_oi + 1]) ? new Set(args[_oi + 1].split(',').map((s) => s.trim())) : null;
const _ci = args.indexOf('--currency');
const CURRENCY = (_ci >= 0 && args[_ci + 1]) || process.env.ALI_CURRENCY || 'KRW';
const LANG = process.env.ALI_LANG || 'ko';

const APP_KEY = process.env.ALI_APP_KEY;
const APP_SECRET = process.env.ALI_APP_SECRET;
const TRACKING_ID = process.env.ALI_TRACKING_ID;

function die(msg) { console.error('✗ ' + msg); process.exit(1); }

if (!APP_KEY || !APP_SECRET || !TRACKING_ID) {
  die('환경변수 ALI_APP_KEY / ALI_APP_SECRET / ALI_TRACKING_ID 가 필요합니다.\n' +
      '  알리 포털(portals.aliexpress.com) 승인 + 오픈플랫폼 앱 등록 후 발급받아 넣으세요.\n' +
      '  로컬 테스트: tools/.env 를 만들어 값을 넣고  node -r dotenv/config  또는 셸에서 export.');
}

/* ── 서명: MD5( secret + 정렬된 key+value 연결 + secret ), 대문자 hex ── */
function sign(params, secret) {
  const keys = Object.keys(params).filter((k) => k !== 'sign' && params[k] != null).sort();
  const base = secret + keys.map((k) => k + params[k]).join('') + secret;
  return crypto.createHash('md5').update(base, 'utf8').digest('hex').toUpperCase();
}

/* ── API 호출 (TOP 스타일: method 파라미터 + /sync, form-urlencoded POST) ── */
async function call(method, business) {
  const params = {
    app_key: APP_KEY,
    method,
    format: 'json',
    sign_method: 'md5',
    v: '2.0',
    timestamp: String(Date.now()), // 밀리초
    ...business,
  };
  params.sign = sign(params, APP_SECRET);
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  });
  const json = await res.json();
  if (json.error_response) {
    const e = json.error_response;
    throw new Error(`API 오류 ${e.code || ''}: ${e.msg || e.sub_msg || JSON.stringify(e)}`);
  }
  return json;
}

/* 응답에서 *_response.resp_result.result 를 안전하게 꺼낸다 */
function pickResult(json) {
  const top = json[Object.keys(json).find((k) => k.endsWith('_response'))] || {};
  const rr = top.resp_result || top;
  if (rr.resp_code != null && rr.resp_code !== 200) {
    throw new Error(`resp_code ${rr.resp_code}: ${rr.resp_msg || ''}`);
  }
  return rr.result || {};
}

/* ── productdetail.get: 상품 ID들로 가격·이미지·제휴링크를 한 번에 ── */
async function fetchDetails(ids) {
  const json = await call('aliexpress.affiliate.productdetail.get', {
    product_ids: ids.join(','),
    tracking_id: TRACKING_ID,
    target_currency: CURRENCY,
    target_language: LANG,
    fields: 'target_sale_price,target_sale_price_currency,product_main_image_url,promotion_link,product_id,product_title',
  });
  const result = pickResult(json);
  const list = ((result.products || {}).product) || [];
  const map = {};
  for (const p of list) map[String(p.product_id)] = p;
  return map;
}

/* ── product.query: 키워드로 상품을 검색해 가장 잘 맞는(판매량 상위) 상품 1개를 돌려준다.
   ali_id가 없는 부품을 자동으로 연결하기 위한 것. 검색어는 부품의 q(정리된 영문) 우선. ── */
async function searchProduct(keywords) {
  const json = await call('aliexpress.affiliate.product.query', {
    keywords,
    tracking_id: TRACKING_ID,
    target_currency: CURRENCY,
    target_language: LANG,
    page_size: '20',
    page_no: '1',
    sort: 'LAST_VOLUME_DESC', // 판매량 많은 순 → 잘못된 소량 리스팅에 걸릴 확률 ↓
    fields: 'target_sale_price,promotion_link,product_id,product_title,lastest_volume,evaluate_rate',
  });
  const result = pickResult(json);
  return ((result.products || {}).product) || []; // 후보 목록(가격 검증에 씀)
}
const cleanQ = (p) => p.q || String(p.name || '').replace(/[가-힣]+/g, ' ').replace(/[()·]/g, ' ').replace(/\s+/g, ' ').trim();
/* 부품의 기준가(샘플) — 자동 매칭이 엉뚱한 상품을 물어왔는지 판정하는 잣대 */
const refPrice = (p) => {
  const vals = Object.values(p.price || {}).filter((v) => typeof v === 'number' && v > 0);
  if (p.price && typeof p.price.aliexpress === 'number') return p.price.aliexpress;
  return vals.length ? Math.min(...vals) : null;
};
/* ── 후보 선별: (1) 가격이 기준가 근처 + (2) 제목에 부품 모델명 토큰이 들어있음 ──
   둘 다 만족하는 후보 중 판매량 상위 1개를 고른다. 없으면 null(=수동 검토). */
const LO = 0.5, HI = 2.0; // 기준가 대비 허용 배수(더 타이트하게)
/* 카테고리 일반어 — 어느 상품에나 있어 식별력이 없으므로 토큰에서 제외 */
const STOP = new Set(['motor', 'frame', 'battery', 'lipo', 'propeller', 'prop', 'radio', 'transmitter',
  'receiver', 'goggles', 'goggle', 'vtx', 'fpv', 'drone', 'video', 'analog', 'digital', 'kit', 'pro',
  'mini', 'nano', 'with', 'for', 'the', 'and', 'quad', 'quadcopter', 'freestyle', 'racing', 'whoop']);
/* 검색어 토큰을 "모델(숫자 포함)"과 "단어(브랜드 등)"로 나눈다.
   모델 토큰(2207·f405·chimera7·mk4·1300 등)이 제목과 맞아야 진짜 그 상품이다.
   브랜드만 맞는 것(iFlight 프레임 vs iFlight 배터리)은 오매칭이므로 모델 토큰을 우선한다. */
const FREQ = /^(2\.4|5\.8|915|868|433|1\.2|900|2\.4g|5\.8g)(g|ghz|mhz)?$/; // 주파수 대역은 모델 식별력 없음(2.4GHz 등)
function tokensOf(kw) {
  const all = String(kw).toLowerCase().split(/[^a-z0-9.]+/).filter(Boolean).filter((t) => !STOP.has(t));
  const isVer = (t) => /^(v|mk)\d+$/.test(t); // 버전 토큰(v2·v4·mk2)은 짧아도 모델 식별에 중요
  const model = all.filter((t) => isVer(t) || (/\d/.test(t) && !FREQ.test(t) && t.replace(/[^a-z0-9]/g, '').length >= 3));
  const word = all.filter((t) => !/\d/.test(t) && t.length >= 4);
  return { model, word };
}
function titleMatch(title, tok) {
  const t = String(title || '').toLowerCase().replace(/[^a-z0-9.]+/g, ' ');
  const has = (arr) => arr.some((x) => t.includes(x));
  if (tok.model.length) return has(tok.model); // 모델번호가 있으면 반드시 제목에 있어야 함
  if (tok.word.length) return has(tok.word);   // 없으면 브랜드/단어로 대체
  return true; // 뽑을 토큰이 전혀 없으면 가격 게이트에만 의존
}
/* 카테고리 모순 필터 — 판매자가 제목에 호환 모델명을 욱여넣어 생기는 오매칭 차단.
   예: "iFlight Chimera7 호환 배터리(6S 1400mAh)"가 프레임 검색에 걸리는 것.
   'mah'=배터리, 'kv'=모터의 강한 신호. 해당 카테고리가 아닌데 이 신호가 있으면 거른다. */
function catOk(title, category) {
  const t = String(title || '').toLowerCase();
  const hasMah = /\d\s*mah|mah/.test(t), hasKv = /\d\s*kv|kv/.test(t);
  if (category === 'motor') return !hasMah;                 // 모터는 kv 정상, mah면 배터리 오매칭
  if (category === 'battery') return !hasKv;                // 배터리는 mah 정상, kv면 모터 오매칭
  if (['frame', 'fc', 'esc', 'prop', 'rx', 'vtx', 'goggles', 'radio'].includes(category)) return !hasMah && !hasKv;
  return true;
}
/* 부품·소모품 리스팅 판별 — 풀 제품이 아니라 교체부품/TPU/3D프린팅/나사 등.
   예: "GEPRC Mark5 TPU 3D 프린팅 부품 키트", "브러시리스 모터 교체 로터 벨" */
const ACCESSORY = ['tpu', '3d print', '3d 프린', '3d프린', '교체', 'replacement', 'spare', '스페어', '예비',
  '로터 벨', 'rotor bell', '샤프트', 'shaft', '나사', 'screw', '스티커', 'sticker', '부품 키트', 'parts kit',
  '플레이트', 'plate', '액션캠', 'gopro', 'zv-e', 'naked cam', '카메라 마운트', 'camera mount', 'lens', '렌즈'];
function isAccessory(title) {
  const t = String(title || '').toLowerCase();
  return ACCESSORY.some((w) => t.includes(w));
}
/* 카테고리별 "이 단어 있으면 다른 장치" 오매칭 차단.
   예: VTX(영상 송신)인데 VRX(영상 수신기)·고글이 걸리는 것. RX(조종 수신)인데 조종기/VTX가 걸리는 것. */
const CAT_REJECT = {
  vtx: ['vrx', '수신기', 'ascent', '고글', 'goggle', '리시버'],
  rx: ['vtx', '에어유닛', 'air unit', '영상 송신', '고글'],
  goggles: ['vtx', '에어유닛', 'air unit', '송신기'],
  motor: ['프레임 키트', 'frame kit', '이쑤시개 프레임', '기체 키트'], // 단품 모터인데 프레임/기체 키트가 걸리는 것
};
function catRejects(title, category) {
  const bad = CAT_REJECT[category];
  if (!bad) return false;
  const t = String(title || '').toLowerCase();
  return bad.some((w) => t.includes(w));
}
/* 브랜드 토큰 — 제목에 이게 있으면 정품일 확률↑ (한국어 음차 제목엔 없을 수 있어 하드필터가 아닌 우선순위로 씀) */
function brandTok(brand) { return String(brand || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
/* 완제품(조립 드론) 리스팅 판별 — 프레임/FC/모터 등 "부품"을 찾는데 완성 기체가 걸리는 것 차단.
   예: 프레임 검색에 "WTFPV 프리스타일 FPV 드론" 완제품이 들어오는 문제. */
function isCompleteBuild(title, category) {
  const t = String(title || '').toLowerCase();
  const build = /\brtf\b|\bbnf\b|\bpnp\b|ready.?to.?fly|완제품|analog rtf|바인드 앤 플라이/.test(t);
  if (build) return true;
  // 프레임인데 제목에 프레임/키트/frame/kit 표시가 전혀 없으면 완제품·부품일 가능성 → 배제
  if (category === 'frame' && !/프레임|frame|키트|\bkit\b|chassis|샤시/.test(t)) return true;
  return false;
}
/* 여러 판매자 오퍼를 선정 — 정품 매칭(모델·카테고리·비부품) + 가격대 통과분 중
   "판매 있는 것 먼저, 그 안에서 저렴한 순"으로 상위 max개. 사용자가 1·2·3등 중 고른다. */
function pickOffers(cands, ref, tok, category, brand, max = 4) {
  const priceOk = (c) => (ref == null ? true : (() => { const pr = parseFloat(c.target_sale_price); return pr >= ref * LO && pr <= ref * HI; })());
  const eligible = cands.filter((c) =>
    c.product_id && c.promotion_link && Number.isFinite(parseFloat(c.target_sale_price)) &&
    titleMatch(c.product_title, tok) && catOk(c.product_title, category) && !catRejects(c.product_title, category) &&
    !isAccessory(c.product_title) && !isCompleteBuild(c.product_title, category) && priceOk(c));
  if (!eligible.length) return [];
  const vol = (c) => parseInt(c.lastest_volume || 0, 10) || 0;
  const bt = brandTok(brand);
  const brandHit = (c) => (bt && bt.length >= 3 ? String(c.product_title || '').toLowerCase().replace(/[^a-z0-9]/g, '').includes(bt) : false);
  eligible.sort((a, b) => {
    const ba = brandHit(a) ? 0 : 1, bb = brandHit(b) ? 0 : 1; // 브랜드명이 제목에 있는 것 우선(크로스브랜드 오매칭 방지)
    if (ba !== bb) return ba - bb;
    const sa = vol(a) >= 3 ? 0 : 1, sb = vol(b) >= 3 ? 0 : 1; // 판매 3건+ 우선(신뢰)
    if (sa !== sb) return sa - sb;
    return parseFloat(a.target_sale_price) - parseFloat(b.target_sale_price); // 그 안에서 저렴한 순
  });
  const seen = new Set();
  const out = [];
  for (const c of eligible) {
    if (seen.has(String(c.product_id))) continue;
    seen.add(String(c.product_id));
    out.push({
      id: String(c.product_id),
      link: c.promotion_link,
      price: Math.round(parseFloat(c.target_sale_price)),
      volume: vol(c),
      rating: c.evaluate_rate || null,
      title: String(c.product_title || '').replace(/\s+/g, ' ').trim().slice(0, 90),
    });
    if (out.length >= max) break;
  }
  /* 위 정렬은 "어떤 판매자를 남길지"를 고르는 신뢰도 기준(브랜드 일치·판매량)이다.
     남길 것을 다 고른 뒤에는 화면 표시 순서를 가격 오름차순으로 바꾼다 —
     app.js offerList가 0번에 '최저가' 배지를 달고, 아래 p.price/p.links도 0번을 쓰기 때문. */
  out.sort((a, b) => (a.price > 0 ? a.price : Infinity) - (b.price > 0 ? b.price : Infinity));
  return out;
}
function pickCandidate(cands, ref, tok, category) {
  const withPrice = cands.filter((c) => c.product_id && Number.isFinite(parseFloat(c.target_sale_price)));
  if (!withPrice.length) return { hit: null, reason: '결과 없음' };
  const priceOk = (c) => (ref == null ? true : (() => { const pr = parseFloat(c.target_sale_price); return pr >= ref * LO && pr <= ref * HI; })());
  const relevant = (c) => titleMatch(c.product_title, tok) && catOk(c.product_title, category);
  const good = withPrice.find((c) => priceOk(c) && relevant(c));
  if (good) return { hit: good, reason: 'OK' };
  if (!withPrice.some(relevant)) return { hit: null, reason: '관련 상품 없음(모델명 불일치/카테고리 모순)' };
  const top = withPrice[0];
  return { hit: null, reason: `가격 이상(1위 ₩${Math.round(parseFloat(top.target_sale_price)).toLocaleString()} vs 기준 ₩${ref ? Math.round(ref).toLocaleString() : '?'})` };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chunk = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };
/* 일시적 오류(레이트리밋·빈 결과)면 백오프 후 재시도. Test 앱은 호출 제한이 빡빡하다. */
async function withRetry(fn, tries = 3) {
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (e) {
      const transient = /ApiCallLimit|frequency|exceeds|result is empty|405|429|ETIMEDOUT|ECONNRESET|fetch failed/i.test(String(e.message || ''));
      if (i >= tries - 1 || !transient) throw e;
      await sleep(1500 * Math.pow(2, i)); // 1.5s → 3s → 6s
    }
  }
}

(async () => {
  const doc = JSON.parse(fs.readFileSync(PARTS, 'utf8'));
  /* 이 실행이 건드린 부품 id — 저장 직전 파일을 다시 읽어 이 부품들만 병합한다.
     (실행이 수 분 걸리는 동안 register.js 서버가 저장한 다른 변경을 덮어쓰지 않기 위함) */
  const dirty = new Set();

  /* ── 1단계(선택): ali_id 없는 부품을 이름으로 검색해 자동 연결 ── */
  let resolved = 0, skipped = 0;
  if (RESOLVE) {
    /* offers가 아직 없는 부품(신규 + 예전 단일매칭분)을 (재)검색해 여러 판매자 오퍼로 채운다.
       ali_id를 직접 잠그고 싶으면 admin에서 offers를 남겨두면 재검색 대상에서 빠진다. */
    /* no_ali: 알리로 팔지 않는 부품(DJI 등 — 정품몰·쿠팡 전용). 자동 검색에서 영구 제외
       no_auto: 알리에 있긴 하지만 자동 매칭이 반복적으로 엉뚱한 상품(스택·묶음·호환 키워드 상품)을
                물어오는 부품 — register.js 수동 등록만 허용. --only로 직접 지정하면 검색은 허용 */
    const need = doc.parts.filter((p) => cleanQ(p) && !p.no_ali && (ONLY ? ONLY.has(p.id) : !p.offers && !p.no_auto));
    console.log(`🔎 오퍼 검색 대상 ${need.length}개${ONLY ? ' (--only 지정분)' : ''} · 가격 ${LO}~${HI}배 · 판매자 최대 4곳`);
    const flagged = [];
    for (const p of need) {
      const kw = cleanQ(p);
      try {
        const cands = await withRetry(() => searchProduct(kw));
        const offers = pickOffers(cands, refPrice(p), tokensOf(kw), p.category, p.brand);
        if (offers.length) {
          const primary = offers[0];
          p.offers = { aliexpress: offers };
          p.ali_id = primary.id;
          p.price = p.price || {}; p.price.aliexpress = primary.price;
          p.links = p.links || {}; p.links.aliexpress = primary.link;
          dirty.add(p.id);
          resolved++;
          console.log(`  ✓ ${p.id} ← "${kw}" → 오퍼 ${offers.length}곳, 1등 ₩${primary.price.toLocaleString()} "${primary.title.slice(0, 36)}"`);
        } else {
          skipped++;
          flagged.push(p.id);
          /* 재검색(--only)인데 못 찾으면, 기존의 잘못된 오퍼를 지워 검색 폴백으로 되돌린다(틀린 링크 노출 방지) */
          if (ONLY && p.offers) {
            delete p.offers; delete p.ali_id;
            if (p.links) { delete p.links.aliexpress; if (!Object.keys(p.links).length) delete p.links; }
            /* 오매칭 정리인데 그 상품의 가격·이미지가 남으면 표시가와 다음 재검색의 기준가(refPrice)를 오염시킨다 */
            if (p.price) delete p.price.aliexpress;
            if (/^https?:\/\//.test(p.image || '')) delete p.image;
            dirty.add(p.id);
            console.warn(`  ⚠ ${p.id}: 정품 오퍼 없음 → 기존 오퍼·가격 제거(검색 폴백) — admin에서 ali_id 직접 확인 권장`);
          } else {
            console.warn(`  ⚠ ${p.id}: 정품 오퍼 없음 (부품/불일치만 나옴) — admin에서 ali_id 직접 확인 권장`);
          }
        }
      } catch (e) { console.error(`  ✗ 검색 실패 ${p.id}: ${e.message}`); }
      await sleep(1200); // 레이트리밋 여유 (Test 앱 호출 제한 대응)
    }
    console.log(`   → ${resolved}개 연결(판매자 오퍼), ${skipped}개 보류${DRY ? ' · [DRY: 저장 안 함]' : ''}`);
    if (flagged.length) console.log(`   보류 목록: ${flagged.join(', ')}\n`); else console.log('');
  }

  /* 상세조회 단계 — 오퍼는 검색 응답에서 이미 만들었으므로, offers 없이 ali_id만 직접 넣은 부품만 대상 */
  /* 숫자 상품 ID만 — URL 등이 섞이면 40건 배치 조회가 통째로 실패한다 */
  const targets = doc.parts.filter((p) => p.ali_id && /^\d{6,}$/.test(String(p.ali_id)) && !p.offers);
  let updated = 0, missed = 0;
  if (!targets.length && !resolved && !(ONLY && skipped)) {
    /* --only 재검색에서 오퍼를 '제거'만 한 경우(skipped)에도 그 삭제는 저장돼야 하므로 여기서 끝내면 안 된다 */
    console.log('동기화할 부품이 없습니다. --resolve 로 자동 검색하거나, 부품에 "ali_id": "1005006..." 를 넣으세요.');
    return;
  }
  if (targets.length) console.log(`상세조회 대상 ${targets.length}개(수동 ali_id) · 통화 ${CURRENCY} · ${DRY ? '[DRY-RUN]' : '실제 기록'}${WITH_IMAGES ? ' · 이미지 포함' : ''}`);

  const byAli = {};
  for (const p of targets) (byAli[String(p.ali_id)] = byAli[String(p.ali_id)] || []).push(p);

  for (const batch of chunk(Object.keys(byAli), 40)) {
    let detailMap;
    try { detailMap = await withRetry(() => fetchDetails(batch)); }
    catch (e) { console.error('  배치 실패:', e.message); missed += batch.length; await sleep(2000); continue; }

    for (const aliId of batch) {
      const d = detailMap[aliId];
      const parts = byAli[aliId];
      if (!d) { console.warn(`  ⚠ 상품 ${aliId} 응답 없음 (부품: ${parts.map((p) => p.id).join(', ')})`); missed++; continue; }
      const price = Math.round(parseFloat(d.target_sale_price));
      for (const p of parts) {
        p.price = p.price || {};
        if (Number.isFinite(price)) p.price.aliexpress = price;
        if (d.promotion_link) { p.links = p.links || {}; p.links.aliexpress = d.promotion_link; }
        /* 로컬 저장 사진(img/…)은 원격 URL로 덮어쓰지 않는다 — --images는 원격 참조가 있거나 사진이 없을 때만 */
        if (WITH_IMAGES && d.product_main_image_url && !/^img\//.test(p.image || '')) p.image = d.product_main_image_url;
        dirty.add(p.id);
        console.log(`  ✓ ${p.id} → ${Number.isFinite(price) ? '₩' + price.toLocaleString() : '가격 응답 없음'} ${d.promotion_link ? '(제휴링크 갱신)' : ''}`);
        updated++;
      }
    }
    await sleep(800); // 레이트리밋 여유
  }

  if (!DRY && (updated || resolved || (ONLY && skipped))) {
    /* 수 분간의 실행 동안 다른 프로세스(register.js)가 저장했을 수 있다 —
       파일을 새로 읽어, 이 실행이 건드린 부품의 알리 관련 필드만 병합해 저장한다. */
    const fresh = JSON.parse(fs.readFileSync(PARTS, 'utf8'));
    const mine = new Map(doc.parts.map((p) => [p.id, p]));
    for (const fp of fresh.parts) {
      if (!dirty.has(fp.id)) continue;
      const mp = mine.get(fp.id);
      if (!mp) continue;
      for (const k of ['offers', 'ali_id', 'image']) { if (mp[k] === undefined) delete fp[k]; else fp[k] = mp[k]; }
      if (mp.links && mp.links.aliexpress) { fp.links = fp.links || {}; fp.links.aliexpress = mp.links.aliexpress; }
      else if (fp.links) { delete fp.links.aliexpress; if (!Object.keys(fp.links).length) delete fp.links; }
      if (mp.price && mp.price.aliexpress != null) { fp.price = fp.price || {}; fp.price.aliexpress = mp.price.aliexpress; }
      else if (fp.price) { delete fp.price.aliexpress; }
    }
    fs.writeFileSync(PARTS, JSON.stringify(fresh, null, 1), 'utf8');
    console.log(`\n저장 완료: ${updated}개 가격·링크 갱신${resolved ? `, ${resolved}개 ali_id 자동연결` : ''}, ${missed}개 실패/누락 → data/parts.json`);
  } else {
    console.log(`\n${DRY ? '[DRY-RUN] 저장 안 함. ' : ''}갱신 예정 ${updated}개, ali_id 연결 ${resolved}개, 실패/누락 ${missed}개`);
  }
})().catch((e) => die(e.stack || e.message));
