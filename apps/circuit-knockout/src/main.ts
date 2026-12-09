import { TICK_SECONDS, createFixedStepLoop } from './core/loop';
import {
  createMatch,
  endPlayerTurn,
  executeAction,
  getSelectedCard,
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
let dragging = false;
let downScreen: { x: number; y: number } | null = null;
let pendingAllyId: number | null = null;

function snapAim(pt: { x: number; y: number }): { x: number; y: number } {
  const nearEnemy = match.units.find(
    (u) => u.team === 'ai' && !u.dead && Math.hypot(u.x - pt.x, u.y - pt.y) <= u.r + 22,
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
    if (!started || match.phase === 'ended') {
      const seed = IS_CI ? 42 : ((Date.now() >>> 0) || 42);
      match = createMatch(seed);
      started = true;
    }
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

canvas.addEventListener('pointerdown', (e) => {
  if (!started || e.button === 2) return;
  audio.resume();
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const raw = renderer.screenToWorld(sx, sy);
  downScreen = { x: sx, y: sy };
  dragging = true;
  aimWorld = snapAim(raw);

  const clickedAlly = match.units.find(
    (u) => u.team === 'player' && !u.dead && Math.hypot(u.x - raw.x, u.y - raw.y) <= u.r + 22,
  );
  pendingAllyId = clickedAlly ? clickedAlly.id : null;
  if (canvas.setPointerCapture) {
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  }
});

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const raw = renderer.screenToWorld(sx, sy);
  aimWorld = snapAim(raw);
});

canvas.addEventListener('pointerup', (e) => {
  if (!started || !dragging || e.button === 2) return;
  dragging = false;
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const raw = renderer.screenToWorld(sx, sy);
  const pt = snapAim(raw);
  const dragDist = downScreen ? Math.hypot(sx - downScreen.x, sy - downScreen.y) : 0;

  // Tap on an ally disc without dragging -> switch active unit
  if (pendingAllyId !== null && dragDist < 16) {
    selectUnit(match, pendingAllyId);
    pendingAllyId = null;
    hud.update(match);
    return;
  }
  pendingAllyId = null;

  // Release inside active unit's center -> cancel shot cleanly (unless self-cast card)
  const activeUnit = match.units.find((u) => u.id === match.selectedUnitId && !u.dead);
  const selCard = getSelectedCard(match);
  if (activeUnit && (!selCard || selCard.needsTarget !== 'self')) {
    if (Math.hypot(raw.x - activeUnit.x, raw.y - activeUnit.y) <= activeUnit.r + 10) {
      return;
    }
  }

  if (executeAction(match, pt.x, pt.y)) {
    hud.update(match);
  }
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (!started) return;
  selectCard(match, null);
  hud.update(match);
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
