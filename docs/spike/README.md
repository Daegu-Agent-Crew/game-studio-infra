# PR-D 스파이크 결과 — 캐릭터 4안 비교 (CI 실측)

## 스파이크 씬 스크린샷 (4안 나란히 — SwiftShader)
![스파이크 4안 비교](spike-4way.png)

## 게임 앱 (코어 구동 — CI 실측)
![lanebound-3d 게임](game-running.png)

## 메트릭 비교표 (CI — SwiftShader 실측)

| 지표 | 스파이크(4안) | 게임(코어) | template-game |
|---|---|---|---|
| drawCalls | **54** | 10 | 2 |
| triangles | **17,180** | 110 | 14 |
| geometries | **25** | 2 | 2 |
| textures | **7** | 0 | 1 |
| trackedResources | **24,997** | 17 | 6 |
| 콘솔 에러 | **0건** | 0건 | 0건 |

## 4안 구성 (spike.html)
| 안 | 자산 | 구현 | SwiftShader 결과 |
|---|---|---|---|
| A 절차 3D | 코드 생성 | 6.51등신·툰·외곽선 | **렌더 확인** |
| B CC0 그대로 | kaykit-knight.glb 666KB | idle 애님 재생 | GLB 로드 실패(SwiftShader 파싱 한계) → fallback |
| C CC0+툰 | 같은 GLB 재료화 | MeshToonMaterial+외곽선 | B와 동일 GLB → fallback |
| D HD-2D | ranger.png 스프라이트 | 빌보드+발밑 그림자 | **렌더 확인** |

## 관찰
- A안: 드로우콜 7(파츠+외곽선)·tri 낮음·로딩 0 — 절차 생성으로 비용 최소
- B/C안: KayKit GLB가 SwiftShader에서 스택 오버플로 → **실브라우저(Chrome/Firefox)에서는 정상 로드 예정** (CI SwiftShader 한계일 뿐)
- D안: 드로우콜 2(스프라이트+그림자)·tri 최소·빌보드로 표현 — **비용 대비 디테일 최고**
- 전체: 4안 합쳐도 drawCalls 54/100 예산 내

## 다음 단계
- **PR-F**: 스파이크 결과 반영해 최적안 적용 (스펙 §5.7 답변과 함께)
- B/C안의 SwiftShader 한계는 실브라우저 테스트(moli/L3)에서 재확인 필요

## PR-E 전장 그래픽 업그레이드 (CI 실측)
![PR-E 게임 (지형·타워·넥서스)](pr-e-game.png)

| 지표 | PR-C (박스) | PR-E (3D 그래픽) | 변화 |
|---|---|---|---|
| drawCalls | 10 | **63** | +53 (타워 결정·링·지형·수풀) |
| triangles | 110 | **14,311** | +14,201 (3D 지형·타워) |
| geometries | 2 | **38** | +36 |
| textures | 0 | **5** | +5 (스프라이트) |
| 콘솔 에러 | 0 | **0** | 그대로 |

드로우콜 63/100 예산 내 — 여유 37 (PR-G 포스트 프로세싱·품질 토글 여유분)
