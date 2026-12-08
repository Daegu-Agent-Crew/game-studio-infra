import { createRng, type Rng } from './rng';
import { CARD_DEFS, STARTER_DECK_IDS, type CardDef } from './cards';

export const WORLD_W = 1000;
export const WORLD_H = 620;
export const ARENA_PAD = 42;
export const LAVA_R = 112;
export const MAX_ENERGY = 5;
export const HAND_SIZE = 5;

export type Team = 'player' | 'ai';
export type TurnPhase = 'player' | 'ai_think' | 'ai_settle' | 'ended';

export interface DiscUnit {
  id: number;
  team: Team;
  index: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  shield: number;
  kbResist: number;
  bounces: number;
  dashPower: number;
  dashKb: number;
  hitFlash: number;
  dead: boolean;
}

export interface Projectile {
  id: number;
  team: Team;
  kind: 'bolt' | 'beam';
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  power: number;
  knockback: number;
  life: number;
  hitIds: number[];
}

export interface FxItem {
  kind: 'ring' | 'spark' | 'scorch' | 'chain' | 'beam' | 'lava';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  r: number;
  color: string;
  t: number;
  life: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  str: string;
  color: string;
  big: boolean;
  t: number;
  life: number;
}

export interface GameEvent {
  type: 'shoot' | 'hit' | 'chain' | 'bounce' | 'shield' | 'knockout' | 'turn' | 'win' | 'lose';
}

export interface MatchState {
  seed: number;
  rng: Rng;
  turnNum: number;
  phase: TurnPhase;
  winner: Team | null;
  energy: number;
  maxEnergy: number;
  freeDashLeft: number;
  aiCardCount: number;
  selectedUnitId: number | null;
  selectedCardIdx: number | null;
  deck: string[];
  hand: string[];
  discard: string[];
  units: DiscUnit[];
  projectiles: Projectile[];
  fx: FxItem[];
  texts: FloatingText[];
  events: GameEvent[];
  shake: number;
  aiTimer: number;
  knockoutBannerT: number;
  time: number;
}

function shuffle<T>(arr: T[], rng: Rng): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export function getCorners(): Array<{ x: number; y: number }> {
  return [
    { x: ARENA_PAD, y: ARENA_PAD },
    { x: WORLD_W - ARENA_PAD, y: ARENA_PAD },
    { x: ARENA_PAD, y: WORLD_H - ARENA_PAD },
    { x: WORLD_W - ARENA_PAD, y: WORLD_H - ARENA_PAD },
  ];
}

export function createMatch(seed: number): MatchState {
  const rng = createRng(seed);
  const deck = shuffle(STARTER_DECK_IDS, rng);
  const hand = deck.splice(0, HAND_SIZE);

  const units: DiscUnit[] = [
    // Player (Cyan, bottom-left cluster)
    { id: 1, team: 'player', index: 0, x: 255, y: 315, vx: 0, vy: 0, r: 22, hp: 200, maxHp: 200, shield: 0, kbResist: 0, bounces: 0, dashPower: 0, dashKb: 0, hitFlash: 0, dead: false },
    { id: 2, team: 'player', index: 1, x: 325, y: 360, vx: 0, vy: 0, r: 22, hp: 200, maxHp: 200, shield: 0, kbResist: 0, bounces: 0, dashPower: 0, dashKb: 0, hitFlash: 0, dead: false },
    { id: 3, team: 'player', index: 2, x: 245, y: 405, vx: 0, vy: 0, r: 22, hp: 200, maxHp: 200, shield: 0, kbResist: 0, bounces: 0, dashPower: 0, dashKb: 0, hitFlash: 0, dead: false },
    // AI (Red, top-right cluster)
    { id: 4, team: 'ai', index: 0, x: 660, y: 195, vx: 0, vy: 0, r: 22, hp: 200, maxHp: 200, shield: 0, kbResist: 0, bounces: 0, dashPower: 0, dashKb: 0, hitFlash: 0, dead: false },
    { id: 5, team: 'ai', index: 1, x: 745, y: 235, vx: 0, vy: 0, r: 22, hp: 200, maxHp: 200, shield: 0, kbResist: 0, bounces: 0, dashPower: 0, dashKb: 0, hitFlash: 0, dead: false },
    { id: 6, team: 'ai', index: 2, x: 675, y: 285, vx: 0, vy: 0, r: 22, hp: 200, maxHp: 200, shield: 0, kbResist: 0, bounces: 0, dashPower: 0, dashKb: 0, hitFlash: 0, dead: false },
  ];

  return {
    seed,
    rng,
    turnNum: 1,
    phase: 'player',
    winner: null,
    energy: MAX_ENERGY,
    maxEnergy: MAX_ENERGY,
    freeDashLeft: 1,
    aiCardCount: 6,
    selectedUnitId: 1,
    selectedCardIdx: 0,
    deck,
    hand,
    discard: [],
    units,
    projectiles: [],
    fx: [],
    texts: [],
    events: [],
    shake: 0,
    aiTimer: 0,
    knockoutBannerT: 0,
    time: 0,
  };
}

function addText(m: MatchState, x: number, y: number, str: string, color: string, big = false): void {
  m.texts.push({ x, y, vy: big ? -52 : -40, str, color, big, t: 0, life: big ? 1.1 : 0.85 });
}

function damageUnit(m: MatchState, target: DiscUnit, rawDmg: number, kbX: number, kbY: number, kbMag: number): void {
  if (target.dead) return;
  let dmg = Math.round(rawDmg);
  if (target.shield > 0) {
    const absorb = Math.min(target.shield, dmg);
    target.shield -= absorb;
    dmg -= absorb;
  }
  target.hp = Math.max(0, target.hp - dmg);
  target.hitFlash = 0.18;

  const hpFactor = 1 + (1 - target.hp / target.maxHp) * 0.9;
  const resist = 1 - target.kbResist;
  const finalKb = kbMag * hpFactor * resist;
  target.vx += kbX * finalKb;
  target.vy += kbY * finalKb;

  const col = target.team === 'ai' ? '#ffb84d' : '#7bf2ff';
  addText(m, target.x, target.y - 16, String(Math.round(rawDmg)), col, rawDmg >= 95);
  m.fx.push({ kind: 'scorch', x: target.x, y: target.y, r: 22, color: 'rgba(0,0,0,0.45)', t: 0, life: 8.0 });
  m.shake = Math.min(18, m.shake + (rawDmg >= 90 ? 10 : 5));
  m.events.push({ type: 'hit' });

  if (target.hp <= 0) {
    killUnit(m, target, false);
  }
}

function killUnit(m: MatchState, unit: DiscUnit, byLava: boolean): void {
  if (unit.dead) return;
  unit.dead = true;
  unit.vx = 0;
  unit.vy = 0;
  m.fx.push({
    kind: byLava ? 'lava' : 'ring',
    x: unit.x,
    y: unit.y,
    r: byLava ? 95 : 64,
    color: byLava ? '#ff8c2b' : unit.team === 'ai' ? '#ff4d6d' : '#57e8ff',
    t: 0,
    life: 0.7,
  });
  m.fx.push({ kind: 'scorch', x: unit.x, y: unit.y, r: 30, color: 'rgba(0,0,0,0.55)', t: 0, life: 12.0 });
  if (byLava) {
    m.knockoutBannerT = 1.6;
    m.shake = 16;
    addText(m, unit.x, unit.y - 24, 'KNOCKOUT!', '#ffcf4d', true);
    m.events.push({ type: 'knockout' });
  } else {
    m.shake = Math.min(18, m.shake + 8);
    addText(m, unit.x, unit.y - 20, 'DESTROYED', '#ff6b8b', true);
    m.events.push({ type: 'knockout' });
  }
  checkVictory(m);
}

function checkVictory(m: MatchState): void {
  if (m.phase === 'ended') return;
  const pAlive = m.units.some((u) => u.team === 'player' && !u.dead);
  const aAlive = m.units.some((u) => u.team === 'ai' && !u.dead);
  if (!aAlive) {
    m.phase = 'ended';
    m.winner = 'player';
    m.events.push({ type: 'win' });
  } else if (!pAlive) {
    m.phase = 'ended';
    m.winner = 'ai';
    m.events.push({ type: 'lose' });
  }
}

export function selectUnit(m: MatchState, unitId: number): void {
  const u = m.units.find((x) => x.id === unitId && x.team === 'player' && !x.dead);
  if (u) m.selectedUnitId = u.id;
}

export function selectCard(m: MatchState, idx: number | null): void {
  if (idx === null || (idx >= 0 && idx < m.hand.length)) {
    m.selectedCardIdx = idx;
  }
}

export function getSelectedCard(m: MatchState): CardDef | null {
  if (m.selectedCardIdx === null) return null;
  const id = m.hand[m.selectedCardIdx];
  return id ? CARD_DEFS[id] || null : null;
}

export function executeAction(m: MatchState, targetX: number, targetY: number): boolean {
  if (m.phase !== 'player') return false;
  const unit = m.units.find((u) => u.id === m.selectedUnitId && u.team === 'player' && !u.dead)
    || m.units.find((u) => u.team === 'player' && !u.dead);
  if (!unit) return false;

  const card = getSelectedCard(m);
  if (!card) {
    // Free slingshot dash if no card selected
    if (m.freeDashLeft <= 0) return false;
    const dx = targetX - unit.x;
    const dy = targetY - unit.y;
    const len = Math.hypot(dx, dy) || 1;
    unit.vx = (dx / len) * 640;
    unit.vy = (dy / len) * 640;
    unit.bounces = 0;
    unit.dashPower = 48;
    unit.dashKb = 360;
    m.freeDashLeft -= 1;
    m.events.push({ type: 'shoot' });
    return true;
  }

  if (m.energy < card.cost) return false;
  m.energy -= card.cost;
  const cardIdx = m.selectedCardIdx!;
  const usedId = m.hand.splice(cardIdx, 1)[0];
  m.discard.push(usedId);
  m.selectedCardIdx = m.hand.length > 0 ? Math.min(cardIdx, m.hand.length - 1) : null;

  applyCardEffect(m, unit, card, targetX, targetY);
  return true;
}

function applyCardEffect(m: MatchState, unit: DiscUnit, card: CardDef, tx: number, ty: number): void {
  const dx = tx - unit.x;
  const dy = ty - unit.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;
  const color = unit.team === 'player' ? '#57e8ff' : '#ff4d6d';

  if (card.kind === 'bolt') {
    m.projectiles.push({
      id: Math.floor(m.time * 1000) + m.projectiles.length + 1,
      team: unit.team,
      kind: 'bolt',
      x: unit.x + nx * (unit.r + 8),
      y: unit.y + ny * (unit.r + 8),
      vx: nx * 920,
      vy: ny * 920,
      r: 10,
      power: card.power,
      knockback: card.knockback,
      life: 1.5,
      hitIds: [],
    });
    m.events.push({ type: 'shoot' });
  } else if (card.kind === 'dash') {
    unit.vx = nx * 820;
    unit.vy = ny * 820;
    unit.bounces = 0;
    unit.dashPower = card.power;
    unit.dashKb = card.knockback;
    m.events.push({ type: 'shoot' });
  } else if (card.kind === 'pulse') {
    m.fx.push({ kind: 'ring', x: unit.x, y: unit.y, r: 175, color, t: 0, life: 0.4 });
    for (const other of m.units) {
      if (other.dead || other.team === unit.team) continue;
      const odx = other.x - unit.x;
      const ody = other.y - unit.y;
      const d = Math.hypot(odx, ody);
      if (d <= 175) {
        const ux = odx / (d || 1);
        const uy = ody / (d || 1);
        damageUnit(m, other, card.power, ux, uy, card.knockback);
      }
    }
    m.events.push({ type: 'chain' });
  } else if (card.kind === 'shield') {
    unit.shield += card.power;
    unit.kbResist = Math.max(unit.kbResist, 0.5);
    m.fx.push({ kind: 'ring', x: unit.x, y: unit.y, r: 44, color: '#8ff6ff', t: 0, life: 0.45 });
    addText(m, unit.x, unit.y - 20, `+${card.power} SHIELD`, '#8ff6ff', false);
    m.events.push({ type: 'shield' });
  } else if (card.kind === 'beam') {
    const endX = unit.x + nx * 1100;
    const endY = unit.y + ny * 1100;
    m.fx.push({ kind: 'beam', x: unit.x, y: unit.y, x2: endX, y2: endY, r: 18, color, t: 0, life: 0.35 });
    for (const other of m.units) {
      if (other.dead || other.team === unit.team) continue;
      // Point-to-segment distance
      const t = Math.max(0, Math.min(1, ((other.x - unit.x) * nx + (other.y - unit.y) * ny) / 1100));
      const px = unit.x + nx * 1100 * t;
      const py = unit.y + ny * 1100 * t;
      if (Math.hypot(other.x - px, other.y - py) <= other.r + 20) {
        damageUnit(m, other, card.power, nx, ny, card.knockback);
      }
    }
    m.events.push({ type: 'shoot' });
  }
}

export function endPlayerTurn(m: MatchState): void {
  if (m.phase !== 'player') return;
  m.phase = 'ai_think';
  m.aiTimer = 0.6;
  m.selectedCardIdx = null;
  m.events.push({ type: 'turn' });
}

function runAiAction(m: MatchState): void {
  const aiUnits = m.units.filter((u) => u.team === 'ai' && !u.dead);
  const playerUnits = m.units.filter((u) => u.team === 'player' && !u.dead);
  if (aiUnits.length === 0 || playerUnits.length === 0) return;

  const corners = getCorners();
  let bestScore = -1e9;
  let bestActor = aiUnits[0];
  let bestTarget = playerUnits[0];
  let useDash = true;

  for (const a of aiUnits) {
    for (const p of playerUnits) {
      const dist = Math.hypot(p.x - a.x, p.y - a.y);
      const minCornerDist = Math.min(...corners.map((c) => Math.hypot(p.x - c.x, p.y - c.y)));
      const score = (260 - p.hp) * 1.2 + (220 - minCornerDist) * 2.1 - dist * 0.25 + m.rng.next() * 25;
      if (score > bestScore) {
        bestScore = score;
        bestActor = a;
        bestTarget = p;
        useDash = minCornerDist < 220 || m.rng.next() < 0.55;
      }
    }
  }

  m.aiCardCount = Math.max(1, m.aiCardCount - 1);
  if (useDash) {
    const dashCard = CARD_DEFS.ricochet_dash;
    applyCardEffect(m, bestActor, dashCard, bestTarget.x, bestTarget.y);
  } else {
    const boltCard = CARD_DEFS.static_bolt;
    applyCardEffect(m, bestActor, boltCard, bestTarget.x, bestTarget.y);
  }
}

function startPlayerTurn(m: MatchState): void {
  m.turnNum += 1;
  m.phase = 'player';
  m.energy = m.maxEnergy;
  m.freeDashLeft = 1;
  m.aiCardCount = Math.min(6, m.aiCardCount + 1);
  for (const u of m.units) {
    u.kbResist = 0;
  }
  while (m.hand.length < HAND_SIZE) {
    if (m.deck.length === 0) {
      if (m.discard.length === 0) break;
      m.deck = shuffle(m.discard, m.rng);
      m.discard = [];
    }
    const next = m.deck.shift();
    if (next) m.hand.push(next);
  }
  if (m.selectedCardIdx === null && m.hand.length > 0) m.selectedCardIdx = 0;
  const alive = m.units.find((u) => u.team === 'player' && !u.dead);
  if (alive && (!m.selectedUnitId || m.units.find((u) => u.id === m.selectedUnitId)?.dead)) {
    m.selectedUnitId = alive.id;
  }
  m.events.push({ type: 'turn' });
}

export function stepMatch(m: MatchState, dt: number): void {
  m.time += dt;
  if (m.shake > 0) m.shake = Math.max(0, m.shake - dt * 28);
  if (m.knockoutBannerT > 0) m.knockoutBannerT = Math.max(0, m.knockoutBannerT - dt);

  // Update floating texts
  for (let i = m.texts.length - 1; i >= 0; i--) {
    const t = m.texts[i];
    t.t += dt;
    t.y += t.vy * dt;
    t.vy *= 0.94;
    if (t.t >= t.life) m.texts.splice(i, 1);
  }

  // Update FX
  for (let i = m.fx.length - 1; i >= 0; i--) {
    const f = m.fx[i];
    f.t += dt;
    if (f.t >= f.life) m.fx.splice(i, 1);
  }

  // Update projectiles
  for (let i = m.projectiles.length - 1; i >= 0; i--) {
    const pr = m.projectiles[i];
    pr.life -= dt;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;

    let hitWall = false;
    if (pr.x < ARENA_PAD || pr.x > WORLD_W - ARENA_PAD || pr.y < ARENA_PAD || pr.y > WORLD_H - ARENA_PAD) {
      hitWall = true;
    }

    let hitUnit: DiscUnit | null = null;
    for (const u of m.units) {
      if (u.dead || u.team === pr.team || pr.hitIds.includes(u.id)) continue;
      if (Math.hypot(u.x - pr.x, u.y - pr.y) <= u.r + pr.r) {
        hitUnit = u;
        break;
      }
    }

    if (hitUnit) {
      const spd = Math.hypot(pr.vx, pr.vy) || 1;
      damageUnit(m, hitUnit, pr.power, pr.vx / spd, pr.vy / spd, pr.knockback);
      m.fx.push({ kind: 'ring', x: hitUnit.x, y: hitUnit.y, r: 78, color: '#57e8ff', t: 0, life: 0.35 });

      // Chain lightning to nearby enemies (matches 85 -> 42, 42 in video)
      let chains = 0;
      for (const near of m.units) {
        if (near.dead || near.id === hitUnit.id || near.team === pr.team) continue;
        const d = Math.hypot(near.x - hitUnit.x, near.y - hitUnit.y);
        if (d <= 190 && chains < 2) {
          chains++;
          const ux = (near.x - hitUnit.x) / (d || 1);
          const uy = (near.y - hitUnit.y) / (d || 1);
          m.fx.push({ kind: 'chain', x: hitUnit.x, y: hitUnit.y, x2: near.x, y2: near.y, r: 4, color: '#7bf2ff', t: 0, life: 0.28 });
          damageUnit(m, near, 42, ux, uy, pr.knockback * 0.6);
          m.events.push({ type: 'chain' });
        }
      }
      m.projectiles.splice(i, 1);
      continue;
    }

    if (hitWall || pr.life <= 0) {
      m.projectiles.splice(i, 1);
    }
  }

  // Update units physics
  const corners = getCorners();
  for (const u of m.units) {
    if (u.dead) continue;
    if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);

    u.x += u.vx * dt;
    u.y += u.vy * dt;
    const damp = Math.pow(0.06, dt);
    u.vx *= damp;
    u.vy *= damp;
    if (Math.hypot(u.vx, u.vy) < 8) {
      u.vx = 0;
      u.vy = 0;
      u.dashPower = 0;
      u.dashKb = 0;
    }

    // Wall bounce
    let bounced = false;
    if (u.x - u.r < ARENA_PAD) {
      u.x = ARENA_PAD + u.r;
      u.vx = Math.abs(u.vx) * 0.88;
      bounced = true;
    } else if (u.x + u.r > WORLD_W - ARENA_PAD) {
      u.x = WORLD_W - ARENA_PAD - u.r;
      u.vx = -Math.abs(u.vx) * 0.88;
      bounced = true;
    }
    if (u.y - u.r < ARENA_PAD) {
      u.y = ARENA_PAD + u.r;
      u.vy = Math.abs(u.vy) * 0.88;
      bounced = true;
    } else if (u.y + u.r > WORLD_H - ARENA_PAD) {
      u.y = WORLD_H - ARENA_PAD - u.r;
      u.vy = -Math.abs(u.vy) * 0.88;
      bounced = true;
    }
    if (bounced && Math.hypot(u.vx, u.vy) > 120) {
      u.bounces += 1;
      m.fx.push({ kind: 'spark', x: u.x, y: u.y, r: 34, color: u.team === 'ai' ? '#ff6b8b' : '#57e8ff', t: 0, life: 0.25 });
      m.events.push({ type: 'bounce' });
    }

    // Corner lava hazard check
    for (const c of corners) {
      if (Math.hypot(u.x - c.x, u.y - c.y) < LAVA_R - 6) {
        killUnit(m, u, true);
        break;
      }
    }
  }

  // Disc-to-disc collisions
  for (let i = 0; i < m.units.length; i++) {
    const a = m.units[i];
    if (a.dead) continue;
    for (let j = i + 1; j < m.units.length; j++) {
      const b = m.units[j];
      if (b.dead) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minD = a.r + b.r;
      if (dist > 0 && dist < minD) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minD - dist) * 0.5;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const velAlongNormal = rvx * nx + rvy * ny;
        if (velAlongNormal < 0) {
          const impulse = -(1 + 0.9) * velAlongNormal * 0.5;
          a.vx -= impulse * nx;
          a.vy -= impulse * ny;
          b.vx += impulse * nx;
          b.vy += impulse * ny;

          if (a.team !== b.team) {
            const aSpd = Math.hypot(a.vx, a.vy);
            const bSpd = Math.hypot(b.vx, b.vy);
            if (a.dashPower > 0 && aSpd >= bSpd) {
              const mult = 1 + a.bounces * 0.35;
              damageUnit(m, b, a.dashPower * mult, nx, ny, a.dashKb * mult);
              a.dashPower = 0;
            } else if (b.dashPower > 0 && bSpd > aSpd) {
              const mult = 1 + b.bounces * 0.35;
              damageUnit(m, a, b.dashPower * mult, -nx, -ny, b.dashKb * mult);
              b.dashPower = 0;
            }
          }
        }
      }
    }
  }

  // AI Turn State Machine
  if (m.phase === 'ai_think') {
    m.aiTimer -= dt;
    if (m.aiTimer <= 0) {
      runAiAction(m);
      m.phase = 'ai_settle';
      m.aiTimer = 0.8;
    }
  } else if (m.phase === 'ai_settle') {
    m.aiTimer -= dt;
    const moving = m.units.some((u) => !u.dead && Math.hypot(u.vx, u.vy) > 20) || m.projectiles.length > 0;
    if (!moving && m.aiTimer <= 0) {
      startPlayerTurn(m);
    }
  }
}
