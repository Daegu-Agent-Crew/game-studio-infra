# PR-D 스파이크 결과 — 캐릭터 4안 비교

## 게임 앱 스크린샷 (CI — SwiftShader)
- ![lanebound-3d 게임](smoke-screenshot-lanebound-3d.png) — 코어 구동 상태 (WASD·B 귀환, 웨이브 진행)
- ![template-game](smoke-screenshot-template-game.png) — 템플릿 승계 확인

## 게임 메트릭 (CI 실측)
| 지표 | lanebound-3d | template-game |
|---|---|---|
| drawCalls | 10 | 2 |
| triangles | 110 | 14 |
| geometries | 2 | 2 |
| textures | 0 | 1 |
| trackedResources | 17 | 6 |
| tick (1.5s) | 91 | 91 |
| __GAME_STEP__(10) | ✓ (+10) | ✓ (+10) |

## 스파이크 페이지 (spike.html — 4안 나란히)
빌드 완료 (spike-D-6svZyu.js 49.37 kB / spike.html 0.88 kB). 스모크 자동 캡처는 다음 커밋에서 추가.

## 4안 구성
| 안 | 자산 | 비고 |
|---|---|---|
| A 절차 3D | 코드 생성 | 6.51등신·툰·외곽선 |
| B CC0 그대로 | kaykit-knight.glb 666KB | idle 애님 |
| C CC0+툰 | 같은 GLB 재료화 | MeshToonMaterial+외곽선 |
| D HD-2D | ranger.png 스프라이트 | 빌보드+발밑 그림자 |
