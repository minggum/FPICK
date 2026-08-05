# 알리익스프레스 자동 연동

부품의 **최신 가격 · 제휴 링크**(선택: 이미지)를 알리 어필리에이트 API로 자동으로 채웁니다.
정적 사이트는 그대로 두고, 이 스크립트가 `data/parts.json`만 갱신합니다.

## 동작 개요

```
GitHub Actions (매일 새벽 3시)  또는  내 PC에서 수동 실행
        │  ALI_APP_KEY / SECRET / TRACKING_ID (서버에서만)
        ▼
tools/ali-sync.js  ── 알리 API 호출(서명은 여기서) ──▶  가격·제휴링크·이미지
        ▼
data/parts.json 갱신  →  정적 사이트가 그대로 서빙
```

## 1) 준비물 (한 번만)

1. **알리 어필리에이트 승인**: [portals.aliexpress.com](https://portals.aliexpress.com) 가입·승인 → **Tracking ID(PID)** 발급.
2. **오픈플랫폼 앱 등록**: 알리바바 오픈플랫폼에서 앱 생성 → **App Key / App Secret** 발급, 어필리에이트 API 권한 신청.

## 2) 부품에 알리 상품 ID 넣기 — **자동 검색 권장**

부품마다 `ali_id`(알리 상품 페이지 URL의 숫자 ID)가 필요하지만, **하나씩 손으로 넣을 필요 없습니다.**
`--resolve` 옵션을 쓰면 부품명(정리된 영문 검색어 `q`)으로 알리를 검색해 **판매량 상위 상품을 자동으로 연결**합니다.

```bash
node tools/ali-sync.js --resolve --dry    # 무엇이 연결될지 미리보기(파일 안 씀)
node tools/ali-sync.js --resolve          # 자동 연결 + 가격·링크 기록
```

- 한 번 찾은 `ali_id`는 parts.json에 저장되어, 다음부터는 빠른 상세조회 경로만 탑니다.
- 자동 매칭이 애매한 부품은 로그에 상품 제목이 찍히니 눈으로 확인하고, 틀린 것만 `admin.html`의 **"알리 상품 ID" 칸**에서 직접 교정하면 됩니다.

수동으로 직접 넣을 수도 있습니다(상품 페이지 URL `item/1005006XXXXXXXXX.html`의 숫자):
```json
{ "id": "iflight-xing2-2207", "ali_id": "1005006123456789", ... }
```

## 3) 실행

**로컬(내 PC) 테스트:**
```bash
export ALI_APP_KEY=xxxx ALI_APP_SECRET=xxxx ALI_TRACKING_ID=xxxx
node tools/ali-sync.js --dry     # 미리보기(파일 안 씀)
node tools/ali-sync.js           # 실제 기록
node tools/ali-sync.js --images  # 상품 이미지 URL도 기록
```

**자동(GitHub Actions):**
저장소 **Settings → Secrets and variables → Actions** 에 세 개를 등록하면
`.github/workflows/ali-sync.yml` 이 매일 자동 실행되어 가격·링크를 갱신·커밋합니다.
- `ALI_APP_KEY`, `ALI_APP_SECRET`, `ALI_TRACKING_ID`

## 오퍼 수동 등록 도구 (register.js) — 자동매칭이 틀린 걸 직접 고칠 때

자동 검색이 엉뚱한 상품(호환부품·다른 버전 등)을 물어온 부품을, **브라우저에서 알리 URL만 붙여** 정확한 상품으로 교체합니다.

```bash
node tools/register.js
```
→ 콘솔에 뜬 주소(http://localhost:4180)를 브라우저로 엽니다.

- **"검색폴백만" 필터**를 누르면 등록이 필요한 부품만 보입니다.
- 각 부품의 **"🔎 알리에서 이 부품 검색"** 링크를 눌러 맞는 상품을 찾고, 그 **상품 URL을 복사**해 입력칸에 붙여넣고 **등록**.
- 여러 개를 줄바꿈으로 붙이면 **최저가 순으로 1·2·3등 판매처**가 됩니다.
- **초기화**를 누르면 다시 검색 폴백으로 되돌립니다.
- 저장은 `data/parts.json`에 즉시 반영됩니다. (tools/.env 의 알리 키 사용)

### 사진·새 부품

- **사진**: 판매처 링크를 등록하면 **알리 상품 사진이 자동으로** `img/<부품id>.<확장자>`에 저장됩니다(part.image 자동 설정). 직접 넣으려면 각 부품의 사진칸에 **이미지 URL을 붙이거나 [파일 선택]** 하면 됩니다. (알리 WebP는 감지해서 그대로 저장 — 사이트가 렌더함)
- **새 부품 추가**: 상단 **[➕ 새 부품 추가]** → 카테고리 선택 시 스펙칸이 자동 생성. 이름·브랜드·무게·스펙을 넣고, 판매처 링크(선택)나 쿠팡 가격 중 하나 이상이 있으면 추가됩니다. id는 이름에서 자동 생성.

## 무엇이 갱신되나

- `price.aliexpress` — 알리 최신 판매가(대상 통화 KRW 기준, 정수)
- `links.aliexpress` — 상품별 제휴 딥링크(`s.click.aliexpress.com/…`). 사이트의 "구매" 버튼이 이걸 우선 사용
- `image` — `--images` 옵션일 때만. 단 알리 CDN 핫링크는 끊길 수 있어, 중요한 부품은 이미지를 `img/`에 직접 저장 권장

## 주의

- **App Secret은 절대 프론트엔드/공개 저장소에 넣지 마세요.** 반드시 GitHub Secrets나 로컬 환경변수로.
- 알리 API는 레이트리밋이 있어 스크립트가 배치(40개)로 묶고 간격을 둡니다.
- 쿠팡도 파트너스 딥링크 API가 별도로 있으며, 같은 방식(서버사이드)으로 확장할 수 있습니다.
