/** HUD 오버레이 — L0. ui는 core만 임포트 (경계 규칙) */
import type { GameCommand } from '../core/loop';

export interface Overlay {
  update(cmd: GameCommand, state: OverlayState): void;
}

export interface OverlayState {
  tick: number;
  rngState: number;
}

export function createOverlay(hud: HTMLElement): Overlay {
  let last = 0;
  return {
    update(cmd: GameCommand, state: OverlayState): void {
      if (cmd.type !== 'tick' || cmd.tick - last < 15) return;
      last = cmd.tick;
      hud.textContent = 'tick ' + state.tick + ' · rng ' + state.rngState;
    },
  };
}
