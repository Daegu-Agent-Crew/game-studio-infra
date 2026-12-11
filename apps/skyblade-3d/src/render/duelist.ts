/** 잿빛 검무사 렌더 — 기사 GLB(KayKit CC0)를 한 벌 더 불러 잿빛으로 물들이고, 바닥 예고·방패·빈틈 표시를 그린다.
 *  render 계층: core만 임포트. 리소스는 전부 tracker 경유(헌법 3조). 결투가 없을 때는 group 전체를 숨긴다.
 *
 *  읽는 법(플레이어 쪽)
 *  - 붉은 띠가 차오름 = 그 선을 따라 돌진한다 → 옆으로 비킨다
 *  - 붉은 원이 차오름 = 원 안을 벤다 → 원 밖으로 나간다
 *  - 청록 구체 = 바람 방패 → 차지 베기로 깬다
 *  - 발밑 금빛 고리 = 빈틈 → 지금 때리면 1.5배 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Enemy } from '../core/game';
import { DUELIST, duelExposed, duelTelegraph } from '../core/duelist';
import type { ResourceTracker } from './resourceTracker';

const KNIGHT_URL = 'assets/cc0-3d/kaykit-knight.glb';
/** 잿빛 갑옷 — 텍스처에 곱해지는 색 */
const ASH_TINT = 0x8d84a6;
/** 각성 시 갑옷에서 번지는 폭풍빛 */
const STORM_GLOW = 0x3fb6cf;
const DANGER = 0xff7a59;
const GUARD = 0x7fe3f0;
const EXPOSED = 0xffd166;
const MODEL_SCALE = 1.4;

export interface DuelistView {
  group: THREE.Group;
  sync(e: Enemy | undefined, time: number, dt: number): void;
}

export function createDuelistView(tracker: ResourceTracker, baseUrl: string, gradient: THREE.Texture): DuelistView {
  const group = new THREE.Group();
  group.visible = false;

  const body = new THREE.Group();
  group.add(body);

  // GLB가 오기 전·실패 시 절차 메시(검은 화면 금지) — 잿빛 기사 실루엣
  const fallback = new THREE.Group();
  const fbMat = tracker.track(new THREE.MeshToonMaterial({ color: ASH_TINT, gradientMap: gradient }));
  const fbBody = new THREE.Mesh(tracker.track(new THREE.CapsuleGeometry(0.32, 0.78, 4, 12)), fbMat);
  fbBody.position.y = 0.85;
  fallback.add(fbBody);
  const fbBlade = new THREE.Mesh(tracker.track(new THREE.BoxGeometry(0.07, 0.07, 1.4)), fbMat);
  fbBlade.position.set(0.32, 1.0, 0.7);
  fallback.add(fbBlade);
  body.add(fallback);

  let mixer: THREE.AnimationMixer | null = null;
  const actions: Record<string, THREE.AnimationAction> = {};
  let current = '';
  const tinted: THREE.MeshStandardMaterial[] = [];

  new GLTFLoader().load(
    `${baseUrl}${KNIGHT_URL}`,
    (gltf) => {
      const model = gltf.scene;
      const swap = new Map<THREE.Material, THREE.Material>();
      model.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.frustumCulled = false;
        const src = mesh.material as THREE.Material;
        let mat = swap.get(src);
        if (!mat) {
          // 플레이어 기사와 같은 원본 재질을 건드리지 않도록 복제해서 물들인다
          const clone = tracker.track(src.clone());
          const std = clone as THREE.MeshStandardMaterial;
          if (std.color) std.color.setHex(ASH_TINT);
          if (std.emissive) {
            std.emissive.setHex(STORM_GLOW);
            std.emissiveIntensity = 0;
            tinted.push(std);
          }
          swap.set(src, clone);
          mat = clone;
        }
        mesh.material = mat;
      });
      model.scale.setScalar(MODEL_SCALE);
      mixer = new THREE.AnimationMixer(model);
      for (const clip of gltf.animations) actions[clip.name] = mixer.clipAction(clip);
      body.remove(fallback);
      body.add(model);
    },
    undefined,
    () => {
      // 로드 실패 — 절차 메시 유지
    },
  );

  const play = (name: string, once = false): void => {
    if (!mixer || !actions[name] || current === name) return;
    const next = actions[name];
    const prev = actions[current];
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (prev && prev !== next) prev.crossFadeTo(next, 0.1, false);
    current = name;
  };

  // 예고 재질 — 바탕(옅게)과 차오르는 채움(진하게) 두 장을 띠·원이 함께 쓴다
  const warnBase = tracker.track(
    new THREE.MeshBasicMaterial({ color: DANGER, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }),
  );
  const warnFill = tracker.track(
    new THREE.MeshBasicMaterial({ color: DANGER, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }),
  );
  const plane = tracker.track(new THREE.PlaneGeometry(1, 1));
  const disc = tracker.track(new THREE.CircleGeometry(1, 40));

  // 돌진 예고 — 검무사에서 진행 방향으로 뻗는 띠. lineRoot의 +Z가 돌진 방향
  const lineRoot = new THREE.Group();
  const lineBase = new THREE.Mesh(plane, warnBase);
  const lineFill = new THREE.Mesh(plane, warnFill);
  for (const m of [lineBase, lineFill]) {
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
    lineRoot.add(m);
  }
  lineBase.position.y = 0.04;
  lineFill.position.y = 0.05;
  group.add(lineRoot);

  // 회오리 예고 — 발밑 원. 채움 원이 안쪽에서 바깥으로 자란다
  const ringBase = new THREE.Mesh(disc, warnBase);
  const ringFill = new THREE.Mesh(disc, warnFill);
  for (const m of [ringBase, ringFill]) {
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
    group.add(m);
  }

  // 바람 방패 — 반투명 구체
  const shellMat = tracker.track(
    new THREE.MeshBasicMaterial({
      color: GUARD,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const shell = new THREE.Mesh(tracker.track(new THREE.SphereGeometry(1, 20, 14)), shellMat);
  group.add(shell);

  // 빈틈 — 발밑 금빛 고리
  const exposedMat = tracker.track(
    new THREE.MeshBasicMaterial({ color: EXPOSED, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }),
  );
  const exposedRing = new THREE.Mesh(tracker.track(new THREE.RingGeometry(0.9, 1.15, 40)), exposedMat);
  exposedRing.rotation.x = -Math.PI / 2;
  exposedRing.renderOrder = 3;
  group.add(exposedRing);

  const lungeLen = DUELIST.lungeDist + DUELIST.radius;
  const lungeWidth = (DUELIST.radius + DUELIST.lungePad) * 2;
  let glow = 0;

  return {
    group,
    sync(e, time, dt): void {
      const d = e?.duel;
      if (!e || !d) {
        group.visible = false;
        return;
      }
      group.visible = true;

      body.position.set(e.x, 0, e.z);
      body.rotation.y = e.facing;
      // 피격 깜빡임 — 등장·각성 중엔 무적이라 깜빡이지 않는다
      body.visible = !(e.hitFlash > 0 && Math.floor(time * 30) % 2 === 0);
      const pop = d.action === 'enter' ? 0.6 + 0.4 * Math.min(1, d.t / DUELIST.enterTime) : 1;
      body.scale.setScalar(pop);

      // 동작
      switch (d.action) {
        case 'enter':
        case 'stalk':
          play(e.moving ? 'Running_A' : 'Idle');
          break;
        case 'lungeWind':
        case 'guard':
          play('Idle');
          break;
        case 'lunge':
        case 'cyclone':
          play('1H_Melee_Attack_Chop', true);
          break;
        case 'cycloneWind':
        case 'awaken':
          play('Spellcast_Shoot', true);
          break;
        case 'recover':
        case 'broken':
          play('Hit_A', true);
          break;
      }
      mixer?.update(dt);
      if (!mixer) fallback.rotation.z = d.action === 'recover' || d.action === 'broken' ? 0.25 : 0;

      // 각성 빛 — 각성 중 번쩍이고 이후 은은하게 남는다
      const targetGlow = d.action === 'awaken' ? 0.9 + Math.sin(time * 24) * 0.3 : d.awakened ? 0.35 : 0;
      glow += (targetGlow - glow) * Math.min(1, dt * 8);
      for (const m of tinted) m.emissiveIntensity = glow;
      if (!mixer) fbMat.emissive.setHex(STORM_GLOW).multiplyScalar(glow);

      const tele = duelTelegraph(d);
      // 돌진 예고
      const lineOn = d.action === 'lungeWind';
      lineRoot.visible = lineOn;
      if (lineOn) {
        lineRoot.position.set(e.x, 0, e.z);
        lineRoot.rotation.y = Math.atan2(d.dirX, d.dirZ);
        lineBase.scale.set(lungeWidth, lungeLen, 1);
        lineBase.position.z = lungeLen / 2;
        const fillLen = Math.max(0.01, lungeLen * tele);
        lineFill.scale.set(lungeWidth, fillLen, 1);
        lineFill.position.z = fillLen / 2;
      }
      // 회오리 예고
      const ringOn = d.action === 'cycloneWind';
      ringBase.visible = ringOn;
      ringFill.visible = ringOn;
      if (ringOn) {
        ringBase.position.set(e.x, 0.04, e.z);
        ringBase.scale.setScalar(DUELIST.cycloneRadius);
        ringFill.position.set(e.x, 0.05, e.z);
        ringFill.scale.setScalar(Math.max(0.01, DUELIST.cycloneRadius * tele));
      }
      // 마지막 0.15초는 더 진하게 — "지금 터진다"
      warnFill.opacity = tele > 0.82 ? 0.7 : 0.45;

      // 바람 방패
      shell.visible = d.action === 'guard';
      if (shell.visible) {
        shell.position.set(e.x, 1.1, e.z);
        shell.scale.setScalar(1.35 + Math.sin(time * 6) * 0.05);
        // 끝나 갈수록 빠르게 깜빡여 반격 회오리를 알린다
        const left = Math.max(0, d.dur - d.t);
        shellMat.opacity = left < 0.8 ? 0.15 + (Math.floor(time * 14) % 2) * 0.2 : 0.25;
      }

      // 빈틈
      exposedRing.visible = duelExposed(d);
      if (exposedRing.visible) {
        exposedRing.position.set(e.x, 0.06, e.z);
        exposedRing.scale.setScalar(1 + Math.sin(time * 10) * 0.08);
      }
    },
  };
}
