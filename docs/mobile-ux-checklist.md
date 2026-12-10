# 모바일 세로(9:16) · 터치 우선 UI 체크리스트

> **P0-2** ([`opengame-adoption-checklist.md`](./opengame-adoption-checklist.md)) 구현 문서.
> 참고: [`nexu-io/opengame` — `skills/openmotion-game/references/game-portrait-minigame.md`](https://github.com/nexu-io/opengame/blob/main/skills/openmotion-game/references/game-portrait-minigame.md)
> 적용 코드: [`apps/template-game`](../apps/template-game) (HUD `clamp()` · `touch-action: none` · 드래그/탭 구분)
> 첫 실전 적용: `apps/skyblade-3d` (한 손가락 드래그 이동 + 홀드 차지)

## 0. 기준 환경

| 항목 | 기준 | 근거 |
|---|---|---|
| 최소 뷰포트 | **360 × 640 CSS px** (갤럭시 A 계열·iPhone SE) | `대구루 리더` 웹뷰 최소 폭 |
| 기준 뷰포트 | **390 × 844** (iPhone 14/15 계열) | 스크린샷·QA 기준 해상도 |
| 세로 비율 | **9:16 중심**, 20:9( tall )까지 허용 | 안드로이드 세로 웹뷰 |
| 안전 영역 | `env(safe-area-inset-*)` 반영 | 노치·제스처 바 |
| 입력 | 터치 1손가락 우선, 마우스/키보드는 보조 | `대구루 리더` 실사용은 터치 |

> **가로 모드 대응은 "깨지지 않음"이 목표다.** 세로가 기본이며, 가로에서도 HUD가 겹치지 않고
> 게임이 돌아가면 된다(별도 가로 레이아웃을 만들지 않는다).

## 1. viewport · 캔버스

- [x] `<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">`
- [x] `html, body { height: 100%; overflow: hidden; touch-action: none; }`
- [x] `100dvh` 사용(모바일 브라우저 주소창 변화로 `100vh`가 넘치는 문제 회피). 폴백 `100vh`.
- [x] `-webkit-user-select: none; user-select: none;` · `-webkit-tap-highlight-color: transparent;`
- [x] 더블탭 확대·롱프레스 콜아웃 차단: `user-scalable=no` + `touch-action: none` + `contextmenu` 방지
- [x] 캔버스는 뷰포트를 꽉 채우고 HUD는 `position: fixed` 오버레이
- [x] `devicePixelRatio` 상한 **2** (`Math.min(devicePixelRatio, 2)`) — 3배 화면에서 GPU 부담 절반
- [x] `resize` + `visualViewport` 변화에서 카메라 `aspect` 재계산 — 세로는 FOV를 **세로 기준**으로 잡는다

## 2. HUD 레이아웃

- [x] 글자 크기는 `clamp()`로 360px에서도 읽히고 430px에서 과대해지지 않게:
  `font-size: clamp(11px, 3.2vw, 15px)`, 제목 `clamp(24px, 8vw, 40px)`
- [x] HUD는 상·하단 **안전 영역 안쪽**에만 둔다: `top: max(8px, env(safe-area-inset-top))`,
  `bottom: max(10px, env(safe-area-inset-bottom))`
- [x] 우상단에 **재시작/일시정지 36~44px** 버튼을 항상 하나 둔다(막혔을 때 탈출구)
- [x] HUD는 `pointer-events: none`, 버튼만 `pointer-events: auto`(캔버스 터치를 가로채지 않게)
- [x] 겹침 금지: 상단 HUD가 2줄이 되면 우상단 버튼과 겹치지 않게 `right` 여백 확보
- [x] 배경 대비: HUD 패널은 `rgba(배경, 0.6~0.75)` + `backdrop-filter: blur(4px)`
- [x] 세로 화면에서 하단 20%는 **엄지 영역** — 조작 UI를 여기에, 정보는 위쪽에

## 3. 터치 조작

- [x] 터치 타깃 **최소 44 × 44 CSS px** (권장 48). 68px 원형 버튼이 가장 편했다(`garden-squad`)
- [x] **드래그와 탭 구분**: 시작점에서 `8px` 이내 + `250ms` 이내면 탭, 아니면 드래그.
  (구분 없이 두면 "이동하려다 스킬 발동"이 난다 — `#25` 실사용 피드백의 원인)
- [x] **홀드 차지**: 같은 자리에서 `180ms` 이상 누르고 있으면 차지 시작. `12px` 이상 움직이면 차지 취소(이동 우선)
- [x] `pointerdown/move/up/cancel`만 사용(`touchstart` 중복 등록 금지), `setPointerCapture`로 손가락이 화면을 벗어나도 추적
- [x] 조이스틱은 **화면의 고정 위치**가 아니라 **터치한 곳에 나타나는 플로팅 방식**을 기본으로 한다
  (세로 화면에서 고정 조이스틱은 왼손 엄지 위치와 어긋난다)
- [x] 데드존 `10px` — 미세 흔들림으로 캐릭터가 떨리지 않게
- [x] `pointerup`을 놓쳐도 입력이 남지 않게 `pointercancel`·`pointerleave`·`visibilitychange`에서 입력 초기화
- [x] 멀티터치 2개 이상은 무시(한 손가락 게임 기준)

## 4. 온보딩 (3단계 튜토리얼 오버레이 필수)

- [x] 시작 화면에서 **1탭 시작** (버튼 하나, "탭하여 시작")
- [x] 플레이 시작 후 3단계 안내를 순서대로:
  1. **드래그** — "화면을 드래그해 이동"
  2. **멈추고 누르기** — "손가락을 대고 있으면 차지"
  3. **놓기** — "놓으면 회전 베기"
- [x] 각 단계는 **첫 성공 동작에서 즉시 사라진다**(시간으로만 넘기지 않는다)
- [x] 3단계를 모두 마치면 다시 뜨지 않는다(같은 판 내). 재시작 시에는 뜨지 않는다.
- [x] 안내 문구는 12~14px, 화면 하단 1/3에 두고 손가락을 가리지 않는다

## 5. 판정 · 피드백

- [x] 플레이어 피격은 **화면 테두리 붉은 비네트 + 히트스톱 Small** — HP 숫자만 줄면 맞은 걸 모른다
- [x] 무적 시간 `0.6s` + 깜빡임(맞은 직후 연타로 죽지 않게)
- [x] "왜 죽었는지"가 보이게: 패배 화면에 **도달 웨이브·시간·처치 수** 표시
- [x] 승리/패배 화면에서 **1탭 재시작**(결과 화면에서 막히지 않게)
- [x] 버튼은 `:active`에서 `scale(0.95)` + 색 변화(터치가 먹었는지 즉시 보이게)

## 6. 성능 (모바일 웹뷰)

- [x] 목표 **30fps 이상**(SwiftShader CI 기준), 실제 기기 60fps
- [x] 드로우콜 **≤ 100** (`qa-thresholds.json`), 파티클은 Points 1개, 그림자 맵 512 이하 또는 그림자 미사용
- [x] 텍스처는 1024 이하, 스프라이트 시트는 아틀라스 1장(4프레임 256px)
- [x] `WebGL context lost` 대비: 안내 오버레이 + 새로고침 유도([`template-game`](../apps/template-game/index.html) `#ctxlost`)
- [x] `visibilitychange` 시 루프 정지·오디오 일시정지, 복귀 시 `dt` 클램핑(누적 점프 방지)

## 7. 한글 · 접근성

- [x] 시스템 폰트 스택 `system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif`
- [x] 버튼에 `aria-label`(아이콘 버튼), 결과/안내 텍스트는 `aria-live="polite"`
- [x] 색만으로 상태를 구분하지 않는다(차지 게이지는 길이 + 숫자/라벨)
- [x] 진동은 선택: `navigator.vibrate?.(8)` (지원 기기에서만, Critical 1회)

## 8. PR 전 확인 (스크린샷 2장)

1. **390 × 844**에서 타이틀·전투 화면 캡처 — 상단 HUD·하단 조작이 겹치지 않는가
2. **360 × 640**으로 줄여 캡처 — 글자가 잘리지 않는가, 하단 버튼이 안전 영역을 침범하지 않는가
3. Critical 1회 발생 시 화면이 멈추고 파티클이 보이는가(히트스톱)
4. 손가락을 화면 밖으로 뺐다 놓았을 때 캐릭터가 계속 움직이지 않는가(`pointercancel` 처리)
