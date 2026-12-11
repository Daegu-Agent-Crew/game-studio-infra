/** 스카이블레이드(Skyblade) — 한 손가락 세로 아레나 액션 (1단계 플레이어블 1방)
 *  core 계층: three·DOM 없음. 고정 1/60s, 주입 rng, 판 규칙만.
 *  루프: 타이틀 → 3웨이브(+레벨업 카드) → 잿빛 검무사 결투(+카드) → 심연의 드래곤 보스 → 승리/패배 → 재시작 */
import type { Rng } from './rng';
import type { FeelTier } from './gameFeel';
import {
  createDuelState,
  duelDamageScale,
  duelKnockScale,
  duelOnHit,
  stepDuelist,
  DUELIST,
  type DuelCue,
  type DuelHost,
  type DuelState,
  type HitSource,
} from './duelist.ts';

export type Phase = 'title' | 'playing' | 'levelup' | 'won' | 'lost';
export type EnemyKind = 'melee' | 'ranged' | 'elite' | 'ranger' | 'duelist' | 'boss';

export const ARENA_RADIUS = 8.6;
export const PLAYER_RADIUS = 0.45;
/** 탭 베기 대기 = 공격 간격 × 이 비율. 공속 문장을 고르면 탭도 함께 빨라진다. */
export const TAP_COOLDOWN_RATIO = 0.6;
/** 보스가 불러낸 졸개가 이만큼 살아 있으면 더 부르지 않는다(화면·드로우 상한 보호) */
export const BOSS_SUMMON_CAP = 6;
export const DUEL_LABEL = '결투 · 잿빛 검무사';
export const BOSS_LABEL = '최종 · 심연의 드래곤';

export interface Player {
  x: number;
  z: number;
  facing: number;
  hp: number;
  maxHp: number;
  speed: number;
  atkDmg: number;
  atkRadius: number;
  atkInterval: number;
  atkTimer: number;
  swing: number;
  swingTier: FeelTier | null;
  charge: number;
  chargeRate: number;
  invuln: number;
  hitFlash: number;
  /** 탭 베기 재사용 대기(초) — 연타로 공격이 무제한 나가지 않게 */
  tapCd: number;
  leech: number;
  guard: number;
  bolt: boolean;
  moving: boolean;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  dmg: number;
  atkTimer: number;
  hitFlash: number;
  moving: boolean;
  atkAnim: number;
  knockX: number;
  knockZ: number;
  facing: number;
  spawn: number;
  phase: number;
  summonTimer: number;
  /** 잿빛 검무사 전용 행동 상태(core/duelist.ts) */
  duel?: DuelState;
}

export interface Projectile {
  id: number;
  owner: 'enemy' | 'player';
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  dmg: number;
  radius: number;
  pierce: number;
  active: boolean;
}

export interface CardDef {
  id: string;
  title: string;
  desc: string;
  icon: string;
}

export type GameEvent =
  | { type: 'hit'; tier: FeelTier; x: number; z: number; y: number }
  | { type: 'damage'; x: number; z: number; amount: number; crit: boolean }
  | { type: 'playerHurt'; amount: number }
  | { type: 'kill'; kind: EnemyKind }
  | { type: 'wave'; index: number; label: string }
  | { type: 'levelup'; cards: CardDef[] }
  | { type: 'phase'; phase: Phase }
  | { type: 'card'; id: string; title: string }
  | { type: 'boss'; active: boolean }
  | { type: 'duel'; cue: DuelCue };

export interface RunState {
  phase: Phase;
  tick: number;
  time: number;
  wave: number;
  waveLabel: string;
  stage: 'waves' | 'duel' | 'boss' | 'done';
  queue: EnemyKind[];
  spawnTimer: number;
  spawnInterval: number;
  bossActive: boolean;
  player: Player;
  enemies: Enemy[];
  projectiles: Projectile[];
  pendingCards: CardDef[];
  ownedCards: CardDef[];
  kills: number;
  hits: number;
  events: GameEvent[];
  nextId: number;
}

interface EnemyStat {
  hp: number;
  speed: number;
  radius: number;
  dmg: number;
  atkInterval: number;
  keep?: number;
}

const ENEMY_STATS: Record<EnemyKind, EnemyStat> = {
  melee: { hp: 24, speed: 2.2, radius: 0.5, dmg: 6, atkInterval: 1.0 },
  ranged: { hp: 20, speed: 1.6, radius: 0.45, dmg: 5, atkInterval: 2.0, keep: 5.6 },
  elite: { hp: 95, speed: 1.7, radius: 0.78, dmg: 11, atkInterval: 1.5 },
  ranger: { hp: 45, speed: 2.0, radius: 0.5, dmg: 7, atkInterval: 2.6, keep: 7.2 },
  duelist: { hp: DUELIST.hp, speed: DUELIST.stalkSpeed, radius: DUELIST.radius, dmg: DUELIST.lungeDmg, atkInterval: 1 },
  boss: { hp: 560, speed: 1.15, radius: 1.55, dmg: 12, atkInterval: 1.9 },
};

interface WaveDef {
  label: string;
  spawns: Array<{ kind: EnemyKind; count: number }>;
  interval: number;
}

const WAVES: WaveDef[] = [
  { label: '웨이브 1 · 그림자 습격', spawns: [{ kind: 'melee', count: 5 }, { kind: 'ranged', count: 2 }], interval: 1.0 },
  { label: '웨이브 2 · 정예의 그림자', spawns: [{ kind: 'melee', count: 4 }, { kind: 'ranged', count: 3 }, { kind: 'elite', count: 1 }], interval: 1.0 },
  {
    label: '웨이브 3 · 심연의 사냥꾼',
    spawns: [{ kind: 'melee', count: 4 }, { kind: 'ranged', count: 2 }, { kind: 'ranger', count: 1 }, { kind: 'elite', count: 1 }],
    interval: 1.15,
  },
];

export const CARDS: CardDef[] = [
  { id: 'dmg', title: '광폭한 칼날', desc: '공격력 +30%', icon: '⚔' },
  { id: 'spd', title: '전투 리듬', desc: '공격 속도 +20%', icon: '⏱' },
  { id: 'move', title: '바람의 걸음', desc: '이동 속도 +15%', icon: '💨' },
  { id: 'hp', title: '생명의 문장', desc: '최대 체력 +25 · 즉시 회복', icon: '❤' },
  { id: 'range', title: '넓은 회전', desc: '공격 범위 +0.35', icon: '🌀' },
  { id: 'charge', title: '충전 가속', desc: '차지 속도 +50%', icon: '⚡' },
  { id: 'leech', title: '흡혈의 문장', desc: '명중 피해의 6% 회복', icon: '🩸' },
  { id: 'bolt', title: '반격의 파동', desc: '평타마다 전방 파동(피해 50%)', icon: '✨' },
  { id: 'guard', title: '수호의 문장', desc: '받는 피해 -20%', icon: '🛡' },
];

export interface PlayerInput {
  moveX: number;
  moveZ: number;
  charging: boolean;
  chargeRatio: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function makePlayer(): Player {
  return {
    x: 0,
    z: 0,
    facing: 0,
    hp: 120,
    maxHp: 120,
    speed: 4.6,
    atkDmg: 14,
    atkRadius: 2.8,
    atkInterval: 0.5,
    atkTimer: 0,
    swing: 0,
    swingTier: null,
    charge: 0,
    chargeRate: 0.85,
    invuln: 0.8,
    hitFlash: 0,
    tapCd: 0,
    leech: 0,
    guard: 0,
    bolt: false,
    moving: false,
  };
}

export function createRun(): RunState {
  return {
    phase: 'title',
    tick: 0,
    time: 0,
    wave: 0,
    waveLabel: '',
    stage: 'waves',
    queue: [],
    spawnTimer: 0,
    spawnInterval: 1,
    bossActive: false,
    player: makePlayer(),
    enemies: [],
    projectiles: [],
    pendingCards: [],
    ownedCards: [],
    kills: 0,
    hits: 0,
    events: [],
    nextId: 1,
  };
}

function beginWave(s: RunState, rng: Rng): void {
  const def = WAVES[s.wave - 1];
  s.waveLabel = def.label;
  s.queue = [];
  for (const group of def.spawns) {
    for (let i = 0; i < group.count; i++) s.queue.push(group.kind);
  }
  // 스폰 순서를 시드 rng로 섞는다(같은 시드 → 같은 웨이브)
  for (let i = s.queue.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    const tmp = s.queue[i];
    s.queue[i] = s.queue[j];
    s.queue[j] = tmp;
  }
  s.spawnInterval = def.interval;
  s.spawnTimer = 0.4;
  s.events.push({ type: 'wave', index: s.wave, label: def.label });
}

export function startRun(s: RunState, rng: Rng): void {
  const fresh = createRun();
  Object.assign(s, fresh);
  s.phase = 'playing';
  s.wave = 1;
  s.stage = 'waves';
  beginWave(s, rng);
  s.events.push({ type: 'phase', phase: 'playing' });
}

function spawnEnemy(s: RunState, kind: EnemyKind, rng: Rng, at?: { x: number; z: number }): void {
  const stat = ENEMY_STATS[kind];
  const scale = kind === 'boss' || kind === 'duelist' ? 1 : 1 + (s.wave - 1) * 0.12;
  let x = at?.x ?? 0;
  let z = at?.z ?? 0;
  if (!at) {
    const angle = rng.next() * Math.PI * 2;
    const r = ARENA_RADIUS - 1.1;
    x = Math.cos(angle) * r;
    z = Math.sin(angle) * r;
  }
  s.enemies.push({
    id: s.nextId++,
    kind,
    x,
    z,
    hp: Math.round(stat.hp * scale),
    maxHp: Math.round(stat.hp * scale),
    speed: stat.speed,
    radius: stat.radius,
    dmg: stat.dmg,
    atkTimer: 0.8 + rng.next() * 0.8,
    hitFlash: 0,
    moving: false,
    atkAnim: 0,
    knockX: 0,
    knockZ: 0,
    facing: 0,
    spawn: 0,
    phase: rng.next() * Math.PI * 2,
    summonTimer: 9,
    duel: kind === 'duelist' ? createDuelState() : undefined,
  });
}

function addHit(s: RunState, tier: FeelTier, x: number, z: number, y = 1.2): void {
  s.events.push({ type: 'hit', tier, x, z, y });
}

function damageEnemy(s: RunState, e: Enemy, rawDmg: number, crit: boolean, source: HitSource): void {
  // 잿빛 검무사 — 등장·각성 중 무적, 바람 방패는 평타를 막고 차지 베기에 깨진다, 빈틈엔 더 아프다
  const scale = e.duel ? duelDamageScale(e.duel, source) : 1;
  if (scale <= 0) return;
  const dmg = rawDmg * scale;
  e.hp -= dmg;
  e.hitFlash = 0.16;
  s.hits += 1;
  if (s.player.leech > 0) {
    s.player.hp = Math.min(s.player.maxHp, s.player.hp + dmg * s.player.leech);
  }
  s.events.push({ type: 'damage', x: e.x, z: e.z, amount: Math.round(dmg), crit });
  if (e.hp <= 0) {
    s.kills += 1;
    s.events.push({ type: 'kill', kind: e.kind });
    if (e.kind === 'boss' || e.kind === 'duelist') addHit(s, 'critical', e.x, e.z, 2.0);
  } else if (e.duel) {
    duelOnHit(e.duel, source, { cue: (cue) => s.events.push({ type: 'duel', cue }) });
  }
}

function playerSlash(s: RunState, mode: 'auto' | 'tap' | 'medium' | 'critical', rng: Rng): void {
  const p = s.player;
  const mult = mode === 'critical' ? 1.7 + p.charge * 2.2 : mode === 'medium' ? 1.55 : mode === 'tap' ? 1.1 : 1;
  const radius = mode === 'critical' ? p.atkRadius * 1.85 : mode === 'medium' ? p.atkRadius * 1.25 : p.atkRadius;
  let hitCount = 0;
  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    const dist = Math.hypot(e.x - p.x, e.z - p.z);
    if (dist > radius + e.radius) continue;
    const crit = rng.next() < 0.12 || mode === 'critical';
    const dmg = p.atkDmg * mult * (crit ? 1.6 : 1);
    damageEnemy(s, e, dmg, crit, mode);
    hitCount += 1;
    const nx = (e.x - p.x) / Math.max(0.2, dist);
    const nz = (e.z - p.z) / Math.max(0.2, dist);
    const push = (mode === 'critical' ? 5.2 : mode === 'medium' ? 3.0 : 1.8) * (e.duel ? duelKnockScale(e.duel) : 1);
    e.knockX += nx * push;
    e.knockZ += nz * push;
  }

  let tier: FeelTier = 'small';
  if (mode === 'critical') tier = 'critical';
  else if (mode === 'medium' || hitCount >= 3) tier = 'medium';
  // 자동 베기가 허공을 가르면 흔들림·플래시·효과음을 내지 않는다 — 0.5초마다 화면이 번쩍이지 않게
  // (docs/game-feel-craft.md: Small 연타에도 카메라가 계속 떨리지 않아야 한다). 베기 궤적은 그대로 보인다.
  if (mode !== 'auto' || hitCount > 0) addHit(s, tier, p.x, p.z, 1.15);

  p.swing = mode === 'critical' ? 0.45 : 0.24;
  p.swingTier = tier;

  // 반격의 파동 카드 — 평타에 전방 파동
  if (p.bolt && mode !== 'critical') {
    const dirX = Math.sin(p.facing);
    const dirZ = Math.cos(p.facing);
    s.projectiles.push({
      id: s.nextId++,
      owner: 'player',
      x: p.x + dirX * 0.7,
      z: p.z + dirZ * 0.7,
      vx: dirX * 12,
      vz: dirZ * 12,
      life: 0.9,
      dmg: p.atkDmg * 0.5,
      radius: 0.5,
      pierce: 2,
      active: true,
    });
  }
}

/** 차지 해제 — 손가락을 떼는 순간. main이 호출한다. */
export function releaseCharge(s: RunState, rng: Rng): void {
  if (s.phase !== 'playing') return;
  const p = s.player;
  const charge = p.charge;
  p.charge = 0;
  if (charge >= 0.18) {
    p.atkTimer = Math.min(p.atkTimer, p.atkInterval * 0.35);
    playerSlash(s, charge >= 0.62 ? 'critical' : 'medium', rng);
    return;
  }
  // 탭 베기 — 대기 중이면 무시한다. 탭은 다음 자동 베기를 당겨 쓰는 것이라 자동 타이머를 새로 건다.
  if (p.tapCd > 0) return;
  p.tapCd = p.atkInterval * TAP_COOLDOWN_RATIO;
  p.atkTimer = p.atkInterval;
  playerSlash(s, 'tap', rng);
}

function hurtPlayer(s: RunState, dmg: number): void {
  const p = s.player;
  if (p.invuln > 0 || s.phase !== 'playing') return;
  const taken = Math.max(1, Math.round(dmg * (1 - p.guard)));
  p.hp -= taken;
  p.invuln = 0.7;
  p.hitFlash = 0.25;
  s.events.push({ type: 'playerHurt', amount: taken });
  if (p.hp <= 0) {
    p.hp = 0;
    s.phase = 'lost';
    s.stage = 'done';
    s.events.push({ type: 'phase', phase: 'lost' });
  }
}

function fireEnemyShot(s: RunState, e: Enemy, speed: number, spread = 0, dmgScale = 1, angle?: number): void {
  const p = s.player;
  const dx = p.x - e.x;
  const dz = p.z - e.z;
  const base = (angle ?? Math.atan2(dx, dz)) + spread;
  const sp = speed;
  s.projectiles.push({
    id: s.nextId++,
    owner: 'enemy',
    x: e.x + Math.sin(base) * (e.radius + 0.3),
    z: e.z + Math.cos(base) * (e.radius + 0.3),
    vx: Math.sin(base) * sp,
    vz: Math.cos(base) * sp,
    life: 3.2,
    dmg: e.dmg * dmgScale,
    radius: 0.42,
    pierce: 0,
    active: true,
  });
}

function duelHost(s: RunState, e: Enemy): DuelHost {
  return {
    px: s.player.x,
    pz: s.player.z,
    playerRadius: PLAYER_RADIUS,
    arenaRadius: ARENA_RADIUS,
    hurt: (dmg) => hurtPlayer(s, dmg),
    shot: (angle, speed, dmgScale) => fireEnemyShot(s, e, speed, 0, dmgScale, angle),
    hit: (tier, x, z, y) => addHit(s, tier, x, z, y),
    cue: (cue) => s.events.push({ type: 'duel', cue }),
  };
}

function clampToArena(e: Enemy): void {
  const distFromCenter = Math.hypot(e.x, e.z);
  const limit = ARENA_RADIUS - e.radius;
  if (distFromCenter > limit) {
    e.x = (e.x / distFromCenter) * limit;
    e.z = (e.z / distFromCenter) * limit;
  }
}

function updateEnemies(s: RunState, dt: number, rng: Rng): void {
  const p = s.player;

  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.atkAnim > 0) e.atkAnim = Math.max(0, e.atkAnim - dt);
    if (e.spawn < 1) e.spawn = Math.min(1, e.spawn + dt * 3);
    e.atkTimer -= dt;

    if (e.duel) {
      stepDuelist(e, e.duel, dt, rng, duelHost(s, e));
      e.x += e.knockX * dt;
      e.z += e.knockZ * dt;
      e.knockX *= 1 - Math.min(1, dt * 8);
      e.knockZ *= 1 - Math.min(1, dt * 8);
      clampToArena(e);
      continue;
    }

    const dx = p.x - e.x;
    const dz = p.z - e.z;
    const dist = Math.max(0.001, Math.hypot(dx, dz));
    e.facing = Math.atan2(dx, dz);
    const keep = ENEMY_STATS[e.kind].keep ?? 0;
    const contact = e.radius + PLAYER_RADIUS + 0.15;

    let moveX = 0;
    let moveZ = 0;
    const ranged = e.kind === 'ranged' || e.kind === 'ranger';

    if (ranged) {
      if (dist > keep + 0.6) {
        moveX = dx / dist;
        moveZ = dz / dist;
      } else if (dist < keep - 1.4) {
        moveX = -dx / dist;
        moveZ = -dz / dist;
      } else {
        // 옆으로 살짝 흔들며 사격 자세
        const side = e.phase + s.time * 0.6;
        moveX = Math.cos(side) * 0.45;
        moveZ = Math.sin(side) * 0.45;
      }
      if (e.atkTimer <= 0 && dist < 13) {
        e.atkTimer = ENEMY_STATS[e.kind].atkInterval * (0.9 + rng.next() * 0.25);
        e.atkAnim = 0.35;
        fireEnemyShot(s, e, e.kind === 'ranger' ? 10.5 : 8.2);
      }
    } else if (e.kind === 'boss') {
      const enraged = e.hp < e.maxHp * 0.35;
      const speed = e.speed * (enraged ? 1.45 : 1);
      if (dist > contact + 0.4) {
        moveX = (dx / dist) * speed;
        moveZ = (dz / dist) * speed;
      }
      if (e.atkTimer <= 0) {
        const breathCd = enraged ? 3.1 : 4.4;
        e.atkTimer = breathCd;
        e.atkAnim = 0.7;
        // 심연의 숨결 — 5발 부채꼴
        for (let i = -2; i <= 2; i++) {
          fireEnemyShot(s, e, 9.2, i * 0.16, 0.85);
        }
        addHit(s, 'medium', e.x, e.z, 1.6);
      }
      e.summonTimer -= dt;
      if (e.summonTimer <= 0) {
        e.summonTimer = 9;
        const alive = s.enemies.filter((o) => o.kind !== 'boss' && o.hp > 0).length;
        const room = Math.max(0, Math.min(2, BOSS_SUMMON_CAP - alive));
        for (let i = 0; i < room; i++) {
          const angle = rng.next() * Math.PI * 2;
          spawnEnemy(s, 'melee', rng, { x: e.x + Math.cos(angle) * 1.9, z: e.z + Math.sin(angle) * 1.9 });
        }
        addHit(s, 'small', e.x, e.z, 1.6);
      }
    } else {
      if (dist > contact) {
        moveX = (dx / dist) * e.speed;
        moveZ = (dz / dist) * e.speed;
      }
      if (dist < contact + 0.35 && e.atkTimer <= 0) {
        e.atkTimer = ENEMY_STATS[e.kind].atkInterval;
        e.atkAnim = 0.3;
        hurtPlayer(s, e.dmg);
        addHit(s, 'medium', p.x, p.z, 1.0);
      }
    }

    e.moving = moveX !== 0 || moveZ !== 0;
    e.x += (moveX + e.knockX) * dt;
    e.z += (moveZ + e.knockZ) * dt;
    e.knockX *= 1 - Math.min(1, dt * 8);
    e.knockZ *= 1 - Math.min(1, dt * 8);

    // 다른 적과 겹치지 않게 밀어낸다
    for (const o of s.enemies) {
      if (o === e || o.hp <= 0 || o.kind === 'boss' || e.kind === 'boss') continue;
      const ox = e.x - o.x;
      const oz = e.z - o.z;
      const od = Math.hypot(ox, oz);
      const minD = e.radius + o.radius;
      if (od > 0.0001 && od < minD) {
        const push = (minD - od) * 0.5;
        e.x += (ox / od) * push;
        e.z += (oz / od) * push;
      }
    }

    clampToArena(e);
  }

  s.enemies = s.enemies.filter((e) => e.hp > 0);
}

function updateProjectiles(s: RunState, dt: number): void {
  const p = s.player;
  for (const pr of s.projectiles) {
    if (!pr.active) continue;
    pr.x += pr.vx * dt;
    pr.z += pr.vz * dt;
    pr.life -= dt;
    if (pr.life <= 0 || Math.hypot(pr.x, pr.z) > ARENA_RADIUS + 2) pr.active = false;
    if (!pr.active) continue;

    if (pr.owner === 'enemy') {
      if (Math.hypot(pr.x - p.x, pr.z - p.z) < pr.radius + PLAYER_RADIUS) {
        pr.active = false;
        hurtPlayer(s, pr.dmg);
      }
    } else {
      for (const e of s.enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(pr.x - e.x, pr.z - e.z) < pr.radius + e.radius) {
          damageEnemy(s, e, pr.dmg, false, 'bolt');
          pr.pierce -= 1;
          if (pr.pierce <= 0) {
            pr.active = false;
            break;
          }
        }
      }
    }
  }
  s.projectiles = s.projectiles.filter((pr) => pr.active);
}

function stepPlayer(s: RunState, input: PlayerInput, dt: number): void {
  const p = s.player;
  const len = Math.hypot(input.moveX, input.moveZ);
  const nx = len > 1 ? input.moveX / len : input.moveX;
  const nz = len > 1 ? input.moveZ / len : input.moveZ;
  p.moving = len > 0.08 && !input.charging;

  if (!input.charging) {
    p.x += nx * p.speed * dt;
    p.z += nz * p.speed * dt;
    if (len > 0.08) p.facing = Math.atan2(nx, nz);
    p.charge = 0;
  } else {
    p.charge = clamp(p.charge + p.chargeRate * dt, 0, 1);
  }

  const dist = Math.hypot(p.x, p.z);
  const limit = ARENA_RADIUS - PLAYER_RADIUS;
  if (dist > limit) {
    p.x = (p.x / dist) * limit;
    p.z = (p.z / dist) * limit;
  }
  if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
  if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
  if (p.tapCd > 0) p.tapCd = Math.max(0, p.tapCd - dt);
  if (p.swing > 0) p.swing = Math.max(0, p.swing - dt);
}

export function stepRun(s: RunState, input: PlayerInput, dt: number, rng: Rng): void {
  s.tick += 1;
  if (s.phase !== 'playing') return;
  s.time += dt;
  const p = s.player;

  stepPlayer(s, input, dt);

  p.atkTimer -= dt;
  if (p.atkTimer <= 0) {
    p.atkTimer = p.atkInterval;
    playerSlash(s, 'auto', rng);
  }

  updateEnemies(s, dt, rng);
  updateProjectiles(s, dt);

  // 웨이브 진행
  if (s.stage === 'waves') {
    if (s.queue.length > 0) {
      s.spawnTimer -= dt;
      if (s.spawnTimer <= 0) {
        s.spawnTimer = s.spawnInterval;
        const kind = s.queue.shift();
        if (kind) spawnEnemy(s, kind, rng);
      }
    } else if (s.enemies.length === 0) {
      if (s.wave < WAVES.length) {
        openLevelup(s, rng);
      } else {
        startDuel(s, rng);
      }
    }
  } else if (s.stage === 'duel' && s.phase === 'playing' && !s.enemies.some((e) => e.kind === 'duelist')) {
    // 결투 승리 — 남은 칼바람을 치우고, 숨을 고른 뒤(체력 회복) 보상 문장 1장을 골라 드래곤으로 간다
    s.enemies = [];
    s.projectiles = [];
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * DUELIST.winHeal);
    s.events.push({ type: 'duel', cue: 'down' });
    openLevelup(s, rng);
  } else if (s.stage === 'boss' && s.bossActive && !s.enemies.some((e) => e.kind === 'boss')) {
    // 보스가 쓰러지면 남은 졸개·탄도 함께 사라진다 — 승리 직후 졸개 사냥을 강요하지 않는다
    s.enemies = [];
    s.projectiles = [];
    s.bossActive = false;
    s.stage = 'done';
    s.phase = 'won';
    s.events.push({ type: 'boss', active: false });
    s.events.push({ type: 'phase', phase: 'won' });
  }
}

function openLevelup(s: RunState, rng: Rng): void {
  s.phase = 'levelup';
  s.pendingCards = drawCards(s, rng, 3);
  s.events.push({ type: 'levelup', cards: s.pendingCards });
}

function startDuel(s: RunState, rng: Rng): void {
  s.stage = 'duel';
  s.waveLabel = DUEL_LABEL;
  s.queue = [];
  spawnEnemy(s, 'duelist', rng, { x: 0, z: -ARENA_RADIUS * 0.5 });
  s.events.push({ type: 'duel', cue: 'enter' });
}

function startBoss(s: RunState, rng: Rng): void {
  s.stage = 'boss';
  s.bossActive = true;
  s.waveLabel = BOSS_LABEL;
  spawnEnemy(s, 'boss', rng, { x: 0, z: -ARENA_RADIUS * 0.55 });
  s.events.push({ type: 'boss', active: true });
}

function drawCards(s: RunState, rng: Rng, count: number): CardDef[] {
  const pool = CARDS.filter((c) => !(c.id === 'bolt' && s.player.bolt) && !(c.id === 'leech' && s.player.leech >= 0.18));
  const picked: CardDef[] = [];
  const used = new Set<number>();
  while (picked.length < count && used.size < pool.length) {
    const idx = rng.int(pool.length);
    if (used.has(idx)) continue;
    used.add(idx);
    picked.push(pool[idx]);
  }
  return picked;
}

export function chooseCard(s: RunState, index: number, rng: Rng): void {
  if (s.phase !== 'levelup') return;
  const card = s.pendingCards[index];
  if (!card) return;
  applyCard(s, card.id);
  s.ownedCards.push(card);
  s.pendingCards = [];
  s.events.push({ type: 'card', id: card.id, title: card.title });
  s.phase = 'playing';
  if (s.stage === 'duel') {
    // 결투 보상 문장 → 최종 보스
    startBoss(s, rng);
  } else {
    s.wave += 1;
    beginWave(s, rng);
  }
  s.events.push({ type: 'phase', phase: 'playing' });
}

function applyCard(s: RunState, id: string): void {
  const p = s.player;
  switch (id) {
    case 'dmg':
      p.atkDmg *= 1.3;
      break;
    case 'spd':
      p.atkInterval = Math.max(0.2, p.atkInterval * 0.8);
      break;
    case 'move':
      p.speed *= 1.15;
      break;
    case 'hp':
      p.maxHp += 25;
      p.hp = Math.min(p.maxHp, p.hp + 25);
      break;
    case 'range':
      p.atkRadius += 0.35;
      break;
    case 'charge':
      p.chargeRate *= 1.5;
      break;
    case 'leech':
      p.leech = Math.min(0.24, p.leech + 0.06);
      break;
    case 'bolt':
      p.bolt = true;
      break;
    case 'guard':
      p.guard = Math.min(0.6, p.guard + 0.2);
      break;
  }
}

/** QA 전용 — ci/DEV 빌드에서만 노출(main). 보스 화면을 바로 확인하기 위한 점프. */
export function debugJumpToBoss(s: RunState, rng: Rng): void {
  if (s.phase !== 'playing' && s.phase !== 'levelup') return;
  s.phase = 'playing';
  s.pendingCards = [];
  s.wave = WAVES.length;
  s.queue = [];
  s.enemies = [];
  s.projectiles = [];
  s.time = Math.max(s.time, 40);
  startBoss(s, rng);
  s.events.push({ type: 'phase', phase: 'playing' });
}

/** QA 전용 — ci/DEV 빌드에서만 노출(main). 잿빛 검무사 결투를 바로 확인하기 위한 점프. */
export function debugJumpToDuel(s: RunState, rng: Rng): void {
  if (s.phase !== 'playing' && s.phase !== 'levelup') return;
  s.phase = 'playing';
  s.pendingCards = [];
  s.wave = WAVES.length;
  s.queue = [];
  s.enemies = [];
  s.projectiles = [];
  s.time = Math.max(s.time, 30);
  startDuel(s, rng);
  s.events.push({ type: 'phase', phase: 'playing' });
}

export function drainEvents(s: RunState): GameEvent[] {
  const out = s.events;
  s.events = [];
  return out;
}
