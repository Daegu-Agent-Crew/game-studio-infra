# style-pipeline 계약 — `game-style-skill-forge` → `game-studio-infra` 스킬 소비

2층(`game-style-skill-forge`)이 만든 스타일 패키지를 3층(`game-studio-infra`)이 **어떤 파일만, 어떤 임계값으로,
어느 커밋에서** 가져오는지 정한다. 구현은 [`scripts/import-style-skill.mjs`](../scripts/import-style-skill.mjs),
[`scripts/verify-style-pack.mjs`](../scripts/verify-style-pack.mjs), 매핑표는
[`scripts/style-threshold-map.mjs`](../scripts/style-threshold-map.mjs)다.

- 소비 위치: `skills/style-packs/<slug>/`
- 임계값 표: [`qa-thresholds.json`](../qa-thresholds.json)의 `style-packs`
- 실패 로그 방향: 이 저장소의 QA 실패는 `game-style-skill-forge`의
  [`docs/failure-trace-contract.md`](https://github.com/Daegu-Agent-Crew/game-style-skill-forge/blob/main/docs/failure-trace-contract.md)를
  따라 운영 메모리로 간다. 스타일 팩에 실패 로그를 싣지 않는다.

## 1. 역할 분담

| 저장소 | 소유하는 것 | 넘기는 것 |
|---|---|---|
| `game-style-skill-forge` (생산) | 측정 원본(`references/`), 하네스(`scripts/`), 렌더(`verification/render.png`), 검증 리포트 | `skill.json` · `assets/tokens.json` · `assets/shader-tokens.glsl` · `prompts/prompts.json` · verification 요약 |
| `game-studio-infra` (소비) | 앱 코드·QA 임계값·수용 기준 | 앱 QA 실패 리포트(`export_failure_trace.py --qa-report`) |

- 팩은 **수치와 규칙**만 소비한다. 원본 하네스·측정 프레임·렌더는 생산 계층에 남는다(재현·재검증은 그쪽 책임).
- 소비 계층은 팩 안의 파일을 **고치지 않는다.** 팩 디렉터리는 생성물이다.

## 2. 가져오는 파일 (계약 화이트리스트)

| 파일 | 내용 | 쓰는 곳 |
|---|---|---|
| `skill.json` | 원본 선언(게임·파일 목록) | 추적·표시 |
| `assets/tokens.json` | 팔레트·휘도·조명·안개·카메라·HUD 수치 | 엔진 토큰 |
| `assets/shader-tokens.glsl` | 셀 밴드·림·블룸·안개·팔레트 vec3 상수 | 셰이더 |
| `prompts/prompts.json` | 스타일 잠금·네거티브·팔레트·4개 카테고리 프롬프트 | 에셋 생성 |
| `verification-summary.json` | **가져올 때 다시 만든 요약** — 점수·체크별 값/한계·검증 시각·원본 sha256 | 임계값 대조·감사 |
| `source.json` | **가져올 때 다시 만든 고정 정보** — 소스 저장소/커밋/경로, 파일별 sha256 | 재현·pin 검사 |
| `PACK.md` | 사람용 안내(팔레트·사용법·출처) | 문서 |

가져오지 않는 것: `references/`, `scripts/`, `verification/render.png`, `verification.json` 원문,
`metrics`·`render.path`(절대 경로). `verification.json`은 점수·체크·한계만 요약해 `verification-summary.json`으로 남긴다.

## 3. `source.json` (고정 정보)

```json
{
  "schema": "game-studio-infra/style-pack-source@1",
  "contract": "docs/style-pipeline-contract.md",
  "contractVersion": "1.0.0",
  "slug": "zelda-botw",
  "game": "The Legend of Zelda: Breath of the Wild",
  "source": {
    "repo": "Daegu-Agent-Crew/game-style-skill-forge",
    "path": "gallery/zelda-botw",
    "ref": "32ed7043a5292f6ab084ad5d0806d52d46bb07dc",
    "shortRef": "32ed704",
    "commitDate": "2026-12-09T22:47:04+09:00",
    "dirty": false
  },
  "importer": { "name": "import-style-skill", "version": "1.0.0" },
  "importedAt": "2026-12-09T13:50:00Z",
  "files": [
    { "path": "skill.json", "sha256": "045b2eda…", "bytes": 1405 },
    { "path": "assets/tokens.json", "sha256": "3e5f9cf4…", "bytes": 1536 },
    { "path": "assets/shader-tokens.glsl", "sha256": "5d91d015…", "bytes": 1614 },
    { "path": "prompts/prompts.json", "sha256": "11cf5d76…", "bytes": 29163 }
  ],
  "verification": { "passed": true, "score": 81.7, "verifiedAt": "2026-12-07T15:15:39+00:00", "checks": 9 }
}
```

- `ref`는 40자 커밋 해시다. `--from` 체크아웃의 `HEAD`를 기본으로 쓰고 `--ref`로 고정할 수 있다.
- 소스 작업 트리가 더러우면 거부한다(해시는 맞지만 커밋과 내용이 어긋날 수 있으므로). 의도한 경우만 `--allow-dirty`.
- `importedAt`은 `--now`로 고정할 수 있다(테스트·재현용).

## 4. 임계값 매핑 (충돌 금지)

`game-style-skill-forge`의 `scripts/measure.py`가 채점하는 지표와 이 저장소의 QA 임계값이 **같은 숫자**를
가리키도록 표로 묶는다. 한쪽만 바뀌면 계약 위반이다.

| forge 체크 (`checks[].name`) | infra 키 (`qa-thresholds.json`) | 방향 | 값 | 의미 |
|---|---|---|---|---|
| `palette_de_mean` | `maxPaletteDeltaE` | ≤ | 10.0 | 목표 팔레트 평균 ΔE |
| `palette_de_p90` | `maxPaletteDeltaEP90` | ≤ | 15.0 | 팔레트 ΔE 90백분위 |
| `region_de_max` | `maxRegionDeltaE` | ≤ | 13.0 | 영역(하늘/중경/지면) ΔE 최대 |
| `accent_de` | `maxAccentDeltaE` | ≤ | 18.0 | HUD 강조색 ΔE |
| `luminance_diff` | `maxLuminanceDelta` | ≤ | 8.0 | 평균 L* 차 |
| `saturation_diff` | `maxSaturationDelta` | ≤ | 0.07 | 평균 채도 차 |
| `hist_l1` | `maxHistogramL1` | ≤ | 0.5 | 16구간 휘도 히스토그램 L1 |
| `contrast_ratio` | `contrastRatioRange` | 0.55~1.85 | `[0.55, 1.85]` | p95/p5 명암비 |
| `console_errors` | `maxConsoleErrors` | ≤ | 0 | 콘솔/페이지 에러 |

`verification.json`의 `thresholds` 키 이름이 다른 두 개(`lum_diff`, `sat_diff`, `contrast_min_factor`,
`contrast_max_factor`, `max_errors`)는 위 체크 이름으로 매핑해 비교한다.

### `qa-thresholds.json` 구조

```json
"style-packs": {
  "contract": "docs/style-pipeline-contract.md",
  "defaults": { "maxPaletteDeltaE": 10.0, "…": "…" },
  "packs": {
    "zelda-botw": {
      "source": "Daegu-Agent-Crew/game-style-skill-forge",
      "sourceCommit": "32ed7043a5292f6ab084ad5d0806d52d46bb07dc",
      "contractVersion": "1.0.0",
      "passed": true,
      "score": 81.7
    }
  }
}
```

- `defaults`는 `scripts/style-threshold-map.mjs`의 값과 **완전히 같아야** 한다(양쪽 다르면 import·verify 실패).
- `packs.<slug>`는 **승인 항목**이다. importer는 절대 자동 생성·수정하지 않고, 없으면 추가할 JSON을 알려 주며 멈춘다.
- 앱 QA(`template-game`·`lanebound-3d` 등)의 `maxDrawCalls`는 그대로 최상위 키로 둔다(스타일 팩과 무관).

### 임계값을 바꾸는 절차

1. `scripts/style-threshold-map.mjs`와 `qa-thresholds.json` `style-packs.defaults`를 **같은 PR에서** 수정한다.
2. 왜 완화/강화했는지 PR 본문에 적는다(측정 근거·실패 기록 링크).
3. 이미 들어온 팩은 `node scripts/verify-style-pack.mjs`로 재검증한다. 팩 자체의 `verification-summary`
   한계가 새 값과 다르면 그 팩을 다시 import해야 한다(팩은 만든 시점의 기준을 들고 있다).

## 5. 검증 어댑터가 검사하는 것

`node scripts/verify-style-pack.mjs` — 네트워크·upstream 체크아웃 없이 커밋된 팩만 본다.

1. 파일 구성: 화이트리스트 밖 파일 없음, 필수 7종 존재
2. `source.json`: 스키마, 40자 커밋 해시, 파일 4종의 sha256이 실제 바이트와 일치
3. `tokens.json` ↔ `shader-tokens.glsl`: `STYLE_CEL_BANDS` 정수 일치, `RIM`/`BLOOM` 상수 ±0.0051,
   `STYLE_<ROLE>` vec3 → hex 변환이 `tokens.palette`와 일치(팔레트 드리프트 차단)
4. `prompts.json`: `style_lock.text`·`negative_prompt`·`palette_hex` 비어 있지 않음, 4개 카테고리 각 1건 이상,
   각 항목 `prompt`·`negative_prompt` 존재
5. `verification-summary.json`: `passed: true`, 실패 체크 0, 체크별 `limit` = §4 매핑값(임계값 충돌 차단)
6. `qa-thresholds.json`: `defaults` = 매핑표, `packs.<slug>.sourceCommit` = `source.json.ref`(pin 일치)

## 6. 사용법

```bash
# 가져오기 (생산 저장소 체크아웃이 필요하다)
node scripts/import-style-skill.mjs --slug zelda-botw --from ../game-style-skill-forge

# 검사만
node scripts/import-style-skill.mjs --slug zelda-botw --from ../game-style-skill-forge --dry-run --json

# 커밋된 팩 검증 (오프라인)
node scripts/verify-style-pack.mjs
node scripts/verify-style-pack.mjs --slug zelda-botw --json

# 특정 커밋으로 고정
node scripts/import-style-skill.mjs --slug zelda-botw --from ../game-style-skill-forge --ref <40자 sha>
```

`package.json` 스크립트: `npm run import:style`, `npm run verify:style`, `npm run test:style`.

### 업스트림을 올릴 때

1. 생산 저장소에서 새 팩 커밋을 확인한다(검증 PASS여야 한다).
2. `qa-thresholds.json` `style-packs.packs.<slug>.sourceCommit`을 새 커밋으로 바꾼다(= 임계값 재검토 신호).
3. `import-style-skill`을 다시 돌린다. pin이 다르면 importer가 멈추므로, 2번을 건너뛴 채로는 올릴 수 없다.
4. `verify-style-pack` + CI가 초록인지 확인하고 PR을 올린다.

## 7. CI / 로컬 검증

```bash
npm run test:style      # node --test scripts/tests/style-pipeline.test.mjs
npm run verify:style    # node scripts/verify-style-pack.mjs
```

- `qa.yml` Tier 1의 `eslint . --max-warnings 0`·`tsc --noEmit`·`vite build`·Playwright 스모크는 이 팩에도 그대로 적용된다.
  `scripts/**/*.mjs`는 `eslint.config.mjs`의 Node CLI 블록에서 `console`·`process` 전역만 허용한다.
- `skills/style-packs/**`는 실행 코드가 아니라 데이터(JSON/GLSL/MD)이므로 린트·빌드 대상이 아니다.
- **`qa.yml` 반영 완료**(2026-12-09, `6b72424`): `tier1-smoke` 잡의 "코어 회귀 테스트" 다음 스텝으로 아래 2줄이 들어갔다.
  main QA 실행에서 이 스텝이 14개 테스트 전부 통과했다(run `48321257857`).
  ```yaml
  - name: 스타일 팩 계약 검증 — node --test (결정적·오프라인)
    run: node --test scripts/tests/style-pipeline.test.mjs
  ```
  이 스텝은 네트워크·시크릿을 쓰지 않는다. PR과 main push마다 자동으로 돈다.
  워크플로 파일 쓰기 권한(`workflows`)이 없던 동안에는 이 스텝을 넣지 못해 문서로만 남겨 두었다.

## 8. 테스트

```bash
node --test scripts/tests/style-pipeline.test.mjs
```

| 테스트 | 보증 |
|---|---|
| `import: 계약 파일만 복사하고 소스 커밋·해시를 고정한다` | 화이트리스트·sha256·`ref`·원본 `scripts/` 미복사 |
| `import: 같은 입력이면 바이트 동일하게 다시 만든다` | 결정론 |
| `import: 검증 FAIL 팩은 거부한다` | PASS 게이트 |
| `import: 검증 임계값이 계약과 다르면 거부한다` | 임계값 충돌 |
| `import: qa-thresholds 의 pin 이 다르면 거부한다` | 조용한 업스트림 교체 금지 |
| `import: pin 항목이 없으면 자동 생성하지 않고 추가 방법을 알려 준다` | 임계값 승인 경계 |
| `import: 소스 작업 트리가 더러우면 거부한다` | 커밋–내용 일치 |
| `import: dry-run 은 파일을 쓰지 않는다` | 미리보기 안전 |
| `verify: 변조된 tokens.json 을 잡는다` | 해시 무결성 |
| `verify: shader ↔ tokens 팔레트가 어긋나면 잡는다` | 토큰–셰이더 일치 |
| `verify: verification-summary 한계가 계약과 다르면 잡는다` | 임계값 충돌 |
| `verify: 계약 밖 파일이 들어오면 잡는다` | 팩 오염 방지 |
| `verify: qa-thresholds 기본값이 계약과 어긋나면 잡는다` | 매핑표 드리프트 |
| `verify: 커밋된 zelda-botw 팩이 오프라인에서 통과한다` | 실제 팩 무결성 |
