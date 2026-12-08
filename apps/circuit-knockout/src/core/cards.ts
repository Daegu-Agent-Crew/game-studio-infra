export type CardKind = 'bolt' | 'dash' | 'pulse' | 'shield' | 'beam';

export interface CardDef {
  id: string;
  name: string;
  cost: number;
  kind: CardKind;
  glyph: string;
  desc: string;
  power: number;
  knockback: number;
  needsTarget: 'point' | 'self';
}

export const CARD_DEFS: Record<string, CardDef> = {
  static_bolt: {
    id: 'static_bolt',
    name: '스태틱 볼트',
    cost: 2,
    kind: 'bolt',
    glyph: '⚡',
    desc: '직선 에너지탄 · 명중 시 85 피해 + 주변 연쇄 42 + 넉백',
    power: 85,
    knockback: 380,
    needsTarget: 'point',
  },
  ricochet_dash: {
    id: 'ricochet_dash',
    name: '리코셰 대시',
    cost: 2,
    kind: 'dash',
    glyph: '»',
    desc: '벽에 튕기며 돌진 · 벽 반사당 충돌 피해·넉백 +35%',
    power: 75,
    knockback: 520,
    needsTarget: 'point',
  },
  pulse_wave: {
    id: 'pulse_wave',
    name: '펄스 웨이브',
    cost: 1,
    kind: 'pulse',
    glyph: '◎',
    desc: '주변 170px 적에게 45 피해 + 강한 방사형 밀치기',
    power: 45,
    knockback: 480,
    needsTarget: 'self',
  },
  arc_shield: {
    id: 'arc_shield',
    name: '아크 실드',
    cost: 1,
    kind: 'shield',
    glyph: '⛨',
    desc: '선택 유닛에 보호막 +70 & 이번 턴 넉백 저항 50%',
    power: 70,
    knockback: 0,
    needsTarget: 'self',
  },
  overcharge_beam: {
    id: 'overcharge_beam',
    name: '오버차지 빔',
    cost: 3,
    kind: 'beam',
    glyph: '☄',
    desc: '관통 고출력 빔 · 경로상 적에게 110 피해 + 대형 넉백',
    power: 110,
    knockback: 540,
    needsTarget: 'point',
  },
};

export const STARTER_DECK_IDS: string[] = [
  'static_bolt',
  'static_bolt',
  'ricochet_dash',
  'ricochet_dash',
  'pulse_wave',
  'pulse_wave',
  'arc_shield',
  'arc_shield',
  'overcharge_beam',
  'static_bolt',
];
