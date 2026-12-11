# 스카이블레이드 (Skyblade) — `apps/skyblade-3d`

젤다 BotW 화풍 · 모바일 세로(9:16) · 한 손가락 3D 아레나 액션. **1단계 플레이어블 1방** 완성판이다
([`docs/3-stage-dev-workflow.md`](../../docs/3-stage-dev-workflow.md)).

- 플레이: `https://daegu-agent-crew.github.io/game-studio-infra/skyblade-3d/`
- 스타일: [`skills/style-packs/zelda-botw`](../../skills/style-packs/zelda-botw) (팔레트·안개·셀 밴드 4단·HUD 톤)
- 손맛: [`docs/game-feel-craft.md`](../../docs/game-feel-craft.md) `GameFeel` + `feedback(tier, pos)`
- 모바일 기준: [`docs/mobile-ux-checklist.md`](../../docs/mobile-ux-checklist.md)
- 3C 경계: [`docs/3c-module-boundaries.md`](../../docs/3c-module-boundaries.md)

## 한 판의 흐름 (목표 60~90초)

```
타이틀(1탭 시작) → 튜토리얼 3단계 → 웨이브 1 → 레벨업 카드 3장 → 웨이브 2 → 카드 → 웨이브 3
    → 심연의 드래곤(보스) → 승리 / 패배 → 1탭 재시작
```

- 웨이브: 1) 그림자 습격(근접 5·원거리 2) 2) 정예의 그림자(+브루저) 3) 심연의 사냥꾼(+레인저)
- 레벨업: 문장(카드) 9종 중 3장 제시 → 1장 선택. `dmg·spd·move·hp·range·charge·leech·bolt·guard`
- 보스: 체력 560 · 심연의 숨결(5발 부채꼴) · 9초마다 미니언 2 소환 · 체력 35% 이하 광폭화

## 조작

| 입력 | 동작 |
|---|---|
| **드래그** | 이동(플로팅 조이스틱, 화면 어디서든). 8px 이내·180ms 이내면 탭으로 판정 |
| **제자리 홀드** | 차지(0.85/s, 문장으로 가속). 이동하면 취소 |
| **놓기** | 회전 베기 — 차지 0.18↑ 중베기, 0.62↑ 강타(Critical) |
| 탭 | 즉시 베기(짧은 공격). 대기 = 공격 간격 × 0.6(기본 0.3초) — 연타해도 그 이상 나가지 않는다 |
| 🔊 버튼 | 소리 끄기/켜기(기기에 저장) |
| 키보드(QA/데스크톱) | WASD·화살표 이동, Space 차지, Enter 시작/재시작, 1~3 카드, M 소리 |

자동 베기는 0.5초마다 360°로 나가고, 차지 강타는 범위 1.85배·피해 1.7+2.2×차지다.
자동 베기가 아무도 맞히지 못하면 궤적만 보이고 흔들림·플래시·효과음은 내지 않는다.

- 레벨업 카드는 뜬 뒤 0.4초 동안 터치를 받지 않는다(전투 중 연타로 잘못 고르지 않게).
- 튜토리얼은 처음 한 번만 뜨고, 재시작 때는 다시 뜨지 않는다.
- 보스가 쓰러지면 남은 졸개·탄은 함께 사라지고 바로 승리한다. 졸개는 동시에 6마리까지만 소환된다.
- 승리 시간의 최고 기록을 기기에 저장해 결과 화면에 보여 준다.
- WebGL을 쓸 수 없는 브라우저에서는 빈 화면 대신 안내 문구를 띄운다.

## 에셋 (도형 대체 없음)

| 쓰임 | 파일 | 출처 |
|---|---|---|
| 플레이어 기사 | `public/assets/cc0-3d/kaykit-knight.glb` | KayKit Adventurers **CC0-1.0** ([`CREDITS.json`](public/assets/cc0-3d/CREDITS.json), 클립 7개로 경량화) |
| 근접 미니언 | `public/assets/sprites/minion-melee-hd2d-sheet.png` | Gemini 4프레임 HD-2D 시트 |
| 원거리 미니언 | `minion-ranged-hd2d-sheet.png` | 〃 |
| 정예 브루저 | `bruiser-hd2d-sheet.png` | 〃 |
| 원거리 정예(레인저) | `ranger-hd2d-sheet.png` | 〃 |
| 보스 심연의 드래곤 | `abyss-dragon-hd2d-sheet.png` | 〃 |

시트는 256×256 4프레임 가로 스트립이며 `render/billboard.ts`가 **프레임별 텍스처 4장으로 잘라 공유**한다
(개체별 텍스처 clone 금지 — 모바일 메모리). GLB 로드가 실패하면 절차 메시로 자동 대체한다(검은 화면 금지).

## 구조

```
src/core/     gameFeel.ts · controls.ts(입력 판정 규칙) · game.ts(판 규칙) — three·DOM 없음
src/render/   scene.ts · cameraRig.ts(트라우마) · billboard.ts(HD-2D) · particles.ts · feedback.ts
src/ui/       controls.ts(포인터 수집) · hud.ts(HP·보스바·카드·결과) · audio.ts(WebAudio 합성)
src/main.ts   배선 — 고정 1/60s, 시드 rng, 이벤트 → 손맛/사운드/HUD
```

## QA 훅 (ci/DEV 빌드 전용 — 프로덕션에는 없음)

- `__GAME_METRICS__()` · `__GAME_STEP__(n)` — 스모크(결정론·드로우콜)
- `__GAME_RENDER__()` — 수동 스텝 후 1프레임 강제 렌더(스크린샷용)
- `__SKY_DEBUG__()` — 판 상태 스냅샷(자동 플레이 검증)
- `?boss=1` — 보스전 바로 시작(보스 화면 확인)

## 코어 테스트

```bash
node --test apps/skyblade-3d/tests/game.test.ts
```

## 튜닝 지점

`src/core/game.ts`의 `ENEMY_STATS` · `WAVES` · `CARDS` · `TAP_COOLDOWN_RATIO` · `BOSS_SUMMON_CAP`, 플레이어 초기치는 `makePlayer()`.
밸런스를 바꾸면 PR 본문에 **완주 시간**을 적는다(자동 플레이 기준 46~54초).
