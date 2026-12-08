/** HD-2D 스프라이트 빌보드 애니메이션 — PR-I (Gemini 4종 시트)
 *  idle/walk_1/walk_2/attack 4프레임 — 개체별 텍스처 clone offset 스위칭 */
import * as THREE from 'three';
import type { ResourceTracker } from './resourceTracker';

export type SpriteKind = 'minion-melee' | 'minion-ranged' | 'abyss-dragon' | 'ranger';

interface EntLike {
  id: number;
  kind: string;
  team: string;
  x: number;
  y: number;
  r: number;
  range?: number;
  moving?: boolean;
  atkAnim?: number;
  dead?: boolean;
}

const SHEETS: Record<SpriteKind, string> = {
  'minion-melee': 'assets/sprites/minion-melee-hd2d-sheet.png',
  'minion-ranged': 'assets/sprites/minion-ranged-hd2d-sheet.png',
  'abyss-dragon': 'assets/sprites/abyss-dragon-hd2d-sheet.png',
  ranger: 'assets/sprites/ranger-hd2d-sheet.png',
};

// 프레임 인덱스: 0=idle, 1=walk_1, 2=walk_2, 3=attack/breath
const FRAME_WALK1 = 1;
const FRAME_WALK2 = 2;
const FRAME_ATTACK = 3;

export interface Billboard {
  mesh: THREE.Mesh;
  update(ent: EntLike, time: number): void;
}

export interface BillboardSystem {
  group: THREE.Group;
  billboards: Map<number, Billboard>;
  sync(run: { ents: EntLike[] }): void;
  faceCamera(camera: THREE.Camera): void;
  get loadFailed(): boolean;
}

export function createBillboardSystem(tracker: ResourceTracker): BillboardSystem {
  const group = new THREE.Group();
  const billboards = new Map<number, Billboard>();
  const texLoader = new THREE.TextureLoader();
  let loadFailed = false;

  const texCache = new Map<SpriteKind, THREE.Texture>();
  const geo = tracker.track(new THREE.PlaneGeometry(1, 1));

  function textureFor(kind: SpriteKind): THREE.Texture {
    if (texCache.has(kind)) return texCache.get(kind)!;
    const tex = tracker.track(texLoader.load(SHEETS[kind], undefined, undefined, () => {
      loadFailed = true;
      console.warn('PR-I: sheet load failed —', SHEETS[kind]);
    }));
    tex.magFilter = THREE.LinearFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    // 가로 스트립 4프레임 — 개체 clone에서 repeat 설정
    texCache.set(kind, tex);
    return tex;
  }

  function entSpriteKind(e: EntLike): SpriteKind | null {
    if (e.kind === 'boss') return 'abyss-dragon';
    if (e.kind === 'minion') {
      // 근접(320)·원거리(480) 구분 — range 기준
      return (e.range ?? 0) > 400 ? 'minion-ranged' : 'minion-melee';
    }
    return null; // 캡틴·캐논·타워 등은 기존 메시 유지
  }

  function createBillboard(kind: SpriteKind, entId: number): Billboard {
    const tex = textureFor(kind);
    // 개체별 clone — 프레임 offset 독립 제어
    const clone = tracker.track(tex.clone());
    clone.needsUpdate = true;
    clone.repeat.set(1 / 4, 1);
    const isBoss = kind === 'abyss-dragon';
    const s = isBoss ? 2.4 : 0.9;
    const mat = tracker.track(new THREE.MeshBasicMaterial({
      map: clone,
      transparent: true,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
    }));
    const mesh = tracker.track(new THREE.Mesh(geo, mat));
    mesh.scale.set(s, s, 1);
    mesh.castShadow = false; // 빌보드 그림자 없음 (SwiftShader 절약)
    group.add(mesh);
    let lastFrame = -1;
    const walkFlip = entId % 2 === 0; // 개체별 위상 분산
    return {
      mesh,
      update(ent: EntLike, time: number): void {
        let frame = 0; // idle
        if ((ent.atkAnim ?? 0) > 0) frame = FRAME_ATTACK;
        else if (ent.moving) {
          const phase = Math.floor(time * 6) + (walkFlip ? 1 : 0);
          frame = phase % 2 === 0 ? FRAME_WALK1 : FRAME_WALK2;
        }
        if (frame !== lastFrame) {
          lastFrame = frame;
          clone.offset.x = frame / 4;
        }
      },
    };
  }

  const alive = new Set<number>();
  function sync(run: { ents: EntLike[] }): void {
    const t = performance.now() / 1000;
    for (const e of run.ents) {
      if (e.dead) continue;
      const kind = entSpriteKind(e);
      if (!kind) continue;
      alive.add(e.id);
      let bb = billboards.get(e.id);
      if (!bb) {
        bb = createBillboard(kind, e.id);
        billboards.set(e.id, bb);
      }
      bb.update(e, t);
    }
    for (const [id, bb] of billboards) {
      if (!alive.has(id)) {
        group.remove(bb.mesh);
        billboards.delete(id);
      }
    }
    alive.clear();
  }

  function faceCamera(camera: THREE.Camera): void {
    for (const [, bb] of billboards) {
      bb.mesh.quaternion.copy(camera.quaternion);
    }
  }

  return {
    group,
    billboards,
    sync,
    faceCamera,
    get loadFailed(): boolean { return loadFailed; },
  };
}
