/** lanebound-3d HUD — PR-C. 코어 상태 표시 (core만 import — 경계 규칙) */
interface Run { wave: number; cs: number; gold: number; time: number; champ: { level: number; hp: number; maxHp: number } }

export interface Overlay {
  update(run: Run): void;
}

export function createOverlay(hud: HTMLElement): Overlay {
  let last = -1;
  return {
    update(run: Run): void {
      const tick = Math.floor(run.time * 60);
      if (tick - last < 15) return;
      last = tick;
      hud.textContent =
        'W' + String(run.wave).padStart(2, '0') +
        ' · CS ' + run.cs +
        ' · Gold ' + Math.floor(run.gold) +
        ' · Lv' + run.champ.level +
        ' · HP ' + Math.floor(run.champ.hp) + '/' + Math.floor(run.champ.maxHp);
    },
  };
}
