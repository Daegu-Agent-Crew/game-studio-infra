/** Kirby Ruins HUD 오버레이 — L0. ui는 core만 임포트 */
import type { KirbyState } from '../core/game';

export interface Overlay {
  update(state: KirbyState): void;
}

export function createOverlay(hud: HTMLElement): Overlay {
  let lastKey = '';
  return {
    update(state: KirbyState): void {
      const hearts = '♥'.repeat(Math.max(0, state.hp)) + '♡'.repeat(Math.max(0, 3 - state.hp));
      const dashReady = state.dashCooldown <= 0 ? '준비' : `${state.dashCooldown.toFixed(1)}s`;
      const portalStatus = state.portalActive ? '⭐ 포탈 활성화!' : '포탈 잠김';
      const banner =
        state.status === 'won'
          ? ' · 🎉 유적 클리어! [R] 재시작'
          : state.status === 'lost'
            ? ' · 💀 게임 오버 [R] 재시작'
            : ' · 이동: WASD · 대시: Space · 재시작: R';
      const next = `Kirby Ruins | HP ${hearts} | 스타코인 ${state.coinsCollected}/${state.totalCoins} | ${portalStatus} | 대시 ${dashReady}${banner}`;
      if (next !== lastKey) {
        lastKey = next;
        hud.textContent = next;
      }
    },
  };
}
