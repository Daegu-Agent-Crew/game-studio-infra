/** Garden Squad Defense 모바일 투명 터치 컨트롤 — L0. ui는 core만 임포트 */
import { TOWER_COSTS, type GardenState, type SquadInput, type TowerKind } from '../core/game';

export interface TouchControls {
  sync(state: GardenState): void;
}

export function createTouchControls(
  root: HTMLElement,
  input: SquadInput,
  onRestart: () => void,
): TouchControls {
  root.innerHTML = `
    <div id="joy-zone" class="tc-joy" aria-label="이동 조이스틱">
      <div id="joy-knob" class="tc-knob"></div>
    </div>
    <div class="tc-right">
      <div class="tc-towers">
        <button type="button" class="tc-pill" data-tower="red">1 레드 ${TOWER_COSTS.red}</button>
        <button type="button" class="tc-pill" data-tower="blue">2 블루 ${TOWER_COSTS.blue}</button>
        <button type="button" class="tc-pill" data-tower="captain">3 캡틴 ${TOWER_COSTS.captain}</button>
      </div>
      <div class="tc-actions">
        <button type="button" id="btn-deploy" class="tc-btn tc-btn-build">배치</button>
        <button type="button" id="btn-throw" class="tc-btn tc-btn-throw">투척</button>
      </div>
    </div>
    <button type="button" id="btn-restart" class="tc-restart" aria-label="재시작">↻</button>
  `;

  const joyZone = root.querySelector<HTMLElement>('#joy-zone')!;
  const joyKnob = root.querySelector<HTMLElement>('#joy-knob')!;
  const btnThrow = root.querySelector<HTMLButtonElement>('#btn-throw')!;
  const btnDeploy = root.querySelector<HTMLButtonElement>('#btn-deploy')!;
  const btnRestart = root.querySelector<HTMLButtonElement>('#btn-restart')!;
  const towerBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-tower]'));

  let joyPointerId: number | null = null;
  const maxR = 38;

  const resetJoy = (): void => {
    joyPointerId = null;
    joyKnob.style.transform = 'translate(0px, 0px)';
    input.up = false;
    input.down = false;
    input.left = false;
    input.right = false;
  };

  const updateJoy = (clientX: number, clientY: number): void => {
    const rect = joyZone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 0 ? Math.cos(angle) * clamped : 0;
    const ky = dist > 0 ? Math.sin(angle) * clamped : 0;
    joyKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;

    const dead = 10;
    input.left = dx < -dead;
    input.right = dx > dead;
    input.up = dy < -dead;
    input.down = dy > dead;
  };

  joyZone.addEventListener('pointerdown', (e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    joyPointerId = e.pointerId;
    joyZone.setPointerCapture(e.pointerId);
    updateJoy(e.clientX, e.clientY);
  });
  joyZone.addEventListener('pointermove', (e: PointerEvent) => {
    if (e.pointerId !== joyPointerId) return;
    e.preventDefault();
    updateJoy(e.clientX, e.clientY);
  });
  joyZone.addEventListener('pointerup', (e: PointerEvent) => {
    if (e.pointerId === joyPointerId) resetJoy();
  });
  joyZone.addEventListener('pointercancel', (e: PointerEvent) => {
    if (e.pointerId === joyPointerId) resetJoy();
  });

  btnThrow.addEventListener('pointerdown', (e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    input.throwSquad = true;
    btnThrow.classList.add('active');
  });
  const stopThrow = (): void => {
    input.throwSquad = false;
    btnThrow.classList.remove('active');
  };
  btnThrow.addEventListener('pointerup', stopThrow);
  btnThrow.addEventListener('pointercancel', stopThrow);
  btnThrow.addEventListener('pointerleave', stopThrow);

  btnDeploy.addEventListener('pointerdown', (e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    input.deployTower = true;
  });

  btnRestart.addEventListener('pointerdown', (e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onRestart();
  });

  for (const btn of towerBtns) {
    btn.addEventListener('pointerdown', (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const kind = btn.dataset.tower as TowerKind | undefined;
      if (kind) input.selectTower = kind;
    });
  }

  let lastSelected: TowerKind | '' = '';
  let lastCanAfford = '';

  return {
    sync(state: GardenState): void {
      const affordKey = `${state.nectar >= TOWER_COSTS.red}${state.nectar >= TOWER_COSTS.blue}${state.nectar >= TOWER_COSTS.captain}`;
      if (state.selectedTower === lastSelected && affordKey === lastCanAfford) return;
      lastSelected = state.selectedTower;
      lastCanAfford = affordKey;
      for (const btn of towerBtns) {
        const kind = btn.dataset.tower as TowerKind;
        btn.classList.toggle('selected', kind === state.selectedTower);
        btn.classList.toggle('ready', state.nectar >= TOWER_COSTS[kind]);
      }
    },
  };
}
