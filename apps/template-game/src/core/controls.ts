/** 조작 해석 규칙 — 드래그 / 탭 / 홀드 판정 (docs/mobile-ux-checklist.md §3)
 *  core 계층: DOM·performance 없음. ui가 이벤트를 모아 이 규칙에 넘긴다.
 *  시간(now)은 주입한다 — core는 시계를 직접 읽지 않는다(헌법 1조). */
import type { FeelTier } from './gameFeel';

export const TAP_SLOP_PX = 8;
export const HOLD_MS = 180;
export const CHARGE_FULL_MS = 600;
export const DEAD_ZONE_PX = 10;

export type GestureKind = 'none' | 'tap' | 'hold' | 'drag';

export interface PointerTrace {
  active: boolean;
  id: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
  downAt: number;
  moved: boolean;
}

export interface ControlInput {
  moveX: number;
  moveZ: number;
  charging: boolean;
  chargeRatio: number;
  gesture: GestureKind;
}

export function createTrace(): PointerTrace {
  return { active: false, id: -1, x0: 0, y0: 0, x: 0, y: 0, downAt: 0, moved: false };
}

export function traceDown(t: PointerTrace, id: number, x: number, y: number, now: number): void {
  t.active = true;
  t.id = id;
  t.x0 = x;
  t.y0 = y;
  t.x = x;
  t.y = y;
  t.downAt = now;
  t.moved = false;
}

export function traceMove(t: PointerTrace, x: number, y: number): void {
  if (!t.active) return;
  t.x = x;
  t.y = y;
  if (Math.hypot(x - t.x0, y - t.y0) > TAP_SLOP_PX) t.moved = true;
}

/** 손을 뗀 순간의 제스처 분류 — tap(짧게) / hold(차지) / drag(이동) */
export function classifyRelease(t: PointerTrace, now: number): GestureKind {
  if (!t.active) return 'none';
  const held = now - t.downAt;
  if (t.moved || held < HOLD_MS) return t.moved ? 'drag' : 'tap';
  return 'hold';
}

/** 홀드 길이에 따른 손맛 등급 — tap=Small, 180~600ms=Medium, 600ms+=Critical */
export function releaseTier(t: PointerTrace, now: number): FeelTier {
  const g = classifyRelease(t, now);
  if (g === 'hold') return now - t.downAt >= CHARGE_FULL_MS ? 'critical' : 'medium';
  return 'small';
}

/** 현재 손가락 상태 → 이동·차지 입력. 데드존 안의 미세 흔들림은 0으로 본다. */
export function traceInput(t: PointerTrace, now: number, viewportH: number): ControlInput {
  if (!t.active) {
    return { moveX: 0, moveZ: 0, charging: false, chargeRatio: 0, gesture: 'none' };
  }
  const dx = t.x - t.x0;
  const dy = t.y - t.y0;
  const held = now - t.downAt;
  const charging = !t.moved && held >= HOLD_MS;
  const gesture: GestureKind = t.moved ? 'drag' : charging ? 'hold' : 'none';
  // 화면 위쪽(-y)으로 끌면 앞으로 간다. 세로 화면 기준 1/4 높이를 최대 변위로 둔다.
  const maxDrag = Math.max(48, viewportH * 0.18);
  const nx = Math.abs(dx) > DEAD_ZONE_PX ? Math.max(-1, Math.min(1, dx / maxDrag)) : 0;
  const nz = Math.abs(dy) > DEAD_ZONE_PX ? Math.max(-1, Math.min(1, -dy / maxDrag)) : 0;
  return {
    moveX: nx,
    moveZ: nz,
    charging,
    chargeRatio: charging ? Math.min(1, (held - HOLD_MS) / (CHARGE_FULL_MS - HOLD_MS)) : 0,
    gesture,
  };
}
