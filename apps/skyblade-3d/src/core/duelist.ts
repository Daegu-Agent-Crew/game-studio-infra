/** 잿빛 검무사(Ashen Blade-Dancer) — 웨이브 3 뒤 1:1 결투로 나오는 중간 보스.
 *  core 계층: three·DOM 없음. 판 규칙(game.ts)이 호스트 함수를 넘겨 주고, 여기서는 행동 상태 기계만 돈다.
 *
 *  패턴(추적 → 기술 → 추적 …)
 *  - 돌진 베기: 바닥에 선을 예고한 뒤 일직선으로 돌진. 끝나면 1.1초 휘청(받는 피해 ×1.5) — 옆으로 피하고 반격.
 *  - 회오리: 발밑 원을 예고한 뒤 원 안을 벤다 — 원 밖으로 나간다.
 *  - 바람 방패: 3초간 평타·탭·파동 피해를 ×0.15로 막는다. 차지 베기(중·강)로만 깨지고, 깨지면 2초 무방비(×1.5).
 *    끝까지 못 깨면 짧은 예고 뒤 반격 회오리.
 *  - 폭풍 각성(체력 50%): 1.1초 무적 변신 → 예고가 짧아지고, 돌진이 두 번 이어지며, 회오리 뒤 칼바람 8발이 퍼진다. */
import type { Rng } from './rng';
import type { FeelTier } from './gameFeel';

export type DuelAction =
  | 'enter'
  | 'stalk'
  | 'lungeWind'
  | 'lunge'
  | 'recover'
  | 'cycloneWind'
  | 'cyclone'
  | 'guard'
  | 'broken'
  | 'awaken';

/** HUD·사운드용 신호 — main이 배너·경고음으로 바꾼다 */
export type DuelCue = 'enter' | 'lungeWind' | 'cycloneWind' | 'guard' | 'guardBreak' | 'counter' | 'awaken' | 'down';

/** 피해 출처 — 바람 방패는 차지 베기(medium·critical)만 깬다 */
export type HitSource = 'auto' | 'tap' | 'medium' | 'critical' | 'bolt';

export interface DuelState {
  action: DuelAction;
  /** 현재 행동 경과(초) */
  t: number;
  /** 현재 행동 길이(초) */
  dur: number;
  /** 돌진 방향(단위 벡터) — 예고 시작 순간 고정된다 */
  dirX: number;
  dirZ: number;
  /** 각성 후 이어지는 돌진 남은 횟수 */
  lungesLeft: number;
  /** 이번 돌진이 이미 플레이어를 맞혔는지(한 번 돌진에 한 번만 피해) */
  lungeHit: boolean;
  /** 이번 회오리가 방패 반격인지 */
  counter: boolean;
  awakened: boolean;
  /** 패턴 순번 */
  step: number;
}

/** 튜닝 지점 — README '튜닝 지점'과 같은 값 */
export const DUELIST = {
  hp: 320,
  radius: 0.62,
  stalkSpeed: 2.5,
  /** 이 거리 안에 들어오면 기술을 쓴다 */
  stalkRange: 4.2,
  enterTime: 1.0,

  lungeWind: 0.75,
  lungeWindAwake: 0.5,
  lungeChainWind: 0.42,
  lungeDist: 7.5,
  lungeSpeed: 20,
  /** 돌진 판정 여유 — 예고 띠의 반폭 = radius + lungePad */
  lungePad: 0.25,
  lungeDmg: 14,
  recover: 1.1,

  cycloneWind: 0.9,
  cycloneWindAwake: 0.65,
  counterWind: 0.5,
  cycloneRadius: 3.0,
  cycloneDmg: 12,
  cycloneRecover: 0.45,
  shardCount: 8,
  shardSpeed: 6.5,
  shardDmgScale: 0.45,

  guardTime: 3.0,
  guardMult: 0.15,
  broken: 2.0,
  exposedMult: 1.5,

  awakenAt: 0.5,
  awakenTime: 1.1,
  /** 각성 후 추적 속도 배율 */
  awakeSpeed: 1.2,
  /** 결투에 이기면 최대 체력의 이 비율만큼 회복 — 드래곤전 난이도를 예전과 비슷하게 유지 */
  winHeal: 0.3,
} as const;

const PATTERN: readonly DuelAction[] = ['lungeWind', 'cycloneWind', 'lungeWind', 'guard'];
const PATTERN_AWAKE: readonly DuelAction[] = ['lungeWind', 'guard', 'cycloneWind', 'lungeWind', 'cycloneWind'];

/** game.ts의 Enemy 중 검무사가 쓰는 필드만 */
export interface DuelBody {
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  radius: number;
  facing: number;
  moving: boolean;
  atkAnim: number;
}

/** 판 규칙이 넘겨 주는 호스트 — 플레이어 피해·탄·손맛·신호 */
export interface DuelHost {
  px: number;
  pz: number;
  playerRadius: number;
  arenaRadius: number;
  hurt(dmg: number): void;
  /** 검무사 위치에서 angle(atan2(dx,dz) 기준) 방향으로 탄 1발 */
  shot(angle: number, speed: number, dmgScale: number): void;
  hit(tier: FeelTier, x: number, z: number, y?: number): void;
  cue(cue: DuelCue): void;
}

export function createDuelState(): DuelState {
  return {
    action: 'enter',
    t: 0,
    dur: DUELIST.enterTime,
    dirX: 0,
    dirZ: 1,
    lungesLeft: 0,
    lungeHit: false,
    counter: false,
    awakened: false,
    step: 0,
  };
}

/** 받는 피해 배율 — 무적(등장·각성) 0, 방패 0.15, 빈틈(휘청·무방비) 1.5 */
export function duelDamageScale(d: DuelState, source: HitSource): number {
  if (d.action === 'enter' || d.action === 'awaken') return 0;
  if (d.action === 'guard') return source === 'medium' || source === 'critical' ? 1 : DUELIST.guardMult;
  if (d.action === 'recover' || d.action === 'broken') return DUELIST.exposedMult;
  return 1;
}

/** 차지 베기가 방패를 깼는지 — 피해를 준 직후 판 규칙이 부른다 */
export function duelOnHit(d: DuelState, source: HitSource, host: Pick<DuelHost, 'cue'>): void {
  if (d.action === 'guard' && (source === 'medium' || source === 'critical')) {
    begin(d, 'broken', DUELIST.broken);
    host.cue('guardBreak');
  }
}

/** 넉백을 얼마나 받는지 — 묵직한 결투자라 평소엔 20%, 돌진·방패·각성 중엔 밀리지 않는다 */
export function duelKnockScale(d: DuelState): number {
  if (d.action === 'lunge' || d.action === 'guard' || d.action === 'awaken' || d.action === 'enter') return 0;
  if (d.action === 'broken' || d.action === 'recover') return 0.45;
  return 0.2;
}

/** 지금 맞히면 더 아픈 상태인지(렌더의 금빛 고리) */
export function duelExposed(d: DuelState): boolean {
  return d.action === 'recover' || d.action === 'broken';
}

/** 예고 진행도 0..1 (예고가 아니면 -1) */
export function duelTelegraph(d: DuelState): number {
  if (d.action === 'lungeWind' || d.action === 'cycloneWind') return Math.min(1, d.t / Math.max(0.001, d.dur));
  return -1;
}

function begin(d: DuelState, action: DuelAction, dur: number): void {
  d.action = action;
  d.t = 0;
  d.dur = dur;
}

function aimAtPlayer(d: DuelState, e: DuelBody, host: DuelHost): void {
  const dx = host.px - e.x;
  const dz = host.pz - e.z;
  const len = Math.hypot(dx, dz);
  if (len > 0.001) {
    d.dirX = dx / len;
    d.dirZ = dz / len;
  }
  e.facing = Math.atan2(d.dirX, d.dirZ);
}

function startLungeWind(d: DuelState, e: DuelBody, host: DuelHost, chained: boolean): void {
  aimAtPlayer(d, e, host);
  const wind = chained ? DUELIST.lungeChainWind : d.awakened ? DUELIST.lungeWindAwake : DUELIST.lungeWind;
  begin(d, 'lungeWind', wind);
  d.lungeHit = false;
  host.cue('lungeWind');
}

function startCycloneWind(d: DuelState, host: DuelHost, counter: boolean): void {
  const wind = counter ? DUELIST.counterWind : d.awakened ? DUELIST.cycloneWindAwake : DUELIST.cycloneWind;
  begin(d, 'cycloneWind', wind);
  d.counter = counter;
  host.cue(counter ? 'counter' : 'cycloneWind');
}

function nextAttack(d: DuelState, e: DuelBody, host: DuelHost): void {
  const pattern = d.awakened ? PATTERN_AWAKE : PATTERN;
  const action = pattern[d.step % pattern.length];
  d.step += 1;
  if (action === 'lungeWind') {
    d.lungesLeft = d.awakened ? 1 : 0;
    startLungeWind(d, e, host, false);
  } else if (action === 'cycloneWind') {
    startCycloneWind(d, host, false);
  } else {
    begin(d, 'guard', DUELIST.guardTime);
    host.cue('guard');
  }
}

/** 1틱 — 이동·공격·상태 전이. 위치 클램프와 넉백은 판 규칙이 마저 한다. */
export function stepDuelist(e: DuelBody, d: DuelState, dt: number, rng: Rng, host: DuelHost): void {
  e.moving = false;

  // 체력 절반 — 무엇을 하던 중이든 폭풍 각성으로 끊는다(한 번만)
  if (!d.awakened && d.action !== 'awaken' && d.action !== 'enter' && e.hp <= e.maxHp * DUELIST.awakenAt) {
    begin(d, 'awaken', DUELIST.awakenTime);
    d.lungesLeft = 0;
    e.atkAnim = 0.6;
    host.cue('awaken');
    host.hit('medium', e.x, e.z, 1.6);
    return;
  }

  d.t += dt;
  const dx = host.px - e.x;
  const dz = host.pz - e.z;
  const dist = Math.max(0.001, Math.hypot(dx, dz));

  switch (d.action) {
    case 'enter':
      e.facing = Math.atan2(dx, dz);
      if (d.t >= d.dur) begin(d, 'stalk', 0.5 + rng.next() * 0.5);
      return;

    case 'stalk': {
      e.facing = Math.atan2(dx, dz);
      const speed = DUELIST.stalkSpeed * (d.awakened ? DUELIST.awakeSpeed : 1);
      if (dist > DUELIST.stalkRange) {
        e.x += (dx / dist) * speed * dt;
        e.z += (dz / dist) * speed * dt;
        e.moving = true;
      }
      // 최소 대기 뒤, 가까워졌거나 너무 오래 쫓았으면 기술을 쓴다
      if (d.t >= d.dur && (dist <= DUELIST.stalkRange || d.t >= d.dur + 1.2)) nextAttack(d, e, host);
      return;
    }

    case 'lungeWind':
      // 예고 중에는 방향이 고정된다 — 선을 보고 옆으로 비키면 된다
      if (d.t >= d.dur) {
        begin(d, 'lunge', DUELIST.lungeDist / DUELIST.lungeSpeed);
        e.atkAnim = 0.4;
      }
      return;

    case 'lunge': {
      const step = DUELIST.lungeSpeed * dt;
      const nx = e.x + d.dirX * step;
      const nz = e.z + d.dirZ * step;
      const limit = host.arenaRadius - e.radius;
      const out = Math.hypot(nx, nz) > limit;
      if (!out) {
        e.x = nx;
        e.z = nz;
      }
      if (!d.lungeHit) {
        const reach = e.radius + DUELIST.lungePad + host.playerRadius;
        if (Math.hypot(host.px - e.x, host.pz - e.z) < reach) {
          d.lungeHit = true;
          host.hurt(DUELIST.lungeDmg);
          host.hit('medium', host.px, host.pz, 1.0);
        }
      }
      if (d.t >= d.dur || out) {
        if (d.lungesLeft > 0) {
          d.lungesLeft -= 1;
          startLungeWind(d, e, host, true);
        } else {
          begin(d, 'recover', DUELIST.recover);
        }
      }
      return;
    }

    case 'recover':
    case 'broken':
      if (d.t >= d.dur) begin(d, 'stalk', 0.35 + rng.next() * 0.3);
      return;

    case 'cycloneWind':
      e.facing += dt * 6;
      if (d.t >= d.dur) {
        begin(d, 'cyclone', 0.35);
        e.atkAnim = 0.4;
        if (dist < DUELIST.cycloneRadius + host.playerRadius) host.hurt(DUELIST.cycloneDmg);
        host.hit('medium', e.x, e.z, 1.2);
        if (d.awakened) {
          const base = rng.next() * Math.PI * 2;
          for (let i = 0; i < DUELIST.shardCount; i++) {
            host.shot(base + (i / DUELIST.shardCount) * Math.PI * 2, DUELIST.shardSpeed, DUELIST.shardDmgScale);
          }
        }
      }
      return;

    case 'cyclone':
      e.facing += dt * 18;
      if (d.t >= d.dur) begin(d, 'recover', DUELIST.cycloneRecover);
      return;

    case 'guard':
      e.facing = Math.atan2(dx, dz);
      if (d.t >= d.dur) startCycloneWind(d, host, true);
      return;

    case 'awaken':
      if (d.t >= d.dur) {
        d.awakened = true;
        d.step = 0;
        begin(d, 'stalk', 0.3);
      }
      return;
  }
}
