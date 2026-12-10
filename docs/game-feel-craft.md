# 게임 손맛(Game Feel) 표준 — 이벤트 등급 · 카메라 · 히트스톱 · 파티클 · 오디오

> **P0-1** ([`opengame-adoption-checklist.md`](./opengame-adoption-checklist.md)) 구현 문서.
> 참고: [`nexu-io/opengame` — `skills/openmotion-game/references/game-feel-craft.md`](https://github.com/nexu-io/opengame/blob/main/skills/openmotion-game/references/game-feel-craft.md)
> 적용 코드: [`apps/template-game/src/core/gameFeel.ts`](../apps/template-game/src/core/gameFeel.ts) · [`apps/template-game/src/render/feedback.ts`](../apps/template-game/src/render/feedback.ts)
> 첫 적용 게임: `apps/skyblade-3d`

## 1. 왜 등급으로 나누는가

손맛은 "모든 타격에 큰 연출"이 아니라 **사건의 무게에 비례한 연출**이다. 작은 타격까지 화면을 흔들면
카메라가 계속 떨려 피로해지고, 정작 큰 사건(보스 처치·치명타)이 묻힌다. 그래서 모든 피드백 호출은
**등급(`Small` / `Medium` / `Critical`)** 을 반드시 갖는다. 등급이 연출의 상한과 하한을 정한다.

| 등급 | 무엇인가 | 예시 | 하루에 몇 번 |
|---|---|---|---|
| **Small** | 자주 일어나는 잔타격 · UI 확정 | 평타 1대, 미니언 피격, 카드 선택 확정 | 초당 1~4회 |
| **Medium** | 한 판의 리듬을 끊는 사건 | 다중 히트(3대 이상), 스킬 명중, 웨이브 클리어, 피격(플레이어) | 3~10초에 1회 |
| **Critical** | 판의 승패를 바꾸는 사건 | 차지 강타, 보스 처치, 사망, 승리 | 한 판에 3~7회 |

**금지:** 같은 프레임에 같은 등급을 3회 이상 요청하지 않는다(연출이 곱해져 화면이 요동친다).
`feedback()` 구현은 틱당 등급별 1회로 병합한다(`GameFeel`이 자동 병합 — §4).

## 2. 등급별 규격 (승인 값)

| 파라미터 | Small | Medium | Critical | 근거 |
|---|---|---|---|---|
| **히트스톱** | `0 ms` | `60 ms` (≈4틱) | `100 ms` (≈6틱) | 60ms 아래는 체감이 없고, 120ms를 넘으면 조작이 끊긴 느낌 |
| **카메라 트라우마(가산)** | `0.18` | `0.35` | `0.55` | 트라우마는 0~1로 누적·상한 1, 초당 `1.6` 감쇠 |
| **흔들림 세기** | `trauma² × 1.0` | `trauma² × 1.0` | `trauma² × 1.0` | 제곱을 쓰면 약한 흔들림이 자연히 사라진다(선형이면 항상 떨림) |
| **회전 흔들림 상한** | `1.2°` | `1.8°` | `2.4°` | 위치 이동보다 **회전**이 싸고 멀미가 적다 |
| **파티클 수** | `4` | `10` | `22` | 22개 상한은 모바일 SwiftShader에서 1프레임 예산 안 |
| **파티클 속도** | `2.4 m/s` | `3.6 m/s` | `5.2 m/s` | |
| **플래시(화면/임팩트)** | `0.10` | `0.25` | `0.50` | 알파 상한. Critical도 0.6을 넘기지 않는다(번쩍임 유발) |
| **오디오 트랜지언트** | `tick` — 1.2kHz 8ms | `hit` — 노이즈+저음 60ms | `crit` — 노이즈 120ms + 하강 톤 | 모든 소리는 120ms 안에 끝난다(연타 시 겹침 방지) |
| **데미지 팝업** | 소형, 0.45s | 중형, 0.6s | 대형+외곽선, 0.8s | 12개 초과 시 가장 오래된 것부터 회수 |

### 수치를 바꾸는 절차
1. `apps/template-game/src/core/gameFeel.ts`의 `FEEL_SPECS`를 고친다.
2. 이 표를 **같은 PR에서** 고친다(코드-문서 불일치 금지).
3. 새 앱은 `FEEL_SPECS`를 복사해 시작하되, 게임 성격상 다른 값이 필요하면 앱 `gameFeel.ts`에서만 바꾸고
   PR 본문에 이유를 적는다(공용 규격을 조용히 덮어쓰지 않는다).

## 3. 카메라 트라우마 규칙

- 트라우마는 **가산·상한 1**이며, 매 틱 `1.6/초`로 감쇠한다. 히트스톱 중에도 감쇠는 계속된다.
- 흔들림은 **카메라 로컬 회전**(yaw/pitch/roll)에만 적용하고, 카메라 위치·lookAt 목표는 건드리지 않는다.
  (위치를 흔들면 조준·이동 기준점이 흔들려 조작이 어긋난다.)
- 화면 전환(타이틀→전투)이나 카드 선택 중에는 흔들림을 0으로 둔다(연출이 UI를 방해하지 않게).
- 흔들림 난수는 **시드 rng**를 쓴다(결정론·리플레이 검증). `Math.random()` 금지.

## 4. 구현 API — `GameFeel` / `feedback(tier, pos)`

`core`는 브라우저·three를 모른다(헌법 1조). 따라서 GameFeel은 **수치와 상태만** 갖고,
실제 흔들림·파티클·소리는 `render/feedback.ts`가 소비한다.

```ts
// apps/<game>/src/core/gameFeel.ts  (core — three/DOM 없음)
export type FeelTier = 'small' | 'medium' | 'critical';
export interface FeelRequest { tier: FeelTier; x: number; z: number; y: number; }

const feel = createGameFeel(seedRng);
feel.request('critical', { x, z, y: 1 });      // 사건 발생 시 (게임 로직 쪽)
if (feel.consumeHitstop()) { /* 이번 틱 월드 업데이트 스킵 */ }
const requests = feel.drain();                  // 틱마다 렌더·오디오가 소비
```

```ts
// apps/<game>/src/render/feedback.ts  (render — core만 임포트, 오디오는 주입)
const feedback = createFeedback({ rig, particles, play: (kind) => audio.play(kind) });
// 매 틱:
feedback.drain(feel.drain());
// 또는 사건 단위로 직접:
feedback.feedback('medium', { x, z, y: 1 });
```

| 계층 | 책임 | 금지 |
|---|---|---|
| `core/gameFeel.ts` | 등급 규격, 트라우마 누적·감쇠, 히트스톱 틱, 요청 병합 | three·DOM·`window`·`performance` |
| `render/feedback.ts` | 요청 → 카메라 트라우마·파티클·플래시·오디오 트랜지언트 | core 이외 임포트, 직접 `AudioContext` 생성 |
| `render/cameraRig.ts` | 트라우마 → 카메라 로컬 회전(시드 rng) | 카메라 위치/lookAt 흔들기 |
| `render/particles.ts` | 풀링된 파티클 버스트(1 드로우콜) | 매 프레임 지오메트리 생성 |
| `ui/audio.ts` | WebAudio 합성 트랜지언트(외부 파일 없음) | 파일 로드, `Math.random()`(LCG 사용) |

### 히트스톱 구현 규칙
- 히트스톱은 **월드 업데이트만** 멈춘다. 입력 수집·카메라 흔들림·파티클·HUD·오디오는 계속 돈다.
- 고정 타임스텝에서 `Math.round(ms / 16.667)`틱으로 환산한다(60Hz: 60ms→4틱, 100ms→6틱).
- 히트스톱 연속 발생 시 **남은 틱과 새 틱 중 큰 값**을 쓴다(중첩으로 12틱까지 늘리지 않는다).
- 히트스톱으로 루프를 `stop()`하지 않는다 — `__GAME_STEP__` 결정론과 스모크가 깨진다.

## 5. 파티클 규칙

- 파티클은 **풀 1개 + `THREE.Points` 1개**로 그린다(개체별 메시 금지 — 드로우콜 폭증).
- 파티클의 속도·크기·수명은 시드 rng에서 뽑는다(같은 시드 → 같은 화면).
- 색은 항상 스타일 팩 팔레트(`accent`/`highlight`/`shadow`)에서 고른다. 순수 흰색·검정 금지.
- 수명은 `0.25~0.65s`, 중력 `-6 m/s²`, 바닥(y=0)에서 소멸.
- 등급별 색: Small `highlight`, Medium `accent`, Critical `accent`+`highlight` 혼합.

## 6. 오디오 트랜지언트 규칙

- 외부 오디오 파일을 쓰지 않는다(번들·라이선스·로딩 지연). WebAudio 합성만 쓴다.
- 모든 효과음은 **attack 20ms 이하 · 총 길이 120ms 이하**, 마스터 `0.85`·SFX `0.45`.
- 첫 사용자 입력에서 `AudioContext.resume()`을 호출한다(모바일 자동재생 정책).
- `visibilitychange`로 숨김 시 루프를 멈추고, 복귀 시 오디오를 재개한다.

## 7. 검증 (PR 전 필수)

1. `npx tsc --noEmit` · `npx eslint . --max-warnings 0`
2. Playwright 스모크: 콘솔/페이지 에러 0, `drawCalls > 0`, `triangles > 0`, `__GAME_STEP__(10)` 틱 진행
3. 스크린샷에서 **API 없는 확인**: Critical 1회에 화면이 2프레임 이상 멈추고, 파티클이 보이며,
   Small 연타에도 카메라가 계속 떨리지 않는지 눈으로 확인
4. 360px 폭(모바일 세로)에서 HUD가 겹치지 않는지 확인 — [`mobile-ux-checklist.md`](./mobile-ux-checklist.md)

## 8. 하지 말 것

- 모든 타격에 Critical 연출(피로·멀미·프레임 저하)
- 카메라 **위치** 흔들기, `lookAt` 대상 흔들기
- `requestAnimationFrame` 안에서 파티클 지오메트리 생성/해제
- 히트스톱을 위해 `setTimeout`/`loop.stop()` 사용 — 고정 틱이 깨진다
- 사운드 파일 추가(번들 크기·라이선스·로딩) — 합성으로 해결
