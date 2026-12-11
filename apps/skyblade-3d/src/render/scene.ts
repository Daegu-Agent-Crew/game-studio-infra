/** 스카이블레이드 전장 — 젤다 BotW 팔레트·툰 셰이딩·안개 + HD-2D 빌보드 적 + KayKit 기사
 *  render 계층: core만 임포트. 리소스는 전부 tracker 경유(헌법 3조). */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ARENA_RADIUS, type Enemy, type Player, type Projectile } from '../core/game';
import type { Rng } from '../core/rng';
import type { CameraRig } from './cameraRig';
import { createDuelistView } from './duelist';
import { createBillboards, type BillboardSystem, type EnemyView, type SpriteKind } from './billboard';
import type { ResourceTracker } from './resourceTracker';
import { STYLE_TOKENS } from './styleTokens';

export interface SkyScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  billboards: BillboardSystem;
  sync(opts: {
    player: Player;
    enemies: Enemy[];
    projectiles: Projectile[];
    tick: number;
    time: number;
    dt: number;
    showPlayer: boolean;
  }): void;
  playerReady(): boolean;
}

const KNIGHT_URL = 'assets/cc0-3d/kaykit-knight.glb';

/** HD-2D 시트가 있는 적만 빌보드로 그린다(잿빛 검무사는 3D 모델) */
const isSprite = (e: Enemy): e is Enemy & EnemyView => e.kind !== 'duelist';

function toonGradient(tracker: ResourceTracker, bands: number): THREE.DataTexture {
  const data = new Uint8Array(bands * 2);
  for (let i = 0; i < bands * 2; i++) data[i] = Math.round((Math.floor(i / 2) / (bands - 1)) * 255);
  const tex = tracker.track(new THREE.DataTexture(data, bands * 2, 1, THREE.RedFormat));
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function softCircleTexture(tracker: ResourceTracker): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.7)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  const tex = tracker.track(new THREE.CanvasTexture(canvas));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyScene(tracker: ResourceTracker, rig: CameraRig, rng: Rng, baseUrl: string): SkyScene {
  const scene = new THREE.Scene();
  // 하늘 그라디언트 — 팔레트 sky→haze. 배경 텍스처라 드로우콜 증가 없음
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 2;
  skyCanvas.height = 256;
  const skyCtx = skyCanvas.getContext('2d');
  if (skyCtx) {
    const grad = skyCtx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, STYLE_TOKENS.sky);
    grad.addColorStop(0.62, STYLE_TOKENS.sky);
    grad.addColorStop(1, STYLE_TOKENS.haze);
    skyCtx.fillStyle = grad;
    skyCtx.fillRect(0, 0, 2, 256);
  }
  const skyTex = tracker.track(new THREE.CanvasTexture(skyCanvas));
  skyTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = skyTex;
  scene.fog = new THREE.Fog(STYLE_TOKENS.haze, 20, 52);
  const gradient = toonGradient(tracker, STYLE_TOKENS.celBands);

  scene.add(tracker.track(new THREE.HemisphereLight(STYLE_TOKENS.sky, STYLE_TOKENS.shadow, 1.05)));
  const sun = tracker.track(new THREE.DirectionalLight(STYLE_TOKENS.highlight, 1.5));
  sun.position.set(9, 16, 7);
  scene.add(sun);
  const rim = tracker.track(new THREE.DirectionalLight(STYLE_TOKENS.accent, 0.45));
  rim.position.set(-8, 6, -10);
  scene.add(rim);
  // 카메라 쪽 채움광 — 뒤에서 비추면 기사가 검은 실루엣이 된다
  const fill = tracker.track(new THREE.DirectionalLight(STYLE_TOKENS.highlight, 1.15));
  fill.position.set(-2, 7, 12);
  scene.add(fill);

  const grass = new THREE.Mesh(
    tracker.track(new THREE.CylinderGeometry(ARENA_RADIUS + 2.6, ARENA_RADIUS + 3.2, 1.4, 44)),
    tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.foliage, gradientMap: gradient })),
  );
  grass.position.y = -0.9;
  scene.add(grass);

  const floor = new THREE.Mesh(
    tracker.track(new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 0.35, 0.5, 44)),
    tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.terrain, gradientMap: gradient })),
  );
  floor.position.y = -0.25;
  scene.add(floor);

  const rimRing = new THREE.Mesh(
    tracker.track(new THREE.RingGeometry(ARENA_RADIUS - 0.5, ARENA_RADIUS - 0.12, 64)),
    tracker.track(
      new THREE.MeshBasicMaterial({ color: STYLE_TOKENS.accent, side: THREE.DoubleSide, transparent: true, opacity: 0.5 }),
    ),
  );
  rimRing.rotation.x = -Math.PI / 2;
  rimRing.position.y = 0.02;
  scene.add(rimRing);

  // 무너진 석주 + 부유 결정
  const stoneMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.shadow, gradientMap: gradient }));
  const crystalMat = tracker.track(
    new THREE.MeshToonMaterial({ color: STYLE_TOKENS.highlight, gradientMap: gradient, emissive: 0x2b3a31 }),
  );
  const pillarGeo = tracker.track(new THREE.CylinderGeometry(0.34, 0.46, 2.4, 7));
  const crystalGeo = tracker.track(new THREE.OctahedronGeometry(0.32, 0));
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + 0.3;
    const r = ARENA_RADIUS + 1.2;
    const pillar = new THREE.Mesh(pillarGeo, stoneMat);
    pillar.position.set(Math.cos(angle) * r, 0.9 + (i % 3) * 0.18, Math.sin(angle) * r);
    pillar.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.05;
    scene.add(pillar);
    const crystal = new THREE.Mesh(crystalGeo, crystalMat);
    crystal.position.set(Math.cos(angle + 0.4) * (r - 0.2), 2.4 + (i % 2) * 0.5, Math.sin(angle + 0.4) * (r - 0.2));
    scene.add(crystal);
  }

  // 바닥의 작은 바위 — 아레나가 비어 보이지 않게
  const rockGeo = tracker.track(new THREE.IcosahedronGeometry(0.42, 0));
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + 0.7;
    const r = 3.2 + (i % 4) * 1.5;
    const rock = new THREE.Mesh(rockGeo, stoneMat);
    rock.position.set(Math.cos(angle) * r, 0.12, Math.sin(angle) * r);
    rock.scale.setScalar(0.6 + (i % 3) * 0.28);
    rock.rotation.set(i * 0.4, i * 0.9, i * 0.2);
    scene.add(rock);
  }

  // 떠다니는 꽃잎
  const petalCount = 90;
  const petalPos = new Float32Array(petalCount * 3);
  const petalSeed = new Float32Array(petalCount * 3);
  for (let i = 0; i < petalCount; i++) {
    petalSeed[i * 3] = rng.next() * Math.PI * 2;
    petalSeed[i * 3 + 1] = 0.6 + rng.next() * 3.4;
    petalSeed[i * 3 + 2] = rng.next() * 9;
    petalPos[i * 3] = Math.cos(petalSeed[i * 3]) * (2 + rng.next() * 9);
    petalPos[i * 3 + 1] = petalSeed[i * 3 + 1];
    petalPos[i * 3 + 2] = Math.sin(petalSeed[i * 3]) * (2 + rng.next() * 9);
  }
  const petalGeo = tracker.track(new THREE.BufferGeometry());
  const petalAttr = new THREE.BufferAttribute(petalPos, 3);
  petalAttr.setUsage(THREE.DynamicDrawUsage);
  petalGeo.setAttribute('position', petalAttr);
  const petalTex = softCircleTexture(tracker);
  const petals = new THREE.Points(
    petalGeo,
    tracker.track(
      new THREE.PointsMaterial({
        map: petalTex,
        color: STYLE_TOKENS.highlight,
        size: 0.26,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    ),
  );
  petals.frustumCulled = false;
  scene.add(petals);

  // 플레이어 — KayKit 기사 GLB (실패 시 절차 메시)
  const playerRoot = new THREE.Group();
  scene.add(playerRoot);
  const fallback = new THREE.Group();
  const fallbackMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.highlight, gradientMap: gradient }));
  const capeMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.accent, gradientMap: gradient }));
  const fbody = new THREE.Mesh(tracker.track(new THREE.CapsuleGeometry(0.26, 0.62, 4, 12)), fallbackMat);
  fbody.position.y = 0.7;
  fallback.add(fbody);
  const fcape = new THREE.Mesh(tracker.track(new THREE.BoxGeometry(0.44, 0.62, 0.07)), capeMat);
  fcape.position.set(0, 0.78, -0.2);
  fallback.add(fcape);
  const fbladePivot = new THREE.Group();
  fbladePivot.position.set(0.24, 0.92, 0.06);
  const fblade = new THREE.Mesh(tracker.track(new THREE.BoxGeometry(0.06, 0.06, 1.1)), fallbackMat);
  fblade.position.z = 0.55;
  fbladePivot.add(fblade);
  fallback.add(fbladePivot);
  playerRoot.add(fallback);

  let mixer: THREE.AnimationMixer | null = null;
  const actions: Record<string, THREE.AnimationAction> = {};
  let currentAction = '';
  let loaded = false;
  const loader = new GLTFLoader();
  loader.load(
    `${baseUrl}${KNIGHT_URL}`,
    (gltf) => {
      const model = gltf.scene;
      model.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) mesh.frustumCulled = false;
      });
      model.scale.setScalar(1.15);
      mixer = new THREE.AnimationMixer(model);
      for (const clip of gltf.animations) {
        const action = mixer.clipAction(clip);
        actions[clip.name] = action;
        if (clip.name === 'Idle') action.play();
      }
      currentAction = actions.Idle ? 'Idle' : '';
      loaded = true;
      playerRoot.remove(fallback);
      playerRoot.add(model);
    },
    undefined,
    () => {
      // SwiftShader 등 GLB 로드 실패 → 절차 메시 유지 (검은 화면 금지)
      loaded = false;
    },
  );

  const playAction = (name: string, once = false): void => {
    if (!mixer || !actions[name] || currentAction === name) return;
    const next = actions[name];
    const prev = actions[currentAction];
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (prev && prev !== next) prev.crossFadeTo(next, 0.12, false);
    currentAction = name;
  };

  // 회전 베기 이펙트 — 호 + 차지 링
  const slashMat = tracker.track(
    new THREE.MeshBasicMaterial({
      color: STYLE_TOKENS.highlight,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const slash = new THREE.Mesh(tracker.track(new THREE.RingGeometry(1.0, 1.12, 48, 1, 0, Math.PI * 1.65)), slashMat);
  slash.rotation.x = -Math.PI / 2;
  scene.add(slash);

  const chargeMat = tracker.track(
    new THREE.MeshBasicMaterial({
      color: STYLE_TOKENS.accent,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
    }),
  );
  const chargeRing = new THREE.Mesh(tracker.track(new THREE.RingGeometry(0.92, 1.12, 40)), chargeMat);
  chargeRing.renderOrder = 5;
  chargeRing.rotation.x = -Math.PI / 2;
  scene.add(chargeRing);

  // 투사체 — Points 1개(적 보라 / 플레이어 금색)
  const projCap = 48;
  const projPos = new Float32Array(projCap * 3);
  const projCol = new Float32Array(projCap * 3);
  for (let i = 0; i < projCap; i++) projPos[i * 3 + 1] = -999;
  const projGeo = tracker.track(new THREE.BufferGeometry());
  const projPosAttr = new THREE.BufferAttribute(projPos, 3);
  const projColAttr = new THREE.BufferAttribute(projCol, 3);
  projPosAttr.setUsage(THREE.DynamicDrawUsage);
  projColAttr.setUsage(THREE.DynamicDrawUsage);
  projGeo.setAttribute('position', projPosAttr);
  projGeo.setAttribute('color', projColAttr);
  const projPoints = new THREE.Points(
    projGeo,
    tracker.track(
      new THREE.PointsMaterial({
        map: petalTex,
        size: 0.62,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    ),
  );
  projPoints.frustumCulled = false;
  scene.add(projPoints);

  const billboards = createBillboards(tracker, baseUrl);
  scene.add(billboards.group);
  const spriteEnemies: EnemyView[] = [];

  // 잿빛 검무사 — 결투 때만 보인다
  const duelist = createDuelistView(tracker, baseUrl, gradient);
  scene.add(duelist.group);

  // 발밑 그림자 — InstancedMesh 1개(드로우콜 1). 캐릭터가 땅에 붙어 보이게.
  const shadowCap = 26;
  const shadowGeo = tracker.track(new THREE.PlaneGeometry(1, 1));
  const shadowMat = tracker.track(
    new THREE.MeshBasicMaterial({
      map: petalTex,
      color: 0x1b2a22,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
  );
  const shadows = new THREE.InstancedMesh(shadowGeo, shadowMat, shadowCap);
  shadows.frustumCulled = false;
  shadows.renderOrder = 1;
  scene.add(shadows);
  const shadowDummy = new THREE.Object3D();
  const setShadow = (i: number, x: number, z: number, size: number): void => {
    shadowDummy.position.set(x, 0.035, z);
    shadowDummy.rotation.set(-Math.PI / 2, 0, 0);
    shadowDummy.scale.set(size, size, 1);
    shadowDummy.updateMatrix();
    shadows.setMatrixAt(i, shadowDummy.matrix);
  };
  for (let i = 0; i < shadowCap; i++) setShadow(i, 0, 0, 0);
  shadows.instanceMatrix.needsUpdate = true;

  const enemyColor = new THREE.Color('#b47bff');
  const playerColor = new THREE.Color(STYLE_TOKENS.highlight);

  return {
    scene,
    camera: rig.camera,
    billboards,
    playerReady(): boolean {
      return loaded;
    },
    sync(opts): void {
      const { player, enemies, projectiles, time, dt, showPlayer } = opts;

      playerRoot.position.set(player.x, 0, player.z);
      playerRoot.rotation.y = player.facing;
      if (!showPlayer) playerRoot.visible = false;
      else if (player.hitFlash > 0) playerRoot.visible = Math.floor(time * 30) % 2 === 0;
      else playerRoot.visible = true;

      if (mixer) {
        if (player.swing > 0) playAction('1H_Melee_Attack_Chop', true);
        else if (player.moving) playAction('Running_A');
        else playAction('Idle');
        mixer.update(dt);
      } else {
        const swingT = player.swing > 0 ? 1 - player.swing / (player.swingTier === 'critical' ? 0.45 : 0.24) : 1;
        fbladePivot.rotation.y = player.swing > 0 ? -1.5 + swingT * 3.3 : Math.sin(time * 2) * 0.08;
        fbody.position.y = 0.7 + (player.moving ? Math.abs(Math.sin(time * 9)) * 0.06 : 0);
      }

      const swingT = player.swing > 0 ? 1 - player.swing / (player.swingTier === 'critical' ? 0.45 : 0.24) : 1;
      const slashScale = player.swingTier === 'critical' ? 2.6 : player.swingTier === 'medium' ? 1.9 : 1.6;
      slash.visible = player.swing > 0;
      if (player.swing > 0) {
        slash.position.set(player.x, 0.45, player.z);
        slash.scale.setScalar(0.55 + swingT * slashScale);
        slash.rotation.z = -swingT * 1.2;
        slashMat.opacity = Math.sin(swingT * Math.PI) * 0.6;
        slashMat.color.setHex(
          player.swingTier === 'critical' ? 0xffd166 : player.swingTier === 'medium' ? 0xd9e4c9 : 0xffffff,
        );
      }

      const charging = player.charge > 0.02;
      chargeRing.visible = charging;
      if (charging) {
        chargeRing.position.set(player.x, 0.09, player.z);
        chargeRing.scale.setScalar(1.0 + player.charge * 0.6);
        chargeMat.opacity = 0.25 + player.charge * 0.6;
        chargeMat.color.setHex(player.charge > 0.62 ? 0xffd166 : 0x83ad53);
      }

      // 꽃잎 표류
      const arr = petalAttr.array as Float32Array;
      for (let i = 0; i < petalCount; i++) {
        const s = petalSeed[i * 3];
        arr[i * 3] += Math.sin(time * 0.6 + s) * 0.004;
        arr[i * 3 + 1] = petalSeed[i * 3 + 1] + Math.sin(time * 0.8 + s * 2) * 0.35;
        arr[i * 3 + 2] += Math.cos(time * 0.5 + s) * 0.004;
      }
      petalAttr.needsUpdate = true;

      // 투사체 점
      const pp = projPosAttr.array as Float32Array;
      const pc = projColAttr.array as Float32Array;
      for (let i = 0; i < projCap; i++) {
        const pr = projectiles[i];
        if (!pr) {
          pp[i * 3 + 1] = -999;
          continue;
        }
        pp[i * 3] = pr.x;
        pp[i * 3 + 1] = 0.85;
        pp[i * 3 + 2] = pr.z;
        const c = pr.owner === 'enemy' ? enemyColor : playerColor;
        pc[i * 3] = c.r;
        pc[i * 3 + 1] = c.g;
        pc[i * 3 + 2] = c.b;
      }
      projPosAttr.needsUpdate = true;
      projColAttr.needsUpdate = true;

      spriteEnemies.length = 0;
      let duelEnemy: Enemy | undefined;
      for (const e of enemies) {
        if (isSprite(e)) spriteEnemies.push(e);
        else if (e.kind === 'duelist') duelEnemy = e;
      }
      billboards.sync(spriteEnemies, rig.camera, time);
      duelist.sync(duelEnemy, time, dt);

      // 그림자 — 플레이어 + 적
      setShadow(0, player.x, player.z, showPlayer ? 1.5 : 0);
      for (let i = 0; i < shadowCap - 1; i++) {
        const e = enemies[i];
        if (!e) {
          setShadow(i + 1, 0, 0, 0);
          continue;
        }
        const size = e.kind === 'boss' ? 5.2 : e.kind === 'elite' || e.kind === 'duelist' ? 2.6 : 2.0;
        setShadow(i + 1, e.x, e.z, size);
      }
      shadows.instanceMatrix.needsUpdate = true;

      rig.follow(player.x, player.z, player.facing, dt);
    },
  };
}

export type { SpriteKind };
