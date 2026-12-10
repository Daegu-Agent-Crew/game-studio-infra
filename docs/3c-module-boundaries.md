# 3C 모듈 분리 기준 — Character · Camera · Controls

> **P0-3** ([`opengame-adoption-checklist.md`](./opengame-adoption-checklist.md)) 구현 문서.
> 참고: [`nexu-io/opengame` — `skills/openmotion-game/references/game-3c-modules.md`](https://github.com/nexu-io/opengame/blob/main/skills/openmotion-game/references/game-3c-modules.md)
> 관련: [`AGENTS.md`](../AGENTS.md) 헌법 1~3조 · [`docs/3-stage-dev-workflow.md`](./3-stage-dev-workflow.md)
> 적용 코드: [`apps/template-game/src/core/character.ts`](../apps/template-game/src/core/character.ts) ·
> [`apps/template-game/src/render/cameraRig.ts`](../apps/template-game/src/render/cameraRig.ts) ·
> [`apps/template-game/src/ui/controls.ts`](../apps/template-game/src/ui/controls.ts)

## 1. 3C를 왜 나누는가

3C(Character · Camera · Controls)는 한 덩어리로 만들면 **조작감 문제를 고칠 때 화면 코드까지 뒤져야** 한다.
실사용 피드백(`game-studio-infra#25`)이 "조작이 어렵다 / UI가 불편하다"였는데, 원인은 대부분
**입력(Controls)과 카메라(Camera)가 캐릭터 로직에 섞여 있던 것**이었다. 그래서 3C를 세 경계로 나눈다.

| 축 | 묻는 것 | 사는 곳 | 절대 하지 않는 것 |
|---|---|---|---|
| **Character** | 어디로 얼마나 움직였나, 상태는 무엇인가 | `src/core/**` | three·DOM·`performance` |
| **Camera** | 무엇을 어느 각도로 보여주나 | `src/render/**` | 게임 규칙 판정, 입력 처리 |
| **Controls** | 사용자의 손가락을 어떤 명령으로 바꾸나 | `src/ui/**` → `core` 명령 | 렌더·씬 직접 조작 |

## 2. 경계 규칙 (ESLint `eslint-plugin-boundaries`가 강제)

```
core   →  core
render →  core, render
ui     →  core, ui
app    →  core, render, ui, app        (main.ts만 해당)
```

- **core는 three를 임포트할 수 없다**(헌법 1조). 따라서 캐릭터의 위치·속도·상태·충돌은 **숫자**로만 존재한다.
- **render는 ui를 임포트할 수 없다.** 오디오·HUD처럼 ui에 있는 것을 render가 써야 하면 **주입**한다
  (`createFeedback({ rig, particles, play })` — `play`는 `main.ts`가 `audio.play`를 넘긴다).
- **ui는 render를 임포트할 수 없다.** 조작 UI는 DOM만 다루고, 결과는 `core` 명령(`InputState`)으로 넘긴다.
- 경계 위반은 PR CI(`npx eslint . --max-warnings 0`)에서 **차단**된다.

## 3. 표준 파일 배치

```
apps/<game>/src/
  core/
    character.ts     # 위치·속도·HP·무적시간·상태 전이 (three 없음)
    gameFeel.ts      # 등급 규격·트라우마·히트스톱 (three 없음)
    controls.ts      # 입력 → 명령 변환 규칙(데드존·차지·드래그/탭 판정) — *규칙만*, DOM 없음
    game.ts          # 판 전체 상태·웨이브·승패
  render/
    cameraRig.ts     # 트라우마 → 카메라 회전, 추적·줌
    scene.ts         # 지형·캐릭터 메시·빌보드 동기화
    feedback.ts      # GameFeel 요청 → 카메라·파티클·플래시·오디오(주입)
    particles.ts     # 풀링 파티클(Points 1개)
  ui/
    controls.ts      # 포인터 이벤트 수집 → core InputState (DOM만)
    hud.ts           # HUD·카드·결과 화면 (DOM만)
    audio.ts         # WebAudio 합성 (ui, core만 임포트)
  main.ts            # 배선: 시간원·루프·씬·입력·오디오·생명주기
```

### 이름 규칙
- `core/controls.ts` = **입력 해석 규칙**(테스트 가능, DOM 없음)
- `ui/controls.ts` = **포인터 이벤트 수집**(DOM, core만 임포트)
  두 파일이 같은 이름인 이유는 "입력"이라는 한 축의 앞뒤 단면이기 때문이다. 섞지 않는다.

## 4. 캐릭터(C) 규칙

- 위치는 `x, z`(바닥 평면) + `y`(높이)로 나눠 갖는다. 2D 게임도 `y = 0`으로 같은 인터페이스를 쓴다.
- **이동은 명령으로만**: `stepCharacter(state, input, dt)` — `dt`는 `1/60` 고정.
- 무적 시간·피격 쿨다운·넉백은 캐릭터 상태에 둔다(씬에 두면 렌더 프레임에 종속된다).
- 캐릭터는 **자기 위치를 화면 밖으로 밀어내지 않는다**. 아레나 경계 클램프는 core의 규칙이다.
- 애니메이션 클립 선택(Idle/Walk/Attack)은 **render**가 `state`를 보고 고른다(클립 이름을 core에 넣지 않는다).

## 5. 카메라(Cam) 규칙

- 카메라는 **항상 캐릭터를 따라가되, 화면에서 캐릭터가 차지하는 비율을 고정**한다.
  세로 9:16 기준 `subject_screen_ratio ≈ 0.22`(스타일 팩 `camera.subject_screen_ratio` 참고).
- 흔들림은 **회전만**, 트라우마 제곱 스케일. 히트스톱 중에도 감쇠.
- 카메라 각도·거리는 `render/cameraRig.ts` 한 곳에서만 바꾼다(`scene.ts`에서 `camera.position` 직접 수정 금지).
- 세로 화면에서는 가로 FOV가 좁아지는 문제를 **세로 FOV 기준**으로 보정한다:
  `camera.fov`는 세로 각도, `aspect = w / h`가 1 미만이면 카메라를 조금 더 뒤로 민다.

## 6. 조작(Controls) 규칙

- 입력은 **매 틱 명령 객체**로 전달한다: `{ tick, moveX, moveZ, charging, releaseCharge }`.
- `ui`는 "의도"만 만든다. 판정(차지 충족, 쿨다운, 명중)은 전부 `core`.
- 드래그/탭/홀드 판정 기준은 `core/controls.ts`의 상수(`TAP_SLOP_PX = 8`, `HOLD_MS = 180`)로 **한 곳**에 둔다.
- 키보드는 같은 명령을 만드는 **보조 입력**이다(WASD=이동, Space=차지). QA 스모크·데스크톱 플레이용.

## 7. 위반 예 (리뷰에서 반려)

| 코드 | 왜 위반인가 |
|---|---|
| `core/character.ts`에서 `new THREE.Vector3()` | core에 three — 헌법 1조, ESLint 차단 |
| `render/scene.ts`에서 `import { hud } from '../ui/hud'` | render → ui 역방향 |
| `ui/controls.ts`에서 `scene.camera.position.y = ...` | ui → render 역방향, 카메라 소유권 침범 |
| `core/game.ts`에서 `Math.random()` | 결정론 위반, ESLint 차단 |
| `render/scene.ts`에서 적 HP를 깎음 | 규칙이 렌더에 있음 — 리플레이·테스트 불가 |
| `setTimeout`으로 히트스톱 | 고정 틱 파괴 — `GameFeel` 틱 사용 |

## 8. 검증

```bash
npx eslint . --max-warnings 0     # 경계·Math.random·core 금지 임포트
npx tsc --noEmit                  # 타입 경계
node .github/scripts/smoke.mjs     # 결정론(__GAME_STEP__)·드로우콜·에러 0
```

- 새 앱을 만들 때 `apps/template-game`을 복사하면 이 배치가 그대로 따라온다
  (`scripts/create-game-from-style.mjs`).
- 2단계(아트 폴리싱)에서도 **경계를 넘지 않는다**: 에셋·셰이더·카메라 연출은 `render`, HUD·사운드는 `ui`,
  수치·판정은 `core`. 경계를 넘나드는 리팩터링이 필요하면 PR 본문에 이유를 적는다.
