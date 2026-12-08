/** 고정 타임스텝 루프 스텁 — L0 (설계서 선행 투수)
 *  tick은 프레임 속도와 무관하게 일정한 의미. 누적 시간 클램핑(스파이럴 오브 데스 방지).
 *  시간원은 주입(time.now) — core는 performance.now 직접 금지. 수동 틱(__GAME_STEP__) 지원.
 *  L1에서 @game/core로 추출·고도화(프레임당 최대 스텝수·렌더 보간) */
export type GameCommand = { tick: number; type: string; [key: string]: unknown };

export interface TimeSource {
  now(): number;
}

export interface FixedStepLoop {
  getTick(): number;
  start(): void;
  stop(): void;
  stepManual(n: number): void;
  setManual(manual: boolean): void;
  pushCommand(cmd: GameCommand): void;
}

export const TICK_HZ = 60;
export const TICK_SECONDS = 1 / TICK_HZ;
const MAX_CATCHUP_TICKS = 5; // 누적 클램핑

export function createFixedStepLoop(opts: {
  update: (cmd: GameCommand) => void;
  render?: (alpha: number) => void;
  time: TimeSource;
}): FixedStepLoop {
  let running = false;
  let manual = false;
  let tick = 0;
  let acc = 0;
  let last = 0;
  let queue: GameCommand[] = [];
  const drain = () => {
    for (const cmd of queue) {
      opts.update(cmd);
    }
    queue = [];
  };
  const advance = (n: number) => {
    for (let i = 0; i < n; i++) {
      tick += 1;
      drain();
      opts.update({ tick, type: 'tick' });
    }
  };
  const frame = () => {
    if (!running) return;
    if (!manual) {
      const now = opts.time.now();
      acc += Math.min((now - last) / 1000, MAX_CATCHUP_TICKS * TICK_SECONDS);
      last = now;
      while (acc >= TICK_SECONDS) {
        acc -= TICK_SECONDS;
        tick += 1;
        drain();
        opts.update({ tick, type: 'tick' });
      }
      opts.render?.(acc / TICK_SECONDS);
    }
    requestFrame();
  };
  const requestFrame = () => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(frame);
    }
  };
  return {
    getTick(): number {
      return tick;
    },
    start() {
      if (running) return;
      running = true;
      manual = false;
      acc = 0;
      last = opts.time.now();
      requestFrame();
    },
    stop() {
      running = false;
    },
    stepManual(n: number) {
      advance(n);
    },
    setManual(m: boolean) {
      manual = m;
    },
    pushCommand(cmd: GameCommand) {
      queue.push(cmd);
    },
  };
}
