/** 터치 입력 수집 — 포인터 이벤트를 core 규칙(docs/3c-module-boundaries.md)에 넘긴다.
 *  ui 계층: core만 임포트. 판정은 전부 core/controls.ts가 한다. */
import {
  classifyRelease,
  createTrace,
  releaseTier,
  traceDown,
  traceInput,
  traceMove,
  type ControlInput,
  type GestureKind,
} from '../core/controls';
import type { FeelTier } from '../core/gameFeel';

export interface Controls {
  sample(now: number): ControlInput;
  gesture(): GestureKind;
  reset(): void;
}

export function createControls(
  surface: HTMLElement,
  onRelease: (tier: FeelTier, gesture: GestureKind) => void,
): Controls {
  const trace = createTrace();
  let lastGesture: GestureKind = 'none';

  const toLocal = (e: PointerEvent): { x: number; y: number } => {
    const rect = surface.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  surface.addEventListener('pointerdown', (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (trace.active) return; // 한 손가락 게임 — 두 번째 손가락은 무시
    e.preventDefault();
    surface.setPointerCapture?.(e.pointerId);
    const p = toLocal(e);
    traceDown(trace, e.pointerId, p.x, p.y, performance.now());
    lastGesture = 'none';
  });

  surface.addEventListener('pointermove', (e: PointerEvent) => {
    if (!trace.active || e.pointerId !== trace.id) return;
    e.preventDefault();
    const p = toLocal(e);
    traceMove(trace, p.x, p.y);
  });

  const finish = (e: PointerEvent): void => {
    if (!trace.active || e.pointerId !== trace.id) return;
    const now = performance.now();
    lastGesture = classifyRelease(trace, now);
    const tier = releaseTier(trace, now);
    trace.active = false;
    onRelease(tier, lastGesture);
  };

  surface.addEventListener('pointerup', (e: PointerEvent) => {
    e.preventDefault();
    finish(e);
  });
  surface.addEventListener('pointercancel', (e: PointerEvent) => {
    finish(e);
  });
  window.addEventListener('blur', () => {
    trace.active = false;
  });

  return {
    sample(now: number): ControlInput {
      return traceInput(trace, now, surface.clientHeight || window.innerHeight);
    },
    gesture(): GestureKind {
      return lastGesture;
    },
    reset(): void {
      trace.active = false;
      lastGesture = 'none';
    },
  };
}
