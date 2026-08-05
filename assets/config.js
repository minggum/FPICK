/* ============================================================
   FPVPICK 출시 설정 — 여기 값만 채우면 실서비스로 켜집니다.
   (이 파일은 app.js보다 먼저 로드됩니다. 값이 비어 있으면 안전한 기본 동작으로 폴백)
   ============================================================ */
window.FPVPICK_CONFIG = {

  site: {
    url: 'https://fpvpick.kr',   // ← 실제 도메인으로 교체 (SEO·공유 카드에 사용)
    name: 'FPVPICK',
    /* 가격·후기가 아직 샘플이면 true. 실제 데이터로 채운 뒤 false로 바꾸면
       '샘플 데이터' 고지와 데모 배지가 사라집니다. */
    sampleData: true,
  },

  /* ── 제휴(어필리에이트) 링크 ──────────────────────────────────
     동작: 부품의 딥링크(part.links[store])가 있으면 그것, 없으면 아래 search URL로 검색 이동.
       - search: {q} 자리에 제품명이 들어가는 실제 스토어 검색 URL
       - param : 제휴 추적 파라미터(있으면 URL 뒤에 붙음)

     ▶ 제휴 계정을 만든 뒤 param에 본인 추적값을 넣으세요:
       · 알리익스프레스 파트너(포털): portals.aliexpress.com 가입 → 추적ID 발급.
         가장 정확한 건 상품별 딥링크(s.click.aliexpress.com/…)를 part.links에 넣는 것.
         검색 링크만 쓸 거면 param에 '&aff_platform=portals&aff_trace_key=...' 형태로.
       · 쿠팡 파트너스: partners.coupang.com 가입 → 상품/검색 링크 생성.
         쿠팡은 파트너스가 URL을 감싸주므로, 정확히 하려면 상품별 링크를 part.links에.

     ▶ 특정 부품에 상품별 딥링크를 넣으려면 data/parts.json의 그 부품에:
         "links": { "aliexpress": "https://s.click.aliexpress.com/e/_xxxx",
                    "coupang":    "https://link.coupang.com/a/xxxx" }
       (있는 스토어만 넣으면 됩니다. 없는 스토어는 검색 URL로 폴백)

     ▶ 알리는 자동화 가능: 부품에 "ali_id"(알리 상품 ID)를 넣고 tools/ali-sync.js 를 돌리면
       가격·제휴링크(links.aliexpress)를 알리 API로 자동으로 채웁니다. tools/README.md 참고. */
  /* 제휴 스토어는 알리익스프레스 + 쿠팡 2개로 운영합니다 (2026-07 결정). */
  affiliate: {
    aliexpress:  { search: 'https://www.aliexpress.com/wholesale?SearchText={q}', param: '' },
    coupang:     { search: 'https://www.coupang.com/np/search?q={q}',         param: '' },
  },

  /* 후원 — Ko-fi(또는 Buy Me a Coffee 등) 전체 URL. 비워두면 준비중 안내만 뜹니다. */
  kofi: '',   // 예: 'https://ko-fi.com/fpvpick'

  /* 뉴스레터/이메일 수집 — 폼 전송 엔드포인트(Formspree·Buttondown·Getform 등).
     ⚠️ 출시 전 필수: 비워둔 채 출시하면 이메일이 "방문자 브라우저"에만 저장되어
     운영자에게 절대 도달하지 않습니다 = 디지털상품 사전예약·뉴스레터 리드 전량 유실.
     Formspree 무료 플랜이면 5분 안에 만들 수 있습니다. 예) 'https://formspree.io/f/xxxxxxx' */
  newsletterEndpoint: '',

  /* Google AdSense 게시자 ID(ca-pub-…). 비워두면 광고 자리표시자가 뜹니다.
     <head>의 AdSense 스크립트는 각 공개 페이지에 삽입돼 있습니다(2026-07-28). */
  adsenseClient: 'ca-pub-3686513388319620',
  /* 수동 광고 단위 ID — AdSense 콘솔에서 [광고 → 광고 단위]로 만들고 슬롯 번호만 넣으세요.
       · infeed: 콘텐츠 사이(반응형 디스플레이 광고 단위)
       · side  : 사이드바(300×250 디스플레이 광고 단위)
     비워두면 지정 자리는 비워두고, 자동 광고(콘솔에서 켠 경우)에 배치를 맡깁니다. */
  adsenseSlots: { infeed: '', side: '' },

  /* 연락·소셜 (푸터·구조화 데이터에 사용). 비워두면 표시 안 함. */
  contactEmail: '',
  social: { youtube: '', instagram: '', naverCafe: '' },
};
