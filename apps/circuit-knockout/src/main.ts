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
  aimWorld = renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
});

canvas.addEventListener('pointerdown', (e) => {
  if (!started) return;
  audio.resume();
  const rect = canvas.getBoundingClientRect();
  const pt = renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
  aimWorld = pt;

  // Check if clicking an allied disc to select it
  const clickedAlly = match.units.find(
    (u) => u.team === 'player' && !u.dead && Math.hypot(u.x - pt.x, u.y - pt.y) <= u.r + 10,
  );
  if (clickedAlly) {
    selectUnit(match, clickedAlly.id);
    hud.update(match);
    return;
  }

  // Execute selected card or free slingshot toward pt
  if (executeAction(match, pt.x, pt.y)) {
    hud.update(match);
  }
});

window.addEventListener('keydown', (e) => {
  if (!started) return;
  if (e.key >= '1' && e.key <= '5') {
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
