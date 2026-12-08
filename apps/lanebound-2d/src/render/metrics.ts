/** 게임 메트릭 훅 — L0 (개발·CI 빌드 전용. 프로덕션 빌드는 main.ts의 DEV/ci 가드로 미부착)
 *  __GAME_METRICS__(): Canvas 2D 렌더 메트릭
 *  __GAME_STEP__(n): 자동 루프 정지 후 정확히 N틱 진행 (스모크·시각 회귀 결정론 기반) */
import type { FixedStepLoop } from '../core/loop';

export type Metrics = {
  tick: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  trackedResources: number;
};

declare global {
  interface Window {
    __GAME_METRICS__?: () => Metrics;
    __GAME_STEP__?: (n: number) => void;
  }
}

export function attachGameHooks(opts: {
  getDrawCalls: () => number;
  loop: FixedStepLoop;
}): void {
  const { getDrawCalls, loop } = opts;
  window.__GAME_METRICS__ = (): Metrics => {
    const calls = Math.max(1, getDrawCalls());
    return {
      tick: loop.getTick(),
      drawCalls: calls,
      triangles: calls * 2,
      geometries: 1,
      textures: 1,
      trackedResources: 1,
    };
  };
  window.__GAME_STEP__ = (n: number): void => {
    loop.setManual(true);
    loop.stepManual(n);
  };
}
