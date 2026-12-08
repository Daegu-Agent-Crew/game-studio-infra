# 외부 스킬 보안 감사 보고서 (2026-12-08, Step 1)

## 대상 1: openai/plugins — plugins/game-studio/skills/three-webgl-game
- **구성**: SKILL.md + agents/openai.yaml 2개 파일 — 번들 스크립트 0개, 셸·네트워크·시크릿 접근 없음 (순수 가이드 문서)
- **내용**: Three.js+TS+Vite+GLB/glTF+Rapier 물리+SpectorJS 스택 가이드. 원칙: 시뮬레이션 상태를 Three.js 객체 밖 유지·렌더 그래프는 어댑터·UI는 DOM
- **검증력**: OpenAI 공식 조직, 커밋 PGP 서명(jameswt-oai·gverma-openai·cching-openai), 활발 유지(2026-12-08 푸시)
- **고정 해시**: 27651a43bf55185d924f7a1fc49043a0a8be65a0 (스킬 경로 최신, 2026-04-21) — 도입 시점 헤드 재확인 권장
- **Three.js 버전**: 명시 없음(버전 무관)
- **위험도**: 낮음

## 대상 2: cloudai-x/threejs-skills (11종)
- **구성**: 전원 SKILL.md — 스크립트 0개(리포 트리 전수 확인), 코드는 인라인 예시
- **내용**: fundamentals·animation·asset-pipeline·geometry·interaction·lighting·loaders·materials·performance·postprocessing·react-three-fiber
- **검증력**: 서드파티·단일 관리자 — 공식 검증 없음(내용은 무해)
- **고정 해시**: 0e181866f095b5f06d005133876e926515390d95 (HEAD, 2026-10-19)
- **Three.js 버전**: **r186 명시**
- **위험도**: 낮음~중간(검증력 약)

## 결론·권고
1. 두 스킬 모두 설치(install) 대신 **벤더링**(문서를 본 리포에 복사) + 상기 해시 고정으로 도입
2. 갱신 시 커밋 diff 리뷰 후 반영
3. 기준 Three.js 버전은 **r186**(cloudai-x 명시 기준)로 통일 — openai 스킬은 버전 무관이라 충돌 없음
4. 프롬프트 인젝션 관점: 두 문서 모드 벤치마크 가이드로 악성 지시 없음 확인

감사 수행: agent:daeguru (원격 내용 직접 열람 — 설치하지 않음)
