---
name: sprite-sheet-forge
description: 게임 유닛/캐릭터용 다중 프레임 스프라이트 시트를 생성하고, 크로마키 배경 제거·바닥 중앙 앵커 정렬·균등 그리드 스트립·JSON 메타데이터·알파 QA 게이트까지 자동으로 통과시키는 스킬입니다.
---

# Sprite Sheet Forge

게임 엔진(`Three.js` HD-2D 빌보드, `Canvas 2D`, `Phaser` 등)에서 바로 잘라 쓸 수 있는 **투명 배경·동일 스케일·바닥 앵커 정렬 스프라이트 시트**를 제작합니다.

## 1. 이미지 생성 규칙 (프롬프트 표준)
- 반드시 **단색 크로마키 배경**(`#FF00FF` 마젠타 또는 `#00FF00` 그린)을 지정하고, **그리드 선·텍스트·바닥 그림자·워터마크 금지**를 명시합니다.
- 2x2 또는 2x4 균등 격자로 포즈를 배치하되, 모든 셀에서 **카메라 각도(예: 3/4 아이소메트릭)와 캐릭터 비율**을 동일하게 고정합니다.
- 권장 프레임 구성:
  - 4프레임 기본: `idle`, `walk_1`, `walk_2`, `attack`
  - 8프레임 확장: `idle_1`, `idle_2`, `walk_1`~`walk_4`, `attack_1`, `attack_2`

## 2. 결정론적 정규화 & QA 게이트 (`scripts/normalize_spritesheet.py`)
생성된 원본 그리드 이미지를 그대로 게임에 넣지 말고, 반드시 아래 스크립트를 통과시켜 **1×N 가로 스트립 PNG + JSON 메타데이터**로 변환합니다.

```bash
python3 skills/sprite-sheet-forge/scripts/normalize_spritesheet.py \
  <input_grid.png> \
  <output_strip.png> \
  --cols 2 --rows 2 --size 256 --key magenta \
  --labels idle walk_1 walk_2 attack
```

### 스크립트가 자동 보증하는 4가지
1. **크로마키 제거 & 디스필(Despill)**: 배경색 제거 후 경계 픽셀의 보라/녹색 번짐을 억제합니다.
2. **워터마크·잔여 노이즈 제거**: 주 캐릭터 연결 요소만 남기고 구석의 작은 아티팩트를 제거합니다.
3. **동일 배율·바닥 중앙 앵커 정렬**: 전 프레임의 최대 바운딩 박스를 기준으로 축척을 통일한 뒤, 모든 프레임을 하단 중앙(`anchor: {x: 0.5, y: ~0.95}`)에 맞춰 `size × size` 셀에 배치합니다.
4. **QA 게이트 (`qa_passed`)**: 각 프레임의 `alpha_coverage`가 `0.05 ~ 0.85` 범위에 들지 않으면(빈 프레임 또는 배경 제거 실패) 종료 코드 `1`로 실패 처리합니다.

## 3. 산출물 계약
- `<unit>-sheet.png`: `N * size × size` RGBA 투명 PNG (가로 스트립)
- `<unit>-sheet.json`: 프레임별 `x`, `y`, `w`, `h`, `anchor`, `alpha_coverage`, `qa_passed` 메타데이터
