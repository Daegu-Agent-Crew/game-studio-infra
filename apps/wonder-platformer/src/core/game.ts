/** Wonder Platformer 코어 시뮬레이션 — L0 순수 로직 (Three/DOM/Math.random 금지) */
import type { Rng } from './rng';

export interface Platform {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly moving?: boolean;
  readonly baseX?: number;
  readonly amp?: number;
}

export interface Coin {
  readonly x: number;
  readonly y: number;
  collected: boolean;
}

export interface Enemy {
  x: number;
  y: number;
  vx: number;
  readonly minX: number;
  readonly maxX: number;
  alive: boolean;
}

export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
}

export interface PlatformerState {
  tick: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  grounded: boolean;
  hp: number;
  score: number;
  coinsCollected: number;
  totalCoins: number;
  status: 'playing' | 'won' | 'lost';
  invulnTicks: number;
  platforms: Platform[];
  coins: Coin[];
  enemies: Enemy[];
  goalX: number;
  goalY: number;
}

export function createPlatformerState(rng: Rng): PlatformerState {
  const platforms: Platform[] = [
    { x: -12, y: 0, w: 14, h: 1.2 },
    { x: -4.5, y: 2.0, w: 4.0, h: 0.6 },
    { x: 1.5, y: 3.4, w: 4.5, h: 0.6, moving: true, baseX: 1.5, amp: 1.8 },
    { x: 7.5, y: 2.2, w: 5.5, h: 0.8 },
    { x: 14.5, y: 4.0, w: 4.5, h: 0.6 },
    { x: 20.5, y: 5.5, w: 5.0, h: 0.6, moving: true, baseX: 20.5, amp: 1.5 },
    { x: 27.0, y: 4.2, w: 6.5, h: 1.0 },
  ];

  const coins: Coin[] = [
    { x: -5.2, y: 3.1, collected: false },
    { x: -3.8, y: 3.1, collected: false },
    { x: 1.5, y: 4.6, collected: false },
    { x: 7.0, y: 3.4, collected: false },
    { x: 8.6, y: 3.4, collected: false },
    { x: 14.5, y: 5.2, collected: false },
    { x: 20.5, y: 6.7, collected: false },
    { x: 26.2, y: 5.5, collected: false },
  ];

  // Deterministic patrol speed jitter from rng
  const speedA = 0.045 + rng.next() * 0.015;
  const speedB = 0.055 + rng.next() * 0.015;
  const enemies: Enemy[] = [
    { x: -10.5, y: 1.1, vx: speedA, minX: -15.5, maxX: -6.0, alive: true },
    { x: 7.5, y: 3.1, vx: -speedB, minX: 5.2, maxX: 9.8, alive: true },
    { x: 26.8, y: 5.2, vx: speedA, minX: 24.4, maxX: 28.8, alive: true },
  ];

  return {
    tick: 0,
    px: -14.5,
    py: 1.4,
    vx: 0,
    vy: 0,
    grounded: false,
    hp: 3,
    score: 0,
    coinsCollected: 0,
    totalCoins: coins.length,
    status: 'playing',
    invulnTicks: 0,
    platforms,
    coins,
    enemies,
    goalX: 29.4,
    goalY: 5.6,
  };
}

export function stepPlatformer(state: PlatformerState, input: InputState): void {
  state.tick += 1;
  if (state.status !== 'playing') return;

  if (state.invulnTicks > 0) state.invulnTicks -= 1;

  // Update moving platforms
  const mutablePlatforms = state.platforms as Array<{ x: number; y: number; w: number; h: number; moving?: boolean; baseX?: number; amp?: number }>;
  for (const p of mutablePlatforms) {
    if (p.moving && p.baseX !== undefined && p.amp !== undefined) {
      p.x = p.baseX + Math.sin(state.tick * 0.035) * p.amp;
    }
  }

  // Horizontal movement
  const moveSpeed = 0.16;
  if (input.left && !input.right) state.vx = -moveSpeed;
  else if (input.right && !input.left) state.vx = moveSpeed;
  else state.vx *= 0.72;

  if (input.jump && state.grounded) {
    state.vy = 0.34;
    state.grounded = false;
  }

  state.vy -= 0.016; // Gravity
  if (state.vy < -0.45) state.vy = -0.45;

  state.px += state.vx;
  const prevPy = state.py;
  state.py += state.vy;
  state.grounded = false;

  // Platform top collision
  const playerHalfW = 0.42;
  const playerHalfH = 0.55;
  for (const p of state.platforms) {
    const top = p.y + p.h * 0.5;
    const withinX = state.px + playerHalfW > p.x - p.w * 0.5 && state.px - playerHalfW < p.x + p.w * 0.5;
    if (withinX && state.vy <= 0 && prevPy - playerHalfH >= top - 0.18 && state.py - playerHalfH <= top) {
      state.py = top + playerHalfH;
      state.vy = 0;
      state.grounded = true;
    }
  }

  // Fall into pit
  if (state.py < -5) {
    state.hp -= 1;
    if (state.hp <= 0) {
      state.status = 'lost';
      return;
    }
    state.px = -14.5;
    state.py = 2.0;
    state.vx = 0;
    state.vy = 0;
    state.invulnTicks = 60;
  }

  // Collect coins
  for (const c of state.coins) {
    if (!c.collected && Math.hypot(state.px - c.x, state.py - c.y) < 0.95) {
      c.collected = true;
      state.coinsCollected += 1;
      state.score += 100;
    }
  }

  // Enemies
  for (const e of state.enemies) {
    if (!e.alive) continue;
    e.x += e.vx;
    if (e.x < e.minX) {
      e.x = e.minX;
      e.vx = Math.abs(e.vx);
    } else if (e.x > e.maxX) {
      e.x = e.maxX;
      e.vx = -Math.abs(e.vx);
    }

    const dx = Math.abs(state.px - e.x);
    const dy = state.py - e.y;
    if (dx < 0.8 && Math.abs(dy) < 0.85) {
      if (state.vy < 0 && dy > 0.2) {
        e.alive = false;
        state.vy = 0.28;
        state.score += 200;
      } else if (state.invulnTicks === 0) {
        state.hp -= 1;
        state.invulnTicks = 60;
        state.vy = 0.2;
        if (state.hp <= 0) {
          state.status = 'lost';
          return;
        }
      }
    }
  }

  // Goal Wonder Seed
  if (Math.hypot(state.px - state.goalX, state.py - state.goalY) < 1.25) {
    state.score += 500;
    state.status = 'won';
  }
}
