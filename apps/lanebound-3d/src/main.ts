/** 진입점 — L0. 배선: 시간원 주입·씬·루프·오버레이·생명주기
 *  메트릭 훅은 DEV/ci 빌드에만 부착 (프로덕션 빌드 제거 — 빌드 플래그) */
import * as THREE from 'three';
import { createRng, type Rng } from './core/rng';
import { createFixedStepLoop, type GameCommand } from './core/loop';
import { ResourceTracker } from './render/resourceTracker';
import { attachGameHooks } from './render/metrics';
import { createScene } from './render/scene';
import { createOverlay, type OverlayState } from './ui/overlay';

const SEED = 42;

const app = document.getElementById('app')!;
const hud = document.getElementById('hud')!;
const ctxlost = document.getElementById('ctxlost')!;

const rng: Rng = createRng(SEED);
const tracker = new ResourceTracker();
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

const game = createScene(tracker);
const state: OverlayState = { tick: 0, rngState: rng.getState() };
const overlay = createOverlay(hud);

const resize = (): void => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  game.camera.aspect = window.innerWidth / window.innerHeight;
  game.camera.updateProjectionMatrix();
};
window.addEventListener('resize', resize);
resize();

const loop = createFixedStepLoop({
  time: { now: () => performance.now() }, // 시간원 주입 — core는 직접 접근 금지
  update(cmd: GameCommand) {
    state.tick = Number(cmd.tick);
    state.rngState = rng.getState();
    game.update(state.tick);
    overlay.update(cmd, state);
  },
  render() {
    renderer.render(game.scene, game.camera);
  },
});

// 생명주기 — visibilitychange: dt 클램핑(루프 재시작으로 누적 리셋), webglcontextlost: 안내+새로고침 유도
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    loop.stop();
  } else {
    loop.start();
  }
});
renderer.domElement.addEventListener('webglcontextlost', (e: Event) => {
  e.preventDefault();
  loop.stop();
  ctxlost.style.display = 'flex';
});

// 메트릭 훅 — DEV/ci 빌드 전용 (프로덕션: 미부착)
if (import.meta.env.DEV || import.meta.env.MODE === 'ci') {
  attachGameHooks({ renderer, loop, tracker });
}

loop.start();
