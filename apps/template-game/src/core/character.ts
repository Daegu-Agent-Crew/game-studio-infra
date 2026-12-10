/** 캐릭터(3C의 C) — 위치·속도·체력·무적시간. three·DOM 없음 (docs/3c-module-boundaries.md) */
export interface Character {
  x: number;
  z: number;
  vx: number;
  vz: number;
  speed: number;
  radius: number;
  facing: number;
  hp: number;
  maxHp: number;
  invuln: number;
}

export interface MoveInput {
  moveX: number;
  moveZ: number;
}

export function createCharacter(init?: Partial<Character>): Character {
  return {
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    speed: 4.2,
    radius: 0.45,
    facing: 0,
    hp: 100,
    maxHp: 100,
    invuln: 0,
    ...init,
  };
}

/** 고정 dt(1/60)로 이동. 아레나 경계는 core 규칙이므로 여기서 클램프한다. */
export function stepCharacter(c: Character, input: MoveInput, dt: number, arenaRadius: number): void {
  const len = Math.hypot(input.moveX, input.moveZ);
  if (len > 1) {
    input = { moveX: input.moveX / len, moveZ: input.moveZ / len };
  }
  c.vx = input.moveX * c.speed;
  c.vz = input.moveZ * c.speed;
  c.x += c.vx * dt;
  c.z += c.vz * dt;
  if (len > 0.01) c.facing = Math.atan2(input.moveX, input.moveZ);

  const dist = Math.hypot(c.x, c.z);
  const limit = Math.max(0, arenaRadius - c.radius);
  if (dist > limit && dist > 0.0001) {
    c.x = (c.x / dist) * limit;
    c.z = (c.z / dist) * limit;
  }
  if (c.invuln > 0) c.invuln = Math.max(0, c.invuln - dt);
}
