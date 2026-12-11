// 스카이블레이드 코어 회귀 테스트 — 3단계 실플레이 피드백(탭 연타·헛스윙 연출·보스 졸개)
// 실행: node --test apps/skyblade-3d/tests/game.test.ts (Node 22.18+/24: 타입 스트리핑 내장)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSS_SUMMON_CAP,
  createRun,
  debugJumpToBoss,
  drainEvents,
  releaseCharge,
  startRun,
  stepRun,
  type PlayerInput,
  type RunState,
} from '../src/core/game.ts';
import { createRng } from '../src/core/rng.ts';

const DT = 1 / 60;
const IDLE: PlayerInput = { moveX: 0, moveZ: 0, charging: false, chargeRatio: 0 };

function freshRun(seed = 7): { s: RunState; rng: ReturnType<typeof createRng> } {
  const rng = createRng(seed);
  const s = createRun();
  startRun(s, rng);
  drainEvents(s);
  return { s, rng };
}

/** 빈 아레나 — 적은 없지만 대기열을 남겨 레벨업으로 넘어가지 않게 한다 */
function emptyArena(s: RunState): void {
  s.enemies = [];
  s.queue = ['melee'];
  s.spawnTimer = 999;
}

function slashCount(s: RunState): number {
  return s.player.swing > 0 ? 1 : 0;
}

test('탭 연타: 대기 시간 안의 두 번째 탭은 베기를 내지 않는다', () => {
  const { s, rng } = freshRun();
  s.player.swing = 0;
  releaseCharge(s, rng);
  assert.ok(slashCount(s) === 1, '첫 탭은 베기');
  assert.ok(s.player.tapCd > 0, '대기 시작');
  s.player.swing = 0;
  releaseCharge(s, rng);
  assert.equal(slashCount(s), 0, '대기 중 탭은 무시');
});

test('탭 연타: 1초 동안 매 틱 탭해도 베기 횟수가 상한 안에 든다', () => {
  const { s, rng } = freshRun();
  emptyArena(s);
  let slashes = 0;
  for (let i = 0; i < 60; i++) {
    const before = s.player.swing;
    releaseCharge(s, rng);
    if (s.player.swing > before) slashes += 1;
    stepRun(s, IDLE, DT, rng);
  }
  // 탭 대기 0.3s → 1초에 탭 최대 4회. 예전에는 60회 전부 나갔다.
  assert.equal(s.phase, 'playing');
  assert.ok(slashes >= 3 && slashes <= 4, `탭 베기 ${slashes}회`);
});

test('차지 베기는 탭 대기와 무관하게 나간다', () => {
  const { s, rng } = freshRun();
  releaseCharge(s, rng); // 탭 → 대기 시작
  s.player.charge = 0.7;
  s.player.swing = 0;
  releaseCharge(s, rng);
  assert.equal(s.player.swingTier, 'critical');
});

test('헛스윙 자동 베기는 손맛 이벤트(흔들림·플래시)를 내지 않는다', () => {
  const { s, rng } = freshRun();
  emptyArena(s);
  s.player.atkTimer = 0;
  stepRun(s, IDLE, DT, rng);
  assert.ok(s.player.swing > 0, '베기 궤적은 나간다');
  const hits = drainEvents(s).filter((e) => e.type === 'hit');
  assert.equal(hits.length, 0);
});

test('적을 맞힌 자동 베기는 손맛 이벤트를 낸다', () => {
  const { s, rng } = freshRun();
  emptyArena(s);
  s.enemies.push({
    id: 999, kind: 'melee', x: 1, z: 0, hp: 500, maxHp: 500, speed: 0, radius: 0.5, dmg: 0,
    atkTimer: 99, hitFlash: 0, moving: false, atkAnim: 0, knockX: 0, knockZ: 0, facing: 0, spawn: 1, phase: 0, summonTimer: 9,
  });
  drainEvents(s);
  s.player.atkTimer = 0;
  stepRun(s, IDLE, DT, rng);
  const hits = drainEvents(s).filter((e) => e.type === 'hit');
  assert.ok(hits.length >= 1);
});

test('보스 소환: 졸개가 상한만큼 살아 있으면 더 부르지 않는다', () => {
  const { s, rng } = freshRun();
  debugJumpToBoss(s, rng);
  const boss = s.enemies.find((e) => e.kind === 'boss');
  assert.ok(boss);
  s.player.invuln = 9999;
  s.player.atkTimer = 9999; // 플레이어가 졸개를 베지 않게
  boss.summonTimer = 0.01;
  for (let round = 0; round < 8; round++) {
    boss.summonTimer = 0.01;
    stepRun(s, IDLE, DT, rng);
    s.player.atkTimer = 9999;
  }
  const minions = s.enemies.filter((e) => e.kind !== 'boss').length;
  assert.ok(minions <= BOSS_SUMMON_CAP, `졸개 ${minions}`);
});

test('보스를 쓰러뜨리면 남은 졸개와 상관없이 바로 승리한다', () => {
  const { s, rng } = freshRun();
  debugJumpToBoss(s, rng);
  const boss = s.enemies.find((e) => e.kind === 'boss');
  assert.ok(boss);
  boss.summonTimer = 0.01;
  s.player.invuln = 9999;
  s.player.atkTimer = 9999;
  stepRun(s, IDLE, DT, rng);
  assert.ok(s.enemies.some((e) => e.kind === 'melee'), '졸개 소환됨');
  boss.hp = 1;
  s.player.x = boss.x;
  s.player.z = boss.z + 1;
  s.player.atkTimer = 0;
  stepRun(s, IDLE, DT, rng);
  assert.equal(s.phase, 'won');
  assert.equal(s.enemies.length, 0);
});

test('결정론: 같은 시드 → 같은 결과(1200틱)', () => {
  const sim = (): string => {
    const { s, rng } = freshRun(42);
    for (let i = 0; i < 1200; i++) {
      const input: PlayerInput = { moveX: Math.sin(i / 40), moveZ: Math.cos(i / 55), charging: false, chargeRatio: 0 };
      if (i % 45 === 0) releaseCharge(s, rng);
      stepRun(s, input, DT, rng);
    }
    return JSON.stringify({ hp: s.player.hp, kills: s.kills, wave: s.wave, phase: s.phase, n: s.enemies.length });
  };
  assert.equal(sim(), sim());
});
