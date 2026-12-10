/** 게임 손맛 표준 — 이벤트 등급 · 카메라 트라우마 · 히트스톱 (opengame P0-1)
 *  core 계층: three·DOM·performance 접근 금지 (헌법 1조). 수치와 상태만 갖는다.
 *  규격 문서: docs/game-feel-craft.md — 숫자를 바꾸면 문서도 같은 PR에서 고친다. */

export type FeelTier = 'small' | 'medium' | 'critical';

export interface FeelSpec {
  readonly tier: FeelTier;
  /** 카메라 트라우마 가산(0~1). 흔들림 세기는 trauma²로 계산한다. */
  readonly trauma: number;
  /** 월드 업데이트를 멈추는 시간(ms). 60Hz에서 틱으로 환산한다. */
  readonly hitstopMs: number;
  /** 파티클 버스트 개수 상한 */
  readonly particles: number;
  /** 파티클 초기 속도(m/s) */
  readonly particleSpeed: number;
  /** 화면 플래시 알파(0~0.6) */
  readonly flash: number;
  /** 오디오 트랜지언트 종류 */
  readonly sfx: 'tick' | 'hit' | 'crit';
}

export const TICKS_PER_SECOND = 60;

const msToTicks = (ms: number): number => Math.round((ms / 1000) * TICKS_PER_SECOND);

/** 승인 값 — docs/game-feel-craft.md §2 표와 1:1 */
export const FEEL_SPECS: Record<FeelTier, FeelSpec> = {
  small: { tier: 'small', trauma: 0.18, hitstopMs: 0, particles: 4, particleSpeed: 2.4, flash: 0.1, sfx: 'tick' },
  medium: { tier: 'medium', trauma: 0.35, hitstopMs: 60, particles: 10, particleSpeed: 3.6, flash: 0.25, sfx: 'hit' },
  critical: { tier: 'critical', trauma: 0.55, hitstopMs: 100, particles: 22, particleSpeed: 5.2, flash: 0.5, sfx: 'crit' },
};

export const TRAUMA_DECAY_PER_SECOND = 1.6;
export const TRAUMA_MAX = 1;

export interface FeelPos {
  x: number;
  z: number;
  y?: number;
}

export interface FeelRequest extends FeelPos {
  tier: FeelTier;
  y: number;
}

export interface GameFeel {
  /** 사건 발생 — 같은 등급은 틱당 1회로 병합된다(마지막 위치 채택). */
  request(tier: FeelTier, pos: FeelPos): void;
  /** 히트스톱 중이면 true — 이번 틱 월드 업데이트를 건너뛴다. */
  consumeHitstop(): boolean;
  /** 렌더·오디오 소비용 이벤트를 비운다. */
  drain(): FeelRequest[];
  /** 매 틱 호출 — 트라우마 감쇠 */
  tick(): void;
  trauma(): number;
  /** 남은 히트스톱 틱(디버그·HUD) */
  hitstopLeft(): number;
}

export function createGameFeel(): GameFeel {
  const pending = new Map<FeelTier, FeelRequest>();
  let traumaValue = 0;
  let hitstop = 0;

  return {
    request(tier: FeelTier, pos: FeelPos): void {
      const spec = FEEL_SPECS[tier];
      const req: FeelRequest = { tier, x: pos.x, z: pos.z, y: pos.y ?? 1 };
      if (!pending.has(tier)) {
        traumaValue = Math.min(TRAUMA_MAX, traumaValue + spec.trauma);
      }
      pending.set(tier, req); // 같은 등급은 1회로 병합
      const ticks = msToTicks(spec.hitstopMs);
      if (ticks > hitstop) hitstop = Math.max(hitstop, ticks); // 중첩으로 늘리지 않는다
    },
    consumeHitstop(): boolean {
      if (hitstop <= 0) return false;
      hitstop -= 1;
      return true;
    },
    drain(): FeelRequest[] {
      const out = Array.from(pending.values());
      pending.clear();
      return out;
    },
    tick(): void {
      traumaValue = Math.max(0, traumaValue - TRAUMA_DECAY_PER_SECOND / TICKS_PER_SECOND);
    },
    trauma(): number {
      return traumaValue;
    },
    hitstopLeft(): number {
      return hitstop;
    },
  };
}
