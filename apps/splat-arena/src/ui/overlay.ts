/** Splat Arena HUD 오버레이 — L0. ui는 core만 임포트 */
import type { SplatState } from '../core/game';

export interface Overlay {
  update(state: SplatState): void;
}

export function createOverlay(hud: HTMLElement): Overlay {
  let lastKey = '';
  return {
    update(state: SplatState): void {
      const sec = Math.ceil(state.timeLeft);
      const inkPct = Math.round(state.ink);
      const banner =
        state.status === 'won'
          ? ' · 🏆 승리! [R] 재시작'
          : state.status === 'lost'
            ? ' · 💜 패배 [R] 재시작'
            : state.status === 'draw'
              ? ' · 🤝 무승부 [R] 재시작'
              : ' · 이동: WASD · 발사: Space/클릭 · 재시작: R';
      const next = `Splat Arena | ⏱ ${sec}s | 내 영역 ${state.playerPct}% vs 라이벌 ${state.rivalPct}% | 잉크 ${inkPct}%${banner}`;
      if (next !== lastKey) {
        lastKey = next;
        hud.textContent = next;
      }
    },
  };
}
