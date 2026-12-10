/** 파티클 버스트 — 풀 1개 + Points 1개(드로우콜 1). 수명·속도는 주입 rng에서 뽑는다. */
import * as THREE from 'three';
import type { Rng } from '../core/rng';
import type { ResourceTracker } from './resourceTracker';

const CAPACITY = 160;
const GRAVITY = -7.5;
const HIDDEN_Y = -999;

export interface ParticleSystem {
  points: THREE.Points;
  burst(pos: { x: number; y: number; z: number }, count: number, speed: number, color: number): void;
  update(dt: number): void;
  activeCount(): number;
}

export function createParticles(tracker: ResourceTracker, rng: Rng): ParticleSystem {
  const positions = new Float32Array(CAPACITY * 3);
  const colors = new Float32Array(CAPACITY * 3);
  const velocities = new Float32Array(CAPACITY * 3);
  const life = new Float32Array(CAPACITY);
  const maxLife = new Float32Array(CAPACITY);
  const baseColor = new Float32Array(CAPACITY * 3);
  for (let i = 0; i < CAPACITY; i++) positions[i * 3 + 1] = HIDDEN_Y;

  const geometry = tracker.track(new THREE.BufferGeometry());
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const colAttr = new THREE.BufferAttribute(colors, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('color', colAttr);

  // 부드러운 원형 스프라이트 — 사각형 파티클은 싸구려로 보인다
  const sprite = document.createElement('canvas');
  sprite.width = 64;
  sprite.height = 64;
  const g2d = sprite.getContext('2d');
  if (g2d) {
    const grad = g2d.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g2d.fillStyle = grad;
    g2d.fillRect(0, 0, 64, 64);
  }
  const spriteTex = tracker.track(new THREE.CanvasTexture(sprite));

  const material = tracker.track(
    new THREE.PointsMaterial({
      map: spriteTex,
      alphaTest: 0.01,
      size: 0.32,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  let cursor = 0;
  let active = 0;
  const tint = new THREE.Color();

  return {
    points,
    burst(pos, count, speed, color): void {
      tint.setHex(color);
      for (let n = 0; n < count; n++) {
        const i = cursor;
        cursor = (cursor + 1) % CAPACITY;
        const theta = rng.next() * Math.PI * 2;
        const up = 0.25 + rng.next() * 0.85;
        const v = speed * (0.55 + rng.next() * 0.9);
        positions[i * 3] = pos.x;
        positions[i * 3 + 1] = pos.y;
        positions[i * 3 + 2] = pos.z;
        velocities[i * 3] = Math.cos(theta) * v;
        velocities[i * 3 + 1] = up * v;
        velocities[i * 3 + 2] = Math.sin(theta) * v;
        maxLife[i] = 0.25 + rng.next() * 0.4;
        life[i] = maxLife[i];
        const shade = 0.7 + rng.next() * 0.3;
        baseColor[i * 3] = tint.r * shade;
        baseColor[i * 3 + 1] = tint.g * shade;
        baseColor[i * 3 + 2] = tint.b * shade;
        colors[i * 3] = baseColor[i * 3];
        colors[i * 3 + 1] = baseColor[i * 3 + 1];
        colors[i * 3 + 2] = baseColor[i * 3 + 2];
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    },
    update(dt: number): void {
      let live = 0;
      for (let i = 0; i < CAPACITY; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        if (life[i] <= 0) {
          positions[i * 3 + 1] = HIDDEN_Y;
          colors[i * 3] = 0;
          colors[i * 3 + 1] = 0;
          colors[i * 3 + 2] = 0;
          continue;
        }
        velocities[i * 3 + 1] += GRAVITY * dt;
        positions[i * 3] += velocities[i * 3] * dt;
        positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
        positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;
        if (positions[i * 3 + 1] < 0.02) {
          positions[i * 3 + 1] = 0.02;
          velocities[i * 3 + 1] *= -0.28;
        }
        const k = life[i] / maxLife[i];
        colors[i * 3] = baseColor[i * 3] * k;
        colors[i * 3 + 1] = baseColor[i * 3 + 1] * k;
        colors[i * 3 + 2] = baseColor[i * 3 + 2] * k;
        live += 1;
      }
      active = live;
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    },
    activeCount(): number {
      return active;
    },
  };
}
