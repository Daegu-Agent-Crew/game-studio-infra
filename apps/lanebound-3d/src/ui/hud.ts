/** 라인바운드 3D HUD & UI 컨트롤러
 *  - 상단: 넥서스/포탈 HP바, 웨이브 타이머, 골드/CS/팩, 조작모드/음소거/품질/일시정지
 *  - 좌상단: 실시간 미니맵 (클릭 이동 지원)
 *  - 하단: 클릭 가능한 Q/W/E/R/B 스킬바 + Lv.6 잠금 + 쿨다운 + 툴팁
 *  - 모바일: 좌하단 가상 조이스틱
 *  - 오버레이: 챔피언 선택, 실제 카드팩(리롤/획득), 포탑 건설/업그레이드, 일시정지, 승패 결과 */
import { CFG, CHAMPIONS, CARD_BY_ID, RARITY } from '../core/config';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type ControlScheme = 'click-qwer' | 'wasd-1234';

export interface HUDCallbacks {
  onSelectChamp(champId: string): void;
  onCast(slot: 'q' | 'w' | 'e' | 'r' | 'b'): void;
  onPauseToggle(): void;
  onRestart(): void;
  onSoundToggle(): boolean;
  onQualityToggle(q: 'high' | 'low'): void;
  onSchemeToggle(scheme: ControlScheme): void;
  onTakePack(): void;
  onRerollPack(): void;
  onBuildTower(padIndex: number, type: 'laser' | 'frost' | 'barracks'): void;
  onUpgradeTower(padIndex: number): void;
  onMinimapMove(worldX: number, worldY: number): void;
}

export interface HUD {
  update(run: any): void;
  toggleQuality(): 'high' | 'low';
  showPack(run: any): void;
  closePack(): void;
  isPackOpen(): boolean;
  openBuild(padIndex: number, run: any): void;
  closeBuild(): void;
  isBuildOpen(): boolean;
  showSelect(): void;
  hideSelect(): void;
  showPause(run: any): void;
  closePause(): void;
  showEnd(summary: any): void;
  hideEnd(): void;
  banner(main: string, sub?: string, ms?: number): void;
  toast(msg: string, color?: string): void;
  hint(msg: string, ms?: number): void;
  getStick(): { x: number; y: number; active: boolean };
  setSchemeLabel(scheme: ControlScheme): void;
}

export function createHUD(cb: HUDCallbacks): HUD {
  const style = document.createElement('style');
  style.textContent = `
    #lb-hud { position: fixed; inset: 0; pointer-events: none; font-family: "Pretendard", "Apple SD Gothic Neo", sans-serif; z-index: 100; color: #e6f4fa; user-select: none; }
    #lb-top-wrap { position: absolute; top: 10px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 10px; max-width: calc(100vw - 24px); }
    .lb-base { display: flex; align-items: center; gap: 8px; min-width: 145px; background: rgba(9,22,29,0.88); border: 1px solid rgba(96,200,230,0.28); border-radius: 10px; padding: 6px 10px; backdrop-filter: blur(6px); }
    .lb-base-lbl { font-size: 10px; color: #8aa9ba; letter-spacing: .08em; }
    .lb-base-bar { height: 6px; width: 100%; background: rgba(255,255,255,0.1); border-radius: 3px; overflow: hidden; margin-top: 3px; }
    .lb-base-fill { height: 100%; transition: width .2s; }
    #lb-nexus-fill { background: linear-gradient(90deg, #2bb8d6, #8ff6ff); }
    #lb-portal-fill { background: linear-gradient(90deg, #ff9d3d, #ff5f8a); margin-left: auto; }
    #lb-wave-box { text-align: center; background: rgba(18,14,32,0.9); border: 1px solid rgba(176,140,255,0.35); border-radius: 10px; padding: 4px 12px; min-width: 90px; }
    #lb-wave { font-size: 16px; font-weight: 800; color: #fff; line-height: 1.1; }
    #lb-wave-sub { font-size: 10px; color: #b08cff; font-family: monospace; }

    #lb-res-bar { position: absolute; top: 58px; left: 50%; transform: translateX(-50%); display: flex; gap: 12px; font-size: 12px; background: rgba(9,22,29,0.78); border: 1px solid rgba(96,200,230,0.18); border-radius: 999px; padding: 3px 14px; }
    #lb-res-bar b { color: #ffd166; }

    #lb-controls-top { position: absolute; top: 10px; right: 12px; display: flex; gap: 6px; pointer-events: auto; }
    .lb-top-btn { cursor: pointer; font-size: 11px; font-weight: 600; color: #d9e4c9; background: rgba(12,28,38,0.86); border: 1px solid rgba(96,200,230,0.28); border-radius: 8px; padding: 5px 9px; transition: background .15s; }
    .lb-top-btn:hover { background: rgba(24,52,68,0.95); border-color: #57e8ff; }

    #lb-minimap-wrap { position: absolute; top: 12px; left: 12px; background: rgba(9,22,29,0.86); border: 1px solid rgba(96,200,230,0.28); border-radius: 10px; padding: 5px; pointer-events: auto; cursor: crosshair; }
    #lb-minimap { display: block; width: 120px; height: 112px; border-radius: 6px; background: #07131a; }

    #lb-hp-wrap { position: absolute; bottom: 72px; left: 50%; transform: translateX(-50%); width: 240px; text-align: center; }
    #lb-champ-meta { display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 3px; color: #ffd166; font-weight: 700; text-shadow: 0 1px 2px #000; }
    #lb-hpbar { width: 100%; height: 8px; background: rgba(15,23,42,0.88); border: 1px solid rgba(255,255,255,0.18); border-radius: 4px; overflow: hidden; }
    #lb-hpfill { height: 100%; background: linear-gradient(90deg, #22c55e, #4ade80); transition: width 0.15s; }
    #lb-xpbar { width: 100%; height: 3px; background: rgba(255,255,255,0.1); border-radius: 2px; margin-top: 2px; overflow: hidden; }
    #lb-xpfill { height: 100%; background: #a855f7; transition: width 0.15s; }

    #lb-bottom { position: absolute; bottom: 14px; left: 50%; transform: translateX(-50%); display: flex; gap: 8px; align-items: flex-end; pointer-events: auto; }
    .lb-skill { width: 48px; height: 48px; border-radius: 10px; background: rgba(16,24,42,0.92); border: 1.5px solid #2a3a5e; display: flex; align-items: center; justify-content: center; position: relative; color: #e6f4fa; font-size: 18px; cursor: pointer; transition: transform .1s, border-color .15s; }
    .lb-skill:hover { transform: translateY(-2px); border-color: #57e8ff; }
    .lb-skill:active { transform: scale(0.95); }
    .lb-skill.ready { border-color: #83ad53; box-shadow: 0 0 10px rgba(131,173,83,0.28); }
    .lb-skill.on-cd { border-color: #4a4843; opacity: 0.82; }
    .lb-skill.locked { border-color: #334155; opacity: 0.6; }
    .lb-cd { position: absolute; inset: 0; background: rgba(0,0,0,0.65); border-radius: 8px; clip-path: inset(0 0 100% 0); pointer-events: none; }
    .lb-cd-text { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 800; color: #fff; pointer-events: none; }
    .lb-key { position: absolute; top: -15px; left: 4px; font-size: 10px; font-weight: 700; color: #9fb4cc; pointer-events: none; }
    .lb-lock { position: absolute; bottom: 2px; font-size: 9px; color: #ffd166; font-weight: 700; display: none; pointer-events: none; }
    .lb-skill.locked .lb-lock { display: block; }
    #lb-b { width: 52px; height: 48px; border-radius: 10px; background: rgba(24,20,44,0.92); border: 1.5px solid #6366f1; color: #e0e7ff; font-size: 11px; font-weight: 700; display: flex; flex-direction: column; align-items: center; justify-content: center; cursor: pointer; position: relative; }
    #lb-b:hover { border-color: #a5b4fc; }

    #lb-recall-bar { position: absolute; bottom: 108px; left: 50%; transform: translateX(-50%); background: rgba(15,23,42,0.9); border: 1px solid #57e8ff; border-radius: 999px; padding: 4px 14px; font-size: 12px; color: #57e8ff; display: none; }

    #lb-stick { position: absolute; left: 18px; bottom: 18px; width: 104px; height: 104px; border-radius: 50%; background: rgba(15,30,42,0.45); border: 1.5px solid rgba(87,232,255,0.35); pointer-events: auto; touch-action: none; display: none; }
    #lb-stick-knob { position: absolute; left: 50%; top: 50%; width: 42px; height: 42px; margin: -21px 0 0 -21px; border-radius: 50%; background: rgba(87,232,255,0.65); border: 2px solid #fff; pointer-events: none; }

    #lb-banner { position: absolute; top: 102px; left: 50%; transform: translateX(-50%); text-align: center; background: rgba(6,17,24,0.88); border: 1px solid rgba(87,232,255,0.45); border-radius: 12px; padding: 8px 22px; display: none; }
    #lb-banner-main { font-size: 18px; font-weight: 800; color: #fff; }
    #lb-banner-sub { font-size: 12px; color: #8ff6ff; margin-top: 2px; }
    #lb-toasts { position: absolute; top: 162px; left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; gap: 6px; align-items: center; }
    .lb-toast { background: rgba(9,22,29,0.9); border: 1px solid rgba(96,200,230,0.35); border-radius: 8px; padding: 5px 12px; font-size: 12px; font-weight: 600; }
    #lb-hint { position: absolute; bottom: 132px; left: 50%; transform: translateX(-50%); background: rgba(0,0,0,0.72); border-radius: 8px; padding: 4px 12px; font-size: 12px; color: #e2e8f0; display: none; white-space: nowrap; }

    .lb-modal { position: absolute; inset: 0; background: rgba(4,10,16,0.84); backdrop-filter: blur(6px); display: none; align-items: center; justify-content: center; pointer-events: auto; z-index: 200; padding: 16px; }
    .lb-panel { background: #0c1b24; border: 1px solid rgba(96,200,230,0.38); border-radius: 16px; padding: 20px; max-width: 680px; width: 100%; box-shadow: 0 24px 60px rgba(0,0,0,0.65); }
    .lb-btn { cursor: pointer; padding: 8px 16px; border-radius: 10px; font-weight: 700; font-size: 13px; border: 1px solid rgba(255,255,255,0.18); background: #163242; color: #fff; transition: background .15s; }
    .lb-btn:hover { background: #1e465c; }
    .lb-btn.primary { background: #0284c7; border-color: #38bdf8; }
    .lb-btn.primary:hover { background: #0369a1; }

    @media (max-width: 720px) {
      .lb-base { min-width: 96px; padding: 4px 7px; }
      #lb-minimap { width: 84px; height: 78px; }
      #lb-controls-top { top: 58px; right: 8px; }
      #lb-res-bar { top: auto; bottom: 124px; }
      #lb-stick { display: block; }
    }
    @media (pointer: coarse) {
      #lb-stick { display: block; }
    }
  `;
  document.head.appendChild(style);

  const hud = document.createElement('div');
  hud.id = 'lb-hud';
  hud.innerHTML = `
    <div id="lb-minimap-wrap" title="클릭하여 해당 위치로 이동"><canvas id="lb-minimap" width="160" height="148"></canvas></div>

    <div id="lb-top-wrap">
      <div class="lb-base">
        <div style="flex:1">
          <div class="lb-base-lbl">아군 넥서스</div>
          <div class="lb-base-bar"><div class="lb-base-fill" id="lb-nexus-fill" style="width:100%"></div></div>
        </div>
      </div>
      <div id="lb-wave-box">
        <div id="lb-wave">W 01</div>
        <div id="lb-wave-sub">0:00</div>
      </div>
      <div class="lb-base" style="text-align:right">
        <div style="flex:1">
          <div class="lb-base-lbl">적 포탈</div>
          <div class="lb-base-bar"><div class="lb-base-fill" id="lb-portal-fill" style="width:100%"></div></div>
        </div>
      </div>
    </div>

    <div id="lb-res-bar">
      <span>◈ <b id="lb-gold">0</b></span>
      <span>⚔ <b id="lb-cs">0</b> CS</span>
      <span>✦ <b id="lb-packs">0</b> 팩</span>
    </div>

    <div id="lb-controls-top">
      <button type="button" class="lb-top-btn" id="lb-scheme-btn">조작: 클릭이동+QWER</button>
      <button type="button" class="lb-top-btn" id="lb-sound-btn">🔊</button>
      <button type="button" class="lb-top-btn" id="lb-q-toggle">q: high</button>
      <button type="button" class="lb-top-btn" id="lb-pause-btn">❚❚</button>
    </div>

    <div id="lb-hp-wrap">
      <div id="lb-champ-meta"><span id="lb-level">Lv.1 아케인 레인저</span><span id="lb-hptext">620/620</span></div>
      <div id="lb-hpbar"><div id="lb-hpfill" style="width:100%"></div></div>
      <div id="lb-xpbar"><div id="lb-xpfill" style="width:0%"></div></div>
    </div>

    <div id="lb-recall-bar">귀환 중...</div>

    <div id="lb-bottom">
      <button type="button" class="lb-skill" id="lb-q" data-slot="q"><span class="lb-key">Q</span><span class="lb-glyph">➶</span><div class="lb-cd" id="lb-q-cd"></div><span class="lb-cd-text" id="lb-q-text"></span><span class="lb-lock">Lv.6</span></button>
      <button type="button" class="lb-skill" id="lb-w" data-slot="w"><span class="lb-key">W</span><span class="lb-glyph">❉</span><div class="lb-cd" id="lb-w-cd"></div><span class="lb-cd-text" id="lb-w-text"></span><span class="lb-lock">Lv.6</span></button>
      <button type="button" class="lb-skill" id="lb-e" data-slot="e"><span class="lb-key">E</span><span class="lb-glyph">»</span><div class="lb-cd" id="lb-e-cd"></div><span class="lb-cd-text" id="lb-e-text"></span><span class="lb-lock">Lv.6</span></button>
      <button type="button" class="lb-skill" id="lb-r" data-slot="r"><span class="lb-key">R</span><span class="lb-glyph">☄</span><div class="lb-cd" id="lb-r-cd"></div><span class="lb-cd-text" id="lb-r-text"></span><span class="lb-lock">Lv.6</span></button>
      <button type="button" id="lb-b" data-slot="b"><span style="font-size:14px">✦</span><span>카드팩(B)</span></button>
    </div>

    <div id="lb-stick"><div id="lb-stick-knob"></div></div>

    <div id="lb-banner"><div id="lb-banner-main"></div><div id="lb-banner-sub"></div></div>
    <div id="lb-toasts"></div>
    <div id="lb-hint"></div>

    <!-- 챔피언 선택 오버레이 -->
    <div class="lb-modal" id="lb-select-modal">
      <div class="lb-panel">
        <div style="font-size:11px;letter-spacing:.2em;color:#57e8ff;font-weight:700">LANEBOUND 3D · CHAMPIONS</div>
        <h2 style="margin:6px 0 4px;font-size:22px;color:#fff">라인바운드 — 챔피언 선택</h2>
        <p style="margin:0 0 14px;font-size:13px;color:#8aa9ba">전장 클릭(또는 방향키)으로 이동하고, 마우스로 조준해 Q·W·E·R 스킬을 사용하세요.</p>
        <div id="lb-champ-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px"></div>
      </div>
    </div>

    <!-- 부스터 카드팩 모달 -->
    <div class="lb-modal" id="lb-pack-modal">
      <div class="lb-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <div>
            <div style="font-size:11px;color:#ffd166;font-weight:700">BOOSTER PACK</div>
            <h3 style="margin:2px 0 0;font-size:18px">카드팩 개봉 — 3장 모두 획득</h3>
          </div>
          <button type="button" class="lb-btn" id="lb-reroll-btn">리롤</button>
        </div>
        <div id="lb-pack-cards" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px"></div>
        <div style="margin-top:14px;text-align:right">
          <button type="button" class="lb-btn primary" id="lb-take-pack-btn">모두 획득하고 복귀</button>
        </div>
      </div>
    </div>

    <!-- 포탑 건설 모달 -->
    <div class="lb-modal" id="lb-build-modal">
      <div class="lb-panel" style="max-width:420px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <h3 style="margin:0;font-size:17px" id="lb-build-title">방어 포탑 건설</h3>
          <button type="button" class="lb-btn" id="lb-build-close">닫기</button>
        </div>
        <div id="lb-build-body" style="display:flex;flex-direction:column;gap:8px"></div>
      </div>
    </div>

    <!-- 일시정지 모달 -->
    <div class="lb-modal" id="lb-pause-modal">
      <div class="lb-panel" style="max-width:360px;text-align:center">
        <h3 style="margin:0 0 8px;font-size:20px">일시정지</h3>
        <p id="lb-pause-stats" style="font-size:13px;color:#8aa9ba;margin:0 0 16px"></p>
        <div style="display:flex;gap:8px;justify-content:center">
          <button type="button" class="lb-btn primary" id="lb-resume-btn">계속하기 (Esc)</button>
          <button type="button" class="lb-btn" id="lb-restart-btn">챔피언 재선택</button>
        </div>
      </div>
    </div>

    <!-- 승패 결과 모달 -->
    <div class="lb-modal" id="lb-end-modal">
      <div class="lb-panel" style="max-width:420px;text-align:center">
        <h2 id="lb-end-title" style="margin:0 0 8px;font-size:26px">승리!</h2>
        <p id="lb-end-summary" style="font-size:13px;color:#cbd5e1;margin:0 0 18px;line-height:1.6"></p>
        <button type="button" class="lb-btn primary" id="lb-end-restart-btn">새 게임 시작</button>
      </div>
    </div>
  `;
  document.body.appendChild(hud);

  let quality: 'high' | 'low' = 'high';
  let scheme: ControlScheme = 'click-qwer';
  let packOpen = false;
  let buildOpen = false;
  let currentBuildPad = -1;
  let bannerTimer: number | null = null;
  let hintTimer: number | null = null;

  // Top controls
  const qToggle = document.getElementById('lb-q-toggle')!;
  qToggle.addEventListener('click', () => {
    quality = quality === 'high' ? 'low' : 'high';
    qToggle.textContent = 'q: ' + quality;
    cb.onQualityToggle(quality);
  });

  const soundBtn = document.getElementById('lb-sound-btn')!;
  soundBtn.addEventListener('click', () => {
    const on = cb.onSoundToggle();
    soundBtn.textContent = on ? '🔊' : '🔇';
  });

  const schemeBtn = document.getElementById('lb-scheme-btn')!;
  function setSchemeLabel(s: ControlScheme): void {
    scheme = s;
    schemeBtn.textContent = s === 'click-qwer' ? '조작: 클릭이동+QWER' : '조작: WASD+1234';
  }
  schemeBtn.addEventListener('click', () => {
    const next: ControlScheme = scheme === 'click-qwer' ? 'wasd-1234' : 'click-qwer';
    setSchemeLabel(next);
    cb.onSchemeToggle(next);
  });

  document.getElementById('lb-pause-btn')!.addEventListener('click', () => cb.onPauseToggle());

  // Skill buttons
  (['q', 'w', 'e', 'r', 'b'] as const).forEach((slot) => {
    document.getElementById('lb-' + slot)!.addEventListener('click', (e) => {
      e.stopPropagation();
      cb.onCast(slot);
    });
  });

  // Minimap click -> move
  const mmCanvas = document.getElementById('lb-minimap') as HTMLCanvasElement;
  mmCanvas.addEventListener('click', (e) => {
    const rect = mmCanvas.getBoundingClientRect();
    const wx = ((e.clientX - rect.left) / rect.width) * CFG.WORLD_W;
    const wy = ((e.clientY - rect.top) / rect.height) * CFG.WORLD_H;
    cb.onMinimapMove(wx, wy);
  });

  // Touch joystick
  const stickEl = document.getElementById('lb-stick')!;
  const knobEl = document.getElementById('lb-stick-knob')!;
  const stick = { x: 0, y: 0, active: false, id: -1 };
  const maxR = 38;
  function updateStick(ev: PointerEvent): void {
    const rect = stickEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = ev.clientX - cx;
    let dy = ev.clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
    stick.x = dx / maxR;
    stick.y = dy / maxR;
    knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  stickEl.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    stick.active = true;
    stick.id = ev.pointerId;
    stickEl.setPointerCapture(ev.pointerId);
    updateStick(ev);
  });
  stickEl.addEventListener('pointermove', (ev) => {
    if (!stick.active || ev.pointerId !== stick.id) return;
    ev.preventDefault();
    updateStick(ev);
  });
  const endStick = (ev: PointerEvent): void => {
    if (ev.pointerId !== stick.id) return;
    stick.active = false;
    stick.x = 0;
    stick.y = 0;
    knobEl.style.transform = 'translate(0, 0)';
  };
  stickEl.addEventListener('pointerup', endStick);
  stickEl.addEventListener('pointercancel', endStick);

  // Champion select modal
  const champGrid = document.getElementById('lb-champ-grid')!;
  champGrid.innerHTML = CHAMPIONS.map((ch: any) => `
    <button type="button" data-champ="${ch.id}" style="text-align:left;padding:14px;border-radius:12px;background:#112632;border:1.5px solid rgba(96,200,230,0.3);cursor:pointer;color:#e6f4fa">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <strong style="font-size:16px;color:#fff">${ch.name}</strong>
        <span style="font-size:11px;color:#57e8ff">${ch.role || ch.id.toUpperCase()}</span>
      </div>
      <div style="font-size:12px;color:#9fb4cc;margin:6px 0 8px">${ch.title || ''}</div>
      <div style="font-size:11px;color:#cbd5e1;line-height:1.5">
        Q: ${ch.skills.q.name} · W: ${ch.skills.w.name}<br/>
        E: ${ch.skills.e.name} · R: ${ch.skills.r.name}
      </div>
    </button>
  `).join('');
  champGrid.querySelectorAll('button[data-champ]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = (btn as HTMLElement).dataset.champ || 'ranger';
      cb.onSelectChamp(id);
    });
  });

  // Pack modal controls
  document.getElementById('lb-reroll-btn')!.addEventListener('click', () => cb.onRerollPack());
  document.getElementById('lb-take-pack-btn')!.addEventListener('click', () => cb.onTakePack());

  // Build modal controls
  document.getElementById('lb-build-close')!.addEventListener('click', () => closeBuild());

  // Pause & End controls
  document.getElementById('lb-resume-btn')!.addEventListener('click', () => cb.onPauseToggle());
  document.getElementById('lb-restart-btn')!.addEventListener('click', () => cb.onRestart());
  document.getElementById('lb-end-restart-btn')!.addEventListener('click', () => cb.onRestart());

  function renderPackCards(run: any): void {
    const pack = run.pack;
    if (!pack) return;
    const container = document.getElementById('lb-pack-cards')!;
    container.innerHTML = pack.cards.map((c: any) => {
      const def = (CARD_BY_ID as Record<string, any>)[c.id];
      const rar = (RARITY as Record<string, any>)[def?.rarity || 'common'] || RARITY.common;
      return `
        <div style="border-radius:12px;padding:14px;background:#132531;border:1.5px solid ${rar.color}">
          <div style="font-size:10px;font-weight:700;color:${rar.color}">${rar.name} · T${c.tier}</div>
          <div style="font-size:15px;font-weight:800;color:#fff;margin:4px 0">${def?.glyph || '✦'} ${def?.name || c.id}</div>
          <div style="font-size:12px;color:#9fb4cc;line-height:1.4">${def?.desc || ''}</div>
        </div>
      `;
    }).join('');
    const rerollBtn = document.getElementById('lb-reroll-btn') as HTMLButtonElement;
    rerollBtn.textContent = `리롤 (◈ ${pack.rerollCost ?? 40})`;
  }

  function showPack(run: any): void {
    packOpen = true;
    renderPackCards(run);
    document.getElementById('lb-pack-modal')!.style.display = 'flex';
  }
  function closePack(): void {
    packOpen = false;
    document.getElementById('lb-pack-modal')!.style.display = 'none';
  }

  function openBuild(padIndex: number, run: any): void {
    currentBuildPad = padIndex;
    buildOpen = true;
    const pad = run.pads?.[padIndex];
    const body = document.getElementById('lb-build-body')!;
    const title = document.getElementById('lb-build-title')!;
    if (pad?.tower) {
      title.textContent = `포탑 업그레이드 (Lv.${pad.tower.level || 1})`;
      const cost = CFG.towerUpgradeCost;
      body.innerHTML = `<button type="button" class="lb-btn primary" id="lb-up-btn">포탑 강화 (◈ ${cost})</button>`;
      document.getElementById('lb-up-btn')!.addEventListener('click', () => cb.onUpgradeTower(currentBuildPad));
    } else {
      title.textContent = `방어 포탑 건설 (보유 ◈ ${Math.floor(run.gold)})`;
      const types: Array<{ id: 'laser' | 'frost' | 'barracks'; label: string }> = [
        { id: 'laser', label: `레이저 포탑 (◈ ${CFG.towerBuildCost.laser})` },
        { id: 'frost', label: `빙결 포탑 (◈ ${CFG.towerBuildCost.frost})` },
        { id: 'barracks', label: `대포 병영 (◈ ${CFG.towerBuildCost.barracks})` },
      ];
      body.innerHTML = types.map((t) => `<button type="button" class="lb-btn" data-t="${t.id}">${t.label}</button>`).join('');
      body.querySelectorAll('button[data-t]').forEach((b) => {
        b.addEventListener('click', () => {
          const tp = (b as HTMLElement).dataset.t as 'laser' | 'frost' | 'barracks';
          cb.onBuildTower(currentBuildPad, tp);
        });
      });
    }
    document.getElementById('lb-build-modal')!.style.display = 'flex';
  }
  function closeBuild(): void {
    buildOpen = false;
    document.getElementById('lb-build-modal')!.style.display = 'none';
  }

  function drawMinimap(run: any): void {
    const ctx = mmCanvas.getContext('2d');
    if (!ctx) return;
    const w = mmCanvas.width;
    const h = mmCanvas.height;
    ctx.fillStyle = '#07151d';
    ctx.fillRect(0, 0, w, h);

    // River band
    ctx.fillStyle = 'rgba(43, 184, 214, 0.22)';
    const ry0 = (CFG.river.y0 / CFG.WORLD_H) * h;
    const ry1 = (CFG.river.y1 / CFG.WORLD_H) * h;
    ctx.fillRect(0, ry0, w, ry1 - ry0);

    // Lanes
    ctx.strokeStyle = 'rgba(134, 173, 141, 0.35)';
    ctx.lineWidth = 3;
    for (const lane of CFG.lanePoints) {
      ctx.beginPath();
      lane.forEach(([px, py]: number[], idx: number) => {
        const x = (px / CFG.WORLD_W) * w;
        const y = (py / CFG.WORLD_H) * h;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    // Entities
    for (const e of run.ents || []) {
      if (e.dead) continue;
      const x = (e.x / CFG.WORLD_W) * w;
      const y = (e.y / CFG.WORLD_H) * h;
      ctx.fillStyle = e.kind === 'boss' ? '#c084fc' : (e.team === 'ally' ? '#57e8ff' : '#ff5f8a');
      const r = e.kind === 'nexus' || e.kind === 'portal' ? 5 : (e.kind === 'tower' || e.kind === 'boss' ? 3.5 : 2);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Champion
    if (run.champ && !run.champ.dead) {
      const cx = (run.champ.x / CFG.WORLD_W) * w;
      const cy = (run.champ.y / CFG.WORLD_H) * h;
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  let lastUpdate = 0;
  function update(run: any): void {
    const now = performance.now();
    if (now - lastUpdate < 80) return;
    lastUpdate = now;

    const c = run.champ;
    const def = run.def;
    document.getElementById('lb-wave')!.textContent = 'W ' + String(run.wave).padStart(2, '0');
    const leftSec = Math.max(0, Math.ceil(run.nextWaveIn ?? 0));
    const min = Math.floor(leftSec / 60);
    const sec = String(leftSec % 60).padStart(2, '0');
    document.getElementById('lb-wave-sub')!.textContent = `${min}:${sec}`;
    document.getElementById('lb-gold')!.textContent = String(Math.floor(run.gold));
    document.getElementById('lb-cs')!.textContent = String(run.cs);
    document.getElementById('lb-packs')!.textContent = String(run.packs ?? 0);

    const nx = run.nexus ? Math.max(0, (run.nexus.hp / run.nexus.maxHp) * 100) : 100;
    const pt = run.portal ? Math.max(0, (run.portal.hp / run.portal.maxHp) * 100) : 100;
    document.getElementById('lb-nexus-fill')!.style.width = `${nx}%`;
    document.getElementById('lb-portal-fill')!.style.width = `${pt}%`;

    document.getElementById('lb-level')!.textContent = `Lv.${c.level} ${def?.name || ''}`;
    document.getElementById('lb-hptext')!.textContent = c.dead
      ? `부활 ${Math.ceil(c.respawnTimer || 0)}초`
      : `${Math.ceil(c.hp)} / ${Math.ceil(c.maxHp)}`;
    const hpPct = c.dead ? 0 : Math.max(0, Math.min(100, (c.hp / c.maxHp) * 100));
    document.getElementById('lb-hpfill')!.style.width = `${hpPct}%`;
    const xpPct = c.xpNext ? Math.min(100, (c.xp / c.xpNext) * 100) : 0;
    document.getElementById('lb-xpfill')!.style.width = `${xpPct}%`;

    const recallBar = document.getElementById('lb-recall-bar')!;
    if (run.recall?.active) {
      recallBar.style.display = 'block';
      const pct = Math.min(100, Math.round(((run.recall.t || 0) / 1.5) * 100));
      recallBar.textContent = `귀환 중... ${pct}% (이동 시 취소)`;
    } else {
      recallBar.style.display = 'none';
    }

    const slots = ['q', 'w', 'e', 'r'] as const;
    for (const slot of slots) {
      const el = document.getElementById('lb-' + slot)!;
      const cdEl = document.getElementById('lb-' + slot + '-cd')!;
      const txtEl = document.getElementById('lb-' + slot + '-text')!;
      const glyphEl = el.querySelector('.lb-glyph')!;
      const skDef = def?.skills?.[slot];
      if (skDef) {
        glyphEl.textContent = skDef.icon || slot.toUpperCase();
        el.title = `${skDef.name} — ${skDef.desc}`;
      }
      const locked = Boolean(skDef?.unlock && c.level < skDef.unlock);
      const cd = c.cds?.[slot] || 0;
      const maxCd = skDef?.cd || 6;
      if (locked) {
        el.className = 'lb-skill locked';
        cdEl.style.clipPath = 'inset(0 0 0 0)';
        txtEl.textContent = '';
      } else if (cd > 0) {
        el.className = 'lb-skill on-cd';
        const pct = Math.min(100, (cd / maxCd) * 100);
        cdEl.style.clipPath = `inset(${100 - pct}% 0 0 0)`;
        txtEl.textContent = cd > 1 ? String(Math.ceil(cd)) : cd.toFixed(1);
      } else {
        el.className = 'lb-skill ready';
        cdEl.style.clipPath = 'inset(0 0 100% 0)';
        txtEl.textContent = '';
      }
    }

    drawMinimap(run);
  }

  function banner(main: string, sub = '', ms = 1800): void {
    const el = document.getElementById('lb-banner')!;
    document.getElementById('lb-banner-main')!.textContent = main;
    document.getElementById('lb-banner-sub')!.textContent = sub;
    el.style.display = 'block';
    if (bannerTimer) window.clearTimeout(bannerTimer);
    bannerTimer = window.setTimeout(() => { el.style.display = 'none'; }, ms);
  }

  function toast(msg: string, color = '#c9f7ff'): void {
    const wrap = document.getElementById('lb-toasts')!;
    const item = document.createElement('div');
    item.className = 'lb-toast';
    item.style.color = color;
    item.textContent = msg;
    wrap.appendChild(item);
    window.setTimeout(() => item.remove(), 2200);
  }

  function hint(msg: string, ms = 2500): void {
    const el = document.getElementById('lb-hint')!;
    el.textContent = msg;
    el.style.display = 'block';
    if (hintTimer) window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => { el.style.display = 'none'; }, ms);
  }

  return {
    update,
    toggleQuality: () => quality,
    showPack,
    closePack,
    isPackOpen: () => packOpen,
    openBuild,
    closeBuild,
    isBuildOpen: () => buildOpen,
    showSelect: () => { document.getElementById('lb-select-modal')!.style.display = 'flex'; },
    hideSelect: () => { document.getElementById('lb-select-modal')!.style.display = 'none'; },
    showPause: (run: any) => {
      document.getElementById('lb-pause-stats')!.textContent = `Wave ${run.wave} · Lv.${run.champ.level} · CS ${run.cs} · Gold ${Math.floor(run.gold)}`;
      document.getElementById('lb-pause-modal')!.style.display = 'flex';
    },
    closePause: () => { document.getElementById('lb-pause-modal')!.style.display = 'none'; },
    showEnd: (summary: any) => {
      document.getElementById('lb-end-title')!.textContent = summary.won ? '승리!' : '패배...';
      document.getElementById('lb-end-summary')!.innerHTML = `도달 웨이브: <b>W${summary.wave}</b> · 처치(CS): <b>${summary.cs}</b><br/>최종 레벨: <b>Lv.${summary.level}</b> · 획득 골드: <b>${Math.floor(summary.gold)}</b>`;
      document.getElementById('lb-end-modal')!.style.display = 'flex';
    },
    hideEnd: () => { document.getElementById('lb-end-modal')!.style.display = 'none'; },
    banner,
    toast,
    hint,
    getStick: () => ({ x: stick.x, y: stick.y, active: stick.active }),
    setSchemeLabel,
  };
}
