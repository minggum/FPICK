# FPVPICK 버그 감사 결과 (2026-07-27)

7개 차원 병렬 탐지 + 차원별 적대적 재검증. 확정 32건 / 기각 4건.
브라우저 실측으로 별도 확인한 7건은 마지막 섹션에 있습니다.


## CRITICAL

### 1. offerList()이 오퍼 배열을 가격순으로 정렬하지 않은 채 첫 번째 오퍼에 "최저가" 배지를 붙여, 실제로 더 싼 판매처가 있는데 가장 비싼 오퍼가 최저가로 표시된다

**위치** `assets/app.js:270`

**재현** http://localhost:4173/part.html?id=emax-eco-ii-2207 접속 → 구매 패널이 위에서부터 `최저가 ₩30,289`, `#2 ₩46,926`, `#3 ₩19,313`, `#4 ₩25,526` 로 렌더된다. 같은 목록 안에 ₩19,313 오퍼가 보이는데도 ₩30,289 행이 `offer best` 클래스 + "최저가" 라벨을 갖는다(app.js:275-276, i===0 기준). 같은 현상이 hdzero-goggles(1,333,859 / 1,372,309 / 607,026), radiomaster-zorro-elrs(206,206 / 179,573 …) 등 12개 부품에서 재현된다. 실제 최저가는 sort 없이 데이터 생산 순서가 결정하므로 offers[0]이 최저가라는 보장이 없다.

**근거** `const rows = offers.map((o, i) => { ... <span class="o-rank">${i === 0 ? '최저가' : '#' + (i + 1)}</span>  (line 270, 275-276) — 주석은 "최저가 순으로 … 1등(최저가·인기) 강조"라고 적혀 있지만 sort 호출이 없음`

**수정안** 렌더 직전에 사본을 가격 오름차순으로 정렬한다. 예: `const sorted = offers.slice().filter(o=>o.price>0).sort((a,b)=>a.price-b.price).concat(offers.filter(o=>!(o.price>0)));` 를 만들어 map 대상으로 쓰고, `i===0`(best/최저가) 판정도 sorted 기준으로 한다. 정렬 우선순위를 신뢰도(판매량)로 유지하고 싶다면 라벨을 "최저가"가 아니라 "추천"으로 바꾸고, 별도로 실제 최소 가격 오퍼에만 "최저가"를 붙인다.

<details><summary>검증 로그</summary>

assets/app.js:267-281 확인. `const rows = offers.map((o,i) => …)` 로 데이터 순서 그대로 렌더하고 line 276 `${i === 0 ? '최저가' : '#' + (i+1)}`, line 275 `class="offer${i===0?' best':''}"` 로 무조건 0번에 최저가 라벨을 붙인다. 파일 어디에도 offers를 price로 sort하는 코드가 없다(266번 줄 주석은 "최저가 순으로"라고 적혀 있으나 구현 없음). data/parts.json 을 노드로 전수 검사한 결과 offers를 가진 55개 부품 중 12개에서 offers[0].price가 최소가 아님: iflight-xing2-2207 [28031,25047,31406,32059], emax-eco-ii-2207 [30289,46926,19313,25526], betafpv-f4-1s-12a-aio [95183,89537], speedybee-bls-60a-4in1 [49098,40785,44786,47581], holybro-tekko32-f4-65a [118181,128391,157094,100682], betafpv-elrs-lite-rx [21835,22962,23482,12989], radiomaster-tx16s-mk2-elrs [343666,390378,312437,312439], radiomaster-zorro-elrs [206206,179573,186069,396051], skyzone-sky04x-pro [906401,792521,797764,894678], hdzero-goggles [1333859,1372309,607026], iflight-xing2-2306-1755 [31974,27477,28521,29995], betafpv-superd-elrs [37398,27026,30198,52233]. part.html:150 이 `App.offerList(part)` 를 그대로 구매 패널에 넣으므로 화면에 그대로 노출된다. 12개 모두 part.price.aliexpress = offers[0].price 로 기록되어 있어(예: emax-eco-ii-2207 price.aliexpress=30289) 스티키 바·랭킹 표기까지 같은 값을 따라간다.
</details>

### 2. offerList가 정렬 없이 offers[0]에 '최저가' 배지를 붙여, 12개 부품에서 실제 최저가가 아닌 오퍼가 최저가로 표시됨

**위치** `assets/app.js:276`

**재현** http://localhost:4173/part.html?id=iflight-xing2-2207 접속 → 사이드 '🛒 최저가 구매'(part.html:57-58, #storeBtns) 첫 줄이 '최저가 ₩28,031'(.best)로 뜨지만, 바로 아래 '#2' 줄은 제목이 동일한 'IFlight XING2 2207 2755KV / 1855KV 4S-6S'인데 ₩25,047이다(₩2,984 저렴). 원인: app.js:270-276 offerList가 part.offers.aliexpress를 받은 순서 그대로 렌더하고 i===0에 '최저가' 라벨/.best를 준다(정렬 없음). 배열 순서는 tools/ali-sync.js pickOffers의 정렬(브랜드명 일치 → 판매량 3건 이상 → 그 다음 가격)에서 오므로 offers[0]은 최저가가 아니다. data/parts.json 기준 동일 증상 12개(hdzero-goggles는 ₩1,333,859 vs ₩607,026로 차이 최대. 단 이 부품의 #3은 BOXPRO 모델이라 별개 제품일 수 있음 — 순수 동일제품 오배지 사례는 iflight-xing2-2207이 가장 명확). 같은 화면의 모바일 스티키 구매 바(part.html:155-159, App.minLinkedPrice → part.price.aliexpress=28031)와 가격 차트 현재가도 ₩28,031을 '최저가'로 표시한다.

**근거** `<span class="o-rank">${i === 0 ? '최저가' : '#' + (i + 1)}</span>`

**수정안** offerList 진입부에서 오퍼를 가격 오름차순으로 정렬한 뒤 렌더한다: const offers = [...(part.offers?.aliexpress||[])].sort((a,b)=>(a.price>0?a.price:Infinity)-(b.price>0?b.price:Infinity)); 가격이 0/누락인 오퍼는 '최저가' 라벨 대상에서 제외한다. 아울러 tools/ali-sync.js가 p.price[store]에 offers[0].price가 아니라 유효 오퍼 중 최소가를 쓰도록 고쳐야 차트·스티키 바와 오퍼 목록이 일치한다.

<details><summary>검증 로그</summary>

assets/app.js:267-281 offerList는 part.offers.aliexpress를 정렬 없이 map하고 i===0에 무조건 ' best' 클래스와 '최저가' 라벨을 붙인다(276줄). 정렬 코드는 함수 어디에도 없음(storeButtons만 248줄에서 .sort(a[1]-b[1])를 함 — 즉 가드는 다른 함수에만 존재). data/parts.json 118개를 스크립트로 전수 검사한 결과 offers[0].price > min(유효 오퍼 가격)인 부품이 정확히 12개: iflight-xing2-2207(28031>25047), emax-eco-ii-2207(30289>19313), betafpv-f4-1s-12a-aio(95183>89537), speedybee-bls-60a-4in1(49098>40785), holybro-tekko32-f4-65a(118181>100682), betafpv-elrs-lite-rx(21835>12989), radiomaster-tx16s-mk2-elrs(343666>312437), radiomaster-zorro-elrs(206206>179573), skyzone-sky04x-pro(906401>792521), hdzero-goggles(1333859>607026), iflight-xing2-2306-1755(31974>27477), betafpv-superd-elrs(37398>27026). 원인도 확인됨: tools/ali-sync.js pickOffers의 sort는 brandHit → volume>=3 → 가격 순이라 offers[0]이 최저가가 아니다. 부가 주장도 검증됨 — 12개 모두 p.price.aliexpress === offers[0].price 이고, part.html:150이 offerList를, :155가 App.minLinkedPrice(app.js:186-191, part.price만 사용)를 쓰므로 스티키 바/차트도 최저 오퍼가 아닌 값을 보여준다.
</details>

### 3. offers.aliexpress 배열이 가격순이 아닌데 app.js offerList()가 index 0에 무조건 '최저가' 배지를 붙여, 실제로 2.2배 비싼 오퍼가 최저가로 표시된다

**위치** `data/parts.json:3349`

**재현** http://localhost:4173/part.html?id=hdzero-goggles 접속 → #storeBtns(part.html:150이 App.offerList(part)로 채움) 영역에 '알리익스프레스 판매처 3곳' 헤더와 함께 1행 '최저가 ₩1,333,859', 2행 '#2 ₩1,372,309', 3행 '#3 ₩607,026'이 순서대로 렌더된다. 즉 같은 목록 안에 더 싼 ₩607,026이 보이는데도 2.2배 비싼 1행에 '최저가' 배지가 붙는다. 원인은 app.js:270 `offers.map((o,i)=>...)` 가 배열 순서를 그대로 등수로 쓰고 어디에서도 price로 정렬하지 않는 것. 같은 증상이 나오는 부품 12개: hdzero-goggles, emax-eco-ii-2207(30289 위, 19313 아래), betafpv-elrs-lite-rx(21835 위, 12989 아래), betafpv-superd-elrs, radiomaster-zorro-elrs, radiomaster-tx16s-mk2-elrs, skyzone-sky04x-pro, holybro-tekko32-f4-65a, speedybee-bls-60a-4in1, iflight-xing2-2207, iflight-xing2-2306-1755, betafpv-f4-1s-12a-aio.

**근거** `"price": 1333859,  ← offers.aliexpress[0] (line 3349), 같은 배열의 [2]는 "price": 607026 (line 3365)`

**수정안** data/parts.json의 모든 offers.aliexpress 배열을 price 오름차순(price가 0/null인 항목은 맨 뒤)으로 재정렬해 저장한다. 데이터를 채우는 tools/ali-sync 쪽도 같은 정렬을 넣어야 재발하지 않는다. 방어적으로 app.js offerList()에서도 렌더 직전 `offers.slice().sort((a,b)=>(a.price>0?a.price:Infinity)-(b.price>0?b.price:Infinity))` 로 정렬할 것.

<details><summary>검증 로그</summary>

코드 확인: assets/app.js:267-281 offerList()는 `const offers = part.offers && part.offers.aliexpress;` 를 그대로 `offers.map((o,i)=> ... <span class="o-rank">${i===0?'최저가':'#'+(i+1)}</span>)` 로 렌더한다. 정렬 코드가 함수 안에도, 데이터 로더에도 없다(assets/*.js·*.html 전체에서 'offers' 참조는 app.js offerList()와 part.html:150 호출부뿐). 반면 264-266행 주석은 '같은 제품을 파는 여러 알리 판매자를 최저가 순으로 … 1등(최저가·인기) 강조'라고 정렬을 전제한다. 데이터 확인: node로 parts.json 118개를 훑으니 offers.aliexpress를 가진 55개 중 12개에서 offers[0].price가 배열 최솟값이 아니다 — hdzero-goggles 1333859/1372309/607026, betafpv-elrs-lite-rx 21835/22962/23482/12989, emax-eco-ii-2207 30289/46926/19313/25526, betafpv-superd-elrs 37398/27026/30198/52233, speedybee-bls-60a-4in1, holybro-tekko32-f4-65a, skyzone-sky04x-pro, radiomaster-zorro-elrs, iflight-xing2-2207, iflight-xing2-2306-1755, radiomaster-tx16s-mk2-elrs, betafpv-f4-1s-12a-aio. 오퍼 상품이 서로 다른 모델일 수 있다는 반론은 이 건을 구하지 못한다 — UI는 '알리익스프레스 판매처 3곳'이라는 헤더 아래 같은 목록에서 등수를 매기므로, 같은 화면에 더 싼 금액을 표시하면서 위 항목에 '최저가' 배지를 다는 것 자체가 명백한 오표기다.
</details>


## HIGH

### 4. 저장 후 editingId가 남아, 두 번째로 저장한 다른 조합이 첫 번째 빌드를 덮어써 사라진다

**위치** `builder.html:317`

**재현** builder.html을 새로 연다(페이지 리로드 후 1회 세션). 프레임+모터를 고르고 [💾 내 빌드로 저장] → 이름 '빌드 A' → [저장]. 모달이 닫힌 뒤 같은 페이지에서(새로고침 금지) 부품을 다른 것으로 바꾸고 다시 [💾 내 빌드로 저장] → 이름 '빌드 B' → [저장]. 결과: localStorage 'fpvpick_mybuilds' 에 항목이 1개뿐이고 id가 동일(예: mb-ms2je5in), name='빌드 B', parts는 2차 조합. builds.html 조합 갤러리에도 '빌드 B' 하나만 보이고 '빌드 A'는 완전히 소실. (?mine= 진입 불필요 — 신규 저장 2회만으로 재현)

**근거** `const rec = { id: editingId || 'mb-' + Date.now().toString(36), ... }; App.myBuildSave(rec); editingId = rec.id;`

**수정안** 신규 저장 뒤에는 editingId를 다시 null로 두거나(editingId는 ?mine=으로 진입한 편집 모드에서만 유지), 모달에 '새 빌드로 저장 / 기존 빌드 덮어쓰기'를 명시적으로 고르게 한다.

<details><summary>검증 로그</summary>

확증. builder.html:276 `let editingId = null`는 페이지 수명 동안 유지되는 모듈 변수이고, 310행 `id: editingId || 'mb-'+Date.now().toString(36)`, 317행 `editingId = rec.id;` 로 첫 저장 직후 값이 채워진다. app.js:310-316 myBuildSave는 `const i = l.findIndex(b=>b.id===rec.id); i>=0 ? (l[i]=rec) : l.unshift(rec)` 이므로 같은 id면 갱신(=덮어쓰기)된다. 브라우저에서 직접 실행해 확인: 1차 저장 후 myBuilds()=['빌드 A|mb-ms2je5in|{frame,motor}'], 부품 변경 후 2차 저장 → ['빌드 B|mb-ms2je5in|{frame}'] 단 1건. 빌드 A는 localStorage에서 사라졌고 복구 경로 없음. 새로고침 없이 한 세션 안에서만 저장 버튼을 두 번 누르면 재현되므로 조작 경로가 인위적이지 않다.
</details>

### 5. geprc-mark5-frame의 유일한 오퍼가 price:0 + 플레이스홀더 제목 + 비제휴 링크라서, 부품 상세 판매처 영역에 가격이 아예 표시되지 않는다

**위치** `data/parts.json:75`

**재현** http://localhost:4173/part.html?id=geprc-mark5-frame 접속 → 판매처 영역(#storeBtns, part.html:150 = App.offerList(part))이 '알리익스프레스 판매처 1곳' 헤더 + '최저가 / 알리 상품 1005008551377173 / 가격 확인'으로 렌더된다. (a) 상품명 자리에 스크래핑 실패 플레이스홀더 '알리 상품 1005008551377173'이 그대로 노출되고, (b) offers[0].price가 0이라 app.js:274 분기로 금액이 '가격 확인'으로 대체되며, (c) 같은 페이지 하단 스티키 구매바(part.html:155 App.minLinkedPrice)는 ₩86,941을 표시해 한 화면에서 가격이 하나는 없고 하나는 있다. offers 배열 길이가 1이라 app.js:269의 storeButtons 폴백은 타지 않는다. 추가로 이 오퍼의 link는 s.click.aliexpress.com 딥링크가 아닌 원본 상품 URL이고 affiliate:false — 데이터 전체에서 이런 오퍼는 이 1건뿐이라 이 부품 클릭만 제휴 수익이 잡히지 않는다.

**근거** `"price": 0,       "volume": 0,       "rating": null,       "title": "알리 상품 1005008551377173",       "affiliate": false`

**수정안** 동기화가 실패한 이 오퍼 레코드를 offers에서 제거하거나(제거하면 storeButtons 폴백이 ₩86,941을 정상 표시함), 실제 가격·제휴 딥링크·상품명으로 다시 채운다. 추가로 app.js offerList()에서 price<=0 이거나 제목이 '알리 상품 <숫자>' 패턴인 오퍼는 걸러내도록 방어할 것.

<details><summary>검증 로그</summary>

데이터 확인: parts.json의 geprc-mark5-frame.offers.aliexpress는 원소 1개이고 {"id":"1005008551377173","link":"https://www.aliexpress.com/item/1005008551377173.html","price":0,"volume":0,"rating":null,"title":"알리 상품 1005008551377173","affiliate":false} 다. 118개 부품의 모든 오퍼를 훑어 price<=0 이거나 '알리 상품 <숫자>' 제목이거나 affiliate:false 인 레코드는 데이터 전체에서 이 1건뿐이다. 코드 확인: app.js:268-269는 `if (!offers || !offers.length) return storeButtons(part);` 로 '배열이 비어 있을 때만' 폴백하므로 원소가 1개인 이 부품은 폴백을 타지 않고, app.js:274 `const priceHtml = o.price > 0 ? fmt(o.price) : '<span class="o-noprice">가격 확인</span>';` 분기로 금액이 사라진다. 동시에 part.html:155가 쓰는 app.js:186 minLinkedPrice는 part.price(={aliexpress:86941})와 links.aliexpress 존재만 보므로 스티키 바에는 ₩86,941이 찍힌다. 제휴 손실 주장도 확인됨 — link가 s.click.aliexpress.com 딥링크가 아닌 원본 www.aliexpress.com URL이다.
</details>

### 6. radiomaster-rp1(0.6g ELRS 나노 수신기)의 가격 86,941원이 geprc-mark5-frame(카본 프레임)의 가격과 정확히 동일한 잘못 복사된 값이다

**위치** `data/parts.json:2102`

**재현** http://localhost:4173/ranking.html?cat=rx 접속 → 'RadioMaster RP1 ELRS 2.4GHz RX'가 ₩86,941로 표시되어 수신기 9개 중 최고가가 된다(같은 RadioMaster의 RP2 ₩8,127, RP3 ₩21,900, 최상급 TBS Crossfire Diversity Nano ₩74,022보다도 비쌈). 이어 '5만원 이하' 예산 칩을 켜면(ranking.html:154, App.minPrice(p).price <= 50000) '입문 추천' 태그가 붙은 RP1이 목록에서 사라진다. 값이 오류라는 근거: parts.json의 radiomaster-rp1에는 ali_id·links·offers가 하나도 없어 86941의 출처가 데이터 안에 존재하지 않는데, 이 비라운드 값이 카테고리가 다른 geprc-mark5-frame(ali_id 1005008551377173 보유)의 price.aliexpress와 정확히 같다.

**근거** `"price": {     "aliexpress": 86941    },   ← line 62 geprc-mark5-frame 의 값과 동일, rp1은 offers/links/ali_id 없음`

**수정안** radiomaster-rp1의 price.aliexpress를 실제 시세(다른 ELRS 나노 RX와 같은 1~2만원대)로 정정하고 ali_id/links를 채운다. 출처(offers·links·ali_id)가 없는 부품 60개 전체를 같은 방식으로 재검증할 것.

<details><summary>검증 로그</summary>

데이터 확인: radiomaster-rp1 레코드는 {"name":"RadioMaster RP1 ELRS 2.4GHz RX","weight_g":0.6,"tags":["ELRS","입문 추천","초경량"],"price":{"aliexpress":86941}} 이고 ali_id·links·offers 키가 아예 없다(이 숫자의 출처가 데이터 안에 없음). 같은 category:'rx' 9개 가격은 radiomaster-rp2-elrs 8127 / betafpv-elrs-915-rx 15696 / happymodel-ep1-elrs 19565 / radiomaster-rp3 21900 / betafpv-elrs-lite-rx 21835 / betafpv-superd-elrs 37398 / tbs-crossfire-nano-rx 50063 / tbs-crossfire-diversity-nano 74022 로, RP1의 86941은 카테고리 최고가이며 최상급인 Crossfire Diversity보다도 비싸고 형제 모델 RP2의 10.7배다. 그리고 86941은 라운드 값이 아닌 스크래핑 수치인데 카테고리가 전혀 다른 geprc-mark5-frame(ali_id·offers 보유)의 price.aliexpress와 완전히 일치한다 — node로 전체 중복가 조사 시 '출처 있는 부품 ↔ 출처 없는 부품' 사이의 비라운드 중복은 이 쌍과 68786 쌍뿐이다. 코드 확인: ranking.html:154 `if (fBudget) list = list.filter((p) => { const b = App.minPrice(p); return b && b.price <= 50000; });` 이고 app.js:117 minPrice는 part.price만 보므로 RP1은 86941로 걸러진다.
</details>

### 7. 알리 API 호출 실패를 조용히 삼켜, 저장 시 기존 제휴 딥링크가 일반 링크(가격 0)로 덮어써진다

**위치** `tools/register.js:89`

**재현** register.js 서버(node tools/register.js, :4180)를 띄운 상태에서 api-sg.aliexpress.com 을 차단(네트워크 끊기 또는 hosts 로 블랙홀)한다. 기존 오퍼가 있는 부품(예: tbs-source-one-v5, iflight-xing2-2207) 행에서 슬롯 값을 건드리지 않고 '💾 저장 (이 순서로)' 만 누른다. 슬롯 값은 partView(157줄)의 edit=itemUrl(id) 라 순수 숫자 ID URL이므로 resolveTarget 은 네트워크 없이 extractId 로 성공하고, 89줄의 fetchDetails 만 'fetch failed' 로 던져 조용히 삼켜진다. 결과: parts.json 의 해당 부품 offers[*].link 가 s.click 딥링크 → https://www.aliexpress.com/item/<id>.html 로, price 0, affiliate false, title '알리 상품 <id>' 로 덮어써지고 links.aliexpress 도 같은 일반 URL이 된다(수수료 소실, 부품 페이지는 app.js:274 '가격 확인' 표시). 레이트리밋(ApiCallLimit) 응답도 call() 44/47줄에서 throw 되므로 동일 결과.

**근거** `try { if (ids.length) detail = await fetchDetails(ids); } catch (e) {}`

**수정안** fetchDetails 실패를 삼키지 말고 json(res, 502, {error: e.message}) 로 저장을 중단하거나(기존 offers 보존), 최소한 ali-sync 의 withRetry 를 재사용해 재시도 후에도 실패하면 UI에 경고를 띄운다. 특히 detail 이 비어 기존 제휴 링크를 일반 링크로 강등하는 경로는 반드시 막아야 한다.

<details><summary>검증 로그</summary>

코드 확인 완료. tools/register.js:89 `try { if (ids.length) detail = await fetchDetails(ids); } catch (e) {}` — 예외를 완전히 삼키고 detail={} 로 진행한다. 92~97줄에서 d가 없으면 else 분기로 떨어져 link=itemUrl(id)(추적 없는 일반 URL), price=0, affiliate=false, title='알리 상품 <id>' 로 오퍼가 재생성되고, 199줄의 유일한 가드 `if (clean.length && !offers.length)` 는 offers가 3개이므로 발동하지 않는다. 202줄 applyPrimary가 p.links.aliexpress 를 그 일반 URL로 덮어쓰고 204줄에서 그대로 parts.json 에 기록된다(재시도 없음 — ali-sync.js:270 withRetry 는 register.js 에서 재사용되지 않음). 데이터 근거도 확인: parts.json 전체 175개 오퍼 중 174개가 https://s.click.aliexpress.com/ 제휴 딥링크이고(비제휴는 geprc-mark5-frame:1005008551377173 하나뿐), tbs-source-one-v5 도 실제로 s.click 딥링크를 갖고 있다. 다만 후보 설명 중 '화면에는 실패 표시 없이'는 부정확하다 — 1.5초 뒤 render 시 offersHtml(375~381줄)이 태그를 '일반', 가격을 '가격미상'으로 다시 그린다. 파일의 제휴 링크가 영구 소실되는 본질은 그대로 성립.
</details>

### 8. 입력 슬롯이 3개뿐이라, 오퍼 4개짜리 부품을 저장하면 4등 오퍼가 삭제된다

**위치** `tools/register.js:420`

**재현** node tools/register.js 실행 → http://localhost:4180 에서 검색창에 'xing2' 입력 → iflight-xing2-2207 행은 배지 '판매처 4곳', 목록에 1~4등이 보이지만 편집 슬롯은 1·2·3등 3칸뿐이다. 아무것도 수정하지 않고 '💾 저장 (이 순서로)' 클릭 → POST /api/save 의 urls 는 3개 → 201줄에서 offers 가 3개짜리로 교체 → parts.json 에서 offers[3](1005012429414170, 제휴 딥링크 ₩32,059)이 영구 삭제되고 화면엔 '✅ 저장 완료 (3곳)' 만 뜬다. 동일 결함이 오퍼 4개인 35개 부품 전부에 적용된다.

**근거** `const urls=[0,1,2].map(i=>document.getElementById('s-'+id+'-'+i).value.trim());   // 렌더도 385줄: return '<div class="slots">'+[0,1,2].map(i=>`

**수정안** 슬롯 개수를 고정 3개가 아니라 Math.max(3, p.offers.length) 로 렌더하고, save() 도 같은 개수(존재하는 슬롯 전부)를 수집하도록 한다.

<details><summary>검증 로그</summary>

데이터·코드 모두 확증. data/parts.json 118개 부품 중 오퍼 보유 55개의 분포는 1개:9, 2개:7, 3개:4, **4개:35** 이다(예: iflight-xing2-2207 의 offers[3].id=1005012429414170, link 은 s.click 제휴 딥링크). 그런데 register.js:385 slotsHtml 은 `[0,1,2].map(...)` 으로 슬롯을 3개만 렌더하고, 420줄 save() 도 `const urls=[0,1,2].map(...)` 으로 3개만 수집한다. 서버는 201줄에서 `p.offers = offers.length ? { aliexpress: offers.map(...) } : undefined` 로 오퍼 배열을 통째 교체하므로 4번째 오퍼를 보존할 경로가 전혀 없다. 반면 416줄 배지는 p.offers.length(=4)로 '판매처 4곳', 375줄 목록은 '4등'까지 표시해 UI가 존재를 알려주면서도 저장하면 잘라낸다. 가드 없음.
</details>

### 9. 다크 모드에서 용어 툴팁(.gloss-tip)이 흰 배경 + 흰 글자가 되어 내용이 전혀 안 보임

**위치** `assets/style.css:136`

**재현** 헤더 🌙 토글로 다크 모드 전환(또는 OS 다크 → app.js:16 인라인 스크립트가 data-theme=dark 부여) → http://localhost:4173/part.html?id=tmotor-velox-v2-2306-5 접속 → 제목 위 카테고리 라벨 '모터'(part.html:102 catLabel, App.term('motor')) 나 스펙 표의 '스테이터/KV/마운트' 라벨(part.html:144 SPEC_GLOSS)에 마우스 오버 또는 Tab 포커스 → 툴팁 상자는 뜨지만 제목·본문 글자가 보이지 않음. (주의: 후보에 적힌 tbs-source-one-v5 는 spec 키가 size_inch/stack_mounts/motor_mount/style 뿐이라 스펙 표에는 툴팁 용어가 없다 — 그 페이지에선 카테고리 라벨 '프레임'만 해당.) builder.html:102 슬롯 라벨, glossary.html 에서도 동일.

**근거** `background: var(--ink); color: #fff; border-radius: 10px; padding: 11px 13px;   /* :root[data-theme="dark"] 에서 --ink: #eaf1f8 */`

**수정안** 툴팁은 테마와 무관하게 항상 어두운 표면이어야 하므로 --ink 토큰을 쓰지 말고 고정색(예: background:#12283f)으로 두거나, :root[data-theme="dark"] .gloss-tip { background: var(--surface-2); color: var(--ink); border:1px solid var(--line) } 및 .gloss-tip span 색 재정의를 추가한다.

<details><summary>검증 로그</summary>

확증. assets/style.css:136 `background: var(--ink); color: #fff`, :141 `.gloss-tip span { color: rgba(255,255,255,.88) }`. 다크 팔레트(style.css:54)는 `--ink: #eaf1f8`(밝은 색)로 덮어쓰므로 배경이 밝아진다. style.css 전체에서 `data-theme` 규칙은 49/70/71/72행 4개뿐이고 .gloss-tip 다크 오버라이드는 존재하지 않음(grep 확인). 실제 브라우저 실측(http://localhost:4173/part.html?id=tmotor-velox-v2-2306-5, data-theme=dark, [data-gloss] 에 mouseover): tipBg = rgb(234,241,248), tipColor = rgb(255,255,255), b = rgb(255,255,255), span = rgba(255,255,255,0.88) → 명암비 약 1.1:1 로 판독 불가. 툴팁은 App.term()(app.js:572)이 만들고 initGloss()가 app.js:530 에서 전 페이지 자동 초기화되므로 다크 모드 사용자 전원이 겪음.
</details>

### 10. 모달 본문에 스크롤이 없어 세로가 짧은 화면에서 저장/제출 버튼에 아예 도달할 수 없음

**위치** `assets/style.css:474`

**재현** 뷰포트를 667×375(폰 가로 모드)로 만들고 http://localhost:4173/builder.html?p=frame:tbs-source-one-v5 접속 → 우측 요약 패널의 '💾 내 빌드로 저장'(builder.html:38 영역, saveMine()) 클릭 → .modal 은 82vh=307px 로 잘리는데 .email-form(높이 454px)이 카드 밖으로 220px 넘쳐 나오고, '저장' 버튼(builder.html:303)은 y=490~541 로 뷰포트(375px) 밖. 오버레이·모달·폼 모두 overflow visible 이라 어떤 스크롤로도 버튼을 화면 안으로 못 들여옴(터치로는 클릭 불가). 같은 구조: assets/app.js:400 openSignup, part.html:227 후기 작성, assets/app.js:564 App.policy(.info-body).

**근거** `.email-form { padding: 20px; display: flex; flex-direction: column; gap: 12px; }   /* .modal(436행)은 max-height:82vh 인데 overflow-y:auto 는 .modal-body(448행)에만 있음 */`

**수정안** .email-form 과 .info-body 에도 overflow-y:auto; min-height:0 을 주거나, .modal-back 에 overflow-y:auto 를 추가해 오버레이 자체가 스크롤되게 한다.

<details><summary>검증 로그</summary>

확증. style.css:434 `.modal { max-height: 82vh; display:flex; flex-direction:column }`, :448 `overflow-y:auto` 는 `.modal-body` 에만 있고 :474 `.email-form` 에는 없음. `.modal-back`(style.css:430)은 position:fixed 이고 overflow 선언이 없음. 667×375 뷰포트에서 builder.html?p=frame:tbs-source-one-v5 → saveMine()(builder.html:288 이 .email-form#mbForm 생성) 실행 후 실측: innerHeight=375, modal 높이 307.5(top 33.75, bottom 341.25), form 높이 454.1(top 106.75, bottom 560.9), submit 버튼 top 489.6 / bottom 540.9 → 뷰포트 밖. 스크롤 시도 결과 window.scrollTo(0,5000)+scrollIntoView 후에도 버튼 rect 변화 없음(489.6/540.9 동일), back.scrollTop=0 (scrollHeight 561 > clientHeight 375 인데 overflowY='visible'). 폼이 카드 밖 220px 로 삐져나오는 것도 그대로 재현.
</details>


## MEDIUM

### 11. 가격이 0인 플레이스홀더 오퍼만 있어도 offerList()가 storeButtons() 폴백을 건너뛰어, 실제 가격 데이터가 있는데도 구매 패널에 가격이 전혀 표시되지 않는다

**위치** `assets/app.js:269`

**재현** http://localhost:4173/part.html?id=geprc-mark5-frame 접속 → #storeBtns 구매 패널이 `알리익스프레스 판매처 1곳` 헤더 + `최저가 / 알리 상품 1005008551377173 / 가격 확인` 한 줄만 렌더되고 금액이 없다(app.js:268-269에서 offers.length===1이라 storeButtons 폴백이 안 되고, price:0이라 274번 줄에서 '가격 확인'으로 빠짐). 동시에 같은 페이지 하단 모바일 스티키 바(part.html:155-159, minLinkedPrice)는 `₩86,941`(parts.json geprc-mark5-frame.price.aliexpress)을 표시한다 — 한 화면에서 같은 판매처 가격이 하나는 없고 하나는 있는 모순. 덤으로 price 0짜리 유일 오퍼가 `최저가` 배지를 단다.

**근거** `const offers = part.offers && part.offers.aliexpress; if (!offers || !offers.length) return storeButtons(part);  (line 268-269) / const priceHtml = o.price > 0 ? fmt(o.price) : '<span class="o-noprice">가격 확인</span>';  (line 274)`

**수정안** 유효 오퍼만 세어 폴백을 판단한다. `const offers = ((part.offers && part.offers.aliexpress) || []).filter(o => o && o.link && o.price > 0); if (!offers.length) return storeButtons(part);` 로 바꾸면 price 0 더미만 있는 부품은 기존 storeButtons 경로로 떨어져 ₩86,941이 정상 표기된다.

<details><summary>검증 로그</summary>

assets/app.js:268-269 `const offers = part.offers && part.offers.aliexpress; if (!offers || !offers.length) return storeButtons(part);` — 길이만 보고 유효성(price>0)을 안 본다. line 274 `o.price > 0 ? fmt(o.price) : '<span class="o-noprice">가격 확인</span>'`. data/parts.json 전수 검사 결과 price가 0인 오퍼를 가진 부품은 정확히 geprc-mark5-frame 1건이고, 그 오퍼가 유일한 오퍼다: offers.aliexpress = [{id:'1005008551377173', link:'https://www.aliexpress.com/item/1005008551377173.html', price:0, volume:0, rating:null, title:'알리 상품 1005008551377173', affiliate:false}], 그런데 price = {"aliexpress": 86941}. offerList의 extra 루프(284-295)는 brand_store/coupang만 보는데 이 부품엔 둘 다 없어 아무것도 추가되지 않는다. 반면 part.html:155-159 는 minLinkedPrice(app.js:186-191, part.price 기준)로 ₩86,941을 스티키 바에 찍는다. 즉 같은 페이지에서 메인 구매 패널만 가격을 잃는다.
</details>

### 12. trackAffClick()의 incr() 호출이 try 블록 밖에 있어 localStorage가 차단된 브라우저에서 goStore()가 예외로 중단되고 제휴 링크가 아예 열리지 않는다

**위치** `assets/app.js:166`

**재현** Chrome 설정 → 개인정보 및 보안 → 사이트 설정 → 쿠키 및 사이트 데이터 → "사이트에서 기기에 데이터를 저장하지 못하도록 차단"(또는 storage 접근이 SecurityError를 던지는 sandbox iframe)에서 http://localhost:4173/part.html?id=geprc-mark5-frame 접속 → 하단 스티키 바의 `알리익스프레스 구매` 버튼(part.html:159 → App.goStore('aliexpress','geprc-mark5-frame')) 클릭 → 새 탭이 열리지 않고 콘솔에 SecurityError만 남는다. 원인은 app.js:180에서 window.open보다 먼저 호출되는 trackAffClick → app.js:166 incr() → app.js:627 localStorage.getItem 이 예외를 던져 window.open까지 도달하지 못하는 것. 같은 환경에서 storeButtons 경로(App.goStore)를 쓰는 모든 구매 버튼이 동일하게 죽는다.

**근거** `function trackAffClick(store, partId) {\n    incr('fpvpick_aff_clicks');\n    try { … } catch (e) { /* 계측 실패가 구매 이동을 막으면 안 됨 */ }  — incr()는 try 밖이고 incr 자체도 localStorage.getItem/setItem을 감싸지 않음(line 627)`

**수정안** incr('fpvpick_aff_clicks')를 바로 아래 try 블록 안으로 옮기거나, incr() 내부를 `try { … } catch (e) { return 0; }` 로 감싼다. 더 안전하게는 goStore()에서 `try { trackAffClick(store, itemId); } catch (e) {}` 로 호출부를 방어하고 window.open은 항상 실행되게 한다.

<details><summary>검증 로그</summary>

assets/app.js:165-175 에서 `incr('fpvpick_aff_clicks');` (166줄)는 try 블록(167줄부터) 바깥에 있고, incr 자체도 app.js:627 `function incr(key){ const n=(parseInt(localStorage.getItem(key)||'0',10)+1); localStorage.setItem(key,String(n)); return n; }` 로 localStorage 접근이 무방비다. 호출부 app.js:176-182 `if (url) { trackAffClick(store, itemId); window.open(url,'_blank','noopener'); }` — trackAffClick이 던지면 window.open이 실행되지 않는다. 저장소 접근이 SecurityError를 던지는 환경은 프로젝트 스스로 인지하고 있다(모든 페이지 <head> 테마 스크립트가 try/catch로 감싸져 있고 part.html:15, app.js:545 `try { localStorage.setItem('fpvpick_theme', next); } catch(e){}`, app.js:307 myBuilds도 try/catch). 174줄 주석 "계측 실패가 구매 이동을 막으면 안 됨"이라는 불변식이 바로 위 한 줄 때문에 실제로 깨진다. 참고로 <a href> 기반 offerList 링크는 위임 리스너(app.js:462-465)라 네이티브 이동이 살아 있고, 깨지는 건 goStore()를 쓰는 storeButtons 버튼(app.js:254)과 part.html:159 스티키 구매 버튼이다.
</details>

### 13. ?p= 파싱이 부품의 실제 category를 확인하지 않아 엉뚱한 슬롯에 부품이 들어가고 수량·무게가 잘못 계산된다

**위치** `builder.html:349`

**재현** 주소창에 http://localhost:4173/builder.html?p=motor:dji-goggles-3,frame:emax-eco-ii-2306-1700 직접 입력(또는 커뮤니티에 뿌려진 조작된 공유 링크 클릭). 결과 실측: 모터 슬롯에 'DJI Goggles 3', 프레임 슬롯에 EMAX 모터가 들어가고 견적에 '모터 ×4 (정품몰) ₩2,999,600'(고글 749,900×4), 기체 비용 ₩3,018,599, 무게 1914g(고글 470g×4가 기체 무게로 계산됨) + '250g 이상 — 4종 자격 필요' 배지. 정상 UI 링크로는 도달 불가 — 손편집/변조된 ?p= 링크가 전제. 향후 parts.json에서 어떤 부품의 category가 바뀌면 예전 공유 링크가 그대로 이 상태가 된다.

**근거** `if (App.CATEGORIES[cat] && App.byId(id)) sel[cat] = id;`

**수정안** 부품의 카테고리 일치까지 검사: const p = App.byId(id); if (ORDER.includes(cat) && p && p.category === cat) sel[cat] = id;

<details><summary>검증 로그</summary>

확증(단, 진입은 손편집 URL 한정). builder.html:349 `if (App.CATEGORIES[cat] && App.byId(id)) sel[cat] = id;` — 키 존재만 보고 p.category를 대조하지 않는다. currentParts()(74-78행)는 `out[cat]=p`로 슬롯을 URL의 cat 기준으로 채우고, totalWeight()(88행)과 견적(119-121행)은 `App.CATEGORIES[cat].qty`(motor=4)와 `.offboard`(app.js:6-15)를 슬롯 기준으로 적용한다. data/parts.json 실측: dji-goggles-3 = category goggles, weight_g 470, brand_store 749900 / emax-eco-ii-2306-1700 = motor. localhost:4173에서 직접 재현: ?p=motor:dji-goggles-3,frame:emax-eco-ii-2306-1700 → sumRows '프레임 ₩18,999 / 모터 ×4 (정품몰) ₩2,999,600', sumTotal ₩3,018,599, weightRow '기체 무게 (배터리 포함) 1914g' + '250g 이상 — 4종 자격 필요'. 보고 수치와 완전 일치. 다만 사이트가 스스로 생성하는 ?p= 링크(part.html:151 `${part.category}:${part.id}`, build.html:173/index.html:268 App.buildQuery)와 data/builds.json 7건 전수 검사에서는 category 불일치가 0건이므로, 정상 탐색만으로는 도달하지 않고 링크를 손으로 고치거나 조작한 공유 링크에서만 발생한다.
</details>

### 14. 부품 하나만 골라도 '기체 무게(배터리 포함)'과 '250g 미만 — 조종자격 불요' 배지가 단정적으로 표시된다

**위치** `builder.html:179`

**재현** builder.html을 열고 프레임 슬롯에서 [+ 선택] → 'TBS Source One V5' 하나만 고른다(그 외 슬롯은 모두 비움). 또는 http://localhost:4173/builder.html?p=frame:tbs-source-one-v5. 결과 실측: 조합 점수 패널 아래에 '기체 무게 (배터리 포함) 126g' 과 '✓ 250g 미만 — 조종자격 불요 구간' 배지가 그대로 표시됨. 배터리·모터·FC·VTX 미선택 상태인데도 완성 기체 무게인 것처럼 단언하며, 같은 프레임으로 실제 조립하면 600g대라 자격 안내가 반대가 된다.

**근거** ``<div class="sum-row"><span>기체 무게 (배터리 포함)</span><b>${w}g</b></div> ${w < 250 ? '<span class="badge g250">✓ 250g 미만 — 조종자격 불요 구간</span>' : ...}``

**수정안** frame·motor·fc·battery·prop이 모두 선택됐을 때만 250g 배지를 노출하고, 미완성 상태에서는 라벨을 '선택한 부품 합계 무게 (미완성)'으로 바꾸고 배지를 숨긴다.

<details><summary>검증 로그</summary>

확증. builder.html:83-91 totalWeight()는 선택된 부품이 하나라도 weight_g를 가지면 has=true로 합계를 반환하고, 176-180행은 `w ? '<div class="sum-row"><span>기체 무게 (배터리 포함)</span><b>${w}g</b></div> ${w<250 ? '✓ 250g 미만 — 조종자격 불요 구간' : ...}'` 로 완성도와 무관하게 무조건 렌더한다(배터리·모터 선택 여부 가드 없음). data/parts.json 실측 tbs-source-one-v5 = frame, weight_g 126. localhost:4173에서 재현 확인: ?p=frame:tbs-source-one-v5 → weightRow innerText = '기체 무게 (배터리 포함)\n126g\n✓ 250g 미만 — 조종자격 불요 구간'. 라벨이 '배터리 포함'이라고 단언하는데 배터리는 선택조차 안 된 상태라 사실과 다르고, 5인치 완성기는 실제 600g대라 항공안전법 자격 안내가 정반대로 나간다. 부품을 처음 하나 고르는 것은 가장 정상적인 조작 경로다.
</details>

### 15. 필터 때문에 0건이 된 '내 빌드' 탭에서 "아직 저장한 빌드가 없습니다"라고 잘못 안내한다

**위치** `builds.html:105`

**재현** 내 빌드가 1건 이상 저장된 상태에서 builds.html → 인치 필터 '7″'(또는 저장한 빌드와 안 맞는 아무 필터) 클릭 → '💾 내 빌드' 탭 클릭. 탭 칩은 '💾 내 빌드 N', 카운트 줄은 '0개 조합 (전체 N개 중)'인데 그리드에는 '아직 저장한 빌드가 없습니다 + 빌더 열기' 빈 상태가 뜬다(추천 조합 탭에서 같은 상황이면 '조건에 맞는 조합이 없습니다 + 필터 해제' 가 나온다). 원인: builds.html:104 의 분기가 rows.length 기준이라 '필터로 0건'과 '저장분 0건'을 구분하지 못함.

**근거** `grid.innerHTML = tab === 'mine'       ? `<div class="empty-state"><b>아직 저장한 빌드가 없습니다</b>`

**수정안** 빈 상태를 rows.length가 아니라 src.length로 구분한다. `tab==='mine' && !src.length` 일 때만 '아직 저장한 빌드가 없습니다', `tab==='mine' && src.length` 이면 '조건에 맞는 내 빌드가 없습니다' + 필터 해제 버튼을 보여준다.

<details><summary>검증 로그</summary>

builds.html:102-111 은 `rows.length`(필터 통과분)만 보고 빈 상태를 고르며, tab==='mine' 이면 무조건 '아직 저장한 빌드가 없습니다' 문구를 쓴다. src.length(=App.myBuilds().length)는 확인하지 않는다. 실제 브라우저에서 내 빌드 2건을 넣고 setF('size',7) + tab='mine' 실행 결과: 탭 칩 '💾 내 빌드 2', count 줄 '0개 조합 (전체 2개 중)', 그리드 '아직 저장한 빌드가 없습니다 / 빌더에서 조합을 짠 뒤 💾 내 빌드로 저장을 누르면 여기에 모입니다 / 빌더 열기'. 같은 화면 안에서 2건 존재 vs 0건 없음이 충돌한다.
</details>

### 16. '최신순' 정렬이 실제로는 날짜와 무관 — builds.json에 날짜 필드가 아예 없어 JSON 파일 순서로만 바뀐다

**위치** `builds.html:94`

**재현** builds.html 을 '🏆 추천 조합' 탭에서 열고 정렬 칩 '최신순' 클릭 → 목록이 starter-4s-analog, 6s-freestyle-performance, micro-whoop-1s, cinelog35-dji-o3, hdzero-race-spec, o4-premium-freestyle, crossfire-mini-longrange 순으로 바뀌는데 이는 data/builds.json 의 파일 기재 순서일 뿐 날짜와 무관하다(7개 조합 전부 `at` 필드 없음 → 비교값 0 → 안정 정렬로 원본 순서 유지). 맨 앞이 최신 조합이라는 표시가 데이터로 뒷받침되지 않는다.

**근거** `if (sort === 'new') return (y.b.at || '').localeCompare(x.b.at || '');`

**수정안** data/builds.json 각 조합에 `at`(ISO 날짜)를 넣거나, 날짜가 없는 동안에는 추천 조합 탭에서 '최신순' 칩을 렌더하지 않는다(내 빌드 레코드에는 builder.html:314가 at을 넣으므로 mine 탭에서만 노출).

<details><summary>검증 로그</summary>

builds.html:94 `if (sort === 'new') return (y.b.at || '').localeCompare(x.b.at || '');`. data/builds.json 7개 조합의 키를 전부 덤프한 결과 어느 항목에도 at/date/added 류 필드가 없다(키: category, description, id, name, parts, score, tagline, target, 일부 betaflight/video). 브라우저에서 App.DATA.builds.map(x=>x.at) → [null×7](전부 undefined). 실제로 '추천순' 순서 [6s-freestyle, hdzero-race, starter-4s, o4-premium, crossfire, micro-whoop, cinelog35] → '최신순' 순서 [starter-4s, 6s-freestyle, micro-whoop, cinelog35, hdzero-race, o4-premium, crossfire] 이며 이는 App.DATA.builds 의 원본 JSON 배열 순서와 정확히 일치했다. 즉 비교값이 항상 ''.localeCompare('')=0 이라 정렬이 무의미하고, 사용자에게는 아무 근거 없는 순서가 '최신순'으로 제시된다. (내 빌드 레코드는 builder.html:314 가 at 을 넣으므로 mine 탭에서만 정상 동작.)
</details>

### 17. '내 빌드'(?mine=)에서 복사한 "공유 링크"는 받는 사람에게 항상 '조합을 찾을 수 없습니다'가 뜨는 죽은 링크

**위치** `build.html:174`

**재현** 빌더에서 조합을 저장 → build.html?mine=mb-xxxx 를 연다 → 사이드바 '🔗 공유 링크 복사' 클릭 → '🔗 조합 링크 복사 완료!' 토스트. 복사된 값은 location.href(= .../build.html?mine=mb-xxxx). 이 URL을 시크릿창이나 다른 기기에서 열면 localStorage 에 해당 id 가 없어 build.html:69 의 find 가 undefined → '요청하신 조합을 찾을 수 없습니다 / 삭제되었거나 주소가 잘못되었을 수 있어요' 화면만 뜬다(?mine=존재하지않는id 로 동일 화면 확인). 추천 조합(?id=)에서는 정상이라 사용자는 차이를 알아채지 못한 채 100% 깨진 링크를 공유하게 된다.

**근거** `document.getElementById('shareBtn').onclick = () => navigator.clipboard.writeText(location.href)`

**수정안** isMine일 때는 localStorage 의존 URL 대신 부품 구성이 그대로 담긴 공유 가능 링크를 복사한다: `const url = isMine ? location.origin + location.pathname.replace('build.html','builder.html') + '?p=' + encodeURIComponent(App.buildQuery(build.parts)) : location.href;` (?p= 는 builder.html:346-351이 파싱함). 또는 내 빌드에서는 버튼 문구를 '빌더 공유 링크 복사'로 바꾸고 ?p= 링크를 준다.

<details><summary>검증 로그</summary>

build.html:174 `document.getElementById('shareBtn').onclick = () => navigator.clipboard.writeText(location.href)` — isMine 여부와 무관하게 현재 URL(=build.html?mine=mb-xxxx)을 그대로 복사하고 '🔗 조합 링크 복사 완료!' 토스트를 띄운다. 그런데 내 빌드는 app.js:305-309 myBuilds() 가 localStorage('fpvpick_mybuilds')에서만 읽으므로 다른 브라우저/기기에는 존재하지 않는다. build.html:69 `App.myBuilds().find(b=>b.id===sp.get('mine'))` → undefined → 72-79 분기. 실제로 localhost:4173/build.html?mine=mb-does-not-exist 를 열어 확인: document.title='조합을 찾을 수 없습니다 — FPVPICK', 본문 '요청하신 조합을 찾을 수 없습니다'. 반면 builder.html:346-351 은 ?p=cat:id,... 를 파싱하므로 공유 가능한 대안 경로가 실제로 존재한다.
</details>

### 18. renderForm이 base 값을 이스케이프 없이 value 속성에 넣어, 큰따옴표(인치 표기)가 든 입력이 폼 재렌더 시 잘려 나감

**위치** `admin.html:117`

**재현** http://localhost:4173/admin.html 열기 → '제품명' 칸에 GEPRC Mark5 5" 프레임 입력(base.name에 저장됨) → 상단 '카테고리' 셀렉트를 frame으로 변경(admin.html:113 → switchCat → renderForm이 baseForm.innerHTML 재생성). 재렌더된 제품명 input의 value가 'GEPRC Mark5 5'로 잘리고 나머지가 <input value="GEPRC Mark5 5" 프레임"="" placeholder="…"> 처럼 별도 속성으로 파싱된다. 이 상태에서 해당 칸에 한 글자라도 입력하면 oninput=setBase('name',this.value)(admin.html:117)가 잘린 값을 base.name에 덮어쓰고, 우측 '2. 붙여넣을 JSON'(#out, admin.html:160)의 name이 경고 없이 "GEPRC Mark5 5"로 바뀐다. id/브랜드/태그/사진 URL/알리 상품 ID/알리 제휴 링크(116·118·122·123·124·125줄)와 spec 입력(100·103·105줄)도 동일.

**근거** `<label>제품명 <b class="req-star">*</b><input value="${base.name}" placeholder="iFlight XING2 2207 1855KV" oninput="setBase('name',this.value)"></label>`

**수정안** renderForm의 모든 value="${base.X}" 를 value="${App.esc(base.X)}" 로 감싼다(116~125줄). inputFor의 value="${v ?? ''}", value="${v ? v.join(', ') : ''}"(100·103·105줄)도 동일하게 App.esc 적용.

<details><summary>검증 로그</summary>

admin.html:116-125를 직접 확인함. 전부 value="${base.id}", value="${base.name}" … 식으로 App.esc 없이 innerHTML에 박힌다(같은 파일 166·177·181줄에서는 App.esc를 쓰고 있어 누락임이 명확). renderForm은 switchCat(133-137줄) / resetForm(189-193줄) / loadSample에서 재호출되어 baseForm.innerHTML을 통째로 다시 만들므로 재렌더 시점에 값이 파싱된다. 큰따옴표가 들어가면 value 속성이 첫 " 에서 끊기고 뒤 문자열이 별도 속성으로 파싱된다. 이후 oninput="setBase('name',this.value)"(117줄)가 잘린 값을 base에 덮어쓰고 buildPart(144줄)가 그대로 JSON에 반영한다. inputFor의 100·103·105줄(value="${v ?? ''}" 등)도 동일하게 미이스케이프.
</details>

### 19. bool 스펙 셀렉트가 '아니오'를 선택된 것처럼 보여주지만 값이 저장되지 않아, JSON에서 필수 필드가 빠지고 원인 불명의 검증 오류가 뜸

**위치** `admin.html:92`

**재현** http://localhost:4173/admin.html 열기 → 카테고리 셀렉트를 'FC'로 변경(switchCat이 spec을 비우고 renderForm 재실행) → 'ESC 내장(AIO) *' 셀렉트는 화면상 '아니오'가 선택돼 보이고 select.value==='false' 이지만 setSpec이 호출된 적이 없어 spec.integrated_esc는 undefined다. 결과: (1) 우측 '✅ 스키마 검사'에 ❌ '(id 없음): spec.integrated_esc 누락 (fc 필수)'가 뜨는데(app.js:695) 사용자는 화면상 값을 골라둔 상태라 원인을 알 수 없고, (2) '2. 붙여넣을 JSON'(#out)의 spec에 integrated_esc 키가 아예 없다. 셀렉트를 '예'로 바꿨다가 다시 '아니오'로 되돌려 onchange를 강제 발생시켜야 해소된다. radio 카테고리의 '외장 모듈 베이'(module_bay, req+bool)도 동일 증상. 단 rx의 telemetry는 SCHEMA.rx에서 opt이므로 검증 오류는 나지 않고 'JSON에서 조용히 빠지는' 화면·상태 불일치만 발생한다(후보 원문의 rx 부분은 과장).

**근거** `input = `<select onchange="setSpec('${f}', this.value==='true')">       <option value="false" ${v === false ? 'selected' : ''}>아니오</option>`

**수정안** 미선택 상태를 명시적으로 표현한다: 첫 옵션을 <option value="" selected>— 선택 —</option>로 두고 setSpec에서 ''는 삭제 처리(현재 로직 그대로)하거나, 반대로 renderForm 시 필수 bool 필드는 spec[f]가 undefined면 false로 초기화(setSpec(f,false))해서 화면과 상태를 일치시킨다.

<details><summary>검증 로그</summary>

admin.html:90-93 inputFor의 bool 분기는 <option value="false" ${v===false?'selected':''}> / <option value="true" ${v===true?'selected':''}> 뿐이라 spec[f]가 undefined일 때 어느 option에도 selected가 없다 → 브라우저가 첫 option('아니오')을 기본 선택하지만 change 이벤트는 발생하지 않아 setSpec이 호출되지 않는다. 같은 함수의 enum 분기(94-97줄)는 <option value="">— 선택 —</option>를 두어 이 문제를 피하고 있어 bool만 누락임이 대비된다. switchCat(135줄)이 spec을 전부 delete하므로 카테고리 변경 직후 항상 undefined 상태다. app.js:656 SCHEMA.fc는 req에 integrated_esc를 포함하고 bool:['integrated_esc']이며, validatePart(app.js:695)가 p.spec[f]===undefined면 'spec.integrated_esc 누락 (fc 필수)'를 push한다. buildPart(admin.html:144)는 spec:{...spec}이므로 키 자체가 빠진다. SCHEMA.radio(659줄)의 module_bay도 req+bool로 동일.
</details>

### 20. gemfan-4024-3blade(4인치 프롭 4세트) 가격 68,786원이 tbs-source-one-v5(5인치 카본 프레임)의 가격과 정확히 동일한 잘못 복사된 값이다

**위치** `data/parts.json:4630`

**재현** http://localhost:4173/ranking.html?cat=prop (또는 builder.html 프롭 선택 목록) → 'Gemfan 4024 3날 (4세트)'가 ₩68,786으로 뜬다. 같은 카테고리 나머지 11개는 ₩2,400~₩8,822이므로 8~28배다. builder.html에서 이 프롭을 선택하면 app.js:325-337 buildSummary가 minPrice*qty(prop은 qty 미지정=1)로 ₩68,786을 견적에 그대로 더해, 프롭 한 항목이 GEPRC Cinebot30 프레임(₩39,900)보다 비싸게 계산된다. 값이 오류라는 근거: gemfan-4024-3blade에는 ali_id·links·offers가 없어 68786의 출처가 데이터에 없는데, 이 비라운드 값이 카테고리가 다른 tbs-source-one-v5의 price.aliexpress와 정확히 같다.

**근거** `"price": {     "aliexpress": 68786    },   ← line 19 tbs-source-one-v5 의 값과 동일, offers/links/ali_id 없음`

**수정안** gemfan-4024-3blade의 price.aliexpress를 다른 프롭과 같은 수준(수천 원대)으로 정정한다. 서로 다른 카테고리 부품이 동일한 비-라운드 가격을 공유하는지 검사하는 스크립트를 데이터 갱신 파이프라인에 추가할 것.

<details><summary>검증 로그</summary>

데이터 확인: gemfan-4024-3blade는 {"name":"Gemfan 4024 3날 (4세트)","weight_g":5,"spec":{"size_inch":4,"blades":3},"price":{"aliexpress":68786}} 이고 ali_id·links·offers가 없다(있는 건 검색어 q뿐). category:'prop' 12개 중 나머지 11개는 2400~8822원(gemfan-1610-whoop 2400 … hqprop-7x4x3 8822)이라 68786은 유일한 자릿수 이탈이다. 그리고 68786은 비라운드 값인데 카테고리가 다른 tbs-source-one-v5(ali_id 1005006268354115·offers 보유)의 price.aliexpress와 정확히 일치한다 — 4번 항목과 동일한 '출처 없는 부품이 출처 있는 부품의 값을 그대로 갖고 있는' 패턴. 코드 확인: app.js:14 CATEGORIES.prop은 qty가 없어 1로 계산되고, app.js:325-337 buildSummary는 minPrice(p)*qty를 그대로 더하므로 이 값이 견적에 1회 그대로 반영된다.
</details>

### 21. --resolve --only 로 잘못된 오퍼를 제거해도 조기 return 때문에 parts.json 에 저장되지 않는다

**위치** `tools/ali-sync.js:328`

**재현** tools/.env 에 유효한 ALI 키가 있는 상태에서 `node tools/ali-sync.js --resolve --only iflight-xing2-2207`(오퍼가 이미 있는 부품 하나만 지정) 실행 → pickOffers 가 빈 배열을 반환하면(가격 게이트 0.5~2.0배 밖이거나 titleMatch/catOk 탈락) 콘솔에 '⚠ iflight-xing2-2207: 정품 오퍼 없음 → 기존 오퍼 제거(검색 폴백)' 가 찍힌다. 그러나 resolved=0, targets=0 이므로 328~331줄에서 '동기화할 부품이 없습니다' 를 출력하고 즉시 return → fs.writeFileSync(360줄) 미실행. 실행 후 parts.json 을 열어보면 offers/ali_id/links.aliexpress 가 그대로 남아 있다(콘솔은 제거했다고 보고). 즉 '틀린 상품 제휴 링크 제거'가 영구 반영되지 않는다. --only 에 지정한 부품이 전부 실패할 때만 발생하며, 하나라도 성공(resolved>0)하면 저장된다.

**근거** `if (!targets.length && !resolved) {     console.log('동기화할 부품이 없습니다. ...');     return;   }   // ← 359줄의 if (!DRY && (updated || resolved || (ONLY && skipped))) 에 도달 못 함`

**수정안** 조기 return 조건을 `if (!targets.length && !resolved && !(ONLY && skipped))` 로 좁히거나, return 전에 변경분 저장 로직을 먼저 수행한다.

<details><summary>검증 로그</summary>

코드·데이터 모두 확증. ali-sync.js:310~313 에서 `ONLY && p.offers` 일 때 p.offers/p.ali_id/p.links.aliexpress 를 메모리에서 삭제하고 '기존 오퍼 제거(검색 폴백)' 를 출력하지만, resolved 는 증가하지 않고 skipped 만 증가한다(308줄). 326줄 `const targets = doc.parts.filter((p) => p.ali_id && !p.offers)` 를 실제 parts.json 으로 계산해보니 **0개**이며(스크립트로 확인), 방금 지운 부품도 ali_id 가 삭제돼 여기 안 잡힌다. 따라서 328줄 `if (!targets.length && !resolved)` 이 참 → 330줄 return → 359줄의 `if (!DRY && (updated || resolved || (ONLY && skipped)))` 저장 블록에 도달하지 못한다. `ONLY && skipped` 조건은 이 경로에서 사실상 죽은 코드다.
</details>

### 22. 쿠팡 가격에 쉼표가 든 숫자를 넣으면 NaN 이 되어 가격 검증을 통과하고 parts.json 에 null 로 기록된다

**위치** `tools/register.js:257`

**재현** http://localhost:4180 → '➕ 새 부품 추가' → 카테고리/이름/브랜드/id/무게 를 정상 입력하고 알리 링크 3칸은 모두 비운 채 '쿠팡 가격(원)' 에 `45,000`(또는 `45000원`)을 입력 → '부품 추가' 클릭. Number('45,000')=NaN 이지만 262줄 검증(typeof NaN==='number')을 통과해 '가격이 없습니다' 400 이 뜨지 않고 '✅ "..." 추가됨' 이 표시된다. 이후 data/parts.json 을 열면 해당 부품이 "price": {"coupang": null} 로 저장돼 있고, 사이트에서 그 부품 카드는 '판매처 정보 없음'만 뜨며 빌더 견적 합계(app.js openBuyListModal/minLinkedPrice)에서도 제외된다. 동일하게 모터 KV 칸에 `1855KV` 를 넣으면 spec.kv 가 null 로 저장된다.

**근거** `if (coupang != null && coupang !== '') np.price.coupang = Number(coupang);`

**수정안** /api/store 처럼 String(coupang).replace(/[^0-9.]/g,'') 로 정제한 뒤 Number.isFinite(v) && v > 0 일 때만 기록하고, 아니면 400 으로 거절한다. rating/rating_count/spec 숫자 필드도 서버에서 Number.isFinite 검사를 거쳐 NaN 을 저장하지 않게 한다.

<details><summary>검증 로그</summary>

코드 확증. register.js:257 `if (coupang != null && coupang !== '') np.price.coupang = Number(coupang);` — 정제 없음. 262줄 검증은 `if (!Object.values(np.price).some((v) => typeof v === 'number'))` 인데 typeof NaN === 'number' 라 NaN 하나만 있어도 통과한다(실제 평가: Object.values({coupang:NaN}).some(v=>typeof v==='number') === true). 263줄 push 후 265줄 writeParts → JSON.stringify(NaN) === 'null' 이므로 parts.json 에 "price":{"coupang":null} 이 기록된다. 같은 파일 224줄 /api/store 는 `Number(String(price).replace(/[^0-9.]/g,''))` + `!isNaN(pr) && pr > 0` 로 정제하는데 addpart 경로에만 그 처리가 없어 불일치도 확인됐다. 프론트 영향도 확인: assets/app.js:243 storeButtons 의 `.filter(([, v]) => v != null)` 와 204~207줄 openBuyListModal 의 `v != null` 필터가 null 을 걸러내므로 그 부품은 '판매처 정보 없음'(249줄)만 뜨고 견적 합계에서도 빠진다. 참고로 현재 parts.json 에 null 가격은 아직 없어 '기존 데이터 손상'은 아니고, 입력에 의해 새로 발생하는 버그다. 프론트 503줄 `spec[f]=Number(v)` 도 동일 결함(클라이언트 JSON.stringify 가 NaN→null 로 보냄).
</details>

### 23. 읽기-수정-쓰기 사이에 await 가 있어 동시 요청 시 먼저 끝난 저장이 통째로 사라진다

**위치** `tools/register.js:204`

**재현** register.js 서버를 띄운 상태에서: (A) 부품 X 행의 슬롯에 알리 공유 링크(s.click…)를 붙여넣고 '💾 저장' 클릭 → '알리에서 상품 정보 받는 중…' 이 뜬 동안(resolveTarget 의 리다이렉트 추적 + productdetail.get 호출로 보통 3~15초), (B) 응답이 오기 전에 다른 부품 Y 행의 '💾 저장'(또는 사진 URL '적용')을 클릭한다. 두 요청 모두 저장 이전 스냅샷을 들고 있다가 B 가 나중에 writeParts 하면서 A 의 변경을 덮어쓴다. 화면에는 두 행 모두 '✅ 저장 완료' 가 뜨지만 parts.json 에는 B 의 결과만 남는다(새로고침하면 X 는 원래대로). curl 로 결정적으로 재현 가능: 서로 다른 부품 id 로 POST /api/save 두 개를 거의 동시에 보내면 먼저 완료된 쪽의 offers 변경이 사라진다.

**근거** `const doc = readParts();  … const offers = await offersFromUrls(clean);  … writeParts(doc);`

**수정안** 쓰기 직전에 parts.json 을 다시 읽어 해당 부품 객체만 갱신하거나(또는 요청을 직렬화하는 큐/락), 최소한 writeParts 를 parts.json.tmp 에 쓰고 fs.renameSync 로 교체하는 원자적 쓰기 + 직전 사본 백업으로 바꾼다.

<details><summary>검증 로그</summary>

lost-update 자체는 코드로 확증. /api/save 는 194줄 readParts() → 198줄 `await offersFromUrls(clean)`(resolveTarget 이 공유링크면 페이지 fetch 까지, 이어서 알리 API 호출로 수 초 소요) → 203줄 `await autoPhoto`(이미지 HTTP 다운로드) → 204줄 writeParts(doc) 로 문서 전체를 덮어쓴다. /api/addpart 도 242줄 read → 258줄 await → 264줄 await autoPhoto → 265줄 write 로 창이 더 넓다. 프론트(419~429줄 save)는 요청 중 다른 행 버튼을 비활성화하지 않고 전역 큐도 없으며, 서버에도 락·재읽기가 없다. 따라서 두 요청이 겹치면 나중에 끝난 쪽이 앞선 쪽의 변경을 지운다. 다만 후보의 곁가지 주장 두 개는 기각한다: (1) /api/photo 는 dataUrl(파일 업로드) 경로에선 readParts~writeParts 사이에 await 가 없어 경합 창이 없다(URL 경로 184줄만 해당). (2) 'writeFileSync 중 Ctrl+C 로 파일이 잘린다'는 근거 없음 — writeFileSync 는 동기 호출이라 JS 스레드가 블록되고 SIGINT 는 그 뒤에 처리된다. 확인된 결함은 동시 저장 시의 변경 유실뿐이다.
</details>

### 24. 호환 통과 시 초록으로 강조되어야 할 담기 버튼(.btn.buy-pass)이 선언 순서 때문에 전혀 적용되지 않음

**위치** `assets/style.css:313`

**재현** http://localhost:4173/builder.html 에서 호환 오류(lv==='err') 0건 상태로 frame/motor/fc/rx/vtx/battery/prop 중 4개 이상 선택 → builder.html:143~145 조건 충족으로 버튼 문구가 '✅ 호환 통과 — ₩… 한 번에 담기'로 바뀌고 buy-pass 클래스가 붙지만, 배경색은 계속 파랑(rgb(12,132,214))이고 초록(--good)으로 절대 바뀌지 않음. hover 시에도 --cta-hover 만 적용됨.

**근거** `.btn.buy-pass { background: var(--good); } .btn.buy-pass:hover { background: var(--good-ink); }   /* 403~404행의 .btn.primary / .btn.primary:hover 가 뒤에 와서 덮어씀 */`

**수정안** .btn.buy-pass / .btn.buy-pass:hover 규칙을 .btn.primary 규칙들 아래로 옮기거나, 선택자를 .btn.primary.buy-pass 로 올려 특이도를 확보한다.

<details><summary>검증 로그</summary>

확증. builder.html:38 `<button class="btn primary big" id="buyAllBtn">`, builder.html:145 `buyBtn.classList.add('buy-pass')` → 최종 클래스 `btn primary big buy-pass`. style.css:313 `.btn.buy-pass{background:var(--good)}` 와 style.css:403 `.btn.primary{background:var(--cta)}` 는 특이도가 (0,2,0) 로 동일하고 .btn.primary 가 뒤에 오므로 항상 이김. 브라우저 실측: class='btn primary big buy-pass' → backgroundColor rgb(12,132,214)(=--cta), class='btn big buy-pass' → rgb(26,157,75)(=--good). :hover 도 314행 vs 404행으로 동일 역전. 즉 '호환 통과' 초록 강조 기능이 100% 죽어 있음.
</details>

### 25. 조합 상세 페이지의 카테고리 배지 .b-cat 이 CSS 범위 밖이라 스타일이 하나도 안 먹음

**위치** `build.html:88`

**재현** http://localhost:4173/build.html?id=starter-4s-analog 접속 → 제목 '가성비 입문 5인치' 위 줄의 '입문' 이 파란 알약 배지가 아니라 16px 본문 글씨로 렌더됨. 바로 옆 '✓ 17개 규칙 전부 통과'(.badge good, style.css:255)는 정상 배지라 한 줄 안에서 두 요소의 형태가 어긋남. builds.json 의 다른 id(freestyle-6s-hd 등)도 동일.

**근거** `<span class="b-cat">${App.esc(build.category || (isMine ? '내 빌드' : '조합'))}</span>`

**수정안** style.css:242 의 선택자를 `.build-card .b-cat, .bh-top .b-cat` 로 넓히거나 `.b-cat` 단독 선언으로 바꾼다(align-self 는 .build-card 안에서만 필요하므로 분리).

<details><summary>검증 로그</summary>

확증. style.css 에서 .b-cat 규칙은 242행 `.build-card .b-cat` 하나뿐(grep 확인). build.html:24 는 `<div class="build-head" id="head">` 이고 조상에 .build-card 가 없음(build.html:20~24: main.wrap > .part-layout > #mainCol > .build-head). build.html:88 이 그 안 .bh-top(style.css:715)에 .b-cat 을 넣음. 실측(http://localhost:4173/build.html?id=starter-4s-analog): .b-cat 의 parent='bh-top', backgroundColor rgba(0,0,0,0), padding 0px, borderRadius 0px, fontSize 16px, fontWeight 400, text='입문' → 배지 스타일 전무. data/builds.json 7개 항목 모두 category 값 보유(7:입문, 32:프리스타일, 59:마이크로, 85:시네웁, 110:레이싱, 135:프리스타일, 161:장거리)이므로 항상 재현.
</details>

### 26. 홈 히어로 검색창의 '검색' 버튼이 입력 텍스트 영역을 16px 덮어 입력한 글자 끝과 커서가 가려짐

**위치** `assets/style.css:190`

**재현** 375px 폭(모바일)에서 http://localhost:4173/index.html 접속 → 히어로 검색창에 '2207 1855KV iFlight XING2 모터 최저가 검색어'처럼 칸을 넘는 문자열을 입력 → 텍스트가 스크롤되며 캐럿이 content-box 오른쪽 끝 x=322 에 고정되는데 불투명한 파란 '검색' 버튼이 x=306 부터 덮고 있어, 커서와 마지막 1글자 남짓(약 16px)이 버튼 뒤로 들어가 보이지 않음. padding-right 52px < 버튼 점유폭 7+61.9=68.9px 가 원인. 데스크톱(667px)도 겹침 폭 동일.

**근거** `  width: 100%; padding: 15px 52px 15px 20px;   /* .hero-search .go 는 right:7px + padding:0 16px 로 실측 폭 62px → 69px 필요 */`

**수정안** .hero-search input 의 padding-right 를 최소 76px 로 늘리거나, .hero-search .go 의 padding 을 줄이고 font-size 를 명시해 폭을 45px 이하로 고정한다.

<details><summary>검증 로그</summary>

확증. style.css:190 `.hero-search input { padding: 15px 52px 15px 20px }`, :195~197 `.hero-search .go { position:absolute; right:7px; padding:0 16px; background:var(--cta) }`(불투명). 실측 375×812: input content-box 오른쪽 끝 x=322.0, .go 버튼 left=306.1 / width=61.9 → 15.9px 겹침. document.elementFromPoint(308, 입력창 중앙) → BUTTON.go 반환(버튼이 위에 그려짐). 667px 뷰포트에서도 겹침 15.875px 로 동일(버튼이 절대배치라 폭 무관). 실제 오버플로 확인: value='2207 1855KV iFlight XING2 모터 최저가 검색어' + 커서 끝으로 이동 시 scrollLeft=31, scrollWidth=404 > clientWidth=373 → 캐럿이 content-box 오른쪽 끝(x=322)에 놓여 버튼 뒤로 숨음.
</details>

### 27. 랭킹·용어사전 검색 입력이 outline:none 만 있고 :focus 스타일이 없어 키보드 포커스가 전혀 표시되지 않음

**위치** `ranking.html:28`

**재현** http://localhost:4173/ranking.html 에서 Tab 키로 검색 입력(#q)까지 이동 → 포커스가 실제로 들어갔는데도(activeElement=#q) outline/border/box-shadow 어느 것도 변하지 않아 화면상 현재 위치를 알 수 없음. http://localhost:4173/glossary.html 의 용어 검색 입력(glossary.html:31)도 동일. 같은 사이트의 .hero-search input(style.css:194)·.modal-tools input(447)·.range-in input(785)은 :focus 에서 border-color 가 --accent 로 바뀌므로 동작이 갈림.

**근거** `<input id="q" placeholder="검색…" style="background:var(--surface);border:1px solid var(--line);border-radius:20px;padding:7px 15px;color:var(--ink);font-size:13px;outline:none;min-width:200px">`

**수정안** 인라인 style 대신 클래스(예: .pill-input)로 빼고 `.pill-input:focus { border-color: var(--accent) }` 를 style.css 에 추가한다. ranking.html:28, glossary.html:31 둘 다.

<details><summary>검증 로그</summary>

확증. ranking.html:28 과 glossary.html:31 의 인라인 style 에 `outline:none` 이 있고, 이 요소들은 클래스가 없는 `#q` 라서 style.css 의 어떤 :focus 규칙(133/194/447/480/593/623/785/818행이 전부)에도 매칭되지 않음 — 부모는 .rank-tools 로 `.hero-search input:focus` 등과 무관. 실측(http://localhost:4173/ranking.html): focus 전 'none|rgb(226,233,240)|none', focus 후 'none|rgb(226,233,240)|none', document.activeElement.id='q' 로 포커스는 갔는데 outlineStyle·borderColor·boxShadow 모두 완전히 동일.
</details>


## LOW

### 28. ?p= 의 카테고리 이름이 Object.prototype 키면 검증을 통과해, 슬롯은 비어 있는데 견적 총액에 유령 금액이 더해진다

**위치** `builder.html:349`

**재현** 주소창에 http://localhost:4173/builder.html?p=constructor:tbs-source-one-v5 입력. 결과 실측: 슬롯 10개가 전부 '아직 선택 안 함', 견적 내역은 '부품을 선택해 주세요' 인데 '기체 비용'만 ₩68,786 으로 표시(sel = {constructor:'tbs-source-one-v5'}). ?p=constructor:tbs-source-one-v5,toString:dji-goggles-3 이면 기체 비용 ₩818,686 · 총액 ₩1,568,586. 예외 없이 조용히 어긋나며 replaceState로 URL에 그대로 고정된다. 정상 UI로는 생성되지 않는 주소이므로 실제 피해는 조작된 공유 링크 한정.

**근거** `if (App.CATEGORIES[cat] && App.byId(id)) sel[cat] = id;`

**수정안** 프로토타입 상속 키를 배제한다: ORDER.includes(cat) 또는 Object.prototype.hasOwnProperty.call(App.CATEGORIES, cat) 로 검사. (app.js buildSummary의 CATEGORIES[cat].qty 접근도 같은 가드가 필요)

<details><summary>검증 로그</summary>

확증(진입은 의도적으로 만든 URL 한정). builder.html:349의 가드가 `App.CATEGORIES[cat]` 진위만 보므로 'constructor'/'toString' 같은 프로토타입 상속 키가 통과한다(App.CATEGORIES는 app.js:5의 평범한 객체 리터럴, Object.create(null) 아님). currentParts()(74-77행)는 ORDER 배열만 순회해 슬롯은 비지만, app.js:325-339 buildSummary는 `Object.entries(partsMap)` 로 sel 전체를 돌면서 `CATEGORIES[cat].qty || 1`(undefined→1), `CATEGORIES[cat].offboard`(undefined→falsy) 를 거쳐 airframe에 금액을 더한다. localhost:4173 실측 두 건 모두 재현: (a) ?p=constructor:tbs-source-one-v5 → 슬롯 10개 전부 '아직 선택 안 함', sumRows '부품을 선택해 주세요' 인데 기체 비용 ₩68,786. (b) ?p=constructor:tbs-source-one-v5,toString:dji-goggles-3 → 기체 비용 ₩818,686, '처음 시작할 때 총액 ₩1,568,586'. 예외는 던지지 않고 조용히 틀린 금액만 나오며, 184행 replaceState가 이 잘못된 주소를 다시 URL에 고정한다. 다만 사이트가 이런 링크를 생성하는 곳은 없어 실사용 도달 경로는 조작된 링크뿐이다(원인 라인은 후보 2와 동일).
</details>

### 29. 첫 저장 800ms 뒤 뜨는 뉴스레터 모달이 App.openSignup 내부의 closeModal()로 사용자가 방금 연 부품 선택 모달을 지우고 대체한다

**위치** `builder.html:324`

**재현** localStorage에서 fpvpick_nl_prompted를 지운 상태(첫 방문)로 builder.html을 연다. 부품을 고르고 [💾 내 빌드로 저장] → 이름 입력 → [저장]. 저장 모달이 닫힌 뒤 0.8초 이내에 아무 슬롯의 [변경]/[+ 선택]을 클릭한다. 실측(저장 후 300ms에 픽커 오픈): 300ms 시점 .modal-back 1개, modal-head='🌀 모터 선택' → 900ms 시점 .modal-back 여전히 1개인데 modal-head='📬 소식 받기'. 사용자가 방금 연 부품 선택 모달이 검색어·필터 상태와 함께 통째로 사라지고 뉴스레터 모달로 교체된다.

**근거** `setTimeout(() => App.openSignup('주간 특가 뉴스레터', '저장한 조합, 특가에 사는 게 제일 쌉니다 — …'), 800);`

**수정안** 타이머 발화 시점에 다른 모달이 떠 있으면 건너뛴다: setTimeout(() => { if (!document.querySelector('.modal-back')) App.openSignup(...); }, 800) — 그리고 fpvpick_nl_prompted 플래그는 실제로 띄웠을 때 기록한다.

<details><summary>검증 로그</summary>

확증. builder.html:321-326에서 첫 저장 시 `setTimeout(() => App.openSignup(...), 800)` 을 걸고, app.js:395-397 openSignup은 첫 줄에서 `closeModal()` 을 호출하며 app.js:628 `closeModal(){ document.querySelectorAll('.modal-back').forEach(m=>m.remove()); }` 는 조건 없이 열려 있는 모달을 전부 제거한다. 타이머 발화 시점에 다른 모달이 있는지 검사하는 가드가 없다. localhost:4173에서 실측: fpvpick_nl_prompted 제거 후 저장 → 300ms에 openPicker('motor') 실행 시 modal-back 1개 / modal-head '🌀 모터 선택', 900ms 시점에 modal-back 1개 / modal-head '📬 소식 받기' — 사용자가 연 픽커가 제거되고 뉴스레터로 교체됨을 확인. 또한 323행에서 플래그를 실제 노출 전에 먼저 기록하므로 이 케이스에선 뉴스레터가 사실상 스킵된 셈이 되고 다시는 뜨지 않는다. 저장 직후 슬롯 버튼을 누르는 건 흔한 연속 조작이라 800ms 창은 실제로 걸릴 수 있다.
</details>

### 30. 스펙표 fmtV에 style 분기가 없어 프레임 상세의 '용도'가 한국어 페이지에 freestyle/cinewhoop 등 영문 원본값으로 표시됨

**위치** `part.html:137`

**재현** http://localhost:4173/part.html?id=geprc-mark5-frame 접속 → '📋 스펙' 표(#specTable)에 '용도 | freestyle' 행이 렌더된다. 반면 http://localhost:4173/ranking.html?cat=frame 의 '용도' 필터 칩은 같은 값을 fLabel(ranking.html:70 → App.STYLE_KO)로 '프리스타일'로 보여준다. 원인은 part.html:130-139 fmtV에 k==='style' 분기가 없어 원본 문자열을 그대로 반환하기 때문(137줄에서 system은 App.sysKo로 변환 중). data/parts.json의 frame 14개 전부 해당: freestyle(tbs-source-one-v5, geprc-mark5-frame, axisflying-manta5, impulserc-apex-5, armattan-marmotte-5, iflight-nazgul-evoque-f5), cinewhoop(geprc-cinelog35-frame, geprc-cinebot30-frame), racing(iflight-nazgul5-v3-frame, hglrc-sector5-v3), longrange(iflight-chimera7-frame, flywoo-explorer-lr4), micro(happymodel-mobula8-frame), toothpick(geprc-tinygo-frame).

**근거** `if (k === 'system') return App.sysKo(v);`

**수정안** fmtV에 한 줄 추가: if (k === 'style') return App.STYLE_KO[v] || v;  (App.STYLE_KO는 app.js:1049에서 이미 export 중)

<details><summary>검증 로그</summary>

part.html:130-139 fmtV를 직접 확인함. power_mw_max·mah·size_inch/prop_inch·current_a/esc_current_a·system(137줄 App.sysKo)까지 변환하면서 style 분기만 없어 return v로 원본이 나간다. specKo에 style:'용도'가 있고(125줄) 145-146줄이 spec 전체를 그 테이블에 렌더한다. data/parts.json의 frame 부품 14개 전부 spec.style이 존재하며 값은 freestyle(7)/cinewhoop(2)/racing(2)/longrange(2)/micro(1)/toothpick(1) — 전부 영문. App.STYLE_KO는 app.js:361에 정의되고 1049줄에서 export 중이며, ranking.html:70과 app.js:366(specLine), builds.html:67은 이미 이를 거쳐 한국어로 출력한다. 즉 같은 값이 부품 상세에서만 영문으로 노출된다.
</details>

### 31. admin 의 #testBuild 셀렉트만 outline 은 지워지고 :focus 대체 스타일에서 빠져 포커스 표시가 사라짐

**위치** `assets/style.css:814`

**재현** http://localhost:4173/admin.html 에서 Tab 으로 우측 '🧩 호환성 시험 조합' 의 select#testBuild(admin.html:52)까지 이동 → 포커스가 들어가도 outline·border-color·box-shadow 가 전혀 변하지 않아 아무 표시도 안 남. 반면 좌측 .form-grid 안의 input/select 는 818행 규칙으로 테두리가 --accent 로 바뀜.

**근거** `.form-grid input, .form-grid select, #testBuild {   background: var(--surface-2); border: 1px solid var(--line); border-radius: 8px;   padding: 9px 11px; color: var(--ink); font-size: 13px; font-weight: 400; outline: none; width: 100%;`

**수정안** 818행 선택자를 `.form-grid input:focus, .form-grid select:focus, #testBuild:focus { border-color: var(--accent); }` 로 확장한다.

<details><summary>검증 로그</summary>

확증. style.css:814 선택자에 `#testBuild` 가 포함돼 `outline: none`(816행)이 적용되는데, 818행 대체 규칙은 `.form-grid input:focus, .form-grid select:focus` 뿐. admin.html:52 의 select#testBuild 는 aside > .summary-card 안(admin.html:44~54)이라 .form-grid 밖. 실측(http://localhost:4173/admin.html): s.closest('.form-grid') === null, focus 전 {outline:'none 3px rgb(18,40,63)', border:'rgb(226,233,240)', shadow:'none'}, focus 후 완전 동일(same=true).
</details>

### 32. 제휴 클릭 집계 행이 flex 부모가 아닌 .v-row 에 flex:1 을 줘서 숫자·퍼센트 정렬이 깨짐

**위치** `admin.html:234`

**재현** 부품 상세(예: http://localhost:4173/part.html?id=tmotor-velox-v2-2306-5)에서 구매 버튼을 몇 번 눌러 localStorage 의 fpvpick_aff_stats 를 쌓은 뒤 http://localhost:4173/admin.html 우측 '💰 제휴 클릭 집계' 확인 → 스토어별/페이지별/부품별 행(admin.html:234 row())에서 클릭 수와 %가 오른쪽 끝으로 정렬되지 않고 라벨 바로 뒤에 인라인으로 붙어, 라벨 길이에 따라 숫자 위치가 행마다 들쭉날쭉함. 원인은 .v-row 의 display 가 block 이라 자식의 flex:1 이 무효인 것.

**근거** `const row = (label, n, tot) => `<div class="v-row"><span style="flex:1">${App.esc(label)}</span><b>${n}</b><span style="color:var(--muted);font-size:11px;margin-left:6px">${Math.round((n / tot) * 100)}%</span></div>`;`

**수정안** style.css 의 .v-row 에 `display:flex; align-items:baseline; gap:4px` 를 추가하거나, 집계 행에만 별도 클래스(.v-row.stat)를 만들어 flex 로 선언한다.

<details><summary>검증 로그</summary>

확증. style.css:830 `.v-row { font-size:12px; line-height:1.6; margin-bottom:4px; }` — display 선언 없음(.v-row 규칙은 830/831 두 개가 전부, grep 확인). admin.html:234 는 자식 span 에 `style="flex:1"` 을 주지만 부모가 block 이라 무시됨. 실측(http://localhost:4173/admin.html): 동일 마크업의 .v-row computed display = 'block'. 결과적으로 라벨·개수·퍼센트가 인라인으로 줄줄이 붙어 행마다 숫자 x위치가 달라짐. 전제 데이터도 실재: 이 브라우저 localStorage 에 fpvpick_aff_stats 키가 이미 존재하며, app.js 의 goStore 경로가 이를 누적함.
</details>


## 기각된 후보 (거짓 양성)

- **배터리 미선택 시 cells를 모터의 cells_max로 추정해, 사용자가 고르지도 않은 셀 수를 사실인 것처럼 단정하는 호환성 문구가 나온다** — app.js:746-748 은 주석 `/* 조합의 기준값 — 선택 안 된 항목은 다른 부품에서 추정 */` 과 함께 의도적으로 선언된 폴백이고, 같은 방식이 propIn(749-751)에도 동일하게 적용된 설계다. 지적된 출력이 잘못된 계산도 아니다: flywoo-nin-1404(spec kv 4850, cells_min 2, cells_max 4, prop_inch 3.5) + flywoo-explorer-lr4(size_inch 4)에서 target=55000/(4*4)=3437.5, r=4850/3437.5≈1.41>1.3 →
- **render()의 URL 동기화가 ?mine= / ?build= 를 즉시 ?p= 로 덮어써 편집 컨텍스트가 유실되고, 새로고침 후 저장하면 같은 빌드가 중복 생성된다** — 반박. 재현의 전제인 '조합 갤러리에서 내 빌드를 열면 builder.html?mine=mb-xxx 로 들어온다'가 코드상 존재하지 않는다. 전 파일 grep 결과 'mine=' 을 생성하는 곳은 app.js:375 `const href = mine ? 'build.html?mine='+b.id : 'build.html?id='+b.id` 와 part.html:184 `href="build.html?mine=${b.id}"` 뿐으로 모두 build.html이다. 그리고 build.html에서 빌더로 가는 유일한 경로는 51/173행
- **price.aliexpress가 offers 최저가가 아니라 offers[0].price로 채워져 있어, 카드·랭킹·조합 견적·구매바 가격이 최대 54.5% 부풀려 표시된다** — 전제가 데이터로 반박된다. 이 주장은 offers.aliexpress가 '같은 제품의 다른 판매자'라는 가정 위에서만 '부풀려진 가격'이 되는데, 최대 근거로 든 hdzero-goggles의 ₩607,026 오퍼는 title이 'HDZero BOXPRO/BOXPRO+ FPV 고글 올인원 디지털 아날로그 HDMI 수신기 박스형'으로 offers[0]의 'HDZero FPV 고글 2 - 1080P 90HZ OLED 디스플레이'와 아예 다른 제품이다(박스형 vs 고글2). emax-eco-ii-2207(30289/46926/19313/2
- **tmotor-1507-2700의 spec.mount='12x12'를 받아주는 프레임이 카탈로그에 하나도 없어, 이 모터는 어떤 프레임과 조합해도 항상 호환 오류가 뜬다** — 도메인 사실은 맞지만(motor 18개 중 mount '12x12'는 tmotor-1507-2700 하나뿐이고, frame 14개의 motor_mount는 16x16 10개·9x9 4개뿐), '버그'로 볼 수 없고 보고된 영향도 코드로 반박된다. (1) app.js:845-849 '모터 마운트' 규칙은 12x12 모터가 16x16/9x9 프레임에 실제로 안 맞는다는 사실을 정확히 보고하는 것이므로 잘못된 결과가 아니다 — 결함이 아니라 카탈로그에 12x12 프레임이 없다는 데이터 커버리지 공백이다. (2) '저장·공유가 불가능한 부
---

## 브라우저 실측으로 별도 확인한 건

감사 워크플로와 병행해 로컬 서버(:4173)에서 직접 조작하며 확인한 것들.

### A. 250g 판정이 배터리 없이도 나온다 — 법적으로 틀린 답
`builder.html:177-179`

배터리를 안 고르면 그 무게를 빼고 계산하는데, 라벨은 그대로 "기체 무게 (배터리 포함)"이다.
`cinelog35-dji-o3` 조합에서 배터리만 빼면 **184g → "✓ 250g 미만 — 조종자격 불요 구간"**.
실제 배터리(Tattu 4S 1550, 183g)를 넣으면 **367g**으로 4종 자격이 필요하다.
사이트 간판 기능이 반대로 답한다.

### B. 경고(warn)가 "통과" 판정을 못 막는다 — 3곳
- `builder.html:143` — `err`만 세어 `✅ 호환 통과` CTA를 띄운다.
  실측: XT30 커넥터 용융 경고가 바로 아래 떠 있는데 위에는 `✅ 호환 통과 — ₩532,620`.
- `build.html:89` — 같은 방식으로 `✓ … 전부 통과` 배지.
- `builder.html:300` — 저장 모달 `호환성 이상 없음`.

### C. "17개 규칙 전부 통과"는 하드코딩된 거짓 숫자
`build.html:90`. 실제 실행 규칙 수는 조합마다 12~14개. 큐레이션 7개 조합 최대가 14라 17은 나올 수 없다.

### D. 부품 0개인 빌드가 84점 + "전부 통과"
`build.html:161` — `Math.max(5, 90 - errs*20 - warns*6)`.
빈 빌드는 "부품을 선택하면 검사합니다"가 warn 1건으로 세어져 90-6=**84점**.
동시에 `🛒 전체 부품 한 번에 담기 — ₩0` 버튼도 뜬다.

### E. 호환성 결과가 6건에서 잘리고 안내가 없다
`build.html:168` `.slice(0, 6)`. cinelog35는 12건 중 6건만 보인다. "더 보기"가 없다.

### F. 필수 부품 누락을 지적하는 규칙이 없다
`app.js compatCheck()`에 "ESC가 없다 / 배터리가 없다" 규칙이 없어 미완성 조합이 "전 항목 통과"를 받는다. A·B의 뿌리.

### G. `fpvpick-export/` 오프라인 배포본이 깨져 있다
- `build.html`이 통째로 빠져 있다 → 배포본의 **모든 조합 카드 링크가 404**
- `data/bundle.js`가 2026-07-22자 → 부품·오퍼·제휴 딥링크가 전부 옛날 것
- 재생성 스크립트가 저장소에 없다

---

## 이상 없음으로 확인한 것

- 부품 118개 `validateParts` 오류 **0건**
- `builds.json`·`reviews.json`의 끊어진 부품 참조 **0건**
- 전 페이지 콘솔 에러 **0건**
- `price`의 스토어 키 3종 모두 `STORES` 안에 있음 (렌더 크래시 후보 없음)
- `?p=`에 `<img src=x onerror=…>` 주입 시도 → 이스케이프됨
- 담기 CTA 금액 = 구매 모달 합계 (₩532,620 일치)
- 랭킹 스펙 필터(과거 파손 이력) 정상 동작
- 다크/라이트 CSS 변수 양쪽 모두 정의됨
- 모바일 375px에서 문서 가로 스크롤 없음

---

## 수정 완료 (2026-07-27)

Critical + High 범위. 전부 브라우저에서 재현 → 수정 → 재검증했습니다.

| # | 내용 | 수정 위치 | 검증 |
|---|---|---|---|
| C1 | 정렬 없이 `offers[0]`에 "최저가" 배지 → 12개 부품 오표기 | `app.js offerList()` 가격 오름차순 재정렬 + `ali-sync.js pickOffers()` 출력 정렬 + `parts.json` 12건 재정렬·`price`/`links` 보정 | hdzero-goggles ₩1,333,859 → **₩607,026**이 최저가로. 118개 전수 검사 오표기 **0건** |
| H1 | 두 번째 저장이 첫 빌드를 덮어써 소실 | `builder.html` 저장 모달에 "덮어쓰기 / 새 빌드로 저장" 선택 추가 | 빌드 A·B 연속 저장 → **둘 다 보존** |
| H2 | 가격 0 오퍼만 있으면 가격이 아예 안 뜸 | `app.js offerList()` — 유효 가격 오퍼가 없으면 `storeButtons()` 폴백 | geprc-mark5-frame "가격 확인" → **₩86,941** |
| H3 | 샘플가 오염 2건 (프레임 가격이 복사됨) | `parts.json` — RP1 86,941→**12,900**, Gemfan 4024 68,786→**3,600** | 랭킹 정상, "5만원 이하" 필터에 RP1 포함(65개) |
| H4 | 다크모드 용어 툴팁 흰 배경+흰 글자 | `style.css` `.gloss-tip` 배경을 `var(--ink)` 대신 고정 어두운 값 + 다크 override | 다크 배경 `#1d2a3d` / 글자 흰색 |
| H5 | 세로 짧은 화면에서 모달 저장 버튼에 도달 불가 | `style.css` `.modal > .email-form, .modal > .info-body { overflow-y:auto; min-height:0 }` | 667×375에서 폼 스크롤 생성, 제출 버튼 도달 |
| H6 | register.js가 API 실패를 삼켜 제휴 딥링크 소실 | `offersFromUrls()` — 실패를 그대로 throw, 저장 중단 | 구문 검사 통과, 서버 기동·UI 정상 |
| H7 | 슬롯 3칸 고정이라 4등 오퍼가 삭제됨 | `register.js slotCount()` = max(3, 오퍼 수), `save()`도 동일 적용 | 오퍼 4곳 부품에 **슬롯 4칸** 렌더 |
| — | 에셋 캐시 버전이 낡아 재방문자가 옛 JS/CSS를 받음 | 10개 HTML의 `?v=20260723` → `?v=20260727` | 새 app.js/style.css 로드 확인 |

**회귀 검증**: 부품 118개 전수 `offerList`/`partCard`/`storeButtons`/`specLine` 렌더 — 예외 **0건**, "최저가" 오표기 **0건**. 조합 7개 `buildSummary`/`buildCard` 예외 0건. `validateParts` 오류 **0건**. 전 페이지(홈·빌더·갤러리·조합상세·부품·랭킹·용어·가이드·admin) 콘솔 에러 **0건**.

`parts.json` 백업: `scratchpad/parts.before-offerfix.json`

> ⚠️ RP1·Gemfan 4024 가격은 **동급 제품 범위로 되돌린 샘플값**입니다. `config.js`의 `sampleData`를 `false`로 바꾸기 전에 실제 가격으로 교체하세요.

### 사용자 신고분 (별건)

- **빌더 슬롯에 엉뚱한 카테고리 부품이 들어가는 버그** (감사 #13·#28)
  `builder.html`에 `setSel(cat, id)` 관문을 추가하고 `?p=` · `?build=` · `?mine=` · `pick()` 4개 진입점을 전부 통과시킴.
  검증: `?p=motor:dji-goggles-3` 차단(무게 2025g→정상), `?p=constructor:` 차단, 10개 슬롯 정상 선택 회귀 확인.

---

### 기능 제거로 해소 (2026-07-27 오후)

**무게 표시·250g 판정 기능을 사이트에서 통째로 제거**하기로 결정(사용자 결정 — 250g 규제 정보는 가이드·용어사전의 안내 문구로만 유지).
이에 따라 아래 항목은 수정이 아니라 **기능 삭제로 해소**됨:

- **실측 A. 250g 판정이 배터리 없이도 나온다** — 판정 UI 자체가 사라짐 (builder.html weightRow 제거)
- **#14. 부품 하나만 골라도 무게·250g 배지가 단정 표시** — 동일하게 해소

제거 범위: builder 무게 행·저장 모달 무게 칸, buildSummary의 weight 계산, 조합 카드 AUW·250g 배지,
part.html 스펙표 무게 행, ranking 초경량 필터, builds 250g 필터·저중량 정렬, admin 무게 입력(필수 해제),
index 히어로·규제 섹션·비교표 문구. `parts.json`의 `weight_g` 데이터 자체는 남겨둠(화면 미사용, 되돌리기 가능).
guide.json의 250g→4종 자격 안내와 용어사전 'g250' 항목은 유지.

---

## ~~남은 것 (Medium 16 · Low 5)~~ → 전부 수정 확인 (2026-08-04 실측)

2026-08-04 전수 재검증 결과, 위 MEDIUM·LOW 전 항목과 실측 B~G가 **모두 수정 완료** 상태다.
로컬 서버(:4173) 실측 + 소스 대조로 하나씩 확인:

- #11 offerList 유효 오퍼 폴백 ✓ · #12 trackAffClick incr가 try 안 ✓ · #13/#28 setSel 관문(감사 당일 수정) ✓
- #15 내 빌드 빈 상태 src.length 분기 ✓ · #16 '최신순' 칩 mine 탭 한정 ✓ · #17 공유 링크 ?p= 변환 ✓
- #18 admin App.esc 이스케이프 ✓ · #19 bool 셀렉트 '— 선택 —' 플레이스홀더 ✓ · #20 가격 정정(H3) ✓
- #21 ali-sync --only 조기 return 수정(`!(ONLY && skipped)`) ✓ · #22 register num() 정제+400 ✓
- #23 register 쓰기 직전 재읽기 병합 ✓ · #24 buy-pass 초록 적용(실측 rgb(26,157,75)) ✓
- #25 .b-cat 배지 스타일 적용 ✓ · #26 히어로 검색 padding 80px ✓ · #27 .pill-input:focus ✓
- #29 뉴스레터 모달 modal-back 가드 ✓ · #30 fmtV style 한국어 분기 ✓ · #31 #testBuild:focus ✓ · #32 .v-row flex ✓
- 실측 B: 경고 있으면 '통과' 미표기(builder 분기 확인) ✓ · C: "호환 검사 12개 항목 통과" 실제 개수 ✓
- D: 빈 빌드 점수 '—' 표시 ✓ · E: 호환 결과 13건 전부 렌더(잘림 없음) ✓ · F: 필수 부품 누락 warn 규칙 존재 ✓
- G: fpvpick-export/ 폴더 자체가 제거됨 ✓

### 제휴 링크 전수 검사 (2026-08-04)

- 부품 196개 중 **101개 제휴 딥링크 연결** — 고유 s.click 링크 318개(오퍼 포함) 전부를 HTTP로 리다이렉트 추적,
  **318/318 생존 + 전부 기대한 상품 ID에 정확히 착지** (죽은 링크 0, 오연결 0).
- DJI 계열 7개는 `no_ali` 플래그로 알리 제외(정품몰·쿠팡 전용) — 의도된 설계.
- **나머지 88개는 links.aliexpress 없음** → 구매 버튼이 비제휴 검색 URL로 폴백(수수료 미발생).
  `ali-sync.js --resolve` 2패스 + 키워드 변형 재탐색으로 **7개 추가 연결**(전 오퍼 건별 검수·HTTP 재검증):
  geprc-mark5-frame, geprc-cinelog35-frame, diatone-mamba-mk4-f722, radiomaster-rp3,
  gemfan-1610-whoop, geprc-speedx2-2306e-1860kv, walksnail-avatar-hd-mini-1s2.
  오매칭 4건은 기각·복구(BLS35A 스택 재발, TBS Unify→HGLRC, CNHL 2개묶음, Smart35→CineLog20)
  → 재발 방지로 `no_auto` 플래그 신설(ali-sync가 자동 검색에서 제외, --only 지정·register.js 수동 등록은 허용).
- **최종: 196개 중 딥링크 연결 108개(오퍼 330개 전부 s.click·검증 완료) / 검색 폴백 81 / DJI 제외 7.**
  부수 수정: storeButtons의 알리 태그를 딥링크 있을 때만 '제휴 · 직구', 없으면 '검색 이동'으로(오표기 해소),
  에셋 캐시 버전 `?v=20260804` 일괄 범프.
- 잔여 81개 소진 방법: `node tools/ali-sync.js --resolve`를 날 잡아 반복(검색 API가 간헐적으로 빈 결과를
  돌려주는 플레이크라 패스마다 몇 개씩 더 잡힘 — 단 매칭 결과는 반드시 건별 검수), 알리 미판매 브랜드
  (Armattan·ImpulseRC·Five33·Azure Power·TBS 순정 등)는 register.js로 수동 등록하거나 쿠팡/정품몰 링크로 채울 것.
