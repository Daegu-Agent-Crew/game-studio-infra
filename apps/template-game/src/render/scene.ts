/** 템플릿 아레나 씬 — 3C + 손맛 데모. 모든 리소스는 tracker 경유(헌법 3조) */
import * as THREE from 'three';
import { ARENA_RADIUS, type ArenaState } from '../core/arena';
import type { CameraRig } from './cameraRig';
import type { ResourceTracker } from './resourceTracker';

export interface TemplateScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sync(state: ArenaState, dt: number): void;
}

/** 셀 밴드 4단 그라디언트 — MeshToonMaterial 램프 */
export function createToonGradient(tracker: ResourceTracker, bands = 4): THREE.DataTexture {
  const data = new Uint8Array(bands * 2);
  for (let i = 0; i < bands * 2; i++) data[i] = Math.round((Math.floor(i / 2) / (bands - 1)) * 255);
  const tex = tracker.track(new THREE.DataTexture(data, bands * 2, 1, THREE.RedFormat));
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createScene(tracker: ResourceTracker, rig: CameraRig): TemplateScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x101a22);
  scene.fog = new THREE.Fog(0x101a22, 16, 34);
  const gradient = createToonGradient(tracker);

  scene.add(tracker.track(new THREE.HemisphereLight(0x9fd8ff, 0x1c2a33, 1.1)));
  const sun = tracker.track(new THREE.DirectionalLight(0xffffff, 1.4));
  sun.position.set(4, 9, 5);
  scene.add(sun);

  const arenaGeo = tracker.track(new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 0.6, 0.5, 40));
  const arenaMat = tracker.track(new THREE.MeshToonMaterial({ color: 0x25394a, gradientMap: gradient }));
  const arena = new THREE.Mesh(arenaGeo, arenaMat);
  arena.position.y = -0.25;
  scene.add(arena);

  const ringGeo = tracker.track(new THREE.RingGeometry(ARENA_RADIUS - 0.35, ARENA_RADIUS - 0.08, 56));
  const ringMat = tracker.track(
    new THREE.MeshBasicMaterial({ color: 0x57e8ff, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
  );
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  scene.add(ring);

  // 영웅 — 캡슐 몸 + 망토 + 검(휘두르기 피벗)
  const hero = new THREE.Group();
  const bodyMat = tracker.track(new THREE.MeshToonMaterial({ color: 0x8ecbff, gradientMap: gradient }));
  const body = new THREE.Mesh(tracker.track(new THREE.CapsuleGeometry(0.26, 0.7, 4, 12)), bodyMat);
  body.position.y = 0.72;
  hero.add(body);
  const head = new THREE.Mesh(tracker.track(new THREE.SphereGeometry(0.2, 14, 10)), bodyMat);
  head.position.y = 1.3;
  hero.add(head);
  const capeMat = tracker.track(new THREE.MeshToonMaterial({ color: 0x3a6c96, gradientMap: gradient }));
  const cape = new THREE.Mesh(tracker.track(new THREE.BoxGeometry(0.42, 0.6, 0.06)), capeMat);
  cape.position.set(0, 0.85, -0.22);
  hero.add(cape);

  const bladePivot = new THREE.Group();
  bladePivot.position.set(0.22, 0.95, 0.1);
  const bladeMat = tracker.track(new THREE.MeshToonMaterial({ color: 0xd9e4c9, gradientMap: gradient }));
  const blade = new THREE.Mesh(tracker.track(new THREE.BoxGeometry(0.07, 0.07, 1.15)), bladeMat);
  blade.position.z = 0.55;
  bladePivot.add(blade);
  hero.add(bladePivot);
  scene.add(hero);

  const slashGeo = tracker.track(new THREE.RingGeometry(1.0, 1.09, 48, 1, 0, Math.PI * 1.6));
  const slashMat = tracker.track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const slash = new THREE.Mesh(slashGeo, slashMat);
  slash.rotation.x = -Math.PI / 2;
  slash.position.y = 0.35;
  scene.add(slash);

  // 크리스탈 더미
  const dummyNodes = [0, 1, 2].map((i) => {
    const mat = tracker.track(
      new THREE.MeshToonMaterial({ color: i === 0 ? 0x7bd88f : i === 1 ? 0x9b8cff : 0xffc46b, gradientMap: gradient }),
    );
    const mesh = new THREE.Mesh(tracker.track(new THREE.OctahedronGeometry(0.62, 0)), mat);
    const base = new THREE.Mesh(
      tracker.track(new THREE.CylinderGeometry(0.42, 0.5, 0.24, 10)),
      tracker.track(new THREE.MeshToonMaterial({ color: 0x2f4757, gradientMap: gradient })),
    );
    base.position.y = -0.62;
    mesh.add(base);
    scene.add(mesh);
    return { mesh, mat, baseColor: mat.color.clone() };
  });

  const white = new THREE.Color(0xffffff);
  return {
    scene,
    camera: rig.camera,
    sync(state: ArenaState, dt: number): void {
      hero.position.set(state.hero.x, 0, state.hero.z);
      hero.rotation.y = state.hero.facing;

      const swing = state.swing;
      const swingT = swing > 0 ? 1 - swing / (state.swingTier === 'critical' ? 0.42 : 0.26) : 1;
      bladePivot.rotation.y = swing > 0 ? -1.6 + swingT * 3.4 : Math.sin(state.tick * 0.05) * 0.06;
      bladePivot.rotation.z = swing > 0 ? 0.35 * Math.sin(swingT * Math.PI) : 0;

      slashMat.opacity = swing > 0 ? Math.sin(swingT * Math.PI) * 0.62 : 0;
      slash.position.set(state.hero.x, 0.4, state.hero.z);
      const slashScale = state.swingTier === 'critical' ? 1.9 : 1.45;
      slash.scale.setScalar(swing > 0 ? 0.55 + swingT * slashScale : 1);
      slashMat.color.setHex(state.swingTier === 'critical' ? 0xffd166 : state.swingTier === 'medium' ? 0x7cc4ff : 0xcfe8ff);

      for (let i = 0; i < dummyNodes.length; i++) {
        const d = state.dummies[i];
        const node = dummyNodes[i];
        node.mesh.position.set(d.x, 0.9 + Math.sin(state.tick * 0.06 + i) * 0.08, d.z);
        node.mesh.rotation.y = state.tick * 0.012 + i;
        const dead = d.hp <= 0;
        node.mesh.scale.setScalar(dead ? 0.05 : 1);
        node.mat.color.copy(node.baseColor);
        if (d.hitFlash > 0) node.mat.color.lerp(white, Math.min(1, d.hitFlash * 6));
      }

      rig.follow(state.hero.x, state.hero.z, dt);
    },
  };
}
