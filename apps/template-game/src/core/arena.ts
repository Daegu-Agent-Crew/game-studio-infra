/** 템플릿 아레나 — 3C·손맛 데모 (판 규칙만, three 없음)
 *  탭/홀드/차지로 크리스탈 더미를 베어 손맛 등급을 눈으로 확인한다. */
import { stepCharacter, type Character, type MoveInput } from './character';
import type { ControlInput } from './controls';
import type { FeelTier } from './gameFeel';

export const ARENA_RADIUS = 6;
export const STRIKE_RANGE = 2.6;

export interface Dummy {
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  respawn: number;
}

export interface ArenaEvent {
  tier: FeelTier;
  x: number;
  z: number;
  y: number;
  damage: number;
}

export interface ArenaState {
  tick: number;
  hero: Character;
  dummies: Dummy[];
  swing: number;
  swingTier: FeelTier | null;
  charge: number;
  hits: number;
  lastTier: FeelTier | null;
}

const DUMMY_SPOTS = [
  { x: 1.9, z: -1.2 },
  { x: -2.0, z: -0.7 },
  { x: 0.3, z: 2.2 },
];

export function createArena(): ArenaState {
  return {
    tick: 0,
    hero: { x: 0, z: 0, vx: 0, vz: 0, speed: 4.2, radius: 0.45, facing: 0, hp: 100, maxHp: 100, invuln: 0 },
    dummies: DUMMY_SPOTS.map((s) => ({ x: s.x, z: s.z, hp: 45, maxHp: 45, hitFlash: 0, respawn: 0 })),
    swing: 0,
    swingTier: null,
    charge: 0,
    hits: 0,
    lastTier: null,
  };
}

const TIER_DAMAGE: Record<FeelTier, number> = { small: 6, medium: 14, critical: 30 };

/** 한 틱 진행 — 반환된 이벤트를 main이 GameFeel/파티클/오디오로 넘긴다. */
export function stepArena(s: ArenaState, input: ControlInput, dt: number): void {
  s.tick += 1;
  const move: MoveInput = { moveX: input.moveX, moveZ: input.moveZ };
  if (!input.charging) stepCharacter(s.hero, move, dt, ARENA_RADIUS);
  s.charge = input.chargeRatio;
  if (s.swing > 0) s.swing = Math.max(0, s.swing - dt);
  for (const d of s.dummies) {
    if (d.hitFlash > 0) d.hitFlash = Math.max(0, d.hitFlash - dt);
    if (d.respawn > 0) {
      d.respawn = Math.max(0, d.respawn - dt);
      if (d.respawn === 0) d.hp = d.maxHp;
    }
  }
}

/** 휘두르기 — 등급에 따라 데미지·범위가 달라진다. 맞은 더미 수에 따라 등급을 올린다. */
export function strike(s: ArenaState, tier: FeelTier): ArenaEvent[] {
  const hero = s.hero;
  const range = tier === 'critical' ? STRIKE_RANGE * 1.55 : STRIKE_RANGE;
  const damage = TIER_DAMAGE[tier];
  const events: ArenaEvent[] = [];
  let hitCount = 0;

  for (const d of s.dummies) {
    if (d.hp <= 0) continue;
    const dist = Math.hypot(d.x - hero.x, d.z - hero.z);
    if (dist > range) continue;
    d.hp = Math.max(0, d.hp - damage);
    d.hitFlash = 0.18;
    if (d.hp === 0) d.respawn = 1.1;
    hitCount += 1;
    events.push({ tier, x: d.x, z: d.z, y: 1.05, damage });
  }

  const swingX = hero.x + Math.sin(hero.facing) * 1.1;
  const swingZ = hero.z + Math.cos(hero.facing) * 1.1;

  if (hitCount === 0) {
    // 헛스윙도 손맛은 준다 — 단, 등급을 올리지 않는다(빈 화면에서 트라우마 남발 금지)
    events.push({ tier: 'small', x: swingX, z: swingZ, y: 0.9, damage: 0 });
  } else if (hitCount >= 2 && tier === 'small') {
    // 한 번에 여러 개를 맞히면 등급을 올린다
    events.push({ tier: 'medium', x: swingX, z: swingZ, y: 1.0, damage: 0 });
  }

  s.swing = tier === 'critical' ? 0.42 : 0.26;
  s.swingTier = tier;
  s.hits += hitCount;
  s.lastTier = tier;
  return events;
}

/** 화면 전체 클리어(데모 리셋) */
export function resetArena(s: ArenaState): void {
  const fresh = createArena();
  s.tick = fresh.tick;
  s.hero = fresh.hero;
  s.dummies = fresh.dummies;
  s.swing = 0;
  s.swingTier = null;
  s.charge = 0;
  s.hits = 0;
  s.lastTier = null;
}
