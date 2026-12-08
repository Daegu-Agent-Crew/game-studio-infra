---
name: game-studio-infra-agents
description: L0 게임 인프라 에이전트 헌법 — core/render/ui 경계, 결정론, 리소스 관리, PR 승인 루프 (설계서 개정 3판)
---

# AGENTS.md — game-studio-infra 헌법

## 헌법 (L0)
1. **core에는 브라우저 API(window, document)와 three 임포트를 금지한다.**
2. **모든 랜덤 연산은 주입된 rng 인스턴스만 사용한다.** (Math.random() 금지 — ESLint 강제)
3. **모든 3D 리소스는 ResourceTracker를 통해서만 생성·해제한다.**

## 운영 규칙
- main 직접 푸시 금지 — 모든 변경은 PR + CI(tsc·ESLint·스모크) 통과 + 사람 승인 머지
- 모든 입력은 명령 객체 `{ tick, type, ... }`로 처리
- 고정 타임스텝 1/60s(loop.ts·누적 시간 클램핑), 시드 rng(rng.ts)
- `__GAME_METRICS__` / `__GAME_STEP__`은 개발·CI 빌드 전용 — 프로덕션 빌드에서 제거(빌드 플래그)
- 생명주기: visibilitychange(dt 클램핑·오디오 일시정지), webglcontextlost(안내+새로고침 유도)
- 자가 수정 3회 실패 시 중단 — 실패 로그·원인 추정·대안 2개를 #pr-review에 보고
- **L1(packages/)·L2(Zod)·L3(밸런스 봇·자동 머지) 선구현 금지** — 승격 신호 관측 후 회장님 승인으로만
