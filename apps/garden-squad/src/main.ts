/** Garden Squad Defense 진입점 — L0 */
import * as THREE from 'three';
import { createRng } from './core/rng';
import { createFixedStepLoop, type GameCommand } from './core/loop';
import { createGardenState, stepGarden, type SquadInput } from './core/game';
import { ResourceTracker } from './render/resourceTracker';
import { attachGameHooks } from './render/metrics';
import { createScene } from './render/scene';
import { createOverlay } from './ui/overlay';
import { createTouchControls } from './ui/touchControls';

const SEED = 404;
const app = document.getElementById('app')!;
const hud = document.getElementById('hud')!;
const controlsRoot = document.getElementById('touch-controls')!;
const ctxlost = document.getElementById('ctxlost')!;

let rng = createRng(SEED);
let state = createGardenState();

const input: SquadInput = {
  up: false,
  down: false,
  left: false,
  right: false,
  throwSquad: false,
  deployTower: false,
  selectTower: null,
};

const tracker = new ResourceTracker();
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

const sceneWrap = createScene(tracker, state, import.meta.env.BASE_URL);
const overlay = createOverlay(hud);

const resetGame = (): void => {
  rng = createRng(SEED);
  state = createGardenState();
};

const touchControls = createTouchControls(controlsRoot, input, resetGame);

window.addEventListener('keydown', (e: KeyboardEvent) => {
  if (e.code === 'ArrowUp' || e.code === 'KeyW') input.up = true;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') input.down = true;
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = true;
  if (e.code === 'Space') input.throwSquad = true;
  if (e.code === 'KeyE') input.deployTower = true;
  if (e.code === 'Digit1') input.selectTower = 'red';
  if (e.code === 'Digit2') input.selectTower = 'blue';
  if (e.code === 'Digit3') input.selectTower = 'captain';
  if (e.code === 'KeyR') resetGame();
});
window.addEventListener('keyup', (e: KeyboardEvent) => {
  if (e.code === 'ArrowUp' || e.code === 'KeyW') input.up = false;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') input.down = false;
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = false;
  if (e.code === 'Space') input.throwSquad = false;
});
renderer.domElement.addEventListener('pointerdown', (e: PointerEvent) => {
  if (e.pointerType === 'touch') return;
  if (e.button === 2) input.deployTower = true;
  else input.throwSquad = true;
});
window.addEventListener('pointerup', (e: PointerEvent) => {
  if (e.pointerType === 'touch') return;
  input.throwSquad = false;
});
renderer.domElement.addEventListener('contextmenu', (e: MouseEvent) => e.preventDefault());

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
    stepGarden(state, input, rng);
    sceneWrap.sync(state);
    overlay.update(state);
    touchControls.sync(state);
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
