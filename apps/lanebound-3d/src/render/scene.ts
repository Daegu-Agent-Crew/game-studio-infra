/** lanebound-3d 전장 — PR-E. B안 KayKit + 지형·타워·넥서스 3D (스펙 §4 L1·L2)
 *  지형: 3단 계단 + 레인 밝은 바닥 + 강(애니메이션) + 수풀 인스턴스
 *  타워: 기단 + 부유 결정 · 넥서스/포탈: 링 + 소용돌이
 *  캐릭터: B안 KayKit GLB (fallback: 절차 메시) */
import * as THREE from 'three';
import type { ResourceTracker } from './resourceTracker';
import { PX_TO_M, PX_ORIGIN_X, PX_ORIGIN_Y, WORLD_W, WORLD_D } from '../core/coords';
import { loadCharacter, createFallbackCharacter } from './characterLoader';
import { createEffectsRenderer } from './effects';
import { createBillboardSystem, type BillboardSystem } from './billboard';

interface Ent { id: number; kind: string; team: string; x: number; y: number; r: number; hp: number; maxHp: number; dead: boolean; lane?: number; }
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
interface Run { ents: Ent[]; champ: Ent; wave: number; time: number; zones: any[]; projs: any[]; texts: any[]; hitstop: number; shake: number; flash: number; [k: string]: any; }

const TEAM_COLOR = { ally: 0x57e8ff, enemy: 0xff5f8a };
const TEAM_COLOR_DARK = { ally: 0x2a6a80, enemy: 0x802a3c };

export interface LaneboundScene {
  getEffects?(): { syncZones(r: unknown): void; syncProjs(r: unknown): void; syncTexts(r: unknown): void; getShake(r: unknown): [number, number]; };
  billboards?: BillboardSystem;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sync(run: Run): void;
  updateAnimations(dt: number): void;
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

  // ===== 라이트 (스펙 §4 Layer 1) =====
  scene.add(tracker.track(new THREE.HemisphereLight(0x84a8b1, 0x86ad8d, 0.85)));
  const dir = tracker.track(new THREE.DirectionalLight(0xd9e4c9, 2.1));
  dir.position.set(12, 16, 10);
  dir.castShadow = true;
  dir.shadow.mapSize.set(512, 512);
  scene.add(dir);

  // ===== 지형 (스펙 §4 Layer 2) =====
  // 바닥 (전체)
  const ground = tracker.track(new THREE.Mesh(
    tracker.track(new THREE.PlaneGeometry(WORLD_W, WORLD_D)),
    tracker.track(new THREE.MeshLambertMaterial({ color: 0x86ad8d }))
  ));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // 단차 지형 (간소화 — SwiftShader 메모리 한계 대응)
  const stepMat1 = tracker.track(new THREE.MeshLambertMaterial({ color: 0x86ad8d }));
  const stepMat2 = tracker.track(new THREE.MeshLambertMaterial({ color: 0x7a9a80 }));
  for (const [h, mat] of [[0.15, stepMat1], [0.30, stepMat2]] as [number, THREE.Material][]) {
    const step = tracker.track(new THREE.Mesh(
      tracker.track(new THREE.BoxGeometry(WORLD_W, h, WORLD_D * 0.3, 1, 1, 1)),
      mat
    ));
    step.position.set(0, h / 2, -WORLD_D * 0.3);
    step.receiveShadow = true;
    scene.add(step);
  }

  // 강 (스펙: CFG.river y0=556, y1=722 → 3.32m 폭, 커스텀 셰이더)
  const riverY0 = (556 - PX_ORIGIN_Y) * PX_TO_M;
  const riverY1 = (722 - PX_ORIGIN_Y) * PX_TO_M;
  const riverH = riverY1 - riverY0;
  const riverMat = tracker.track(new THREE.MeshLambertMaterial({
    color: 0x4a90a4,
    transparent: true,
    opacity: 0.8,
  }));
  const river = tracker.track(new THREE.Mesh(
    tracker.track(new THREE.PlaneGeometry(WORLD_W, riverH)),
    riverMat
  ));
  river.rotation.x = -Math.PI / 2;
  river.position.set(0, 0.02, (riverY0 + riverY1) / 2);
  scene.add(river);

  // 수풀 (스펙: InstancedMesh — 간단 버전)
  const bushGeo = tracker.track(new THREE.SphereGeometry(0.25, 6, 4));
  const bushMat = tracker.track(new THREE.MeshLambertMaterial({ color: 0xaac982 }));
  const bushPositions: [number, number][] = [
    [(-446 + PX_ORIGIN_X) * PX_TO_M, (448 - PX_ORIGIN_Y) * PX_TO_M],
    [(954 - PX_ORIGIN_X) * PX_TO_M, (448 - PX_ORIGIN_Y) * PX_TO_M],
    [(-446 + PX_ORIGIN_X) * PX_TO_M, (856 - PX_ORIGIN_Y) * PX_TO_M],
    [(954 - PX_ORIGIN_X) * PX_TO_M, (856 - PX_ORIGIN_Y) * PX_TO_M],
  ];
  for (const [bx, bz] of bushPositions) {
    for (let i = 0; i < 2; i++) {
      const b = tracker.track(new THREE.Mesh(bushGeo, bushMat));
      b.position.set(bx + (i % 2) * 0.4 - 0.2, 0.15, bz + Math.floor(i / 2) * 0.4 - 0.2);
      b.scale.setScalar(0.8 + i * 0.3);
      scene.add(b);
    }
  }

  // ===== 엔티티 렌더 =====
  const mixers: THREE.AnimationMixer[] = [];
  const effects = createEffectsRenderer(tracker);
  scene.add(effects.group);
  const billboards = createBillboardSystem(tracker);
  scene.add(billboards.group);
  const entMeshes = new Map<number, THREE.Object3D>();

  // 챔피언 B안 — KayKit mage (플레이어)
  const playerGroup = new THREE.Group();
  scene.add(playerGroup);
  let _playerLoaded = false;
  loadCharacter(
    tracker,
    'assets/cc0-3d/kaykit-mage.glb',
    (char) => {
      char.scene.position.set(0, 0, 0);
      playerGroup.add(char.scene);
      if (char.mixer) mixers.push(char.mixer);
      _playerLoaded = true;
      console.log('PR-E: Player KayKit mage loaded');
    },
    () => {
      const fb = createFallbackCharacter(tracker, TEAM_COLOR.ally, 1.75);
      playerGroup.add(fb);
      console.log('PR-E: Player fallback (procedural)');
    }
  );

  // 적 챔피언 B안 — KayKit knight
  const enemyGroup = new THREE.Group();
  scene.add(enemyGroup);
  let _enemyLoaded = false;
  loadCharacter(
    tracker,
    'assets/cc0-3d/kaykit-knight.glb',
    (char) => {
      char.scene.position.set(0, 0, -8);
      enemyGroup.add(char.scene);
      if (char.mixer) mixers.push(char.mixer);
      _enemyLoaded = true;
    },
    () => {
      const fb = createFallbackCharacter(tracker, TEAM_COLOR.enemy, 1.95);
      fb.position.set(0, 0, -8);
      enemyGroup.add(fb);
    }
  );

  // 타워/기물/미니언 — 개별 메시 (ID 기반)
  const towerGeo = tracker.track(new THREE.CylinderGeometry(0.3, 0.4, 2.8, 8));
  const crystalGeo = tracker.track(new THREE.OctahedronGeometry(0.25, 0));
  const boxGeo = tracker.track(new THREE.BoxGeometry(1, 1, 1));
  const matCache = new Map<string, THREE.MeshLambertMaterial>();
  function matFor(team: string, kind?: string): THREE.MeshLambertMaterial {
    const key = team + ':' + (kind || '');
    if (!matCache.has(key)) {
      const col = kind === 'crystal'
        ? (team === 'ally' ? 0x57e8ff : 0xff5f8a)
        : (team === 'ally' ? TEAM_COLOR_DARK.ally : TEAM_COLOR_DARK.enemy);
      matCache.set(key, tracker.track(new THREE.MeshLambertMaterial({ color: col, emissive: kind === 'crystal' ? col : 0x000000, emissiveIntensity: kind === 'crystal' ? 0.4 : 0 })));
    }
    return matCache.get(key)!;
  }

  function sync(run: Run): void {
    const alive = new Set<number>();
    for (const e of run.ents) {
      if (e.dead || e.hp <= 0) continue;
      alive.add(e.id);
      const [mx, mz] = pxToM(e.x, e.y);

      if (e.kind === 'minion' || e.kind === 'boss') {
        // PR-I: HD-2D 빌보드 — 미니언·보스
        billboards.sync({ ents: [e] });
        const bb = billboards.billboards.get(e.id);
        if (bb) {
          const bob = e.kind === 'boss' ? 1.2 : 0.45;
          bb.mesh.position.set(mx, bob, mz);
        }
        continue;
      }

      if (e.kind === 'champ') {
        // 플레이어 — KayKit 또는 fallback
        playerGroup.position.set(mx, 0, mz);
        continue;
      }

      let mesh = entMeshes.get(e.id);
      if (!mesh) {
        if (e.kind === 'tower') {
          // 타워: 기단 + 결정
          const g = new THREE.Group();
          const base = tracker.track(new THREE.Mesh(towerGeo, matFor(e.team)));
          base.position.y = 1.4;
          base.castShadow = true;
          g.add(base);
          const crystal = tracker.track(new THREE.Mesh(crystalGeo, matFor(e.team, 'crystal')));
          crystal.position.y = 3.0;
          g.add(crystal);
          mesh = g;
        } else if (e.kind === 'nexus' || e.kind === 'portal') {
          // 넥서스/포탈: 큰 육면체 + 링
          const g = new THREE.Group();
          const core = tracker.track(new THREE.Mesh(
            tracker.track(new THREE.CylinderGeometry(e.r * PX_TO_M, e.r * PX_TO_M * 1.2, 2.5, 8)),
            matFor(e.team, 'crystal')
          ));
          core.position.y = 1.25;
          core.castShadow = true;
          g.add(core);
          const ring = tracker.track(new THREE.Mesh(
            tracker.track(new THREE.TorusGeometry(e.r * PX_TO_M * 1.3, 0.05, 4, 12)),
            matFor(e.team, 'crystal')
          ));
          ring.rotation.x = Math.PI / 2;
          ring.position.y = 3.0;
          g.add(ring);
          mesh = g;
        } else {
          // 미니언/캡틴/기타 — 박스
          const h = e.kind === 'captain' ? 1.2 : e.kind === 'boss' ? 2.0 : 0.7;
          const w = Math.max(0.15, e.r * PX_TO_M * 1.8);
          const m = tracker.track(new THREE.Mesh(boxGeo, matFor(e.team)));
          m.scale.set(w, h, w);
          m.castShadow = true;
          mesh = m;
        }
        scene.add(mesh);
        entMeshes.set(e.id, mesh);
      }
      mesh.position.set(mx, mesh instanceof THREE.Mesh ? mesh.scale.y / 2 : 0, mz);
    }
    // 빌보드 카메라 정면 유지
    billboards.faceCamera(camera);
    // 스킬 이펙트 (zones/projs/texts)
    effects.syncZones(run);
    effects.syncProjs(run);
    effects.syncTexts(run);
    // 죽은 엔티티 제거 (빌보드 포함)
    billboards.sync({ ents: [] });
    for (const [id, mesh] of entMeshes) {
      if (!alive.has(id)) {
        scene.remove(mesh);
        entMeshes.delete(id);
      }
    }
  }

  function updateAnimations(dt: number): void {
    for (const m of mixers) m.update(dt);
  }

  sync(initialRun);
  return {
    scene,
    camera,
    sync,
    getEffects: () => effects,
    billboards,
    updateAnimations,
    dispose(): void {
      tracker.disposeAll();
    },
  };
}
