/** lanebound-3d 진입점
 *  - W 키 충돌 제거 (기본: 마우스 클릭/방향키 이동 + QWER/1234 스킬, 토글로 WASD+1234 지원)
 *  - Raycaster 마우스 조준 + 터치 자동 조준 + 포탑 패드 건설 + 실제 카드팩 연동 + 사운드 */
import * as THREE from 'three';
import { createFixedStepLoop, TICK_SECONDS } from './core/loop';
import { CFG, CARD_BY_ID } from './core/config';
import { PX_TO_M, PX_ORIGIN_X, PX_ORIGIN_Y } from './core/coords';
import { State } from './core/state';
import { ResourceTracker } from './render/resourceTracker';
import { attachGameHooks } from './render/metrics';
import { createLaneboundScene, type LaneboundScene } from './render/scene';
import { createPostFX } from './render/postfx';
import { createHUD, type ControlScheme } from './ui/hud';
import { createAudio } from './ui/audio';

const SEED = 42;
const IS_CI = import.meta.env.MODE === 'ci' || (typeof window !== 'undefined' && window.location.search.includes('autostart=1'));

const app = document.getElementById('app')!;
const ctxlost = document.getElementById('ctxlost')!;

const tracker = new ResourceTracker();
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

const audio = createAudio();
let postfx = createPostFX(renderer, import.meta.env.MODE === 'ci' ? 'low' : 'high');

/* eslint-disable @typescript-eslint/no-explicit-any */
let run: any = State.createRun({ champId: 'ranger', seed: SEED });
let game: LaneboundScene = createLaneboundScene(tracker, run);
let mode: 'select' | 'playing' | 'ended' = IS_CI ? 'playing' : 'select';
let scheme: ControlScheme = 'click-qwer';
let moveTarget: { x: number; y: number } | null = null;
let aimFromMouse = false;
const keys: Record<string, boolean> = {};

// Raycaster for ground-plane mouse aim & click-to-move
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitVec = new THREE.Vector3();
const ndc = new THREE.Vector2();

function screenToWorldPx(clientX: number, clientY: number): { x: number; y: number } | null {
  const rect = renderer.domElement.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, game.camera);
  if (!raycaster.ray.intersectPlane(groundPlane, hitVec)) return null;
  const px = Math.max(0, Math.min(CFG.WORLD_W, hitVec.x / PX_TO_M + PX_ORIGIN_X));
  const py = Math.max(0, Math.min(CFG.WORLD_H, hitVec.z / PX_TO_M + PX_ORIGIN_Y));
  return { x: px, y: py };
}

function castSlot(slot: 'q' | 'w' | 'e' | 'r' | 'b'): void {
  if (mode !== 'playing' || run.paused) return;
  audio.resume();
  if (slot === 'b') {
    const res = State.startRecall(run);
    if (!res.ok) {
      hud.hint(res.reason === 'nopack' ? '보유한 카드팩이 없습니다.' : '부활 대기 중입니다.');
    } else {
      audio.play('ui');
    }
    return;
  }
  const res = State.cast(run, slot);
  if (res.ok) {
    audio.play(slot);
  } else if (res.reason === 'locked') {
    hud.hint('Lv.6에 궁극기(R)가 해금됩니다.');
  } else if (res.reason === 'cd') {
    hud.hint(`재사용 대기시간 ${res.left.toFixed(1)}초`, 900);
  }
}

function startGame(champId: string): void {
  audio.resume();
  audio.play('ui');
  tracker.disposeAll();
  run = State.createRun({ champId, seed: SEED });
  game = createLaneboundScene(tracker, run);
  resize();
  mode = 'playing';
  moveTarget = null;
  hud.hideSelect();
  hud.hideEnd();
  hud.closePause();
  hud.closePack();
  hud.closeBuild();
  hud.banner('WAVE 1', '두 라인을 지켜라', 2000);
  hud.hint(scheme === 'click-qwer' ? '클릭 또는 방향키 이동 · QWER 스킬 · B 카드팩' : 'WASD 이동 · 1234 스킬 · B 카드팩', 4200);
}

const hud = createHUD({
  onSelectChamp: (champId) => startGame(champId),
  onCast: (slot) => castSlot(slot),
  onPauseToggle: () => {
    if (mode !== 'playing') return;
    if (hud.isBuildOpen()) { hud.closeBuild(); return; }
    if (hud.isPackOpen()) return;
    run.paused = !run.paused;
    if (run.paused) hud.showPause(run);
    else hud.closePause();
    audio.play('ui');
  },
  onRestart: () => {
    mode = 'select';
    run.paused = true;
    hud.closePause();
    hud.hideEnd();
    hud.showSelect();
  },
  onSoundToggle: () => {
    const next = !audio.enabled;
    audio.setEnabled(next);
    return next;
  },
  onQualityToggle: (q) => {
    postfx = createPostFX(renderer, q);
  },
  onSchemeToggle: (next) => {
    scheme = next;
    moveTarget = null;
    hud.hint(next === 'click-qwer' ? '클릭·방향키 이동 + QWER 스킬' : 'WASD 이동 + 1234 스킬', 2400);
  },
  onTakePack: () => {
    if (!run.pack) return;
    const results = State.takePack(run);
    hud.closePack();
    run.paused = false;
    const names = (results || []).filter(Boolean).map((r: any) => (CARD_BY_ID as Record<string, any>)[r.id]?.name || r.id);
    if (names.length) hud.toast(`카드 획득 · ${names.join(', ')}`, '#c9f7ff');
    audio.play('cardgain');
  },
  onRerollPack: () => {
    const res = State.rerollPack(run);
    if (!res.ok) {
      hud.toast(res.reason === 'gold' ? '골드가 부족합니다' : '리롤할 수 없습니다', '#ff9f68');
      return;
    }
    audio.play('reroll');
    hud.showPack(run);
  },
  onBuildTower: (padIndex, type) => {
    const res = State.buildTower(run, padIndex, type);
    if (!res.ok) {
      hud.toast(res.reason === 'gold' ? `골드가 부족합니다 (◈ ${res.cost})` : '아직 해금되지 않았습니다', '#ff9f68');
    } else {
      audio.play('build');
      hud.closeBuild();
      hud.toast('방어 포탑 건설 완료', '#8ff0ff');
    }
  },
  onUpgradeTower: (padIndex) => {
    const res = State.upgradeTower(run, padIndex);
    if (!res.ok) hud.toast('업그레이드할 수 없습니다', '#ff9f68');
    else {
      audio.play('build');
      hud.closeBuild();
      hud.toast('포탑 업그레이드 완료', '#8ff0ff');
    }
  },
  onMinimapMove: (wx, wy) => {
    if (mode !== 'playing' || run.paused) return;
    moveTarget = { x: wx, y: wy };
    if (run.recall?.active) run.recall.active = false;
  },
});

if (mode === 'select') {
  run.paused = true;
  hud.showSelect();
}

const resize = (): void => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  game.camera.aspect = window.innerWidth / window.innerHeight;
  game.camera.updateProjectionMatrix();
};
window.addEventListener('resize', resize);
resize();

// ===== 입력 바인딩 (키 충돌 완전 해결) =====
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
  keys[k] = true;

  if (k === 'escape' || k === 'p') {
    if (mode === 'playing' && !hud.isPackOpen()) {
      if (hud.isBuildOpen()) { hud.closeBuild(); return; }
      run.paused = !run.paused;
      if (run.paused) hud.showPause(run);
      else hud.closePause();
    }
    return;
  }

  if (mode !== 'playing' || run.paused) return;

  if (k === 'b') { castSlot('b'); return; }
  if (k === '1') { castSlot('q'); return; }
  if (k === '2') { castSlot('w'); return; }
  if (k === '3') { castSlot('e'); return; }
  if (k === '4') { castSlot('r'); return; }

  // 기본 모드(click-qwer)에서는 QWER가 스킬 전용 (W 키 위로 이동과 절대 충돌하지 않음)
  if (scheme === 'click-qwer' && (k === 'q' || k === 'w' || k === 'e' || k === 'r')) {
    castSlot(k as 'q' | 'w' | 'e' | 'r');
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.key.toLowerCase()] = false;
});

renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

renderer.domElement.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' || mode !== 'playing') return;
  const p = screenToWorldPx(e.clientX, e.clientY);
  if (p) {
    aimFromMouse = true;
    run.input.aim = p;
  }
});

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (mode !== 'playing' || run.paused) return;
  audio.resume();
  const p = screenToWorldPx(e.clientX, e.clientY);
  if (!p) return;

  // 포탑 건설 패드 근처 클릭 시 건설 팝업
  let bestPad: any = null;
  let bestDist2 = 82 * 82;
  for (const pad of run.pads || []) {
    const dx = p.x - pad.x;
    const dy = p.y - pad.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDist2) { bestDist2 = d2; bestPad = pad; }
  }
  if (bestPad) {
    hud.openBuild(bestPad.index, run);
    audio.play('ui');
    return;
  }
  if (hud.isBuildOpen()) hud.closeBuild();

  if (e.pointerType !== 'touch') {
    aimFromMouse = true;
    run.input.aim = p;
  }
  // 클릭/우클릭 이동 목표 지정
  moveTarget = p;
  if (run.recall?.active) run.recall.active = false;
});

function applyMoveAndAim(): void {
  let dx = 0;
  let dy = 0;

  // 1) 가상 조이스틱
  const stick = hud.getStick();
  if (stick.active && (Math.abs(stick.x) > 0.08 || Math.abs(stick.y) > 0.08)) {
    dx = stick.x;
    dy = stick.y;
    moveTarget = null;
  } else {
    // 2) 키보드 이동
    if (keys['arrowup'] || (scheme === 'wasd-1234' && keys['w'])) dy -= 1;
    if (keys['arrowdown'] || (scheme === 'wasd-1234' && keys['s'])) dy += 1;
    if (keys['arrowleft'] || (scheme === 'wasd-1234' && keys['a'])) dx -= 1;
    if (keys['arrowright'] || (scheme === 'wasd-1234' && keys['d'])) dx += 1;
    if (dx !== 0 || dy !== 0) {
      moveTarget = null;
    } else if (moveTarget && run.champ && !run.champ.dead) {
      // 3) 클릭 이동 목표 추적
      const mdx = moveTarget.x - run.champ.x;
      const mdy = moveTarget.y - run.champ.y;
      const dist = Math.hypot(mdx, mdy);
      if (dist <= 18) {
        moveTarget = null;
      } else {
        dx = mdx / dist;
        dy = mdy / dist;
      }
    }
  }

  const len = Math.hypot(dx, dy);
  if (len > 0.001) {
    run.input.move = { x: dx / len, y: dy / len };
    if (run.recall?.active) run.recall.active = false;
  } else {
    run.input.move = { x: 0, y: 0 };
  }

  // 마우스 조준이 없을 때는 가까운 적 자동 조준 fallback
  if (!aimFromMouse && run.champ) {
    let near: any = null;
    let nd2 = 520 * 520;
    for (const e of run.ents || []) {
      if (e.dead || e.team === 'ally') continue;
      const d2 = (e.x - run.champ.x) ** 2 + (e.y - run.champ.y) ** 2;
      if (d2 < nd2) { nd2 = d2; near = e; }
    }
    if (near) run.input.aim = { x: near.x, y: near.y };
    else run.input.aim = { x: run.champ.x + (run.champ.facing?.x ?? 0) * 200, y: run.champ.y + (run.champ.facing?.y ?? -1) * 200 };
  }
}

function drainEvents(): void {
  const events: Array<{ type: string; wave?: number; level?: number }> = run.events || [];
  if (events.length === 0) return;
  audio.fromEvents(events);
  for (const ev of events) {
    if (ev.type === 'wave') {
      const w = ev.wave ?? 1;
      hud.banner(`WAVE ${w}`, w % 3 === 0 ? '심연의 드래곤 출현!' : '라인을 지켜라', 1700);
    } else if (ev.type === 'levelup') {
      hud.toast(`레벨 업 · Lv.${ev.level}`, '#ffe08a');
    } else if (ev.type === 'ultunlock') {
      hud.banner('궁극기 해금', `R — ${run.def?.skills?.r?.name || '궁극기'}`, 1800);
    } else if (ev.type === 'towerkill') {
      hud.toast('적 포탑 파괴 · 카드팩 +1', '#ffd166');
    } else if (ev.type === 'boss') {
      hud.toast('드래곤 처치 · 카드팩 획득', '#ffb454');
    } else if (ev.type === 'champdeath') {
      hud.hint('쓰러졌습니다 — 잠시 후 넥서스에서 부활합니다', 3000);
    }
  }
  run.events.length = 0;
}

const loop = createFixedStepLoop({
  time: { now: () => performance.now() },
  update() {
    if (mode !== 'playing' || run.paused) return;
    applyMoveAndAim();
    State.update(run, TICK_SECONDS);
    drainEvents();

    // State.openPack 트리거 또는 pack 준비 시 모달 열기
    if (run.pack && !hud.isPackOpen()) {
      run.paused = true;
      hud.showPack(run);
    }

    if (run.phase === 'ended' && mode === 'playing') {
      mode = 'ended';
      run.paused = true;
      const summary = State.summary(run);
      audio.play(summary.won ? 'win' : 'lose');
      hud.showEnd(summary);
    }
  },
  render() {
    if (run.hitstop > 0) return;
    game.updateAnimations(1 / 60);
    game.sync(run);

    // 부드러운 챔피언 추적 카메라 (CI 모드에서는 기존 고정 구도 유지)
    if (!IS_CI && run.champ) {
      const cx = (run.champ.x - PX_ORIGIN_X) * PX_TO_M;
      const cz = (run.champ.y - PX_ORIGIN_Y) * PX_TO_M;
      const targetX = cx * 0.45;
      const targetZ = cz * 0.45 + 11.5;
      game.camera.position.x += (targetX - game.camera.position.x) * 0.08;
      game.camera.position.z += (targetZ - game.camera.position.z) * 0.08;
      game.camera.lookAt(cx * 0.45, 0, cz * 0.45 - 1.5);
    }

    const gameAny = game as unknown as { getEffects?: () => { getShake(r: unknown): [number, number] } };
    const effects = gameAny.getEffects?.();
    if (effects && run.shake > 0) {
      const [sx, sy] = effects.getShake(run);
      game.camera.position.x += sx;
      game.camera.position.y += sy;
    }

    hud.update(run);
    postfx.render(renderer, game.scene, game.camera);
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
