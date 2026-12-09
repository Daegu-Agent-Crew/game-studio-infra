/** Kirby Ruins 3D 렌더러 — L0. ResourceTracker 경유 */
import * as THREE from 'three';
import { ARENA_LIMIT, type KirbyState } from '../core/game';
import type { ResourceTracker } from './resourceTracker';
import { STYLE_TOKENS } from './styleTokens';

export interface KirbyScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sync(state: KirbyState): void;
}

export function createScene(tracker: ResourceTracker, initial: KirbyState): KirbyScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(STYLE_TOKENS.sky);
  scene.fog = new THREE.Fog(STYLE_TOKENS.haze, 24, 58);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 13, 18);

  const hemi = tracker.track(new THREE.HemisphereLight(STYLE_TOKENS.sky, STYLE_TOKENS.shadow, 0.95));
  scene.add(hemi);
  const sun = tracker.track(new THREE.DirectionalLight(STYLE_TOKENS.highlight, 1.2));
  sun.position.set(9, 18, 11);
  scene.add(sun);

  // Overgrown ruins floor
  const floorGeo = tracker.track(new THREE.BoxGeometry(ARENA_LIMIT * 2 + 2, 0.6, ARENA_LIMIT * 2 + 2));
  const floorMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.terrain }));
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.3;
  scene.add(floor);

  // Mossy foliage trim around border
  const trimMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.foliage }));
  const trimGeo = tracker.track(new THREE.BoxGeometry(ARENA_LIMIT * 2 + 2.4, 0.35, 0.8));
  for (const zSign of [-1, 1]) {
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.set(0, 0.17, zSign * (ARENA_LIMIT + 0.8));
    scene.add(trim);
  }

  // Ruin pillars
  const pillarMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.shadow }));
  const capMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.foliage }));
  for (const p of initial.pillars) {
    const pGeo = tracker.track(new THREE.CylinderGeometry(p.radius * 0.92, p.radius, p.height, 10));
    const mesh = new THREE.Mesh(pGeo, pillarMat);
    mesh.position.set(p.x, p.height / 2, p.z);
    scene.add(mesh);

    const capGeo = tracker.track(new THREE.CylinderGeometry(p.radius * 1.08, p.radius * 1.05, 0.28, 10));
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.set(p.x, p.height + 0.14, p.z);
    scene.add(cap);
  }

  // Player (Kirby-inspired pink puffball)
  const playerGroup = new THREE.Group();
  const bodyGeo = tracker.track(new THREE.SphereGeometry(0.58, 16, 14));
  const bodyMat = tracker.track(new THREE.MeshToonMaterial({ color: '#ff8fab' }));
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.position.y = 0.65;
  playerGroup.add(bodyMesh);

  const footGeo = tracker.track(new THREE.SphereGeometry(0.22, 10, 8));
  const footMat = tracker.track(new THREE.MeshToonMaterial({ color: '#e63946' }));
  for (const xOff of [-0.26, 0.26]) {
    const foot = new THREE.Mesh(footGeo, footMat);
    foot.scale.set(1, 0.6, 1.35);
    foot.position.set(xOff, 0.14, -0.08);
    playerGroup.add(foot);
  }
  scene.add(playerGroup);

  // Star-Coins
  const coinGeo = tracker.track(new THREE.OctahedronGeometry(0.45, 0));
  const coinMat = tracker.track(new THREE.MeshToonMaterial({ color: '#ffd166' }));
  const coinMeshes = initial.coins.map((c) => {
    const m = new THREE.Mesh(coinGeo, coinMat);
    m.position.set(c.x, 0.75, c.z);
    scene.add(m);
    return m;
  });

  // Rolling ruin hazards
  const hazardGeo = tracker.track(new THREE.DodecahedronGeometry(0.8, 0));
  const hazardMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.accent }));
  const hazardMeshes = initial.hazards.map((h) => {
    const m = new THREE.Mesh(hazardGeo, hazardMat);
    m.position.set(h.x, 0.8, h.z);
    scene.add(m);
    return m;
  });

  // Goal Star Portal
  const portalGeo = tracker.track(new THREE.TorusGeometry(1.3, 0.22, 10, 20));
  const portalOffMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.haze }));
  const portalOnMat = tracker.track(new THREE.MeshToonMaterial({ color: '#ffd166' }));
  const portalMesh = new THREE.Mesh(portalGeo, portalOffMat);
  portalMesh.position.set(initial.portalX, 1.5, initial.portalZ);
  scene.add(portalMesh);

  return {
    scene,
    camera,
    sync(state: KirbyState): void {
      playerGroup.position.set(state.playerX, 0, state.playerZ);
      playerGroup.rotation.y = Math.atan2(-state.facingX, -state.facingZ);
      const blink = state.invulnTimer > 0 && Math.floor(state.tick / 4) % 2 === 0;
      playerGroup.visible = !blink;
      playerGroup.scale.setScalar(state.dashTimer > 0 ? 1.18 : 1.0);

      for (let i = 0; i < state.coins.length; i++) {
        const c = state.coins[i];
        const m = coinMeshes[i];
        m.visible = !c.collected;
        if (!c.collected) {
          m.rotation.y = state.tick * 0.06 + i;
          m.position.y = 0.75 + Math.sin(state.tick * 0.08 + i) * 0.14;
        }
      }

      for (let i = 0; i < state.hazards.length; i++) {
        const h = state.hazards[i];
        const m = hazardMeshes[i];
        m.position.set(h.x, 0.8, h.z);
        m.rotation.x += h.axis === 'z' ? h.dir * 0.08 : 0;
        m.rotation.z -= h.axis === 'x' ? h.dir * 0.08 : 0;
      }

      portalMesh.material = state.portalActive ? portalOnMat : portalOffMat;
      portalMesh.rotation.z = state.portalActive ? state.tick * 0.05 : 0;

      camera.position.x = THREE.MathUtils.lerp(camera.position.x, state.playerX * 0.55, 0.08);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, state.playerZ + 11.5, 0.08);
      camera.lookAt(state.playerX * 0.6, 0.5, state.playerZ - 1.5);
    },
  };
}
