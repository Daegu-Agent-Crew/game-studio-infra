# zelda-botw — 스타일 팩 (자동 import)

> **생성물입니다. 손으로 고치지 않습니다.** 원본은 `game-style-skill-forge`의 `gallery/zelda-botw/`.
> 다시 만들려면: `node scripts/import-style-skill.mjs --slug zelda-botw --from <forge 체크아웃>`

- 게임: The Legend of Zelda: Breath of the Wild
- 소스: `Daegu-Agent-Crew/game-style-skill-forge@32ed704` (2026-12-09T22:47:04+09:00)
- 검증: PASS 81.7 / 100 (2026-12-07T15:15:39+00:00)
- 규격: `docs/style-pipeline-contract.md` (v1.0.0)

## 팔레트

| 역할 | hex |
|---|---|
| `sky` | `#84a8b1` |
| `foliage` | `#aac982` |
| `terrain` | `#86ad8d` |
| `accent` | `#83ad53` |
| `highlight` | `#d9e4c9` |
| `shadow` | `#647970` |
| `haze` | `#a4aa94` |

## 들어 있는 것

| 파일 | 쓰는 법 |
|---|---|
| `assets/tokens.json` | 팔레트·조명·안개·카메라 수치를 엔진 토큰으로 읽는다 |
| `assets/shader-tokens.glsl` | 셀 밴드·림·블룸·안개 상수를 셰이더에 붙인다 |
| `prompts/prompts.json` | 에셋 생성 프롬프트(스타일 잠금·네거티브 포함) |
| `skill.json` | 원본 선언(파일 목록·게임 메타) |
| `verification-summary.json` | 검증 점수·체크별 값/한계 (임계값 대조용 요약) |
| `source.json` | 소스 커밋·파일별 sha256 고정 |

## 쓰지 않는 것

`references/`(측정 원본 전문)·`scripts/`(하네스)·`verification/render.png`(렌더)는 원본 저장소에만 둔다.
이 팩은 **수치와 규칙**만 소비한다.
