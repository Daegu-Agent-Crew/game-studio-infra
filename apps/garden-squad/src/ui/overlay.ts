/** Garden Squad Defense HUD 오버레이 — L0. ui는 core만 임포트 */
import { TOTAL_WAVES, TOWER_COSTS, type GardenState } from '../core/game';

export interface Overlay {
  update(state: GardenState): void;
}

export function createOverlay(hud: HTMLElement): Overlay {
  let lastKey = '';
  return {
    update(state: GardenState): void {
      const sel =
        state.selectedTower === 'red'
          ? `[1]레드(${TOWER_COSTS.red})`
          : state.selectedTower === 'blue'
            ? `[2]블루빙결(${TOWER_COSTS.blue})`
            : `[3]캡틴광역(${TOWER_COSTS.captain})`;
      const next = `Garden Squad Defense | 웨이브 ${state.wave}/${TOTAL_WAVES} | 🛡️ 기지 HP ${state.podHp}/${state.maxPodHp} | 💧 이슬 ${state.nectar} | 점수 ${state.score} | 선택: ${sel} · ${state.lastMessage} · 이동:WASD 투척:Space/클릭 배치:E 선택:1/2/3 재시작:R`;
      if (next !== lastKey) {
        lastKey = next;
        hud.textContent = next;
      }
    },
  };
}
