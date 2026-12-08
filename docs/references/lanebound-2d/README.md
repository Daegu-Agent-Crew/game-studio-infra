# lanebound-2d — 라인바운드 2D 코어 참고자료

`apps/lanebound-3d` L0 이식의 **원본 소스**입니다. 3D 게임 규칙을 새로 설계하지 않고 이 4파일을
`apps/lanebound-3d/src/core/`로 옮겨 쓰기 위한 자료입니다.

| 파일 | 원본 경로 | 내용 |
| --- | --- | --- |
| `config.js` | `lanebound/src/config.js` | 튜닝 수치·맵(2레인+정글)·챔피언 2종·카드 23종·룬·레어리티 |
| `state.js` | `lanebound/src/state.js` | 전투 시뮬레이션 전체(스폰·피해·스킬·카드·포탑·귀환·승패) |
| `meta.js` | `lanebound/src/meta.js` | 영구 성장(소울 섀드·룬·도감), 저장소 주입형 |
| `util.js` | `lanebound/src/util.js` | 수학·시드 PRNG(mulberry32)·가중 랜덤·`U.Path` |

- 이 4파일은 **수정하지 않은 원본 복사본**입니다(원본 저장소의 화면 코드 `render.js`/`ui.js`/`main.js`/`audio.js`는 포함하지 않음).
- `state.js`·`util.js`·`meta.js`는 DOM·오디오·three에 의존하지 않아 Node에서 그대로 구동되며,
  원본 `tests/run-tests.js`(어서션 115건)와 `tests/playtest.js`(봇 1런)로 검증됩니다.
  실행: `node tests/run-tests.js`, `node tests/playtest.js 420 ranger`
- 이식 규칙·벤치마크 수치·그래픽·캐릭터·UI 스펙은 **[`LANEB_3D_SPEC.md`](./LANEB_3D_SPEC.md)** 를 보세요.

> 라이선스: Daegu-Agent-Crew 내부 제작물(비공개 원본). 외부 배포 전 회장님 확인 필요.
