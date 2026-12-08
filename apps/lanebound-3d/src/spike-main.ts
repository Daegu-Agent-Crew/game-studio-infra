/** PR-D 캐릭터 4안 비교 스파이크 — A·절차 3D / B·CC0 그대로 / C·CC0+툰 / D·HD-2D
 *  측정: __GAME_METRICS__(드로우콜·tri·지오메트리·텍스처) — 스펙 §5.6
 *  카메라: 정면 12m (스크린샷 비교용) */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ResourceTracker } from './render/resourceTracker';
import { attachGameHooks } from './render/metrics';
import { createFixedStepLoop } from './core/loop';

const app = document.getElementById('app')!;
const tracker = new ResourceTracker();
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x84a8b1);
scene.fog = new THREE.FogExp2(0xa4aa94, 0.008);
const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 2.2, 12);
camera.lookAt(0, 1.0, 0);

scene.add(tracker.track(new THREE.HemisphereLight(0x84a8b1, 0x86ad8d, 0.85)));
const dir = tracker.track(new THREE.DirectionalLight(0xd9e4c9, 2.1));
dir.position.set(4, 8, 6);
dir.castShadow = true;
dir.shadow.mapSize.set(1024, 1024);
scene.add(dir);

const ground = tracker.track(new THREE.Mesh(
  tracker.track(new THREE.PlaneGeometry(40, 20)),
  tracker.track(new THREE.MeshLambertMaterial({ color: 0x86ad8d }))
));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// 툰 그라디언트(4단) — A·C안 공용
const gradientData = new Uint8Array([70, 133, 188, 255]);
const gradientMap = tracker.track(new THREE.DataTexture(gradientData, 4, 1, THREE.RedFormat));
gradientMap.needsUpdate = true;
gradientMap.minFilter = THREE.NearestFilter;
gradientMap.magFilter = THREE.NearestFilter;

const XA = -4.5, XB = -1.5, XC = 1.5, XD = 4.5;
const mixers: THREE.AnimationMixer[] = [];
let billboard: THREE.Mesh | null = null;
let aGroup: THREE.Group | null = null;
const clock = new THREE.Clock();

// ===== A안 — 절차럴 3D (6.51등신: 머리 15.4%·다리 56%·어깨 1.91×머리 폭) =====
function buildProceduralRanger(): THREE.Group {
  const g = new THREE.Group();
  const H = 1.75; // 레인저 키 (스펙 §3.4)
  const headH = H * 0.154;
  const legH = H * 0.56;
  const torsoH = H - headH - legH;
  const headW = headH * 1.285;
  const skin = tracker.track(new THREE.MeshToonMaterial({ color: 0xf7d2b1, gradientMap }));
  const cloth = tracker.track(new THREE.MeshToonMaterial({ color: 0x009ed1, gradientMap }));
  const trim = tracker.track(new THREE.MeshToonMaterial({ color: 0xce901a, gradientMap }));
  const outlineMat = tracker.track(new THREE.MeshBasicMaterial({ color: 0x4a4843, side: THREE.BackSide }));

  function part(geo: THREE.BufferGeometry, mat: THREE.Material, y: number, outline = true): THREE.Mesh {
    const m = tracker.track(new THREE.Mesh(geo, mat));
    m.position.y = y;
    m.castShadow = true;
    g.add(m);
    if (outline) {
      const o = tracker.track(new THREE.Mesh(geo, outlineMat));
      o.position.y = y;
      o.scale.setScalar(1.018); // 역헬 외곽선 (스펙 §5.2)
      g.add(o);
    }
    return m;
  }

  // 머리 (구)
  part(tracker.track(new THREE.SphereGeometry(headW * 0.5, 16, 12)), skin, H - headH * 0.5 - 0.02);
  // 몸통 (캡슐)
  part(tracker.track(new THREE.CapsuleGeometry(0.16, torsoH * 0.7, 4, 8)), cloth, legH + torsoH * 0.5);
  // 다리×2
  for (const dx of [-0.09, 0.09]) {
    const leg = part(tracker.track(new THREE.CapsuleGeometry(0.07, legH * 0.85, 4, 8)), trim, legH * 0.5);
    leg.position.x = dx;
  }
  // 팔×2
  for (const dx of [-0.24, 0.24]) {
    const arm = part(tracker.track(new THREE.CapsuleGeometry(0.055, torsoH * 0.75, 4, 8)), skin, legH + torsoH * 0.45);
    arm.position.x = dx;
  }
  // 벨트 (박스)
  part(tracker.track(new THREE.BoxGeometry(0.34, 0.06, 0.2)), trim, legH + 0.02);
  return g;
}
aGroup = buildProceduralRanger();
aGroup.position.set(XA, 0, 0);
scene.add(aGroup);

// ===== B/C안 — KayKit CC0 GLB =====
const loader = new GLTFLoader();
loader.load('assets/cc0-3d/kaykit-knight.glb', (gltf) => {
  // B: 그대로
  const b = gltf.scene;
  b.position.set(XB, 0, 0);
  b.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = true; });
  scene.add(b);
  if (gltf.animations.length > 0) {
    const mixer = new THREE.AnimationMixer(b);
    mixer.clipAction(gltf.animations[0]).play(); // idle 클립
    mixers.push(mixer);
  }

  // C: 복제 + 툰 머티리얼 + 외곽선
  const c = gltf.scene.clone(); // 깊은 복제 대신 얕은 복제 (SwiftRenderer 호환)
  c.position.set(XC, 0, 0);
  const toonMats = new Map<THREE.Material, THREE.Material>();
  c.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    const src = m.material as THREE.MeshStandardMaterial;
    let toon = toonMats.get(src);
    if (!toon) {
      toon = tracker.track(new THREE.MeshToonMaterial({
        color: (src.color ? src.color.clone() : new THREE.Color(0x88aacc)),
        gradientMap,
      }));
      toonMats.set(src, toon);
    }
    m.material = toon;
    // 외곽선
    const outline = tracker.track(new THREE.Mesh(m.geometry, tracker.track(new THREE.MeshBasicMaterial({ color: 0x4a4843, side: THREE.BackSide }))));
    outline.scale.setScalar(1.018);
    m.add(outline);
  });
  scene.add(c);
  if (gltf.animations.length > 0) {
    const mixer = new THREE.AnimationMixer(c);
    mixer.clipAction(gltf.animations[0]).play();
    mixers.push(mixer);
  }
  console.log('SPIKE: B/C GLB loaded — anims', gltf.animations.length);
}, undefined, (err) => console.warn('SPIKE: GLB load unavailable (B/C fallback — A/D still shown):', err.message || err));

// ===== D안 — HD-2D (빌보드 스프라이트 + 발밑 그림자) =====
const texLoader = new THREE.TextureLoader();
texLoader.load('assets/sprites/ranger.png', (tex) => {
  tex.colorSpace = THREE.SRGBColorSpace;
  const aspect = (tex.image as HTMLImageElement).width / (tex.image as HTMLImageElement).height;
  const h = 1.75;
  billboard = tracker.track(new THREE.Mesh(
    tracker.track(new THREE.PlaneGeometry(h * aspect, h)),
    tracker.track(new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.1 }))
  ));
  billboard.position.set(XD, h / 2, 0);
  billboard.castShadow = false;
  scene.add(billboard);
  // 발밑 동적 그림자 (원형 블롭)
  const shadow = tracker.track(new THREE.Mesh(
    tracker.track(new THREE.CircleGeometry(0.32, 20)),
    tracker.track(new THREE.MeshBasicMaterial({ color: 0x1a2330, transparent: true, opacity: 0.35 }))
  ));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(XD, 0.01, 0);
  scene.add(shadow);
  console.log('SPIKE: D sprite loaded');
}, undefined, (err) => console.error('sprite load error:', err));

// 메트릭 훅 (수동 루프 — 게임과 독립)
const noopLoop = createFixedStepLoop({ time: { now: () => performance.now() }, update() {} });
attachGameHooks({ renderer, loop: noopLoop, tracker });

function animate(): void {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  for (const m of mixers) m.update(dt);
  if (billboard) billboard.lookAt(camera.position.x, billboard.position.y, camera.position.z); // 빌보드 — 항상 카메라 향함
  if (aGroup) aGroup.position.y = Math.sin(performance.now() * 0.002) * 0.02; // A안 idle 밥
  renderer.render(scene, camera);
}
animate();
