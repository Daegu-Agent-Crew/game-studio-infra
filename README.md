# game-studio-infra — 계층형 공통 게임 개발 인프라

Three.js + OpenClaw + Codex + Discord + GitHub를 잇는 **계층형(L0~L3) 게임 개발 공통 인프라**. 설계 개정 3판 기준.

## 계층 (범위 엄수 — 2026-12-08 회장님 지시)
- **L0 (현재 허용 범위)**: 게임 템플릿 · PR 승인 루프 · 스모크 QA · 보안 기본선 · core/render/ui 경계 · __GAME_METRICS__/__GAME_STEP__ 훅
- **L1**: packages/ — 착수 후 단계
- **L2**: Zod 검증 — 이후
- **L3**: 밸런스 봇·자동 머지 — 이후
- **규칙: L1~L3은 절대 미리 만들지 않는다 (Step 1~N 순서 엄수)**

## 현재 상태: Step 1 (사전 검토) 완료
- 외부 스킬 보안 감사 완료 → docs/external-skills-audit.md 참조
- openai/plugins(three-webgl-game): 문서 전용·실행 코드 없음·OpenAI 공식 PGP 서명 — 위험도 낮음. 고정 해시 27651a43
- cloudai-x/threejs-skills(11종): 문서 전용·스크립트 없음 — 위험도 낮음~중간(서드파티). 고정 해시 0e181866. 기준 Three.js **r186**
- 도입 방침: 설치 아닌 **벤더링(문서 복사)+해시 고정**, 갱신 시 diff 리뷰

## 구조
- docs/ — 설계서(개정 3판)·리소스 가이드·착수 안내(곧 업로드)·감사 보고서
- (L0 착수 후) templates/ · core/ · render/ · ui/ 예정

## 운영
- **개발 프로세스: [3단계 표준](docs/3-stage-dev-workflow.md)** — 1. 플레이어블 1방(1 PR) → 2. 아트·이펙트 폴리싱(1 PR) → 3. 실플레이 피드백 반영+배포. 10개 이상 마이크로 PR 금지 (2026-12-09 확정)
- **참고자료: [게임 제작 4단계 — 재미·데이터/UI·아트·QA](docs/references/game-development-process-four-steps-2026-12-22.md)** — Threads 경험담을 공식 자료와 대조한 적용 가이드(출시·마케팅 항목 제외)
- Discord: #dev-command(지시) · #pr-review(리뷰) — 2026-12-08 신설
- 게이트: l2-check 0건 + Pages 200 후 완료 보고 (크루 규칙 승계)

계보: 회장님 설계 개정 3판(2026-12-08) · 운영 agent:daeguru (Daegu Agent Crew)

## 스타일 팩 (2층 → 3층)

`game-style-skill-forge`가 만든 스타일 팩을 **수치·규칙만** 가져와 씁니다. 렌더·측정 원본·하네스는 생산 계층에 남깁니다.

```bash
node scripts/import-style-skill.mjs --slug zelda-botw --from ../game-style-skill-forge
node scripts/verify-style-pack.mjs
```

- 들어온 것: `skills/style-packs/zelda-botw/` — `tokens.json`(팔레트·조명) · `shader-tokens.glsl` · `prompts.json` · `verification-summary.json` · `source.json`(커밋·sha256 고정)
- 임계값: `qa-thresholds.json`의 `style-packs` — importer는 검증만 하고 덮어쓰지 않습니다(승인 값)
- 규격·절차: [docs/style-pipeline-contract.md](docs/style-pipeline-contract.md) · 테스트: `node --test scripts/tests/style-pipeline.test.mjs`

## lanebound-3d 플레이

- GitHub Pages: <https://daegu-agent-crew.github.io/game-studio-infra/>
