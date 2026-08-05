/* FPVPICK 공통 로직 — 데모 프로토타입 (모든 외부 링크·수익 장치는 시뮬레이션) */
window.App = (() => {
  const DATA = {};

  const CATEGORIES = {
    motor:   { ko: '모터',   ico: '🌀', note: '4개 필요 (가격 ×4 계산)', qty: 4 },
    fc:      { ko: 'FC',     ico: '🧠', note: '비행 컨트롤러', qty: 1 },
    esc:     { ko: 'ESC',    ico: '⚡', note: 'AIO FC 사용 시 생략', qty: 1 },
    rx:      { ko: '수신기', ico: '📡', note: 'ELRS / Crossfire', qty: 1 },
    radio:   { ko: '조종기', ico: '🎮', note: '수신기와 프로토콜 일치', qty: 1, offboard: true },
    frame:   { ko: '프레임', ico: '🛠️', note: '기체 사이즈 결정', qty: 1 },
    vtx:     { ko: 'VTX',    ico: '📹', note: '영상 송신기', qty: 1 },
    battery: { ko: '배터리', ico: '🔋', note: '셀 수 호환 확인', qty: 1 },
    prop:    { ko: '프롭',   ico: '🪶', note: '4세트 기준', qty: 1 },
    goggles: { ko: '고글',   ico: '🥽', note: '영상 시스템 일치', qty: 1, offboard: true },
  };

  const SRC_KO = { youtube: '유튜브', reddit: '레딧', naver: '네이버 카페', blog: '전문 리뷰', user: '사이트 리뷰' };

  /* ── 용어 사전 (초보자용) ──────────────────────────────────────
     data-gloss="key"가 붙은 요소에 마우스를 올리거나 탭하면 설명이 뜬다.
     새 용어는 여기만 추가하면 사이트 전역에서 동작한다. */
  const GLOSSARY = {
    fc:      ['FC (비행 컨트롤러)', '드론의 두뇌. 자이로 센서로 기울기를 읽어 4개 모터 회전을 실시간 조절해 균형을 잡습니다. Betaflight 같은 펌웨어가 여기서 돕니다.'],
    esc:     ['ESC (변속기)', 'FC의 명령을 받아 모터에 실제 전류를 흘려 회전 속도를 조절하는 부품. 요즘은 4개를 한 보드에 합친 4in1을 많이 씁니다.'],
    aio:     ['AIO', 'FC와 ESC를 한 보드에 합친 것(All-In-One). 배선이 간단하고 가벼워 소형기에 유리하지만, 감당 전류가 낮은 편입니다.'],
    vtx:     ['VTX (영상 송신기)', '기체 카메라 영상을 조종자의 고글로 무선 전송하는 부품. 아날로그와 디지털(DJI·Walksnail·HDZero)로 나뉩니다.'],
    rx:      ['수신기 (RX)', '조종기의 조종 신호를 받는 부품. 조종기와 같은 프로토콜(ELRS·Crossfire)이어야 연결(바인딩)됩니다.'],
    radio:   ['조종기 (송신기)', '스틱으로 기체를 조종하는 리모컨. 내장 프로토콜이 수신기와 맞아야 하며, 모듈 베이가 있으면 다른 프로토콜도 추가할 수 있습니다.'],
    motor:   ['모터', '프롭을 돌려 추력을 내는 부품. 4개가 한 세트입니다. 스테이터 크기와 KV로 성격이 정해집니다.'],
    frame:   ['프레임', '모든 부품을 얹는 뼈대. 크기(인치)가 기체 성격을 좌우하며, 스택 마운트와 모터홀 간격이 부품 호환을 결정합니다.'],
    prop:    ['프로펠러 (프롭)', '모터에 끼워 바람을 밀어내는 날개. 인치가 프레임보다 크면 안 들어가고, 모터 설계값보다 크면 발열이 심해집니다.'],
    battery: ['배터리 (LiPo)', '리튬 폴리머 배터리. 셀 수(S)가 전압을, mAh가 용량을 뜻합니다. 셀 수가 부품 정격을 넘으면 타버립니다.'],
    goggles: ['고글', '조종자가 쓰는 영상 수신 화면. VTX와 같은 영상 시스템(브랜드)이어야 화면이 나옵니다.'],
    kv:      ['KV', '모터에 1V를 넣었을 때 분당 회전수(무부하 기준). 높을수록 빠르게 돌지만 토크가 약합니다. 같은 인치라도 셀 수가 높으면 낮은 KV를 씁니다.'],
    stator:  ['스테이터', '모터 내부 코일 뭉치의 크기(예: 2207 = 지름 22mm·높이 7mm). 클수록 힘이 세고 무겁습니다. 기체 인치와 맞춰야 합니다.'],
    cells:   ['셀 수 (S)', 'LiPo 배터리의 직렬 셀 개수. 1S=3.7V이며 6S면 약 22.2V입니다. 부품의 지원 셀 범위를 벗어나면 고장납니다.'],
    mount:   ['마운트 (스택)', 'FC·ESC를 프레임에 고정하는 나사 구멍 간격(예: 30.5×30.5mm). 프레임이 지원하는 규격과 부품이 같아야 장착됩니다.'],
    uart:    ['UART', 'FC의 시리얼 통신 포트. 수신기·VTX·GPS 등을 하나씩 연결합니다. 개수가 적으면 확장이 제한됩니다.'],
    mcu:     ['MCU', 'FC의 연산 칩(F411·F405·F722·H743 순으로 성능↑). 고성능 세팅이나 큰 기체일수록 여유 있는 칩이 유리합니다.'],
    elrs:    ['ELRS (ExpressLRS)', '오픈소스 조종 링크 프로토콜. 저지연·장거리에 저렴해 현재 표준처럼 쓰입니다. 2.4GHz와 915MHz 대역이 있습니다.'],
    crossfire: ['Crossfire (TBS)', 'TBS의 장거리 조종 링크(주로 915MHz). 안정성이 좋아 장거리 비행에 인기지만 ELRS와는 호환되지 않습니다.'],
    analog:  ['아날로그 영상', '전통적인 5.8GHz 아날로그 전송. 화질은 낮지만 지연이 거의 없고 저렴하며, 브랜드가 달라도 서로 호환됩니다.'],
    digital: ['디지털 영상', 'DJI·Walksnail·HDZero의 HD 영상 시스템. 화질이 뛰어나지만 같은 브랜드끼리만 되고 비쌉니다.'],
    connector: ['커넥터 (XT60/XT30/BT2.0/A30)', '배터리와 기체를 잇는 전원 단자. XT30은 소형기용(연속 30A급), 6S 5인치처럼 전류가 크면 XT60이 필요합니다. 위습·초소형 1~2S는 BT2.0이나 A30 같은 초소형 단자를 씁니다 — 서로 물리적으로 호환되지 않으니 배터리와 기체 단자가 같은지 꼭 확인하세요.'],
    g250:    ['250g 기준', '기체 무게(배터리 포함)가 250g을 넘으면 조종자격이, 2kg을 넘으면 기체 신고가 필요합니다. 입문 단계의 중요한 분기점입니다.'],
  };

  /* 스토어: 알리+쿠팡 + 정품몰(brand_store, DJI 등 브랜드 공식 스토어 직접 링크용) */
  const STORES = {
    aliexpress:  { ko: '알리익스프레스', dot: 'ali',   tag: '제휴 · 직구' },
    brand_store: { ko: '정품몰',         dot: 'brand', tag: '공식 · 정품' },
    coupang:     { ko: '쿠팡',           dot: 'cp',    tag: '국내배송' },
  };
  /* 스토어 표시 이름 — 정품몰은 브랜드명을 붙여 "DJI 정품몰"처럼 보여준다 */
  const storeLabel = (store, part) => (store === 'brand_store' && part && part.brand ? part.brand + ' 정품몰' : (STORES[store] ? STORES[store].ko : store));

  async function load() {
    if (DATA.parts) return DATA;
    /* 오프라인 배포용: 데이터가 파일에 심어져 있으면(bundle.js) fetch 없이 그걸 쓴다.
       (서버 없이 더블클릭으로 열 때 브라우저가 로컬 fetch를 막기 때문) */
    const B = (typeof window !== 'undefined' && window.FPVPICK_DATA) || null;
    if (B && B.parts) {
      DATA.parts = B.parts.parts || B.parts || [];
      DATA.builds = (B.builds && (B.builds.builds || B.builds)) || [];
      DATA.reviews = (B.reviews && (B.reviews.reviews || B.reviews)) || [];
      DATA.guide = B.guide || null;
      return DATA;
    }
    /* no-cache = 매번 조건부 GET으로 재검증. 데이터(부품·가격)를 갱신하면 재방문자도 바로 최신을 본다
       (정적 호스트가 Cache-Control을 안 주면 브라우저가 옛 JSON을 오래 캐시하는 문제 방지). 안 바뀌었으면 304로 가볍다. */
    const getRaw = (n) => fetch('data/' + n + '.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const get = getRaw;
    const [p, b, r] = await Promise.all([get('parts'), get('builds'), get('reviews')]);
    DATA.parts = (p && p.parts) || [];
    DATA.builds = (b && b.builds) || [];
    DATA.reviews = (r && r.reviews) || [];
    /* 핵심 데이터를 못 불러오면 화면이 조용히 백지가 되지 않게 배너로 알린다 */
    if (!p && !document.getElementById('loadErr')) {
      document.body.insertAdjacentHTML('afterbegin',
        '<div id="loadErr" style="background:#d03b3b;color:#fff;padding:10px 16px;text-align:center;font-size:13px;font-weight:600">' +
        '부품 데이터를 불러오지 못했습니다. 새로고침하거나 잠시 후 다시 시도해 주세요.</div>');
    }
    return DATA;
  }

  /* 가이드 데이터 — 심어진 게 있으면 그걸, 없으면 data/guide.json을 가져온다 */
  function loadGuide() {
    if (DATA.guide) return Promise.resolve(DATA.guide);
    const B = (typeof window !== 'undefined' && window.FPVPICK_DATA) || null;
    if (B && B.guide) { DATA.guide = B.guide; return Promise.resolve(B.guide); }
    /* no-cache — 가이드 갱신이 재방문자에게 바로 보이게 (parts.json과 동일한 재검증 정책) */
    return fetch('data/guide.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  }

  /* 데이터 로드 전에도 안전해야 한다 — 헤더 배지가 load() 완료 전에 그려질 수 있다 */
  const byId = (id) => (DATA.parts || []).find((p) => p.id === id) || null;
  const buildById = (id) => (DATA.builds || []).find((b) => b.id === id) || null;
  const fmt = (n) => (n == null ? '—' : '₩' + Math.round(n).toLocaleString('ko-KR'));

  /* YouTube URL/ID → nocookie 임베드 iframe. 형식 못 알아보면 null */
  function ytId(url) {
    if (!url) return null;
    const s = String(url).trim();
    if (/^[\w-]{11}$/.test(s)) return s; // 이미 ID
    const m = s.match(/(?:youtu\.be\/|v=|\/embed\/|\/shorts\/)([\w-]{11})/);
    return m ? m[1] : null;
  }
  function ytEmbed(url) {
    const id = ytId(url);
    if (!id) return null;
    return `<div class="video-embed"><iframe src="https://www.youtube-nocookie.com/embed/${id}" title="비행 영상"
      loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
  }

  function minPrice(part) {
    let best = null;
    for (const [store, v] of Object.entries(part.price || {})) {
      if (v != null && (best === null || v < best.price)) best = { store, price: v };
    }
    return best;
  }

  function stars(rating, count) {
    if (rating == null) return '';
    /* 데이터 오염(범위 밖 평점)이 repeat 음수로 렌더 전체를 죽이지 않게 0~5로 고정 */
    rating = Math.min(5, Math.max(0, Number(rating) || 0));
    const full = Math.round(rating);
    const s = '★'.repeat(full) + '☆'.repeat(5 - full);
    return `<span class="stars">${s} ${rating.toFixed(1)}${count != null ? `<span class="cnt">(${count})</span>` : ''}</span>`;
  }

  /* 랭킹 점수 — 우선순위:
     1) 알리익스프레스 실판매량(오퍼 volume 합, ali-sync가 수집한 실측) — 가장 큰 가점
     2) 평점 + 리뷰 수 가중(베이지안 평균) — 판매량 데이터가 없는 부품의 보조 지표
     3) DJI 브랜드 가점 — 국내 FPV 유저 선호·유통 안정성 반영(운영 결정) */
  function rankScore(part) {
    const offers = (part.offers && part.offers.aliexpress) || [];
    const vol = offers.reduce((a, o) => a + (parseInt(o.volume, 10) || 0), 0);
    const C = 4.1, m = 60;
    const v = part.rating_count || 0, R = part.rating || 0;
    const ratingProxy = ((v / (v + m)) * R + (m / (v + m)) * C) * 16 + Math.min(v / 60, 3);
    const volScore = Math.min(Math.log1p(vol) * 6, 20); // 판매량은 로그 스케일 — 소수 데이터 과대반영 방지
    const dji = part.brand === 'DJI' ? 18 : 0; // DJI 상위 노출 가점 — 주력 제품이 톱10 안팎에 오도록
    return Math.min(ratingProxy + volScore + dji, 99);
  }

  /* ── 설정 (config.js에서 주입, 없으면 기본값) ── */
  const CFG = (typeof window !== 'undefined' && window.FPVPICK_CONFIG) || {};
  const sampleData = !(CFG.site && CFG.site.sampleData === false); // 기본 true

  /* ── 수익화: 실제 제휴 링크 ──
     부품에 딥링크(part.links[store])가 있으면 우선, 없으면 스토어 검색 URL + 제휴 파라미터. */
  /* 스토어 검색어 정리 — 상품명에서 한글(예: "5인치 프레임")을 걷어내
     "iFlight Nazgul Evoque F5" 처럼 스토어가 알아듣는 영문 키워드만 남긴다.
     부품에 q(직접 지정 검색어)가 있으면 그걸 우선한다. */
  function searchQuery(part, store) {
    if (!part) return STORES[store] ? STORES[store].ko : '';
    if (part.q) return part.q;
    const clean = String(part.name).replace(/[가-힣]+/g, ' ').replace(/[()·]/g, ' ').replace(/\s+/g, ' ').trim();
    return clean || part.name;
  }
  function storeUrl(store, part) {
    /* 딥링크는 데이터 파일에서 오므로 스킴 검증을 거친다 (javascript: 주입 방어) */
    if (part && part.links && part.links[store]) { const u = safeUrl(part.links[store]); if (u) return u; }
    const a = CFG.affiliate && CFG.affiliate[store];
    if (a && a.search) {
      const q = encodeURIComponent(searchQuery(part, store));
      return a.search.replace('{q}', q) + (a.param || '');
    }
    return null;
  }
  /* 제휴 클릭 계측 — 총합(fpvpick_aff_clicks)에 더해 스토어·부품·페이지·날짜 단위(fpvpick_aff_stats)로 쌓는다.
     정산이 0원인 초기 몇 달은 이 클릭 데이터가 유일한 성과 지표다. 집계는 admin.html에서. */
  function trackAffClick(store, partId) {
    try {
      incr('fpvpick_aff_clicks');
      const page = (location.pathname.split('/').pop() || 'index.html').replace('.html', '') || 'index';
      const day = new Date().toISOString().slice(0, 10);
      const key = [store, partId || '-', page, day].join('|');
      const stats = JSON.parse(localStorage.getItem('fpvpick_aff_stats') || '{}');
      stats[key] = (stats[key] || 0) + 1;
      localStorage.setItem('fpvpick_aff_stats', JSON.stringify(stats));
    } catch (e) { /* 계측 실패가 구매 이동을 막으면 안 됨 */ }
  }
  function goStore(store, itemId) {
    /* URL을 먼저 확인하고 실제 이동할 때만 집계 — '링크 미설정' 토스트로 끝나는
       죽은 클릭이 성과 지표(fpvpick_aff_stats)를 오염시키면 안 됨 */
    const url = storeUrl(store, byId(itemId));
    if (url) { trackAffClick(store, itemId); window.open(url, '_blank', 'noopener'); }
    else toast(`${STORES[store] ? STORES[store].ko : store} 링크가 아직 설정되지 않았습니다 (config.js)`);
  }

  /* 링크를 만들 수 있는 스토어 중 최저가 — 구매 버튼·스티키 바·저점 버튼 등 "이동 경로" 공용.
     (minPrice는 정보 표시용으로 남긴다 — 가격 사실 자체는 링크 유무와 무관) */
  function minLinkedPrice(part) {
    const e = Object.entries((part && part.price) || {})
      .filter(([store, v]) => v != null && STORES[store] && storeUrl(store, part))
      .sort((a, b) => a[1] - b[1])[0];
    return e ? { store: e[0], price: e[1] } : null;
  }

  /* 조합 전체 구매 — 부품별 실제 <a> 링크 목록 모달 (빌더·조합 상세 공용).
     탭을 자동으로 여러 개 여는 방식은 팝업 차단기에 걸려 조용히 실패하므로,
     사용자가 직접 하나씩 여는 실링크 목록이 유일하게 안전한 방식이다. */
  function openBuyListModal(partsMap, { title = '🛒 부품별 최저가로 담기' } = {}) {
    const items = Object.entries(partsMap || {}).map(([cat, p]) => ({ cat, p })).filter((x) => x.p && CATEGORIES[x.cat]);
    if (!items.length) { toast('먼저 부품을 선택해 주세요'); return; }
    /* 기체 부품과 재사용 장비(조종기·고글)를 나눠 합산 — 담기 버튼·견적의 2단 표기와 일치시킨다 */
    let air = 0, off = 0;
    const rows = items.map(({ cat, p }) => {
      const qty = CATEGORIES[cat].qty || 1;
      /* 링크를 만들 수 있는 스토어만 — 합계·최저가 강조가 "클릭 불가능한 가격"을 기준으로 잡히면 안 됨 */
      const stores = Object.entries(p.price || {})
        .filter(([store, v]) => v != null && STORES[store] && storeUrl(store, p))
        .sort((a, b) => a[1] - b[1]);
      if (stores.length) { const v = stores[0][1] * qty; CATEGORIES[cat].offboard ? off += v : air += v; }
      const links = stores.map(([store, v], i) => {
        const url = storeUrl(store, p);
        /* 인라인 onclick 금지 — id에 따옴표가 섞이면 JS 문자열이 깨진다(계측 유실·주입).
           data 속성 + 아래 위임 리스너로 계측한다. */
        return `<a class="buy-link${i === 0 ? ' best' : ''}" href="${esc(url)}" target="_blank" rel="noopener sponsored"
          data-store="${esc(store)}" data-pid="${esc(p.id)}">${STORES[store].ko} ${fmt(v * qty)}</a>`;
      }).join('');
      return `<div class="buy-row">
        <span class="br-cat">${CATEGORIES[cat].ico}</span>
        <span class="br-name">${esc(p.name)}${qty > 1 ? ` <i>×${qty}</i>` : ''}${CATEGORIES[cat].offboard ? ' <i>· 재사용 장비</i>' : ''}</span>
        <span class="br-links">${links || '<i class="br-none">판매처 없음</i>'}</span>
      </div>`;
    }).join('');
    const totals = off
      ? `<div class="buy-total sub"><span>기체 부품 소계</span><b>${fmt(air)}</b></div>
         <div class="buy-total sub"><span>+ 조종기·고글 (한 번 사면 계속 씀)</span><b>${fmt(off)}</b></div>
         <div class="buy-total"><span>전체 합계 (최저가 기준)</span><b>${fmt(air + off)}</b></div>`
      : `<div class="buy-total"><span>부품 합계 (최저가 기준)</span><b>${fmt(air)}</b></div>`;
    closeModal();
    const back = el(`<div class="modal-back" onclick="if(event.target===this)App.closeModal()">
      <div class="modal" style="max-width:540px">
        <div class="modal-head"><h3>${esc(title)}</h3><button class="x" onclick="App.closeModal()">✕</button></div>
        <div class="modal-body buy-list">
          <p class="admin-note">링크는 새 탭으로 열립니다 · 최저가 스토어가 앞에 옵니다 <span style="color:var(--muted)">(제휴 링크)</span></p>
          ${rows}
          ${totals}
        </div>
      </div>
    </div>`);
    /* 링크 클릭 계측은 shell()의 전역 위임 리스너(a[data-store][data-pid])가 처리 */
    document.body.appendChild(back);
  }

  function storeButtons(part, { compact = false } = {}) {
    const entries = Object.entries(part.price || {})
      .filter(([, v]) => v != null)
      /* STORES에 없는 스토어 키는 건너뛴다 — 데이터가 코드보다 새 스토어를 갖고 있어도 렌더가 죽지 않게 */
      .filter(([store]) => STORES[store])
      /* 이동할 URL을 못 만드는 스토어는 버튼을 아예 숨긴다 — 데드엔드 클릭 방지 */
      .filter(([store]) => storeUrl(store, part))
      .sort((a, b) => a[1] - b[1]);
    if (!entries.length) return '<div class="review-note">판매처 정보 없음</div>';
    const bestStore = entries[0][0];
    const rows = (compact ? entries.slice(0, 2) : entries).map(([store, v]) => {
      const s = STORES[store];
      const best = store === bestStore;
      /* '제휴' 표기는 실제 제휴 딥링크가 있을 때만 — 검색 폴백을 제휴로 표기하면 오표기다 */
      const tag = store === 'aliexpress' && !(part.links && part.links.aliexpress) ? '검색 이동' : s.tag;
      return `<button class="store-btn${best ? ' best' : ''}" onclick="App.goStore('${store}','${part.id}')">
        <span class="store-dot ${s.dot}"></span>
        <span class="s-name">${esc(storeLabel(store, part))} ${best ? '<span class="best-chip">최저가</span>' : ''}</span>
        <span class="s-tag">${tag}</span>
        <span class="s-price">${fmt(v)}</span>
      </button>`;
    }).join('');
    return `<div class="store-btns">${rows}</div>`;
  }

  /* ── 판매처 오퍼 목록 (같은 제품을 파는 여러 알리 판매자를 최저가 순으로) ──
     part.offers.aliexpress = [{link, price, volume, rating, title, id}, …] (ali-sync가 채움).
     1등(최저가·인기) 강조 + 2·3등 대안. 오퍼가 없으면 기존 storeButtons로 폴백. */
  function offerList(part) {
    const raw = (part.offers && part.offers.aliexpress) || [];
    /* 가격을 못 받은(0) 오퍼만 있으면 오퍼 목록이 "가격 확인"만 보여주게 되므로,
       실제 가격이 있는 storeButtons로 넘긴다 (part.links 딥링크는 storeUrl이 그대로 씁니다) */
    if (!raw.some((o) => o.price > 0)) return storeButtons(part);
    /* ⚠️ 반드시 가격 오름차순으로 다시 정렬한다 — ali-sync의 배열 순서는
       "브랜드 일치 → 판매량 → 가격"(신뢰도 순)이라 0번이 최저가가 아니다.
       정렬 없이 i===0에 '최저가' 배지를 달면 같은 목록에 더 싼 값을 띄운 채 오표기가 된다. */
    const key = (o) => (o.price > 0 ? o.price : Infinity); // 가격 미확인은 항상 뒤로
    const offers = raw.slice().sort((a, b) => key(a) - key(b));
    const rows = offers.map((o, i) => {
      const meta = [];
      if (o.volume) meta.push(`${o.volume}개 판매`);
      if (o.rating) meta.push(`긍정 후기 ${o.rating}`); // 알리 rating은 '80.0%' 형태의 긍정률 — 5점 평점과 혼동 방지
      const priceHtml = o.price > 0 ? fmt(o.price) : '<span class="o-noprice">가격 확인</span>';
      return `<a class="offer${i === 0 ? ' best' : ''}" href="${esc(safeUrl(o.link))}" target="_blank" rel="noopener sponsored" data-store="aliexpress" data-pid="${esc(part.id)}">
        <span class="o-rank">${i === 0 ? '알리 최저' : '#' + (i + 1)}</span>
        <span class="o-body"><span class="o-title">${esc(o.title || '알리익스프레스 상품')}</span>${meta.length ? `<span class="o-meta">${esc(meta.join(' · '))}</span>` : ''}</span>
        <span class="o-price">${priceHtml}</span>
        <span class="o-go">구매 ↗</span>
      </a>`;
    }).join('');
    /* 알리 외 스토어(정품몰·쿠팡)도 가격/링크가 있으면 함께 노출 */
    let extra = '';
    for (const store of ['brand_store', 'coupang']) {
      const price = part.price && part.price[store];
      const surl = price != null && storeUrl(store, part);
      if (!surl) continue;
      const deep = !!(part.links && part.links[store]); // 실제 상품 링크(딥링크)면 "구매", 아니면 "검색"
      const dot = store === 'coupang' ? 'cp' : 'brand';
      extra += `<a class="offer ${store}" href="${esc(surl)}" target="_blank" rel="noopener sponsored" data-store="${store}" data-pid="${esc(part.id)}">
        <span class="o-rank ${dot}">${esc(store === 'coupang' ? '쿠팡' : (part.brand || '정품'))}</span>
        <span class="o-body"><span class="o-title">${esc(storeLabel(store, part))}에서 ${deep ? '구매' : '검색'}${store === 'coupang' ? ' · 국내배송' : ' · 공식'}</span></span>
        <span class="o-price">${fmt(price)}</span>
        <span class="o-go">이동 ↗</span></a>`;
    }
    return `<div class="offers">
      <div class="offers-head"><span>알리익스프레스 판매처 ${offers.length}곳</span><span class="oh-note">판매처 비교 · 제휴 링크</span></div>
      ${rows}${extra}
    </div>`;
  }

  /* ── 내 빌드 (브라우저 저장) ────────────────────────────────
     실서비스라면 계정에 붙지만, 프로토타입에선 localStorage + 공유 URL로 같은 흐름을 만든다.
     저장 구조: { id, name, note, parts:{cat:partId}, at } */
  const MYBUILD_KEY = 'fpvpick_mybuilds';
  function myBuilds() {
    try { const l = JSON.parse(localStorage.getItem(MYBUILD_KEY) || '[]'); return Array.isArray(l) ? l : []; }
    catch (e) { return []; }
  }
  function myBuildSave(rec) {
    const l = myBuilds();
    const i = l.findIndex((b) => b.id === rec.id);
    i >= 0 ? (l[i] = rec) : l.unshift(rec);
    localStorage.setItem(MYBUILD_KEY, JSON.stringify(l));
    return rec;
  }
  function myBuildRemove(id) {
    localStorage.setItem(MYBUILD_KEY, JSON.stringify(myBuilds().filter((b) => b.id !== id)));
  }
  /* 조합 → 공유 가능한 쿼리 문자열 (빌더가 읽는 ?p= 형식) */
  function buildQuery(parts) {
    return Object.entries(parts).filter(([, v]) => v).map(([k, v]) => k + ':' + v).join(',');
  }
  /* 조합 요약 — 갤러리/카드에서 공통으로 쓰는 계산 */
  function buildSummary(partsMap) {
    const P = {};
    for (const [cat, id] of Object.entries(partsMap || {})) { const p = id && byId(id); if (p) P[cat] = p; }
    /* 비용은 2단으로 나눈다 — 조종기·고글은 다음 기체에도 그대로 쓰는 재사용 장비라
       "이번 기체에 실제로 드는 돈"과 총액을 섞으면 견적이 과대해 보인다 */
    let airframe = 0, total = 0;
    for (const [cat, p] of Object.entries(P)) {
      const best = minPrice(p);
      const qty = CATEGORIES[cat].qty || 1;
      if (best) {
        total += best.price * qty;
        if (!CATEGORIES[cat].offboard) airframe += best.price * qty;
      }
    }
    const res = compatCheck(P);
    return {
      parts: P,
      count: Object.keys(P).length,
      airframe,
      total,
      reused: total - airframe,
      errs: res.filter((r) => r.lv === 'err').length,
      warns: res.filter((r) => r.lv === 'warn').length,
      tips: res.filter((r) => r.lv === 'tip').length,
      frameSize: P.frame && P.frame.spec ? P.frame.spec.size_inch : null,
      style: P.frame && P.frame.spec ? P.frame.spec.style : null,
      system: P.vtx && P.vtx.spec ? P.vtx.spec.system : null,
      cells: P.battery && P.battery.spec ? P.battery.spec.cells : null,
    };
  }

  /* ── 빌드 표시: 스펙을 구조화된 배지로 자동 생성 ──────────────
     경쟁사(RotorBuilds)는 기체급을 본문에 손으로 적게 해서 검색·필터가 불가능하다.
     우리는 부품에서 계산하므로 공짜로 얻고, 그대로 필터 조건이 된다. */
  const STYLE_KO = { freestyle: '프리스타일', racing: '레이싱', longrange: '장거리', cinewhoop: '시네웁', toothpick: '투스픽', micro: '마이크로' };
  function buildBadges(s) {
    const out = [];
    if (s.frameSize) out.push({ t: `${s.frameSize}″`, k: 'size', v: s.frameSize });
    if (s.cells) out.push({ t: `${s.cells}S`, k: 'cells', v: s.cells });
    if (s.style) out.push({ t: STYLE_KO[s.style] || s.style, k: 'style', v: s.style });
    if (s.system) out.push({ t: sysKo(s.system), k: 'system', v: s.system });
    return out;
  }
  /* 조합 카드 — 홈·갤러리 공용 */
  function buildCard(b, { mine = false } = {}) {
    const s = buildSummary(b.parts);
    const href = mine ? `build.html?mine=${b.id}` : `build.html?id=${b.id}`;
    const status = b.errs != null ? b.errs : s.errs;
    return `<a class="card build-card" href="${href}">
      <div class="bc-top">
        <span class="b-cat">${esc(b.category || (mine ? (b.status === 'done' ? '완성' : '계획 중') : '조합'))}</span>
        ${status ? `<span class="badge crit">호환 ${status}건</span>`
          : s.warns ? `<span class="badge">⚠ 확인 ${s.warns}건</span>`
          : '<span class="badge good">✓ 전 항목 통과</span>'}
      </div>
      <h3>${esc(b.name)}</h3>
      <span class="tagline">${esc(b.tagline || b.note || '내가 저장한 조합')}</span>
      <div class="bc-badges">${buildBadges(s).map((x) => `<span class="bdg ${x.cls || ''}">${esc(x.t)}</span>`).join('')}</div>
      <div class="b-meta">
        <div>기체 비용<b>${fmt(s.airframe)}</b></div>
        <div>부품<b>${s.count}종</b></div>
        ${b.score ? `<div>점수<b class="score">${b.score.overall}</b></div>` : ''}
      </div>
    </a>`;
  }

  /* ── 이메일 수집 (디지털 상품 출시·뉴스레터) ──
     가격 추적·목표가 알림 기능은 제거했다. 여기 남은 것은 단순 이메일 수집뿐. */
  function openSignup(title, sub) {
    closeModal();
    const back = el(`<div class="modal-back" onclick="if(event.target===this)App.closeModal()">
      <div class="modal" style="max-width:420px">
        <div class="modal-head"><h3>📬 소식 받기</h3><button class="x" onclick="App.closeModal()">✕</button></div>
        <form class="email-form" id="signupForm">
          <p class="su-title"><strong>${esc(title)}</strong><br><span>${esc(sub || '준비되면 이메일로 알려드립니다.')}</span></p>
          <input type="email" name="email" placeholder="이메일 주소" required>
          <button class="btn primary big" type="submit">신청 (무료)</button>
          <span class="fine">주간 특가·신제품 뉴스레터가 함께 발송됩니다. 언제든 해지 가능. (데모 — 실제 발송 없음)</span>
        </form>
      </div>
    </div>`);
    document.body.appendChild(back);
    const form = back.querySelector('#signupForm');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submitEmail(form.email.value, title)
        .then(() => { closeModal(); toast('✅ 신청 완료 — 준비되면 알려드릴게요'); })
        .catch(() => toast('전송에 실패했습니다. 잠시 후 다시 시도해 주세요'));
    });
    form.querySelector('input[name=email]').focus();
  }

  /* 이메일 수집 — 엔드포인트가 설정돼 있으면 실제 전송, 없으면 로컬 저장 */
  function submitEmail(email, item) {
    const ep = CFG.newsletterEndpoint;
    if (ep) {
      return fetch(ep, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email, item: item || '', source: 'fpvpick' }),
      }).then((r) => { if (!r.ok) throw new Error('bad'); return true; });
    }
    const list = JSON.parse(localStorage.getItem('fpvpick_news') || '[]');
    list.push({ email, item: item || '', at: new Date().toISOString() });
    localStorage.setItem('fpvpick_news', JSON.stringify(list));
    return Promise.resolve(false); // false = 로컬 저장(데모)
  }
  function saveNewsletter(e) {
    e.preventDefault();
    const form = e.target;
    submitEmail(form.email.value)
      .then((sent) => { form.reset(); toast(sent ? '📬 뉴스레터 구독 완료!' : '📬 구독 신청 저장됨 (발송 설정 전 데모)'); })
      .catch(() => toast('전송에 실패했습니다. 잠시 후 다시 시도해 주세요'));
  }

  function kofi() {
    if (CFG.kofi) window.open(CFG.kofi, '_blank', 'noopener');
    else toast('☕ 후원 페이지 준비 중입니다 — 곧 열립니다');
  }

  /* ── 광고 슬롯 ──
     · adsenseClient + 슬롯 ID가 있으면: 실제 AdSense 광고 단위(<ins>)를 그리고 push까지 수행
     · adsenseClient만 있으면: 이 자리는 비움 — 자동 광고(head 스크립트)가 배치를 맡는다
     · 아무것도 없으면: 개발용 자리표시자 */
  function adSlot(type = 'infeed') {
    const client = CFG.adsenseClient;
    const slots = CFG.adsenseSlots || {};
    const slotId = type === 'side' ? slots.side : slots.infeed;
    if (client && slotId) {
      /* innerHTML로 삽입된 <ins>는 직접 push해야 채워진다 — 다음 틱에 아직 초기화 안 된 유닛만 push */
      setTimeout(() => {
        document.querySelectorAll('ins.adsbygoogle:not([data-fp-pushed])').forEach((el) => {
          el.setAttribute('data-fp-pushed', '1');
          try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { /* 차단기 등 — 무시 */ }
        });
      }, 0);
      return type === 'side'
        ? `<ins class="adsbygoogle" style="display:inline-block;width:300px;height:250px" data-ad-client="${esc(client)}" data-ad-slot="${esc(slotId)}"></ins>`
        : `<ins class="adsbygoogle" style="display:block" data-ad-client="${esc(client)}" data-ad-slot="${esc(slotId)}" data-ad-format="auto" data-ad-full-width-responsive="true"></ins>`;
    }
    if (client) return ''; // 자동 광고 모드 — 고정 자리는 슬롯 ID를 넣으면 활성화
    const size = type === 'side' ? '300×250 · 사이드바' : '반응형 · 인피드';
    return `<div class="ad-slot ${type === 'side' ? 'side' : ''}">
      <span class="ad-label">AD</span>
      <span>AdSense / Journey 광고 슬롯<br>${size}</span>
    </div>`;
  }

  /* ── 공통 셸(헤더/고지/푸터) ── */
  function shell(active) {
    /* 제휴 <a> 클릭 계측 — offerList·구매모달의 링크(data-store/data-pid)를 위임 처리.
       페이지당 1회만 등록. */
    if (!window.__fpAffBound) {
      window.__fpAffBound = true;
      document.addEventListener('click', (e) => {
        const a = e.target.closest && e.target.closest('a[data-store][data-pid]');
        if (a) trackAffClick(a.dataset.store, a.dataset.pid);
      });
    }
    /* 파비콘 — 스카이블루 라운드 배경에 "FP". 페이지마다 <head>에 넣지 않아도 여기서 1회 주입 */
    if (!document.querySelector('link[rel="icon"]')) {
      const favi = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="%230c84d6"/><text x="16" y="22" font-family="system-ui,sans-serif" font-size="15" font-weight="800" fill="%23fff" text-anchor="middle">FP</text></svg>';
      document.head.insertAdjacentHTML('beforeend', `<link rel="icon" href="data:image/svg+xml,${favi}">`);
    }
    const nav = [
      ['index.html', '홈', 'home'],
      ['builder.html', '조합 빌더', 'builder'],
      ['builds.html', '조합 갤러리', 'builds'],
      ['ranking.html', '부품 랭킹', 'ranking'],
      ['glossary.html', '용어 사전', 'glossary'],
      ['guide.html', '입문 가이드', 'guide'],
    ].map(([href, ko, key]) => `<a href="${href}" class="${active === key ? 'active' : ''}">${ko}</a>`).join('');

    document.body.insertAdjacentHTML('afterbegin', `
      <div class="disclosure">ⓘ <strong>파트너스 활동 고지:</strong> 이 페이지의 구매 링크는 제휴 링크이며, 링크를 통해 구매 시 사이트가 일정 수수료를 제공받습니다. 랭킹·평가는 수수료와 무관하게 산정됩니다.</div>
      <header class="site-header"><div class="wrap">
        <a class="logo" href="index.html"><span class="logo-badge">FPV</span><span class="logo-word">PICK</span></a>
        <nav class="main-nav">${nav}</nav>
        <div class="header-actions">
          ${sampleData ? '<span class="demo-chip">가격·후기 샘플</span>' : ''}
          <button class="icon-btn" id="themeToggle" onclick="App.toggleTheme()" aria-label="다크/라이트 모드 전환" title="다크/라이트 모드"></button>
          <button class="kofi-btn" onclick="App.kofi()">☕ 후원</button>
        </div>
      </div></header>
      <div class="toast-box" id="toastBox"></div>
    `);
    paintThemeToggle();

    document.body.insertAdjacentHTML('beforeend', `
      <footer class="site-footer"><div class="wrap">
        <div class="footer-grid">
          <div>
            <h4><span class="logo-badge" style="background:var(--cta);border-radius:5px;padding:1px 6px;font-size:11px">FPV</span> <span class="logo-word">FPVPICK</span></h4>
            <p>한국형 FPV 드론 부품 피커 — 조합 추천, 호환성 체크, 가격 추적, 실사용 후기를 한곳에서.</p>
            <h4 style="margin-top:16px">📬 주간 특가 뉴스레터</h4>
            <form class="newsletter" onsubmit="App.saveNewsletter(event)">
              <input type="email" name="email" placeholder="이메일 주소" required>
              <button type="submit">구독</button>
            </form>
          </div>
          <div>
            <h4>둘러보기</h4>
            <a href="builder.html">조합 빌더</a>
            <a href="builds.html">조합 갤러리</a>
            <a href="ranking.html">부품 랭킹</a>
            <a href="glossary.html">FPV 용어 사전</a>
            <a href="guide.html">한국 FPV 입문 가이드</a>
            <a href="#" onclick="App.kofi();return false">사이트 후원하기 ☕</a>
          </div>
          <div>
            <h4>정책</h4>
            <a href="#" onclick="App.policy('affiliate');return false">제휴 링크 공시</a>
            <a href="#" onclick="App.policy('ranking');return false">리뷰·랭킹 산정 기준</a>
            <a href="#" onclick="App.policy('privacy');return false">개인정보 처리방침</a>
          </div>
        </div>
        <div class="footer-fine">
          ${sampleData ? '⚠️ 현재 가격·후기 데이터는 <strong>샘플</strong>이며 실제와 다를 수 있습니다. 부품 스펙과 호환성 검사는 실제 규격을 따릅니다.<br>' : ''}
          제휴 안내: 알리익스프레스 어필리에이트, 쿠팡 파트너스 — 위 파트너스 활동으로 수수료를 제공받습니다. 구매자가 내는 가격은 동일합니다.
        </div>
      </div></footer>
    `);
    initGloss();
  }

  /* ── 다크/라이트 테마 ────────────────────────────────────────
     초기 적용은 각 HTML <head>의 인라인 스크립트가 담당(깜빡임 방지).
     여기서는 토글과 저장만 처리한다. */
  function currentTheme() { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
  function paintThemeToggle() {
    const b = document.getElementById('themeToggle');
    if (b) b.textContent = currentTheme() === 'dark' ? '☀️' : '🌙';
  }
  function toggleTheme() {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    if (next === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');
    try { localStorage.setItem('fpvpick_theme', next); } catch (e) {}
    paintThemeToggle();
  }

  /* ── 정책·안내 모달 ── */
  const POLICY = {
    affiliate: ['제휴 링크 공시', '<p>FPVPICK의 구매 버튼은 <b>제휴(어필리에이트) 링크</b>입니다. 링크를 통해 구매하시면 판매처가 사이트에 일정 수수료를 지급하며, <b>구매자가 내는 가격은 동일</b>합니다.</p><p>제휴 수수료율·수수료 발생 여부는 부품 <b>랭킹·평점·호환성 판정에 영향을 주지 않습니다.</b> 순위 산정 방식은 "리뷰·랭킹 산정 기준"에 전부 공개되어 있습니다.</p>'],
    ranking: ['리뷰·랭킹 산정 기준', '<p>부품 순위(FPVPICK 점수)는 아래 세 가지를 더해 산정합니다.</p><ul><li><b>알리익스프레스 실판매량</b> — 연결된 판매처 오퍼의 실제 판매 수(로그 스케일)로, 가장 큰 가점입니다.</li><li><b>평점 × 리뷰 수 가중 평균</b>(베이지안) — 판매량 데이터가 없는 부품의 보조 지표입니다.</li><li><b>DJI 브랜드 노출 가점</b> — 국내 수요·정품 유통 안정성을 반영한 운영상의 고정 가점(+18점)입니다. 제휴 수수료와는 무관하며, DJI 제품은 알리 제휴 링크 없이 정품몰로 연결됩니다.</li></ul><p>후기는 전문 리뷰 사이트의 공개 글을 <b>원문 링크와 함께</b> 한 줄 요약으로 소개하며, 본문을 복제하지 않습니다.</p>'],
    privacy: ['개인정보 처리방침', '<p>이 데모 사이트는 회원가입이 없으며, 입력하신 이메일(뉴스레터·출시 소식)과 저장한 빌드는 <b>브라우저 로컬 저장소에만</b> 보관됩니다. 서버로 전송되지 않습니다.</p><p>정식 서비스 시에는 이메일 수집·발송에 대한 별도 동의와 처리방침이 고지됩니다.</p>'],
  };
  function policy(key) {
    const p = POLICY[key];
    if (p) infoModal(p[0], p[1]);
  }
  function infoModal(title, html) {
    closeModal();
    document.body.appendChild(el(`<div class="modal-back" onclick="if(event.target===this)App.closeModal()">
      <div class="modal" style="max-width:480px">
        <div class="modal-head"><h3>${esc(title)}</h3><button class="x" onclick="App.closeModal()">✕</button></div>
        <div class="info-body">${html}</div>
      </div>
    </div>`));
  }

  /* ── 용어 툴팁 ────────────────────────────────────────────────
     term(key, label): 점선 밑줄이 그어진 용어를 만든다. label 생략 시 사전의 이름을 씀.
     initGloss(): 페이지당 1회, 위임 방식으로 hover/tap 툴팁을 붙인다(동적 콘텐츠도 자동 적용). */
  function term(key, label) {
    const g = GLOSSARY[key];
    if (!g) return esc(label || key);
    return `<span class="gloss" tabindex="0" data-gloss="${key}">${esc(label || g[0])}</span>`;
  }
  let glossReady = false;
  function initGloss() {
    if (glossReady) return;
    glossReady = true;
    const tip = el('<div class="gloss-tip" role="tooltip" aria-hidden="true"></div>');
    document.body.appendChild(tip);
    let hideT = null;

    const show = (elm) => {
      const g = GLOSSARY[elm.getAttribute('data-gloss')];
      if (!g) return;
      clearTimeout(hideT);
      tip.innerHTML = `<b>${esc(g[0])}</b><span>${esc(g[1])}</span>`;
      tip.classList.add('on');
      tip.setAttribute('aria-hidden', 'false');
      const r = elm.getBoundingClientRect();
      const tw = Math.min(300, window.innerWidth - 24);
      tip.style.width = tw + 'px';
      let left = r.left + r.width / 2 - tw / 2 + window.scrollX;
      left = Math.max(12 + window.scrollX, Math.min(left, window.scrollX + window.innerWidth - tw - 12));
      tip.style.left = left + 'px';
      /* 기본은 위쪽, 공간 없으면 아래쪽 */
      const th = tip.offsetHeight;
      const above = r.top - th - 10;
      tip.style.top = (above > 8 ? r.top + window.scrollY - th - 10 : r.bottom + window.scrollY + 10) + 'px';
    };
    const hide = () => { hideT = setTimeout(() => { tip.classList.remove('on'); tip.setAttribute('aria-hidden', 'true'); }, 80); };

    document.addEventListener('mouseover', (e) => { const t = e.target.closest('[data-gloss]'); if (t) show(t); });
    document.addEventListener('mouseout', (e) => { if (e.target.closest('[data-gloss]')) hide(); });
    document.addEventListener('focusin', (e) => { const t = e.target.closest('[data-gloss]'); if (t) show(t); });
    document.addEventListener('focusout', (e) => { if (e.target.closest('[data-gloss]')) hide(); });
    /* 터치/클릭 토글 */
    document.addEventListener('click', (e) => {
      const t = e.target.closest('[data-gloss]');
      if (t) { e.preventDefault(); tip.classList.contains('on') ? hide() : show(t); }
      else if (!e.target.closest('.gloss-tip')) hide();
    });
    window.addEventListener('scroll', () => tip.classList.remove('on'), { passive: true });
  }

  /* ── 유틸 ── */
  function toast(msg) {
    const box = document.getElementById('toastBox');
    const t = el(`<div class="toast">${msg}</div>`);
    box.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }
  function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  /* href에 들어가는 외부 URL 방어 — esc는 텍스트용이라 javascript: 스킴을 못 막는다.
     데이터 파일이 오염돼도 클릭 한 번으로 스크립트가 돌지 않게 http(s)만 통과시킨다. */
  function safeUrl(u) { return /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : ''; }
  function incr(key) { try { const n = (parseInt(localStorage.getItem(key) || '0', 10) + 1); localStorage.setItem(key, String(n)); return n; } catch (e) { return 0; } }
  function closeModal() { document.querySelectorAll('.modal-back').forEach((m) => m.remove()); }

  function specLine(part) {
    const s = part.spec || {};
    switch (part.category) {
      case 'motor': return `${s.stator || ''} ${s.kv || ''}KV · ${s.cells_min}-${s.cells_max}S · ${s.mount}`;
      case 'fc': return `${s.mcu || ''} · ${s.mount}${s.integrated_esc ? ' · ESC 내장' : ''}`;
      case 'esc': return `${s.current_a}A · ${s.cells_min}-${s.cells_max}S · ${s.mount}`;
      case 'rx': return `${s.protocol || ''}`;
      case 'radio': return `${(s.protocols || []).join('/')}${s.module_bay ? ' · 모듈 베이 있음' : ' · 내장 전용'}`;
      case 'frame': return `${s.size_inch}″ · ${s.style} · 스택 ${(s.stack_mounts || []).join('/')}`;
      case 'vtx': return `${sysKo(s.system)} · 최대 ${s.power_mw_max}mW`;
      case 'battery': return `${s.cells}S ${s.mah}mAh · ${s.connector}`;
      case 'prop': return `${s.size_inch}″ ${s.blades}엽`;
      case 'goggles': return `${sysKo(s.system)} 전용`;
      default: return '';
    }
  }
  const sysKo = (s) => ({ analog: '아날로그', dji: 'DJI 디지털', walksnail: 'Walksnail', hdzero: 'HDZero' }[s] || s || '');

  /* ── 부품 스키마 ───────────────────────────────────────────────
     카테고리별로 "검사에 반드시 필요한 필드(req)"와 "있으면 더 정확해지는 필드(opt)"를 선언한다.
     부품을 추가할 때 이 표만 지키면 검사기가 오작동하지 않는다.
     새 카테고리를 만들 때는 CATEGORIES와 여기 둘 다 추가할 것. */
  const MOUNTS = ['30.5x30.5', '25.5x25.5', '20x20', '16x16', '12x12', '9x9', 'whoop'];
  const SYSTEMS = ['analog', 'dji', 'walksnail', 'hdzero'];
  const SCHEMA = {
    motor:   { req: ['stator', 'kv', 'mount', 'cells_min', 'cells_max', 'prop_inch'], num: ['kv', 'cells_min', 'cells_max', 'prop_inch'], enum: { mount: MOUNTS } },
    fc:      { req: ['mcu', 'mount', 'uarts', 'cells_min', 'cells_max', 'integrated_esc'], num: ['uarts', 'cells_min', 'cells_max', 'esc_current_a'], bool: ['integrated_esc'], opt: ['esc_current_a'], enum: { mount: MOUNTS } },
    esc:     { req: ['current_a', 'mount', 'cells_min', 'cells_max', 'firmware'], num: ['current_a', 'cells_min', 'cells_max'], enum: { mount: MOUNTS, firmware: ['BLHeli_S', 'BLHeli_32', 'AM32'] } },
    rx:      { req: ['protocol'], bool: ['telemetry'], opt: ['telemetry'] },
    radio:   { req: ['protocols', 'module_bay'], arr: ['protocols'], bool: ['module_bay'], num: ['channels'], opt: ['gimbal', 'channels'] },
    frame:   { req: ['size_inch', 'stack_mounts', 'motor_mount', 'style'], num: ['size_inch'], arr: ['stack_mounts'], enum: { motor_mount: MOUNTS, style: ['freestyle', 'racing', 'longrange', 'cinewhoop', 'toothpick', 'micro'] } },
    vtx:     { req: ['system', 'power_mw_max', 'mount', 'cells_min', 'cells_max'], num: ['power_mw_max', 'cells_min', 'cells_max'], enum: { system: SYSTEMS, mount: MOUNTS } },
    goggles: { req: ['system'], enum: { system: SYSTEMS } },
    battery: { req: ['cells', 'mah', 'connector'], num: ['cells', 'mah'], enum: { connector: ['XT60', 'XT30', 'BT2.0', 'A30', 'XT90'] } },
    prop:    { req: ['size_inch', 'blades'], num: ['size_inch', 'blades'] },
  };
  const BASE_REQ = ['id', 'category', 'name', 'brand', 'spec', 'price'];

  /* 스펙 필드 한글 라벨 — 부품 상세·추가 도구 공용 */
  const SPEC_KO = {
    stator: '스테이터', kv: 'KV', mount: '마운트', cells_min: '최소 셀', cells_max: '최대 셀', prop_inch: '권장 프롭(인치)',
    mcu: 'MCU', uarts: 'UART 개수', integrated_esc: 'ESC 내장(AIO)', esc_current_a: '내장 ESC 정격(A)',
    current_a: '정격 전류(A)', firmware: '펌웨어', protocol: '프로토콜', telemetry: '텔레메트리',
    protocols: '지원 프로토콜', module_bay: '외장 모듈 베이', gimbal: '짐벌', channels: '채널 수',
    size_inch: '사이즈(인치)', stack_mounts: '스택 마운트', motor_mount: '모터 마운트', style: '용도',
    system: '영상 시스템', power_mw_max: '최대 출력(mW)',
    cells: '셀 수', mah: '용량(mAh)', connector: '커넥터', blades: '블레이드 수',
  };

  /* 부품 1개 검증 — 문제 목록을 돌려준다 (빈 배열이면 정상) */
  function validatePart(p, allIds) {
    const out = [];
    const at = (p && p.id) || '(id 없음)';
    /* 문자열 필수 항목은 빈 문자열·공백도 '누락'으로 본다 (admin이 빈 값에 합격을 주면 안 됨) */
    const missing = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
    for (const f of BASE_REQ) if (missing(p[f])) out.push(`${at}: 필수 항목 '${f}' 누락`);
    /* id는 URL·인라인 핸들러·CSS 셀렉터에 그대로 들어가므로 슬러그 문자만 허용 (따옴표 등이 섞이면 조용히 깨짐) */
    if (p.id && !/^[A-Za-z0-9._-]+$/.test(p.id)) out.push(`${at}: id는 영문·숫자·하이픈(-)·점(.)·밑줄(_)만 허용`);
    if (p.weight_g != null && (typeof p.weight_g !== 'number' || !(p.weight_g > 0))) out.push(`${at}: weight_g는 0보다 큰 숫자여야 함`);
    if (p.rating != null && (typeof p.rating !== 'number' || p.rating < 0 || p.rating > 5)) out.push(`${at}: rating은 0~5 숫자여야 함`);
    if (p.rating_count != null && (typeof p.rating_count !== 'number' || p.rating_count < 0)) out.push(`${at}: rating_count는 0 이상 숫자여야 함`);
    if (!p.category) return out;
    const s = SCHEMA[p.category];
    if (!s) { out.push(`${at}: 알 수 없는 카테고리 '${p.category}' — SCHEMA에 정의를 추가하세요`); return out; }
    if (!p.spec) return out;
    for (const f of s.req) if (p.spec[f] === undefined || p.spec[f] === null) out.push(`${at}: spec.${f} 누락 (${p.category} 필수)`);
    for (const f of s.num || []) if (p.spec[f] != null && typeof p.spec[f] !== 'number') out.push(`${at}: spec.${f}는 숫자여야 함 (현재 ${JSON.stringify(p.spec[f])})`);
    for (const f of s.arr || []) if (p.spec[f] != null && !Array.isArray(p.spec[f])) out.push(`${at}: spec.${f}는 배열이어야 함`);
    for (const f of s.bool || []) if (p.spec[f] != null && typeof p.spec[f] !== 'boolean') out.push(`${at}: spec.${f}는 true/false여야 함`);
    for (const [f, vals] of Object.entries(s.enum || {})) {
      if (p.spec[f] != null && !vals.includes(p.spec[f])) out.push(`${at}: spec.${f}='${p.spec[f]}'는 허용값(${vals.join('/')}) 밖`);
    }
    if (p.spec.cells_min != null && p.spec.cells_max != null && p.spec.cells_min > p.spec.cells_max) out.push(`${at}: cells_min이 cells_max보다 큼`);
    if (p.price && !Object.values(p.price).some((v) => typeof v === 'number')) out.push(`${at}: price에 숫자 가격이 하나도 없음`);
    if (allIds && allIds.filter((x) => x === p.id).length > 1) out.push(`${at}: id 중복`);
    return out;
  }

  /* 부품 전체 검증 */
  function validateParts(parts) {
    const ids = parts.map((p) => p.id);
    return parts.flatMap((p) => validatePart(p, ids));
  }

  /* ── 호환성 엔진 (빌더/홈 데모 공용) ──
     P = { motor, fc, esc, rx, radio, frame, vtx, battery, prop, goggles } — 선택된 것만 넘기면 됨
     레벨: err(안 맞음) / warn(위험·확인 필요) / tip(동작하지만 애매) / ok

     ※ 모든 규칙은 필요한 필드가 실제로 있을 때만 돈다(has 가드).
       필드가 없으면 "통과"시키지 않고 건너뛴 뒤 마지막에 모아서 알린다 —
       데이터가 부족한 부품을 넣어도 잘못된 합격 판정이 나오지 않게 하기 위함. */
  function compatCheck(P) {
    const res = [];
    const ok = (m) => res.push({ lv: 'ok', m });
    const warn = (m) => res.push({ lv: 'warn', m });
    const err = (m) => res.push({ lv: 'err', m });
    const tip = (m) => res.push({ lv: 'tip', m });

    /* 필드 존재 가드 */
    const skipped = [];
    const has = (p, ...fs) => !!p && !!p.spec && fs.every((f) => p.spec[f] !== undefined && p.spec[f] !== null);
    /* 규칙 실행: 필요한 부품·필드가 모두 있으면 fn 실행, 하나라도 없으면 건너뛰고 기록 */
    const rule = (label, need, fn) => {
      const parts = need.map(([cat]) => P[cat]);
      if (parts.some((p) => !p)) return;                    // 아직 선택 안 함 — 조용히 넘어감
      const lack = need.filter(([cat, ...fs]) => !has(P[cat], ...fs));
      if (lack.length) {
        for (const [cat, ...fs] of lack) {
          const miss = fs.filter((f) => !has(P[cat], f));
          skipped.push(`${CATEGORIES[cat] ? CATEGORIES[cat].ko : cat}(${P[cat].name}) ${miss.join('·')} 정보 없음 → ${label} 검사 건너뜀`);
        }
        return;
      }
      fn();
    };

    /* 조합의 기준값 — 선택 안 된 항목은 다른 부품에서 추정 */
    const cells = has(P.battery, 'cells') ? P.battery.spec.cells
      : has(P.motor, 'cells_max') ? P.motor.spec.cells_max : null;
    const propIn = has(P.prop, 'size_inch') ? P.prop.spec.size_inch
      : has(P.frame, 'size_inch') ? P.frame.spec.size_inch
      : has(P.motor, 'prop_inch') ? P.motor.spec.prop_inch : null;
    /* 4in1 ESC 채널당(=모터 1개당) 요구 전류 추정.
       큰 프롭은 낮은 KV로 도는 만큼 전류가 선형으로 늘지 않아, 계수를 낮추고 기본값을 더한다.
       (5″6S≈43A, 7″6S≈53A 수준 — 대략치일 뿐 정밀 계산이 아님) */
    const needA = (propIn && cells) ? Math.round(propIn * cells * 1.2 + 3) : null;
    const sizeKo = () => [propIn ? propIn + '″' : null, cells ? cells + 'S' : null].filter(Boolean).join('/') || '이 구성';

    /* ── 모터 ↔ 프레임 체급: 마운트가 같아도 설계 프롭이 다르면 엉뚱한 조합 ── */
    rule('모터 체급', [['motor', 'prop_inch'], ['frame', 'size_inch']], () => {
      const mp = P.motor.spec.prop_inch, fs = P.frame.spec.size_inch;
      if (mp > fs + 0.6) {
        warn(`${P.motor.spec.stator} ${P.motor.spec.kv}KV는 ${mp}″급 모터 — ${fs}″ 프레임엔 과대(무게·프롭 간섭). ${fs}″용은 더 높은 KV를 고르세요`);
      } else if (mp < fs - 0.6) {
        warn(`${P.motor.spec.stator} ${P.motor.spec.kv}KV는 ${mp}″급 모터 — ${fs}″ 프레임엔 추력 부족`);
      } else if (has(P.motor, 'kv') && cells && fs >= 4) {
        /* 체급이 맞으면 KV가 셀 수에 적정한지까지 본다 (KV × 프롭 × 셀 ≈ 55000).
           4인치 미만은 빌드 성향에 따라 KV 편차가 너무 커서 판정하지 않는다 */
        const target = 55000 / (fs * cells);
        const r = P.motor.spec.kv / target;
        if (r > 1.3) tip(`${P.motor.spec.kv}KV는 ${fs}″/${cells}S에 다소 높음 — 과회전·발열 우려 (이 체급 권장 ${Math.round(target / 50) * 50}KV 내외)`);
        else if (r < 0.75) tip(`${P.motor.spec.kv}KV는 ${fs}″/${cells}S에 다소 낮음 — 펀치력 부족 (이 체급 권장 ${Math.round(target / 50) * 50}KV 내외)`);
        else ok(`모터 체급 적정 — ${fs}″/${cells}S에 ${P.motor.spec.kv}KV`);
      }
    });

    /* ── 수신기 ↔ 조종기 프로토콜 ── */
    rule('조종기↔수신기', [['rx', 'protocol'], ['radio', 'protocols', 'module_bay']], () => {
      const rp = P.rx.spec.protocol;
      const list = P.radio.spec.protocols;
      if (list.includes(rp)) ok(`조종기 ↔ 수신기 프로토콜 일치 (${rp})`);
      else if (P.radio.spec.module_bay) warn(`조종기 내장 프로토콜(${list.join('/')})과 수신기(${rp})가 다름 — 외장 모듈을 따로 사야 바인딩됩니다`);
      else err(`조종기(${list.join('/')})와 수신기(${rp}) 프로토콜 불일치 — 모듈 베이가 없어 바인딩 불가`);
    });
    if (P.rx && !P.radio && has(P.rx, 'protocol')) {
      tip(`조종기를 선택하면 ${P.rx.spec.protocol} 바인딩 가능 여부까지 확인해 드립니다`);
    }

    rule('FC 마운트', [['frame', 'stack_mounts'], ['fc', 'mount']], () => {
      P.frame.spec.stack_mounts.includes(P.fc.spec.mount)
        ? ok(`FC 마운트 ${P.fc.spec.mount} ↔ 프레임 스택 호환`)
        : err(`FC 마운트(${P.fc.spec.mount})가 프레임 스택(${P.frame.spec.stack_mounts.join('/')})과 맞지 않음`);
    });
    /* AIO 여부는 integrated_esc 필드로 판단 — 필드가 없으면 단정하지 않고 건너뛴다 */
    if (P.fc && !has(P.fc, 'integrated_esc')) {
      if (P.fc.spec) skipped.push(`FC(${P.fc.name}) integrated_esc 정보 없음 → AIO/ESC 관련 검사 건너뜀`);
    } else if (P.fc && P.fc.spec.integrated_esc) {
      P.esc ? warn('FC에 ESC가 내장되어 있어 별도 ESC가 불필요합니다') : ok('AIO FC — 별도 ESC 불필요');
      /* AIO 내장 ESC 용량이 이 체급을 감당하는지 — 정격 필드가 없으면 건너뛰고 알린다 */
      if (needA) {
        if (has(P.fc, 'esc_current_a')) {
          const aioA = P.fc.spec.esc_current_a;
          if (aioA < needA) warn(`AIO 내장 ESC ${aioA}A — ${sizeKo()} 구성엔 부족합니다 (권장 ${needA}A 이상). 풀스로틀에서 ESC가 탈 수 있어요`);
          else ok(`AIO 내장 ESC ${aioA}A ↔ ${sizeKo()} 요구치(약 ${needA}A) 충족`);
        } else {
          skipped.push(`FC(${P.fc.name}) 내장 ESC 정격(esc_current_a) 정보 없음 → 전류 여유 검사 건너뜀`);
        }
      }
    } else if (P.fc) {
      rule('ESC 마운트', [['esc', 'mount'], ['frame', 'stack_mounts']], () => {
        P.frame.spec.stack_mounts.includes(P.esc.spec.mount)
          ? ok(`ESC 마운트 ${P.esc.spec.mount} ↔ 프레임 스택 호환`)
          : err(`ESC 마운트(${P.esc.spec.mount})가 프레임 스택과 맞지 않음`);
      });
    } else {
      rule('ESC 마운트', [['esc', 'mount'], ['frame', 'stack_mounts']], () => {
        P.frame.spec.stack_mounts.includes(P.esc.spec.mount)
          ? ok(`ESC 마운트 ${P.esc.spec.mount} ↔ 프레임 스택 호환`)
          : err(`ESC 마운트(${P.esc.spec.mount})가 프레임 스택과 맞지 않음`);
      });
    }

    /* ── ESC 전류 여유 · 펌웨어 ── */
    if (needA) {
      rule('ESC 전류', [['esc', 'current_a']], () => {
        const a = P.esc.spec.current_a;
        if (a < needA) warn(`ESC ${a}A — ${sizeKo()}엔 전류 여유가 부족합니다 (권장 ${needA}A 이상)`);
        else if (a > needA * 2.6) tip(`ESC ${a}A는 ${sizeKo()}에 과사양 — 무게·가격만 손해입니다 (${needA}A급이면 충분)`);
        else ok(`ESC ${a}A ↔ ${sizeKo()} 요구치(약 ${needA}A) 충족`);
      });
    }
    if (has(P.esc, 'firmware') && P.esc.spec.firmware === 'BLHeli_S' && cells >= 6) {
      tip('BLHeli_S는 양방향 DShot(RPM 필터) 지원이 제한적 — 6S 고성능 세팅이면 BLHeli_32/AM32가 낫습니다');
    }

    /* ── FC 여유도: UART · MCU 체급 ── */
    if (has(P.fc, 'uarts')) {
      const needU = (P.rx ? 1 : 0) + (P.vtx ? 1 : 0);
      if (needU >= 2 && P.fc.spec.uarts <= 2) {
        tip(`FC UART ${P.fc.spec.uarts}개 — 수신기+VTX를 물리면 여유가 없습니다 (GPS·LED 확장 어려움)`);
      }
    }
    if (has(P.fc, 'mcu') && P.fc.spec.mcu === 'F411' && ((cells && cells >= 6) || (propIn && propIn >= 5))) {
      tip(`F411은 연산 여유가 적은 입문용 MCU — ${sizeKo()} 고성능 세팅엔 F405 이상이 무난합니다`);
    }
    rule('모터 마운트', [['motor', 'mount'], ['frame', 'motor_mount']], () => {
      P.motor.spec.mount === P.frame.spec.motor_mount
        ? ok(`모터 마운트 ${P.motor.spec.mount} ↔ 프레임 호환`)
        : err(`모터 마운트(${P.motor.spec.mount}) ≠ 프레임 모터홀(${P.frame.spec.motor_mount})`);
    });
    rule('프롭 크기', [['prop', 'size_inch'], ['frame', 'size_inch']], () => {
      P.prop.spec.size_inch <= P.frame.spec.size_inch + 0.15
        ? ok(`프롭 ${P.prop.spec.size_inch}″ ↔ ${P.frame.spec.size_inch}″ 프레임 장착 가능`)
        : err(`프롭(${P.prop.spec.size_inch}″)이 프레임(${P.frame.spec.size_inch}″)보다 큼`);
    });
    rule('프롭↔모터', [['prop', 'size_inch'], ['motor', 'prop_inch']], () => {
      if (P.prop.spec.size_inch > P.motor.spec.prop_inch + 0.15) {
        warn(`프롭(${P.prop.spec.size_inch}″)이 모터 권장(${P.motor.spec.prop_inch}″)보다 큼 — 발열 주의`);
      }
    });
    if (has(P.battery, 'cells')) {
      const c = P.battery.spec.cells;
      for (const cat of ['motor', 'esc', 'fc', 'vtx']) {
        const part = P[cat];
        if (!part) continue;
        if (!has(part, 'cells_min', 'cells_max')) {
          if (part.spec) skipped.push(`${CATEGORIES[cat].ko}(${part.name}) 셀 수 지원 범위 정보 없음 → 배터리 전압 검사 건너뜀`);
          continue;
        }
        const lo = part.spec.cells_min, hi = part.spec.cells_max;
        if (c >= lo && c <= hi) { ok(`배터리 ${c}S ↔ ${CATEGORIES[cat].ko} 지원 범위(${lo}-${hi}S)`); continue; }
        /* VTX는 전압이 안 맞으면 전원 자체가 안 들어가므로 이유를 분명히 적는다 */
        err(cat === 'vtx'
          ? `배터리 ${c}S로는 ${part.name}에 전원이 안 들어갑니다 — 이 VTX는 ${lo}-${hi}S 전용`
          : `배터리 ${c}S가 ${CATEGORIES[cat].ko} 지원 범위(${lo}-${hi}S)를 벗어남`);
      }
      /* 커넥터 용량 — 커넥터는 모터 1개가 아니라 팩 전체 전류를 받으므로 needA(모터당)로 보면 안 된다.
         기체 체급으로 판단: XT30은 3인치급까지, 5인치나 6S 이상은 XT60이 필요하다. */
      const conn = has(P.battery, 'connector') ? P.battery.spec.connector : null;
      const heavyPack = (propIn && propIn >= 5) || c >= 6;
      if (conn === 'XT30' && heavyPack) {
        warn(`배터리 커넥터 XT30 — ${sizeKo()} 기체는 팩 전체 전류가 XT30(연속 30A급)을 넘습니다. XT60 권장 (비행 중 발열·용융 위험)`);
      } else if (conn === 'XT30') {
        ok(`커넥터 XT30 ↔ ${sizeKo()} 소형 기체엔 충분`);
      } else if (conn) {
        ok(`커넥터 ${conn} ↔ ${sizeKo()} 전류 감당 가능`);
      }
    }
    /* ── 영상 시스템: 디지털은 브랜드 잠금, 아날로그만 브랜드 무관 ── */
    rule('영상 시스템', [['vtx', 'system'], ['goggles', 'system']], () => {
      const vs = P.vtx.spec.system, gs = P.goggles.spec.system;
      if (vs === gs) {
        vs === 'analog'
          ? ok(`영상 시스템 일치 (아날로그) — 아날로그는 브랜드가 달라도 호환됩니다`)
          : ok(`영상 시스템 일치 (${sysKo(vs)}) — ${P.vtx.brand} ↔ ${P.goggles.brand}`);
      } else {
        err(`VTX ${P.vtx.brand}(${sysKo(vs)})와 고글 ${P.goggles.brand}(${sysKo(gs)})는 서로 다른 영상 시스템 — 영상이 아예 안 나옵니다. 디지털은 같은 브랜드끼리만 됩니다`);
      }
    });
    if (P.vtx && !P.goggles && has(P.vtx, 'system') && P.vtx.spec.system !== 'analog') {
      tip(`${sysKo(P.vtx.spec.system)} VTX는 ${P.vtx.brand} 고글 전용 — 고글까지 골라야 실제로 볼 수 있습니다`);
    }
    /* 카메라 안내 — 아날로그·HDZero는 별도 FPV 카메라가 필요하고, DJI·Walksnail은 에어유닛에 내장.
       (아직 카메라를 부품 카테고리로 다루지 않으므로, 초보자가 빠뜨리지 않게 알려만 준다) */
    if (has(P.vtx, 'system')) {
      if (P.vtx.spec.system === 'analog' || P.vtx.spec.system === 'hdzero') {
        tip(`${sysKo(P.vtx.spec.system)} 영상은 별도 FPV 카메라가 필요합니다 (VTX에 카메라가 포함되지 않음)`);
      }
    }

    /* ── VTX 장착 — 아날로그 VTX만 스택에 쌓는다. 디지털 에어유닛은 원래 별도 장착 ── */
    if (has(P.vtx, 'system', 'mount') && has(P.frame, 'stack_mounts') && P.vtx.spec.system === 'analog' && P.frame.spec.stack_mounts.length) {
      if (!P.frame.spec.stack_mounts.includes(P.vtx.spec.mount)) {
        tip(`VTX 마운트(${P.vtx.spec.mount})가 프레임 스택(${P.frame.spec.stack_mounts.join('/')})과 달라 스택에 못 쌓습니다 — 별도 고정 필요`);
      }
    }

    /* 데이터가 없어 건너뛴 검사는 합격으로 처리하지 않고 그대로 알린다 */
    if (skipped.length) {
      tip(`데이터가 부족해 ${skipped.length}개 검사를 건너뛰었습니다 — ${skipped.join(' / ')}`);
    }
    /* 필수 부품 누락 — 부품 간 규칙이 전부 통과해도 기체가 안 뜨는 구성이면 '통과'로 끝내면 안 된다.
       FC가 ESC 내장(AIO)이면 별도 ESC는 없어도 된다. */
    {
      const CORE = [['frame', '프레임'], ['motor', '모터'], ['fc', 'FC'], ['esc', 'ESC'], ['rx', '수신기'], ['vtx', 'VTX'], ['battery', '배터리'], ['prop', '프롭']];
      const chosen = Object.keys(P).filter((c) => P[c]);
      if (chosen.length) {
        const aio = has(P.fc, 'integrated_esc') && P.fc.spec.integrated_esc;
        const missing = CORE.filter(([c]) => !P[c] && !(c === 'esc' && aio)).map(([, ko]) => ko);
        /* code:'missing' — 홈 미리보기·빌더 픽커처럼 '일부러 부분 조합'을 보여주는 화면이 걸러낼 수 있게 표식을 남긴다 */
        if (missing.length) res.push({ lv: 'warn', code: 'missing', m: `아직 없는 필수 부품: ${missing.join(', ')} — 채워야 완성 기체입니다` });
      }
    }
    if (!res.length) res.push({ lv: 'warn', m: '부품을 선택하면 호환성을 검사합니다' });
    return res;
  }

  /* ── 부품 카드 (홈/랭킹 공용) ── */
  /* 부품 사진 영역 — 우선순위: part.image(직접 지정) → img/<id>.jpg(자동) → 플레이스홀더.
     즉 `img/` 폴더에 부품 id와 같은 이름의 .jpg만 넣으면 JSON 편집 없이 사진이 뜬다.
     파일이 없으면 onerror가 자동으로 "사진 준비 중"으로 대체(깨지지 않음). */
  function partImage(part, cls = '') {
    const ico = CATEGORIES[part.category] ? CATEGORIES[part.category].ico : '📦';
    const src = part.image || ('img/' + part.id + '.jpg');
    /* 플레이스홀더(아이콘+문구)를 바닥에 깔고, 그 위에 사진을 절대배치로 덮는다.
       사진이 뜨면 불투명하게 가려지고, 파일이 없으면 onerror가 img만 제거 → 플레이스홀더가 드러난다.
       (onload에 의존하지 않아 어떤 로딩 타이밍에도 안전) */
    return `<div class="part-img has-ph ${cls}">
      <span class="ph-ico">${ico}</span><span class="ph-txt">사진 준비 중</span>
      <img src="${esc(src)}" alt="${esc(part.name)}" loading="lazy" onerror="this.remove()"></div>`;
  }

  function partCard(part, { drop = null } = {}) {
    const best = minPrice(part);
    return `<a class="card part-card" href="part.html?id=${part.id}">
      ${partImage(part)}
      <span class="cat">${CATEGORIES[part.category].ico} ${CATEGORIES[part.category].ko}</span>
      <h3>${esc(part.name)}</h3>
      <span class="brand">${esc(part.brand)} · ${esc(specLine(part))}</span>
      ${stars(part.rating, part.rating_count)}
      <div class="price-row">
        <span class="p">${best ? fmt(best.price) : '—'}</span>
        <span class="store">${best && STORES[best.store] ? STORES[best.store].ko + ' 최저' : ''}</span>
        ${drop ? `<span class="drop">▼ ${drop}%</span>` : ''}
      </div>
    </a>`;
  }

  /* ── 가격 히스토리 (시드 기반 데모 데이터) ── */
  function seededHistory(part, days = 90) {
    let h = 2166136261;
    for (const c of part.id) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    const rand = () => { h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
    const cur = (minPrice(part) || { price: 50000 }).price;
    const pts = []; let v = cur * (1 + 0.06 + rand() * 0.08);
    for (let i = 0; i < days; i++) {
      v += (cur * (1 + 0.04) - v) * 0.05 + (rand() - 0.5) * cur * 0.035;
      if (rand() < 0.045) v = Math.max(cur * 0.86, v - cur * (0.05 + rand() * 0.08)); // 세일 이벤트
      pts.push(Math.round(Math.max(cur * 0.82, v)));
    }
    pts[days - 1] = cur;
    return pts;
  }

  /* 단일 시리즈 라인 차트 — 라이트 팔레트(#1794e2 on #ffffff), 크로스헤어+툴팁 */
  function renderPriceChart(container, part) {
    /* 실측 가격 히스토리(part.price_history: 과거→현재 일별 숫자 배열)가 있으면 그걸 쓰고,
       없으면 시드 기반 데모 곡선. 저점 구매 버튼은 실측 데이터가 있을 때만 나온다. */
    const realPts = Array.isArray(part.price_history) ? part.price_history.filter((v) => typeof v === 'number') : [];
    const realHistory = realPts.length >= 2;
    const pts = realHistory ? realPts.slice(-90) : seededHistory(part);
    const W = 640, H = 220, P = { t: 14, r: 12, b: 24, l: 56 };
    const min = Math.min(...pts), max = Math.max(...pts);
    const span = Math.max(max - min, 1);
    const x = (i) => P.l + (i / (pts.length - 1)) * (W - P.l - P.r);
    const y = (v) => P.t + (1 - (v - min + span * 0.08) / (span * 1.16)) * (H - P.t - P.b);
    const path = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    const lowI = pts.indexOf(min);
    const gridY = [min, (min + max) / 2, max];
    const today = new Date();
    const dateOf = (i) => { const d = new Date(today); d.setDate(d.getDate() - (pts.length - 1 - i)); return `${d.getMonth() + 1}/${d.getDate()}`; };

    container.innerHTML = `<div class="chart-wrap">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(part.name)} 최근 90일 가격 추이">
        <rect width="${W}" height="${H}" fill="var(--surface)" stroke="var(--line)" rx="10"/>
        ${gridY.map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--grid)" stroke-width="1"/>
          <text x="${P.l - 8}" y="${y(v) + 4}" fill="var(--muted)" font-size="11" text-anchor="end" font-family="system-ui">₩${Math.round(v / 100) * 100 >= 10000 ? (v / 10000).toFixed(1) + '만' : Math.round(v).toLocaleString()}</text>`).join('')}
        <text x="${P.l}" y="${H - 6}" fill="var(--muted)" font-size="11" font-family="system-ui">90일 전</text>
        <text x="${W - P.r}" y="${H - 6}" fill="var(--muted)" font-size="11" text-anchor="end" font-family="system-ui">오늘</text>
        <path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="${x(lowI)}" cy="${y(min)}" r="4.5" fill="var(--good)" stroke="var(--surface)" stroke-width="2"/>
        <line id="ch-x" x1="0" x2="0" y1="${P.t}" y2="${H - P.b}" stroke="var(--ink-2)" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>
        <circle id="ch-dot" r="4" fill="var(--accent)" stroke="var(--surface)" stroke-width="2" opacity="0"/>
        <rect id="ch-hit" x="${P.l}" y="0" width="${W - P.l - P.r}" height="${H}" fill="transparent"/>
      </svg>
      <div class="chart-tip" id="ch-tip"></div>
      <div class="chart-meta">
        <span class="low">90일 최저 <b>${fmt(min)}</b></span>
        <span>90일 최고 <b>${fmt(max)}</b></span>
        <span>현재가 <b>${fmt(pts[pts.length - 1])}</b>${pts[pts.length - 1] <= min * 1.02 ? ' <span class="badge good">역대급 가격</span>' : ''}</span>
      </div>
      ${(() => {
        /* 저점 감지 순간을 실제 구매 클릭으로 — 판정 근거가 "실측 히스토리"일 때만 노출.
           sampleData 플래그만으로는 부족하다: 차트 데이터 자체가 seededHistory(가짜)면
           sampleData=false 전환 후에도 허위 '90일 최저가' 표시가 된다 (표시광고법 리스크). */
        if (sampleData || !realHistory) return '';
        const cur = pts[pts.length - 1];
        if (cur > min * 1.02) return '';
        const best = minLinkedPrice(part);
        if (!best) return '';
        const avg = pts.reduce((a, b) => a + b, 0) / pts.length;
        const off = Math.round((1 - cur / avg) * 100);
        return `<button class="btn primary low-buy" onclick="App.goStore('${best.store}','${part.id}')">
          🔥 90일 최저가 근처 — ${STORES[best.store].ko}에서 구매${off > 0 ? ` (평균 대비 -${off}%)` : ''}</button>`;
      })()}
    </div>`;

    const svg = container.querySelector('svg');
    const tip = container.querySelector('#ch-tip');
    const chx = container.querySelector('#ch-x');
    const dot = container.querySelector('#ch-dot');
    container.querySelector('#ch-hit').addEventListener('mousemove', (e) => {
      const r = svg.getBoundingClientRect();
      const sx = ((e.clientX - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(pts.length - 1, Math.round(((sx - P.l) / (W - P.l - P.r)) * (pts.length - 1))));
      chx.setAttribute('x1', x(i)); chx.setAttribute('x2', x(i)); chx.setAttribute('opacity', 1);
      dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(pts[i])); dot.setAttribute('opacity', 1);
      tip.style.display = 'block';
      tip.style.left = (x(i) / W) * r.width + 'px';
      tip.style.top = (y(pts[i]) / H) * r.height + 'px';
      tip.innerHTML = `${dateOf(i)} · <b>${fmt(pts[i])}</b>`;
    });
    container.querySelector('#ch-hit').addEventListener('mouseleave', () => {
      chx.setAttribute('opacity', 0); dot.setAttribute('opacity', 0); tip.style.display = 'none';
    });
  }

  return {
    load, loadGuide, byId, buildById, ytEmbed, ytId, fmt, minPrice, minLinkedPrice, stars, rankScore, specLine, sysKo,
    partCard, storeButtons, offerList, goStore, trackAffClick, openBuyListModal, storeUrl, adSlot, shell, toast, el, esc,
    openSignup, saveNewsletter, kofi, closeModal,
    myBuilds, myBuildSave, myBuildRemove, buildQuery, buildSummary, buildBadges, buildCard, STYLE_KO,
    seededHistory, renderPriceChart, compatCheck,
    SCHEMA, SPEC_KO, validatePart, validateParts,
    term, initGloss, GLOSSARY, toggleTheme, policy, infoModal, partImage, safeUrl,
    CATEGORIES, STORES, SRC_KO, DATA,
  };
})();
