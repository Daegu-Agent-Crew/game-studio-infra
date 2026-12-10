/** ResourceTracker 스텁 — L0 (헌법 3조: 모든 3D 리소스는 이것을 통해서만 생성·해제)
 *  L1에서 @game/three로 추출·고도화(참조 카운트·공유 캐시) */
export interface Disposable {
  dispose(): void;
}

export class ResourceTracker {
  private resources = new Set<Disposable>();

  track<T extends Disposable>(resource: T): T {
    this.resources.add(resource);
    return resource;
  }

  disposeAll(): void {
    for (const r of this.resources) {
      r.dispose();
    }
    this.resources.clear();
  }

  get size(): number {
    return this.resources.size;
  }
}
