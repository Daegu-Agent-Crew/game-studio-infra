/** HUD — 세로 9:16 · 360px+ (docs/mobile-ux-checklist.md). ui 계층: core만 임포트 */
import type { CardDef, RunState } from '../core/game';

export interface Hud {
  flash(alpha: number): void;
  hurt(): void;
  hideBanner(): void;
  setInGameVisible(on: boolean): void;
  showTitle(): void;
  hideTitle(): void;
  showBanner(text: string, sub: string): void;
  showCardHint(step: number): void;
  showLevelup(cards: CardDef[], owned: number): void;
  hideLevelup(): void;
  showResult(won: boolean, stats: ResultStats): void;
  hideResult(): void;
  update(state: RunState): void;
  spawnDamage(x: number, y: number, amount: number, crit: boolean): void;
  /** 보스 체력바 — name을 주면 이름표도 바꾼다(잿빛 검무사·심연의 드래곤) */
  setBossVisible(on: boolean, name?: string): void;
  setMuted(muted: boolean): void;
  dvh(): number;
}

export interface ResultStats {
  time: number;
  kills: number;
  cards: number;
  wave: string;
  /** 최고 클리어 기록(초). 없으면 표시하지 않는다. */
  best?: number | null;
  /** 이번 판이 최고 기록을 새로 썼는지 */
  newBest?: boolean;
}

export function createHud(root: HTMLElement): Hud {
  root.innerHTML = `
    <div class="hud-top">
      <div class="hp-wrap">
        <div class="hp-label"><span>생명력</span><span id="hp-text">100 / 100</span></div>
        <div class="hp-bar"><div class="hp-fill" id="hp-fill"></div></div>
      </div>
      <div class="wave-info">
        <div class="wave-label" id="wave-label">웨이브 1</div>
        <div class="wave-time" id="wave-time">0.0s</div>
      </div>
    </div>

    <div class="boss-wrap" id="boss-wrap">
      <div class="boss-name" id="boss-name">심연의 드래곤</div>
      <div class="boss-bar"><div class="boss-fill" id="boss-fill"></div></div>
    </div>

    <div class="banner" id="banner"><strong id="banner-main"></strong><span id="banner-sub"></span></div>

    <div class="hud-bottom">
      <div class="charge-row">
        <div class="charge-bar"><div class="charge-fill" id="charge-fill"></div></div>
        <div class="charge-label" id="charge-label">홀드 = 차지</div>
      </div>
      <div class="tutorial" id="tutorial"></div>
    </div>

    <div class="overlay" id="title-overlay">
      <div class="title-kicker">DAEGU AGENT CREW · 3D ACTION</div>
      <h1 class="game-title">스카이블레이드</h1>
      <p class="game-sub">젤다 화풍 세로 아레나 · 한 손가락 회전 베기</p>
      <button type="button" class="btn-primary" id="btn-start" aria-label="게임 시작">탭하여 시작</button>
      <p class="title-hint">드래그로 이동 · 손가락을 대고 있으면 차지 · 놓으면 회전 베기</p>
      <p class="title-goal">3웨이브와 잿빛 검무사를 넘어 심연의 드래곤을 베어라</p>
    </div>

    <div class="overlay" id="levelup-overlay">
      <div class="levelup-head">
        <div class="title-kicker">LEVEL UP</div>
        <h2>문장을 하나 골라라</h2>
        <p class="levelup-owned" id="levelup-owned"></p>
      </div>
      <div class="cards" id="cards"></div>
    </div>

    <div class="overlay" id="result-overlay">
      <h2 id="result-title">승리</h2>
      <p id="result-sub">심연의 드래곤을 쓰러뜨렸다</p>
      <div class="result-stats" id="result-stats"></div>
      <button type="button" class="btn-primary" id="btn-retry" aria-label="다시 도전">다시 도전</button>
    </div>

    <button type="button" class="btn-restart" id="btn-restart" aria-label="재시작">↻</button>
    <button type="button" class="btn-restart btn-mute" id="btn-mute" aria-label="소리 끄기" aria-pressed="false">🔊</button>
    <div class="vignette" id="vignette"></div>
    <div class="flash" id="flash"></div>
  `;

  const el = <T extends HTMLElement>(id: string): T => root.querySelector<T>('#' + id)!;
  const hpFill = el('hp-fill');
  const hpText = el('hp-text');
  const waveLabel = el('wave-label');
  const waveTime = el('wave-time');
  const bossWrap = el('boss-wrap');
  const bossFill = el('boss-fill');
  const bossName = el('boss-name');
  const banner = el('banner');
  const bannerMain = el('banner-main');
  const bannerSub = el('banner-sub');
  const chargeFill = el('charge-fill');
  const chargeLabel = el('charge-label');
  const tutorial = el('tutorial');
  const titleOverlay = el('title-overlay');
  const levelupOverlay = el('levelup-overlay');
  const cardsEl = el('cards');
  const resultOverlay = el('result-overlay');
  const resultTitle = el('result-title');
  const resultSub = el('result-sub');
  const resultStats = el('result-stats');
  const flashEl = el('flash');
  const vignette = el('vignette');
  const muteBtn = el('btn-mute');

  let flashValue = 0;
  let hurtValue = 0;
  let bannerTimer = 0;
  let lastHp = -1;
  let lastBoss = -1;
  let lastCharge = -1;
  let lastTime = '';
  let lastWave = '';

  const stepText: Record<number, string> = {
    0: '① 화면을 드래그해 기사를 움직여요',
    1: '② 손가락을 대고 있으면 차지가 차요',
    2: '③ 놓으면 회전 베기 — 가득 채우면 강타!',
  };

  return {
    dvh(): number {
      return window.innerHeight;
    },
    flash(alpha: number): void {
      flashValue = Math.min(0.6, flashValue + alpha);
      flashEl.style.opacity = flashValue.toFixed(3);
    },
    hurt(): void {
      hurtValue = 0.55;
      vignette.style.opacity = String(hurtValue);
    },
    showTitle(): void {
      titleOverlay.classList.add('open');
    },
    hideTitle(): void {
      titleOverlay.classList.remove('open');
    },
    showBanner(text: string, sub: string): void {
      bannerMain.textContent = text;
      bannerSub.textContent = sub;
      banner.classList.add('show');
      bannerTimer = 2.2;
    },
    showCardHint(step: number): void {
      const text = stepText[step];
      tutorial.textContent = text ?? '';
      tutorial.classList.toggle('show', Boolean(text));
    },
    showLevelup(cards: CardDef[], owned: number): void {
      cardsEl.innerHTML = '';
      cards.forEach((card, i) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'card';
        btn.dataset.index = String(i);
        btn.innerHTML = `
          <span class="card-icon">${card.icon}</span>
          <span class="card-title">${card.title}</span>
          <span class="card-desc">${card.desc}</span>
          <span class="card-key">${i + 1}</span>`;
        cardsEl.appendChild(btn);
      });
      const ownedEl = document.getElementById('levelup-owned');
      if (ownedEl) ownedEl.textContent = `보유 문장 ${owned}개`;
      levelupOverlay.classList.add('open');
    },
    hideLevelup(): void {
      levelupOverlay.classList.remove('open');
    },
    setInGameVisible(on: boolean): void {
      root.classList.toggle('title-mode', !on);
    },
    hideBanner(): void {
      banner.classList.remove('show');
      bannerTimer = 0;
    },
    showResult(won: boolean, stats: ResultStats): void {
      banner.classList.remove('show');
      bannerTimer = 0;
      bossWrap.classList.remove('show');
      tutorial.classList.remove('show');
      resultTitle.textContent = won ? '승리' : '패배';
      resultTitle.dataset.won = String(won);
      resultSub.textContent = won ? '심연의 드래곤을 쓰러뜨렸다' : '여기서 쓰러졌다 — 다시 도전하자';
      resultStats.innerHTML = `
        <div><span>생존 시간</span><strong>${stats.time.toFixed(1)}초</strong></div>
        <div><span>처치</span><strong>${stats.kills}</strong></div>
        <div><span>도달</span><strong>${stats.wave}</strong></div>
        <div><span>문장</span><strong>${stats.cards}</strong></div>${
          stats.best != null
            ? `<div class="result-best"><span>${stats.newBest ? '새 최고 기록!' : '최고 기록'}</span><strong>${stats.best.toFixed(1)}초</strong></div>`
            : ''
        }`;
      resultOverlay.classList.add('open');
    },
    hideResult(): void {
      resultOverlay.classList.remove('open');
    },
    setBossVisible(on: boolean, name?: string): void {
      if (name) bossName.textContent = name;
      bossWrap.classList.toggle('show', on);
    },
    setMuted(muted: boolean): void {
      muteBtn.textContent = muted ? '🔇' : '🔊';
      muteBtn.setAttribute('aria-pressed', String(muted));
      muteBtn.setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기');
    },
    update(state: RunState): void {
      const p = state.player;
      if (p.hp !== lastHp) {
        lastHp = p.hp;
        const pct = Math.max(0, Math.min(1, p.hp / p.maxHp));
        hpFill.style.transform = `scaleX(${pct.toFixed(3)})`;
        hpFill.dataset.low = pct < 0.34 ? 'true' : 'false';
        hpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
      }
      const wave = state.waveLabel || `웨이브 ${state.wave}`;
      if (wave !== lastWave) {
        lastWave = wave;
        waveLabel.textContent = wave;
      }
      const t = state.time.toFixed(1) + 's';
      if (t !== lastTime) {
        lastTime = t;
        waveTime.textContent = t;
      }
      const boss = state.enemies.find((e) => e.kind === 'boss' || e.kind === 'duelist');
      if (boss) {
        const pct = Math.max(0, boss.hp / boss.maxHp);
        if (pct !== lastBoss) {
          lastBoss = pct;
          bossFill.style.transform = `scaleX(${pct.toFixed(3)})`;
        }
      }
      const charge = Math.round(p.charge * 100);
      if (charge !== lastCharge) {
        lastCharge = charge;
        chargeFill.style.transform = `scaleX(${(p.charge).toFixed(3)})`;
        chargeLabel.textContent = p.charge > 0.62 ? '강타 준비 — 놓아라!' : p.charge > 0.02 ? `차지 ${charge}%` : '홀드 = 차지';
        chargeLabel.dataset.ready = p.charge > 0.62 ? 'true' : 'false';
      }
      if (bannerTimer > 0) {
        bannerTimer -= 1 / 60;
        if (bannerTimer <= 0) banner.classList.remove('show');
      }
      if (flashValue > 0) {
        flashValue = Math.max(0, flashValue - 0.09);
        flashEl.style.opacity = flashValue.toFixed(3);
      }
      if (hurtValue > 0) {
        hurtValue = Math.max(0, hurtValue - 0.02);
        vignette.style.opacity = hurtValue.toFixed(3);
      }
    },
    spawnDamage(x: number, y: number, amount: number, crit: boolean): void {
      if (root.querySelectorAll('.dmg').length > 18) return;
      const el2 = document.createElement('div');
      el2.className = 'dmg' + (crit ? ' crit' : '');
      el2.textContent = String(amount);
      el2.style.left = `${x.toFixed(1)}px`;
      el2.style.top = `${y.toFixed(1)}px`;
      root.appendChild(el2);
      window.setTimeout(() => el2.remove(), 720);
    },
  };
}
