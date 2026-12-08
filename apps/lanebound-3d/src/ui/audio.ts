/** Web Audio 합성 사운드 — 외부 오디오 파일 없이 효과음 생성 (Math.random 금지 준수) */
export type SfxKind = 'ui' | 'aa' | 'shoot' | 'hit' | 'crit' | 'q' | 'w' | 'e' | 'r' | 'cs' | 'levelup' | 'cardgain' | 'reroll' | 'build' | 'win' | 'lose';

export interface SoundPlayer {
  enabled: boolean;
  resume(): void;
  setEnabled(on: boolean): void;
  play(kind: SfxKind): void;
  fromEvents(events: Array<{ type: string }>): void;
}

export function createAudio(): SoundPlayer {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let sfxGain: GainNode | null = null;
  let enabled = true;
  let lcg = 0x12345678;

  function nextRand(): number {
    lcg = (Math.imul(lcg, 1664525) + 1013904223) >>> 0;
    return lcg / 0xffffffff;
  }

  function init(): void {
    if (ctx || typeof window === 'undefined') return;
    const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const Ctx = w.AudioContext || w.webkitAudioContext;
    if (!Ctx) return;
    try {
      ctx = new Ctx();
      master = ctx.createGain();
      master.gain.value = enabled ? 0.85 : 0;
      master.connect(ctx.destination);
      sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.45;
      sfxGain.connect(master);
    } catch {
      ctx = null;
    }
  }

  function resume(): void {
    init();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function setEnabled(on: boolean): void {
    enabled = on;
    if (master) master.gain.value = enabled ? 0.85 : 0;
  }

  function tone(freq: number, dur: number, opt?: { type?: OscillatorType; gain?: number; to?: number; delay?: number }): void {
    if (!ctx || !sfxGain || !enabled) return;
    const t0 = ctx.currentTime + (opt?.delay ?? 0);
    const osc = ctx.createOscillator();
    const gn = ctx.createGain();
    osc.type = opt?.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opt?.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opt.to), t0 + dur);
    const peak = opt?.gain ?? 0.16;
    gn.gain.setValueAtTime(0.0001, t0);
    gn.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + Math.min(0.02, dur * 0.2));
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gn);
    gn.connect(sfxGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur: number, opt?: { freq?: number; to?: number; gain?: number; filter?: BiquadFilterType }): void {
    if (!ctx || !sfxGain || !enabled) return;
    const t0 = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (nextRand() * 2 - 1) * (1 - i / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = opt?.filter ?? 'bandpass';
    flt.frequency.setValueAtTime(opt?.freq ?? 1200, t0);
    if (opt?.to) flt.frequency.exponentialRampToValueAtTime(Math.max(60, opt.to), t0 + dur);
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(opt?.gain ?? 0.18, t0);
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(gn);
    gn.connect(sfxGain);
    src.start(t0);
  }

  function play(kind: SfxKind): void {
    if (!enabled || !ctx) return;
    switch (kind) {
      case 'ui': tone(740, 0.06, { type: 'triangle', gain: 0.12, to: 980 }); break;
      case 'aa': tone(620, 0.05, { type: 'square', gain: 0.05, to: 480 }); break;
      case 'shoot': tone(880, 0.07, { type: 'triangle', gain: 0.1, to: 500 }); break;
      case 'hit': noise(0.06, { freq: 1800, gain: 0.07, filter: 'highpass' }); break;
      case 'crit':
        noise(0.1, { freq: 2600, gain: 0.15, filter: 'highpass' });
        tone(1320, 0.12, { type: 'square', gain: 0.09, to: 660 });
        break;
      case 'q': tone(700, 0.16, { type: 'sawtooth', gain: 0.09, to: 1400 }); break;
      case 'w': tone(320, 0.24, { type: 'sine', gain: 0.13, to: 190 }); break;
      case 'e':
        noise(0.14, { freq: 900, to: 2200, gain: 0.12 });
        tone(420, 0.14, { type: 'triangle', gain: 0.09, to: 780 });
        break;
      case 'r':
        tone(520, 0.28, { type: 'sawtooth', gain: 0.14, to: 260 });
        tone(780, 0.28, { type: 'triangle', gain: 0.12, delay: 0.06, to: 1180 });
        break;
      case 'cs':
        tone(1046, 0.08, { type: 'triangle', gain: 0.18 });
        tone(1568, 0.1, { type: 'triangle', gain: 0.14, delay: 0.05 });
        break;
      case 'levelup':
        tone(523, 0.1, { type: 'triangle', gain: 0.16 });
        tone(659, 0.1, { type: 'triangle', gain: 0.16, delay: 0.08 });
        tone(784, 0.16, { type: 'triangle', gain: 0.18, delay: 0.16 });
        break;
      case 'cardgain':
        tone(660, 0.1, { type: 'triangle', gain: 0.15 });
        tone(990, 0.16, { type: 'triangle', gain: 0.15, delay: 0.07 });
        break;
      case 'reroll': tone(460, 0.12, { type: 'sine', gain: 0.12, to: 920 }); break;
      case 'build': tone(340, 0.14, { type: 'triangle', gain: 0.16, to: 680 }); break;
      case 'win':
        tone(523, 0.14, { type: 'triangle', gain: 0.18 });
        tone(659, 0.14, { type: 'triangle', gain: 0.18, delay: 0.12 });
        tone(784, 0.14, { type: 'triangle', gain: 0.18, delay: 0.24 });
        tone(1046, 0.28, { type: 'triangle', gain: 0.2, delay: 0.36 });
        break;
      case 'lose':
        tone(392, 0.18, { type: 'sawtooth', gain: 0.13, to: 330 });
        tone(293, 0.28, { type: 'sawtooth', gain: 0.13, delay: 0.18, to: 196 });
        break;
    }
  }

  function fromEvents(events: Array<{ type: string }>): void {
    for (const ev of events) {
      if (ev.type === 'levelup' || ev.type === 'ultunlock') play('levelup');
      else if (ev.type === 'towerkill' || ev.type === 'boss') play('cardgain');
      else if (ev.type === 'build') play('build');
      else if (ev.type === 'cs') play('cs');
    }
  }

  return {
    get enabled() { return enabled; },
    resume,
    setEnabled,
    play,
    fromEvents,
  };
}
