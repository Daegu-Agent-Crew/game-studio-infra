/** Splat Arena 코어 로직 — L0 (three/window/document/Math.random 금지) */
import type { Rng } from './rng';

export const GRID_SIZE = 8;
export const TILE_SIZE = 2.0;
export const ARENA_HALF = (GRID_SIZE * TILE_SIZE) / 2;
export const MATCH_SECONDS = 45;
export const MAX_BLOBS = 24;

export type TileOwner = 0 | 1 | 2; // 0: neutral, 1: player, 2: rival

export interface SplatInput {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  shoot: boolean;
}

export interface InkBlob {
  active: boolean;
  owner: 1 | 2;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

export interface RivalBot {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  thinkTimer: number;
  shootCooldown: number;
}

export interface SplatState {
  status: 'playing' | 'won' | 'lost' | 'draw';
  tick: number;
  timeLeft: number;
  playerX: number;
  playerZ: number;
  facingX: number;
  facingZ: number;
  ink: number; // 0..100
  shootCooldown: number;
  tiles: TileOwner[]; // 8x8 = 64
  blobs: InkBlob[];
  bots: RivalBot[];
  playerPct: number;
  rivalPct: number;
  obstacles: readonly { x: number; z: number; halfW: number; halfD: number }[];
}

const OBSTACLES = [
  { x: -3.5, z: -3.5, halfW: 1.0, halfD: 1.0 },
  { x: 3.5, z: 3.5, halfW: 1.0, halfD: 1.0 },
  { x: 0, z: 0, halfW: 1.2, halfD: 1.2 },
] as const;

function clampArena(v: number, margin = 0.6): number {
  const limit = ARENA_HALF - margin;
  return Math.max(-limit, Math.min(limit, v));
}

function resolveObstacles(x: number, z: number, radius = 0.5): { x: number; z: number } {
  let nx = clampArena(x, radius);
  let nz = clampArena(z, radius);
  for (const ob of OBSTACLES) {
    const dx = nx - ob.x;
    const dz = nz - ob.z;
    const overlapX = ob.halfW + radius - Math.abs(dx);
    const overlapZ = ob.halfD + radius - Math.abs(dz);
    if (overlapX > 0 && overlapZ > 0) {
      if (overlapX < overlapZ) {
        nx += dx >= 0 ? overlapX : -overlapX;
      } else {
        nz += dz >= 0 ? overlapZ : -overlapZ;
      }
    }
  }
  return { x: nx, z: nz };
}

export function tileIndexAt(x: number, z: number): number {
  const col = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor((x + ARENA_HALF) / TILE_SIZE)));
  const row = Math.max(0, Math.min(GRID_SIZE - 1, Math.floor((z + ARENA_HALF) / TILE_SIZE)));
  return row * GRID_SIZE + col;
}

function paintAt(tiles: TileOwner[], x: number, z: number, owner: 1 | 2): void {
  const idx = tileIndexAt(x, z);
  tiles[idx] = owner;
}

function recomputeCoverage(state: SplatState): void {
  let p = 0;
  let r = 0;
  for (const t of state.tiles) {
    if (t === 1) p++;
    else if (t === 2) r++;
  }
  state.playerPct = Math.round((p / state.tiles.length) * 100);
  state.rivalPct = Math.round((r / state.tiles.length) * 100);
}

function spawnBlob(
  state: SplatState,
  owner: 1 | 2,
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
): void {
  const slot = state.blobs.find((b) => !b.active);
  if (!slot) return;
  const len = Math.hypot(dirX, dirZ) || 1;
  const speed = 13;
  slot.active = true;
  slot.owner = owner;
  slot.x = x;
  slot.y = 0.85;
  slot.z = z;
  slot.vx = (dirX / len) * speed;
  slot.vy = 2.8;
  slot.vz = (dirZ / len) * speed;
}

export function createSplatState(rng: Rng): SplatState {
  const tiles: TileOwner[] = new Array<TileOwner>(GRID_SIZE * GRID_SIZE).fill(0);
  // Starting turf
  paintAt(tiles, 0, 6, 1);
  paintAt(tiles, -4, -6, 2);
  paintAt(tiles, 4, -6, 2);

  const blobs: InkBlob[] = Array.from({ length: MAX_BLOBS }, () => ({
    active: false,
    owner: 1,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
  }));

  const bots: RivalBot[] = [
    { x: -4.5, z: -5.5, dirX: 0, dirZ: 1, thinkTimer: 0.4 + rng.next() * 0.6, shootCooldown: 0.5 },
    { x: 4.5, z: -5.5, dirX: -0.5, dirZ: 0.86, thinkTimer: 0.6 + rng.next() * 0.6, shootCooldown: 0.8 },
  ];

  const state: SplatState = {
    status: 'playing',
    tick: 0,
    timeLeft: MATCH_SECONDS,
    playerX: 0,
    playerZ: 6,
    facingX: 0,
    facingZ: -1,
    ink: 100,
    shootCooldown: 0,
    tiles,
    blobs,
    bots,
    playerPct: 0,
    rivalPct: 0,
    obstacles: OBSTACLES,
  };
  recomputeCoverage(state);
  return state;
}

export function stepSplat(state: SplatState, input: SplatInput, rng: Rng, dt = 1 / 60): void {
  if (state.status !== 'playing') return;
  state.tick++;
  state.timeLeft = Math.max(0, state.timeLeft - dt);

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

  const standingTile = state.tiles[tileIndexAt(state.playerX, state.playerZ)];
  const onOwnInk = standingTile === 1;
  const speed = onOwnInk ? 7.6 : 6.0;
  const resolved = resolveObstacles(state.playerX + mx * speed * dt, state.playerZ + mz * speed * dt);
  state.playerX = resolved.x;
  state.playerZ = resolved.z;

  // Ink refill
  const refillRate = onOwnInk ? 30 : 8;
  state.ink = Math.min(100, state.ink + refillRate * dt);
  state.shootCooldown = Math.max(0, state.shootCooldown - dt);

  if (input.shoot && state.shootCooldown <= 0 && state.ink >= 5) {
    state.ink -= 5;
    state.shootCooldown = 0.14;
    spawnBlob(state, 1, state.playerX, state.playerZ, state.facingX, state.facingZ);
    paintAt(state.tiles, state.playerX, state.playerZ, 1);
  }

  // Rival bots
  for (const bot of state.bots) {
    bot.thinkTimer -= dt;
    if (bot.thinkTimer <= 0) {
      const angle = rng.next() * Math.PI * 2;
      bot.dirX = Math.cos(angle);
      bot.dirZ = Math.sin(angle);
      bot.thinkTimer = 0.8 + rng.next() * 1.2;
    }
    const nextPos = resolveObstacles(bot.x + bot.dirX * 4.2 * dt, bot.z + bot.dirZ * 4.2 * dt);
    if (Math.hypot(nextPos.x - bot.x, nextPos.z - bot.z) < 0.01) {
      bot.dirX = -bot.dirX;
      bot.dirZ = -bot.dirZ;
    }
    bot.x = nextPos.x;
    bot.z = nextPos.z;
    paintAt(state.tiles, bot.x, bot.z, 2);

    bot.shootCooldown -= dt;
    if (bot.shootCooldown <= 0) {
      bot.shootCooldown = 0.45 + rng.next() * 0.35;
      spawnBlob(state, 2, bot.x, bot.z, bot.dirX, bot.dirZ);
    }
  }

  // Ink blobs physics & splat
  for (const blob of state.blobs) {
    if (!blob.active) continue;
    blob.x += blob.vx * dt;
    blob.z += blob.vz * dt;
    blob.vy -= 14 * dt;
    blob.y += blob.vy * dt;

    if (Math.abs(blob.x) > ARENA_HALF || Math.abs(blob.z) > ARENA_HALF) {
      blob.active = false;
      continue;
    }
    if (blob.y <= 0.1) {
      paintAt(state.tiles, blob.x, blob.z, blob.owner);
      // Small splash radius
      paintAt(state.tiles, clampArena(blob.x + 0.9, 0.2), blob.z, blob.owner);
      paintAt(state.tiles, clampArena(blob.x - 0.9, 0.2), blob.z, blob.owner);
      blob.active = false;
    }
  }

  recomputeCoverage(state);

  if (state.timeLeft <= 0) {
    if (state.playerPct > state.rivalPct) state.status = 'won';
    else if (state.playerPct < state.rivalPct) state.status = 'lost';
    else state.status = 'draw';
  }
}
