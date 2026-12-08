/** 포스트 프로세싱 + 품질 토글 — PR-G (스펙 §4 Layer 4)
 *  Bloom: UnrealBloomPass — 발광 오브젝트만 (지면 클린 유지)
 *  품질: ?q=high|low (SwiftShader 안전 — 컨텍스트 끊김 방지) */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export interface PostFX {
  composer: EffectComposer | null;
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void;
  resize(w: number, h: number): void;
  dispose(): void;
}

export function createPostFX(renderer: THREE.WebGLRenderer, quality: 'high' | 'low'): PostFX {
  // SwiftShader 감지 — 소프트웨어 렌더러면 PostFX 비활성화 (drawCalls 측정 보존)
  const isSwiftShader = renderer.getContext().getParameter(renderer.getContext().RENDERER).includes('SwiftShader');
  if (isSwiftShader) quality = 'low';
  if (quality === 'low') {
    // 저품질: 포스트 프로세싱 없음 — 직접 렌더
    return {
      composer: null,
      render(r, scene, cam) { r.render(scene, cam); },
      resize() {},
      dispose() {},
    };
  }

  try {
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera())); // 임시 — 실제는 외부에서 설정
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.33, // strength
      0.40, // radius
      0.80  // threshold
    );
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    return {
      composer,
      render(r, scene, cam) {
        // RenderPass 업데이트
        const rp = composer.passes[0] as RenderPass;
        rp.scene = scene;
        rp.camera = cam;
        composer.render();
      },
      resize(w, h) {
        composer.setSize(w, h);
      },
      dispose() {
        composer.dispose();
      },
    };
  } catch {
    // SwiftShader 등에서 EffectComposer 실패 → 폴백
    console.warn('PR-G: PostFX unavailable — direct render fallback');
    return {
      composer: null,
      render(r, scene, cam) { r.render(scene, cam); },
      resize() {},
      dispose() {},
    };
  }
}
