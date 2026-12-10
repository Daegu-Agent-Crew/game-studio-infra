// GitHub Pages 멀티앱 포털 + 원스톱 게임 스튜디오 콘솔 생성기
// _site/ 하위 앱 디렉터리를 자동 탐색해 _site/index.html을 생성한다.
import fs from 'node:fs';
import path from 'node:path';

const SITE_DIR = path.resolve(process.cwd(), '_site');
const META = {
  'skyblade-3d': {
    title: '스카이블레이드 (Skyblade)',
    desc: '젤다 BotW 화풍 · 한 손가락 드래그 이동 + 차지 회전 베기 · 3웨이브 + 심연의 드래곤 보스',
    badge: '3D 액션 NEW',
  },
  'garden-squad': {
    title: '가든 스쿼드 디펜스 (Garden Squad Defense)',
    desc: 'Pikmin 4 스타일 HD-2D 스프라이트 · 부대 투척 + 3종 수비 요정 배치 5웨이브 디펜스',
    badge: 'HD-2D 디펜스 NEW',
  },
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

const STYLES = [
  { slug: 'zelda-botw', game: 'Zelda: Breath of the Wild', status: 'PASS' },
  { slug: 'super-mario-wonder', game: 'Super Mario Bros. Wonder', status: 'PASS' },
  { slug: 'animal-crossing-nh', game: 'Animal Crossing: New Horizons', status: 'DRAFT' },
  { slug: 'super-mario-odyssey', game: 'Super Mario Odyssey', status: 'DRAFT' },
  { slug: 'mario-kart-8-deluxe', game: 'Mario Kart 8 Deluxe', status: 'DRAFT' },
  { slug: 'splatoon-3', game: 'Splatoon 3', status: 'DRAFT' },
  { slug: 'kirby-forgotten-land', game: 'Kirby and the Forgotten Land', status: 'DRAFT' },
  { slug: 'pikmin-4', game: 'Pikmin 4', status: 'DRAFT' },
  { slug: 'luigis-mansion-3', game: "Luigi's Mansion 3", status: 'DRAFT' },
  { slug: 'yoshis-crafted-world', game: "Yoshi's Crafted World", status: 'DRAFT' },
  { slug: 'paper-mario-ttyd', game: 'Paper Mario: TTYD', status: 'DRAFT' },
];

const apps = fs.readdirSync(SITE_DIR).filter((name) => {
  if (name === 'references') return false;
  const full = path.join(SITE_DIR, name);
  return fs.statSync(full).isDirectory() && fs.existsSync(path.join(full, 'index.html'));
});

let refSection = '';
const refCatalogPath = path.join(SITE_DIR, 'references', 'catalog.json');
if (fs.existsSync(refCatalogPath)) {
  const catalog = JSON.parse(fs.readFileSync(refCatalogPath, 'utf-8'));
  const refCards = (catalog.channels || [])
    .flatMap((ch) =>
      (ch.episodes || []).map((ep) => {
        const viewerHref = './references/' + ep.viewerUrl.replace(/^\.\//, '');
        const ed16Href = ep.edition16Url ? './references/' + ep.edition16Url.replace(/^\.\//, '') : '';
        const ed16Btn = ed16Href ? `<a class="btn-preview" style="text-decoration:none" href="${ed16Href}">16p 판</a>` : '';
        return `
      <div class="card">
        <span class="badge">${ch.name} · EP.${String(ep.number).padStart(2, '0')}</span>
        <h2>${ep.title}</h2>
        <p>${ep.summary || ep.subtitle || ''}</p>
        <div class="card-actions">
          <a class="cta" href="${viewerHref}">📖 만화책 읽기 →</a>
          ${ed16Btn}
        </div>
      </div>`;
      }),
    )
    .join('\n');
  refSection = `
  <div class="section-title">📚 참고자료 · 게임 디자인 학습만화 <a class="cta" style="margin-left:auto;font-size:13px" href="./references/">전체 아카이브 보기 →</a></div>
  <section class="grid">${refCards}
  </section>`;
}

apps.sort((a, b) => {
  const rank = (x) =>
    x === 'skyblade-3d' ? -1 : x === 'lanebound-2d' ? 0 : x === 'lanebound-3d' ? 1 : x === 'template-game' ? 99 : 10;
  return rank(a) - rank(b) || a.localeCompare(b);
});

const cards = apps
  .map((slug) => {
    const info = META[slug] || { title: slug, desc: 'game-studio-infra 게임 앱', badge: 'APP' };
    return `
      <div class="card">
        <span class="badge">${info.badge}</span>
        <h2>${info.title}</h2>
        <p>${info.desc}</p>
        <div class="card-actions">
          <a class="cta" href="./${slug}/">새 탭에서 플레이 →</a>
          <button class="btn-preview" type="button" data-preview="./${slug}/" data-title="${info.title}">여기서 실행</button>
        </div>
      </div>`;
  })
  .join('\n');

const styleOptions = STYLES.map(
  (s) => `<option value="${s.slug}">${s.game} (${s.slug}) [${s.status}]</option>`,
).join('\n');

const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Daegu Game Studio — Arcade &amp; Forge Console</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh;
    font-family: "Pretendard", "Apple SD Gothic Neo", system-ui, sans-serif;
    background: radial-gradient(120% 80% at 50% 0%, #0d2430 0%, #050d12 60%, #03080b 100%);
    color: #e6f4fa; display: flex; flex-direction: column; align-items: center;
    padding: 44px 20px 80px;
  }
  header { text-align: center; max-width: 720px; margin-bottom: 34px; }
  .kicker { font-size: 11px; letter-spacing: .28em; color: #57e8ff; text-transform: uppercase; }
  h1 { margin: 10px 0 8px; font-size: clamp(28px, 5vw, 42px); letter-spacing: -0.02em; }
  .sub { margin: 0; color: #8aa9ba; font-size: 15px; line-height: 1.5; }
  .section-title {
    width: 100%; max-width: 960px; margin: 28px 0 14px;
    font-size: 17px; font-weight: 700; color: #bfefff; display: flex; align-items: center; gap: 10px;
  }
  .grid {
    width: 100%; max-width: 960px;
    display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 18px;
  }
  .card {
    display: flex; flex-direction: column; gap: 10px;
    padding: 20px; border-radius: 16px; color: inherit;
    background: linear-gradient(180deg, rgba(12, 32, 41, .92), rgba(6, 17, 23, .88));
    border: 1px solid rgba(96, 200, 230, .24);
  }
  .badge {
    align-self: flex-start; font-size: 11px; font-weight: 700;
    padding: 3px 9px; border-radius: 999px;
    background: rgba(87, 232, 255, .14); color: #57e8ff; border: 1px solid rgba(87, 232, 255, .35);
  }
  .card h2 { margin: 0; font-size: 18px; color: #fff; }
  .card p { margin: 0; font-size: 13px; color: #9ab6c6; line-height: 1.5; flex: 1; }
  .card-actions { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 6px; }
  .cta { font-size: 13px; font-weight: 700; color: #ffcf6b; text-decoration: none; }
  .btn-preview, .btn-primary, .btn-secondary {
    cursor: pointer; border-radius: 10px; font-size: 12px; font-weight: 700; padding: 7px 12px; border: 1px solid rgba(87, 232, 255, .35);
    background: rgba(87, 232, 255, .12); color: #9beeff;
  }
  .btn-primary {
    background: linear-gradient(135deg, #27c5e8, #1c8fb8); color: #04131a; border: none; padding: 10px 16px; font-size: 13px;
  }
  .console {
    width: 100%; max-width: 960px; padding: 22px; border-radius: 18px;
    background: rgba(8, 22, 30, .92); border: 1px solid rgba(96, 200, 230, .28);
    display: grid; grid-template-columns: 1.2fr 1fr; gap: 20px;
  }
  @media (max-width: 760px) { .console { grid-template-columns: 1fr; } }
  label { display: block; font-size: 12px; color: #8fb4c8; margin-bottom: 6px; font-weight: 600; }
  input, select {
    width: 100%; padding: 9px 11px; border-radius: 10px; border: 1px solid rgba(96, 200, 230, .28);
    background: #040d12; color: #e6f4fa; font-size: 13px; margin-bottom: 12px;
  }
  .swatches { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0 14px; }
  .swatch { display: flex; align-items: center; gap: 6px; font-size: 11px; background: rgba(255,255,255,.04); padding: 4px 8px; border-radius: 8px; }
  .dot { width: 14px; height: 14px; border-radius: 4px; border: 1px solid rgba(255,255,255,.25); }
  .status-box { font-size: 12px; color: #a7c7d8; background: #040d12; padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(96,200,230,.18); min-height: 44px; word-break: break-all; }
  .preview-wrap { width: 100%; max-width: 960px; margin-top: 22px; display: none; flex-direction: column; gap: 10px; }
  .preview-wrap.open { display: flex; }
  iframe { width: 100%; height: 520px; border-radius: 14px; border: 1px solid rgba(96,200,230,.35); background: #000; }
</style>
</head>
<body>
  <header>
    <div class="kicker">DAEGU AGENT CREW · GAME STUDIO INFRA</div>
    <h1>원스톱 게임 스튜디오 &amp; 아케이드</h1>
    <p class="sub">game-style-skill-forge의 스타일 스킬을 선택해 새 게임을 빌드·QA·Pages 배포하고, Discord로 결과를 받아볼 수 있습니다.</p>
  </header>

  <div class="section-title">🕹️ 플레이 가능한 게임 (${apps.length}개)</div>
  <main class="grid">${cards}
  </main>
${refSection}

  <div class="section-title">🛠️ 원스톱 게임 제작 콘솔 (Phase 2)</div>
  <section class="console">
    <div>
      <label for="styleSelect">1. 스타일 스킬 선택 (game-style-skill-forge)</label>
      <select id="styleSelect">${styleOptions}</select>

      <label for="templateSelect">2. 게임 템플릿</label>
      <select id="templateSelect">
        <option value="skyblade-3d">skyblade-3d (젤다 화풍 3D 액션)</option>
        <option value="garden-squad">garden-squad (HD-2D 부대 디펜스)</option>
        <option value="template-game">template-game (3D 스타터)</option>
        <option value="lanebound-2d">lanebound-2d (2D 덱 아레나)</option>
        <option value="lanebound-3d">lanebound-3d (Three.js HD-2D)</option>
      </select>

      <label for="appNameInput">3. 새 앱 이름 (영문 소문자·하이픈)</label>
      <input id="appNameInput" type="text" value="wonder-runner" placeholder="예: wonder-runner" />

      <label for="ghTokenInput">4. GitHub PAT (workflow_dispatch 실행용, 세션 메모리만 사용)</label>
      <input id="ghTokenInput" type="password" placeholder="github_pat_... (입력 시 브라우저에서 바로 Actions 트리거)" />

      <div style="display:flex; gap:10px; flex-wrap:wrap;">
        <button id="btnForge" class="btn-primary" type="button">🚀 빌드 &amp; 배포 실행</button>
        <button id="btnCopyCli" class="btn-secondary" type="button">CLI 명령어 복사</button>
      </div>
    </div>
    <div>
      <label>선택된 스타일 팔레트 (실시간 로드)</label>
      <div id="swatches" class="swatches">로딩 중...</div>
      <label>실행 상태 / Discord 연동 안내</label>
      <div id="statusBox" class="status-box">스타일을 선택하면 팔레트를 불러옵니다. GitHub Secrets에 <code>DISCORD_WEBHOOK_URL</code>이 설정되어 있으면 빌드 완료/실패 시 Discord로 자동 알림이 전송됩니다.</div>
    </div>
  </section>

  <section id="previewWrap" class="preview-wrap">
    <div style="display:flex; justify-content:space-between; align-items:center;">
      <strong id="previewTitle">게임 미리보기</strong>
      <button id="btnClosePreview" class="btn-secondary" type="button">닫기</button>
    </div>
    <iframe id="previewFrame" title="Game Preview"></iframe>
  </section>

<script>
(function () {
  const styleSelect = document.getElementById('styleSelect');
  const templateSelect = document.getElementById('templateSelect');
  const appNameInput = document.getElementById('appNameInput');
  const ghTokenInput = document.getElementById('ghTokenInput');
  const swatchesEl = document.getElementById('swatches');
  const statusBox = document.getElementById('statusBox');
  const previewWrap = document.getElementById('previewWrap');
  const previewFrame = document.getElementById('previewFrame');
  const previewTitle = document.getElementById('previewTitle');

  const saved = sessionStorage.getItem('studio_gh_pat');
  if (saved) ghTokenInput.value = saved;
  ghTokenInput.addEventListener('change', () => sessionStorage.setItem('studio_gh_pat', ghTokenInput.value.trim()));

  async function loadPalette(slug) {
    swatchesEl.textContent = '팔레트 로딩 중...';
    try {
      const url = 'https://raw.githubusercontent.com/Daegu-Agent-Crew/game-style-skill-forge/main/gallery/' + slug + '/assets/tokens.json';
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const pal = data.palette_hex || data.palette || {};
      swatchesEl.innerHTML = Object.entries(pal).map(([k, v]) =>
        '<div class="swatch"><span class="dot" style="background:' + v + '"></span><span>' + k + ' ' + v + '</span></div>'
      ).join('');
    } catch (e) {
      swatchesEl.textContent = '팔레트 로드 실패: ' + e.message;
    }
  }

  styleSelect.addEventListener('change', () => loadPalette(styleSelect.value));
  loadPalette(styleSelect.value);

  document.getElementById('btnCopyCli').addEventListener('click', async () => {
    const cmd = 'node scripts/create-game-from-style.mjs --name ' + appNameInput.value.trim() + ' --style ' + styleSelect.value + ' --template ' + templateSelect.value + ' --from ../game-style-skill-forge --allow-unverified';
    await navigator.clipboard.writeText(cmd);
    statusBox.textContent = '복사됨: ' + cmd;
  });

  document.getElementById('btnForge').addEventListener('click', async () => {
    const token = ghTokenInput.value.trim();
    const appName = appNameInput.value.trim();
    if (!token) {
      statusBox.textContent = 'GitHub Actions 트리거를 위해 workflow 권한이 있는 PAT를 입력하거나, Actions 탭에서 forge-game 워크플로를 실행하세요.';
      return;
    }
    if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(appName)) {
      statusBox.textContent = '앱 이름은 영문 소문자, 숫자, 하이픈만 사용할 수 있습니다.';
      return;
    }
    statusBox.textContent = 'GitHub Actions(forge-game.yml) 실행 요청 중...';
    try {
      const res = await fetch('https://api.github.com/repos/Daegu-Agent-Crew/game-studio-infra/actions/workflows/forge-game.yml/dispatches', {
        method: 'POST',
        headers: {
          'Authorization': 'Bearer ' + token,
          'Accept': 'application/vnd.github+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          ref: 'main',
          inputs: {
            app_name: appName,
            style_slug: styleSelect.value,
            template: templateSelect.value,
            allow_unverified: true
          }
        })
      });
      if (res.status === 204) {
        statusBox.innerHTML = '✅ 워크플로가 시작되었습니다! <a style="color:#57e8ff" target="_blank" href="https://github.com/Daegu-Agent-Crew/game-studio-infra/actions/workflows/forge-game.yml">Actions 진행 상황 보기</a> (완료 시 Discord 웹훅 알림 및 Pages 자동 배포)';
      } else {
        const txt = await res.text();
        statusBox.textContent = '실패 (HTTP ' + res.status + '): ' + txt;
      }
    } catch (e) {
      statusBox.textContent = '네트워크 오류: ' + e.message;
    }
  });

  document.querySelectorAll('[data-preview]').forEach((btn) => {
    btn.addEventListener('click', () => {
      previewTitle.textContent = btn.getAttribute('data-title');
      previewFrame.src = btn.getAttribute('data-preview');
      previewWrap.classList.add('open');
      previewWrap.scrollIntoView({ behavior: 'smooth' });
    });
  });
  document.getElementById('btnClosePreview').addEventListener('click', () => {
    previewFrame.src = 'about:blank';
    previewWrap.classList.remove('open');
  });
})();
</script>
</body>
</html>
`;

fs.writeFileSync(path.join(SITE_DIR, 'index.html'), html);
console.log('Generated _site/index.html for apps:', apps.join(', '));
