# `nexu-io/opengame` → 대구루(`game-studio-infra` / `대구루 리더`) 도입 체크리스트

- **참고 저장소:** https://github.com/nexu-io/opengame (Apache-2.0)
- **대상 저장소:** `Daegu-Agent-Crew/game-studio-infra`, `Daegu-Agent-Crew/yuja-daeguru-app` (Android `대구루 리더`)
- **작성일:** 2026-12-09
- **작성자:** 대구루(AI)

---

## P0 — 즉시 도입 (모바일 UX · 손맛 · 이펙트 품질)

> `대구루 리더`(Android 웹뷰) 실사용 피드백(예: `game-studio-infra#25` 조작 난이도·UI 불편·이펙트 부족)을 재발 방지하기 위한 기준선 수립.

- [ ] **P0-1. 게임 손맛(Game Feel) 표준 가이드 도입 (`docs/game-feel-craft.md`)**
  - 참고: [`skills/openmotion-game/references/game-feel-craft.md`](https://github.com/nexu-io/opengame/blob/main/skills/openmotion-game/references/game-feel-craft.md)
  - 이벤트 등급(`Small` / `Medium` / `Critical`)별 카메라 트라우마, 히트스톱, 파티클 수, 사운드 트랜지언트 규격 정의
  - `apps/` 공통 유틸 또는 템플릿(`apps/template-game`)에 `feedback(tier, pos)` 패턴 반영
- [ ] **P0-2. 모바일 세로(9:16) · 터치 우선 UI 체크리스트 (`docs/mobile-ux-checklist.md`)**
  - 참고: [`skills/openmotion-game/references/game-portrait-minigame.md`](https://github.com/nexu-io/opengame/blob/main/skills/openmotion-game/references/game-portrait-minigame.md)
  - `360px+` 뷰포트 대응 `clamp()` HUD, `touch-action: none`, 드래그/탭 오발동 방지, 3단계 튜토리얼 오버레이 필수화
- [ ] **P0-3. 3C(Character · Camera · Controls) 모듈 분리 기준 정리**
  - 참고: [`skills/openmotion-game/references/game-3c-modules.md`](https://github.com/nexu-io/opengame/blob/main/skills/openmotion-game/references/game-3c-modules.md)
  - `src/core/**`(DOM/브라우저 비의존, 고정 타임스텝 `1/60s`, 시드 `rng`)와 입력·카메라·렌더 경계 명확화

---

## P1 — 파이프라인 · QA · 성능 자동화 (`game-studio-infra`)

- [ ] **P1-1. 3단계 개발 워크플로우 트랙/게이트 보강 (`docs/3-stage-dev-workflow.md`)**
  - 참고: [`game-gates.md`](https://github.com/nexu-io/opengame/blob/main/skills/openmotion-game/references/game-gates.md), [`review-rubric.md`](https://github.com/nexu-io/opengame/blob/main/skills/openmotion-game/references/review-rubric.md)
  - Fast Track(2D/소규모) vs Full Track(3D/복합) 구분 및 Hard Fail 게이트(미사용/비결정적 랜덤·렌더 루프 누수 등) 명문화
- [ ] **P1-2. 변경 앱 단위 CI 스코핑 도입 (`.github/scripts/ci-scope.mjs`)**
  - 참고: [`.github/scripts/ci-scope.mjs`](https://github.com/nexu-io/opengame/blob/main/.github/scripts/ci-scope.mjs)
  - `apps/<game>` 단위 변경 시 해당 앱 빌드·스모크 테스트만 우선 실행해 `qa.yml` 속도 유지
- [ ] **P1-3. 모바일 웹뷰 성능·번들 자동 점검 (`web-perf-review` 패턴)**
  - 참고: [`.agents/skills/web-perf-review/SKILL.md`](https://github.com/nexu-io/opengame/blob/main/.agents/skills/web-perf-review/SKILL.md), [`measure-runtime.mjs`](https://github.com/nexu-io/opengame/blob/main/.agents/skills/web-perf-review/scripts/measure-runtime.mjs)
  - PR 기준 초기 번들 크기, 유휴 `rAF` CPU 점유, LCP/CLS 회귀 감지 스크립트 추가
- [ ] **P1-4. 코드 유지보수성(미사용/중복 코드) 정기 리포트**
  - 참고: [`.github/maintainability/report.mjs`](https://github.com/nexu-io/opengame/blob/main/.github/maintainability/report.mjs)
  - `knip` / `jscpd` 기반 경량 점검 도입 검토

---

## P2 — 포털 · 앱 브리지 · 에이전트 협업 고도화

- [ ] **P2-1. 게임별 커버 이미지 자동 추출 및 포털 카드 강화**
  - 참고: [`export-cover.mjs`](https://github.com/nexu-io/opengame/blob/main/.agents/skills/opengame-template-cover/scripts/export-cover.mjs)
  - `.github/scripts/build-pages-index.mjs`와 연계해 `apps/*/cover.webp` 자동 표시
- [ ] **P2-2. `대구루 리더` Android 웹뷰 ↔ 게임 SDK 브리지 설계**
  - 참고: [`packages/opengame-sdk/README.md`](https://github.com/nexu-io/opengame/blob/main/packages/opengame-sdk/README.md)
  - `firstFrameReady()`, `ready()`, 진동/사운드/리더 피드백 훅 등 Zero-dependency 경량 브리지 인터페이스 정의
- [ ] **P2-3. 멀티 에이전트 규칙 단일화 (`CLAUDE.md` → `@AGENTS.md`)**
  - 참고: [`AGENTS.md`](https://github.com/nexu-io/opengame/blob/main/AGENTS.md), [`CLAUDE.md`](https://github.com/nexu-io/opengame/blob/main/CLAUDE.md)
  - `game-studio-infra` 내 에이전트 규칙 문서를 단일 진실 공급원(`AGENTS.md`)으로 통합
