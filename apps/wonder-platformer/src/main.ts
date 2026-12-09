/** Wonder Platformer 진입점 — L0 */
import * as THREE from 'three';
import { createRng } from './core/rng';
import { createFixedStepLoop, type GameCommand } from './core/loop';
import { createPlatformerState, stepPlatformer, type InputState } from './core/game';
import { ResourceTracker } from './render/resourceTracker';
import { attachGameHooks } from './render/metrics';
import { createScene } from './render/scene';
import { createOverlay } from './ui/overlay';

const SEED = 42;
const app = document.getElementById('app')!;
const hud = document.getElementById('hud')!;
const ctxlost = document.getElementById('ctxlost')!;

let rng = createRng(SEED);
let state = createPlatformerState(rng);

const input: InputState = { left: false, right: false, jump: false };
const tracker = new ResourceTracker();
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

const sceneWrap = createScene(tracker, state);
const overlay = createOverlay(hud);

const resetGame = (): void => {
  rng = createRng(SEED);
  state = createPlatformerState(rng);
};

window.addEventListener('keydown', (e: KeyboardEvent) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = true;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') input.jump = true;
  if (e.code === 'KeyR') resetGame();
});
window.addEventListener('keyup', (e: KeyboardEvent) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = false;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') input.jump = false;
});

const resize = (): void => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  sceneWrap.camera.aspect = window.innerWidth / window.innerHeight;
  sceneWrap.camera.updateProjectionMatrix();
};
window.addEventListener('resize', resize);
resize();

const loop = createFixedStepLoop({
  time: { now: () => performance.now() },
  update(_cmd: GameCommand) {
    stepPlatformer(state, input);
    sceneWrap.sync(state);
    overlay.update(state);
  },
  render() {
    renderer.render(sceneWrap.scene, sceneWrap.camera);
  },
});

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
