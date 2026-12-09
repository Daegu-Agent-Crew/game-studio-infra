/** Cozy Island HUD 오버레이 — L0. ui는 core만 임포트 */
import type { CozyState } from '../core/game';

export interface Overlay {
  update(state: CozyState): void;
}

export function createOverlay(hud: HTMLElement): Overlay {
  let lastKey = '';
  return {
    update(state: CozyState): void {
      const plazaHint = state.nearPlaza && state.status === 'playing' ? ' · [E] 제작 가능!' : '';
      const banner =
        state.status === 'won'
          ? ' · 🏝️ 섬 꾸미기 완성! [R] 재시작'
          : ` · ${state.lastMessage} · 이동: WASD · 제작: E · 재시작: R`;
      const next = `Cozy Island | 🍎 과일 ${state.fruits} (수집 ${state.fruitsGathered}/6) | 🐚 조개 ${state.shells} (수집 ${state.shellsGathered}/4) | 🏡 장식 ${state.builtCount}/${state.decorations.length}${plazaHint}${banner}`;
      if (next !== lastKey) {
        lastKey = next;
        hud.textContent = next;
      }
    },
  };
}
