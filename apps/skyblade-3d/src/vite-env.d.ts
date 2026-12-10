/// <reference types="vite/client" />

export {};

declare global {
  interface Window {
    /** QA 전용 — ci/DEV 빌드에서만 부착 (스모크·스크린샷 자동화용) */
    __GAME_RENDER__?: () => void;
    __SKY_DEBUG__?: () => {
      phase: string;
      wave: number;
      stage: string;
      time: number;
      hp: number;
      x: number;
      z: number;
      charge: number;
      cards: number;
      enemies: Array<{ kind: string; x: number; z: number; hp: number }>;
    };
  }
}
