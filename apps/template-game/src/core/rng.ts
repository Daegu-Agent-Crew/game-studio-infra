/** 시드 기반 PRNG 스텁 — L0 (헌법 2조: 모든 랜덤은 이 인스턴스만 사용)
 *  mulberry32 — 결정론적, 부-subsystem 스트림 분리는 L1 @game/core에서 고도화 */
export interface Rng {
  next(): number;
  int(maxExclusive: number): number;
  getState(): number;
}

export function createRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int(maxExclusive: number): number {
      return Math.floor(next() * maxExclusive);
    },
    getState(): number {
      return s;
    },
  };
}
