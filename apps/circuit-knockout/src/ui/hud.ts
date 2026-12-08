import { CARD_DEFS } from '../core/cards';
import { getSelectedCard, type MatchState } from '../core/state';

export interface HudCallbacks {
  onSelectCard: (idx: number | null) => void;
  onEndTurn: () => void;
  onStartOrRestart: () => void;
  onToggleSound: () => boolean;
}

export function mountHud(cb: HudCallbacks): {
  update(m: MatchState): void;
  showTitle(show: boolean): void;
} {
  const turnBanner = document.getElementById('turnBanner')!;
  const turnText = document.getElementById('turnText')!;
  const turnSub = document.getElementById('turnSub')!;
  const energyBadge = document.getElementById('energyBadge')!;
  const dashBadge = document.getElementById('dashBadge')!;
  const endTurnBtn = document.getElementById('endTurnBtn') as HTMLButtonElement;
  const handEl = document.getElementById('playerHand')!;
  const aiHandEl = document.getElementById('aiHand')!;
  const koBanner = document.getElementById('koBanner')!;
  const ctrlHint = document.getElementById('ctrlHint')!;
  const titleOverlay = document.getElementById('titleOverlay')!;
  const endOverlay = document.getElementById('endOverlay')!;
  const endTitle = document.getElementById('endTitle')!;
  const endDesc = document.getElementById('endDesc')!;
  const soundBtn = document.getElementById('soundBtn')!;

  document.getElementById('playBtn')!.addEventListener('click', () => cb.onStartOrRestart());
  document.getElementById('restartBtn')!.addEventListener('click', () => cb.onStartOrRestart());
  endTurnBtn.addEventListener('click', () => cb.onEndTurn());
  soundBtn.addEventListener('click', () => {
    const on = cb.onToggleSound();
    soundBtn.textContent = on ? '🔊' : '🔇';
  });

  let lastSig = '';

  function showTitle(show: boolean): void {
    titleOverlay.classList.toggle('hidden', !show);
    if (show) endOverlay.classList.add('hidden');
  }

  function update(m: MatchState): void {
    koBanner.classList.toggle('active', m.knockoutBannerT > 0);

    const isPlayer = m.phase === 'player';
    turnBanner.classList.toggle('ai', !isPlayer);
    turnText.textContent = m.phase === 'ended' ? (m.winner === 'player' ? 'VICTORY' : 'DEFEAT') : isPlayer ? 'PLAYER TURN' : 'AI TURN';
    turnSub.textContent = `TURN ${m.turnNum} · 덱 ${m.deck.length}`;
    energyBadge.textContent = `⚡ ${m.energy}/${m.maxEnergy}`;
    dashBadge.textContent = m.freeDashLeft > 0 ? '무료 슬링샷 가능' : '무료 슬링샷 사용됨';
    endTurnBtn.disabled = !isPlayer;

    // Context-sensitive control hint
    const selCard = getSelectedCard(m);
    if (!isPlayer) {
      ctrlHint.textContent = m.phase === 'ended' ? '전투 종료' : 'AI가 행동을 결정하고 있습니다...';
    } else if (selCard) {
      ctrlHint.textContent =
        selCard.needsTarget === 'self'
          ? `[${selCard.name}] 선택됨 · 아레나 클릭 시 즉시 발동 (우클릭 취소)`
          : `[${selCard.name}] 선택됨 · 적이나 방향을 클릭해 발사 (우클릭 취소)`;
    } else if (m.freeDashLeft > 0) {
      ctrlHint.textContent = '무료 슬링샷 모드 · 발사할 방향/적을 클릭하거나 카드를 고르세요';
    } else {
      ctrlHint.textContent = '카드를 고르거나 [턴 종료 (Space)]를 누르세요';
    }

    if (m.phase === 'ended') {
      endOverlay.classList.remove('hidden');
      endTitle.textContent = m.winner === 'player' ? 'VICTORY!' : 'DEFEAT';
      endTitle.style.color = m.winner === 'player' ? '#57e8ff' : '#ff5f8a';
      endDesc.textContent =
        m.winner === 'player'
          ? `${m.turnNum}턴 만에 적 디스크를 모두 제압했습니다.`
          : `${m.turnNum}턴에 아군 디스크가 모두 파괴되었습니다.`;
    } else {
      endOverlay.classList.add('hidden');
    }

    const sig = `${m.hand.join(',')}|${m.selectedCardIdx}|${m.energy}|${m.aiCardCount}|${m.phase}`;
    if (sig === lastSig) return;
    lastSig = sig;

    aiHandEl.innerHTML = '';
    for (let i = 0; i < m.aiCardCount; i++) {
      const b = document.createElement('div');
      b.className = 'ai-card';
      const mid = (m.aiCardCount - 1) / 2;
      const deg = (i - mid) * 5;
      const isAiActive = !isPlayer && m.phase !== 'ended' && i === Math.floor(m.aiCardCount / 2);
      if (isAiActive) b.classList.add('active');
      b.style.transform = `rotate(${deg}deg) translateY(${(isAiActive ? 22 : 0) + Math.abs(i - mid) * 2}px)`;
      b.textContent = '⚡';
      aiHandEl.appendChild(b);
    }

    handEl.innerHTML = '';
    const n = m.hand.length;
    m.hand.forEach((id, idx) => {
      const def = CARD_DEFS[id];
      if (!def) return;
      const btn = document.createElement('button');
      btn.className = 'card';
      const selected = m.selectedCardIdx === idx;
      const affordable = m.energy >= def.cost && isPlayer;
      if (selected) btn.classList.add('selected');
      if (!affordable) btn.classList.add('disabled');
      const mid = (n - 1) / 2;
      const deg = (idx - mid) * 4.5;
      const yOff = Math.abs(idx - mid) * 4;
      btn.style.setProperty('--rot', `${deg}deg`);
      btn.style.setProperty('--yoff', `${yOff}px`);
      btn.innerHTML = `
        <div class="card-cost">${def.cost}</div>
        <div class="card-name">${def.name}</div>
        <div class="card-glyph">${def.glyph}</div>
        <div class="card-desc">${def.desc}</div>
      `;
      btn.addEventListener('click', () => {
        cb.onSelectCard(selected ? null : idx);
      });
      handEl.appendChild(btn);
    });
  }

  return { update, showTitle };
}
