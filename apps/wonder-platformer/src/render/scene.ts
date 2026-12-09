/** Wonder Platformer 3D 렌더러 — L0. STYLE_TOKENS 기반 팔레트/조명 */
import * as THREE from 'three';
import type { PlatformerState } from '../core/game';
import type { ResourceTracker } from './resourceTracker';
import { STYLE_TOKENS } from './styleTokens';

export interface GameScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sync(state: PlatformerState): void;
  dispose(): void;
}

export function createScene(tracker: ResourceTracker, initial: PlatformerState): GameScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(STYLE_TOKENS.sky);
  scene.fog = new THREE.Fog(STYLE_TOKENS.haze, 18, 48);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(initial.px + 2, initial.py + 3.5, 16);

  const sun = tracker.track(new THREE.DirectionalLight(STYLE_TOKENS.highlight, 1.8));
  sun.position.set(6, 12, 10);
  scene.add(sun);
  scene.add(tracker.track(new THREE.AmbientLight(STYLE_TOKENS.sky, 0.75)));

  // Platforms
  const platMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.terrain }));
  const topMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.foliage }));
  const platMeshes = initial.platforms.map((p) => {
    const group = new THREE.Group();
    const body = new THREE.Mesh(tracker.track(new THREE.BoxGeometry(p.w, p.h, 2.6)), platMat);
    const grass = new THREE.Mesh(tracker.track(new THREE.BoxGeometry(p.w + 0.08, 0.18, 2.7)), topMat);
    grass.position.y = p.h * 0.5;
    group.add(body, grass);
    group.position.set(p.x, p.y, 0);
    scene.add(group);
    return group;
  });

  // Player (cap + body)
  const playerGroup = new THREE.Group();
  const bodyMesh = new THREE.Mesh(
    tracker.track(new THREE.CapsuleGeometry(0.35, 0.45, 4, 10)),
    tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.accent })),
  );
  const capMesh = new THREE.Mesh(
    tracker.track(new THREE.SphereGeometry(0.4, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)),
    tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.highlight })),
  );
  capMesh.position.y = 0.35;
  playerGroup.add(bodyMesh, capMesh);
  scene.add(playerGroup);

  // Coins
  const coinGeo = tracker.track(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 12));
  const coinMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.highlight, emissive: STYLE_TOKENS.accent, emissiveIntensity: 0.35 }));
  const coinMeshes = initial.coins.map((c) => {
    const m = new THREE.Mesh(coinGeo, coinMat);
    m.rotation.x = Math.PI / 2;
    m.position.set(c.x, c.y, 0);
    scene.add(m);
    return m;
  });

  // Enemies
  const enemyGeo = tracker.track(new THREE.BoxGeometry(0.8, 0.8, 0.8));
  const enemyMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.shadow }));
  const enemyMeshes = initial.enemies.map((e) => {
    const m = new THREE.Mesh(enemyGeo, enemyMat);
    m.position.set(e.x, e.y, 0);
    scene.add(m);
    return m;
  });

  // Goal Wonder Seed
  const goalMesh = new THREE.Mesh(
    tracker.track(new THREE.OctahedronGeometry(0.7, 0)),
    tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.accent, emissive: STYLE_TOKENS.highlight, emissiveIntensity: 0.45 })),
  );
  goalMesh.position.set(initial.goalX, initial.goalY, 0);
  scene.add(goalMesh);

  return {
    scene,
    camera,
    sync(state: PlatformerState): void {
      for (let i = 0; i < state.platforms.length; i += 1) {
        platMeshes[i].position.set(state.platforms[i].x, state.platforms[i].y, 0);
      }
      playerGroup.position.set(state.px, state.py, 0);
      playerGroup.visible = state.invulnTicks % 6 < 4;

      for (let i = 0; i < state.coins.length; i += 1) {
        const cm = coinMeshes[i];
        cm.visible = !state.coins[i].collected;
        cm.rotation.z = state.tick * 0.06;
      }
      for (let i = 0; i < state.enemies.length; i += 1) {
        const em = enemyMeshes[i];
        em.visible = state.enemies[i].alive;
        em.position.set(state.enemies[i].x, state.enemies[i].y, 0);
      }
      goalMesh.rotation.y = state.tick * 0.04;
      goalMesh.position.y = state.goalY + Math.sin(state.tick * 0.06) * 0.18;

      camera.position.x += (state.px + 2.5 - camera.position.x) * 0.1;
      camera.position.y += (Math.max(2.5, state.py + 2.0) - camera.position.y) * 0.08;
      camera.lookAt(camera.position.x, camera.position.y - 1.0, 0);
    },
    dispose(): void {
      tracker.disposeAll();
    },
  };
}
