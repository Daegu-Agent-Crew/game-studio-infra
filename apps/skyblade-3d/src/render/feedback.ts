/** GameFeel 요청 → 카메라·파티클·플래시·오디오 (opengame P0-1 소비 계층)
 *  render 계층: core만 임포트한다. 오디오·HUD는 main이 주입한다(render→ui 역방향 금지). */
import { FEEL_SPECS, type FeelRequest, type FeelTier } from '../core/gameFeel';
import type { CameraRig } from './cameraRig';
import type { ParticleSystem } from './particles';

const FEEL_COLORS: Record<FeelTier, number> = {
  small: 0xd9e4c9,
  medium: 0xaac982,
  critical: 0xffd166,
};

export interface FeedbackDeps {
  rig: CameraRig;
  particles: ParticleSystem;
  play: (kind: 'tick' | 'hit' | 'crit') => void;
  flash?: (alpha: number) => void;
}

export interface Feedback {
  feedback(tier: FeelTier, pos: { x: number; y?: number; z: number }): void;
  drain(requests: FeelRequest[]): void;
  update(trauma: number, tick: number, dt: number): void;
}

export function createFeedback(deps: FeedbackDeps): Feedback {
  const { rig, particles, play, flash } = deps;

  const fire = (tier: FeelTier, pos: { x: number; y?: number; z: number }): void => {
    const spec = FEEL_SPECS[tier];
    const at = { x: pos.x, y: pos.y ?? 1, z: pos.z };
    if (tier === 'critical') {
      // Critical은 팔레트 두 색을 나눠 뿌린다(단색보다 타격이 커 보인다)
      particles.burst(at, Math.ceil(spec.particles * 0.62), spec.particleSpeed, FEEL_COLORS.critical);
      particles.burst(at, Math.floor(spec.particles * 0.38), spec.particleSpeed * 0.7, 0xd9e4c9);
    } else {
      particles.burst(at, spec.particles, spec.particleSpeed, FEEL_COLORS[tier]);
    }
    flash?.(spec.flash);
    play(spec.sfx);
  };

  return {
    feedback(tier: FeelTier, pos: { x: number; y?: number; z: number }): void {
      fire(tier, pos);
    },
    drain(requests: FeelRequest[]): void {
      for (const req of requests) fire(req.tier, req);
    },
    update(trauma: number, tick: number, dt: number): void {
      rig.update(trauma, tick);
      particles.update(dt);
    },
  };
}
