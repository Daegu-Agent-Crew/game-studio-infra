/** 명령 객체 계약 — 모든 입력은 { tick, type, ... } (스펙 §3.2 트리) */
export type Cmd =
  | { tick: number; type: 'move'; dx: number; dy: number }
  | { tick: number; type: 'aim'; x: number; y: number }
  | { tick: number; type: 'aimEnd' }
  | { tick: number; type: 'cast'; slot: 'q' | 'w' | 'e' | 'r' }
  | { tick: number; type: 'build'; padIndex: number; towerType: 'laser' | 'frost' | 'barracks' }
  | { tick: number; type: 'upgrade'; padIndex: number }
  | { tick: number; type: 'recall' }
  | { tick: number; type: 'takePack' }
  | { tick: number; type: 'reroll' };

/** main.ts가 명령을 State에 적용하는 표준 순서 (PR-C에서 구현) */
export const CMD_ORDER: ReadonlyArray<Cmd['type']> = ['move', 'aim', 'aimEnd', 'cast', 'build', 'upgrade', 'recall', 'takePack', 'reroll'];
