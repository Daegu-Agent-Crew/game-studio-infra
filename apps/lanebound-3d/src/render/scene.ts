/** lanebound-3d 스텁 씬 — PR-C. 코어 State의 ents를 그레이박스로 렌더 (지형은 PR-E)
 *  좌표: PX_TO_M (0.02) — x=(px.x-700)*PX_TO_M, z=(px.y-650)*PX_TO_M (스펙 §3.4) */
import * as THREE from 'three';
import type { ResourceTracker } from './resourceTracker';
import { PX_TO_M, PX_ORIGIN_X, PX_ORIGIN_Y, WORLD_W, WORLD_D } from '../core/coords';

interface Ent { id: number; kind: string; team: string; x: number; y: number; r: number; hp: number; maxHp: number; dead: boolean; lane?: number; }
interface Run { ents: Ent[]; champ: Ent; wave: number; }

const TEAM_COLOR = { ally: 0x57e8ff, enemy: 0xff5f8a };
const KIND_HEIGHT: Record<string, number> = { champ: 1.75, minion: 0.9, cannon: 1.1, captain: 1.3, tower: 3.2, turret: 1.8, nexus: 2.6, portal: 2.8, boss: 2.2 };

export interface LaneboundScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sync(run: Run): void;
  dispose(): void;
}

function pxToM(x: number, y: number): [number, number] {
  return [(x - PX_ORIGIN_X) * PX_TO_M, (y - PX_ORIGIN_Y) * PX_TO_M];
}

export function createLaneboundScene(tracker: ResourceTracker, initialRun: Run): LaneboundScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x84a8b1);
  scene.fog = new THREE.FogExp2(0xa4aa94, 0.008);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 200);
  camera.position.set(0, 18, 14);
  camera.lookAt(0, 0, -2);

  // 라이트 (스펙 §4 Layer 1 기본 — Hemi + Dir)
  scene.add(tracker.track(new THREE.HemisphereLight(0x84a8b1, 0x86ad8d, 0.85)));
  const dir = tracker.track(new THREE.DirectionalLight(0xd9e4c9, 2.1));
  dir.position.set(12, 16, 10);
  scene.add(dir);

  // 바닥 (스펙: 28×26m)
  const ground = tracker.track(new THREE.Mesh(
    tracker.track(new THREE.PlaneGeometry(WORLD_W, WORLD_D)),
    tracker.track(new THREE.MeshLambertMaterial({ color: 0x86ad8d }))
  ));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // 동적 엔티티 메시 풀 — id → mesh 매핑으로 생성/갱신/제거
  const meshes = new Map<number, THREE.Mesh>();
  const boxGeo = tracker.track(new THREE.BoxGeometry(1, 1, 1));
  const matCache = new Map<string, THREE.MeshLambertMaterial>();
  function matFor(team: string): THREE.MeshLambertMaterial {
    if (!matCache.has(team)) {
      matCache.set(team, tracker.track(new THREE.MeshLambertMaterial({ color: TEAM_COLOR[team as keyof typeof TEAM_COLOR] ?? 0xcccccc })));
    }
    return matCache.get(team)!;
  }

  function sync(run: Run): void {
    const alive = new Set<number>();
    for (const e of run.ents) {
      if (e.dead || e.hp <= 0) continue;
      alive.add(e.id);
      let mesh = meshes.get(e.id);
      if (!mesh) {
        mesh = tracker.track(new THREE.Mesh(boxGeo, matFor(e.team)));
        scene.add(mesh);
        meshes.set(e.id, mesh);
      }
      const h = KIND_HEIGHT[e.kind] ?? 1;
      const w = Math.max(0.2, e.r * PX_TO_M * 2);
      const [mx, mz] = pxToM(e.x, e.y);
      mesh.scale.set(w, h, w);
      mesh.position.set(mx, h / 2, mz);
    }
    // 죽은 엔티티 메시 제거
    for (const [id, mesh] of meshes) {
      if (!alive.has(id)) {
        scene.remove(mesh);
        meshes.delete(id);
      }
    }
  }

  sync(initialRun);
  return {
    scene,
    camera,
    sync,
    dispose(): void {
      tracker.disposeAll();
    },
  };
}
