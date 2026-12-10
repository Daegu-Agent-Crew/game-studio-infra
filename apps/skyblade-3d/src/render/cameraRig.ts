/** 카메라 리그(3C의 Camera) — 추적 + 트라우마 흔들림
 *  규칙: 흔들림은 카메라 로컬 **회전**만. 위치·lookAt은 흔들지 않는다(docs/game-feel-craft.md §3) */
import * as THREE from 'three';

export interface CameraRig {
  camera: THREE.PerspectiveCamera;
  resize(width: number, height: number): void;
  follow(x: number, z: number, facing: number, dt: number): void;
  update(trauma: number, tick: number): void;
  setShakeEnabled(on: boolean): void;
}

const SHAKE_MAX_RAD = 0.042; // ≈2.4°

export function createCameraRig(aspect = 1): CameraRig {
  const camera = new THREE.PerspectiveCamera(58, aspect, 0.1, 200);
  const base = new THREE.Vector3(0, 6.9, 9.6);
  const target = new THREE.Vector3(0, 1.0, 0);
  let shakeEnabled = true;
  let aspectValue = aspect;

  const applyBase = (): void => {
    // 세로(aspect<1)에서는 캐릭터가 화면에 꽉 차지 않게 뒤로 민다
    const pullBack = aspectValue < 0.8 ? 1 + (0.8 - aspectValue) * 1.0 : 1;
    camera.position.set(base.x, base.y * pullBack, base.z * pullBack);
    camera.lookAt(target);
  };
  applyBase();

  return {
    camera,
    resize(width: number, height: number): void {
      aspectValue = width / Math.max(1, height);
      camera.aspect = aspectValue;
      camera.updateProjectionMatrix();
      applyBase();
    },
    follow(x: number, z: number, facing: number, dt: number): void {
      const k = 1 - Math.exp(-dt * 6);
      // 시선을 캐릭터 앞쪽으로 조금 밀어 캐릭터를 화면 아래 1/3에 둔다
      const aheadX = x + Math.sin(facing) * 3.0;
      const aheadZ = z + Math.cos(facing) * 3.0;
      base.x += (aheadX * 0.62 - base.x) * k;
      base.z += (aheadZ * 0.45 + 9.4 - base.z) * k;
      target.x += (aheadX * 0.85 - target.x) * k;
      target.z += (aheadZ * 0.7 - target.z) * k;
      applyBase();
    },
    update(trauma: number, tick: number): void {
      if (!shakeEnabled || trauma <= 0.001) return;
      const amp = trauma * trauma * SHAKE_MAX_RAD;
      const t = tick * 0.55;
      camera.rotateY(Math.sin(t * 1.13 + 0.7) * amp);
      camera.rotateX(Math.sin(t * 1.71 + 2.1) * amp * 0.7);
      camera.rotateZ(Math.sin(t * 1.37 + 4.2) * amp * 0.5);
    },
    setShakeEnabled(on: boolean): void {
      shakeEnabled = on;
    },
  };
}
