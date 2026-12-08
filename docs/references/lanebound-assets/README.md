# lanebound-assets — 캐릭터 에셋 실물 (PR-D 스파이크용)

`apps/lanebound-3d` 캐릭터 스파이크(PR-D, A/B/C/D 4안 비교)에서 **도형 대신 바로 써 볼 실제 에셋**입니다.
스파이크는 `apps/lanebound-3d/public/assets/`로 복사해 쓰고, 이 폴더는 원본 보관용으로 둡니다.

| 폴더 | 용도 | 라이선스 |
| --- | --- | --- |
| `sprites/` | **D안(HD-2D)** — 3D 전장 위 2D 빌보드 | 내부 제작물(비공개) |
| `cc0-3d/` | **B안(그대로) / C안(하이브리드)** — 리깅 GLB | **CC0 1.0** |

## sprites/ — HD-2D 투명 스프라이트 (D안)

젤다 BotW 화풍(4단 셀 + `#4a4843` 잉크 외곽선, 팔레트 `#009ed1`/`#745b40`/`#ce901a`)으로 생성한
투명 PNG입니다. 배경은 알파 0, 가장자리 2px 페더 처리 — 흰 테두리 없이 빌보드에 얹힙니다.

| 파일 | 캐릭터 | 크기 | 모드 | 바이트 | sha256 (앞 12) |
| --- | --- | --- | --- | --- | --- |
| `sprites/ranger.png` | 아케인 레인저(원거리) | 834×1483 | RGBA | 1,389,901 | `8208a31c53e9` |
| `sprites/bruiser.png` | 스틸 브루저(근접) | 751×1510 | RGBA | 1,700,040 | `37272148fbb7` |
| `sprites/minion.png` | 레인 미니언 | 840×1065 | RGBA | 1,012,220 | `44a96df60b2d` |
| `sprites/contact-sheet.png` | 3종 + 축소본 비교 | 1193×830 | RGB(불투명) | 711,176 | — |

- 세 캐릭터 모두 **정면·전신·발끝까지 포함**한 단일 포즈다. 걷기/공격 프레임은 없으므로
  스파이크에서는 idle 빌보드 + 코드 스쿼시/바운스(또는 2프레임 흔들기)로 움직임을 내고,
  D안이 채택되면 프레임 시트를 추가 생성한다.
- 실루엣 등신은 스펙 §5.1(6.5등신 ±0.3)에 맞춰 뽑았고, 원본 불투명 PNG(1024×1536)에서
  테두리 연결 흰색만 지워 잘라낸 것이라 픽셀 스케일은 원본과 동일하다.
- three.js 메모: `new THREE.TextureLoader().load('/assets/sprites/ranger.png')` →
  `SpriteMaterial({ map, transparent: true, alphaTest: 0.5, depthWrite: false })`.
  인게임 카메라(28m)에서는 텍스처가 크게 축소되므로 `generateMipmaps` 유지 + `anisotropy 4` 권장.

## cc0-3d/ — KayKit Adventurers 리깅 GLB (B/C안)

[KayKit Character Pack: Adventurers 1.0](https://kaylousberg.itch.io/kaykit-adventurers) (Kay Lousberg) —
**CC0 1.0**, 커밋·재배포 가능(귀속 불요, 원본 재판매·자작 주장만 금지). 업스트림 커밋
`672074b73ba276876a19e8816ecdc5241817ab47` 기준이며, 애니메이션 7클립만 남기고 나머지는 GC로 걷어낸
경량화 파일입니다(메시·스킨·머티리얼·1K 텍스처는 업스트림과 바이트 동일, 렌더 비교 0픽셀 차이).

| 파일 | 캐릭터 | 삼각형 | 스킨/조인트 | 클립 | 바이트 |
| --- | --- | --- | --- | --- | --- |
| `cc0-3d/kaykit-knight.glb` | Knight | 6,952 | 1 / 41 | 7 | 666,100 |
| `cc0-3d/kaykit-mage.glb` | Mage | 5,683 | 1 / 41 | 7 | 596,604 |

- 클립 7종: `Idle`, `Walking_A`, `Running_A`, `1H_Melee_Attack_Chop`, `Spellcast_Shoot`, `Hit_A`, `Death_A`
  — 스펙 §5.1의 8종(idle/walk/run/attack/cast/hit/death/recall) 중 `recall`만 없어, 귀환은 코드 연출로 채웁니다.
- 단일 GLB에 버퍼와 PNG 텍스처가 임베드되어 있어 `.bin`/이미지 동반 파일이 필요 없습니다.
  텍스처 아틀라스는 1024×1024이고, 모바일 메모리가 문제면 128로 다운샘플할 수 있습니다(팩 README 기준).
- `cc0-3d/CREDITS.json` — 출처 URL·핀 커밋·sha256·라이선스 원문·검증 기록(기계 판독용)
- `cc0-3d/LICENSE.kaykit.txt` — 업스트림 CC0 라이선스 원문

## 스파이크에서의 사용

```bash
cp docs/references/lanebound-assets/sprites/*.png apps/lanebound-3d/public/assets/
cp docs/references/lanebound-assets/cc0-3d/*.glb  apps/lanebound-3d/public/assets/
```

| 안 | 재료 | 확인할 것 |
| --- | --- | --- |
| A 프로시저럴 | 이 폴더 미사용(코드 생성) | 6.51등신 대비 실루엣·애니 손맛 |
| B CC0 그대로 | `cc0-3d/kaykit-knight.glb` | 처비 비율이 6.5등신 톤에서 얼마나 어긋나는지 |
| C 하이브리드 | 같은 GLB + toon/외곽선/리컬러 + 본 스케일 | 머리·몸통·다리 본 보정 시 관절 유지 여부 |
| D HD-2D | `sprites/*.png` 빌보드 | 3D 그림자·안개 위에서 톤 일치, 미니언 10기+ 드로우콜 |

## 라이선스

- `sprites/` — Daegu-Agent-Crew 내부 제작물. **외부 배포 전 회장님 확인 필요**(`docs/references/lanebound-2d/`와 동일 조건).
- `cc0-3d/` — CC0 1.0. 귀속 표기는 의무가 아니며, 위 출처는 추적용으로만 남깁니다.
