/** 스킬 이펙트 렌더러 — PR-F (스펙 §4 Layer 3)
 *  zones(장판: Q 덫·W 스피·R 화살비), projs(투사체), texts(데미지 팝업), hitstop/shake(타격감) */
import * as THREE from 'three';
import type { ResourceTracker } from './resourceTracker';
import { PX_TO_M, PX_ORIGIN_X, PX_ORIGIN_Y } from '../core/coords';

interface Zone { type: string; team: string; x: number; y: number; r: number; life: number; maxLife: number; dead?: boolean; tick?: number; tickEvery?: number; follow?: { x: number; y: number }; }
interface Proj { x: number; y: number; vx: number; vy: number; team: string; kind: string; r: number; life: number; dead?: boolean; target?: { x: number; y: number; r: number; dead: boolean; hp: number }; }
interface TextItem { x: number; y: number; str: string; color: string; life: number; t: number; big?: boolean; }
interface RunLike { zones: Zone[]; projs: Proj[]; texts: TextItem[]; hitstop: number; shake: number; flash: number; }

function pxToM(x: number, y: number): [number, number] {
  return [(x - PX_ORIGIN_X) * PX_TO_M, (y - PX_ORIGIN_Y) * PX_TO_M];
}

export interface EffectsRenderer {
  group: THREE.Group;
  syncZones(run: RunLike): void;
  syncProjs(run: RunLike): void;
  syncTexts(run: RunLike): void;
  getShake(run: RunLike): [number, number];
  shouldHitStop(run: RunLike): boolean;
  dispose(): void;
}

export function createEffectsRenderer(tracker: ResourceTracker): EffectsRenderer {
  const group = new THREE.Group();

  // ===== 장판 (zones) =====
  const zoneMeshes = new Map<number, THREE.Mesh>();
  const zoneGeo = tracker.track(new THREE.CircleGeometry(1, 16));
  const ZONE_COLORS: Record<string, number> = {
    trap: 0x7fd9ff,   // Q 덫
    spin: 0xffb454,   // W 스피
    rain: 0xc9a7ff,   // R 화살비
    breath: 0xff7b3d, // 보스 브레스
  };

  function syncZones(run: RunLike): void {
    const alive = new Set<number>();
    run.zones.forEach((z, i) => {
      if (z.dead || z.life <= 0) return;
      alive.add(i);
      let mesh = zoneMeshes.get(i);
      if (!mesh) {
        const color = ZONE_COLORS[z.type] ?? 0x7fd9ff;
        mesh = tracker.track(new THREE.Mesh(zoneGeo, tracker.track(new THREE.MeshBasicMaterial({
          color, transparent: true, opacity: 0.3, side: THREE.DoubleSide,
        }))));
        mesh.rotation.x = -Math.PI / 2;
        group.add(mesh);
        zoneMeshes.set(i, mesh);
      }
      const zx = z.follow ? z.follow.x : z.x;
      const zy = z.follow ? z.follow.y : z.y;
      const [mx, mz] = pxToM(zx, zy);
      const scale = z.r * PX_TO_M;
      mesh.scale.set(scale, scale, 1);
      mesh.position.set(mx, 0.03, mz);
    });
    for (const [i, mesh] of zoneMeshes) {
      if (!alive.has(i)) {
        group.remove(mesh);
        zoneMeshes.delete(i);
      }
    }
  }

  // ===== 투사체 (projs) =====
  const projMeshes = new Map<number, THREE.Mesh>();
  const projGeo = tracker.track(new THREE.SphereGeometry(0.06, 6, 4));
  const PROJ_COLORS: Record<string, number> = {
    arrow: 0x9fe8ff, qarrow: 0x9fe8ff,
    bolt: 0x9fe8ff, turretbolt: 0x6ff0ff,
    laser: 0x6ff0ff, frost: 0xa7e8ff,
  };

  function syncProjs(run: RunLike): void {
    const alive = new Set<number>();
    run.projs.forEach((p, i) => {
      if (p.dead || p.life <= 0) return;
      alive.add(i);
      let mesh = projMeshes.get(i);
      if (!mesh) {
        const color = PROJ_COLORS[p.kind] ?? 0xccccff;
        mesh = tracker.track(new THREE.Mesh(projGeo, tracker.track(new THREE.MeshBasicMaterial({ color }))));
        group.add(mesh);
        projMeshes.set(i, mesh);
      }
      const [mx, mz] = pxToM(p.x, p.y);
      mesh.position.set(mx, 0.6, mz);
    });
    for (const [i, mesh] of projMeshes) {
      if (!alive.has(i)) {
        group.remove(mesh);
        projMeshes.delete(i);
      }
    }
  }

  // ===== 플로팅 데미지 텍스트 =====
  const textMeshes = new Map<number, THREE.Mesh>();
  const textCanvas = document.createElement('canvas');
  const textCtx = textCanvas.getContext('2d')!;

  function syncTexts(run: RunLike): void {
    const alive = new Set<number>();
    run.texts.forEach((t, i) => {
      if (t.t >= t.life) return;
      alive.add(i);
      let mesh = textMeshes.get(i);
      if (!mesh) {
        // 캔버스 텍스처 — 데미지 숫자
        const fontSize = t.big ? 48 : 28;
        textCanvas.width = 256;
        textCanvas.height = 64;
        textCtx.clearRect(0, 0, 256, 64);
        textCtx.font = fontSize + 'px sans-serif';
        textCtx.textAlign = 'center';
        textCtx.fillStyle = t.color || '#ffffff';
        textCtx.strokeStyle = 'rgba(0,0,0,0.5)';
        textCtx.lineWidth = 3;
        textCtx.strokeText(t.str, 128, 42);
        textCtx.fillText(t.str, 128, 42);
        const tex = tracker.track(new THREE.CanvasTexture(textCanvas));
        const mat = tracker.track(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false }));
        const geo = tracker.track(new THREE.PlaneGeometry(0.5, 0.125));
        mesh = tracker.track(new THREE.Mesh(geo, mat));
        group.add(mesh);
        textMeshes.set(i, mesh);
      }
      const [mx, mz] = pxToM(t.x, t.y);
      const rise = t.t * 0.5; // 위로 떠오름
      mesh.position.set(mx, 1.2 + rise, mz);
      mesh.renderOrder = 999;
      if (mesh.material instanceof THREE.MeshBasicMaterial) {
        mesh.material.opacity = Math.max(0, 1 - t.t / t.life);
      }
    });
    for (const [i, mesh] of textMeshes) {
      if (!alive.has(i)) {
        group.remove(mesh);
        textMeshes.delete(i);
      }
    }
  }

  // ===== 타격감 =====
  function getShake(run: RunLike): [number, number] {
    if (run.shake <= 0) return [0, 0];
    const amp = run.shake * 0.002;
    return [Math.sin(performance.now() * 0.05) * amp, Math.cos(performance.now() * 0.04) * amp];
  }

  function shouldHitStop(run: RunLike): boolean {
    return run.hitstop > 0;
  }

  return {
    group,
    syncZones,
    syncProjs,
    syncTexts,
    getShake,
    shouldHitStop,
    dispose(): void {
      tracker.disposeAll();
    },
  };
}
