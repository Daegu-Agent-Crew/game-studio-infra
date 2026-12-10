/** Garden Squad Defense 코어 로직 — L0 (three/window/document/Math.random 금지) */
import type { Rng } from './rng';

export const ARENA_RADIUS = 13.5;
export const POD_RADIUS = 1.65;
export const MAX_TOWERS = 16;
export const MAX_ENEMIES = 24;
export const MAX_SHOTS = 32;
export const TOTAL_WAVES = 5;

export type TowerKind = 'red' | 'blue' | 'captain';
export type EnemyKind = 'frogbug' | 'caterpillar' | 'scarab' | 'dragonfly' | 'boss';

export const TOWER_COSTS: Record<TowerKind, number> = {
  red: 25,
  blue: 40,
  captain: 55,
};

export interface SquadInput {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  throwSquad: boolean;
  deployTower: boolean;
  selectTower: TowerKind | null;
}

export interface Tower {
  active: boolean;
  kind: TowerKind;
  x: number;
  z: number;
  cooldown: number;
  pulseAnim: number;
}

export interface Enemy {
  active: boolean;
  kind: EnemyKind;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  speed: number;
  reward: number;
  radius: number;
  slowTimer: number;
  hitFlash: number;
}

export interface Shot {
  active: boolean;
  kind: 'throw' | 'red' | 'blue' | 'pup';
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  slows: boolean;
  life: number;
}

export interface Follower {
  x: number;
  z: number;
  kind: 'red' | 'blue' | 'pup';
}

export interface GardenState {
  status: 'playing' | 'won' | 'lost';
  tick: number;
  wave: number;
  waveBannerTimer: number;
  spawnQueue: EnemyKind[];
  spawnTimer: number;
  podHp: number;
  maxPodHp: number;
  nectar: number;
  score: number;
  playerX: number;
  playerZ: number;
  facingX: number;
  facingZ: number;
  throwCooldown: number;
  pupCooldown: number;
  selectedTower: TowerKind;
  towers: Tower[];
  enemies: Enemy[];
  shots: Shot[];
  followers: Follower[];
  lastMessage: string;
}

const WAVE_SPECS: readonly EnemyKind[][] = [
  ['frogbug', 'frogbug', 'frogbug', 'frogbug', 'frogbug', 'frogbug'],
  ['frogbug', 'caterpillar', 'frogbug', 'caterpillar', 'frogbug', 'caterpillar', 'frogbug', 'caterpillar'],
  ['scarab', 'caterpillar', 'frogbug', 'scarab', 'caterpillar', 'scarab', 'frogbug', 'scarab', 'caterpillar'],
  ['dragonfly', 'scarab', 'dragonfly', 'caterpillar', 'dragonfly', 'scarab', 'dragonfly', 'scarab', 'dragonfly', 'frogbug'],
  ['scarab', 'dragonfly', 'caterpillar', 'boss', 'dragonfly', 'scarab', 'frogbug', 'dragonfly'],
];

function enemyStats(kind: EnemyKind): { hp: number; speed: number; reward: number; radius: number } {
  switch (kind) {
    case 'frogbug':
      return { hp: 46, speed: 2.0, reward: 12, radius: 0.7 };
    case 'caterpillar':
      return { hp: 72, speed: 1.45, reward: 16, radius: 0.8 };
    case 'scarab':
      return { hp: 115, speed: 1.35, reward: 22, radius: 0.82 };
    case 'dragonfly':
      return { hp: 55, speed: 3.1, reward: 20, radius: 0.68 };
    case 'boss':
      return { hp: 420, speed: 1.05, reward: 90, radius: 1.35 };
  }
}

function spawnShot(
  state: GardenState,
  kind: Shot['kind'],
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
  speed: number,
  damage: number,
  slows: boolean,
): void {
  const slot = state.shots.find((s) => !s.active);
  if (!slot) return;
  const len = Math.hypot(dirX, dirZ) || 1;
  slot.active = true;
  slot.kind = kind;
  slot.x = x;
  slot.y = 0.8;
  slot.z = z;
  slot.vx = (dirX / len) * speed;
  slot.vz = (dirZ / len) * speed;
  slot.damage = damage;
  slot.slows = slows;
  slot.life = 1.1;
}

function findNearestEnemy(state: GardenState, x: number, z: number, maxRange: number): Enemy | null {
  let best: Enemy | null = null;
  let bestD = maxRange;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - x, e.z - z);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

export function createGardenState(): GardenState {
  const towers: Tower[] = Array.from({ length: MAX_TOWERS }, () => ({
    active: false,
    kind: 'red',
    x: 0,
    z: 0,
    cooldown: 0,
    pulseAnim: 0,
  }));
  const enemies: Enemy[] = Array.from({ length: MAX_ENEMIES }, () => ({
    active: false,
    kind: 'frogbug',
    x: 0,
    z: 0,
    hp: 0,
    maxHp: 1,
    speed: 1,
    reward: 10,
    radius: 0.7,
    slowTimer: 0,
    hitFlash: 0,
  }));
  const shots: Shot[] = Array.from({ length: MAX_SHOTS }, () => ({
    active: false,
    kind: 'throw',
    x: 0,
    y: 0.8,
    z: 0,
    vx: 0,
    vz: 0,
    damage: 10,
    slows: false,
    life: 0,
  }));
  const followers: Follower[] = [
    { x: -1.1, z: 4.0, kind: 'pup' },
    { x: 0.9, z: 4.3, kind: 'red' },
    { x: -0.4, z: 4.8, kind: 'blue' },
  ];

  return {
    status: 'playing',
    tick: 0,
    wave: 1,
    waveBannerTimer: 2.0,
    spawnQueue: [...WAVE_SPECS[0]],
    spawnTimer: 1.0,
    podHp: 10,
    maxPodHp: 10,
    nectar: 65,
    score: 0,
    playerX: 0,
    playerZ: 3.2,
    facingX: 0,
    facingZ: -1,
    throwCooldown: 0,
    pupCooldown: 0,
    selectedTower: 'red',
    towers,
    enemies,
    shots,
    followers,
    lastMessage: '웨이브 1 시작! [E]로 수비 요정 배치, [Space]로 부대 투척!',
  };
}

export function stepGarden(state: GardenState, input: SquadInput, rng: Rng, dt = 1 / 60): void {
  if (state.status !== 'playing') return;
  state.tick++;
  state.waveBannerTimer = Math.max(0, state.waveBannerTimer - dt);
  state.throwCooldown = Math.max(0, state.throwCooldown - dt);
  state.pupCooldown = Math.max(0, state.pupCooldown - dt);

  if (input.selectTower) {
    state.selectedTower = input.selectTower;
    input.selectTower = null;
  }

  // Player movement
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let mz = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const mLen = Math.hypot(mx, mz);
  if (mLen > 0) {
    mx /= mLen;
    mz /= mLen;
    state.facingX = mx;
    state.facingZ = mz;
  }

  let nx = state.playerX + mx * 7.2 * dt;
  let nz = state.playerZ + mz * 7.2 * dt;
  const distFromCenter = Math.hypot(nx, nz);
  if (distFromCenter > ARENA_RADIUS - 0.8) {
    nx = (nx / distFromCenter) * (ARENA_RADIUS - 0.8);
    nz = (nz / distFromCenter) * (ARENA_RADIUS - 0.8);
  } else if (distFromCenter < POD_RADIUS + 0.55 && distFromCenter > 0.001) {
    nx = (nx / distFromCenter) * (POD_RADIUS + 0.55);
    nz = (nz / distFromCenter) * (POD_RADIUS + 0.55);
  }
  state.playerX = nx;
  state.playerZ = nz;

  // Squad followers trail smoothly behind player
  let leadX = state.playerX;
  let leadZ = state.playerZ;
  for (let i = 0; i < state.followers.length; i++) {
    const f = state.followers[i];
    const dx = leadX - f.x;
    const dz = leadZ - f.z;
    const d = Math.hypot(dx, dz);
    const desired = i === 0 ? 1.25 : 1.05;
    if (d > desired) {
      const pull = Math.min(1, 7.5 * dt);
      f.x += (dx - (dx / d) * desired) * pull;
      f.z += (dz - (dz / d) * desired) * pull;
    }
    leadX = f.x;
    leadZ = f.z;
  }

  // Rescue pup auto-assists nearby bugs
  const pup = state.followers[0];
  if (state.pupCooldown <= 0) {
    const target = findNearestEnemy(state, pup.x, pup.z, 5.5);
    if (target) {
      state.pupCooldown = 0.85;
      spawnShot(state, 'pup', pup.x, pup.z, target.x - pup.x, target.z - pup.z, 13, 18, false);
    }
  }

  // Player throw squad action
  if (input.throwSquad && state.throwCooldown <= 0) {
    state.throwCooldown = 0.28;
    const target = findNearestEnemy(state, state.playerX, state.playerZ, 11.0);
    const dx = target ? target.x - state.playerX : state.facingX;
    const dz = target ? target.z - state.playerZ : state.facingZ;
    spawnShot(state, 'throw', state.playerX, state.playerZ, dx, dz, 15.5, 28, false);
  }

  // Deploy defense tower at player's position
  if (input.deployTower) {
    input.deployTower = false;
    const kind = state.selectedTower;
    const cost = TOWER_COSTS[kind];
    const freeSlot = state.towers.find((t) => !t.active);
    const tooClose = state.towers.some(
      (t) => t.active && Math.hypot(t.x - state.playerX, t.z - state.playerZ) < 1.7,
    );
    if (!freeSlot) {
      state.lastMessage = '최대 수비 요정(16기) 배치 완료!';
    } else if (state.nectar < cost) {
      state.lastMessage = `이슬 부족! (${cost} 필요, 현재 ${state.nectar})`;
    } else if (tooClose) {
      state.lastMessage = '다른 수비 요정과 조금 떨어져서 배치하세요';
    } else {
      state.nectar -= cost;
      freeSlot.active = true;
      freeSlot.kind = kind;
      freeSlot.x = state.playerX;
      freeSlot.z = state.playerZ;
      freeSlot.cooldown = 0.2;
      freeSlot.pulseAnim = 0;
      const label = kind === 'red' ? '레드 스트라이커' : kind === 'blue' ? '블루 프로스트' : '캡틴 펄스';
      state.lastMessage = `✨ ${label} 배치 완료!`;
    }
  }

  // Wave spawning
  if (state.spawnQueue.length > 0) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      const slot = state.enemies.find((e) => !e.active);
      if (slot) {
        const kind = state.spawnQueue.shift()!;
        const st = enemyStats(kind);
        const angle = rng.next() * Math.PI * 2;
        const r = ARENA_RADIUS - 0.3;
        slot.active = true;
        slot.kind = kind;
        slot.x = Math.cos(angle) * r;
        slot.z = Math.sin(angle) * r;
        slot.hp = st.hp;
        slot.maxHp = st.hp;
        slot.speed = st.speed;
        slot.reward = st.reward;
        slot.radius = st.radius;
        slot.slowTimer = 0;
        slot.hitFlash = 0;
        state.spawnTimer = kind === 'boss' ? 2.4 : Math.max(0.75, 1.55 - state.wave * 0.14);
      }
    }
  }

  // Towers fire
  for (const t of state.towers) {
    if (!t.active) continue;
    t.cooldown = Math.max(0, t.cooldown - dt);
    t.pulseAnim = Math.max(0, t.pulseAnim - dt * 2.5);
    if (t.cooldown > 0) continue;

    if (t.kind === 'captain') {
      let hitAny = false;
      for (const e of state.enemies) {
        if (!e.active) continue;
        if (Math.hypot(e.x - t.x, e.z - t.z) <= 4.8) {
          e.hp -= 24;
          e.hitFlash = 0.14;
          hitAny = true;
        }
      }
      if (hitAny) {
        t.cooldown = 1.35;
        t.pulseAnim = 1.0;
      }
    } else {
      const range = t.kind === 'blue' ? 7.6 : 6.6;
      const target = findNearestEnemy(state, t.x, t.z, range);
      if (target) {
        t.cooldown = t.kind === 'blue' ? 1.0 : 0.62;
        spawnShot(
          state,
          t.kind,
          t.x,
          t.z,
          target.x - t.x,
          target.z - t.z,
          14.5,
          t.kind === 'blue' ? 14 : 17,
          t.kind === 'blue',
        );
      }
    }
  }

  // Shots update & hit detection
  for (const s of state.shots) {
    if (!s.active) continue;
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.life -= dt;
    if (s.life <= 0 || Math.hypot(s.x, s.z) > ARENA_RADIUS + 1.5) {
      s.active = false;
      continue;
    }
    for (const e of state.enemies) {
      if (!e.active) continue;
      if (Math.hypot(s.x - e.x, s.z - e.z) <= e.radius + 0.42) {
        e.hp -= s.damage;
        e.hitFlash = 0.14;
        if (s.slows) e.slowTimer = 2.4;
        s.active = false;
        break;
      }
    }
  }

  // Enemies march toward Rescue Pod at (0, 0)
  let activeCount = 0;
  for (const e of state.enemies) {
    if (!e.active) continue;
    if (e.hp <= 0) {
      e.active = false;
      state.nectar += e.reward;
      state.score += e.reward * 10;
      continue;
    }
    activeCount++;
    e.slowTimer = Math.max(0, e.slowTimer - dt);
    e.hitFlash = Math.max(0, e.hitFlash - dt);

    const dist = Math.hypot(e.x, e.z);
    if (dist <= POD_RADIUS + e.radius * 0.6) {
      const dmg = e.kind === 'boss' ? 4 : 1;
      state.podHp = Math.max(0, state.podHp - dmg);
      e.active = false;
      activeCount--;
      state.lastMessage = `⚠️ 구조 포드 피격! (남은 HP ${state.podHp}/${state.maxPodHp})`;
      if (state.podHp <= 0) {
        state.status = 'lost';
        state.lastMessage = '💥 구조 포드 파괴! [R] 키로 재시작하세요';
        return;
      }
      continue;
    }
    const mult = e.slowTimer > 0 ? 0.52 : 1.0;
    e.x -= (e.x / dist) * e.speed * mult * dt;
    e.z -= (e.z / dist) * e.speed * mult * dt;
  }

  // Advance wave
  if (state.spawnQueue.length === 0 && activeCount === 0) {
    if (state.wave >= TOTAL_WAVES) {
      state.status = 'won';
      state.lastMessage = '🎉 모든 5웨이브 정원 방어 성공! [R] 재시작';
    } else {
      state.wave++;
      state.nectar += 25;
      state.spawnQueue = [...WAVE_SPECS[state.wave - 1]];
      state.spawnTimer = 2.0;
      state.waveBannerTimer = 2.2;
      state.lastMessage =
        state.wave === TOTAL_WAVES
          ? '👑 최종 보스 웨이브 5! 페블 크랩 보스 출현!'
          : `🌿 웨이브 ${state.wave} 시작! (+25 이슬 보너스)`;
    }
  }
}
