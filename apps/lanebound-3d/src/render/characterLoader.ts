/** B안 KayKit 캐릭터 로더 — PR-E (회장님 확정: B안)
 *  kaykit-mage.glb → 플레이어(레인저), kaykit-knight.glb → 적 챔피언/타워 가드
 *  SwiftShader fallback: GLB 로드 실패 시 절차 메시로 자동 대체 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { ResourceTracker } from './resourceTracker';

export interface LoadedCharacter {
  scene: THREE.Group;
  mixer?: THREE.AnimationMixer;
  clips: THREE.AnimationClip[];
}

export function loadCharacter(
  tracker: ResourceTracker,
  url: string,
  onSuccess: (char: LoadedCharacter) => void,
  onFallback: () => void
): void {
  const loader = new GLTFLoader();
  loader.load(url, (gltf) => {
    const group = gltf.scene;
    group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
      }
    });
    const mixer = gltf.animations.length > 0 ? new THREE.AnimationMixer(group) : undefined;
    if (mixer && gltf.animations[0]) {
      mixer.clipAction(gltf.animations[0]).play();
    }
    onSuccess({ scene: group, mixer, clips: gltf.animations });
  }, undefined, () => {
    // SwiftShader 등 GLB 로드 실패 → 절차 메시 fallback
    onFallback();
  });
}

/** 절차 폴백 캐릭터 (GLB 실패 시) — 토션 + 팀 색 */
export function createFallbackCharacter(
  tracker: ResourceTracker,
  color: number,
  height: number
): THREE.Group {
  const g = new THREE.Group();
  const mat = tracker.track(new THREE.MeshToonMaterial({ color }));
  const body = tracker.track(new THREE.Mesh(tracker.track(new THREE.CapsuleGeometry(height * 0.15, height * 0.5, 4, 8)), mat));
  body.position.y = height * 0.5;
  body.castShadow = true;
  g.add(body);
  const head = tracker.track(new THREE.Mesh(tracker.track(new THREE.SphereGeometry(height * 0.12, 12, 8)), mat));
  head.position.y = height * 0.88;
  g.add(head);
  return g;
}
