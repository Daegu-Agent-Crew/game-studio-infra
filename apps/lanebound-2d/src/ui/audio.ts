/* ============================================================================
 * 라인바운드 (Lanebound) — ui/audio.ts
 * Fully synthesized WebAudio SFX + ambient bed (no external audio files).
 * Uses deterministic LCG instead of Math.random() per AGENTS.md L0.
 * ==========================================================================*/
/* eslint-disable @typescript-eslint/no-explicit-any */

let rngState = 0x51a7c3d1;
function nextRand(): number {
  rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
  return rngState / 4294967296;
}

export interface AudioEngine {
  ctx: AudioContext | null;
  master: GainNode | null;
  musicGain: GainNode | null;
  sfxGain: GainNode | null;
  enabled: boolean;
  started: boolean;
  supported(): boolean;
  init(): AudioContext | null;
  resume(): void;
  setEnabled(on: boolean): void;
  play(name: string, opt?: Record<string, any>): void;
  startMusic(): void;
  stopMusic(): void;
  fromEvent(ev: { type: string; rarity?: string }): void;
}

export function createAudio(): AudioEngine {
  let musicTimer: ReturnType<typeof setInterval> | null = null;
  let step = 0;

  const A: AudioEngine = {
    ctx: null,
    master: null,
    musicGain: null,
    sfxGain: null,
    enabled: true,
    started: false,

    supported() {
      const w = window as unknown as Record<string, unknown>;
      return typeof window.AudioContext !== 'undefined' || typeof w.webkitAudioContext !== 'undefined';
    },

    init() {
      if (A.ctx || !A.supported()) return A.ctx;
      try {
        const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
        const Ctx = w.AudioContext || w.webkitAudioContext;
        if (!Ctx) return null;
        A.ctx = new Ctx();
        A.master = A.ctx.createGain();
        A.master.gain.value = A.enabled ? 0.9 : 0;
        A.master.connect(A.ctx.destination);
        A.sfxGain = A.ctx.createGain();
        A.sfxGain.gain.value = 0.55;
        A.sfxGain.connect(A.master);
        A.musicGain = A.ctx.createGain();
        A.musicGain.gain.value = 0.0;
        A.musicGain.connect(A.master);
      } catch {
        A.ctx = null;
      }
      return A.ctx;
    },

    resume() {
      A.init();
      if (A.ctx && A.ctx.state === 'suspended') {
        try {
          void A.ctx.resume();
        } catch {
          /* ignore */
        }
      }
      A.started = true;
    },

    setEnabled(on: boolean) {
      A.enabled = !!on;
      if (A.master) A.master.gain.value = A.enabled ? 0.9 : 0;
    },

    play(name: string, opt?: Record<string, any>) {
      if (!A.enabled) return;
      if (!A.ctx) A.init();
      if (!A.ctx) return;
      const fn = SFX[name];
      if (!fn) return;
      try {
        fn(opt);
      } catch {
        /* never let audio break play */
      }
    },

    startMusic() {
      A.init();
      if (!A.ctx || musicTimer) return;
      if (A.musicGain) A.musicGain.gain.value = 0.16;
      const scale = [55, 65.4, 73.4, 82.4, 98, 110];
      step = 0;
      musicTimer = setInterval(() => {
        if (!A.ctx || !A.enabled || !A.musicGain) return;
        const t0 = now();
        const bass = scale[step % 4];
        const o = A.ctx.createOscillator();
        const gn = A.ctx.createGain();
        o.type = 'sine';
        o.frequency.value = bass;
        gn.gain.setValueAtTime(0.0001, t0);
        gn.gain.exponentialRampToValueAtTime(0.06, t0 + 0.8);
        gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 3.6);
        o.connect(gn);
        gn.connect(A.musicGain);
        o.start(t0);
        o.stop(t0 + 3.8);
        if (step % 2 === 0) {
          const n = A.ctx.createOscillator();
          const ng = A.ctx.createGain();
          n.type = 'triangle';
          n.frequency.value = scale[2 + (step % 3)] * 4;
          ng.gain.setValueAtTime(0.0001, t0 + 0.4);
          ng.gain.exponentialRampToValueAtTime(0.022, t0 + 0.7);
          ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.6);
          n.connect(ng);
          ng.connect(A.musicGain);
          n.start(t0 + 0.4);
          n.stop(t0 + 2.8);
        }
        step++;
      }, 3400);
    },

    stopMusic() {
      if (musicTimer) {
        clearInterval(musicTimer);
        musicTimer = null;
      }
      if (A.musicGain) A.musicGain.gain.value = 0;
    },

    fromEvent(ev: { type: string; rarity?: string }) {
      switch (ev.type) {
        case 'cs': A.play('cs'); break;
        case 'aa': A.play('aa'); break;
        case 'hit': A.play('hit'); break;
        case 'crit': A.play('crit'); break;
        case 'q': A.play('q'); break;
        case 'w': A.play('w'); break;
        case 'e': A.play('e'); break;
        case 'r': A.play('r'); break;
        case 'levelup': A.play('levelup'); break;
        case 'ultunlock': A.play('ultunlock'); break;
        case 'packdraw': A.play('packdraw'); break;
        case 'packready': A.play('packdraw'); break;
        case 'packopen': A.play('cardgain'); break;
        case 'cardgain': A.play(ev.rarity === 'legendary' ? 'legendary' : 'cardgain'); break;
        case 'reroll': A.play('reroll'); break;
        case 'build': A.play('build'); break;
        case 'upgrade': A.play('upgrade'); break;
        case 'wave': A.play('wave'); break;
        case 'bossspawn': A.play('boss'); break;
        case 'boss': A.play('legendary'); break;
        case 'bossbreath': A.play('w'); break;
        case 'towerkill': A.play('towerkill'); break;
        case 'champdeath': A.play('champdeath'); break;
        case 'death': A.play('death'); break;
        case 'respawn': A.play('respawn'); break;
        case 'win': A.play('win'); break;
        case 'lose': A.play('lose'); break;
      }
    },
  };

  function now(): number {
    return A.ctx ? A.ctx.currentTime : 0;
  }

  function tone(freq: number, dur: number, opt?: { delay?: number; type?: OscillatorType; to?: number; gain?: number }) {
    if (!A.ctx || !A.enabled || !A.sfxGain) return;
    const o = opt || {};
    const t0 = now() + (o.delay || 0);
    const osc = A.ctx.createOscillator();
    const gn = A.ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
    const peak = o.gain === undefined ? 0.2 : o.gain;
    gn.gain.setValueAtTime(0.0001, t0);
    gn.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + Math.min(0.02, dur * 0.2));
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gn);
    gn.connect(A.sfxGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur: number, opt?: { delay?: number; filter?: BiquadFilterType; freq?: number; to?: number; q?: number; gain?: number }) {
    if (!A.ctx || !A.enabled || !A.sfxGain) return;
    const o = opt || {};
    const t0 = now() + (o.delay || 0);
    const len = Math.max(1, Math.floor(A.ctx.sampleRate * dur));
    const buf = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (nextRand() * 2 - 1) * (1 - i / len);
    }
    const src = A.ctx.createBufferSource();
    src.buffer = buf;
    const flt = A.ctx.createBiquadFilter();
    flt.type = o.filter || 'bandpass';
    flt.frequency.setValueAtTime(o.freq || 1200, t0);
    if (o.to) flt.frequency.exponentialRampToValueAtTime(Math.max(60, o.to), t0 + dur);
    flt.Q.value = o.q || 1.2;
    const gn = A.ctx.createGain();
    gn.gain.setValueAtTime(o.gain === undefined ? 0.25 : o.gain, t0);
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(gn);
    gn.connect(A.sfxGain);
    src.start(t0);
  }

  const SFX: Record<string, (opt?: Record<string, any>) => void> = {
    cs() {
      tone(1046, 0.09, { type: 'triangle', gain: 0.22 });
      tone(1568, 0.12, { type: 'triangle', gain: 0.18, delay: 0.055 });
    },
    aa() { tone(620, 0.05, { type: 'square', gain: 0.05, to: 480 }); },
    shoot() { tone(880, 0.07, { type: 'triangle', gain: 0.1, to: 500 }); },
    hit() { noise(0.06, { freq: 1800, gain: 0.07, filter: 'highpass' }); },
    crit() {
      noise(0.1, { freq: 2600, gain: 0.16, filter: 'highpass' });
      tone(1320, 0.14, { type: 'square', gain: 0.1, to: 660 });
    },
    q() { tone(700, 0.18, { type: 'sawtooth', gain: 0.1, to: 1400 }); noise(0.1, { freq: 2600, gain: 0.08 }); },
    w() { tone(320, 0.28, { type: 'sine', gain: 0.14, to: 190 }); },
    e() { noise(0.16, { freq: 900, to: 2400, gain: 0.14 }); tone(420, 0.16, { type: 'triangle', gain: 0.1, to: 780 }); },
    r() {
      tone(180, 0.5, { type: 'sawtooth', gain: 0.16, to: 90 });
      noise(0.5, { freq: 700, to: 200, gain: 0.16, filter: 'lowpass' });
      tone(880, 0.4, { type: 'triangle', gain: 0.09, delay: 0.08, to: 1760 });
    },
    levelup() {
      [523, 659, 784, 1046].forEach((f, i) => { tone(f, 0.22, { type: 'triangle', gain: 0.12, delay: i * 0.07 }); });
    },
    ultunlock() {
      tone(392, 0.5, { type: 'sine', gain: 0.15 });
      tone(784, 0.6, { type: 'triangle', gain: 0.12, delay: 0.08 });
      noise(0.3, { freq: 3000, gain: 0.08, filter: 'highpass' });
    },
    packdraw() {
      noise(0.35, { freq: 2800, to: 900, gain: 0.18, filter: 'bandpass', q: 0.7 });
      tone(220, 0.2, { type: 'triangle', gain: 0.08, to: 330 });
    },
    cardgain() { tone(880 + nextRand() * 200, 0.12, { type: 'triangle', gain: 0.1 }); },
    legendary() {
      [523, 659, 784, 1046, 1318].forEach((f, i) => {
        tone(f, 0.5, { type: 'triangle', gain: 0.14, delay: i * 0.09 });
        tone(f / 2, 0.6, { type: 'sine', gain: 0.08, delay: i * 0.09 });
      });
      noise(0.7, { freq: 5200, gain: 0.07, filter: 'highpass' });
    },
    reroll() { noise(0.2, { freq: 1400, to: 3200, gain: 0.12 }); },
    build() {
      tone(150, 0.16, { type: 'square', gain: 0.1, to: 96 });
      noise(0.12, { freq: 600, gain: 0.1, filter: 'lowpass' });
    },
    upgrade() {
      tone(660, 0.1, { type: 'square', gain: 0.08 });
      tone(990, 0.14, { type: 'square', gain: 0.08, delay: 0.07 });
    },
    wave() {
      tone(110, 0.55, { type: 'sawtooth', gain: 0.1, to: 82 });
      tone(165, 0.5, { type: 'sine', gain: 0.08, delay: 0.05 });
    },
    boss() {
      tone(70, 0.9, { type: 'sawtooth', gain: 0.2, to: 42 });
      noise(0.8, { freq: 300, to: 120, gain: 0.15, filter: 'lowpass' });
    },
    death() { tone(300, 0.4, { type: 'sawtooth', gain: 0.12, to: 80 }); },
    champdeath() {
      tone(300, 0.7, { type: 'sawtooth', gain: 0.16, to: 60 });
      noise(0.5, { freq: 900, to: 120, gain: 0.16, filter: 'lowpass' });
    },
    respawn() {
      tone(330, 0.22, { type: 'sine', gain: 0.1 });
      tone(660, 0.3, { type: 'sine', gain: 0.1, delay: 0.08 });
    },
    win() {
      [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => {
        tone(f, 0.6, { type: 'triangle', gain: 0.13, delay: i * 0.13 });
      });
    },
    lose() {
      [392, 330, 262, 196].forEach((f, i) => {
        tone(f, 0.7, { type: 'sine', gain: 0.14, delay: i * 0.2 });
      });
    },
    ui() { tone(740, 0.06, { type: 'triangle', gain: 0.07 }); },
    towerkill() {
      noise(0.6, { freq: 400, to: 80, gain: 0.2, filter: 'lowpass' });
      tone(120, 0.5, { type: 'sawtooth', gain: 0.12, to: 50 });
    },
  };

  return A;
}
