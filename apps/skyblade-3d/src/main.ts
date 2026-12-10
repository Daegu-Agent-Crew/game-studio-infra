/** 스카이블레이드 진입점 — 3C 배선 · 손맛(P0-1) · 레벨업 카드 · 승패 루프
 *  고정 1/60s · 시드 rng · 메트릭 훅은 DEV/ci 전용 */
import * as THREE from 'three';
import { createRng, type Rng } from './core/rng';
import { createFixedStepLoop, TICK_SECONDS } from './core/loop';
import { createGameFeel } from './core/gameFeel';
import {
  createRun,
  chooseCard,
  debugJumpToBoss,
  drainEvents,
  releaseCharge,
  startRun,
  stepRun,
  type GameEvent,
  type PlayerInput,
} from './core/game';
import { ResourceTracker } from './render/resourceTracker';
import { createCameraRig } from './render/cameraRig';
import { createParticles } from './render/particles';
import { createFeedback } from './render/feedback';
import { createSkyScene } from './render/scene';
import { attachGameHooks } from './render/metrics';
import { createControls } from './ui/controls';
import { createHud } from './ui/hud';
import { createAudio } from './ui/audio';

const SEED = 20261211;

const app = document.getElementById('app')!;
const hudRoot = document.getElementById('hud')!;
const ctxlost = document.getElementById('ctxlost')!;

const tracker = new ResourceTracker();
// 소프트웨어 렌더러(SwiftShader)에서는 AA·고해상도를 끄고 메모리를 아낀다 — 컨텍스트 끊김 방지
const softGL = (() => {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') ?? probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
    return name.includes('swiftshader') || name.includes('software') || name.includes('llvmpipe');
  } catch {
    return false;
  }
})();
const renderer = new THREE.WebGLRenderer({ antialias: !softGL });
renderer.setPixelRatio(softGL ? 1 : Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

const rig = createCameraRig(window.innerWidth / Math.max(1, window.innerHeight));
const scene = createSkyScene(tracker, rig, createRng(SEED + 7), import.meta.env.BASE_URL);
const particles = createParticles(tracker, createRng(SEED + 31));
scene.scene.add(particles.points);

const audio = createAudio();
const hud = createHud(hudRoot);
const feel = createGameFeel();
const feedback = createFeedback({ rig, particles, play: (kind) => audio.play(kind), flash: (a) => hud.flash(a) });
const state = createRun();
let rng: Rng = createRng(SEED);

const keys = new Set<string>();
let tutorialStep = 0;
let tutorialActive = false;

const restart = (): void => {
  hud.hideResult();
  hud.hideLevelup();
  hud.setBossVisible(false);
  rig.setShakeEnabled(true);
  rng = createRng(SEED);
  startRun(state, rng);
  tutorialStep = 0;
  tutorialActive = true;
  hud.showCardHint(0);
  feedback.drain(feel.drain());
  audio.play('ui');
};

const projectDamage = (x: number, z: number): { x: number; y: number } | null => {
  const v = new THREE.Vector3(x, 1.1, z).project(scene.camera);
  if (v.z > 1) return null;
  return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
};

const handleEvents = (events: GameEvent[]): void => {
  for (const ev of events) {
    switch (ev.type) {
      case 'hit':
        feel.request(ev.tier, { x: ev.x, z: ev.z, y: ev.y });
        break;
      case 'damage': {
        const p = projectDamage(ev.x, ev.z);
        if (p) hud.spawnDamage(p.x, p.y, ev.amount, ev.crit);
        break;
      }
      case 'playerHurt':
        hud.hurt();
        audio.play('hurt');
        break;
      case 'kill':
        audio.play(ev.kind === 'boss' ? 'win' : 'hit');
        break;
      case 'wave':
        hud.showBanner(ev.label, `웨이브 ${ev.index} / 3`);
        break;
      case 'levelup':
        rig.setShakeEnabled(false);
        hud.showLevelup(ev.cards, state.ownedCards.length);
        audio.play('card');
        break;
      case 'card':
        hud.hideLevelup();
        rig.setShakeEnabled(true);
        hud.showBanner(ev.title, '문장 획득');
        audio.play('ui');
        break;
      case 'boss':
        hud.setBossVisible(ev.active);
        if (ev.active) hud.showBanner('심연의 드래곤', '최종 보스');
        break;
      case 'phase':
        if (ev.phase === 'won') {
          hud.showResult(true, {
            time: state.time,
            kills: state.kills,
            cards: state.ownedCards.length,
            wave: state.waveLabel,
          });
          audio.play('win');
        } else if (ev.phase === 'lost') {
          hud.showResult(false, {
            time: state.time,
            kills: state.kills,
            cards: state.ownedCards.length,
            wave: state.waveLabel,
          });
          audio.play('lose');
        }
        break;
    }
  }
  feedback.drain(feel.drain());
};

const controls = createControls(renderer.domElement, () => {
  if (state.phase === 'playing') {
    releaseCharge(state, rng);
    audio.resume();
  }
});

// 타이틀에서는 인게임 HUD만 숨긴다(오버레이는 유지)
hud.setInGameVisible(false);

const startButton = document.getElementById('btn-start');
startButton?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.resume();
  restart();
  hud.hideTitle();
  hud.setInGameVisible(true);
});
document.getElementById('btn-retry')?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  restart();
});
document.getElementById('btn-restart')?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  restart();
});
hudRoot.addEventListener('pointerdown', (e) => {
  const target = e.target as HTMLElement;
  const card = target.closest<HTMLElement>('.card');
  if (!card) return;
  e.preventDefault();
  const index = Number(card.dataset.index ?? -1);
  if (index >= 0) chooseCard(state, index, rng);
});

window.addEventListener('keydown', (e: KeyboardEvent) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === 'Enter' && (state.phase === 'title' || state.phase === 'won' || state.phase === 'lost')) {
    restart();
    hud.hideTitle();
    hud.setInGameVisible(true);
  }
  if (e.code === 'KeyR') restart();
  if (state.phase === 'levelup') {
    if (e.code === 'Digit1') chooseCard(state, 0, rng);
    if (e.code === 'Digit2') chooseCard(state, 1, rng);
    if (e.code === 'Digit3') chooseCard(state, 2, rng);
  }
});
window.addEventListener('keyup', (e: KeyboardEvent) => {
  keys.delete(e.code);
  if (e.code === 'Space' && state.phase === 'playing') releaseCharge(state, rng);
});

const keyboardInput = (fallback: PlayerInput): PlayerInput => {
  if (state.phase !== 'playing') return fallback;
  let x = 0;
  let z = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) z += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) z -= 1;
  const space = keys.has('Space');
  if (x === 0 && z === 0 && !space) return fallback;
  return {
    moveX: x,
    moveZ: z,
    charging: space,
    chargeRatio: state.player.charge,
  };
};

const resize = (): void => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  rig.resize(window.innerWidth, window.innerHeight);
};
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => window.setTimeout(resize, 120));
resize();

const loop = createFixedStepLoop({
  time: { now: () => performance.now() },
  update(cmd) {
    feel.tick();
    const raw = controls.sample(performance.now());
    const input = keyboardInput(raw);

    if (state.phase === 'playing' && !feel.consumeHitstop()) {
      stepRun(state, input, TICK_SECONDS, rng);
    }
    handleEvents(drainEvents(state));

    // 첫 조작 튜토리얼 — 실제 동작으로만 다음 단계
    if (tutorialActive && state.phase === 'playing') {
      if (tutorialStep === 0 && state.player.moving) {
        tutorialStep = 1;
        hud.showCardHint(1);
      } else if (tutorialStep === 1 && state.player.charge > 0.06) {
        tutorialStep = 2;
        hud.showCardHint(2);
      } else if (tutorialStep === 2 && state.player.swing > 0) {
        tutorialStep = 3;
        tutorialActive = false;
        hud.showCardHint(-1);
      }
    }

    scene.sync({
      player: state.player,
      enemies: state.enemies,
      projectiles: state.projectiles,
      tick: cmd.tick,
      time: state.time,
      dt: TICK_SECONDS,
      showPlayer: true,
    });
    feedback.update(feel.trauma(), cmd.tick, TICK_SECONDS);
    hud.update(state);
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
  // QA 전용 훅 — 스모크·스크린샷 자동화가 판 상태를 읽는다(프로덕션 빌드에는 없다)
  window.__GAME_RENDER__ = () => renderer.render(scene.scene, scene.camera);
  window.__SKY_DEBUG__ = () => ({
    phase: state.phase,
    wave: state.wave,
    stage: state.stage,
    time: state.time,
    hp: state.player.hp,
    x: state.player.x,
    z: state.player.z,
    charge: state.player.charge,
    cards: state.ownedCards.length,
    enemies: state.enemies.map((e) => ({ kind: e.kind, x: e.x, z: e.z, hp: e.hp })),
  });
  if (new URLSearchParams(window.location.search).has('boss')) {
    // ?boss=1 — 보스전을 바로 확인(ci/DEV 전용)
    window.setTimeout(() => {
      restart();
      hud.hideTitle();
      hud.setInGameVisible(true);
      debugJumpToBoss(state, rng);
    }, 300);
  }
}

hud.showTitle();
loop.start();
