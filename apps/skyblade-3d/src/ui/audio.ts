/** Web Audio 합성 트랜지언트 — 외부 오디오 파일 없음.
 *  Math.random() 금지(헌법 2조) → 노이즈는 LCG로 만든다. 전 길이 120ms 이하. */
export type SfxKind = 'tick' | 'hit' | 'crit' | 'ui' | 'charge' | 'win' | 'lose' | 'hurt' | 'card' | 'warn';

export interface SoundPlayer {
  readonly enabled: boolean;
  resume(): void;
  setEnabled(on: boolean): void;
  play(kind: SfxKind): void;
}

export function createAudio(): SoundPlayer {
  let ctx: AudioContext | null = null;
  let sfx: GainNode | null = null;
  let master: GainNode | null = null;
  let enabled = true;
  let lcg = 0x2545f491;

  const nextRand = (): number => {
    lcg = (Math.imul(lcg, 1664525) + 1013904223) >>> 0;
    return lcg / 0xffffffff;
  };

  const init = (): void => {
    if (ctx) return;
    const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const Ctor = w.AudioContext || w.webkitAudioContext;
    if (!Ctor) return;
    try {
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = enabled ? 0.85 : 0;
      master.connect(ctx.destination);
      sfx = ctx.createGain();
      sfx.gain.value = 0.45;
      sfx.connect(master);
    } catch {
      ctx = null;
    }
  };

  const tone = (freq: number, dur: number, opt?: { type?: OscillatorType; gain?: number; to?: number }): void => {
    if (!ctx || !sfx || !enabled) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opt?.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opt?.to) osc.frequency.exponentialRampToValueAtTime(Math.max(24, opt.to), t0 + dur);
    const peak = opt?.gain ?? 0.15;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + Math.min(0.02, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(sfx);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  };

  const noise = (dur: number, opt?: { freq?: number; to?: number; gain?: number; type?: BiquadFilterType }): void => {
    if (!ctx || !sfx || !enabled) return;
    const t0 = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (nextRand() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = opt?.type ?? 'bandpass';
    flt.frequency.setValueAtTime(opt?.freq ?? 1200, t0);
    if (opt?.to) flt.frequency.exponentialRampToValueAtTime(Math.max(60, opt.to), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(opt?.gain ?? 0.16, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(sfx);
    src.start(t0);
  };

  return {
    get enabled(): boolean {
      return enabled;
    },
    resume(): void {
      init();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    setEnabled(on: boolean): void {
      enabled = on;
      if (master) master.gain.value = enabled ? 0.85 : 0;
    },
    play(kind: SfxKind): void {
      if (!enabled) return;
      init();
      switch (kind) {
        case 'tick':
          tone(1180, 0.04, { type: 'triangle', gain: 0.08, to: 900 });
          break;
        case 'hit':
          noise(0.06, { freq: 1900, gain: 0.12, type: 'highpass' });
          tone(180, 0.06, { type: 'square', gain: 0.07, to: 120 });
          break;
        case 'crit':
          noise(0.12, { freq: 2600, gain: 0.16, type: 'highpass' });
          tone(260, 0.1, { type: 'sawtooth', gain: 0.1, to: 90 });
          break;
        case 'ui':
          tone(680, 0.05, { type: 'triangle', gain: 0.1, to: 920 });
          break;
        case 'charge':
          tone(320, 0.1, { type: 'sine', gain: 0.07, to: 620 });
          break;
        case 'win':
          tone(523, 0.1, { type: 'triangle', gain: 0.15 });
          tone(784, 0.14, { type: 'triangle', gain: 0.15, to: 784 });
          break;
        case 'lose':
          tone(330, 0.16, { type: 'sawtooth', gain: 0.1, to: 180 });
          break;
        case 'hurt':
          noise(0.1, { freq: 320, gain: 0.16, type: 'lowpass' });
          tone(140, 0.12, { type: 'square', gain: 0.09, to: 90 });
          break;
        case 'warn':
          // 적 기술 예고 — 짧게 올라가는 두 음(바닥 예고와 함께 울린다)
          tone(520, 0.05, { type: 'square', gain: 0.06, to: 700 });
          tone(780, 0.09, { type: 'square', gain: 0.06, to: 1040 });
          break;
        case 'card':
          tone(660, 0.08, { type: 'triangle', gain: 0.12 });
          tone(990, 0.12, { type: 'triangle', gain: 0.12, to: 990 });
          break;
      }
    },
  };
}
