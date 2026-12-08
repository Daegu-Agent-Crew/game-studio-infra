// GitHub Pages 멀티앱 포털 인덱스 생성기
// _site/ 하위 앱 디렉터리를 자동 탐색해 _site/index.html을 생성한다.
import fs from 'node:fs';
import path from 'node:path';

const SITE_DIR = path.resolve(process.cwd(), '_site');
const META = {
  'circuit-knockout': {
    title: '서킷 넉아웃 (Circuit Knockout)',
    desc: '사이버 회로판 · 4구석 용암 링아웃 + 턴제 전술 카드 배틀',
    badge: '1단계 플레이어블',
  },
  'lanebound-2d': {
    title: '라인바운드 2D (Lanebound 2D)',
    desc: '2D Canvas 원본 · 2레인 로그라이트 카드 덱 아레나',
    badge: '2D 완성판',
  },
  'lanebound-3d': {
    title: '라인바운드 3D (Lanebound 3D)',
    desc: 'Three.js HD-2D 3D 이식 버전',
    badge: '3D 실험작',
  },
  'template-game': {
    title: 'Template Game',
    desc: 'game-studio-infra L0 스타터 템플릿',
    badge: '템플릿',
  },
};

const apps = fs.readdirSync(SITE_DIR).filter((name) => {
  const full = path.join(SITE_DIR, name);
  return fs.statSync(full).isDirectory() && fs.existsSync(path.join(full, 'index.html'));
});

// 우선순위 정렬: lanebound-2d -> lanebound-3d -> 나머지 -> template-game
apps.sort((a, b) => {
  const rank = (x) => (x === 'lanebound-2d' ? 0 : x === 'lanebound-3d' ? 1 : x === 'template-game' ? 99 : 10);
  return rank(a) - rank(b) || a.localeCompare(b);
});

const cards = apps
  .map((slug) => {
    const info = META[slug] || { title: slug, desc: 'game-studio-infra 게임 앱', badge: 'APP' };
    return `
      <a class="card" href="./${slug}/">
        <span class="badge">${info.badge}</span>
        <h2>${info.title}</h2>
        <p>${info.desc}</p>
        <span class="cta">플레이하기 →</span>
      </a>`;
  })
  .join('\n');

const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Game Studio Infra — Arcade</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh;
    font-family: "Pretendard", "Apple SD Gothic Neo", system-ui, sans-serif;
    background: radial-gradient(120% 80% at 50% 0%, #0d2430 0%, #050d12 60%, #03080b 100%);
    color: #e6f4fa; display: flex; flex-direction: column; align-items: center;
    padding: 56px 20px;
  }
  header { text-align: center; max-width: 680px; margin-bottom: 40px; }
  .kicker { font-size: 11px; letter-spacing: .28em; color: #57e8ff; text-transform: uppercase; }
  h1 { margin: 10px 0 8px; font-size: clamp(28px, 5vw, 42px); letter-spacing: -0.02em; }
  .sub { margin: 0; color: #8aa9ba; font-size: 15px; line-height: 1.5; }
  .grid {
    width: 100%; max-width: 920px;
    display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 18px;
  }
  .card {
    display: flex; flex-direction: column; gap: 10px;
    padding: 22px; border-radius: 16px; text-decoration: none; color: inherit;
    background: linear-gradient(180deg, rgba(12, 32, 41, .92), rgba(6, 17, 23, .88));
    border: 1px solid rgba(96, 200, 230, .24);
    transition: transform .15s ease, border-color .15s ease, box-shadow .15s ease;
  }
  .card:hover {
    transform: translateY(-3px);
    border-color: rgba(110, 230, 255, .65);
    box-shadow: 0 14px 36px rgba(0, 0, 0, .45);
  }
  .badge {
    align-self: flex-start; font-size: 11px; font-weight: 700;
    padding: 3px 9px; border-radius: 999px;
    background: rgba(87, 232, 255, .14); color: #57e8ff; border: 1px solid rgba(87, 232, 255, .35);
  }
  .card h2 { margin: 0; font-size: 19px; color: #fff; }
  .card p { margin: 0; font-size: 13px; color: #9ab6c6; line-height: 1.5; flex: 1; }
  .cta { font-size: 13px; font-weight: 700; color: #ffcf6b; margin-top: 6px; }
</style>
</head>
<body>
  <header>
    <div class="kicker">GAME STUDIO INFRA</div>
    <h1>플레이 가능한 게임 목록</h1>
    <p class="sub">저장소의 모든 앱을 병행 배포합니다. 새 게임이 추가되면 자동으로 이 목록에 등록됩니다.</p>
  </header>
  <main class="grid">${cards}
  </main>
</body>
</html>
`;

fs.writeFileSync(path.join(SITE_DIR, 'index.html'), html);
console.log('Generated _site/index.html for apps:', apps.join(', '));
