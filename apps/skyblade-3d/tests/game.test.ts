// 스카이블레이드 코어 회귀 테스트 — 3단계 실플레이 피드백(탭 연타·헛스윙 연출·보스 졸개) + 잿빛 검무사 결투
// 실행: node --test apps/skyblade-3d/tests/game.test.ts (Node 22.18+/24: 타입 스트리핑 내장)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSS_SUMMON_CAP,
  chooseCard,
  createRun,
  debugJumpToBoss,
  debugJumpToDuel,
  drainEvents,
  releaseCharge,
  startRun,
  stepRun,
  type PlayerInput,
  type RunState,
} from '../src/core/game.ts';
import { createRng } from '../src/core/rng.ts';
import { DUELIST } from '../src/core/duelist.ts';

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

// ===== 잿빛 검무사(결투 중간 보스) =====

function duelRun(seed = 11): { s: RunState; rng: ReturnType<typeof createRng> } {
  const { s, rng } = freshRun(seed);
  debugJumpToDuel(s, rng);
  drainEvents(s);
  return { s, rng };
}

function duelist(s: RunState) {
  const d = s.enemies.find((e) => e.kind === 'duelist');
  assert.ok(d && d.duel, '검무사가 있어야 한다');
  return d as typeof d & { duel: NonNullable<typeof d.duel> };
}

/** 플레이어가 공격하지 않게 묶어 둔다 */
function holdFire(s: RunState): void {
  s.player.atkTimer = 9999;
}

test('결투: 웨이브 3을 비우면 드래곤 대신 잿빛 검무사가 먼저 나온다', () => {
  const { s, rng } = freshRun();
  s.wave = 3;
  s.queue = [];
  s.enemies = [];
  stepRun(s, IDLE, DT, rng);
  assert.equal(s.stage, 'duel');
  assert.equal(s.phase, 'playing');
  assert.ok(s.enemies.some((e) => e.kind === 'duelist'));
  assert.ok(!s.enemies.some((e) => e.kind === 'boss'), '드래곤은 아직');
  assert.ok(drainEvents(s).some((e) => e.type === 'duel' && e.cue === 'enter'));
});

test('결투: 등장 연출 중에는 피해를 받지 않는다', () => {
  const { s, rng } = duelRun();
  const d = duelist(s);
  assert.equal(d.duel.action, 'enter');
  s.player.x = d.x;
  s.player.z = d.z + 1;
  s.player.atkTimer = 0;
  stepRun(s, IDLE, DT, rng);
  assert.equal(d.hp, d.maxHp);
});

test('돌진 베기: 예고 선에서 비키면 맞지 않고, 선 위에 있으면 맞는다', () => {
  const run = (dodge: boolean): number => {
    const { s, rng } = duelRun();
    const d = duelist(s);
    holdFire(s);
    s.player.invuln = 0;
    d.x = 0;
    d.z = -4;
    s.player.x = 0;
    s.player.z = 1;
    // 예고 직전 상태로 만든다
    d.duel.action = 'stalk';
    d.duel.t = 99;
    d.duel.dur = 0;
    d.duel.step = 0; // 패턴 첫 기술 = 돌진
    stepRun(s, IDLE, DT, rng);
    assert.equal(d.duel.action, 'lungeWind');
    assert.ok(Math.abs(d.duel.dirZ - 1) < 1e-6, '플레이어 쪽(+z)으로 조준');
    if (dodge) s.player.x = 2.5; // 예고 띠(반폭 0.87) 밖
    const hp0 = s.player.hp;
    for (let i = 0; i < 90; i++) {
      holdFire(s);
      stepRun(s, IDLE, DT, rng);
    }
    return hp0 - s.player.hp;
  };
  assert.equal(run(true), 0, '비키면 피해 0');
  assert.ok(run(false) >= DUELIST.lungeDmg * 0.9, '선 위면 돌진 피해');
});

test('돌진 뒤 휘청이는 동안 받는 피해가 1.5배다', () => {
  const { s, rng } = duelRun();
  const d = duelist(s);
  d.duel.action = 'recover';
  d.duel.t = 0;
  d.duel.dur = 5;
  d.x = 0;
  d.z = 1;
  s.player.x = 0;
  s.player.z = 0;
  s.player.charge = 0.3; // 중베기(치명 고정 아님)
  const hp0 = d.hp;
  releaseCharge(s, rng);
  const dealt = hp0 - d.hp;
  // 중베기 1.55배 × 휘청 1.5배(치명 1.6배가 붙을 수도 있다)
  const base = s.player.atkDmg * 1.55 * DUELIST.exposedMult;
  assert.ok(Math.abs(dealt - base) < 0.01 || Math.abs(dealt - base * 1.6) < 0.01, `피해 ${dealt}`);
});

test('바람 방패: 탭·평타는 막히고, 차지 베기는 방패를 깨 무방비로 만든다', () => {
  const { s, rng } = duelRun();
  const d = duelist(s);
  d.duel.action = 'guard';
  d.duel.t = 0;
  d.duel.dur = DUELIST.guardTime;
  d.x = 0;
  d.z = 1;
  s.player.x = 0;
  s.player.z = 0;
  const hp0 = d.hp;
  releaseCharge(s, rng); // 탭
  const blocked = hp0 - d.hp;
  assert.ok(blocked > 0 && blocked <= s.player.atkDmg * 1.1 * 1.6 * DUELIST.guardMult + 0.01, `막힌 피해 ${blocked}`);
  assert.equal(d.duel.action, 'guard', '탭으로는 안 깨진다');

  drainEvents(s);
  s.player.charge = 0.7;
  releaseCharge(s, rng); // 강타
  assert.equal(d.duel.action, 'broken');
  assert.ok(drainEvents(s).some((e) => e.type === 'duel' && e.cue === 'guardBreak'));
});

test('바람 방패를 끝까지 못 깨면 반격 회오리가 온다', () => {
  const { s, rng } = duelRun();
  const d = duelist(s);
  holdFire(s);
  d.duel.action = 'guard';
  d.duel.t = 0;
  d.duel.dur = 0.05;
  d.x = 0;
  d.z = 1;
  s.player.x = 0;
  s.player.z = 0;
  s.player.invuln = 0;
  const hp0 = s.player.hp;
  let counter = false;
  for (let i = 0; i < 60; i++) {
    holdFire(s);
    stepRun(s, IDLE, DT, rng);
    if (drainEvents(s).some((e) => e.type === 'duel' && e.cue === 'counter')) counter = true;
  }
  assert.ok(counter, '반격 신호');
  assert.ok(hp0 - s.player.hp >= DUELIST.cycloneDmg * 0.9, '원 안에 있으면 회오리에 맞는다');
});

test('폭풍 각성: 체력 절반에서 무적 변신 → 이후 회오리에 칼바람 8발', () => {
  const { s, rng } = duelRun();
  const d = duelist(s);
  holdFire(s);
  d.duel.action = 'stalk';
  d.duel.t = 0;
  d.duel.dur = 0.5;
  d.hp = d.maxHp * 0.49;
  stepRun(s, IDLE, DT, rng);
  assert.equal(d.duel.action, 'awaken');
  assert.ok(drainEvents(s).some((e) => e.type === 'duel' && e.cue === 'awaken'));
  // 각성 중 무적
  const hpA = d.hp;
  s.player.x = d.x;
  s.player.z = d.z + 1;
  s.player.charge = 0.7;
  releaseCharge(s, rng);
  assert.equal(d.hp, hpA, '각성 중에는 피해 0');
  for (let i = 0; i < Math.ceil(DUELIST.awakenTime / DT) + 2; i++) {
    holdFire(s);
    stepRun(s, IDLE, DT, rng);
  }
  assert.ok(d.duel.awakened);
  // 회오리 예고 끝 → 칼바람
  d.duel.action = 'cycloneWind';
  d.duel.t = 0;
  d.duel.dur = 0.01;
  d.x = 0;
  d.z = 0;
  s.player.x = 0;
  s.player.z = 7; // 칼바람이 바로 플레이어에 닿아 사라지지 않게 멀리
  s.projectiles = [];
  holdFire(s);
  stepRun(s, IDLE, DT, rng);
  assert.equal(s.projectiles.filter((p) => p.owner === 'enemy').length, DUELIST.shardCount);
});

test('각성 뒤 돌진은 두 번 이어진다', () => {
  const { s, rng } = duelRun();
  const d = duelist(s);
  d.duel.awakened = true;
  d.duel.action = 'stalk';
  d.duel.t = 99;
  d.duel.dur = 0;
  d.duel.step = 0;
  d.x = 0;
  d.z = -4;
  s.player.x = 5;
  s.player.z = 3;
  s.player.invuln = 9999;
  let winds = 0;
  for (let i = 0; i < 120; i++) {
    holdFire(s);
    stepRun(s, IDLE, DT, rng);
    winds += drainEvents(s).filter((e) => e.type === 'duel' && e.cue === 'lungeWind').length;
    if (d.duel.action === 'recover') break;
  }
  assert.equal(winds, 2);
});

test('결투 승리: 체력을 회복하고 보상 문장을 고르면 드래곤전이 시작된다', () => {
  const { s, rng } = duelRun();
  const d = duelist(s);
  d.duel.action = 'stalk';
  d.duel.awakened = true;
  d.hp = 1;
  d.x = 0;
  d.z = 1;
  s.player.x = 0;
  s.player.z = 0;
  s.player.hp = 40;
  s.player.atkTimer = 0;
  stepRun(s, IDLE, DT, rng);
  assert.equal(s.phase, 'levelup');
  assert.equal(s.pendingCards.length, 3);
  assert.ok(Math.abs(s.player.hp - (40 + s.player.maxHp * DUELIST.winHeal)) < 6, `회복 후 체력 ${s.player.hp}`);
  assert.equal(s.enemies.length, 0);
  chooseCard(s, 0, rng);
  assert.equal(s.phase, 'playing');
  assert.equal(s.stage, 'boss');
  assert.ok(s.enemies.some((e) => e.kind === 'boss'));
});
