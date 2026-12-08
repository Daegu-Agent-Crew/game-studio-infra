let rngState = 0x7a2b4c91;
function nextRand(): number {
  rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
  return rngState / 4294967296;
}

export interface AudioEngine {
  enabled: boolean;
  resume(): void;
  setEnabled(on: boolean): void;
  play(name: string): void;
}

export function createAudio(): AudioEngine {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let enabled = true;

  function ensureCtx(): AudioContext | null {
    if (ctx) return ctx;
    const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const Ctx = w.AudioContext || w.webkitAudioContext;
    if (!Ctx) return null;
    try {
      ctx = new Ctx();
      master = ctx.createGain();
      master.gain.value = enabled ? 0.55 : 0;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq: number, dur: number, type: OscillatorType, gain = 0.2, to?: number, delay = 0): void {
    if (!enabled) return;
    const c = ensureCtx();
    if (!c || !master) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const gn = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + dur);
    gn.gain.setValueAtTime(0.0001, t0);
    gn.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gn);
    gn.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur: number, freq: number, gain = 0.2): void {
    if (!enabled) return;
    const c = ensureCtx();
    if (!c || !master) return;
    const t0 = c.currentTime;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (nextRand() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const flt = c.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(freq, t0);
    const gn = c.createGain();
    gn.gain.setValueAtTime(gain, t0);
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(gn);
    gn.connect(master);
    src.start(t0);
  }

  return {
    get enabled() { return enabled; },
    resume() {
      const c = ensureCtx();
      if (c && c.state === 'suspended') void c.resume().catch(() => {});
    },
    setEnabled(on: boolean) {
      enabled = on;
      if (master) master.gain.value = enabled ? 0.55 : 0;
    },
    play(name: string) {
      if (!enabled) return;
      try {
        switch (name) {
          case 'shoot': tone(680, 0.14, 'sawtooth', 0.16, 220); break;
          case 'hit': noise(0.1, 1400, 0.22); tone(190, 0.12, 'triangle', 0.16, 70); break;
          case 'chain': tone(980, 0.12, 'sine', 0.14, 1420); break;
          case 'bounce': tone(440, 0.07, 'triangle', 0.12, 620); break;
          case 'shield': tone(520, 0.2, 'sine', 0.14, 880); break;
          case 'knockout':
            noise(0.45, 340, 0.35);
            tone(160, 0.45, 'sawtooth', 0.24, 48);
            break;
          case 'turn': tone(420, 0.12, 'triangle', 0.1); break;
          case 'win':
            [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.15, undefined, i * 0.09));
            break;
          case 'lose':
            [392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'sine', 0.15, undefined, i * 0.12));
            break;
        }
      } catch {
        /* ignore audio failures */
      }
    },
  };
}
