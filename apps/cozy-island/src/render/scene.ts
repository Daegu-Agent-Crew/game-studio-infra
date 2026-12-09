/** Cozy Island 3D 렌더러 — L0. ResourceTracker 경유 */
import * as THREE from 'three';
import { ISLAND_RADIUS, type CozyState } from '../core/game';
import type { ResourceTracker } from './resourceTracker';
import { STYLE_TOKENS } from './styleTokens';

export interface CozyScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sync(state: CozyState): void;
}

export function createScene(tracker: ResourceTracker, initial: CozyState): CozyScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(STYLE_TOKENS.sky);
  scene.fog = new THREE.Fog(STYLE_TOKENS.haze, 28, 65);

  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 120);
  camera.position.set(0, 13, 18);

  const hemi = tracker.track(new THREE.HemisphereLight(STYLE_TOKENS.sky, STYLE_TOKENS.shadow, 0.95));
  scene.add(hemi);
  const sun = tracker.track(new THREE.DirectionalLight(STYLE_TOKENS.highlight, 1.15));
  sun.position.set(10, 18, 12);
  scene.add(sun);

  // Ocean plane
  const oceanGeo = tracker.track(new THREE.CylinderGeometry(42, 42, 0.4, 32));
  const oceanMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.accent }));
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.y = -0.45;
  scene.add(ocean);

  // Sandy beach rim
  const beachGeo = tracker.track(new THREE.CylinderGeometry(ISLAND_RADIUS + 0.6, ISLAND_RADIUS + 1.2, 0.5, 32));
  const beachMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.highlight }));
  const beach = new THREE.Mesh(beachGeo, beachMat);
  beach.position.y = -0.22;
  scene.add(beach);

  // Lush meadow
  const grassGeo = tracker.track(new THREE.CylinderGeometry(ISLAND_RADIUS - 2.4, ISLAND_RADIUS - 2.1, 0.56, 32));
  const grassMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.terrain }));
  const grass = new THREE.Mesh(grassGeo, grassMat);
  grass.position.y = -0.18;
  scene.add(grass);

  // Central campfire plaza
  const plazaGeo = tracker.track(new THREE.CylinderGeometry(2.4, 2.5, 0.12, 20));
  const plazaMat = tracker.track(new THREE.MeshToonMaterial({ color: '#e9d8a6' }));
  const plaza = new THREE.Mesh(plazaGeo, plazaMat);
  plaza.position.y = 0.08;
  scene.add(plaza);

  const fireLogGeo = tracker.track(new THREE.CylinderGeometry(0.18, 0.22, 0.9, 8));
  const trunkMat = tracker.track(new THREE.MeshToonMaterial({ color: '#7f5539' }));
  const log = new THREE.Mesh(fireLogGeo, trunkMat);
  log.position.set(0, 0.24, 0);
  log.rotation.z = Math.PI / 2;
  scene.add(log);

  const flameGeo = tracker.track(new THREE.ConeGeometry(0.32, 0.75, 8));
  const flameMat = tracker.track(new THREE.MeshToonMaterial({ color: '#ff7b00' }));
  const flame = new THREE.Mesh(flameGeo, flameMat);
  flame.position.set(0, 0.58, 0);
  scene.add(flame);

  // Stylized rounded trees
  const trunkGeo = tracker.track(new THREE.CylinderGeometry(0.24, 0.34, 1.8, 8));
  const crownGeo = tracker.track(new THREE.SphereGeometry(1.15, 12, 10));
  const foliageMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.foliage }));
  for (const t of initial.trees) {
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.set(t.x, 0.9, t.z);
    scene.add(trunk);
    const crown = new THREE.Mesh(crownGeo, foliageMat);
    crown.position.set(t.x, 2.25, t.z);
    scene.add(crown);
  }

  // Player villager
  const playerGroup = new THREE.Group();
  const bodyGeo = tracker.track(new THREE.CapsuleGeometry(0.38, 0.55, 4, 10));
  const bodyMat = tracker.track(new THREE.MeshToonMaterial({ color: '#f4a261' }));
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = 0.65;
  playerGroup.add(body);

  const headGeo = tracker.track(new THREE.SphereGeometry(0.36, 12, 10));
  const headMat = tracker.track(new THREE.MeshToonMaterial({ color: '#ffe5d9' }));
  const head = new THREE.Mesh(headGeo, headMat);
  head.position.y = 1.35;
  playerGroup.add(head);
  scene.add(playerGroup);

  // Gatherables
  const fruitGeo = tracker.track(new THREE.SphereGeometry(0.3, 10, 8));
  const fruitMat = tracker.track(new THREE.MeshToonMaterial({ color: '#e63946' }));
  const shellGeo = tracker.track(new THREE.ConeGeometry(0.28, 0.42, 6));
  const shellMat = tracker.track(new THREE.MeshToonMaterial({ color: '#ffb5a7' }));
  const gatherMeshes = initial.gatherables.map((g) => {
    const m = new THREE.Mesh(
      g.kind === 'fruit' ? fruitGeo : shellGeo,
      g.kind === 'fruit' ? fruitMat : shellMat,
    );
    m.position.set(g.x, 0.42, g.z);
    scene.add(m);
    return m;
  });

  // 4 Island decorations (initially hidden until crafted)
  const decoMatA = tracker.track(new THREE.MeshToonMaterial({ color: '#ffd166' }));
  const decoMatB = tracker.track(new THREE.MeshToonMaterial({ color: '#ef476f' }));
  const decoMatC = tracker.track(new THREE.MeshToonMaterial({ color: '#4cc9f0' }));

  const decoMeshes = initial.decorations.map((d) => {
    let geo: THREE.BufferGeometry;
    let mat: THREE.Material;
    if (d.id === 'lantern') {
      geo = tracker.track(new THREE.CylinderGeometry(0.28, 0.35, 1.3, 8));
      mat = decoMatA;
    } else if (d.id === 'bench') {
      geo = tracker.track(new THREE.BoxGeometry(1.4, 0.55, 0.65));
      mat = trunkMat;
    } else if (d.id === 'flowerbed') {
      geo = tracker.track(new THREE.BoxGeometry(1.3, 0.35, 1.0));
      mat = decoMatB;
    } else {
      geo = tracker.track(new THREE.CylinderGeometry(0.7, 0.95, 1.2, 12));
      mat = decoMatC;
    }
    const m = new THREE.Mesh(geo, mat);
    m.position.set(d.x, 0.5, d.z);
    m.visible = false;
    scene.add(m);
    return m;
  });

  return {
    scene,
    camera,
    sync(state: CozyState): void {
      playerGroup.position.set(state.playerX, 0, state.playerZ);
      playerGroup.rotation.y = Math.atan2(-state.facingX, -state.facingZ);
      flame.scale.setScalar(0.9 + Math.sin(state.tick * 0.18) * 0.14);

      for (let i = 0; i < state.gatherables.length; i++) {
        const g = state.gatherables[i];
        const m = gatherMeshes[i];
        m.visible = !g.collected;
        if (!g.collected) {
          m.rotation.y = state.tick * 0.04 + i;
          m.position.y = 0.4 + Math.sin(state.tick * 0.07 + i) * 0.08;
        }
      }

      for (let i = 0; i < state.decorations.length; i++) {
        decoMeshes[i].visible = state.decorations[i].built;
      }

      camera.position.x = THREE.MathUtils.lerp(camera.position.x, state.playerX * 0.55, 0.08);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, state.playerZ + 12.5, 0.08);
      camera.lookAt(state.playerX * 0.5, 0.6, state.playerZ - 1.0);
    },
  };
}
