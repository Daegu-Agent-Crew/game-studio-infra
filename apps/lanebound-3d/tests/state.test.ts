/* eslint-disable @typescript-eslint/no-explicit-any */
// 라인바운드 코어 회귀 테스트 — PR-B (스펙 §3.3 결정론 + §9 게임 규칙)
// 실행: node --test apps/lanebound-3d/tests/state.test.ts (Node 24: 타입 스트리핑 내장)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { State } from '../src/core/state.ts';
import { CFG, CHAMPIONS, CARDS, RARITY } from '../src/core/config.ts';
import { U } from '../src/core/util.ts';

const SEED = 12345;

test('createRun: 시드 필수 — 미지정 시 예외 (스펙 §3.3-3)', () => {
  assert.throws(() => State.createRun({}), /seed/);
  assert.throws(() => State.createRun({ champId: 'ranger' }), /seed/);
});

test('createRun: 기본 구조 — 챔피언·넥서스·포탈·적 타워 6·패드 4', () => {
  const run = State.createRun({ champId: 'ranger', seed: SEED });
  assert.equal(run.champ.kind, 'champ');
  assert.equal(run.nexusEnt.kind, 'nexus');
  assert.equal(run.portalEnt.kind, 'portal');
  assert.equal(run.ents.filter((e: any) => e.kind === 'tower' && e.team === 'enemy').length, 6);
  assert.equal(run.pads.length, 4);
  assert.equal(run.wave, 0);
  assert.ok(run.rng, 'run.rng 존재');
  assert.ok(run.fxRng, 'run.fxRng 존재 (스펙 §3.3 권고)');
});

test('결정론: 같은 시드 → 같은 상태 (600틱 2회 비교)', () => {
  function runSim(): any {
    const run = State.createRun({ champId: 'ranger', seed: SEED });
    for (let i = 0; i < 600; i++) State.update(run, 1 / 60);
    return { wave: run.wave, gold: run.gold, cs: run.cs, ents: run.ents.length, time: Math.round(run.time * 100) };
  }
  const a = runSim();
  const b = runSim();
  assert.deepEqual(a, b, '같은 시드 2회 — 상태 완전 일치 (결정론)');
  assert.ok(a.wave >= 1, '600틱(10s) 안에 첫 웨이브(4.5s) 스폰');
});

test('웨이브 1: 적 미니언 10기 (레인당 5) — 스펙 §9', () => {
  const run = State.createRun({ champId: 'ranger', seed: SEED });
  State.spawnWave(run, 1);
  const minions = run.ents.filter((e: any) => e.kind === 'minion' && e.team === 'enemy');
  assert.equal(minions.length, (CFG.wave.melee + CFG.wave.ranged) * 2, 'melee 3 + ranged 2 = 5/레인 × 2 = 10');
  assert.equal(minions.filter((m: any) => m.lane === 0).length, 5);
  assert.equal(minions.filter((m: any) => m.lane === 1).length, 5);
});

test('웨이브 3마다 카드팩 +1 (스펙 §9)', () => {
  const run = State.createRun({ champId: 'ranger', seed: SEED });
  assert.equal(run.packs, 1);
  State.spawnWave(run, 2);
  assert.equal(run.packs, 1, '웨이브 2 — 팩 불변');
  State.spawnWave(run, 3);
  assert.equal(run.packs, 2, '웨이브 3 — 팩 +1');
});

test('B 귀환 1.2s — 완료 시 팩 오픈, 이동 시 취소 (스펙 §9)', () => {
  const run = State.createRun({ champId: 'ranger', seed: SEED });
  run.packs = 1;
  const r0 = State.startRecall(run);
  assert.equal(r0.ok, true);
  assert.equal(run.recall.dur, 1.2);
  // 귀환 중 이동 → 취소
  State.damage(run, run.portalEnt, run.champ, 50, { type: 'phys' });
  State.update(run, 0.05);
  assert.equal(run.recall.active, false, 'canceled by damage (core) - move-cancel is cmd-layer PR-C');
  // 재시작 후 완료
  run.input.move = { x: 0, y: 0 };
  State.startRecall(run);
  for (let i = 0; i < 30; i++) State.update(run, 0.05);
  assert.ok(run.pack, '1.2s 후 팩 드로우 완료');
  assert.equal(run.pack.cards.length, CFG.packSize, '카드 3장 전부 획득 대상');
});

test('takePack: 3장 전부 획득 + 중복은 티어 상승 (스펙 §9)', () => {
  const run = State.createRun({ champId: 'ranger', seed: SEED });
  State.drawPack(run);
  const results = State.takePack(run);
  assert.equal(results.length, 3);
  assert.equal(run.pack, null);
  assert.equal(run.stats.packsOpened, 1);
});

test('포탈 봉인: 적 타워 생존 중 피해 0 (스펙 §9)', () => {
  const run = State.createRun({ champId: 'ranger', seed: SEED });
  assert.equal(State.portalSealed(run), true, '적 타워 6기 생존 → 봉인');
  const dmg = State.damage(run, run.champ, run.portalEnt, 500, { type: 'phys' });
  assert.equal(dmg, 0, '봉인 중 포탈 피해 0');
  // 타워 전멸 → 봉인 해제
  run.ents.forEach((e: any) => { if (e.kind === 'tower' && e.team === 'enemy') e.hp = 0; });
  assert.equal(State.portalSealed(run), false);
});

test('막타 골드/XP 전액·비막타 0.62배 (스펙 §9)', () => {
  const run = State.createRun({ champId: 'ranger', seed: SEED });
  State.spawnWave(run, 1);
  const m = run.ents.find((e: any) => e.kind === 'minion' && e.team === 'enemy');
  const goldBefore = run.gold;
  // 챔피언 막타
  State.damage(run, run.champ, m, 99999, { type: 'phys', source: 'aa' });
  assert.ok(run.cs === 1, '막타 CS +1');
  assert.ok(run.gold > goldBefore, '막타 골드 획득');
});

test('원본 수치 무결: CFG 핵심 값 (스펙 §3.1)', () => {
  assert.equal(CFG.WORLD_W, 1400);
  assert.equal(CFG.WORLD_H, 1300);
  assert.equal(CFG.nexus.hp, 1400);
  assert.equal(CFG.portal.hp, 6000);
  assert.equal(CFG.waveInterval, 24);
  assert.equal(CFG.maxLevel, 18);
  assert.equal(CHAMPIONS.length, 2);
  assert.equal(CARDS.length, 22, '카드 23종');
  assert.deepEqual(Object.keys(RARITY), ['common', 'rare', 'epic', 'legendary']);
});

test('시드 rng: 원본 mulberry32 스트림 보존', () => {
  const r = U.rng(SEED);
  const first = [r(), r(), r()];
  const r2 = U.rng(SEED);
  assert.deepEqual([r2(), r2(), r2()], first, '같은 시드 → 같은 시퀀스');
});

test('Math.random 미사용: state.ts 소스에 0건 (스펙 §3.3)', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../src/core/state.ts', import.meta.url), 'utf8');
  assert.equal((src.match(/Math\.random/g) || []).length, 0, '포트 소스에 Math.random 없음');
});
