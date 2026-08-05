# 부품 데이터 추가 방법

## 가장 쉬운 방법

브라우저에서 **`admin.html`** 을 여세요. 카테고리를 고르면 필요한 항목이 자동으로 나오고,
입력하는 즉시 스키마 검사 + 실제 호환성 검사기를 돌려봅니다. 완성된 JSON을 복사해
`parts.json`의 `parts` 배열에 붙여넣으면 끝입니다.

`admin.html` 오른쪽 아래 **"현재 데이터 점검"** 패널은 지금 들어있는 부품 전체를 검사합니다.
데이터를 손으로 고친 뒤엔 여기서 문제가 없는지 확인하세요.

## 규격의 출처

부품 규격의 정답은 `assets/app.js`의 **`SCHEMA`** 상수 하나뿐입니다.
이 문서가 아니라 그 코드가 기준이고, `admin.html`의 입력 폼도 거기서 자동 생성됩니다.
**새 카테고리를 만들 때는 `CATEGORIES`와 `SCHEMA` 두 곳에 모두 추가**하세요. 그러면
빌더 슬롯, 랭킹 칩, 부품 추가 폼이 알아서 따라옵니다.

## 공통 필수 항목

| 항목 | 설명 |
|---|---|
| `id` | 영문 소문자와 하이픈. 전체에서 유일해야 함 (예: `iflight-xing2-2207`) |
| `category` | `SCHEMA`에 있는 카테고리 |
| `name` / `brand` | 표시용 제품명·브랜드 |
| `spec` | 카테고리별 스펙 (아래) |
| `price` | 스토어별 가격(원). 숫자 하나 이상 필요 |

`rating`, `rating_count`, `tags`는 선택입니다.
`weight_g`도 선택입니다 — 무게 표시·250g 판정 기능을 제거해서 화면 어디에도 쓰이지 않지만,
기존 데이터에 남아 있는 값은 그대로 둬도 무방합니다.

## 카테고리별 `spec` 필수 항목

| 카테고리 | 필수 |
|---|---|
| `motor` | stator, kv, mount, cells_min, cells_max, prop_inch |
| `fc` | mcu, mount, uarts, cells_min, cells_max, integrated_esc *(AIO면 `esc_current_a`도 넣을 것)* |
| `esc` | current_a, mount, cells_min, cells_max, firmware |
| `rx` | protocol |
| `radio` | protocols(배열), module_bay |
| `frame` | size_inch, stack_mounts(배열), motor_mount, style |
| `vtx` | system, power_mw_max, mount |
| `goggles` | system |
| `battery` | cells, mah, connector |
| `prop` | size_inch, blades |

## 값이 검사에 어떻게 쓰이는지 (중요)

잘못 넣으면 조용히 틀린 판정이 나오는 게 아니라 **검사를 건너뛰고 그 사실을 표시**하지만,
값 자체가 틀리면 판정도 틀립니다. 특히 이 셋을 조심하세요.

- **`motor.prop_inch`** — 그 모터가 몇 인치용인지. 프레임 체급 판정의 기준입니다.
  7인치용 모터에 `5`를 넣으면 5인치 프레임에서 "잘 맞음"으로 나옵니다.
- **`frame.stack_mounts`** — 반드시 배열. FC·ESC 장착 가능 여부를 여기서 봅니다.
- **`vtx.system` / `goggles.system`** — `analog` / `dji` / `walksnail` / `hdzero` 중 하나.
  디지털은 브랜드 잠금이라 이 값이 다르면 "영상 안 나옴" 오류로 처리됩니다.

## 부품을 추가한 뒤

1. `admin.html`의 데이터 점검에서 문제 0건 확인
2. `builder.html`에서 그 부품이 들어간 조합을 만들어 호환성 패널 확인
3. 큐레이션 조합(`builds.json`)에 넣었다면 오류가 없는지 확인

`builds.json`의 각 조합은 `parts`에 카테고리별 부품 `id`를 넣습니다.
없는 `id`를 적으면 그 슬롯이 빈 채로 표시되니 오타에 주의하세요.
