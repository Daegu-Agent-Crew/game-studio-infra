# 참고자료 (`references/`)

게임 디자인·개발 인사이트 유튜브 영상 학습만화와 스튜디오 IP·법률 리서치 자료(원본 보고서·요약본·핵심 설명 그림책)를 보관하고, GitHub Pages로 바로 열람할 수 있도록 구성한 디렉토리입니다.

- **GitHub Pages 라이브러리**: https://daegu-agent-crew.github.io/game-studio-infra/references/

## 디렉토리 구조

```text
references/
├── README.md                          # 디렉토리 안내 및 신규 자료 추가 방법
├── index.html                         # GitHub Pages 참고자료 라이브러리 (catalog.json 자동 로드)
├── catalog.json                       # 채널·가이드 메타데이터 목록
├── ip-legal-guides/                   # 게임 IP · 법률 리서치 가이드
│   ├── README.md                      # 가이드 목록 안내
│   └── 01-ai-character-copyright/     # 01: AI 캐릭터 저작권 심층 가이드
│       ├── full-report.md             # 원본 심층 조사 보고서
│       ├── summary.md                 # 핵심 요약본
│       ├── index.html                 # 6페이지 핵심 설명 그림책 뷰어
│       └── images/                    # WebP 최적화 그림책 이미지 (page-01~06.webp)
├── game-design-archives/              # 명작 게임 초기 기획 문서 아카이브
│   ├── README.md                      # 수록 문서·원자료 출처 안내
│   └── 01-classic-game-design-docs/   # 01: 명작 5종 초기 기획서 심층 분석
│       ├── index.html                 # 반응형 문서 뷰어 (라이트박스·표·콜아웃)
│       └── images/                    # 실제 원자료 이미지 16장 + 카드 커버 (WebP)
└── comme-game-lab/                    # 채널: 콤므의 게임연구소 (@콤므, 21편)
    ├── README.md                      # 채널 소개 및 에피소드 목록
    └── 01-why-games-fail/ ... 21-florence-procedural-rhetoric/
```

## 새 자료 추가 방법

1. 유튜브 채널 에피소드는 `references/comme-game-lab/<slug>/`에, 스튜디오 리서치 가이드는 `references/ip-legal-guides/<slug>/`에, 명작 기획 원자료 아카이브는 `references/game-design-archives/<slug>/`에 폴더를 만들고 문서·이미지·`index.html`을 추가합니다.
2. `references/catalog.json`에 항목을 추가합니다.
3. `main`에 푸시하면 `.github/workflows/deploy.yml`이 자동으로 GitHub Pages에 배포합니다.
