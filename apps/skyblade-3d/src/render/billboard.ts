/** HD-2D 4프레임 시트 빌보드 — Gemini 시트(ranger·bruiser·minion-melee·minion-ranged·abyss-dragon)를
 *  적·보스에 그대로 사용한다. 시트 1장을 4프레임으로 잘라 텍스처 4개(종류별)를 공유한다.
 *  슬롯마다 재질 1개(색 플래시용)만 갖고, 프레임은 map 교체로 바꾼다 → 텍스처 메모리·드로우콜 절약. */
import * as THREE from 'three';
import type { ResourceTracker } from './resourceTracker';

export type SpriteKind = 'melee' | 'ranged' | 'elite' | 'ranger' | 'boss';

const SHEETS: Record<SpriteKind, string> = {
  melee: 'assets/sprites/minion-melee-hd2d-sheet.png',
  ranged: 'assets/sprites/minion-ranged-hd2d-sheet.png',
  elite: 'assets/sprites/bruiser-hd2d-sheet.png',
  ranger: 'assets/sprites/ranger-hd2d-sheet.png',
  boss: 'assets/sprites/abyss-dragon-hd2d-sheet.png',
};

const FRAME_SIZE = 256;
const FRAME_COUNT = 4;
const POOL = 18;

export interface EnemyView {
  id: number;
  kind: SpriteKind;
  x: number;
  z: number;
  moving: boolean;
  atkAnim: number;
  hitFlash: number;
  spawn: number;
  phase: number;
}

interface Slot {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  frameKind: SpriteKind | null;
  frame: number;
}

export interface BillboardSystem {
  group: THREE.Group;
  sync(enemies: EnemyView[], camera: THREE.Camera, time: number): void;
  loaded(): boolean;
}

export function createBillboards(tracker: ResourceTracker, baseUrl: string): BillboardSystem {
  const group = new THREE.Group();
  const geometry = tracker.track(new THREE.PlaneGeometry(1, 1));
  const frames: Partial<Record<SpriteKind, THREE.Texture[]>> = {};
  let readyCount = 0;

  const loader = new THREE.TextureLoader();
  for (const kind of Object.keys(SHEETS) as SpriteKind[]) {
    loader.load(`${baseUrl}${SHEETS[kind]}`, (tex) => {
      const image = tex.image as HTMLImageElement;
      const crops: THREE.Texture[] = [];
      for (let i = 0; i < FRAME_COUNT; i++) {
        const canvas = document.createElement('canvas');
        canvas.width = FRAME_SIZE;
        canvas.height = FRAME_SIZE;
        const g = canvas.getContext('2d');
        if (g) {
          g.drawImage(image, i * FRAME_SIZE, 0, FRAME_SIZE, FRAME_SIZE, 0, 0, FRAME_SIZE, FRAME_SIZE);
        }
        const crop = tracker.track(new THREE.CanvasTexture(canvas));
        crop.colorSpace = THREE.SRGBColorSpace;
        crop.magFilter = THREE.LinearFilter;
        crop.minFilter = THREE.LinearFilter;
        crop.needsUpdate = true;
        crops.push(crop);
      }
      frames[kind] = crops;
      readyCount += 1;
      tex.dispose();
    });
  }

  const slots: Slot[] = [];
  for (let i = 0; i < POOL; i++) {
    const material = tracker.track(
      new THREE.MeshBasicMaterial({
        transparent: true,
        alphaTest: 0.28,
        side: THREE.DoubleSide,
        color: 0xffffff,
      }),
    );
    const mesh = tracker.track(new THREE.Mesh(geometry, material));
    mesh.visible = false;
    mesh.frustumCulled = false;
    group.add(mesh);
    slots.push({ mesh, material, frameKind: null, frame: -1 });
  }

  const white = new THREE.Color(0xffffff);
  const flash = new THREE.Color(0xfff0f0);

  return {
    group,
    loaded(): boolean {
      return readyCount === Object.keys(SHEETS).length;
    },
    sync(enemies: EnemyView[], camera: THREE.Camera, time: number): void {
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        const e = enemies[i];
        if (!e) {
          slot.mesh.visible = false;
          slot.frameKind = null;
          slot.frame = -1;
          continue;
        }
        const set = frames[e.kind];
        if (!set) {
          slot.mesh.visible = false;
          continue;
        }
        let frame = 0;
        if (e.atkAnim > 0) frame = 3;
        else if (e.moving) frame = Math.floor(time * 6 + e.phase) % 2 === 0 ? 1 : 2;
        if (slot.frameKind !== e.kind || slot.frame !== frame) {
          slot.material.map = set[frame];
          slot.material.needsUpdate = true;
          slot.frameKind = e.kind;
          slot.frame = frame;
        }

        const isBoss = e.kind === 'boss';
        const baseScale = isBoss ? 6.0 : e.kind === 'elite' ? 3.1 : e.kind === 'ranger' ? 2.8 : 2.6;
        const pop = 0.5 + Math.min(1, e.spawn) * 0.5;
        slot.mesh.visible = true;
        slot.mesh.position.set(e.x, baseScale * 0.5 * pop - (isBoss ? 0.3 : 0.05), e.z);
        slot.mesh.scale.set(baseScale * pop, baseScale * pop, 1);
        slot.mesh.rotation.y = Math.atan2(camera.position.x - e.x, camera.position.z - e.z);

        if (e.hitFlash > 0) slot.material.color.copy(flash).multiplyScalar(1.35);
        else slot.material.color.copy(white);
      }
    },
  };
}
