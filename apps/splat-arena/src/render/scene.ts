/** Splat Arena 3D 렌더러 — L0. ResourceTracker 경유 */
import * as THREE from 'three';
import {
  ARENA_HALF,
  GRID_SIZE,
  TILE_SIZE,
  type SplatState,
} from '../core/game';
import type { ResourceTracker } from './resourceTracker';
import { STYLE_TOKENS } from './styleTokens';

export interface SplatScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sync(state: SplatState): void;
}

const NEUTRAL_COLOR = new THREE.Color(STYLE_TOKENS.highlight);
const PLAYER_INK_COLOR = new THREE.Color('#ffea00'); // Neon yellow ink
const RIVAL_INK_COLOR = new THREE.Color('#7b2cbf');  // Vivid purple ink

export function createScene(tracker: ResourceTracker, initial: SplatState): SplatScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(STYLE_TOKENS.sky);
  scene.fog = new THREE.Fog(STYLE_TOKENS.haze, 22, 55);

  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 100);
  camera.position.set(0, 14, 15);
  camera.lookAt(0, 0, 0);

  const hemi = tracker.track(new THREE.HemisphereLight(STYLE_TOKENS.sky, STYLE_TOKENS.shadow, 0.95));
  scene.add(hemi);
  const sun = tracker.track(new THREE.DirectionalLight(STYLE_TOKENS.highlight, 1.15));
  sun.position.set(8, 16, 10);
  scene.add(sun);

  // Arena base border
  const baseGeo = tracker.track(new THREE.BoxGeometry(ARENA_HALF * 2 + 1.2, 0.4, ARENA_HALF * 2 + 1.2));
  const baseMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.shadow }));
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.position.y = -0.22;
  scene.add(baseMesh);

  // 8x8 Turf tiles via InstancedMesh (1 draw call!)
  const tileGeo = tracker.track(new THREE.BoxGeometry(TILE_SIZE * 0.94, 0.08, TILE_SIZE * 0.94));
  const tileMat = tracker.track(new THREE.MeshToonMaterial({ color: 0xffffff }));
  const tileInst = new THREE.InstancedMesh(tileGeo, tileMat, GRID_SIZE * GRID_SIZE);
  const dummy = new THREE.Object3D();
  for (let row = 0; row < GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      const idx = row * GRID_SIZE + col;
      dummy.position.set(
        -ARENA_HALF + (col + 0.5) * TILE_SIZE,
        0.02,
        -ARENA_HALF + (row + 0.5) * TILE_SIZE,
      );
      dummy.updateMatrix();
      tileInst.setMatrixAt(idx, dummy.matrix);
      tileInst.setColorAt(idx, NEUTRAL_COLOR);
    }
  }
  tileInst.instanceMatrix.needsUpdate = true;
  if (tileInst.instanceColor) tileInst.instanceColor.needsUpdate = true;
  scene.add(tileInst);

  // Obstacles
  const obMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.accent }));
  for (const ob of initial.obstacles) {
    const geo = tracker.track(new THREE.BoxGeometry(ob.halfW * 2, 1.3, ob.halfD * 2));
    const mesh = new THREE.Mesh(geo, obMat);
    mesh.position.set(ob.x, 0.65, ob.z);
    scene.add(mesh);
  }

  // Player + ink tank backpack
  const playerGroup = new THREE.Group();
  const bodyGeo = tracker.track(new THREE.CapsuleGeometry(0.4, 0.6, 4, 10));
  const playerMat = tracker.track(new THREE.MeshToonMaterial({ color: PLAYER_INK_COLOR }));
  const playerBody = new THREE.Mesh(bodyGeo, playerMat);
  playerBody.position.y = 0.7;
  playerGroup.add(playerBody);

  const tankGeo = tracker.track(new THREE.CylinderGeometry(0.18, 0.18, 0.55, 10));
  const tankMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.highlight }));
  const tankMesh = new THREE.Mesh(tankGeo, tankMat);
  tankMesh.position.set(0, 0.75, 0.38);
  playerGroup.add(tankMesh);
  scene.add(playerGroup);

  // Rival bots
  const botGeo = tracker.track(new THREE.CapsuleGeometry(0.4, 0.55, 4, 10));
  const botMat = tracker.track(new THREE.MeshToonMaterial({ color: RIVAL_INK_COLOR }));
  const botMeshes = initial.bots.map(() => {
    const m = new THREE.Mesh(botGeo, botMat);
    m.position.y = 0.68;
    scene.add(m);
    return m;
  });

  // Ink blobs pool
  const blobGeo = tracker.track(new THREE.SphereGeometry(0.24, 8, 8));
  const pBlobMat = tracker.track(new THREE.MeshToonMaterial({ color: PLAYER_INK_COLOR }));
  const rBlobMat = tracker.track(new THREE.MeshToonMaterial({ color: RIVAL_INK_COLOR }));
  const blobMeshes = initial.blobs.map(() => {
    const m = new THREE.Mesh(blobGeo, pBlobMat);
    m.visible = false;
    scene.add(m);
    return m;
  });

  return {
    scene,
    camera,
    sync(state: SplatState): void {
      // Update tile colors
      for (let i = 0; i < state.tiles.length; i++) {
        const owner = state.tiles[i];
        const col = owner === 1 ? PLAYER_INK_COLOR : owner === 2 ? RIVAL_INK_COLOR : NEUTRAL_COLOR;
        tileInst.setColorAt(i, col);
      }
      if (tileInst.instanceColor) tileInst.instanceColor.needsUpdate = true;

      playerGroup.position.set(state.playerX, 0, state.playerZ);
      playerGroup.rotation.y = Math.atan2(-state.facingX, -state.facingZ);
      tankMesh.scale.y = Math.max(0.15, state.ink / 100);

      for (let i = 0; i < state.bots.length; i++) {
        const b = state.bots[i];
        const m = botMeshes[i];
        m.position.set(b.x, 0.68, b.z);
      }

      for (let i = 0; i < state.blobs.length; i++) {
        const b = state.blobs[i];
        const m = blobMeshes[i];
        m.visible = b.active;
        if (b.active) {
          m.position.set(b.x, b.y, b.z);
          m.material = b.owner === 1 ? pBlobMat : rBlobMat;
        }
      }

      camera.position.x = THREE.MathUtils.lerp(camera.position.x, state.playerX * 0.35, 0.08);
      camera.lookAt(state.playerX * 0.25, 0, state.playerZ * 0.25);
    },
  };
}
