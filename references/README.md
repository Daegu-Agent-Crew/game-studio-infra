# 참고자료 (`references/`)

게임 디자인·개발 인사이트 유튜브 영상의 핵심 내용과 **인터랙티브 학습만화**를 채널·에피소드별로 보관하고, GitHub Pages로 바로 열람할 수 있도록 구성한 디렉토리입니다.

- **GitHub Pages 라이브러리**: https://daegu-agent-crew.github.io/game-studio-infra/references/

## 디렉토리 구조

```text
references/
├── README.md                  # 디렉토리 안내 및 신규 영상 추가 방법
├── index.html                 # GitHub Pages 참고자료 라이브러리 (catalog.json 자동 로드)
├── catalog.json               # 채널 및 에피소드 메타데이터 목록
└── comme-game-lab/            # 채널: 콤므의 게임연구소 (@콤므)
    ├── README.md              # 채널 소개 및 에피소드 목록
    └── 01-why-games-fail/     # 1화: '무조건' 실패하는 게임 특징
        ├── video-notes.md     # 영상 핵심 정리 + 스튜디오 체크리스트 + 전체 자막
        ├── index.html         # 학습만화 4화 인터랙티브 뷰어
        ├── edition-16p.html   # 16페이지 스토리북 에디션
        └── images/            # WebP 최적화 만화책 이미지
```

## 새 영상·만화책 추가 방법 (콤므의 게임연구소 전체 아카이빙)

1. `references/comme-game-lab/02-<slug>/` 폴더를 만들고 아래 파일을 넣습니다.
   - `video-notes.md`: 영상 요약, 체크리스트, 자막
   - `images/page-01.webp` ~ `page-0N.webp`: 만화책 이미지
   - `index.html`: `01-why-games-fail/index.html`을 복사해 제목·페이지 목록만 수정
2. `references/catalog.json`의 `comme-game-lab.episodes` 배열에 새 에피소드 항목을 추가합니다.
3. `main`에 푸시하면 `.github/workflows/deploy.yml`이 자동으로 GitHub Pages에 배포합니다.
