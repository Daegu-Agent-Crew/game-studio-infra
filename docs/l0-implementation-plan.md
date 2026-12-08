# L0 구현 계획 (Step 2 제출용 — 승인 후 착수)

> ⚠️ **이력 문서 (2026-12-09 개정)** — 착수 순서의 3개 PR 나열은 이력으로 보존한다. 현행 개발 표준은
> **3단계 개발 프로세스**([`docs/3-stage-dev-workflow.md`](3-stage-dev-workflow.md))다.

> 설계서 개정 3판 L0 범위만. L1(packages/)·L2(Zod)·L3(밸런스 봇·자동 머지) **미포함 확정**. 2026-12-08, agent:daeguru

## 계획 1 — AGENTS.md(헌법 1~3조) + CODEOWNERS

**AGENTS.md** (루트, 설계서 2장 그대로):
1. core에는 브라우저 API(window, document)와 three 임포트를 금지한다.
2. 모든 랜덤 연산은 주입된 rng 인스턴스만 사용한다.
3. 모든 3D 리소스는 ResourceTracker를 통해서만 생성·해제한다.
- 부기: main 직접 푸시 금지(전부 PR), 자가 수정 3회 상한 후 #pr-review 보고, AGENTS.md spec 표준(frontmatter) 준수

**CODEOWNERS** (사람 리뷰 필수 보호 경로 — 설계서 보안 기본선):
- .github/**, AGENTS.md, eslint.config.*, QA 임계값 파일(qa-thresholds.json), skills/vendored/**(VENDORED.md 갱신 포함)

## 계획 2 — apps/template-game/ 트리·의존성·ESLint

**파일 트리** (설계서 [구조]+[선행 투자] 항목 전부):
- apps/template-game/{package.json, index.html, vite.config.ts, tsconfig.json, eslint.config.mjs}
- src/core/ — rng.ts(시드 PRNG 스텁, mulberry32 기반) · loop.ts(고정 타임스텝 1/60s 스텁, 누적 시간 클램핑 포함)
- src/render/ — resourceTracker.ts(dispose 래퍼 스텁) · metrics.ts(__GAME_METRICS__/__GAME_STEP__ — 개발·CI 빌드 전용, 프로덕션 빌드 플래그 분기 제거) · scene.ts(최소 씬)
- src/ui/ — overlay.ts(HTML/CSS 오버레이)
- src/main.ts — 진입점 + 생명주기 핸들러(visibilitychange: dt 클램핑·오디오 일시정지 / webglcontextlost: 안내+새로고침 유도)
- 모든 입력은 명령 객체 { tick, type, ... }로 처리

**package.json 의존성** (기준 Three.js r186 — 감사 보고서 확정):
- three 0.186.x(정확 핀), vite, typescript, @types/three
- dev: eslint + eslint-plugin-boundaries, playwright(스모크)

**ESLint 경계 규칙**:
- eslint-plugin-boundaries: core→(core만), render→(core,render), ui→(core,ui) — 하위→상위 단방향
- no-restricted-imports: core에 'three', 'window', 'document' 차단
- no-restricted-properties/globals: **Math.random() 금지** (rng 주입 의무)

## 계획 3 — 외부 스킬 벤더링 경로 (설치 아님)

- skills/vendored/openai-three-webgl-game/ ← openai/plugins **@27651a43** (SKILL.md + agents/openai.yaml)
- skills/vendored/cloudai-threejs/ ← cloudai-x/threejs-skills **@0e181866** (11종 SKILL.md)
- 각 디렉터리에 VENDORED.md: 원본 리포·고정 해시·벤더링 날짜·갱신 시 diff 리뷰 의무
- L0에서는 **참고 문서로만** 사용 (자기학습 스킬 등록 아님 — 2026-12-06 회장님 스킬 정책과 정합)
- 벤더링 PR은 구현 승인 후 첫 PR로 별도 제출

## 계획 4 — L0 QA (qa.yml)

**2단계 시크릿 격리 패턴** (GitHub Security Lab 'pwn requests' 근거):
- Job 1 (pull_request 트리거 — 시크릿 0): Tier 1(tsc --noEmit + ESLint) → Playwright 스모크(SwiftShader: chromium --use-gl=swiftshader) → 정적 빌드 아티팩트만 업로드
- Job 2 (workflow_run — main 권한, PR 코드 실행 없음): 격리 경로에서 아티팩트 해제 → 프리뷰 배포(GitHub Pages 하위 경로)
- 배포 시크릿은 repo 시크릿이 아닌 GitHub Environment(main 전용 보호 규칙)에 격리

**스모크 기준**: 콘솔/WebGL 에러 0건 · 핵심 화면 스크린샷 1장 · window.__GAME_METRICS__() 드로우콜 상한(qa-thresholds.json) · PR당 CI 시간 상한(타임아웃)

**전달**: CI 결과+프리뷰 링크를 #pr-review로 전송 → 사람 승인 후 머지

## 착수 순서 (승인 후)
1. PR-1: AGENTS.md + CODEOWNERS + eslint 설정 + qa.yml (인프라 골격)
2. PR-2: template-game 최소 스텁 전체 (core/render/ui + 생명주기)
3. PR-3: 스킬 벤더링 (해시 고정)
- 각 PR: l2-check/CI 통과 후 #pr-review 보고 → 회장님 승인 머지
