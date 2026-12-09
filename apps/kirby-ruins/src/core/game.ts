/** Kirby Ruins 코어 로직 — L0 (three/window/document/Math.random 금지) */
import type { Rng } from './rng';

export const ARENA_LIMIT = 13.0;

export interface KirbyInput {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  dash: boolean;
}

export interface StarCoin {
  id: number;
  x: number;
  z: number;
  collected: boolean;
}

export interface RuinHazard {
  x: number;
  z: number;
  axis: 'x' | 'z';
  min: number;
  max: number;
  speed: number;
  dir: 1 | -1;
  radius: number;
}

export interface Pillar {
  x: number;
  z: number;
  radius: number;
  height: number;
}

export interface KirbyState {
  status: 'playing' | 'won' | 'lost';
  tick: number;
  playerX: number;
  playerZ: number;
  facingX: number;
  facingZ: number;
  dashTimer: number;
  dashCooldown: number;
  invulnTimer: number;
  hp: number;
  coins: StarCoin[];
  coinsCollected: number;
  totalCoins: number;
  portalActive: boolean;
  portalX: number;
  portalZ: number;
  hazards: RuinHazard[];
  pillars: Pillar[];
}

const PILLARS: Pillar[] = [
  { x: -5, z: -4, radius: 1.0, height: 3.2 },
  { x: 5, z: -4, radius: 1.0, height: 3.2 },
  { x: -6, z: 4, radius: 1.0, height: 2.6 },
  { x: 6, z: 4, radius: 1.0, height: 2.6 },
  { x: 0, z: -1.5, radius: 1.2, height: 3.8 },
];

const COIN_SPOTS: readonly [number, number][] = [
  [-9, 8],
  [9, 8],
  [-9, 1],
  [9, 1],
  [-3, 4],
  [3, 4],
  [-10, -7],
  [10, -7],
  [-3.5, -8.5],
  [3.5, -8.5],
];

export function createKirbyState(rng: Rng): KirbyState {
  const coins: StarCoin[] = COIN_SPOTS.map(([x, z], idx) => ({
    id: idx,
    x: x + (rng.next() - 0.5) * 0.6,
    z: z + (rng.next() - 0.5) * 0.6,
    collected: false,
  }));

  const hazards: RuinHazard[] = [
    { x: -7, z: 6.5, axis: 'x', min: -10.5, max: 10.5, speed: 5.2, dir: 1, radius: 0.8 },
    { x: 7, z: -2.0, axis: 'x', min: -10.5, max: 10.5, speed: 6.0, dir: -1, radius: 0.8 },
    { x: -7.5, z: -5, axis: 'z', min: -10, max: 9, speed: 4.8, dir: 1, radius: 0.8 },
    { x: 7.5, z: 5, axis: 'z', min: -10, max: 9, speed: 5.5, dir: -1, radius: 0.8 },
  ];

  return {
    status: 'playing',
    tick: 0,
    playerX: 0,
    playerZ: 10.5,
    facingX: 0,
    facingZ: -1,
    dashTimer: 0,
    dashCooldown: 0,
    invulnTimer: 0,
    hp: 3,
    coins,
    coinsCollected: 0,
    totalCoins: coins.length,
    portalActive: false,
    portalX: 0,
    portalZ: -11.0,
    hazards,
    pillars: PILLARS,
  };
}

export function stepKirby(state: KirbyState, input: KirbyInput, dt = 1 / 60): void {
  if (state.status !== 'playing') return;
  state.tick++;

  state.dashTimer = Math.max(0, state.dashTimer - dt);
  state.dashCooldown = Math.max(0, state.dashCooldown - dt);
  state.invulnTimer = Math.max(0, state.invulnTimer - dt);

  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let mz = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const mLen = Math.hypot(mx, mz);
  if (mLen > 0) {
    mx /= mLen;
    mz /= mLen;
    state.facingX = mx;
    state.facingZ = mz;
  }

  if (input.dash && state.dashCooldown <= 0) {
    state.dashTimer = 0.22;
    state.dashCooldown = 0.9;
  }

  const isDashing = state.dashTimer > 0;
  const moveDirX = isDashing && mLen === 0 ? state.facingX : mx;
  const moveDirZ = isDashing && mLen === 0 ? state.facingZ : mz;
  const speed = isDashing ? 16.5 : 6.8;

  let nx = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, state.playerX + moveDirX * speed * dt));
  let nz = Math.max(-ARENA_LIMIT, Math.min(ARENA_LIMIT, state.playerZ + moveDirZ * speed * dt));

  const playerRadius = 0.58;
  for (const p of state.pillars) {
    const dx = nx - p.x;
    const dz = nz - p.z;
    const dist = Math.hypot(dx, dz);
    const minDist = p.radius + playerRadius;
    if (dist < minDist && dist > 0.0001) {
      const push = minDist - dist;
      nx += (dx / dist) * push;
      nz += (dz / dist) * push;
    }
  }
  state.playerX = nx;
  state.playerZ = nz;

  // Star-Coin collection
  for (const c of state.coins) {
    if (c.collected) continue;
    if (Math.hypot(state.playerX - c.x, state.playerZ - c.z) < 1.05) {
      c.collected = true;
      state.coinsCollected++;
    }
  }
  state.portalActive = state.coinsCollected >= state.totalCoins;

  // Rolling ruin hazards
  for (const h of state.hazards) {
    if (h.axis === 'x') {
      h.x += h.speed * h.dir * dt;
      if (h.x >= h.max) {
        h.x = h.max;
        h.dir = -1;
      } else if (h.x <= h.min) {
        h.x = h.min;
        h.dir = 1;
      }
    } else {
      h.z += h.speed * h.dir * dt;
      if (h.z >= h.max) {
        h.z = h.max;
        h.dir = -1;
      } else if (h.z <= h.min) {
        h.z = h.min;
        h.dir = 1;
      }
    }

    if (state.invulnTimer <= 0 && !isDashing) {
      const d = Math.hypot(state.playerX - h.x, state.playerZ - h.z);
      if (d < h.radius + playerRadius) {
        state.hp = Math.max(0, state.hp - 1);
        state.invulnTimer = 1.1;
        if (state.hp <= 0) {
          state.status = 'lost';
          return;
        }
      }
    }
  }

  // Goal Star Portal
  if (state.portalActive) {
    if (Math.hypot(state.playerX - state.portalX, state.playerZ - state.portalZ) < 1.5) {
      state.status = 'won';
    }
  }
}
