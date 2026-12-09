/** Wonder Platformer HUD 오버레이 — L0. ui는 core만 임포트 */
import type { PlatformerState } from '../core/game';

export interface Overlay {
  update(state: PlatformerState): void;
}

export function createOverlay(hud: HTMLElement): Overlay {
  let lastKey = '';
  return {
    update(state: PlatformerState): void {
      const hearts = '♥'.repeat(Math.max(0, state.hp)) + '♡'.repeat(Math.max(0, 3 - state.hp));
      const banner =
        state.status === 'won'
          ? ' · 🎉 원더 시드 획득! [R] 재시작'
          : state.status === 'lost'
            ? ' · 💀 게임 오버 [R] 재시작'
            : ' · 이동: A/D · 점프: Space · 재시작: R';
      const next = `Wonder Platformer | HP ${hearts} | 코인 ${state.coinsCollected}/${state.totalCoins} | 점수 ${state.score}${banner}`;
      if (next !== lastKey) {
        lastKey = next;
        hud.textContent = next;
      }
    },
  };
}
