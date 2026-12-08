import { TICK_SECONDS, createFixedStepLoop } from './core/loop';
import {
  createMatch,
  endPlayerTurn,
  executeAction,
  selectCard,
  selectUnit,
  stepMatch,
  type MatchState,
} from './core/state';
import { createCanvasRenderer } from './render/canvas2d';
import { attachGameHooks } from './render/metrics';
import { createAudio } from './ui/audio';
import { mountHud } from './ui/hud';

const IS_CI = import.meta.env.MODE === 'ci' || window.location.search.includes('autostart=1');

const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = createCanvasRenderer(canvas);
const audio = createAudio();

let match: MatchState = createMatch(42);
let aimWorld: { x: number; y: number } | null = null;
let started = IS_CI;

function snapAim(pt: { x: number; y: number }): { x: number; y: number } {
  const nearEnemy = match.units.find(
    (u) => u.team === 'ai' && !u.dead && Math.hypot(u.x - pt.x, u.y - pt.y) <= u.r + 18,
  );
  return nearEnemy ? { x: nearEnemy.x, y: nearEnemy.y } : pt;
}

const hud = mountHud({
  onSelectCard: (idx) => {
    audio.resume();
    selectCard(match, idx);
    hud.update(match);
  },
  onEndTurn: () => {
    audio.resume();
    endPlayerTurn(match);
    hud.update(match);
  },
  onStartOrRestart: () => {
    audio.resume();
    const seed = IS_CI ? 42 : ((Date.now() >>> 0) || 42);
    match = createMatch(seed);
    started = true;
    hud.showTitle(false);
    hud.update(match);
  },
  onToggleSound: () => {
    audio.setEnabled(!audio.enabled);
    return audio.enabled;
  },
});

hud.showTitle(!IS_CI);
hud.update(match);

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const raw = renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
  aimWorld = snapAim(raw);
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (!started) return;
  selectCard(match, null);
  hud.update(match);
});

canvas.addEventListener('pointerdown', (e) => {
  if (!started || e.button === 2) return;
  audio.resume();
  const rect = canvas.getBoundingClientRect();
  const raw = renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
  const pt = snapAim(raw);
  aimWorld = pt;

  const clickedAlly = match.units.find(
    (u) => u.team === 'player' && !u.dead && Math.hypot(u.x - raw.x, u.y - raw.y) <= u.r + 20,
  );
  if (clickedAlly) {
    selectUnit(match, clickedAlly.id);
    hud.update(match);
    return;
  }

  if (executeAction(match, pt.x, pt.y)) {
    hud.update(match);
  }
});

window.addEventListener('keydown', (e) => {
  if (!started) return;
  if (e.key === 'Escape') {
    selectCard(match, null);
    hud.update(match);
  } else if (e.key >= '1' && e.key <= '5') {
    const idx = Number(e.key) - 1;
    if (idx < match.hand.length) {
      selectCard(match, match.selectedCardIdx === idx ? null : idx);
      hud.update(match);
    }
  } else if (e.code === 'Space' || e.key === 'e' || e.key === 'E') {
    e.preventDefault();
    endPlayerTurn(match);
    hud.update(match);
  }
});

window.addEventListener('resize', () => {
  renderer.resize();
});

const loop = createFixedStepLoop({
  time: { now: () => performance.now() },
  update: () => {
    if (!started) return;
    stepMatch(match, TICK_SECONDS);
    while (match.events.length > 0) {
      const ev = match.events.shift()!;
      audio.play(ev.type);
    }
    hud.update(match);
  },
  render: () => {
    renderer.draw(match, aimWorld);
  },
});

if (import.meta.env.DEV || import.meta.env.MODE === 'ci') {
  attachGameHooks({ getDrawCalls: () => renderer.getDrawCalls(), loop });
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) loop.stop();
  else loop.start();
});

renderer.draw(match, aimWorld);
loop.start();
