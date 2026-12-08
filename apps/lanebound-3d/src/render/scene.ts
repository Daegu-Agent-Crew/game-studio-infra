/** lanebound-3d 골격 씬 — PR-A. 바닥+경계만 (지형은 PR-E). tracker 경유 (헌법 3조) */
import * as THREE from 'three';
import type { ResourceTracker } from './resourceTracker';

export interface GameScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update(tick: number): void;
  dispose(): void;
}

export function createScene(tracker: ResourceTracker): GameScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x84a8b1); // 스펙 sky 팔레트

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.set(0, 2.2, 6);
  camera.lookAt(0, 0.5, 0);

  const light = tracker.track(new THREE.DirectionalLight(0xffffff, 2));
  light.position.set(3, 4, 5);
  scene.add(light);
  scene.add(tracker.track(new THREE.AmbientLight(0xffffff, 0.4)));

  const geo = tracker.track(new THREE.BoxGeometry(1, 1, 1));
  const mat = tracker.track(new THREE.MeshStandardMaterial({ color: 0x3a86ff }));
  const box = new THREE.Mesh(geo, mat);
  box.visible = false; // 골격: 숨김 (지형·캐릭터는 PR-E/F)
  box.position.y = 0.5;
  scene.add(box);

  const ground = new THREE.Mesh(
    tracker.track(new THREE.PlaneGeometry(20, 20)),
    tracker.track(new THREE.MeshStandardMaterial({ color: 0x222233 }))
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  return {
    scene,
    camera,
    update(tick: number): void {
      box.rotation.y = tick * 0.02;
    },
    dispose(): void {
      tracker.disposeAll();
    },
  };
}
