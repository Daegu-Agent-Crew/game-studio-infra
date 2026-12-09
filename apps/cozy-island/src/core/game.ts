/** Cozy Island 코어 로직 — L0 (three/window/document/Math.random 금지) */
import type { Rng } from './rng';

export const ISLAND_RADIUS = 12.2;
export const PLAZA_RADIUS = 2.6;

export interface CozyInput {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  interact: boolean;
}

export interface Gatherable {
  id: number;
  kind: 'fruit' | 'shell';
  x: number;
  z: number;
  collected: boolean;
}

export interface Decoration {
  id: 'lantern' | 'bench' | 'flowerbed' | 'fountain';
  label: string;
  fruitCost: number;
  shellCost: number;
  x: number;
  z: number;
  built: boolean;
}

export interface TreeSpot {
  x: number;
  z: number;
}

export interface CozyState {
  status: 'playing' | 'won';
  tick: number;
  playerX: number;
  playerZ: number;
  facingX: number;
  facingZ: number;
  fruits: number;
  shells: number;
  fruitsGathered: number;
  shellsGathered: number;
  nearPlaza: boolean;
  gatherables: Gatherable[];
  decorations: Decoration[];
  builtCount: number;
  trees: TreeSpot[];
  lastMessage: string;
}

const TREE_SPOTS: TreeSpot[] = [
  { x: -6.5, z: -5.5 },
  { x: 6.5, z: -5.5 },
  { x: -7.5, z: 3.5 },
  { x: 7.5, z: 3.5 },
  { x: -2.0, z: -8.2 },
  { x: 3.2, z: -7.8 },
];

export function createCozyState(rng: Rng): CozyState {
  const gatherables: Gatherable[] = [];
  // 6 fruits near trees
  TREE_SPOTS.forEach((t, idx) => {
    const angle = rng.next() * Math.PI * 2;
    gatherables.push({
      id: idx,
      kind: 'fruit',
      x: t.x + Math.cos(angle) * 1.4,
      z: t.z + Math.sin(angle) * 1.4,
      collected: false,
    });
  });

  // 4 seashells along the sandy beach rim
  const shellAngles = [0.4, 2.0, 3.6, 5.1];
  shellAngles.forEach((baseA, idx) => {
    const a = baseA + (rng.next() - 0.5) * 0.25;
    const r = 10.6 + rng.next() * 0.9;
    gatherables.push({
      id: 100 + idx,
      kind: 'shell',
      x: Math.cos(a) * r,
      z: Math.sin(a) * r,
      collected: false,
    });
  });

  const decorations: Decoration[] = [
    { id: 'lantern', label: '랜턴', fruitCost: 1, shellCost: 1, x: -2.8, z: -2.4, built: false },
    { id: 'bench', label: '벤치', fruitCost: 2, shellCost: 0, x: 2.8, z: -2.4, built: false },
    { id: 'flowerbed', label: '화단', fruitCost: 1, shellCost: 1, x: -2.8, z: 2.4, built: false },
    { id: 'fountain', label: '분수대', fruitCost: 2, shellCost: 2, x: 2.8, z: 2.4, built: false },
  ];

  return {
    status: 'playing',
    tick: 0,
    playerX: 0,
    playerZ: 4.5,
    facingX: 0,
    facingZ: -1,
    fruits: 0,
    shells: 0,
    fruitsGathered: 0,
    shellsGathered: 0,
    nearPlaza: false,
    gatherables,
    decorations,
    builtCount: 0,
    trees: TREE_SPOTS,
    lastMessage: '과일 6개와 조개껍데기 4개를 모아 모닥불 광장에서 [E]로 제작하세요',
  };
}

export function stepCozy(state: CozyState, input: CozyInput, dt = 1 / 60): void {
  state.tick++;
  if (state.status === 'won') return;

  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let mz = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const mLen = Math.hypot(mx, mz);
  if (mLen > 0) {
    mx /= mLen;
    mz /= mLen;
    state.facingX = mx;
    state.facingZ = mz;
  }

  let nx = state.playerX + mx * 6.2 * dt;
  let nz = state.playerZ + mz * 6.2 * dt;

  // Keep on island
  const distFromCenter = Math.hypot(nx, nz);
  if (distFromCenter > ISLAND_RADIUS) {
    nx = (nx / distFromCenter) * ISLAND_RADIUS;
    nz = (nz / distFromCenter) * ISLAND_RADIUS;
  }

  // Tree trunk collision
  for (const t of state.trees) {
    const dx = nx - t.x;
    const dz = nz - t.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.95 && d > 0.0001) {
      const push = 0.95 - d;
      nx += (dx / d) * push;
      nz += (dz / d) * push;
    }
  }

  state.playerX = nx;
  state.playerZ = nz;

  // Gather fruits & seashells
  for (const g of state.gatherables) {
    if (g.collected) continue;
    if (Math.hypot(state.playerX - g.x, state.playerZ - g.z) < 1.25) {
      g.collected = true;
      if (g.kind === 'fruit') {
        state.fruits++;
        state.fruitsGathered++;
        state.lastMessage = '과일을 주웠습니다!';
      } else {
        state.shells++;
        state.shellsGathered++;
        state.lastMessage = '조개껍데기를 주웠습니다!';
      }
    }
  }

  state.nearPlaza = Math.hypot(state.playerX, state.playerZ) <= PLAZA_RADIUS;

  if (input.interact) {
    input.interact = false; // edge-trigger
    if (!state.nearPlaza) {
      state.lastMessage = '중앙 모닥불 광장으로 이동해 [E]를 누르세요';
    } else {
      const nextCraft = state.decorations.find(
        (d) => !d.built && state.fruits >= d.fruitCost && state.shells >= d.shellCost,
      );
      if (nextCraft) {
        state.fruits -= nextCraft.fruitCost;
        state.shells -= nextCraft.shellCost;
        nextCraft.built = true;
        state.builtCount++;
        state.lastMessage = `✨ ${nextCraft.label} 제작 완료!`;
        if (state.builtCount >= state.decorations.length) {
          state.status = 'won';
          state.lastMessage = '🏝️ 섬 꾸미기 완성!';
        }
      } else {
        const needed = state.decorations.find((d) => !d.built);
        if (needed) {
          state.lastMessage = `${needed.label} 제작에 과일 ${needed.fruitCost}, 조개 ${needed.shellCost} 필요`;
        }
      }
    }
  }
}
