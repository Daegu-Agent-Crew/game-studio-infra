/** HUD — 세로 9:16 · 360px+ `clamp()` 기준 (docs/mobile-ux-checklist.md)
 *  ui 계층: core만 임포트. 3D·카메라를 직접 만지지 않는다. */
import { FEEL_SPECS, type FeelTier } from '../core/gameFeel';
import type { ControlInput } from '../core/controls';
import type { ArenaState } from '../core/arena';

export interface Hud {
  flash(alpha: number): void;
  update(state: ArenaState, input: ControlInput, trauma: number, hitstop: number, dt: number): void;
}

const TIER_LABEL: Record<FeelTier, string> = { small: 'Small', medium: 'Medium', critical: 'Critical' };

export function createHud(root: HTMLElement, flashEl: HTMLElement): Hud {
  root.innerHTML = `
    <div class="hud-top">
      <div class="hud-title">TEMPLATE GAME · 3C + 손맛</div>
      <div class="hud-sub" id="hud-stats">tick 0 · hits 0</div>
    </div>
    <div class="hud-bottom">
      <div class="hud-tier" id="hud-tier">대기 중</div>
      <div class="hud-bar"><div class="hud-bar-fill" id="hud-charge"></div></div>
      <div class="hud-hint">드래그 이동 · 탭 = Small · 0.2초 누르면 Medium · 0.6초면 Critical</div>
    </div>
  `;
  const stats = root.querySelector<HTMLElement>('#hud-stats')!;
  const tierEl = root.querySelector<HTMLElement>('#hud-tier')!;
  const chargeEl = root.querySelector<HTMLElement>('#hud-charge')!;
  let flashValue = 0;

  return {
    flash(alpha: number): void {
      flashValue = Math.min(0.6, flashValue + alpha);
    },
    update(state: ArenaState, input: ControlInput, trauma: number, hitstop: number, dt: number): void {
      flashValue = Math.max(0, flashValue - dt * 7);
      flashEl.style.opacity = flashValue.toFixed(3);

      stats.textContent = `tick ${state.tick} · hits ${state.hits} · trauma ${trauma.toFixed(2)} · hitstop ${hitstop}`;
      chargeEl.style.transform = `scaleX(${input.chargeRatio.toFixed(3)})`;

      if (state.lastTier) {
        const spec = FEEL_SPECS[state.lastTier];
        tierEl.textContent = `${TIER_LABEL[state.lastTier]} · trauma +${spec.trauma} · hitstop ${spec.hitstopMs}ms · 파티클 ${spec.particles}`;
        tierEl.dataset.tier = state.lastTier;
      } else {
        tierEl.textContent = '대기 중';
        tierEl.dataset.tier = 'none';
      }
    },
  };
}
