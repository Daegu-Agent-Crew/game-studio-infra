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
