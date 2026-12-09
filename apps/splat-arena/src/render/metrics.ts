/** 게임 메트릭 훅 — L0 (개발·CI 빌드 전용. 프로덕션 빌드는 main.ts의 DEV/ci 가드로 미부착)
 *  __GAME_METRICS__(): 렌더 info (드로우콜·지오메트리·텍스처·리소스 수)
 *  __GAME_STEP__(n): 자동 루프 정지 후 정확히 N틱 진행 (스모크·시각 회귀 결정론 기반) */
import type * as THREE_NS from 'three';
import type { FixedStepLoop } from '../core/loop';
import type { ResourceTracker } from './resourceTracker';

type Metrics = {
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
  renderer: THREE_NS.WebGLRenderer;
  loop: FixedStepLoop;
  tracker: ResourceTracker;
}): void {
  const { renderer, loop, tracker } = opts;
  window.__GAME_METRICS__ = (): Metrics => ({
    tick: loop.getTick(),
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
    trackedResources: tracker.size,
  });
  window.__GAME_STEP__ = (n: number): void => {
    loop.setManual(true);
    loop.stepManual(n);
  };
}
