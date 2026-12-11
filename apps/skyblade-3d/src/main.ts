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
  debugJumpToDuel,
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
/** 레벨업 카드가 뜬 직후 이 시간 동안은 카드 터치를 받지 않는다 — 전투 중 연타가 카드를 잘못 고르지 않게 */
const LEVELUP_INPUT_GUARD_MS = 400;
const STORE_MUTED = 'skyblade.muted';
const STORE_BEST = 'skyblade.bestClear';

// localStorage는 사파리 비공개 모드 등에서 예외를 던진다 — 저장 실패는 조용히 무시한다
const store = {
  get(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      /* 저장 불가 — 이번 세션에서만 유지 */
    }
  },
};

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
// WebGL을 못 쓰는 브라우저(오래된 기기·일부 인앱 브라우저·GPU 차단)에서는 생성자가 예외를 던져
// 스크립트 전체가 멈추고 하늘색 빈 화면만 남았다 — 이유를 화면에 알린다.
const renderer = ((): THREE.WebGLRenderer | null => {
  try {
    return new THREE.WebGLRenderer({ antialias: !softGL });
  } catch {
    return null;
  }
})();
if (!renderer) {
  ctxlost.textContent = '이 브라우저에서는 3D 그래픽(WebGL)을 쓸 수 없어요. 크롬·사파리 최신 버전이나 다른 기기로 열어 주세요.';
  ctxlost.style.display = 'flex';
  throw new Error('WebGL을 사용할 수 없습니다');
}
renderer.setPixelRatio(softGL ? 1 : Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);
// 홀드 차지 중 길게 누르기로 컨텍스트 메뉴가 뜨지 않게(docs/mobile-ux-checklist.md §1)
renderer.domElement.addEventListener('contextmenu', (e: MouseEvent) => e.preventDefault());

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
// 튜토리얼은 한 번 마치면 재시작 때 다시 띄우지 않는다(docs/mobile-ux-checklist.md §4)
let tutorialDone = false;
let levelupShownAt = -Infinity;
// 바람 방패 안내 배너는 한 판에 한 번만 — 매번 띄우면 화면이 시끄럽다
let guardHintShown = false;

let muted = store.get(STORE_MUTED) === '1';
audio.setEnabled(!muted);
hud.setMuted(muted);
const toggleMute = (): void => {
  muted = !muted;
  audio.setEnabled(!muted);
  hud.setMuted(muted);
  store.set(STORE_MUTED, muted ? '1' : '0');
  if (!muted) {
    audio.resume();
    audio.play('ui');
  }
};

const readBest = (): number | null => {
  const v = Number(store.get(STORE_BEST));
  return Number.isFinite(v) && v > 0 ? v : null;
};

const restart = (): void => {
  hud.hideResult();
  hud.hideLevelup();
  hud.setBossVisible(false);
  rig.setShakeEnabled(true);
  rng = createRng(SEED);
  startRun(state, rng);
  controls.reset();
  tutorialStep = 0;
  guardHintShown = false;
  tutorialActive = !tutorialDone;
  hud.showCardHint(tutorialActive ? 0 : -1);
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
        // 보스 처치는 Critical 손맛(강타음)과 'phase: won'의 승리음이 이미 울린다 — 승리음이 두 번 나지 않게 여기선 생략
        if (ev.kind !== 'boss') audio.play('hit');
        break;
      case 'wave':
        hud.showBanner(ev.label, `웨이브 ${ev.index} / 3`);
        break;
      case 'levelup':
        levelupShownAt = performance.now();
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
        hud.setBossVisible(ev.active, '심연의 드래곤');
        if (ev.active) hud.showBanner('심연의 드래곤', '최종 보스');
        break;
      case 'duel':
        switch (ev.cue) {
          case 'enter':
            hud.setBossVisible(true, '잿빛 검무사');
            hud.showBanner('잿빛 검무사', '결투 · 붉은 예고를 피하고 빈틈을 베라');
            audio.play('warn');
            break;
          case 'lungeWind':
          case 'cycloneWind':
          case 'counter':
            audio.play('warn');
            break;
          case 'guard':
            if (!guardHintShown) {
              guardHintShown = true;
              hud.showBanner('바람 방패', '평타는 막힌다 · 차지 베기로 깨라');
            }
            break;
          case 'guardBreak':
            hud.showBanner('방패 파괴', '지금 베라!');
            break;
          case 'awaken':
            hud.showBanner('폭풍 각성', '돌진이 이어지고 칼바람이 퍼진다');
            audio.play('warn');
            break;
          case 'down':
            hud.setBossVisible(false);
            hud.showBanner('결투 승리', '숨을 고르고 체력 회복');
            break;
        }
        break;
      case 'phase':
        if (ev.phase === 'won') {
          const prev = readBest();
          const newBest = prev === null || state.time < prev;
          if (newBest) store.set(STORE_BEST, state.time.toFixed(2));
          hud.showResult(true, {
            time: state.time,
            kills: state.kills,
            cards: state.ownedCards.length,
            wave: state.waveLabel,
            best: newBest ? state.time : prev,
            newBest,
          });
          audio.play('win');
        } else if (ev.phase === 'lost') {
          hud.showResult(false, {
            time: state.time,
            kills: state.kills,
            cards: state.ownedCards.length,
            wave: state.waveLabel,
            best: readBest(),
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
document.getElementById('btn-mute')?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  toggleMute();
});
hudRoot.addEventListener('pointerdown', (e) => {
  const target = e.target as HTMLElement;
  const card = target.closest<HTMLElement>('.card');
  if (!card) return;
  e.preventDefault();
  if (performance.now() - levelupShownAt < LEVELUP_INPUT_GUARD_MS) return;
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
  if (e.code === 'KeyM' && !e.repeat) toggleMute();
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
// 창이 포커스를 잃으면 눌린 키·손가락 입력을 비운다 — 다시 돌아왔을 때 기사가 혼자 걷지 않게
const clearInput = (): void => {
  keys.clear();
  controls.reset();
};
window.addEventListener('blur', clearInput);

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
        tutorialDone = true;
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
  if (document.hidden) {
    loop.stop();
    clearInput();
  } else {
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
  if (new URLSearchParams(window.location.search).has('duel')) {
    // ?duel=1 — 잿빛 검무사 결투를 바로 확인(ci/DEV 전용)
    window.setTimeout(() => {
      restart();
      hud.hideTitle();
      hud.setInGameVisible(true);
      debugJumpToDuel(state, rng);
    }, 300);
  }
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
