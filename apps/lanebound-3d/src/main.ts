/** lanebound-3d 진입점 — PR-C. 코어 State를 loop로 구동, 입력 → 명령 적용
 *  시드 고정(42) — 결정론. __GAME_STEP__는 metrics.ts가 노출 */
import * as THREE from 'three';
import { createFixedStepLoop } from './core/loop';
import { TICK_SECONDS } from './core/loop';
import { ResourceTracker } from './render/resourceTracker';
import { attachGameHooks } from './render/metrics';
import { createLaneboundScene } from './render/scene';
import { createOverlay } from './ui/overlay';
import { State } from './core/state';

const SEED = 42;

const app = document.getElementById('app')!;
const hud = document.getElementById('hud')!;
const ctxlost = document.getElementById('ctxlost')!;

const run = State.createRun({ champId: 'ranger', seed: SEED });
const tracker = new ResourceTracker();
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

const game = createLaneboundScene(tracker, run);
const overlay = createOverlay(hud);

const resize = (): void => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  game.camera.aspect = window.innerWidth / window.innerHeight;
  game.camera.updateProjectionMatrix();
};
window.addEventListener('resize', resize);
resize();

// ===== 입력 → 명령 객체 (이동·귀환) =====
const keys: Record<string, boolean> = {};
window.addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  if (e.key.toLowerCase() === 'b') State.startRecall(run);
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

function applyMoveCommand(): void {
  let dx = 0, dy = 0;
  if (keys['w'] || keys['arrowup']) dy -= 1;
  if (keys['s'] || keys['arrowdown']) dy += 1;
  if (keys['a'] || keys['arrowleft']) dx -= 1;
  if (keys['d'] || keys['arrowright']) dx += 1;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len > 0) {
    dx /= len; dy /= len;
    run.input.move = { x: dx, y: dy };
    // 이동 명령 → 귀환 취소 (명령 계층 동작 — PR-B 테스트 주석 참조)
    if (run.recall.active) run.recall.active = false;
  } else {
    run.input.move = { x: 0, y: 0 };
  }
}

const loop = createFixedStepLoop({
  time: { now: () => performance.now() },
  update() {
    applyMoveCommand();
    State.update(run, TICK_SECONDS);
  },
  render() {
    game.updateAnimations(1 / 60);
    game.sync(run);
    overlay.update(run);
    renderer.render(game.scene, game.camera);
  },
});

// 생명주기
document.addEventListener('visibilitychange', () => {
  if (document.hidden) loop.stop();
  else loop.start();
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
