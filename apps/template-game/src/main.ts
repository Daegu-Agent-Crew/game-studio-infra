/** 진입점 — 3C 배선 + 손맛(opengame P0-1·P0-3 데모)
 *  시간원 주입 · 고정 1/60s · 시드 rng · 메트릭 훅은 DEV/ci 전용 */
import * as THREE from 'three';
import { createRng, type Rng } from './core/rng';
import { createFixedStepLoop, TICK_SECONDS, type GameCommand } from './core/loop';
import { createGameFeel } from './core/gameFeel';
import { createArena, resetArena, stepArena, strike } from './core/arena';
import type { FeelTier } from './core/gameFeel';
import { ResourceTracker } from './render/resourceTracker';
import { attachGameHooks } from './render/metrics';
import { createCameraRig } from './render/cameraRig';
import { createParticles } from './render/particles';
import { createFeedback } from './render/feedback';
import { createScene } from './render/scene';
import { createControls } from './ui/controls';
import { createHud } from './ui/hud';
import { createAudio } from './ui/audio';

const SEED = 42;

const app = document.getElementById('app')!;
const hudRoot = document.getElementById('hud')!;
const flashEl = document.getElementById('flash')!;
const ctxlost = document.getElementById('ctxlost')!;

const rng: Rng = createRng(SEED);
const tracker = new ResourceTracker();
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

const rig = createCameraRig(window.innerWidth / Math.max(1, window.innerHeight));
const scene = createScene(tracker, rig);
const particles = createParticles(tracker, rng);
scene.scene.add(particles.points);

const audio = createAudio();
const hud = createHud(hudRoot, flashEl);
const feel = createGameFeel();
const feedback = createFeedback({ rig, particles, play: (kind) => audio.play(kind), flash: (a) => hud.flash(a) });

const state = createArena();
resetArena(state);

const applyStrike = (tier: FeelTier): void => {
  audio.resume();
  const events = strike(state, tier);
  for (const ev of events) feel.request(ev.tier, ev);
  feedback.drain(feel.drain());
};

const controls = createControls(renderer.domElement, (tier) => {
  applyStrike(tier);
});

const resize = (): void => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  rig.resize(window.innerWidth, window.innerHeight);
};
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));
resize();

window.addEventListener('keydown', (e: KeyboardEvent) => {
  if (e.repeat) return;
  if (e.code === 'Space') {
    e.preventDefault();
    applyStrike('small');
  }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') applyStrike('medium');
  if (e.code === 'KeyC') applyStrike('critical');
  if (e.code === 'KeyR') resetArena(state);
});

const loop = createFixedStepLoop({
  time: { now: () => performance.now() },
  update(cmd: GameCommand) {
    feel.tick();
    const input = controls.sample(performance.now());
    if (!feel.consumeHitstop()) {
      stepArena(state, input, TICK_SECONDS);
    }
    scene.sync(state, TICK_SECONDS);
    feedback.update(feel.trauma(), cmd.tick, TICK_SECONDS);
    hud.update(state, input, feel.trauma(), feel.hitstopLeft(), TICK_SECONDS);
  },
  render() {
    renderer.render(scene.scene, scene.camera);
  },
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) loop.stop();
  else {
    audio.resume();
    loop.start();
  }
});
renderer.domElement.addEventListener('webglcontextlost', (e: Event) => {
  e.preventDefault();
  loop.stop();
  ctxlost.style.display = 'flex';
});

if (import.meta.env.DEV || import.meta.env.MODE === 'ci') {
  attachGameHooks({ renderer, loop, tracker });
}

loop.start();
