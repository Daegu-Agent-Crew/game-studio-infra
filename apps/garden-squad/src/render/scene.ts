/** Garden Squad Defense 3D HD-2D 빌보드 렌더러 — L0. ResourceTracker 경유 */
import * as THREE from 'three';
import {
  ARENA_RADIUS,
  POD_RADIUS,
  type EnemyKind,
  type GardenState,
  type TowerKind,
} from '../core/game';
import type { ResourceTracker } from './resourceTracker';
import { STYLE_TOKENS } from './styleTokens';

export interface GardenScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sync(state: GardenState): void;
}

const SPRITE_FILES = {
  player: '01_bubble_explorer.png',
  captain: '02_teal_captain.png',
  red: '03_red_dew_sprite.png',
  blue: '04_blue_daisy_sprite.png',
  pup: '05_rescue_pup.png',
  frogbug: '06_spotted_frogbug.png',
  scarab: '07_crystal_scarab.png',
  caterpillar: '08_moss_caterpillar.png',
  dragonfly: '09_iridescent_dragonfly.png',
  boss: '10_pebble_crab_boss.png',
} as const;

export function createScene(
  tracker: ResourceTracker,
  initial: GardenState,
  baseUrl: string,
): GardenScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(STYLE_TOKENS.sky);
  scene.fog = new THREE.Fog(STYLE_TOKENS.haze, 28, 65);

  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 120);
  camera.position.set(0, 15, 19);

  const hemi = tracker.track(new THREE.HemisphereLight(STYLE_TOKENS.sky, STYLE_TOKENS.shadow, 0.98));
  scene.add(hemi);
  const sun = tracker.track(new THREE.DirectionalLight(STYLE_TOKENS.highlight, 1.2));
  sun.position.set(10, 18, 12);
  scene.add(sun);

  // Sunlit miniature garden clearing
  const outerGeo = tracker.track(new THREE.CylinderGeometry(ARENA_RADIUS + 4, ARENA_RADIUS + 5, 0.6, 36));
  const outerMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.foliage }));
  const outer = new THREE.Mesh(outerGeo, outerMat);
  outer.position.y = -0.35;
  scene.add(outer);

  const fieldGeo = tracker.track(new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS + 0.3, 0.4, 36));
  const fieldMat = tracker.track(new THREE.MeshToonMaterial({ color: STYLE_TOKENS.terrain }));
  const field = new THREE.Mesh(fieldGeo, fieldMat);
  field.position.y = -0.18;
  scene.add(field);

  // Defense perimeter ring
  const ringGeo = tracker.track(new THREE.RingGeometry(ARENA_RADIUS - 0.45, ARENA_RADIUS - 0.15, 48));
  const ringMat = tracker.track(
    new THREE.MeshBasicMaterial({ color: STYLE_TOKENS.highlight, side: THREE.DoubleSide }),
  );
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  scene.add(ring);

  // Central Rescue Pod (base to defend)
  const podGroup = new THREE.Group();
  const podBaseGeo = tracker.track(new THREE.CylinderGeometry(POD_RADIUS * 0.85, POD_RADIUS, 0.65, 16));
  const podBaseMat = tracker.track(new THREE.MeshToonMaterial({ color: '#e9ecef' }));
  const podBase = new THREE.Mesh(podBaseGeo, podBaseMat);
  podBase.position.y = 0.35;
  podGroup.add(podBase);

  const domeGeo = tracker.track(new THREE.SphereGeometry(POD_RADIUS * 0.72, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2));
  const domeMat = tracker.track(new THREE.MeshToonMaterial({ color: '#4cc9f0' }));
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.position.y = 0.65;
  podGroup.add(dome);

  const beaconGeo = tracker.track(new THREE.SphereGeometry(0.28, 10, 10));
  const beaconMat = tracker.track(new THREE.MeshToonMaterial({ color: '#ffd166' }));
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.y = 2.05;
  podGroup.add(beacon);
  scene.add(podGroup);

  // Load 10 HD-2D sprite textures
  const loader = new THREE.TextureLoader();
  const loadTex = (file: string): THREE.Texture => {
    const tex = tracker.track(loader.load(`${baseUrl}assets/sprites/${file}`));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const textures = {
    player: loadTex(SPRITE_FILES.player),
    captain: loadTex(SPRITE_FILES.captain),
    red: loadTex(SPRITE_FILES.red),
    blue: loadTex(SPRITE_FILES.blue),
    pup: loadTex(SPRITE_FILES.pup),
    frogbug: loadTex(SPRITE_FILES.frogbug),
    scarab: loadTex(SPRITE_FILES.scarab),
    caterpillar: loadTex(SPRITE_FILES.caterpillar),
    dragonfly: loadTex(SPRITE_FILES.dragonfly),
    boss: loadTex(SPRITE_FILES.boss),
  };

  const makeSprite = (tex: THREE.Texture, scale: number): THREE.Sprite => {
    const mat = tracker.track(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    const sp = new THREE.Sprite(mat);
    sp.scale.set(scale, scale, 1);
    return sp;
  };

  // Player & Squad followers
  const playerSprite = makeSprite(textures.player, 2.3);
  scene.add(playerSprite);

  const followerSprites = initial.followers.map((f) => {
    const tex = f.kind === 'pup' ? textures.pup : f.kind === 'red' ? textures.red : textures.blue;
    const sp = makeSprite(tex, f.kind === 'pup' ? 1.85 : 1.5);
    scene.add(sp);
    return sp;
  });

  // Tower pool (sprites + captain pulse ring)
  const towerTexMap: Record<TowerKind, THREE.Texture> = {
    red: textures.red,
    blue: textures.blue,
    captain: textures.captain,
  };
  const pulseGeo = tracker.track(new THREE.RingGeometry(0.6, 0.9, 24));
  const towerNodes = initial.towers.map(() => {
    const mat = tracker.track(new THREE.SpriteMaterial({ map: textures.red, transparent: true }));
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    scene.add(sp);

    const pMat = tracker.track(
      new THREE.MeshBasicMaterial({ color: '#4cc9f0', transparent: true, opacity: 0.5, side: THREE.DoubleSide }),
    );
    const pulse = new THREE.Mesh(pulseGeo, pMat);
    pulse.rotation.x = -Math.PI / 2;
    pulse.visible = false;
    scene.add(pulse);
    return { sp, mat, pulse, pMat };
  });

  // Enemy pool
  const enemyTexMap: Record<EnemyKind, THREE.Texture> = {
    frogbug: textures.frogbug,
    caterpillar: textures.caterpillar,
    scarab: textures.scarab,
    dragonfly: textures.dragonfly,
    boss: textures.boss,
  };
  const enemyNodes = initial.enemies.map(() => {
    const mat = tracker.track(new THREE.SpriteMaterial({ map: textures.frogbug, transparent: true }));
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    scene.add(sp);
    return { sp, mat };
  });

  // Shot pool
  const shotGeo = tracker.track(new THREE.SphereGeometry(0.24, 8, 8));
  const shotMats = {
    throw: tracker.track(new THREE.MeshToonMaterial({ color: '#ff595e' })),
    red: tracker.track(new THREE.MeshToonMaterial({ color: '#ff924c' })),
    blue: tracker.track(new THREE.MeshToonMaterial({ color: '#4cc9f0' })),
    pup: tracker.track(new THREE.MeshToonMaterial({ color: '#ffd166' })),
  };
  const shotMeshes = initial.shots.map(() => {
    const m = new THREE.Mesh(shotGeo, shotMats.throw);
    m.visible = false;
    scene.add(m);
    return m;
  });

  return {
    scene,
    camera,
    sync(state: GardenState): void {
      beacon.position.y = 2.0 + Math.sin(state.tick * 0.1) * 0.12;
      domeMat.color.set(state.podHp <= 3 ? '#ff595e' : '#4cc9f0');

      const bob = Math.abs(Math.sin(state.tick * 0.18)) * 0.12;
      playerSprite.position.set(state.playerX, 1.15 + bob, state.playerZ);

      for (let i = 0; i < state.followers.length; i++) {
        const f = state.followers[i];
        const sp = followerSprites[i];
        sp.position.set(f.x, 0.8 + Math.abs(Math.sin(state.tick * 0.2 + i)) * 0.1, f.z);
      }

      for (let i = 0; i < state.towers.length; i++) {
        const t = state.towers[i];
        const node = towerNodes[i];
        node.sp.visible = t.active;
        node.pulse.visible = t.active && t.pulseAnim > 0.01;
        if (t.active) {
          node.mat.map = towerTexMap[t.kind];
          const sc = t.kind === 'captain' ? 2.15 : 1.7;
          node.sp.scale.set(sc, sc, 1);
          node.sp.position.set(t.x, sc * 0.5, t.z);
          if (t.pulseAnim > 0.01) {
            const s = 1 + (1 - t.pulseAnim) * 4.6;
            node.pulse.scale.set(s, s, 1);
            node.pulse.position.set(t.x, 0.08, t.z);
            node.pMat.opacity = t.pulseAnim * 0.65;
          }
        }
      }

      for (let i = 0; i < state.enemies.length; i++) {
        const e = state.enemies[i];
        const node = enemyNodes[i];
        node.sp.visible = e.active;
        if (e.active) {
          node.mat.map = enemyTexMap[e.kind];
          const sc = e.kind === 'boss' ? 3.5 : e.kind === 'dragonfly' ? 2.0 : 1.85;
          node.sp.scale.set(sc, sc, 1);
          const hover = e.kind === 'dragonfly' ? 0.55 + Math.sin(state.tick * 0.25 + i) * 0.2 : 0;
          node.sp.position.set(e.x, sc * 0.48 + hover, e.z);
          if (e.hitFlash > 0) node.mat.color.set('#ffadad');
          else if (e.slowTimer > 0) node.mat.color.set('#90e0ef');
          else node.mat.color.set('#ffffff');
        }
      }

      for (let i = 0; i < state.shots.length; i++) {
        const s = state.shots[i];
        const m = shotMeshes[i];
        m.visible = s.active;
        if (s.active) {
          m.position.set(s.x, s.y, s.z);
          m.material = shotMats[s.kind];
        }
      }

      camera.position.x = THREE.MathUtils.lerp(camera.position.x, state.playerX * 0.32, 0.07);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, state.playerZ * 0.3 + 17.5, 0.07);
      camera.lookAt(state.playerX * 0.25, 0.4, state.playerZ * 0.2);
    },
  };
}
